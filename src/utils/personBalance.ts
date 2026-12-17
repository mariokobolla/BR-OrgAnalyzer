import type {
  BilateralInput,
  Departure,
  DepartureReason,
  EmployeeNode,
  OrgTree,
  PoolPerson,
  PositionOccupant,
  TransferConsent,
} from '../types.ts'
import { TEXTS } from '../i18n/areas/personText.ts'
import type { Locale } from '../i18n/locale.ts'
import { sumFte } from './fte.ts'
import { getNodeOccupants, normalizePersonnelNumber, occupantName } from './occupancy.ts'
import { splitPool, transferConsentOf } from './pool.ts'
import { effectiveDepartments, flattenTree } from './tree.ts'

/**
 * Personenbilanz der Restrukturierung (Teilbetriebsübergang § 613a BGB) mit dem Erhaltungssatz und der bilateralen
 * Zuordnungsmatrix. Jeder interne Kopf des IST der Bank SE erhält genau einen Zustand; die Köpfe des IST müssen sich
 * vollständig auf diese Zustände verteilen:
 *
 *   IST-Köpfe = Verbleib + Übergang + Pool 1 + Pool 2 + Ausscheiden (+ Doppelzuordnung + verloren)
 *
 * „Verloren“ ist, wer weder auf einer SOLL-Stelle noch in einem Pool noch unter den Ausscheidenden steht; das ist der Fehler,
 * den der Betriebsrat finden will (`difference` = verlorene Köpfe, muss 0 sein). Gezählt werden Köpfe, nicht FTE: Das
 * Arbeitsrecht zählt Köpfe (§ 111 BetrVG, § 17 KSchG), bei einer Stelle mit mehreren Besetzungen (n:1, z. B. 60 % + 40 %) zählt
 * jede Person. Fremdpersonal und Vakanzen zählen nie.
 *
 * Rangfolge der Zustände (der erste zutreffende gilt):
 * 1. `conflict`: auf einer Stelle im SOLL der Bank SE UND im SOLL der Käufer-Niederlassung (Doppelzuordnung)
 * 2. `pool1` mit Widerspruch: in Pool 1 der Bank SE mit `objected613a` (Widerspruch nach § 613a Abs. 6 BGB, gezählt in `objections`)
 * 3. `transferred`: auf einer Stelle im SOLL der Käufer-Niederlassung
 * 4. `retained`: auf einer Stelle im SOLL der Bank SE
 * 5. `pool2`: in Pool 2 der Bank SE (`transfer`) oder im Pool der Käufer-Niederlassung (jede Person dort geht über)
 * 6. `pool1`: in Pool 1 der Bank SE
 * 7. `departed`: unter den Ausscheidenden (`departures`)
 * 8. `lost`
 *
 * Der Widerspruch ist eine Erklärung der Person und geht veralteten Angaben der Käufer-Niederlassung (Stelle, Besetzungsvorschlag,
 * Pool) vor: Die Person kehrt sofort zur Bank SE zurück, es gibt keinen Verschiebebahnhof zwischen den Gesellschaften. Steht sie
 * dort noch, ist das ein Datenfehler: `objectedAtBuyerLinks` und ein Hinweis verlangen, die Käufer-Niederlassung zu bereinigen.
 * Nur eine Doppelzuordnung (Stelle in beiden SOLL) geht dem Widerspruch vor.
 *
 * Ein Besetzungsvorschlag (`suggestedOccupants`) einer Stelle der Käufer-Niederlassung ist keine Besetzung: Die Person bleibt in
 * Pool 2 (falls sie dort liegt) bzw. verloren; die Verknüpfung nennt die Stelle in `suggestedBuyerNodeId`.
 *
 * Dieselbe Person erkennt `isSamePerson` (betrvg.ts): gleiche Personalnummer, sonst – wenn eine fehlt – gleicher normalisierter
 * Name; zwei verschiedene Personalnummern schließen sie aus. Die Suche läuft über Indizes (linear in der Zahl der Stellen).
 * Gleichnamige Personen ohne Personalnummer lassen sich nicht unterscheiden: Wie überall in der Anwendung gilt dann der Name.
 */

/** Zustand eines Kopfes des IST der Bank SE im Erhaltungssatz. */
export type PersonDisposition = 'retained' | 'transferred' | 'pool1' | 'pool2' | 'departed' | 'conflict' | 'lost'

/** Reihenfolge der Anzeige: Verbleib, Übergang, Pool 1, Pool 2, Ausscheiden, Doppelzuordnung, verloren. */
export const PERSON_DISPOSITIONS: readonly PersonDisposition[] = [
  'retained',
  'transferred',
  'pool1',
  'pool2',
  'departed',
  'conflict',
  'lost',
]

/** Gründe des Ausscheidens in der Reihenfolge der Auswahl. */
export const DEPARTURE_REASONS: readonly DepartureReason[] = [
  'retirement',
  'partial_retirement',
  'termination_agreement',
  'resignation',
  'other',
]

/** Ein Kopf des IST der Bank SE (bei n:1 mehrere je Stelle) mit seinem Zustand und den Stellen im SOLL. */
export interface PersonLink {
  /** Eindeutig je Kopf: `<Stellen-ID im IST>#<Position unter den Besetzungen der Stelle>` */
  key: string
  /** Name der Person, ohne Namen die Personalnummer */
  name: string
  personnelNumber?: string
  /** Arbeitszeitanteil der Person in FTE */
  fte: number
  istNodeId: string
  istTitle: string
  istGrade: number | null
  /** Wirksame Abteilung der Stelle im IST */
  istDepartment: string
  disposition: PersonDisposition
  /** Stelle im SOLL der Bank SE (`retained`, `conflict`) */
  bankNodeId?: string
  /** Stelle im SOLL der Käufer-Niederlassung (`transferred`, `conflict`) */
  buyerNodeId?: string
  /** Stelle der Käufer-Niederlassung, auf der die Person vorgeschlagen ist (Vorschlag, keine Besetzung) */
  suggestedBuyerNodeId?: string
  /** Pool, in dem die Person liegt (`pool1`, `pool2`): bei Pool 2 `buyer`, sobald sie auch im Pool der Käufer-Niederlassung steht */
  poolSide?: 'bank' | 'buyer'
  /** Pool 1 mit Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB); geht allen Angaben der Käufer-Niederlassung vor */
  objected?: boolean
  /** Pool 2: Stand des Übergangs (ohne Angabe `pending`) */
  consent?: TransferConsent
  /** Pool 2: Zugang der Unterrichtung nach § 613a Abs. 5 BGB (Beginn der Widerspruchsfrist), sofern erfasst */
  noticeDate?: string
  /** `departed`: Grund des Ausscheidens */
  departureReason?: DepartureReason
}

export interface PersonBalance {
  /** Interne Köpfe und deren FTE im IST der Bank SE */
  istHeads: number
  istFte: number
  /** Köpfe bzw. FTE je Zustand (alle sieben Zustände sind gesetzt) */
  counts: Record<PersonDisposition, number>
  fte: Record<PersonDisposition, number>
  /**
   * Köpfe in Pool 1 mit Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB), auch wenn die Käufer-Niederlassung sie noch führt;
   * jeder Kopf zählt einmal (bei Doppelzuordnung gilt `conflict`)
   */
  objections: number
  /** IST-Köpfe ohne Zustand (= `counts.lost`); muss 0 sein */
  difference: number
  /** Kein verlorener und kein doppelt zugeordneter Kopf */
  balanced: boolean
  /**
   * Interne Köpfe im SOLL der Bank SE bzw. der Käufer-Niederlassung, die nicht im IST der Bank SE stehen (bei der
   * Käufer-Niederlassung auch nicht in ihrem eigenen IST): Einstellungen u. Ä. Sie sind nicht Teil des Erhaltungssatzes.
   */
  arrivals: { bank: number; buyer: number }
  /** Ein Eintrag je Kopf des IST in der Reihenfolge des Organigramms; mehrere Besetzungen einer Stelle in ihrer Reihenfolge */
  links: PersonLink[]
  lostLinks: PersonLink[]
  conflictLinks: PersonLink[]
  /**
   * Köpfe mit erfasstem Widerspruch (Pool 1 der Bank SE), die bei der Käufer-Niederlassung noch auf einer Stelle, in ihrem Pool
   * oder als Besetzungsvorschlag stehen: Datenfehler, die Käufer-Niederlassung ist zu bereinigen. Der Zustand ist `pool1`
   * (Widerspruch geht vor), nur bei Doppelzuordnung `conflict`.
   */
  objectedAtBuyerLinks: PersonLink[]
  /**
   * Köpfe, deren Widerspruch (§ 613a Abs. 6 BGB) nur im Pool der Käufer-Niederlassung steht (ältere Stände), nicht bei der Bank
   * SE: Der Widerspruch wirkt bei der Bank SE und ist dort zu erfassen. Der Zustand folgt den Angaben der Bank SE.
   */
  objectedOnlyAtBuyerLinks: PersonLink[]
  /** Köpfe in Pool 2 der Bank SE, die bei der Käufer-Niederlassung nirgends vorkommen; nur mit Käufer-Niederlassung, sonst 0 */
  unrecordedPool2: number
  unrecordedPool2Links: PersonLink[]
  /**
   * Hinweise in der Sprache `locale`: verlorene Köpfe, Doppelzuordnungen, Widerspruch bei noch geführtem Käufer-Stand (Datenfehler)
   * und Personen aus Pool 2, die bei der Käufer-Niederlassung noch nicht erfasst sind
   */
  warnings: string[]
}

/** Angaben, an denen sich eine Person erkennen lässt (wie bei `isSamePerson`). */
interface PersonKey {
  name: string
  personnelNumber?: string
}

/** Normalisierter Name wie bei `isSamePerson`: ohne überzählige Leerzeichen, Groß-/Kleinschreibung unerheblich. */
function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('de')
}

/**
 * Suchindex über Personen, der genau die Treffer von `isSamePerson` liefert: Bei Personalnummer zählt die Personalnummer (ein
 * Eintrag ohne Personalnummer trifft über den Namen), ohne Personalnummer der Name. Je Schlüssel gilt der erste Eintrag.
 */
interface PersonIndex<T> {
  byNumber: Map<string, T>
  byName: Map<string, T>
  byNameWithoutNumber: Map<string, T>
}

function indexPersons<T extends PersonKey>(items: Iterable<T>): PersonIndex<T> {
  const index: PersonIndex<T> = { byNumber: new Map(), byName: new Map(), byNameWithoutNumber: new Map() }
  for (const item of items) {
    const number = normalizePersonnelNumber(item.personnelNumber)
    const name = nameKey(item.name)
    if (number !== '' && !index.byNumber.has(number)) index.byNumber.set(number, item)
    if (name === '') continue
    if (!index.byName.has(name)) index.byName.set(name, item)
    if (number === '' && !index.byNameWithoutNumber.has(name)) index.byNameWithoutNumber.set(name, item)
  }
  return index
}

function findPerson<T>(index: PersonIndex<T>, person: PersonKey): T | undefined {
  const number = normalizePersonnelNumber(person.personnelNumber)
  const name = nameKey(person.name)
  if (number !== '') {
    return index.byNumber.get(number) ?? (name === '' ? undefined : index.byNameWithoutNumber.get(name))
  }
  return name === '' ? undefined : index.byName.get(name)
}

/** Eine Person auf einer Stelle (Besetzung oder Besetzungsvorschlag). */
interface Seat extends PersonKey {
  positionId: string
}

/** Interne Personen auf den Stellen des Baums; `occupantsOf` wählt Besetzungen bzw. Vorschläge. */
function seatsOf(tree: OrgTree, occupantsOf: (node: EmployeeNode) => PositionOccupant[] = getNodeOccupants): Seat[] {
  const seats: Seat[] = []
  for (const node of flattenTree(tree)) {
    for (const occupant of occupantsOf(node)) {
      if (occupant.isInternal === false) continue
      const personnelNumber = (occupant.personnelNumber ?? '').trim()
      seats.push({
        positionId: node.id,
        name: occupant.name,
        ...(personnelNumber === '' ? {} : { personnelNumber }),
      })
    }
  }
  return seats
}

/** Besetzungsvorschläge der Stellen (`suggestedOccupants`), nur erkennbare Personen. */
function suggestionsOf(node: EmployeeNode): PositionOccupant[] {
  return getNodeOccupants({ name: '', occupants: node.suggestedOccupants ?? [] })
}

/** Ein Kopf des IST: eine interne Person auf einer Stelle. */
interface Head extends PersonKey {
  key: string
  label: string
  fte: number
  node: EmployeeNode
}

function headsOf(ist: OrgTree): Head[] {
  const heads: Head[] = []
  for (const node of flattenTree(ist)) {
    getNodeOccupants(node).forEach((occupant, position) => {
      if (occupant.isInternal === false) return
      const personnelNumber = (occupant.personnelNumber ?? '').trim()
      heads.push({
        key: `${node.id}#${position}`,
        label: occupantName(occupant),
        name: occupant.name,
        ...(personnelNumber === '' ? {} : { personnelNumber }),
        fte: occupant.fte,
        node,
      })
    })
  }
  return heads
}

/** Nur interne Personen zählen; Fremdpersonal im Pool bleibt außen vor. */
function internalOnly<T extends { isInternal: boolean }>(people: readonly T[]): T[] {
  return people.filter((person) => person.isInternal !== false)
}

function byDisposition<T>(create: () => T): Record<PersonDisposition, T> {
  return {
    retained: create(),
    transferred: create(),
    pool1: create(),
    pool2: create(),
    departed: create(),
    conflict: create(),
    lost: create(),
  }
}

/** Höchstzahl der Namen in einem Hinweis; weitere ersetzt „…“. */
const NAME_LIMIT = 5

function nameList(links: readonly PersonLink[]): string {
  const names = links
    .slice(0, NAME_LIMIT)
    .map((link) => link.name)
    .join(', ')
  return links.length > NAME_LIMIT ? `${names}, …` : names
}

/**
 * Berechnet die Personenbilanz (Erhaltungssatz) der Bank SE und die Zuordnung jedes Kopfes zu den Stellen im SOLL der Bank SE
 * und der Käufer-Niederlassung, siehe Kopf der Datei. Ohne Käufer-Niederlassung (`buyer` fehlt oder `null`) entfallen
 * Übergang, Doppelzuordnung und der Pool der Käufer-Niederlassung. Die Hinweise stehen in der Sprache `locale`.
 */
export function calculatePersonBalance(input: BilateralInput, locale: Locale = 'de'): PersonBalance {
  const { bank } = input
  const buyer = input.buyer ?? null
  const heads = headsOf(bank.ist)
  const departments = effectiveDepartments(bank.ist)

  const bankSeatList = seatsOf(bank.soll)
  const buyerSeatList = buyer === null ? [] : seatsOf(buyer.soll)
  const bankSeats = indexPersons(bankSeatList)
  const buyerSeats = indexPersons(buyerSeatList)
  const buyerProposals = indexPersons(buyer === null ? [] : seatsOf(buyer.soll, suggestionsOf))

  const { retention, transfer } = splitPool(bank.sollPool)
  const bankPool1 = indexPersons(internalOnly(retention.map((entry) => entry.person)))
  const bankPool2 = indexPersons(internalOnly(transfer.map((entry) => entry.person)))
  const buyerPool = indexPersons<PoolPerson>(buyer === null ? [] : internalOnly(buyer.sollPool))
  const departures = indexPersons<Departure>(input.departures ?? [])

  const links: PersonLink[] = []
  const objectedAtBuyerLinks: PersonLink[] = []
  const objectedOnlyAtBuyerLinks: PersonLink[] = []
  for (const head of heads) {
    const link: PersonLink = {
      key: head.key,
      name: head.label,
      ...(head.personnelNumber === undefined ? {} : { personnelNumber: head.personnelNumber }),
      fte: head.fte,
      istNodeId: head.node.id,
      istTitle: head.node.title,
      istGrade: head.node.grade,
      istDepartment: departments.get(head.node.id) ?? '',
      disposition: 'lost',
    }
    const bankSeat = findPerson(bankSeats, head)
    const buyerSeat = findPerson(buyerSeats, head)
    const proposal = buyerSeat === undefined ? findPerson(buyerProposals, head) : undefined
    const inBankPool2 = findPerson(bankPool2, head)
    const inBuyerPool = findPerson(buyerPool, head)
    const inPool1 = findPerson(bankPool1, head)
    const objected = inPool1?.objected613a === true

    // Ein erfasster Widerspruch, aber die Käufer-Niederlassung führt die Person noch (Stelle, Vorschlag oder Pool): Datenfehler.
    if (objected && (buyerSeat !== undefined || proposal !== undefined || inBuyerPool !== undefined)) {
      objectedAtBuyerLinks.push(link)
    }
    // Ein Widerspruch nur im Pool der Käufer-Niederlassung (ältere Stände): Er wirkt bei der Bank SE und ist dort zu erfassen.
    if (!objected && inBuyerPool?.objected613a === true) objectedOnlyAtBuyerLinks.push(link)
    if (proposal !== undefined && !objected) link.suggestedBuyerNodeId = proposal.positionId

    const pool2Entry = inBankPool2 ?? inBuyerPool
    if (bankSeat !== undefined && buyerSeat !== undefined) {
      link.disposition = 'conflict'
      link.bankNodeId = bankSeat.positionId
      link.buyerNodeId = buyerSeat.positionId
    } else if (objected) {
      // Der Widerspruch gilt vor Stelle, Vorschlag und Pool der Käufer-Niederlassung: Am Link steht keine Stelle und kein
      // Vorschlag, damit die Matrix daraus keinen Übergang liest.
      link.disposition = 'pool1'
      link.poolSide = 'bank'
      link.objected = true
    } else if (buyerSeat !== undefined) {
      link.disposition = 'transferred'
      link.buyerNodeId = buyerSeat.positionId
    } else if (bankSeat !== undefined) {
      link.disposition = 'retained'
      link.bankNodeId = bankSeat.positionId
    } else if (pool2Entry !== undefined) {
      link.disposition = 'pool2'
      link.poolSide = inBuyerPool === undefined ? 'bank' : 'buyer'
      link.consent = transferConsentOf(pool2Entry)
      if (pool2Entry.transferNoticeDate !== undefined) link.noticeDate = pool2Entry.transferNoticeDate
    } else if (inPool1 !== undefined) {
      link.disposition = 'pool1'
      link.poolSide = 'bank'
    } else {
      const departure = findPerson(departures, head)
      if (departure !== undefined) {
        link.disposition = 'departed'
        link.departureReason = departure.reason
      }
    }
    links.push(link)
  }

  const counts = byDisposition(() => 0)
  const shares = byDisposition<number[]>(() => [])
  for (const link of links) {
    counts[link.disposition]++
    shares[link.disposition].push(link.fte)
  }
  const fte = byDisposition(() => 0)
  for (const disposition of PERSON_DISPOSITIONS) fte[disposition] = sumFte(shares[disposition])

  const lostLinks = links.filter((link) => link.disposition === 'lost')
  const conflictLinks = links.filter((link) => link.disposition === 'conflict')
  const unrecordedPool2Links =
    buyer === null
      ? []
      : links.filter(
          (link) =>
            link.disposition === 'pool2' && link.poolSide === 'bank' && link.suggestedBuyerNodeId === undefined,
        )

  const istPeople = indexPersons(heads)
  const buyerStaff = indexPersons(buyer === null ? [] : headsOf(buyer.ist))
  const arrivals = {
    bank: bankSeatList.filter((seat) => findPerson(istPeople, seat) === undefined).length,
    buyer: buyerSeatList.filter(
      (seat) => findPerson(istPeople, seat) === undefined && findPerson(buyerStaff, seat) === undefined,
    ).length,
  }

  const texts = TEXTS[locale].warnings
  const warnings: string[] = []
  if (lostLinks.length > 0) warnings.push(texts.lost(lostLinks.length, nameList(lostLinks)))
  if (conflictLinks.length > 0) warnings.push(texts.conflict(conflictLinks.length, nameList(conflictLinks)))
  if (objectedAtBuyerLinks.length > 0) {
    warnings.push(texts.objectedAtBuyer(objectedAtBuyerLinks.length, nameList(objectedAtBuyerLinks)))
  }
  if (objectedOnlyAtBuyerLinks.length > 0) {
    warnings.push(texts.objectedOnlyAtBuyer(objectedOnlyAtBuyerLinks.length, nameList(objectedOnlyAtBuyerLinks)))
  }
  if (unrecordedPool2Links.length > 0) {
    warnings.push(texts.unrecordedPool2(unrecordedPool2Links.length, nameList(unrecordedPool2Links)))
  }

  return {
    istHeads: links.length,
    istFte: sumFte(links.map((link) => link.fte)),
    counts,
    fte,
    objections: links.filter((link) => link.disposition === 'pool1' && link.objected === true).length,
    difference: counts.lost,
    balanced: counts.lost === 0 && counts.conflict === 0,
    arrivals,
    links,
    lostLinks,
    conflictLinks,
    objectedAtBuyerLinks,
    objectedOnlyAtBuyerLinks,
    unrecordedPool2: unrecordedPool2Links.length,
    unrecordedPool2Links,
    warnings,
  }
}

/** Bezeichnung des Zustands in der Sprache `locale`, z. B. „Verbleib Bank SE“ (Standard Deutsch). */
export function dispositionLabel(disposition: PersonDisposition, locale: Locale = 'de'): string {
  return TEXTS[locale].labels[disposition]
}

/** Bezeichnung des Grundes des Ausscheidens in der Sprache `locale`, z. B. „Rente“ (Standard Deutsch). */
export function departureReasonLabel(reason: DepartureReason, locale: Locale = 'de'): string {
  return TEXTS[locale].reasons[reason]
}

/**
 * Rechtsgrundlage und BR-Verfahren zur Zeile der Zuordnungsmatrix (letzte Spalte): je Zustand, mit Widerspruch bei Pool 1, mit
 * Besetzungsvorschlag bei Pool 2 und mit dem Grund beim Ausscheiden. Sprache `locale` (Standard Deutsch).
 */
export function dispositionBasis(link: PersonLink, locale: Locale = 'de'): string {
  const basis = TEXTS[locale].basis
  switch (link.disposition) {
    case 'retained':
      return basis.retained
    case 'transferred':
      return basis.transferred
    case 'pool1':
      return link.objected === true ? basis.pool1Objected : basis.pool1
    case 'pool2':
      return link.suggestedBuyerNodeId === undefined ? basis.pool2 : basis.pool2Proposal
    case 'departed':
      return link.departureReason === undefined
        ? basis.departedUnknown
        : basis.departed(departureReasonLabel(link.departureReason, locale))
    case 'conflict':
      return basis.conflict
    case 'lost':
      return basis.lost
  }
}
