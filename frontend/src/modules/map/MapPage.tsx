import { TrafficFreshness } from '../../components/TrafficFreshness'
import { CategoryVisibility } from '../../components/CategoryVisibility'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useUi } from '../../components/context'
import { useGeographicFilter } from '../../hooks/useGeographicFilter'
import { EventRows } from '../../components/EventRows'
import { CategorySelect, CountrySelect, Empty, PageHeading, PanelHeading, PeriodSelect, SeveritySelect, SourceLink } from '../../components/Ui'
import { countryName, currentAlert, europeanCountries, eventInArea, hour, millis, publishedTime, scopeIncludes, severityIncludes } from '../../services/data'
import type { Dataset, PublicConfiguration, Severity } from '../../types/data'
import { AreaSelects, toScope } from '../archive/AreaSelects'
import { useRadiation } from '../alert/radiationData'
import { MapRadiusTools } from './MapRadiusTools'
import type { LayersData } from './mapData'
import { eventInRadius, nearbyAreas, pointDistance, type MapDestination, type RadiusKm } from './nearby'

const RadiationReadings = lazy(() => import('../alert/Radiation').then(module => ({ default: module.RadiationReadings })))
const MapPanel = lazy(() => import('./MapPanel').then(module => ({ default: module.MapPanel })))

export function MapPage({ data, params, configuration }: { data: Dataset; params: URLSearchParams; configuration?: PublicConfiguration }) {
  const { preferences, now, locale, t, text } = useUi()
  const area = useGeographicFilter(toScope(params.get('scope'), preferences.mapScope), params.get('country'))
  const [category, setCategory] = useState(params.get('category') ?? '')
  const [severity, setSeverity] = useState<Severity | ''>('')
  const [period, setPeriod] = useState<number>(() => {
    const raw = params.get('period')
    return raw && ['0', '1', '7', '30', '90'].includes(raw) ? Number(raw) : preferences.period
  })
  const [region, setRegion] = useState(preferences.region)
  const [district, setDistrict] = useState(preferences.district)
  const [limit, setLimit] = useState(12)
  const [placing, setPlacing] = useState(false)
  const [destination, setDestination] = useState<MapDestination>()
  const [radiusKm, setRadiusKm] = useState<RadiusKm>(150)
  const [geometry, setGeometry] = useState<LayersData>()
  const [radiationEnabled, setRadiationEnabled] = useState(params.get('radiation') === '1')
  const [selectedStation, setSelectedStation] = useState<string>()
  const { stations, failed: radiationFailed } = useRadiation(radiationEnabled)
  const radiationStations = useMemo(() => stations?.filter(station => destination
    ? pointDistance(destination.coordinates, station.geometry.coordinates) <= radiusKm
    : scopeIncludes(area.scope, station.country) && (!area.country || area.country === station.country)),
    [stations, destination, radiusKm, area.scope, area.country])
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
    setLimit(12)
  }

  const alerts = useMemo(() => nearby ? data.alerts.map(alert => {
    if (alert.country !== 'CZ') return alert
    const { warning } = alert
    const districts = warning.district_ids.filter(id => nearby.administrative.has(id))
    const regions = warning.region_ids.filter(id => nearby.administrative.has(id))
    return { ...alert, warning: { ...warning, region_ids: regions, district_ids: districts } }
  }) : data.alerts, [data.alerts, nearby])
  const byEvent = useMemo(() => new Map(data.alerts.map(alert => [alert.event_id, alert])), [data.alerts])
  const hidden = useMemo(() => new Set(preferences.hiddenCategories), [preferences.hiddenCategories])
  const activeCategory = hidden.has(category) ? '' : category
  const events = useMemo(() => data.events.filter(event => {
    if (hidden.has(event.category) || (activeCategory && event.category !== activeCategory)) return false
    if (severity ? event.severity !== severity : !severityIncludes(event.severity, preferences.severity)) return false
    const alert = byEvent.get(event.event_id)
    if (period && !(millis(publishedTime(event)) >= now - period * 24 * hour) &&
      !(alert && currentAlert(alert, now) === 'active')) return false
    if (destination) return !!nearby && eventInRadius(event, alert, destination.coordinates, radiusKm, nearby)
    return area.matches(event.country) && (!area.czechArea || eventInArea(event, alert, region, district))
  }), [data.events, byEvent, hidden, activeCategory, severity, preferences.severity, period, now, destination,
    nearby, radiusKm, area.scope, area.country, region, district])
  const countries = (nearby?.countries ?? []).map(code => ({ code, name: countryName(code, locale) ?? code }))
    .sort((left, right) => left.name.localeCompare(right.name, locale))

  return <>
    <PageHeading title={t('map')} description={text('Události a výstrahy podle oblasti a doložené polohy.', 'Events and warnings by area and verified location.')} />
    {activeCategory === 'transport' && <TrafficFreshness data={data} />}
    <MapRadiusTools destination={destination} radiusKm={radiusKm} placing={placing}
      onRadius={next => { setRadiusKm(next); setLimit(12) }} onPlace={() => setPlacing(value => !value)}
      onDestination={choose} onClear={() => choose()} />
    <div className="panel filter-panel filter-controls" aria-label={text('Filtry mapy', 'Map filters')}>
      {!destination && <CountrySelect records={data.events} value={area.country} onChange={area.changeCountry} />}
      <CategorySelect categories={data.categories.filter(item => !hidden.has(item.id))} value={activeCategory} onChange={setCategory} />
      <SeveritySelect value={severity} onChange={setSeverity} />
      <PeriodSelect value={period} onChange={setPeriod} />
      {!destination && area.czechArea && <AreaSelects regions={data.regions} region={region} district={district}
        onRegion={id => { setRegion(id); setDistrict('') }} onDistrict={setDistrict} />}
      <CategoryVisibility categories={data.categories} />
    </div>
    <Suspense fallback={<section className="panel map-loading"><Empty>{t('loading')}</Empty></section>}>
      <MapPanel events={events} alerts={alerts} scope={area.scope} country={destination ? undefined : area.country}
        onScope={area.changeScope} configuration={configuration} destination={destination} radiusKm={destination ? radiusKm : undefined}
        onPick={placing ? coordinates => choose({ coordinates }) : undefined} onGeometry={setGeometry}
        radiation={{ enabled: radiationEnabled, stations: radiationStations, onToggle: setRadiationEnabled, onSelect: setSelectedStation }} full />
    </Suspense>
    {radiationEnabled && <Suspense fallback={<Empty>{t('loading')}</Empty>}>
      <RadiationReadings stations={radiationStations} failed={radiationFailed}
        sources={data.sources} selectedId={selectedStation} onSelect={setSelectedStation} />
    </Suspense>}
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
      <EventRows events={events.slice(0, limit)} data={data} />
      {events.length > limit && <div className="panel-footer-link"><button type="button" className="button" onClick={() => setLimit(count => count + 24)}>{t('showMore')}</button></div>}
    </section>
  </>
}
