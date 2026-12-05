import type { FeatureCollection, Geometry } from 'geojson'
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
export type LayersData = Record<(typeof layers)[number], MapData>
let geometryRequest: Promise<LayersData> | undefined
let countriesRequest: Promise<MapData> | undefined

export function administrativeFeatures(geometry: LayersData) {
  return [...geometry['czech-regions'].features, ...geometry['czech-districts'].features, ...geometry['german-regions'].features]
}

async function loadLayer(layer: string): Promise<MapData> {
  const response = await fetch(asset('maps/' + layer + '.geojson'))
  if (!response.ok) throw new Error('Map layer unavailable')
  return response.json()
}

export function getCountriesGeometry() {
  countriesRequest ??= loadLayer('countries').catch(error => {
    countriesRequest = undefined
    throw error
  })
  return countriesRequest
}

export function getGeometry() {
  geometryRequest ??= Promise.all(layers.map(async layer => {
    return [layer, await (layer === 'countries' ? getCountriesGeometry() : loadLayer(layer))] as const
  })).then(entries => Object.fromEntries(entries) as LayersData).catch(error => {
    geometryRequest = undefined
    throw error
  })
  return geometryRequest
}
