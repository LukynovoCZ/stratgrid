import { TrafficFreshness } from './TrafficFreshness'
import { useUi } from './context'
import { Modal } from './Dialog'
import { CategoryIcon, EventTime, eventKind, SeverityBadge, SourceLink, VerificationBadge } from './Ui'
import { sourcesToCheck } from '../services/sourceHealth'
import { countryName } from '../services/data'
import type { Dataset, EventRecord } from '../types/data'

export function EventDetail({ event, data, onClose }: { event: EventRecord; data: Dataset; onClose: () => void }) {
  const { locale, t, text, now } = useUi()
  const hasUncertainEvidence = !['OFFICIAL', 'CORROBORATED'].includes(event.verification_status)
  const affected = sourcesToCheck(data, now).filter(source =>
    source.id !== 'srti' && event.sources.some(item => item.source_id === source.id))
  const category = data.categories.find(category => category.id === event.category)
  const area = data.regions.find(region => region.id === event.region)
  const district = data.regions.flatMap(region => region.districts).find(district => district.id === event.district)
  const alert = data.alerts.find(alert => alert.event_id === event.event_id)
  const place = [countryName(event.country, locale), area?.name, district?.name].filter(Boolean).join(' · ')
  const accuracy = {
    country: text('Stát', 'Country'), region: t('region'), district: t('district'),
    municipality: text('Obec', 'Municipality'), estimate: text('Odhad zdroje', 'Source estimate'), unknown: t('unknown'),
  }
  return <Modal title={t('detail')} onClose={onClose} wide>
    <div className="detail-title">
      <CategoryIcon category={category} size={22} />
      <div><p>{eventKind(event, t)} · {category?.name[locale]}</p><h3>{event.title}</h3></div>
    </div>
    <div className="detail-tags"><VerificationBadge value={event.verification_status} /><SeverityBadge severity={event.severity} /></div>
    {event.sources.some(source => source.source_id === 'srti') && <TrafficFreshness data={data} />}
    <p>{event.summary}</p>
    {(hasUncertainEvidence || affected.length > 0) && <div className="source-checks source-check-detail">
      {affected.length > 0 && <span className="source-issue-caption">
        {text('Aktualizace zdroje není potvrzena', 'Source refresh unconfirmed')} · {affected.map(source => source.short_name).join(', ')}
      </span>}
      {event.sources.slice(0, 2).map(article =>
        <SourceLink key={article.article_id} href={article.url}>
          {text('Ověřit u zdroje', 'Check original')} · {data.sources.find(item => item.id === article.source_id)?.short_name ?? article.title}
        </SourceLink>)}
    </div>}
    <dl className="detail-grid">
      <div><dt>{t('published')}</dt><dd><EventTime value={event.published_at} /></dd></div>
      <div><dt>{t('occurred')}</dt><dd><EventTime value={event.occurred_at} /></dd></div>
      <div><dt>{t('uncertainty')}</dt><dd>{accuracy[event.geographic_precision]}</dd></div>
      <div><dt>{t('country')} / {t('region')}</dt><dd>{place || t('unknown')}</dd></div>
      {(alert || event.valid_from || event.valid_until) && <>
        <div><dt>{t('validFrom')}</dt><dd><EventTime value={alert?.warning.valid_from ?? event.valid_from} /></dd></div>
        <div><dt>{t('validUntil')}</dt><dd><EventTime value={alert?.warning.valid_until ?? event.valid_until} /></dd></div>
        {alert && alert.warning.area_names.length > 0 && <div className="detail-span"><dt>{t('warningAreas')}</dt><dd>{alert.warning.area_names.join(' · ')}</dd></div>}
      </>}
    </dl>
    <h3>{t('evidence')}</h3>
    <p>{event.verification_reason}</p>
    <p className="muted">{text('Nezávislé původy', 'Independent origins')}: {event.independent_source_count}</p>
    {event.sources.some(article => article.source_id === 'hzs' && article.url.startsWith('https://hzscr.gov.cz/')) &&
      <p className="muted">{text('Původní články mohou být nedostupné. ', 'The original articles may be unavailable. ')}
        <SourceLink href="https://hzscr.cz/">{text('Dočasný web HZS ČR', 'Temporary Fire Rescue Service website')}</SourceLink>
      </p>}
    <ul className="citation-list">{event.sources.map(article => <li key={article.article_id}>
      <SourceLink href={article.url}>{data.sources.find(source => source.id === article.source_id)?.short_name ?? t('original')} · {article.title}</SourceLink>
      {article.attribution && <span>{article.attribution}</span>}
    </li>)}</ul>
    {event.revision_history.length > 0 && <details><summary>{t('history')}</summary>
      <ul>{event.revision_history.toReversed().map(revision => <li key={revision.at}><EventTime value={revision.at} /> · {revision.fields.join(', ')}</li>)}</ul>
    </details>}
  </Modal>
}
