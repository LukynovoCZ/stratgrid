import { Database, Globe2, Rss, Search } from 'lucide-react'
import { useState } from 'react'
import { useUi } from '../../components/context'
import { Empty, EventTime, PageHeading, PanelHeading, SourceLink } from '../../components/Ui'
import { asset, millis, time } from '../../services/data'
import type { Availability, Dataset, DataSource } from '../../types/data'

function normalized(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

export function Sources({ data }: { data: Dataset }) {
  const { now, locale, preferences, t, text } = useUi()
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const term = normalized(query)
  function availabilityOf(source: DataSource): Availability {
    const staleAfter = Math.max(data.status.stale_after_minutes, 2 * (source.update_target_minutes ?? 0))
    return source.availability === 'healthy' && (!source.last_success_at || now - millis(source.last_success_at) > staleAfter * 60_000)
      ? 'stale' : source.availability
  }
  const sources = data.sources.filter(source => {
    if (filter === 'favorites' && !preferences.sources.includes(source.id)) return false
    if (filter === 'issues' && (source.connector !== 'enabled' || availabilityOf(source) === 'healthy')) return false
    if (!['all', 'favorites', 'issues'].includes(filter) && source.connector !== filter) return false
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
    </section>
    <section className="panel page-section">
      <PanelHeading title={t('sources')} icon={<Globe2 size={18} />}
        action={<select className="control" value={filter} aria-label={t('sources')} onChange={event => setFilter(event.target.value)}>
          <option value="all">{t('all')}</option><option value="enabled">{text('Automatické', 'Automated')}</option>
          <option value="issues">{text('K prověření', 'Needs review')}</option>
          <option value="link_only">{text('Veřejné odkazy', 'Public links')}</option>
          <option value="candidate">{text('Kandidáti', 'Candidates')}</option><option value="favorites">{t('preferredSources')}</option>
        </select>} />
      <div className="source-search filter-search">
        <Search size={16} aria-hidden="true" />
        <input type="search" aria-label={text('Vyhledat zdroj', 'Find a source')}
          placeholder={text('Název, zkratka nebo web zdroje', 'Publisher, abbreviation or website')}
          value={query} onChange={event => setQuery(event.target.value)} />
        <span className="muted" role="status">{sources.length} / {data.sources.length}</span>
      </div>
      {sources.length === 0 ? <Empty /> : <ul className="source-list">{sources.map(source => {
        const availability = availabilityOf(source)
        return <li key={source.id}>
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
        </li>
      })}</ul>}
    </section>
  </>
}
