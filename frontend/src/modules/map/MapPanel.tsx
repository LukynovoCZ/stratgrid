import L, { type LatLngBoundsExpression, type LatLngTuple, type LayerGroup, type Map as LeafletMap } from 'leaflet'
import type { Feature, Geometry, Point } from 'geojson'
import { ArrowUpRight, Crosshair, Layers, Map as MapIcon, Minus, Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useUi } from '../../components/context'
import { PanelHeading, PeriodSelect, ScopeSelect } from '../../components/Ui'
import { routeLink } from '../../hooks/useRoute'
import { currentAlert, hour, millis, publishedTime, scopeIncludes, time } from '../../services/data'
import type { AlertRecord, EventRecord, PublicConfiguration, RadiationStation, Scope } from '../../types/data'
import { gammaRate, radiationFresh } from '../alert/radiationData'
import { observeMapSize } from './mapSize'
import { arrangeLabels } from './mapLabels'
import { administrativeFeatures, centralBounds, getGeometry, type FeatureProperties, type LayersData, type MapData } from './mapData'
import type { MapCoordinates, MapDestination, RadiusKm } from './nearby'
import 'leaflet/dist/leaflet.css'

const extents: Record<Scope, LatLngBoundsExpression> = {
  CZ: [[48.51, 12.03], [51.07, 18.90]], SK: [[47.72, 16.82], [49.64, 22.58]],
  DE: [[47.27, 5.86], [55.06, 15.04]],
  EU: [[34.0, -13], [68.4, 42]], WORLD: [[-54, -166], [80, 166]],
}

const mapColors = {
  dark: { foreign: '#121F2D', border: '#2B4051', czech: '#182D3D', region: '#416174', district: '#314B60', outline: '#6393AA', river: '#31566A' },
  light: { foreign: '#DEE6E9', border: '#A5B7BF', czech: '#D6E9ED', region: '#789EAA', district: '#ACCAD0', outline: '#448092', river: '#82BAC9' },
}

function htmlLabel(value: string, className: string) {
  const element = document.createElement('span')
  element.textContent = value
  element.className = className
  element.setAttribute('aria-hidden', 'true')
  return element
}

function addLabel(group: LayerGroup, coordinates: [number, number], text: string, className: string) {
  L.marker([coordinates[1], coordinates[0]], {
    icon: L.divIcon({ className: 'base-map-label', html: htmlLabel(text, className), iconAnchor: [0, 0], iconSize: [0, 0] }),
    pane: 'geography-labels', interactive: false, keyboard: false, zIndexOffset: -10,
  }).addTo(group)
}

interface MapPin {
  event: EventRecord
  coordinates: LatLngTuple
  alert: boolean
}

function labelIndex(features: Feature<Geometry, FeatureProperties>[]) {
  return new Map(features.filter(feature => feature.properties.label).map(({ properties }) => [
    properties.id ?? properties.code, [properties.label![1], properties.label![0]] as LatLngTuple,
  ]))
}

function pinData(geometry: LayersData, events: EventRecord[], alerts: AlertRecord[], scope: Scope, now: number, warningLayer: boolean, reportLayer: boolean, regional: boolean) {
  const areaCenters = labelIndex(administrativeFeatures(geometry))
  const countryCenters = labelIndex(geometry.countries.features)
  const byDistrict = new Map(geometry['czech-districts'].features.map(feature => [feature.properties.id, feature.properties.region]))
  const warnings = new Map(alerts.filter(alert => currentAlert(alert, now) === 'active').map(alert => [alert.event_id, alert]))
  const result: MapPin[] = []
  for (const event of events) {
    if (!scopeIncludes(scope, event.country)) continue
    if (event.official_warning) {
      const warning = warnings.get(event.event_id)?.warning
      if (!warning || !warningLayer) continue
      const ids = regional || !warning.district_ids.length ? warning.region_ids : warning.district_ids
      for (const area of ids) {
        const coordinates = areaCenters.get(area)
        if (coordinates) result.push({ event, coordinates, alert: true })
      }
      continue
    }
    if (!reportLayer) continue
    const point = event.geometry?.coordinates
    const region = event.region ?? byDistrict.get(event.district ?? undefined)
    const area = regional ? areaCenters.get(region) : areaCenters.get(event.district) ?? areaCenters.get(region)
    const center = point ? [point[1], point[0]] as LatLngTuple : area ??
      (event.geographic_precision === 'country' ? countryCenters.get(event.country) : undefined)
    if (center && (event.kind !== 'institutional' || event.geographic_precision !== 'country')) {
      result.push({ event, coordinates: center, alert: false })
    }
  }
  return result
}

export function MapPanel({ events, alerts, scope, country, onScope, configuration, full = false, mapLinkQuery, period, onPeriod,
  destination, radiusKm, onPick, onGeometry, radiation }: {
  events: EventRecord[]; alerts: AlertRecord[]; scope: Scope; onScope: (scope: Scope) => void;
  period?: number; onPeriod?: (period: number) => void;
  country?: string; configuration?: PublicConfiguration; full?: boolean; mapLinkQuery?: Record<string, string>;
  destination?: MapDestination; radiusKm?: RadiusKm; onPick?: (coordinates: MapCoordinates) => void;
  onGeometry?: (geometry: LayersData) => void;
  radiation?: { enabled: boolean; stations?: RadiationStation[]; onToggle: (enabled: boolean) => void; onSelect: (id: string) => void };
}) {
  const { now, preferences, selectEvent, locale, t, text } = useUi()
  const element = useRef<HTMLDivElement>(null)
  const map = useRef<LeafletMap | null>(null)
  const [geometry, setGeometry] = useState<LayersData>()
  const [expanded, setExpanded] = useState(false)
  const [retry, setRetry] = useState(0)
  const [districts, setDistricts] = useState(true)
  const [regional, setRegional] = useState(false)
  const [warningLayer, setWarningLayer] = useState(true)
  const [reportLayer, setReportLayer] = useState(true)
  const [osm, setOsm] = useState(configuration?.map.default_layer === 'osm')
  const [layersOpen, setLayersOpen] = useState(false)
  const [zoom, setZoom] = useState(6)
  const [cluster, setCluster] = useState<string[]>([])
  const automatic = useRef(true)
  const [viewport, setViewport] = useState(0)
  const colors = mapColors[preferences.theme]
  const isCzech = !destination && (scope === 'CZ' || country === 'CZ')
  const localScope = ['CZ', 'DE', 'SK'].includes(country || scope)
  const central = !expanded && (destination && radiusKm
    ? L.latLngBounds(centralBounds).contains(L.latLng(destination.coordinates).toBounds(radiusKm * 2000))
    : localScope)
  const countryFeature = !country || destination || localScope ? undefined :
    geometry?.countries.features.find(feature => feature.properties.code === country)
  const radiationEnabled = radiation?.enabled
  const radiationStations = radiation?.stations
  const selectStation = radiation?.onSelect
  const picking = !!onPick
  const staleStations = useMemo(() => radiationStations?.filter(station => !radiationFresh(station, now)).map(station => station.id).join(','), [radiationStations, now])

  useEffect(() => {
    let cancelled = false
    void getGeometry(central).then(result => {
      if (cancelled) return
      setGeometry(result)
      onGeometry?.(result)
    })
    return () => { cancelled = true }
  }, [retry, onGeometry, central])

  useEffect(() => {
    if (!element.current) return
    const instance = L.map(element.current, {
      // Leaflet ignores fitBounds during an animated zoom, including a quick reset.
      zoomAnimation: false, trackResize: false, scrollWheelZoom: false, zoomControl: false, attributionControl: false, zoomSnap: 0.25, zoomDelta: 0.75,
      minZoom: 1, maxZoom: 13, maxBounds: [[-83, -180], [86, 180]], worldCopyJump: false,
    })
    instance.createPane('area-overlay').style.zIndex = '420'
    instance.getPane('area-overlay')!.style.pointerEvents = 'none'
    instance.createPane('geography-labels').style.zIndex = '460'
    instance.getPane('geography-labels')!.style.pointerEvents = 'none'
    instance.createPane('radiation-stations').style.zIndex = '455'
    const change = () => setZoom(instance.getZoom())
    instance.on('zoomend', change)
    const coverage = L.latLngBounds(centralBounds)
    const updateViewport = () => {
      if (!coverage.contains(instance.getBounds())) setExpanded(true)
      setViewport(value => value + 1)
    }
    instance.on('moveend', updateViewport)
    map.current = instance
    return () => {
      instance.off('moveend', updateViewport)
      instance.remove()
      map.current = null
    }
  }, [])

  const fit = () => {
    const instance = map.current
    if (!instance) return
    const padding = instance.getSize().x < 550 ? 18 : 31
    const bounds = destination && radiusKm ? L.latLng(destination.coordinates).toBounds(radiusKm * 2000) :
      countryFeature ? L.geoJSON(countryFeature).getBounds() : null
    const fallback = country === 'CZ' || country === 'DE' || country === 'SK' ? country : scope
    instance.fitBounds(bounds?.isValid() ? bounds : extents[fallback], { padding: [padding, padding], animate: false, maxZoom: 8 })
    automatic.current = true
    setZoom(instance.getZoom())
    setCluster([])
  }

  useEffect(() => {
    if (map.current) return observeMapSize(map.current, automatic, fit)
  }, [scope, full, country, countryFeature, destination, radiusKm])

  useEffect(() => {
    const instance = map.current
    if (!instance || !onPick) return
    const place = (location: L.LatLng) => {
      const { lat, lng } = location.wrap()
      onPick([lat, lng])
    }
    const click = (event: L.LeafletMouseEvent) => place(event.latlng)
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && event.target === instance.getContainer()) place(instance.getCenter())
    }
    instance.on('click', click)
    instance.getContainer().addEventListener('keydown', key)
    setCluster([])
    return () => {
      instance.off('click', click)
      instance.getContainer().removeEventListener('keydown', key)
    }
  }, [onPick])

  useEffect(() => {
    const instance = map.current
    if (!instance || !destination || !radiusKm) return
    const group = L.layerGroup().addTo(instance)
    const color = preferences.theme === 'dark' ? '#85d8ed' : '#067087'
    L.circle(destination.coordinates, { radius: radiusKm * 1000, color, weight: 2,
      fillColor: color, fillOpacity: 0.12, interactive: false, className: 'map-radius-circle', pane: 'area-overlay' }).addTo(group)
    L.marker(destination.coordinates, {
      icon: L.divIcon({ className: 'map-destination-icon', iconAnchor: [10, 23], iconSize: [20, 23] }),
      zIndexOffset: 1000, interactive: false, keyboard: false,
    }).addTo(group)
    return () => { group.remove() }
  }, [destination, radiusKm, preferences.theme])

  useEffect(() => {
    const instance = map.current
    if (!instance || !osm || !configuration?.map.tile_url.startsWith('https://')) return
    const layer = L.tileLayer(configuration.map.tile_url, { maxNativeZoom: 19, noWrap: true }).addTo(instance)
    return () => { layer.remove() }
  }, [osm, configuration])

  useEffect(() => {
    const instance = map.current
    if (!instance || !geometry || !radiationEnabled || !radiationStations?.length) return
    const group = L.layerGroup().addTo(instance)
    const bounds = instance.getBounds().pad(0.15)
    const stale = new Set(staleStations?.split(','))
    for (const station of radiationStations) {
      const [longitude, latitude] = station.geometry.coordinates
      if (!bounds.contains([latitude, longitude])) continue
      const color = stale.has(station.id) ? colors.border : station.review ? '#e5a84e' : '#58c0a2'
      const marker = L.circleMarker([latitude, longitude], {
        radius: zoom >= 7 ? 5 : 3, color, weight: 1, fillColor: color, fillOpacity: 0.8,
        interactive: !picking, bubblingMouseEvents: false, className: 'map-radiation-station', pane: 'radiation-stations',
      }).addTo(group)
      if (!picking) {
        marker.bindPopup(() => {
          const label = document.createElement('span')
          label.textContent = station.name + ' · ' + gammaRate(station.dose_usv_h, locale) +
            ' · ' + time(station.measured_at, locale) + (stale.has(station.id) ? ' · ' + t('stale') : '')
          return label
        }, { autoPan: false })
        marker.on('click', () => selectStation?.(station.id))
      }
    }
    return () => { group.remove() }
  }, [colors.border, geometry, radiationEnabled, radiationStations, picking, zoom, locale, selectStation, t, staleStations, viewport])

  const showCzech = isCzech || zoom > 5
  const showDistricts = districts && zoom >= 5.7
  const showGerman = scope === 'DE' || country === 'DE' || zoom >= 6
  useEffect(() => {
    const instance = map.current
    if (!instance || !geometry) return
    const group = L.layerGroup().addTo(instance)
    if (!osm) {
      L.geoJSON(geometry.countries, { interactive: false, style: {
        color: colors.border, weight: 1, fillColor: colors.foreign, fillOpacity: 1,
      } }).addTo(group)
    }
    if (showCzech) {
      if (!osm) {
        L.geoJSON(geometry['czech-country'], { interactive: false, style: {
          color: colors.outline, weight: 1.6, fillColor: colors.czech, fillOpacity: 1,
        } }).addTo(group)
        L.geoJSON(geometry.rivers, { interactive: false, style: { color: colors.river, weight: 1, opacity: 0.8 } }).addTo(group)
      }
      if (showDistricts) {
        L.geoJSON(geometry['czech-districts'], { interactive: false, style: { color: colors.district, weight: 0.65, fill: false } }).addTo(group)
      }
      L.geoJSON(geometry['czech-regions'], { interactive: false, style: { color: colors.region, weight: 1, fill: false } }).addTo(group)
    }
    if (!osm && showGerman) {
      L.geoJSON(geometry['german-regions'], { interactive: false, style: { color: colors.region, weight: 0.85, fill: false } }).addTo(group)
    }
    return () => { group.remove() }
  }, [geometry, colors, showGerman, showCzech, showDistricts, osm])

  useEffect(() => {
    const instance = map.current
    if (!instance || !geometry || osm) return
    const group = L.layerGroup().addTo(instance)
    const bounds = instance.getBounds().pad(0.15)
    const names = new Intl.DisplayNames([locale], { type: 'region' })
    const context = new Set(['DE', 'PL', 'AT', 'SK'])
    for (const feature of geometry.countries.features) {
      const { code, name, label } = feature.properties
      if (!label || !bounds.contains([label[1], label[0]]) || (!destination && scope !== 'WORLD' && !scopeIncludes(scope, code ?? null) && !context.has(code ?? ''))) continue
      if ((!destination && scope === 'WORLD' && !country) || (isCzech && zoom <= 5.5)) continue
      if (isCzech && code === 'CZ') continue
      addLabel(group, label, code ? names.of(code) ?? name : name,
        'carto-country')
    }
    const localCities = new Set(['Praha', 'Brno', 'Ostrava', 'Plzeň', 'Liberec', 'Olomouc',
      'České Budějovice', 'Hradec Králové', 'Jihlava', 'Zlín', 'Karlovy Vary', 'Ústí nad Labem', 'Pardubice',
      'Hamburg', 'Frankfurt', 'Munich', 'Dresden', 'Wrocław', 'Linz', 'Vienna', 'Bratislava', 'Görlitz', 'Regensburg', 'Bielsko-Biała'])
    const germanView = !destination && (country || scope) === 'DE'
    if (zoom >= 5.5 || (germanView && zoom >= 4.5)) {
      const localized: Record<string, string> = locale === 'cs'
        ? { Munich: 'Mnichov', Berlin: 'Berlín', Dresden: 'Drážďany', Vienna: 'Vídeň', Hamburg: 'Hamburk',
            Kraków: 'Krakov', Budapest: 'Budapešť', Luxembourg: 'Lucemburk', Brussels: 'Brusel', Ljubljana: 'Lublaň', København: 'Kodaň' }
        : { Praha: 'Prague', København: 'Copenhagen' }
      for (const feature of geometry.places.features as Feature<Point, FeatureProperties>[]) {
        const { name, capital } = feature.properties
        if (!capital && !localCities.has(name) && zoom < 8) continue
        const [lon, lat] = feature.geometry.coordinates
        if (!bounds.contains([lat, lon])) continue
        addLabel(group, feature.geometry.coordinates as [number, number], localized[name] ?? name, capital ? 'carto-city carto-capital' : 'carto-city')
      }
    }
    return () => { group.remove() }
  }, [geometry, scope, country, isCzech, osm, zoom, locale, destination, viewport])

  const availablePins = useMemo(() => geometry ? pinData(geometry, events, alerts, destination ? 'WORLD' : scope,
    now, warningLayer, reportLayer, regional && isCzech) : [],
    [geometry, events, alerts, scope, now, warningLayer, reportLayer, regional, isCzech, destination])
  const pins = useMemo(() => period ? availablePins.filter(pin =>
    pin.alert || millis(publishedTime(pin.event)) >= now - period * 24 * hour) : availablePins,
    [availablePins, now, period])
  const pinnedEvents = useMemo(() => [...new Map(pins.map(pin => [pin.event.event_id, pin.event])).values()], [pins])

  const clusterEvents = pinnedEvents.filter(event => cluster.includes(event.event_id))

  useEffect(() => {
    const instance = map.current
    if (!instance || !geometry) return
    const group = L.layerGroup().addTo(instance)
    const featured = new Set(pins.filter(pin => pin.alert).map(pin => pin.event.event_id))
    const areaIds = new Set(alerts.filter(alert => featured.has(alert.event_id)).flatMap(alert =>
      alert.warning.district_ids.length ? alert.warning.district_ids : alert.warning.region_ids))
    const affected = [...geometry['czech-regions'].features, ...geometry['czech-districts'].features]
      .filter(feature => areaIds.has(feature.properties.id ?? ''))
    if (affected.length) L.geoJSON({ type: 'FeatureCollection', features: affected } as MapData, { interactive: false, pane: 'area-overlay', style: {
      fillColor: '#E3AD4F', fillOpacity: 0.18, color: '#BB914C', weight: 1.15, dashArray: '3 3',
    } }).addTo(group)
    const buckets = new Map<string, MapPin[]>()
    for (const pin of pins) {
      const screen = instance.project(pin.coordinates, zoom)
      const key = Math.floor(screen.x / 47) + ':' + Math.floor(screen.y / 47)
      const bucket = buckets.get(key) ?? []
      bucket.push(pin)
      buckets.set(key, bucket)
    }
    for (const bucket of buckets.values()) {
      const records = [...new Map(bucket.map(pin => [pin.event.event_id, pin.event])).values()]
      const point = bucket[0].coordinates
      const official = bucket.some(pin => pin.alert)
      const mapPin = document.createElement('span')
      mapPin.className = 'map-pin ' + (official ? 'map-pin-warning' : 'map-pin-event')
      mapPin.textContent = records.length > 1 ? String(records.length) : official ? '!' : '•'
      mapPin.setAttribute('aria-hidden', 'true')
      const marker = L.marker(point, {
        icon: L.divIcon({ html: mapPin, className: 'map-pin-wrapper', iconSize: [25, 25], iconAnchor: [12, 12] }),
        title: records.length > 1 ? text(records.length + ' záznamů', records.length + ' records') : records[0].title,
        keyboard: true,
      }).addTo(group)
      marker.getElement()?.setAttribute('aria-label', marker.options.title ?? '')
      marker.on('click', () => {
        if (records.length === 1) selectEvent(records[0])
        else setCluster(records.map(event => event.event_id))
      })
    }
    return () => { group.remove() }
  }, [geometry, pins, zoom, alerts, selectEvent, text])

  useEffect(() => {
    if (geometry && !osm) return arrangeLabels(element.current)
  }, [geometry, osm, scope, country, destination, zoom, locale, viewport, pins])

  return <section className={'panel map-panel' + (full ? ' map-full' : '')}>
    <PanelHeading title={t('mapTitle')} icon={<MapIcon size={18} />} action={full
      ? !destination && <ScopeSelect value={scope} onChange={onScope} label={t('defaultMap')} />
      : <div className="map-preview-tools">
          {period !== undefined && onPeriod && <PeriodSelect value={period} onChange={onPeriod} />}
          <a href={routeLink('map', mapLinkQuery ?? { scope })} className="icon-button panel-icon" aria-label={t('mapView')} title={t('mapView')}><ArrowUpRight size={19} /></a>
        </div>} />
    <div className={'map-frame' + (osm && preferences.theme === 'dark' ? ' map-tiles-dark' : '') + (onPick ? ' map-selecting' : '')}>
      <div className="interactive-map" ref={element} role="region" aria-label={t('mapTitle')} />
      <div className="map-grid" aria-hidden="true" />
      <div className="map-toolbar">
        <button type="button" className="map-button layer-button" onClick={() => setLayersOpen(value => !value)}
          aria-label={t('mapLayers')} aria-expanded={layersOpen}><Layers size={17} /><span>{t('mapLayers')}</span></button>
        {layersOpen && <div className="map-layer-menu">
          <label><input type="checkbox" checked={districts} onChange={event => setDistricts(event.target.checked)} />{t('showDistricts')}</label>
          {isCzech && <label><input type="checkbox" checked={regional} onChange={event => setRegional(event.target.checked)} />{text('Seskupit po krajích', 'Group by region')}</label>}
          <label><input type="checkbox" checked={warningLayer} onChange={event => setWarningLayer(event.target.checked)} />{t('showAlerts')}</label>
          <label><input type="checkbox" checked={reportLayer} onChange={event => setReportLayer(event.target.checked)} />{t('showReports')}</label>
          {radiation && <label><input type="checkbox" checked={radiation.enabled}
            onChange={event => radiation.onToggle(event.target.checked)} />{t('radiation')}</label>}
          {configuration && <label><input type="checkbox" checked={osm} onChange={event => setOsm(event.target.checked)} />{t('mapTiles')}: {configuration.map.tile_attribution}</label>}
        </div>}
      </div>
      <div className="map-zoom">
        <button type="button" className="map-button" aria-label={t('zoomIn')} onClick={() => map.current?.zoomIn()}><Plus size={17} /></button>
        <button type="button" className="map-button" aria-label={t('zoomOut')} onClick={() => map.current?.zoomOut()}><Minus size={17} /></button>
        <button type="button" className="map-button map-reset" aria-label={t('resetMap')} onClick={fit}><Crosshair size={17} /></button>
      </div>
      <div className="map-credits">
        {osm && <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© {configuration?.map.tile_attribution}</a>}
        <a href="https://ags.cuzk.gov.cz/arcgis/rest/services/RUIAN/MapServer" target="_blank" rel="noreferrer">© ČÚZK</a>
        <a href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noreferrer">Natural Earth</a>
      </div>
      {clusterEvents.length > 0 && <div className="map-cluster-menu">
        <button type="button" className="text-link" onClick={() => setCluster([])}>{t('close')}</button>
        <ul>{clusterEvents.map(event => <li key={event.event_id}><button type="button" onClick={() => selectEvent(event)}>{event.title}</button></li>)}</ul>
      </div>}
    </div>
    <div className="map-legend">
      <span><i className="legend-outline" />{t('granularity')}</span>
      {warningLayer && <span><i className="legend-alert">!</i>{t('alerts')}</span>}
      {reportLayer && <span><i className="legend-event" />{t('recorded')}</span>}
      {radiationEnabled && <span><i className="legend-radiation" />{t('radiation')}</span>}
    </div>
    {geometry?.partial && <p className="rad-map-caption" role="status">
      {text('Některé mapové vrstvy se nepodařilo načíst. Výsledky mohou být neúplné.',
        'Some map layers could not be loaded. Results may be incomplete.')} {' '}
      <button type="button" className="text-link" onClick={() => setRetry(value => value + 1)}>{t('retry')}</button>
    </p>}
    {geometry && !geometry.partial && pins.length === 0 && (warningLayer || reportLayer) && <p className="rad-map-caption">
      {availablePins.length > 0 && onPeriod
        ? <>{text('Pro vybrané období nemáme události s polohou.', 'No mapped reports for this period.')} {' '}
            <button type="button" className="text-link" onClick={() => onPeriod(0)}>
              {text('Zobrazit starší události', 'Show older events')} ({availablePins.length})
            </button></>
        : text('V tomto výběru nejsou události s doloženou polohou.', 'There are no records with a documented location in this selection.')}
    </p>}
    {full && <details className="map-accessible"><summary>{t('listAlternative')} ({pinnedEvents.length})</summary>
      <p>{t('mapNoPosition')}</p>
      <ul>{pinnedEvents.map(event => <li key={event.event_id}><button type="button" className="text-link" onClick={() => selectEvent(event)}>{event.title}</button></li>)}</ul>
    </details>}
  </section>
}
