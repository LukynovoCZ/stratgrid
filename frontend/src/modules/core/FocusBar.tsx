import { CloudSun, Compass, ListFilter, MapPinned, Radiation, Route, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { useUi } from '../../components/context'
import { Modal } from '../../components/Dialog'
import { CategoryVisibility } from '../../components/CategoryVisibility'
import { hiddenFor, profileIds, profiles, switchProfile } from '../../config/profiles'
import type { Dataset } from '../../types/data'

const icons = { personal: Compass, unrest: ShieldAlert, travel: MapPinned, radiation: Radiation }
const quickCategories = [
  { id: 'weather-warnings', icon: CloudSun, cs: 'Počasí', en: 'Weather' },
  { id: 'transport', icon: Route, cs: 'Doprava', en: 'Transport' },
]

export function FocusBar({ data }: { data: Dataset }) {
  const { preferences, update, t, text, locale } = useUi()
  const [open, setOpen] = useState(false)
  const { profile } = preferences
  const hidden = new Set(preferences.hiddenCategories)
  const visible = data.categories.filter(category => !hidden.has(category.id)).length
  const initial = hiddenFor(profile, data.categories)
  const changed = data.categories.some(c => hidden.has(c.id) !== initial.includes(c.id))
  return <div className="focus-bar">
    <div className="focus-modes" role="group" aria-label={text('Režim přehledu', 'Overview mode')}>
      {profileIds.map(id => {
        const Icon = icons[id]
        return <button key={id} type="button" aria-pressed={profile === id}
          onClick={() => update(switchProfile(preferences, id, data.categories))}>
          <Icon size={15} aria-hidden="true" />{profiles[id][locale]}
        </button>
      })}
    </div>
    <div className="quick-filters" role="group" aria-label={t('categories')}>
      {quickCategories.map(({ id, icon: Icon, cs, en }) =>
        <button key={id} type="button" aria-pressed={!hidden.has(id)} onClick={() => {
          if (hidden.has(id)) hidden.delete(id)
          else hidden.add(id)
          update({ hiddenCategories: [...hidden] })
        }}>
          <Icon size={14} aria-hidden="true" />{text(cs, en)}<span className="quick-switch" aria-hidden="true" />
        </button>)}
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <ListFilter size={14} aria-hidden="true" />{t('categories')} <span>{visible}/{data.categories.length}</span>
      </button>
      {open && <Modal title={t('allCategories')} onClose={() => setOpen(false)} wide>
        <div className="focus-hint">
          <strong>{profiles[profile][locale]}</strong>
          <p>{text('Změny se uloží jen pro tento režim. Ostatní režimy si zachovají vlastní výběr kategorií.',
            'Changes apply to this mode only. Each mode keeps its own category selection.')}</p>
          {changed && <button type="button" className="text-link" onClick={() => update({ hiddenCategories: initial })}>
            {text('Obnovit výchozí kategorie režimu', 'Restore default categories for this mode')}</button>}
        </div>
        <CategoryVisibility categories={data.categories} expanded />
        <div className="panel-footer-link"><button type="button" className="button" onClick={() => setOpen(false)}>{t('close')}</button></div>
      </Modal>}
    </div>
  </div>
}
