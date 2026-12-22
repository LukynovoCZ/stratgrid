from datetime import UTC, datetime, timedelta

from backend import pipeline
from backend.configuration import ROOT, load_configuration
from backend.pipeline import State, produce
from backend.processors.retention import active_or_recent, retain_events, retain_observations, retain_source


def test_busy_feed_does_not_evict_live_alerts_or_low_volume_publishers():
    now = datetime(2026, 12, 21, 12, tzinfo=UTC)
    state = State.model_validate_json((ROOT / "data/current/initial-state.json").read_bytes())
    snapshot = produce(state, now, network=False)
    event = next(e for e in snapshot.events if e.country == "DE")
    alert = snapshot.alerts[0].model_copy(deep=True)
    alert.warning.state = "issued"
    alert.warning.valid_until = now + timedelta(hours=5)
    warning = next(e for e in snapshot.events if e.event_id == alert.event_id)

    def publication(i):
        row = event.model_copy(deep=True)
        row.sources[0].source_id = "busy"
        row.event_id = str(i)
        row.published_at = now - timedelta(hours=i)
        return row

    recent = publication(1)
    events = [recent, publication(25), publication(26), publication(27), warning, event]
    assert retain_events(events, [alert], 4, now) == [recent, events[1], warning, event]
    assert retain_events(events, [alert], 1, now) == [warning]
    alert.warning.state = "cancelled"
    assert retain_events(events, [alert], 1, now) == [recent]
    assert retain_events(events, [], len(events), now) == events

    records = list(state.records.values())
    german = next(r for r in records if r.record.country == "DE")
    other = next(r for r in records if r.record.country == "CZ" and not r.record.warning)
    assert retain_observations([other, other, other, german], 2, now) == [other, german]


def test_warning_history_never_resurrects_a_cancelled_notice():
    state = State.model_validate_json((ROOT / "data/current/initial-state.json").read_bytes())
    original = next(row for row in state.records.values() if row.record.warning)
    news = next(row for row in state.records.values() if not row.record.warning)
    now = datetime(2026, 12, 21, 12, tzinfo=UTC)
    original.record.warning.state = "issued"
    original.record.warning.valid_until = None
    original.record.source_updated_at = now - timedelta(days=4)
    original.record.article.published_at = original.record.source_updated_at
    cancelled = original.model_copy(deep=True)
    cancelled.record.article.article_id = "withdrawn"
    cancelled.record.source_updated_at = now - timedelta(days=3)
    cancelled.record.warning.state = "cancelled"
    versions = [original, cancelled]
    assert retain_observations(versions, 1, now) == [cancelled]
    assert active_or_recent(versions, now - timedelta(days=2), now) == []
    assert active_or_recent([original], now - timedelta(days=2), now) == [original]
    assert retain_source([news.record, original.record, cancelled.record], 1, now) == [cancelled.record]
    assert retain_source([news.record, original.record], 1, now) == [original.record]


def test_incomplete_warning_feed_remains_flagged_after_not_modified(monkeypatch):
    now = datetime(2026, 12, 21, 12, tzinfo=UTC)
    settings, categories, sources = load_configuration()
    settings.max_source_items = 1
    monkeypatch.setattr(pipeline, "load_configuration", lambda _: (settings, categories, sources))
    baseline = State.model_validate_json((ROOT / "data/current/initial-state.json").read_bytes())
    warning = next(row.record for row in baseline.records.values() if row.record.warning)
    other = warning.model_copy(deep=True)
    other.event_key = "another-warning"
    other.article.article_id = "another-article"
    other.warning.state = "issued"
    other.warning.valid_until = now + timedelta(hours=2)
    responses = iter([[warning, other], None, [other]])
    monkeypatch.setattr(pipeline, "collect", lambda source, client, cache, *args: (next(responses), cache))
    source_id = warning.article.source_id
    for source in sources:
        if source.id != source_id:
            source.connector = "link_only"
    state = State()
    for i, partial in enumerate([True, True, False]):
        snapshot = produce(state, now + timedelta(minutes=31 * i), check_accreditation=False)
        assert snapshot.status.metrics.archive_limited is partial
        assert snapshot.statistics.coverage_daily[-1].methodology_version == settings.methodology_version
        assert state.sources[source_id].availability == ("stale" if partial else "healthy")


def test_omitted_newer_withdrawal_retires_old_notice_without_removing_unchanged_one():
    state = State.model_validate_json((ROOT / "data/current/initial-state.json").read_bytes())
    original = next(row for row in state.records.values() if row.record.warning)
    original.record.warning.state = "issued"
    original.record.warning.valid_until = None
    now = datetime(2026, 12, 21, 12, tzinfo=UTC)
    cache = pipeline.SourceCache(complete_bulletin=True)
    source = original.record.article.source_id
    pipeline.supersede(state, source, [original.record], [], cache, now)
    assert original.record.warning.state == "issued"
    withdrawn = original.record.model_copy(deep=True)
    withdrawn.source_updated_at = now
    withdrawn.warning.state = "cancelled"
    pipeline.supersede(state, source, [withdrawn], [], cache, now)
    assert original.record.warning.state == "superseded"
    assert original.record.warning.state_transition_at == now
