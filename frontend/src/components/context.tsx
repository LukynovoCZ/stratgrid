import { createContext, useCallback, useContext, type ReactNode } from 'react'
import { strings, type TranslationKey } from '../locales/strings'
import type { EventRecord, Preferences } from '../types/data'

export interface UiState {
  preferences: Preferences
  update: (preferences: Partial<Preferences>) => void
  reset: () => void
  now: number
  generation?: string
  selectEvent: (event: EventRecord) => void
}

const Context = createContext<UiState | null>(null)

export function UiProvider({ value, children }: { value: UiState; children: ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useUi() {
  const ui = useContext(Context)
  if (!ui) throw new Error('UI context is unavailable')
  const locale = ui.preferences.locale
  const t = useCallback((key: TranslationKey) => strings[locale][key], [locale])
  const text = useCallback((cs: string, en: string) => locale === 'cs' ? cs : en, [locale])
  return { ...ui, locale, t, text }
}
