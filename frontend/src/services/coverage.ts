import type { EventRecord } from '../types/data'
import { hour, millis } from './data'

export function coverageSurges(events: EventRecord[], now: number) {
  const day = 24 * hour
  return events.flatMap(event => {
    const firstReports = new Map<string, { published: number; publisher: string }>()
    for (const article of event.sources) {
      const time = millis(article.published_at)
      if (!article.origin_group || !Number.isFinite(time) || time > now) continue
      const first = firstReports.get(article.origin_group)
      if (!first || time < first.published) firstReports.set(article.origin_group, { published: time, publisher: article.source_id })
    }
    const origins = [...firstReports.values()]
    const recent = origins.filter(report => report.published >= now - day)
    const previous = origins.filter(report => report.published >= now - 2 * day && report.published < now - day).length
    if (new Set(recent.map(report => report.publisher)).size < 3 || recent.length < Math.max(previous + 2, previous * 2)) return []
    return [{ event, recent: recent.length, previous }]
  }).sort((left, right) => right.recent - left.recent || left.previous - right.previous)
}
