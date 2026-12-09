import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Building2, CalendarClock, GitCompareArrows, Hourglass, Landmark, Network, Table2, UserMinus, type LucideIcon } from 'lucide-react'
import { formatDateFor, formatFteFor, useI18n } from '../i18n/index.ts'
import type { Departure } from '../types.ts'
import type { MandateTracker } from '../utils/mandate.ts'
import type { PersonDisposition } from '../utils/personBalance.ts'
import type { BilateralReconciliation } from '../utils/reconciliation.ts'
import { BalanceCards } from './BalanceCards.tsx'
import { BuyerPanel, type BuyerCockpitData } from './BuyerPanel.tsx'
import { CockpitSection, StatusChip } from './CockpitParts.tsx'
import { URGENCY_TONE, mandateChipText, type CockpitEntity, type MandateMeta, type MandateMetaPatch, type MatrixFilter } from './cockpitView.ts'
import { DeparturesPanel } from './DeparturesPanel.tsx'
import { MandatePanel } from './MandatePanel.tsx'
import { ReconciliationMatrix } from './ReconciliationMatrix.tsx'
import { TsaPanel } from './TsaPanel.tsx'
import { BUTTON_SMALL, CARD } from './ui.ts'

export type { BuyerCockpitData } from './BuyerPanel.tsx'
export type { CockpitEntity, MandateMeta, MandateMetaPatch, MatrixFilter } from './cockpitView.ts'

/** Aufklappbare Abschnitte des Cockpits in der Reihenfolge der Darstellung. */
export type CockpitSectionId = 'tsa' | 'explorer' | 'scenarios' | 'matrix' | 'departures' | 'mandate' | 'buyer'

/** Anfangs geöffnet: TSA, Explorer, Übergangsmandat und Käufer-Niederlassung; Szenario-Vergleich, Matrix und Ausscheiden sind zu. */
const DEFAULT_OPEN_SECTIONS: readonly CockpitSectionId[] = ['tsa', 'explorer', 'mandate', 'buyer']

export interface RestructuringCockpitProps {
  /** Die drei Bilanzen samt TSA-Lebenszyklus: `calculateBilateralReconciliation(input, { transferDate, today }, locale)` */
  reconciliation: BilateralReconciliation
  /** Stichtag, Wahlvorstand und Verlängerung aus den Sitzungsdaten der Bank SE */
  meta: MandateMeta
  /** Fristenwächter: `calculateMandateTracker(meta, today, locale)`; `null` ohne gültigen Stichtag */
  mandate: MandateTracker | null
  /** Auswertungen der Käufer-Niederlassung (Aufbau, § 93, Besitzstand); `null`, solange sie nicht angelegt ist */
  buyer: BuyerCockpitData | null
  /** Erfasste Ausscheidende (`board.departures`) */
  departures: readonly Departure[]
  /** Name des aktiven Szenarios für die Kopfzeile; ohne Angabe entfällt die Zeile */
  scenarioName?: string
  /** Platz für den Organisationsexplorer (die Anwendung bettet `OrgExplorer` ein); ohne Angabe entfällt der Abschnitt */
  explorer?: ReactNode
  /** Platz für den Szenario-Vergleich (`ScenarioComparePanel`); ohne Angabe entfällt der Abschnitt */
  scenarioCompare?: ReactNode
  /** Geöffnete Abschnitte, wenn die Anwendung sie über den Wechsel der Reiter hinweg merken will; sonst verwaltet das Cockpit sie selbst */
  openSections?: readonly CockpitSectionId[]
  onOpenSectionsChange?: (open: readonly CockpitSectionId[]) => void
  /** Stichtag, Wahlvorstand bestellt, Mandat verlängert: schreibt in die Sitzungsdaten der Bank SE; ein gelöschter Stichtag kommt als `transferDate: undefined` */
  onMetaChange: (patch: MandateMetaPatch) => void
  /** Käufer-Niederlassung aus dem Plan der Bank SE anlegen bzw. neu ableiten (Optionen des Übergangs-Exports, Rückfrage vor dem Ersetzen) */
  onCreateBuyer: () => void
  /** Datenstand der Käufer-Niederlassung als XML exportieren */
  onExportBuyer: () => void
  /** Datenstand der Käufer-Niederlassung aus einer XML-Datei laden (Dateiauswahl der Anwendung) */
  onLoadBuyer: () => void
  /** Aufforderung zur internen Stellenausschreibung (§ 93 BetrVG) anzeigen (`buildPostingLetter(...).markdown`) */
  onShowPostingLetter: () => void
  /** Beschlussvorlage 1 (Bank SE) bzw. 2 (Käufer-Niederlassung) anzeigen; ohne Angabe entfallen die Knöpfe */
  onOpenDocument?: (entity: CockpitEntity) => void
  /** Zu den Beschlüssen der Käufer-Niederlassung (§ 99 BetrVG): wechselt zur Käufer-Niederlassung und zum Organigramm; ohne Angabe entfällt der Knopf */
  onShowBuyerDecisions?: () => void
  /** Erfasst einen Kopf des IST als ausscheidend (`recordDeparture`) */
  onAddDeparture: (departure: Departure) => void
  /** Ändert Grund oder Anmerkung eines Eintrags (`updateDeparture`); Anmerkungen kommen beim Verlassen des Felds */
  onUpdateDeparture: (index: number, patch: Partial<Departure>) => void
  onRemoveDeparture: (index: number) => void
  /** Wechselt zum TOM-Designer (TSA-Kapazität, Laufzeit und Mindestbedarf erfassen); ohne Angabe entfallen die Knöpfe */
  onShowTom?: () => void
}

/**
 * Restrukturierungs-Cockpit (dritter Reiter, Projektebene): Kopfzeile mit Stand beider Gesellschaften, Stichtag und Fristenwächter,
 * die drei Bilanzen als Karten und aufklappbare Abschnitte für TSA, Explorer, Szenario-Vergleich, Zuordnungsmatrix, Ausscheiden,
 * Übergangsmandat und Käufer-Niederlassung. Rein darstellend: Alle Zahlen und Texte kommen fertig aus utils/ (die Anwendung ruft
 * die Auswertungen nur auf, solange der Reiter aktiv ist), jede Aktion ist ein Callback.
 *
 * @example
 * const reconciliation = calculateBilateralReconciliation({ bank, buyer, departures, parameters }, { transferDate, today }, locale)
 * <RestructuringCockpit reconciliation={reconciliation} meta={meta} mandate={calculateMandateTracker(meta, today, locale)}
 *   buyer={buyerBoard ? { buildUp, posting, entitlements } : null} departures={departures} explorer={<OrgExplorer … />} … />
 */
export function RestructuringCockpit({
  reconciliation,
  meta,
  mandate,
  buyer,
  departures,
  scenarioName,
  explorer,
  scenarioCompare,
  openSections,
  onOpenSectionsChange,
  onMetaChange,
  onCreateBuyer,
  onExportBuyer,
  onLoadBuyer,
  onShowPostingLetter,
  onOpenDocument,
  onShowBuyerDecisions,
  onAddDeparture,
  onUpdateDeparture,
  onRemoveDeparture,
  onShowTom,
}: RestructuringCockpitProps) {
  const { locale, t } = useI18n()
  const text = t.cockpit
  const id = useId()
  const { persons, capacity, tsa } = reconciliation
  const fte = (value: number) => formatFteFor(value, locale)

  const [ownOpen, setOwnOpen] = useState<readonly CockpitSectionId[]>(DEFAULT_OPEN_SECTIONS)
  const openList = openSections ?? ownOpen
  // Mehrere Meldungen vor dem nächsten Zeichnen (etwa „toggle“ mehrerer Abschnitte) bauen aufeinander auf statt einander zu überschreiben.
  const latestOpen = useRef(openList)
  useEffect(() => {
    latestOpen.current = openList
  })
  const [matrixFilter, setMatrixFilter] = useState<MatrixFilter>('all')
  const [jump, setJump] = useState<{ target: string; seq: number } | null>(null)

  const domId = (section: CockpitSectionId) => `${id}-${section}`
  const dateInputId = `${id}-transfer-date`

  const setSectionOpen = (section: CockpitSectionId, open: boolean) => {
    const current = latestOpen.current
    if (current.includes(section) === open) return
    const next = open ? [...current, section] : current.filter((entry) => entry !== section)
    latestOpen.current = next
    if (openSections === undefined) setOwnOpen(next)
    onOpenSectionsChange?.(next)
  }

  /** Öffnet den Abschnitt und setzt Fokus und Bildlauf dorthin (auf `focusId`, sonst auf die Titelzeile des Abschnitts). */
  const jumpTo = (section: CockpitSectionId, focusId?: string) => {
    setSectionOpen(section, true)
    setJump({ target: focusId ?? domId(section), seq: (jump?.seq ?? 0) + 1 })
  }

  useEffect(() => {
    if (jump === null) return
    const element = document.getElementById(jump.target)
    if (element === null) return
    element.scrollIntoView?.({ block: 'start' })
    const focusable = element instanceof HTMLDetailsElement ? element.querySelector('summary') : element
    focusable?.focus({ preventScroll: true })
  }, [jump])

  const showPersons = (disposition: PersonDisposition) => {
    setMatrixFilter(disposition)
    jumpTo('matrix')
  }

  const section = (
    sectionId: CockpitSectionId,
    icon: LucideIcon,
    title: string,
    content: ReactNode,
    badges?: ReactNode,
  ) => (
    <CockpitSection
      id={domId(sectionId)}
      icon={icon}
      title={title}
      badges={badges}
      open={openList.includes(sectionId)}
      onOpenChange={(open) => setSectionOpen(sectionId, open)}
    >
      {content}
    </CockpitSection>
  )

  const problems = persons.counts.lost + persons.counts.conflict
  const mandatoryCases = buyer?.posting.mandatory.length ?? 0
  const entitlementWarnings = buyer?.entitlements.filter((finding) => finding.severity === 'warning').length ?? 0

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-4">
      <header className={`${CARD} space-y-3 px-4 py-3`}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id={`${id}-title`} className="text-base font-bold">
            {text.header.title}
          </h2>
          {scenarioName !== undefined && scenarioName.trim() !== '' && (
            <p className="text-xs font-semibold text-slate-600">{text.header.scenario(scenarioName)}</p>
          )}
        </div>
        <p className="text-xs leading-relaxed text-slate-600">{text.header.intro}</p>
        <ul aria-label={text.header.status.region} className="flex flex-wrap items-center gap-2">
          <li>
            <StatusChip tone="neutral" icon={Landmark}>
              {text.header.status.bank(persons.istHeads, fte(persons.istFte))}
            </StatusChip>
          </li>
          <li>
            <StatusChip tone={buyer === null ? 'neutral' : 'info'} icon={Building2}>
              {buyer === null
                ? text.header.status.buyerMissing
                : text.header.status.buyer(buyer.buildUp.totalPositions, fte(buyer.buildUp.totalFte))}
            </StatusChip>
          </li>
          <li>
            <StatusChip tone={mandate === null ? 'warn' : 'neutral'} icon={CalendarClock}>
              {mandate === null
                ? text.header.status.transferDateMissing
                : text.header.status.transferDate(formatDateFor(mandate.transferDate, locale))}
              {mandate === null && (
                <button type="button" className={`${BUTTON_SMALL} ml-1`} onClick={() => jumpTo('mandate', dateInputId)} title={text.header.define.title}>
                  {text.header.define.label}
                </button>
              )}
            </StatusChip>
          </li>
          {mandate !== null && (
            <li>
              <StatusChip tone={URGENCY_TONE[mandate.urgency]} title={mandate.text}>
                {mandateChipText(mandate, text.mandate.compact)}
                <span className="sr-only"> ({text.mandate.urgency[mandate.urgency]})</span>
              </StatusChip>
            </li>
          )}
          <li>
            {reconciliation.clean ? (
              <StatusChip tone="ok">{text.header.status.balancesClean}</StatusChip>
            ) : (
              <StatusChip tone="warn">{text.header.status.balancesWarnings(reconciliation.warnings.length)}</StatusChip>
            )}
          </li>
        </ul>
        {mandate !== null && mandate.hint !== null && <p className="text-xs font-semibold text-slate-900">{mandate.hint}</p>}
      </header>

      <BalanceCards persons={persons} capacity={capacity} functions={reconciliation.functions} onShowPersons={showPersons} onShowTom={onShowTom} />

      {section(
        'tsa',
        Hourglass,
        text.sections.tsa,
        <TsaPanel tsa={tsa} onShowTom={onShowTom} />,
        tsa.rows.length === 0 ? (
          <StatusChip tone="neutral">{text.summary.tsaNone}</StatusChip>
        ) : (
          <StatusChip tone="info">{text.summary.tsaBound(fte(tsa.boundNowFte))}</StatusChip>
        ),
      )}

      {explorer !== undefined && section('explorer', Network, text.sections.explorer, explorer)}
      {scenarioCompare !== undefined && section('scenarios', GitCompareArrows, text.sections.scenarios, scenarioCompare)}

      {section(
        'matrix',
        Table2,
        text.sections.matrix,
        <ReconciliationMatrix persons={persons} filter={matrixFilter} onFilterChange={setMatrixFilter} />,
        <>
          <StatusChip tone="neutral">{text.summary.matrixHeads(persons.istHeads)}</StatusChip>
          {problems > 0 && <StatusChip tone="bad">{text.summary.matrixOpen(problems)}</StatusChip>}
        </>,
      )}

      {section(
        'departures',
        UserMinus,
        text.sections.departures,
        <DeparturesPanel
          departures={departures}
          persons={persons}
          onAdd={onAddDeparture}
          onUpdate={onUpdateDeparture}
          onRemove={onRemoveDeparture}
        />,
        <StatusChip tone="neutral">{text.summary.departures(departures.length)}</StatusChip>,
      )}

      {section(
        'mandate',
        CalendarClock,
        text.sections.mandate,
        <MandatePanel meta={meta} tracker={mandate} dateInputId={dateInputId} onMetaChange={onMetaChange} />,
        mandate === null ? (
          <StatusChip tone="neutral">{text.summary.mandateNone}</StatusChip>
        ) : (
          <StatusChip tone={URGENCY_TONE[mandate.urgency]}>{mandateChipText(mandate, text.mandate.compact)}</StatusChip>
        ),
      )}

      {section(
        'buyer',
        Building2,
        text.sections.buyer,
        <BuyerPanel
          buyer={buyer}
          onCreate={onCreateBuyer}
          onExport={onExportBuyer}
          onLoad={onLoadBuyer}
          onShowPostingLetter={onShowPostingLetter}
          onShowDecisions={onShowBuyerDecisions}
          onOpenDocument={onOpenDocument}
        />,
        buyer === null ? (
          <StatusChip tone="neutral">{text.summary.buyerMissing}</StatusChip>
        ) : (
          <>
            <StatusChip tone={mandatoryCases > 0 ? 'bad' : 'ok'}>
              {mandatoryCases > 0 ? text.summary.buyerMandatory(mandatoryCases) : text.summary.buyerClean}
            </StatusChip>
            {entitlementWarnings > 0 && <StatusChip tone="bad">{text.summary.buyerEntitlements(entitlementWarnings)}</StatusChip>}
          </>
        ),
      )}
    </section>
  )
}
