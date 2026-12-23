import { Check, ExternalLink, Newspaper } from 'lucide-react'
import { useUi } from '../../components/context'
import { CategoryIcon, EventTime, LinkAction, PanelHeading, SourceLink } from '../../components/Ui'
import { routeLink } from '../../hooks/useRoute'
import { countryName, hour, httpsLink, millis } from '../../services/data'
import { sourceAvailability } from '../../services/sourceHealth'
import type { DataSource, Dataset, MediaMention, Scope } from '../../types/data'
import { useMediaReview } from './useMediaReview'
import './media.css'

export type MediaArea = 'CZ' | 'DE' | 'EU'
export const mediaArea = (scope?: string | null): MediaArea => scope === 'CZ' || scope === 'DE' ? scope : 'EU'
export const covers = (source: DataSource, area: MediaArea) => area === 'EU'
  ? source.coverage.some(code => ['CZ', 'DE', 'EU'].includes(code))
  : source.coverage.includes(area)

export function mediaFor(data: Dataset, area: MediaArea, hidden: string[], now: number, days: number) {
  const sources = new Map(data.sources.filter(s => s.method === 'media-rss' && s.connector === 'enabled').map(s => [s.id, s]))
  return (data.media ?? []).flatMap(item => {
    const source = sources.get(item.source_id)
    const age = now - millis(item.published_at)
    if (!source || !(age >= 0 && age <= days * 24 * hour) ||
      (!covers(source, area) && !item.countries.includes(area))) return []
    const topics = item.topics.filter(topic => !hidden.includes(topic.category))
    return topics.length ? [{ item: { ...item, topics }, source }] : []
  })
}

type MediaRow = { item: MediaMention; source: DataSource }

export function MediaRows({ rows, data }: { rows: MediaRow[]; data: Dataset }) {
  const { text, locale, now } = useUi()
  const { isReviewed, markReviewed, markUnread } = useMediaReview()
  return <ul className="media-records">{rows.map(({ item, source }) => {
    const read = isReviewed(item)
    const label = read ? text('Označit jako nepřečtené', 'Mark as unread') : text('Označit jako přečtené', 'Mark as read')
    const stale = sourceAvailability(source, data.status.stale_after_minutes, now) !== 'healthy'
    const category = data.categories.find(row => row.id === item.topics[0].category)
    return <li key={item.id} className={read ? 'media-read' : undefined}>
      <CategoryIcon category={category} size={16} />
      <div>
        <a href={httpsLink(item.url)} target="_blank" rel="noopener noreferrer" className="media-story">
          {item.topics.map(topic => topic.name[locale]).join(' · ')} <ExternalLink size={14} aria-hidden="true" />
          <span className="sr-only"> · {source.short_name} · {item.published_at}</span>
        </a>
        {!!item.context?.length && <div className="media-context">
          <span className="sr-only">{text('Výrazy v titulku', 'Headline keywords')} · </span>
          {item.context.map(label => label[locale]).join(' · ')}
        </div>}
        <div className="media-byline">
          <SourceLink href={source.homepage}>{source.short_name}</SourceLink>
          <EventTime value={item.published_at} />
          {item.countries.length > 0 && <span>{text('Zmiňuje', 'Mentions')} {item.countries.map(country =>
            countryName(country, locale)).join(', ')}</span>}
          {stale && <a className="media-stale" href={routeLink('sources', { q: source.id })}>
            {text('Ověřit aktuálnost', 'Check freshness')}</a>}
        </div>
      </div>
      <button type="button" className="review-button" aria-pressed={read} title={label}
        aria-label={label + ' · ' + source.short_name + ' · ' + item.published_at}
        onClick={() => read ? markUnread(item) : markReviewed([item])}>
        <Check size={16} aria-hidden="true" />
      </button>
    </li>
  })}</ul>
}

export function MediaPreview({ data, scope, crime = false, type, origin, period = 7 }: {
  data: Dataset; scope: Scope; crime?: boolean; type?: string; origin?: string; period?: number;
}) {
  const { t, text, now, preferences } = useUi()
  const area = mediaArea(scope)
  const rows = mediaFor(data, area, crime ? [] : preferences.hiddenCategories, now, Math.min(period || 30, 30))
    .filter(({ source, item }) => (!origin || source.type === origin) && (!crime || item.topics.some(topic =>
      topic.category === 'violent-crime' && (!type || topic.id === type))))
  if (scope === 'SK' || scope === 'WORLD' || (!crime && !data.sources.some(s => s.method === 'media-rss'))) return null
  const query: Record<string, string> = { scope: area, period: String(Math.min(period || 30, 30)) }
  if (crime) query.category = 'violent-crime'
  if (type) query.topic = type
  if (origin) query.origin = origin
  return <section className="panel page-section media-preview">
    <PanelHeading title={t('media')} icon={<Newspaper size={18} />} action={<LinkAction href={routeLink('media', query)}>
      {text('Otevřít', 'Open')}</LinkAction>} />
    <p className="media-explainer">{rows.length
      ? text('Témata v titulcích k ověření. Kliknutím otevřete původní zprávu.',
        'Topics in headlines for review. Select a topic to read the original report.')
      : text('Pro tento výběr nemáme shodu v titulcích. Zkontrolujte také původní zdroje.',
        'No matching headlines for this selection. Check the original sources as well.')}</p>
    {rows.length > 0 && <MediaRows data={data} rows={rows.slice(0, 3)} />}
  </section>
}
