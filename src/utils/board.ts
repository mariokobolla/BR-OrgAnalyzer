import type {
  Departure,
  EmployeeNode,
  OrgTree,
  PoolPerson,
  RestructuringScenario,
  ScenarioAuthor,
  ScenarioParameters,
  TomCapability,
  TransferConsent,
  UnitTags,
} from '../types.ts'
import type { Locale } from '../i18n/locale.ts'
import { isSamePerson } from './betrvg.ts'
import { NO_DECISIONS, hasDecisions, type DecisionMap } from './decisions.ts'
import { normalizeFte } from './fte.ts'
import {
  acceptSuggestedOccupant,
  assignPoolPerson,
  dismissPoolPerson,
  moveToRetentionPool,
  moveToTransferPool,
  objectToTransfer,
  reconcilePool,
  recordObjection,
  releasePerson,
  setSuggestedTarget,
  setTransferConsent,
  setTransferNoticeDate,
  withdrawPerson,
  type ObjectionOutcome,
  type PersonRef,
  type PlanState,
  type ReleaseMode,
  type Withdrawal,
} from './pool.ts'
import { hasOccupantIdentity, sameOccupants } from './occupancy.ts'
import { DEPARTURE_REASONS } from './personBalance.ts'
import {
  DEFAULT_SCENARIO_PARAMETERS,
  activeScenario,
  asScenarioTom,
  copyTom,
  isScenarioAuthor,
  isValidTransferRatio,
  isValidTsaMonths,
  nextScenarioId,
  scenarioDefaultName,
} from './scenarios.ts'
import { applyTomToSoll, type TomApplyOptions, type TomApplyResult } from './tom.ts'
import { flattenTree } from './tree.ts'
import { buildTree, clearAllSuggestions, toRecords, type BuildIssue, type BuildResult, type NodeRecord } from './treeEdit.ts'

/**
 * Ein Stand von IST, SOLL, Mitarbeiter-Pool, TOM und Beschlüssen, zu dem „Rückgängig“ zurückkehren kann. Die Angaben des
 * Restrukturierungs-Cockpits (Szenarien, Einheiten-Angaben, Ausscheiden) gehören dazu: Ihre Änderungen lassen sich ebenso
 * rückgängig machen.
 */
export interface Snapshot {
  ist: OrgTree
  soll: OrgTree
  /** Personen ohne Planstelle im SOLL, Verbleib ungeklärt; siehe pool.ts */
  sollPool: readonly PoolPerson[]
  /** Funktionsblöcke des Target Operating Model (FTE-Planung); siehe tom.ts */
  tom: readonly TomCapability[]
  /** Beschlüsse des Betriebsrats zu den § 99-Maßnahmen; fehlt, solange keine gefasst sind (siehe decisions.ts) */
  decisions?: DecisionMap
  /**
   * Restrukturierungsszenarien (TOM-Varianten, siehe scenarios.ts); fehlt, solange keines angelegt ist. Das aktive Szenario
   * hat stets das TOM des Boards (`tom`): Jede Änderung des TOM führt es mit, an der einen Stelle `advance`.
   */
  scenarios?: readonly RestructuringScenario[]
  /** Kennung des aktiven Szenarios; steht genau dann im Board, wenn `scenarios` steht */
  activeScenarioId?: string
  /**
   * Perimeter-Triage und Reifegrad je Einheit (siehe perimeter.ts); fehlt, solange keine erfasst sind. Das Board bereinigt die
   * Angaben nicht, wenn Einheiten entfallen: Wer sie liest, ruft `pruneUnitTags` (perimeter.ts) mit dem Baum auf.
   */
  unitTags?: UnitTags
  /** Geordnet Ausscheidende (vierter Zustand des Erhaltungssatzes, siehe personBalance.ts); fehlt, solange keine erfasst sind */
  departures?: readonly Departure[]
}

/**
 * Ein Stand im Verlauf für „Rückgängig“ und „Wiederholen“. `link` verbindet ihn mit dem Schritt der anderen Gesellschaft, der
 * zur selben Aktion gehört (z. B. ein Widerspruch bei der Bank SE, der die Käufer-Niederlassung bereinigt): „Rückgängig“ nimmt
 * dann beide zurück (`undoProject` in projectState.ts). Der Verlauf wird nicht gespeichert.
 */
export interface HistoryStep extends Snapshot {
  link?: string
}

export interface Board extends Snapshot {
  /** Frühere Stände von IST, SOLL, Pool, TOM, Beschlüssen und den Angaben des Cockpits (Szenarien, Einheiten, Ausscheiden) für „Rückgängig“ */
  past: HistoryStep[]
  /**
   * Rückgängig gemachte Stände für „Wiederholen“ (der zuletzt rückgängig gemachte steht hinten). Jede neue Änderung leert
   * die Liste: Wer nach „Rückgängig“ etwas anderes tut, kann das Verworfene nicht mehr wiederholen.
   */
  future: HistoryStep[]
  /**
   * Letzte zusammengefasste Änderung (am TOM, an den Beschlüssen, an Szenarien, Einheiten-Angaben oder am Ausscheiden): Mehrere
   * Eingaben in dasselbe Feld (jede Ziffer ändert den Wert) bilden einen Schritt für „Rückgängig“. Gilt nur, solange `past`
   * unverändert ist, d. h. keine andere Änderung dazwischenkam.
   */
  coalesce?: { key: string; past: HistoryStep[] }
}

/** Fachliche Angaben einer Stelle, die beim Abgleich von IST-Korrekturen feldweise übernommen werden. */
const MERGE_FIELDS = [
  'name',
  'personnelNumber',
  'title',
  'structureRole',
  'fte',
  'grade',
  'location',
  'department',
  'isInternal',
] as const

/**
 * Kapazität und Besetzungen einer Stelle mit mehreren Personen (n:1). Sie hängen mit Name, Personalnummer, Status und
 * Stellenanteil zusammen und werden daher nur als Ganzes übernommen: wenn das SOLL die Besetzung der Stelle nicht selbst
 * verändert hat.
 */
const OCCUPANCY_FIELDS = ['name', 'personnelNumber', 'isInternal', 'fte', 'positionCapacity', 'occupants'] as const

/** Alle Angaben, in denen sich zwei Stände einer Stelle unterscheiden können. */
const COMPARED_FIELDS = [
  ...MERGE_FIELDS,
  'positionCapacity',
  'occupants',
  'suggestedOccupants',
  'managerId',
] as const

/** Die optionalen Angaben eines neuen Boards (`createBoard`); leere stehen nicht im Board. */
export interface BoardExtras {
  scenarios?: readonly RestructuringScenario[]
  activeScenarioId?: string
  unitTags?: UnitTags
  departures?: readonly Departure[]
}

/**
 * Die optionalen Angaben eines neuen Boards in der Form des Boards: nur nicht leere, und mit stimmigen Szenarien. Ist das aktive
 * Szenario unbekannt oder nicht angegeben, gilt das mit dem TOM des Boards, sonst das erste. Das TOM des Boards ist maßgeblich:
 * Das aktive Szenario übernimmt es.
 */
function initialExtras(extras: BoardExtras | undefined, tom: readonly TomCapability[]): BoardExtras {
  if (extras === undefined) return {}
  const { scenarios, activeScenarioId, unitTags, departures } = extras
  const result: BoardExtras = {}
  if (scenarios !== undefined && scenarios.length > 0) {
    const active =
      scenarios.find((scenario) => scenario.id === activeScenarioId) ??
      scenarios.find((scenario) => sameData(scenario.tom, tom)) ??
      scenarios[0]
    result.scenarios =
      active.tom === tom
        ? scenarios
        : scenarios.map((scenario) => (scenario === active ? { ...scenario, tom: asScenarioTom(tom) } : scenario))
    result.activeScenarioId = active.id
  }
  if (unitTags !== undefined && Object.keys(unitTags).length > 0) result.unitTags = unitTags
  if (departures !== undefined && departures.length > 0) result.departures = departures
  return result
}

/**
 * Ein neues Board. Szenarien, Einheiten-Angaben und Ausscheiden (`extras`) stehen nur im Board, wenn es welche gibt: Ein Board
 * ohne sie bleibt so, wie es war. Mit Szenarien hat das aktive das übergebene `tom` (siehe `Snapshot.scenarios`).
 */
export function createBoard(
  ist: OrgTree,
  soll: OrgTree = ist,
  sollPool: readonly PoolPerson[] = [],
  tom: readonly TomCapability[] = [],
  decisions?: DecisionMap,
  extras?: BoardExtras,
): Board {
  return {
    ist,
    soll,
    sollPool,
    tom,
    ...(hasDecisions(decisions) ? { decisions } : {}),
    ...initialExtras(extras, tom),
    past: [],
    future: [],
  }
}

function snapshot({ ist, soll, sollPool, tom, decisions, scenarios, activeScenarioId, unitTags, departures }: Board): Snapshot {
  return {
    ist,
    soll,
    sollPool,
    tom,
    ...(decisions === undefined ? {} : { decisions }),
    ...(scenarios === undefined ? {} : { scenarios }),
    ...(activeScenarioId === undefined ? {} : { activeScenarioId }),
    ...(unitTags === undefined ? {} : { unitTags }),
    ...(departures === undefined ? {} : { departures }),
  }
}

const OPTIONAL_KEYS = ['scenarios', 'activeScenarioId', 'unitTags', 'departures'] as const

/**
 * Stellt nach einer Änderung die Regeln des Boards her: Leere optionale Angaben stehen nicht im Board, und das aktive Szenario
 * hat das TOM des Boards. So bleiben alle Aktionen stimmig, ohne dass jede das TOM ins Szenario schreiben muss.
 */
function settle(state: Board): Board {
  const next: Board = { ...state }
  for (const key of OPTIONAL_KEYS) if (next[key] === undefined) delete next[key]
  const { scenarios, activeScenarioId } = next
  const index = scenarios?.findIndex((scenario) => scenario.id === activeScenarioId) ?? -1
  if (scenarios !== undefined && index >= 0 && scenarios[index].tom !== next.tom) {
    next.scenarios = scenarios.map((scenario, position) =>
      position === index ? { ...scenario, tom: asScenarioTom(next.tom) } : scenario,
    )
  }
  return next
}

/**
 * Der Stand nach einer Änderung: der bisherige kommt auf `past` (oder `past` ist bereits fortgeschrieben, siehe `editTom`),
 * und `future` ist leer, denn eine neue Änderung beendet „Wiederholen“. Hier gilt auch die Regel zu den Szenarien (`settle`).
 */
function advance(board: Board, changes: Partial<Snapshot>, past: HistoryStep[] = [...board.past, snapshot(board)]): Board {
  return { ...settle({ ...board, ...changes }), past, future: [] }
}

/**
 * Wie `advance`, und mit `coalesceKey` bilden aufeinanderfolgende Änderungen mit demselben Schlüssel einen einzigen Schritt für
 * „Rückgängig“, solange nichts anderes dazwischen geändert wurde (Eingabe in ein Feld, siehe `editTom`).
 */
function advanceCoalesced(board: Board, changes: Partial<Snapshot>, coalesceKey: string | undefined): Board {
  const merge = coalesceKey !== undefined && board.coalesce?.key === coalesceKey && board.coalesce.past === board.past
  const past = merge ? board.past : [...board.past, snapshot(board)]
  return { ...advance(board, changes, past), coalesce: coalesceKey === undefined ? undefined : { key: coalesceKey, past } }
}

function sameField(a: NodeRecord, b: NodeRecord, field: (typeof COMPARED_FIELDS)[number]): boolean {
  return field === 'occupants' || field === 'suggestedOccupants' ? sameOccupants(a[field], b[field]) : a[field] === b[field]
}

/** Gleiche Angaben und gleiche Führungskraft (ohne die Unterstellten). */
export function sameRecord(a: NodeRecord, b: NodeRecord): boolean {
  return COMPARED_FIELDS.every((field) => sameField(a, b, field))
}

/** Gleiche Stellen mit gleichen Angaben und gleicher Unterstellung; die Reihenfolge innerhalb einer Ebene zählt nicht. */
export function sameTree(a: OrgTree, b: OrgTree): boolean {
  if (a === b) return true
  const left = toRecords(a)
  const right = new Map(toRecords(b).map((record) => [record.id, record]))
  if (left.length !== right.size) return false
  return left.every((record) => {
    const other = right.get(record.id)
    return other !== undefined && sameRecord(record, other)
  })
}

/** Strukturell gleich, die Reihenfolge der Schlüssel zählt nicht; für einfache Daten aus Text, Zahlen, Listen und Objekten. */
function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const left = Object.entries(a).filter(([, value]) => value !== undefined)
  const right = Object.entries(b).filter(([, value]) => value !== undefined)
  const other = Object.fromEntries(right)
  return left.length === right.length && left.every(([key, value]) => key in other && sameData(value, other[key]))
}

function copyField<Field extends (typeof MERGE_FIELDS)[number]>(target: NodeRecord, source: NodeRecord, field: Field) {
  target[field] = source[field]
}

/**
 * Überträgt Korrekturen am IST (`base` → `next`) auf das SOLL, ohne die dort geplanten Änderungen zu überschreiben:
 * - Eine Angabe (auch die Führungskraft) wird übernommen, wenn sie im SOLL noch dem alten IST entspricht.
 * - Im IST entfernte Stellen werden entfernt, wenn das SOLL sie nicht selbst verändert hat; ihre Unterstellten
 *   rücken zur nächsthöheren Führungskraft auf.
 * - Im IST ergänzte Stellen kommen unter derselben Führungskraft ins SOLL – oder, wenn es diese dort nicht mehr
 *   gibt, unter der nächsthöheren vorhandenen.
 *
 * So entstehen aus einer Korrektur keine Scheinbefunde (z. B. „Rückgruppierung“, weil nur das IST berichtigt wurde).
 * `issues` ist nicht leer, wenn sich die Änderungen nicht widerspruchsfrei verbinden lassen; `tree` ist dann leer.
 */
export function mergeBaseline(base: OrgTree, next: OrgTree, soll: OrgTree): BuildResult {
  const baseRecords = new Map(toRecords(base).map((record) => [record.id, record]))
  const nextRecords = toRecords(next)
  const nextById = new Map(nextRecords.map((record) => [record.id, record]))
  const sollRecords = toRecords(soll)
  const records = sollRecords.map((record) => ({ ...record }))
  const byId = new Map(records.map((record) => [record.id, record]))
  // Unterstellung im SOLL vor dem Abgleich; sie ist zyklenfrei und dient dem Aufrücken entfernter Stellen.
  const sollParent = new Map(sollRecords.map((record) => [record.id, record.managerId]))

  for (const record of records) {
    const before = baseRecords.get(record.id)
    const after = nextById.get(record.id)
    if (!before || !after) continue
    // Vor dem feldweisen Übernehmen prüfen: Danach unterscheidet sich der Datensatz bereits vom alten IST.
    const occupancyUntouched = OCCUPANCY_FIELDS.every((field) => sameField(before, record, field))
    for (const field of MERGE_FIELDS) {
      if (before[field] === record[field]) copyField(record, after, field)
    }
    if (occupancyUntouched) {
      if (after.positionCapacity === undefined) delete record.positionCapacity
      else record.positionCapacity = after.positionCapacity
      if (after.occupants === undefined) delete record.occupants
      else record.occupants = after.occupants.map((person) => ({ ...person }))
    }
    if (before.managerId === record.managerId) record.managerId = after.managerId
  }

  const removed = new Set<string>()
  for (const [id, before] of baseRecords) {
    const record = byId.get(id)
    if (!nextById.has(id) && record && sameRecord(before, record)) removed.add(id)
  }

  for (const record of nextRecords) {
    if (!baseRecords.has(record.id) && !byId.has(record.id)) records.push({ ...record })
  }

  const kept = new Set(records.filter((record) => !removed.has(record.id)).map((record) => record.id))
  const nextParent = new Map(nextRecords.map((record) => [record.id, record.managerId]))
  const limit = records.length + nextRecords.length
  /** Nächsthöhere Stelle, die es im Ergebnis gibt: erst entlang des SOLL, dann entlang des neuen IST. */
  const resolveManager = (managerId: string | null): string | null => {
    let current = managerId
    for (let steps = 0; current !== null && !kept.has(current) && steps < limit; steps++) {
      current = removed.has(current) ? (sollParent.get(current) ?? null) : (nextParent.get(current) ?? null)
    }
    return current !== null && kept.has(current) ? current : null
  }

  return buildTree(
    records
      .filter((record) => !removed.has(record.id))
      .map((record) => ({ ...record, managerId: resolveManager(record.managerId) })),
  )
}

/**
 * Ändert das SOLL und merkt den bisherigen Stand für „Rückgängig“; ohne Änderung bleibt das Board unverändert. Wer im
 * SOLL eine Stelle erhält, z. B. durch Eintragen des Namens in eine Vakanz, liegt nicht mehr im Mitarbeiter-Pool.
 */
export function editSoll(board: Board, update: (soll: OrgTree) => OrgTree): Board {
  const soll = update(board.soll)
  if (soll === board.soll) return board
  return advance(board, { soll, sollPool: reconcilePool(soll, board.sollPool) })
}

/**
 * - `unchanged`: keine Änderung
 * - `followed`: das SOLL entsprach dem IST und folgt der Änderung
 * - `merged`: das SOLL wurde um die IST-Korrektur ergänzt, geplante Änderungen blieben erhalten
 * - `conflict`: die Korrektur lässt sich nicht ins SOLL übertragen; das SOLL ist unverändert
 */
export type BaselineSync = 'unchanged' | 'followed' | 'merged' | 'conflict'

export interface IstEdit {
  board: Board
  sync: BaselineSync
  /** Gründe, wenn `sync` = `conflict` */
  issues: BuildIssue[]
}

/** Ändert das IST (Aufbau oder Korrektur der Ausgangslage) und führt das SOLL entsprechend nach. */
export function editIst(board: Board, update: (ist: OrgTree) => OrgTree): IstEdit {
  const ist = update(board.ist)
  if (ist === board.ist) return { board, sync: 'unchanged', issues: [] }

  if (sameTree(board.ist, board.soll)) {
    const sollPool = reconcilePool(ist, board.sollPool)
    return { board: advance(board, { ist, soll: ist, sollPool }), sync: 'followed', issues: [] }
  }

  const merged = mergeBaseline(board.ist, ist, board.soll)
  if (merged.issues.length > 0) return { board: advance(board, { ist }), sync: 'conflict', issues: merged.issues }
  const sollPool = reconcilePool(merged.tree, board.sollPool)
  return { board: advance(board, { ist, soll: merged.tree, sollPool }), sync: 'merged', issues: [] }
}

/** Der Stand mit der Kennung der verknüpften Aktion, zu der er gehört; ohne Kennung unverändert. */
function withLink(step: Snapshot, link: string | undefined): HistoryStep {
  return link === undefined ? step : { ...step, link }
}

/** Macht die letzte Änderung an IST, SOLL, Mitarbeiter-Pool oder TOM rückgängig; sie lässt sich mit `redoBoard` wiederholen. */
export function undoBoard(board: Board): Board {
  const last = board.past[board.past.length - 1]
  if (!last) return board
  const { link, ...state } = last
  return { ...state, past: board.past.slice(0, -1), future: [...board.future, withLink(snapshot(board), link)] }
}

/** „Wiederholen“: stellt die zuletzt rückgängig gemachte Änderung wieder her; ohne solche bleibt das Board unverändert. */
export function redoBoard(board: Board): Board {
  const next = board.future[board.future.length - 1]
  if (!next) return board
  const { link, ...state } = next
  return { ...state, past: [...board.past, withLink(snapshot(board), link)], future: board.future.slice(0, -1) }
}

/**
 * Kennzeichnet die letzte Änderung als Teil der Aktion `link`, die auch die andere Gesellschaft geändert hat (siehe
 * `HistoryStep`). Sie lässt sich danach nicht mehr mit weiteren Eingaben zu einem Schritt zusammenfassen. Ohne Änderung im
 * Verlauf bleibt das Board unverändert.
 */
export function linkLastStep(board: Board, link: string): Board {
  const last = board.past[board.past.length - 1]
  if (!last) return board
  const { coalesce: _coalesce, ...rest } = board
  return { ...rest, past: [...board.past.slice(0, -1), { ...last, link }] }
}

/** Kennung der verknüpften Aktion des nächsten Schritts für „Rückgängig“ (`past`) bzw. „Wiederholen“ (`future`), falls es eine gibt. */
export function stepLink(board: Board, side: 'past' | 'future'): string | undefined {
  const steps = board[side]
  return steps[steps.length - 1]?.link
}

/**
 * „Teil-XML zusammenführen“: Übernimmt den zusammengeführten Stand (siehe `applyXmlMerge` in xmlMerge.ts) und merkt den
 * bisherigen für „Rückgängig“. Das ganze Zusammenführen ist ein einziger Schritt; ändert es inhaltlich nichts (auch wenn die
 * Bäume dafür neu aufgebaut wurden), bleibt das Board unverändert. Mit Szenarien übernimmt das aktive das zusammengeführte TOM;
 * Szenarien, Einheiten-Angaben und Ausscheiden des Boards bleiben, wie sie sind.
 */
export function applyMerge(board: Board, merged: Snapshot): Board {
  if (
    sameTree(merged.ist, board.ist) &&
    sameTree(merged.soll, board.soll) &&
    sameData(merged.sollPool, board.sollPool) &&
    sameData(merged.tom, board.tom)
  ) {
    return board
  }
  return {
    ...advance(board, { ist: merged.ist, soll: merged.soll, sollPool: merged.sollPool, tom: merged.tom }),
    coalesce: undefined,
  }
}

/**
 * Ändert das TOM (die FTE-Planung) und merkt den bisherigen Stand für „Rückgängig“; ohne Änderung bleibt das Board
 * unverändert. Mit `coalesceKey` (z. B. `CAP02:sollCutFte`) bilden aufeinanderfolgende Änderungen mit demselben Schlüssel
 * einen einzigen Schritt für „Rückgängig“, solange nichts anderes dazwischen geändert wurde. Mit Szenarien führt die Änderung
 * das aktive Szenario mit (siehe `Snapshot.scenarios`).
 */
export function editTom(
  board: Board,
  update: (tom: readonly TomCapability[]) => readonly TomCapability[],
  coalesceKey?: string,
): Board {
  const tom = update(board.tom)
  if (tom === board.tom) return board
  return advanceCoalesced(board, { tom }, coalesceKey)
}

/**
 * Ändert die Beschlüsse des Betriebsrats zu den § 99-Maßnahmen und merkt den bisherigen Stand für „Rückgängig“; ohne Änderung
 * bleibt das Board unverändert. Mit `coalesceKey` (z. B. `<Schlüssel>:note`) bilden aufeinanderfolgende Änderungen mit
 * demselben Schlüssel einen einzigen Schritt, solange nichts anderes dazwischen geändert wurde (Eingabe einer Anmerkung).
 */
export function editDecisions(
  board: Board,
  update: (decisions: DecisionMap) => DecisionMap,
  coalesceKey?: string,
): Board {
  const current = board.decisions ?? NO_DECISIONS
  const next = update(current)
  if (next === current) return board
  return advanceCoalesced(board, { decisions: hasDecisions(next) ? next : undefined }, coalesceKey)
}

/**
 * „In SOLL-Organisation & Pool überführen“: Das SOLL und der Mitarbeiter-Pool werden aus dem TOM abgeleitet und ersetzen
 * den bisherigen Stand (siehe `applyTomToSoll`); „Rückgängig“ stellt ihn wieder her. Das TOM selbst bleibt unverändert. Mit
 * Szenarien gilt für Funktionsblöcke ohne eigene Laufzeit die Standard-Laufzeit des aktiven Szenarios
 * (`parameters.tsaMonths`), außer `options.tsaMonths` nennt eine andere.
 */
export function applyTom(board: Board, options: TomApplyOptions): { board: Board; result: TomApplyResult } {
  const scenario = activeScenario(board)
  const tomOptions =
    scenario === undefined || options.tsaMonths !== undefined
      ? options
      : { ...options, tsaMonths: scenario.parameters.tsaMonths }
  const result = applyTomToSoll(board.ist, board.tom, tomOptions)
  return { board: advance(board, { soll: result.soll, sollPool: result.sollPool }), result }
}

/**
 * „Als neuen SOLL-Stand laden (HR-Rücklauf)“: Das SOLL (und, wenn übergeben, der Mitarbeiter-Pool) wird durch den Stand aus
 * der Datei von Human Resources ersetzt; das IST bleibt unverändert, und „Rückgängig“ stellt den bisherigen Stand wieder
 * her. Wer im neuen SOLL eine Stelle hat, liegt nicht mehr im Pool (siehe `reconcilePool`). Die Kennzeichnung als Stelle
 * leitender Angestellter, die die CSV nicht kennt, bleibt je Stellen-ID erhalten (siehe `keepExecutiveFlags`). Ändert sich
 * nichts, bleibt das Board unverändert.
 * @param sollPool Pool aus dem Rücklauf; ohne Angabe bleibt der bisherige Pool (soweit niemand im neuen SOLL eine Stelle hat)
 */
export function replaceSoll(board: Board, returned: OrgTree, sollPool?: readonly PoolPerson[]): Board {
  const soll = keepExecutiveFlags(board, returned)
  const pool = reconcilePool(soll, sollPool ?? board.sollPool)
  if (sameTree(soll, board.soll) && sameData(pool, board.sollPool)) return board
  return advance(board, { soll, sollPool: pool })
}

/**
 * Die CSV „Alle Daten für HR“ hat keine Spalte für die Kennzeichnung als Stelle leitender Angestellter (§ 5 Abs. 3 BetrVG).
 * Damit ein Rücklauf sie nicht stillschweigend entfernt (und Maßnahmen wieder als Fälle nach § 99 BetrVG erscheinen), bleibt
 * sie je Stellen-ID erhalten: wie im bisherigen SOLL, für Stellen, die dort fehlen, wie im IST. Neue Stellen bleiben ohne.
 */
function keepExecutiveFlags(board: Board, returned: OrgTree): OrgTree {
  const flagged = new Map<string, boolean>()
  for (const node of flattenTree(board.ist)) flagged.set(node.id, node.isExecutive === true)
  for (const node of flattenTree(board.soll)) flagged.set(node.id, node.isExecutive === true)
  const missing = (node: EmployeeNode) => node.isExecutive !== true && flagged.get(node.id) === true
  if (!flattenTree(returned).some(missing)) return returned
  const next = structuredClone(returned)
  for (const node of flattenTree(next)) if (missing(node)) node.isExecutive = true
  return next
}

/**
 * „IST nach SOLL übertragen“: verwirft die geplanten Änderungen, das SOLL entspricht wieder dem IST. Der Mitarbeiter-Pool
 * gehört zur Planung und wird geleert, ebenso die Beschlüsse zu den verworfenen Maßnahmen.
 */
export function copyIstToSoll(board: Board): Board {
  if (sameTree(board.ist, board.soll) && board.sollPool.length === 0) return board
  return advance(board, { soll: board.ist, sollPool: [], decisions: undefined })
}

/**
 * „SOLL als neues IST übernehmen“: der geplante Stand wird zur Ausgangslage der nächsten Reorganisation. Der
 * Mitarbeiter-Pool bleibt bestehen: Wer ohne Planstelle ist, bleibt ein ungeklärter Fall, bis er eine Stelle erhält oder
 * als ausgeschieden entfernt wird. Offene Besetzungsvorschläge (§ 613a) bleiben im SOLL; die Ausgangslage kennt nur die
 * tatsächliche Besetzung. Die Beschlüsse gehörten zu den bisherigen Maßnahmen, die nun Teil der Ausgangslage sind; sie
 * entfallen.
 */
export function adoptSollAsIst(board: Board): Board {
  const ist = clearAllSuggestions(board.soll)
  if (sameTree(board.ist, ist)) return board
  return advance(board, { ist, decisions: undefined })
}

/** Übernimmt das Ergebnis einer Aktion am Mitarbeiter-Pool und merkt den bisherigen Stand; ohne Änderung bleibt das Board. */
function applyPlan(board: Board, next: PlanState): Board {
  if (next.soll === board.soll && next.sollPool === board.sollPool) return board
  return advance(board, { soll: next.soll, sollPool: next.sollPool })
}

/**
 * Entfernt die Besetzung einer Stelle im SOLL: die Person kommt in den Pool und die Stelle bleibt vakant (`VACATE`) oder
 * entfällt (`DISSOLVE`), oder beides entfällt ohne Pool (`REMOVE`). Siehe `releasePerson`; mit `occupantIndex` betrifft es
 * bei einer geteilten Stelle nur diese Person, mit `transfer` kommt die Person in Pool 2 (Übergang § 613a BGB).
 */
export function releaseSollPerson(
  board: Board,
  nodeId: string,
  mode: ReleaseMode,
  occupantIndex?: number,
  transfer = false,
): Board {
  return applyPlan(board, releasePerson(board, nodeId, mode, board.ist, occupantIndex, transfer))
}

/** Besetzt die Stelle `targetId` (vakant oder mit freier Kapazität) mit der Person `poolIndex` aus dem Pool. Siehe `assignPoolPerson`. */
export function assignFromPool(board: Board, poolIndex: number, targetId: string): Board {
  return applyPlan(board, assignPoolPerson(board, poolIndex, targetId))
}

/**
 * Nimmt die Person `poolIndex` als ausgeschieden aus dem Pool. Siehe `dismissPoolPerson`. Hat die Person einen Namen oder eine
 * Personalnummer, wird sie zugleich als Ausscheiden (Grund „Sonstiges“) erfasst, damit der Erhaltungssatz der Personenbilanz
 * sie nicht als verloren führt; beides ist ein Schritt für „Rückgängig“. Nicht erfasst werden Fremdpersonal (der Erhaltungssatz
 * zählt nur interne Köpfe) und wer dort schon steht (sein Grund bleibt). Mit `recordDeparture` false entfällt nur der
 * Pool-Eintrag (Käufer-Niederlassung im Aufbau: Ausscheiden erfasst die Bank SE, bei der das Arbeitsverhältnis bis zum
 * Übergang besteht).
 */
export function dismissFromPool(board: Board, poolIndex: number, recordDeparture = true): Board {
  const person = Number.isInteger(poolIndex) ? board.sollPool[poolIndex] : undefined
  const next = dismissPoolPerson(board, poolIndex)
  if (next.soll === board.soll && next.sollPool === board.sollPool) return board
  const departures =
    person === undefined || !recordDeparture ? undefined : departuresWith(board.departures ?? [], person)
  return advance(board, { soll: next.soll, sollPool: next.sollPool, ...(departures === undefined ? {} : { departures }) })
}

/** Die Ausscheidenden mit dem Pool-Eintrag; `undefined`, wenn nichts zu erfassen ist (siehe `dismissFromPool`). */
function departuresWith(departures: readonly Departure[], person: PoolPerson): readonly Departure[] | undefined {
  if (!person.isInternal || !hasOccupantIdentity(person)) return undefined
  if (departures.some((departure) => isSamePerson(departure, person))) return undefined
  const fte = normalizeFte(person.fte)
  const personnelNumber = (person.personnelNumber ?? '').trim()
  return [
    ...departures,
    {
      oldNodeId: person.oldNodeId,
      name: person.name.trim(),
      ...(personnelNumber === '' ? {} : { personnelNumber }),
      ...(fte === undefined ? {} : { fte }),
      reason: 'other',
    },
  ]
}

/** Verschiebt die Person `poolIndex` zwischen Pool 1 (`toTransferPool` false) und Pool 2. Siehe `moveToTransferPool`. */
export function movePoolPerson(board: Board, poolIndex: number, toTransferPool: boolean): Board {
  return applyPlan(
    board,
    toTransferPool ? moveToTransferPool(board, poolIndex) : moveToRetentionPool(board, poolIndex),
  )
}

/** Widerspruch der Person `poolIndex` gegen den Übergang (§ 613a Abs. 6 BGB): von Pool 2 nach Pool 1. Siehe `objectToTransfer`. */
export function objectTransfer(board: Board, poolIndex: number): Board {
  return applyPlan(board, objectToTransfer(board, poolIndex))
}

/** Stand des Übergangs der Person `poolIndex` in Pool 2. Siehe `setTransferConsent`. */
export function setPoolConsent(board: Board, poolIndex: number, consent: TransferConsent): Board {
  return applyPlan(board, setTransferConsent(board, poolIndex, consent))
}

/**
 * Zugang der Unterrichtung (§ 613a Abs. 5 BGB) der Person `poolIndex` in Pool 2; leer entfernt ihn. Siehe
 * `setTransferNoticeDate`. Aufeinanderfolgende Eingaben für dieselbe Person (ein Datumsfeld meldet beim Tippen jede gültige
 * Zwischenstufe) bilden einen Schritt für „Rückgängig“.
 */
export function setPoolNoticeDate(board: Board, poolIndex: number, date: string | undefined): Board {
  const next = setTransferNoticeDate(board, poolIndex, date)
  if (next.soll === board.soll && next.sollPool === board.sollPool) return board
  return advanceCoalesced(board, { soll: next.soll, sollPool: next.sollPool }, `transferNoticeDate:${poolIndex}`)
}

/** Stelle, von der eine Person gelöst wird, bevor sie den geplanten Stand verlässt (siehe `withdrawFromBoard`). */
export interface WithdrawRelease {
  nodeId: string
  /** Die Stelle bleibt vakant (`VACATE`) oder entfällt (`DISSOLVE`), wie beim Entfernen einer besetzten Stelle */
  mode: 'VACATE' | 'DISSOLVE'
  /** Bei einer geteilten Stelle die Position der Person unter den Besetzungen */
  occupantIndex?: number
}

/**
 * Nimmt die Person ganz aus dem geplanten Stand (siehe `withdrawPerson`): von ihren Stellen, aus den Besetzungsvorschlägen und
 * aus dem Pool. Mit `release` wird zuvor die Stelle `release.nodeId` wie beim Entfernen gelöst (vakant bzw. gestrichen); sie
 * steht nicht unter `vacated`, und `pooled` meint nur einen Pool-Eintrag, den es schon vorher gab. Ein Schritt für
 * „Rückgängig“; führt der Stand die Person nirgends, bleibt das Board unverändert.
 */
export function withdrawFromBoard(
  board: Board,
  person: PersonRef,
  release?: WithdrawRelease,
): { board: Board; withdrawal: Withdrawal } {
  const start: PlanState = release
    ? releasePerson(board, release.nodeId, release.mode, board.ist, release.occupantIndex, true)
    : board
  const withdrawal = withdrawPerson(start, person)
  const pooled = board.sollPool.some((entry) => isSamePerson(entry, person))
  return { board: applyPlan(board, withdrawal.state), withdrawal: { ...withdrawal, pooled } }
}

/**
 * Erfasst den Widerspruch der Person gegen den Übergang (§ 613a Abs. 6 BGB) bei dieser Gesellschaft, siehe `recordObjection`.
 * Ein Schritt für „Rückgängig“; ist nichts zu erfassen, bleibt das Board unverändert.
 */
export function recordObjectionOn(
  board: Board,
  person: PersonRef,
  fallback?: PoolPerson,
): { board: Board; outcome: ObjectionOutcome } {
  const { state, outcome } = recordObjection(board, person, board.ist, fallback)
  return { board: applyPlan(board, state), outcome }
}

/** Geplante Zielstelle beim neuen Arbeitgeber der Person `poolIndex` in Pool 2. Siehe `setSuggestedTarget`. */
export function setPoolTarget(board: Board, poolIndex: number, targetId: string | undefined): Board {
  return applyPlan(board, setSuggestedTarget(board, poolIndex, targetId))
}

/** Übernimmt den Besetzungsvorschlag `suggestionIndex` der Stelle `nodeId`. Siehe `acceptSuggestedOccupant`. */
export function acceptSuggestion(board: Board, nodeId: string, suggestionIndex: number): Board {
  return applyPlan(board, acceptSuggestedOccupant(board, nodeId, suggestionIndex))
}

// ---------------------------------------------------------------------------------------------------------------------
// Szenarien (siehe scenarios.ts): Jede Aktion ist ein Schritt für „Rückgängig“ und lässt das Board unverändert, wenn sie nichts
// ändert oder nicht möglich ist. Das TOM des Boards ist stets das des aktiven Szenarios.

/** Angaben eines neuen Szenarios (`addScenario`); alle sind optional. */
export interface ScenarioInit {
  /** Name; ohne Angabe der Vorschlag nach Urheber („Management-Plan“, „BR-Gegenentwurf“), bei Wiederholung mit angehängter Zahl */
  name?: string
  description?: string
  /** Urheber; Standard `works_council` (das erste Szenario ist der Management-Plan) */
  author?: ScenarioAuthor
  /** Kennung des Szenarios, dessen TOM (tief kopiert) und Parameter übernommen werden; Standard: das aktive */
  copyFromId?: string
  /** Parameter statt der des kopierten Szenarios; ungültige Angaben zählen nicht */
  parameters?: Partial<ScenarioParameters>
}

/** Änderung eines Szenarios (`updateScenario`); ein fehlendes Feld lässt den Wert, eine ungültige Angabe zählt nicht. */
export interface ScenarioPatch {
  name?: string
  description?: string
  author?: ScenarioAuthor
  /** Laufzeit in ganzen Monaten von 1 bis 120, Zielquote von 0 bis 1 */
  parameters?: Partial<ScenarioParameters>
}

/** Die gültigen Angaben: Laufzeit in ganzen Monaten von 1 bis 120, Zielquote von 0 bis 1. */
function validParameters(parameters: Partial<ScenarioParameters> | undefined): Partial<ScenarioParameters> {
  const tsaMonths = parameters?.tsaMonths
  const targetTransferRatio = parameters?.targetTransferRatio
  return {
    ...(isValidTsaMonths(tsaMonths) ? { tsaMonths } : {}),
    ...(isValidTransferRatio(targetTransferRatio) ? { targetTransferRatio } : {}),
  }
}

/**
 * Die Szenarien, wie sie nach `ensureScenarios` wären: Ohne Szenarien entsteht aus dem TOM des Boards der „Management-Plan“,
 * aktiv und mit dem TOM des Boards selbst (nicht kopiert, denn das aktive Szenario teilt es mit dem Board). Fehlt bei vorhandenen
 * Szenarien das aktive (Datenfehler), gilt das erste; keines geht verloren.
 */
function scenariosOf(
  board: Board,
  today: string,
  locale: Locale,
): { scenarios: readonly RestructuringScenario[]; activeScenarioId: string } {
  if (board.scenarios !== undefined && board.scenarios.length > 0) {
    const active = board.scenarios.find((scenario) => scenario.id === board.activeScenarioId) ?? board.scenarios[0]
    return { scenarios: board.scenarios, activeScenarioId: active.id }
  }
  const first: RestructuringScenario = {
    id: nextScenarioId([], 'management'),
    name: scenarioDefaultName('management', locale),
    description: '',
    author: 'management',
    tom: asScenarioTom(board.tom),
    parameters: { ...DEFAULT_SCENARIO_PARAMETERS },
    createdAt: today,
  }
  return { scenarios: [first], activeScenarioId: first.id }
}

/**
 * Legt, wenn es noch keine Szenarien gibt, aus dem TOM des Boards den „Management-Plan“ als aktives Szenario an (Parameter
 * 36 Monate TSA, keine Zielquote; `today` ist das Datum der Anlage, ISO). Gibt es schon Szenarien, bleibt das Board unverändert.
 */
export function ensureScenarios(board: Board, today: string, locale: Locale = 'de'): Board {
  if (board.scenarios !== undefined && board.scenarios.length > 0) return board
  return advance(board, scenariosOf(board, today, locale))
}

/** Der Vorschlagsname, mit angehängter Zahl (ab 2), wenn ein Szenario schon so heißt. */
function uniqueName(base: string, scenarios: readonly RestructuringScenario[]): string {
  const taken = new Set(scenarios.map((scenario) => scenario.name.trim()))
  if (!taken.has(base)) return base
  for (let number = 2; ; number++) {
    const name = `${base} ${number}`
    if (!taken.has(name)) return name
  }
}

/**
 * Legt ein neues Szenario an und macht es zum aktiven. Sein TOM ist eine tiefe Kopie des TOM von `init.copyFromId` (Standard:
 * des aktiven Szenarios), ebenso seine Parameter, soweit `init.parameters` sie nicht ersetzt. Gibt es noch keine Szenarien,
 * entsteht zuerst der „Management-Plan“ (siehe `ensureScenarios`); beides ist ein Schritt für „Rückgängig“. Die Kennung ist
 * `mgmt_proposal` bzw. `br_alternative`, danach `_2`, `_3` … (siehe `nextScenarioId`). Das SOLL bleibt unberührt: Es folgt dem
 * neuen TOM erst mit `applyTom`. Eine unbekannte `copyFromId` lässt das Board unverändert.
 */
export function addScenario(board: Board, init: ScenarioInit, today: string, locale: Locale = 'de'): Board {
  const { scenarios, activeScenarioId } = scenariosOf(board, today, locale)
  const source = scenarios.find((scenario) => scenario.id === (init.copyFromId ?? activeScenarioId))
  if (source === undefined) return board
  const author = isScenarioAuthor(init.author) ? init.author : 'works_council'
  const name = init.name?.trim()
  const created: RestructuringScenario = {
    id: nextScenarioId(scenarios, author),
    name: name ? name : uniqueName(scenarioDefaultName(author, locale), scenarios),
    description: init.description ?? '',
    author,
    tom: copyTom(source.id === activeScenarioId ? board.tom : source.tom),
    parameters: { ...source.parameters, ...validParameters(init.parameters) },
    createdAt: today,
  }
  return advance(board, { scenarios: [...scenarios, created], activeScenarioId: created.id, tom: created.tom })
}

/**
 * Wechselt zum Szenario `id`: Dessen TOM ist nun das TOM des Boards. Das SOLL bleibt unverändert. Ein unbekanntes oder bereits
 * aktives Szenario lässt das Board unverändert.
 */
export function switchScenario(board: Board, id: string): Board {
  const target = board.scenarios?.find((scenario) => scenario.id === id)
  if (target === undefined || id === board.activeScenarioId) return board
  return advance(board, { activeScenarioId: id, tom: target.tom })
}

function patchedScenario(current: RestructuringScenario, patch: ScenarioPatch): RestructuringScenario {
  const parameters = validParameters(patch.parameters)
  const name = typeof patch.name === 'string' ? patch.name : current.name
  const description = typeof patch.description === 'string' ? patch.description : current.description
  const author = isScenarioAuthor(patch.author) ? patch.author : current.author
  const tsaMonths = parameters.tsaMonths ?? current.parameters.tsaMonths
  const targetTransferRatio = parameters.targetTransferRatio ?? current.parameters.targetTransferRatio
  const unchanged =
    name === current.name &&
    description === current.description &&
    author === current.author &&
    tsaMonths === current.parameters.tsaMonths &&
    targetTransferRatio === current.parameters.targetTransferRatio
  if (unchanged) return current
  return { ...current, name, description, author, parameters: { ...current.parameters, tsaMonths, targetTransferRatio } }
}

/**
 * Ändert Name, Beschreibung, Urheber und Parameter des Szenarios `id` (siehe `ScenarioPatch`); Kennung, TOM und Anlagedatum
 * bleiben. Name und Beschreibung werden unverändert gespeichert (auch mit Leerzeichen am Rand, damit Tippen möglich bleibt).
 * Mit `coalesceKey` (z. B. `<Kennung>:name`) bilden aufeinanderfolgende Änderungen mit demselben Schlüssel einen Schritt für
 * „Rückgängig“. Ändert sich nichts oder ist das Szenario unbekannt, bleibt das Board unverändert.
 */
export function updateScenario(board: Board, id: string, patch: ScenarioPatch, coalesceKey?: string): Board {
  const scenarios = board.scenarios
  const index = scenarios?.findIndex((scenario) => scenario.id === id) ?? -1
  if (scenarios === undefined || index < 0) return board
  const updated = patchedScenario(scenarios[index], patch)
  if (updated === scenarios[index]) return board
  return advanceCoalesced(board, { scenarios: scenarios.map((scenario, position) => (position === index ? updated : scenario)) }, coalesceKey)
}

/**
 * Löscht das Szenario `id`, nie das letzte. Löscht man das aktive, wird das erste verbleibende aktiv; dessen TOM ist dann das
 * TOM des Boards (das SOLL bleibt unverändert). Ein unbekanntes Szenario lässt das Board unverändert.
 */
export function removeScenario(board: Board, id: string): Board {
  const scenarios = board.scenarios
  if (scenarios === undefined || scenarios.length < 2 || !scenarios.some((scenario) => scenario.id === id)) return board
  const remaining = scenarios.filter((scenario) => scenario.id !== id)
  if (id !== board.activeScenarioId) return advance(board, { scenarios: remaining })
  return advance(board, { scenarios: remaining, activeScenarioId: remaining[0].id, tom: remaining[0].tom })
}

// ---------------------------------------------------------------------------------------------------------------------
// Einheiten-Angaben (Perimeter-Triage, Reifegrad) und Ausscheiden

const NO_UNIT_TAGS: UnitTags = Object.freeze({})

/**
 * Ändert die Angaben je Einheit (Triage und Reifegrad, siehe `setUnitTags` in perimeter.ts) und merkt den bisherigen Stand für
 * „Rückgängig“; ohne Änderung bleibt das Board unverändert, und werden die Angaben leer, steht `unitTags` nicht mehr im Board.
 * Mit `coalesceKey` bilden aufeinanderfolgende Änderungen mit demselben Schlüssel einen Schritt. Das Board bereinigt die
 * Angaben nicht beim Ändern der Organisation: Wer sie liest, ruft `pruneUnitTags` auf (siehe `Snapshot.unitTags`).
 */
export function editUnitTags(board: Board, update: (tags: UnitTags) => UnitTags, coalesceKey?: string): Board {
  const current = board.unitTags ?? NO_UNIT_TAGS
  const next = update(current)
  if (next === current || sameData(next, current)) return board
  return advanceCoalesced(board, { unitTags: Object.keys(next).length > 0 ? next : undefined }, coalesceKey)
}

/**
 * Das Ausscheiden in der gespeicherten Form (Namen, Personalnummer und Anmerkung ohne Leerzeichen am Rand, Stellenanteil nur
 * bei Teilzeit); `undefined`, wenn es sich keiner Person zuordnen lässt (weder Name noch Personalnummer) oder der Grund unbekannt ist.
 */
function storedDeparture(departure: Departure): Departure | undefined {
  const name = departure.name.trim()
  const personnelNumber = (departure.personnelNumber ?? '').trim()
  if ((name === '' && personnelNumber === '') || !DEPARTURE_REASONS.includes(departure.reason)) return undefined
  const fte = normalizeFte(departure.fte)
  const note = (departure.note ?? '').trim()
  return {
    oldNodeId: departure.oldNodeId,
    name,
    ...(personnelNumber === '' ? {} : { personnelNumber }),
    ...(fte === undefined ? {} : { fte }),
    reason: departure.reason,
    ...(note === '' ? {} : { note }),
  }
}

/**
 * Erfasst, dass eine Person geordnet ausscheidet (Rente, Altersteilzeit, Aufhebungsvertrag …). Je Person gibt es einen Eintrag
 * (Name bzw. Personalnummer, siehe `isSamePerson`): Wer schon erfasst ist, erhält den neuen Eintrag an seiner Stelle. Ohne Name
 * und Personalnummer oder mit unbekanntem Grund bleibt das Board unverändert.
 */
export function recordDeparture(board: Board, departure: Departure): Board {
  const stored = storedDeparture(departure)
  if (stored === undefined) return board
  const departures = board.departures ?? []
  const index = departures.findIndex((entry) => isSamePerson(entry, stored))
  if (index < 0) return advance(board, { departures: [...departures, stored] })
  if (sameData(departures[index], stored)) return board
  return advance(board, { departures: departures.map((entry, position) => (position === index ? stored : entry)) })
}

/**
 * Das Ausscheiden nach der Änderung: Ein vorhandenes Feld mit `undefined` bzw. leerem Text entfernt die optionale Angabe
 * (Personalnummer, Stellenanteil, Anmerkung); Name, Stelle und Grund behalten bei fehlender oder ungültiger Angabe ihren Wert.
 * Die Person muss erkennbar bleiben (Name oder Personalnummer), sonst gilt die Änderung insgesamt nicht.
 */
function patchedDeparture(current: Departure, patch: Partial<Departure>): Departure {
  const name = typeof patch.name === 'string' ? patch.name : current.name
  const oldNodeId = typeof patch.oldNodeId === 'string' ? patch.oldNodeId : current.oldNodeId
  const reason = patch.reason !== undefined && DEPARTURE_REASONS.includes(patch.reason) ? patch.reason : current.reason
  const personnelNumber = 'personnelNumber' in patch ? patch.personnelNumber : current.personnelNumber
  const fte = 'fte' in patch ? normalizeFte(patch.fte) : current.fte
  const note = 'note' in patch ? patch.note : current.note
  if (name.trim() === '' && (personnelNumber ?? '').trim() === '') return current
  const next: Departure = {
    oldNodeId,
    name,
    ...(personnelNumber === undefined || personnelNumber.trim() === '' ? {} : { personnelNumber }),
    ...(fte === undefined ? {} : { fte }),
    reason,
    ...(note === undefined || note.trim() === '' ? {} : { note }),
  }
  return sameData(next, current) ? current : next
}

/**
 * Ändert den Eintrag `index` des Ausscheidens (siehe `patchedDeparture`); Eingaben werden unverändert gespeichert, damit Tippen
 * möglich bleibt. Mit `coalesceKey` (z. B. `<Index>:note`) bilden aufeinanderfolgende Änderungen mit demselben Schlüssel einen
 * Schritt für „Rückgängig“. Ändert sich nichts oder gibt es den Eintrag nicht, bleibt das Board unverändert.
 */
export function updateDeparture(board: Board, index: number, patch: Partial<Departure>, coalesceKey?: string): Board {
  const departures = board.departures
  const current = departures !== undefined && Number.isInteger(index) ? departures[index] : undefined
  if (departures === undefined || current === undefined) return board
  const updated = patchedDeparture(current, patch)
  if (updated === current) return board
  return advanceCoalesced(board, { departures: departures.map((entry, position) => (position === index ? updated : entry)) }, coalesceKey)
}

/** Entfernt den Eintrag `index` des Ausscheidens; mit dem letzten steht `departures` nicht mehr im Board. */
export function removeDeparture(board: Board, index: number): Board {
  const departures = board.departures
  if (departures === undefined || !Number.isInteger(index) || departures[index] === undefined) return board
  const remaining = departures.filter((_, position) => position !== index)
  return advance(board, { departures: remaining.length > 0 ? remaining : undefined })
}
