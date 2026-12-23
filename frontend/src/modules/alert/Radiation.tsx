import { Radiation } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useUi } from '../../components/context'
import { CountrySelect, Empty, EventTime, LinkAction, PageHeading, PanelHeading, SourceLink } from '../../components/Ui'
import { CheckLinks } from '../../components/SourceChecks'
import { EventRows } from '../../components/EventRows'
import { routeLink } from '../../hooks/useRoute'
import { countryName, europeanCountries, hour, millis } from '../../services/data'
import type { Dataset, DataSource, RadiationStation, Scope } from '../../types/data'
import { pointDistance, type MapDestination, type RadiusKm } from '../map/nearby'
import { gammaRate, radiationFresh, radiationStatistics, radiationSummary, useRadiation } from './radiationData'

const RadiationMap = lazy(() => import('./RadiationMap').then(module => ({ default: module.RadiationMap })))
const RadiationTrend = lazy(() => import('./RadiationTrend').then(module => ({ default: module.RadiationTrend })))

function coincidentReadings(elevated: RadiationStation[]) {
  return elevated.some((station, index) => {
    const [lon, lat] = station.geometry.coordinates
    const at = millis(station.measured_at)
    return elevated.slice(index + 1).some(other =>
      Math.abs(at - millis(other.measured_at)) <= hour &&
      pointDistance([lat, lon], other.geometry.coordinates) <= 100)
  })
}

function normalize(value: string) {
  return value.trim().toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replaceAll('ł', 'l').replaceAll('ß', 'ss')
}

export function RadiationReadings({ stations, failed, sources, selectedId, onSelect }: {
  stations?: RadiationStation[]; failed: boolean; sources: DataSource[]; selectedId?: string; onSelect: (id: string) => void;
}) {
  const { locale, now, t, text } = useUi()
  const [query, setQuery] = useState('')
  const [country, setCountry] = useState('')
  const [limit, setLimit] = useState(24)
  const trend = useRef<HTMLDivElement>(null)
  const radSources = sources.filter(source => source.monitoring_topics?.includes('radiation'))
  // Normalize and collate once per snapshot. Typing only filters the pre-sorted index.
  const sorted = useMemo(() => {
    const collator = new Intl.Collator(locale)
    return (stations ?? []).map(station => ({ station, name: normalize(station.name) }))
      .sort((left, right) => collator.compare(left.station.name, right.station.name))
  }, [stations, locale])
  const { ranked, available, coincident } = useMemo(() => {
    const review = [], current = [], old = []
    for (const row of sorted) {
      if (!radiationFresh(row.station, now)) old.push(row)
      else if (row.station.review) review.push(row)
      else current.push(row)
    }
    return { ranked: [...review, ...current, ...old], available: review.length + current.length,
      coincident: coincidentReadings(review.map(row => row.station)) }
  }, [sorted, now])
  const term = normalize(query)
  const listed = ranked.filter(({ station, name }) => (!country || country === station.country) && name.includes(term))
  const selectedIndex = listed.findIndex(row => row.station.id === selectedId)
  if (selectedIndex > 0) listed.unshift(...listed.splice(selectedIndex, 1))
  const bySource = new Map(radSources.map(source => [source.id, source]))
  const chosen = stations?.find(station => station.id === selectedId)

  useEffect(() => {
    if (country && !stations?.some(station => station.country === country)) setCountry('')
  }, [country, stations])

  useEffect(() => {
    if (chosen) trend.current?.scrollIntoView({ block: 'nearest' })
  }, [chosen?.id])

  return <section className="panel prose-panel page-section" aria-label={t('radiation')}>
    <PanelHeading title={text('Stanice a dávkový příkon gama', 'Stations and gamma dose rate')} icon={<Radiation size={18} />} />
    <div>
      <p>{text('U stanice je uveden typ měření, čas odečtu a zdroj. Po výběru stanice se zobrazí průběh za 24 hodin.',
        'Each station shows the statistic, observation time and source. Select a station for its 24-hour history.')}</p>
      {failed && <p role="status" className="source-checks">
        {text('Aktualizace se nezdařila. U dostupných údajů zkontroluj čas měření.',
          'The refresh failed. Check the observation times on any available readings.')}
        <CheckLinks links={['monras', 'suro', 'paa']} />
      </p>}
      {stations && <p>{text('Stanice s měřením za poslední 3 hodiny', 'Stations reporting in the past 3 hours')} · {available} / {stations.length}</p>}
      {coincident && <p className="notice" role="status"><Radiation size={18} aria-hidden="true" />
        {text('Souběžná odchylka na více stanicích k ověření. Příčina je neznámá.',
          'Concurrent departures at multiple stations for review. Cause unknown.')}</p>}
      {!stations && !failed && <Empty>{t('loading')}</Empty>}
      {stations && stations.length === 0 && <Empty>{text('V oblasti nejsou dostupná automatická měření.',
        'No automated readings are available in this area.')}</Empty>}
      {chosen && <div ref={trend} className="radiation-trend">
        <button type="button" className="text-link" onClick={() => onSelect('')}>{text('Zavřít průběh', 'Close history')}</button>
        <Suspense fallback={<Empty>{t('loading')}</Empty>}><RadiationTrend station={chosen} /></Suspense>
      </div>}
      {!!stations?.length && <>
        <div className="filter-controls">
          <label className="radiation-search">
            {text('Vyhledat stanici', 'Find a station')}
            <input type="search" className="control" value={query} onChange={event => { setQuery(event.target.value); setLimit(24) }} />
          </label>
          <label className="radiation-search">
            {text('Země stanice', 'Station country')}
            <CountrySelect records={stations} value={country} onChange={code => { setCountry(code); setLimit(24) }} />
          </label>
          <span role="status" className="muted">{text('Nalezené stanice', 'Matching stations')} · {listed.length}</span>
        </div>
        {listed.length === 0 && <Empty />}
        <ul className="radiation-readings">{listed.slice(0, limit).map(({ station }) => {
          const fresh = radiationFresh(station, now)
          const source = bySource.get(station.source_id)
          const [cs, en] = radiationStatistics[station.statistic ?? 'hourly-mean']
          return <li key={station.id} className={station.id === selectedId ? 'radiation-station-selected' : undefined}>
            <div>
              <SourceLink href={station.source_url}>{station.name}</SourceLink>
              <p>{countryName(station.country, locale)} · {source?.short_name ?? station.source_id}</p>
              <button type="button" className="text-link" onClick={() => onSelect(station.id)} aria-pressed={station.id === selectedId}>
                {text('Průběh za 24 h', '24-hour history')}</button>
            </div>
            <div>
              <strong>{gammaRate(station.dose_usv_h, locale)}</strong>
              <p>{text(cs, en)}</p>
              <p><EventTime value={station.measured_at} /> · {!fresh ? t('stale') : station.validated === null
                ? text('Zdroj neuvádí kontrolu', 'Provider quality check unspecified') : station.validated
                  ? text('Zkontrolováno zdrojem', 'Checked by provider') : text('Předběžné měření', 'Provisional reading')}</p>
            </div>
            <div>
              {station.baseline_usv_h === null ? <p>{text('Pozadí se zatím sbírá', 'Background is being collected')}</p> : <>
                <p>{text('Pozadí', 'Background')} · {gammaRate(station.baseline_usv_h, locale)}</p>
                <p>{text('Odchylka od pozadí', 'Departure from background')} · {station.dose_usv_h >= station.baseline_usv_h ? '+' : ''}
                  {gammaRate(station.dose_usv_h - station.baseline_usv_h, locale)}</p>
              </>}
              {fresh && station.review && <span className="pill radiation-review">{text('Odchylka k ověření', 'Departure to review')}</span>}
            </div>
          </li>
        })}</ul>
        {listed.length > limit && <button type="button" className="button" onClick={() => setLimit(count => count + 24)}>{t('showMore')}</button>}
      </>}
      <h3 className="radiation-subheading">{text('Původní mapy a laboratorní měření', 'Original maps and laboratory measurements')}</h3>
      <ul className="preparedness-links">{radSources.map(source =>
        <li key={source.id}><SourceLink href={source.homepage}>{source.short_name}</SourceLink></li>)}</ul>
      <p>{text('Odchylku může ovlivnit například déšť. O příčině rozhoduje odborné posouzení. Údaje slouží k orientaci.',
        'Factors such as rain can affect readings. Determining the cause requires expert assessment. The data are informational.')}</p>
      <p>Bundesamt für Strahlenschutz · <SourceLink href="https://www.govdata.de/dl-de/by-2-0">dl-de/by-2-0</SourceLink> ·{' '}
        Państwowa Agencja Atomistyki (PMS) · <SourceLink href="https://www.gov.pl/web/paa/ponowne-wykorzystanie-informacji-publicznej">CC BY 3.0 PL</SourceLink> ·{' '}
        SÚJB MonRaS · STUK / FMI · <SourceLink href="https://en.ilmatieteenlaitos.fi/download-observations-questions">CC BY 4.0 (STUK / FMI)</SourceLink> ·{' '}
        {text('zpracováno STRATGRID', 'processed by STRATGRID')}</p>
    </div>
  </section>
}

function RadiationCoverage({ sources, stations, nearby }: { sources: DataSource[]; stations: RadiationStation[]; nearby: boolean }) {
  const { locale, now, text } = useUi()
  const networks = sources.filter(source => source.connector === 'enabled' && source.method !== 'roshydromet-daily' &&
    source.monitoring_topics?.includes('radiation'))
  const title = nearby ? text('Měření v okolí špendlíku', 'Readings around the pin') : text('Měření podle zemí', 'Readings by country')
  return <section className="panel page-section" aria-label={title}>
    <PanelHeading title={title} />
    <ul className="radiation-coverage">
      {networks.map(source => {
        const readings = stations.filter(station => station.source_id === source.id)
        if (nearby && !readings.length) return null
        const summary = radiationSummary(readings, now)
        const [cs, en] = radiationStatistics[readings[0]?.statistic ?? 'hourly-mean']
        return <li key={source.id}>
          <strong>{countryName(source.country, locale) ?? source.short_name}</strong>
          <span>{summary.rate === null ? '—' : gammaRate(summary.rate, locale)}</span>
          <span>{summary.rate === null ? text('Údaje chybí', 'No readings') : `${text('Medián stanic', 'Station median')} · ${summary.count} · ${text(cs, en)}`}</span>
          <span>{summary.stale && <span className="rad-stale-label">{text('Starší měření', 'Older readings')} · </span>}
            <EventTime value={summary.latest} /></span>
          <SourceLink href={source.homepage}>{source.short_name}</SourceLink>
        </li>
      })}
    </ul>
  </section>
}

export function RadiationPage({ data, previewScope, station }: { data: Dataset; previewScope?: Scope; station?: string }) {
  const { preferences, t, text, now } = useUi()
  const { stations, failed, daily, dailyFailed, retry } = useRadiation(true, true)
  const [selectedStation, setSelectedStation] = useState(station)
  const openTrend = useCallback((id: string) => {
    window.location.hash = routeLink('radiation', { station: id })
  }, [])
  const [destination, setDestination] = useState<MapDestination>()
  const [radiusKm, setRadiusKm] = useState<RadiusKm>(150)
  const [olderVisible, setOlderVisible] = useState(true)
  const inRange = useMemo(() => stations?.filter(row => europeanCountries.has(row.country) && row.country !== 'RU' &&
    (!destination || pointDistance(destination.coordinates, row.geometry.coordinates) <= radiusKm)), [stations, destination, radiusKm])
  const visible = useMemo(() => olderVisible ? inRange : inRange?.filter(row => radiationFresh(row, now)),
    [inRange, olderVisible, now])
  const map = <Suspense fallback={<section className="panel map-loading"><Empty>{t('loading')}</Empty></section>}>
      <RadiationMap stations={visible} daily={daily} sources={data.sources} failed={failed} dailyFailed={dailyFailed} retry={retry}
        destination={destination} setDestination={setDestination} radiusKm={radiusKm} setRadiusKm={setRadiusKm}
        olderVisible={olderVisible} setOlderVisible={setOlderVisible} onSelectStation={previewScope ? openTrend : setSelectedStation}
        initialView={previewScope === 'DE' ? 'germany' : previewScope === 'SK' ? 'central' :
          previewScope === 'WORLD' || previewScope === 'EU' ? 'europe' : 'czechia'} />
    </Suspense>
  if (previewScope) return map
  const related = data.events.filter(event => event.category === 'nuclear-safety')
  const keywords = data.categories.find(category => category.id === 'nuclear-safety')?.rules ?? []
  const relatedSources = data.sources.filter(source => source.monitoring_topics?.includes('nuclear-safety'))
  const hidden = preferences.hiddenCategories.includes('nuclear-safety')
  return <>
    <PageHeading title={t('radiation')} description={text(
      'Porovnej aktuální měření gama záření, jejich stáří a běžné pozadí jednotlivých stanic.',
      'Compare current gamma dose rates, observation times and each station’s usual background.',
    )} action={<a className="button" href={routeLink('map', { scope: 'CZ', radiation: '1' })}>{t('mapView')}</a>} />
    {map}
    {visible && (!destination || visible.length > 0) &&
      <RadiationCoverage stations={visible} sources={data.sources} nearby={!!destination} />}
    <RadiationReadings stations={visible} failed={failed} sources={data.sources} selectedId={selectedStation} onSelect={setSelectedStation} />
    <section className="panel page-section">
      <PanelHeading title={text('Jaderná a radiační bezpečnost', 'Nuclear and radiological safety')}
        action={<LinkAction href={routeLink('news', { scope: 'WORLD', category: 'nuclear-safety' })}>{t('allNews')}</LinkAction>} />
      {hidden ? <Empty>{text('Zprávy z této kategorie máš vypnuté. Přepínač najdeš ve Zprávách.',
        'You have turned off this category. You can enable it in News.')}</Empty>
        : <EventRows data={data} events={related.slice(0, 5)} />}
    </section>
    <section className="panel prose-panel page-section">
      <PanelHeading title={text('Zdroje bezpečnostních zpráv', 'Safety reporting sources')} />
      <div>
        <p>{text(
          'Sledujeme radiační incidenty, útoky na elektrárny a jejich bezpečnostní dopady, hlášené zkoušky zbraní a veřejná prohlášení o jaderných hrozbách.',
          'Topics include radiological incidents, attacks on power plants and their safety impacts, reported weapon tests, and public statements on nuclear threats.',
        )}</p>
        <ul className="legal-resource-links">{relatedSources.map(source => <li key={source.id}>
          <SourceLink href={source.homepage}>{source.short_name}</SourceLink>{' · '}
          {source.connector === 'enabled' ? text('Automatický sběr', 'Automated collection') : t('linkOnly')}
        </li>)}</ul>
        {keywords.length > 0 && <details className="radiation-keywords">
          <summary>{text('Klíčová slova', 'Keywords')}</summary>
          <ul className="preparedness-links">{keywords.map(keyword => <li key={keyword} className="pill">{keyword}</li>)}</ul>
        </details>}
      </div>
    </section>
  </>
}
