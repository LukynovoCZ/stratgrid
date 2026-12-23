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

The map pin uses straight-line distance and includes countries whose published boundaries intersect the radius. It matches located reports by distance and Czech or German administrative reports by area intersection. Country-only records and records without usable position or boundaries stay outside radius results. City lookup and pin placement run locally in the browser. [Geodata](data/geo/README.md)

## Review and statistics

A reviewer can add a short original factual summary and exact official permalink to config/editorial.json. Use a real publication timestamp when one is disclosed. Ignore irrelevant personal, operational, and identifying information from the original article. In the live browser, users can inspect the primary report and its publication metadata.

New reports can join a single matching event when they share the category and a documented district, or share a region with a documented occurrence time. Title matching uses normalized text and matching numbers. Publication times must be within 24 hours. Different titles require high word overlap and documented occurrence times within 45 minutes. Exact-title matches also use the 45-minute check when both records carry occurrence times. Explicit claim groups, alerts, measurements and SRTI records keep their own identity rules. The event keeps its stable ID and individual citations. Title matching groups coverage without establishing independent confirmation. For grouped reports the public summary follows an authoritative observation when one exists.

The dashboard highlights a coverage surge when at least three different publishers contribute reports from different known origins first seen in that event's available evidence over the last 24 hours and the number of new origins is at least two greater and at least twice as high as in the previous 24 hours. An origin contributes once, using its earliest known publication time. Unknown origins and repeated agency or police content add no new origins. The measure describes recorded coverage and leaves event severity and verification independent. Curated violent-crime records use public summaries, coarse locations and direct citations. The monitor covers the selected set of reviewed reports.

Briefings are assembled from event and source IDs with deterministic rules. The daily window starts at Prague midnight. The weekly briefing compares rolling seven-day windows. Trend charts count source publication times. Daily coverage entries show the latest recorded enabled and healthy connector counts alongside the applicable methodology version. Compare volumes with coverage and the collection-start timestamp. Historical values can be sparse after initial deployment or during outages. [Static API](docs/API.md)

## Media leads

The [topic rules](config/media.yaml) match normalized Czech, German and English headlines. Up to four labels describe each match. The publisher, timestamp and link let readers check the context. A controlled bilingual vocabulary adds up to three contextual labels in order of mention. Place, topic and context matches describe text in a headline. A city name alone cannot establish that an event affected a nuclear facility. Increment `MEDIA_REVISION` in the runner for changes that need a new copy of the feed. Collection still respects the polling interval. The monitor drops recognized drills, appeals and excluded credits. A keyword can match commentary or historical reporting. A feed with no matches does not establish that an area is safe.

Czech and German views include their local publishers and explicit mentions in other feeds. The mention filter checks selected place names and country references, including some regions. The Europe view combines the monitored feeds. Neither publisher location nor a place mentioned in a title establishes the site of an incident. The monitor never creates coordinates or severity estimates.

Every match stays `UNVERIFIED`, including matches in agency headlines. Editorial review is a separate step. The index contributes no incidents, alerts, briefing claims, surge signals or independent confirmations. Identical links and shared Saxon programme IDs collapse to one entry. Different links may still discuss one incident. Reviewed links leave the index.

The collector inspects up to 300 feed entries and retains up to 60 matches per source for 30 days. A correction can remove a match when its link or shared ID reappears. A failed request or an unchanged response preserves previous matches within those limits. Freshness uses the time of the last successful read and the newest valid dated link, including links without a topic match. Each has a separate threshold. On a stale feed, use the direct link to check for later developments.

The European media table counts each link once per matching topic and area in the selected rolling window. The same link can match several cells. The total counts distinct visible links, including topics outside the five highlighted rows. Counts include reviewed links. The separate unread tile covers the selected area and the preferred time range capped at 30 days. The availability row counts the automated feeds assigned to each area. A dash indicates missing coverage when there are neither matches nor fresh local feeds.

## Retention and coverage changes

Methodology 1.1 replaces simple newest-first truncation. Each source contributes up to 60 observations per batch. Warning withdrawals and latest open warnings take priority over ordinary feed items. A partially retained warning feed stays marked stale until a complete refresh. A response indicating unchanged content preserves the previous completeness flag.

The internal history holds up to 3,600 observations. The public snapshot holds up to 1,200 events. Both give priority to open and upcoming notices, then publications within 24 hours, then older records. Within each tier the first record from each publisher precedes its second, in publication order. A grouped event uses its first cited publisher for this purpose. Earlier warning revisions rank after current records so a cancelled version cannot be displaced by its older issue. The public list retains its chronological ordering.

Coverage history records the latest methodology version for each collection day in Prague. A change in the mix of retained sources may change counts with no change in underlying risk. The archive cannot reconstruct records already lost to earlier limits.

## Ambient gamma dose rate

Station observations preserve their reported statistic and timestamp and are published in separate radiation files. BfS and PAA report hourly means, MonRaS reports hourly maxima and STUK reports ten-minute means. Each station history uses a single statistic and retains its provider's validation flag when supplied.

The European map opens over Czechia and allows a destination or pin within the mapped area. It displays the latest station values in nSv/h. Markers older than three hours retain their timestamps and receive a separate style. Medians use stations from the same network and freshness class. Country cards use recent values or a labeled older sample when fresh observations are unavailable. Poland's two comparison cards split the stations at 52° north. Colors describe dose rates. Coverage and measurement statistics vary across networks.

Russian summaries use the last published record per location in a dated Roshydromet file. Cells are 3° of longitude by 2° of latitude and need at least three stations. The CSV omits a time zone. The layer shows the publisher's date and summarizes these records separately from recent hourly measurements and their baselines. It covers the displayed part of western Russia and is not an independent verification of conditions there.

The 24-hour station chart uses the latest eligible observation in each UTC hour and displays gaps when samples are missing. The station background is the median of its completed UTC daily medians over the preceding 28 days. It requires at least three days with at least twelve hourly samples each. Background calculations exclude readings explicitly marked provisional. A local review flag requires three consecutive verified hourly values each exceeding the station's background by at least 0.03 µSv/h or 50%, whichever is larger. A group cue requires fresh flagged readings at two distinct stations within 100 km, with timestamps no more than one hour apart. Review the provider's assessment for the cause and health implications. Rain can affect several stations simultaneously. [EURDEP frequently asked questions](https://remap.jrc.ec.europa.eu/Help/Faq.aspx)
