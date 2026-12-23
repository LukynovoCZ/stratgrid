from datetime import UTC, date, datetime, timedelta
from enum import StrEnum
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, HttpUrl, model_validator


def as_utc(value: datetime) -> datetime:
    if value.utcoffset() is None:
        raise ValueError("A timezone is required")
    return value.astimezone(UTC)


Utc = Annotated[datetime, AfterValidator(as_utc)]
Identifier = Annotated[str, Field(min_length=1, max_length=180, pattern=r"^[a-zA-Z0-9_.:-]+$")]
Title = Annotated[str, Field(min_length=1, max_length=180)]
Summary = Annotated[str, Field(min_length=1, max_length=660)]
CountryCode = Annotated[str, Field(pattern=r"^[A-Z]{2}$")]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", validate_assignment=True)


class Severity(StrEnum):
    INFORMATIONAL = "INFORMATIONAL"
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"
    UNKNOWN = "UNKNOWN"


class Verification(StrEnum):
    OFFICIAL = "OFFICIAL"
    CORROBORATED = "CORROBORATED"
    SINGLE_SOURCE = "SINGLE_SOURCE"
    UNVERIFIED = "UNVERIFIED"
    DISPUTED = "DISPUTED"
    REFUTED = "REFUTED"
    UNKNOWN = "UNKNOWN"


Precision = Literal["country", "region", "district", "municipality", "estimate", "unknown"]
EventKind = Literal["official_warning", "institutional", "news", "measurement"]
Availability = Literal["healthy", "stale", "error", "pending", "link_only"]


class Point(Model):
    type: Literal["Point"] = "Point"
    coordinates: tuple[float, float]

    @model_validator(mode="after")
    def bounds(self) -> "Point":
        longitude, latitude = self.coordinates
        if not (-180 <= longitude <= 180 and -90 <= latitude <= 90):
            raise ValueError("Coordinates must be finite WGS84 longitude and latitude")
        return self


class Localized(Model):
    cs: str
    en: str


class Category(Model):
    id: Identifier
    name: Localized
    description: Localized
    icon: Identifier
    color: Annotated[str, Field(pattern=r"^#[0-9A-Fa-f]{6}$")]
    subcategories: list[Identifier] = []
    rules: list[str]


SourceLanguage = Literal["cs", "de", "en", "fi", "pl", "sk", "multiple"]


class Source(Model):
    id: Identifier
    name: str
    short_name: str
    type: Literal["primary", "secondary", "measurement", "aggregator"]
    homepage: HttpUrl
    endpoint: HttpUrl | None = None
    method: Literal["cap-directory", "media-rss", "rss", "gdacs-rss", "meteoalarm-atom", "usgs-geojson", "srti-turtle", "bfs-wfs",
                    "paa-wfs", "monras-wfs", "stuk-wfs", "roshydromet-daily", "manual"]
    languages: list[SourceLanguage]
    coverage: list[str]
    monitoring_topics: list[Identifier] = []
    update_target_minutes: int | None = Field(default=None, ge=30)
    terms_url: HttpUrl | None = None
    usage: str
    license: str | None = None
    connector: Literal["enabled", "candidate", "link_only"]
    source_trust: Literal["authoritative", "attributed", "unassessed"]
    origin_group: Identifier | None = None
    default_category: Identifier | None = None
    country: CountryCode | None = None
    allowed_hosts: list[str] = []
    endpoint_checked_at: Utc | None = None
    content_max_age_hours: int | None = Field(default=None, ge=1, le=720)

    @model_validator(mode="after")
    def enabled_requires_endpoint(self) -> "Source":
        if self.connector == "enabled" and (
            self.endpoint is None or self.method == "manual" or self.endpoint.host not in self.allowed_hosts
        ):
            raise ValueError("An enabled connector requires an allowlisted endpoint and adapter")
        return self


class SourceState(Model):
    availability: Availability = "pending"
    last_success_at: Utc | None = None
    data_updated_at: Utc | None = None
    data_date: date | None = None
    last_attempt_at: Utc | None = None
    last_error_at: Utc | None = None
    last_error: str | None = None
    item_count: int = Field(default=0, ge=0)


class PublicSource(Source, SourceState):
    pass


class MediaTopic(Model):
    id: Identifier
    category: Identifier
    name: Localized


ContextText = Annotated[str, Field(strict=True, min_length=1, max_length=32, pattern=r"^\p{L}+(?:[ -]\p{L}+)*$")]


class MediaContext(Localized):
    """Short vocabulary entries assigned by the collector, with no free-form feed text."""

    cs: ContextText
    en: ContextText


class MediaMention(Model):
    """A topic match with a direct citation, distinct from a confirmed incident."""

    id: Identifier
    source_id: Identifier
    url: HttpUrl
    published_at: Utc
    topics: list[MediaTopic] = Field(min_length=1, max_length=4)
    countries: list[CountryCode] = Field(max_length=8)
    context: list[MediaContext] = Field(default_factory=list, strict=True, max_length=3)
    verification_status: Literal["UNVERIFIED"] = "UNVERIFIED"


class SourceArticle(Model):
    article_id: Identifier
    source_id: Identifier
    url: HttpUrl
    title: Title
    published_at: Utc | None
    origin_group: Identifier | None = None
    source_language: SourceLanguage
    attribution: str | None = None


class Warning(Model):
    issuer: str
    source_reference: str
    valid_from: Utc | None
    valid_until: Utc | None
    state: Literal["issued", "updated", "cancelled", "superseded"]
    source_level: str
    region_ids: list[Identifier] = []
    district_ids: list[Identifier] = []
    area_names: list[str] = []
    timing_note: str | None = None
    state_transition_at: Utc | None = None

    @model_validator(mode="after")
    def validity_interval(self) -> "Warning":
        if self.valid_from and self.valid_until and self.valid_from >= self.valid_until:
            raise ValueError("A warning must end after its start")
        return self


class Observation(Model):
    """Normalized evidence. Only controlled adapters or reviewed editorial input create observations."""

    article: SourceArticle
    event_key: Identifier
    title: Title
    summary: Summary
    kind: EventKind
    category: Identifier | None = None
    subcategory: Identifier | None = None
    country: CountryCode | None = None
    region: Identifier | None = None
    district: Identifier | None = None
    geographic_precision: Precision = "unknown"
    geometry: Point | None = None
    occurred_at: Utc | None = None
    source_updated_at: Utc | None = None
    valid_from: Utc | None = None
    valid_until: Utc | None = None
    severity: Severity = Severity.UNKNOWN
    authority_confirmed: bool = False
    checked_claim: Identifier | None = None
    position: Literal["supports", "contradicts", "refutes", "unknown"] = "supports"
    relevance: Literal["direct", "contextual", "unknown"] = "unknown"
    tags: list[Identifier] = []
    warning: Warning | None = None


class Revision(Model):
    at: Utc
    fields: list[str]
    source_article_ids: list[Identifier]


class Event(Model):
    event_id: Identifier
    schema_version: Literal["1.0"] = "1.0"
    title: Title
    summary: Summary
    category: Identifier
    subcategory: Identifier | None
    kind: EventKind
    country: CountryCode | None
    region: Identifier | None
    district: Identifier | None
    geographic_precision: Precision
    geometry: Point | None
    occurred_at: Utc | None
    published_at: Utc | None
    updated_at: Utc
    first_seen_at: Utc
    last_seen_at: Utc
    severity: Severity
    verification_status: Verification
    verification_reason: str
    sources: list[SourceArticle] = Field(min_length=1)
    source_count: int = Field(ge=1)
    independent_source_count: int = Field(ge=0)
    relevance: Literal["direct", "contextual", "unknown"]
    tags: list[Identifier]
    official_warning: bool
    valid_from: Utc | None
    valid_until: Utc | None
    ai_generated: Literal[False] = False
    revision_history: list[Revision]

    @model_validator(mode="after")
    def event_invariants(self) -> "Event":
        if self.first_seen_at > self.last_seen_at or self.updated_at > self.last_seen_at:
            raise ValueError("Inconsistent observation times")
        if self.source_count != len({source.source_id for source in self.sources}):
            raise ValueError("Source count must match distinct publishers")
        origins = {source.origin_group for source in self.sources if source.origin_group}
        if self.independent_source_count != len(origins):
            raise ValueError("Independent count must match known evidence origins")
        if self.official_warning != (self.kind == "official_warning"):
            raise ValueError("Official warning must have the matching record kind")
        if self.geometry and self.kind != "measurement":
            raise ValueError("Only natural hazard measurements may contain point coordinates")
        return self


class Alert(Model):
    alert_id: Identifier
    event_id: Identifier
    title: Title
    summary: Summary
    category: Identifier
    severity: Severity
    country: CountryCode | None
    source: SourceArticle
    warning: Warning
    published_at: Utc | None


class NamedArea(Model):
    id: Identifier
    name: str


class Region(NamedArea):
    districts: list[NamedArea]


class SourceMetrics(Model):
    attempted: int = 0
    successful: int = 0
    failed: int = 0
    not_modified: int = 0
    received: int = 0
    published: int = 0
    archive_limited: bool = False


class AccreditationStatus(Model):
    url: HttpUrl | None = None
    last_attempt_at: Utc | None = None
    last_checked_at: Utc | None = None
    change_detected_at: Utc | None = None
    available: bool = False


class Status(Model):
    schema_version: Literal["1.0"] = "1.0"
    generated_at: Utc
    last_successful_update: Utc | None
    last_attempt_at: Utc | None
    poll_target_minutes: int
    stale_after_minutes: int
    active_connectors: int
    healthy_connectors: int
    warning_connectors: int
    healthy_warning_connectors: int
    metrics: SourceMetrics
    accreditation: AccreditationStatus | None = None
    risk_assessment: Literal["UNKNOWN"] = "UNKNOWN"
    timezone: Literal["Europe/Prague"] = "Europe/Prague"


class CountPoint(Model):
    date: str
    count: int
    cz: int = 0
    europe: int = 0


class Window(Model):
    days: float
    count: int
    previous_count: int
    by_category: dict[str, int]
    by_region: dict[str, int]


class CoveragePoint(Model):
    date: str
    last_attempt_at: Utc
    enabled: int
    healthy: int
    methodology_version: str


class Statistics(Model):
    as_of: Utc
    event_total: int
    windows: list[Window]
    daily: list[CountPoint]
    collection_started_at: Utc | None
    coverage_daily: list[CoveragePoint] = []


class BriefItem(Model):
    event_id: Identifier
    source_article_ids: list[Identifier]


class BriefSection(Model):
    id: Identifier
    items: list[BriefItem]


class Briefing(Model):
    period: Literal["daily", "weekly"]
    start: Utc
    end: Utc
    generated_at: Utc
    last_successful_update: Utc | None
    event_count: int
    previous_event_count: int
    active_alert_count: int
    previous_alert_count: int
    healthy_connectors: int
    total_connectors: int
    sections: list[BriefSection]
    ai_generated: Literal[False] = False


GammaRate = Annotated[float, Field(ge=0, allow_inf_nan=False)]


class RadiationStation(Model):
    id: Identifier
    source_id: Identifier
    name: Title
    country: CountryCode
    geometry: Point
    measured_at: Utc
    dose_usv_h: GammaRate
    validated: bool | None
    source_url: HttpUrl
    statistic: Literal["hourly-mean", "hourly-max", "ten-minute-mean"] = "hourly-mean"
    baseline_usv_h: GammaRate | None = None
    review: bool = False


RadiationHistory = dict[Identifier, Annotated[list[tuple[Utc, GammaRate]], Field(min_length=1, max_length=25)]]


class RadiationArea(Model):
    id: Identifier
    source_id: Identifier
    country: CountryCode
    bounds: tuple[float, float, float, float]
    measured_on: date
    station_count: Annotated[int, Field(ge=3)]
    median_usv_h: GammaRate
    min_usv_h: GammaRate
    max_usv_h: GammaRate
    source_url: HttpUrl

    @model_validator(mode="after")
    def valid_area(self) -> "RadiationArea":
        west, south, east, north = self.bounds
        if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
            raise ValueError("Invalid WGS84 bounds")
        if not self.min_usv_h <= self.median_usv_h <= self.max_usv_h:
            raise ValueError("Invalid observed range")
        return self


class Snapshot(Model):
    schema_version: Literal["1.0"] = "1.0"
    events: list[Event]
    alerts: list[Alert]
    sources: list[PublicSource]
    statistics: Statistics
    briefing: list[Briefing]
    regions: list[Region]
    categories: list[Category]
    status: Status
    media: list[MediaMention] = []
    radiation: list[RadiationStation] = []
    radiation_daily: list[RadiationArea] = []
    radiation_history: RadiationHistory = {}

    @model_validator(mode="after")
    def references(self) -> "Snapshot":
        events = {event.event_id: event for event in self.events}
        sources = {source.id for source in self.sources}
        categories = {category.id for category in self.categories}
        if (
            len(events) != len(self.events)
            or len(sources) != len(self.sources)
            or len(categories) != len(self.categories)
            or len({alert.alert_id for alert in self.alerts}) != len(self.alerts)
            or len({station.id for station in self.radiation}) != len(self.radiation)
            or len({item.id for item in self.media}) != len(self.media)
            or len({item.url for item in self.media}) != len(self.media)
            or len({area.id for area in self.radiation_daily}) != len(self.radiation_daily)
        ):
            raise ValueError("Duplicate public IDs")
        if any(
            event.category not in categories or any(source.source_id not in sources for source in event.sources)
            for event in self.events
        ):
            raise ValueError("Unknown category or article publisher")
        feeds = {s.id: s for s in self.sources if s.method == "media-rss" and s.connector == "enabled"}
        for item in self.media:
            if (item.source_id not in feeds or item.url.scheme != "https"
                    or item.url.host not in feeds[item.source_id].allowed_hosts
                    or item.url.username or item.url.password or item.url.port != 443
                    or item.published_at > self.status.generated_at
                    or any(topic.category not in categories for topic in item.topics)):
                raise ValueError("Invalid media reference, publication time or topic")
        if any(record.source_id not in sources for record in [*self.radiation, *self.radiation_daily]):
            raise ValueError("Unknown radiation publisher")
        observations = {station.id: station.measured_at for station in self.radiation}
        for station_id, series in self.radiation_history.items():
            latest = observations.get(station_id)
            dates = [at for at, _ in series]
            if latest is None or dates != sorted(set(dates)) or dates[-1] > latest or latest - dates[0] > timedelta(hours=24):
                raise ValueError("Invalid radiation history window")
        for alert in self.alerts:
            event = events.get(alert.event_id)
            if not event or not event.official_warning or alert.source not in event.sources:
                raise ValueError("Alert lacks its official event and citation")
        for brief in self.briefing:
            for section in brief.sections:
                for item in section.items:
                    event = events.get(item.event_id)
                    if not event or not set(item.source_article_ids) <= {article.article_id for article in event.sources}:
                        raise ValueError("Briefing contains a dangling evidence reference")
        return self
