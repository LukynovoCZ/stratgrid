import './focus.css'
import { mediaArea, mediaFor } from '../media/MediaRows'
import { useMediaReview } from '../media/useMediaReview'
import { FocusBar } from './FocusBar'
import { LatestPanel, MediaCoverage } from './MediaCoverage'
import { Activity, ArrowRight, CalendarDays, CircleHelp, ClipboardList, Database, LineChart, Inbox, Radar, ShieldAlert, TrendingUp } from 'lucide-react'
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react'
import { useUi } from '../../components/context'
import { CategoryVisibility } from '../../components/CategoryVisibility'
import { NewsRows } from '../../components/EventRows'
import { Empty, EventTime, LinkAction, PageHeading, PanelHeading, ScopeShortcuts } from '../../components/Ui'
import { scopeLabels } from '../../config/navigation'
import { routeLink } from '../../hooks/useRoute'
import { currentAlert, hour, millis, number, publishedTime, scopedEvents, scopeIncludes, statusFresh, time } from '../../services/data'
import { CoverageLinks, WarningLinks } from '../../components/SourceChecks'
import { sourcesToCheck } from '../../services/sourceHealth'
import { TrendChart } from './TrendChart'
import { coverageSurges } from '../../services/coverage'
import type { Dataset, PublicConfiguration, Scope } from '../../types/data'

const RadiationPreview = lazy(() => import('../alert/Radiation').then(module => ({ default: module.RadiationPage })))
const MapPanel = lazy(() => import('../map/MapPanel').then(module => ({ default: module.MapPanel })))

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
  const [mapPeriod, setMapPeriod] = useState<number>(preferences.period)
  const events = useMemo(() => scopedEvents(data, scope, preferences, true), [data, scope, preferences])
  const categoryCounts = new Map<string, number>()
  for (const event of events) categoryCounts.set(event.category, (categoryCounts.get(event.category) ?? 0) + 1)
  const scopeAlerts = useMemo(() => {
    const eventIds = new Set(events.map(event => event.event_id))
    return data.alerts.filter(alert => eventIds.has(alert.event_id))
  }, [events, data.alerts])
  // The warning tile links to the official list. Favorites narrow news, not that list.
  const active = data.alerts.filter(alert => scopeIncludes(scope, alert.country) &&
    !preferences.hiddenCategories.includes(alert.category) &&
    (scope !== 'CZ' || ((!preferences.region || alert.warning.region_ids.includes(preferences.region)) &&
      (!preferences.district || alert.warning.district_ids.includes(preferences.district)))) &&
    currentAlert(alert, now) === 'active')
  const last24 = events.filter(event => {
    const date = millis(event.published_at)
    return date >= now - 24 * hour && date <= now
  })
  const latest = events.toSorted((left, right) =>
    (millis(publishedTime(right)) || 0) - (millis(publishedTime(left)) || 0)).slice(0, 5)
  const status = data.status
  const fresh = statusFresh(status, now)
  const issues = sourcesToCheck(data, now)
  const weatherHidden = preferences.hiddenCategories.includes('weather-warnings')
  const relevantWarn = data.sources.filter(source => source.connector === 'enabled' &&
    (source.method === 'cap-directory' || source.method === 'meteoalarm-atom') &&
    (scope === 'WORLD' || scope === 'EU' || source.coverage.includes(scope)))
  const warningsFresh = relevantWarn.length > 0 && relevantWarn.every(source => source.availability === 'healthy' &&
    now - millis(source.last_success_at) <= status.stale_after_minutes * 60_000)
  const alertHint = !relevantWarn.length ? text('Bez pokrytí v oblasti', 'No coverage for area')
    : weatherHidden ? text('Počasí je skryté', 'Weather hidden')
    : !warningsFresh ? t('dataStale') : t('alertHint')
  const localTop = warningsFresh ? active.slice(0, 2) : []
  const changed = events.filter(event => event.revision_history.length).toSorted((left, right) =>
    millis(right.updated_at) - millis(left.updated_at)).slice(0, 4)
  const modules = new Set(preferences.modules)
  const surges = coverageSurges(events, now).slice(0, 3)
  const scopeParameters = { scope }
  const radiation = preferences.profile === 'radiation' && modules.has('map')
  const days = Math.min(30, preferences.period)
  const mediaEnabled = scope !== 'WORLD' && scope !== 'SK' && data.sources.some(s => s.method === 'media-rss')
  const rows = mediaEnabled ? mediaFor(data, scope, preferences.hiddenCategories, now, days) : []
  const { isReviewed, temporary } = useMediaReview()
  const unread = rows.filter(({ item }) => !isReviewed(item)).length
  const quoteDay = time(status.generated_at, locale, { day: 'numeric', month: 'long', year: 'numeric' })

  return <div className="dashboard">
    <PageHeading title={forcedScope ? t(scopeLabels[scope]) : t('dashboard')}
      description={mediaEnabled && <a className="risk-caption" href={routeLink('methods')}><CircleHelp size={13} aria-hidden="true" />
        {t('situation')} · {status.risk_assessment} · {t('insufficient')}</a>}
      action={<ScopeShortcuts value={scope} onChange={next => {
        if (forcedScope && next !== scope) {
          if (next === 'SK') { update({ scope: next }); window.location.hash = routeLink('overview') }
          else window.location.hash = routeLink(({ CZ: 'cz', DE: 'de', EU: 'eu', WORLD: 'world' } as const)[next])
        } else update({ scope: next })
      }} />} />
    <FocusBar data={data} />
    {!fresh && <aside className="stale-dashboard">
      <span>{text('Poslední úspěšný sběr', 'Last successful collection')} · <EventTime value={status.last_successful_update} /></span>
      <LinkAction href={routeLink('sources', { filter: 'issues' })}>{text('Ověřit aktuálnost', 'Check freshness')}</LinkAction>
    </aside>}
    <div className="metrics-grid">
      <Metric title={t('newEvents')} value={number(last24.length, locale)} description={t('past24')}
        icon={<Activity size={18} />} color="cyan" href={routeLink('news', { scope, period: '1', favorites: '1' })} />
      {mediaEnabled && <Metric title={text('Nepřečtené zprávy', 'Unread reports')} value={number(unread, locale)}
        description={temporary ? text('Pouze v tomto okně', 'This tab only') : text('Monitoring médií', 'Media monitor') + ' · ' +
          (days === 1 ? '24 h' : days + text(' dní', ' days'))}
        icon={<Inbox size={18} />} color="cyan" href={routeLink('media', { scope, period: String(days), reviewed: '0' })} />}
      <Metric title={t('activeAlerts')} value={warningsFresh && !weatherHidden ? number(active.length, locale) : '—'}
        description={alertHint}
        icon={<ShieldAlert size={18} />} color="amber" href={routeLink('alerts', scopeParameters)} />
      <Metric title={t('activeSources')} value={(status.active_connectors - issues.length) + ' / ' + status.active_connectors}
        description={issues.length ? text('K prověření · ', 'Needs review · ') + issues.length : fresh ? t('sourceHint') : t('dataStale')}
        icon={<Database size={17} />} color={!fresh ? 'neutral' : issues.length ? 'amber' : 'green'}
        href={routeLink('sources', issues.length ? { filter: 'issues' } : undefined)} />
      {!mediaEnabled && <Metric title={t('situation')} value={status.risk_assessment} description={t('insufficient')}
        icon={<CircleHelp size={18} />} color="neutral" href={routeLink('methods')} />}
    </div>
    <CoverageLinks issues={issues} scope={scope} />
    {surges.length > 0 && <section className="panel coverage-surge-panel">
      <PanelHeading title={text('Výrazný nárůst pokrytí', 'Rapid increase in coverage')} icon={<TrendingUp size={18} />} />
      <ul>{surges.map(({ event, recent, previous }) => <li key={event.event_id}>
        <button type="button" className="event-title" onClick={() => selectEvent(event)}>{event.title}</button>
        <span>{text(`Nové nezávislé zdroje za 24 h · ${recent} (předtím ${previous})`,
          `${recent} new independent origins in 24 h · ${previous} in the preceding window`)}</span>
      </li>)}</ul>
    </section>}
    {preferences.profile !== 'personal' && <div className="profile-actions">
      {preferences.profile === 'travel' ? <>
        <LinkAction href={routeLink('map', { scope, period: String(mapPeriod) })}>
          {text('Najít cíl nebo uložené místo', 'Find a destination or saved place')}</LinkAction>
        <WarningLinks area={scope} />
      </> : preferences.profile === 'unrest' ? <>
        <LinkAction href={routeLink('crime', { scope: mediaArea(scope) })}>{t('violentCrime')}</LinkAction>
        <LinkAction href={routeLink('media', { scope: 'EU', topic: 'unrest' })}>
          {text('Nepokoje v Evropě', 'Unrest in Europe')}</LinkAction>
      </> : <>
        <LinkAction href={routeLink('radiation')}>{text('Stanice a vývoj za 24 h', 'Stations and 24-hour trends')}</LinkAction>
        <LinkAction href={routeLink('media', { scope: 'EU', topic: 'nuclear' })}>
          {text('Jaderná bezpečnost v médiích', 'Nuclear safety in the media')}</LinkAction>
      </>}
    </div>}
    {(modules.has('map') || modules.has('news')) && <div className={'overview-grid' + (radiation ? ' dose-overview' : '')}>
      {modules.has('map') && <Suspense fallback={<section className="panel map-loading"><Empty>{t('loading')}</Empty></section>}>
        {radiation ? <RadiationPreview key={scope} data={data} previewScope={scope} /> :
          <MapPanel events={events} alerts={scopeAlerts} scope={scope} onScope={next => update({ scope: next })}
          configuration={configuration} mapLinkQuery={{ scope, period: String(mapPeriod) }}
          period={mapPeriod} onPeriod={setMapPeriod} />}
      </Suspense>}
      {modules.has('news') && <LatestPanel key={scope + preferences.profile} data={data} events={latest} scope={scope} media={rows} days={days} />}
    </div>}
    {modules.has('news') && mediaEnabled && <MediaCoverage data={data} />}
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
                const event = data.events.find(event => event.event_id === alert.event_id)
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
        <TrendChart events={events} days={chartPeriod} asOf={status.generated_at} />
      </section>}
    </div>}
    {(modules.has('categories') || modules.has('changes')) && <div className="overview-grid second-grid">
      {modules.has('categories') && <section className="panel">
        <PanelHeading title={t('allCategories')} icon={<Radar size={18} />} />
        <CategoryVisibility categories={data.categories} counts={categoryCounts} scope={scope} />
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
