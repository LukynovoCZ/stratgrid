import { Bookmark, MapPin, Search, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useUi } from '../../components/context'
import { Modal } from '../../components/Dialog'
import { SourceLink } from '../../components/Ui'
import { asset, countryName } from '../../services/data'
import { radiusChoices, type MapDestination, type RadiusKm } from './nearby'
import { maxPinName, maxSavedPins, pinName, readSavedPins, roundedPoint, savedPinsKey, writeSavedPins, type SavedPin } from './savedPins'
import './savedPins.css'

type City = [name: string, country: string, latitude: number, longitude: number, population: number, aliases: string[]]
type CityIndex = Map<string, { city: City; names: string[] }[]>
let cityRequest: Promise<CityIndex> | undefined

function indexCities(cities: City[]) {
  // Keep the source population order and index each alias once, even across map pages.
  const index: CityIndex = new Map()
  for (const city of cities) {
    const names = [city[0], ...city[5]].map(normalized)
    const entry = { city, names }
    for (const key of new Set(names.map(name => name.slice(0, 2)))) {
      const bucket = index.get(key)
      if (bucket) bucket.push(entry)
      else index.set(key, [entry])
    }
  }
  return index
}

function getCities() {
  cityRequest ??= fetch(asset('maps/destinations.json'), { signal: AbortSignal.timeout(15_000) }).then(response => {
    if (!response.ok) throw new Error('Destination index unavailable')
    return response.json() as Promise<City[]>
  }).then(indexCities).catch(error => {
    cityRequest = undefined
    throw error
  })
  return cityRequest
}

function normalized(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replaceAll('ł', 'l').trim()
}

export function MapRadiusTools({ destination, radiusKm, placing, onRadius, onPlace, onDestination, onClear }: {
  destination?: MapDestination; radiusKm: RadiusKm; placing: boolean; onRadius: (radius: RadiusKm) => void
  onPlace: () => void; onDestination: (destination: MapDestination) => void; onClear: () => void
}) {
  const { locale, text, t } = useUi()
  const [input, setInput] = useState('')
  const [pins, setPins] = useState(readSavedPins)
  const [draft, setDraft] = useState<string>()
  const [storageFailed, setStorageFailed] = useState(false)
  const point = destination && roundedPoint(destination.coordinates)
  const saved = pins.find(pin => point && pin.coordinates[0] === point[0] && pin.coordinates[1] === point[1])
  const full = !saved && pins.length >= maxSavedPins
  const saveLabel = saved ? text('Upravit místo', 'Edit place') : text('Uložit místo', 'Save place')
  const failure = text('Změnu se nepodařilo uložit. Zkontrolujte úložiště prohlížeče.',
    'Could not save your changes. Check browser storage.')
  const [cities, setCities] = useState<CityIndex>()
  const [retry, setRetry] = useState(0)
  const [failed, setFailed] = useState(false)
  const [cityQuery, countryQuery] = input.split(',', 2).map(normalized)
  const searching = cityQuery.length >= 2

  useEffect(() => {
    if (!searching || cities) return
    let cancelled = false
    setFailed(false)
    void getCities().then(result => { if (!cancelled) setCities(result) })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
  }, [searching, cities, retry])

  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (event.key === savedPinsKey || event.key === null) setPins(readSavedPins())
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [])

  function persist(next: SavedPin[]) {
    const success = writeSavedPins(next)
    setStorageFailed(!success)
    if (success) {
      setPins(next)
      setDraft(undefined)
    }
    return success
  }

  const matches = useMemo(() => {
    if (!cities || !searching) return []
    const exact: City[] = []
    const prefixes: City[] = []
    for (const { city, names } of cities.get(cityQuery.slice(0, 2)) ?? []) {
      const code = city[1]
      if (!names.some(name => name.startsWith(cityQuery))) continue
      if (countryQuery && normalized(code) !== countryQuery && !normalized(countryName(code, locale) ?? '').startsWith(countryQuery)) continue
      if (names.includes(cityQuery)) {
        exact.push(city)
        if (exact.length === 6) break
      } else if (prefixes.length < 6) prefixes.push(city)
    }
    return [...exact.map(city => ({ city, exact: true })), ...prefixes.map(city => ({ city, exact: false }))].slice(0, 6)
  }, [cities, searching, cityQuery, countryQuery, locale])

  function choose([name, code, latitude, longitude]: City) {
    setInput('')
    onDestination({ coordinates: [latitude, longitude], name: `${name}, ${countryName(code, locale)}` })
  }

  const placementHelp = text('Klikněte nebo klepněte do mapy. Z klávesnice použijte na mapě Enter pro její střed.',
    'Click or tap the map. With the map focused, press Enter to use its center.')

  return <section className="panel map-radius-tools" aria-label={text('Okolí špendlíku', 'Area around the pin')}>
    <div className="map-radius-controls">
      <div className="map-destination">
        <form className="filter-search" onSubmit={event => {
          event.preventDefault()
          if (matches.length === 1 || (matches[0]?.exact && !matches[1]?.exact)) choose(matches[0].city)
        }}>
          <Search size={16} aria-hidden="true" />
          <input type="search" autoComplete="off" aria-label={text('Cílové město', 'Destination city')}
            placeholder={text('Cílové město, např. Zgorzelec', 'Destination city, e.g. Zgorzelec')}
            value={input} onChange={event => setInput(event.target.value)} />
        </form>
        {searching && <div className="map-destinations">
          {matches.length ? <ul aria-label={text('Nalezená města', 'Matching cities')}>
            {matches.map(({ city }) => <li key={city.slice(0, 4).join('|')}>
              <button type="button" onClick={() => choose(city)}>{city[0]}<span>{countryName(city[1], locale)}</span></button>
            </li>)}
          </ul> : <p role="status">{failed ? text('Seznam měst se nepodařilo načíst. Bod můžete vybrat na mapě.',
            'The city index could not be loaded. You can select a point on the map.') : cities ?
            text('Město v seznamu nebylo nalezeno.', 'No city in the index matches your search.') : text('Načítám města…', 'Loading cities…')}</p>}
          {failed && <button type="button" className="text-link" onClick={() => setRetry(value => value + 1)}>{t('retry')}</button>}
          <div className="map-destination-credit"><SourceLink href="https://www.geonames.org/export/">GeoNames</SourceLink></div>
        </div>}
      </div>
      <label className="map-radius-select">
        {text('Poloměr', 'Radius')}
        <select className="control" value={radiusKm} onChange={event => onRadius(Number(event.target.value) as RadiusKm)}>
          {radiusChoices.map(radius => <option key={radius} value={radius}>{radius} km</option>)}
        </select>
      </label>
      <button type="button" className="button map-place-pin" aria-pressed={placing} onClick={() => { setInput(''); onPlace() }}>
        <MapPin size={16} aria-hidden="true" />{text('Zapíchnout špendlík', 'Drop a pin')}
      </button>
      {destination && <button type="button" className="button" onClick={onClear}>
        <X size={16} aria-hidden="true" />{text('Odebrat špendlík', 'Remove pin')}
      </button>}
    </div>
    {placing && <p className="map-radius-hint" role="status">{placementHelp}</p>}
    {destination && <div className="pin-caption">
      <p className="map-radius-hint">
        {destination.name ?? text('Bod z mapy', 'Point on the map')} · {radiusKm} km ·{' '}
        {text('Poloměr zahrnuje všechny země, kterých se dotýká.', 'The radius includes every country it touches.')}
      </p>
      {full ? <span className="map-radius-hint">{text('Pro další místo nejprve jedno smažte.', 'Delete a saved place to add another.')}</span>
        : <button type="button" className="text-link" aria-haspopup="dialog" onClick={() => {
          setStorageFailed(false)
          setDraft(pinName(saved?.name ?? destination.name ?? ''))
        }}><Bookmark size={15} aria-hidden="true" />{saveLabel}</button>}
    </div>}
    {pins.length > 0 && <div className="saved-pins">
      <span>{text('Moje místa', 'My places')}</span>
      <ul aria-label={text('Moje místa', 'My places')}>{pins.map(pin => <li key={pin.coordinates.join(',')}>
        <button type="button" aria-current={saved === pin && radiusKm === pin.radiusKm} onClick={() => {
          setInput('')
          onRadius(pin.radiusKm)
          onDestination({ name: pin.name, coordinates: pin.coordinates })
        }}>
          <strong>{pin.name}</strong><span>{pin.radiusKm} km</span>
        </button>
        <button type="button" aria-label={text('Smazat místo', 'Delete place') + ' · ' + pin.name}
          onClick={() => persist(pins.filter(other => other !== pin))}>
          <Trash2 size={14} aria-hidden="true" />
        </button>
      </li>)}</ul>
    </div>}
    {storageFailed && draft === undefined && <p role="alert" className="pin-notice">{failure}</p>}
    {draft !== undefined && point && <Modal title={saveLabel} onClose={() => {
      setDraft(undefined)
      setStorageFailed(false)
    }}>
      <form className="save-pin-form" onSubmit={event => {
        event.preventDefault()
        const name = pinName(draft)
        if (!name || full) return
        if (destination && persist([{ name, coordinates: point, radiusKm }, ...pins.filter(pin => pin !== saved)])) {
          onDestination({ ...destination, name })
        }
      }}>
        <label>{text('Název místa', 'Place name')}
          <input className="control" required autoFocus autoComplete="off" maxLength={maxPinName}
            value={draft} onChange={event => setDraft(event.target.value)} />
        </label>
        <p>{text('Název, zaokrouhlené souřadnice a poloměr se uloží jen v tomto prohlížeči. Místo pak najdete v mapě i v radiačních měřeních.',
          'The name, rounded coordinates and radius are saved in this browser only. Use this place on the main map and the radiation map.')}</p>
        {storageFailed && <p role="alert" className="pin-notice">{failure}</p>}
        <button type="submit" className="button" disabled={!pinName(draft) || full}>{text('Uložit', 'Save')} · {radiusKm} km</button>
      </form>
    </Modal>}
  </section>
}
