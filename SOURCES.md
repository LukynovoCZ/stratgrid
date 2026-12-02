# Source registry

The canonical registry is [config/sources.yaml](config/sources.yaml). It includes institution, publisher type, HTTPS endpoint where confirmed, intended collection method, languages, coverage, polling target, terms, rights, connector status, and verification date. Runtime availability and error timestamps appear in the static sources endpoint.

| Enabled connector | Data | Constraints |
| --- | --- | --- |
| ČHMÚ | Public CAP bulletins from the dated open directory | CC BY 4.0 attribution and verified CAP area codes |
| Portál NÚKIB | Official publication RSS | Links and short original summaries. Advisory details stay with issuer. |
| GDACS | Worldwide disaster RSS | Attribute Global Disaster Awareness and Coordination System, GDACS. Preserve estimate status. |
| SHMÚ via MeteoAlarm | Slovak public Atom/CAP | CC BY 4.0 attribution to SHMÚ and the retransmission service |
| ŘSD / NDIC via TamTam Research | Road safety notices from the public SRTI Turtle snapshot | CC BY 4.0 attribution to both providers. District or region only. |

- Czech public CAP and its profile. [CAP directory](https://opendata.chmi.cz/meteorology/weather/alerts/cap/), [ČHMÚ data and licence](https://www.chmi.cz/o-chmu/produkty-a-sluzby/data-a-vyhodnoceni)
- The Portál NÚKIB advertises its RSS in an official item. [NÚKIB RSS announcement](https://nukib.gov.cz/cs/infoservis/aktuality/2396-nukib-zjednodusil-hlaseni-regulovanych-sluzeb-nove-staci-jeden-formular/)
- GDACS documents the feed and separate provider conditions. [GDACS feed reference](https://www.gdacs.org/feed_reference.aspx), [GDACS terms](https://www.gdacs.org/About/termofuse.aspx)
- Meteorological services' MeteoAlarm feeds are published per country. [MeteoAlarm feed catalogue](https://feeds.meteoalarm.org/)
- SRTI records preserve the reported validity and original resource link. STRATGRID keeps the configured per-source sample in the archive. The registry reports the latest record version separately from fetch time and marks old snapshots as stale. [SRTI catalogue and licences](https://data.gov.cz/dataset?iri=https%3A%2F%2Fdata.gov.cz%2Fzdroj%2Fdatov%C3%A9-sady%2F65993390%2F1087749998) · [Snapshot specification](https://lod.tamtamresearch.com/docs/srti/datasource/dtx_srti_snap.html)

On 1 December 2026 an unconditional request with `Cache-Control: no-cache` for the public TamTam snapshot returned HTTP 200 and 674 versioned records. The latest source record version was 13 September 2026 at 04:05:25 UTC, the same as in the 30 November sample. The set of records changed between requests, while the newest version timestamp stayed the same. A successful fetch only establishes availability of the file. The reason why newer source versions are absent has not been confirmed by the operator. [Public snapshot](https://lod.tamtamresearch.com/srti/snapshot/) · [Police traffic map](https://policie.gov.cz/dopravni-informace/)

The upstream NDIC DATEX II service is listed as free under contract and delivers records on occurrence to subscribers. It requires a separate integration and agreement with the data provider. [DATEX II distribution](https://datex2.naps.inqms.tamtamresearch.com/naps-browser/nap/registr.dopravniinfo.cz/catalogue-record/cz-ndic_d2-common/) · [ŘSD subscription registry](https://mobilitydata.rsd.cz/)

The registry includes reviewed Czech HZS links and named official and media candidates. The verified ČT24 and iROZHLAS feeds stay link-only pending downstream permission. Public HZS and Police reporting can be linked and summarized through reviewed entries. MZV currently lists no feeds in its main RSS index. e-Sbírka requires registration for REST. [ČT RSS](https://www.ceskatelevize.cz/vse-o-ct/ct-online/rss/), [iROZHLAS terms](https://www.irozhlas.cz/podminky-pouziti), [MZV RSS](https://mzv.gov.cz/jnp/cz/rss.html), [e-Sbírka REST](https://e-sbirka.gov.cz/restful-api)

## Digital government and municipal notices

DIA's official newsroom is a public link for service announcements. The V OBRAZE app distributes posts from participating municipal websites. Cite the issuing municipality when it republishes a notice. A verified public feed aggregating those notices across municipalities is unavailable in the registry. [DIA newsroom](https://www.dia.gov.cz/cs/aktuality) · [V OBRAZE product page](https://www.aplikacevobraze.cz/)

The registry links to Statenice's municipal news, public MUNIPOLIS notices embedded by Všeruby u Plzně, and the municipal RSS for Čížová. The Čížová feed returned valid RSS on 2 December 2026. All three are public links. Automated collection can be assessed per municipality for permitted reuse and filtering to notices about outages, closures, emergency services, and preparedness. [Statenice and V OBRAZE](https://www.statenice.cz/zivot-v-obci/statenice-v-mobilu/aplikace-v-obraze/) · [Všeruby](https://www.vseruby-mesto.cz/aktualne/aktuality-z-munipolis/) · [Čížová RSS](https://www.cizova.cz/odber-novinek)

## Violent crime monitoring

| View | Newsrooms for editorial review | Primary sources for verification |
| --- | --- | --- |
| Czechia | ČT24 and iROZHLAS, with regional desks for local reporting, plus [Echo24 Domov](https://www.echo24.cz/s/domov) and [Blesk.cz Krimi](https://www.blesk.cz/zpravy/krimi) | Regional statements from the Czech Police |
| Germany | ARD tagesschau, with originating stations identified, and MDR for Saxony, Saxony-Anhalt and Thuringia | Berlin Police and Bavarian Police. The Bavarian Schwaben Süd/West feed was accessible on 1 December 2026. |
| Europe | Reuters Europe, Euronews, and the international desks of ČT24 and iROZHLAS | The competent police, prosecutor, or municipality for the country where the event occurred |

The first release uses manually reviewed links, original short summaries and coarse geography in `config/editorial.json`. RSS and syndication permissions must be checked before enabling automatic ingestion. The evidence includes the source URL and publication time when supplied. Assign the actual evidence origin when known, including an agency or official statement behind a newsroom's republished facts. Leave the origin unknown when it cannot be established. [Czech Police](https://policie.gov.cz/) · [tagesschau RSS terms](https://www.tagesschau.de/infoservices/rssfeeds) · [MDR](https://www.mdr.de/nachrichten) · [Bavarian Police terms](https://www.polizei.bayern.de/wir-ueber-uns/impressum/index.html) · [Reuters Europe](https://www.reuters.com/world/europe/) · [Euronews](https://www.euronews.com/news/europe)

The SZS view checks the public Ministry of the Interior accreditation directory every 14 days. It retains the last valid directory link on failure and records detected document or URL changes. The state contains a document hash and timestamps. The PDF and its contents stay with the Ministry. [Ministry publication](https://mv.gov.cz/zakon-o-nakladani-se-zbranemi-v-nekt-pripadech-ovlivnujicich-vnitrni-poradek-nebo-bezpecnost-cr)

Additional viable sources include USGS natural-hazard measurements and ČHMÚ hourly air-quality observations. Their endpoint checks are recorded. USGS collection awaits a policy for overlap with GDACS. Measurements and travel guidance have distinct meanings from active warnings. [USGS GeoJSON](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php), [ČHMÚ air-quality directory](https://opendata.chmi.cz/air_quality/now/data/)

Before enabling another connector, confirm the endpoint from provider documentation, check the current terms, test a bounded response with a stable user agent, add a local parser fixture, and review factual and personal-data handling. Automated collection respects robots.txt, per-host pacing, timeouts, bounded retries, and response size. Weekly audits classify response codes, with unclear failures left for review.
