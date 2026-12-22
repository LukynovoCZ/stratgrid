import type { Geometry, Position } from 'geojson'
import type { AlertRecord, EventRecord } from '../../types/data'
import { administrativeFeatures, type LayersData } from './mapData'

export type MapCoordinates = [latitude: number, longitude: number]
export type MapDestination = { coordinates: MapCoordinates; name?: string }
export const radiusChoices = [150, 200] as const
export type RadiusKm = typeof radiusChoices[number]

const radians = Math.PI / 180
const earthKm = 6371

export function pointDistance([latitude, longitude]: MapCoordinates, [lon, lat]: Position) {
  const a = Math.sin((lat - latitude) * radians / 2) ** 2 +
    Math.cos(latitude * radians) * Math.cos(lat * radians) * Math.sin((lon - longitude) * radians / 2) ** 2
  return 2 * earthKm * Math.asin(Math.sqrt(Math.min(1, a)))
}

// Map layers are immutable. Reuse bounding boxes when the user moves the pin or changes its radius.
const ringBounds = new WeakMap<Position[], { west: number; east: number; south: number; north: number }>()

function boundsFor(ring: Position[]) {
  const cached = ringBounds.get(ring)
  if (cached) return cached
  const bounds = { west: 180, east: -180, south: 90, north: -90 }
  for (const [lon, lat] of ring) {
    bounds.west = Math.min(bounds.west, lon)
    bounds.east = Math.max(bounds.east, lon)
    bounds.south = Math.min(bounds.south, lat)
    bounds.north = Math.max(bounds.north, lat)
  }
  ringBounds.set(ring, bounds)
  return bounds
}

function geometryInRadius(geometry: Geometry, [latitude, longitude]: MapCoordinates, radiusKm: RadiusKm) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] :
    geometry.type === 'MultiPolygon' ? geometry.coordinates : []
  const kmPerDegree = radians * earthKm
  const northLimit = radiusKm / kmPerDegree
  const lonScale = kmPerDegree * Math.cos(latitude * radians)
  function ringRelation(ring: Position[]) {
    const { west, east, south, north } = boundsFor(ring)
    if (latitude + northLimit < south || latitude - northLimit > north) return 'outside'
    // The source splits polygons at the antimeridian. Compare each ring with the closest copy of the pin.
    const queryLongitude = longitude + 360 * Math.round(((west + east) / 2 - longitude) / 360)
    let inside = false
    for (let i = 1; i < ring.length; i++) {
      const [lonA, latA] = ring[i - 1]
      const [lonB, latB] = ring[i]
      const yA = latA - latitude
      const yB = latB - latitude
      if (Math.min(yA, yB) > northLimit || Math.max(yA, yB) < -northLimit) continue
      const xA = lonA - queryLongitude
      const xB = lonB - queryLongitude
      if ((yA > 0) !== (yB > 0) && xA + (xB - xA) * (-yA / (yB - yA)) > 0) inside = !inside
      const x = xA * lonScale
      const y = yA * kmPerDegree
      const dx = (xB - xA) * lonScale
      const dy = (yB - yA) * kmPerDegree
      const lengthSquared = dx * dx + dy * dy
      if (!lengthSquared) continue
      const ratio = Math.max(0, Math.min(1, -(x * dx + y * dy) / lengthSquared))
      // The local projection locates the closest point. Measure the final distance on the sphere.
      if (pointDistance([latitude, longitude], [lonA + (lonB - lonA) * ratio, latA + (latB - latA) * ratio]) <= radiusKm) {
        return 'touches'
      }
    }
    return inside ? 'inside' : 'outside'
  }

  return polygons.some(([outline, ...holes]) => {
    if (!outline) return false
    const exterior = ringRelation(outline)
    return exterior === 'touches' || (exterior === 'inside' && !holes.some(hole => ringRelation(hole) === 'inside'))
  })
}

export function nearbyAreas(geometry: LayersData, center: MapCoordinates, radiusKm: RadiusKm) {
  const countries = geometry.countries.features.flatMap(({ geometry, properties }) =>
    properties.code && geometryInRadius(geometry, center, radiusKm) ? [properties.code] : [])
  const administrative = new Set(administrativeFeatures(geometry)
    .flatMap(({ geometry, properties }) => properties.id && geometryInRadius(geometry, center, radiusKm) ? [properties.id] : []))
  return { countries: [...new Set(countries)], administrative }
}

export function eventInRadius(event: EventRecord, alert: AlertRecord | undefined, center: MapCoordinates,
  radiusKm: RadiusKm, areas: ReturnType<typeof nearbyAreas>) {
  if (event.geometry && event.geographic_precision !== 'country' && event.geographic_precision !== 'unknown') {
    return pointDistance(center, event.geometry.coordinates) <= radiusKm
  }
  const warning = event.country === 'CZ' ? alert?.warning : undefined
  if (warning?.district_ids.length) return warning.district_ids.some(id => areas.administrative.has(id))
  if (warning?.region_ids.length) return warning.region_ids.some(id => areas.administrative.has(id))
  const area = event.district ?? event.region
  return !!area && areas.administrative.has(area)
}
