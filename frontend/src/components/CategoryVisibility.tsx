import { ListFilter } from 'lucide-react'
import { useUi } from './context'
import { CategoryIcon } from './Ui'
import { routeLink } from '../hooks/useRoute'
import type { Category, Scope } from '../types/data'

export function CategoryVisibility({ categories, counts, scope, expanded }: {
  categories: Category[]; counts?: ReadonlyMap<string, number>; scope?: Scope; expanded?: boolean;
}) {
  const { preferences, update, locale, t, text } = useUi()
  const hidden = new Set(preferences.hiddenCategories)
  const hiddenCount = categories.filter(category => hidden.has(category.id)).length
  const list = <>
    {hiddenCount > 0 && <div className="category-visibility-reset">
      <button type="button" className="text-link" onClick={() => update({ hiddenCategories: [] })}>
        {text('Zapnout všechny kategorie', 'Enable all categories')}
      </button>
    </div>}
    <div className="category-visibility-grid">{categories.map(category => {
      const visible = !hidden.has(category.id)
      const name = category.name[locale]
      const count = counts?.get(category.id) ?? 0
      return <div key={category.id} className={'category-visibility-row' + (visible ? '' : ' category-visibility-off')}>
        <label>
          <input type="checkbox" checked={visible} onChange={event => {
            if (event.target.checked) hidden.delete(category.id)
            else hidden.add(category.id)
            update({ hiddenCategories: [...hidden] })
          }} />
          <CategoryIcon category={category} size={15} /><span>{name}</span>
        </label>
        {counts && scope && visible && <a className="category-visibility-count" href={routeLink('news', { scope, category: category.id, period: '0', favorites: '1' })}
          aria-label={count + ' · ' + t('news') + ' · ' + name}>{count}</a>}
      </div>
    })}</div>
  </>
  return counts || expanded ? list : <details className="category-visibility-menu">
    <summary><ListFilter size={16} aria-hidden="true" />{text('Zobrazené kategorie', 'Visible categories')}
      {hiddenCount > 0 && <span className="pill">{text('Skryto', 'Hidden')} · {hiddenCount}</span>}</summary>
    {list}
  </details>
}
