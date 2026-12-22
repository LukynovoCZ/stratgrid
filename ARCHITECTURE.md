# Architecture

STRATGRID is a modular monorepo. Python collects and normalizes public evidence. React and TypeScript consume a validated static snapshot. GitHub Actions runs the pipeline and creates an atomic GitHub Pages release.

~~~mermaid
flowchart LR
    R[Source registry and geo lookup] --> C[HTTP collectors]
    C --> N[Normalized observations]
    N --> A[Evidence grouping and revisions]
    S[Previous normalized state] --> A
    A --> V[Validated events and warnings]
    V --> B[Statistics and briefings]
    V --> E[Versioned JSON and RSS]
    B --> E
    E --> F[Vite build and Pages release]
    A --> S
~~~

## Module contracts

| Module | Responsibility |
| --- | --- |
| CORE | Pydantic models, source registry, category taxonomy, processing, and dashboard |
| CZ and GLOBAL | Czech, Slovak, European, and global projections through explicit geography filters |
| MAP | Local Leaflet vector layers, supported observations, administrative warning aggregation, and optional attributed tiles |
| CYBER | Public NÚKIB announcements and links to competent institutions |
| ALERT | Official validity windows, history, and RSS |
| BRIEF | Deterministic daily and weekly views with evidence references and a print layout |
| SZS | Public institutional and statutory references, with a feed for reviewed legal updates |
| ARCHIVE | Search, combined filters, revisions, count windows, and period comparisons |
| AI | Bounded provider protocol for evidence selection, disabled by default |
| API | Versioned static JSON representation, RSS, and machine-readable state |

Collectors are isolated by parser and validated registry entries. Every connector has a finite request budget and its own runtime state. The next run resumes normalized observations, validators, and last successful timestamps. An errored connector retains its last valid records. Archive and analytics have synchronized evidence IDs.

Up to four collectors run in parallel. Requests to the same host share a pacing rule, including redirects and retries. Workers return isolated results and actual attempt timestamps. A single merge step applies them in registry order.

## Browser loading and recovery

The overview preloads the dashboard and requests the local Central European basemap for Czechia, Slovakia and Germany. Broader views load wider geography. Page modules and search load on demand. Radiation resources are validated separately and reused within the current dashboard generation.

A visible tab checks the small status file every five minutes and after a sufficiently long absence. Manual refresh and restored connectivity also trigger checks. The dashboard reloads only when the generation advances. A failed check keeps any displayed snapshot with a warning. A successful check alone cannot advance the collection timestamp.

First-time service worker registration waits four seconds after page load. Installation downloads offline assets, including world boundaries and destination search. Installation cost is separate from the initial view. A build fingerprint rotates the cache when the shell, code or bundled geography changes. Status probes always use the network. The worker marks offline API responses and checks the dashboard shape and generation before replacing its cached copy.

## State and release

- UTC persists in every timestamp field. Europe/Prague controls display and daily briefing boundaries.
- The package includes a dated initial snapshot for local development and cold starts. Network collection refreshes it at deploy time.
- The mutable state uses a POSIX lock and atomic file replacement. Snapshot export stages and checks JSON and RSS, then atomically replaces each file. The frontend consumes one dashboard bundle per load.
- Pages publishes a complete artifact. Deployments are serialized with a workflow concurrency group. Failed builds leave the previously deployed artifact available.
- The current and prior 90-day windows use up to 180 days of observations, capped at 1,200 public events and 3,600 normalized internal observations. Revisions are capped at 20 per event. Capacity and incoming feed limits can shorten coverage.
- The latest successful workflow state is restored from a seven-day artifact. Regular collections make no snapshot commits. Source response bodies stay in memory. Period comparisons describe available collection history.
- Scheduled runs are best effort and may be delayed or skipped by GitHub. A public repository that becomes inactive may have its schedule disabled. The frontend derives staleness from the successful timestamp and a 95-minute threshold. [GitHub Actions schedules](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

## Evolution

Keep event and article IDs stable across storage adapters. PostgreSQL and PostGIS can host normalized observations and region intersections. FastAPI can expose authenticated or dynamic queries under a future version. Redis could support shared rate limits or a queue at greater load. Add Docker and continuous hosting only when a deployment needs them. [Architecture decision](docs/adr/0001-static-first.md)
