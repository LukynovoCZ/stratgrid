import { Activity, ArrowRight, CalendarDays, CircleHelp, ClipboardList, Database, LineChart, Newspaper, Radar, ShieldAlert, TrendingUp } from 'lucide-react'
import { lazy, Suspense, useState, type ReactNode } from 'react'
import { useUi } from '../../components/context'
import { NewsRows } from '../../components/EventRows'
import { CategoryIcon, Empty, EventTime, LinkAction, PageHeading, PanelHeading, ScopeShortcuts } from '../../components/Ui'
import { scopeLabels } from '../../config/navigation'
import { routeLink } from '../../hooks/useRoute'
import { currentAlert, hour, millis, number, publishedTime, scopedEvents, statusFresh, time } from '../../services/data'
import { coverageSurges } from '../../services/coverage'
import type { Dataset, PublicConfiguration, Scope } from '../../types/data'

const MapPanel = lazy(() => import('../map/MapPanel').then(module => ({ default: module.MapPanel })))
const TrendChart = lazy(() => import('./TrendChart').then(module => ({ default: module.TrendChart })))

function Metric({ title, value, description, icon, color, href }: {
  title: string; value: string; description: string; icon: ReactNode; color: 'cyan' | 'amber' | 'green' | 'neutral'; href: string;
}) {
  return <a href={href} className={'metric panel metric-' + color}>
    <div className="metric-top"><span className="metric-icon">{icon}</span><span>{title}</span></div>
    <div className={'metric-value' + (value === 'UNKNOWN' ? ' metric-unknown' : '')}>{value}</div>
    <span className="metric-description">{description}</span>
  </a>
}

export function Dashboard({ data, configuration, forcedScope }: { data: Dataset; configuration?: PublicConfiguration; forcedScope?: Scope }) {
  const { preferences, update, now, locale, text, t, selectEvent } = useUi()
  const [chartPeriod, setChartPeriod] = useState(preferences.period === 1 ? 7 : preferences.period)
  const scope = forcedScope ?? preferences.scope
  const events = scopedEvents(data, scope, preferences, true)
  const eventIds = new Set(events.map(event => event.event_id))
  const scopeAlerts = data.alerts.filter(alert => eventIds.has(alert.event_id))
  const active = scopeAlerts.filter(alert => currentAlert(alert, now) === 'active')
  const last24 = events.filter(event => {
    const date = millis(event.published_at)
    return date >= now - 24 * hour && date <= now
  })
  const latest = events.toSorted((left, right) =>
    (millis(publishedTime(right)) || 0) - (millis(publishedTime(left)) || 0)).slice(0, 5)
  const status = data.status
  const sourcesCount = statusFresh(status, now) ? status.healthy_connectors : 0
  const relevantWarn = data.sources.filter(source => source.connector === 'enabled' &&
    (source.method === 'cap-directory' || source.method === 'meteoalarm-atom') &&
    (scope === 'WORLD' || scope === 'EU' || source.coverage.includes(scope)))
  const warningsFresh = relevantWarn.some(source => source.availability === 'healthy' &&
    now - millis(source.last_success_at) <= status.stale_after_minutes * 60_000)
  const localTop = active.slice(0, 2)
  const changed = events.filter(event => event.revision_history.length).toSorted((left, right) =>
    millis(right.updated_at) - millis(left.updated_at)).slice(0, 4)
  const mapEvents = events.filter(event => event.official_warning || millis(publishedTime(event)) >= now - preferences.period * 24 * hour)
  const modules = new Set(preferences.modules)
  const surges = coverageSurges(scopedEvents(data, scope, preferences), now).slice(0, 3)
  const scopeParameters = { scope }
  const quoteDay = time(status.generated_at, locale, { day: 'numeric', month: 'long', year: 'numeric' })

  return <div className="dashboard">
    <PageHeading title={forcedScope ? t(scopeLabels[scope]) : t('dashboard')}
      description={t('subtitleDashboard')}
      action={<ScopeShortcuts value={scope} onChange={next => {
        if (forcedScope && next !== scope) {
          if (next === 'SK') { update({ scope: next }); window.location.hash = routeLink('overview') }
          else window.location.hash = routeLink(({ CZ: 'cz', DE: 'de', EU: 'eu', WORLD: 'world' } as const)[next])
        } else update({ scope: next })
      }} />} />
    <div className="metrics-grid">
      <Metric title={t('newEvents')} value={number(last24.length, locale)} description={t('past24')}
        icon={<Activity size={18} />} color="cyan" href={routeLink('news', { scope, period: '1' })} />
      <Metric title={t('activeAlerts')} value={warningsFresh ? number(active.length, locale) : '—'}
        description={warningsFresh ? t('alertHint') : t('dataStale')}
        icon={<ShieldAlert size={18} />} color="amber" href={routeLink('alerts', scopeParameters)} />
      <Metric title={t('activeSources')} value={sourcesCount + ' / ' + status.active_connectors}
        description={t('sourceHint')} icon={<Database size={17} />} color="green" href={routeLink('sources')} />
      <Metric title={t('situation')} value={status.risk_assessment} description={t('insufficient')}
        icon={<CircleHelp size={18} />} color="neutral" href={routeLink('methods')} />
    </div>
    {surges.length > 0 && <section className="panel coverage-surge-panel">
      <PanelHeading title={text('Výrazný nárůst pokrytí', 'Rapid increase in coverage')} icon={<TrendingUp size={18} />} />
      <ul>{surges.map(({ event, recent, previous }) => <li key={event.event_id}>
        <button type="button" className="event-title" onClick={() => selectEvent(event)}>{event.title}</button>
        <span>{text(`Nové nezávislé zdroje za 24 h · ${recent} (předtím ${previous})`,
          `${recent} new independent origins in 24 h · ${previous} in the preceding window`)}</span>
      </li>)}</ul>
    </section>}
    {(modules.has('map') || modules.has('news')) && <div className="overview-grid">
      {modules.has('map') && <Suspense fallback={<section className="panel map-loading"><Empty>{t('loading')}</Empty></section>}>
        <MapPanel events={mapEvents} alerts={scopeAlerts} scope={scope} onScope={next => update({ scope: next })}
          configuration={configuration} mapLinkQuery={scopeParameters} />
      </Suspense>}
      {modules.has('news') && <section className="panel latest-panel">
        <PanelHeading title={t('latest')} icon={<Newspaper size={18} />} />
        <NewsRows events={latest} data={data} />
        <div className="panel-footer-link"><LinkAction href={routeLink('news', scopeParameters)}>{t('allNews')}</LinkAction></div>
      </section>}
    </div>}
    {(modules.has('brief') || modules.has('trend')) && <div className="overview-grid second-grid">
      {modules.has('brief') && <section className="panel brief-preview">
        <PanelHeading title={t('dailyBrief')} icon={<ClipboardList size={18} />}>
          <div className="panel-caption"><CalendarDays size={13} aria-hidden="true" />{quoteDay}</div>
        </PanelHeading>
        <div className="brief-preview-body">
          <p>{text(
            'Snímek zachycuje ' + last24.length + ' událostí publikovaných za 24 hodin. Dostupnost a pokrytí zdrojů ovlivňují výsledky.',
            'The snapshot contains ' + last24.length + ' records published in 24 hours. Results depend on source coverage and availability.',
          )}</p>
          {localTop.length > 0 && <ul className="brief-signal-list">{localTop.map(alert =>
            <li key={alert.alert_id}><span className="mini-alert"><ShieldAlert size={15} /></span>
              <button type="button" className="text-link" onClick={() => {
                const event = events.find(event => event.event_id === alert.event_id)
                if (event) selectEvent(event)
              }}>{alert.title}</button>
            </li>)}</ul>}
          <LinkAction href={routeLink('briefing')}>{t('openBrief')}</LinkAction>
        </div>
      </section>}
      {modules.has('trend') && <section className="panel trend-preview">
        <PanelHeading title={t('eventTrend')} icon={<LineChart size={18} />}
          action={<div className="segmented mini-segmented" aria-label={t('period')} role="group">
            {[7, 30, 90].map(days => <button key={days} type="button" aria-pressed={chartPeriod === days}
              onClick={() => setChartPeriod(days as 7 | 30 | 90)}>{days} {text('d', 'd')}</button>)}
          </div>} />
        <Suspense fallback={<Empty>{t('loading')}</Empty>}><TrendChart events={events} days={chartPeriod} asOf={status.generated_at} /></Suspense>
      </section>}
    </div>}
    {(modules.has('categories') || modules.has('changes')) && <div className="overview-grid second-grid">
      {modules.has('categories') && <section className="panel">
        <PanelHeading title={t('allCategories')} icon={<Radar size={18} />} />
        <div className="dashboard-categories">
          {data.categories.map(category => <a key={category.id} href={routeLink('news', { scope, category: category.id })}>
            <CategoryIcon category={category} size={15} /><span>{category.name[locale]}</span>
            <b>{events.filter(event => event.category === category.id).length}</b>
          </a>)}
        </div>
      </section>}
      {modules.has('changes') && <section className="panel">
        <PanelHeading title={t('changes')} icon={<Activity size={18} />} />
        {changed.length === 0 ? <Empty>{t('noHistory')}</Empty> : <NewsRows events={changed} data={data} />}
        <div className="data-footnote"><span>{t('lastUpdate')}</span><EventTime value={status.last_successful_update} />
          <a href={routeLink('sources')} className="text-link">{t('sourceStatus')} <ArrowRight size={13} /></a></div>
      </section>}
    </div>}
  </div>
}
