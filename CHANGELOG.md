# Changelog

## Unreleased

- Added separate category presets, on-demand radiation readings on the dashboard, German station summaries and cross-border saved places shared by both maps.
- Added a linked European coverage table, headline context labels, shareable media filters and local per-edition read marks. Added separate deletion controls for browser data.

- Added Czech, German and European media monitoring with eight publisher feeds and one police feed, source filters, original links and a separate unverified topic index.
- Added direct checks for delayed data, missing measurements, warning coverage and source failures. The issue list remains reachable from the status indicator.

- Fit map bounds after display rotation while retaining a manually chosen zoom. Avoid overlapping place names, prioritize readings and provide a shortcut to older mapped reports when a time window is empty.
- Reduced initial transfer by loading dashboard data early, using regional borders and deferring search, charting and other routes. Added versioned offline assets and lightweight status checks.
- Added quick category switches, map period selection, a source search and a filter for automated feeds needing attention. Kept previously loaded data visible during a failed update.
- Aligned radiation filters across station values, regional summaries and markers. Added retries and reuse of validated data within a release.
- Added inclusive Prague date filters to the archive, publisher search and consistent rolling comparisons around daylight saving changes.
- Parallelized independent collectors with shared host pacing. Updated retention to preserve warnings and reports from smaller publishers. Marked limited coverage and versioned the methodology separately from the API.

- Added civilian MonRaS stations in Czechia, Finnish STUK data, per-network summaries and a 24-hour station chart.
- Centered radiation on Czechia by default, added cross-border location selection and kept older observations visible with their timestamps.
- Placed documented German reports within federal states on the situation map and included those areas in pin searches.
- Added a European radiation map with comparable hourly values from BfS and PAA, a separate dated western Russian summary, and a north/south comparison for Poland.
- Hid weather warnings and transport by default while retaining user controls.
- Audited the source registry, verified the automated parsers, and repaired the IAEA and UNODA reference links.
- Added radiation measurements below Alerts, a cross-border map layer, and German BfS hourly station data with freshness, background and review indicators.
- Added a nuclear and radiological safety category, SÚJB RSS collection, international reference sources and the reviewed Sarov case.
- Added local category switches to the dashboard, news, archive, map and alerts.

- Added an SZS archive of documented past assessed events, including the status of an unconfirmed past announcement.
- Consolidated Czech municipal notice sources under the national MUNIPOLIS public noticeboard.
- Added the DIA newsroom to the public source registry.

- Added individual ARES business register links to the SZS accreditation overview.

- Added Echo24 and Blesk.cz as Czech editorial sources.

- Added the Germany overview and a Czech, German and European violent crime monitor with source filters.
- Highlighted rapid growth in independently sourced event coverage across two 24-hour windows.
- Added tracking of the Ministry's accreditation register every 14 days and legal resources for existing licence holders.
- Grouped closely matching incident reports with documented time and location while keeping their citations and verification separate.
- Linked the official SZS accreditation register and public preparedness guides by scenario.
- Clarified SRTI snapshot freshness and linked to the Czech Police traffic map for current information.
- Added a map pin and local destination search for cross-border views within 150 or 200 km.
- Added country selection to the archive, news, map, alerts, and trends.
- Enabled the public ŘSD / NDIC SRTI snapshot with administrative-area aggregation and source-version freshness.

## 0.1.0 — 2026-11-29

- Added STRATGRID public dashboard, original brand, Czech and English UI, themes, and local preferences.
- Added the regional map, official warnings, source citations, evidence history, archive, trends, briefings, SZS, and RSS.
- Added CAP/Atom/RSS connectors, verified geographic catalogs, bounded HTTP collection, and validated static API files.
- Added source health and availability audits, QA fixtures, browser checks, and GitHub Pages automation.
