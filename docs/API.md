# STRATGRID static API v1

GitHub Pages serves static JSON snapshots. Every path is relative to the site root, including a GitHub project subpath. Upload the complete build to serve the app and its data under the same origin. The browser uses the consolidated dashboard file for release consistency. Static files support HTTP caching according to the host. Dynamic queries, authentication, pagination, and on-demand updates belong to a future service.

| Resource | Shape and meaning |
| --- | --- |
| api/v1/events.json | Array of normalized event records, most recent publication first |
| api/v1/media.json | Array of dated, unverified topic matches and links, newest first. Identical to the dashboard's optional `media` array. |
| api/v1/alerts.json | Array of official warning records, with issuer, publication and validity metadata |
| api/v1/sources.json | Array of registered source descriptors and latest collection health. For SRTI, data_updated_at records the most recent known source record version. |
| api/v1/statistics.json | Counts and prior comparisons for 24 h, 7, 30 and 90 days, daily buckets and source coverage history |
| api/v1/briefing.json | Deterministic daily and weekly documents with section event and article IDs |
| api/v1/regions.json | Czech NUTS3 catalogue with LAU district IDs |
| api/v1/status.json | Snapshot time, last successful load, last attempt, freshness target, and collection metrics |
| api/v1/articles.json | Unique source citations referenced by event records |
| api/v1/categories.json | Stable category IDs, localized names and classification metadata |
| api/v1/configuration.json | Safe public defaults and baseline map configuration |
| api/v1/dashboard.json | Consolidated v1 object consumed by the frontend |
| api/v1/radiation.json | Latest gamma dose rate per station, reported measurement time, statistic, quality flag, station background and local review flag |
| api/v1/radiation_daily.json | Dated regional gamma summaries from daily Roshydromet files. WGS84 bounds are west, south, east and north. Each cell has the count, median and range of the last reported readings per site. |
| api/v1/radiation_history.json | Station ID keys with ordered UTC timestamp and µSv/h pairs from the 24 hours ending at the latest observation. The series keeps the latest eligible observation in each UTC hour. |
| rss.xml | Latest recorded events with stable GUIDs and links to original publications |
| alerts.xml | Warnings active when the snapshot was generated |

The schema version is 1.0. Entity timestamps are ISO 8601 UTC. Null indicates an unknown value. Point geometry is GeoJSON WGS84 in longitude/latitude order. Czech warning boundaries reference stable region and district identifiers. Keys preserve their identity over routine refreshes. An event carries provenance, verification, independence, relevance, status, severity, and revision fields. A briefing's citations resolve to articles from its referenced events.

Each media item has `id`, `source_id`, HTTPS `url`, UTC `published_at`, `verification_status` fixed to `UNVERIFIED`, `topics` (ID, category ID, Czech and English name) and `countries` (ISO alpha-2 references found in the title). An empty country list means no country was recognized. Optional `context` holds up to three short objects with Czech `cs` and English `en` labels matched against the title. Older snapshots may omit this field. Context labels are vocabulary matches, including possible place references. Items have no incident location or severity. Use `sources.json` for attribution and rights. In a `media-rss` source, `data_updated_at` is the latest dated link seen, `item_count` counts matches in the last parsed edition, and `content_max_age_hours` sets its age limit. The retained index may include matches from several editions. It is bounded to 30 days and 60 matches per feed before cross-feed deduplication. The development snapshot begins with an empty index until the first network collection.

Use `status.json` to check `generated_at` before downloading the dashboard. The dashboard embeds the same generation under `status.generated_at`. Allow for short-lived mismatches during publication and keep the last validated snapshot. Only `last_successful_update` represents a successful source read. Check the relevant individual sources for scope and freshness.

`status.json` includes `metrics.archive_limited` when produced by the current collector. A true value means a per-source, internal observation or public event limit affected the retained data. Older snapshots may omit this flag. A false value offers no guarantee that upstream feeds cover all incidents. Coverage history uses `methodology_version` independently of the schema version.

Events and warnings may outlive their presence in a source feed. Check validity and coverage before interpreting zero active alerts. The publisher's regular target is 30 minutes and the scheduler can delay a run. Use status.generated_at for snapshot generation and last_successful_update for the actual last successful ingestion. Connector-level state is more specific. Duration comparisons overlap only where recorded data is available. [Methodology](../METHODOLOGY.md)

Machine-readable schemas can be obtained from Pydantic model_json_schema, for example:

~~~sh
python -c 'import json; from backend.validators.models import Snapshot; print(json.dumps(Snapshot.model_json_schema(), indent=2))'
~~~

Matching TypeScript interfaces live in [frontend/src/types/data.ts](../frontend/src/types/data.ts). Attribution and license rules follow the original providers. Retain citations and attribution when reusing data. Leave rights-sensitive artifacts with their publishers. [Source registry](../SOURCES.md)

The radiation files are fetched independently of the dashboard. API dose rates and backgrounds use µSv/h. The `statistic` field identifies `hourly-mean`, `hourly-max` or `ten-minute-mean`. A null validation flag means the source supplies no flag. A null background means insufficient samples for the baseline. A review flag reports a recent departure from a station's own background. Daily summaries have the provider's report date. [Methodology](../METHODOLOGY.md#ambient-gamma-dose-rate)
