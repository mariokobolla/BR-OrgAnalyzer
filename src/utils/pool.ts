import type { EmployeeNode, OrgTree, PoolPerson, PositionOccupant } from '../types.ts'
import { findPersonPosition, isSamePerson, isVacant, poolPersonNode } from './betrvg.ts'
import { roundFte } from './fte.ts'
import { getNodeOccupants, occupancyOf } from './occupancy.ts'
import { effectiveDepartments, indexTree } from './tree.ts'
import { removeNode, setNodeOccupants } from './treeEdit.ts'

/** Überschrift des Mitarbeiter-Pools in Oberfläche und Beschlussvorlage. */
export const POOL_TITLE = 'Mitarbeiter-Pool (ohne Stelle / Verbleib ungeklärt)'

/**
 * Was mit einer besetzten Stelle im SOLL geschieht, wenn man sie entfernt:
 * - `VACATE`: Nur die Person verlässt die Stelle. Die Stelle bleibt als Vakanz bestehen (Ausschreibung § 93), die
 *   Person kommt in den Mitarbeiter-Pool. Teilen sich mehrere Personen die Stelle, bleibt sie mit den übrigen
 *   besetzt, und der frei gewordene Anteil ist eine Teilvakanz.
 * - `DISSOLVE`: Die Stelle wird gestrichen (ihre Unterstellten rücken auf), alle Personen auf ihr kommen in den
 *   Mitarbeiter-Pool.
 * - `REMOVE`: Stelle und Person entfallen (z. B. Austritt, Rente); die Person kommt nicht in den Pool. Bei einer
 *   einzelnen Person einer geteilten Stelle entfällt nur sie, die Stelle bleibt bestehen.
 */
export type ReleaseMode = 'VACATE' | 'DISSOLVE' | 'REMOVE'

/** Der geplante Stand: SOLL-Baum und Mitarbeiter-Pool ändern sich bei den Aktionen gemeinsam. */
export interface PlanState {
  soll: OrgTree
  sollPool: readonly PoolPerson[]
}

/**
 * Momentaufnahme der Person und ihrer bisherigen Stelle. Bisherige Stelle ist die im IST, denn dort stand die Person
 * vor der Planung; ist sie dort nicht geführt (z. B. eine geplante Einstellung), die Stelle im SOLL. Der Stellenanteil
 * ist der Arbeitszeitanteil der Person (nur gesetzt, wenn er von 1,0 abweicht).
 */
function toPoolPerson(node: EmployeeNode, occupant: PositionOccupant, soll: OrgTree, ist: OrgTree): PoolPerson {
  const origin = findPersonPosition(ist, occupant, node.id)
  const position = origin ?? node
  return {
    oldNodeId: position.id,
    name: occupant.name.trim(),
    ...(occupant.personnelNumber ? { personnelNumber: occupant.personnelNumber } : {}),
    oldTitle: position.title,
    oldGrade: position.grade,
    oldLocation: position.location,
    oldDepartment: effectiveDepartments(origin ? ist : soll).get(position.id) ?? '',
    isInternal: occupant.isInternal,
    ...(occupant.fte !== 1 ? { fte: occupant.fte } : {}),
  }
}

/**
 * Entfernt die Besetzung einer Stelle im SOLL, siehe `ReleaseMode`. Eine vakante oder unbekannte Stelle lässt den
 * Stand unverändert. Dieselbe Person liegt nie doppelt im Pool.
 * @param ist Ausgangslage, aus der die bisherige Stelle der Person stammt
 * @param occupantIndex nur diese Person der Stelle (Position unter `getNodeOccupants`) löst sich bei `VACATE` und
 *   `REMOVE`; ohne Angabe alle. `DISSOLVE` betrifft immer die ganze Stelle.
 */
export function releasePerson(
  state: PlanState,
  nodeId: string,
  mode: ReleaseMode,
  ist: OrgTree = [],
  occupantIndex?: number,
): PlanState {
  const node = indexTree(state.soll).get(nodeId)
  if (!node || isVacant(node)) return state
  const occupants = getNodeOccupants(node)
  const only = occupantIndex !== undefined && mode !== 'DISSOLVE'
  if (only && occupants[occupantIndex] === undefined) return state
  const leaving = only ? [occupants[occupantIndex]] : occupants
  const staying = only ? occupants.filter((_, position) => position !== occupantIndex) : []

  if (mode === 'REMOVE') {
    const soll = only ? setNodeOccupants(state.soll, nodeId, staying) : removeNode(state.soll, nodeId)
    return { soll, sollPool: state.sollPool }
  }

  const soll = mode === 'VACATE' ? setNodeOccupants(state.soll, nodeId, staying) : removeNode(state.soll, nodeId)
  const sollPool = [...state.sollPool]
  for (const occupant of leaving) {
    const person = toPoolPerson(node, occupant, state.soll, ist)
    if (!sollPool.some((entry) => isSamePerson(entry, person))) sollPool.push(person)
  }
  return { soll, sollPool: sollPool.length === state.sollPool.length ? state.sollPool : sollPool }
}

/**
 * Besetzt die Stelle `targetId` mit der Person `index` aus dem Pool. Name, Personalnummer und Status intern/extern
 * wechseln auf die Stelle; Titel, Grade, Abteilung, Standort und Führungskraft der Stelle bleiben, denn das ist die
 * ausgeschriebene Stelle (wie bei `fillVacancy`). Die Stelle muss vakant sein oder freie Kapazität haben (Teilvakanz):
 * Die Person behält ihren Arbeitszeitanteil, höchstens die freie Kapazität der Stelle, und kommt zu den übrigen
 * Besetzungen hinzu; ein Rest bleibt als Teilvakanz offen. Der Stand bleibt unverändert, wenn die Stelle keine freie
 * Kapazität hat oder die Personalnummer der Person im SOLL bereits an anderer Stelle geführt wird.
 */
export function assignPoolPerson(state: PlanState, index: number, targetId: string): PlanState {
  const person = state.sollPool[index]
  const target = indexTree(state.soll).get(targetId)
  if (!person || !target || isVacant(poolPersonNode(person, index))) return state
  const { remainingFte } = occupancyOf(target)
  if (remainingFte <= 0) return state

  const occupant: PositionOccupant = {
    name: person.name,
    ...(person.personnelNumber ? { personnelNumber: person.personnelNumber } : {}),
    fte: roundFte(Math.min(person.fte ?? 1, remainingFte)),
    isInternal: person.isInternal,
  }
  const soll = setNodeOccupants(state.soll, targetId, [...getNodeOccupants(target), occupant])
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
