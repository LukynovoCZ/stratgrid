import { routeLink } from '../hooks/useRoute'
import type { Availability, DataSource, Dataset } from '../types/data'
import { hour, millis } from './data'

// A snapshot can outlive a connector's freshness window in a long-running tab.
export function sourceAvailability(source: DataSource, staleMinutes: number, now: number): Availability {
  if (source.connector !== 'enabled' || source.availability !== 'healthy') return source.availability
  const current = (stamp: string | null | undefined, maximum: number) => {
    const age = now - millis(stamp ?? null)
    return Number.isFinite(age) && age >= -300_000 && age <= maximum
  }
  if (!current(source.last_success_at, Math.max(staleMinutes, 2 * (source.update_target_minutes ?? 0)) * 60_000)) return 'stale'
  if (source.method === 'srti-turtle' && !current(source.data_updated_at, staleMinutes * 60_000)) return 'stale'
  if (source.method === 'media-rss' && !current(source.data_updated_at, (source.content_max_age_hours ?? 72) * hour)) return 'stale'
  if (source.type === 'measurement' && source.monitoring_topics?.includes('radiation')) {
    if (source.method === 'roshydromet-daily') {
      const day = 24 * hour
      const elapsedDays = Math.floor(now / day) - Math.floor(millis(source.data_date ?? null) / day)
      if (!Number.isFinite(elapsedDays) || elapsedDays < 0 || elapsedDays > 2) return 'stale'
    } else if (!current(source.data_updated_at, 3 * hour)) return 'stale'
  }
  return 'healthy'
}

export function sourcesToCheck(data: Dataset, now: number) {
  return data.sources.filter(source => source.connector === 'enabled' &&
    sourceAvailability(source, data.status.stale_after_minutes, now) !== 'healthy')
}

export function sourceStatusLink(data: Dataset | undefined, now: number) {
  return routeLink('sources', data && sourcesToCheck(data, now).length > 0 ? { filter: 'issues' } : undefined)
}
