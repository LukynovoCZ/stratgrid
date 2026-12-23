from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Callable

from backend.collectors.feeds import parse_gdacs, parse_rss, parse_usgs
from backend.collectors.http import CollectionError, CollectorClient, Download
from backend.collectors.media import MediaEdition, parse_media
from backend.collectors.radiation import STATION_PARSERS, latest_russian_report, paa_window, parse_russian_regions
from backend.collectors.traffic import parse_srti
from backend.collectors.weather import latest_cap_url, parse_bulletin, parse_meteoalarm
from backend.validators.models import Model, Observation, PublicSource, RadiationArea, RadiationStation, Source, Utc


class CacheEntry(Model):
    url: str
    etag: str | None
    modified: str | None


# Parsed matches are kept without the upstream text. A vocabulary change needs
# one fresh copy on the next scheduled read, even when the RSS ETag is unchanged.
MEDIA_REVISION = 2


class SourceCache(Model):
    media_revision: int | None = None
    validators: dict[str, CacheEntry] = {}
    article_ids: list[str] = []
    document_url: str | None = None
    last_document_at: Utc | None = None
    last_document_day: date | None = None
    complete_bulletin: bool = False
    superseded_references: list[str] = []


def collect(
    source: Source, client: CollectorClient, cache: SourceCache, now: datetime, orp: dict, iso_codes: dict, map_dir: Path,
) -> tuple[list[Observation] | MediaEdition | list[RadiationStation] | list[RadiationArea] | None, SourceCache]:
    if source.endpoint is None:
        raise CollectionError("Source has no data endpoint")
    cache = cache.model_copy(deep=True)

    def fetch(url: str, conditional: bool = True) -> Download:
        previous = cache.validators.get(url) if conditional else None
        response = client.fetch(
            url, source.allowed_hosts, etag=previous.etag if previous else None, modified=previous.modified if previous else None,
        )
        cache.validators[url] = CacheEntry(url=response.url, etag=response.etag, modified=response.modified)
        return response

    endpoint = str(source.endpoint)
    if source.method == "media-rss":
        source_document = fetch(endpoint, conditional=cache.media_revision == MEDIA_REVISION)
    elif source.method == "paa-wfs":
        window = paa_window(endpoint, now)
        source_document = fetch(window, conditional=False)
        cache.validators = {window: cache.validators[window]}
    else:
        source_document = fetch(endpoint)
    if source.method == "cap-directory":
        if source_document.body is None:
            if not cache.document_url:
                raise CollectionError("304 without a cached bulletin")
            return None, cache
        bulletin_url = latest_cap_url(source_document.body, source_document.url, now)
        bulletin = fetch(bulletin_url)
        cache.validators = {key: cache.validators[key] for key in (endpoint, bulletin_url)}
        cache.document_url = bulletin_url
        if bulletin.body is None:
            return None, cache
        details = parse_bulletin(bulletin.body, bulletin.url, source, orp)
        if details.issued_at > now + timedelta(minutes=5):
            raise CollectionError("CAP issuance time is in the future")
        if cache.last_document_at and details.issued_at < cache.last_document_at:
            raise CollectionError("CAP directory returned an older bulletin")
        cache.last_document_at = details.issued_at
        cache.complete_bulletin = details.complete
        cache.superseded_references = details.supersedes
        return details.observations, cache
    if source.method == "roshydromet-daily":
        if source_document.body is None:
            if not cache.document_url or not cache.last_document_day:
                raise CollectionError("304 without a cached daily gamma report")
            return None, cache
        day, report_url = latest_russian_report(source_document.body, source_document.url, now.date())
        if cache.last_document_day and day < cache.last_document_day:
            raise CollectionError("Roshydromet catalogue returned an older day")
        report = fetch(report_url)
        cache.validators = {key: cache.validators[key] for key in (endpoint, report_url)}
        cache.last_document_day, cache.document_url = day, report_url
        return (None if report.body is None else parse_russian_regions(report.body, source, day, report.url)), cache
    if source_document.body is None:
        if source.method == "media-rss" and (cache.last_document_at is None or cache.media_revision != MEDIA_REVISION):
            raise CollectionError("304 without a cached media edition")
        return None, cache
    if source.method == "media-rss":
        edition = parse_media(source_document.body, source, now)
        if cache.last_document_at and edition.newest < cache.last_document_at:
            raise CollectionError("Media feed returned an older edition")
        cache.media_revision = MEDIA_REVISION
        cache.last_document_at = edition.newest
        return edition, cache
    if source.method in STATION_PARSERS:
        readings = STATION_PARSERS[source.method](source_document.body, source, now)
        newest = max(station.measured_at for station in readings)
        if cache.last_document_at and newest < cache.last_document_at:
            raise CollectionError("Radiation feed returned an older snapshot")
        cache.last_document_at = newest
        return readings, cache
    parsers: dict[str, Callable[[bytes], list[Observation]]] = {
        "gdacs-rss": lambda body: parse_gdacs(body, source, iso_codes),
        "meteoalarm-atom": lambda body: parse_meteoalarm(body, source),
        "rss": lambda body: parse_rss(body, source),
        "srti-turtle": lambda body: parse_srti(body, source, map_dir),
        "usgs-geojson": lambda body: parse_usgs(body, source),
    }
    if source.method not in parsers:
        raise CollectionError("Connector has no automated parser")
    records = parsers[source.method](source_document.body)
    if source.method == "srti-turtle":
        dates = [record.source_updated_at or record.article.published_at for record in records]
        cache.last_document_at = max((date for date in dates if date and date <= now + timedelta(minutes=5)), default=None)
    return records, cache


def is_warning_source(source: Source | PublicSource) -> bool:
    return source.connector == "enabled" and source.method in {"cap-directory", "meteoalarm-atom"}
