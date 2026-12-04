import { Radiation } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useUi } from '../../components/context'
import { Empty, EventTime, LinkAction, PageHeading, PanelHeading, SourceLink } from '../../components/Ui'
import { EventRows } from '../../components/EventRows'
import { routeLink } from '../../hooks/useRoute'
import { countryName, hour, millis } from '../../services/data'
import type { Dataset, DataSource, RadiationStation } from '../../types/data'
import { pointDistance } from '../map/nearby'
import { gammaRate, radiationFresh, useRadiation } from './radiationData'

const RadiationMap = lazy(() => import('./RadiationMap').then(module => ({ default: module.RadiationMap })))

function coincidentReadings(stations: RadiationStation[], now: number) {
  const elevated = stations.filter(station => station.review && radiationFresh(station, now))
  return elevated.some((station, index) => {
    const [lon, lat] = station.geometry.coordinates
    const at = millis(station.measured_at)
    return elevated.slice(index + 1).some(other =>
      Math.abs(at - millis(other.measured_at)) <= hour &&
      pointDistance([lat, lon], other.geometry.coordinates) <= 100)
  })
}

export function RadiationReadings({ stations, failed, sources, selectedId }: {
  stations?: RadiationStation[]; failed: boolean; sources: DataSource[]; selectedId?: string;
}) {
  const { locale, now, t, text } = useUi()
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(24)
  const radSources = sources.filter(source => source.monitoring_topics?.includes('radiation'))
  const available = stations?.filter(station => radiationFresh(station, now)).length ?? 0
  const sortPriority = (station: RadiationStation) => station.id === selectedId ? 3 :
    radiationFresh(station, now) ? (station.review ? 2 : 1) : 0
  const listed = stations?.filter(station => station.id === selectedId ||
    station.name.toLocaleLowerCase(locale).includes(query.trim().toLocaleLowerCase(locale)))
    .sort((left, right) => sortPriority(right) - sortPriority(left) || left.name.localeCompare(right.name, locale)) ?? []
  const bySource = new Map(radSources.map(source => [source.id, source]))

  return <section className="panel prose-panel page-section" aria-label={t('radiation')}>
    <PanelHeading title={text('Stanice a dávkový příkon gama', 'Stations and gamma dose rate')} icon={<Radiation size={18} />} />
    <div>
      <p>{text('Hodinová měření pocházejí z německé sítě BfS a polské sítě PMS. Další měření najdeš na mapách provozovatelů.',
        'Hourly measurements come from Germany’s BfS and Poland’s PMS network. The original maps provide more coverage.')}</p>
      {failed && <p role="status">{text('Aktualizace se nezdařila. U dostupných údajů zkontroluj čas měření.',
        'The refresh failed. Check the observation times on any available readings.')}</p>}
      {stations && <p>{text('Stanice s měřením za poslední 3 hodiny', 'Stations reporting in the past 3 hours')} · {available} / {stations.length}</p>}
      {stations && coincidentReadings(stations, now) && <p className="notice" role="status"><Radiation size={18} aria-hidden="true" />
        {text('Souběžná odchylka na více stanicích k ověření. Příčina je neznámá.',
          'Concurrent departures at multiple stations for review. Cause unknown.')}</p>}
      {!stations && !failed && <Empty>{t('loading')}</Empty>}
      {stations && stations.length === 0 && <Empty>{text('V oblasti nejsou dostupná automatická měření.',
        'No automated readings are available in this area.')}</Empty>}
      {!!stations?.length && <>
        <label className="radiation-search">
          {text('Vyhledat stanici', 'Find a station')}
          <input type="search" className="control" value={query} onChange={event => { setQuery(event.target.value); setLimit(24) }} />
        </label>
        {listed.length === 0 && <Empty />}
        <ul className="radiation-readings">{listed.slice(0, limit).map(station => {
          const fresh = radiationFresh(station, now)
          const source = bySource.get(station.source_id)
          return <li key={station.id} className={station.id === selectedId ? 'radiation-station-selected' : undefined}>
            <div>
              <SourceLink href={station.source_url}>{station.name}</SourceLink>
              <p>{countryName(station.country, locale)} · {source?.short_name ?? station.source_id}</p>
            </div>
            <div>
              <strong>{gammaRate(station.dose_usv_h, locale)}</strong>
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
        {text('zpracováno STRATGRID', 'processed by STRATGRID')}</p>
    </div>
  </section>
}

export function RadiationPage({ data }: { data: Dataset }) {
  const { preferences, t, text } = useUi()
  const { stations, failed, daily, dailyFailed } = useRadiation(true, true)
  const related = data.events.filter(event => event.category === 'nuclear-safety')
  const keywords = data.categories.find(category => category.id === 'nuclear-safety')?.rules ?? []
  const relatedSources = data.sources.filter(source => source.monitoring_topics?.includes('nuclear-safety'))
  const hidden = preferences.hiddenCategories.includes('nuclear-safety')
  return <>
    <PageHeading title={t('radiation')} description={text(
      'Porovnej aktuální měření gama záření, jejich stáří a běžné pozadí jednotlivých stanic.',
      'Compare current gamma dose rates, observation times and each station’s usual background.',
    )} action={<a className="button" href={routeLink('map', { scope: 'EU', radiation: '1' })}>{t('mapView')}</a>} />
    <Suspense fallback={<section className="panel map-loading"><Empty>{t('loading')}</Empty></section>}>
      <RadiationMap stations={stations} daily={daily} sources={data.sources} failed={failed} dailyFailed={dailyFailed} />
    </Suspense>
    <RadiationReadings stations={stations} failed={failed} sources={data.sources} />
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
