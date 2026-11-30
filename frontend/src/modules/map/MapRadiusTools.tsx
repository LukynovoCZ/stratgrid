import { MapPin, Search, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useUi } from '../../components/context'
import { SourceLink } from '../../components/Ui'
import { asset, countryName } from '../../services/data'
import { radiusChoices, type MapDestination, type RadiusKm } from './nearby'

type City = [name: string, country: string, latitude: number, longitude: number, population: number, aliases: string[]]
let cityRequest: Promise<City[]> | undefined

function getCities() {
  cityRequest ??= fetch(asset('maps/destinations.json')).then(response => {
    if (!response.ok) throw new Error('Destination index unavailable')
    return response.json() as Promise<City[]>
  }).catch(error => {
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
  const { locale, text } = useUi()
  const [input, setInput] = useState('')
  const [cities, setCities] = useState<City[]>()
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
  }, [searching, cities])

  const matches = useMemo(() => {
    if (!cities || !searching) return []
    const exact: City[] = []
    const prefixes: City[] = []
    for (const city of cities) {
      const [name, code, , , , aliases] = city
      const names = [name, ...aliases].map(normalized)
      if (!names.some(name => name.startsWith(cityQuery))) continue
      if (countryQuery && normalized(code) !== countryQuery && !normalized(countryName(code, locale) ?? '').startsWith(countryQuery)) continue
      if (names.includes(cityQuery)) exact.push(city)
      else if (prefixes.length < 6) prefixes.push(city)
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
          <div className="map-destination-credit"><SourceLink href="https://www.geonames.org/export/">GeoNames</SourceLink></div>
        </div>}
      </div>
      <label className="map-radius-select">
        {text('Poloměr', 'Radius')}
        <select className="control" value={radiusKm} onChange={event => onRadius(Number(event.target.value) as RadiusKm)}>
          {radiusChoices.map(radius => <option key={radius} value={radius}>{radius} km</option>)}
        </select>
      </label>
      <button type="button" className="button map-place-pin" aria-pressed={placing} onClick={onPlace}>
        <MapPin size={16} aria-hidden="true" />{text('Zapíchnout špendlík', 'Drop a pin')}
      </button>
      {destination && <button type="button" className="button" onClick={onClear}>
        <X size={16} aria-hidden="true" />{text('Odebrat špendlík', 'Remove pin')}
      </button>}
    </div>
    {placing && <p className="map-radius-hint" role="status">{placementHelp}</p>}
    {destination && <p className="map-radius-hint">
      {destination.name ?? text('Bod z mapy', 'Point on the map')} · {radiusKm} km ·{' '}
      {text('Poloměr zahrnuje všechny země, kterých se dotýká.', 'The radius includes every country it touches.')}
    </p>}
  </section>
}
