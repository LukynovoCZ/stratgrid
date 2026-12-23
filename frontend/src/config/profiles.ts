import type { Category, Preferences, Profile } from '../types/data'

// The main selection stays independent of temporary travel and incident filters.
export const profiles = {
  personal: { cs: 'Můj výběr', en: 'My view', show: [] },
  unrest: {
    cs: 'Nepokoje', en: 'Unrest',
    show: ['internal-security', 'violent-crime', 'emergencies', 'civil-protection', 'hybrid-threats', 'infrastructure', 'fact-checking'],
  },
  radiation: {
    cs: 'Radiace', en: 'Radiation',
    show: ['nuclear-safety', 'energy', 'civil-protection', 'preparedness'],
  },
  travel: {
    cs: 'Na cestě', en: 'Travel',
    show: ['travel-safety', 'transport', 'weather-warnings', 'natural-hazards', 'violent-crime', 'emergencies',
      'civil-protection', 'internal-security', 'infrastructure'],
  },
} satisfies Record<Profile, { cs: string; en: string; show: string[] }>

export const profileIds = Object.keys(profiles) as Profile[]
export const defaultHidden = ['weather-warnings', 'transport']

export function hiddenFor(profile: Profile, categories: Category[]) {
  if (profile === 'personal') return defaultHidden
  return categories.filter(c => !profiles[profile].show.includes(c.id)).map(c => c.id)
}

export function switchProfile(prefs: Preferences, profile: Profile, categories: Category[]): Partial<Preferences> {
  if (profile === prefs.profile) return {}
  return {
    profile,
    hiddenCategories: prefs.profileFilters[profile] ?? hiddenFor(profile, categories),
    profileFilters: { ...prefs.profileFilters, [prefs.profile]: prefs.hiddenCategories },
  }
}
