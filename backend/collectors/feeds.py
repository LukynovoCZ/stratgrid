from datetime import UTC, datetime
import json
import re
from urllib.parse import urljoin

import feedparser

from backend.collectors.http import CollectionError
from backend.collectors.parsing import article, canonical_url, clean_text, date_time, feed_date, identifier, normalize, safe_feed
from backend.validators.models import Observation, Point, Severity, Source

GDACS = "{http://www.gdacs.org}"
GEORSS = "{http://www.georss.org/georss}"
HAZARDS = {
    "EQ": ("Zemětřesení", "earthquake"), "FL": ("Povodně", "flood"),
    "WF": ("Lesní požár", "wildfire"), "TC": ("Tropická cyklóna", "cyclone"),
    "VO": ("Sopečná aktivita", "volcano"), "DR": ("Sucho", "drought"),
}
IMPACT_LEVEL = {"Green": Severity.LOW, "Orange": Severity.HIGH, "Red": Severity.CRITICAL}
NUCLEAR_TERMS = re.compile(r"jadern|radia[ck]|radioaktiv|radiolog")
INCIDENT_TERMS = re.compile(r"incident|udalost|mimoradn|havarie|radiacni situac|zvysen|unik|utok|ostrelov|pozar|zkousk")


def parse_rss(body: bytes, source: Source) -> list[Observation]:
    safe_feed(body)
    parsed = feedparser.parse(body, resolve_relative_uris=False, sanitize_html=True)
    if not parsed.version:
        raise CollectionError("Unrecognised RSS or Atom feed")
    observations = []
    valid_links = 0
    for entry in parsed.entries:
        title = clean_text(entry.get("title"))
        if not title or not entry.get("link"):
            continue
        try:
            link = urljoin(str(source.homepage), entry.link) if source.id == "sujb-news" else entry.link
            url = canonical_url(link, set(source.allowed_hosts))
        except ValueError:
            continue
        valid_links += 1
        text = normalize(title)
        if source.id == "sujb-news":
            if NUCLEAR_TERMS.search(text) and INCIDENT_TERMS.search(text):
                notice = article(source, entry.get("id", url), title, url, feed_date(entry.get("published_parsed")))
                observations.append(Observation(
                    article=notice, event_key=notice.article_id, title=title,
                    summary="SÚJB informuje k jaderné nebo radiační bezpečnosti. Zjištění, jejich rozsah a čas platnosti uvádí původní zpráva.",
                    kind="institutional", category=source.default_category, relevance="direct", tags=["nuclear-safety"],
                ))
            continue
        if "zranitelnost" in text:
            summary = "NÚKIB zveřejnil veřejné upozornění na zranitelnost. Pokyny k nápravě uvádí původní oznámení."
            subcategory = "advisory"
        elif "zakon" in text or "vyhlask" in text:
            summary = "NÚKIB zveřejnil informaci k pravidlům kybernetické bezpečnosti."
            subcategory = "regulation"
        else:
            summary = "NÚKIB zveřejnil informaci v Portálu NÚKIB. Podrobnosti a doporučení uvádí zdroj."
            subcategory = None
        observations.append(Observation(
            article=article(source, entry.get("id", url), title, url, feed_date(entry.get("published_parsed"))),
            event_key=identifier(source.id, entry.get("id", url)), title=title, summary=summary,
            kind="institutional", category=source.default_category, subcategory=subcategory,
            country=source.country, geographic_precision="country" if source.country else "unknown",
            authority_confirmed=True, relevance="direct", source_updated_at=feed_date(entry["updated_parsed"]) if "updated_parsed" in entry else None,
            tags=["institutional-notice"],
        ))
    if parsed.entries and not valid_links:
        raise CollectionError("No RSS items passed link and title validation")
    return observations


def countries_from_value(raw: str, iso_codes: dict[str, str]) -> str | None:
    raw = raw.strip().upper()
    return iso_codes.get(raw)


def point_value(value: str | None) -> Point | None:
    try:
        latitude, longitude = (float(part) for part in (value or "").split())
        return Point(coordinates=(longitude, latitude))
    except ValueError:
        return None


def parse_gdacs(body: bytes, source: Source, iso_codes: dict[str, str]) -> list[Observation]:
    root = safe_feed(body)
    result = []
    channel = root.find("channel")
    if channel is None or "GDACS" not in (channel.findtext("title") or ""):
        raise CollectionError("Unexpected GDACS publisher")
    for item in channel.findall("item"):
        hazard = item.findtext(GDACS + "eventtype")
        if hazard not in HAZARDS or not item.findtext("guid") or not item.findtext("link"):
            continue
        identity = item.findtext("guid") or ""
        label, subcategory = HAZARDS[hazard]
        place = clean_text(item.findtext(GDACS + "country"), 110)
        country = countries_from_value(item.findtext(GDACS + "iso3") or "", iso_codes)
        level = item.findtext(GDACS + "alertlevel") or ""
        title = f"{label} · {place}" if place else label
        source_title = clean_text(item.findtext("title")) or title
        url = canonical_url(item.findtext("link") or "", {"gdacs.org", "www.gdacs.org"})
        point = point_value(item.findtext(GEORSS + "point"))
        summary = f"GDACS zaznamenal jev „{label.lower()}“ a zveřejnil odhad dopadů. Úroveň GDACS: {level}." if level in IMPACT_LEVEL else f"GDACS zaznamenal jev „{label.lower()}“."
        result.append(Observation(
            article=article(source, identity, source_title, url, date_time(item.findtext("pubDate")),
                            attribution="Global Disaster Awareness and Coordination System, GDACS"),
            event_key=identifier(source.id, identity), title=title, summary=summary,
            kind="measurement", category="natural-hazards", subcategory=subcategory, country=country, geometry=point,
            geographic_precision="estimate" if point else "country" if country else "unknown",
            severity=IMPACT_LEVEL.get(level, Severity.UNKNOWN), relevance="direct" if country == "CZ" else "contextual",
            occurred_at=date_time(item.findtext(GDACS + "fromdate")),
            source_updated_at=date_time(item.findtext(GDACS + "datemodified")), tags=["impact-estimate"],
        ))
    if channel.findall("item") and not result:
        raise CollectionError("No GDACS items passed schema checks")
    return result


def parse_usgs(body: bytes, source: Source) -> list[Observation]:
    feed = json.loads(body)
    if feed.get("type") != "FeatureCollection" or not isinstance(feed.get("features"), list):
        raise CollectionError("Unexpected USGS GeoJSON document")
    result = []
    for feature in feed["features"]:
        meta = feature["properties"]
        if meta.get("net") != "us" or feature["geometry"]["type"] != "Point":
            continue
        title = f"Zemětřesení · {clean_text(meta.get('place'), 120)}".rstrip(" ·")
        identity = feature["id"]
        published = datetime.fromtimestamp(meta["time"] / 1000, UTC)
        result.append(Observation(
            article=article(source, identity, title, canonical_url(meta["url"], {"earthquake.usgs.gov"}), published,
                            attribution="U.S. Geological Survey"),
            event_key=identifier(source.id, identity), title=title,
            summary=f"USGS zaznamenala zemětřesení s magnitudem {meta['mag']}." if meta.get("mag") is not None else "USGS zaznamenala zemětřesení.",
            kind="measurement", category="natural-hazards", subcategory="earthquake",
            geometry=Point(coordinates=feature["geometry"]["coordinates"][:2]), geographic_precision="estimate",
            occurred_at=published, source_updated_at=datetime.fromtimestamp(meta["updated"] / 1000, UTC),
            relevance="contextual", tags=["measured"],
        ))
    return result
