import { BadgeCheck, BookOpen, ExternalLink, Landmark, Scale } from 'lucide-react'
import { useUi } from '../../components/context'
import { EventRows } from '../../components/EventRows'
import { Empty, PageHeading, PanelHeading, SourceLink } from '../../components/Ui'
import type { Dataset } from '../../types/data'

const ministry = 'https://mv.gov.cz/zakon-o-nakladani-se-zbranemi-v-nekt-pripadech-ovlivnujicich-vnitrni-poradek-nebo-bezpecnost-cr'
const accreditationList = 'https://mv.gov.cz/documents/seznamakreditovanychosobdlezakonac14-2021k27-02-2025?disposition=attachment'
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

export function Szs({ data }: { data: Dataset }) {
  const { locale, t, text } = useUi()
  const news = data.events.filter(event => event.category === 'state-reserves' || event.category === 'legislation')
  return <>
    <PageHeading title={text('Stanovené zálohy státu', 'Designated state reserves')} description={text(
      'Veřejný přehled právních předpisů, institucionálních informací a akreditací.',
      'Public overview of legal texts, institutional information, and accreditation.',
    )} />
    <div className="resource-grid">{resources.map(({ icon: Icon, href, cs, en, desc }) =>
      <a key={href} className="panel resource-card" href={href} target="_blank" rel="noopener noreferrer">
        <span className="metric-icon"><Icon size={20} /></span>
        <div><h2>{text(cs, en)}</h2><p>{desc[locale === 'cs' ? 0 : 1]}</p></div>
        <ExternalLink size={16} aria-hidden="true" />
      </a>)}</div>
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
