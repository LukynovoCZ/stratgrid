export const severityLevels = ['UNKNOWN', 'INFORMATIONAL', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const
export type Severity = typeof severityLevels[number]
export type Verification = 'OFFICIAL' | 'CORROBORATED' | 'SINGLE_SOURCE' | 'UNVERIFIED' | 'DISPUTED' | 'REFUTED' | 'UNKNOWN'
export type Scope = 'CZ' | 'DE' | 'SK' | 'EU' | 'WORLD'
export type Locale = 'cs' | 'en'
export type Theme = 'dark' | 'light'
export type Precision = 'country' | 'region' | 'district' | 'municipality' | 'estimate' | 'unknown'

export interface SourceArticle {
  article_id: string
  source_id: string
  url: string
  title: string
  published_at: string | null
  origin_group: string | null
  source_language: string
  attribution: string | null
}

export interface EventRecord {
  event_id: string
  schema_version: '1.0'
  title: string
  summary: string
  category: string
  subcategory: string | null
  kind: 'official_warning' | 'institutional' | 'news' | 'measurement'
  country: string | null
  region: string | null
  district: string | null
  geographic_precision: Precision
  geometry: { type: 'Point'; coordinates: [number, number] } | null
  occurred_at: string | null
  published_at: string | null
  updated_at: string
  first_seen_at: string
  last_seen_at: string
  severity: Severity
  verification_status: Verification
  verification_reason: string
  sources: SourceArticle[]
  source_count: number
  independent_source_count: number
  relevance: 'direct' | 'contextual' | 'unknown'
  tags: string[]
  official_warning: boolean
  valid_from: string | null
  valid_until: string | null
  ai_generated: false
  revision_history: { at: string; fields: string[]; source_article_ids: string[] }[]
}

export interface Warning {
  issuer: string
  source_reference: string
  valid_from: string | null
  valid_until: string | null
  state: 'issued' | 'updated' | 'cancelled' | 'superseded'
  source_level: string
  region_ids: string[]
  district_ids: string[]
  area_names: string[]
  timing_note: string | null
  state_transition_at: string | null
}

export interface AlertRecord {
  alert_id: string
  event_id: string
  title: string
  summary: string
  category: string
  severity: Severity
  country: string | null
  source: SourceArticle
  warning: Warning
  published_at: string | null
}

export interface Category {
  id: string
  name: Record<Locale, string>
  description: Record<Locale, string>
  icon: string
  color: string
  subcategories: string[]
  rules: string[]
}

export type Availability = 'healthy' | 'stale' | 'error' | 'pending' | 'link_only'

export interface DataSource {
  id: string
  name: string
  short_name: string
  type: 'primary' | 'secondary' | 'measurement' | 'aggregator'
  homepage: string
  endpoint: string | null
  method: string
  languages: string[]
  coverage: string[]
  monitoring_topics?: string[]
  update_target_minutes: number | null
  terms_url: string | null
  usage: string
  license: string | null
  connector: 'enabled' | 'candidate' | 'link_only'
  source_trust: 'authoritative' | 'attributed' | 'unassessed'
  origin_group: string | null
  country: string | null
  default_category: string | null
  allowed_hosts: string[]
  endpoint_checked_at: string | null
  content_max_age_hours?: number | null
  availability: Availability
  last_success_at: string | null
  data_updated_at?: string | null
  data_date?: string | null
  last_attempt_at: string | null
  last_error_at: string | null
  last_error: string | null
  item_count: number
}

export interface RadiationStation {
  id: string
  source_id: string
  name: string
  country: string
  geometry: { type: 'Point'; coordinates: [longitude: number, latitude: number] }
  measured_at: string
  dose_usv_h: number
  validated: boolean | null
  source_url: string
  statistic?: 'hourly-mean' | 'hourly-max' | 'ten-minute-mean'
  baseline_usv_h: number | null
  review: boolean
}

export type RadiationHistory = Record<string, [measuredAt: string, doseUsvH: number][]>

export interface RadiationArea {
  id: string
  source_id: string
  country: string
  bounds: [west: number, south: number, east: number, north: number]
  measured_on: string
  station_count: number
  median_usv_h: number
  min_usv_h: number
  max_usv_h: number
  source_url: string
}

export interface Region {
  id: string
  name: string
  districts: { id: string; name: string }[]
}

export interface DataStatus {
  schema_version: '1.0'
  generated_at: string
  last_successful_update: string | null
  last_attempt_at: string | null
  poll_target_minutes: number
  stale_after_minutes: number
  healthy_connectors: number
  active_connectors: number
  warning_connectors: number
  healthy_warning_connectors: number
  timezone: 'Europe/Prague'
  risk_assessment: 'UNKNOWN'
  metrics: { attempted: number; successful: number; failed: number; not_modified: number; received: number; published: number; archive_limited?: boolean }
  accreditation?: {
    url: string | null
    last_attempt_at: string | null
    last_checked_at: string | null
    change_detected_at: string | null
    available: boolean
  } | null
}

export interface Statistics {
  as_of: string
  event_total: number
  collection_started_at: string | null
  windows: { days: number; count: number; previous_count: number; by_category: Record<string, number>; by_region: Record<string, number> }[]
  daily: { date: string; count: number; cz: number; europe: number }[]
  coverage_daily: { date: string; last_attempt_at: string; enabled: number; healthy: number; methodology_version: string }[]
}

export interface Briefing {
  period: 'daily' | 'weekly'
  start: string
  end: string
  generated_at: string
  last_successful_update: string | null
  event_count: number
  previous_event_count: number
  active_alert_count: number
  previous_alert_count: number
  healthy_connectors: number
  total_connectors: number
  sections: { id: string; items: { event_id: string; source_article_ids: string[] }[] }[]
  ai_generated: false
}

export interface MediaMention {
  context?: Record<Locale, string>[]
  id: string
  source_id: string
  url: string
  published_at: string
  topics: { id: string; category: string; name: Record<Locale, string> }[]
  countries: string[]
  verification_status: 'UNVERIFIED'
}

export interface Dataset {
  media?: MediaMention[]
  schema_version: '1.0'
  events: EventRecord[]
  alerts: AlertRecord[]
  categories: Category[]
  sources: DataSource[]
  statistics: Statistics
  briefing: Briefing[]
  regions: Region[]
  status: DataStatus
}

export interface PublicConfiguration {
  default_language: Locale
  default_geography: Scope
  archive_days: number
  timezone: 'Europe/Prague'
  map: { default_layer: 'vector' | 'osm'; tile_url: string; tile_attribution: string }
}

export type DashboardModule = 'map' | 'news' | 'brief' | 'trend' | 'categories' | 'changes'

export type Profile = 'personal' | 'unrest' | 'radiation' | 'travel'

export interface Preferences {
  profile: Profile
  profileFilters: Partial<Record<Profile, string[]>>
  locale: Locale
  theme: Theme
  scope: Scope
  mapScope: Scope
  region: string
  district: string
  categories: string[]
  hiddenCategories: string[]
  sources: string[]
  severity: Severity
  period: 1 | 7 | 30 | 90
  modules: DashboardModule[]
}
