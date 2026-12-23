import { ArrowDown, ArrowUp, BookOpen, CheckCheck, Newspaper, Radio } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useUi } from '../../components/context'
import { EventTime, LinkAction, PageHeading, PanelHeading, SourceLink } from '../../components/Ui'
import { scopeLabels } from '../../config/navigation'
import { routeLink } from '../../hooks/useRoute'
import { countryName } from '../../services/data'
import { sourceAvailability } from '../../services/sourceHealth'
import type { Dataset } from '../../types/data'
import { covers, mediaArea, mediaFor, MediaRows } from './MediaRows'
import { useMediaReview } from './useMediaReview'
import './mediaFilters.css'

const scopes = ['CZ', 'DE', 'EU'] as const
const quickTopics = [
  ['violent-crime', '', 'Násilí', 'Violence'],
  ['nuclear-safety', 'nuclear', 'Jádro a radiace', 'Nuclear'],
  ['internal-security', 'unrest', 'Nepokoje', 'Unrest'],
] as const
const crimeTypes = [
  ['knife-attack', 'Nůž a bodná zranění', 'Knives and stab wounds'],
  ['firearm-attack', 'Střelba a střelné zbraně', 'Gunfire and firearms'],
  ['terrorism', 'Terorismus', 'Terrorism'],
  ['other-violent-crime', 'Násilí a přepadení', 'Violence and robbery'],
] as const

export default function MediaMonitor({ data, params }: { data: Dataset; params: URLSearchParams }) {
  const { preferences, t, text, locale, now } = useUi()
  const { isReviewed, markReviewed, temporary } = useMediaReview()
  const [query, setQuery] = useState(params)
  const [limit, setLimit] = useState(20)
  const controls = useRef<HTMLElement>(null)
  const directory = useRef<HTMLElement>(null)
  useEffect(() => { setQuery(params); setLimit(20) }, [params])

  // Keep the main filters available even on days when no headlines match.
  const topics = new Map(data.media?.flatMap(item => item.topics.map(tag => [tag.id, tag.category] as const)))
  topics.set('cyber', 'cyber-security')
  for (const [id] of crimeTypes) topics.set(id, 'violent-crime')
  for (const [id, topic] of quickTopics) if (topic) topics.set(topic, id)
  const categories = new Set(topics.values())
  const countries = new Set(['CZ', 'DE', 'PL', 'SK', 'AT', 'UA', 'RU', ...data.media?.flatMap(item => item.countries) ?? []])
  const requestedCountry = query.get('country')?.toUpperCase() ?? ''
  const country = countries.has(requestedCountry) ? requestedCountry : ''
  const area = scopes.find(code => code === query.get('scope')) ?? (country ? 'EU' : mediaArea(preferences.scope))
  const requestedTopic = query.get('topic') ?? ''
  const requestedCategory = query.get('category') ?? ''
  if (data.categories.some(c => c.id === requestedCategory)) categories.add(requestedCategory)
  const category = categories.has(requestedCategory) ? requestedCategory : topics.get(requestedTopic) ?? ''
  const topic = topics.get(requestedTopic) === category ? requestedTopic : ''
  const days = [1, 7, 30].find(d => String(d) === query.get('period')) ?? 7
  const useHidden = query.get('hidden') === '1'
  const unreadOnly = query.get('reviewed') === '0'
  const hidden = useHidden ? [] : preferences.hiddenCategories.filter(id => id !== category)
  const candidates = mediaFor(data, area, hidden, now, days)
  const outlets = new Set(data.media?.filter(item => item.countries.includes(area)).map(item => item.source_id))
  const feeds = data.sources.filter(s => s.method === 'media-rss' && s.connector === 'enabled' &&
    (covers(s, area) || outlets.has(s.id)))
  const publisher = feeds.find(s => s.id === query.get('publisher'))?.id ?? ''
  const favorites = new Set(preferences.sources)
  const origins = favorites.size ? ['primary', 'secondary', 'favorites'] : ['primary', 'secondary']
  const origin = publisher ? '' : origins.find(key => key === query.get('origin')) ?? ''
  const mySources = origin === 'favorites'
  const monitored = mySources ? feeds.filter(s => favorites.has(s.id)) : feeds
  const links = data.sources.filter(s => s.type === 'secondary' && s.connector !== 'enabled' && covers(s, area) &&
    (!mySources || favorites.has(s.id))).sort((a, b) => a.short_name.localeCompare(b.short_name, locale))
  const stale = (source: typeof feeds[number]) => sourceAvailability(source, data.status.stale_after_minutes, now) !== 'healthy'
  const issues = monitored.filter(stale)
  const rows = candidates.filter(({ item, source }) =>
    (!publisher || publisher === source.id) && (mySources ? favorites.has(source.id) : !origin || origin === source.type) &&
    (!country || item.countries.includes(country)) && (!unreadOnly || !isReviewed(item)) &&
    item.topics.some(tag => (!category || category === tag.category) && (!topic || topic === tag.id)))

  const visible = rows.slice(0, limit)
  const unread = visible.filter(({ item }) => !isReviewed(item))

  // Replacing only the fragment keeps keyboard focus, scroll and the previous page in history.
  function change(patch: Record<string, string>, reset = false) {
    const current = {
      scope: area, category, topic, origin, period: String(days), publisher, country,
      hidden: useHidden ? '1' : '', reviewed: unreadOnly ? '0' : '',
    }
    const next = new URLSearchParams()
    for (const [key, value] of Object.entries(reset ? { scope: area } : { ...current, ...patch })) {
      if (value) next.set(key, value)
    }
    window.history.replaceState(window.history.state, '', routeLink('media', Object.fromEntries(next)))
    setQuery(next)
    setLimit(20)
  }
  function jumpTo(section: HTMLElement | null) {
    section?.focus({ preventScroll: true })
    section?.scrollIntoView({ block: 'start' })
  }

  return <div className="media-page">
    <PageHeading title={t('media')} description={text(
      'Automatický výběr bezpečnostních témat z titulků. Každý odkaz vede k původní zprávě.',
      'Automatic selection of security topics from headlines. Each link opens the original report.',
    )} action={<LinkAction href={routeLink('sources', { filter: 'media' })}>{t('sourceStatus')}</LinkAction>} />
    <section ref={controls} tabIndex={-1} className="panel media-controls" aria-label={text('Filtry médií', 'Media filters')}>
      <div className="media-line">
        <div className="segmented" role="group" aria-label={t('overviewScope')}>
          {scopes.map(code => <button key={code} type="button" aria-pressed={area === code}
            onClick={() => change({ scope: code, publisher: '', country: '' })}>{t(scopeLabels[code])}</button>)}
        </div>
        <div className="media-shortcuts" role="group" aria-label={text('Rychlý výběr tématu', 'Quick topic selection')}>
          {quickTopics.map(([id, tag, cs, en]) => {
            const active = category === id
            return <button type="button" key={id} aria-pressed={active}
              onClick={() => change({ category: active ? '' : id, topic: active ? '' : tag })}>{text(cs, en)}</button>
          })}
        </div>
        <button type="button" className="text-link" onClick={() => change({}, true)}>{t('clear')}</button>
      </div>
      <div className="filter-controls">
        <select className="control" aria-label={t('category')} value={category}
          onChange={event => change({ category: event.target.value, topic: '' })}>
          <option value="">{t('anyCategory')}</option>
          {data.categories.filter(c => categories.has(c.id) && !hidden.includes(c.id)).map(c =>
            <option key={c.id} value={c.id}>{c.name[locale]}</option>)}
        </select>
        {category === 'violent-crime' && <select className="control" aria-label={text('Typ incidentu', 'Incident type')}
          value={topic} onChange={event => change({ topic: event.target.value })}>
          <option value="">{text('Všechna témata', 'All topics')}</option>
          {crimeTypes.map(([id, cs, en]) => <option key={id} value={id}>{text(cs, en)}</option>)}
        </select>}
        <select className="control" aria-label={text('Země zmíněná v titulku', 'Country mentioned in headline')}
          value={country} onChange={event => change({ country: event.target.value })}>
          <option value="">{text('Země v titulku', 'Country in headline')}</option>
          {[...countries].map(code => ({ code, name: countryName(code, locale) ?? code }))
            .sort((a, b) => a.name.localeCompare(b.name, locale)).map(({ code, name }) =>
              <option key={code} value={code}>{name}</option>)}
        </select>
        <select className="control" aria-label={text('Zdroj zprávy', 'Publisher')} value={publisher || origin} onChange={event => {
          const value = event.target.value
          const group = origins.includes(value)
          change({ publisher: group ? '' : value, origin: group ? value : '' })
        }}>
          <option value="">{t('anySource')}</option>
          {favorites.size > 0 && <option value="favorites">{text('Moje zdroje', 'My sources')}</option>}
          <option value="secondary">{text('Jen média', 'Media only')}</option>
          <option value="primary">{text('Jen instituce', 'Institutions only')}</option>
          {feeds.map(source => <option key={source.id} value={source.id}>{source.short_name}</option>)}
        </select>
        <select className="control" aria-label={t('period')} value={days}
          onChange={event => change({ period: event.target.value })}>
          <option value={1}>24 h</option><option value={7}>{text('7 dní', '7 days')}</option><option value={30}>{text('30 dní', '30 days')}</option>
        </select>
      </div>
      <div className="media-options">
        <label><input type="checkbox" checked={unreadOnly} onChange={e => change({ reviewed: e.target.checked ? '0' : '' })} />
          {text('Jen nepřečtené', 'Unread only')}</label>
        {area !== 'EU' && <label><input type="checkbox" checked={country === area} onChange={e => change({ country: e.target.checked ? area : '' })} />
          {text('Jen se zmínkou o vybrané oblasti', 'Require a mention of the selected area')}</label>}
        {preferences.hiddenCategories.length > 0 && <label><input type="checkbox" checked={useHidden}
          onChange={e => {
            const clearCategory = !e.target.checked && preferences.hiddenCategories.includes(category)
            change({ hidden: e.target.checked ? '1' : '', ...(clearCategory ? { category: '', topic: '' } : {}) })
          }} />
          {text('Zahrnout skryté kategorie', 'Include hidden categories')}</label>}
        {links.length > 0 && <button type="button" className="text-link media-jump" onClick={() => jumpTo(directory.current)}>
          {text('Přímé odkazy', 'Direct links')} · {links.length}<ArrowDown size={14} aria-hidden="true" />
        </button>}
      </div>
      {!useHidden && preferences.hiddenCategories.includes(category) && <p className="media-temporary" role="status">
        {text('Skrytá kategorie je zapnutá pouze pro tento výběr.', 'This hidden category is enabled for this selection only.')}</p>}
      <p>{area === 'EU' ? text('Evropa zahrnuje i české a německé kanály.', 'Europe includes Czech and German feeds.')
        : text('Výběr zahrnuje místní zdroje i zmínky o zemi v dalších médiích.',
          'The selection includes local feeds and mentions in other media.')}
        {' '}{text('Zmínka v titulku neurčuje místo události.', 'A headline mention does not establish a location.')}</p>
    </section>
    {issues.length > 0 && <div role="status" className="media-warning">
      <strong>{text('Neaktuální nebo nedostupné kanály', 'Stale or unavailable feeds')}</strong>
      {issues.map(s => <SourceLink key={s.id} href={s.homepage}>{s.short_name}</SourceLink>)}
    </div>}
    <div className="media-layout">
      <section className="panel">
        <PanelHeading title={text('Zprávy k ověření', 'Reports to review')} icon={<Newspaper size={18} />}
          action={<span className="media-count" role="status">{rows.length}</span>} />
        <p className="media-explainer">{text('Jde o nalezená témata. Více článků může popisovat jedinou událost. Do statistik incidentů se nezapočítávají.',
          'These are topic matches. Several articles may cover one event. They are excluded from incident totals.')}</p>
        {temporary && <p role="status" className="media-explainer">{text('Označení se ukládají jen v tomto okně.', 'Read marks are kept only in this tab.')}</p>}
        {unread.length > 0 && <button className="text-link media-mark-visible" type="button"
          onClick={() => markReviewed(unread.map(({ item }) => item))}>
          <CheckCheck size={16} aria-hidden="true" />{text('Označit zobrazené jako přečtené', 'Mark visible as read')} · {unread.length}
        </button>}
        {rows.length ? <MediaRows rows={visible} data={data} /> : <p className="media-explainer">
          {unreadOnly ? text('Ve výběru nejsou žádné nepřečtené zprávy.', 'No unread reports in this selection.') : text('Žádná shoda v tomto výběru. Zkuste jiné období nebo přímé odkazy na zdroje.',
            'No matches for this selection. Try a different period or open a source directly.')}</p>}
        {rows.length > limit && <div className="panel-footer-link"><button type="button" className="button"
          onClick={() => setLimit(n => n + 20)}>{t('showMore')}</button></div>}
      </section>
      <div className="media-directory">
        <section className="panel">
          <PanelHeading title={text('Automatický sběr', 'Automated collection')} icon={<Radio size={18} />}
            action={<span className="media-count">{monitored.length - issues.length} / {monitored.length}</span>} />
          {monitored.length === 0 && <p className="media-explainer">{text('V tomto výběru nejsou žádné automatické kanály.', 'No automated feeds in this selection.')}</p>}
          <ul>{monitored.map(s => <li key={s.id}>
            <SourceLink href={s.homepage}>{s.short_name}</SourceLink>
            <a className={stale(s) ? 'media-stale' : 'media-current'} href={routeLink('sources', { q: s.id })}>
              {stale(s) ? text('Prověřit', 'Review') : t('available')}</a>
            <div>{text('Poslední načtení', 'Last read')} · <EventTime value={s.last_success_at} /></div>
          </li>)}</ul>
        </section>
        {links.length > 0 && <section className="panel media-manual" tabIndex={-1} ref={directory}>
          <PanelHeading title={text('Přímé odkazy na média', 'Direct media links')} icon={<BookOpen size={18} />}
            action={<button type="button" className="text-link media-jump" onClick={() => jumpTo(controls.current)}>
              {text('K filtrům', 'Back to filters')}<ArrowUp size={14} aria-hidden="true" />
            </button>} />
          <p className="media-explainer">{text('Tyto weby se automaticky nenačítají.', 'These websites are for manual review.')}</p>
          <div className="media-links">{links.map(source =>
            <SourceLink key={source.id} href={source.homepage}>{source.short_name}</SourceLink>)}</div>
        </section>}
      </div>
    </div>
  </div>
}
