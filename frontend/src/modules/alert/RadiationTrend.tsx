import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useUi } from '../../components/context'
import { Empty, EventTime, SourceLink } from '../../components/Ui'
import { hour, millis, time } from '../../services/data'
import type { RadiationStation } from '../../types/data'
import { gammaRate, nanoRate, radiationStatistics, useRadiationHistory } from './radiationData'

export function RadiationTrend({ station }: { station: RadiationStation }) {
  const { locale, t, text } = useUi()
  const { records, failed, retry } = useRadiationHistory()
  const finish = millis(station.measured_at)
  const start = finish - 24 * hour
  const saved = records?.[station.id] ?? []
  const readings = saved.filter(([at]) => millis(at) >= start && millis(at) <= finish)
  if (!readings.some(([at]) => millis(at) === finish)) readings.push([station.measured_at, station.dose_usv_h])
  const points: { at: number; dose: number | null }[] = []
  for (const [timestamp, value] of readings) {
    const at = millis(timestamp)
    const previous = points.at(-1)
    if (previous && at - previous.at > 1.5 * hour) points.push({ at: (at + previous.at) / 2, dose: null })
    points.push({ at, dose: nanoRate(value) })
  }
  const background = station.baseline_usv_h === null ? null : nanoRate(station.baseline_usv_h)
  const [cs, en] = radiationStatistics[station.statistic ?? 'hourly-mean']
  const label = text('Průběh za 24 h', '24-hour history') + ' · ' + station.name
  const clock = (at: number) => time(new Date(at), locale, { hour: '2-digit', minute: '2-digit' })
  return <section aria-label={label}>
    <h3>{label}</h3>
    <p>{text(cs, en)} · {text('do měření', 'ending at')} <EventTime value={station.measured_at} /> · nSv/h</p>
    {failed && <p role="status" className="source-checks">
      {text('Historii se nepodařilo načíst.', 'The history could not be loaded.')}
      <button type="button" className="text-link" onClick={retry}>{t('retry')}</button>
      <SourceLink href={station.source_url}>{text('Měření u zdroje', 'Provider readings')}</SourceLink>
    </p>}
    {!records && !failed && <Empty>{t('loading')}</Empty>}
    {records && readings.length === 1 && <p>{text('Pro toto období je dostupný jeden odečet.', 'One observation is available for this period.')}</p>}
    <div aria-hidden="true">
      <ResponsiveContainer width="100%" height={180} minWidth={0} initialDimension={{ width: 400, height: 180 }}>
        <LineChart data={points} margin={{ top: 10, left: -10, right: 12, bottom: 4 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
          <XAxis type="number" dataKey="at" domain={[start, finish]} tickFormatter={clock} tickCount={5}
            tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
          <YAxis width={47} allowDecimals={false} domain={[0, 'auto']} tickLine={false}
            tick={{ fill: 'var(--muted)', fontSize: 11 }} />
          <Tooltip labelFormatter={value => time(new Date(Number(value)), locale)}
            contentStyle={{ background: 'var(--surface)', borderColor: 'var(--border)' }} />
          {background !== null && <ReferenceLine y={background} ifOverflow="extendDomain" stroke="var(--amber)" strokeDasharray="4 4" />}
          <Line name={text(cs, en)} dataKey="dose" type="linear" stroke="var(--accent)" strokeWidth={2}
            dot={{ r: 3, fill: 'var(--accent)', stroke: 'var(--surface)' }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
    {background !== null && <p>{text('Pozadí stanice', 'Station background')} · {gammaRate(station.baseline_usv_h!, locale)}</p>}
    <details className="chart-table"><summary>{text('Tabulka hodnot grafu', 'Chart data table')}</summary>
      <table><thead><tr><th>{text('Čas měření', 'Observation time')}</th><th>nSv/h</th></tr></thead>
        <tbody>{readings.map(([at, rate]) => <tr key={at}><td><EventTime value={at} /></td><td>{nanoRate(rate)}</td></tr>)}</tbody>
      </table>
    </details>
  </section>
}
