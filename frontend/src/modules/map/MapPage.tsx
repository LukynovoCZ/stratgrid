import { lazy, Suspense, useState } from 'react'
import { useUi } from '../../components/context'
import { EventRows } from '../../components/EventRows'
import { CategorySelect, Empty, PageHeading, PanelHeading, PeriodSelect, SeveritySelect } from '../../components/Ui'
import { eventInArea, hour, millis, publishedTime, scopeIncludes, severityIncludes } from '../../services/data'
import type { Dataset, PublicConfiguration, Severity } from '../../types/data'
import { AreaSelects, toScope } from '../archive/EventBrowser'

const MapPanel = lazy(() => import('./MapPanel').then(module => ({ default: module.MapPanel })))

export function MapPage({ data, params, configuration }: { data: Dataset; params: URLSearchParams; configuration?: PublicConfiguration }) {
  const { preferences, now, t, text } = useUi()
  const [scope, setScope] = useState(toScope(params.get('scope'), preferences.mapScope))
  const [category, setCategory] = useState(params.get('category') ?? '')
  const [severity, setSeverity] = useState<Severity | ''>('')
  const [period, setPeriod] = useState<number>(preferences.period)
  const [region, setRegion] = useState(preferences.region)
  const [district, setDistrict] = useState(preferences.district)
  const [showAll, setShowAll] = useState(false)
  const byEvent = new Map(data.alerts.map(alert => [alert.event_id, alert]))
  const events = data.events.filter(event =>
    scopeIncludes(scope, event.country) && (!category || event.category === category) &&
    (!severity ? severityIncludes(event.severity, preferences.severity) : event.severity === severity) &&
    (scope !== 'CZ' || eventInArea(event, byEvent.get(event.event_id), region, district)) &&
    (!period || millis(publishedTime(event)) >= now - period * 24 * hour))
  return <>
    <PageHeading title={t('map')} description={text('Události a výstrahy podle oblasti a doložené polohy.', 'Events and warnings by area and verified location.')} />
    <div className="panel filter-panel filter-controls" aria-label={text('Filtry mapy', 'Map filters')}>
      <CategorySelect categories={data.categories} value={category} onChange={setCategory} />
      <SeveritySelect value={severity} onChange={setSeverity} />
      <PeriodSelect value={period} onChange={setPeriod} />
      {scope === 'CZ' && <AreaSelects regions={data.regions} region={region} district={district}
        onRegion={id => { setRegion(id); setDistrict('') }} onDistrict={setDistrict} />}
    </div>
    <Suspense fallback={<section className="panel map-loading"><Empty>{t('loading')}</Empty></section>}>
      <MapPanel events={events} alerts={data.alerts} scope={scope} onScope={setScope} configuration={configuration} full />
    </Suspense>
    <section className="panel page-section">
      <PanelHeading title={text('Záznamy ve vybrané oblasti', 'Records in the selected area') + ' · ' + events.length} />
      <EventRows events={showAll ? events : events.slice(0, 12)} data={data} />
      {events.length > 12 && !showAll && <div className="panel-footer-link"><button type="button" className="button" onClick={() => setShowAll(true)}>{t('showMore')}</button></div>}
    </section>
  </>
}
