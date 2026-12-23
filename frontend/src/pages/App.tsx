import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { UiProvider, useUi } from '../components/context'
import { EventDetail } from '../components/EventDetail'
import { IndependentChecks } from '../components/SourceChecks'
import { Shell } from '../components/Shell'
import { Empty, PageHeading } from '../components/Ui'
import { routes, type Route } from '../config/navigation'
import { useDataset } from '../hooks/useDataset'
import { usePreferences } from '../hooks/preferences'
import { useRoute } from '../hooks/useRoute'
import { Dashboard } from '../modules/core/Dashboard'
import type { Dataset, EventRecord, PublicConfiguration } from '../types/data'

const SearchDialog = lazy(() => import('../components/SearchDialog'))
const Alerts = lazy(() => import('../modules/alert/Alerts').then(module => ({ default: module.Alerts })))
const RadiationPage = lazy(() => import('../modules/alert/Radiation').then(module => ({ default: module.RadiationPage })))
const EventBrowser = lazy(() => import('../modules/archive/EventBrowser').then(module => ({ default: module.EventBrowser })))
const Trends = lazy(() => import('../modules/archive/Trends').then(module => ({ default: module.Trends })))
const MediaMonitor = lazy(() => import('../modules/media/MediaMonitor'))
const CrimeMonitor = lazy(() => import('../modules/archive/CrimeMonitor').then(module => ({ default: module.CrimeMonitor })))
const Brief = lazy(() => import('../modules/brief/Brief').then(module => ({ default: module.Brief })))
const MapPage = lazy(() => import('../modules/map/MapPage').then(module => ({ default: module.MapPage })))
const Methods = lazy(() => import('../modules/platform/Methods').then(module => ({ default: module.Methods })))
const Settings = lazy(() => import('../modules/platform/Settings').then(module => ({ default: module.Settings })))
const Sources = lazy(() => import('../modules/platform/Sources').then(module => ({ default: module.Sources })))
const Szs = lazy(() => import('../modules/platform/Szs').then(module => ({ default: module.Szs })))

function LoadError() {
  const { text } = useUi()
  return <section className="panel"><Empty action={<>
    <button className="button" onClick={() => location.reload()}>{text('Načíst stránku znovu', 'Reload page')}</button>
    <IndependentChecks />
  </>}>
    {text('Tuto část aplikace se nepodařilo načíst.', 'This section could not be loaded.')}
  </Empty></section>
}

class SectionBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <LoadError /> : this.props.children }
}

function Loading() {
  const { t } = useUi()
  return <div role="status"><Empty>{t('loading')}</Empty></div>
}

function Page({ route, params, data, configuration, failed, refresh }: {
  route: Route; params: URLSearchParams; data?: Dataset; configuration?: PublicConfiguration; failed: boolean; refresh: () => void;
}) {
  const { t } = useUi()
  if (route === 'methods') return <Methods />
  if (!data) {
    return <><PageHeading title={t(routes.find(item => item.id === route)?.label ?? 'dashboard')} />
      <section className="panel"><Empty action={failed && <>
        <button type="button" className="button" onClick={refresh}>{t('retry')}</button>
        <IndependentChecks />
      </>}>
        {failed ? t('dataUnavailable') : t('loading')}
      </Empty></section></>
  }
  switch (route) {
    case 'overview': return <Dashboard data={data} configuration={configuration} />
    case 'cz': return <Dashboard data={data} configuration={configuration} forcedScope="CZ" />
    case 'de': return <Dashboard data={data} configuration={configuration} forcedScope="DE" />
    case 'eu': return <Dashboard data={data} configuration={configuration} forcedScope="EU" />
    case 'world': return <Dashboard data={data} configuration={configuration} forcedScope="WORLD" />
    case 'map': return <MapPage data={data} params={params} configuration={configuration} />
    case 'media': return <MediaMonitor data={data} params={params} />
    case 'crime': return <CrimeMonitor data={data} params={params} />
    case 'news':
    case 'archive':
    case 'cyber': return <EventBrowser data={data} params={params} mode={route} />
    case 'alerts': return <Alerts data={data} params={params} />
    case 'radiation': return <RadiationPage data={data} station={params.get('station') ?? undefined} />
    case 'briefing': return <Brief data={data} />
    case 'trends': return <Trends data={data} />
    case 'szs': return <Szs data={data} />
    case 'sources': return <Sources data={data} params={params} />
    case 'settings': return <Settings data={data} />
  }
}

export default function App() {
  const { route, params } = useRoute()
  const { data, configuration, failed, refresh, checking, lastCheck } = useDataset()
  const { preferences, update, reset } = usePreferences()
  const [now, setNow] = useState(Date.now())
  const [showSearch, setShowSearch] = useState(false)
  const [selectedEvent, selectEvent] = useState<EventRecord>()
  const routeKey = route + '?' + params.toString()
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 30_000)
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setShowSearch(open => !open)
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => { window.clearInterval(tick); window.removeEventListener('keydown', shortcut) }
  }, [])
  useEffect(() => {
    setShowSearch(false)
    selectEvent(undefined)
    window.scrollTo(0, 0)
    if (window.location.hash) document.getElementById('main')?.focus({ preventScroll: true })
  }, [routeKey])
  return <UiProvider value={{ preferences, update, reset, now, selectEvent, generation: data?.status.generated_at }}>
    <Shell route={route} data={data} failed={failed} checking={checking} lastCheck={lastCheck} onRefresh={refresh} onSearch={() => setShowSearch(true)}>
      <SectionBoundary key={routeKey}>
        <Suspense fallback={<Loading />}>
          <Page route={route} params={params} data={data} configuration={configuration} failed={failed} refresh={refresh} />
        </Suspense>
      </SectionBoundary>
    </Shell>
    {showSearch && <SectionBoundary><Suspense fallback={<Loading />}>
      <SearchDialog data={data} onClose={() => setShowSearch(false)} />
    </Suspense></SectionBoundary>}
    {selectedEvent && data && <EventDetail event={selectedEvent} data={data} onClose={() => selectEvent(undefined)} />}
  </UiProvider>
}
