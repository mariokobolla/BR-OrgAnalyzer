import type { OrgTree, PoolPerson, TomCapability, TransferConsent } from '../types.ts'
import { NO_DECISIONS, hasDecisions, type DecisionMap } from './decisions.ts'
import {
  acceptSuggestedOccupant,
  assignPoolPerson,
  dismissPoolPerson,
  moveToRetentionPool,
  moveToTransferPool,
  objectToTransfer,
  reconcilePool,
  releasePerson,
  setSuggestedTarget,
  setTransferConsent,
  type PlanState,
  type ReleaseMode,
} from './pool.ts'
import { sameOccupants } from './occupancy.ts'
import { applyTomToSoll, type TomApplyOptions, type TomApplyResult } from './tom.ts'
import { buildTree, clearAllSuggestions, toRecords, type BuildIssue, type BuildResult, type NodeRecord } from './treeEdit.ts'

/** Ein Stand von IST, SOLL, Mitarbeiter-Pool, TOM und Beschlüssen, zu dem „Rückgängig“ zurückkehren kann. */
export interface Snapshot {
  ist: OrgTree
  soll: OrgTree
  /** Personen ohne Planstelle im SOLL, Verbleib ungeklärt; siehe pool.ts */
  sollPool: readonly PoolPerson[]
  /** Funktionsblöcke des Target Operating Model (FTE-Planung); siehe tom.ts */
  tom: readonly TomCapability[]
  /** Beschlüsse des Betriebsrats zu den § 99-Maßnahmen; fehlt, solange keine gefasst sind (siehe decisions.ts) */
  decisions?: DecisionMap
}

export interface Board extends Snapshot {
  /** Frühere Stände von IST, SOLL, Pool, TOM und Beschlüssen für „Rückgängig“ */
  past: Snapshot[]
  /**
   * Rückgängig gemachte Stände für „Wiederholen“ (der zuletzt rückgängig gemachte steht hinten). Jede neue Änderung leert
   * die Liste: Wer nach „Rückgängig“ etwas anderes tut, kann das Verworfene nicht mehr wiederholen.
   */
  future: Snapshot[]
  /**
   * Letzte zusammengefasste Änderung am TOM: Mehrere Eingaben in dasselbe Feld (jede Ziffer ändert den Wert) bilden einen
   * Schritt für „Rückgängig“. Gilt nur, solange `past` unverändert ist, d. h. keine andere Änderung dazwischenkam.
   */
  coalesce?: { key: string; past: Snapshot[] }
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

export function createBoard(
  ist: OrgTree,
  soll: OrgTree = ist,
  sollPool: readonly PoolPerson[] = [],
  tom: readonly TomCapability[] = [],
  decisions?: DecisionMap,
): Board {
  return { ist, soll, sollPool, tom, ...(hasDecisions(decisions) ? { decisions } : {}), past: [], future: [] }
}

function snapshot({ ist, soll, sollPool, tom, decisions }: Board): Snapshot {
  return { ist, soll, sollPool, tom, ...(decisions === undefined ? {} : { decisions }) }
}

/**
 * Der Stand nach einer Änderung: der bisherige kommt auf `past` (oder `past` ist bereits fortgeschrieben, siehe `editTom`),
 * und `future` ist leer, denn eine neue Änderung beendet „Wiederholen“.
 */
function advance(board: Board, changes: Partial<Snapshot>, past: Snapshot[] = [...board.past, snapshot(board)]): Board {
  return { ...board, ...changes, past, future: [] }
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

/** Macht die letzte Änderung an IST, SOLL, Mitarbeiter-Pool oder TOM rückgängig; sie lässt sich mit `redoBoard` wiederholen. */
export function undoBoard(board: Board): Board {
  const last = board.past[board.past.length - 1]
  return last ? { ...last, past: board.past.slice(0, -1), future: [...board.future, snapshot(board)] } : board
}

/** „Wiederholen“: stellt die zuletzt rückgängig gemachte Änderung wieder her; ohne solche bleibt das Board unverändert. */
export function redoBoard(board: Board): Board {
  const next = board.future[board.future.length - 1]
  return next ? { ...next, past: [...board.past, snapshot(board)], future: board.future.slice(0, -1) } : board
}

/**
 * „Teil-XML zusammenführen“: Übernimmt den zusammengeführten Stand (siehe `applyXmlMerge` in xmlMerge.ts) und merkt den
 * bisherigen für „Rückgängig“. Das ganze Zusammenführen ist ein einziger Schritt; ändert es inhaltlich nichts (auch wenn die
 * Bäume dafür neu aufgebaut wurden), bleibt das Board unverändert.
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
 * einen einzigen Schritt für „Rückgängig“, solange nichts anderes dazwischen geändert wurde.
 */
export function editTom(
  board: Board,
  update: (tom: readonly TomCapability[]) => readonly TomCapability[],
  coalesceKey?: string,
): Board {
  const tom = update(board.tom)
  if (tom === board.tom) return board
  const merge = coalesceKey !== undefined && board.coalesce?.key === coalesceKey && board.coalesce.past === board.past
  const past = merge ? board.past : [...board.past, snapshot(board)]
  return { ...advance(board, { tom }, past), coalesce: coalesceKey === undefined ? undefined : { key: coalesceKey, past } }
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
  const merge = coalesceKey !== undefined && board.coalesce?.key === coalesceKey && board.coalesce.past === board.past
  const past = merge ? board.past : [...board.past, snapshot(board)]
  return {
    ...advance(board, { decisions: hasDecisions(next) ? next : undefined }, past),
    coalesce: coalesceKey === undefined ? undefined : { key: coalesceKey, past },
  }
}

/**
 * „In SOLL-Organisation & Pool überführen“: Das SOLL und der Mitarbeiter-Pool werden aus dem TOM abgeleitet und ersetzen
 * den bisherigen Stand (siehe `applyTomToSoll`); „Rückgängig“ stellt ihn wieder her. Das TOM selbst bleibt unverändert.
 */
export function applyTom(board: Board, options: TomApplyOptions): { board: Board; result: TomApplyResult } {
  const result = applyTomToSoll(board.ist, board.tom, options)
  return { board: advance(board, { soll: result.soll, sollPool: result.sollPool }), result }
}

/**
 * „Als neuen SOLL-Stand laden (HR-Rücklauf)“: Das SOLL (und, wenn übergeben, der Mitarbeiter-Pool) wird durch den Stand aus
 * der Datei von Human Resources ersetzt; das IST bleibt unverändert, und „Rückgängig“ stellt den bisherigen Stand wieder
 * her. Wer im neuen SOLL eine Stelle hat, liegt nicht mehr im Pool (siehe `reconcilePool`). Ändert sich nichts, bleibt das
 * Board unverändert.
 * @param sollPool Pool aus dem Rücklauf; ohne Angabe bleibt der bisherige Pool (soweit niemand im neuen SOLL eine Stelle hat)
 */
export function replaceSoll(board: Board, soll: OrgTree, sollPool?: readonly PoolPerson[]): Board {
  const pool = reconcilePool(soll, sollPool ?? board.sollPool)
  if (sameTree(soll, board.soll) && sameData(pool, board.sollPool)) return board
  return advance(board, { soll, sollPool: pool })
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

/** Nimmt die Person `poolIndex` als ausgeschieden aus dem Pool. Siehe `dismissPoolPerson`. */
export function dismissFromPool(board: Board, poolIndex: number): Board {
  return applyPlan(board, dismissPoolPerson(board, poolIndex))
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

/** Stand der Unterrichtung bzw. Zustimmung der Person `poolIndex` in Pool 2. Siehe `setTransferConsent`. */
export function setPoolConsent(board: Board, poolIndex: number, consent: TransferConsent): Board {
  return applyPlan(board, setTransferConsent(board, poolIndex, consent))
}

/** Geplante Zielstelle beim neuen Arbeitgeber der Person `poolIndex` in Pool 2. Siehe `setSuggestedTarget`. */
export function setPoolTarget(board: Board, poolIndex: number, targetId: string | undefined): Board {
  return applyPlan(board, setSuggestedTarget(board, poolIndex, targetId))
}

/** Übernimmt den Besetzungsvorschlag `suggestionIndex` der Stelle `nodeId`. Siehe `acceptSuggestedOccupant`. */
export function acceptSuggestion(board: Board, nodeId: string, suggestionIndex: number): Board {
  return applyPlan(board, acceptSuggestedOccupant(board, nodeId, suggestionIndex))
}
