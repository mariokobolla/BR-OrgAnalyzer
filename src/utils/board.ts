import type { OrgTree } from '../types.ts'
import { buildTree, toRecords, type BuildIssue, type BuildResult, type NodeRecord } from './treeEdit.ts'

/** Ein Stand von IST und SOLL, zu dem „Rückgängig“ zurückkehren kann. */
export interface Snapshot {
  ist: OrgTree
  soll: OrgTree
}

export interface Board extends Snapshot {
  /** Frühere Stände von IST und SOLL für „Rückgängig“ */
  past: Snapshot[]
}

/** Fachliche Angaben einer Stelle, die beim Abgleich von IST-Korrekturen feldweise übernommen werden. */
const MERGE_FIELDS = [
  'name',
  'personnelNumber',
  'title',
  'structureRole',
  'grade',
  'location',
  'department',
  'isInternal',
] as const

/** Alle Angaben, in denen sich zwei Stände einer Stelle unterscheiden können. */
const COMPARED_FIELDS = [...MERGE_FIELDS, 'managerId'] as const

export function createBoard(ist: OrgTree, soll: OrgTree = ist): Board {
  return { ist, soll, past: [] }
}

function snapshot({ ist, soll }: Board): Snapshot {
  return { ist, soll }
}

function sameRecord(a: NodeRecord, b: NodeRecord): boolean {
  return COMPARED_FIELDS.every((field) => a[field] === b[field])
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
    for (const field of MERGE_FIELDS) {
      if (before[field] === record[field]) copyField(record, after, field)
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

/** Ändert das SOLL und merkt den bisherigen Stand für „Rückgängig“; ohne Änderung bleibt das Board unverändert. */
export function editSoll(board: Board, update: (soll: OrgTree) => OrgTree): Board {
  const soll = update(board.soll)
  return soll === board.soll ? board : { ...board, soll, past: [...board.past, snapshot(board)] }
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

  const past = [...board.past, snapshot(board)]
  if (sameTree(board.ist, board.soll)) return { board: { ist, soll: ist, past }, sync: 'followed', issues: [] }

  const merged = mergeBaseline(board.ist, ist, board.soll)
  if (merged.issues.length > 0) return { board: { ist, soll: board.soll, past }, sync: 'conflict', issues: merged.issues }
  return { board: { ist, soll: merged.tree, past }, sync: 'merged', issues: [] }
}

/** Macht die letzte Änderung an IST oder SOLL rückgängig. */
export function undoBoard(board: Board): Board {
  const last = board.past[board.past.length - 1]
  return last ? { ...last, past: board.past.slice(0, -1) } : board
}

/** „IST nach SOLL übertragen“: verwirft die geplanten Änderungen, das SOLL entspricht wieder dem IST. */
export function copyIstToSoll(board: Board): Board {
  if (sameTree(board.ist, board.soll)) return board
  return { ...board, soll: board.ist, past: [...board.past, snapshot(board)] }
}

/** „SOLL als neues IST übernehmen“: der geplante Stand wird zur Ausgangslage der nächsten Reorganisation. */
export function adoptSollAsIst(board: Board): Board {
  if (sameTree(board.ist, board.soll)) return board
  return { ...board, ist: board.soll, past: [...board.past, snapshot(board)] }
}
