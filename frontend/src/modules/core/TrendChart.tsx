import { useId, useMemo, useState } from 'react'
import { useUi } from '../../components/context'
import { pragueDay, time } from '../../services/data'
import type { EventRecord } from '../../types/data'

export function TrendChart({ events, days, asOf }: { events: EventRecord[]; days: number; asOf: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const { locale, text } = useUi()
  const [hover, setHover] = useState<number>()
  const points = useMemo(() => {
    const midpoint = Date.parse(pragueDay(asOf) + 'T12:00:00Z')
    const counts = new Map<string, number>()
    for (const event of events) {
      if (!event.published_at) continue
      const day = pragueDay(event.published_at)
      counts.set(day, (counts.get(day) ?? 0) + 1)
    }
    return Array.from({ length: days }, (_, index) => {
      const date = new Date(midpoint - (days - index - 1) * 86_400_000)
      return { day: time(date, locale, { day: 'numeric', month: 'short' }), value: counts.get(pragueDay(date)) ?? 0 }
    })
  }, [events, days, asOf, locale])
  const step = Math.max(1, Math.ceil(Math.max(...points.map(point => point.value)) / 3))
  const x = (index: number) => days === 1 ? 50 : index * 100 / (days - 1)
  const y = (value: number) => 100 - value * 100 / (step * 3)
  const line = points.map((point, index) => x(index) + ',' + y(point.value)).join(' ')
  const labels = Math.min(days, 4)
  const active = hover !== undefined ? points[hover] : undefined
  return <div className="trend-chart">
    <div className="trend-plot" aria-hidden="true" onPointerLeave={() => setHover(undefined)}
      onPointerMove={event => {
        const { left, width } = event.currentTarget.getBoundingClientRect()
        setHover(Math.round(Math.min(1, Math.max(0, (event.clientX - left) / width)) * (days - 1)))
      }}>
      {[0, 1, 2, 3].map(index => <div key={index} className="plot-tick" style={{ top: y(index * step) + '%' }}>
        <span>{index * step}</span></div>)}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.32} />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.025} />
        </linearGradient></defs>
        <polygon points={'0,100 ' + line + ' 100,100'} fill={'url(#' + id + ')'} />
        <polyline points={line} fill="none" stroke="var(--accent)" strokeLinejoin="round" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      {points.map((point, index) => days <= 7 || hover === index
        ? <i key={index} style={{ left: x(index) + '%', top: y(point.value) + '%' }} /> : null)}
      {Array.from({ length: labels }, (_, i) => {
        const index = Math.round(i * (days - 1) / Math.max(1, labels - 1))
        return <span key={index} className="plot-date" style={{ left: x(index) + '%' }}>{points[index].day}</span>
      })}
      {active && <span className="plot-value" style={{ left: Math.max(22, Math.min(78, x(hover!))) + '%' }}>
        {active.day} · {active.value}
      </span>}
    </div>
    <details className="chart-table"><summary>{text('Tabulka hodnot grafu', 'Chart data table')}</summary>
      <table><thead><tr><th>{text('Den', 'Day')}</th><th>{text('Záznamy', 'Records')}</th></tr></thead>
        <tbody>{points.map(point => <tr key={point.day}><td>{point.day}</td><td>{point.value}</td></tr>)}</tbody>
      </table>
    </details>
  </div>
}
