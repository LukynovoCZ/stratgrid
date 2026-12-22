import type { AlertRecord, Dataset, EventRecord, Locale, Preferences, PublicConfiguration, Scope, Severity } from '../types/data'
import { severityLevels } from '../types/data'

export const asset = (path: string) => import.meta.env.BASE_URL + path
export const timeZone = 'Europe/Prague'
export const hour = 3_600_000
export const europeanCountries = new Set(('AL AD AT BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM TR UA VA XK').split(' '))

export function httpsLink(raw: string): string {
  try {
    const link = new URL(raw)
    return link.protocol === 'https:' && !link.username && !link.password ? link.href : '#'
  } catch {
    return '#'
  }
}

export async function fetchDataset(signal?: AbortSignal): Promise<{ data: Dataset; offline: boolean }> {
  const response = await fetch(asset('api/v1/dashboard.json'), { signal, cache: 'no-cache' })
  if (!response.ok) throw new Error('Data snapshot unavailable')
  const data = await response.json()
  if (data?.schema_version !== '1.0' || !Number.isFinite(millis(data.status?.generated_at)) || !data.statistics ||
      !['events', 'alerts', 'briefing', 'categories', 'sources', 'regions'].every(key => Array.isArray(data[key]))) {
    throw new Error('Invalid data snapshot')
  }
  return { data, offline: response.headers.has('X-Stratgrid-Offline') }
}

export async function fetchConfiguration(signal?: AbortSignal): Promise<PublicConfiguration> {
  const response = await fetch(asset('api/v1/configuration.json'), { signal })
  if (!response.ok) throw new Error('Configuration unavailable')
  return response.json()
}

export const millis = (value: string | null) => value ? Date.parse(value) : NaN
const pragueCalendar = new Intl.DateTimeFormat('sv-SE', { timeZone })
export const pragueDay = (value: string | Date) => pragueCalendar.format(new Date(value))

const dateFormats = new Map<string, Intl.DateTimeFormat>()
const regions = {
  cs: new Intl.DisplayNames(['cs'], { type: 'region' }),
  en: new Intl.DisplayNames(['en'], { type: 'region' }),
}

export function time(value: string | Date | null, locale: Locale, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }) {
  if (value === null) return '—'
  const date = new Date(value)
  if (!Number.isFinite(date.valueOf())) return '—'
  const key = locale + JSON.stringify(options)
  let format = dateFormats.get(key)
  if (!format) {
    format = new Intl.DateTimeFormat(locale === 'cs' ? 'cs-CZ' : 'en-GB', { ...options, timeZone })
    dateFormats.set(key, format)
  }
  return format.format(date)
}

export function number(value: number, locale: Locale) {
  return value.toLocaleString(locale === 'cs' ? 'cs-CZ' : 'en-GB')
}

export function publishedTime(event: EventRecord) {
  return event.published_at ?? event.occurred_at
}

export function scopeIncludes(scope: Scope, country: string | null) {
  if (scope === 'WORLD') return true
  if (scope === 'EU') return country !== null && europeanCountries.has(country)
  return scope === country
}

export function currentAlert(alert: AlertRecord, now: number): 'active' | 'upcoming' | 'past' | 'unknown' {
  const { warning } = alert
  if (warning.state === 'cancelled' || warning.state === 'superseded') return 'past'
  if (warning.valid_until && millis(warning.valid_until) <= now) return 'past'
  if (!warning.valid_from) return 'unknown'
  return millis(warning.valid_from) <= now ? 'active' : 'upcoming'
}

export function severityIncludes(value: Severity, minimum: Severity) {
  return minimum === 'UNKNOWN' || severityLevels.indexOf(value) >= severityLevels.indexOf(minimum)
}

export function eventInArea(event: EventRecord, alert: AlertRecord | undefined, region: string, district: string) {
  if (region && event.region !== region && !alert?.warning.region_ids.includes(region)) return false
  if (district && event.district !== district && !alert?.warning.district_ids.includes(district)) return false
  return true
}

export function scopedEvents(data: Dataset, scope: Scope, preferences: Preferences, useFavorites = false) {
  const alerts = new Map(data.alerts.map(alert => [alert.event_id, alert]))
  const useArea = scope === 'CZ'
  return data.events.filter(event => scopeIncludes(scope, event.country) &&
    !preferences.hiddenCategories.includes(event.category) &&
    (!useArea || eventInArea(event, alerts.get(event.event_id), preferences.region, preferences.district)) &&
    severityIncludes(event.severity, preferences.severity) &&
    (!useFavorites || !preferences.categories.length || preferences.categories.includes(event.category)) &&
    (!useFavorites || !preferences.sources.length || event.sources.some(source => preferences.sources.includes(source.source_id))))
}

export function countryName(code: string | null, locale: Locale) {
  if (!code) return null
  return regions[locale].of(code) ?? code
}

export function statusFresh(status: Dataset['status'] | undefined, now: number) {
  return !!status?.last_successful_update && now - millis(status.last_successful_update) <= status.stale_after_minutes * 60_000
}
