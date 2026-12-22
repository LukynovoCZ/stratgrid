import { BellRing, ExternalLink, Rss } from 'lucide-react'
import { useState } from 'react'
import { useUi } from '../../components/context'
import { CategoryVisibility } from '../../components/CategoryVisibility'
import { useGeographicFilter } from '../../hooks/useGeographicFilter'
import { CountrySelect, CategoryIcon, Empty, EventTime, PageHeading, PanelHeading, ScopeSelect, SeverityBadge, SeveritySelect } from '../../components/Ui'
import { asset, countryName, currentAlert, httpsLink, millis } from '../../services/data'
import type { Dataset, Severity } from '../../types/data'
import { AreaSelects, toScope } from '../archive/AreaSelects'

const tabs = ['active', 'upcoming', 'past', 'all'] as const

export function Alerts({ data, params }: { data: Dataset; params: URLSearchParams }) {
  const { t, locale, preferences, now, selectEvent, text, update } = useUi()
  const area = useGeographicFilter(toScope(params.get('scope'), preferences.scope), params.get('country'))
  const [tab, setTab] = useState<typeof tabs[number]>('active')
  const [severity, setSeverity] = useState<Severity | ''>('')
  const [region, setRegion] = useState(preferences.region)
  const [district, setDistrict] = useState(preferences.district)
  const [limit, setLimit] = useState(25)
  const labels = { active: t('current'), upcoming: t('upcoming'), past: t('past'), all: t('all') }
  const relevant = data.alerts.filter(alert => !preferences.hiddenCategories.includes(alert.category) && area.matches(alert.country) &&
    (!area.czechArea || (
      (!region || alert.warning.region_ids.includes(region)) && (!district || alert.warning.district_ids.includes(district))
    )) && (!severity || severity === alert.severity))
  const alerts = relevant.filter(alert => tab === 'all' || tab === currentAlert(alert, now))
  const weatherConnectors = data.sources.filter(source => source.connector === 'enabled' && source.default_category === 'weather-warnings' &&
    (area.country ? source.coverage.includes(area.country) :
      area.scope === 'WORLD' || area.scope === 'EU' || source.coverage.includes(area.scope)))
  const hiddenWeather = preferences.hiddenCategories.includes('weather-warnings')
  const hasFresh = weatherConnectors.length > 0 && weatherConnectors.every(source => source.availability === 'healthy' &&
    now - millis(source.last_success_at) <= data.status.stale_after_minutes * 60_000)
  const events = new Map(data.events.map(event => [event.event_id, event]))
  return <>
    <PageHeading title={t('alerts')} description={t('officialService')}
      action={<a className="button" href={asset('alerts.xml')}><Rss size={16} />{t('exportRss')}</a>} />
    {!hasFresh && <div className="notice" role="status"><BellRing size={17} />{text(
      'V této oblasti nemáme čerstvé potvrzení pokrytí výstrah. Zkontrolujte oficiální zdroj.',
      'This area has no freshly checked warning coverage. Consult the official issuing service.',
    )}</div>}
    {hiddenWeather && weatherConnectors.length > 0 && <div className="notice" role="status">
      <BellRing size={17} aria-hidden="true" />{text('Meteorologické výstrahy jsou skryté.', 'Weather warnings are hidden.')}
      <button type="button" className="text-link" onClick={() => update({
        hiddenCategories: preferences.hiddenCategories.filter(id => id !== 'weather-warnings'),
      })}>{text('Zapnout počasí', 'Enable weather')}</button>
    </div>}
    <div className="panel filter-panel filter-controls" onChange={() => setLimit(25)}>
      <ScopeSelect value={area.scope} onChange={area.changeScope} />
      <CountrySelect records={data.alerts} value={area.country} onChange={area.changeCountry} />
      <SeveritySelect value={severity} onChange={setSeverity} />
      {area.czechArea && <AreaSelects regions={data.regions} region={region} district={district}
        onRegion={id => { setRegion(id); setDistrict('') }} onDistrict={setDistrict} />}
      <CategoryVisibility categories={data.categories} />
    </div>
    <section className="panel">
      <PanelHeading title={t('allAlerts')} icon={<BellRing size={18} />} action={
        <div role="group" className="segmented alert-tabs" aria-label={t('alerts')}>{tabs.map(value => <button type="button" key={value}
          aria-pressed={tab === value} onClick={() => { setTab(value); setLimit(25) }}>{labels[value]}</button>)}</div>
      } />
      {!alerts.length ? <Empty>{hasFresh && !hiddenWeather && tab === 'active' ? text('Sledované zdroje neevidují platné výstrahy v tomto výběru.', 'Monitored sources have no active warnings in this selection.') : t('empty')}</Empty>
        : <ul className="event-list">{alerts.slice(0, limit).map(alert => {
          const event = events.get(alert.event_id)
          const state = currentAlert(alert, now)
          return <li className="event-row alert-row" key={alert.alert_id}>
            <CategoryIcon category={data.categories.find(item => item.id === alert.category)} size={19} />
            <div className="event-row-main">
              <div className="event-kicker"><span>{alert.warning.issuer}</span><span>·</span>{countryName(alert.country, locale)}</div>
              <button type="button" className="event-title" onClick={() => event && selectEvent(event)}>{alert.title}</button>
              <p>{alert.warning.area_names.join(' · ') || alert.summary}</p>
              <div className="validity"><span>{t('validFrom')} <EventTime value={alert.warning.valid_from} /></span>
                <span>{t('validUntil')} <EventTime value={alert.warning.valid_until} /></span></div>
              <a className="row-source" href={httpsLink(alert.source.url)} target="_blank" rel="noreferrer">{t('original')} <ExternalLink size={12} /></a>
            </div>
            <div className="event-badges">
              <span className={'pill alert-state alert-' + state}>{state === 'unknown' ? t('unknown') : labels[state]}</span>
              <SeverityBadge severity={alert.severity} /><span className="record-kind">{alert.warning.source_level}</span>
            </div>
          </li>
        })}</ul>}
      {alerts.length > limit && <div className="panel-footer-link"><button type="button" className="button" onClick={() => setLimit(value => value + 25)}>{t('showMore')}</button></div>}
    </section>
  </>
}
