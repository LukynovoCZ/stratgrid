import L, { type LatLngBoundsExpression, type Map as LeafletMap } from 'leaflet'
import { Crosshair, Layers, Minus, Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CheckLinks } from '../../components/SourceChecks'
import { useUi } from '../../components/context'
import { Empty, EventTime, PanelHeading, SourceLink } from '../../components/Ui'
import { countryName, httpsLink, millis, time } from '../../services/data'
import type { DataSource, RadiationArea, RadiationStation } from '../../types/data'
import { centralBounds, getCountriesGeometry, type MapData } from '../map/mapData'
import { observeMapSize } from '../map/mapSize'
import { arrangeLabels } from '../map/mapLabels'
import { MapRadiusTools } from '../map/MapRadiusTools'
import type { MapDestination, RadiusKm } from '../map/nearby'
import { gammaRate, median, nanoRate, radiationFresh, radiationStatistics, radiationSummary } from './radiationData'
import 'leaflet/dist/leaflet.css'
import './radiation.css'

const views = {
  czechia: { bounds: [[48.4, 11.9], [51.2, 19.1]] as LatLngBoundsExpression, labels: ['Česko', 'Czechia'] as const },
  germany: { bounds: [[47.27, 5.86], [55.06, 15.04]] as LatLngBoundsExpression, labels: ['Německo', 'Germany'] as const },
  central: { bounds: [[47.6, 11.6], [55.6, 24.7]] as LatLngBoundsExpression, labels: ['Česko a Polsko', 'Czechia and Poland'] as const },
  europe: { bounds: [[34, -13], [71, 61]] as LatLngBoundsExpression, labels: ['Evropa a Rusko', 'Europe and Russia'] as const },
  russia: { bounds: [[41, 18], [73, 61]] as LatLngBoundsExpression, labels: ['Evropské Rusko', 'European Russia'] as const },
}
type View = keyof typeof views
type Mode = 'values' | 'departure'
type ColorBand = { upper: number; label: string; en?: string; color: string; text: string }
const valueScale: ColorBand[] = [
  { upper: 60, label: '<60', color: '#bfdde9', text: '#0d2533' },
  { upper: 70, label: '60–69', color: '#8acbd7', text: '#0d2533' },
  { upper: 85, label: '70–84', color: '#50aec4', text: '#0a2432' },
  { upper: 105, label: '85–104', color: '#4388ba', text: '#071a2a' },
  { upper: 130, label: '105–129', color: '#535f9e', text: '#fff' },
  { upper: Infinity, label: '≥130', color: '#513c8d', text: '#fff' },
]
const departureScale: ColorBand[] = [
  { upper: -20, label: '<−20', color: '#346d9f', text: '#fff' },
  { upper: -5, label: '−20 až −6', en: '−20 to −6', color: '#83b7dd', text: '#0b2433' },
  { upper: 6, label: '−5 až +5', en: '−5 to +5', color: '#9ab3ad', text: '#132c30' },
  { upper: 21, label: '+6 až +20', en: '+6 to +20', color: '#e7b266', text: '#30200d' },
  { upper: Infinity, label: '>+20', color: '#b4692f', text: '#141009' },
]
const namedCountries = new Set(['NO', 'SE', 'FI', 'GB', 'FR', 'ES', 'IT', 'DE', 'PL', 'CZ', 'SK', 'AT', 'UA', 'BY', 'RU', 'TR'])

type MarkerStyle = { daily?: boolean; stale?: boolean; review?: boolean }

function markerLabel(value: number | null, mode: Mode, style: MarkerStyle, showNumber: boolean) {
  const swatch = (mode === 'values' ? valueScale : departureScale).find(bin => value !== null && value < bin.upper)
  const label = document.createElement('span')
  label.className = 'rad-map-value'
  label.classList.toggle('rad-map-daily', !!style.daily)
  label.classList.toggle('rad-map-stale', !!style.stale)
  label.classList.toggle('rad-map-review', !!style.review)
  if (!showNumber) label.classList.add('rad-map-dot')
  if (swatch && !style.stale) {
    label.style.setProperty('--reading-bg', swatch.color)
    label.style.setProperty('--reading-text', swatch.text)
  }
  if (showNumber) label.textContent = value === null ? '—' : (mode === 'departure' && value > 0 ? '+' : '') + value
  return label
}

function groupStations(map: LeafletMap, stations: RadiationStation[], fresh: Set<string>) {
  const zoom = map.getZoom()
  const bounds = map.getBounds().pad(0.06)
  const groups = new Map<string, RadiationStation[]>()
  for (const station of stations) {
    const [lon, lat] = station.geometry.coordinates
    if (!bounds.contains([lat, lon])) continue
    const point = map.project([lat, lon])
    const key = zoom >= 8 ? station.id : `${station.source_id}:${fresh.has(station.id)}:${Math.floor(point.x / 34)}:${Math.floor(point.y / 30)}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(station)
  }
  return groups.values()
}

function AreaReadings({ stations, daily, sources }: {
  stations: RadiationStation[]; daily: RadiationArea[]; sources: DataSource[];
}) {
  const { locale, now, text } = useUi()
  const official = (id: string) => sources.find(source => source.id === id)?.homepage
  const splits = [
    { key: 'CZ', label: text('Česko', 'Czechia'), source: 'sujb-monras', filter: (row: RadiationStation) => row.country === 'CZ' },
    { key: 'DE', label: text('Německo', 'Germany'), source: 'bfs-odl', filter: (row: RadiationStation) => row.country === 'DE' },
    { key: 'PL-N', label: text('Polsko · sever', 'Poland · north'), source: 'paa-radiation',
      filter: (row: RadiationStation) => row.country === 'PL' && row.geometry.coordinates[1] >= 52 },
    { key: 'PL-S', label: text('Polsko · jih', 'Poland · south'), source: 'paa-radiation',
      filter: (row: RadiationStation) => row.country === 'PL' && row.geometry.coordinates[1] < 52 },
  ]
  const latestDay = daily[0]?.measured_on
  return <div className="rad-area-grid">
    {splits.map(({ key, label, filter, source }) => {
      const { rate, count, latest, stale } = radiationSummary(stations.filter(filter), now)
      const link = official(source)
      return <div key={key} className="rad-area-card" aria-label={label} role="group">
        <h3>{label}</h3>
        <strong>{rate === null ? '—' : gammaRate(rate, locale)}</strong>
        <p>{rate === null ? text('Měření v přehledu chybí', 'No readings in this view')
          : (key === 'CZ' ? text('Medián hodinových maxim', 'Median of hourly maxima') : text('Medián stanic', 'Station median')) + ' · ' + count}</p>
        {stale && <span className="rad-stale-label">{text('Starší měření', 'Older readings')}</span>}
        {latest && <p className="muted">{text('Poslední měření', 'Latest observation')} · <EventTime value={latest} /></p>}
        {link && <SourceLink href={link}>{key === 'CZ' ? 'MonRaS' : key === 'DE' ? 'BfS' : 'PAA'}</SourceLink>}
      </div>
    })}
    <div className="rad-area-card" aria-label={text('Evropské Rusko', 'European Russia')} role="group">
      <h3>{text('Evropské Rusko', 'European Russia')}</h3>
      <strong>{latestDay ? time(latestDay, locale, { dateStyle: 'medium' }) : '—'}</strong>
      <p>{daily.length ? text('Denní souhrn oblastí', 'Daily areas summarized') + ' · ' + daily.length
        : text('Denní snímek není dostupný', 'Daily snapshot is unavailable')}</p>
      {official('roshydromet-radiation') && <SourceLink href={official('roshydromet-radiation')!}>Rosgidromet / NPO Tajfun</SourceLink>}
    </div>
  </div>
}

export function RadiationMap({ stations, daily, sources, failed, dailyFailed, retry, onSelectStation,
  destination, setDestination, radiusKm, setRadiusKm, olderVisible, setOlderVisible, initialView = 'czechia' }: {
  initialView?: View
  destination?: MapDestination; setDestination: (destination?: MapDestination) => void
  radiusKm: RadiusKm; setRadiusKm: (radius: RadiusKm) => void
  olderVisible: boolean; setOlderVisible: (visible: boolean) => void
  stations?: RadiationStation[]; daily?: RadiationArea[]; sources: DataSource[]; failed: boolean; dailyFailed: boolean; retry: () => void;
  onSelectStation: (id: string) => void;
}) {
  const { locale, now, preferences, t, text } = useUi()
  const mapElement = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<LeafletMap>()
  const [geometry, setGeometry] = useState<MapData>()
  const [mapFailed, setMapFailed] = useState(false)
  const [mapAttempt, setMapAttempt] = useState(0)
  const [view, setView] = useState<View>(initialView)
  const [placing, setPlacing] = useState(false)
  const [mode, setMode] = useState<Mode>('values')
  const [dailyVisible, setDailyVisible] = useState(true)
  const automatic = useRef(true)
  const [viewport, setViewport] = useState(0)
  const title = text('Radiační mapa Evropy a Ruska', 'Radiation map of Europe and Russia')
  const dark = preferences.theme === 'dark'
  const freshnessKey = useMemo(() => stations?.map(row => radiationFresh(row, now) ? '1' : '0').join(''), [stations, now])
  const central = !map?.getZoom() || L.latLngBounds(centralBounds).contains(map.getBounds())

  useEffect(() => {
    let active = true
    setMapFailed(false)
    void getCountriesGeometry(central).then(data => { if (active) setGeometry(data) })
      .catch(() => { if (active) setMapFailed(true) })
    return () => { active = false }
  }, [central, mapAttempt])

  useEffect(() => {
    if (!mapElement.current) return
    const instance = L.map(mapElement.current, {
      // Leaflet ignores fitBounds during an animated zoom, including a quick reset.
      zoomAnimation: false, trackResize: false, scrollWheelZoom: false, zoomControl: false, attributionControl: false,
      minZoom: 2, maxZoom: 11, zoomSnap: 0.25, maxBounds: [[-83, -180], [85, 180]],
    })
    instance.createPane('rad-daily-cells').style.zIndex = '420'
    instance.createPane('rad-country-labels').style.zIndex = '430'
    instance.getPane('rad-country-labels')!.style.pointerEvents = 'none'
    // Leaflet pans to reveal popups at the edge. Rebuilding the marker layer on that pan closes the popup.
    let revealingPopup = false
    instance.on('autopanstart', () => { revealingPopup = true })
    instance.on('moveend', () => {
      if (!revealingPopup) setViewport(value => value + 1)
      revealingPopup = false
    })
    setMap(instance)
    return () => { instance.remove() }
  }, [])

  function chooseDestination(next?: MapDestination) {
    setDestination(next)
    setPlacing(false)
    if (!next) setView(initialView)
  }

  const fit = () => {
    map?.fitBounds(destination ? L.latLng(destination.coordinates).toBounds(radiusKm * 2000) : views[view].bounds,
      { padding: [14, 14], animate: false })
    automatic.current = true
  }

  useEffect(() => {
    if (map) return observeMapSize(map, automatic, fit)
  }, [map, view, destination, radiusKm])

  useEffect(() => {
    if (!map || !destination) return
    const ring = L.circle(destination.coordinates, { radius: radiusKm * 1000, pane: 'rad-daily-cells', interactive: false,
      color: dark ? '#85d8ed' : '#067087', fillOpacity: 0.06, weight: 2, className: 'map-radius-circle' }).addTo(map)
    const mark = L.marker(destination.coordinates, { interactive: false, keyboard: false, zIndexOffset: 2000,
      icon: L.divIcon({ className: 'map-destination-icon', iconAnchor: [10, 23], iconSize: [20, 23] }) }).addTo(map)
    return () => { ring.remove(); mark.remove() }
  }, [map, destination, radiusKm, dark])

  useEffect(() => {
    if (!map || !placing) return
    const choose = (position: L.LatLng) => chooseDestination({ coordinates: [position.lat, position.lng] })
    const click = (event: L.LeafletMouseEvent) => choose(event.latlng)
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPlacing(false)
      if (event.key === 'Enter' && event.target === map.getContainer()) choose(map.getCenter())
    }
    map.on('click', click)
    window.addEventListener('keydown', key)
    return () => { map.off('click', click); window.removeEventListener('keydown', key) }
  }, [map, placing])

  useEffect(() => {
    if (!map || !geometry) return
    const layer = L.geoJSON(geometry, { interactive: false, style: feature => feature?.properties.code === 'CZ' ? {
      color: dark ? '#7297aa' : '#65838f', weight: 1.5, fillColor: dark ? '#253e50' : '#d4e4ea', fillOpacity: 1,
    } : {
      color: dark ? '#375267' : '#93a5b4', weight: 1.15, fillColor: dark ? '#203346' : '#e1e9ee', fillOpacity: 1,
    } }).addTo(map)
    const labels = L.layerGroup().addTo(map)
    for (const { properties } of geometry.features) {
      if (!properties.label || !properties.code || !namedCountries.has(properties.code)) continue
      const [lon, lat] = properties.label
      const label = document.createElement('span')
      label.textContent = countryName(properties.code, locale) ?? properties.name
      L.marker([lat, lon], {
        interactive: false, keyboard: false, pane: 'rad-country-labels',
        icon: L.divIcon({ className: 'rad-country-label', html: label, iconSize: [0, 0] }),
      }).addTo(labels)
    }
    return () => { layer.remove(); labels.remove() }
  }, [map, geometry, dark, locale])

  useEffect(() => {
    if (!map) return
    const currentIds = new Set(stations?.flatMap((station, i) => freshnessKey?.[i] === '1' ? [station.id] : []))
    const layer = L.layerGroup().addTo(map)
    const labelPositions: L.Point[] = []
    const bounds = map.getBounds().pad(0.06)
    function readingMarker(position: L.LatLngTuple, value: number | null, title: string, style: MarkerStyle = {}) {
      const point = map!.latLngToLayerPoint(position)
      const showNumber = !labelPositions.some(other => Math.abs(other.x - point.x) < 33 && Math.abs(other.y - point.y) < 23)
      if (showNumber) labelPositions.push(point)
      const marker = L.marker(position, {
        title, interactive: !placing, keyboard: !placing, zIndexOffset: showNumber ? 1000 : 0,
        icon: L.divIcon({ className: 'rad-map-marker', html: markerLabel(value, mode, style, showNumber),
          iconSize: showNumber ? [32, 24] : [12, 12], iconAnchor: showNumber ? [16, 12] : [6, 6] }),
      }).addTo(layer)
      marker.getElement()?.setAttribute('aria-label', title)
      return marker
    }
    function sourcePopup(label: string, origins: Map<string, string>) {
      const popup = document.createElement('div')
      popup.textContent = label
      for (const [sourceId, url] of origins) {
        const link = document.createElement('a')
        link.href = httpsLink(url)
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        link.textContent = sources.find(source => source.id === sourceId)?.short_name ?? sourceId
        popup.append(document.createElement('br'), link)
      }
      return popup
    }
    const priority = (row: RadiationStation) => (currentIds.has(row.id) ? 2 : 0) +
      (mode === 'departure' && row.baseline_usv_h !== null ? 1 : 0)
    const visible = (stations ?? []).toSorted((left, right) => priority(right) - priority(left))
    for (const rows of groupStations(map, visible, currentIds)) {
      const values = rows.flatMap(row => mode === 'values' ? [row.dose_usv_h] :
        row.baseline_usv_h === null ? [] : [row.dose_usv_h - row.baseline_usv_h])
      const value = values.length ? nanoRate(median(values)) : null
      const latitude = rows.reduce((acc, row) => acc + row.geometry.coordinates[1], 0) / rows.length
      const longitude = rows.reduce((acc, row) => acc + row.geometry.coordinates[0], 0) / rows.length
      const latest = rows.reduce((result, row) => millis(row.measured_at) > millis(result) ? row.measured_at : result, rows[0].measured_at)
      const station = rows[0]
      const stale = !currentIds.has(station.id)
      const name = rows.length === 1 ? station.name : text('Stanice v okolí', 'Stations in area') + ' · ' + rows.length
      const label = value === null ? text('Chybí pozadí', 'Background unavailable') :
        (mode === 'departure' ? text('Odchylka ', 'Departure ') + (value > 0 ? '+' : '') : '') + value + ' nSv/h'
      const sample = rows.length > 1 && values.length ? text('Medián', 'Median') + ' (' + values.length + ') · ' : ''
      const title = name + ' · ' + sample + label + (stale ? ' · ' + text('Starší měření', 'Older reading') : '')
      const [cs, en] = radiationStatistics[station.statistic ?? 'hourly-mean']
      readingMarker([latitude, longitude], value, title, { stale, review: !stale && rows.some(row => row.review) })
        .bindPopup(() => {
          const popup = sourcePopup(title + ' · ' + text(cs, en) + ' · ' + time(latest, locale),
            new Map(rows.map(row => [row.source_id, row.source_url])))
          const button = document.createElement('button')
          button.type = 'button'
          button.className = 'text-link'
          if (rows.length === 1) {
            button.textContent = text('Zobrazit průběh za 24 h', 'Show 24-hour history')
            button.addEventListener('click', () => onSelectStation(station.id))
          } else {
            button.textContent = text('Přiblížit stanice', 'Zoom to stations')
            button.addEventListener('click', () => {
              const bounds = L.latLngBounds(rows.map(row => {
                const [lon, lat] = row.geometry.coordinates
                return L.latLng(lat, lon)
              }))
              map.closePopup().fitBounds(bounds, { padding: [30, 30], animate: false })
            })
          }
          popup.append(document.createElement('br'), button)
          return popup
        })
    }
    const dailyAreas = mode === 'values' && dailyVisible && !destination ? daily ?? [] : []
    for (const area of dailyAreas) {
      const [west, south, east, north] = area.bounds
      const cellBounds = L.latLngBounds([south, west], [north, east])
      if (!bounds.intersects(cellBounds)) continue
      const value = nanoRate(area.median_usv_h)
      const color = valueScale.find(bin => value < bin.upper)!.color
      const title = text('Denní souhrn ruských měření', 'Russian daily readings by area')
      const label = title + ' · ' + value + ' nSv/h'
      const rectangle = L.rectangle(cellBounds, {
        pane: 'rad-daily-cells', color, dashArray: '4 4', weight: 1, fillOpacity: .20, className: 'rad-map-region', interactive: !placing,
      }).addTo(layer)
      const marker = readingMarker([(south + north) / 2, (west + east) / 2], value, label, { daily: true })
      const popup = () => sourcePopup(label + ' · ' + time(area.measured_on, locale, { dateStyle: 'medium' }) +
        ' · ' + text('Stanice', 'Stations') + ' · ' + area.station_count, new Map([[area.source_id, area.source_url]]))
      rectangle.bindPopup(popup)
      marker.bindPopup(popup)
    }
    return () => { layer.remove() }
  }, [map, stations, daily, dailyVisible, olderVisible, mode, viewport, freshnessKey, locale, text, sources,
    destination, radiusKm, placing, onSelectStation])

  useEffect(() => {
    if (map && geometry) return arrangeLabels(mapElement.current)
  }, [map, geometry, locale, viewport, stations, daily, dailyVisible, olderVisible, mode, freshnessKey])

  return <section className="panel map-panel radiation-map" aria-label={title}>
    <PanelHeading title={title} icon={<Layers size={18} />} />
    {!destination && <AreaReadings stations={stations ?? []} daily={daily ?? []} sources={sources} />}
    <div className="rad-map-controls">
      <div className="segmented" role="group" aria-label={text('Rozsah radiační mapy', 'Radiation map extent')}>
        {(Object.keys(views) as View[]).map(id => <button key={id} type="button" aria-pressed={!destination && view === id}
          onClick={() => { if (!destination && view === id) fit(); chooseDestination(); setView(id) }}>{text(views[id].labels[0], views[id].labels[1])}</button>)}
      </div>
      <div className="segmented" role="group" aria-label={text('Veličina na mapě', 'Mapped quantity')}>
        <button type="button" aria-pressed={mode === 'values'} onClick={() => setMode('values')}>{text('Naměřené hodnoty', 'Observed values')}</button>
        <button type="button" aria-pressed={mode === 'departure'} onClick={() => setMode('departure')}>{text('Odchylka od pozadí', 'Departure from background')}</button>
      </div>
      {mode === 'values' && !destination && <label className="rad-map-toggle"><input type="checkbox" checked={dailyVisible}
        onChange={event => setDailyVisible(event.target.checked)} />{text('Denní snímek Ruska', 'Russian daily snapshot')}</label>}
      <label className="rad-map-toggle"><input type="checkbox" checked={olderVisible}
        onChange={event => setOlderVisible(event.target.checked)} />{text('Zobrazit starší měření', 'Show older readings')}</label>
    </div>
    <details className="radiation-location">
      <summary>{destination ? (destination.name ?? text('Bod z mapy', 'Point on the map')) + ' · ' + radiusKm + ' km'
        : text('Najít lokalitu', 'Find a location')}</summary>
      <MapRadiusTools destination={destination} radiusKm={radiusKm} placing={placing} onRadius={setRadiusKm}
        onPlace={() => setPlacing(value => !value)} onDestination={chooseDestination} onClear={() => chooseDestination()} />
    </details>
    {stations && (destination || !stations.length) && <p className="rad-map-caption" role="status">
      {destination ? text('Stanice v okolí špendlíku', 'Stations around the pin') : text('Stanice ve výběru', 'Selected stations')} · {stations.length}
      {!stations.length && ' · ' + text('Chybějící údaje nevypovídají o úrovni záření.', 'Missing data do not indicate the level of radiation.')}
    </p>}
    <div className={'map-frame rad-map-frame' + (placing ? ' map-selecting' : '')}>
      <div className="interactive-map" ref={mapElement} role="region" aria-label={text('Interaktivní radiační mapa', 'Interactive radiation map')} />
      {mapFailed && <div className="map-overlay"><Empty action={
        <button type="button" className="button" onClick={() => setMapAttempt(value => value + 1)}>{t('retry')}</button>
      }>{text('Mapový podklad není dostupný.', 'The basemap is unavailable.')}</Empty></div>}
      <div className="map-zoom">
        <button type="button" className="map-button" aria-label={t('zoomIn')} onClick={() => map?.zoomIn()}><Plus size={17} /></button>
        <button type="button" className="map-button" aria-label={t('zoomOut')} onClick={() => map?.zoomOut()}><Minus size={17} /></button>
        <button type="button" className="map-button map-reset" aria-label={t('resetMap')}
          onClick={fit}><Crosshair size={17} /></button>
      </div>
      <div className="map-credits"><a href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noreferrer">Natural Earth</a></div>
    </div>
    <div className="rad-map-legend">
      <strong>{mode === 'values' ? text('Dávkový příkon', 'Dose rate') : text('Odchylka', 'Departure')} · nSv/h</strong>
      {(mode === 'values' ? valueScale : departureScale).map(bin => <span key={bin.label}>
        <i style={{ backgroundColor: bin.color }} />{locale === 'en' ? bin.en ?? bin.label : bin.label}</span>)}
      {mode === 'values' && dailyVisible && !destination && <span><i className="rad-legend-daily" />{text('Rusko · denní souhrn', 'Russia · daily summary')}</span>}
      {olderVisible && <span><i className="rad-legend-stale" />{text('Měření starší než 3 hodiny', 'Readings older than 3 hours')}</span>}
      <span><i className="rad-legend-gap" />{text('Bez dostupných údajů', 'No available readings')}</span>
    </div>
    <p className="rad-map-caption">{mode === 'values' ? text(
      'Čísla ukazují poslední měření nebo místní mediány. Druh a čas měření najdeš v detailu značky.',
      'Numbers show the latest observations or local medians. Select a marker for its statistic and measurement time.',
    ) : text('Odchylka je rozdíl proti pozadí stejné stanice. Pomlčka označuje chybějící pozadí. Malé značky otevři pro detail.',
      'Departure compares the reading with the same station’s background. A dash means background is unavailable. Select small markers for details.')}</p>
    {(failed || dailyFailed) && <p className="rad-map-caption source-checks" role="status">
      {text('Některá měření se nepodařilo aktualizovat.', 'Some readings could not be refreshed.')}
      <button type="button" className="text-link" onClick={retry}>{t('retry')}</button>
      {sources.filter(source => source.connector === 'enabled' && source.monitoring_topics?.includes('radiation') &&
        (source.method === 'roshydromet-daily' ? dailyFailed : failed)).map(source =>
        <SourceLink key={source.id} href={source.homepage}>{source.short_name}</SourceLink>)}
    </p>}
    {!stations && !failed && <p className="rad-map-caption" role="status">{t('loading')}</p>}
    <p className="rad-map-caption source-checks"><SourceLink href="https://remap.jrc.ec.europa.eu/">
      {text('Další evropské sítě · EURDEP', 'More European networks · EURDEP')}
    </SourceLink>
      {text('Při výpadku EURDEP', 'If EURDEP is unavailable')}
      <CheckLinks links={['monras', 'paa']} />
    </p>
  </section>
}
