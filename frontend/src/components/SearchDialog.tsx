import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useUi } from './context'
import { Modal } from './Dialog'
import { NewsRows } from './EventRows'
import { routeLink } from '../hooks/useRoute'
import { useSearch } from '../modules/archive/useSearch'
import type { Dataset } from '../types/data'

export default function SearchDialog({ data, onClose }: { data?: Dataset; onClose: () => void }) {
  const { t, preferences } = useUi()
  const [query, setQuery] = useState('')
  const events = useMemo(() => data?.events.filter(event => !preferences.hiddenCategories.includes(event.category)) ?? [],
    [data, preferences.hiddenCategories])
  const matches = useSearch(events, query, data?.sources, 7)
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
