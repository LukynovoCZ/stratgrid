import { BookOpen, Database, MapPin, ShieldCheck } from 'lucide-react'
import { useUi } from '../../components/context'
import { PageHeading, PanelHeading, SourceLink, VerificationBadge } from '../../components/Ui'
import { asset } from '../../services/data'
import type { Verification } from '../../types/data'

const explanations: [Verification, string, string][] = [
  ['OFFICIAL', 'Příslušná instituce zveřejnila konkrétní oznámení nebo potvrdila dané tvrzení.', 'The competent institution issued the specific notice or confirmed the claim.'],
  ['CORROBORATED', 'Stejné tvrzení potvrzují dva nezávislé zdroje.', 'Two independent origins support the same claim.'],
  ['SINGLE_SOURCE', 'Pro daný záznam je dostupný jeden zdroj.', 'The record has one available source.'],
  ['UNVERIFIED', 'K tvrzení zatím chybí nezávislé potvrzení.', 'Independent confirmation for the claim is pending.'],
  ['DISPUTED', 'Ke stejnému tvrzení existují rozporné podklady.', 'Evidence conflicts on the same claim.'],
  ['REFUTED', 'Důvěryhodné podklady konkrétní tvrzení vyvracejí.', 'Credible evidence refutes the specific claim.'],
  ['UNKNOWN', 'Dostupné podklady stav ověření neurčují.', 'Available evidence does not establish a verification state.'],
]

export function Methods() {
  const { t, text } = useUi()
  return <>
    <PageHeading title={t('methods')} description={t('subtitle')} />
    <div className="brief-grid">
      <section className="panel prose-panel">
        <PanelHeading title={text('Ověřování informací', 'Verification')} icon={<ShieldCheck size={18} />} />
        <ul className="method-list">{explanations.map(([level, cs, en]) =>
          <li key={level}><VerificationBadge value={level} /><p>{text(cs, en)}</p></li>)}</ul>
      </section>
      <div className="stack">
        <section className="panel prose-panel">
          <PanelHeading title={t('coverage')} icon={<Database size={18} />} />
          <div><p>{text(
            'STRATGRID sleduje vybrané veřejné zdroje. Pokrytí se liší podle oblasti a tématu. Poslední validní záznamy zůstávají dostupné při výpadku s údajem o stáří. Závažnost popisuje konkrétní událost. Celkový stav UNKNOWN znamená nedostatek podkladů k hodnocení.',
            'STRATGRID monitors selected public sources. Coverage varies by location and topic. Valid records remain available during outages with a freshness indication. Severity is specific to each event. UNKNOWN indicates insufficient evidence for an overall assessment.',
          )}</p></div>
        </section>
        <section className="panel prose-panel">
          <PanelHeading title={t('uncertainty')} icon={<MapPin size={18} />} />
          <div><p>{text(
            'České události a výstrahy používají doložená správní území. Zprávy z Německa lze zobrazit na úrovni spolkové země. Značka označuje správní oblast. U přírodních jevů uvádíme polohu a přesnost ze zdroje.',
            'Czech reports and warnings use documented administrative areas. German reports can use federal states. A marker represents an administrative area. Natural hazards use the source-reported location and precision.',
          )}</p>
            <SourceLink href="https://ags.cuzk.gov.cz/arcgis/rest/services/RUIAN/MapServer">ČÚZK / RÚIAN</SourceLink></div>
        </section>
        <section className="panel prose-panel">
          <PanelHeading title={t('about')} icon={<BookOpen size={18} />} />
          <div><p>{t('officialService')}</p><p>{t('savedLocal')}</p>
            <a className="text-link" href={asset('api/v1/status.json')}>{text('Stav dat v JSON', 'JSON data status')}</a>
          </div>
        </section>
      </div>
    </div>
  </>
}
