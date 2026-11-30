import { TrafficFreshness } from '../../components/TrafficFreshness'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useUi } from '../../components/context'
import { useGeographicFilter } from '../../hooks/useGeographicFilter'
import { EventRows } from '../../components/EventRows'
import { CategorySelect, CountrySelect, Empty, PageHeading, PanelHeading, PeriodSelect, SeveritySelect, SourceLink } from '../../components/Ui'
import { countryName, europeanCountries, eventInArea, hour, millis, publishedTime, severityIncludes } from '../../services/data'
import type { Dataset, PublicConfiguration, Severity } from '../../types/data'
import { AreaSelects, toScope } from '../archive/EventBrowser'
import { MapRadiusTools } from './MapRadiusTools'
import type { LayersData } from './mapData'
import { eventInRadius, nearbyAreas, type MapDestination, type RadiusKm } from './nearby'

const MapPanel = lazy(() => import('./MapPanel').then(module => ({ default: module.MapPanel })))

export function MapPage({ data, params, configuration }: { data: Dataset; params: URLSearchParams; configuration?: PublicConfiguration }) {
  const { preferences, now, locale, t, text } = useUi()
  const area = useGeographicFilter(toScope(params.get('scope'), preferences.mapScope), params.get('country'))
  const [category, setCategory] = useState(params.get('category') ?? '')
  const [severity, setSeverity] = useState<Severity | ''>('')
  const [period, setPeriod] = useState<number>(preferences.period)
  const [region, setRegion] = useState(preferences.region)
  const [district, setDistrict] = useState(preferences.district)
  const [showAll, setShowAll] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [destination, setDestination] = useState<MapDestination>()
  const [radiusKm, setRadiusKm] = useState<RadiusKm>(150)
  const [geometry, setGeometry] = useState<LayersData>()
  const nearby = useMemo(() => geometry && destination ? nearbyAreas(geometry, destination.coordinates, radiusKm) : undefined,
    [geometry, destination, radiusKm])

  useEffect(() => {
    if (!placing) return
    const cancel = (event: KeyboardEvent) => { if (event.key === 'Escape') setPlacing(false) }
    window.addEventListener('keydown', cancel)
    return () => window.removeEventListener('keydown', cancel)
  }, [placing])

  function choose(next?: MapDestination) {
    setDestination(next)
    setPlacing(false)
    setShowAll(false)
  }

  const byEvent = new Map(data.alerts.map(alert => [alert.event_id, alert]))
  const events = data.events.filter(event => {
    if (category && event.category !== category) return false
    if (severity ? event.severity !== severity : !severityIncludes(event.severity, preferences.severity)) return false
    if (period && !(millis(publishedTime(event)) >= now - period * 24 * hour)) return false
    const alert = byEvent.get(event.event_id)
    if (destination) return !!nearby && eventInRadius(event, alert, destination.coordinates, radiusKm, nearby)
    return area.matches(event.country) && (!area.czechArea || eventInArea(event, alert, region, district))
  })
  const countries = (nearby?.countries ?? []).map(code => ({ code, name: countryName(code, locale) ?? code }))
    .sort((left, right) => left.name.localeCompare(right.name, locale))

  return <>
    <PageHeading title={t('map')} description={text('Události a výstrahy podle oblasti a doložené polohy.', 'Events and warnings by area and verified location.')} />
    {category === 'transport' && <TrafficFreshness data={data} />}
    <MapRadiusTools destination={destination} radiusKm={radiusKm} placing={placing}
      onRadius={next => { setRadiusKm(next); setShowAll(false) }} onPlace={() => setPlacing(value => !value)}
      onDestination={choose} onClear={() => choose()} />
    <div className="panel filter-panel filter-controls" aria-label={text('Filtry mapy', 'Map filters')}>
      {!destination && <CountrySelect records={data.events} value={area.country} onChange={area.changeCountry} />}
      <CategorySelect categories={data.categories} value={category} onChange={setCategory} />
      <SeveritySelect value={severity} onChange={setSeverity} />
      <PeriodSelect value={period} onChange={setPeriod} />
      {!destination && area.czechArea && <AreaSelects regions={data.regions} region={region} district={district}
        onRegion={id => { setRegion(id); setDistrict('') }} onDistrict={setDistrict} />}
    </div>
    <Suspense fallback={<section className="panel map-loading"><Empty>{t('loading')}</Empty></section>}>
      <MapPanel events={events} alerts={data.alerts} scope={area.scope} country={destination ? undefined : area.country}
        onScope={area.changeScope} configuration={configuration} destination={destination} radiusKm={destination ? radiusKm : undefined}
        onPick={placing ? coordinates => choose({ coordinates }) : undefined} onGeometry={setGeometry} full />
    </Suspense>
    <section className="panel page-section">
      <PanelHeading title={(destination ? text('Záznamy v okolí špendlíku', 'Records around the pin') :
        text('Záznamy ve vybrané oblasti', 'Records in the selected area')) + ' · ' + events.length} />
      {destination && nearby && <div className="map-radius-coverage" aria-live="polite">
        {countries.length > 0 && <><strong>{text('Země v dosahu', 'Countries in range')}</strong>
          <ul>{countries.map(({ code, name }) => <li key={code}>{name}</li>)}</ul></>}
        <p>{text('Výsledky vycházejí z dostupných záznamů s doloženou polohou nebo oblastí. Prázdný výsledek může znamenat omezené pokrytí.',
          'Results use available records with a documented location or area. Empty results may reflect limited coverage.')}</p>
        {countries.some(({ code }) => europeanCountries.has(code)) && <SourceLink href="https://www.meteoalarm.org/en/live/">
          {text('Aktuální výstrahy v Evropě · MeteoAlarm', 'Current warnings in Europe · MeteoAlarm')}
        </SourceLink>}
      </div>}
      <EventRows events={showAll ? events : events.slice(0, 12)} data={data} />
      {events.length > 12 && !showAll && <div className="panel-footer-link"><button type="button" className="button" onClick={() => setShowAll(true)}>{t('showMore')}</button></div>}
    </section>
  </>
}
