"""Preserve recent warnings and less frequent publishers within a fixed budget."""

from collections import Counter
from collections.abc import Callable
from datetime import datetime, timedelta

from backend.processors.events import OLDEST, StoredObservation
from backend.validators.models import Alert, Event, Observation, Warning


def open_warning(warning: Warning | None, now: datetime) -> bool:
    return bool(warning and warning.state in {"issued", "updated"} and (
        warning.valid_until is None or warning.valid_until > now
    ))


def _version(record: Observation, seen: datetime) -> tuple[datetime, datetime, str]:
    # Match the order in assemble_events so a dropped revision cannot become the lead.
    return record.source_updated_at or record.article.published_at or OLDEST, seen, record.article.article_id


def retain_source(rows: list[Observation], limit: int, now: datetime) -> list[Observation]:
    """Take current alerts and withdrawals ahead of general news in a newest-first feed."""
    if len(rows) <= limit:
        return rows
    latest: dict[str, Observation] = {}
    for row in rows:
        previous = latest.get(row.event_key)
        if row.warning and (not previous or _version(row, now) > _version(previous, now)):
            latest[row.event_key] = row

    def priority(row: Observation) -> int:
        if not row.warning:
            return 2
        if row is not latest[row.event_key]:
            return 3
        if row.warning.state in {"cancelled", "superseded"}:
            return 0
        return 1 if open_warning(row.warning, now) or row.warning.state == "updated" else 2

    return sorted(rows, key=priority)[:limit]


def _retain[T](rows: list[T], limit: int, describe: Callable[[T], tuple[int, str]]) -> list[T]:
    """Take newest items per publisher in rounds within each priority, maintaining output order."""
    if len(rows) <= limit:
        return rows
    counts: Counter[tuple[int, str]] = Counter()
    ranked = []
    for index, row in enumerate(rows):
        tier, publisher = describe(row)
        ranked.append((tier, counts[tier, publisher], index))
        counts[tier, publisher] += 1
    selected = {i for _, _, i in sorted(ranked)[:limit]}
    return [row for i, row in enumerate(rows) if i in selected]


def _tier(warning: Warning | None, published: datetime | None, now: datetime) -> int:
    if open_warning(warning, now):
        return 0
    return 1 if published and published >= now - timedelta(days=1) else 2


def latest_warnings(rows: list[StoredObservation]) -> dict[str, StoredObservation]:
    latest: dict[str, StoredObservation] = {}
    for row in rows:
        if row.record.warning:
            old = latest.get(row.record.event_key)
            if not old or _version(row.record, row.last_seen) > _version(old.record, old.last_seen):
                latest[row.record.event_key] = row
    return latest


def active_or_recent(rows: list[StoredObservation], threshold: datetime, now: datetime) -> list[StoredObservation]:
    latest = latest_warnings(rows)

    def keep(row: StoredObservation) -> bool:
        if row.record.warning:
            head = latest[row.record.event_key]
            if head is row and open_warning(head.record.warning, now):
                return True
            if (head.record.article.published_at or head.first_seen) < threshold:
                return False
        return (row.record.article.published_at or row.first_seen) >= threshold

    return [row for row in rows if keep(row)]


def retain_observations(rows: list[StoredObservation], limit: int, now: datetime) -> list[StoredObservation]:
    if len(rows) <= limit:
        return rows
    latest = latest_warnings(rows)

    def rank(row: StoredObservation) -> tuple[int, str]:
        record = row.record
        previous = record.warning and latest[record.event_key] is not row
        tier = 3 if previous else _tier(record.warning, record.article.published_at, now)
        return tier, record.article.source_id

    return _retain(rows, limit, rank)


def retain_events(events: list[Event], alerts: list[Alert], limit: int, now: datetime) -> list[Event]:
    warnings = {alert.event_id: alert.warning for alert in alerts}
    return _retain(events, limit, lambda event: (
        _tier(warnings.get(event.event_id), event.published_at, now), event.sources[0].source_id,
    ))
