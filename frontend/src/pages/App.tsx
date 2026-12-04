import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { UiProvider, useUi } from '../components/context'
import { Modal } from '../components/Dialog'
import { EventDetail } from '../components/EventDetail'
import { NewsRows } from '../components/EventRows'
import { Shell } from '../components/Shell'
import { Empty, PageHeading } from '../components/Ui'
import type { Route } from '../config/navigation'
import { useDataset } from '../hooks/useDataset'
import { usePreferences } from '../hooks/preferences'
import { routeLink, useRoute } from '../hooks/useRoute'
import { Alerts } from '../modules/alert/Alerts'
import { RadiationPage } from '../modules/alert/Radiation'
import { EventBrowser, useSearch } from '../modules/archive/EventBrowser'
import { Trends } from '../modules/archive/Trends'
import { CrimeMonitor } from '../modules/archive/CrimeMonitor'
import { Brief } from '../modules/brief/Brief'
import { Dashboard } from '../modules/core/Dashboard'
import { MapPage } from '../modules/map/MapPage'
import { Methods } from '../modules/platform/Methods'
import { Settings } from '../modules/platform/Settings'
import { Sources } from '../modules/platform/Sources'
import { Szs } from '../modules/platform/Szs'
import type { Dataset, EventRecord, PublicConfiguration } from '../types/data'

function SearchDialog({ data, onClose }: { data?: Dataset; onClose: () => void }) {
  const { t, selectEvent } = useUi()
  const [query, setQuery] = useState('')
  const matches = useSearch(data?.events ?? [], query).slice(0, 7)
  return <Modal title={t('searchEvents')} onClose={onClose}>
    <form className="filter-search" onSubmit={event => {
      event.preventDefault()
      window.location.hash = routeLink('news', { q: query, scope: 'WORLD' })
      onClose()
    }}><Search size={18} />
      <input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder={t('searchPlaceholder')} aria-label={t('search')} />
    </form>
    {query.trim() && data && <div onClick={event => {
      if ((event.target as HTMLElement).closest('button')) onClose()
    }}><NewsRows events={matches} data={data} /></div>}
    {query.trim() && <a className="text-link search-results-link" href={routeLink('news', { q: query, scope: 'WORLD' })} onClick={onClose}>{t('allNews')}</a>}
  </Modal>
}

function Page({ route, params, data, configuration, failed, refresh }: {
  route: Route; params: URLSearchParams; data?: Dataset; configuration?: PublicConfiguration; failed: boolean; refresh: () => void;
}) {
  const { t } = useUi()
  if (route === 'methods') return <Methods />
  if (!data) {
    return <><PageHeading title={t('dashboard')} />
      <section className="panel"><Empty action={failed && <button type="button" className="button" onClick={refresh}>{t('retry')}</button>}>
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
    case 'crime': return <CrimeMonitor data={data} params={params} />
    case 'news':
    case 'archive':
    case 'cyber': return <EventBrowser data={data} params={params} mode={route} />
    case 'alerts': return <Alerts data={data} params={params} />
    case 'radiation': return <RadiationPage data={data} />
    case 'briefing': return <Brief data={data} />
    case 'trends': return <Trends data={data} />
    case 'szs': return <Szs data={data} />
    case 'sources': return <Sources data={data} />
    case 'settings': return <Settings data={data} />
  }
}

export default function App() {
  const { route, params } = useRoute()
  const { data, configuration, failed, refresh } = useDataset()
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
    window.scrollTo(0, 0)
    if (window.location.hash) document.getElementById('main')?.focus({ preventScroll: true })
  }, [routeKey])
  return <UiProvider value={{ preferences, update, reset, now, selectEvent }}>
    <Shell route={route} data={data} failed={failed} onSearch={() => setShowSearch(true)}>
      <Page key={routeKey} route={route} params={params} data={data} configuration={configuration} failed={failed} refresh={refresh} />
    </Shell>
    {showSearch && <SearchDialog data={data} onClose={() => setShowSearch(false)} />}
    {selectedEvent && data && <EventDetail event={selectedEvent} data={data} onClose={() => selectEvent(undefined)} />}
  </UiProvider>
}
