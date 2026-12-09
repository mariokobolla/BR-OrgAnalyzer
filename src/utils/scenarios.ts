import type {
  OrgTree,
  RestructuringScenario,
  ScenarioAuthor,
  ScenarioParameters,
  TomCapability,
} from '../types.ts'
import { TEXTS } from '../i18n/areas/scenarioText.ts'
import { formatFteFor, formatPercentFor } from '../i18n/format.ts'
import type { Locale } from '../i18n/locale.ts'
import { roundFte, sumFte } from './fte.ts'
import { calculateCapacityBalance, calculateFunctionBalance } from './reconciliation.ts'
import { capabilityHeads, summarizeTom } from './tom.ts'
import { DEFAULT_TSA_MONTHS, MAX_TSA_INPUT_MONTHS, computeTsaOverview, demandOf, tsaFteOf, tsaMonthsOf } from './tsa.ts'

/**
 * Szenarien: Ein Szenario ist eine vollständige TOM-Planung (Funktionsblöcke mit Verbleib, TSA, Übergang, Abbau, Aufbau und
 * Mindestbedarf) samt Parametern, z. B. der Management-Plan oder der Gegenentwurf des Betriebsrats. Das Board (board.ts) hält
 * mehrere Szenarien parallel; das aktive Szenario ist zugleich das TOM des Boards. Die Änderungen dafür (anlegen, wechseln,
 * ändern, löschen) stehen in board.ts, weil sie zum Rückgängig-Verlauf gehören.
 *
 * Diese Datei ist das reine Modell: Vorgaben und Prüfungen der Parameter, Kennungen und Namen, Zugriffe auf das aktive
 * Szenario und der Vergleich zweier Szenarien Zelle für Zelle (`compareScenarios`). Sie verändert nichts und kennt das Board
 * nur als Form (`activeScenario`, `scenarioInputs`). Alle FTE-Summen laufen über Hundertstel (fte.ts). Die Texte stehen im
 * Bereich `scenarioText` der Wörterbücher; die Beschlussvorlage ruft ohne Sprache auf und erhält stets Deutsch.
 */

/** Die beiden Urheber eines Szenarios in der Reihenfolge der Auswahl. */
export const SCENARIO_AUTHORS: readonly ScenarioAuthor[] = ['management', 'works_council']

/** Parameter eines neuen Szenarios ohne Angabe: 36 Monate TSA-Laufzeit, keine Zielquote. Wer sie übernimmt, kopiert sie. */
export const DEFAULT_SCENARIO_PARAMETERS: ScenarioParameters = Object.freeze({
  tsaMonths: DEFAULT_TSA_MONTHS,
  targetTransferRatio: 0,
})

export function isScenarioAuthor(value: unknown): value is ScenarioAuthor {
  return SCENARIO_AUTHORS.includes(value as ScenarioAuthor)
}

/** Gültige Standard-Laufzeit des TSA: ganze Monate von 1 bis `MAX_TSA_INPUT_MONTHS` (120). */
export function isValidTsaMonths(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_TSA_INPUT_MONTHS
}

/** Gültige Ziel-Übergangsquote: eine Zahl von 0 bis 1. */
export function isValidTransferRatio(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
}

/** Vorgeschlagener Name eines neuen Szenarios: „Management-Plan“ bzw. „BR-Gegenentwurf“ (in der Sprache beim Anlegen). */
export function scenarioDefaultName(author: ScenarioAuthor, locale: Locale = 'de'): string {
  return TEXTS[locale].defaultName[author]
}

/** Bezeichnung des Urhebers: „Management“ bzw. „Betriebsrat“. */
export function scenarioAuthorLabel(author: ScenarioAuthor, locale: Locale = 'de'): string {
  return TEXTS[locale].author[author]
}

const ID_BASES: Readonly<Record<ScenarioAuthor, string>> = {
  management: 'mgmt_proposal',
  works_council: 'br_alternative',
}

/**
 * Nächste freie Kennung eines neuen Szenarios: `mgmt_proposal` bzw. `br_alternative`, danach `<Kennung>_2`, `<Kennung>_3` …
 * Die Kennung hängt vom Urheber ab, nie von der Sprache oder vom Namen.
 */
export function nextScenarioId(scenarios: readonly RestructuringScenario[], author: ScenarioAuthor): string {
  const taken = new Set(scenarios.map((scenario) => scenario.id))
  const base = ID_BASES[author]
  if (!taken.has(base)) return base
  for (let number = 2; ; number++) {
    const id = `${base}_${number}`
    if (!taken.has(id)) return id
  }
}

/**
 * Das TOM in der Form eines Szenarios: `RestructuringScenario.tom` ist als veränderliche Liste deklariert, das TOM des Boards
 * als schreibgeschützte. Beide teilen sich dieselbe Liste, solange das Szenario aktiv ist (Invariante des Boards); gelesen
 * wird sie nur, geändert nie (jede Änderung erzeugt eine neue Liste).
 */
export function asScenarioTom(tom: readonly TomCapability[]): TomCapability[] {
  return tom as TomCapability[]
}

/** Tiefe Kopie eines TOM: Änderungen an der Kopie lassen das Original unberührt (und umgekehrt). */
export function copyTom(tom: readonly TomCapability[]): TomCapability[] {
  return structuredClone(asScenarioTom(tom))
}

/** Die Form des Boards, die dieses Modul liest; `Board` (board.ts) erfüllt sie. */
export interface ScenarioHolder {
  tom: readonly TomCapability[]
  scenarios?: readonly RestructuringScenario[]
  activeScenarioId?: string
}

/**
 * Das aktive Szenario mit dem TOM des Boards (das des Boards ist maßgeblich); `undefined`, solange es keine Szenarien gibt.
 * Stimmt das TOM des Szenarios mit dem des Boards überein (Regelfall), ist es das Szenario selbst.
 */
export function activeScenario(board: ScenarioHolder): RestructuringScenario | undefined {
  const scenario = board.scenarios?.find((candidate) => candidate.id === board.activeScenarioId)
  if (scenario === undefined) return undefined
  return scenario.tom === board.tom ? scenario : { ...scenario, tom: asScenarioTom(board.tom) }
}

/** Ein Szenario in der Form, die der Vergleich liest. */
export interface ScenarioInput {
  id: string
  name: string
  tom: readonly TomCapability[]
  parameters: ScenarioParameters
}

/** Alle Szenarien des Boards als Eingabe für `compareScenarios`; das aktive mit dem TOM des Boards. Leer ohne Szenarien. */
export function scenarioInputs(board: ScenarioHolder): ScenarioInput[] {
  return (board.scenarios ?? []).map((scenario) => ({
    id: scenario.id,
    name: scenario.name,
    tom: scenario.id === board.activeScenarioId ? board.tom : scenario.tom,
    parameters: scenario.parameters,
  }))
}

// ---------------------------------------------------------------------------------------------------------------------
// Vergleich zweier Szenarien

/** Ein Wert in Szenario A und B und seine Differenz `delta` = B − A. */
export interface ScenarioMetric {
  a: number
  b: number
  delta: number
}

/**
 * Kennzahlen der Bank SE je Szenario (Reihenfolge der Tabelle): IST-, Verbleib-, TSA-, Übergangs-, Abbau- und Aufbau-FTE, das
 * Stellenvolumen am Tag 1 (Verbleib + TSA + Aufbau) und nach dem TSA (Verbleib + Aufbau), die Stranded Capacity (= TSA-FTE),
 * der TSA-Umfang in FTE-Monaten (FTE × Laufzeit, Kostenindikator), die Funktionen unter dem Mindestbedarf am Tag 1 (Zahl und
 * fehlende FTE), die Funktionsblöcke mit nicht ausgeglichener Summe sowie die Übergangsquote (Übergang / IST) mit Ziel und
 * Abweichung (Quote − Ziel).
 */
export const SCENARIO_KPI_KEYS = [
  'istFte',
  'keepFte',
  'tsaFte',
  'transferFte',
  'cutFte',
  'newFte',
  'day1Fte',
  'afterTsaFte',
  'strandedFte',
  'tsaFteMonths',
  'gapCount',
  'gapFte',
  'unbalancedCount',
  'transferRatio',
  'targetTransferRatio',
  'transferRatioDeviation',
] as const

export type ScenarioKpiKey = (typeof SCENARIO_KPI_KEYS)[number]

/** Einheit einer Kennzahl: FTE, FTE-Monate, Anzahl oder Quote (Anteil von 0 bis 1). */
export type ScenarioKpiUnit = 'fte' | 'fteMonths' | 'count' | 'ratio'

export const SCENARIO_KPI_UNITS: Readonly<Record<ScenarioKpiKey, ScenarioKpiUnit>> = {
  istFte: 'fte',
  keepFte: 'fte',
  tsaFte: 'fte',
  transferFte: 'fte',
  cutFte: 'fte',
  newFte: 'fte',
  day1Fte: 'fte',
  afterTsaFte: 'fte',
  strandedFte: 'fte',
  tsaFteMonths: 'fteMonths',
  gapCount: 'count',
  gapFte: 'fte',
  unbalancedCount: 'count',
  transferRatio: 'ratio',
  targetTransferRatio: 'ratio',
  transferRatioDeviation: 'ratio',
}

/** Kennzahlen zu den Köpfen (nur mit IST im Vergleich), jeweils als Anzahl. */
export const SCENARIO_HEADS_KEYS = ['istHeads', 'cutHeads', 'transferHeads'] as const

export type ScenarioHeadsKey = (typeof SCENARIO_HEADS_KEYS)[number]

/** Bezeichnung einer Kennzahl (Zeile der Tabelle) bzw. des Parameters `tsaMonths` in der Sprache `locale`. */
export function scenarioMetricLabel(key: ScenarioKpiKey | ScenarioHeadsKey | 'tsaMonths', locale: Locale = 'de'): string {
  return TEXTS[locale].kpi[key]
}

/** Die verglichenen Angaben eines Funktionsblocks (nach Kennung zugeordnet) in der Reihenfolge der Tabelle. */
export const SCENARIO_CELL_FIELDS = [
  'sollKeepFte',
  'tsaFte',
  'sollTransferFte',
  'sollCutFte',
  'sollNewFte',
  'operationalDemandFte',
  'tsaDurationMonths',
] as const

export type ScenarioCellField = (typeof SCENARIO_CELL_FIELDS)[number]

/**
 * Die Angaben eines Funktionsblocks in einem Szenario. `operationalDemandFte` ist `null`, solange der Mindestbedarf nicht erfasst
 * ist (0 ist eine gültige Erfassung); `tsaDurationMonths` ist die wirksame Laufzeit (eigene Angabe, sonst Standard des Szenarios)
 * und `null` ohne TSA-Kapazität. Als Differenz (`ScenarioCellComparison.delta`) bedeutet `null`: nicht vergleichbar, weil die
 * Angabe in A oder B fehlt.
 */
export interface ScenarioCellValues {
  sollKeepFte: number
  tsaFte: number
  sollTransferFte: number
  sollCutFte: number
  sollNewFte: number
  operationalDemandFte: number | null
  tsaDurationMonths: number | null
}

/** `both`: der Funktionsblock steht in beiden Szenarien, `onlyA` / `onlyB`: nur in A bzw. nur in B. */
export type ScenarioPresence = 'both' | 'onlyA' | 'onlyB'

/** Ein Funktionsblock im Vergleich (Zuordnung nach `TomCapability.id`). */
export interface ScenarioCellComparison {
  id: string
  /** Bezeichnung und Abteilung des Blocks in B, sonst in A */
  name: string
  department: string
  presence: ScenarioPresence
  /** Angaben in A bzw. B; `null`, wo es den Block nicht gibt */
  a: ScenarioCellValues | null
  b: ScenarioCellValues | null
  /**
   * Differenz B − A. Fehlt der Block in einem Szenario, zählt er dort mit 0 FTE (die Summe der Differenzen ergibt so die der
   * Kennzahlen); Mindestbedarf und Laufzeit sind dann, wie bei einer fehlenden Angabe, `null`.
   */
  delta: ScenarioCellValues
  /** Block nur in einem Szenario oder mindestens eine der verglichenen Angaben (`SCENARIO_CELL_FIELDS`) unterscheidet sich */
  changed: boolean
}

/** Differenz der FTE-Mengen eines Funktionsblocks bzw. einer Abteilung (B − A). */
export interface ScenarioFteDelta {
  sollKeepFte: number
  tsaFte: number
  sollTransferFte: number
  sollCutFte: number
  sollNewFte: number
}

/** Eine betroffene Abteilung: Sie hat mindestens einen Funktionsblock mit Unterschied. */
export interface ScenarioDepartmentChange {
  /** Name der Abteilung; leer für Funktionsblöcke ohne Abteilung */
  department: string
  /** Kennungen der Funktionsblöcke der Abteilung mit Unterschied */
  capabilityIds: string[]
  /** Summe der FTE-Differenzen (B − A) dieser Blöcke */
  delta: ScenarioFteDelta
}

/**
 * Köpfe im Vergleich (nur mit IST): Anhaltswerte nach der Zuordnung „Bestand vorläufig fortschreiben“ (`capabilityHeads`),
 * keine Auswahl von Personen. Das Arbeitsrecht zählt Köpfe, nicht FTE (§ 111 BetrVG, § 17 KSchG).
 */
export interface ScenarioHeadsComparison {
  istHeads: ScenarioMetric
  cutHeads: ScenarioMetric
  transferHeads: ScenarioMetric
  /** Von Abbau oder Übergang sind mehr Köpfe als FTE betroffen (Teilzeit), je Szenario */
  exceedsFte: { a: boolean; b: boolean }
}

/**
 * Ergebnis von `compareScenarios`: Szenario B im Vergleich zu Szenario A. Alle Differenzen sind B − A.
 *
 * - `kpis`: Kennzahl (`SCENARIO_KPI_KEYS`) → Wert in A, in B und Differenz.
 * - `cells`: alle Funktionsblöcke beider Szenarien (nach Kennung; erst die von A in der Reihenfolge von A, dann die nur in B).
 * - `heads`: nur mit `context.ist`.
 * - `departments`: Abteilungen mit mindestens einem Funktionsblock mit Unterschied, in der Reihenfolge der Blöcke.
 * - `identical`: keine Unterschiede in den Funktionsblöcken, den Kennzahlen und den Parametern (Namen zählen nicht).
 * - `parameters`: die wirksamen Parameter beider Szenarien (eine ungültige Laufzeit gilt als 36 Monate, eine ungültige Zielquote
 *   als 0); `changed`, wenn Standard-Laufzeit oder Zielquote abweichen.
 * - `summary`: wenige Sätze in der Sprache `locale` (bei `identical` ein Satz).
 */
export interface ScenarioComparison {
  a: { id: string; name: string }
  b: { id: string; name: string }
  identical: boolean
  parameters: { a: ScenarioParameters; b: ScenarioParameters; changed: boolean }
  kpis: Record<ScenarioKpiKey, ScenarioMetric>
  cells: ScenarioCellComparison[]
  heads?: ScenarioHeadsComparison
  departments: ScenarioDepartmentChange[]
  summary: string[]
}

/** Quoten rechnen mit vier Nachkommastellen (hundertstel Prozent), damit Differenzen keine Gleitkomma-Artefakte tragen. */
function roundRatio(value: number): number {
  return Math.round(value * 10000) / 10000
}

/** Kein „−0“: Es gilt für Tests und Anzeige wie 0. */
function clean(value: number): number {
  return value === 0 ? 0 : value
}

function metric(a: number, b: number, unit: ScenarioKpiUnit): ScenarioMetric {
  const delta = unit === 'fte' || unit === 'fteMonths' ? sumFte([b, -a]) : unit === 'ratio' ? roundRatio(b - a) : b - a
  return { a, b, delta: clean(delta) }
}

function mapKeys<Key extends string, Value>(keys: readonly Key[], make: (key: Key) => Value): Record<Key, Value> {
  return Object.fromEntries(keys.map((key) => [key, make(key)])) as Record<Key, Value>
}

/** Die Parameter, mit denen gerechnet wird: eine ungültige Laufzeit gilt als 36 Monate, eine ungültige Zielquote als 0. */
function effectiveParameters(parameters: ScenarioParameters): ScenarioParameters {
  return {
    tsaMonths: tsaMonthsOf({}, parameters.tsaMonths),
    targetTransferRatio: isValidTransferRatio(parameters.targetTransferRatio) ? parameters.targetTransferRatio : 0,
  }
}

/** Zahlen eines Szenarios für den Vergleich. */
interface ScenarioFacts {
  kpis: Record<ScenarioKpiKey, number>
  heads?: { istHeads: number; cutHeads: number; transferHeads: number; exceedsFte: boolean }
}

function factsOf({ tom, parameters }: ScenarioInput, ist: OrgTree | undefined): ScenarioFacts {
  const summary = summarizeTom(tom, ist === undefined ? undefined : capabilityHeads(ist, tom))
  const capacity = calculateCapacityBalance({ bank: tom, defaultTsaMonths: parameters.tsaMonths })
  const tsa = computeTsaOverview(tom, { defaultMonths: parameters.tsaMonths })
  const functions = calculateFunctionBalance(tom)
  const target = isValidTransferRatio(parameters.targetTransferRatio) ? parameters.targetTransferRatio : 0
  const ratio = summary.istFte > 0 ? roundRatio(summary.transferFte / summary.istFte) : 0
  return {
    kpis: {
      istFte: summary.istFte,
      keepFte: summary.keepFte,
      tsaFte: summary.tsaFte ?? 0,
      transferFte: summary.transferFte,
      cutFte: summary.cutFte,
      newFte: summary.newFte,
      day1Fte: capacity.bank.day1Fte,
      afterTsaFte: capacity.bank.afterTsaFte,
      strandedFte: capacity.stranded.fte,
      tsaFteMonths: tsa.fteMonths,
      gapCount: functions.gaps.length,
      gapFte: functions.totalGapDay1Fte,
      unbalancedCount: summary.unbalancedIds.length,
      transferRatio: ratio,
      targetTransferRatio: target,
      transferRatioDeviation: roundRatio(ratio - target),
    },
    ...(ist === undefined
      ? {}
      : {
          heads: {
            istHeads: summary.istHeads ?? 0,
            cutHeads: summary.cutHeads ?? 0,
            transferHeads: summary.transferHeads ?? 0,
            exceedsFte: summary.headsExceedFte === true,
          },
        }),
  }
}

interface Cell {
  capability: TomCapability
  values: ScenarioCellValues
}

/** Die Funktionsblöcke nach Kennung; bei doppelter Kennung (Datenfehler) gilt der erste. */
function cellsOf(tom: readonly TomCapability[], defaultMonths: number): Map<string, Cell> {
  const cells = new Map<string, Cell>()
  for (const capability of tom) {
    if (cells.has(capability.id)) continue
    const tsaFte = tsaFteOf(capability)
    cells.set(capability.id, {
      capability,
      values: {
        sollKeepFte: capability.sollKeepFte,
        tsaFte,
        sollTransferFte: capability.sollTransferFte,
        sollCutFte: capability.sollCutFte,
        sollNewFte: capability.sollNewFte,
        operationalDemandFte: demandOf(capability) ?? null,
        tsaDurationMonths: tsaFte > 0 ? tsaMonthsOf(capability, defaultMonths) : null,
      },
    })
  }
  return cells
}

const FTE_FIELDS = ['sollKeepFte', 'tsaFte', 'sollTransferFte', 'sollCutFte', 'sollNewFte'] as const

function fteDelta(a: ScenarioCellValues | null, b: ScenarioCellValues | null): ScenarioFteDelta {
  const field = (name: (typeof FTE_FIELDS)[number]) => clean(sumFte([b?.[name] ?? 0, -(a?.[name] ?? 0)]))
  return {
    sollKeepFte: field('sollKeepFte'),
    tsaFte: field('tsaFte'),
    sollTransferFte: field('sollTransferFte'),
    sollCutFte: field('sollCutFte'),
    sollNewFte: field('sollNewFte'),
  }
}

function cellDelta(a: ScenarioCellValues | null, b: ScenarioCellValues | null): ScenarioCellValues {
  const demand = a?.operationalDemandFte
  const demandB = b?.operationalDemandFte
  const months = a?.tsaDurationMonths
  const monthsB = b?.tsaDurationMonths
  return {
    ...fteDelta(a, b),
    operationalDemandFte: demand == null || demandB == null ? null : clean(sumFte([demandB, -demand])),
    tsaDurationMonths: months == null || monthsB == null ? null : clean(monthsB - months),
  }
}

function sameCell(a: ScenarioCellValues, b: ScenarioCellValues): boolean {
  // Auf Hundertstel verglichen: Eine Summe wie 0,1 + 0,2 gilt als 0,3.
  const same = (x: number | null, y: number | null) => (x === null || y === null ? x === y : roundFte(x) === roundFte(y))
  return SCENARIO_CELL_FIELDS.every((field) => same(a[field], b[field]))
}

/** Die Abteilungen der Blöcke mit Unterschied, in der Reihenfolge der Blöcke; die Summen laufen über Hundertstel. */
function departmentChanges(cells: readonly ScenarioCellComparison[]): ScenarioDepartmentChange[] {
  const groups = new Map<string, { ids: string[]; parts: ScenarioFteDelta[] }>()
  for (const cell of cells) {
    if (!cell.changed) continue
    const key = cell.department.trim()
    const group = groups.get(key) ?? { ids: [], parts: [] }
    group.ids.push(cell.id)
    group.parts.push(cell.delta)
    groups.set(key, group)
  }
  const total = (parts: readonly ScenarioFteDelta[], field: (typeof FTE_FIELDS)[number]) =>
    clean(sumFte(parts.map((part) => part[field])))
  return [...groups].map(([department, { ids, parts }]) => ({
    department,
    capabilityIds: ids,
    delta: {
      sollKeepFte: total(parts, 'sollKeepFte'),
      tsaFte: total(parts, 'tsaFte'),
      sollTransferFte: total(parts, 'sollTransferFte'),
      sollCutFte: total(parts, 'sollCutFte'),
      sollNewFte: total(parts, 'sollNewFte'),
    },
  }))
}

/**
 * Kennzahlen, die die Zusammenfassung nennt, wenn sie sich unterscheiden: Verbleib, Abbau, Übergang, TSA und Aufbau, der Umfang
 * des TSA, Lücken gegenüber dem Mindestbedarf, nicht ausgeglichene Blöcke und die Übergangsquote. Die übrigen (Stellenvolumen am
 * Tag 1 und nach dem TSA, Stranded Capacity, fehlende FTE) folgen aus ihnen und stehen in der Tabelle.
 */
const SUMMARY_KPI_KEYS: readonly ScenarioKpiKey[] = [
  'istFte',
  'keepFte',
  'cutFte',
  'transferFte',
  'tsaFte',
  'newFte',
  'tsaFteMonths',
  'gapCount',
  'unbalancedCount',
  'transferRatio',
]

/** Höchstens so viele Namen in einer Aufzählung der Zusammenfassung; der Rest steht als „… (+n)“. */
const LISTED_NAMES = 5

function sign(value: number): string {
  return value > 0 ? '+' : value < 0 ? '−' : ''
}

function listOf(names: readonly string[]): string {
  const shown = names.slice(0, LISTED_NAMES).join(', ')
  return names.length > LISTED_NAMES ? `${shown} … (+${names.length - LISTED_NAMES})` : shown
}

/** Name zur Anzeige: der Name des Szenarios, ohne Namen seine Kennung. */
export function scenarioDisplayName(scenario: { id: string; name: string }): string {
  return scenario.name.trim() || scenario.id
}

/** Die Sätze der Zusammenfassung; nur Unterschiede, die es gibt, kommen vor. */
function summarize(comparison: Omit<ScenarioComparison, 'summary'>, locale: Locale): string[] {
  const texts = TEXTS[locale].summary
  const labels = TEXTS[locale].kpi
  const { kpis, cells, parameters } = comparison
  const nameA = scenarioDisplayName(comparison.a)
  const nameB = scenarioDisplayName(comparison.b)
  if (comparison.identical) return [texts.identical(nameA, nameB)]

  const percent = (value: number) => {
    const text = formatPercentFor(value, locale)
    return locale === 'fr' ? text.replace(' %', '\u00A0%') : text
  }
  /** Differenz zweier Quoten in ganzen Prozentpunkten, wie die angezeigten Prozentwerte sie ergeben */
  const pointsBetween = (from: number, to: number) => Math.round(to * 100) - Math.round(from * 100)
  const points = (delta: number) => `${sign(delta)}${texts.points(Math.abs(delta))}`
  const fte = (value: number) => texts.fte(formatFteFor(value, locale))
  const count = (value: number) => String(value)
  const line = (label: string, valueB: string, valueA: string, delta: string) =>
    texts.measure(label, nameB, valueB, nameA, valueA, delta)

  const lines: string[] = []
  const changed = cells.filter((cell) => cell.changed)
  if (changed.length > 0) lines.push(texts.blocks(nameB, nameA, changed.length, cells.length))
  for (const [presence, name] of [
    ['onlyA', nameA],
    ['onlyB', nameB],
  ] as const) {
    const only = cells.filter((cell) => cell.presence === presence).map((cell) => texts.quoted(cell.name.trim() || cell.id))
    if (only.length > 0) lines.push(texts.onlyIn(name, listOf(only)))
  }

  for (const key of SUMMARY_KPI_KEYS) {
    const { a, b, delta } = kpis[key]
    if (delta === 0) continue
    const unit = SCENARIO_KPI_UNITS[key]
    if (unit === 'ratio') {
      const difference = pointsBetween(a, b)
      if (difference === 0) continue
      const withTarget = (ratio: number, target: number) =>
        target > 0 ? texts.ratioWithTarget(percent(ratio), percent(target)) : percent(ratio)
      lines.push(
        line(
          labels[key],
          withTarget(b, parameters.b.targetTransferRatio),
          withTarget(a, parameters.a.targetTransferRatio),
          points(difference),
        ),
      )
      continue
    }
    const value = unit === 'fte' ? fte : unit === 'fteMonths' ? (amount: number) => formatFteFor(amount, locale) : count
    lines.push(line(labels[key], value(b), value(a), `${sign(delta)}${value(Math.abs(delta))}`))
  }

  const { a: paramsA, b: paramsB } = parameters
  if (paramsA.tsaMonths !== paramsB.tsaMonths) {
    const delta = paramsB.tsaMonths - paramsA.tsaMonths
    lines.push(
      line(labels.tsaMonths, count(paramsB.tsaMonths), count(paramsA.tsaMonths), `${sign(delta)}${count(Math.abs(delta))}`),
    )
  }
  const targetPoints = pointsBetween(paramsA.targetTransferRatio, paramsB.targetTransferRatio)
  if (targetPoints !== 0) {
    lines.push(
      line(labels.targetTransferRatio, percent(paramsB.targetTransferRatio), percent(paramsA.targetTransferRatio), points(targetPoints)),
    )
  }

  if (comparison.heads !== undefined) {
    for (const key of SCENARIO_HEADS_KEYS) {
      const { a, b, delta } = comparison.heads[key]
      if (delta !== 0) lines.push(line(labels[key], count(b), count(a), `${sign(delta)}${count(Math.abs(delta))}`))
    }
  }

  if (comparison.departments.length > 0) {
    lines.push(
      texts.departments(
        listOf(comparison.departments.map(({ department }) => department || texts.noDepartment)),
      ),
    )
  }
  return lines
}

/**
 * Vergleicht Szenario B mit Szenario A, Funktionsblock für Funktionsblock (Zuordnung nach `TomCapability.id`), über die
 * Kennzahlen der Bank SE und nach betroffenen Abteilungen; siehe `ScenarioComparison`. Die TSA-Laufzeit eines Blocks ohne eigene
 * Angabe ist die Standard-Laufzeit des jeweiligen Szenarios. Mit `context.ist` kommen die Köpfe hinzu (`heads`).
 */
export function compareScenarios(
  a: ScenarioInput,
  b: ScenarioInput,
  context: { ist?: OrgTree } = {},
  locale: Locale = 'de',
): ScenarioComparison {
  const factsA = factsOf(a, context.ist)
  const factsB = factsOf(b, context.ist)
  const kpis = mapKeys(SCENARIO_KPI_KEYS, (key) => metric(factsA.kpis[key], factsB.kpis[key], SCENARIO_KPI_UNITS[key]))

  const cellsA = cellsOf(a.tom, a.parameters.tsaMonths)
  const cellsB = cellsOf(b.tom, b.parameters.tsaMonths)
  const ids = [...cellsA.keys(), ...[...cellsB.keys()].filter((id) => !cellsA.has(id))]
  const cells = ids.map((id): ScenarioCellComparison => {
    const left = cellsA.get(id)
    const right = cellsB.get(id)
    const shown = (right ?? left)!.capability
    return {
      id,
      name: shown.name,
      department: shown.department,
      presence: left === undefined ? 'onlyB' : right === undefined ? 'onlyA' : 'both',
      a: left?.values ?? null,
      b: right?.values ?? null,
      delta: cellDelta(left?.values ?? null, right?.values ?? null),
      changed: left === undefined || right === undefined || !sameCell(left.values, right.values),
    }
  })

  const parametersA = effectiveParameters(a.parameters)
  const parametersB = effectiveParameters(b.parameters)
  const parameters = {
    a: parametersA,
    b: parametersB,
    changed:
      parametersA.tsaMonths !== parametersB.tsaMonths ||
      parametersA.targetTransferRatio !== parametersB.targetTransferRatio,
  }
  const heads =
    factsA.heads === undefined || factsB.heads === undefined
      ? undefined
      : {
          istHeads: metric(factsA.heads.istHeads, factsB.heads.istHeads, 'count'),
          cutHeads: metric(factsA.heads.cutHeads, factsB.heads.cutHeads, 'count'),
          transferHeads: metric(factsA.heads.transferHeads, factsB.heads.transferHeads, 'count'),
          exceedsFte: { a: factsA.heads.exceedsFte, b: factsB.heads.exceedsFte },
        }

  const comparison: Omit<ScenarioComparison, 'summary'> = {
    a: { id: a.id, name: a.name },
    b: { id: b.id, name: b.name },
    identical:
      !parameters.changed &&
      cells.every((cell) => !cell.changed) &&
      SCENARIO_KPI_KEYS.every((key) => kpis[key].delta === 0),
    parameters,
    kpis,
    cells,
    ...(heads === undefined ? {} : { heads }),
    departments: departmentChanges(cells),
  }
  return { ...comparison, summary: summarize(comparison, locale) }
}
