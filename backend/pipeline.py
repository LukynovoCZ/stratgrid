from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
import json
import logging
from pathlib import Path
from typing import cast

import httpx
from pydantic import TypeAdapter

from backend.collectors.accreditation import AccreditationCheck, refresh_accreditation
from backend.collectors.http import CollectionError, CollectorClient
from backend.collectors.media import MediaEdition
from backend.collectors.radiation import STATION_PARSERS, StationHistory, remember_radiation
from backend.collectors.runner import SourceCache, collect, is_warning_source
from backend.configuration import ROOT, load_configuration
from backend.intelligence.briefings import PRAGUE, build_briefings, statistics
from backend.processors.events import StoredObservation, assemble_events
from backend.processors.retention import active_or_recent, retain_events, retain_observations, retain_source
from backend.validators.models import CoveragePoint, Event, MediaMention, Model, Observation, PublicSource, RadiationArea, RadiationStation, Region, Snapshot, Source, SourceMetrics, SourceState, Status, Utc

LOGGER = logging.getLogger(__name__)
SOURCE_ERRORS = (CollectionError, ValueError, LookupError, TypeError, OverflowError, httpx.InvalidURL)


class State(Model):
    records: dict[str, StoredObservation] = {}
    sources: dict[str, SourceState] = {}
    cache: dict[str, SourceCache] = {}
    partial_sources: list[str] = []
    events: dict[str, Event] = {}
    collection_started_at: Utc | None = None
    last_success_at: Utc | None = None
    last_attempt_at: Utc | None = None
    coverage: dict[str, CoveragePoint] = {}
    accreditation: AccreditationCheck = AccreditationCheck()
    media: dict[str, list[MediaMention]] = {}
    radiation: dict[str, StationHistory] = {}
    radiation_daily: dict[str, list[RadiationArea]] = {}


def read_state(path: Path, root: Path = ROOT) -> State:
    baseline = root / "data/current/initial-state.json"
    if path.exists():
        return State.model_validate_json(path.read_bytes())
    return State.model_validate_json(baseline.read_bytes()) if baseline.exists() else State()


def remember(state: State, records: list[Observation], now: datetime) -> list[str]:
    ids = []
    for record in records:
        article_id = record.article.article_id
        stored = state.records.get(article_id)
        if stored and record.source_updated_at and stored.record.source_updated_at and (
            record.source_updated_at < stored.record.source_updated_at
        ):
            continue
        state.records[article_id] = StoredObservation(
            record=record, first_seen=stored.first_seen if stored else now, last_seen=now,
        )
        ids.append(article_id)
    return ids


def supersede(state: State, source_id: str, records: list[Observation], selected: list[Observation],
              cache: SourceCache, now: datetime) -> None:
    active_keys = {record.event_key for record in selected}
    # A replacement beyond the source cap must still retire its older warning.
    omitted = {}
    for record in records:
        stamp = record.source_updated_at or record.article.published_at
        if stamp and record.event_key not in active_keys:
            omitted[record.event_key] = max(stamp, omitted.get(record.event_key, stamp))
    references = set(cache.superseded_references)
    for stored in state.records.values():
        record = stored.record
        warning = record.warning
        if record.article.source_id != source_id or not warning or record.event_key in active_keys:
            continue
        replacement = omitted.get(record.event_key)
        if replacement:
            if replacement <= (record.source_updated_at or record.article.published_at or stored.first_seen):
                continue
        elif not cache.complete_bulletin and warning.source_reference not in references:
            continue
        if warning.state not in {"cancelled", "superseded"} and (not warning.valid_until or now < warning.valid_until):
            warning.state = "superseded"
            warning.state_transition_at = now
            stored.last_seen = now


def produce(
    state: State, now: datetime, *, root: Path = ROOT, network: bool = True, force: bool = False,
    transport: httpx.BaseTransport | None = None, clock: Callable[[], datetime] | None = None,
    check_accreditation: bool = True,
) -> Snapshot:
    clock = clock or (lambda: now)
    settings, categories, sources = load_configuration(root)
    geo = root / "data/geo"
    regions = TypeAdapter(list[Region]).validate_json((geo / "regions.json").read_bytes())
    country_data = json.loads((geo / "countries.json").read_bytes())
    orp = json.loads((geo / "orp.json").read_bytes())
    iso_codes = {country["iso3"]: country["code"] for country in country_data if country.get("iso3")}
    europe = {country["code"] for country in country_data if country["continent"] == "Europe"} | {"CY", "TR"}
    metrics = SourceMetrics()
    public_sources = []
    source_ids = {source.id for source in sources}
    partial_sources = set(state.partial_sources) & source_ids
    curated = root / "config/editorial.json"
    reviewed_urls: dict[str, str] = {}
    if curated.exists():
        editorial = TypeAdapter(list[Observation]).validate_json(curated.read_bytes())
        if any(record.article.source_id not in source_ids for record in editorial):
            raise ValueError("Unregistered publisher in reviewed editorial items")
        eligible = [record for record in editorial if not record.article.published_at or record.article.published_at <= now]
        reviewed_urls = {str(record.article.url): record.article.article_id for record in eligible}
        remember(state, eligible, now)
    with httpx.Client(timeout=settings.network.timeout_seconds, transport=transport) as http:
        client = CollectorClient(settings.network, http)

        def due(source: Source) -> bool:
            if not network or source.connector != "enabled":
                return False
            previous = state.sources.get(source.id)
            target = timedelta(minutes=max(1, (source.update_target_minutes or settings.poll_target_minutes) - 3))
            return force or not previous or not previous.last_attempt_at or now - previous.last_attempt_at >= target

        def fetch_source(source: Source):
            cache = state.cache.get(source.id, SourceCache())
            started = clock()
            try:
                result = collect(source, client, cache, now, orp, iso_codes, root / "frontend/public/maps")
            except SOURCE_ERRORS as error:
                result = error
            return started, clock(), result

        # collect() makes a private copy of each cache. Finish all reads before
        # mutating state, and always merge in registry order, not completion order.
        pending = [source for source in sources if due(source)]
        with ThreadPoolExecutor(max_workers=4) as pool:
            attempts = {source.id: attempt for source, attempt in zip(pending, pool.map(fetch_source, pending), strict=True)}

        for source in sources:
            state_info = state.sources.get(source.id, SourceState())
            if source.id in attempts:
                metrics.attempted += 1
                attempted_at, received_at, result = attempts[source.id]
                state_info.last_attempt_at = attempted_at
                state.last_attempt_at = max(state.last_attempt_at or attempted_at, attempted_at)
                try:
                    if isinstance(result, Exception):
                        raise result
                    records, new_cache = result
                    if records is None:
                        metrics.not_modified += 1
                        for key in new_cache.article_ids:
                            if key in state.records:
                                state.records[key].last_seen = received_at
                    elif isinstance(records, MediaEdition):
                        # A successful edition replaces only links it revisits. Older editions
                        # of a single story must not undo newer matches.
                        prior = {item.id: item for item in state.media.get(source.id, [])
                                 if item.id not in records.seen or item.published_at > records.seen[item.id]}
                        for item in records.matches:
                            prior.setdefault(item.id, item)
                        state.media[source.id] = sorted(
                            prior.values(), key=lambda item: (item.published_at, item.id), reverse=True,
                        )[:settings.max_source_items]
                        state_info.data_updated_at = new_cache.last_document_at
                        state_info.item_count = len(records.matches)
                    elif source.method in STATION_PARSERS:
                        readings = cast(list[RadiationStation], records)
                        remember_radiation(state.radiation, readings, received_at)
                        state.radiation = {
                            key: history for key, history in state.radiation.items()
                            if history.latest.measured_at >= now - timedelta(days=7)
                        }
                        state_info.item_count = len({reading.id for reading in readings})
                    elif source.method == "roshydromet-daily":
                        state.radiation_daily[source.id] = cast(list[RadiationArea], records)
                        state_info.item_count = len(records)
                    else:
                        metrics.received += len(records)
                        observations = [
                            record for record in cast(list[Observation], records) if str(record.article.url) not in reviewed_urls
                            and (not record.article.published_at or record.article.published_at <= now + timedelta(minutes=5))
                        ]
                        observations.sort(key=lambda record: record.article.published_at or datetime.min.replace(tzinfo=UTC), reverse=True)
                        selected = retain_source(observations, settings.max_source_items, received_at)
                        if is_warning_source(source):
                            supersede(state, source.id, observations, selected, new_cache, received_at)
                        if len(selected) < len(observations):
                            partial_sources.add(source.id)
                        else:
                            partial_sources.discard(source.id)
                        new_cache.article_ids = remember(state, selected, received_at)
                        state_info.item_count = len(new_cache.article_ids)
                    state.cache[source.id] = new_cache
                    state_info.last_success_at = received_at
                    state_info.availability = "healthy"
                    if source.method == "srti-turtle" or source.method in STATION_PARSERS:
                        state_info.data_updated_at = new_cache.last_document_at
                    if source.method == "roshydromet-daily":
                        state_info.data_date = new_cache.last_document_day
                    state.last_success_at = max(state.last_success_at or received_at, received_at)
                    state.collection_started_at = min(state.collection_started_at or received_at, received_at)
                    metrics.successful += 1
                    LOGGER.info("source=%s result=ok items=%d", source.id, state_info.item_count)
                except SOURCE_ERRORS as error:
                    state_info.last_error_at = received_at
                    state_info.last_error = str(error)[:120] if isinstance(error, CollectionError) else type(error).__name__
                    state_info.availability = "stale" if state_info.last_success_at else "error"
                    metrics.failed += 1
                    LOGGER.warning("source=%s result=unavailable reason=%s", source.id, state_info.last_error)
            if is_warning_source(source) and source.id in partial_sources and state_info.availability == "healthy":
                state_info.availability = "stale"
            if source.connector == "link_only":
                state_info.availability = "link_only"
            if source.connector == "enabled" and state_info.last_success_at and (
                now - state_info.last_success_at > timedelta(minutes=max(
                    settings.stale_after_minutes, 2 * (source.update_target_minutes or 0)))
            ):
                state_info.availability = "stale"
            if source.method == "media-rss" and state_info.availability == "healthy" and (
                state_info.data_updated_at is None or
                now - state_info.data_updated_at > timedelta(hours=source.content_max_age_hours or 72)
            ):
                state_info.availability = "stale"
            if source.method == "srti-turtle" and state_info.availability == "healthy" and (
                state_info.data_updated_at is None
                or now - state_info.data_updated_at > timedelta(minutes=settings.stale_after_minutes)
            ):
                state_info.availability = "stale"
            if source.method in STATION_PARSERS and state_info.availability == "healthy" and (
                state_info.data_updated_at is None or now - state_info.data_updated_at > timedelta(hours=3)
            ):
                state_info.availability = "stale"
            if source.method == "roshydromet-daily" and state_info.availability == "healthy" and (
                state_info.data_date is None or state_info.data_date < now.date() - timedelta(days=2)
            ):
                state_info.availability = "stale"
            state.sources[source.id] = state_info
            public_sources.append(PublicSource(**source.model_dump(), **state_info.model_dump()))
        if network and check_accreditation:
            state.accreditation = refresh_accreditation(client, state.accreditation, clock())

    now = clock()
    threshold = now - timedelta(days=settings.archive_days * 2)
    state.partial_sources = sorted(partial_sources)
    eligible_records = []
    for item in state.records.values():
        article = item.record.article
        if reviewed_urls.get(str(article.url), article.article_id) != article.article_id:
            continue
        if article.source_id in source_ids:
            eligible_records.append(item)
    recent = active_or_recent(eligible_records, threshold, now)
    recent.sort(key=lambda item: item.record.article.published_at or item.first_seen, reverse=True)
    retained = retain_observations(recent, settings.max_events * 3, now)
    state.records = {item.record.article.article_id: item for item in retained}
    events, alerts = assemble_events(retained, categories, state.events, now)
    metrics.archive_limited = bool(partial_sources) or len(retained) < len(recent) or len(events) > settings.max_events
    events = retain_events(events, alerts, settings.max_events, now)
    state.events = {event.event_id: event for event in events}
    alerts = [alert for alert in alerts if alert.event_id in state.events]
    metrics.published = len(events)
    warning_sources = [source for source in public_sources if is_warning_source(source)]
    status = Status(
        generated_at=now, last_successful_update=state.last_success_at, last_attempt_at=state.last_attempt_at,
        poll_target_minutes=settings.poll_target_minutes, stale_after_minutes=settings.stale_after_minutes,
        active_connectors=sum(source.connector == "enabled" for source in public_sources),
        healthy_connectors=sum(source.connector == "enabled" and source.availability == "healthy" for source in public_sources),
        warning_connectors=len(warning_sources),
        healthy_warning_connectors=sum(source.availability == "healthy" for source in warning_sources),
        metrics=metrics,
        accreditation=state.accreditation.status,
    )
    if state.last_attempt_at and (metrics.attempted or not state.coverage):
        day = state.last_attempt_at.astimezone(PRAGUE).date().isoformat()
        state.coverage[day] = CoveragePoint(date=day, last_attempt_at=state.last_attempt_at,
                                            enabled=status.active_connectors, healthy=status.healthy_connectors,
                                            methodology_version=settings.methodology_version)
    state.coverage = {day: point for day, point in sorted(state.coverage.items()) if point.last_attempt_at >= threshold}
    # Apply retention even on 304 and failure. Do not mix topic matches with incident statistics.
    enabled_media = {source.id for source in sources if source.method == "media-rss" and source.connector == "enabled"}
    state.media = {
        source_id: [item for item in items if now - timedelta(days=30) <= item.published_at <= now
                    and str(item.url) not in reviewed_urls][:settings.max_source_items]
        for source_id, items in state.media.items() if source_id in enabled_media
    }
    # Prefer a reachable station when several outlets carry the same programme ID.
    healthy = {source.id for source in public_sources if source.availability == "healthy"}
    syndicated = {item.id: item for source_id in sorted(state.media, key=lambda key: (key in healthy, key))
                  for item in reversed(state.media[source_id])}
    by_url = {item.url: item for item in syndicated.values()}
    stations = [history for _, history in sorted(state.radiation.items()) if history.latest.source_id in source_ids]
    return Snapshot(
        events=events, alerts=alerts, sources=public_sources, status=status, categories=categories, regions=regions,
        statistics=statistics(events, alerts, now, state.collection_started_at, europe, list(state.coverage.values())),
        briefing=build_briefings(events, alerts, status, europe),
        media=sorted(by_url.values(), key=lambda item: (item.published_at, item.id), reverse=True),
        radiation=[history.latest for history in stations],
        radiation_daily=[area for id_, areas in sorted(state.radiation_daily.items()) if id_ in source_ids for area in areas],
        radiation_history={history.latest.id: series for history in stations if (series := history.series())},
    )
