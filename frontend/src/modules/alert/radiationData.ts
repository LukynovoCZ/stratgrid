import { useEffect, useState } from 'react'
import { asset, hour, millis } from '../../services/data'
import type { Locale, RadiationArea, RadiationStation } from '../../types/data'

function useReadings<T>(path: string, enabled: boolean) {
  const [records, setRecords] = useState<T[]>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const load = async () => {
      try {
        const response = await fetch(asset('api/v1/' + path), { signal: controller.signal, cache: 'no-cache' })
        if (!response.ok) throw new Error('Radiation data unavailable')
        const data = await response.json()
        if (!Array.isArray(data)) throw new Error('Invalid radiation data')
        if (controller.signal.aborted) return
        setRecords(data)
        setFailed(false)
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      }
    }
    void load()
    const interval = window.setInterval(load, 300_000)
    return () => {
      controller.abort()
      window.clearInterval(interval)
    }
  }, [enabled, path])
  return { records, failed }
}

export function useRadiation(enabled: boolean, includeDaily = false) {
  const hourly = useReadings<RadiationStation>('radiation.json', enabled)
  const daily = useReadings<RadiationArea>('radiation_daily.json', enabled && includeDaily)
  return { stations: hourly.records, failed: hourly.failed, daily: daily.records, dailyFailed: daily.failed }
}

export function radiationFresh(station: RadiationStation, now: number) {
  const age = now - millis(station.measured_at)
  return age >= -300_000 && age <= 3 * hour
}

export function gammaRate(value: number, locale: Locale) {
  return nanoRate(value).toLocaleString(locale) + ' nSv/h'
}

export function nanoRate(value: number) {
  return Math.round(value * 1000) || 0
}

export function median(values: number[]) {
  const ordered = values.toSorted((left, right) => left - right)
  const middle = Math.floor(ordered.length / 2)
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2
}
