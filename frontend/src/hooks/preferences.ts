import { useEffect, useState } from 'react'
import type { DashboardModule, Preferences, Scope } from '../types/data'
import { defaultHidden, profileIds } from '../config/profiles'
import { severityLevels } from '../types/data'

const storageKey = 'stratgrid.preferences.v1'
const categoryDefaultsVersion = 1
const modules: DashboardModule[] = ['map', 'news', 'brief', 'trend', 'categories', 'changes']
const scopes: Scope[] = ['CZ', 'DE', 'SK', 'EU', 'WORLD']

export const defaults: Preferences = {
  locale: 'cs', theme: 'dark', scope: 'CZ', mapScope: 'CZ', region: '', district: '',
  profile: 'personal', profileFilters: {},
  categories: [], hiddenCategories: defaultHidden, sources: [], severity: 'UNKNOWN', period: 7, modules,
}

function stored(): Preferences {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (!value || typeof value !== 'object') return defaults
    const stringArray = (list: unknown) => Array.isArray(list) ? list.filter((value): value is string => typeof value === 'string').slice(0, 150) : []
    const hiddenCategories = stringArray(value.hiddenCategories)
    return {
      profile: profileIds.includes(value.profile) ? value.profile : defaults.profile,
      profileFilters: Object.fromEntries(profileIds.filter(id => Array.isArray(value.profileFilters?.[id]))
        .map(id => [id, stringArray(value.profileFilters[id])])),
      locale: value.locale === 'en' ? 'en' : 'cs',
      theme: value.theme === 'light' ? 'light' : 'dark',
      scope: scopes.includes(value.scope) ? value.scope : defaults.scope,
      mapScope: scopes.includes(value.mapScope) ? value.mapScope : defaults.mapScope,
      region: typeof value.region === 'string' ? value.region : '',
      district: typeof value.district === 'string' ? value.district : '',
      categories: stringArray(value.categories),
      hiddenCategories: value.categoryDefaultsVersion === categoryDefaultsVersion
        ? hiddenCategories
        : [...new Set([...defaults.hiddenCategories, ...hiddenCategories])],
      sources: stringArray(value.sources),
      severity: severityLevels.includes(value.severity) ? value.severity : defaults.severity,
      period: [1, 7, 30, 90].includes(value.period) ? value.period : defaults.period,
      modules: Array.isArray(value.modules) ? modules.filter(module => value.modules.includes(module)) : modules,
    }
  } catch {
    return defaults
  }
}

export function usePreferences() {
  const [preferences, setPreferences] = useState(stored)
  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme
    document.documentElement.lang = preferences.locale
    try {
      localStorage.setItem(storageKey, JSON.stringify({ ...preferences, categoryDefaultsVersion }))
    } catch {
      // Settings still work for the current tab when storage is disabled.
    }
  }, [preferences])
  const update = (changes: Partial<Preferences>) => setPreferences(current => ({ ...current, ...changes }))
  return { preferences, update, reset: () => setPreferences(defaults) }
}
