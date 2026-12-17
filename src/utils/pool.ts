import type { EmployeeNode, OrgTree, PoolPerson, PositionOccupant, TransferConsent } from '../types.ts'
import { findPersonPosition, isSamePerson, isVacant, isValidIsoDate, poolPersonNode } from './betrvg.ts'
import { roundFte } from './fte.ts'
import { getNodeOccupants, occupancyOf } from './occupancy.ts'
import { effectiveDepartments, flattenTree, indexTree } from './tree.ts'
import { clearSuggestionsFor, removeNode, setNodeOccupants } from './treeEdit.ts'

/** Angaben, an denen sich eine Person erkennen lässt (siehe `isSamePerson`): Personalnummer, sonst Name. */
export type PersonRef = Pick<PositionOccupant, 'name' | 'personnelNumber'>

/**
 * Überschrift des Mitarbeiter-Pools als Ganzes (beide Pools zusammen), z. B. in der Management Summary der Vorlage.
 * Der Pool besteht aus zwei getrennten Pools, siehe `POOL1_TITLE` und `POOL2_TITLE`.
 */
export const POOL_TITLE = 'Mitarbeiter-Pool (ohne Stelle / Verbleib ungeklärt)'

/** Pool 1: Personen ohne Stelle, Verbleib ungeklärt beim Alt-Arbeitgeber; zählen voll beim Personalabbau (§ 111 BetrVG). */
export const POOL1_TITLE = 'Pool 1: Ohne Stelle / Verbleib ungeklärt (Alt-AG)'

/** Pool 2: Personen, deren Arbeitsverhältnis im Betriebsübergang (§ 613a BGB) auf den neuen Arbeitgeber übergeht. */
export const POOL2_TITLE = 'Pool 2: Übergang zum neuen Arbeitgeber (§ 613a BGB)'

/**
 * Pool der Käufer-Niederlassung im Aufbau (siehe `isAcquirerBuildUp` in projectState.ts): Personen, deren Arbeitsverhältnis
 * nach dem Plan übergeht und die dort noch keine Stelle haben. Pool 1 und Pool 2 gibt es dort nicht; den Stand des Übergangs
 * pflegt die Bank SE.
 */
export const ACQUIRER_POOL_TITLE = 'Übergang ohne Stelle (§ 613a BGB) – Zuordnung offen'

/** Kennzeichen an einer Person in Pool 1, die dem Übergang widersprochen hat. */
export const OBJECTION_LABEL = 'Widerspruch § 613a Abs. 6'

/**
 * Auswahltexte des Stands des Übergangs (Pool 2). Der Übergang braucht keine Zustimmung; offen ist nur, ob die Person
 * widerspricht (§ 613a Abs. 6 BGB): noch möglich, Frist ohne Widerspruch abgelaufen oder Verzicht auf den Widerspruch.
 */
export const TRANSFER_CONSENT_LABELS: Readonly<Record<TransferConsent, string>> = {
  pending: 'Offen – Widerspruch noch möglich',
  no_objection: 'Kein Widerspruch (Frist abgelaufen)',
  consented: 'Verzicht auf Widerspruch erklärt',
}

/** Frühere Auswahltexte (bis Version 1.0.6); der HR-Rücklauf erkennt sie weiterhin. */
export const LEGACY_TRANSFER_CONSENT_LABELS: Readonly<Record<TransferConsent, string>> = {
  pending: 'Unterrichtung / Zustimmung offen',
  no_objection: 'Kein Widerspruch',
  consented: 'Zustimmung erteilt',
}

/** Reihenfolge der Auswahl des Stands des Übergangs. */
export const TRANSFER_CONSENT_VALUES: readonly TransferConsent[] = ['pending', 'no_objection', 'consented']

/** Stand des Übergangs einer Person in Pool 2; ohne Angabe ist er offen (Widerspruch noch möglich). */
export function transferConsentOf(person: Pick<PoolPerson, 'transferConsent'>): TransferConsent {
  return person.transferConsent ?? 'pending'
}

/** Eine Person im Pool mit ihrer Position in der Liste des Pools. */
export interface IndexedPoolPerson {
  person: PoolPerson
  /** Position in `sollPool` */
  index: number
}

/**
 * Teilt den Mitarbeiter-Pool in Pool 1 (`retention`: ohne Stelle, Verbleib ungeklärt) und Pool 2 (`transfer`: Übergang
 * § 613a BGB). Die Reihenfolge bleibt erhalten; `index` ist die Position im gemeinsamen Pool.
 */
export function splitPool(pool: readonly PoolPerson[]): { retention: IndexedPoolPerson[]; transfer: IndexedPoolPerson[] } {
  const retention: IndexedPoolPerson[] = []
  const transfer: IndexedPoolPerson[] = []
  pool.forEach((person, index) => (person.transfer === true ? transfer : retention).push({ person, index }))
  return { retention, transfer }
}

/**
 * Was mit einer besetzten Stelle im SOLL geschieht, wenn man sie entfernt:
 * - `VACATE`: Nur die Person verlässt die Stelle. Die Stelle bleibt als Vakanz bestehen (Ausschreibung § 93), die
 *   Person kommt in den Mitarbeiter-Pool. Teilen sich mehrere Personen die Stelle, bleibt sie mit den übrigen
 *   besetzt, und der frei gewordene Anteil ist eine Teilvakanz.
 * - `DISSOLVE`: Die Stelle wird gestrichen (ihre Unterstellten rücken auf), alle Personen auf ihr kommen in den
 *   Mitarbeiter-Pool.
 * - `REMOVE`: Stelle und Person entfallen (z. B. Austritt, Rente); die Person kommt nicht in den Pool. Bei einer
 *   einzelnen Person einer geteilten Stelle entfällt nur sie, die Stelle bleibt bestehen.
 *
 * Bei `VACATE` und `DISSOLVE` wählt `transfer` den Pool: Pool 1 (Verbleib ungeklärt, Standard) oder Pool 2 (Übergang
 * § 613a BGB).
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
function toPoolPerson(
  node: EmployeeNode,
  occupant: PositionOccupant,
  soll: OrgTree,
  ist: OrgTree,
  transfer: boolean,
): PoolPerson {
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
    ...(transfer ? { transfer: true } : {}),
  }
}

/**
 * Entfernt die Besetzung einer Stelle im SOLL, siehe `ReleaseMode`. Eine vakante oder unbekannte Stelle lässt den
 * Stand unverändert. Dieselbe Person liegt nie doppelt im Pool.
 * @param ist Ausgangslage, aus der die bisherige Stelle der Person stammt
 * @param occupantIndex nur diese Person der Stelle (Position unter `getNodeOccupants`) löst sich bei `VACATE` und
 *   `REMOVE`; ohne Angabe alle. `DISSOLVE` betrifft immer die ganze Stelle.
 * @param transfer die Person kommt in Pool 2 (Übergang § 613a BGB) statt in Pool 1; ohne Wirkung bei `REMOVE`
 */
export function releasePerson(
  state: PlanState,
  nodeId: string,
  mode: ReleaseMode,
  ist: OrgTree = [],
  occupantIndex?: number,
  transfer = false,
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
    const person = toPoolPerson(node, occupant, state.soll, ist, transfer)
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

/** Ersetzt die Person `index` im Pool; der SOLL-Baum bleibt unverändert. */
function replacePoolPerson(state: PlanState, index: number, person: PoolPerson): PlanState {
  return { soll: state.soll, sollPool: state.sollPool.map((entry, position) => (position === index ? person : entry)) }
}

/** Die Person `index`, wenn sie im Pool liegt (und – mit `inTransferPool` – in Pool 2 bzw. Pool 1). */
function poolPersonAt(state: PlanState, index: number, inTransferPool?: boolean): PoolPerson | undefined {
  if (!Number.isInteger(index)) return undefined
  const person = state.sollPool[index]
  if (!person) return undefined
  return inTransferPool === undefined || (person.transfer === true) === inTransferPool ? person : undefined
}

/**
 * Verschiebt die Person `index` von Pool 1 in Pool 2 (Übergang zum neuen Arbeitgeber, § 613a BGB): Sie zählt dann nicht
 * mehr bei den Verbleibsanfragen (§ 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG). Ein früherer
 * Widerspruch (`objected613a`) entfällt damit. Liegt die Person schon in Pool 2, bleibt der Stand unverändert.
 */
export function moveToTransferPool(state: PlanState, index: number): PlanState {
  const person = poolPersonAt(state, index, false)
  if (!person) return state
  const { objected613a: _objected, ...rest } = person
  return replacePoolPerson(state, index, { ...rest, transfer: true })
}

/**
 * Verschiebt die Person `index` von Pool 2 zurück in Pool 1 (Verbleib ungeklärt), ohne Widerspruch: Der Übergang ist für
 * sie nicht mehr vorgesehen. Stand des Übergangs, Zugang der Unterrichtung und Zielstelle beim neuen Arbeitgeber entfallen.
 */
export function moveToRetentionPool(state: PlanState, index: number): PlanState {
  const person = poolPersonAt(state, index, true)
  if (!person) return state
  return replacePoolPerson(state, index, withoutTransferDetails(person))
}

/** Die Person ohne die Angaben zu Pool 2: Übergang, Stand, Zugang der Unterrichtung und Zielstelle. */
function withoutTransferDetails(person: PoolPerson): PoolPerson {
  const {
    transfer: _transfer,
    transferConsent: _consent,
    transferNoticeDate: _notice,
    suggestedTargetId: _target,
    ...rest
  } = person
  return rest
}

/**
 * Widerspruch der Person `index` gegen den Übergang (§ 613a Abs. 6 BGB): Das Arbeitsverhältnis geht nicht über, die Person
 * bleibt beim Alt-Arbeitgeber und liegt in Pool 1 (`objected613a`). Dort zählt sie bei den Verbleibsanfragen
 * (§ 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG) mit. Nur für Personen in Pool 2.
 */
export function objectToTransfer(state: PlanState, index: number): PlanState {
  const person = poolPersonAt(state, index, true)
  if (!person) return state
  return replacePoolPerson(state, index, { ...withoutTransferDetails(person), objected613a: true })
}

/** Setzt den Stand des Übergangs der Person `index` in Pool 2; „offen“ ist der Standard und wird nicht gespeichert. */
export function setTransferConsent(state: PlanState, index: number, consent: TransferConsent): PlanState {
  const person = poolPersonAt(state, index, true)
  if (!person || transferConsentOf(person) === consent) return state
  const { transferConsent: _consent, ...rest } = person
  return replacePoolPerson(state, index, consent === 'pending' ? rest : { ...rest, transferConsent: consent })
}

/**
 * Setzt den Zugang der Unterrichtung nach § 613a Abs. 5 BGB (ISO-Datum) bei der Person `index` in Pool 2; mit ihm beginnt
 * die Widerspruchsfrist (`calculateObjectionDeadline` in betrvg.ts). Leer entfernt ihn; ein ungültiges Datum ändert nichts.
 */
export function setTransferNoticeDate(state: PlanState, index: number, date: string | undefined): PlanState {
  const person = poolPersonAt(state, index, true)
  const next = (date ?? '').trim()
  if (!person || (next !== '' && !isValidIsoDate(next)) || (person.transferNoticeDate ?? '') === next) return state
  const { transferNoticeDate: _notice, ...rest } = person
  return replacePoolPerson(state, index, next === '' ? rest : { ...rest, transferNoticeDate: next })
}

/** Setzt die geplante Zielstelle beim neuen Arbeitgeber der Person `index` in Pool 2; leer entfernt sie. */
export function setSuggestedTarget(state: PlanState, index: number, targetId: string | undefined): PlanState {
  const person = poolPersonAt(state, index, true)
  const next = (targetId ?? '').trim()
  if (!person || (person.suggestedTargetId ?? '') === next) return state
  const { suggestedTargetId: _target, ...rest } = person
  return replacePoolPerson(state, index, next === '' ? rest : { ...rest, suggestedTargetId: next })
}

/**
 * Übernimmt den Besetzungsvorschlag `suggestionIndex` der Stelle `nodeId` (§ 613a-Zuordnung): Die vorgeschlagene Person
 * besetzt die Stelle mit ihrem Arbeitszeitanteil, höchstens der freien Kapazität; ein Rest bleibt als Teilvakanz offen.
 * Die Person verschwindet aus Pool 1 und Pool 2, falls sie dort liegt, und aus allen Vorschlägen. Der Stand bleibt
 * unverändert, wenn die Stelle keine freie Kapazität hat, die Person schon auf einer anderen Stelle des SOLL geführt wird
 * oder ihre Personalnummer dort vergeben ist.
 */
export function acceptSuggestedOccupant(state: PlanState, nodeId: string, suggestionIndex: number): PlanState {
  const target = indexTree(state.soll).get(nodeId)
  const suggestion = target?.suggestedOccupants?.[suggestionIndex]
  if (!target || !suggestion) return state
  const { remainingFte } = occupancyOf(target)
  if (remainingFte <= 0) return state
  const seat = findPersonPosition(state.soll, suggestion)
  if (seat && seat.id !== nodeId) return state

  const occupant: PositionOccupant = { ...suggestion, fte: roundFte(Math.min(suggestion.fte, remainingFte)) }
  const occupied = setNodeOccupants(state.soll, nodeId, [...getNodeOccupants(target), occupant])
  if (occupied === state.soll) return state
  return {
    soll: clearSuggestionsFor(occupied, suggestion),
    sollPool: state.sollPool.filter((person) => !isSamePerson(person, suggestion)),
  }
}

/** Ergebnis von `withdrawPerson`: der neue Stand und wo die Person bisher geführt war. */
export interface Withdrawal {
  state: PlanState
  /** Stellen, auf denen die Person stand: Sie sind jetzt vakant bzw. haben einen freien Anteil (Teilvakanz) */
  vacated: string[]
  /** Stellen, an denen ein Besetzungsvorschlag für die Person entfallen ist */
  proposals: string[]
  /** Die Person lag im Pool und ist dort entfernt */
  pooled: boolean
}

/**
 * Nimmt eine Person ganz aus dem geplanten Stand, ohne sie in einen Pool zu legen: von jeder Stelle, auf der sie geführt wird
 * (die Stelle bleibt als Vakanz bzw. ihr Anteil als Teilvakanz bestehen, Ausschreibung § 93 BetrVG), aus allen
 * Besetzungsvorschlägen und aus dem Pool. So bereinigt die Käufer-Niederlassung ihren Stand, wenn die Person dem Übergang
 * widerspricht (§ 613a Abs. 6 BGB): Ihr Arbeitsverhältnis bleibt bei der Bank SE. Führt der Stand die Person nirgends, bleibt
 * er unverändert.
 */
export function withdrawPerson(state: PlanState, person: PersonRef): Withdrawal {
  let soll = state.soll
  const vacated: string[] = []
  const proposals: string[] = []
  for (const node of flattenTree(state.soll)) {
    const occupants = getNodeOccupants(node)
    const staying = occupants.filter((occupant) => !isSamePerson(occupant, person))
    if (staying.length < occupants.length) {
      soll = setNodeOccupants(soll, node.id, staying)
      vacated.push(node.id)
    }
    if (node.suggestedOccupants?.some((suggestion) => isSamePerson(suggestion, person))) proposals.push(node.id)
  }
  if (proposals.length > 0) soll = clearSuggestionsFor(soll, person)
  const sollPool = state.sollPool.filter((entry) => !isSamePerson(entry, person))
  const pooled = sollPool.length < state.sollPool.length
  return { state: { soll, sollPool: pooled ? sollPool : state.sollPool }, vacated, proposals, pooled }
}

/** Wie `recordObjection` den Widerspruch erfasst hat. */
export type ObjectionOutcome =
  /** Aus Pool 2 nach Pool 1, in Pool 1 gekennzeichnet oder mit der bisherigen Stelle in Pool 1 aufgenommen */
  | 'recorded'
  /** Der Widerspruch war schon erfasst */
  | 'already'
  /** Die Person steht auf einer Stelle des SOLL: Ihr Arbeitsverhältnis bleibt ohnehin, in den Pool kommt sie nicht */
  | 'seated'
  /** Die Person ist weder im Pool noch im SOLL noch im IST zu finden (und es gibt keine Ersatzangaben) */
  | 'unknown'

/** Die erste Stelle des Baums, auf der die Person steht (auch bei Personalunion), mit ihrer Besetzung. */
function firstSeat(tree: OrgTree, person: PersonRef): { node: EmployeeNode; occupant: PositionOccupant } | undefined {
  for (const node of flattenTree(tree)) {
    const occupant = getNodeOccupants(node).find((candidate) => isSamePerson(candidate, person))
    if (occupant) return { node, occupant }
  }
  return undefined
}

/**
 * Erfasst den Widerspruch einer Person gegen den Übergang (§ 613a Abs. 6 BGB) bei der abgebenden Gesellschaft (Bank SE), wenn
 * er bei der Käufer-Niederlassung bekannt wird: aus Pool 2 nach Pool 1 (wie `objectToTransfer`), in Pool 1 mit Kennzeichen.
 * Liegt die Person weder im Pool noch auf einer Stelle des SOLL, kommt sie mit ihrer Stelle im IST in Pool 1, ohne Stelle im
 * IST mit den Angaben aus `fallback` (z. B. ihrem Pool-Eintrag bei der Käufer-Niederlassung). Ihr Arbeitsverhältnis besteht
 * fort; ohne Planstelle ist ihr Verbleib ungeklärt.
 * @param ist Ausgangslage der Gesellschaft, aus der die bisherige Stelle stammt
 */
export function recordObjection(
  state: PlanState,
  person: PersonRef,
  ist: OrgTree,
  fallback?: PoolPerson,
): { state: PlanState; outcome: ObjectionOutcome } {
  const index = state.sollPool.findIndex((entry) => isSamePerson(entry, person))
  if (index >= 0) {
    const entry = state.sollPool[index]
    if (entry.transfer === true) return { state: objectToTransfer(state, index), outcome: 'recorded' }
    if (entry.objected613a === true) return { state, outcome: 'already' }
    return { state: replacePoolPerson(state, index, { ...entry, objected613a: true }), outcome: 'recorded' }
  }
  if (firstSeat(state.soll, person)) return { state, outcome: 'seated' }
  const origin = firstSeat(ist, person)
  const entry = origin
    ? toPoolPerson(origin.node, origin.occupant, state.soll, ist, false)
    : fallback && withoutTransferDetails(fallback)
  if (!entry) return { state, outcome: 'unknown' }
  return { state: { soll: state.soll, sollPool: [...state.sollPool, { ...entry, objected613a: true }] }, outcome: 'recorded' }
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
