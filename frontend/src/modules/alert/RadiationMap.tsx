import L, { type LatLngBoundsExpression, type Map as LeafletMap } from 'leaflet'
import { Crosshair, Layers, Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useUi } from '../../components/context'
import { Empty, EventTime, PanelHeading, SourceLink } from '../../components/Ui'
import { countryName, europeanCountries, httpsLink, millis, time } from '../../services/data'
import type { DataSource, RadiationArea, RadiationStation } from '../../types/data'
import { getCountriesGeometry, type MapData } from '../map/mapData'
import { gammaRate, median, nanoRate, radiationFresh } from './radiationData'
import 'leaflet/dist/leaflet.css'

const views = {
  europe: { bounds: [[34, -13], [71, 61]] as LatLngBoundsExpression, labels: ['Evropa a Rusko', 'Europe and Russia'] as const },
  central: { bounds: [[47.6, 11.6], [55.6, 24.7]] as LatLngBoundsExpression, labels: ['Česko a Polsko', 'Czechia and Poland'] as const },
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

function markerLabel(value: number | null, mode: Mode, daily: boolean, review: boolean, showNumber: boolean) {
  const swatch = (mode === 'values' ? valueScale : departureScale).find(bin => value !== null && value < bin.upper)
  const label = document.createElement('span')
  label.className = 'rad-map-value' + (daily ? ' rad-map-daily' : '') + (review ? ' rad-map-review' : '')
  if (!showNumber) label.classList.add('rad-map-dot')
  if (swatch) {
    label.style.setProperty('--reading-bg', swatch.color)
    label.style.setProperty('--reading-text', swatch.text)
  }
  if (showNumber) label.textContent = value === null ? '—' : (mode === 'departure' && value > 0 ? '+' : '') + value
  return label
}

function groupStations(map: LeafletMap, stations: RadiationStation[]) {
  const zoom = map.getZoom()
  const bounds = map.getBounds().pad(0.06)
  const groups = new Map<string, RadiationStation[]>()
  for (const station of stations) {
    const [lon, lat] = station.geometry.coordinates
    if (!bounds.contains([lat, lon])) continue
    const point = map.project([lat, lon])
    const key = zoom >= 7 ? station.id : `${station.country}:${Math.floor(point.x / 34)}:${Math.floor(point.y / 30)}`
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
    { key: 'PL-N', label: text('Polsko · sever', 'Poland · north'), source: 'paa-radiation',
      filter: (row: RadiationStation) => row.country === 'PL' && row.geometry.coordinates[1] >= 52 },
    { key: 'PL-S', label: text('Polsko · jih', 'Poland · south'), source: 'paa-radiation',
      filter: (row: RadiationStation) => row.country === 'PL' && row.geometry.coordinates[1] < 52 },
  ]
  const latestDay = daily[0]?.measured_on
  return <div className="rad-area-grid">
    {splits.map(({ key, label, filter, source }) => {
      const all = stations.filter(filter)
      const fresh = all.filter(row => radiationFresh(row, now))
      const medianRate = fresh.length ? median(fresh.map(row => row.dose_usv_h)) : null
      const latest = (fresh.length ? fresh : all).reduce((last, row) => row.measured_at > last ? row.measured_at : last, '')
      const link = official(source)
      return <div key={key} className="rad-area-card" aria-label={label} role="group">
        <h3>{label}</h3>
        <strong>{medianRate === null ? '—' : gammaRate(medianRate, locale)}</strong>
        <p>{medianRate === null ? text('Čerstvá měření v přehledu chybí', 'No recent readings in this view')
          : text('Medián stanic', 'Station median') + ' · ' + fresh.length}</p>
        {latest && <p className="muted">{text('Poslední měření', 'Latest observation')} · <EventTime value={latest} /></p>}
        {link && <SourceLink href={link}>{key === 'CZ' ? 'MonRaS' : 'PAA'}</SourceLink>}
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

export function RadiationMap({ stations, daily, sources, failed, dailyFailed }: {
  stations?: RadiationStation[]; daily?: RadiationArea[]; sources: DataSource[]; failed: boolean; dailyFailed: boolean;
}) {
  const { locale, now, preferences, t, text } = useUi()
  const mapElement = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<LeafletMap>()
  const [geometry, setGeometry] = useState<MapData>()
  const [mapFailed, setMapFailed] = useState(false)
  const [view, setView] = useState<View>('europe')
  const [mode, setMode] = useState<Mode>('values')
  const [dailyVisible, setDailyVisible] = useState(true)
  const [viewport, setViewport] = useState(0)
  const title = text('Radiační mapa Evropy a Ruska', 'Radiation map of Europe and Russia')
  const dark = preferences.theme === 'dark'
  const freshnessKey = stations?.filter(row => radiationFresh(row, now)).map(row => row.id).join(',')

  useEffect(() => {
    let active = true
    void getCountriesGeometry().then(data => { if (active) setGeometry(data) })
      .catch(() => { if (active) setMapFailed(true) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!mapElement.current) return
    const instance = L.map(mapElement.current, {
      scrollWheelZoom: false, zoomControl: false, attributionControl: false,
      minZoom: 2, maxZoom: 11, zoomSnap: 0.25, maxBounds: [[27, -32], [83, 82]],
    })
    instance.createPane('rad-daily-cells').style.zIndex = '420'
    instance.createPane('rad-country-labels').style.zIndex = '430'
    instance.getPane('rad-country-labels')!.style.pointerEvents = 'none'
    const change = () => setViewport(value => value + 1)
    instance.on('moveend', change)
    const resize = new ResizeObserver(() => instance.invalidateSize({ pan: false }))
    resize.observe(mapElement.current)
    setMap(instance)
    return () => { resize.disconnect(); instance.remove() }
  }, [])

  useEffect(() => {
    map?.fitBounds(views[view].bounds, { padding: [14, 14], animate: false })
  }, [map, view])

  useEffect(() => {
    if (!map || !geometry) return
    const layer = L.geoJSON(geometry, { interactive: false, style: {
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
    const currentIds = new Set(freshnessKey?.split(','))
    const layer = L.layerGroup().addTo(map)
    const labelPositions: L.Point[] = []
    const bounds = map.getBounds().pad(0.06)
    function readingMarker(position: L.LatLngTuple, value: number | null, title: string, isDaily = false, review = false) {
      const point = map!.latLngToLayerPoint(position)
      const showNumber = !labelPositions.some(other => Math.abs(other.x - point.x) < 33 && Math.abs(other.y - point.y) < 23)
      if (showNumber) labelPositions.push(point)
      return L.marker(position, {
        title, zIndexOffset: showNumber ? 1000 : 0,
        icon: L.divIcon({ className: 'rad-map-marker', html: markerLabel(value, mode, isDaily, review, showNumber),
          iconSize: showNumber ? [32, 24] : [12, 12], iconAnchor: showNumber ? [16, 12] : [6, 6] }),
      }).addTo(layer)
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
    const visible = (stations ?? []).filter(row => europeanCountries.has(row.country) && row.country !== 'RU' &&
      currentIds.has(row.id))
    for (const rows of groupStations(map, visible)) {
      const values = rows.flatMap(row => mode === 'values' ? [row.dose_usv_h] :
        row.baseline_usv_h === null ? [] : [row.dose_usv_h - row.baseline_usv_h])
      const value = values.length ? nanoRate(median(values)) : null
      const latitude = rows.reduce((acc, row) => acc + row.geometry.coordinates[1], 0) / rows.length
      const longitude = rows.reduce((acc, row) => acc + row.geometry.coordinates[0], 0) / rows.length
      const latest = rows.reduce((result, row) => millis(row.measured_at) > millis(result) ? row.measured_at : result, rows[0].measured_at)
      const name = rows.length === 1 ? rows[0].name : text('Stanice v okolí', 'Stations in area') + ' · ' + rows.length
      const label = value === null ? text('Chybí pozadí', 'Background unavailable') : value + ' nSv/h'
      readingMarker([latitude, longitude], value, name + ' · ' + label, false, rows.some(row => row.review))
        .bindPopup(() => sourcePopup(name + ' · ' + label + ' · ' + time(latest, locale),
          new Map(rows.map(row => [row.source_id, row.source_url]))))
    }
    const dailyAreas = mode === 'values' && dailyVisible ? daily ?? [] : []
    for (const area of dailyAreas) {
      const [west, south, east, north] = area.bounds
      const cellBounds = L.latLngBounds([south, west], [north, east])
      if (!bounds.intersects(cellBounds)) continue
      const value = nanoRate(area.median_usv_h)
      const color = valueScale.find(bin => value < bin.upper)!.color
      const title = text('Denní souhrn ruských měření', 'Russian daily readings by area')
      const label = title + ' · ' + value + ' nSv/h'
      const rectangle = L.rectangle(cellBounds, {
        pane: 'rad-daily-cells', color, dashArray: '4 4', weight: 1, fillOpacity: .20, className: 'rad-map-region',
      }).addTo(layer)
      const marker = readingMarker([(south + north) / 2, (west + east) / 2], value, label, true)
      const popup = () => sourcePopup(label + ' · ' + time(area.measured_on, locale, { dateStyle: 'medium' }) +
        ' · ' + text('Stanice', 'Stations') + ' · ' + area.station_count, new Map([[area.source_id, area.source_url]]))
      rectangle.bindPopup(popup)
      marker.bindPopup(popup)
    }
    return () => { layer.remove() }
  }, [map, stations, daily, dailyVisible, mode, viewport, freshnessKey, locale, text, sources])

  return <section className="panel map-panel radiation-map" aria-label={title}>
    <PanelHeading title={title} icon={<Layers size={18} />} />
    <AreaReadings stations={stations ?? []} daily={daily ?? []} sources={sources} />
    <div className="rad-map-controls">
      <div className="segmented" role="group" aria-label={text('Rozsah radiační mapy', 'Radiation map extent')}>
        {(Object.keys(views) as View[]).map(id => <button key={id} type="button" aria-pressed={view === id}
          onClick={() => setView(id)}>{text(views[id].labels[0], views[id].labels[1])}</button>)}
      </div>
      <div className="segmented" role="group" aria-label={text('Veličina na mapě', 'Mapped quantity')}>
        <button type="button" aria-pressed={mode === 'values'} onClick={() => setMode('values')}>{text('Naměřené hodnoty', 'Observed values')}</button>
        <button type="button" aria-pressed={mode === 'departure'} onClick={() => setMode('departure')}>{text('Odchylka od pozadí', 'Departure from background')}</button>
      </div>
      {mode === 'values' && <label className="rad-map-toggle"><input type="checkbox" checked={dailyVisible}
        onChange={event => setDailyVisible(event.target.checked)} />{text('Denní snímek Ruska', 'Russian daily snapshot')}</label>}
    </div>
    <div className="map-frame rad-map-frame">
      <div className="interactive-map" ref={mapElement} role="region" aria-label={text('Interaktivní radiační mapa', 'Interactive radiation map')} />
      {mapFailed && <div className="map-overlay"><Empty>{text('Mapový podklad není dostupný.', 'The basemap is unavailable.')}</Empty></div>}
      <div className="map-zoom">
        <button type="button" className="map-button" aria-label={t('zoomIn')} onClick={() => map?.zoomIn()}><Plus size={17} /></button>
        <button type="button" className="map-button" aria-label={t('zoomOut')} onClick={() => map?.zoomOut()}><Minus size={17} /></button>
        <button type="button" className="map-button map-reset" aria-label={t('resetMap')}
          onClick={() => map?.fitBounds(views[view].bounds, { padding: [14, 14] })}><Crosshair size={17} /></button>
      </div>
      <div className="map-credits"><a href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noreferrer">Natural Earth</a></div>
    </div>
    <div className="rad-map-legend">
      <strong>{mode === 'values' ? text('Dávkový příkon', 'Dose rate') : text('Odchylka', 'Departure')} · nSv/h</strong>
      {(mode === 'values' ? valueScale : departureScale).map(bin => <span key={bin.label}>
        <i style={{ backgroundColor: bin.color }} />{locale === 'en' ? bin.en ?? bin.label : bin.label}</span>)}
      {mode === 'values' && dailyVisible && <span><i className="rad-legend-daily" />{text('Rusko · denní souhrn', 'Russia · daily summary')}</span>}
      <span><i className="rad-legend-gap" />{text('Bez čerstvých údajů', 'No recent readings')}</span>
    </div>
    <p className="rad-map-caption">{mode === 'values' ? text(
      'Čísla ukazují poslední hodinové hodnoty nebo místní mediány. Malé značky otevři pro detail. Přerušovaný obrys označuje ruské denní údaje.',
      'Numbers show the latest hourly readings or local medians. Select small markers for details. Dashed outlines mark Russian daily data.',
    ) : text('Odchylka je rozdíl proti pozadí stejné stanice. Pomlčka označuje chybějící pozadí. Malé značky otevři pro detail.',
      'Departure compares the reading with the same station’s background. A dash means background is unavailable. Select small markers for details.')}</p>
    {(failed || dailyFailed) && <p className="rad-map-caption" role="status">{text('Některá měření se nepodařilo aktualizovat.',
      'Some readings could not be refreshed.')}</p>}
    {!stations && !failed && <p className="rad-map-caption" role="status">{t('loading')}</p>}
  </section>
}
