# Source registry

The canonical registry is [config/sources.yaml](config/sources.yaml). It includes institution, publisher type, HTTPS endpoint where confirmed, intended collection method, languages, coverage, polling target, terms, rights, connector status, and verification date. Runtime availability and error timestamps appear in the static sources endpoint.

| Enabled connector | Data | Constraints |
| --- | --- | --- |
| ČHMÚ | Public CAP bulletins from the dated open directory | CC BY 4.0 attribution and verified CAP area codes |
| Portál NÚKIB | Official publication RSS | Links and short original summaries. Advisory details stay with issuer. |
| GDACS | Worldwide disaster RSS | Attribute Global Disaster Awareness and Coordination System, GDACS. Preserve estimate status. |
| SHMÚ via MeteoAlarm | Slovak public Atom/CAP | CC BY 4.0 attribution to SHMÚ and the retransmission service |
| ŘSD / NDIC via TamTam Research | Road safety notices from the public SRTI Turtle snapshot | CC BY 4.0 attribution to both providers. District or region only. |
| SÚJB | Official nuclear and radiological safety RSS | Link to the regulator's publications and attribute its statements. |
| BfS | German hourly ambient gamma dose rates via WFS | Preserve the observation time and quality flag. Attribute BfS under dl-de/by-2-0. |
| PAA | Polish hourly ambient gamma dose rates via WFS | Preserve the UTC observation time. Attribute PAA under CC BY 3.0 PL. |
| SÚJB MonRaS | Czech hourly gamma maxima from the public SVZ WFS layer | Attribute SÚJB, retain the provider's interval time and round civil station coordinates. |
| STUK / FMI | Finnish ten-minute mean dose rates via a stored WFS query | Attribute STUK and FMI under CC BY 4.0. Preserve the observed time and statistic. |
| Rosgidromet / NPO Tajfun | Public daily gamma measurements in European Russia | Publish cell statistics with the provider's report date. |

- Czech public CAP and its profile. [CAP directory](https://opendata.chmi.cz/meteorology/weather/alerts/cap/), [ČHMÚ data and licence](https://www.chmi.cz/o-chmu/produkty-a-sluzby/data-a-vyhodnoceni)
- The Portál NÚKIB advertises its RSS in an official item. [NÚKIB RSS announcement](https://nukib.gov.cz/cs/infoservis/aktuality/2396-nukib-zjednodusil-hlaseni-regulovanych-sluzeb-nove-staci-jeden-formular/)
- GDACS documents the feed and separate provider conditions. [GDACS feed reference](https://www.gdacs.org/feed_reference.aspx), [GDACS terms](https://www.gdacs.org/About/termofuse.aspx)
- Meteorological services' MeteoAlarm feeds are published per country. [MeteoAlarm feed catalogue](https://feeds.meteoalarm.org/)
- SRTI records preserve the reported validity and original resource link. STRATGRID keeps the configured per-source sample in the archive. The registry reports the latest record version separately from fetch time and marks old snapshots as stale. [SRTI catalogue and licences](https://data.gov.cz/dataset?iri=https%3A%2F%2Fdata.gov.cz%2Fzdroj%2Fdatov%C3%A9-sady%2F65993390%2F1087749998) · [Snapshot specification](https://lod.tamtamresearch.com/docs/srti/datasource/dtx_srti_snap.html)

On 1 December 2026 an unconditional request with `Cache-Control: no-cache` for the public TamTam snapshot returned HTTP 200 and 674 versioned records. The latest source record version was 13 September 2026 at 04:05:25 UTC, the same as in the 30 November sample. The set of records changed between requests, while the newest version timestamp stayed the same. A successful fetch only establishes availability of the file. The reason why newer source versions are absent has not been confirmed by the operator. [Public snapshot](https://lod.tamtamresearch.com/srti/snapshot/) · [Police traffic map](https://policie.gov.cz/dopravni-informace/)

The upstream NDIC DATEX II service is listed as free under contract and delivers records on occurrence to subscribers. It requires a separate integration and agreement with the data provider. [DATEX II distribution](https://datex2.naps.inqms.tamtamresearch.com/naps-browser/nap/registr.dopravniinfo.cz/catalogue-record/cz-ndic_d2-common/) · [ŘSD subscription registry](https://mobilitydata.rsd.cz/)

The HZS entry points to [the temporary official service](https://hzscr.cz/) during the main website outage. Historical citations keep their original permalinks. A reference to the temporary home page does not verify a missing historical article.

The registry includes reviewed Czech HZS links and named official and media candidates. The verified ČT24 and iROZHLAS feeds stay link-only pending downstream permission. Public HZS and Police reporting can be linked and summarized through reviewed entries. MZV currently lists no feeds in its main RSS index. e-Sbírka requires registration for REST. [ČT RSS](https://www.ceskatelevize.cz/vse-o-ct/ct-online/rss/), [iROZHLAS terms](https://www.irozhlas.cz/podminky-pouziti), [MZV RSS](https://mzv.gov.cz/jnp/cz/rss.html), [e-Sbírka REST](https://e-sbirka.gov.cz/restful-api)

## Digital government and municipal notices

DIA's official newsroom is a public link for state digital service announcements. [DIA newsroom](https://www.dia.gov.cz/cs/aktuality)

The national MUNIPOLIS noticeboard is the registry's source for general Czech municipal notices. It is available for public review and includes syndicated material. Cite the issuing authority when MUNIPOLIS republishes a notice. No public RSS or documented collection endpoint was verified on 3 December 2026. [MUNIPOLIS noticeboard](https://vitejte.munipolis.cz/)

## Radiation measurements

The German Federal Office for Radiation Protection provides hourly ambient gamma dose rates through its documented public WFS. STRATGRID preserves the provider's station ID, measurement time, unit and quality flag. Displayed records and background calculations attribute the provider and carry the German data licence with an indication that STRATGRID processed them. [BfS WFS guide](https://odlinfo.bfs.de/SharedDocs/Downloads/ODL/DE/datenbereitstellung.pdf?__blob=publicationFile&v=4) · [BfS terms](https://www.imis.bfs.de/geoportal/resources/sitepolicy.html) · [Gamma ODL metadata](https://www.govdata.de/suche/daten/messdaten-gamma-odl-station-rannungen50b2b?ids=d8f76552-2d50-4e0f-8fdd-cd37cd595061) · [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0)

PAA's public WFS provides the Polish PMS network's hourly observations and UTC interval endpoints. The connector requests a bounded recent window and retains observations with complete hourly intervals. SÚRO, EURDEP and Safecast can be used to cross-check reports. EURDEP requires written consent for reuse and can show the same stations as national maps. [PAA public services](https://www.gov.pl/web/gugik/nowa-usluga-stacje-wczesnego-wykrywania-skazen-promieniotworczych-w-serwisie-wwwgeoportalgovpl) · [PAA reuse terms](https://www.gov.pl/web/paa/ponowne-wykorzystanie-informacji-publicznej) · [SÚRO measurements](https://rmu.suro.cz/vysledky-mereni) · [EURDEP terms](https://remap.jrc.ec.europa.eu/Consent/Simple.aspx) · [Safecast](https://safecast.org/data/)

The MonRaS viewer uses the public `nuvia_wps:nuvia_svz` WFS layer. Its capabilities advertise no access constraints or fees. STRATGRID uses the hourly maxima and interval timestamps from the civilian SÚJB, SÚRO and ČHMÚ sites. The published coordinates are rounded to two decimal places. [SÚJB monitoring description](https://sujb.gov.cz/monitorovani-radiacni-situace) · [WFS capabilities](https://sujb.gov.cz/geoserver/ows?service=WFS&version=1.0.0&request=GetCapabilities)

The Finnish FMI WFS serves STUK `DR_PT10M_avg` observations as georeferenced ten-minute means in µSv/h. The parser reads the measurement timestamp for each station and keeps the units from the provider's documented observable property. [FMI WFS](https://en.ilmatieteenlaitos.fi/open-data-manual-fmi-wfs-services) · [STUK / FMI terms](https://en.ilmatieteenlaitos.fi/download-observations-questions)

Rosgidromet publishes public environmental gamma CSV files through NPO Tajfun. STRATGRID uses the latest completed file and publishes only coarse European Russia cell statistics with the source date. The daily series is self-reported, lacks a time zone and has a publication delay. [Daily catalogue](https://www.rpatyphoon.ru/ecomonitoring/) · [Public environmental information terms](https://www.meteorf.gov.ru/documents/6/25/full/)

The official SÚJB RSS is polled for nuclear and radiological safety notices. The parser reads public titles, publication times and same-origin links. Reviewed cases replace the notice for the same URL with the linked evidence and an original summary. Contemporary coverage of incidents at power plants, nuclear tests, missile launches and nuclear threats can also be checked through the named public sources below. A missile launch, hostile statement or power outage is distinct from a confirmed nuclear detonation or release. [SÚJB RSS disclosure](https://sujb.gov.cz/fileadmin/sujb/docs/styk-s-verejnosti/2025/2025-04-28-zadost-odpoved.pdf) · [IAEA official statements](https://nucleus.iaea.org/sites/connect/lists/connectnews/idn.aspx) · [CTBTO](https://www.ctbto.org/our-work/detecting-nuclear-tests)

- Published coverage of civilian impacts caused by attacks on energy infrastructure. [UN Human Rights Monitoring Mission](https://ukraine.ohchr.org/en/Protection-of-Civilians-in-Armed-Conflict-October-2026)
- Example of a public attributed statement on reports of regional missile launches. [Japan Ministry of Defense](https://www.mod.go.jp/en/article/2026/09/e3817935d3a8592031d9bf8e8afa45b5b344ead0.html)
- Research on strategic nuclear risk and political rhetoric. [SIPRI Yearbook](https://www.sipri.org/media/press-release/2026/increasing-focus-nuclear-weapons-amid-heightened-escalation-risks-new-sipri-yearbook-out-now)
- Example of a regulator stating what domestic monitors observed while foreign claims remained unverified. [SÚJB on Sarov](https://sujb.gov.cz/aktualne/detail/aktualni-informace-k-udalosti-v-jadernem-vyzkumnem-centru-v-ruskem-sarove)

## Automated media monitoring

The `media-rss` connectors inspect dated RSS entries and publish original topic labels with attribution and direct links. Article pages are never requested by these connectors. Each entry in the [registry](config/sources.yaml) specifies allowed hosts, polling interval, maximum content age, terms and usage limits.

| Coverage | Automated publishers | Conditions |
| --- | --- | --- |
| Czechia | [Kurzy.cz, Politics and Events](https://www.kurzy.cz/rss/zpravy-podminky-prebirani.htm) and [Záchranná služba, Ondřej Franěk](https://zachrannasluzba.cz/) | Kurzy.cz publishes under CC BY 4.0 with feed-specific terms. Záchranná služba uses [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Review this connector before any commercial deployment. |
| Germany | Radio [Dresden](https://www.radiodresden.de/impressum/), [Leipzig](https://www.radioleipzig.de/impressum/), [Chemnitz](https://www.radiochemnitz.de/impressum/), [Lausitz](https://www.radiolausitz.de/impressum/) and [Polizei Berlin](https://www.berlin.de/polizei/allgemeine-seiten/artikel.40141.php) | Individual links for the shared Saxon radio network. Attribute Berlin police releases to the issuing institution and expose them separately with the institution filter. |
| Europe | Global Voices in Europe and [Ukrainska Pravda](https://www.pravda.com.ua/eng/) | Global Voices uses [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) with exceptions for separate credits. Use only English news links for Ukrainska Pravda, excluding entries with Interfax or promoted credits. |

The full directory includes manually accessible outlets such as Týdeník policie, Krimi-Plzeň, POŽÁRY.cz, Novinky.cz, investigace.cz, n-tv Panorama, netzpolitik.org, BBC News Europe, EUobserver, RFE/RL, European Pravda and Ukrinform. The UI distinguishes these links from regularly polled feeds. For missing or stale data use the source homepage and the section-specific alternatives. An alternative link does not change the original source's status.

## Violent crime monitoring

| View | Newsrooms for editorial review | Primary sources for verification |
| --- | --- | --- |
| Czechia | ČT24 and iROZHLAS, with regional desks for local reporting, plus [Echo24 Domov](https://www.echo24.cz/s/domov) and [Blesk.cz Krimi](https://www.blesk.cz/zpravy/krimi) | Regional statements from the Czech Police |
| Germany | ARD tagesschau, with originating stations identified, and MDR for Saxony, Saxony-Anhalt and Thuringia | Berlin Police and Bavarian Police. The Bavarian Schwaben Süd/West feed was accessible on 1 December 2026. |
| Europe | Reuters Europe, Euronews, and the international desks of ČT24 and iROZHLAS | The competent police, prosecutor, or municipality for the country where the event occurred |

The incident archive uses manually reviewed links, original short summaries and coarse geography in `config/editorial.json`. RSS and syndication permissions must be checked before enabling automatic ingestion. The evidence includes the source URL and publication time when supplied. Assign the actual evidence origin when known, including an agency or official statement behind a newsroom's republished facts. Leave the origin unknown when it cannot be established. [Czech Police](https://policie.gov.cz/) · [tagesschau RSS terms](https://www.tagesschau.de/infoservices/rssfeeds) · [MDR](https://www.mdr.de/nachrichten) · [Bavarian Police terms](https://www.polizei.bayern.de/wir-ueber-uns/impressum/index.html) · [Reuters Europe](https://www.reuters.com/world/europe/) · [Euronews](https://www.euronews.com/news/europe)

The SZS view checks the public Ministry of the Interior accreditation directory every 14 days. It retains the last valid directory link on failure and records detected document or URL changes. The state contains a document hash and timestamps. The PDF and its contents stay with the Ministry. [Ministry publication](https://mv.gov.cz/zakon-o-nakladani-se-zbranemi-v-nekt-pripadech-ovlivnujicich-vnitrni-poradek-nebo-bezpecnost-cr)

Additional viable sources include USGS natural-hazard measurements and ČHMÚ hourly air-quality observations. Their endpoint checks are recorded. USGS collection awaits a policy for overlap with GDACS. Measurements and travel guidance have distinct meanings from active warnings. [USGS GeoJSON](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php), [ČHMÚ air-quality directory](https://opendata.chmi.cz/air_quality/now/data/)

Before enabling another connector, confirm the endpoint from provider documentation, check the current terms, test a bounded response with a stable user agent, add a local parser fixture, and review factual and personal-data handling. Automated collection respects robots.txt, per-host pacing, timeouts, bounded retries, and response size. Weekly audits classify response codes, with unclear failures left for review.

## Source audit on 4 December 2026

The registry had 50 entries, with 9 active connectors, 35 editorial sources and 6 candidates. The isolated collection run read and validated all nine active connectors. The SRTI connection remains available and its newest known record version is still 13 September 2026.

The link audit confirmed the CNN newsroom and cited Sarov article are reachable. CNN remains a source for editorial review under its restrictions on automated data gathering. The previous IAEA reference returned HTTP 404 and has been replaced by the agency's official statements list. The legacy UN link was replaced by the working UNODA reference. Reuters Europe returned HTTP 401 to a public GET request and remains available for editorial review subject to access. [CNN Terms of Use](https://edition.cnn.com/terms)
