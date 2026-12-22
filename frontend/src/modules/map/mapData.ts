import type { FeatureCollection, Geometry } from 'geojson'
import type { LatLngBoundsLiteral } from 'leaflet'
import { asset } from '../../services/data'

export interface FeatureProperties {
  id?: string
  code?: string | null
  name: string
  country?: string
  region?: string
  rank?: number
  capital?: boolean
  label?: [number, number]
}

export type MapData = FeatureCollection<Geometry, FeatureProperties>
const layers = ['countries', 'czech-country', 'czech-regions', 'czech-districts', 'german-regions', 'places', 'rivers'] as const
export type LayersData = Record<(typeof layers)[number], MapData> & { partial: boolean }
export const centralBounds: LatLngBoundsLiteral = [[34, -15], [66, 40]]
const requests = new Map<string, Promise<MapData>>()
const missing: MapData = { type: 'FeatureCollection', features: [] }

export function administrativeFeatures(geometry: LayersData) {
  return [...geometry['czech-regions'].features, ...geometry['czech-districts'].features, ...geometry['german-regions'].features]
}

function loadLayer(layer: string): Promise<MapData> {
  const cached = requests.get(layer)
  if (cached) return cached
  const request = fetch(asset('maps/' + layer + '.geojson'), { signal: AbortSignal.timeout(15_000) })
    .then(async response => {
      if (!response.ok) throw new Error('Map layer unavailable')
      const data = await response.json()
      if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features)) throw new Error('Invalid map data')
      return data as MapData
    }).catch(error => {
      requests.delete(layer)
      throw error
    })
  requests.set(layer, request)
  return request
}

export function getCountriesGeometry(central = false) {
  return central ? loadLayer('central-europe').catch(() => loadLayer('countries')) : loadLayer('countries')
}

export async function getGeometry(central: boolean): Promise<LayersData> {
  const entries = await Promise.all(layers.map(async layer => {
    const request = layer === 'countries' ? getCountriesGeometry(central) : loadLayer(layer)
    return [layer, await request.catch(() => missing)] as const
  }))
  const partial = entries.some(([, layer]) => layer === missing)
  return { ...Object.fromEntries(entries), partial } as LayersData
}
