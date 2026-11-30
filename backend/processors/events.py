from collections import defaultdict
from datetime import UTC, datetime
from itertools import chain

from backend.collectors.parsing import identifier, normalize
from backend.validators.models import Alert, Category, Event, Model, Observation, Revision, Utc, Verification

OLDEST = datetime.min.replace(tzinfo=UTC)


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


def assemble_events(
    records: list[StoredObservation], categories: list[Category], previous: dict[str, Event], now: datetime,
) -> tuple[list[Event], list[Alert]]:
    groups: dict[str, list[StoredObservation]] = defaultdict(list)
    canonical_index: dict[str, str] = {}
    prior_article_ids = {article.article_id: event.event_id for event in previous.values() for article in event.sources}
    for stored in sorted(records, key=lambda item: (item.first_seen, item.record.article.article_id)):
        observation = stored.record
        key = identifier("event", observation.event_key)
        if not observation.warning and not observation.checked_claim:
            url = str(observation.article.url)
            key = prior_article_ids.get(observation.article.article_id) or canonical_index.setdefault(url, key)
            canonical_index[url] = key
        groups[key].append(stored)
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
        warning = lead.warning
        articles = sorted({record.article.article_id: record.article for record in observations}.values(), key=lambda article: (
            article.published_at or OLDEST, article.article_id,
        ), reverse=True)[:12]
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
