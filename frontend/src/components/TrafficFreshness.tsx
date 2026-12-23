import { TriangleAlert } from 'lucide-react'
import { useUi } from './context'
import { EventTime } from './Ui'
import { CheckLinks } from './SourceChecks'
import { sourceAvailability } from '../services/sourceHealth'
import type { Dataset } from '../types/data'

export function TrafficFreshness({ data }: { data: Dataset }) {
  const { now, text } = useUi()
  const source = data.sources.find(item => item.id === 'srti')
  if (source && sourceAvailability(source, data.status.stale_after_minutes, now) === 'healthy') return null
  return <div className="notice" role="status">
    <TriangleAlert size={17} aria-hidden="true" />
    <div className="traffic-freshness">
      <span>{source?.data_updated_at ? <>{text('Data ŘSD / NDIC jsou neaktuální. Nejnovější verze záznamu ve snímku TamTam',
        'ŘSD / NDIC data are out of date. Latest record version in the TamTam snapshot')} · <EventTime value={source.data_updated_at} /></> :
        text('Aktuálnost dat ŘSD / NDIC se nepodařilo ověřit.', 'The freshness of ŘSD / NDIC data could not be verified.')}</span>
      <CheckLinks links={['radio', 'traffic', 'police']} />
    </div>
  </div>
}
