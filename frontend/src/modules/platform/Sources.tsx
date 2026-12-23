import { Database, Globe2, Rss, Search } from 'lucide-react'
import { useState } from 'react'
import { useUi } from '../../components/context'
import { Empty, EventTime, PageHeading, PanelHeading, SourceLink } from '../../components/Ui'
import { routeLink } from '../../hooks/useRoute'
import { AlternativeLinks } from '../../components/SourceChecks'
import { sourceAvailability, sourcesToCheck } from '../../services/sourceHealth'
import { asset, millis, time } from '../../services/data'
import type { Availability, Dataset } from '../../types/data'

function normalized(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

export function Sources({ data, params }: { data: Dataset; params: URLSearchParams }) {
  const { now, locale, preferences, t, text } = useUi()
  const filters = {
    all: t('all'), enabled: text('Automatické', 'Automated'), issues: text('K prověření', 'Needs review'),
    media: text('Média', 'Media'), link_only: text('Veřejné odkazy', 'Public links'),
    candidate: text('Kandidáti', 'Candidates'), favorites: t('preferredSources'),
  }
  const initial = params.get('filter') ?? ''
  const filter = Object.hasOwn(filters, initial) ? initial : 'all'
  const [query, setQuery] = useState(params.get('q') ?? '')
  const term = normalized(query)
  const issues = new Set(sourcesToCheck(data, now))
  function setFilter(next: string, search = query) {
    const selection: Record<string, string> = {}
    if (next !== 'all') selection.filter = next
    if (search) selection.q = search
    setQuery(search)
    window.location.hash = routeLink('sources', Object.keys(selection).length ? selection : undefined)
  }
  const clear = () => setFilter('all', '')
  const sources = data.sources.filter(source => {
    if (filter === 'favorites' && !preferences.sources.includes(source.id)) return false
    if (filter === 'issues' && !issues.has(source)) return false
    if (filter === 'media' && source.type !== 'secondary' && source.method !== 'media-rss') return false
    if (['enabled', 'link_only', 'candidate'].includes(filter) && source.connector !== filter) return false
    return !term || normalized([source.short_name, source.name, source.homepage, source.id, ...source.coverage].join(' ')).includes(term)
  })
  const labels: Record<Availability, string> = {
    healthy: t('available'), stale: t('stale'), error: t('failed'), pending: t('pending'), link_only: t('linkOnly'),
  }
  const types = {
    primary: text('Primární', 'Primary'), secondary: text('Sekundární', 'Secondary'),
    measurement: text('Měření', 'Measurement'), aggregator: text('Agregátor', 'Aggregator'),
  }
  return <>
    <PageHeading title={t('sourceRegistry')} description={text(
      'Původ dat, stav načítání a podmínky veřejných zdrojů.',
      'Provenance, collection status, and the terms of public sources.',
    )} action={<a href={asset('rss.xml')} className="button"><Rss size={16} />{t('exportRss')}</a>} />
    <section className="panel source-summary">
      <PanelHeading title={t('sourceStatus')} icon={<Database size={18} />} />
      <dl className="detail-grid padded">
        <div><dt>{t('lastUpdate')}</dt><dd><EventTime value={data.status.last_successful_update} /></dd></div>
        <div><dt>{text('Poslední pokus o sběr', 'Last collection attempt')}</dt><dd><EventTime value={data.status.last_attempt_at} /></dd></div>
        <div><dt>{text('Cílový interval sběru', 'Target collection interval')}</dt><dd>{data.status.poll_target_minutes} min</dd></div>
        <div><dt>{text('Přijato při posledním sběru', 'Received in last run')}</dt><dd>{data.status.metrics.received}</dd></div>
      </dl>
      {issues.size > 0 && <div className="source-checks source-issues-summary">
        <span className="source-issue-caption">{text('Neaktuální nebo nedostupné zdroje', 'Stale or unavailable sources')} · {issues.size}</span>
        {filter === 'issues' && !term
          ? <button type="button" className="text-link" onClick={clear}>{text('Všechny zdroje', 'All sources')}</button>
          : <button type="button" className="text-link" onClick={() => setFilter('issues', '')}>
              {text('Zobrazit k prověření', 'Show sources needing review')}
            </button>}
      </div>}
    </section>
    <section className="panel page-section">
      <PanelHeading title={t('sources')} icon={<Globe2 size={18} />}
        action={<select className="control" value={filter} aria-label={t('sources')} onChange={event => setFilter(event.target.value)}>
          {Object.entries(filters).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>} />
      <div className="source-search filter-search">
        <Search size={16} aria-hidden="true" />
        <input type="search" aria-label={text('Vyhledat zdroj', 'Find a source')}
          placeholder={text('Název, zkratka nebo web zdroje', 'Publisher, abbreviation or website')}
          value={query} onChange={event => setQuery(event.target.value)} />
        <span className="muted" role="status">{sources.length} / {data.sources.length}</span>
      </div>
      {sources.length === 0
        ? <Empty action={<button type="button" className="text-link" onClick={clear}>{t('clear')}</button>} />
        : <ul className="source-list">{sources.map(source => {
          const availability = sourceAvailability(source, data.status.stale_after_minutes, now)
          const recentError = source.last_error_at && (!source.last_success_at || millis(source.last_error_at) > millis(source.last_success_at))
          const issue = issues.has(source)
          return <li key={source.id} className={issue ? 'source-issue' : undefined}>
            <div className="source-main">
              <SourceLink href={source.homepage}>{source.name}</SourceLink>
              <div className="muted">{types[source.type]} · {source.coverage.join(', ')} · {source.languages.join(', ')}</div>
            </div>
            <span className={'pill source-pill source-' + availability}>{labels[availability]}</span>
            <div className="source-time">{source.connector === 'enabled'
              ? <><span>{t('updatedSource')}</span><EventTime value={source.last_success_at} /></>
              : text('Bez automatického sběru', 'No automated feed')}</div>
            <details className="source-details"><summary>{text('Detaily', 'Details')}</summary>
              {source.data_updated_at && <p>{text('Nejnovější verze záznamu', 'Latest record version')} · <EventTime value={source.data_updated_at} /></p>}
              {source.data_date && <p>{text('Den posledního souhrnu', 'Most recent summary date')} ·{' '}
                <time dateTime={source.data_date}>{time(source.data_date, locale, { dateStyle: 'medium' })}</time></p>}
              <p>{source.usage}</p>
              <p>{source.license ?? text('Licence v registru nespecifikována.', 'No licence specified in the registry.')}</p>
              {!!source.terms_url && <p><SourceLink href={source.terms_url}>{t('sourceTerms')}</SourceLink></p>}
              {!!source.endpoint && <p><SourceLink href={source.endpoint}>{text('Datové rozhraní', 'Data endpoint')}</SourceLink></p>}
              {source.last_error_at && <p>{text('Poslední chyba', 'Last error')} · {source.last_error} · <EventTime value={source.last_error_at} /></p>}
              {source.connector === 'enabled' && <p>{t('sourceRecords')}: {source.item_count}</p>}
            </details>
            {issue && <div className="source-checks">
              <span className="source-issue-caption">{recentError
                ? <>{text('Poslední pokus selhal', 'Last attempt failed')} · <EventTime value={source.last_error_at} /></>
                : text('Aktuálnost dat není potvrzena.', 'Data freshness is unconfirmed.')}</span>
              {source.data_updated_at && <span>{text('Nejnovější údaj', 'Latest record')} · <EventTime value={source.data_updated_at} /></span>}
              <AlternativeLinks source={source} />
            </div>}
          </li>
        })}</ul>}
    </section>
  </>
}
