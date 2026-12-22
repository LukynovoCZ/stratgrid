import type { CSSProperties, ReactNode } from 'react'
import {
  ArrowRight, CloudLightning, Compass, ExternalLink, Fingerprint, Globe, HeartPulse, Info, Landmark, LifeBuoy, Mountain,
  Network, Radar, Route as RouteIcon, Scale, ScanSearch, Shield, Siren, Users, Zap,
} from 'lucide-react'
import { useUi } from './context'
import { scopeLabels } from '../config/navigation'
import { countryName, httpsLink, time } from '../services/data'
import { severityLevels } from '../types/data'
import type { Category, EventRecord, Scope, Severity, Verification } from '../types/data'

const icons = {
  shield: Shield, radar: Radar, fingerprint: Fingerprint, globe: Globe, users: Users, siren: Siren, network: Network,
  mountain: Mountain, 'cloud-lightning': CloudLightning, route: RouteIcon, 'heart-pulse': HeartPulse, zap: Zap,
  compass: Compass, scale: Scale, landmark: Landmark, 'scan-search': ScanSearch, 'life-buoy': LifeBuoy,
}

const levelNames: Record<Severity, [string, string]> = {
  INFORMATIONAL: ['Informační', 'Informational'], LOW: ['Nízká', 'Low'], MEDIUM: ['Střední', 'Medium'],
  HIGH: ['Vysoká', 'High'], CRITICAL: ['Kritická', 'Critical'], UNKNOWN: ['Neznámá', 'Unknown'],
}

const verificationNames: Record<Verification, [string, string]> = {
  OFFICIAL: ['Oficiální zdroj', 'Official source'], CORROBORATED: ['Doloženo', 'Corroborated'],
  SINGLE_SOURCE: ['Jediný zdroj', 'Single source'], UNVERIFIED: ['Neověřeno', 'Unverified'],
  DISPUTED: ['Rozpor', 'Disputed'], REFUTED: ['Vyvráceno', 'Refuted'], UNKNOWN: ['Neznámé', 'Unknown'],
}

export function CategoryIcon({ category, size = 17 }: { category?: Category; size?: number }) {
  const Icon = icons[category?.icon as keyof typeof icons] ?? Info
  return <span className="category-icon" style={{ '--category-color': category?.color ?? '#84c6da' } as CSSProperties}>
    <Icon size={size} aria-hidden="true" />
  </span>
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  const { text } = useUi()
  return <span className={'pill severity severity-' + severity.toLowerCase()}>
    <span className="severity-dot" aria-hidden="true" />{text(...levelNames[severity])}
  </span>
}

export function VerificationBadge({ value }: { value: Verification }) {
  const { text } = useUi()
  return <span className={'pill verify-' + value.toLowerCase()}>{text(...verificationNames[value])}</span>
}

export function SourceLink({ href, children }: { href: string; children: ReactNode }) {
  return <a className="text-link" href={httpsLink(href)} target="_blank" rel="noopener noreferrer">
    {children}<ExternalLink size={13} aria-hidden="true" />
  </a>
}

export function LinkAction({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} className="text-link">{children}<ArrowRight size={15} aria-hidden="true" /></a>
}

export function PageHeading({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return <div className="page-heading">
    <div><h1>{title}</h1>{typeof description === 'string' ? <p>{description}</p> : description}</div>
    {action && <div className="heading-action">{action}</div>}
  </div>
}

export function PanelHeading({ title, icon, action, children }: { title: string; icon?: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return <header className="panel-heading">
    <div>
      <h2>{icon && <span className="heading-icon">{icon}</span>}{title}</h2>
      {children}
    </div>
    {action}
  </header>
}

export function ScopeSelect({ value, onChange, label }: { value: Scope; onChange: (scope: Scope) => void; label?: string }) {
  const { t } = useUi()
  return <select className="control" aria-label={label ?? t('overviewScope')} value={value}
    onChange={event => onChange(event.target.value as Scope)}>
    {Object.entries(scopeLabels).map(([id, text]) => <option key={id} value={id}>{t(text)}</option>)}
  </select>
}

export function CountrySelect({ records, value, onChange }: {
  records: readonly { country: string | null }[]; value: string; onChange: (country: string) => void;
}) {
  const { locale, t, text } = useUi()
  const codes = new Set(records.flatMap(record => record.country ? [record.country] : []))
  if (value) codes.add(value)
  const countries = [...codes].map(code => ({ code, label: countryName(code, locale) ?? code }))
    .sort((left, right) => left.label.localeCompare(right.label, locale))
  return <select className="control" aria-label={t('country')} value={value} onChange={event => onChange(event.target.value)}>
    <option value="">{text('Země podle oblasti', 'Any country in area')}</option>
    {countries.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
  </select>
}

export function SeveritySelect({ value, onChange, minimum = false }: {
  value: Severity | ''; onChange: (value: Severity | '') => void; minimum?: boolean;
}) {
  const { t, text } = useUi()
  return <select className="control" aria-label={t(minimum ? 'minimumSeverity' : 'level')} value={value}
    onChange={event => onChange(event.target.value as Severity | '')}>
    <option value={minimum ? 'UNKNOWN' : ''}>{t('anyLevel')}</option>
    {severityLevels.filter(level => !minimum || level !== 'UNKNOWN').map(level =>
      <option key={level} value={level}>{text(...levelNames[level])}</option>)}
  </select>
}

export function CategorySelect({ value, onChange, categories }: {
  value: string; onChange: (value: string) => void; categories: Category[];
}) {
  const { t, locale } = useUi()
  return <select className="control" aria-label={t('category')} value={value} onChange={event => onChange(event.target.value)}>
    <option value="">{t('anyCategory')}</option>
    {categories.map(category => <option key={category.id} value={category.id}>{category.name[locale]}</option>)}
  </select>
}

export function PeriodSelect({ value, onChange, all = true }: { value: number; onChange: (value: number) => void; all?: boolean }) {
  const { t, text } = useUi()
  return <select className="control" aria-label={t('period')} value={value} onChange={event => onChange(Number(event.target.value))}>
    {all && <option value={0}>{t('anyTime')}</option>}
    <option value={1}>24 h</option>
    <option value={7}>{text('7 dní', '7 days')}</option>
    <option value={30}>{text('30 dní', '30 days')}</option>
    <option value={90}>{text('90 dní', '90 days')}</option>
  </select>
}

export function Empty({ children, action }: { children?: ReactNode; action?: ReactNode }) {
  const { t } = useUi()
  return <div className="empty"><Info size={18} aria-hidden="true" /><p>{children ?? t('empty')}</p>{action}</div>
}

export function eventKind(event: EventRecord, t: (key: 'official' | 'institutional' | 'measurement' | 'news') => string) {
  return t(event.kind === 'official_warning' ? 'official' : event.kind === 'institutional' ? 'institutional' : event.kind === 'measurement' ? 'measurement' : 'news')
}

export function EventTime({ value, compact = false }: { value: string | null; compact?: boolean }) {
  const { locale, t, now } = useUi()
  if (!value) return <span>{t('unknown')}</span>
  const sameDay = compact && time(value, locale, { dateStyle: 'short' }) === time(new Date(now), locale, { dateStyle: 'short' })
  return <time dateTime={value}>{time(value, locale, compact
    ? sameDay ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' }
    : undefined)}</time>
}

export function ScopeShortcuts({ value, onChange }: { value: Scope; onChange: (scope: Scope) => void }) {
  const { t } = useUi()
  return <div className="segmented" role="group" aria-label={t('overviewScope')}>
    {(Object.keys(scopeLabels) as Scope[]).map(scope =>
      <button type="button" aria-pressed={value === scope} key={scope} onClick={() => onChange(scope)}>{t(scopeLabels[scope])}</button>)}
  </div>
}
