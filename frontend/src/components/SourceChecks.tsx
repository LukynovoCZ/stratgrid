import { useUi } from './context'
import { SourceLink } from './Ui'
import { routeLink } from '../hooks/useRoute'
import { europeanCountries } from '../services/data'
import type { DataSource, Scope } from '../types/data'
import './sourceChecks.css'

// Keep these public, human-readable links usable even if dashboard.json fails.
const resources = {
  ct24: ['https://ct24.ceskatelevize.cz/', 'ČT24', 'ČT24'],
  ard: ['https://www.tagesschau.de/inland/regional/', 'ARD · tagesschau', 'ARD · tagesschau'],
  euronews: ['https://www.euronews.com/news/europe', 'Euronews', 'Euronews'],
  chmi: ['https://vystrahy-cr.chmi.cz/', 'Výstrahy ČHMÚ', 'ČHMÚ warnings'],
  shmu: ['https://www.shmu.sk/sk/?page=987', 'Výstrahy SHMÚ', 'SHMÚ warnings'],
  bund: ['https://warnung.bund.de/meldungen', 'Výstrahy v Německu · BBK', 'German warnings · BBK'],
  meteoalarm: ['https://www.meteoalarm.org/en/live/', 'Evropa · MeteoAlarm', 'Europe · MeteoAlarm'],
  gdacs: ['https://www.gdacs.org/', 'Svět · GDACS', 'World · GDACS'],
  radio: ['https://zelenavlna.rozhlas.cz/', 'Zelená vlna ČRo', 'Czech Radio traffic news'],
  traffic: ['https://mapy.com/cs/dopravni', 'Doprava · Mapy.com', 'Traffic · Mapy.com'],
  police: ['https://policie.gov.cz/dopravni-informace/', 'Dopravní mapa Policie ČR', 'Czech Police traffic map'],
  nukib: ['https://nukib.gov.cz/cs/infoservis/aktuality', 'Aktuality NÚKIB', 'NÚKIB updates'],
  monras: ['https://sujb.gov.cz/aplikace/monras/?lng=cs_CZ', 'SÚJB · MonRaS', 'SÚJB · MonRaS'],
  suro: ['https://rmu.suro.cz/vysledky-mereni', 'Měření SÚRO', 'SÚRO readings'],
  paa: ['https://monitoring.paa.gov.pl/maps-portal/', 'Polsko · PAA', 'Poland · PAA'],
} as const

type Resource = keyof typeof resources
const alternatives: Partial<Record<string, Resource[]>> = {
  'chmi-cap': ['chmi', 'meteoalarm'],
  'meteoalarm-sk': ['shmu', 'meteoalarm'],
  srti: ['radio', 'traffic'],
  nukib: ['nukib'],
  'sujb-monras': ['suro'],
}

export function CheckLinks({ links }: { links: Resource[] }) {
  const { text } = useUi()
  return <span className="source-check-links">{links.map(id => {
    const [href, cs, en] = resources[id]
    return <SourceLink key={id} href={href}>{text(cs, en)}</SourceLink>
  })}</span>
}

export function WarningLinks({ area }: { area: string }) {
  const links: Resource[] = area === 'CZ' ? ['chmi', 'meteoalarm']
    : area === 'SK' ? ['shmu', 'meteoalarm']
      : area === 'DE' ? ['bund', 'meteoalarm']
        : area === 'EU' || europeanCountries.has(area) ? ['meteoalarm']
          : area === 'WORLD' ? ['gdacs', 'meteoalarm'] : ['gdacs']
  return <CheckLinks links={links} />
}

export function AlternativeLinks({ source }: { source: DataSource }) {
  const links = alternatives[source.id]
  if (!links) return null
  return <CheckLinks links={links} />
}

export function CoverageLinks({ issues, scope }: { issues: DataSource[]; scope: Scope }) {
  const { preferences, text } = useUi()
  const relevant = issues.filter(source => {
    if (source.default_category && preferences.hiddenCategories.includes(source.default_category)) return false
    return scope === 'WORLD' || source.coverage.includes(scope) ||
      (scope === 'EU' && source.coverage.some(code => europeanCountries.has(code)))
  })
  if (!relevant.length) return null
  return <div className="source-checks coverage-links">
    <strong>{text('Neúplná data · ověřit u zdroje', 'Incomplete data · check at source')}</strong>
    {relevant.slice(0, 3).map(source => {
      const shortcut = source.id === 'sujb-monras' ? 'monras' : alternatives[source.id]?.[0]
      return shortcut ? <CheckLinks key={source.id} links={[shortcut]} />
        : <SourceLink key={source.id} href={source.homepage}>{source.short_name}</SourceLink>
    })}
    {relevant.length > 3 && <a className="text-link" href={routeLink('sources', { filter: 'issues' })}>
      {text('Další zdroje', 'More sources')}
    </a>}
  </div>
}

export function IndependentChecks() {
  const { text } = useUi()
  return <div className="source-checks">
    <strong>{text('Ověřit přímo u zdrojů', 'Check the original sources')}</strong>
    <CheckLinks links={['chmi', 'bund', 'meteoalarm', 'monras', 'radio', 'nukib', 'gdacs', 'ct24', 'ard', 'euronews']} />
  </div>
}
