import { MediaPreview } from '../media/MediaRows'
import { Newspaper, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useUi } from '../../components/context'
import { EventRows } from '../../components/EventRows'
import { Empty, PageHeading, PanelHeading, PeriodSelect, SourceLink } from '../../components/Ui'
import { scopeLabels } from '../../config/navigation'
import { hour, millis, publishedTime, scopeIncludes } from '../../services/data'
import type { Dataset } from '../../types/data'

const areas = ['CZ', 'DE', 'EU'] as const
type MonitorArea = typeof areas[number]
const types = [
  ['knife-attack', 'Útok nožem', 'Knife attack'],
  ['firearm-attack', 'Střelba a útok střelnou zbraní', 'Shooting and firearm attack'],
  ['other-violent-crime', 'Jiné násilné incidenty', 'Other violent incidents'],
] as const

export function CrimeMonitor({ data, params }: { data: Dataset; params: URLSearchParams }) {
  const { t, text, now } = useUi()
  const initialArea = areas.find(area => area === params.get('scope')) ?? 'CZ'
  const [area, setArea] = useState<MonitorArea>(initialArea)
  const [type, setType] = useState('')
  const [origin, setOrigin] = useState('')
  const [period, setPeriod] = useState(30)
  const [limit, setLimit] = useState(20)
  const sourceTypes = new Map(data.sources.map(source => [source.id, source.type]))
  const sources = data.sources.filter(source => source.monitoring_topics?.includes('violent-crime') &&
    (area === 'EU' || source.coverage.includes(area)))
  const matches = data.events.filter(event => event.category === 'violent-crime' && scopeIncludes(area, event.country) &&
    (!type || event.subcategory === type) && (!origin || event.sources.some(article => sourceTypes.get(article.source_id) === origin)) &&
    (!period || (millis(publishedTime(event)) >= now - period * 24 * hour && millis(publishedTime(event)) <= now)))

  return <>
    <PageHeading title={t('violentCrime')} description={text(
      'Vybrané zprávy o násilných incidentech, s odkazy na média a veřejná sdělení institucí.',
      'Selected reports of violent incidents, with links to media and official statements.',
    )} />
    <section className="panel filter-panel crime-filters" aria-label={text('Filtry monitoringu', 'Monitoring filters')}>
      <div className="segmented" role="group" aria-label={t('overviewScope')}>
        {areas.map(code => <button key={code} type="button" aria-pressed={area === code} onClick={() => { setArea(code); setLimit(20) }}>
          {t(scopeLabels[code])}
        </button>)}
      </div>
      <div className="filter-controls" onChange={() => setLimit(20)}>
        <select className="control" aria-label={text('Typ incidentu', 'Incident type')} value={type} onChange={event => setType(event.target.value)}>
          <option value="">{text('Všechny typy incidentů', 'All incident types')}</option>
          {types.map(([id, cs, en]) => <option key={id} value={id}>{text(cs, en)}</option>)}
        </select>
        <select className="control" aria-label={text('Typ zdroje', 'Source type')} value={origin} onChange={event => setOrigin(event.target.value)}>
          <option value="">{t('anySource')}</option>
          <option value="secondary">{text('Média', 'Media')}</option>
          <option value="primary">{text('Policie a instituce', 'Police and institutions')}</option>
        </select>
        <PeriodSelect value={period} onChange={setPeriod} />
      </div>
    </section>
    <section className="panel">
      <PanelHeading title={t('resultCount') + ' · ' + matches.length} icon={<ShieldCheck size={18} />} />
      {matches.length ? <EventRows data={data} events={matches.slice(0, limit)} /> :
        <Empty>{text('Pro zvolené filtry nemáme zdrojově doložený záznam.', 'No sourced reports match the selected filters.')}</Empty>}
      {matches.length > limit && <div className="panel-footer-link">
        <button type="button" className="button" onClick={() => setLimit(value => value + 20)}>{t('showMore')}</button>
      </div>}
      <p className="crime-note">{text('Počet zpráv odráží výběr a pokrytí sledovaných zdrojů.',
        'Report counts reflect the selection and coverage of the sources monitored.')}</p>
    </section>
    <MediaPreview data={data} scope={area} crime type={type} origin={origin} period={period} />
    <section className="panel prose-panel page-section">
      <PanelHeading title={text('Zdroje pro monitoring', 'Monitoring sources')} icon={<Newspaper size={18} />} />
      <div className="crime-sources">
        {(['secondary', 'primary'] as const).map(kind => <section key={kind}>
          <h3>{kind === 'secondary' ? text('Média', 'Media') : text('Policie a instituce', 'Police and institutions')}</h3>
          <ul>{sources.filter(source => source.type === kind).map(source => <li key={source.id}>
            <SourceLink href={source.homepage}>{source.short_name}</SourceLink>
            <span className="muted">{source.connector === 'enabled' ? text('Automatický sběr', 'Automated collection') : text('Redakční zdroj', 'Editorial source')}</span>
          </li>)}</ul>
        </section>)}
      </div>
    </section>
  </>
}
