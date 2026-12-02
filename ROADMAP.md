# Roadmap

## 0.1

- Czech-first core, map, alerts, archive, source registry, status, deterministic briefings, SZS information, local preferences, and static v1 files.
- The destination map supports city search, manual pin placement, and 150 or 200 km cross-border event filters.
- The pipeline groups closely matching reports with documented time and geography while preserving individual citations.
- The dashboard includes Germany and highlights short-term gains in independent coverage. The violent crime monitor has Czech, German and European views, with links to reviewed sources.
- The SZS module checks the public accreditation register every 14 days and links to legal resources for existing licence holders.
- Real collection from public CAP, RSS, and Atom connectors.
- Build, fixture tests, Playwright checks, and Pages workflows.

## After operational validation

- Extend Czech public safety, travel, weather, and transport coverage after data terms review.
- Evaluate the subscribed NDIC DATEX II feed for fresh road records after confirming redistribution terms and the push delivery architecture.
- Expand the source coverage history and plan 365-day access with bounded storage.
- Expand regional public warning coverage and deduplicate model estimates with their underlying measurements.
- Refine charts, chart accessibility, and official guidance presentation based on user feedback.
- Add scheduled PDF exports and opt-in Web Push, Telegram, email, or PWA notifications with stable deduplication keys.
- Pilot a provider-neutral AI adapter with traceable evidence, budget enforcement, and reviewed outputs.

## When a service is justified

- Host versioned dynamic queries in FastAPI and partitioned PostgreSQL/PostGIS storage.
- Introduce Redis and Docker where shared queues, caching, or distribution require them.
- Review source rights for commercial operation with the project owner. Add organization integrations, documented authentication, and API quotas when needed.
