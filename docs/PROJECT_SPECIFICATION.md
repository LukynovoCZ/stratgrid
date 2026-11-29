# STRATGRID project specification

STRATGRID is an independent Czech-first public information platform for security awareness, original source verification, and civil preparedness. It has no governmental affiliation. Public users can read and filter all baseline views without registration. The timezone is Europe/Prague. The initial operating budget is 0 CZK. The proposed MIT licence is pending owner approval.

## First release

| Area | Implementation |
| --- | --- |
| Dashboard | Four indicators, freshness, geographic views, latest records, Czech-first map, charts, brief preview, categories, and revisions |
| Geography | Czechia, Slovakia, Europe, world, 14 Czech regions and 76 Czech districts |
| Data | ČHMÚ and SHMÚ warnings, NÚKIB notices, GDACS estimates, and reviewed Czech public records |
| Source use | Configurable registry, original summaries, direct evidence links, and differentiated coverage |
| Verification | Per-claim status and independent evidence count with an UNKNOWN overall risk assessment |
| Archive | Fuzzy search, combined region/category/period/source/severity filters, timeline, and comparisons |
| Briefing | Daily and weekly evidence-linked outlines and browser print |
| Alerts | Active, upcoming, and historical views, official links, validity, and RSS |
| SZS | Public legal and institutional links and reviewed updates |
| Personalization | LocalStorage, Czech and English interface controls, theme, priorities, filters, and visible modules |
| PWA | Install metadata, local icon set, service worker and cached public resources |
| Static API | Versioned JSON, TypeScript and Pydantic contracts, and deployment validation |

The data model can hold claims from several data producers. The first release limits automation to verified compatible connectors and keeps wider candidate records available in the registry. See the independent [reference review](REFERENCE_REVIEW.md) and the [roadmap](../ROADMAP.md).

## Acceptance and deployment

Build and test on stable Node and Python. Validate schemas and evidence relationships before deployment. Check the dashboard under a project subpath, test mobile navigation and interaction, and run automated accessibility checks in both visual themes. The Pages workflow validates the deployed timestamp. Real remote execution depends on the owner's GitHub repository and Pages configuration.

Interface localization covers navigation, controls, and independently authored explanatory copy. Upstream record titles, article content, and some source terminology retain their publication languages. The app displays verified facts with explicit publication time and geographic precision. It preserves public-only geographic and institutional context for SZS.
