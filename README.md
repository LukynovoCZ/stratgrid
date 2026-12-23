# STRATGRID

**Strategická bezpečnostní informační platforma**

Sledovat. Porozumět. Předvídat.

**Strategic Intelligence Platform**

Monitor. Understand. Anticipate.

STRATGRID is an independent, registration-free OSINT and situational awareness platform. The first release focuses on Czechia and includes Slovak, European, and global views. Its dashboard, archive, interactive map, and briefings show individual evidence, provenance, and collection freshness. For instructions in an emergency, consult the competent public authorities.

The media monitor at `#/media` filters by Czechia, Germany or Europe, publication time, topic and publisher. Each result links to the original report. The source directory at `#/sources?filter=issues` identifies stale and unavailable feeds. [Sources and licences](SOURCES.md) · [Interpretation and limits](METHODOLOGY.md)

## Personal views

Use the overview to switch between personal, unrest, radiation and travel modes. Category switches are independent per mode. Restoring a mode's category defaults leaves the other modes untouched. Geography, favorite sources, severity and the default period remain shared. Radiation mode loads the measurement map on demand. A selected station can open its 24-hour series.

The media table links to the matching coverage area, topic and time range. Try `#/media?scope=EU&country=PL` for mentions of Poland or `#/media?scope=DE&topic=knife-attack` for the German knife topic. Add `&reviewed=0` for unread items. The link encodes filters. Local preferences and read marks are specific to the browser. Use the check button on a report or mark just the displayed page. Links can be opened without changing the read state.

The main map and the location picker in the radiation view share up to eight saved places. A user can name a city or a pin, save a 150 or 200 km radius, and recall it on either map. [Local storage and deletion](PRIVACY.md)

## Quick start

Use Node.js 24 LTS and Python 3.12. GitHub Actions uses Linux. The collector uses POSIX file locking and runs on Linux, macOS, and Windows through WSL.

~~~sh
npm ci
npm run dev
~~~

Vite serves the bundled, dated starting snapshot. Run these commands from the repository root to collect fresh data and validate the release.

~~~sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install --upgrade 'pip>=26.2,<27'
python -m pip install -r requirements.lock
python -m backend collect --force
python -m backend validate
npm run build
python -m backend validate --output dist
~~~

Pass the real site root with STRATGRID_PUBLIC_URL or --base-url when exporting RSS for another host. Run pytest, install the Playwright browser, and run the end-to-end suite against the built subpath.

~~~sh
python -m pytest backend/tests -q
npx playwright install chromium
npm test
~~~

## Hosting

Set up a public GitHub repository named stratgrid under the owner's account, then select **GitHub Actions** under **Settings → Pages → Build and deployment**. Push the repository to its default main branch. The publish workflow validates, builds, deploys, and checks the resulting URL and snapshot timestamp. Its cron targets minutes 12 and 42 UTC each hour. A maintainer can run the same workflow manually from the Actions tab. [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

The expected initial hosting cost is 0 CZK with a public repository and standard GitHub-hosted runners subject to their limits. The local vector map and deterministic briefings work with bundled data and open sources. Optional map tiles and later providers carry their own terms. [Architecture](ARCHITECTURE.md)

## Documentation

- [Project specification](docs/PROJECT_SPECIFICATION.md)
- [Reference review](docs/REFERENCE_REVIEW.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Source registry and terms](SOURCES.md)
- [Methodology](METHODOLOGY.md)
- [Static API](docs/API.md)
- [Security](SECURITY.md) and [privacy](PRIVACY.md)
- [Roadmap](ROADMAP.md) and [changelog](CHANGELOG.md)

The proposed MIT licence awaits the project owner's approval. Source materials and geodata retain their own terms. [Licence draft](LICENSE)
