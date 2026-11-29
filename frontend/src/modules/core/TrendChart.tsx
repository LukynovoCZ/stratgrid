import { useId } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useUi } from '../../components/context'
import { pragueDay, time } from '../../services/data'
import type { EventRecord } from '../../types/data'

export function TrendChart({ events, days, asOf }: { events: EventRecord[]; days: number; asOf: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const { locale, text } = useUi()
  const current = new Date(asOf)
  const midpoint = new Date(pragueDay(current) + 'T12:00:00Z').getTime()
  const counts = new Map<string, number>()
  for (const event of events) {
    if (!event.published_at) continue
    const day = pragueDay(event.published_at)
    counts.set(day, (counts.get(day) ?? 0) + 1)
  }
  const points = Array.from({ length: days }, (_, index) => {
    const date = new Date(midpoint - (days - index - 1) * 86_400_000)
    return { day: time(date, locale, { day: 'numeric', month: 'short' }), value: counts.get(pragueDay(date)) ?? 0 }
  })
  return <div className="trend-chart">
    <div aria-hidden="true">
      <ResponsiveContainer width="100%" height={160} minWidth={0} initialDimension={{ width: 400, height: 160 }}>
        <AreaChart data={points} margin={{ top: 10, right: 12, left: -20, bottom: 0 }} accessibilityLayer={false}>
          <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.32} />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.025} />
          </linearGradient></defs>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
          <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={28} tick={{ fill: 'var(--muted)', fontSize: 10 }} />
          <YAxis allowDecimals={false} width={47} tickLine={false} axisLine={false}
            tick={{ fill: 'var(--muted)', fontSize: 10 }} tickCount={4} domain={[0, (max: number) => Math.max(max, 3)]} />
          <Tooltip contentStyle={{ background: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 8 }}
            labelStyle={{ color: 'var(--text)' }} itemStyle={{ color: 'var(--accent)' }} />
          <Area type="monotone" name={text('Záznamy', 'Records')} dataKey="value" stroke="var(--accent)" strokeWidth={2}
            fill={'url(#' + id + ')'} dot={days <= 7 ? { r: 2.5, fill: 'var(--accent)', stroke: 'var(--surface)' } : false} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
    <details className="chart-table"><summary>{text('Tabulka hodnot grafu', 'Chart data table')}</summary>
      <table><thead><tr><th>{text('Den', 'Day')}</th><th>{text('Záznamy', 'Records')}</th></tr></thead>
        <tbody>{points.map(point => <tr key={point.day}><td>{point.day}</td><td>{point.value}</td></tr>)}</tbody>
      </table>
    </details>
  </div>
}
