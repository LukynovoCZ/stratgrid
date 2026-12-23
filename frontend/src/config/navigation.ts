import {
  Archive, BookOpen, ChartNoAxesCombined, ClipboardList, Database, Earth, Globe2, Landmark,
  LayoutGrid, Map, MapPinned, Newspaper, Radio, Radiation, Settings2, ShieldCheck, TriangleAlert,
} from 'lucide-react'
import type { TranslationKey } from '../locales/strings'
import type { Scope } from '../types/data'

export const navigation = [
  { label: 'monitoring', pages: [
    { id: 'overview', label: 'overview', icon: LayoutGrid },
    { id: 'cz', label: 'czechia', icon: MapPinned },
    { id: 'de', label: 'germany', icon: MapPinned },
    { id: 'eu', label: 'europe', icon: Globe2 },
    { id: 'world', label: 'world', icon: Earth },
    { id: 'map', label: 'map', icon: Map },
    { id: 'news', label: 'news', icon: Newspaper },
    { id: 'media', label: 'media', icon: Radio },
    { id: 'crime', label: 'violentCrime', icon: ShieldCheck },
    { id: 'alerts', label: 'alerts', icon: TriangleAlert },
    { id: 'radiation', label: 'radiation', icon: Radiation },
    { id: 'cyber', label: 'cyber', icon: ShieldCheck },
  ] },
  { label: 'analysis', pages: [
    { id: 'briefing', label: 'briefing', icon: ClipboardList },
    { id: 'trends', label: 'trends', icon: ChartNoAxesCombined },
    { id: 'archive', label: 'archive', icon: Archive },
    { id: 'szs', label: 'szs', icon: Landmark },
  ] },
  { label: 'platform', pages: [
    { id: 'sources', label: 'sources', icon: Database },
    { id: 'methods', label: 'methods', icon: BookOpen },
    { id: 'settings', label: 'settings', icon: Settings2 },
  ] },
] as const

export const scopeLabels: Record<Scope, TranslationKey> = { CZ: 'czechia', DE: 'germany', SK: 'slovakia', EU: 'europe', WORLD: 'world' }

export const routes = navigation.flatMap(group => [...group.pages])
export type Route = typeof routes[number]['id']
