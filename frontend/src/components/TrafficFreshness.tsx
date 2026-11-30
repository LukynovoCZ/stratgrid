import { TriangleAlert } from 'lucide-react'
import { useUi } from './context'
import { EventTime } from './Ui'
import { millis } from '../services/data'
import type { Dataset } from '../types/data'

export function TrafficFreshness({ data }: { data: Dataset }) {
  const { now, text } = useUi()
  const source = data.sources.find(item => item.id === 'srti')
  if (!source || !source.data_updated_at) return null
  if (source.availability === 'healthy' &&
    now - millis(source.data_updated_at) <= data.status.stale_after_minutes * 60_000) return null
  return <div className="notice" role="status">
    <TriangleAlert size={17} aria-hidden="true" />
    <span>{text('Data ŘSD / NDIC jsou neaktuální. Nejnovější verze záznamu', 'ŘSD / NDIC data are out of date. Latest record version')} · <EventTime value={source.data_updated_at} /></span>
  </div>
}
