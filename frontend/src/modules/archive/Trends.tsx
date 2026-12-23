import { BarChart3, CalendarRange, History } from 'lucide-react'
import { useMemo, useState } from 'react'
import { sourceStatusLink } from '../../services/sourceHealth'
import { useUi } from '../../components/context'
import { useGeographicFilter } from '../../hooks/useGeographicFilter'
import { EventRows } from '../../components/EventRows'
import { CountrySelect, Empty, EventTime, PageHeading, PanelHeading, PeriodSelect, ScopeSelect } from '../../components/Ui'
import { hour, millis, number, pragueDay, scopedEvents, time } from '../../services/data'
import type { Dataset, EventRecord } from '../../types/data'

import { TrendChart } from '../core/TrendChart'

const germanStates: Record<string, [string, string]> = {
  'DE-BB': ['Braniborsko', 'Brandenburg'], 'DE-BE': ['Berlín', 'Berlin'],
  'DE-BW': ['Bádensko-Württembersko', 'Baden-Württemberg'], 'DE-BY': ['Bavorsko', 'Bavaria'],
  'DE-HB': ['Brémy', 'Bremen'], 'DE-HE': ['Hesensko', 'Hesse'], 'DE-HH': ['Hamburk', 'Hamburg'],
  'DE-MV': ['Meklenbursko-Přední Pomořansko', 'Mecklenburg-Western Pomerania'],
  'DE-NI': ['Dolní Sasko', 'Lower Saxony'], 'DE-NW': ['Severní Porýní-Vestfálsko', 'North Rhine-Westphalia'],
  'DE-RP': ['Porýní-Falc', 'Rhineland-Palatinate'], 'DE-SH': ['Šlesvicko-Holštýnsko', 'Schleswig-Holstein'],
  'DE-SL': ['Sársko', 'Saarland'], 'DE-SN': ['Sasko', 'Saxony'], 'DE-ST': ['Sasko-Anhaltsko', 'Saxony-Anhalt'],
  'DE-TH': ['Durynsko', 'Thuringia'],
}

export function Trends({ data }: { data: Dataset }) {
  const { locale, preferences, t, text, now } = useUi()
  const area = useGeographicFilter(preferences.scope)
  const [period, setPeriod] = useState<number>(preferences.period)
  const { scope, country } = area
  const reference = millis(data.statistics.as_of)
  const span = period * 24 * hour
  const start = reference - span
  // Rolling periods can span partial calendar days, including across both Prague DST changes.
  const dayIndex = (stamp: number) => Date.parse(pragueDay(new Date(stamp))) / (24 * hour)
  const days = dayIndex(reference - 1) - dayIndex(start) + 1
  const { current, previous, counts, changed } = useMemo(() => {
    const events = scopedEvents(data, country === 'CZ' ? 'CZ' : scope, preferences)
    const alertAreas = new Map(data.alerts.map(alert => [alert.event_id, alert.warning.region_ids]))
    const current: EventRecord[] = []
    const revisions: { event: EventRecord; stamp: number }[] = []
    let previous = 0
    const categories = new Map<string, number>()
    const regions = new Map<string, number>()
    for (const event of events) {
      if (country && country !== event.country) continue
      const revision = event.revision_history.findLast(entry => millis(entry.at) < reference)
      if (revision && millis(revision.at) >= start) revisions.push({ event, stamp: millis(revision.at) })
      const stamp = millis(event.published_at)
      if (stamp >= start && stamp < reference) {
        current.push(event)
        categories.set(event.category, (categories.get(event.category) ?? 0) + 1)
        const regionIds = alertAreas.get(event.event_id)
        for (const region of regionIds?.length ? regionIds : [event.region]) {
          if (region) regions.set(region, (regions.get(region) ?? 0) + 1)
        }
      } else if (stamp >= start - span && stamp < start) previous++
    }
    const sorted = (values: Map<string, number>) => [...values].sort((a, b) => b[1] - a[1])
    const counts = { category: sorted(categories), region: sorted(regions) }
    const changed = revisions.sort((a, b) => b.stamp - a.stamp).slice(0, 10).map(item => item.event)
    return { current, previous, counts, changed }
  }, [data, scope, country, preferences, start, reference, span])
  const coverage = (data.statistics.coverage_daily ?? []).filter(point =>
    millis(point.last_attempt_at) >= start && millis(point.last_attempt_at) <= reference).toReversed()
  const labels = {
    category: new Map(data.categories.map(category => [category.id, category.name[locale]])),
    region: new Map(data.regions.map(region => [region.id, region.name])),
  }
  for (const [id, names] of Object.entries(germanStates)) labels.region.set(id, text(...names))
  const partial = data.status.metrics.archive_limited || !data.statistics.collection_started_at || millis(data.statistics.collection_started_at) > start - span
  return <>
    <PageHeading title={t('trends')} description={text(
      'Počty záznamů ovlivňuje výběr zdrojů, dostupnost a délka sběru.',
      'Record counts depend on source selection, availability, and collection history.',
    )} />
    <div className="panel filter-panel filter-controls">
      <ScopeSelect value={area.scope} onChange={area.changeScope} />
      <CountrySelect records={data.events} value={area.country} onChange={area.changeCountry} />
      <PeriodSelect value={period} all={false} onChange={setPeriod} />
    </div>
    <section className="panel">
      <PanelHeading title={t('eventTrend')} icon={<BarChart3 size={18} />}>
        <p className="panel-caption">{time(new Date(start), locale)} – {time(data.statistics.as_of, locale)}</p>
      </PanelHeading>
      <div className="chart-wrap">
        <TrendChart events={current} days={days} asOf={new Date(reference - 1).toISOString()} />
      </div>
    </section>
    <div className="brief-grid page-section">
      <section className="panel">
        <PanelHeading title={t('compare')} icon={<CalendarRange size={18} />} />
        <dl className="detail-grid padded">
          <div><dt>{text('Zvolené období', 'Selected period')}</dt><dd>{number(current.length, locale)}</dd></div>
          <div><dt>{t('comparisonPrevious')}</dt><dd>{number(previous, locale)}</dd></div>
          <div><dt>{text('Sběr zahájen', 'Collection started')}</dt><dd><EventTime value={data.statistics.collection_started_at} /></dd></div>
          <div><dt>{t('activeSources')}</dt><dd>
            {data.status.healthy_connectors} / {data.status.active_connectors}{' · '}
            <a className="text-link" href={sourceStatusLink(data, now)}>{text('Ověřit zdroje', 'Check sources')}</a>
          </dd></div>
        </dl>
        {partial && <p className="crime-note">{text(
          'Část historie může chybět kvůli limitu archivu nebo délce sběru. Nízký počet zpráv může souviset s chybějícími daty.',
          'History may be incomplete due to retention limits or collection duration. Missing data can reduce the counts.',
        )}</p>}
      </section>
      {(['category', 'region'] as const).map(field => <section key={field} className="panel">
        <PanelHeading title={field === 'category' ? t('categories') : text('Regiony', 'Regions')} />
        {!counts[field].length ? <Empty /> : <ul className="count-list">{counts[field].map(([id, quantity]) =>
          <li key={id}><span>{labels[field].get(id) ?? id}</span><b>{quantity}</b></li>)}</ul>}
      </section>)}
    </div>
    <section className="panel page-section">
      <PanelHeading title={text('Historie dostupnosti zdrojů', 'Source coverage history')} />
      {!coverage.length ? <Empty>{t('noHistory')}</Empty> : <ul className="count-list">{coverage.map(point =>
        <li key={point.date}><EventTime value={point.last_attempt_at} /><span>{t('methods')} {point.methodology_version}</span>
          <b>{point.healthy} / {point.enabled}</b></li>)}</ul>}
    </section>
    <section className="panel page-section">
      <PanelHeading title={t('history')} icon={<History size={18} />} />
      {changed.length ? <EventRows events={changed} data={data} /> : <Empty>{t('noHistory')}</Empty>}
    </section>
  </>
}
