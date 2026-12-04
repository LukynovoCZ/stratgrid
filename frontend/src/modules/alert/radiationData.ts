import { useEffect, useState } from 'react'
import { asset, hour, millis } from '../../services/data'
import type { Locale, RadiationStation } from '../../types/data'

export function useRadiation(enabled: boolean) {
  const [stations, setStations] = useState<RadiationStation[]>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const load = async () => {
      try {
        const response = await fetch(asset('api/v1/radiation.json'), { signal: controller.signal, cache: 'no-cache' })
        if (!response.ok) throw new Error('Radiation data unavailable')
        const data = await response.json()
        if (!Array.isArray(data)) throw new Error('Invalid radiation data')
        if (controller.signal.aborted) return
        setStations(data)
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
  }, [enabled])
  return { stations, failed }
}

export function radiationFresh(station: RadiationStation, now: number) {
  return now - millis(station.measured_at) <= 3 * hour
}

export function gammaRate(value: number, locale: Locale) {
  return value.toLocaleString(locale, { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' µSv/h'
}
