import Fuse from 'fuse.js'
import { useDeferredValue, useMemo } from 'react'
import type { DataSource, EventRecord } from '../../types/data'

export function useSearch(events: EventRecord[], query: string, sources?: DataSource[], limit?: number) {
  const term = useDeferredValue(query.trim())
  const active = term.length > 0
  // The unfiltered archive and the empty search dialog need no full-text index.
  const index = useMemo(() => {
    if (!active) return
    const names = new Map(sources?.map(source => [source.id, [source.short_name, source.name]]))
    return new Fuse(events, {
      keys: ['title', 'summary', 'tags', 'sources.title', 'sources.source_id', {
        name: 'publisher', getFn: event => event.sources.flatMap(article => names.get(article.source_id) ?? []),
      }],
      threshold: 0.31, ignoreDiacritics: true, ignoreLocation: true, minMatchCharLength: 2,
    })
  }, [events, sources, active])
  return useMemo(() => {
    if (!index) return limit === undefined ? events : []
    return index.search(term, { limit }).map(hit => hit.item)
  }, [index, term, events, limit])
}
