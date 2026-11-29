import { ChevronRight, ExternalLink, MapPin, ShieldCheck } from 'lucide-react'
import { useUi } from './context'
import {
  CategoryIcon, Empty, EventTime, eventKind, SeverityBadge, VerificationBadge,
} from './Ui'
import { countryName, httpsLink, publishedTime } from '../services/data'
import type { Dataset, EventRecord } from '../types/data'

export function NewsRows({ events, data }: { events: EventRecord[]; data: Dataset }) {
  const { selectEvent, locale, t } = useUi()
  if (!events.length) return <Empty />
  const categories = new Map(data.categories.map(category => [category.id, category]))
  const sources = new Map(data.sources.map(source => [source.id, source.short_name]))
  return <ul className="news-list">
    {events.map(event => <li key={event.event_id}>
      <button type="button" className="news-row" onClick={() => selectEvent(event)}>
        <CategoryIcon category={categories.get(event.category)} />
        <span className="news-row-body">
          <span className="news-meta">
            <span className={event.official_warning ? 'warning-text' : ''}>{event.official_warning ? t('official') : categories.get(event.category)?.name[locale]}</span>
            <span className="divider-dot" aria-hidden="true" />
            <EventTime value={publishedTime(event)} compact />
          </span>
          <strong>{event.title}</strong>
          <span className="news-verification">{event.verification_status === 'OFFICIAL' && <ShieldCheck size={12} aria-hidden="true" />}{sources.get(event.sources[0].source_id)}</span>
        </span>
        <ChevronRight size={16} className="row-chevron" aria-hidden="true" />
      </button>
    </li>)}
  </ul>
}

export function EventRows({ events, data }: { events: EventRecord[]; data: Dataset }) {
  const { locale, selectEvent, text, t } = useUi()
  if (!events.length) return <Empty />
  const regions = new Map(data.regions.map(region => [region.id, region.name]))
  const categories = new Map(data.categories.map(category => [category.id, category]))
  const sources = new Map(data.sources.map(source => [source.id, source.short_name]))
  return <ul className="event-list">
    {events.map(event => {
      const category = categories.get(event.category)
      const area = (event.region ? regions.get(event.region) : null) ?? countryName(event.country, locale)
      const citation = event.sources[0]
      return <li key={event.event_id} className="event-row">
        <CategoryIcon category={category} size={19} />
        <div className="event-row-main">
          <div className="event-kicker">
            {category?.name[locale]}<span aria-hidden="true">·</span><EventTime value={publishedTime(event)} />
            {area && <span className="location"><MapPin size={13} aria-hidden="true" />{area}</span>}
          </div>
          <button type="button" className="event-title" onClick={() => selectEvent(event)}>{event.title}</button>
          <p>{event.summary}</p>
          <a className="row-source" href={httpsLink(citation.url)} target="_blank" rel="noreferrer">
            {sources.get(citation.source_id) ?? text('Původní záznam', 'Original record')} <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>
        <div className="event-badges"><span className="record-kind">{eventKind(event, t)}</span>
          <VerificationBadge value={event.verification_status} /><SeverityBadge severity={event.severity} /></div>
      </li>
    })}
  </ul>
}
