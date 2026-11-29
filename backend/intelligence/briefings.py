from collections import Counter
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from backend.processors.events import is_active
from backend.validators.models import Alert, BriefItem, Briefing, BriefSection, CountPoint, CoveragePoint, Event, Severity, Statistics, Status, Verification, Window

PRAGUE = ZoneInfo("Europe/Prague")
WEIGHT = {key: value for value, key in enumerate((
    Severity.UNKNOWN, Severity.INFORMATIONAL, Severity.LOW, Severity.MEDIUM, Severity.HIGH, Severity.CRITICAL,
))}
PERIODS = [1, 7, 30, 90]


def within(events: list[Event], start: datetime, end: datetime) -> list[Event]:
    return [event for event in events if event.published_at and start <= event.published_at < end]


def statistics(events: list[Event], alerts: list[Alert], now: datetime, collection_started: datetime | None,
               europe: set[str], coverage: list[CoveragePoint]) -> Statistics:
    windows = []
    alert_areas = {alert.event_id: alert.warning.region_ids for alert in alerts}
    for days in PERIODS:
        span = timedelta(days=days)
        current = within(events, now - span, now)
        previous = within(events, now - 2 * span, now - span)
        windows.append(Window(
            days=days, count=len(current), previous_count=len(previous),
            by_category=dict(Counter(event.category for event in current)),
            by_region=dict(Counter(area for event in current for area in (
                alert_areas.get(event.event_id) or ([event.region] if event.region else [])
            ))),
        ))
    today = now.astimezone(PRAGUE).date()
    tally: dict[str, Counter] = {}
    for event in events:
        if event.published_at is None:
            continue
        day = event.published_at.astimezone(PRAGUE).date().isoformat()
        counts = tally.setdefault(day, Counter())
        counts["count"] += 1
        counts["cz"] += event.country == "CZ"
        counts["europe"] += event.country in europe
    points = []
    for offset in range(89, -1, -1):
        day_label = (today - timedelta(days=offset)).isoformat()
        points.append(CountPoint(date=day_label, **tally.get(day_label, {"count": 0})))
    return Statistics(as_of=now, event_total=len(events), windows=windows, daily=points,
                      collection_started_at=collection_started, coverage_daily=coverage)


def build_briefings(events: list[Event], alerts: list[Alert], status: Status, europe: set[str]) -> list[Briefing]:
    now = status.generated_at
    local_now = now.astimezone(PRAGUE)
    daily_start = local_now.replace(hour=0, minute=0, second=0, microsecond=0)
    result = []
    for duration in ("daily", "weekly"):
        start = daily_start if duration == "daily" else now - timedelta(days=7)
        previous_start = start - timedelta(days=1 if duration == "daily" else 7)
        previous_end = now - timedelta(days=1 if duration == "daily" else 7)
        current = within(events, start, now)
        rank = sorted(current, key=lambda event: (WEIGHT[event.severity], event.published_at), reverse=True)
        current_ids = {alert.event_id for alert in alerts if is_active(alert, now)}
        previous_ids = {alert.event_id for alert in alerts if is_active(alert, previous_end)}

        def section(key: str, entries: list[Event]) -> BriefSection:
            return BriefSection(id=key, items=[
                BriefItem(event_id=event.event_id, source_article_ids=[article.article_id for article in event.sources])
                for event in entries[:7]
            ])

        sections = [
            section("top", rank[:4]),
            section("czechia", [event for event in rank if event.country == "CZ"]),
            section("official-alerts", [event for event in events if event.event_id in current_ids]),
            section("cyber", [event for event in rank if event.category == "cyber-security"]),
            section("europe", [event for event in rank if event.country in europe and event.country != "CZ"]),
            section("world", [event for event in rank if event.country not in europe]),
            section("legislation", [event for event in rank if event.category == "legislation" or event.subcategory == "regulation"]),
            section("szs", [event for event in rank if event.category == "state-reserves"]),
            section("changes", [event for event in events if event.revision_history and start <= event.revision_history[-1].at < now]),
            section("uncertain", [event for event in rank if event.verification_status in {
                Verification.SINGLE_SOURCE, Verification.DISPUTED, Verification.UNVERIFIED, Verification.UNKNOWN,
            }]),
            section("guidance", [event for event in rank if event.verification_status == Verification.OFFICIAL and (
                event.category in {"preparedness", "travel-safety"} or event.subcategory == "advisory"
            )]),
        ]
        result.append(Briefing(
            period=duration, start=start, end=now, generated_at=now, last_successful_update=status.last_successful_update,
            event_count=len(current), previous_event_count=len(within(events, previous_start, previous_end)),
            active_alert_count=len(current_ids), previous_alert_count=len(previous_ids),
            healthy_connectors=status.healthy_connectors, total_connectors=status.active_connectors, sections=sections,
        ))
    return result
