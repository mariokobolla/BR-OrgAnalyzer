import type { Departure, EntityData, MeetingMeta, ScenarioAuthor, ScenarioParameters, UnitTags } from '../types.ts'
import { formatDateFor } from '../i18n/format.ts'
import { shortGrade } from './findingText.ts'
import { formatFte, formatPercent, sumFte } from './fte.ts'
import {
  MANDATE_RED_DAYS,
  MANDATE_YELLOW_DAYS,
  buildPostingMonitor,
  buildUpOverview,
  calculateMandateTracker,
  checkEntitlements,
  entitlementAlarm,
  mandatePreconditions,
  mandatePreconditionsIntro,
  mandateRuleText,
  postingRequestText,
  type BuildUp,
  type EntitlementFinding,
  type MandateTracker,
  type MandateUrgency,
  type PostingMonitor,
} from './mandate.ts'
import {
  PERIMETER_STATUSES,
  STAGE_GATES,
  perimeterLabel,
  pruneUnitTags,
  stageLabel,
  summarizePerimeter,
  untriagedLabel,
  type PerimeterSummary,
} from './perimeter.ts'
import { PERSON_DISPOSITIONS, dispositionLabel, type PersonBalance, type PersonLink } from './personBalance.ts'
import {
  calculateBilateralReconciliation,
  type BilateralReconciliation,
  type CapacityBalance,
  type FunctionBalance,
} from './reconciliation.ts'
import {
  SCENARIO_HEADS_KEYS,
  SCENARIO_KPI_KEYS,
  SCENARIO_KPI_UNITS,
  compareScenarios,
  scenarioDisplayName,
  scenarioMetricLabel,
  type ScenarioComparison,
  type ScenarioInput,
  type ScenarioKpiKey,
  type ScenarioKpiUnit,
} from './scenarios.ts'
import { tsaWarning, type TsaOverview } from './tsa.ts'

/**
 * Abschnitt „Bilanzen & TSA-Restrukturierung“ der Beschlussvorlage (Restrukturierungs-Cockpit) in einer vom Ausgabeformat
 * unabhängigen Form: Markdown, Word und die Druckvorschau stellen dieselben Blöcke dar (siehe `CockpitSection`).
 *
 * - `buildCockpitSection` baut den Abschnitt aus den bereits berechneten Auswertungen (`CockpitDocumentData`),
 * - `assembleCockpitData` ist der Einstieg für die Anwendung: Er rechnet alle Auswertungen aus den Rohdaten des Projekts,
 * - `hasCockpitContent` sagt, ob es etwas zu berichten gibt. Ohne Anlass entfällt der Abschnitt, und die Beschlussvorlage
 *   bleibt Zeichen für Zeichen wie ohne Cockpit.
 *
 * Wie die Beschlussvorlage ist alles deutsch: Die Texte der Auswertungen werden ohne Sprache aufgerufen.
 */

/** Rolle des Dokuments: die Bank SE (Alt-AG, abgebende Gesellschaft) oder die Käufer-Niederlassung (aufnehmender Arbeitgeber). */
export type CockpitRole = 'bank' | 'buyer'

/** Überschrift des Abschnitts je Rolle, ohne Nummer; `sectionTitles` (meetingDocument.ts) stellt die Nummer voran. */
export const COCKPIT_TITLES: Readonly<Record<CockpitRole, string>> = {
  bank: 'Bilanzen & TSA-Restrukturierung (§ 613a BGB, § 21a BetrVG, 36M-TSA)',
  buyer: 'Übergangsmandat und Aufbau der Käufer-Niederlassung (§ 21a BetrVG, § 93 BetrVG, § 613a BGB)',
}

/** Bezeichnung der Zeile des Abschnitts in der Management Summary. */
export const COCKPIT_SUMMARY_LABELS: Readonly<Record<CockpitRole, string>> = {
  bank: 'Restrukturierungs-Cockpit (Bilanzen, TSA, Übergangsmandat)',
  buyer: 'Übergangsmandat und Aufbau der Käufer-Niederlassung',
}

// ---------------------------------------------------------------------------------------------------------------------
// Modell

/** Ausrichtung einer Spalte; Zahlen stehen rechts (Markdown) bzw. zentriert (Word, wie in der TOM-Tabelle). */
export type CockpitAlign = 'left' | 'right' | 'center'

/** Eine Angabe „Bezeichnung: Wert“, z. B. eine Kennzahl. */
export interface CockpitFact {
  label: string
  value: string
}

/**
 * Baustein des Abschnitts:
 * - `heading`: Zwischenüberschrift (ein Teil des Abschnitts, z. B. „Personenbilanz“),
 * - `paragraph`: Absatz; `note` = Erläuterung (kursiv, gedämpft), `strong` = hervorgehoben,
 * - `facts`: Liste von Angaben „Bezeichnung: Wert“,
 * - `bullets`: Aufzählung; mit `checkboxes` zum Ankreuzen (Voraussetzungen, die der Betriebsrat bestätigt),
 * - `warning`: Warnkasten mit einem oder mehreren Absätzen (Wortlaut der Auswertungen, unverändert),
 * - `table`: Tabelle mit Spaltenköpfen; `align` gibt je Spalte die Ausrichtung vor, `total` kennzeichnet die letzte Zeile als Summenzeile.
 */
export type CockpitBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'paragraph'; text: string; style?: 'note' | 'strong' }
  | { kind: 'facts'; items: CockpitFact[] }
  | { kind: 'bullets'; items: string[]; checkboxes?: boolean }
  | { kind: 'warning'; items: string[] }
  | { kind: 'table'; columns: string[]; align: CockpitAlign[]; rows: string[][]; total?: boolean }

/** Der Abschnitt der Beschlussvorlage: Überschrift (ohne Nummer), Zeile für die Management Summary und die Bausteine. */
export interface CockpitSection {
  role: CockpitRole
  title: string
  /** Kernaussagen in einer Zeile für die Management Summary (ohne Verweis auf die Nummer des Abschnitts) */
  summary: CockpitFact
  blocks: CockpitBlock[]
}

/**
 * Die berechneten Auswertungen für den Abschnitt. Die Anwendung erzeugt sie mit `assembleCockpitData`.
 * - Bank SE: `reconciliation` (Personen-, Kapazitäts- und Funktionsbilanz, TSA), `scenarios`, `perimeter`, `mandate`;
 * - Käufer-Niederlassung: `mandate`, `buildUp`, `posting` und `entitlements`.
 */
export interface CockpitDocumentData {
  role: CockpitRole
  /** Die Käufer-Niederlassung ist als eigener Datenstand angelegt */
  hasBuyer?: boolean
  reconciliation: BilateralReconciliation
  /** Vergleich zweier Szenarien (Management-Plan und BR-Gegenentwurf); fehlt ohne zwei Szenarien */
  scenarios?: ScenarioComparison
  /** Perimeter und Reifegrad der Einheiten der Bank SE; fehlt ohne Angaben */
  perimeter?: PerimeterSummary
  /** Fristenwächter des Übergangsmandats; fehlt ohne gültigen Stichtag */
  mandate?: MandateTracker | null
  /** Voraussetzungen des Übergangsmandats (Hinweise zum Bestätigen), siehe `mandatePreconditions` */
  preconditions: readonly string[]
  /** Nur Käufer-Niederlassung: Aufbau am Day 1 und Day 100 */
  buildUp?: BuildUp
  /** Nur Käufer-Niederlassung: Ausschreibungs-Monitor (§ 93 BetrVG) */
  posting?: PostingMonitor
  /** Nur Käufer-Niederlassung: Besitzstands-Radar (§ 613a Abs. 1 BGB) */
  entitlements?: readonly EntitlementFinding[]
}

// ---------------------------------------------------------------------------------------------------------------------
// Hilfen

const TEXT = {
  introBank:
    'Automatische Auswertung der erfassten Daten zum Teilbetriebsübergang (§ 613a BGB): Köpfe und FTE der Bank SE und der ' +
    'Käufer-Niederlassung, Lücken gegenüber dem operativen Mindestbedarf, befristete Übergangsdienstleistung (TSA) und ' +
    'Übergangsmandat (§ 21a BetrVG). Grundlage für Interessenausgleich und Sozialplan (§§ 111, 112 BetrVG); sie ersetzt keine ' +
    'rechtliche Würdigung des Einzelfalls.',
  introBuyer:
    'Automatische Auswertung der erfassten Daten für die Käufer-Niederlassung (Betriebsteil nach § 613a BGB): Frist des ' +
    'Übergangsmandats (§ 21a BetrVG), Aufbau am Day 1 und Day 100, Ausschreibung neu geschaffener Planstellen (§ 93 BetrVG) ' +
    'und Besitzstand der übergehenden Personen (§ 613a Abs. 1 BGB). Sie ersetzt keine rechtliche Würdigung des Einzelfalls.',
  emptyName: 'ohne Bezeichnung',
  none: '–',
} as const

/** Höchstzahl der Personen in einer Aufzählung; weitere ersetzt „… und n weitere“. */
const LIST_LIMIT = 20

function count(amount: number, singular: string, plural: string): string {
  return `${amount} ${amount === 1 ? singular : plural}`
}

/** Zahl mit Vorzeichen für Differenzen: „+1,0“, „−2,0“ (Minuszeichen), „0,0“. */
function signed(value: number, format: (amount: number) => string): string {
  if (value > 0) return `+${format(value)}`
  return value < 0 ? `−${format(-value)}` : format(0)
}

function heading(text: string): CockpitBlock {
  return { kind: 'heading', text }
}

function note(text: string): CockpitBlock {
  return { kind: 'paragraph', text, style: 'note' }
}

function strong(text: string): CockpitBlock {
  return { kind: 'paragraph', text, style: 'strong' }
}

function facts(items: readonly CockpitFact[]): CockpitBlock[] {
  return items.length === 0 ? [] : [{ kind: 'facts', items: [...items] }]
}

function table(
  columns: readonly string[],
  align: readonly CockpitAlign[],
  rows: readonly (readonly string[])[],
  total = false,
): CockpitBlock {
  return { kind: 'table', columns: [...columns], align: [...align], rows: rows.map((row) => [...row]), ...(total ? { total } : {}) }
}

/** Ein Teil des Abschnitts mit Zwischenüberschrift; ohne Inhalt entfällt auch die Überschrift. */
function part(title: string, blocks: readonly CockpitBlock[]): CockpitBlock[] {
  return blocks.length === 0 ? [] : [heading(title), ...blocks]
}

function dated(iso: string): string {
  return formatDateFor(iso)
}

// ---------------------------------------------------------------------------------------------------------------------
// Bank SE: Personenbilanz

function headList(title: string, links: readonly PersonLink[]): CockpitBlock[] {
  if (links.length === 0) return []
  const items = links
    .slice(0, LIST_LIMIT)
    .map((link) => `${link.name} (${link.istNodeId}, ${link.istTitle.trim() || TEXT.emptyName})`)
  if (links.length > LIST_LIMIT) items.push(`… und ${links.length - LIST_LIMIT} weitere`)
  return [strong(title), { kind: 'bullets', items }]
}

function personBlocks(persons: PersonBalance, hasBuyer: boolean): CockpitBlock[] {
  if (persons.istHeads === 0) return []
  // Verbleib und der Fehlerzustand „verloren“ stehen immer da; die übrigen Zustände nur, wenn es sie gibt.
  const shown = PERSON_DISPOSITIONS.filter((disposition) =>
    disposition === 'retained' || disposition === 'lost'
      ? true
      : disposition === 'transferred'
        ? hasBuyer || persons.counts[disposition] > 0
        : persons.counts[disposition] > 0,
  )
  const rows = [
    ...shown.map((disposition) => [
      dispositionLabel(disposition),
      String(persons.counts[disposition]),
      formatFte(persons.fte[disposition]),
    ]),
    ['IST-Köpfe Bank SE', String(persons.istHeads), formatFte(persons.istFte)],
  ]
  const arrivals = persons.arrivals.bank + persons.arrivals.buyer
  const blocks: CockpitBlock[] = [
    note(
      'Jeder interne Kopf des IST der Bank SE hat genau einen Zustand (Erhaltungssatz); gezählt werden Köpfe, nicht FTE ' +
        '(§ 111 BetrVG, § 17 KSchG). Fremdpersonal und Vakanzen zählen nicht.',
    ),
    table(['Zustand', 'Köpfe', 'FTE'], ['left', 'right', 'right'], rows, true),
    ...facts([
      ...(persons.objections > 0
        ? [{ label: 'Widersprüche gegen den Übergang (§ 613a Abs. 6 BGB), in Pool 1', value: String(persons.objections) }]
        : []),
      ...(arrivals > 0
        ? [
            {
              label: 'Zugänge im SOLL ohne IST-Bezug (Einstellungen u. Ä., nicht Teil des Erhaltungssatzes)',
              value: `Bank SE ${persons.arrivals.bank}, Käufer-Niederlassung ${persons.arrivals.buyer}`,
            },
          ]
        : []),
    ]),
  ]
  if (persons.balanced) {
    const all = persons.istHeads === 1 ? 'Der Kopf des IST ist' : `Alle ${persons.istHeads} Köpfe des IST sind`
    blocks.push({
      kind: 'paragraph',
      text: `Erhaltungssatz erfüllt: ${all} zugeordnet; es gibt keine verlorenen Köpfe und keine Doppelzuordnungen.`,
    })
  }
  if (persons.warnings.length > 0) blocks.push({ kind: 'warning', items: [...persons.warnings] })
  blocks.push(
    ...headList('Nicht zugeordnete (verlorene) Köpfe:', persons.lostLinks),
    ...headList('Doppelt zugeordnete Köpfe:', persons.conflictLinks),
  )
  return part('Personenbilanz (Köpfe, Erhaltungssatz)', blocks)
}

// ---------------------------------------------------------------------------------------------------------------------
// Bank SE: Kapazitätsbilanz

/**
 * Die Hinweise der Kapazitätsbilanz ohne die Aussagen zur Stranded Capacity: Sie stehen als Zeile der Tabelle und in der
 * TSA-Auslaufwarnung. `calculateCapacityBalance` reiht die Hinweise so: nicht zugeordnete bzw. zu viel zugeordnete FTE, je Ende
 * der TSA-Laufzeit ein Hinweis zur Stranded Capacity, dann Aufbau oder Fehlbetrag der Käufer-Niederlassung.
 */
function capacityNotes(capacity: CapacityBalance): string[] {
  const first = capacity.unassignedFte === 0 ? 0 : 1
  const last = first + capacity.stranded.byEndMonth.length
  return capacity.warnings.filter((_, index) => index < first || index >= last)
}

function capacityBlocks(capacity: CapacityBalance): CockpitBlock[] {
  const { bank, buyer } = capacity
  if (capacity.istFte === 0 && bank.day1Fte === 0 && buyer.transferFte === 0 && capacity.cutFte === 0) return []
  const hasTsa = bank.tsaFte > 0
  const identity = [
    `Verbleib ${formatFte(bank.keepFte)}`,
    ...(hasTsa ? [`TSA-FTE ${formatFte(bank.tsaFte)}`] : []),
    `Übergang § 613a ${formatFte(buyer.transferFte)}`,
    `Abbau ${formatFte(capacity.cutFte)}`,
  ].join(' + ')
  const buyerFact: CockpitFact[] =
    buyer.transferFte > 0 || buyer.targetFte !== null
      ? [
          {
            label: 'Käufer-Niederlassung',
            value:
              `Übergang ${formatFte(buyer.transferFte)} FTE` +
              (buyer.targetFte === null
                ? ''
                : `; Zielvolumen ${formatFte(buyer.targetFte)} FTE, davon Aufbau über den Übergang hinaus ${formatFte(buyer.buildUpFte)} FTE`),
          },
        ]
      : []
  const lead: CockpitFact[] = [{ label: 'IST-Volumen Bank SE', value: `${formatFte(capacity.istFte)} FTE = ${identity}` }]
  const blocks: CockpitBlock[] = []
  if (hasTsa) {
    const rows = [
      ['Verbleib (dauerhaft)', formatFte(bank.keepFte), formatFte(bank.keepFte)],
      ['TSA-FTE (befristet gebunden)', formatFte(bank.tsaFte), formatFte(0)],
      ...(bank.newFte > 0 ? [['Aufbau', formatFte(bank.newFte), formatFte(bank.newFte)]] : []),
      ['Stellenvolumen Bank SE', formatFte(bank.day1Fte), formatFte(bank.afterTsaFte)],
    ]
    const groups = capacity.stranded.byEndMonth
    const detail =
      groups.length > 1 ? ` (${groups.map(({ month, fte }) => `${formatFte(fte)} FTE nach Monat ${month}`).join('; ')})` : ''
    blocks.push(
      ...facts(lead),
      table(['Bank SE (FTE)', 'Day 1', 'Nach TSA-Ende'], ['left', 'right', 'right'], rows, true),
      ...facts([
        {
          label: 'Stranded Capacity nach TSA-Ende',
          value: `${formatFte(capacity.stranded.fte)} FTE ohne Folgegeschäft in der Bank SE${detail}`,
        },
        ...buyerFact,
      ]),
    )
  } else {
    const parts = bank.newFte > 0 ? ` (Verbleib ${formatFte(bank.keepFte)} + Aufbau ${formatFte(bank.newFte)})` : ''
    blocks.push(
      ...facts([...lead, { label: 'Stellenvolumen Bank SE im SOLL', value: `${formatFte(bank.day1Fte)} FTE${parts}` }, ...buyerFact]),
    )
  }
  const notes = capacityNotes(capacity)
  if (notes.length > 0) blocks.push({ kind: 'warning', items: notes })
  return part(hasTsa ? 'Kapazitätsbilanz (FTE, Day 1 und nach TSA-Ende)' : 'Kapazitätsbilanz (FTE)', blocks)
}

// ---------------------------------------------------------------------------------------------------------------------
// Bank SE: Funktionsbilanz

function functionBlocks(functions: FunctionBalance, hasTsa: boolean): CockpitBlock[] {
  if (functions.recordedCount === 0) return []
  const missing = (gap: number) => (gap > 0 ? formatFte(gap) : TEXT.none)
  const label = (row: FunctionBalance['rows'][number]) => {
    const name = row.name.trim() || row.id
    return row.department.trim() === '' ? name : `${name} (${row.department.trim()})`
  }
  const columns = hasTsa
    ? ['Funktion', 'Mindestbedarf', 'Besetzung Day 1', 'Fehlend Day 1', 'Besetzung nach TSA-Ende', 'Fehlend nach TSA-Ende']
    : ['Funktion', 'Mindestbedarf', 'Besetzung', 'Fehlend']
  const rows = functions.rows.map((row) => [
    label(row),
    formatFte(row.demandFte),
    formatFte(row.assignedDay1Fte),
    missing(row.gapDay1Fte),
    ...(hasTsa ? [formatFte(row.assignedAfterTsaFte), missing(row.gapAfterTsaFte)] : []),
  ])
  const warnings = [...functions.gaps, ...functions.gapsAfterTsa].map(({ text }) => text)
  return part('Funktionsbilanz (operativer Mindestbedarf, FTE)', [
    note(
      'Geplante Kapazität je Funktionsblock im Vergleich mit dem vom Betriebsrat ermittelten operativen Mindestbedarf. ' +
        (hasTsa
          ? 'Besetzt sind am Day 1 Verbleib, TSA-FTE, Übergang und Aufbau, nach dem Ende des TSA Verbleib, Übergang und Aufbau.'
          : 'Besetzt sind Verbleib, Übergang und Aufbau.'),
    ),
    table(columns, ['left', ...columns.slice(1).map((): CockpitAlign => 'right')], rows),
    warnings.length > 0
      ? { kind: 'warning', items: warnings }
      : { kind: 'paragraph', text: 'Alle Funktionen mit erfasstem Mindestbedarf sind durch die geplante Kapazität gedeckt.' },
  ])
}

// ---------------------------------------------------------------------------------------------------------------------
// Bank SE: TSA-Lebenszyklus

function tsaStatusText(tsa: TsaOverview, transferDate: string | undefined): string {
  switch (tsa.status) {
    case 'unscheduled':
      return 'Kein Stichtag erfasst: Der Monatszähler beginnt mit dem Stichtag des Betriebsübergangs (Day 1).'
    case 'planned':
      return transferDate === undefined
        ? 'Phase 1 beginnt mit dem Stichtag des Betriebsübergangs (Day 1).'
        : `Phase 1 beginnt am Stichtag ${dated(transferDate)} (Day 1).`
    case 'active':
      return `Phase 1, Monat ${tsa.currentMonth} von ${tsa.maxMonths}: Derzeit sind ${formatFte(tsa.boundNowFte)} FTE für das TSA gebunden.`
    case 'ended':
      return `Phase 2, Monat ${tsa.currentMonth}: Das TSA ist abgelaufen; ${formatFte(tsa.strandedFte)} FTE sind ohne Folgegeschäft (Stranded Capacity).`
  }
}

function tsaBlocks(tsa: TsaOverview, transferDate: string | undefined): CockpitBlock[] {
  if (tsa.rows.length === 0) return []
  const rows = tsa.rows.map((row) => [
    row.name.trim() || row.id,
    row.department.trim() || TEXT.none,
    formatFte(row.fte),
    String(row.months),
    formatFte(row.fteMonths),
    String(row.freeFromMonth),
  ])
  rows.push(['Summe', '', formatFte(tsa.totalFte), String(tsa.maxMonths), formatFte(tsa.fteMonths), ''])
  const warning = tsaWarning(tsa)
  return part('TSA-Lebenszyklus (Übergangsdienstleistungsvertrag)', [
    ...facts([
      { label: 'Gebundene Kapazität', value: `${formatFte(tsa.totalFte)} FTE in ${count(tsa.rows.length, 'Funktionsblock', 'Funktionsblöcken')}` },
      { label: 'Längste Laufzeit', value: count(tsa.maxMonths, 'Monat', 'Monate') },
      { label: 'Umfang (Kostenindikator)', value: `${formatFte(tsa.fteMonths)} FTE-Monate` },
      { label: 'Stand', value: tsaStatusText(tsa, transferDate) },
    ]),
    table(
      ['Funktionsblock', 'Bereich', 'TSA-FTE', 'Laufzeit (Monate)', 'FTE-Monate', 'Frei ab Monat'],
      ['left', 'left', 'right', 'right', 'right', 'right'],
      rows,
      true,
    ),
    ...(warning === null ? [] : [{ kind: 'warning', items: [warning] } satisfies CockpitBlock]),
  ])
}

// ---------------------------------------------------------------------------------------------------------------------
// Bank SE: Szenario-Vergleich

/** Kennzahlen, die der Vergleich immer zeigt; die übrigen nur, wenn sie in A oder B nicht 0 sind. */
const CORE_KPI_KEYS: readonly ScenarioKpiKey[] = ['istFte', 'keepFte', 'transferFte', 'cutFte']

/** Quote als Prozent; bei der Abweichung von der Zielquote mit Vorzeichen („+27 %“, „−3 %“). */
function percentText(value: number, withSign: boolean): string {
  const percent = formatPercent(Math.abs(value))
  if (Math.round(value * 100) < 0) return `−${percent}`
  return withSign && Math.round(value * 100) > 0 ? `+${percent}` : percent
}

function kpiText(key: ScenarioKpiKey, value: number): string {
  const unit = SCENARIO_KPI_UNITS[key]
  if (unit === 'ratio') return percentText(value, key === 'transferRatioDeviation')
  return unit === 'count' ? String(value) : formatFte(value)
}

/** Differenz B − A; Quoten in Prozentpunkten, wie die angezeigten Prozentwerte sie ergeben. */
function kpiDelta(key: ScenarioKpiKey, a: number, b: number, delta: number): string {
  const unit: ScenarioKpiUnit = SCENARIO_KPI_UNITS[key]
  if (unit === 'ratio') return `${signed(Math.round(b * 100) - Math.round(a * 100), String)} Pp.`
  return signed(delta, unit === 'count' ? String : formatFte)
}

function otherChanges(cell: ScenarioComparison['cells'][number]): string {
  if (cell.a === null || cell.b === null) return ''
  const value = (amount: number | null) => (amount === null ? TEXT.none : formatFte(amount))
  const months = (amount: number | null) => (amount === null ? TEXT.none : String(amount))
  return [
    cell.a.operationalDemandFte === cell.b.operationalDemandFte
      ? ''
      : `Mindestbedarf ${value(cell.a.operationalDemandFte)} → ${value(cell.b.operationalDemandFte)} FTE`,
    cell.a.tsaDurationMonths === cell.b.tsaDurationMonths
      ? ''
      : `TSA-Laufzeit ${months(cell.a.tsaDurationMonths)} → ${months(cell.b.tsaDurationMonths)} Monate`,
  ]
    .filter((text) => text !== '')
    .join('; ')
}

function scenarioBlocks(comparison: ScenarioComparison): CockpitBlock[] {
  const nameA = scenarioDisplayName(comparison.a)
  const nameB = scenarioDisplayName(comparison.b)
  const blocks: CockpitBlock[] = [{ kind: 'bullets', items: [...comparison.summary] }]
  if (comparison.identical) return part('Szenario-Vergleich', blocks)

  const kpiRows: string[][] = []
  // Die Zielquote und die Abweichung davon zeigt der Vergleich nur, wenn ein Szenario eine Zielquote setzt.
  const hasTarget = comparison.kpis.targetTransferRatio.a > 0 || comparison.kpis.targetTransferRatio.b > 0
  for (const key of SCENARIO_KPI_KEYS) {
    const { a, b, delta } = comparison.kpis[key]
    const relevant =
      CORE_KPI_KEYS.includes(key) ||
      (key === 'targetTransferRatio' || key === 'transferRatioDeviation' ? hasTarget : a !== 0 || b !== 0)
    if (!relevant) continue
    kpiRows.push([scenarioMetricLabel(key), kpiText(key, a), kpiText(key, b), kpiDelta(key, a, b, delta)])
  }
  if (comparison.parameters.a.tsaMonths !== comparison.parameters.b.tsaMonths) {
    const { a, b } = comparison.parameters
    kpiRows.push([
      scenarioMetricLabel('tsaMonths'),
      String(a.tsaMonths),
      String(b.tsaMonths),
      signed(b.tsaMonths - a.tsaMonths, String),
    ])
  }
  if (comparison.heads !== undefined) {
    for (const key of SCENARIO_HEADS_KEYS) {
      const { a, b, delta } = comparison.heads[key]
      if (a !== 0 || b !== 0) kpiRows.push([scenarioMetricLabel(key), String(a), String(b), signed(delta, String)])
    }
  }
  blocks.push(
    table(['Kennzahl', `A: ${nameA}`, `B: ${nameB}`, 'Differenz B − A'], ['left', 'right', 'right', 'right'], kpiRows),
  )

  const changed = comparison.cells.filter((cell) => cell.changed)
  if (changed.length > 0) {
    const withTsa = comparison.cells.some((cell) => (cell.a?.tsaFte ?? 0) > 0 || (cell.b?.tsaFte ?? 0) > 0)
    const withOther = changed.some((cell) => otherChanges(cell) !== '')
    const columns = [
      'Funktionsblock (Differenz B − A in FTE)',
      'Verbleib',
      ...(withTsa ? ['TSA-FTE'] : []),
      'Übergang',
      'Abbau',
      'Aufbau',
      ...(withOther ? ['Weitere Änderungen'] : []),
    ]
    const rows = changed.map((cell) => {
      const presence = cell.presence === 'onlyA' ? ' (nur in A)' : cell.presence === 'onlyB' ? ' (nur in B)' : ''
      const name = cell.name.trim() || cell.id
      const label = cell.department.trim() === '' ? name : `${name} (${cell.department.trim()})`
      return [
        `${label}${presence}`,
        signed(cell.delta.sollKeepFte, formatFte),
        ...(withTsa ? [signed(cell.delta.tsaFte, formatFte)] : []),
        signed(cell.delta.sollTransferFte, formatFte),
        signed(cell.delta.sollCutFte, formatFte),
        signed(cell.delta.sollNewFte, formatFte),
        ...(withOther ? [otherChanges(cell)] : []),
      ]
    })
    const align: CockpitAlign[] = columns.map((_, index) =>
      index === 0 || (withOther && index === columns.length - 1) ? 'left' : 'right',
    )
    blocks.push(table(columns, align, rows))
  }
  return part('Szenario-Vergleich (Differenz = B − A)', blocks)
}

// ---------------------------------------------------------------------------------------------------------------------
// Bank SE: Perimeter-Triage

function perimeterBlocks(perimeter: PerimeterSummary): CockpitBlock[] {
  const buckets = [
    ...PERIMETER_STATUSES.map((status) => ({ label: perimeterLabel(status), entry: perimeter[status] })),
    { label: untriagedLabel(), entry: perimeter.untriaged },
  ].filter(({ entry }) => entry.positions > 0)
  if (buckets.length === 0) return []
  const rows = buckets.map(({ label, entry }) => [
    label,
    String(entry.units),
    String(entry.positions),
    formatFte(entry.fte),
    String(entry.heads),
  ])
  // „Einheiten“ lassen sich nicht aufsummieren: Eine Einheit ohne eigene Triage zählt bei der Triage des Vorfahren nicht mit.
  rows.push([
    'Summe',
    '',
    String(buckets.reduce((total, { entry }) => total + entry.positions, 0)),
    formatFte(sumFte(buckets.map(({ entry }) => entry.fte))),
    String(buckets.reduce((total, { entry }) => total + entry.heads, 0)),
  ])
  const stages = STAGE_GATES.filter((stage) => perimeter.stages[stage] > 0).map((stage) => ({
    label: stageLabel(stage),
    value: count(perimeter.stages[stage], 'Einheit', 'Einheiten'),
  }))
  return part('Perimeter-Triage und Reifegrad', [
    note(
      'Triage und Reifegrad (Stage-Gate) gelten je Einheit (Teilbaum) und werden an untergeordnete Einheiten vererbt, bis diese ' +
        'eine eigene Angabe tragen. Einheiten: Führungsstellen mit eigener Triage bzw. – bei „nicht triagiert“ – ohne wirksame Triage.',
    ),
    table(['Perimeter', 'Einheiten', 'Stellen', 'FTE', 'Köpfe'], ['left', 'right', 'right', 'right', 'right'], rows, true),
    ...(stages.length > 0 ? [strong('Reifegrad der Einheiten:')] : []),
    ...facts(stages),
  ])
}

// ---------------------------------------------------------------------------------------------------------------------
// Übergangsmandat (§ 21a BetrVG)

const URGENCY_TEXT: Readonly<Record<MandateUrgency, string>> = {
  green: `grün (mehr als ${MANDATE_YELLOW_DAYS} Tage)`,
  yellow: `gelb (${MANDATE_RED_DAYS + 1} bis ${MANDATE_YELLOW_DAYS} Tage)`,
  red: `rot (höchstens ${MANDATE_RED_DAYS} Tage)`,
  expired: 'abgelaufen',
}

function mandateBlocks(mandate: MandateTracker, preconditions: readonly string[]): CockpitBlock[] {
  const end = `${dated(mandate.endDate)}${
    mandate.extended
      ? ' (durch Vereinbarung um sechs Monate verlängert, höchstens zwölf Monate)'
      : ' (spätestens sechs Monate nach dem Stichtag)'
  }`
  const blocks: CockpitBlock[] = [
    strong(mandate.text),
    ...facts([
      { label: 'Stichtag (Day 1)', value: dated(mandate.transferDate) },
      { label: 'Fristende', value: end },
      { label: 'Ampel', value: URGENCY_TEXT[mandate.urgency] },
      { label: 'Wahlvorstand', value: mandate.electionCommitteeAppointed ? 'bestellt' : 'noch nicht bestellt' },
    ]),
    ...(mandate.hint === null ? [] : [{ kind: 'warning', items: [mandate.hint] } satisfies CockpitBlock]),
    note(mandateRuleText()),
  ]
  if (preconditions.length > 0) {
    blocks.push({ kind: 'paragraph', text: mandatePreconditionsIntro() }, { kind: 'bullets', items: [...preconditions], checkboxes: true })
  }
  return part('Übergangsmandat (§ 21a BetrVG)', blocks)
}

// ---------------------------------------------------------------------------------------------------------------------
// Käufer-Niederlassung: Aufbau, Ausschreibung, Besitzstand

function buildUpBlocks(buildUp: BuildUp): CockpitBlock[] {
  if (buildUp.totalPositions === 0) return []
  const { day1, day100 } = buildUp
  const rows = [
    [
      'Day 1',
      String(day1.positions),
      formatFte(day1.fte),
      `${count(day1.heads, 'Kopf', 'Köpfe')} auf Stellen, ${count(day1.proposals, 'Besetzungsvorschlag', 'Besetzungsvorschläge')}`,
    ],
    ['Day 100', String(day100.positions), formatFte(day100.fte), 'über die interne Ausschreibung zu besetzen (§ 93 BetrVG)'],
    ['Gesamt', String(buildUp.totalPositions), formatFte(buildUp.totalFte), ''],
  ]
  return part('Aufbau der Käufer-Niederlassung (Day 1 und Day 100)', [
    note(
      'Day 1: Planstellen mit Stelleninhabern oder Besetzungsvorschlägen aus dem Betriebsübergang. Day 100: die verbleibenden ' +
        'Vakanzen; eine teilbesetzte Stelle zählt zu Day 1 und mit ihrem freien Teil zu Day 100.',
    ),
    table(['Zeitpunkt', 'Planstellen', 'FTE', 'Anmerkung'], ['left', 'right', 'right', 'left'], rows, true),
  ])
}

function postingBlocks(posting: PostingMonitor): CockpitBlock[] {
  if (posting.cases.length === 0) return []
  const blocks: CockpitBlock[] = []
  if (posting.mandatory.length > 0) {
    blocks.push(
      { kind: 'warning', items: [postingRequestText(posting.mandatoryPositions)] },
      ...facts([{ label: 'Zu besetzende Kapazität der Pflichtfälle', value: `${formatFte(posting.mandatoryFte)} FTE` }]),
      table(
        ['Stelle', 'Bezeichnung', 'Abteilung', 'Grade', 'Standort', 'Offene Kapazität (FTE)', 'Hinweis'],
        ['left', 'left', 'left', 'left', 'left', 'right', 'left'],
        posting.mandatory.map((entry) => [
          entry.nodeId,
          entry.title || TEXT.emptyName,
          entry.department || TEXT.none,
          shortGrade(entry.grade),
          entry.location || TEXT.none,
          formatFte(entry.uncoveredFte),
          [entry.partVacant ? 'Teilvakanz' : '', entry.proposals.length > 0 ? 'Rest nach Besetzungsvorschlag' : '']
            .filter((text) => text !== '')
            .join(', '),
        ]),
      ),
    )
  } else {
    blocks.push({ kind: 'paragraph', text: 'Keine Pflichtfälle: Alle freien Planstellen sind durch Besetzungsvorschläge gedeckt.' })
  }
  if (posting.covered.length > 0) {
    blocks.push({
      kind: 'paragraph',
      text:
        `${count(posting.covered.length, 'Planstelle ist', 'Planstellen sind')} durch Besetzungsvorschläge aus dem Betriebsübergang ` +
        '(§ 613a BGB) gedeckt und nicht Gegenstand der Aufforderung.',
    })
  }
  return part('Ausschreibungs-Monitor (§ 93 BetrVG)', blocks)
}

function entitlementBlocks(findings: readonly EntitlementFinding[]): CockpitBlock[] {
  if (findings.length === 0) return []
  const warnings = findings.filter((finding) => finding.severity === 'warning').length
  const infos = findings.length - warnings
  const person = (finding: EntitlementFinding) =>
    finding.personnelNumber === undefined ? finding.person : `${finding.person} [${finding.personnelNumber}]`
  const summary = [
    warnings > 0 ? `${count(warnings, 'Warnung', 'Warnungen')} (Eingruppierung oder Arbeitszeit unterschritten)` : '',
    infos > 0 ? `${count(infos, 'Hinweis', 'Hinweise')} (Stellenbezeichnung oder Standort abweichend)` : '',
  ]
    .filter((text) => text !== '')
    .join(', ')
  return part('Besitzstand der übergehenden Personen (§ 613a Abs. 1 BGB)', [
    ...(warnings > 0 ? [{ kind: 'warning', items: [entitlementAlarm()] } satisfies CockpitBlock] : []),
    note(`${count(findings.length, 'Person', 'Personen')} mit Abweichung gegenüber der bisherigen Stelle in der Bank SE: ${summary}.`),
    table(
      ['Person', 'Bisherige Stelle', 'Stelle bei der Käufer-Niederlassung', 'Unterschiede', 'Einordnung'],
      ['left', 'left', 'left', 'left', 'left'],
      findings.map((finding) => [
        person(finding),
        finding.istNodeId,
        `${finding.buyerNodeId}${finding.viaProposal ? ' (Besetzungsvorschlag)' : ''}`,
        finding.detail,
        finding.severity === 'warning' ? 'Warnung' : 'Hinweis',
      ]),
    ),
  ])
}

// ---------------------------------------------------------------------------------------------------------------------
// Abschnitt

/**
 * Gibt es etwas zu berichten? Bank SE: TSA-Kapazität oder erfasster Mindestbedarf im TOM, zwei Szenarien, Perimeter-Angaben,
 * ein Stichtag (Übergangsmandat) oder eine angelegte Käufer-Niederlassung. Käufer-Niederlassung: ein Stichtag oder Planstellen
 * im SOLL. Ohne Anlass gibt es keinen Abschnitt; Bestandsdaten ohne diese Angaben ergeben dieselbe Beschlussvorlage wie bisher.
 */
export function hasCockpitContent(data: CockpitDocumentData): boolean {
  const mandate = data.mandate ?? null
  if (data.role === 'buyer') return mandate !== null || (data.buildUp?.totalPositions ?? 0) > 0
  const { tsa, functions } = data.reconciliation
  return (
    tsa.rows.length > 0 ||
    functions.recordedCount > 0 ||
    data.scenarios !== undefined ||
    data.perimeter !== undefined ||
    mandate !== null ||
    data.hasBuyer === true
  )
}

function bankBlocks(data: CockpitDocumentData): CockpitBlock[] {
  const { persons, capacity, functions, tsa } = data.reconciliation
  const mandate = data.mandate ?? null
  return [
    ...personBlocks(persons, data.hasBuyer === true),
    ...capacityBlocks(capacity),
    ...functionBlocks(functions, tsa.rows.length > 0),
    ...tsaBlocks(tsa, mandate?.transferDate),
    ...(data.scenarios === undefined ? [] : scenarioBlocks(data.scenarios)),
    ...(data.perimeter === undefined ? [] : perimeterBlocks(data.perimeter)),
    ...(mandate === null ? [] : mandateBlocks(mandate, data.preconditions)),
  ]
}

function buyerBlocks(data: CockpitDocumentData): CockpitBlock[] {
  const mandate = data.mandate ?? null
  return [
    ...(mandate === null ? [] : mandateBlocks(mandate, data.preconditions)),
    ...(data.buildUp === undefined ? [] : buildUpBlocks(data.buildUp)),
    ...(data.posting === undefined ? [] : postingBlocks(data.posting)),
    ...(data.entitlements === undefined ? [] : entitlementBlocks(data.entitlements)),
  ]
}

/** Kernaussagen für die Management Summary, durch „; “ getrennt. */
function summaryText(data: CockpitDocumentData): string {
  const mandate = data.mandate ?? null
  const parts: string[] = []
  if (data.role === 'bank') {
    const { persons, tsa, functions } = data.reconciliation
    if (persons.istHeads > 0) {
      const deviations = [
        persons.counts.lost > 0 ? count(persons.counts.lost, 'verlorener Kopf', 'verlorene Köpfe') : '',
        persons.counts.conflict > 0 ? count(persons.counts.conflict, 'Doppelzuordnung', 'Doppelzuordnungen') : '',
      ].filter((text) => text !== '')
      parts.push(
        deviations.length === 0
          ? `Personenbilanz ausgeglichen (${count(persons.istHeads, 'Kopf', 'Köpfe')})`
          : `Personenbilanz mit Abweichung (${deviations.join(', ')})`,
      )
    }
    if (tsa.rows.length > 0) parts.push(`TSA ${formatFte(tsa.totalFte)} FTE bis Monat ${tsa.maxMonths}`)
    if (functions.recordedCount > 0) {
      parts.push(
        functions.gaps.length > 0
          ? `${count(functions.gaps.length, 'Funktion', 'Funktionen')} unter dem Mindestbedarf`
          : 'Mindestbedarf der Funktionen gedeckt',
      )
    }
    if (data.scenarios !== undefined) {
      // Ohne die Namen der Szenarien: Sie sind Eingaben des Nutzers und stehen nur in den maskierten Tabellen des Abschnitts.
      const { cells, identical } = data.scenarios
      const changed = cells.filter((cell) => cell.changed).length
      parts.push(
        identical
          ? 'Szenarien stimmen überein'
          : changed === 0
            ? 'Szenarien weichen in den Planungsparametern ab'
            : `Szenarien weichen in ${changed} von ${cells.length} ${cells.length === 1 ? 'Funktionsblock' : 'Funktionsblöcken'} ab`,
      )
    }
    const { perimeter } = data
    const triaged = perimeter === undefined ? 0 : PERIMETER_STATUSES.reduce((total, status) => total + perimeter[status].units, 0)
    if (triaged > 0) parts.push(`Perimeter-Triage: ${count(triaged, 'Einheit', 'Einheiten')} triagiert`)
  } else {
    const { buildUp, posting, entitlements } = data
    if (buildUp !== undefined && buildUp.totalPositions > 0) {
      parts.push(
        `${count(buildUp.totalPositions, 'Planstelle', 'Planstellen')} (${formatFte(buildUp.totalFte)} FTE), ` +
          `Day 1: ${buildUp.day1.positions}, Day 100: ${buildUp.day100.positions}`,
      )
    }
    if (posting !== undefined && posting.mandatory.length > 0) {
      parts.push(`${count(posting.mandatory.length, 'Pflichtfall', 'Pflichtfälle')} zur Ausschreibung (§ 93 BetrVG)`)
    }
    const warnings = (entitlements ?? []).filter((finding) => finding.severity === 'warning').length
    if (warnings > 0) parts.push(`${count(warnings, 'Warnung', 'Warnungen')} zum Besitzstand (§ 613a Abs. 1 BGB)`)
  }
  if (mandate !== null) parts.push(mandate.text)
  return parts.length === 0 ? 'Auswertung der erfassten Daten' : parts.join('; ')
}

/**
 * Baut den Abschnitt aus den berechneten Auswertungen; `null`, wenn es nichts zu berichten gibt (`hasCockpitContent`) oder kein
 * Baustein Inhalt hat. Jeder Teil erscheint nur mit Inhalt:
 * - Bank SE: Personenbilanz, Kapazitätsbilanz (Day 1 und nach TSA-Ende), Funktionsbilanz, TSA-Lebenszyklus, Szenario-Vergleich,
 *   Perimeter-Triage, Übergangsmandat;
 * - Käufer-Niederlassung: Übergangsmandat, Aufbau (Day 1 / Day 100), Ausschreibungs-Monitor, Besitzstand.
 */
export function buildCockpitSection(data: CockpitDocumentData): CockpitSection | null {
  if (!hasCockpitContent(data)) return null
  const parts = data.role === 'bank' ? bankBlocks(data) : buyerBlocks(data)
  if (parts.length === 0) return null
  return {
    role: data.role,
    title: COCKPIT_TITLES[data.role],
    summary: { label: COCKPIT_SUMMARY_LABELS[data.role], value: summaryText(data) },
    blocks: [note(data.role === 'bank' ? TEXT.introBank : TEXT.introBuyer), ...parts],
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Einstieg für die Anwendung

/** Ein Szenario des Projekts: wie `ScenarioInput` (siehe `scenarioInputs` in scenarios.ts), optional mit dem Urheber. */
export type CockpitScenario = ScenarioInput & { author?: ScenarioAuthor }

/** Rohdaten des Projekts für `assembleCockpitData`. */
export interface CockpitAssemblyInput {
  /** Rolle des Dokuments: das Board, dessen Beschlussvorlage entsteht */
  role: CockpitRole
  /** Bank SE: IST, SOLL, Pool und TOM des aktiven Szenarios */
  bank: EntityData
  /** Käufer-Niederlassung; `null` bzw. fehlend, solange sie nicht angelegt ist */
  buyer?: EntityData | null
  departures?: readonly Departure[]
  /** Parameter des aktiven Szenarios (Standard-Laufzeit des TSA, Zielquote); ohne Angabe gelten 36 Monate */
  parameters?: ScenarioParameters
  /** Alle Szenarien der Bank SE (siehe `scenarioInputs`: das aktive trägt das TOM des Boards) */
  scenarios?: readonly CockpitScenario[]
  /** Perimeter und Reifegrad der Einheiten der Bank SE */
  unitTags?: UnitTags
  /** Stichtag, Wahlvorstand und Verlängerung des Übergangsmandats (Sitzungsdaten der Bank SE) */
  meta?: Pick<MeetingMeta, 'transferDate' | 'electionCommitteeAppointed' | 'mandateExtended'>
  /** Heutiges Datum (ISO, JJJJ-MM-TT): Monatszähler des TSA und Tage des Übergangsmandats */
  today: string
}

function authorOf(scenario: CockpitScenario): ScenarioAuthor | undefined {
  if (scenario.author !== undefined) return scenario.author
  // Kennungen, die `nextScenarioId` vergibt: mgmt_proposal, mgmt_proposal_2 … bzw. br_alternative, br_alternative_2 …
  if (scenario.id.startsWith('mgmt_')) return 'management'
  return scenario.id.startsWith('br_') ? 'works_council' : undefined
}

/**
 * Die beiden Szenarien des Vergleichs: das erste des Managements (A) und das erste des Betriebsrats (B), wenn es beide gibt –
 * der Urheber ist `author`, sonst aus der Kennung abgeleitet (`mgmt_…`, `br_…`). Sonst die ersten beiden Szenarien der Liste.
 * `undefined` bei weniger als zwei Szenarien.
 */
export function pickScenarioPair(scenarios: readonly CockpitScenario[]): [CockpitScenario, CockpitScenario] | undefined {
  const management = scenarios.find((scenario) => authorOf(scenario) === 'management')
  const council = scenarios.find((scenario) => authorOf(scenario) === 'works_council')
  if (management !== undefined && council !== undefined) return [management, council]
  return scenarios.length >= 2 ? [scenarios[0], scenarios[1]] : undefined
}

/**
 * Einstieg für die Anwendung: Rechnet aus den Rohdaten des Projekts alle Auswertungen des Abschnitts. Das Ergebnis geht als
 * `DocumentOptions.cockpit` an den Export der Beschlussvorlage (Markdown, Word, Vorschau); ohne Anlass (`hasCockpitContent`)
 * bleibt die Vorlage unverändert, die Anwendung kann die Daten also stets mitgeben.
 *
 * - immer: `reconciliation` (`calculateBilateralReconciliation` mit Stichtag und heutigem Datum), `mandate`
 *   (`calculateMandateTracker`) und die Voraussetzungen des Übergangsmandats;
 * - Rolle `bank`: `scenarios` (Management-Plan gegen BR-Gegenentwurf, sonst die ersten beiden Szenarien, mit den Köpfen aus dem
 *   IST der Bank SE; siehe `pickScenarioPair`) und `perimeter` (`summarizePerimeter` mit `pruneUnitTags`: Angaben zu Stellen,
 *   die es nicht mehr gibt, zählen nicht);
 * - Rolle `buyer`: `buildUp`, `posting` (aus dem SOLL der Käufer-Niederlassung) und `entitlements`
 *   (`checkEntitlements`: IST der Bank SE gegen SOLL der Käufer-Niederlassung).
 * Reine Berechnung: Das heutige Datum kommt als Parameter. Die Auswertungen gelten für den ganzen Datenstand: Bei Exporten eines
 * Ausschnitts (Fokus, Teil-XML) lässt die Anwendung `cockpit` weg.
 */
export function assembleCockpitData(input: CockpitAssemblyInput): CockpitDocumentData {
  const { role, bank, today } = input
  const buyer = input.buyer ?? null
  const meta = input.meta ?? {}
  const reconciliation = calculateBilateralReconciliation(
    {
      bank,
      buyer,
      ...(input.departures === undefined ? {} : { departures: input.departures }),
      ...(input.parameters === undefined ? {} : { parameters: input.parameters }),
    },
    { ...(meta.transferDate === undefined ? {} : { transferDate: meta.transferDate }), today },
  )
  const mandate = calculateMandateTracker(meta, today)
  const common = {
    role,
    hasBuyer: buyer !== null,
    reconciliation,
    preconditions: mandatePreconditions(),
    ...(mandate === null ? {} : { mandate }),
  }
  if (role === 'buyer') {
    const buyerSoll = buyer?.soll ?? []
    return {
      ...common,
      buildUp: buildUpOverview(buyerSoll),
      posting: buildPostingMonitor(buyerSoll),
      entitlements: checkEntitlements(bank.ist, buyerSoll),
    }
  }
  const pair = pickScenarioPair(input.scenarios ?? [])
  const tags = pruneUnitTags(input.unitTags ?? {}, bank.ist)
  return {
    ...common,
    ...(pair === undefined ? {} : { scenarios: compareScenarios(pair[0], pair[1], { ist: bank.ist }) }),
    ...(Object.keys(tags).length === 0 ? {} : { perimeter: summarizePerimeter(bank.ist, tags) }),
  }
}
