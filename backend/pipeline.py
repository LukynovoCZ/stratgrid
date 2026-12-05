from collections.abc import Callable
from datetime import UTC, datetime, timedelta
import json
import logging
from pathlib import Path
from typing import cast

import httpx
from pydantic import TypeAdapter, ValidationError

from backend.collectors.accreditation import AccreditationCheck, refresh_accreditation
from backend.collectors.http import CollectionError, CollectorClient
from backend.collectors.radiation import STATION_PARSERS, StationHistory, remember_radiation
from backend.collectors.runner import SourceCache, collect, is_warning_source
from backend.configuration import ROOT, load_configuration
from backend.intelligence.briefings import PRAGUE, build_briefings, statistics
from backend.processors.events import StoredObservation, assemble_events
from backend.validators.models import CoveragePoint, Event, Model, Observation, PublicSource, RadiationArea, RadiationStation, Region, Snapshot, SourceMetrics, SourceState, Status, Utc

LOGGER = logging.getLogger(__name__)


class State(Model):
    records: dict[str, StoredObservation] = {}
    sources: dict[str, SourceState] = {}
    cache: dict[str, SourceCache] = {}
    events: dict[str, Event] = {}
    collection_started_at: Utc | None = None
    last_success_at: Utc | None = None
    last_attempt_at: Utc | None = None
    coverage: dict[str, CoveragePoint] = {}
    accreditation: AccreditationCheck = AccreditationCheck()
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


def supersede(state: State, source_id: str, records: list[Observation], cache: SourceCache, now: datetime) -> None:
    active_keys = {record.event_key for record in records}
    references = set(cache.superseded_references)
    for stored in state.records.values():
        record = stored.record
        warning = record.warning
        if record.article.source_id != source_id or not warning or record.event_key in active_keys:
            continue
        if not cache.complete_bulletin and warning.source_reference not in references:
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
        for source in sources:
            state_info = state.sources.get(source.id, SourceState())
            target = timedelta(minutes=max(1, (source.update_target_minutes or settings.poll_target_minutes) - 3))
            due = state_info.last_attempt_at is None or now - state_info.last_attempt_at >= target
            if network and source.connector == "enabled" and (force or due):
                metrics.attempted += 1
                attempted_at = clock()
                state_info.last_attempt_at = attempted_at
                state.last_attempt_at = attempted_at
                cache = state.cache.get(source.id, SourceCache())
                try:
                    records, new_cache = collect(source, client, cache, now, orp, iso_codes, root / "frontend/public/maps")
                    received_at = clock()
                    if records is None:
                        metrics.not_modified += 1
                        for key in new_cache.article_ids:
                            if key in state.records:
                                state.records[key].last_seen = received_at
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
                        if source.method == "cap-directory":
                            supersede(state, source.id, observations, new_cache, received_at)
                        new_cache.article_ids = remember(state, observations[:settings.max_source_items], received_at)
                        state_info.item_count = len(new_cache.article_ids)
                    state.cache[source.id] = new_cache
                    state_info.last_success_at = received_at
                    state_info.availability = "healthy"
                    if source.method == "srti-turtle" or source.method in STATION_PARSERS:
                        state_info.data_updated_at = new_cache.last_document_at
                    if source.method == "roshydromet-daily":
                        state_info.data_date = new_cache.last_document_day
                    state.last_success_at = received_at
                    state.collection_started_at = state.collection_started_at or received_at
                    metrics.successful += 1
                    LOGGER.info("source=%s result=ok items=%d", source.id, state_info.item_count)
                except (CollectionError, ValidationError, ValueError, KeyError, TypeError) as error:
                    state_info.last_error_at = clock()
                    state_info.last_error = str(error)[:120] if isinstance(error, CollectionError) else type(error).__name__
                    state_info.availability = "stale" if state_info.last_success_at else "error"
                    metrics.failed += 1
                    LOGGER.warning("source=%s result=unavailable reason=%s", source.id, state_info.last_error)
            if source.connector == "link_only":
                state_info.availability = "link_only"
            if source.connector == "enabled" and state_info.last_success_at and (
                now - state_info.last_success_at > timedelta(minutes=max(
                    settings.stale_after_minutes, 2 * (source.update_target_minutes or 0)))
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
    active_or_recent = []
    for item in state.records.values():
        article = item.record.article
        if reviewed_urls.get(str(article.url), article.article_id) != article.article_id:
            continue
        warning = item.record.warning
        relevant_at = item.record.article.published_at or item.first_seen
        warning_in_progress = warning and warning.state in {"issued", "updated"} and (
            warning.valid_until is None or warning.valid_until >= now
        )
        if item.record.article.source_id in source_ids and (relevant_at >= threshold or warning_in_progress):
            active_or_recent.append(item)
    active_or_recent.sort(key=lambda item: item.record.article.published_at or item.first_seen, reverse=True)
    active_or_recent = active_or_recent[:settings.max_events * 3]
    state.records = {item.record.article.article_id: item for item in active_or_recent}
    events, alerts = assemble_events(active_or_recent, categories, state.events, now)
    events = events[:settings.max_events]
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
                                            methodology_version=settings.schema_version)
    state.coverage = {day: point for day, point in sorted(state.coverage.items()) if point.last_attempt_at >= threshold}
    stations = [history for _, history in sorted(state.radiation.items()) if history.latest.source_id in source_ids]
    return Snapshot(
        events=events, alerts=alerts, sources=public_sources, status=status, categories=categories, regions=regions,
        statistics=statistics(events, alerts, now, state.collection_started_at, europe, list(state.coverage.values())),
        briefing=build_briefings(events, alerts, status, europe),
        radiation=[history.latest for history in stations],
        radiation_daily=[area for id_, areas in sorted(state.radiation_daily.items()) if id_ in source_ids for area in areas],
        radiation_history={history.latest.id: series for history in stations if (series := history.series())},
    )
