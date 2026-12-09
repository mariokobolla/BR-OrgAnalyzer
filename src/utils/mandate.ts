import type { EmployeeNode, MeetingMeta, OrgTree, PositionOccupant } from '../types.ts'
import { TEXTS } from '../i18n/areas/mandateText.ts'
import { formatDateFor, formatFteFor } from '../i18n/format.ts'
import type { Locale } from '../i18n/locale.ts'
import {
  addMonthsIso,
  daysBetweenIso,
  isSamePerson,
  isValidIsoDate,
  normalizeLocation,
  normalizePersonnelNumber,
} from './betrvg.ts'
import { shortGrade } from './findingText.ts'
import { formatFte, roundFte, sumFte } from './fte.ts'
import { getNodeOccupants, hasOccupantIdentity, occupancyOf, occupantName } from './occupancy.ts'
import { effectiveDepartments, flattenTree } from './tree.ts'

/**
 * Übergangsmandat bei der Käufer-Niederlassung: Nach dem Teilbetriebsübergang bleibt der Betriebsrat für den abgespaltenen
 * Betriebsteil im Amt (§ 21a BetrVG). Diese Datei enthält die Rechnungen dazu, rein und ohne Uhr (`today` kommt als
 * Parameter):
 *
 * - Fristenwächter mit Ampel (`calculateMandateTracker`),
 * - Besitzstands-Radar: Unterschreitet die Stelle bei der Käufer-Niederlassung die bisherigen Arbeitsvertragsbedingungen
 *   (`checkEntitlements`, § 613a Abs. 1 BGB)?
 * - Ausschreibungs-Monitor: Welche neuen Planstellen muss der Betriebsrat zur internen Ausschreibung auffordern
 *   (`buildPostingMonitor`, `buildPostingLetter`, § 93 BetrVG)?
 * - Aufbau am Day 1 und Day 100 (`buildUpOverview`).
 *
 * Texte in der Sprache der Oberfläche stehen im Wörterbuchbereich `mandateText`; das Schreiben nach § 93 BetrVG ist wie die
 * Beschlussvorlage immer deutsch.
 */

// ---------------------------------------------------------------------------------------------------------------------
// Fristenwächter (§ 21a Abs. 1 BetrVG)

/** Dauer des Übergangsmandats in Monaten ab Wirksamwerden der Spaltung (spätestens, § 21a Abs. 1 BetrVG). */
export const MANDATE_MONTHS = 6

/** Höchstdauer, wenn Betriebsvereinbarung oder Tarifvertrag das Mandat um weitere sechs Monate verlängern. */
export const MANDATE_EXTENDED_MONTHS = 12

/** Ampel: Gelb bei höchstens so vielen verbleibenden Tagen … */
export const MANDATE_YELLOW_DAYS = 90

/** … und Rot bei höchstens so vielen. */
export const MANDATE_RED_DAYS = 60

/** Ampel des Fristenwächters: `expired` = das Fristende liegt in der Vergangenheit. */
export type MandateUrgency = 'green' | 'yellow' | 'red' | 'expired'

/** Ampel nach den verbleibenden Tagen: mehr als 90 grün, 61 bis 90 gelb, 0 bis 60 rot, negativ abgelaufen. */
export function mandateUrgency(daysLeft: number): MandateUrgency {
  if (daysLeft < 0) return 'expired'
  if (daysLeft <= MANDATE_RED_DAYS) return 'red'
  return daysLeft <= MANDATE_YELLOW_DAYS ? 'yellow' : 'green'
}

export interface MandateTracker {
  /** Stichtag des Betriebsübergangs (Wirksamwerden der Spaltung, ISO-Datum) */
  transferDate: string
  /** Stichtag + 6 Monate (gleicher Tag des Monats, sonst der letzte Tag des kürzeren Monats) */
  baseEndDate: string
  /** Stichtag + 12 Monate: Ende bei Verlängerung durch Betriebsvereinbarung oder Tarifvertrag */
  extendedEndDate: string
  /** Das geltende Fristende: `baseEndDate` bzw. – bei Verlängerung – `extendedEndDate`; am Fristtag endet das Mandat mit Ablauf des Tages */
  endDate: string
  extended: boolean
  electionCommitteeAppointed: boolean
  /** Kalendertage bis zum Fristende (`endDate` − heute); 0 am letzten Tag, negativ nach Ablauf */
  daysLeft: number
  /** Kalendertage seit dem Stichtag; 0 vor dem Stichtag */
  daysElapsed: number
  /** Länge der Frist in Kalendertagen (Stichtag bis Fristende) */
  totalDays: number
  /** Anteil der Frist, der verstrichen ist (0 bis 1), für Fortschrittsbalken */
  progress: number
  /** Ampel nach den verbleibenden Tagen; mit bestelltem Wahlvorstand bleibt die Farbe, nur der Hinweistext entfällt */
  urgency: MandateUrgency
  /** Heute liegt vor dem Stichtag */
  notStarted: boolean
  /** Statuszeile, z. B. „Übergangsmandat: noch 142 Tage (bis 01.07.2027)“, ggf. mit Zusätzen zu Verlängerung und Wahlvorstand */
  text: string
  /** Dringlichkeitshinweis bei Gelb, Rot und Ablauf; `null` bei Grün und wenn der Wahlvorstand bestellt ist */
  hint: string | null
}

/**
 * Fristenwächter des Übergangsmandats: Der Betriebsrat bleibt für den abgespaltenen Betriebsteil im Amt, bestellt
 * unverzüglich Wahlvorstände und das Mandat endet, sobald ein neuer Betriebsrat gewählt und das Wahlergebnis bekannt gegeben
 * ist, spätestens sechs Monate nach Wirksamwerden der Spaltung; Betriebsvereinbarung oder Tarifvertrag können es um weitere
 * sechs Monate verlängern (§ 21a Abs. 1 BetrVG). Das Fristende ist der Stichtag plus sechs (bzw. zwölf) Kalendermonate.
 * Ob die Voraussetzungen des § 21a BetrVG vorliegen, berechnet die Funktion nicht (siehe `mandatePreconditions`).
 * @param meta Stichtag, Wahlvorstand bestellt, Mandat verlängert (Sitzungsdaten)
 * @param today heutiges Datum als ISO-Datum
 * @param locale Sprache der Texte (Standard Deutsch)
 * @returns `null` ohne gültigen Stichtag oder bei ungültigem Datum von `today`
 */
export function calculateMandateTracker(
  meta: Pick<MeetingMeta, 'transferDate' | 'electionCommitteeAppointed' | 'mandateExtended'>,
  today: string,
  locale: Locale = 'de',
): MandateTracker | null {
  const transferDate = meta.transferDate
  if (transferDate === undefined || !isValidIsoDate(transferDate)) return null
  const baseEndDate = addMonthsIso(transferDate, MANDATE_MONTHS)
  const extendedEndDate = addMonthsIso(transferDate, MANDATE_EXTENDED_MONTHS)
  const sinceTransfer = daysBetweenIso(transferDate, today)
  if (baseEndDate === null || extendedEndDate === null || sinceTransfer === null) return null

  const extended = meta.mandateExtended === true
  const electionCommitteeAppointed = meta.electionCommitteeAppointed === true
  const endDate = extended ? extendedEndDate : baseEndDate
  const totalDays = daysBetweenIso(transferDate, endDate)
  const daysLeft = daysBetweenIso(today, endDate)
  if (totalDays === null || daysLeft === null) return null

  const daysElapsed = Math.max(0, sinceTransfer)
  const urgency = mandateUrgency(daysLeft)
  const notStarted = sinceTransfer < 0

  const texts = TEXTS[locale].tracker
  const end = formatDateFor(endDate, locale)
  const status = notStarted
    ? texts.notStarted(-sinceTransfer, formatDateFor(transferDate, locale), end)
    : daysLeft > 0
      ? texts.running(daysLeft, end)
      : daysLeft === 0
        ? texts.endsToday(end)
        : texts.expired(-daysLeft, end)
  const text = [
    status,
    extended ? texts.extended : '',
    electionCommitteeAppointed ? texts.committeeAppointed : '',
  ]
    .filter((part) => part !== '')
    .join(' · ')

  let hint: string | null = null
  if (!electionCommitteeAppointed) {
    if (urgency === 'yellow') hint = texts.hint.yellow(end)
    else if (urgency === 'red') hint = extended ? texts.hint.red(end) : `${texts.hint.red(end)} ${texts.hint.extension}`
    else if (urgency === 'expired') hint = texts.hint.expired(end)
  }

  return {
    transferDate,
    baseEndDate,
    extendedEndDate,
    endDate,
    extended,
    electionCommitteeAppointed,
    daysLeft,
    daysElapsed,
    totalDays,
    progress: totalDays > 0 ? Math.min(1, daysElapsed / totalDays) : 1,
    urgency,
    notStarted,
    text,
    hint,
  }
}

/** Schlüssel der Voraussetzungen des Übergangsmandats in der Reihenfolge von `mandatePreconditions`. */
export const MANDATE_PRECONDITION_KEYS = ['size', 'integration'] as const

export type MandatePreconditionKey = (typeof MANDATE_PRECONDITION_KEYS)[number]

/**
 * Voraussetzungen des Übergangsmandats als Hinweise zum Bestätigen durch den Nutzer: der Betriebsteil erfüllt § 1 Abs. 1
 * Satz 1 BetrVG (mindestens fünf ständige wahlberechtigte Arbeitnehmer, davon drei wählbar) und er wird nicht in einen
 * Betrieb mit Betriebsrat eingegliedert. Die Fristberechnung prüft sie nicht.
 */
export function mandatePreconditions(locale: Locale = 'de'): string[] {
  const texts = TEXTS[locale].tracker.preconditions
  return MANDATE_PRECONDITION_KEYS.map((key) => texts[key])
}

/** Einleitung der Voraussetzungen („… bitte bestätigen; die Fristberechnung prüft sie nicht“). */
export function mandatePreconditionsIntro(locale: Locale = 'de'): string {
  return TEXTS[locale].tracker.preconditionsIntro
}

/** Die Regel des Übergangsmandats in einem Absatz: spätestens sechs Monate, durch Vereinbarung um weitere sechs Monate verlängerbar. */
export function mandateRuleText(locale: Locale = 'de'): string {
  return TEXTS[locale].tracker.rule
}

// ---------------------------------------------------------------------------------------------------------------------
// Besitzstands-Radar (§ 613a Abs. 1 BGB)

/** Vergleichsform für Namen und Bezeichnungen: ohne Rand- und Mehrfach-Leerzeichen, ohne Unterscheidung der Schreibweise. */
function foldText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLocaleLowerCase('de')
}

function pushTo<V>(map: Map<string, V[]>, key: string, value: V): void {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

export type EntitlementKind = 'grade_lower' | 'fte_lower' | 'title_changed' | 'location_changed'

export interface EntitlementFinding {
  /** Name der Person (nach dem Stand der Bank SE; ohne Namen die Personalnummer) */
  person: string
  personnelNumber?: string
  /** Bisherige Stelle im IST der Bank SE */
  istNodeId: string
  /** Stelle bei der Käufer-Niederlassung */
  buyerNodeId: string
  /** Die Person steht dort als Besetzungsvorschlag (`suggestedOccupants`), nicht als Stelleninhaber */
  viaProposal: boolean
  oldGrade: number | null
  newGrade: number | null
  /** Arbeitszeitanteil der Person bisher und bei der Käufer-Niederlassung in FTE */
  oldFte: number
  newFte: number
  /** Feststellungen: `grade_lower` und `fte_lower` begründen eine Warnung, Bezeichnung und Standort einen Hinweis */
  kinds: EntitlementKind[]
  severity: 'warning' | 'info'
  /** Bei einer Warnung der vorgeschriebene Alarm (Besitzstandsverletzung), sonst ein Hinweistext */
  text: string
  /** Die Unterschiede im Einzelnen, z. B. „Eingruppierung G12 → G10 · Arbeitszeitanteil 1,0 → 0,6 FTE“ */
  detail: string
}

interface IstPerson {
  node: EmployeeNode
  occupant: PositionOccupant
}

/**
 * Besitzstands-Radar (§ 613a Abs. 1 BGB): Beim Betriebsübergang treten die Arbeitsvertragsbedingungen in die Rechte und
 * Pflichten des Erwerbers ein; Eingruppierung und Arbeitszeit dürfen deshalb nicht unterschritten werden. Jede Person auf
 * einer Stelle der Käufer-Niederlassung – als Stelleninhaber und als Besetzungsvorschlag – wird mit ihrer bisherigen Stelle
 * im IST der Bank SE verglichen (Zuordnung wie `isSamePerson`: Personalnummer, sonst normalisierter Name; zwei verschiedene
 * Personalnummern sind nie dieselbe Person). Gleichnamige Personen ohne Personalnummer, die sich nicht eindeutig zuordnen
 * lassen, bleiben ohne Befund; bei Mehrdeutigkeit entscheidet die Stelle mit derselben ID. Externe zählen nicht.
 *
 * - `grade_lower` (Warnung): Der Grade der neuen Stelle ist niedriger; ist einer der beiden unbekannt (`null`, z. B. AT),
 *   gibt es keinen Befund.
 * - `fte_lower` (Warnung): Der Arbeitszeitanteil der Person ist niedriger.
 * - `title_changed`, `location_changed` (Hinweis): andere Stellenbezeichnung bzw. anderer Standort.
 * Die Befunde stehen in der Reihenfolge der Stellen der Käufer-Niederlassung.
 */
export function checkEntitlements(bankIst: OrgTree, buyerSoll: OrgTree, locale: Locale = 'de'): EntitlementFinding[] {
  const texts = TEXTS[locale].entitlement
  const byNumber = new Map<string, IstPerson[]>()
  const byName = new Map<string, IstPerson[]>()
  for (const node of flattenTree(bankIst)) {
    for (const occupant of getNodeOccupants(node)) {
      if (occupant.isInternal === false) continue
      const person = { node, occupant }
      const number = normalizePersonnelNumber(occupant.personnelNumber)
      if (number !== '') pushTo(byNumber, number, person)
      const name = foldText(occupant.name)
      if (name !== '') pushTo(byName, name, person)
    }
  }

  const match = (occupant: PositionOccupant, buyerNodeId: string): IstPerson | undefined => {
    const number = normalizePersonnelNumber(occupant.personnelNumber)
    const numbered = number === '' ? [] : (byNumber.get(number) ?? [])
    const candidates =
      numbered.length > 0
        ? numbered
        : (byName.get(foldText(occupant.name)) ?? []).filter((person) => isSamePerson(person.occupant, occupant))
    if (candidates.length <= 1) return candidates[0]
    const sameId = candidates.filter((person) => person.node.id === buyerNodeId)
    return sameId.length === 1 ? sameId[0] : undefined
  }

  const findings: EntitlementFinding[] = []
  for (const node of flattenTree(buyerSoll)) {
    const seats = [
      ...getNodeOccupants(node).map((occupant) => ({ occupant, viaProposal: false })),
      ...(node.suggestedOccupants ?? []).filter(hasOccupantIdentity).map((occupant) => ({ occupant, viaProposal: true })),
    ]
    for (const { occupant, viaProposal } of seats) {
      if (occupant.isInternal === false) continue
      const previous = match(occupant, node.id)
      if (previous === undefined) continue

      const oldGrade = previous.node.grade
      const newGrade = node.grade
      const oldFte = roundFte(previous.occupant.fte)
      const newFte = roundFte(occupant.fte)
      const oldTitle = previous.node.title.trim()
      const newTitle = node.title.trim()
      const oldLocation = normalizeLocation(previous.node.location)
      const newLocation = normalizeLocation(node.location)
      const kinds: EntitlementKind[] = []
      const details: string[] = []
      if (oldGrade !== null && newGrade !== null && newGrade < oldGrade) {
        kinds.push('grade_lower')
        details.push(texts.detail.grade(shortGrade(oldGrade, locale), shortGrade(newGrade, locale)))
      }
      if (newFte < oldFte) {
        kinds.push('fte_lower')
        details.push(texts.detail.fte(formatFteFor(oldFte, locale), formatFteFor(newFte, locale)))
      }
      if (oldTitle !== '' && newTitle !== '' && foldText(oldTitle) !== foldText(newTitle)) {
        kinds.push('title_changed')
        details.push(texts.detail.title(oldTitle, newTitle))
      }
      if (oldLocation !== '' && newLocation !== '' && oldLocation !== newLocation) {
        kinds.push('location_changed')
        details.push(texts.detail.location(oldLocation, newLocation))
      }
      if (kinds.length === 0) continue

      const warning = kinds.includes('grade_lower') || kinds.includes('fte_lower')
      const personnelNumber = (previous.occupant.personnelNumber ?? occupant.personnelNumber ?? '').trim()
      findings.push({
        person: occupantName(previous.occupant) || occupantName(occupant),
        ...(personnelNumber === '' ? {} : { personnelNumber }),
        istNodeId: previous.node.id,
        buyerNodeId: node.id,
        viaProposal,
        oldGrade,
        newGrade,
        oldFte,
        newFte,
        kinds,
        severity: warning ? 'warning' : 'info',
        text: warning
          ? texts.alarm
          : kinds.includes('title_changed')
            ? kinds.includes('location_changed')
              ? texts.infoBoth
              : texts.infoTitle
            : texts.infoLocation,
        detail: details.join(' · '),
      })
    }
  }
  return findings
}

/** Der vorgeschriebene Alarm bei Besitzstandsverletzung (Eingruppierung bzw. Arbeitszeit unterschritten). */
export function entitlementAlarm(locale: Locale = 'de'): string {
  return TEXTS[locale].entitlement.alarm
}

// ---------------------------------------------------------------------------------------------------------------------
// Ausschreibungs-Monitor (§ 93 BetrVG) und Aufbau am Day 1 / Day 100

/** Eine Planstelle der Käufer-Niederlassung mit Besetzung und Besetzungsvorschlägen. */
interface PositionState {
  node: EmployeeNode
  capacity: number
  occupants: PositionOccupant[]
  remainingFte: number
  proposals: PositionOccupant[]
  /** Freie Kapazität ohne Besetzungsvorschlag: Sie ist zu besetzen (Day 100) */
  uncoveredFte: number
}

function positionStates(tree: OrgTree): PositionState[] {
  return flattenTree(tree).map((node): PositionState => {
    const { occupants, capacity, remainingFte } = occupancyOf(node)
    const proposals = (node.suggestedOccupants ?? []).filter(hasOccupantIdentity)
    const proposedFte = sumFte(proposals.map((proposal) => (Number.isFinite(proposal.fte) ? proposal.fte : 0)))
    return { node, capacity, occupants, remainingFte, proposals, uncoveredFte: sumFte([remainingFte, -Math.min(remainingFte, proposedFte)]) }
  })
}

export interface PostingCase {
  nodeId: string
  title: string
  /** Wirksame Abteilung der Stelle */
  department: string
  grade: number | null
  location: string
  /** Freie Kapazität der Stelle in FTE (ganze Stelle bei einer Vakanz, der freie Teil bei einer Teilvakanz) */
  remainingFte: number
  /** Besetzungsvorschläge aus dem Betriebsübergang (§ 613a BGB) decken die ganze freie Kapazität: kein Pflichtfall */
  covered: boolean
  /** Namen der vorgeschlagenen Personen */
  proposals: string[]
  /** Freie Kapazität in FTE, die kein Besetzungsvorschlag deckt; 0 bei `covered`, sonst `remainingFte` abzüglich der Vorschläge */
  uncoveredFte: number
  /** Die Stelle ist besetzt, aber nicht voll (Teilvakanz) */
  partVacant: boolean
}

export interface PostingMonitor {
  /** Alle Stellen mit freier Kapazität in der Reihenfolge des Organigramms */
  cases: PostingCase[]
  /** Pflichtfälle: Die Ausschreibung (§ 93 BetrVG) ist zu verlangen, weil kein Besetzungsvorschlag die freie Kapazität deckt */
  mandatory: PostingCase[]
  /** Durch Besetzungsvorschläge aus dem Betriebsübergang gedeckt */
  covered: PostingCase[]
  /** Zu besetzende Kapazität der Pflichtfälle in FTE (`uncoveredFte`) */
  mandatoryFte: number
  mandatoryPositions: number
}

/**
 * Ausschreibungs-Monitor: Der Betriebsrat kann verlangen, dass zu besetzende Arbeitsplätze vor der Besetzung innerhalb des
 * Betriebs ausgeschrieben werden (§ 93 BetrVG). Erfasst werden alle Stellen des SOLL der Käufer-Niederlassung mit freier
 * Kapazität (vakant oder teilvakant, `occupancyOf(node).remainingFte > 0`). Deckt der Besetzungsvorschlag aus dem
 * Betriebsübergang (`suggestedOccupants`, § 613a BGB) die ganze freie Kapazität, ist die Stelle „gedeckt“; sonst ist sie ein
 * Pflichtfall – bei teilweiser Deckung für den Rest.
 */
export function buildPostingMonitor(buyerSoll: OrgTree): PostingMonitor {
  const departments = effectiveDepartments(buyerSoll)
  const cases = positionStates(buyerSoll)
    .filter((state) => state.remainingFte > 0)
    .map(
      (state): PostingCase => ({
        nodeId: state.node.id,
        title: state.node.title.trim(),
        department: departments.get(state.node.id) ?? '',
        grade: state.node.grade,
        location: normalizeLocation(state.node.location),
        remainingFte: state.remainingFte,
        covered: state.proposals.length > 0 && state.uncoveredFte === 0,
        proposals: state.proposals.map(occupantName),
        uncoveredFte: state.uncoveredFte,
        partVacant: state.occupants.length > 0,
      }),
    )
  const mandatory = cases.filter((entry) => !entry.covered)
  return {
    cases,
    mandatory,
    covered: cases.filter((entry) => entry.covered),
    mandatoryFte: sumFte(mandatory.map((entry) => entry.uncoveredFte)),
    mandatoryPositions: mandatory.length,
  }
}

/** Die vorgeschriebene Aufforderung („… für 5 neu geschaffene Planstellen bei der Käufer-Niederlassung vor externer Besetzung.“). */
export function postingRequestText(count: number, locale: Locale = 'de'): string {
  return TEXTS[locale].posting.request(count)
}

export interface PostingLetter {
  /** Betreff: die vorgeschriebene Aufforderung (siehe `postingRequestText`) */
  subject: string
  /** Brieftext ohne Markdown: Betreff, Anrede, Absätze, eine Zeile je Planstelle, Schluss; leere Zeilen trennen die Absätze */
  lines: string[]
  /** Derselbe Brief als Markdown mit Tabelle der Planstellen */
  markdown: string
}

/** Wortlaut des Schreibens: immer deutsch wie die Beschlussvorlage, deshalb nicht im Wörterbuch der Oberfläche. */
const LETTER = {
  subject: 'Betreff',
  reference: 'Bezug',
  salutation: 'Sehr geehrte Damen und Herren,',
  demand:
    'der Betriebsrat verlangt gem. § 93 BetrVG, dass die nachfolgend aufgeführten, neu geschaffenen Planstellen bei der ' +
    'Käufer-Niederlassung vor jeder externen Besetzung innerhalb des Betriebs intern ausgeschrieben werden.',
  consequence:
    'Wir bitten um schriftliche Bestätigung der Ausschreibung. Unterbleibt eine nach § 93 BetrVG erforderliche Ausschreibung, ' +
    'kann der Betriebsrat einer Einstellung die Zustimmung verweigern (§ 99 Abs. 2 Nr. 5 BetrVG).',
  covered: (count: number) =>
    `Für ${count} weitere ${count === 1 ? 'Planstelle' : 'Planstellen'} liegen Besetzungsvorschläge aus dem Betriebsübergang ` +
    `(§ 613a BGB) vor; ${count === 1 ? 'sie ist' : 'sie sind'} nicht Gegenstand dieser Aufforderung.`,
  list: (count: number, fte: string) =>
    `${count === 1 ? 'Betroffene Planstelle' : 'Betroffene Planstellen'} – insgesamt ${fte} FTE offene Kapazität:`,
  columns: ['Stelle', 'Bezeichnung', 'Abteilung', 'Grade', 'Standort', 'Offene Kapazität (FTE)'],
  partVacant: 'Teilvakanz',
  partCovered: 'Rest nach Besetzungsvorschlag',
  closing: 'Mit freundlichen Grüßen',
  sender: 'Der Betriebsrat',
  senderMandate: 'Der Betriebsrat (Übergangsmandat gem. § 21a BetrVG)',
} as const

/** Text in einer Zeile: Zeilenumbrüche und Mehrfach-Leerzeichen durch ein Leerzeichen ersetzt. */
function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/**
 * Schreiben des Betriebsrats an den Arbeitgeber: Aufforderung zur internen Stellenausschreibung (§ 93 BetrVG) für die
 * Pflichtfälle des Monitors – mit dem vorgeschriebenen Satz als Betreff und der Tabelle der Planstellen. Die Angaben aus
 * den Sitzungsdaten (`title`, `division`, `transitionMandate`) ergänzen Bezug und Absender. Das Schreiben ist immer deutsch.
 * @returns `null`, wenn es keine Pflichtfälle gibt
 */
export function buildPostingLetter(
  monitor: PostingMonitor,
  meta: Partial<Pick<MeetingMeta, 'title' | 'division' | 'transitionMandate'>> = {},
): PostingLetter | null {
  const cases = monitor.mandatory
  if (cases.length === 0) return null
  const subject = postingRequestText(cases.length)
  const title = oneLine(meta.title ?? '')
  const division = oneLine(meta.division ?? '')
  const reference = title !== '' && division !== '' ? `${title} (${division})` : title || division
  const coveredNote = monitor.covered.length > 0 ? LETTER.covered(monitor.covered.length) : ''
  const list = LETTER.list(cases.length, formatFte(sumFte(cases.map((entry) => entry.uncoveredFte))))
  const sender = meta.transitionMandate === true ? LETTER.senderMandate : LETTER.sender

  const rows = cases.map((entry) => ({
    fields: [entry.nodeId, entry.title, entry.department, shortGrade(entry.grade), entry.location].map(oneLine),
    amount: formatFte(entry.uncoveredFte),
    note: [entry.partVacant ? LETTER.partVacant : '', entry.proposals.length > 0 ? LETTER.partCovered : '']
      .filter((part) => part !== '')
      .join(', '),
  }))
  const noteOf = (note: string) => (note === '' ? '' : ` (${note})`)

  const lines = [
    `${LETTER.subject}: ${subject}`,
    ...(reference === '' ? [] : [`${LETTER.reference}: ${reference}`]),
    '',
    LETTER.salutation,
    '',
    LETTER.demand,
    '',
    LETTER.consequence,
    ...(coveredNote === '' ? [] : ['', coveredNote]),
    '',
    list,
    ...rows.map(({ fields, amount, note }) =>
      [...fields, `${amount} FTE${noteOf(note)}`].filter((part) => part !== '').join(' · '),
    ),
    '',
    LETTER.closing,
    '',
    sender,
  ]

  const table = [
    `| ${LETTER.columns.join(' | ')} |`,
    `| ${LETTER.columns.map(() => '---').join(' | ')} |`,
    ...rows.map(
      ({ fields, amount, note }) =>
        `| ${[...fields, `${amount}${noteOf(note)}`].map((cell) => cell.replace(/\|/g, '\\|')).join(' | ')} |`,
    ),
  ]
  const markdown = [
    `**${LETTER.subject}:** ${subject}`,
    ...(reference === '' ? [] : ['', `**${LETTER.reference}:** ${reference}`]),
    '',
    LETTER.salutation,
    '',
    LETTER.demand,
    '',
    LETTER.consequence,
    ...(coveredNote === '' ? [] : ['', coveredNote]),
    '',
    `**${list}**`,
    '',
    ...table,
    '',
    LETTER.closing,
    '',
    sender,
  ].join('\n')

  return { subject, lines, markdown }
}

export interface BuildUp {
  /** Day 1: Stellen mit Stelleninhabern oder Besetzungsvorschlägen aus dem Betriebsübergang */
  day1: {
    positions: number
    /** Besetzte bzw. durch Vorschläge gedeckte Kapazität in FTE */
    fte: number
    /** Interne Stelleninhaber (Köpfe) */
    heads: number
    /** Vorgeschlagene Personen (Köpfe) */
    proposals: number
  }
  /** Day 100: Die verbleibenden Vakanzen, die über die Ausschreibung zu besetzen sind (auch der freie Teil teilbesetzter Stellen) */
  day100: { positions: number; fte: number }
  totalPositions: number
  /** Gesamtkapazität der Stellen in FTE; `day1.fte + day100.fte` */
  totalFte: number
}

/**
 * Aufbau der Käufer-Niederlassung am Day 1 und Day 100: Day 1 sind die Stellen mit Stelleninhabern oder Besetzungsvorschlägen
 * aus dem Betriebsübergang, Day 100 die verbleibenden Vakanzen, die der Betriebsrat über die Ausschreibung (§ 93 BetrVG)
 * begleitet. Eine teilbesetzte Stelle zählt als Day-1-Stelle und mit ihrem freien Teil zu Day 100; die FTE beider Teile ergeben
 * die Gesamtkapazität (eine Überbelegung wird auf die Kapazität der Stelle begrenzt).
 */
export function buildUpOverview(buyerSoll: OrgTree): BuildUp {
  const states = positionStates(buyerSoll)
  const open = states.filter((state) => state.uncoveredFte > 0)
  return {
    day1: {
      positions: states.filter((state) => state.occupants.length > 0 || state.proposals.length > 0).length,
      fte: sumFte(states.map((state) => sumFte([state.capacity, -state.uncoveredFte]))),
      heads: states.reduce((sum, state) => sum + state.occupants.filter((occupant) => occupant.isInternal !== false).length, 0),
      proposals: states.reduce((sum, state) => sum + state.proposals.length, 0),
    },
    day100: { positions: open.length, fte: sumFte(open.map((state) => state.uncoveredFte)) },
    totalPositions: states.length,
    totalFte: sumFte(states.map((state) => state.capacity)),
  }
}
