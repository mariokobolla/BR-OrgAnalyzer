import type { EmployeeNode, OrgTree, PoolPerson } from '../types.ts'
import { findPersonPosition, isSamePerson, isVacant, poolPersonNode } from './betrvg.ts'
import { effectiveDepartments, indexTree } from './tree.ts'
import { removeNode, updateNode } from './treeEdit.ts'

/** Überschrift des Mitarbeiter-Pools in Oberfläche und Beschlussvorlage. */
export const POOL_TITLE = 'Mitarbeiter-Pool (ohne Stelle / Verbleib ungeklärt)'

/**
 * Was mit einer besetzten Stelle im SOLL geschieht, wenn man sie entfernt:
 * - `VACATE`: Nur die Person verlässt die Stelle. Die Stelle bleibt als Vakanz bestehen (Ausschreibung § 93), die
 *   Person kommt in den Mitarbeiter-Pool.
 * - `DISSOLVE`: Die Stelle wird gestrichen (ihre Unterstellten rücken auf), die Person kommt in den Mitarbeiter-Pool.
 * - `REMOVE`: Stelle und Person entfallen (z. B. Austritt, Rente); die Person kommt nicht in den Pool.
 */
export type ReleaseMode = 'VACATE' | 'DISSOLVE' | 'REMOVE'

/** Der geplante Stand: SOLL-Baum und Mitarbeiter-Pool ändern sich bei den Aktionen gemeinsam. */
export interface PlanState {
  soll: OrgTree
  sollPool: readonly PoolPerson[]
}

/**
 * Momentaufnahme der Person und ihrer bisherigen Stelle. Bisherige Stelle ist die im IST, denn dort stand die Person
 * vor der Planung; ist sie dort nicht geführt (z. B. eine geplante Einstellung), die Stelle im SOLL.
 */
function toPoolPerson(node: EmployeeNode, soll: OrgTree, ist: OrgTree): PoolPerson {
  const origin = findPersonPosition(ist, node, node.id)
  const position = origin ?? node
  return {
    oldNodeId: position.id,
    name: node.name.trim(),
    ...(node.personnelNumber ? { personnelNumber: node.personnelNumber } : {}),
    oldTitle: position.title,
    oldGrade: position.grade,
    oldLocation: position.location,
    oldDepartment: effectiveDepartments(origin ? ist : soll).get(position.id) ?? '',
    isInternal: node.isInternal,
    ...(node.fte !== undefined ? { fte: node.fte } : {}),
  }
}

/**
 * Entfernt die Besetzung einer Stelle im SOLL, siehe `ReleaseMode`. Eine vakante oder unbekannte Stelle lässt den
 * Stand unverändert. Dieselbe Person liegt nie doppelt im Pool.
 * @param ist Ausgangslage, aus der die bisherige Stelle der Person stammt
 */
export function releasePerson(state: PlanState, nodeId: string, mode: ReleaseMode, ist: OrgTree = []): PlanState {
  const node = indexTree(state.soll).get(nodeId)
  if (!node || isVacant(node)) return state
  if (mode === 'REMOVE') return { soll: removeNode(state.soll, nodeId), sollPool: state.sollPool }

  const person = toPoolPerson(node, state.soll, ist)
  const soll =
    mode === 'VACATE'
      ? updateNode(state.soll, nodeId, { name: '', personnelNumber: undefined })
      : removeNode(state.soll, nodeId)
  const sollPool = state.sollPool.some((entry) => isSamePerson(entry, person))
    ? state.sollPool
    : [...state.sollPool, person]
  return { soll, sollPool }
}

/**
 * Besetzt die Vakanz `targetId` mit der Person `index` aus dem Pool. Name, Personalnummer und Status intern/extern
 * wechseln auf die Stelle; Titel, Grade, Abteilung, Standort und Führungskraft der Stelle bleiben, denn das ist die
 * ausgeschriebene Stelle (wie bei `fillVacancy`). Der Stand bleibt unverändert, wenn die Stelle nicht vakant ist oder
 * die Personalnummer der Person im SOLL bereits an anderer Stelle geführt wird.
 */
export function assignPoolPerson(state: PlanState, index: number, targetId: string): PlanState {
  const person = state.sollPool[index]
  const target = indexTree(state.soll).get(targetId)
  if (!person || !target || !isVacant(target) || isVacant(poolPersonNode(person, index))) return state

  const soll = updateNode(state.soll, targetId, {
    name: person.name,
    personnelNumber: person.personnelNumber,
    isInternal: person.isInternal,
  })
  if (soll === state.soll) return state
  return { soll, sollPool: state.sollPool.filter((_, position) => position !== index) }
}

/**
 * Nimmt die Person `index` aus dem Pool, ohne ihr eine Stelle zu geben: Sie gilt als ausgeschieden. Im Vergleich ist das
 * ein gewöhnlicher Wegfall.
 */
export function dismissPoolPerson(state: PlanState, index: number): PlanState {
  if (!Number.isInteger(index) || index < 0 || index >= state.sollPool.length) return state
  return { soll: state.soll, sollPool: state.sollPool.filter((_, position) => position !== index) }
}

/**
 * Entfernt Personen aus dem Pool, die im SOLL inzwischen auf einer Stelle geführt werden (z. B. weil ihr Name von Hand
 * in eine Vakanz eingetragen wurde): Wer eine Stelle hat, liegt nicht mehr im Pool. Bei gleichnamigen Personen ohne
 * Personalnummer bleibt der Eintrag bestehen, damit kein ungeklärter Fall verloren geht. Ohne Änderung kommt dieselbe
 * Liste zurück.
 */
export function reconcilePool(soll: OrgTree, pool: readonly PoolPerson[]): readonly PoolPerson[] {
  if (pool.length === 0) return pool
  const remaining = pool.filter((person) => findPersonPosition(soll, person) === undefined)
  return remaining.length === pool.length ? pool : remaining
}
