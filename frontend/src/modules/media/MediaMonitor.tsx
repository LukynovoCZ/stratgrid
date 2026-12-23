import { BookOpen, Newspaper, Radio } from 'lucide-react'
import { useState } from 'react'
import { useUi } from '../../components/context'
import { EventTime, LinkAction, PageHeading, PanelHeading, SourceLink } from '../../components/Ui'
import { scopeLabels } from '../../config/navigation'
import { routeLink } from '../../hooks/useRoute'
import { sourceAvailability } from '../../services/sourceHealth'
import type { Dataset } from '../../types/data'
import { covers, mediaArea, mediaFor, MediaRows } from './MediaRows'

export default function MediaMonitor({ data, params }: { data: Dataset; params: URLSearchParams }) {
  const { preferences, t, text, locale, now } = useUi()
  const [area, setArea] = useState(mediaArea(params.get('scope') || preferences.scope))
  const [category, setCategory] = useState(params.get('category') ?? '')
  const [topic, setTopic] = useState(params.get('topic') ?? '')
  const [publisher, setPublisher] = useState('')
  const [origin, setOrigin] = useState(params.get('origin') ?? '')
  const [days, setDays] = useState([1, 7, 30].find(d => d === Number(params.get('period'))) ?? 7)
  const [limit, setLimit] = useState(20)
  const [onlyMentions, setOnlyMentions] = useState(false)
  const [useHidden, setUseHidden] = useState(preferences.hiddenCategories.includes(category))
  const hidden = useHidden ? [] : preferences.hiddenCategories
  const candidates = mediaFor(data, area, hidden, now, days)
  const outlets = new Set(data.media?.filter(item => item.countries.includes(area)).map(item => item.source_id))
  const categories = new Set(data.media?.flatMap(item => item.topics.map(tag => tag.category)))
  categories.add('violent-crime')
  const feeds = data.sources.filter(s => s.method === 'media-rss' && s.connector === 'enabled' &&
    (covers(s, area) || outlets.has(s.id)))
  const links = data.sources.filter(s => s.type === 'secondary' && s.connector !== 'enabled' && covers(s, area))
    .sort((a, b) => a.short_name.localeCompare(b.short_name, locale))
  const stale = (source: typeof feeds[number]) => sourceAvailability(source, data.status.stale_after_minutes, now) !== 'healthy'
  const issues = feeds.filter(stale)
  const selected = feeds.find(s => s.id === publisher)?.id
  const rows = candidates.filter(({ item, source }) =>
    (!selected || selected === source.id) && (!origin || origin === source.type) &&
    (!onlyMentions || area === 'EU' || item.countries.includes(area)) &&
    item.topics.some(tag => (!category || category === tag.category) && (!topic || topic === tag.id)))
  function reset() {
    setCategory(''); setTopic(''); setPublisher(''); setDays(7); setLimit(20)
    setOnlyMentions(false); setUseHidden(false); setOrigin('')
  }
  return <div className="media-page">
    <PageHeading title={t('media')} description={text(
      'Automatický výběr bezpečnostních témat z titulků. Každý odkaz vede k původní zprávě.',
      'Automatic selection of security topics from headlines. Each link opens the original report.',
    )} action={<LinkAction href={routeLink('sources', { filter: 'media' })}>{t('sourceStatus')}</LinkAction>} />
    <section className="panel media-controls" aria-label={text('Filtry médií', 'Media filters')} onChange={() => setLimit(20)}>
      <div className="media-line">
        <div className="segmented" role="group" aria-label={t('overviewScope')}>
          {(['CZ', 'DE', 'EU'] as const).map(code => <button key={code} type="button" aria-pressed={area === code}
            onClick={() => { setArea(code); setPublisher(''); setOnlyMentions(false); setLimit(20) }}>{t(scopeLabels[code])}</button>)}
        </div>
        <button type="button" className="text-link" onClick={reset}>{t('clear')}</button>
      </div>
      <div className="filter-controls">
        <select className="control" aria-label={t('category')} value={category} onChange={event => {
          setCategory(event.target.value); setTopic('')
        }}>
          <option value="">{t('anyCategory')}</option>
          {data.categories.filter(c => c.id === category || (categories.has(c.id) && !hidden.includes(c.id))).map(c =>
            <option key={c.id} value={c.id}>{c.name[locale]}</option>)}
        </select>
        {category === 'violent-crime' && <select className="control" aria-label={text('Typ incidentu', 'Incident type')}
          value={topic} onChange={event => setTopic(event.target.value)}>
          <option value="">{text('Všechna témata', 'All topics')}</option>
          <option value="knife-attack">{text('Nůž a bodná zranění', 'Knives and stab wounds')}</option>
          <option value="firearm-attack">{text('Střelba a střelné zbraně', 'Gunfire and firearms')}</option>
          <option value="terrorism">{text('Terorismus', 'Terrorism')}</option>
          <option value="other-violent-crime">{text('Násilí a přepadení', 'Violence and robbery')}</option>
        </select>}
        <select className="control" aria-label={text('Zdroj zprávy', 'Publisher')} value={selected || origin} onChange={event => {
          const value = event.target.value
          const group = value === 'primary' || value === 'secondary'
          setPublisher(group ? '' : value); setOrigin(group ? value : '')
        }}>
          <option value="">{t('anySource')}</option>
          <option value="secondary">{text('Jen média', 'Media only')}</option>
          <option value="primary">{text('Jen instituce', 'Institutions only')}</option>
          {feeds.map(source => <option key={source.id} value={source.id}>{source.short_name}</option>)}
        </select>
        <select className="control" aria-label={t('period')} value={days}
          onChange={event => setDays(Number(event.target.value))}>
          <option value={1}>24 h</option><option value={7}>{text('7 dní', '7 days')}</option><option value={30}>{text('30 dní', '30 days')}</option>
        </select>
      </div>
      <div className="media-options">
        {area !== 'EU' && <label><input type="checkbox" checked={onlyMentions} onChange={e => setOnlyMentions(e.target.checked)} />
          {text('Jen se zmínkou o zemi, regionu nebo městě', 'Require a country, region or city mention')}</label>}
        {preferences.hiddenCategories.length > 0 && <label><input type="checkbox" checked={useHidden} onChange={e => setUseHidden(e.target.checked)} />
          {text('Zahrnout skryté kategorie', 'Include hidden categories')}</label>}
      </div>
      <p>{area === 'EU' ? text('Evropa zahrnuje i české a německé kanály.', 'Europe includes Czech and German feeds.')
        : text('Výběr zahrnuje místní zdroje i zmínky o zemi v dalších médiích. Místo události může být jiné.',
          'The selection includes local feeds and mentions in other media. Incidents may have occurred elsewhere.')}</p>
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
        {rows.length ? <MediaRows rows={rows.slice(0, limit)} data={data} /> : <p className="media-explainer">
          {text('Žádná shoda v tomto výběru. Zkuste jiné období nebo přímé odkazy na zdroje.',
            'No matches for this selection. Try a different period or open a source directly.')}</p>}
        {rows.length > limit && <div className="panel-footer-link"><button type="button" className="button"
          onClick={() => setLimit(n => n + 20)}>{t('showMore')}</button></div>}
      </section>
      <div className="media-directory">
        <section className="panel">
          <PanelHeading title={text('Automatický sběr', 'Automated collection')} icon={<Radio size={18} />}
            action={<span className="media-count">{feeds.length - issues.length} / {feeds.length}</span>} />
          <ul>{feeds.map(s => <li key={s.id}>
            <SourceLink href={s.homepage}>{s.short_name}</SourceLink>
            <a className={stale(s) ? 'media-stale' : 'media-current'} href={routeLink('sources', { q: s.id })}>
              {stale(s) ? text('Prověřit', 'Review') : t('available')}</a>
            <div>{text('Poslední načtení', 'Last read')} · <EventTime value={s.last_success_at} /></div>
          </li>)}</ul>
        </section>
        <section className="panel">
          <PanelHeading title={text('Přímé odkazy na média', 'Direct media links')} icon={<BookOpen size={18} />} />
          <p className="media-explainer">{text('Tyto weby se automaticky nenačítají.', 'These websites are for manual review.')}</p>
          <div className="media-links">{links.map(source =>
            <SourceLink key={source.id} href={source.homepage}>{source.short_name}</SourceLink>)}</div>
        </section>
      </div>
    </div>
  </div>
}
