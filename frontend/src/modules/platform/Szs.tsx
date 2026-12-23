import { BadgeCheck, BookOpen, CalendarDays, ExternalLink, Landmark, Scale } from 'lucide-react'
import { useUi } from '../../components/context'
import { EventRows } from '../../components/EventRows'
import { Empty, EventTime, PageHeading, PanelHeading, SourceLink } from '../../components/Ui'
import { hour, httpsLink, millis, pragueDay, time } from '../../services/data'
import type { Dataset } from '../../types/data'
import { assessedShootingArchive } from './assessedShootingArchive'

const ministry = 'https://mv.gov.cz/zakon-o-nakladani-se-zbranemi-v-nekt-pripadech-ovlivnujicich-vnitrni-poradek-nebo-bezpecnost-cr'
const accreditationList = 'https://mv.gov.cz/documents/seznamakreditovanychosobdlezakonac14-2021k27-02-2025?disposition=attachment'
const accreditationIntervalDays = 14
const accreditationListDate = '2026-08-11'
const featuredAccreditationHolder = { name: 'Česká zbrojovka a.s.', ico: '46345965' }
const otherAccreditationHolders: { name: string; ico: string; sortName?: string }[] = [
  { name: 'AWIW Střelnice Brno s.r.o.', ico: '07902328' },
  { name: 'Petr Blažek', ico: '87544237', sortName: 'Blažek' },
  { name: 'ČSS, z.s. – sportovně střelecký klub FERUS', ico: '08108269' },
  { name: 'DEFATAS, z.s.', ico: '09899103' },
  { name: 'HARD TASK TRAINING s.r.o.', ico: '07530757' },
  { name: 'Mgr. Josef Kosiec', ico: '06489206', sortName: 'Kosiec' },
  { name: 'Bc. Lumír Němec', ico: '16053591', sortName: 'Němec' },
  { name: 'Mgr. Jindřich Petřík', ico: '88672247', sortName: 'Petřík' },
  { name: 'Shooting Service s.r.o.', ico: '08526532' },
  { name: 'WarZone s.r.o.', ico: '06271146' },
]
const accreditationHolders = [featuredAccreditationHolder, ...otherAccreditationHolders.toSorted((left, right) =>
  (left.sortName ?? left.name).localeCompare(right.sortName ?? right.name, 'cs'))]

const resources = [
  { icon: Landmark, href: ministry, cs: 'Ministerstvo vnitra', en: 'Ministry of the Interior',
    desc: ['Přehled systému, veřejná stanoviska a metodické materiály.', 'Overview of the system, public positions, and guidance.'] },
  { icon: Scale, href: 'https://e-sbirka.gov.cz/sb/2021/14', cs: 'Zákon č. 14/2021 Sb.', en: 'Act No. 14/2021',
    desc: ['Právní rámec systému v e-Sbírce.', 'Statutory framework in the official collection.'] },
  { icon: BookOpen, href: 'https://e-sbirka.gov.cz/sb/2021/255', cs: 'Nařízení vlády č. 255/2021 Sb.', en: 'Government Regulation No. 255/2021',
    desc: ['Prováděcí právní předpis v e-Sbírce.', 'Implementing regulation in the official collection.'] },
  { icon: BadgeCheck, href: accreditationList, cs: 'Seznam držitelů akreditací (PDF)', en: 'List of accredited entities (PDF)',
    desc: ['Úplný přehled pro ověření akreditace přímo u Ministerstva vnitra.', 'Complete register for checking accreditation with the Ministry of the Interior.'] },
  { icon: Landmark, href: 'https://mv.gov.cz/soubor/informace-pro-zadatele-o-vydani-akreditace-podle-zakona-c-14-2021-sb-o-nakladani-se-zbranemi-v-nekterych-pripadech-ovlivnujicich-vnitrni-poradek-nebo-bezpecnost-ceske-republiky.aspx',
    cs: 'Akreditace a veřejné podklady', en: 'Accreditation and public materials',
    desc: ['Ministerstvo vnitra zveřejňuje postup pro žadatele o akreditaci.', 'The ministry publishes accreditation information for applicants.'] },
] as const

const preparedness = [
  { cs: ['Nouzové zásoby', 'cs/nouzove-zasoby'], en: ['Emergency supplies', 'en/emergency-supplies'] },
  { cs: ['Výpadek elektřiny', 'cs/bez-elektriny'], en: ['Power outage', 'en/power-outage'] },
  { cs: ['Evakuace', 'cs/evakuace'], en: ['Evacuation', 'en/evacuation'] },
  { cs: ['První pomoc', 'cs/prvni-pomoc'], en: ['First aid', 'en/first-aid'] },
] as const

const legalResources = [
  ['https://archiv.mv.gov.cz/soubor/zbrojni-prukaz-po-1-lednu-2026.aspx', 'Ministerstvo vnitra · přechod na zbrojní oprávnění a lhůty', 'Ministry of the Interior · transition and deadlines'],
  ['https://e-sbirka.gov.cz/sb/2024/90', 'e-Sbírka · zákon č. 90/2024 Sb.', 'Official collection · Act No. 90/2024'],
  ['https://gunlex.cz/o-lex/kdo-jsme', 'LEX · informace o spolku', 'LEX · association overview'],
  ['https://ligalibe.cz/o-nas/o-organizaci/', 'LIGA LIBE · informace o spolku', 'LIGA LIBE · association overview'],
] as const

export function Szs({ data }: { data: Dataset }) {
  const { locale, now, t, text } = useUi()
  const register = data.status.accreditation
  const holdersHeading = text('Držitelé akreditací', 'Accreditation holders')
  const archiveHeading = text('Hodnocené střelby – archiv', 'Assessed shooting events archive')
  const checkInterval = accreditationIntervalDays * 24 * hour
  const nextCheck = register?.last_attempt_at ? millis(register.last_attempt_at) + checkInterval : null
  const freshRegister = register?.available && now - millis(register.last_checked_at) <= checkInterval + 6 * hour
  const news = data.events.filter(event => event.category === 'state-reserves' || event.category === 'legislation')
  const today = pragueDay(new Date(now))
  const archive = accreditationHolders.flatMap(({ name, ico }) => {
    const organizer = assessedShootingArchive[ico]
    if (!organizer) return []
    const dates = [
      ...organizer.held.map(record => ({ ...record, held: true })),
      ...(organizer.announced ?? []).map(record => ({ ...record, held: false })),
    ].filter(record => (record.lastDate ?? record.date) < today)
      .toSorted((left, right) => right.date.localeCompare(left.date))
    return dates.length ? [{ name, ico, reference: organizer.reference, dates }] : []
  })
  const missingDates = accreditationHolders.filter(({ ico }) => !archive.some(organizer => organizer.ico === ico))
  return <>
    <PageHeading title={text('Stanovené zálohy státu', 'Designated state reserves')} description={text(
      'Veřejný přehled právních předpisů, institucionálních informací a akreditací.',
      'Public overview of legal texts, institutional information, and accreditation.',
    )} />
    <div className="resource-grid">{resources.map(({ icon: Icon, href, cs, en, desc }) =>
      <a key={href} className="panel resource-card" href={httpsLink(href === accreditationList ? register?.url ?? href : href)}
        target="_blank" rel="noopener noreferrer">
        <span className="metric-icon"><Icon size={20} /></span>
        <div><h2>{text(cs, en)}</h2><p>{desc[locale === 'cs' ? 0 : 1]}</p></div>
        <ExternalLink size={16} aria-hidden="true" />
      </a>)}</div>
    <section className="panel prose-panel page-section">
      <PanelHeading title={text('Stav seznamu akreditací', 'Accreditation register status')} icon={<BadgeCheck size={18} />} />
      <div>
        <p>{text(`Automatická kontrola oficiálního dokumentu Ministerstva vnitra jednou za ${accreditationIntervalDays} dní.`,
          `The official Ministry of the Interior document is checked automatically every ${accreditationIntervalDays} days.`)}</p>
        {register?.last_checked_at && <p>{text('Poslední úspěšná kontrola dokumentu', 'Last successful document check')} · <EventTime value={register.last_checked_at} /></p>}
        {register?.last_attempt_at && !register.available && <p role="status">
          {text('Poslední kontrola se nezdařila', 'The last check failed')} · <EventTime value={register.last_attempt_at} />.
          {' '}{text('Web ministerstva i PDF mohou být dočasně nedostupné.',
            'The ministry website and PDF may be temporarily unavailable.')}
        </p>}
        {nextCheck !== null && Number.isFinite(nextCheck) && <p>{nextCheck > now
          ? <>{text('Další kontrola nejdříve', 'Next check no earlier than')} · <EventTime value={new Date(nextCheck).toISOString()} /></>
          : text('Čeká se na další kontrolu při sběru dat.', 'A new check is due at the next collection.')}</p>}
        {register?.change_detected_at && <p>{text('Změna dokumentu zjištěna', 'Document change detected')} · <EventTime value={register.change_detected_at} /></p>}
        {!freshRegister && <p>{text('Aktuálnost seznamu ověř přímo u ministerstva.', 'Check the Ministry site for the latest register.')}</p>}
        <div className="source-check-links">
          <SourceLink href={ministry}>{text('Seznam na webu Ministerstva vnitra', 'Register on the Ministry website')}</SourceLink>
          {!freshRegister && <SourceLink href={register?.url ?? accreditationList}>
            {text('Poslední známý odkaz na PDF', 'Last known PDF link')}
          </SourceLink>}
        </div>
      </div>
    </section>
    <section className="panel prose-panel page-section" aria-label={holdersHeading}>
      <PanelHeading title={holdersHeading} icon={<Landmark size={18} />} />
      <div>
        <p>{text('Výpis podle seznamu Ministerstva vnitra k datu', 'Based on the Ministry of the Interior register as of')}{' '}
          <time dateTime={accreditationListDate}>{time(accreditationListDate, locale, { dateStyle: 'long' })}</time>.</p>
        <p>{text('Odkazy vedou na záznamy v registru ARES podle IČO.', 'Links open ARES business register results by identification number.')}</p>
        <ul className="accreditation-holders">{accreditationHolders.map(({ name, ico }) =>
          <li key={ico}>
            <SourceLink href={`https://ares.gov.cz/ekonomicke-subjekty?ico=${ico}`}>{name}</SourceLink>
            <span className="muted">{text('IČO', 'ID')} {ico}</span>
          </li>)}</ul>
      </div>
    </section>
    <section className="panel prose-panel page-section" aria-label={archiveHeading}>
      <PanelHeading title={archiveHeading} icon={<CalendarDays size={18} />} />
      <div>
        <p>{text('Termíny vycházejí ze zveřejněných výsledků a dřívějších oznámení pořadatelů.',
          'Dates are based on published results and earlier notices from organizers.')}</p>
        {archive.length > 0 && <ul className="assessed-shooting-archive">{archive.map(({ name, ico, reference, dates }) =>
          <li key={ico}>
            <h3>{name}</h3>
            <p>{text('Zdroj', 'Source')} · <cite>{reference}</cite></p>
            <ul className="assessed-shooting-dates" aria-label={text('Termíny', 'Dates')}>{dates.map(({ date, lastDate, held }) =>
              <li key={date}>
                <time dateTime={date}>{time(date, locale, { dateStyle: 'medium' })}</time>
                {lastDate && <> – <time dateTime={lastDate}>{time(lastDate, locale, { dateStyle: 'medium' })}</time></>}
                <span className="muted">{' · '}{held ? text('Proběhlo', 'Held') :
                  text('Vyhlášeno, konání nedoloženo', 'Announced, occurrence unconfirmed')}</span>
              </li>)}
            </ul>
          </li>)}</ul>}
        {missingDates.length > 0 && <p className="assessed-shooting-note">{text(
          'Nemám informace o pořádaných hodnocených střelbách u těchto subjektů.',
          'No information on dates is available for the following organizations.',
        )}{' '}{new Intl.ListFormat(locale, { type: 'conjunction' }).format(missingDates.map(({ name }) => name))}.</p>}
      </div>
    </section>
    <section className="panel prose-panel page-section">
      <PanelHeading title={text('Právní informace pro držitele zbrojního oprávnění', 'Legal information for existing licence holders')}
        icon={<Scale size={18} />} />
      <div>
        <p>{text('Úřední informace k přechodu na elektronické oprávnění a lhůtám doplňují odkazy na dva oborové spolky.',
          'Official guidance on the transition to electronic licences and deadlines is listed alongside two associations.')}</p>
        <ul className="legal-resource-links">{legalResources.map(([url, cs, en]) =>
          <li key={url}><SourceLink href={url}>{text(cs, en)}</SourceLink></li>)}</ul>
      </div>
    </section>
    <section className="panel page-section">
      <PanelHeading title={text('Legislativa a aktuality', 'Legislation and updates')} icon={<Scale size={18} />} />
      {news.length ? <EventRows data={data} events={news} /> : <Empty>{text(
        'V dostupném datovém snímku nejsou doloženy nové relevantní změny.',
        'The current data snapshot contains no verified relevant updates.',
      )}</Empty>}
    </section>
    <section className="panel prose-panel page-section">
      <PanelHeading title={text('Krizová připravenost', 'Emergency preparedness')} />
      <div><p>{text('Oficiální příručka 72 hodin od Ministerstva vnitra a HZS ČR.', 'Official 72 Hours guide from the Ministry of the Interior and the fire service.')}</p>
        <ul className="preparedness-links">{preparedness.map(({ [locale]: [label, path] }) =>
          <li key={path}><SourceLink href={`https://www.72h.gov.cz/${path}`}>{label}</SourceLink></li>)}</ul>
      </div>
    </section>
  </>
}
