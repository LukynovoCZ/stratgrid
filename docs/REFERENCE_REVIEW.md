# Reference review

Reviewed 29 November 2026. The review used public pages, their delivered HTML, public repository listings and provider documentation. Product capabilities described by the provider are identified as such.

## Bezpečně s KACU on GitHub Pages

The brief puts Czech and global items on one page. Regional summary cards sit above filters for region, country, category, verification and free-text search. Dated timeline cards expose source links and use both labels and colour to make urgent items and verification status visible. A compact header identifies the edition and offers a share link. The layout supports both colour schemes and stacks the timeline on narrow screens. [Published brief](https://kacu-cz.github.io/info/)

The published edition has a binary confirmation filter and a single editorial update date. These work for browsing a curated brief but convey little about the independence, recency or availability of each input. For STRATGRID, retain the dated history and direct evidence links. Expose source and dataset freshness separately and explain the evaluation of each claim. [Published brief](https://kacu-cz.github.io/info/)

On 1 December 2026 the public brief linked to domestic and international media, including ČT24 and iROZHLAS. STRATGRID uses the direct-link pattern in the Czech, German and European views and attributes newsroom and official reports separately. [Published brief](https://kacu-cz.github.io/info/)

## KACU-CZ/info repository

The public repository contains one HTML file. The page embeds its data and rendering logic, allowing an editor to publish one small static site by replacing a single file. As volume grows, the same packaging couples review of the data, presentation and application code. The repository listing exposes no license file. STRATGRID can preserve the low-cost publishing model with validated data snapshots, explicit versioning and independently testable modules. [Repository](https://github.com/KACU-CZ/info), [page source](https://github.com/KACU-CZ/info/blob/main/index.html)

## World Monitor

The project combines a world map, selectable layers, thematic panels and source-backed country pages. Its searchable catalog exposes the domain, provider, origin and coverage of a signal. The source catalog explains its generation and tracks the distinction between attribution and permission review. This makes a large collection navigable. [World Monitor](https://www.worldmonitor.app/), [dashboard](https://www.worldmonitor.app/dashboard), [source catalog](https://www.worldmonitor.app/sources/)

The number of domains and layers increases the learning cost for users seeking a quick Czech overview. Its map also requires JavaScript, and source attribution alone leaves redistribution terms to be verified. Apply progressive disclosure to the map and give the list view equivalent access to event details. Keep a source register with coverage, license, last success and known gaps. The upstream code repository lists AGPL-3.0. [Dashboard](https://www.worldmonitor.app/dashboard), [source catalog](https://www.worldmonitor.app/sources/), [upstream repository](https://github.com/koala73/worldmonitor)

## Liveuamap

A regional map and timestamped news rail provide two entry points to the same reporting. The operator describes chronological archives, editorial review of crawled stories and source links on events. The direct connection between a record, its geography and its timeline position is the most transferable interaction. [Live map](https://liveuamap.com/), [product and terms](https://liveuamap.com/about)

The feed emphasises speed and editorial selection. Advertising competes with the reporting for screen space, and some original sources come from social networks with their own terms. STRATGRID can connect a filtered list to coarse map geography while exposing the time, original publisher and geographic uncertainty. The provider's terms permit attributed reuse of certain map and data assets and identify separate terms for third-party material. [Product and terms](https://liveuamap.com/about)

## GDACS

GDACS displays recent hazards on a map and groups reports by hazard type. Its public page flags new records and material revisions and links to event details. Structured feeds and a documented API provide formats for machine collection. Model outputs help prioritise records for review when the system distinguishes their origin and uncertainty. [GDACS](https://www.gdacs.org/), [feed reference](https://www.gdacs.org/feed_reference.aspx), [API quick start](https://www.gdacs.org/Documents/2025/GDACS_API_quickstart_v2.pdf)

GDACS focuses on major hazards and possible need for international assistance. Some estimates are automatic and issued before expert review. Its terms describe timing, coverage and validation limitations and explain the role of competent national and local authorities. STRATGRID can label these records as GDACS estimates with a link to the original record and reserve its official-warning view for communications from the issuing authority. A change history should retain the provider's revision time when available. [GDACS terms](https://www.gdacs.org/About/termofuse.aspx), [GDACS disclaimer](https://data.gdacs.org/About/termofuse.aspx)

## Aplikace Maják

Reviewed 1 December 2026. Maják organizes public-facing advice by scenario, provides a region-based help directory, and offers regional warnings. STRATGRID uses scenario-based links to the official 72 Hours guides and can connect public warnings with the relevant guidance. The existing destination pin and area views provide a place to offer opt-in regional notifications in a later release. Maják's SOS messaging and background location sharing depend on a different operational and privacy model. [Aplikace Maják](https://majak.app/) · [72 Hours](https://www.72h.gov.cz/cs)

## Integration and institutional references

- The GDACS API quick start requests attribution to Global Disaster Awareness and Coordination System, GDACS. The source register should record this wording and the applicable disclaimer. [API quick start](https://www.gdacs.org/Documents/2025/GDACS_API_quickstart_v2.pdf), [terms](https://www.gdacs.org/About/termofuse.aspx)
- ČHMÚ publishes weather warnings in CAP and makes its open data available under CC BY 4.0. Use the source's validity intervals and published area definitions. [Integrated Warning Service](https://www.chmi.cz/predpoved-pocasi/system-integrovane-vystrazne-sluzby), [CAP documentation](https://opendata.chmi.cz/meteorology/weather/alerts/metadata/Dokumentace_CAP.pdf), [ČHMÚ data terms](https://www.chmi.cz/o-chmu/produkty-a-sluzby/data-a-vyhodnoceni)
- The Ministry of the Interior provides public institutional information and links to accreditation materials and the official directory. The official legal collection provides the statute and implementing regulation. Use these links for institutional and legal context, with a review date for curated descriptions. [Ministry of the Interior](https://mv.gov.cz/zakon-o-nakladani-se-zbranemi-v-nekt-pripadech-ovlivnujicich-vnitrni-poradek-nebo-bezpecnost-cr), [Act No. 14/2021 Coll.](https://e-sbirka.gov.cz/sb/2021/14), [Government Regulation No. 255/2021 Coll.](https://e-sbirka.gov.cz/sb/2021/255)

STRATGRID's design, code, data model and brand are original. Reference products provide interaction ideas and links for verification. The source register records terms for independently integrated datasets.
