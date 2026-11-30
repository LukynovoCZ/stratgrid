import { BarChart3, CalendarRange, History } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useUi } from '../../components/context'
import { useGeographicFilter } from '../../hooks/useGeographicFilter'
import { EventRows } from '../../components/EventRows'
import { CountrySelect, Empty, EventTime, PageHeading, PanelHeading, PeriodSelect, ScopeSelect } from '../../components/Ui'
import { hour, millis, number, scopedEvents } from '../../services/data'
import type { Dataset } from '../../types/data'

const TrendChart = lazy(() => import('../core/TrendChart').then(module => ({ default: module.TrendChart })))

export function Trends({ data }: { data: Dataset }) {
  const { locale, preferences, t, text } = useUi()
  const area = useGeographicFilter(preferences.scope)
  const [period, setPeriod] = useState<number>(preferences.period)
  const events = scopedEvents(data, area.scope, preferences).filter(event => area.matches(event.country))
  const reference = millis(data.statistics.as_of)
  const span = period * 24 * hour
  const between = (start: number, end: number) => events.filter(event => {
    const date = millis(event.published_at)
    return date >= start && date < end
  })
  const current = between(reference - span, reference)
  const previous = between(reference - 2 * span, reference - span)
  const alertAreas = new Map(data.alerts.map(alert => [alert.event_id, alert.warning.region_ids]))
  const coverage = (data.statistics.coverage_daily ?? []).slice(-90).toReversed()
  const count = (field: 'category' | 'region') => {
    const result = new Map<string, number>()
    current.forEach(event => {
      const area = alertAreas.get(event.event_id)
      const values = field === 'category' ? [event.category] : area?.length ? area : [event.region]
      for (const value of values) if (value) result.set(value, (result.get(value) ?? 0) + 1)
    })
    return [...result.entries()].sort((first, second) => second[1] - first[1])
  }
  const changed = events.filter(event => event.revision_history.length > 0).slice(0, 10)
  return <>
    <PageHeading title={t('trends')} description={text(
      'Počty záznamů ovlivňuje výběr zdrojů, dostupnost a délka sběru.',
      'Record counts depend on source selection, availability, and collection history.',
    )} />
    <div className="panel filter-panel filter-controls">
      <ScopeSelect value={area.scope} onChange={area.changeScope} />
      <CountrySelect records={data.events} value={area.country} onChange={area.changeCountry} />
      <PeriodSelect value={period} all={false} onChange={setPeriod} />
    </div>
    <section className="panel">
      <PanelHeading title={t('eventTrend')} icon={<BarChart3 size={18} />} />
      <div className="chart-wrap"><Suspense fallback={<Empty>{t('loading')}</Empty>}>
        <TrendChart events={events} days={period === 1 ? 2 : period} asOf={data.statistics.as_of} />
      </Suspense></div>
    </section>
    <div className="brief-grid page-section">
      <section className="panel">
        <PanelHeading title={t('compare')} icon={<CalendarRange size={18} />} />
        <dl className="detail-grid padded">
          <div><dt>{t('current')}</dt><dd>{number(current.length, locale)}</dd></div>
          <div><dt>{t('comparisonPrevious')}</dt><dd>{number(previous.length, locale)}</dd></div>
          <div><dt>{text('Sběr zahájen', 'Collection started')}</dt><dd><EventTime value={data.statistics.collection_started_at} /></dd></div>
          <div><dt>{t('activeSources')}</dt><dd>{data.status.healthy_connectors} / {data.status.active_connectors}</dd></div>
        </dl>
      </section>
      {(['category', 'region'] as const).map(field => <section key={field} className="panel">
        <PanelHeading title={t(field === 'category' ? 'categories' : 'region')} />
        {!count(field).length ? <Empty /> : <ul className="count-list">{count(field).map(([id, quantity]) =>
          <li key={id}><span>{field === 'category' ? data.categories.find(category => category.id === id)?.name[locale] : data.regions.find(region => region.id === id)?.name}</span><b>{quantity}</b></li>)}</ul>}
      </section>)}
    </div>
    <section className="panel page-section">
      <PanelHeading title={text('Historie dostupnosti zdrojů', 'Source coverage history')} />
      {!coverage.length ? <Empty>{t('noHistory')}</Empty> : <ul className="count-list">{coverage.map(point =>
        <li key={point.date}><EventTime value={point.last_attempt_at} /><span>{t('methods')} {point.methodology_version}</span>
          <b>{point.healthy} / {point.enabled}</b></li>)}</ul>}
    </section>
    <section className="panel page-section">
      <PanelHeading title={t('history')} icon={<History size={18} />} />
      {changed.length ? <EventRows events={changed} data={data} /> : <Empty>{t('noHistory')}</Empty>}
    </section>
  </>
}
