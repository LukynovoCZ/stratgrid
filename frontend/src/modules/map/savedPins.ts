import { radiusChoices, type MapCoordinates, type RadiusKm } from './nearby'

export const savedPinsKey = 'stratgrid.savedPins.v1'
export const maxSavedPins = 8
export const maxPinName = 60
export type SavedPin = { name: string; coordinates: MapCoordinates; radiusKm: RadiusKm }

// A city-scale radius does not require the full precision of a map click.
export function roundedPoint([lat, lon]: MapCoordinates): MapCoordinates {
  const wrapped = Math.abs(lon) <= 180 ? lon : ((lon + 180) % 360 + 360) % 360 - 180
  return [Number(lat.toFixed(3)), Number(wrapped.toFixed(3))]
}

export function pinName(value: string) {
  return value.replace(/[\p{Cc}\p{Cf}]/gu, '').trim().replace(/\s+/gu, ' ').slice(0, maxPinName)
}

export function readSavedPins(): SavedPin[] {
  try {
    const raw = localStorage.getItem(savedPinsKey)
    if (!raw || raw.length > 10_000) return []
    const values: unknown = JSON.parse(raw)
    if (!Array.isArray(values)) return []
    const pins: SavedPin[] = []
    for (const value of values) {
      if (!value || typeof value.name !== 'string' || value.name.length > maxPinName ||
        !Array.isArray(value.coordinates) || value.coordinates.length !== 2 ||
        !radiusChoices.includes(value.radiusKm)) continue
      const [lat, lon] = value.coordinates
      const name = pinName(value.name)
      if (!name || !Number.isFinite(lat) || Math.abs(lat) > 85.051 || !Number.isFinite(lon) || Math.abs(lon) > 180) continue
      const coordinates = roundedPoint([lat, lon])
      if (pins.some(pin => pin.coordinates[0] === coordinates[0] && pin.coordinates[1] === coordinates[1])) continue
      pins.push({ coordinates, name, radiusKm: value.radiusKm })
      if (pins.length === maxSavedPins) break
    }
    return pins
  } catch {
    return []
  }
}

export function writeSavedPins(pins: SavedPin[]) {
  try {
    if (pins.length > maxSavedPins || pins.some(({ coordinates: [lat, lon] }) =>
      !Number.isFinite(lat) || Math.abs(lat) > 85.051 || !Number.isFinite(lon) || Math.abs(lon) > 180)) return false
    if (pins.length) localStorage.setItem(savedPinsKey, JSON.stringify(pins))
    else localStorage.removeItem(savedPinsKey)
    return true
  } catch {
    return false
  }
}

export function clearSavedPins() {
  return writeSavedPins([])
}
