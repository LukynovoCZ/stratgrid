import { ArrowUpRight, Newspaper, ShieldAlert, Radiation, UsersRound, Crosshair, Activity } from 'lucide-react'
import { useState } from 'react'
import { useUi } from '../../components/context'
import { LinkAction, PanelHeading } from '../../components/Ui'
import { NewsRows } from '../../components/EventRows'
import { scopeLabels } from '../../config/navigation'
import { routeLink } from '../../hooks/useRoute'
import { hour, millis } from '../../services/data'
import { sourceAvailability } from '../../services/sourceHealth'
import type { Dataset, EventRecord, Scope } from '../../types/data'
import { covers, mediaFor, MediaRows, type MediaArea } from '../media/MediaRows'

const areas = ['CZ', 'DE', 'EU'] as const
const interests = [
  { id: 'knife-attack', category: 'violent-crime', cs: 'Nože a bodná zranění', en: 'Knife incidents', icon: ShieldAlert },
  { id: 'firearm-attack', category: 'violent-crime', cs: 'Střelba a zbraně', en: 'Gunfire and firearms', icon: Crosshair },
  { id: 'unrest', category: 'internal-security', cs: 'Nepokoje a protesty', en: 'Unrest and protests', icon: UsersRound },
  { id: 'nuclear', category: 'nuclear-safety', cs: 'Jádro a radiace', en: 'Nuclear and radiation', icon: Radiation },
  { id: 'cyber', category: 'cyber-security', cs: 'Kybernetické hrozby', en: 'Cyber threats', icon: Activity },
]

export function MediaCoverage({ data }: { data: Dataset }) {
  const { preferences, now, t, text } = useUi()
  const [period, setPeriod] = useState(1)
  const hidden = preferences.hiddenCategories
  const topics = interests.filter(topic => !hidden.includes(topic.category))
  const columns = areas.map(scope => {
    const rows = mediaFor(data, scope, hidden, now, period)
    const sources = data.sources.filter(s => s.connector === 'enabled' && s.method === 'media-rss' && covers(s, scope))
    const healthy = sources.filter(s => sourceAvailability(s, data.status.stale_after_minutes, now) === 'healthy').length
    return { scope, rows, healthy, sources: sources.length }
  })
  if (!columns.some(col => col.sources)) return null
  return <section className="panel page-section media-coverage">
    <PanelHeading title={text('Média napříč Evropou', 'European media coverage')} icon={<Newspaper size={18} />}
      action={<div className="segmented mini-segmented" role="group" aria-label={text('Období pro média', 'Media period')}>
        {[1, 7, 30].map(days => <button key={days} type="button" aria-pressed={days === period}
          onClick={() => setPeriod(days)}>{days === 1 ? '24 h' : days + ' d'}</button>)}
      </div>} />
    <table>
      <caption className="sr-only">{text('Počet zpráv podle témat a oblasti monitoringu', 'Reports by topic and monitoring area')}</caption>
      <thead><tr>
        <th scope="col">{text('Téma v titulku', 'Headline topic')}</th>
        {areas.map(code => <th scope="col" key={code}>{code === 'CZ' ? text('Česko', 'Czechia') : t(scopeLabels[code])}</th>)}
      </tr></thead>
      <tbody>{[...topics, { id: '', category: '', cs: 'Všechna viditelná témata', en: 'All visible topics', icon: Newspaper }]
        .map(({ id, category, cs, en, icon: Icon }) => <tr key={id}>
          <th scope="row"><span><Icon size={15} aria-hidden="true" />{text(cs, en)}</span></th>
          {columns.map(({ scope, rows, healthy }) => {
            const count = id ? rows.filter(({ item }) => item.topics.some(tag => tag.id === id)).length : rows.length
            const query = { scope, period: String(period), ...(id ? { category, topic: id } : {}) }
            const value = !count && !healthy ? '—' : count
            return <td key={scope}>
              <a className={count ? 'has-reports' : ''} href={routeLink('media', query)}
                aria-label={[text(cs, en), t(scopeLabels[scope]), value].join(' · ')}>
                {value}<ArrowUpRight size={12} aria-hidden="true" />
              </a>
            </td>
          })}
        </tr>)}</tbody>
      <tfoot><tr>
        <th scope="row"><a href={routeLink('sources', { filter: 'media' })}>{text('Dostupné kanály', 'Available feeds')}</a></th>
        {columns.map(({ scope, healthy, sources }) => <td key={scope} className={healthy < sources ? 'partial' : ''}>{healthy}/{sources}</td>)}
      </tr></tfoot>
    </table>
    <p>{text('Čísla otevírají články k ověření. Oblast zahrnuje místní zdroje i zmínky v titulcích. Jeden článek se může započítat vícekrát. Evropa zahrnuje i Česko a Německo.',
      'Select a count to review the articles. Areas include local sources and headline mentions. A report may appear in multiple counts. Europe includes Czechia and Germany.')}</p>
  </section>
}

export function LatestPanel({ data, events, scope, media, days }: {
  data: Dataset; events: EventRecord[]; scope: Scope; media: ReturnType<typeof mediaFor>; days: number;
}) {
  const { text, t, now } = useUi()
  const [choice, setChoice] = useState<'articles' | 'events'>()
  const supported = scope !== 'WORLD' && scope !== 'SK' && data.sources.some(s => s.method === 'media-rss')
  const latestEvent = millis(events[0]?.published_at ?? null) || 0
  const newerMedia = media.length > 0 && millis(media[0].item.published_at) > latestEvent && latestEvent < now - 24 * hour
  const articles = supported && (choice ? choice === 'articles' : newerMedia)
  return <section className={'panel latest-panel' + (supported ? ' media-preview' : '')}>
    <PanelHeading title={t('latest')} icon={<Newspaper size={18} />} />
    {supported && <div className="feed-toggle" role="group" aria-label={text('Typ zpráv', 'Report type')}>
      <button type="button" aria-pressed={!articles} onClick={() => setChoice('events')}>{text('Události', 'Events')}</button>
      <button type="button" aria-pressed={articles} onClick={() => setChoice('articles')}>{text('Média', 'Media')} · {media.length}</button>
    </div>}
    {articles ? <>
      <p className="media-explainer">{media.length
        ? text('Témata v titulcích k ověření u zdroje.', 'Check headline matches at the source.')
        : text('Bez shody. Zkontrolujte i přímé odkazy.', 'No matches. Check direct links as well.')}</p>
      <MediaRows rows={media.slice(0, 3)} data={data} />
    </> : <NewsRows events={events} data={data} />}
    <div className="panel-footer-link">
      {!articles && <LinkAction href={routeLink('news', { scope, period: '0', favorites: '1' })}>{t('allNews')}</LinkAction>}
      {supported && <LinkAction href={routeLink('media', { scope: scope as MediaArea, period: String(days) })}>{t('media')}</LinkAction>}
    </div>
  </section>
}
