# Collection and trust methodology

STRATGRID describes documented public information. It makes the provenance of every event and briefing item available. Event counts describe monitored datasets and coverage. An overall national risk result is UNKNOWN in this release.

## Verification

| Status | Evidence rule |
| --- | --- |
| OFFICIAL | The competent institution issued the specific statement or notice represented by the record |
| CORROBORATED | At least two identified independent origins explicitly support the same scoped claim |
| SINGLE_SOURCE | One publisher supplies the available evidence |
| UNVERIFIED | Multiple records exist without sufficient independent support for the same claim |
| DISPUTED | Recorded evidence explicitly disagrees about the same claim |
| REFUTED | A competent reviewed source explicitly refutes the scoped claim |
| UNKNOWN | The evidence does not establish a status |

Source trust describes an institution or feed. Verification applies to the particular stated claim. An official source may report an estimate. Its authority applies to what it published. Reports without a known distinct origin contribute no additional independent evidence. Multiple republications of one agency item share one origin group.

Connectors identify reports with stable publisher IDs and canonical source URLs. Updates from a known bulletin or event keep its event key where that identity is available. Reviewed shared claim keys can group independently sourced reporting. String similarity alone provides no evidence of identity or confirmation.

## Severity, relevance, and time

| Severity | Meaning |
| --- | --- |
| INFORMATIONAL | Context or public guidance |
| LOW | Low issuer-defined or model-defined severity |
| MEDIUM | Moderate severity or a yellow meteorological CAP level |
| HIGH | Severe or orange issuer/model level |
| CRITICAL | Extreme or red issuer/model level |
| UNKNOWN | Insufficient mapped evidence for severity |

The source scale remains in warning or impact metadata. ČHMÚ Moderate (yellow) displays its own *nízký stupeň* alongside the normalized MEDIUM class. CAP scope and certainty stay attached to the original source. GDACS estimates are model information, with the provider's level and its original link. A NÚKIB headline can use the word “critical” without an automatic severity mapping in this platform.

Direct relevance requires Czech coverage or a reviewed link to Czechia. Contextual items may come from other countries. A missing field remains null. A timestamp storing the source publication date differs from occurrence, first observation, and latest observation. The differential audit uses normalized fields and their originating article IDs.

An official warning is active inside the interval from valid_from inclusive to valid_until exclusive. The connector uses onset as the start of the hazard window and falls back to effective time, then issued time, according to the publisher's document. A full newer bulletin can supersede an earlier notice. A failed fetch has no effect on the last known valid notice. The UI uses the latest source availability for empty or stale warning states. [ČHMÚ CAP profile](https://opendata.chmi.cz/meteorology/weather/alerts/metadata/Dokumentace_CAP.pdf)

## Geography

České boundaries come from RÚIAN. ČHMÚ CISORP codes use the verified ČSÚ crosswalk. Known district boundaries take priority when marking affected areas. A shaded district means the notice covers at least one participating area there. Natural-hazard coordinates or estimated locations stay attributed to their feed. Security incident records use public administrative areas and contain no exact incident coordinates. [Geodata](data/geo/README.md)

The map pin uses straight-line distance and includes countries whose published boundaries intersect the radius. It matches located reports by distance and Czech administrative reports by area intersection. Country-only records and records without usable position or boundaries stay outside radius results. City lookup and pin placement run locally in the browser. [Geodata](data/geo/README.md)

## Review and statistics

A reviewer can add a short original factual summary and exact official permalink to config/editorial.json. Use a real publication timestamp when one is disclosed. Ignore irrelevant personal, operational, and identifying information from the original article. In the live browser, users can inspect the primary report and its publication metadata.

New reports can join a single matching event when they share the category and a documented district, or share a region with a documented occurrence time. Title matching uses normalized text and matching numbers. Publication times must be within 24 hours. Different titles require high word overlap and documented occurrence times within 45 minutes. Exact-title matches also use the 45-minute check when both records carry occurrence times. Explicit claim groups, alerts, measurements and SRTI records keep their own identity rules. The event keeps its stable ID and individual citations. Title matching groups coverage without establishing independent confirmation. For grouped reports the public summary follows an authoritative observation when one exists.

The dashboard highlights a coverage surge when at least three different publishers contribute reports from different known origins first seen in that event's available evidence over the last 24 hours and the number of new origins is at least two greater and at least twice as high as in the previous 24 hours. An origin contributes once, using its earliest known publication time. Unknown origins and repeated agency or police content add no new origins. The measure describes recorded coverage and leaves event severity and verification independent. Curated violent-crime records use public summaries, coarse locations and direct citations. The monitor covers the selected set of reviewed reports.

Briefings are assembled from event and source IDs with deterministic rules. The daily window starts at Prague midnight. The weekly briefing compares rolling seven-day windows. Trend charts count source publication times. Daily coverage entries show the latest recorded enabled and healthy connector counts alongside the applicable methodology version. Compare volumes with coverage and the collection-start timestamp. Historical values can be sparse after initial deployment or during outages. [Static API](docs/API.md)
## Ambient gamma dose rate

Station values and timestamps are separate from the event archive and from official warnings. A reading older than three hours is marked stale. Missing coverage remains unknown. Data reflect the station's reported hourly average in µSv/h and its upstream validation flag.

The European map displays hourly data in nSv/h, with fixed measurement bands and a separate scale for deviations from each station's background. At wider zooms a marker represents the median of nearby stations that reported within three hours. Unmeasured areas remain uncolored. Poland's two comparison cards split the stations at 52° north and report counts and medians. These bands describe dose rates and are not health thresholds.

Russian summaries use the last published record per location in a dated Roshydromet file. Cells are 3° of longitude by 2° of latitude and need at least three stations. The CSV omits a time zone. The layer shows the publisher's date and summarizes these records separately from recent hourly measurements and their baselines. It covers the displayed part of western Russia and is not an independent verification of conditions there.

The station background is the median of its completed UTC daily medians over the preceding 28 days. It requires at least three days with at least twelve hourly readings each. Background calculations exclude readings explicitly marked provisional. A local review flag requires three consecutive verified hourly values each exceeding the station's background by at least 0.03 µSv/h or 50%, whichever is larger. A group cue requires readings marked for review at two distinct stations within 100 km, with timestamps no more than one hour apart. Both must still be fresh. These are review rules and do not assign a cause or a health risk. Rain can affect several stations simultaneously. [EURDEP frequently asked questions](https://remap.jrc.ec.europa.eu/Help/Faq.aspx)
