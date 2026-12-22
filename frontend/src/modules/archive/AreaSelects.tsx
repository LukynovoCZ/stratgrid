import { useUi } from '../../components/context'
import type { Region, Scope } from '../../types/data'

export const toScope = (raw: string | null, fallback: Scope): Scope =>
  raw === 'CZ' || raw === 'DE' || raw === 'SK' || raw === 'EU' || raw === 'WORLD' ? raw : fallback

export function AreaSelects({ regions, region, district, onRegion, onDistrict }: {
  regions: Region[]; region: string; district: string; onRegion: (id: string) => void; onDistrict: (id: string) => void;
}) {
  const { t } = useUi()
  const districts = region ? regions.find(item => item.id === region)?.districts ?? [] : regions.flatMap(item => item.districts)
  return <>
    <select aria-label={t('region')} className="control" value={region} onChange={event => onRegion(event.target.value)}>
      <option value="">{t('anyRegion')}</option>{regions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
    <select aria-label={t('district')} className="control" value={district} onChange={event => onDistrict(event.target.value)}>
      <option value="">{t('anyDistrict')}</option>{districts.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
  </>
}
