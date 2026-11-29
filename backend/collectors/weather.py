from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime
import re
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from backend.collectors.http import CollectionError
from backend.collectors.parsing import article, canonical_url, clean_text, date_time, identifier, safe_xml, valid_document_name
from backend.validators.models import Observation, Severity, Source, Warning

CAP = "{urn:oasis:names:tc:emergency:cap:1.2}"
ATOM = "{http://www.w3.org/2005/Atom}"
SEVERITY = {
    "Minor": Severity.LOW,
    "Moderate": Severity.MEDIUM,
    "Severe": Severity.HIGH,
    "Extreme": Severity.CRITICAL,
}
CHMI_LEVEL = {"Moderate": "Nízký stupeň ČHMÚ", "Severe": "Vysoký stupeň ČHMÚ", "Extreme": "Extrémní stupeň ČHMÚ"}
LISTED_TIME = re.compile(r"\b\d{2}-[A-Za-z]{3}-\d{4}\s+\d{2}:\d{2}\b")


@dataclass(frozen=True)
class Bulletin:
    observations: list[Observation]
    issued_at: datetime
    complete: bool
    supersedes: list[str]


def latest_cap_url(body: bytes, index_url: str, now: datetime) -> str:
    soup = BeautifulSoup(body, "html.parser")
    candidates = []
    for link in soup.select("a[href]"):
        name = str(link["href"])
        if not valid_document_name(name):
            continue
        timestamp = LISTED_TIME.search(str(link.next_sibling or ""))
        if not timestamp:
            continue
        updated = datetime.strptime(timestamp[0], "%d-%b-%Y %H:%M").replace(tzinfo=UTC)
        if updated <= now:
            candidates.append((updated, name))
    if not candidates:
        raise CollectionError("No dated ČHMÚ CAP bulletin in the official directory")
    return urljoin(index_url, max(candidates)[1])


def cap_text(node, path: str) -> str:
    return (node.findtext("/".join(CAP + part for part in path.split("/"))) or "").strip()


def cap_areas(info, orp: dict) -> tuple[list[str], list[str], list[str]]:
    regions, districts, names = set(), set(), set()
    for area in info.findall(CAP + "area"):
        name = clean_text(cap_text(area, "areaDesc"), 250)
        if name:
            names.add(name)
        for code in area.findall(CAP + "geocode"):
            system, value = cap_text(code, "valueName"), cap_text(code, "value")
            if system == "NUTS3" and re.fullmatch(r"CZ0[0-9A-Z]{2}", value):
                regions.add(value)
            if system == "CISORP" and value in orp:
                regions.add(orp[value]["region"])
                if orp[value]["district"]:
                    districts.add(orp[value]["district"])
    return sorted(regions), sorted(districts), sorted(names)


def parse_bulletin(body: bytes, url: str, source: Source, orp: dict) -> Bulletin:
    root = safe_xml(body)
    if root.tag != CAP + "alert" or not cap_text(root, "sender").lower().endswith("@chmi.cz"):
        raise CollectionError("Unexpected publisher or ČHMÚ CAP document")
    if cap_text(root, "status") != "Actual" or cap_text(root, "scope") != "Public":
        raise CollectionError("Non-public or non-operational CAP bulletin")
    message_type = cap_text(root, "msgType")
    if message_type not in {"Alert", "Update", "Cancel"}:
        raise CollectionError("Unsupported CAP message type")
    bulletin_id, sent = cap_text(root, "identifier"), date_time(cap_text(root, "sent"))
    if not bulletin_id or sent is None:
        raise CollectionError("CAP bulletin identifier or issuance time missing")
    observations = []
    czech_blocks = [info for info in root.findall(CAP + "info") if cap_text(info, "language").lower().startswith("cs")]
    if not czech_blocks and message_type != "Cancel":
        raise CollectionError("CAP bulletin has no Czech information blocks")
    for info in czech_blocks:
        title = clean_text(cap_text(info, "event"))
        raw_level = cap_text(info, "severity")
        event_code = next((cap_text(code, "value") for code in info.findall(CAP + "eventCode") if cap_text(code, "value")), "")
        if not title or title.casefold().startswith(("žádná výstraha", "žádný výhled")):
            continue
        if cap_text(info, "responseType") == "None":
            continue
        if not event_code or raw_level not in SEVERITY:
            raise CollectionError("CAP warning block has no recognised hazard code or level")
        onset = date_time(cap_text(info, "onset"))
        start = onset or date_time(cap_text(info, "effective")) or sent
        end = date_time(cap_text(info, "expires"))
        if end is not None and start >= end:
            continue
        regions, districts, names = cap_areas(info, orp)
        place = f" Zasažené oblasti podle ČHMÚ: {', '.join(names)[:420]}." if names else ""
        warning = Warning(
            issuer="ČHMÚ", source_reference=bulletin_id, valid_from=start, valid_until=end,
            state={"Cancel": "cancelled", "Update": "updated"}.get(message_type, "issued"),
            source_level=CHMI_LEVEL.get(raw_level, raw_level),
            region_ids=regions, district_ids=districts, area_names=names,
            timing_note="Časové okno vychází z CAP onset/effective a expires. Rozsah na mapě je agregovaný.",
        )
        external = identifier(bulletin_id, event_code, title, start.isoformat(), "|".join(names))
        key = identifier(source.id, event_code, start.isoformat(), "|".join(names))
        observations.append(Observation(
            article=article(source, external, title, url, sent, attribution="ČHMÚ, CC BY 4.0"),
            event_key=key, title=title, summary=f"ČHMÚ ve výstražném bulletinu uvádí jev {title.lower()}.{place}",
            kind="official_warning", category="weather-warnings", country="CZ",
            region=regions[0] if len(regions) == 1 else None,
            district=districts[0] if len(districts) == 1 else None,
            geographic_precision="district" if districts else "region" if regions else "unknown",
            severity=SEVERITY[raw_level], authority_confirmed=True, relevance="direct",
            occurred_at=None, source_updated_at=sent, warning=warning, tags=["cap"],
        ))
    references = [item.split(",")[1] for item in cap_text(root, "references").split() if item.count(",") == 2]
    if message_type == "Cancel" and not references:
        raise CollectionError("CAP cancellation does not identify a prior bulletin")
    return Bulletin(observations, sent, message_type == "Alert", references)


def parse_cap(body: bytes, url: str, source: Source, orp: dict) -> list[Observation]:
    return parse_bulletin(body, url, source, orp).observations


def parse_meteoalarm(body: bytes, source: Source) -> list[Observation]:
    root = safe_xml(body)
    if root.tag != ATOM + "feed":
        raise CollectionError("Unexpected MeteoAlarm Atom document")
    groups = defaultdict(list)
    for node in root.findall(ATOM + "entry"):
        identity = cap_text(node, "identifier")
        if identity and cap_text(node, "status") == "Actual" and cap_text(node, "scope") == "Public":
            groups[identity].append(node)
    result = []
    for identity, nodes in groups.items():
        entry = nodes[0]
        level = cap_text(entry, "severity")
        message_type = cap_text(entry, "message_type") or cap_text(entry, "msgType") or "Alert"
        if level not in SEVERITY or message_type not in {"Alert", "Update", "Cancel"}:
            continue
        title = clean_text(cap_text(entry, "event") or entry.findtext(ATOM + "title"))
        sent = date_time(cap_text(entry, "sent") or entry.findtext(ATOM + "updated"))
        start = date_time(cap_text(entry, "onset") or cap_text(entry, "effective")) or sent
        end = date_time(cap_text(entry, "expires"))
        if not title or not sent or (start and end and start >= end):
            continue
        urls = [link.get("href", "") for link in entry.findall(ATOM + "link") if link.get("type") == "application/cap+xml"]
        url = canonical_url(urls[0], {"feeds.meteoalarm.org", "meteoalarm.org", "www.meteoalarm.org"}) if urls else str(source.endpoint)
        names = sorted({clean_text(cap_text(node, "areaDesc"), 120) for node in nodes} - {""})
        reference = cap_text(entry, "references")
        previous = [part.split(",")[1] for part in reference.split() if part.count(",") >= 2]
        event_key = identifier(source.id, previous[0] if previous else identity)
        result.append(Observation(
            article=article(source, identity, title, url, sent, attribution="SHMÚ / MeteoAlarm, CC BY 4.0"),
            event_key=event_key, title=title,
            summary="Slovenský hydrometeorologický ústav vydal meteorologickou výstrahu dostupnou v síti MeteoAlarm.",
            kind="official_warning", category="weather-warnings", country=source.country,
            geographic_precision="unknown", severity=SEVERITY[level], authority_confirmed=True, relevance="contextual",
            source_updated_at=sent, warning=Warning(
                issuer=source.short_name, source_reference=identity, valid_from=start, valid_until=end,
                state={"Cancel": "cancelled", "Update": "updated"}.get(message_type, "issued"),
                source_level=level, area_names=names,
            ), tags=["cap"],
        ))
    return result
