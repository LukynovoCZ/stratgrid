import { Database, Globe2, LayoutGrid, Palette, Settings2, Star } from 'lucide-react'
import { useUi } from '../../components/context'
import { PageHeading, PanelHeading, PeriodSelect, ScopeSelect, SeveritySelect } from '../../components/Ui'
import { AreaSelects } from '../archive/EventBrowser'
import type { DashboardModule, Dataset, Preferences } from '../../types/data'

const moduleIds: DashboardModule[] = ['map', 'news', 'brief', 'trend', 'categories', 'changes']
const moduleTitles = { map: 'map', news: 'latest', brief: 'dailyBrief', trend: 'trends', categories: 'categories', changes: 'changes' } as const

function toggle<T>(items: T[], value: T, checked: boolean) {
  return checked ? [...new Set([...items, value])] : items.filter(item => item !== value)
}

export function Settings({ data }: { data: Dataset }) {
  const { preferences, update, reset, locale, t, text } = useUi()
  return <>
    <PageHeading title={t('settings')} description={t('savedLocal')}
      action={<button type="button" className="button" onClick={reset}>{t('resetSettings')}</button>} />
    <div className="brief-grid">
      <section className="panel">
        <PanelHeading title={t('appearance')} icon={<Palette size={18} />} />
        <div className="settings-body">
          <div className="setting-row"><label htmlFor="theme">{t('appearance')}</label>
            <select className="control" id="theme" value={preferences.theme} onChange={event => update({ theme: event.target.value === 'light' ? 'light' : 'dark' })}>
              <option value="dark">{t('dark')}</option><option value="light">{t('light')}</option>
            </select>
          </div>
          <div className="setting-row"><label htmlFor="language">{t('language')}</label>
            <select className="control" id="language" value={preferences.locale} onChange={event => update({ locale: event.target.value === 'en' ? 'en' : 'cs' })}>
              <option value="cs">Čeština</option><option value="en">English</option>
            </select>
          </div>
        </div>
      </section>
      <section className="panel">
        <PanelHeading title={t('overviewScope')} icon={<Globe2 size={18} />} />
        <div className="settings-body">
          <div className="setting-row"><span>{t('overviewScope')}</span><ScopeSelect value={preferences.scope} onChange={scope => update({ scope })} /></div>
          <div className="setting-row"><span>{t('defaultMap')}</span><ScopeSelect value={preferences.mapScope} label={t('defaultMap')} onChange={mapScope => update({ mapScope })} /></div>
          <div className="setting-row"><span>{t('region')} / {t('district')}</span><div className="setting-area">
            <AreaSelects regions={data.regions} region={preferences.region} district={preferences.district}
              onRegion={region => update({ region, district: '' })} onDistrict={district => update({ district })} />
          </div></div>
        </div>
      </section>
      <section className="panel">
        <PanelHeading title={t('dashboardModules')} icon={<LayoutGrid size={18} />} />
        <div className="settings-body checkbox-list">
          {moduleIds.map(module => <label key={module}><input type="checkbox" checked={preferences.modules.includes(module)}
            onChange={event => update({ modules: toggle(preferences.modules, module, event.target.checked) })} />{t(moduleTitles[module])}</label>)}
        </div>
      </section>
      <section className="panel">
        <PanelHeading title={text('Výchozí filtry', 'Default filters')} icon={<Settings2 size={18} />} />
        <div className="settings-body">
          <div className="setting-row"><span>{t('minimumSeverity')}</span><SeveritySelect minimum value={preferences.severity}
            onChange={severity => update({ severity: severity || 'UNKNOWN' })} /></div>
          <div className="setting-row"><span>{t('period')}</span><PeriodSelect all={false} value={preferences.period}
            onChange={period => update({ period: period as Preferences['period'] })} /></div>
        </div>
      </section>
      <section className="panel">
        <PanelHeading title={t('favoriteCategories')} icon={<Star size={18} />} />
        <div className="checkbox-list settings-body">
          {data.categories.map(category => <label key={category.id}><input type="checkbox" checked={preferences.categories.includes(category.id)}
            onChange={event => update({ categories: toggle(preferences.categories, category.id, event.target.checked) })} />{category.name[locale]}</label>)}
        </div>
      </section>
      <section className="panel">
        <PanelHeading title={t('preferredSources')} icon={<Database size={18} />} />
        <div className="checkbox-list settings-body">
          {data.sources.map(source => <label key={source.id}><input type="checkbox" checked={preferences.sources.includes(source.id)}
            onChange={event => update({ sources: toggle(preferences.sources, source.id, event.target.checked) })} />{source.short_name}</label>)}
        </div>
      </section>
    </div>
  </>
}
