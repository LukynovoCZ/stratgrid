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
const layers = ['countries', 'czech-country', 'czech-regions', 'czech-districts', 'places', 'rivers'] as const
export type LayersData = Record<(typeof layers)[number], MapData>
let geometryRequest: Promise<LayersData> | undefined

export function getGeometry() {
  geometryRequest ??= Promise.all(layers.map(async layer => {
    const response = await fetch(asset('maps/' + layer + '.geojson'))
    if (!response.ok) throw new Error('Map layer unavailable')
    return [layer, await response.json()] as const
  })).then(entries => Object.fromEntries(entries) as LayersData).catch(error => {
    geometryRequest = undefined
    throw error
  })
  return geometryRequest
}
