import './archive.css'
import { CheckLinks } from '../../components/SourceChecks'
import { routeLink } from '../../hooks/useRoute'
import { sourceStatusLink } from '../../services/sourceHealth'
import { mediaArea } from '../media/MediaRows'
import { TrafficFreshness } from '../../components/TrafficFreshness'
import { CategoryVisibility } from '../../components/CategoryVisibility'
import { AreaSelects, toScope } from './AreaSelects'
import { useSearch } from './useSearch'
import { Archive, Filter, Newspaper, Search, ShieldCheck } from 'lucide-react'
import { memo, useMemo, useState } from 'react'
import { useUi } from '../../components/context'
import { useGeographicFilter } from '../../hooks/useGeographicFilter'
import { EventRows } from '../../components/EventRows'
import { CountrySelect, CategorySelect, LinkAction, PageHeading, PanelHeading, PeriodSelect, ScopeSelect, SeverityBadge, SeveritySelect } from '../../components/Ui'
import { eventInArea, hour, millis, pragueDay, publishedTime, scopeIncludes, severityIncludes, time } from '../../services/data'
import type { Dataset, EventRecord, Severity } from '../../types/data'

export { AreaSelects, toScope, useSearch }

const Results = memo(function Results({ events, data, timeline }: { events: EventRecord[]; data: Dataset; timeline: boolean }) {
  const { locale, t } = useUi()
  if (!timeline || !events.length) return <EventRows events={events} data={data} />
  const days = new Map<string, EventRecord[]>()
  for (const event of events) {
    const date = publishedTime(event)
    const day = date ? pragueDay(date) : ''
    const group = days.get(day) ?? []
    group.push(event)
    days.set(day, group)
  }
  return <div className="timeline">{[...days].map(([day, entries]) => <section key={day}>
    <h3>{day ? time(day + 'T12:00:00Z', locale, { dateStyle: 'long' }) : t('unknown')}</h3>
    <EventRows events={entries} data={data} />
  </section>)}</div>
})

export function EventBrowser({ data, params, mode }: { data: Dataset; params: URLSearchParams; mode: 'news' | 'archive' | 'cyber' }) {
  const { preferences, now, t, text } = useUi()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const area = useGeographicFilter(toScope(params.get('scope'), preferences.scope), params.get('country'))
  const { scope, country, czechArea } = area
  const [category, setCategory] = useState(mode === 'cyber' ? 'cyber-security' : params.get('category') ?? '')
  const [severity, setSeverity] = useState<Severity | ''>('')
  const [minimum, setMinimum] = useState(!params.has('q') && preferences.severity !== 'UNKNOWN')
  const [favorites, setFavorites] = useState(params.get('favorites') === '1')
  const [region, setRegion] = useState(preferences.region)
  const [district, setDistrict] = useState(preferences.district)
  const [period, setPeriod] = useState(() => {
    const value = params.get('period')
    if (value && ['0', '1', '7', '30', '90'].includes(value)) return Number(value)
    if (params.has('q') || params.has('category')) return 0
    return mode === 'archive' ? 90 : preferences.period
  })
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [source, setSource] = useState('')
  const [limit, setLimit] = useState(20)
  const [timeline, setTimeline] = useState(false)
  const alertIndex = useMemo(() => new Map(data.alerts.map(alert => [alert.event_id, alert])), [data.alerts])
  const hidden = useMemo(() => new Set(mode === 'cyber' ? [] : preferences.hiddenCategories), [mode, preferences.hiddenCategories])
  const activeCategory = hidden.has(category) ? '' : category

  const cutoff = period ? now : 0
  // Narrow the index before searching. Typing and loading more rows reuse the same filtered records.
  const filtered = useMemo(() => data.events.filter(event => {
    if (!scopeIncludes(scope, event.country) || (country && country !== event.country) || hidden.has(event.category)) return false
    if (czechArea && !eventInArea(event, alertIndex.get(event.event_id), region, district)) return false
    if (activeCategory && activeCategory !== event.category) return false
    if (severity && severity !== event.severity) return false
    if (minimum && !severityIncludes(event.severity, preferences.severity)) return false
    if (source && !event.sources.some(article => article.source_id === source)) return false
    if (favorites && preferences.categories.length && !preferences.categories.includes(event.category)) return false
    if (favorites && preferences.sources.length && !event.sources.some(article => preferences.sources.includes(article.source_id))) return false
    const date = mode === 'news' ? event.published_at : publishedTime(event)
    if (start || end) {
      if (!date) return false
      const day = pragueDay(date)
      return (!start || day >= start) && (!end || day <= end)
    }
    if (!period) return true
    const stamp = millis(date)
    return stamp >= cutoff - period * 24 * hour && stamp <= cutoff
  }), [data.events, scope, country, hidden, czechArea, alertIndex, region, district, activeCategory, severity, minimum,
    preferences, source, favorites, mode, start, end, period, cutoff])
  const matches = useSearch(filtered, query, data.sources)
  const ordered = useMemo(() => {
    if (!timeline) return matches
    const timestamp = (event: EventRecord) => millis(publishedTime(event)) || 0
    return matches.toSorted((a, b) => timestamp(b) - timestamp(a))
  }, [matches, timeline])
  const visible = useMemo(() => ordered.slice(0, limit), [ordered, limit])
  const clear = () => {
    setQuery(''); area.changeScope('WORLD'); area.changeCountry(''); setCategory(mode === 'cyber' ? 'cyber-security' : ''); setSeverity('')
    setStart(''); setEnd(''); setFavorites(false); setMinimum(false)
    setRegion(''); setDistrict(''); setSource(''); setPeriod(0); setLimit(20)
  }
  return <>
    <PageHeading title={t(mode)} action={mode === 'news'
      ? <LinkAction href={routeLink('media', { scope: mediaArea(scope) })}>{t('media')}</LinkAction>
      : mode === 'cyber' ? <CheckLinks links={['nukib']} /> : undefined} description={mode === 'archive'
      ? text('Historie událostí a jejich zdrojových záznamů.', 'Event history and associated sources.')
      : mode === 'cyber' ? text('Veřejná upozornění a doporučení ke kybernetické bezpečnosti.', 'Public cybersecurity advisories and guidance.')
      : text('Veřejné zprávy, institucionální oznámení a měření.', 'Public news, institutional notices and measurements.')} />
    {mode === 'archive' && data.status.metrics.archive_limited && <p className="archive-limited">
      {text('Archiv obsahuje omezený výběr záznamů. Starší události mohou chybět.',
        'The archive contains a limited selection. Older records may be missing.')} {' '}<LinkAction href={sourceStatusLink(data, now)}>{t('sourceStatus')}</LinkAction>
    </p>}
    {!hidden.has('transport') && (activeCategory === 'transport' || source === 'srti') && <TrafficFreshness data={data} />}
    <section className="panel filter-panel" aria-label={t('searchEvents')} onChange={() => setLimit(20)}>
      <div className="filter-search"><Search size={18} aria-hidden="true" /><input aria-label={t('searchEvents')}
        placeholder={t('searchPlaceholder')} value={query} onChange={event => setQuery(event.target.value)} />
        <button type="button" className="text-link" onClick={clear}>{t('clear')}</button>
      </div>
      <div className="filter-controls">
        <Filter size={17} aria-hidden="true" className="filter-decoration" />
        <ScopeSelect value={area.scope} onChange={area.changeScope} />
        <CountrySelect records={data.events} value={area.country} onChange={area.changeCountry} />
        {mode !== 'cyber' && <CategorySelect value={activeCategory} categories={data.categories.filter(item => !hidden.has(item.id))} onChange={setCategory} />}
        <SeveritySelect value={severity} onChange={value => { setSeverity(value); setMinimum(false) }} />
        <PeriodSelect value={period} onChange={value => { setPeriod(value); setStart(''); setEnd('') }} />
        <select className="control" value={source} onChange={event => setSource(event.target.value)} aria-label={t('source')}>
          <option value="">{t('anySource')}</option>{data.sources.map(item =>
            <option key={item.id} value={item.id}>{item.short_name}</option>)}
        </select>
        {area.czechArea && <AreaSelects regions={data.regions} region={region} district={district}
          onRegion={id => { setRegion(id); setDistrict('') }} onDistrict={setDistrict} />}
        {mode === 'archive' && <>
          <label className="archive-date">{text('Od', 'From')}<input type="date" className="control" value={start}
            max={end || undefined} onChange={event => { setPeriod(0); setStart(event.target.value) }} /></label>
          <label className="archive-date">{text('Do', 'To')}<input type="date" className="control" value={end}
            min={start || undefined} onChange={event => { setPeriod(0); setEnd(event.target.value) }} /></label>
        </>}
        {Boolean(preferences.categories.length || preferences.sources.length) && <label className="text-link">
          <input type="checkbox" checked={favorites} onChange={event => setFavorites(event.target.checked)} />
          {text('Jen oblíbené', 'Favorites only')}
        </label>}
        {preferences.severity !== 'UNKNOWN' && <label className="text-link">
          <input type="checkbox" checked={minimum} onChange={event => { setMinimum(event.target.checked); setSeverity('') }} />
          {t('minimumSeverity')} <SeverityBadge severity={preferences.severity} />
        </label>}
      </div>
      {start && end && start > end && <p className="panel-caption" role="alert">
        {text('Začátek období musí předcházet konci nebo být ve stejný den.', 'The start date must be on or before the end date.')}
      </p>}
      {mode !== 'cyber' && <CategoryVisibility categories={data.categories} />}
    </section>
    <section className="panel">
      <PanelHeading title={t('resultCount') + ' · ' + matches.length}
        icon={mode === 'archive' ? <Archive size={18} /> : mode === 'cyber' ? <ShieldCheck size={18} /> : <Newspaper size={18} />}
        action={mode === 'archive' ? <div className="segmented" aria-label={text('Zobrazení archivu', 'Archive view')} role="group">
          <button type="button" aria-pressed={!timeline} onClick={() => setTimeline(false)}>{text('Seznam', 'List')}</button>
          <button type="button" aria-pressed={timeline} onClick={() => setTimeline(true)}>{text('Časová osa', 'Timeline')}</button>
        </div> : undefined} />
      <Results data={data} events={visible} timeline={timeline} />
      {matches.length > limit && <div className="panel-footer-link"><button type="button" className="button" onClick={() => setLimit(value => value + 20)}>{t('showMore')}</button></div>}
    </section>
  </>
}
