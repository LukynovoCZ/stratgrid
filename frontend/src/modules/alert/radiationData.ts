import { useEffect, useState } from 'react'
import { useUi } from '../../components/context'
import { asset, hour, millis } from '../../services/data'
import type { Locale, RadiationArea, RadiationHistory, RadiationStation } from '../../types/data'

// Keep at most one validated payload per resource across page changes.
const cache = new Map<string, { generation: string; records: unknown }>()
const isRate = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0
const isHistory = (data: unknown) => !!data && typeof data === 'object' && !Array.isArray(data) &&
  Object.values(data).every(series => Array.isArray(series) && series.every(point =>
    Array.isArray(point) && Number.isFinite(millis(point[0])) && isRate(point[1])))
const isStations = (data: unknown) => Array.isArray(data) && data.every(row => row && typeof row.name === 'string' &&
  typeof row.id === 'string' && /^[A-Z]{2}$/.test(row.country) && Number.isFinite(millis(row.measured_at)) &&
  Array.isArray(row.geometry?.coordinates) && row.geometry.coordinates.length === 2 && row.geometry.coordinates.every(Number.isFinite) &&
  isRate(row.dose_usv_h) && (row.baseline_usv_h === null || isRate(row.baseline_usv_h)) &&
  (!row.statistic || Object.hasOwn(radiationStatistics, row.statistic)))
const isDaily = (data: unknown) => Array.isArray(data) && data.every(row => row && Array.isArray(row.bounds) &&
  row.bounds.length === 4 && row.bounds.every(Number.isFinite) && isRate(row.median_usv_h) && Number.isFinite(millis(row.measured_on)))

function useReadings<T>(path: string, enabled: boolean, valid: (data: unknown) => boolean) {
  const { generation } = useUi()
  const [records, setRecords] = useState<T>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    const saved = cache.get(path)
    if (saved && saved.generation === generation) {
      setRecords(saved.records as T)
      setFailed(false)
      return
    }
    const controller = new AbortController()
    let retryTimer: number | undefined
    let failures = 0
    const load = async () => {
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)])
        const response = await fetch(asset('api/v1/' + path), { signal, cache: 'no-cache' })
        if (!response.ok) throw new Error('Radiation data unavailable')
        const data = await response.json()
        if (!valid(data)) throw new Error('Invalid radiation data')
        if (controller.signal.aborted) return
        if (response.headers.has('X-Stratgrid-Offline')) {
          setRecords(current => current ?? data)
          throw new Error('Showing offline readings')
        }
        if (generation) cache.set(path, { generation, records: data })
        setRecords(data)
        setFailed(false)
      } catch {
        if (controller.signal.aborted) return
        setFailed(true)
        retryTimer = window.setTimeout(load, [15_000, 60_000, 300_000][Math.min(2, failures++)])
      }
    }
    void load()
    return () => {
      controller.abort()
      window.clearTimeout(retryTimer)
    }
  }, [enabled, path, valid, generation, attempt])
  return { records, failed, retry: () => setAttempt(n => n + 1) }
}

export function useRadiation(enabled: boolean, includeDaily = false) {
  const hourly = useReadings<RadiationStation[]>('radiation.json', enabled, isStations)
  const daily = useReadings<RadiationArea[]>('radiation_daily.json', enabled && includeDaily, isDaily)
  const retry = () => {
    if (hourly.failed) hourly.retry()
    if (daily.failed) daily.retry()
  }
  return { stations: hourly.records, failed: hourly.failed, daily: daily.records, dailyFailed: daily.failed, retry }
}

export function useRadiationHistory() {
  return useReadings<RadiationHistory>('radiation_history.json', true, isHistory)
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

export function radiationSummary(stations: RadiationStation[], now: number) {
  const fresh = stations.filter(row => radiationFresh(row, now))
  const latest = (fresh.length ? fresh : stations).reduce((last, row) => millis(row.measured_at) > millis(last) || !last
    ? row.measured_at : last, '')
  const sample = fresh.length ? fresh : stations.filter(row => millis(row.measured_at) >= millis(latest) - 3 * hour)
  return { latest, count: sample.length, stale: !!latest && fresh.length === 0,
    rate: sample.length ? median(sample.map(row => row.dose_usv_h)) : null }
}

export const radiationStatistics = {
  'hourly-mean': ['Hodinový průměr', 'Hourly mean'],
  'hourly-max': ['Hodinové maximum', 'Hourly maximum'],
  'ten-minute-mean': ['Desetiminutový průměr', 'Ten-minute mean'],
} as const
