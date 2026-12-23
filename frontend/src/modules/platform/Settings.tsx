import { useState } from 'react'
import { Modal } from '../../components/Dialog'
import { clearSavedPins, readSavedPins } from '../map/savedPins'
import { useMediaReview } from '../media/useMediaReview'
import { Database, Globe2, LayoutGrid, Palette, Settings2, Star } from 'lucide-react'
import { useUi } from '../../components/context'
import { PageHeading, PanelHeading, PeriodSelect, ScopeSelect, SeveritySelect } from '../../components/Ui'
import { AreaSelects } from '../archive/AreaSelects'
import type { DashboardModule, Dataset, Preferences } from '../../types/data'

const moduleIds: DashboardModule[] = ['map', 'news', 'brief', 'trend', 'categories', 'changes']
const moduleTitles = { map: 'map', news: 'latest', brief: 'dailyBrief', trend: 'trends', categories: 'categories', changes: 'changes' } as const

function toggle<T>(items: T[], value: T, checked: boolean) {
  return checked ? [...new Set([...items, value])] : items.filter(item => item !== value)
}

function LocalData() {
  const { text } = useUi()
  const [pins, setPins] = useState(() => readSavedPins().length)
  const { count, clearReview, temporary } = useMediaReview()
  const [confirm, setConfirm] = useState<'places' | 'review'>()
  const [failed, setFailed] = useState(false)
  const places = text('Smazat uložená místa', 'Delete saved places')
  const history = text('Smazat označení přečtených zpráv', 'Clear read marks')
  const remove = () => {
    const ok = confirm === 'places' ? clearSavedPins() : clearReview()
    if (confirm === 'places' && ok) setPins(0)
    setFailed(!ok)
    setConfirm(undefined)
  }
  return <section className="panel">
    <PanelHeading title={text('Data v prohlížeči', 'Browser data')} icon={<Database size={18} />} />
    <div className="settings-body">
      <div className="setting-row"><span>{text('Moje místa', 'My places')} · {pins}</span>
        {pins > 0 && <button className="text-link" type="button" onClick={() => setConfirm('places')}>{places}</button>}</div>
      <div className="setting-row"><span>{text('Označeno jako přečtené', 'Marked as read')} · {count}</span>
        {count > 0 && <button className="text-link" type="button" onClick={() => setConfirm('review')}>{history}</button>}</div>
      <p className="muted">{text('Obnovení výchozího nastavení zachová místa a přečtené zprávy.',
        'Restoring defaults keeps your saved places and read marks.')}</p>
      {temporary && <p role="status">{text('Označení se ukládají jen v tomto okně.', 'Read marks are kept only in this tab.')}</p>}
      {failed && <p role="alert">{text('Změnu se nepodařilo uložit.', 'Could not save this change.')}</p>}
    </div>
    {confirm && <Modal title={confirm === 'places' ? places : history} onClose={() => setConfirm(undefined)}>
      <div className="settings-body">
        <p>{confirm === 'places' ? text('Smazat všechna místa z obou map v tomto prohlížeči?', 'Delete all places from both maps in this browser?')
          : text('Označit všechny zprávy v tomto prohlížeči jako nepřečtené?', 'Mark all reports in this browser as unread?')}</p>
        <div className="setting-row">
          <button type="button" className="text-link" onClick={() => setConfirm(undefined)}>{text('Zrušit', 'Cancel')}</button>
          <button type="button" className="button" onClick={remove}>{text('Smazat', 'Delete')}</button>
        </div>
      </div>
    </Modal>}
  </section>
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
      <LocalData />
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
