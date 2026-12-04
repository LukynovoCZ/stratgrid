import { TrafficFreshness } from '../../components/TrafficFreshness'
import { CategoryVisibility } from '../../components/CategoryVisibility'
import Fuse from 'fuse.js'
import { Archive, Filter, Newspaper, Search, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useUi } from '../../components/context'
import { useGeographicFilter } from '../../hooks/useGeographicFilter'
import { EventRows } from '../../components/EventRows'
import { CountrySelect, CategorySelect, Empty, PageHeading, PanelHeading, PeriodSelect, ScopeSelect, SeveritySelect } from '../../components/Ui'
import { eventInArea, hour, millis, pragueDay, publishedTime, severityIncludes } from '../../services/data'
import type { Dataset, EventRecord, Region, Scope, Severity } from '../../types/data'

export const toScope = (raw: string | null, fallback: Scope): Scope =>
  raw === 'CZ' || raw === 'DE' || raw === 'SK' || raw === 'EU' || raw === 'WORLD' ? raw : fallback

export function AreaSelects({ regions, region, district, onRegion, onDistrict }: {
  regions: Region[]; region: string; district: string; onRegion: (id: string) => void; onDistrict: (id: string) => void;
}) {
  const { t } = useUi()
  const districts = region ? regions.find(item => item.id === region)?.districts ?? [] : regions.flatMap(item => item.districts)
  return <>
    <select aria-label={t('region')} className="control" value={region} onChange={event => onRegion(event.target.value)}>
      <option value="">{t('anyRegion')}</option>{regions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
    <select aria-label={t('district')} className="control" value={district} onChange={event => onDistrict(event.target.value)}>
      <option value="">{t('anyDistrict')}</option>{districts.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
  </>
}

export function useSearch(events: EventRecord[], query: string) {
  const index = useMemo(() => new Fuse(events, {
    keys: ['title', 'summary', 'tags', 'sources.title', 'sources.source_id'],
    threshold: 0.31, ignoreDiacritics: true, ignoreLocation: true, minMatchCharLength: 2,
  }), [events])
  return query.trim() ? index.search(query.trim()).map(hit => hit.item) : events
}

export function EventBrowser({ data, params, mode }: { data: Dataset; params: URLSearchParams; mode: 'news' | 'archive' | 'cyber' }) {
  const { preferences, now, t, text, locale } = useUi()
  const initialPeriod = Number(params.get('period'))
  const [query, setQuery] = useState(params.get('q') ?? '')
  const area = useGeographicFilter(toScope(params.get('scope'), preferences.scope), params.get('country'))
  const [category, setCategory] = useState(mode === 'cyber' ? 'cyber-security' : params.get('category') ?? '')
  const [severity, setSeverity] = useState<Severity | ''>('')
  const [region, setRegion] = useState(preferences.region)
  const [district, setDistrict] = useState(preferences.district)
  const [period, setPeriod] = useState(initialPeriod || (mode === 'archive' ? 90 : preferences.period))
  const [source, setSource] = useState('')
  const [limit, setLimit] = useState(20)
  const [timeline, setTimeline] = useState(false)
  const alertIndex = new Map(data.alerts.map(alert => [alert.event_id, alert]))
  const hidden = new Set(mode === 'cyber' ? [] : preferences.hiddenCategories)
  const activeCategory = hidden.has(category) ? '' : category
  const searchable = useSearch(data.events, query)
  const matches = searchable.filter(event =>
    area.matches(event.country) &&
    !hidden.has(event.category) &&
    (!area.czechArea || eventInArea(event, alertIndex.get(event.event_id), region, district)) &&
    (!activeCategory || activeCategory === event.category) &&
    (!severity ? severityIncludes(event.severity, preferences.severity) : severity === event.severity) &&
    (!source || event.sources.some(article => article.source_id === source)) &&
    (!period || millis(publishedTime(event)) >= now - period * 24 * hour))
  const visible = matches.slice(0, limit)
  const timelineDates = new Map<string, EventRecord[]>()
  for (const event of visible) {
    const date = publishedTime(event)
    const day = date ? pragueDay(date) : '—'
    const group = timelineDates.get(day) ?? []
    group.push(event)
    timelineDates.set(day, group)
  }
  const clear = () => {
    setQuery(''); area.changeScope('WORLD'); area.changeCountry(''); setCategory(mode === 'cyber' ? 'cyber-security' : ''); setSeverity('')
    setRegion(''); setDistrict(''); setSource(''); setPeriod(0); setLimit(20)
  }
  return <>
    <PageHeading title={t(mode)} description={mode === 'archive'
      ? text('Historie událostí a jejich zdrojových záznamů.', 'Event history and associated sources.')
      : mode === 'cyber' ? text('Veřejná upozornění a doporučení ke kybernetické bezpečnosti.', 'Public cybersecurity advisories and guidance.')
      : text('Veřejné zprávy, institucionální oznámení a měření.', 'Public news, institutional notices and measurements.')} />
    {!hidden.has('transport') && (activeCategory === 'transport' || source === 'srti') && <TrafficFreshness data={data} />}
    <section className="panel filter-panel" aria-label={t('searchEvents')}>
      <div className="filter-search"><Search size={18} aria-hidden="true" /><input aria-label={t('searchEvents')}
        placeholder={t('searchPlaceholder')} value={query} onChange={event => { setQuery(event.target.value); setLimit(20) }} /></div>
      <div className="filter-controls">
        <Filter size={17} aria-hidden="true" className="filter-decoration" />
        <ScopeSelect value={area.scope} onChange={area.changeScope} />
        <CountrySelect records={data.events} value={area.country} onChange={area.changeCountry} />
        {mode !== 'cyber' && <CategorySelect value={activeCategory} categories={data.categories.filter(item => !hidden.has(item.id))} onChange={setCategory} />}
        <SeveritySelect value={severity} onChange={setSeverity} />
        <PeriodSelect value={period} onChange={setPeriod} />
        <select className="control" value={source} onChange={event => setSource(event.target.value)} aria-label={t('source')}>
          <option value="">{t('anySource')}</option>{data.sources.map(item =>
            <option key={item.id} value={item.id}>{item.short_name}</option>)}
        </select>
        {area.czechArea && <AreaSelects regions={data.regions} region={region} district={district}
          onRegion={id => { setRegion(id); setDistrict('') }} onDistrict={setDistrict} />}
      </div>
      {mode !== 'cyber' && <CategoryVisibility categories={data.categories} />}
    </section>
    <section className="panel">
      <PanelHeading title={t('resultCount') + ' · ' + matches.length}
        icon={mode === 'archive' ? <Archive size={18} /> : mode === 'cyber' ? <ShieldCheck size={18} /> : <Newspaper size={18} />}
        action={mode === 'archive' ? <div className="segmented" aria-label={text('Zobrazení archivu', 'Archive view')} role="group">
          <button type="button" aria-pressed={!timeline} onClick={() => setTimeline(false)}>{text('Seznam', 'List')}</button>
          <button type="button" aria-pressed={timeline} onClick={() => setTimeline(true)}>{text('Časová osa', 'Timeline')}</button>
        </div> : undefined} />
      {!visible.length ? <Empty action={<button type="button" className="button" onClick={clear}>{t('clear')}</button>} />
        : timeline ? <div className="timeline">{[...timelineDates].map(([date, entries]) => <section key={date}>
          <h3>{date === '—' ? t('unknown') : new Date(date + 'T12:00:00Z').toLocaleDateString(locale, { dateStyle: 'long', timeZone: 'Europe/Prague' })}</h3>
          <EventRows events={entries ?? []} data={data} />
        </section>)}</div> : <EventRows events={visible} data={data} />}
      {matches.length > limit && <div className="panel-footer-link"><button type="button" className="button" onClick={() => setLimit(value => value + 20)}>{t('showMore')}</button></div>}
    </section>
  </>
}
