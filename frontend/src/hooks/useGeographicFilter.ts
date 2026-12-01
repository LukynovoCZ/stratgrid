import { useState } from 'react'
import { europeanCountries, scopeIncludes } from '../services/data'
import type { Scope } from '../types/data'

function scopeForCountry(country: string): Scope {
  if (country === 'CZ' || country === 'DE' || country === 'SK') return country
  return europeanCountries.has(country) ? 'EU' : 'WORLD'
}

export function useGeographicFilter(initialScope: Scope, countryParam?: string | null) {
  const initialCountry = countryParam && /^[A-Z]{2}$/.test(countryParam) ? countryParam : ''
  const [scope, setScope] = useState(() => initialCountry && !scopeIncludes(initialScope, initialCountry)
    ? scopeForCountry(initialCountry) : initialScope)
  const [country, setCountry] = useState(initialCountry)

  return {
    scope,
    country,
    czechArea: scope === 'CZ' || country === 'CZ',
    changeScope(next: Scope) {
      setScope(next)
      if (country && !scopeIncludes(next, country)) setCountry('')
    },
    changeCountry(next: string) {
      setCountry(next)
      if (next && !scopeIncludes(scope, next)) setScope(scopeForCountry(next))
    },
    matches(code: string | null) {
      return scopeIncludes(scope, code) && (!country || country === code)
    },
  }
}
