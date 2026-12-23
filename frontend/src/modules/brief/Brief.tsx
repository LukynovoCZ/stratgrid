import { BookOpen, ClipboardList, Printer } from 'lucide-react'
import { useState } from 'react'
import { sourceStatusLink } from '../../services/sourceHealth'
import { useUi } from '../../components/context'
import { NewsRows } from '../../components/EventRows'
import { Empty, EventTime, PageHeading, PanelHeading, SourceLink } from '../../components/Ui'
import type { Dataset, EventRecord } from '../../types/data'

const sectionTitles: Record<string, [string, string]> = {
  top: ['Nejvýznamnější nové události', 'Most significant new events'],
  czechia: ['Česká republika', 'Czechia'],
  'official-alerts': ['Aktivní oficiální výstrahy', 'Active official warnings'],
  cyber: ['Kybernetické hrozby a doporučení', 'Cyber threats and guidance'],
  europe: ['Evropa', 'Europe'], world: ['Svět', 'World'],
  legislation: ['Legislativa', 'Legislation'], szs: ['Stanovené zálohy státu', 'Designated state reserves'],
  changes: ['Významné změny', 'Significant changes'],
  uncertain: ['Jednozdrojové, neověřené a rozporné informace', 'Single-source, unverified and disputed information'],
  guidance: ['Oficiální doporučení', 'Official guidance'],
}

export function Brief({ data }: { data: Dataset }) {
  const { t, text, now } = useUi()
  const [period, setPeriod] = useState<'daily' | 'weekly'>('daily')
  const briefing = data.briefing.find(item => item.period === period)
  if (!briefing) return <><PageHeading title={t('briefing')} /><Empty /></>
  const byId = new Map(data.events.map(event => [event.event_id, event]))
  const citations = new Set(briefing.sections.flatMap(section => section.items.flatMap(item => item.source_article_ids)))
  const articles = new Map(data.events.flatMap(event => event.sources).filter(article => citations.has(article.article_id))
    .map(article => [article.article_id, article]))
  return <>
    <PageHeading title={t('briefing')} description={text('Automaticky sestavený přehled s odkazy na zdrojové záznamy.', 'Automatically generated review with links to source records.')}
      action={<button className="button" type="button" onClick={() => window.print()}><Printer size={16} />{t('printBrief')}</button>} />
    <div className="segmented briefing-tabs" role="group" aria-label={t('period')}>
      <button type="button" aria-pressed={period === 'daily'} onClick={() => setPeriod('daily')}>{t('dailyBrief')}</button>
      <button type="button" aria-pressed={period === 'weekly'} onClick={() => setPeriod('weekly')}>{t('weeklyBrief')}</button>
    </div>
    <section className="panel brief-summary">
      <PanelHeading title={text('Souhrn', 'Executive summary')} icon={<ClipboardList size={18} />} />
      <div>
        <p className="muted"><EventTime value={briefing.start} /> – <EventTime value={briefing.end} /></p>
        <p>{text(
          'V tomto období zdroje publikovaly ' + briefing.event_count + ' zaznamenaných událostí. V předchozím srovnatelném období jich bylo ' + briefing.previous_event_count + '.',
          'Sources published ' + briefing.event_count + ' recorded events in this period and ' + briefing.previous_event_count + ' in the prior comparable period.',
        )}</p>
        <dl className="detail-grid">
          <div><dt>{t('lastUpdate')}</dt><dd><EventTime value={briefing.last_successful_update} /></dd></div>
          <div><dt>{t('sourceStatus')}</dt><dd>
            {briefing.healthy_connectors} / {briefing.total_connectors}{' · '}
            <a className="text-link" href={sourceStatusLink(data, now)}>{text('Ověřit zdroje', 'Check sources')}</a>
          </dd></div>
          <div><dt>{t('activeAlerts')}</dt><dd>{briefing.active_alert_count}</dd></div>
          <div><dt>{text('Výstrahy v předchozím období', 'Warnings at the previous comparison time')}</dt><dd>{briefing.previous_alert_count}</dd></div>
        </dl>
        <p className="muted">{text(
          'Srovnání popisuje zachycené záznamy. Rozdíly mohou vyplývat z pokrytí, dostupnosti zdrojů nebo délky uchovávané historie.',
          'The comparison describes collected records. Differences may reflect coverage, source availability, or archive retention.',
        )}</p>
      </div>
    </section>
    <div className="brief-grid">
      {briefing.sections.map(section => {
        const entries = section.items.map(item => byId.get(item.event_id)).filter((event): event is EventRecord => !!event)
        const title = sectionTitles[section.id] ?? [section.id, section.id]
        return <section className="panel" key={section.id}>
          <PanelHeading title={text(...title)} />
          {entries.length ? <NewsRows events={entries} data={data} /> : <Empty>{text('V tomto období bez doložených podkladů.', 'No supporting records for this period.')}</Empty>}
        </section>
      })}
    </div>
    <section className="panel page-section">
      <PanelHeading title={t('sourceCitations')} icon={<BookOpen size={18} />} />
      <ul className="citation-list padded">{[...articles.values()].map(article =>
        <li key={article.article_id}><SourceLink href={article.url}>{article.title}</SourceLink></li>)}</ul>
    </section>
  </>
}
