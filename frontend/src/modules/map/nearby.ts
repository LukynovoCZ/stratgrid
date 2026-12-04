import type { Geometry, Position } from 'geojson'
import type { AlertRecord, EventRecord } from '../../types/data'
import type { LayersData } from './mapData'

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

function geometryInRadius(geometry: Geometry, [latitude, longitude]: MapCoordinates, radiusKm: RadiusKm) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] :
    geometry.type === 'MultiPolygon' ? geometry.coordinates : []
  const kmPerDegree = radians * earthKm
  const northLimit = radiusKm / kmPerDegree
  const lonScale = kmPerDegree * Math.cos(latitude * radians)
  function ringRelation(ring: Position[]) {
    let west = 180
    let east = -180
    for (const [lon] of ring) {
      west = Math.min(west, lon)
      east = Math.max(east, lon)
    }
    // The source splits polygons at the antimeridian. Compare each ring with the closest copy of the pin.
    const queryLongitude = longitude + 360 * Math.round(((west + east) / 2 - longitude) / 360)
    let inside = false
    let touches = false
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
        touches = true
      }
    }
    return { inside, touches }
  }

  return polygons.some(([outline, ...holes]) => {
    if (!outline) return false
    const exterior = ringRelation(outline)
    if (exterior.touches) return true
    if (!exterior.inside) return false
    return !holes.some(hole => {
      const interior = ringRelation(hole)
      return interior.inside && !interior.touches
    })
  })
}

export function nearbyAreas(geometry: LayersData, center: MapCoordinates, radiusKm: RadiusKm) {
  const countries = geometry.countries.features.flatMap(({ geometry, properties }) =>
    properties.code && geometryInRadius(geometry, center, radiusKm) ? [properties.code] : [])
  const administrative = new Set([...geometry['czech-regions'].features, ...geometry['czech-districts'].features]
    .flatMap(({ geometry, properties }) => properties.id && geometryInRadius(geometry, center, radiusKm) ? [properties.id] : []))
  return { countries: [...new Set(countries)], administrative }
}

export function eventInRadius(event: EventRecord, alert: AlertRecord | undefined, center: MapCoordinates,
  radiusKm: RadiusKm, areas: ReturnType<typeof nearbyAreas>) {
  if (event.geometry && event.geographic_precision !== 'country' && event.geographic_precision !== 'unknown') {
    return pointDistance(center, event.geometry.coordinates) <= radiusKm
  }
  const warning = alert?.warning
  if (event.country !== 'CZ') return false
  if (warning?.district_ids.length) return warning.district_ids.some(id => areas.administrative.has(id))
  if (warning?.region_ids.length) return warning.region_ids.some(id => areas.administrative.has(id))
  const area = event.district ?? event.region
  return !!area && areas.administrative.has(area)
}
