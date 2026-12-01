from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from itertools import chain
import re

from backend.collectors.parsing import canonical_url, identifier, normalize
from backend.validators.models import Alert, Category, Event, Model, Observation, Revision, Utc, Verification

OLDEST = datetime.min.replace(tzinfo=UTC)
REPORT_WINDOW = timedelta(hours=24)
OCCURRENCE_WINDOW = timedelta(minutes=45)
TITLE_NOISE = frozenset("and for from the with that this jako ktere kteri nebo podle pri pro jsou mezi nad pod bez se si".split())


class StoredObservation(Model):
    record: Observation
    first_seen: Utc
    last_seen: Utc


def category_for(observation: Observation, categories: list[Category], fallback: str) -> str:
    available = {item.id for item in categories}
    if observation.category in available:
        return observation.category
    searchable = normalize(f"{observation.title} {observation.summary}")
    matches = [(len(rule), category.id) for category in categories for rule in category.rules if normalize(rule) in searchable]
    return max(matches)[1] if matches else fallback


def verify(observations: list[Observation]) -> tuple[Verification, str]:
    examined = defaultdict(list)
    for observation in observations:
        if observation.checked_claim:
            examined[observation.checked_claim].append(observation)
    for records in examined.values():
        positions = {record.position for record in records}
        if any(record.position == "refutes" and record.authority_confirmed for record in records):
            return Verification.REFUTED, "Posuzované tvrzení příslušná instituce výslovně vyvrátila."
        if "supports" in positions and ("contradicts" in positions or "refutes" in positions):
            return Verification.DISPUTED, "Zdroje uvádějí rozdílné informace ke stejnému tvrzení."
    if any(observation.authority_confirmed and observation.position == "supports" for observation in observations):
        return Verification.OFFICIAL, "Oznámení nebo tvrzení pochází přímo od příslušné instituce."
    for records in examined.values():
        origins = {r.article.origin_group for r in records if r.article.origin_group and r.position == "supports"}
        if len(origins) >= 2:
            return Verification.CORROBORATED, "Stejné doložené tvrzení potvrzují nejméně dva nezávislé původy."
    if len({observation.article.source_id for observation in observations}) == 1:
        return Verification.SINGLE_SOURCE, "K dispozici je jeden zdroj tvrzení."
    if len(observations) > 1:
        return Verification.UNVERIFIED, "Nezávislé potvrzení stejného tvrzení dosud chybí."
    return Verification.UNKNOWN, "Podklady k ověření nejsou dostupné."


@dataclass(frozen=True)
class ReportSignature:
    title: tuple[str, ...]
    words: frozenset[str]
    numbers: tuple[str, ...]
    published: datetime
    occurred: datetime | None
    subcategory: str | None

    def matches(self, other: "ReportSignature") -> bool:
        if abs(self.published - other.published) > REPORT_WINDOW or self.numbers != other.numbers:
            return False
        if self.subcategory and other.subcategory and self.subcategory != other.subcategory:
            return False
        both_dated = self.occurred is not None and other.occurred is not None
        if both_dated and abs(self.occurred - other.occurred) > OCCURRENCE_WINDOW:
            return False
        if self.title == other.title:
            return True
        return both_dated and len(self.words & other.words) / len(self.words | other.words) >= 0.78


def signature(record: Observation) -> ReportSignature | None:
    if record.kind not in {"news", "institutional"} or record.warning or record.checked_claim or "srti" in record.tags:
        return None
    if record.article.published_at is None or not record.country or not (record.district or record.region and record.occurred_at):
        return None
    title = tuple(re.findall(r"[^\W_]+", normalize(record.title)))
    words = frozenset(word for word in title if len(word) >= 3 and word not in TITLE_NOISE and not word.isdecimal())
    if len(words) < 5:
        return None
    return ReportSignature(title, words, tuple(sorted(re.findall(r"\d+", " ".join(title)))),
                           record.article.published_at, record.occurred_at, record.subcategory)


def group_observations(
    records: list[StoredObservation], categories: list[Category], previous: dict[str, Event],
) -> dict[str, list[StoredObservation]]:
    groups: dict[str, list[StoredObservation]] = defaultdict(list)
    canonical_index: dict[str, str] = {}
    key_index: dict[str, str] = {}
    prior_article_ids = {article.article_id: event.event_id for event in previous.values() for article in event.sources}
    report_index: dict[tuple[str | None, str | None, str], dict[str, ReportSignature]] = defaultdict(dict)
    for stored in sorted(records, key=lambda item: (item.first_seen, item.record.article.article_id)):
        record = stored.record
        key = identifier("event", record.event_key)
        if record.warning or record.checked_claim:
            groups[key].append(stored)
            continue
        url = canonical_url(str(record.article.url))
        existing = prior_article_ids.get(record.article.article_id) or key_index.get(key) or canonical_index.get(url)
        match = signature(record)
        if match:
            bucket = (record.country, record.district or record.region, category_for(record, categories, "internal-security"))
            candidates = report_index[bucket]
            if not existing:
                matches = [event_id for event_id, report in candidates.items() if match.matches(report)]
                if len(matches) == 1:
                    existing = matches[0]
            candidates.setdefault(existing or key, match)
        event_id = existing or key
        key_index[key] = canonical_index[url] = event_id
        groups[event_id].append(stored)
    return groups


def assemble_events(
    records: list[StoredObservation], categories: list[Category], previous: dict[str, Event], now: datetime,
) -> tuple[list[Event], list[Alert]]:
    groups = group_observations(records, categories, previous)
    events, alerts = [], []
    for key, items in groups.items():
        evidence = sorted(
            items, key=lambda item: (
                item.record.source_updated_at or item.record.article.published_at or OLDEST, item.last_seen,
                item.record.article.article_id,
            ), reverse=True,
        )
        observations = [item.record for item in evidence]
        lead = observations[0]
        if len({record.event_key for record in observations}) > 1 and not any(record.warning or record.checked_claim for record in observations):
            # A headline match groups coverage. The public title and summary come from the same observation as any official confirmation.
            lead = next((record for record in observations if record.authority_confirmed and record.position == "supports"), lead)
        warning = lead.warning
        articles = sorted({record.article.article_id: record.article for record in observations}.values(), key=lambda article: (
            article.published_at or OLDEST, article.article_id,
        ), reverse=True)
        publisher_ids = {article.source_id for article in articles}
        origins = {article.origin_group for article in articles if article.origin_group}
        verification, reason = verify(observations)
        earlier = previous.get(key)
        last = max(item.last_seen for item in items)
        first = min(item.first_seen for item in items)
        fields = dict(
            title=lead.title, summary=lead.summary,
            category=category_for(lead, categories, "internal-security"), subcategory=lead.subcategory,
            kind=lead.kind, country=lead.country, region=lead.region, district=lead.district,
            geographic_precision=lead.geographic_precision, geometry=lead.geometry,
            occurred_at=lead.occurred_at, published_at=lead.article.published_at, severity=lead.severity,
            verification_status=verification, verification_reason=reason, sources=articles,
            source_count=len(publisher_ids), independent_source_count=len(origins), relevance=lead.relevance,
            tags=sorted(set(chain.from_iterable(record.tags for record in observations))), official_warning=warning is not None,
            valid_from=warning.valid_from if warning else lead.valid_from, valid_until=warning.valid_until if warning else lead.valid_until,
        )
        changes = [name for name, value in fields.items() if earlier and getattr(earlier, name) != value]
        if earlier and warning and warning.state_transition_at and earlier.updated_at < warning.state_transition_at <= now:
            changes.append("warning.state")
        revisions = list(earlier.revision_history) if earlier else []
        if changes:
            revisions.append(Revision(at=now, fields=changes, source_article_ids=[article.article_id for article in articles]))
        updated = now if changes else earlier.updated_at if earlier else first
        event = Event(event_id=key, first_seen_at=first, last_seen_at=max(last, updated), updated_at=updated,
                      revision_history=revisions[-20:], **fields)
        events.append(event)
        if warning:
            alerts.append(Alert(
                alert_id=identifier("alert", key), event_id=key, title=lead.title, summary=lead.summary,
                category=event.category, severity=lead.severity, country=lead.country, warning=warning,
                source=lead.article, published_at=lead.article.published_at,
            ))
    events.sort(key=lambda event: (event.published_at or OLDEST, event.event_id), reverse=True)
    order = {event.event_id: index for index, event in enumerate(events)}
    alerts.sort(key=lambda alert: order[alert.event_id])
    return events, alerts


def is_active(alert: Alert, at: datetime) -> bool:
    warning = alert.warning
    ceased = warning.state in {"cancelled", "superseded"} and (
        warning.state_transition_at is None or warning.state_transition_at <= at
    )
    return not ceased and warning.valid_from is not None and warning.valid_from <= at and (
        warning.valid_until is None or at < warning.valid_until
    )
