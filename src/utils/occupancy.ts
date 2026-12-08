import type { EmployeeNode, PositionOccupant } from '../types.ts'
import { FTE_MAX, fteOf, isValidFte, normalizeFte, roundFte, sumFte } from './fte.ts'

/**
 * Besetzung von Planstellen: Stelle und Person sind getrennt, und mehrere Personen können sich eine Stelle teilen (n:1,
 * z. B. 60 % + 40 %). Die Kapazität einer Stelle beträgt höchstens 1,0 FTE.
 *
 * Gespeichert wird die Besetzung in dieser Form, die `normalizeOccupancy` herstellt:
 * - Vakanz: leerer Name; `fte` ist die Kapazität der Stelle (nur wenn ≠ 1,0).
 * - Eine Person: `name`, `personnelNumber`, `isInternal` und `fte` (Arbeitszeitanteil) am Knoten, wie bisher. Die
 *   Kapazität der Stelle ist dann der Arbeitszeitanteil; weicht sie davon ab (z. B. eine 60-%-Kraft auf einer 1,0-Stelle),
 *   steht sie in `positionCapacity`.
 * - Mehrere Personen: `occupants`; `name` nennt alle Namen, `positionCapacity` steht nur, wenn sie von 1,0 abweicht.
 * So bleiben Stände mit einer Person je Stelle unverändert, und ihre Kapazität ändert sich nicht.
 */

/** Kennzeichnungen im Namensfeld, die eine unbesetzte Stelle ausdrücken. */
const VACANCY_MARKER = /^(vakant|vacant|unbesetzt|offen|n\.?\s?n\.?|tbd|-|–)$/i

/**
 * Englische und französische Kennzeichnungen. Es zählt immer der ganze Name, nie ein Teil davon („Open Source Spezialist“
 * ist keine Vakanz); „à pourvoir“ gilt auch ohne Akzent.
 */
const FOREIGN_VACANCY_MARKER =
  /^(?:open|to\s+be\s+determined|unfilled|to\s+be\s+hired|poste\s+vacant|non\s+pourvu|(?:à|a\u0300?)\s+pourvoir|poste\s+(?:à|a\u0300?)\s+pourvoir|vacance)$/i

/** Ausdrückliche Vakanz-Kennzeichnung wie „vakant“, „N.N.“, „open“ oder „poste vacant“ (ein leerer Name zählt nicht dazu). */
export function isVacancyMarker(name: string): boolean {
  const text = name.trim()
  return VACANCY_MARKER.test(text) || FOREIGN_VACANCY_MARKER.test(text)
}

/** Name leer oder ausdrückliche Vakanz-Kennzeichnung. */
export function isVacantName(name: string): boolean {
  return name.trim() === '' || isVacancyMarker(name)
}

/** Personalnummer in der Form, in der sie verglichen wird: ohne Leerraum, ohne Unterscheidung der Schreibweise. */
export function normalizePersonnelNumber(value: string | undefined): string {
  return (value ?? '').trim().toUpperCase()
}

/** Angaben einer Stelle, aus denen sich ihre Besetzung ergibt. */
export interface OccupancyFields {
  name: string
  personnelNumber?: string
  isInternal?: boolean
  fte?: number
  positionCapacity?: number
  occupants?: readonly PositionOccupant[]
}

/** Name der Person für Oberfläche und Beschlussvorlage; ohne Namen die Personalnummer. */
export function occupantName(occupant: Pick<PositionOccupant, 'name' | 'personnelNumber'>): string {
  return occupant.name.trim() || (occupant.personnelNumber ?? '').trim()
}

/** Eine Person ist erkennbar: Name oder Personalnummer vorhanden und keine Vakanz-Kennzeichnung. */
export function hasOccupantIdentity(occupant: Pick<PositionOccupant, 'name' | 'personnelNumber'>): boolean {
  if (isVacancyMarker(occupant.name)) return false
  return occupant.name.trim() !== '' || normalizePersonnelNumber(occupant.personnelNumber) !== ''
}

/** Die Person der bisherigen 1:1-Form (Felder am Knoten); `null`, wenn die Stelle vakant ist. */
function legacyOccupant(node: OccupancyFields): PositionOccupant | null {
  if (!hasOccupantIdentity(node)) return null
  const personnelNumber = (node.personnelNumber ?? '').trim()
  return {
    name: node.name.trim(),
    ...(personnelNumber === '' ? {} : { personnelNumber }),
    fte: fteOf(node),
    isInternal: node.isInternal ?? true,
  }
}

/**
 * Alle Personen auf der Stelle. Bei älteren Ständen ohne `occupants` ist das die eine Person der Felder am Knoten (oder
 * niemand bei einer Vakanz); ist `occupants` gesetzt, ist es maßgeblich.
 */
export function getNodeOccupants(node: OccupancyFields): PositionOccupant[] {
  if (node.occupants !== undefined) return node.occupants.filter(hasOccupantIdentity).map((occupant) => ({ ...occupant }))
  const legacy = legacyOccupant(node)
  return legacy ? [legacy] : []
}

/**
 * Eine Stelle ist vakant, wenn niemand auf ihr geführt wird: Der Name trägt eine Vakanz-Kennzeichnung
 * („vakant“, „N.N.“ …), oder Name und Personalnummer fehlen. Eine Personalnummer allein belegt die Stelle
 * (z. B. bei anonymisierten Namen), ein Name ohne Personalnummer ebenso (Personalnummern sind optional). Bei mehreren
 * Besetzungen zählt `occupants`.
 */
export function isVacant(node: OccupancyFields): boolean {
  if (node.occupants !== undefined) return getNodeOccupants(node).length === 0
  return !hasOccupantIdentity(node)
}

/** Name der Person (bei mehreren: aller Personen, getrennt durch „ / “) für Oberfläche und Vorlage; bei Vakanz leer. */
export function displayName(node: OccupancyFields): string {
  return getNodeOccupants(node).map(occupantName).join(' / ')
}

/**
 * Darf die Eingabe mehrerer Personen zurück zur Einzelansicht (eine Person bzw. Vakanz)? Ja bei höchstens einer Person, die
 * die ganze Kapazität der Stelle einnimmt (oder bei einer Vakanz): Die Einzelansicht kennt keine Teilvakanz, sie würde beim
 * Zurückwechseln verloren gehen.
 * @param shares Arbeitszeitanteile der erkennbaren Personen (FTE; `undefined` = ungültige Eingabe)
 * @param capacity Kapazität der Stelle in FTE; `undefined` = ungültige Eingabe
 */
export function canCollapseToSingle(shares: readonly (number | undefined)[], capacity: number | undefined): boolean {
  if (capacity === undefined || shares.length > 1) return false
  const [share] = shares
  return shares.length === 0 || (share !== undefined && sumFte([share]) === sumFte([capacity]))
}

/** Kapazität der Stelle in FTE: ausdrücklich gesetzt, bei mehreren Besetzungen 1,0, sonst der Stellenanteil. */
export function positionCapacityOf(node: OccupancyFields): number {
  if (isValidFte(node.positionCapacity)) return roundFte(node.positionCapacity)
  if (node.occupants !== undefined) return FTE_MAX
  return fteOf(node)
}

/** Summe der Arbeitszeitanteile aller Personen auf der Stelle. */
export function occupiedFteOf(node: OccupancyFields): number {
  return sumFte(getNodeOccupants(node).map((occupant) => occupant.fte))
}

/** Anzahl der Personen auf der Stelle (Köpfe). Das Arbeitsrecht zählt Köpfe, nicht FTE. */
export function headcountOf(node: OccupancyFields): number {
  return getNodeOccupants(node).length
}

/**
 * Direkte Mitarbeitende einer Führungskraft in Köpfen: Jede unterstellte Stelle zählt mindestens einmal (auch eine
 * vakante, wie bisher), bei mehreren Besetzungen jede Person – Teilzeitkräfte zählen als voller Kopf, nicht als FTE.
 */
export function directReportHeads(node: { children: readonly OccupancyFields[] }): number {
  return node.children.reduce((sum, child) => sum + Math.max(1, headcountOf(child)), 0)
}

/** Gleiche Personen in gleicher Reihenfolge mit gleichen Angaben; zwei fehlende Besetzungen sind gleich. */
export function sameOccupants(
  a: readonly PositionOccupant[] | undefined,
  b: readonly PositionOccupant[] | undefined,
): boolean {
  if (a === undefined || b === undefined) return a === b
  return (
    a.length === b.length &&
    a.every(
      (person, index) =>
        person.name === b[index].name &&
        person.personnelNumber === b[index].personnelNumber &&
        person.fte === b[index].fte &&
        person.isInternal === b[index].isInternal,
    )
  )
}

/** Besetzung einer Stelle in Zahlen. */
export interface Occupancy {
  occupants: PositionOccupant[]
  /** Kapazität der Stelle in FTE */
  capacity: number
  /** Summe der Arbeitszeitanteile */
  occupiedFte: number
  /** Freie Kapazität (nie negativ); bei einer Vakanz die ganze Kapazität */
  remainingFte: number
  headcount: number
  /** Besetzt, aber nicht voll: freie Teilkapazität (Teilvakanz), z. B. 40 % einer Stelle mit einer 60-%-Kraft */
  partiallyVacant: boolean
  /** Mehr Arbeitszeit auf der Stelle, als ihre Kapazität zulässt (in FTE; 0 = nicht überbelegt) */
  overbookedFte: number
}

/** Kapazität, Besetzung, freie Kapazität und Köpfe einer Stelle. */
export function occupancyOf(node: OccupancyFields): Occupancy {
  const occupants = getNodeOccupants(node)
  const capacity = positionCapacityOf(node)
  const occupiedFte = sumFte(occupants.map((occupant) => occupant.fte))
  const difference = sumFte([capacity, -occupiedFte])
  return {
    occupants,
    capacity,
    occupiedFte,
    remainingFte: Math.max(0, difference),
    headcount: occupants.length,
    partiallyVacant: occupants.length > 0 && difference > 0,
    overbookedFte: Math.max(0, -difference),
  }
}

/** Bereinigte Besetzung: Namen getrennt, Personalnummer ohne Leerraum, gültiger Arbeitszeitanteil (sonst 1,0). */
function cleanOccupant(occupant: PositionOccupant): PositionOccupant {
  const personnelNumber = (occupant.personnelNumber ?? '').trim()
  return {
    name: isVacancyMarker(occupant.name) ? '' : occupant.name.trim(),
    ...(personnelNumber === '' ? {} : { personnelNumber }),
    fte: isValidFte(occupant.fte) ? roundFte(occupant.fte) : FTE_MAX,
    isInternal: occupant.isInternal !== false,
  }
}

/** Dieselbe Person: gleiche Personalnummer, sonst – wenn eine fehlt – gleicher Name (Groß-/Kleinschreibung unerheblich). */
export function sameOccupantPerson(
  a: Pick<PositionOccupant, 'name' | 'personnelNumber'>,
  b: Pick<PositionOccupant, 'name' | 'personnelNumber'>,
): boolean {
  const left = normalizePersonnelNumber(a.personnelNumber)
  const right = normalizePersonnelNumber(b.personnelNumber)
  if (left !== '' && right !== '') return left === right
  const name = a.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('de')
  return name !== '' && name === b.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('de')
}

/**
 * Bereinigt die Besetzungsvorschläge einer Stelle (verändert den Knoten): nur erkennbare Personen, jede höchstens einmal,
 * und niemand, der die Stelle bereits besetzt (der Vorschlag ist dann erfüllt). Ohne Vorschläge fehlt das Feld ganz.
 */
function normalizeSuggestions(node: EmployeeNode, seated: readonly PositionOccupant[]): void {
  const suggestions: PositionOccupant[] = []
  for (const suggestion of (node.suggestedOccupants ?? []).map(cleanOccupant).filter(hasOccupantIdentity)) {
    const taken = seated.some((person) => sameOccupantPerson(person, suggestion))
    if (!taken && !suggestions.some((person) => sameOccupantPerson(person, suggestion))) suggestions.push(suggestion)
  }
  if (suggestions.length === 0) delete node.suggestedOccupants
  else node.suggestedOccupants = suggestions
}

/**
 * Stellt die gespeicherte Form der Besetzung her (verändert den Knoten): Eine Person steht in den Feldern am Knoten,
 * mehrere stehen in `occupants`, eine Vakanz hat keinen Namen. Die Kapazität der Stelle bleibt dabei erhalten (siehe
 * Kopf der Datei). Mehrfaches Anwenden ändert nichts mehr.
 */
export function normalizeOccupancy(node: EmployeeNode): void {
  const explicit = node.occupants !== undefined
  const source: PositionOccupant[] = explicit ? node.occupants! : legacyOccupant(node) ? [legacyOccupant(node)!] : []
  const occupants = source.map(cleanOccupant).filter(hasOccupantIdentity)

  let capacity: number
  if (isValidFte(node.positionCapacity)) capacity = roundFte(node.positionCapacity)
  else if (explicit) capacity = FTE_MAX
  else capacity = normalizeFte(node.fte) ?? FTE_MAX

  delete node.occupants
  delete node.positionCapacity

  if (occupants.length >= 2) {
    node.occupants = occupants
    node.name = occupants.map(occupantName).join(' / ')
    delete node.personnelNumber
    node.isInternal = occupants.some((occupant) => occupant.isInternal)
    delete node.fte
    if (capacity !== FTE_MAX) node.positionCapacity = capacity
  } else if (occupants.length === 1) {
    const [occupant] = occupants
    node.name = occupant.name
    if (occupant.personnelNumber) node.personnelNumber = occupant.personnelNumber
    else delete node.personnelNumber
    node.isInternal = occupant.isInternal
    const fte = normalizeFte(occupant.fte)
    if (fte === undefined) delete node.fte
    else node.fte = fte
    if (capacity !== occupant.fte) node.positionCapacity = capacity
  } else {
    node.name = ''
    delete node.personnelNumber
    const fte = normalizeFte(capacity)
    if (fte === undefined) delete node.fte
    else node.fte = fte
  }
  normalizeSuggestions(node, occupants)
}

/**
 * Setzt die Personen auf der Stelle (verändert den Knoten). Die Kapazität der Stelle bleibt erhalten, auch wenn sie bei
 * einer Person bisher aus deren Arbeitszeitanteil folgte.
 */
export function setOccupants(node: EmployeeNode, occupants: readonly PositionOccupant[]): void {
  const capacity = positionCapacityOf(node)
  node.occupants = occupants.map((occupant) => ({ ...occupant }))
  node.positionCapacity = capacity
  normalizeOccupancy(node)
}
