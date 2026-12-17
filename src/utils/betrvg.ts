import type {
  DiffFinding,
  DiffResult,
  EmployeeNode,
  ExternalStaffFinding,
  FindingKind,
  OrgTree,
  PoolPerson,
  PositionOccupant,
  RegradeFinding,
  StructureRole,
  TransferReason,
} from '../types.ts'
import { structureRoleOf } from './structureRole.ts'
import { effectiveDepartments, flattenTree } from './tree.ts'
import {
  directReportHeads,
  displayName,
  getNodeOccupants,
  isVacant,
  normalizePersonnelNumber,
  occupancyOf,
  occupantName,
} from './occupancy.ts'
import { TEXTS as HEARING_TEXTS } from '../i18n/areas/hearing.ts'
import { LOCALE_TAGS, type Locale } from '../i18n/locale.ts'

/**
 * Standorte, für die der Betriebsrat Frankfurt zuständig ist (Wahlausschreiben 2026).
 * Alle anderen Kürzel (z. B. SBR, PAR, TUN, EXT) begründen keine Zuständigkeit.
 */
export const BR_LOCATIONS: readonly string[] = ['FRA', 'DUS', 'HAM', 'ESS', 'HAN', 'MUE', 'BRE', 'ROT']

/**
 * Standort der Service-Gesellschaft (OBS). Stellen dort gehören nicht in das Organigramm der Bank SE und
 * liegen nicht in der Zuständigkeit des Betriebsrats Frankfurt; siehe `analyzeObsConflicts` in governance.ts.
 */
export const OBS_LOCATION = 'SBR'

/** Klarnamen bekannter Standorte für Oberfläche und Beschlussvorlage. */
export const LOCATION_LABELS: Readonly<Record<string, string>> = {
  FRA: 'Frankfurt am Main',
  DUS: 'Düsseldorf',
  HAM: 'Hamburg',
  ESS: 'Essen',
  HAN: 'Hannover',
  MUE: 'Münster',
  BRE: 'Bremen',
  ROT: 'Rottweil',
  SBR: 'Saarbrücken',
  PAR: 'Paris',
  TUN: 'Tunis',
  EXT: 'Extern',
}

/** Eine Führungsspanne ist kritisch, wenn sie diese Zahl direkter Mitarbeitender überschreitet. */
export const MAX_DIRECT_REPORTS = 8

/**
 * Orientierungswert für Personalabbau als Betriebsänderung (§ 111 Satz 3 Nr. 1 BetrVG): Die Rechtsprechung
 * legt dafür die Zahlen aus § 17 Abs. 1 KSchG zugrunde – in Betrieben mit 21 bis 59 Arbeitnehmern mehr als 5,
 * mit 60 bis 499 Arbeitnehmern 10 % oder mehr als 25, ab 500 Arbeitnehmern mindestens 30 (bei mehr als 600
 * Arbeitnehmern zusätzlich 5 % der Belegschaft). Der Standardwert gilt für einen Betrieb ab 500 Beschäftigten und
 * ist an die tatsächliche Betriebsgröße anzupassen.
 */
export const STAFF_REDUCTION_THRESHOLD = 30

/** Maßnahmen, die der Zustimmung des Betriebsrats nach § 99 BetrVG bedürfen. */
export const CONSENT_KINDS: readonly FindingKind[] = [
  'VERSETZUNG_99',
  'HOEHERGRUPPIERUNG',
  'RUECKGRUPPIERUNG',
  'EINGRUPPIERUNG',
  'ZUGANG_99',
]

/**
 * Zustimmungspflichtige Maßnahme (§ 99 BetrVG): eine der CONSENT_KINDS, die keine/n leitende/n Angestellte/n betrifft. Für
 * leitende Angestellte (§ 5 Abs. 3 BetrVG) gilt stattdessen die Mitteilung nach § 105 BetrVG.
 */
export function isConsentFinding(finding: DiffFinding): boolean {
  return CONSENT_KINDS.includes(finding.kind) && finding.executive !== true
}

/** Verweigerungsgrund des Betriebsrats nach § 99 Abs. 2 BetrVG. */
export interface Section99Reason {
  /** Nummer des Grundes (1 bis 6) */
  no: number
  /** Kurzfassung des gesetzlichen Wortlauts */
  text: string
}

/**
 * Die sechs Gründe, aus denen der Betriebsrat die Zustimmung zu einer personellen Einzelmaßnahme verweigern kann
 * (§ 99 Abs. 2 Nr. 1 bis 6 BetrVG), in Kurzfassung. Die Verweigerung braucht einen dieser Gründe, und der Betriebsrat muss
 * sie innerhalb der Wochenfrist schriftlich unter Angabe der Gründe mitteilen (§ 99 Abs. 3 BetrVG).
 */
export const SECTION_99_REASONS: readonly Section99Reason[] = [
  {
    no: 1,
    text: 'Verstoß gegen Gesetz, Verordnung, Unfallverhütungsvorschrift, Tarifvertrag, Betriebsvereinbarung, gerichtliche Entscheidung oder behördliche Anordnung',
  },
  { no: 2, text: 'Verstoß gegen eine Auswahlrichtlinie nach § 95 BetrVG' },
  {
    no: 3,
    text: 'Besorgnis, dass andere Beschäftigte gekündigt werden oder sonstige Nachteile erleiden, ohne dass dies betrieblich oder persönlich gerechtfertigt ist',
  },
  {
    no: 4,
    text: 'Benachteiligung der betroffenen Person ohne betriebliche oder in der Person liegende Rechtfertigung',
  },
  { no: 5, text: 'Unterbliebene, nach § 93 BetrVG erforderliche interne Stellenausschreibung' },
  {
    no: 6,
    text: 'Besorgnis einer Störung des Betriebsfriedens durch gesetzwidriges Verhalten oder grobe Verletzung der Grundsätze des § 75 Abs. 1 BetrVG',
  },
]

// ---------------------------------------------------------------------------------------------------------------------
// Frist nach § 99 Abs. 3 BetrVG

/** Dauer der Frist des Betriebsrats nach der Unterrichtung: eine Woche (§ 99 Abs. 3 BetrVG), hier in Kalendertagen. */
export const HEARING_PERIOD_DAYS = 7

/** Hinweis zur Berechnung: Gesetzliche Feiertage am Ort der Erklärung (§ 193 BGB) kennt sie nicht. */
export const HEARING_DEADLINE_NOTE = HEARING_TEXTS.de.status.note

/** Der Hinweis zur Berechnung in der Sprache der Oberfläche; die Beschlussvorlage nutzt `HEARING_DEADLINE_NOTE` (deutsch). */
export function hearingDeadlineNote(locale: Locale = 'de'): string {
  return HEARING_TEXTS[locale].status.note
}

/** Fristüberwachung: Die Wochenfrist läuft (`running`) oder läuft wegen unvollständiger Unterrichtung noch nicht (`suspended`). */
export type HearingDeadline =
  | {
      status: 'running'
      /** Eingang der Unterrichtung (ISO-Datum) */
      receivedDate: string
      /** Letzter Tag der Frist (ISO-Datum) */
      deadline: string
      /** Eingang plus sieben Tage fiel auf einen Samstag oder Sonntag und wurde auf den Montag verschoben (§ 193 BGB) */
      shifted?: boolean
    }
  | { status: 'suspended'; receivedDate: string }

const MS_PER_DAY = 86_400_000

/** ISO-Datum (JJJJ-MM-TT) als Tageszähler seit dem 1.1.1970 (UTC); `undefined` bei ungültigem Datum (z. B. 2026-02-30). */
function isoDay(iso: string): number | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return undefined
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const time = Date.UTC(year, month - 1, day)
  const date = new Date(time)
  const valid = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  return valid ? time / MS_PER_DAY : undefined
}

/** Ist das ein echtes Kalenderdatum im Format JJJJ-MM-TT (also nicht „2026-02-30“)? */
export function isValidIsoDate(value: string): boolean {
  return isoDay(value) !== undefined
}

function isoFromDay(day: number): string {
  return new Date(day * MS_PER_DAY).toISOString().slice(0, 10)
}

/** Anzahl der Tage eines Monats (1 bis 12) im gregorianischen Kalender. */
function daysInMonth(year: number, month: number): number {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31
}

/**
 * ISO-Datum plus ganze Kalendermonate (negativ: zurück): derselbe Tag des Zielmonats; hat der Zielmonat diesen Tag nicht, der
 * letzte Tag des Monats (§ 188 Abs. 3 BGB), also 31.08. + 6 Monate = 28.02. (im Schaltjahr 29.02.). Grundlage für Fristen nach
 * Monaten, etwa das Übergangsmandat (§ 21a Abs. 1 BetrVG).
 * @param iso Ausgangsdatum (JJJJ-MM-TT)
 * @param months ganze Monate; eine Zahl mit Nachkommastellen ist ungültig
 * @returns `null` bei ungültigem Datum, ungültiger Monatszahl oder einem Ergebnis außerhalb der Jahre 0100 bis 9999
 */
export function addMonthsIso(iso: string, months: number): string | null {
  if (isoDay(iso) === undefined || !Number.isInteger(months)) return null
  const [year, month, day] = iso.split('-').map(Number)
  const index = year * 12 + (month - 1) + months
  const targetYear = Math.floor(index / 12)
  const targetMonth = index - targetYear * 12 + 1
  const targetDay = Math.min(day, daysInMonth(targetYear, targetMonth))
  const result = `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`
  return isoDay(result) === undefined ? null : result
}

/**
 * Kalendertage von `fromIso` bis `toIso`: positiv, wenn `toIso` später liegt, 0 am selben Tag, negativ davor.
 * @returns `null` bei ungültigem Datum
 */
export function daysBetweenIso(fromIso: string, toIso: string): number | null {
  const from = isoDay(fromIso)
  const to = isoDay(toIso)
  return from === undefined || to === undefined ? null : to - from
}

/** Wochentag eines Tageszählers: 0 = Sonntag bis 6 = Samstag (der 1.1.1970, Tag 0, war ein Donnerstag). */
function weekdayOf(day: number): number {
  return (((day + 4) % 7) + 7) % 7
}

/**
 * Frist des Betriebsrats nach § 99 Abs. 3 BetrVG: Der Betriebsrat muss die Verweigerung der Zustimmung innerhalb einer
 * Woche nach der Unterrichtung schriftlich unter Angabe von Gründen mitteilen, sonst gilt die Zustimmung als erteilt. Die
 * Frist endet mit Ablauf des Tages, der durch seine Benennung dem Tag des Eingangs entspricht (Eingang plus sieben Tage);
 * fällt er auf einen Samstag oder Sonntag, endet sie am nächsten Montag (§ 193 BGB). Feiertage kennt die Berechnung nicht.
 * Ist die Unterrichtung unvollständig, läuft die Frist noch nicht (`suspended`): Sie beginnt erst mit der vollständigen
 * Unterrichtung.
 * @param receivedDate Eingang der Unterrichtung als ISO-Datum (JJJJ-MM-TT)
 * @param complete die Unterrichtung ist vollständig (Standard)
 * @returns `null` bei fehlendem oder ungültigem Datum
 */
export function calculateHearingDeadline(receivedDate: string | undefined, complete = true): HearingDeadline | null {
  const received = receivedDate === undefined ? undefined : isoDay(receivedDate)
  if (received === undefined || receivedDate === undefined) return null
  if (!complete) return { status: 'suspended', receivedDate }
  const end = received + HEARING_PERIOD_DAYS
  const weekday = weekdayOf(end)
  const shift = weekday === 6 ? 2 : weekday === 0 ? 1 : 0
  return { status: 'running', receivedDate, deadline: isoFromDay(end + shift), ...(shift > 0 ? { shifted: true } : {}) }
}

/** Wie dringend das Fristende ist: abgelaufen, heute, in ein bis zwei Tagen oder später. */
export type DeadlineUrgency = 'overdue' | 'today' | 'soon' | 'ok'

export interface HearingCountdown {
  /** Verbleibende Kalendertage bis zum Fristende; 0 am letzten Tag, negativ nach Ablauf */
  daysLeft: number
  urgency: DeadlineUrgency
}

/**
 * Wie viele Tage bis zum Fristende bleiben. Das Ende ist der Ablauf des letzten Tages: Am Fristtag selbst bleiben 0 Tage und
 * der Betriebsrat kann noch fristgerecht verweigern; ab dem Folgetag gilt die Zustimmung als erteilt. Ebenso für die
 * Widerspruchsfrist (§ 613a Abs. 6 BGB, `calculateObjectionDeadline`): Am Fristtag kann die Person noch widersprechen.
 * @param deadline letzter Tag der Frist (ISO-Datum)
 * @param today heutiges Datum (ISO-Datum)
 * @returns `null` bei ungültigem Datum
 */
export function hearingCountdown(deadline: string, today: string): HearingCountdown | null {
  const end = isoDay(deadline)
  const now = isoDay(today)
  if (end === undefined || now === undefined) return null
  const daysLeft = end - now
  const urgency: DeadlineUrgency = daysLeft < 0 ? 'overdue' : daysLeft === 0 ? 'today' : daysLeft <= 2 ? 'soon' : 'ok'
  return { daysLeft, urgency }
}

// ---------------------------------------------------------------------------------------------------------------------
// Widerspruchsfrist nach § 613a Abs. 6 BGB

/** Dauer der Widerspruchsfrist nach Zugang der Unterrichtung (§ 613a Abs. 6 Satz 1 BGB) in Kalendermonaten. */
export const OBJECTION_PERIOD_MONTHS = 1

/** Widerspruchsfrist einer Person gegen den Übergang ihres Arbeitsverhältnisses (§ 613a Abs. 6 BGB). */
export interface ObjectionDeadline {
  /** Zugang der Unterrichtung nach § 613a Abs. 5 BGB (ISO-Datum) */
  noticeDate: string
  /** Letzter Tag der Frist (ISO-Datum) */
  deadline: string
  /** Das rechnerische Fristende fiel auf einen Samstag oder Sonntag und wurde auf den Montag verschoben (§ 193 BGB) */
  shifted?: true
}

/**
 * Frist für den Widerspruch gegen den Übergang des Arbeitsverhältnisses (§ 613a Abs. 6 BGB): ein Monat nach Zugang der
 * Unterrichtung (§ 613a Abs. 5 BGB). Der Tag des Zugangs zählt nicht mit (§ 187 Abs. 1 BGB); die Frist endet mit Ablauf des
 * Tages im Folgemonat, der durch seine Zahl dem Tag des Zugangs entspricht (§ 188 Abs. 2 BGB), fehlt dieser Tag, mit dem
 * letzten Tag des Monats (§ 188 Abs. 3 BGB). Fällt das Ende auf einen Samstag oder Sonntag, endet sie am nächsten Montag
 * (§ 193 BGB); Feiertage kennt die Berechnung nicht. Die Frist läuft nur nach einer ordnungsgemäßen Unterrichtung: Ist sie
 * unvollständig oder fehlerhaft, beginnt sie nicht (ein Widerspruch bleibt dann bis zur Grenze der Verwirkung möglich).
 * @param noticeDate Zugang der Unterrichtung als ISO-Datum (JJJJ-MM-TT)
 * @returns `null` bei fehlendem oder ungültigem Datum
 */
export function calculateObjectionDeadline(noticeDate: string | undefined): ObjectionDeadline | null {
  if (noticeDate === undefined) return null
  const end = addMonthsIso(noticeDate, OBJECTION_PERIOD_MONTHS)
  const day = end === null ? undefined : isoDay(end)
  if (day === undefined) return null
  const weekday = weekdayOf(day)
  const shift = weekday === 6 ? 2 : weekday === 0 ? 1 : 0
  return { noticeDate, deadline: isoFromDay(day + shift), ...(shift > 0 ? { shifted: true as const } : {}) }
}

/** Wochentage ab Sonntag; fest hinterlegt, weil die Schreibweise von `Intl` je Browser und Version abweicht („Mo“ / „Mo.“). */
const WEEKDAYS = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'] as const

const weekdayFormats = new Map<Locale, Intl.DateTimeFormat>()

/** Wochentag und Datum englisch („Wed, 09/12/2026“) oder französisch („mer. 09/12/2026“) über `Intl`. */
function weekdayFormat(locale: Locale): Intl.DateTimeFormat {
  let format = weekdayFormats.get(locale)
  if (!format) {
    format = new Intl.DateTimeFormat(LOCALE_TAGS[locale], {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'UTC',
    })
    weekdayFormats.set(locale, format)
  }
  return format
}

/**
 * ISO-Datum mit Wochentag, z. B. „Mo., 14.12.2026“ (deutsch, in fester Schreibweise); englisch und französisch schreibt `Intl`
 * Wochentag und Datum nach dem Brauch der Sprache. Ungültige Angaben bleiben unverändert.
 */
export function formatDateWithWeekday(iso: string, locale: Locale = 'de'): string {
  const day = isoDay(iso)
  if (day === undefined) return iso
  if (locale !== 'de') return weekdayFormat(locale).format(new Date(day * MS_PER_DAY))
  const [year, month, date] = iso.split('-')
  return `${WEEKDAYS[weekdayOf(day)]}, ${date}.${month}.${year}`
}

/**
 * Vergleichsform eines Standortnamens: klein, Umlaute umschrieben, Akzente entfernt, Satzzeichen als Leerzeichen
 * („Frankfurt a. M.“ → „frankfurt a m“, „Brême“ → „breme“).
 */
function locationKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Weitere gebräuchliche (englische, französische) Schreibweisen je Kürzel; die Klarnamen aus LOCATION_LABELS gelten ohnehin. */
const LOCATION_SPELLINGS: Readonly<Record<string, readonly string[]>> = {
  FRA: ['Frankfurt a. M.', 'Frankfurt Main', 'FFM', 'Francfort', 'Francfort-sur-le-Main'],
  DUS: ['Dusseldorf'],
  HAM: ['Hambourg'],
  HAN: ['Hanover', 'Hanovre'],
  MUE: ['Munster'],
  BRE: ['Brême'],
  SBR: ['Saarbrucken', 'Sarrebruck'],
  TUN: ['Tunisie', 'Tunisia'],
  EXT: ['External', 'Externe'],
}

/** Klarname bzw. Schreibweise (in Vergleichsform) → Kürzel; der erste Wortteil eines Klarnamens genügt („Frankfurt“). */
const LOCATION_BY_NAME: ReadonlyMap<string, string> = new Map(
  Object.entries(LOCATION_LABELS).flatMap(([code, label]): [string, string][] => [
    [locationKey(label), code],
    [locationKey(label.split(/\s+/)[0]), code],
    ...(LOCATION_SPELLINGS[code] ?? []).map((spelling): [string, string] => [locationKey(spelling), code]),
  ]),
)

/** Standort in der Form des Kürzels: Klarnamen wie „Frankfurt“ oder „Düsseldorf“ werden zu „FRA“ bzw. „DUS“. */
export function normalizeLocation(location: string): string {
  return LOCATION_BY_NAME.get(locationKey(location)) ?? location.trim().toUpperCase()
}

/** Das Kürzel steht in LOCATION_LABELS. Andere Standorte sind zulässig, begründen aber keine BR-Zuständigkeit. */
export function isKnownLocation(location: string): boolean {
  return Object.hasOwn(LOCATION_LABELS, normalizeLocation(location))
}

/** Standort im Zuständigkeitsbereich des Betriebsrats, siehe BR_LOCATIONS. */
export function isBrLocation(location: string): boolean {
  return BR_LOCATIONS.includes(normalizeLocation(location))
}

/** Standort der Service-Gesellschaft (OBS, Saarbrücken), siehe OBS_LOCATION. */
export function isObsLocation(location: string): boolean {
  return normalizeLocation(location) === OBS_LOCATION
}

export { displayName, isVacancyMarker, isVacant, isVacantName, normalizePersonnelNumber } from './occupancy.ts'

function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('de')
}

/** Gruppiert nach einem Schlüssel; Einträge mit leerem Schlüssel entfallen. */
function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const value = key(item)
    if (value === '') continue
    const group = groups.get(value)
    if (group) group.push(item)
    else groups.set(value, [item])
  }
  return groups
}

/** Zwei Personalnummern widersprechen sich nur, wenn beide gepflegt sind und sich unterscheiden. */
function numbersCompatible(a: Pick<EmployeeNode, 'personnelNumber'>, b: Pick<EmployeeNode, 'personnelNumber'>): boolean {
  const left = normalizePersonnelNumber(a.personnelNumber)
  const right = normalizePersonnelNumber(b.personnelNumber)
  return left === '' || right === '' || left === right
}

/** Angaben, an denen sich eine Person erkennen lässt. */
type PersonKey = Pick<EmployeeNode, 'name' | 'personnelNumber'>

/**
 * Dieselbe Person: gleiche Personalnummer, sonst – wenn eine fehlt – gleicher normalisierter Name. Zwei verschiedene
 * Personalnummern schließen sie aus, auch bei gleichem Namen.
 */
export function isSamePerson(a: PersonKey, b: PersonKey): boolean {
  const left = normalizePersonnelNumber(a.personnelNumber)
  const right = normalizePersonnelNumber(b.personnelNumber)
  if (left !== '' && right !== '') return left === right
  const name = nameKey(a.name)
  return name !== '' && name === nameKey(b.name)
}

/**
 * Stelle im Baum, auf der dieselbe Person geführt wird (siehe `isSamePerson`); `undefined`, wenn niemand oder – bei
 * gleichnamigen Personen ohne Personalnummer – mehrere in Frage kommen. `preferredId` entscheidet dann, wenn sie dabei ist.
 */
export function findPersonPosition(tree: OrgTree, person: PersonKey, preferredId?: string): EmployeeNode | undefined {
  const matches = flattenTree(tree).filter((node) =>
    getNodeOccupants(node).some((occupant) => isSamePerson(occupant, person)),
  )
  if (matches.length <= 1) return matches[0]
  return matches.find((node) => node.id === preferredId)
}

/**
 * Eine Person des Mitarbeiter-Pools als Stelle ohne Position (ID „pool:<Nr.>“): So lässt sie sich wie eine Person im
 * SOLL den Personen im IST zuordnen.
 */
export function poolPersonNode(person: PoolPerson, index: number): EmployeeNode {
  const location = normalizeLocation(person.oldLocation)
  return {
    id: `pool:${index}`,
    name: person.name,
    ...(person.personnelNumber ? { personnelNumber: person.personnelNumber } : {}),
    title: person.oldTitle,
    grade: person.oldGrade,
    location,
    department: person.oldDepartment,
    isInternal: person.isInternal,
    isBrRelevant: isBrLocation(location),
    managerId: null,
    children: [],
  }
}

/**
 * Eine Person auf einer Stelle: die Einheit des Personenabgleichs. Auf einer Stelle können mehrere Personen stehen
 * (n:1, z. B. Job-Sharing); jede wird für sich zwischen IST und SOLL verglichen.
 */
interface Seat {
  /** Eindeutig je Person und Stand: die Stellen-ID, bei mehreren Besetzungen mit laufender Nummer */
  key: string
  positionId: string
  position: EmployeeNode
  name: string
  personnelNumber?: string
  isInternal: boolean
  /** Arbeitszeitanteil der Person in FTE */
  fte: number
}

function seatsOf(nodes: readonly EmployeeNode[]): Seat[] {
  return nodes.flatMap((node) => {
    const occupants = getNodeOccupants(node)
    return occupants.map(
      (occupant, index): Seat => ({
        key: occupants.length > 1 ? `${node.id}#${index}` : node.id,
        positionId: node.id,
        position: node,
        name: occupant.name,
        ...(occupant.personnelNumber ? { personnelNumber: occupant.personnelNumber } : {}),
        isInternal: occupant.isInternal,
        fte: occupant.fte,
      }),
    )
  })
}

/**
 * Ordnet die Personen im SOLL den Personen im IST zu (Schlüssel: Person im SOLL, siehe `Seat.key`).
 * Die Zuordnung erfolgt in dieser Reihenfolge:
 * 1. Personalnummer, sofern sie im IST und im SOLL genau einmal vorkommt;
 * 2. normalisierter Name, sofern er unter den übrigen Personen in beiden Ständen genau einmal vorkommt und sich
 *    die Personalnummern nicht widersprechen (gleicher Name mit anderer Personalnummer ist eine andere Person);
 * 3. Stelle: dieselbe Stelle mit demselben Namen, wenn der Name nicht eindeutig ist;
 * 4. dieselbe Person (siehe `isSamePerson`) unter den übrigen Stellen, in Baumreihenfolge: So wechselt auch eine Person,
 *    die mehrere Stellen innehat (Personalunion) und deren Name deshalb mehrfach vorkommt, von einer Stelle auf eine andere.
 * Personen ohne Zuordnung sind Zugänge bzw. – im IST – Abgänge; ob sie auf einer weiteren Stelle bleiben (Personalunion),
 * prüft `analyzeDiff`.
 */
function matchPersons(oldSeats: readonly Seat[], newSeats: readonly Seat[]): Map<string, Seat> {
  const pairs = new Map<string, Seat>()
  const takenOld = new Set<string>()
  const pair = (seat: Seat, old: Seat) => {
    pairs.set(seat.key, old)
    takenOld.add(old.key)
  }
  const number = (seat: Seat) => normalizePersonnelNumber(seat.personnelNumber)
  const name = (seat: Seat) => nameKey(seat.name)

  const oldByNumber = groupBy(oldSeats, number)
  for (const [key, news] of groupBy(newSeats, number)) {
    const olds = oldByNumber.get(key)
    if (news.length === 1 && olds?.length === 1) pair(news[0], olds[0])
  }

  const freeOld = oldSeats.filter((seat) => !takenOld.has(seat.key))
  const freeNew = newSeats.filter((seat) => !pairs.has(seat.key))
  const oldByName = groupBy(freeOld, name)
  for (const [key, news] of groupBy(freeNew, name)) {
    const olds = oldByName.get(key)
    if (news.length === 1 && olds?.length === 1 && numbersCompatible(news[0], olds[0])) pair(news[0], olds[0])
  }

  const oldAt = groupBy(oldSeats, (seat) => seat.positionId)
  for (const seat of freeNew) {
    if (pairs.has(seat.key) || name(seat) === '') continue
    const old = (oldAt.get(seat.positionId) ?? []).find(
      (candidate) => !takenOld.has(candidate.key) && name(seat) === name(candidate) && numbersCompatible(seat, candidate),
    )
    if (old) pair(seat, old)
  }

  const restOld = oldSeats.filter((seat) => !takenOld.has(seat.key))
  for (const seat of freeNew) {
    if (pairs.has(seat.key)) continue
    const old = restOld.find((candidate) => !takenOld.has(candidate.key) && isSamePerson(candidate, seat))
    if (old) pair(seat, old)
  }
  return pairs
}

/** Strukturrollen mit Leitungsfunktion; die Team-/Sachgebietsleitung zählt mit, weil sie die Eingruppierung prägen kann. */
const LEADING_ROLES: ReadonlySet<StructureRole> = new Set<StructureRole>([
  'bereichsleitung',
  'abteilungsleitung',
  'gruppenleitung',
  'teamleitung',
])

/** Die Stelle führt: Ihr sind Stellen unterstellt, oder ihre Strukturrolle ist eine Leitung. */
function leads(node: EmployeeNode): boolean {
  if (node.children.length > 0) return true
  const role = structureRoleOf(node)
  return role !== undefined && LEADING_ROLES.has(role)
}

function classifyGradeChange(oldGrade: number | null, newGrade: number | null): RegradeFinding['kind'] | null {
  if (oldGrade === newGrade) return null
  if (oldGrade === null || newGrade === null) return 'EINGRUPPIERUNG'
  return newGrade > oldGrade ? 'HOEHERGRUPPIERUNG' : 'RUECKGRUPPIERUNG'
}

/** Anlass der Fremdpersonal-Meldung für eine extern besetzte Stelle im SOLL; null, wenn nichts zu melden ist. */
function externalStaffOrigin(
  person: Pick<Seat, 'isInternal'> | undefined,
  position: EmployeeNode | undefined,
  previousOccupant: Pick<Seat, 'isInternal'> | undefined,
): ExternalStaffFinding['origin'] | null {
  // Dieselbe Person: nur der Wechsel von intern zu extern ist neu, bleibende Externe bleiben ohne Meldung.
  if (person) return person.isInternal ? 'STATUSWECHSEL' : null
  if (!position) return 'NEU'
  if (!previousOccupant) return 'VAKANZ_BESETZT'
  return previousOccupant.isInternal ? 'EIGENPERSONAL_ERSETZT' : 'EXTERNE_ERSETZT'
}

/**
 * Vergleicht IST (`oldTree`) und SOLL (`newTree`) und liefert alle Prüfpunkte für den Betriebsrat.
 * Stellen werden über ihre ID zugeordnet, Personen über Personalnummer, ersatzweise Name, zuletzt Stellen-ID
 * (siehe `matchPersons`). Dadurch ist ein Wechsel auf eine andere Stelle eine Versetzung und keine
 * Kombination aus Wegfall und Zugang.
 *
 * Erkannt werden:
 * - Versetzung (§ 99 BetrVG): Wechsel von Führungskraft, Abteilung oder Standort bei gleicher Person
 *   sowie der Wechsel einer Person auf eine andere Stelle (Grund `STELLEN_WECHSEL`). Ein Führungswechsel setzt eine andere
 *   Stelle und eine andere Person der Führungskraft voraus: Dieselbe Person in einer neuen Rolle ist keiner, und eine neue
 *   Person auf derselben Stelle der Führungskraft ist für sich keine Versetzung (`leaderChanged`, Prüfhinweis)
 * - Personalunion: Übernimmt eine Person des IST eine weitere Stelle und bleibt auf ihrer bisherigen, ist das keine
 *   Einstellung, sondern ein Indiz für eine Versetzung (Grund `PERSONALUNION`); gibt sie eine von mehreren Stellen ab, ist
 *   das keine Verbleibsanfrage (`remainsOnNodeId`)
 * - Höher-/Rückgruppierung (§ 99 BetrVG): Vergleich der Grades, bei Stellenwechsel alte gegen neue Stelle. Fehlen die
 *   Grades bei einem Wechsel in eine Leitungsfunktion (auf eine Leitungsstelle, in Personalunion oder durch neue Leitung auf
 *   derselben Stelle), ist die Ein-/Umgruppierung offen (`EINGRUPPIERUNG` ohne Grades)
 * - Unbesetzte Stellen (§ 93 BetrVG): neu geschaffen, frei geworden oder als Vakanz verändert
 * - Kritische Führungsspannen: mehr als MAX_DIRECT_REPORTS direkte Mitarbeitende
 * - Zugänge (§ 99 BetrVG), Wegfall von Stellen/Besetzungen und geänderte Stellenbezeichnungen
 * - Fremdpersonal (§ 92, § 80 Abs. 2 BetrVG): extern besetzte Stellen, die neu hinzukommen, Eigenpersonal ersetzen
 *   oder deren Person bisher intern geführt wurde
 * - Mitarbeiter-Pool (`pool`): Eine Person ohne Planstelle ist eine offene Verbleibsanfrage (`VERBLEIB_POOL`). Ihre
 *   bisherige Stelle im IST gilt dann nicht zusätzlich als Wegfall ohne Weiterverwendung (`personInPool`), damit die
 *   Person nur einmal zählt.
 * - Leitende Angestellte (`EmployeeNode.isExecutive`, § 5 Abs. 3 BetrVG): Ihre Befunde tragen `executive` – Mitteilung nach
 *   § 105 BetrVG statt Zustimmung nach § 99 BetrVG, keine Verbleibsanfrage; ihre Vakanzen sind keine Ausschreibung (§ 93).
 *
 * Die Ergebnisse sind Prüfhinweise. Ob im Einzelfall tatsächlich eine Versetzung
 * i. S. d. § 95 Abs. 3 BetrVG vorliegt, muss der Betriebsrat rechtlich würdigen.
 */
export function analyzeDiff(oldTree: OrgTree, newTree: OrgTree, pool: readonly PoolPerson[] = []): DiffResult {
  const oldNodes = flattenTree(oldTree)
  const newNodes = flattenTree(newTree)
  const oldById = new Map(oldNodes.map((node) => [node.id, node]))
  const newById = new Map(newNodes.map((node) => [node.id, node]))
  const oldDepartments = effectiveDepartments(oldTree)
  const newDepartments = effectiveDepartments(newTree)
  const findings: DiffFinding[] = []

  // Personen – nicht Stellen – sind die Einheit des Abgleichs: Auf einer Stelle können mehrere Personen stehen (n:1).
  const oldSeats = seatsOf(oldNodes)
  const newSeats = seatsOf(newNodes)
  const oldSeatsAt = groupBy(oldSeats, (seat) => seat.positionId)
  const newSeatsAt = groupBy(newSeats, (seat) => seat.positionId)

  // Person im IST je Person im SOLL und – umgekehrt – Person im SOLL je Person im IST
  const previousSeat = matchPersons(oldSeats, newSeats)
  const nextSeat = new Map<string, Seat>()
  for (const seat of newSeats) {
    const old = previousSeat.get(seat.key)
    if (old) nextSeat.set(old.key, seat)
  }

  // Personen im Mitarbeiter-Pool werden wie Personen im SOLL den Personen im IST zugeordnet; ihre bisherige Stelle
  // (oldNodeId) entscheidet bei mehrdeutigen Namen.
  const poolNodes = pool.map(poolPersonNode)
  const poolSeats = poolNodes.flatMap((node, index) =>
    seatsOf([node]).map((seat): Seat => ({ ...seat, positionId: pool[index].oldNodeId })),
  )
  const pooledOld = new Set([...matchPersons(oldSeats, poolSeats).values()].map((old) => old.key))
  const pooled = (old: Seat | undefined) => old !== undefined && pooledOld.has(old.key)
  const names = (seats: readonly Seat[]) => seats.map(occupantName).join(' / ')

  // Personalunion: Eine Person des IST, die im SOLL auf einer zugeordneten Stelle weiter steht, kann daneben eine weitere
  // Stelle übernehmen oder eine ihrer Stellen abgeben. Beides ist weder Einstellung noch Abgang aus dem Betrieb. Eine
  // Person im Mitarbeiter-Pool hat dagegen keine Stelle mehr: Ihre Zuordnung zum Pool geht vor (gleichnamige Personen).
  const continuingSeats = newSeats.filter((seat) => previousSeat.has(seat.key))
  const continuingFor = (person: Pick<Seat, 'name' | 'personnelNumber'>, exceptKey?: string) =>
    continuingSeats.find((other) => other.key !== exceptKey && isSamePerson(other, person))
  /** Stelle im SOLL, auf der eine Person des IST ohne eigene Zuordnung bleibt (Ende einer Personalunion), samt Erkennung. */
  const remainingOf = (old: Seat): { remainsOnNodeId?: string; byName?: true } => {
    const other = pooled(old) ? undefined : continuingFor(old)
    if (!other) return {}
    const numbered = normalizePersonnelNumber(old.personnelNumber) !== '' && normalizePersonnelNumber(other.personnelNumber) !== ''
    return { remainsOnNodeId: other.positionId, ...(numbered ? {} : { byName: true as const }) }
  }

  /** Personen auf der Stelle der Führungskraft; leer bei oberster Ebene, unbekannter oder vakanter Stelle. */
  const leadersOf = (managerId: string | null, byId: ReadonlyMap<string, EmployeeNode>): PositionOccupant[] => {
    const manager = managerId === null ? undefined : byId.get(managerId)
    return manager ? getNodeOccupants(manager) : []
  }

  /** Unterschiede zwischen einer Stelle im IST und einer im SOLL – auch beim Stellenwechsel einer Person. */
  const compare = (old: EmployeeNode, node: EmployeeNode) => {
    const oldDepartment = oldDepartments.get(old.id) ?? ''
    const newDepartment = newDepartments.get(node.id) ?? ''
    const oldLocation = normalizeLocation(old.location)
    const newLocation = normalizeLocation(node.location)
    // Maßgeblich ist, wer die Person führt: Dieselbe Person in einer neuen Rolle (z. B. eine neue Leitungsebene in
    // Personalunion) ist kein Führungswechsel. Bei geteilter Leitung genügt eine Person, die vorher und nachher führt.
    const oldLeaders = leadersOf(old.managerId, oldById)
    const newLeaders = leadersOf(node.managerId, newById)
    const sameLeader = oldLeaders.some((leader) => newLeaders.some((other) => isSamePerson(leader, other)))
    const reasons: TransferReason[] = []
    if (old.managerId !== node.managerId && !sameLeader) reasons.push('MANAGER_WECHSEL')
    if (oldDepartment !== newDepartment) reasons.push('ABTEILUNGS_WECHSEL')
    if (oldLocation !== newLocation) reasons.push('STANDORT_WECHSEL')
    return {
      reasons,
      oldDepartment,
      newDepartment,
      oldLocation,
      newLocation,
      // Dieselbe Stelle der Führungskraft mit einer anderen Person: für sich keine Versetzung, aber ein Prüfhinweis. Wird die
      // Stelle der Führungskraft nur vakant, führt niemand Neues; das meldet die Vakanz der Stelle selbst.
      leaderChanged: old.managerId === node.managerId && !sameLeader && newLeaders.length > 0 ? true : undefined,
      gradeChange: classifyGradeChange(old.grade, node.grade),
      titleChanged: old.title.trim() !== node.title.trim(),
      statusChanged: old.isInternal !== node.isInternal,
    }
  }

  /** Stellen, die die Person im IST innehatte (bei Personalunion mehrere). */
  const ownPositionsOf = (person: Pick<Seat, 'name' | 'personnelNumber'>) =>
    oldSeats.filter((old) => isSamePerson(old, person)).map((old) => old.position)

  /**
   * Hinweise zur Eingruppierung beim Wechsel auf eine andere Stelle: keine Grades erfasst (`gradeUnknown`) und Wechsel in eine
   * Leitungsfunktion (`intoLeadership`), wenn keine bisherige Stelle der Person geführt hat.
   */
  const gradingOf = (previous: readonly EmployeeNode[], node: EmployeeNode) => ({
    ...(node.grade === null && previous.every((old) => old.grade === null) ? { gradeUnknown: true as const } : {}),
    ...(leads(node) && !previous.some(leads) ? { intoLeadership: true as const } : {}),
  })

  /** Stelle einer/eines leitenden Angestellten (§ 5 Abs. 3 BetrVG): Mitteilung nach § 105 statt Zustimmung nach § 99. */
  const executiveIf = (...positions: (EmployeeNode | undefined)[]) =>
    positions.some((position) => position?.isExecutive === true) ? { executive: true as const } : {}

  /** Bei Stellen mit mehreren Personen nennt ein Befund die betroffene Person. */
  const forPerson = (seat: Seat, multi: boolean) => (multi ? { personName: occupantName(seat) } : {})

  /**
   * Wer die Stelle verlassen hat und wohin: auf eine gemeinsame andere Stelle, in den Mitarbeiter-Pool oder – bei einer
   * Personalunion – auf die Stelle, auf der die Person ohnehin bleibt.
   */
  const successors = (leaving: readonly Seat[]) => {
    const movedTo = leaving.map((seat) => nextSeat.get(seat.key)?.positionId)
    const unmoved = leaving.filter((seat) => !nextSeat.has(seat.key))
    const remainsOn = unmoved.map((seat) => remainingOf(seat).remainsOnNodeId)
    return {
      previousPersonName: names(leaving),
      ...(movedTo[0] !== undefined && movedTo.every((id) => id === movedTo[0]) ? { movedToNodeId: movedTo[0] } : {}),
      ...(unmoved.length === leaving.length && remainsOn[0] !== undefined && remainsOn.every((id) => id === remainsOn[0])
        ? { remainsOnNodeId: remainsOn[0] }
        : {}),
      ...(unmoved.length > 0 && unmoved.every(pooled) ? { personInPool: true } : {}),
    }
  }

  for (const node of newNodes) {
    const position = oldById.get(node.id)
    const before = oldSeatsAt.get(node.id) ?? []
    const here = newSeatsAt.get(node.id) ?? []
    const multi = before.length > 1 || here.length > 1
    const base = { nodeId: node.id, brRelevant: node.isBrRelevant || (position?.isBrRelevant ?? false) }
    // Leitende Angestellte (§ 5 Abs. 3 BetrVG): Für die Besetzung im SOLL zählt die Stelle im SOLL, für bisherige
    // Besetzungen die Stelle im IST.
    const executive = executiveIf(node)
    // Bisherige Besetzungen, die nicht mehr auf der Stelle stehen; ihr Weggang ist nur dann ein Wegfall, wenn sie nicht
    // anderswo weitergeführt werden.
    const leaving = before.filter((seat) => nextSeat.get(seat.key)?.positionId !== node.id)
    for (const seat of leaving) {
      if (nextSeat.has(seat.key)) continue
      // Bleibt die Person auf einer weiteren Stelle, die sie schon im IST innehatte, endet nur die Personalunion.
      const remaining = remainingOf(seat)
      findings.push({
        ...base,
        ...executiveIf(position),
        kind: 'WEGFALL',
        positionRemoved: false,
        personName: occupantName(seat),
        ...(multi ? { personIsInternal: seat.isInternal } : {}),
        ...(pooled(seat) ? { personInPool: true } : remaining),
      })
    }

    // Die Vakanz einer Stelle für leitende Angestellte begründet keine Ausschreibung nach § 93 BetrVG.
    if (here.length === 0 && node.isExecutive !== true) {
      // Ohne Stelleninhaber/in gibt es keine personelle Einzelmaßnahme, wohl aber eine zu besetzende Stelle.
      if (!position) {
        findings.push({ ...base, kind: 'NEUE_STELLE_93', origin: 'NEU', previousPersonName: '' })
      } else if (leaving.length > 0) {
        findings.push({ ...base, kind: 'NEUE_STELLE_93', origin: 'FREI_GEWORDEN', ...successors(leaving) })
      } else {
        const change = compare(position, node)
        if (change.reasons.length > 0 || change.gradeChange || change.titleChanged || change.statusChanged) {
          findings.push({ ...base, kind: 'NEUE_STELLE_93', origin: 'GEAENDERT', previousPersonName: '' })
        }
      }
    }

    for (const seat of here) {
      const person = previousSeat.get(seat.key)
      if (person && person.positionId === node.id) {
        const change = compare(person.position, node)
        const who = forPerson(seat, multi)
        // Übernimmt die Person auf ihrer Stelle eine Leitung (unterstellte Stellen oder Leitungsrolle), ist die Eingruppierung
        // ebenso neu zu beurteilen wie beim Wechsel auf eine Leitungsstelle.
        const grading = gradingOf(ownPositionsOf(seat), node)
        if (change.reasons.length > 0) {
          findings.push({
            ...base,
            ...executive,
            kind: 'VERSETZUNG_99',
            reasons: change.reasons,
            ...who,
            ...(change.leaderChanged ? { leaderChanged: true } : {}),
            oldManagerId: person.position.managerId,
            newManagerId: node.managerId,
            oldDepartment: change.oldDepartment,
            newDepartment: change.newDepartment,
            oldLocation: change.oldLocation,
            newLocation: change.newLocation,
          })
        }
        if (change.gradeChange) {
          findings.push({
            ...base,
            ...executive,
            kind: change.gradeChange,
            ...who,
            oldGrade: person.position.grade,
            newGrade: node.grade,
            ...(grading.intoLeadership ? { intoLeadership: true } : {}),
          })
        } else if (grading.gradeUnknown && grading.intoLeadership) {
          findings.push({ ...base, ...executive, kind: 'EINGRUPPIERUNG', ...who, oldGrade: null, newGrade: null, intoLeadership: true })
        }
        // Ändert sich nur der Arbeitszeitanteil der Person (z. B. 80 % → 60 %), ist das ein Hinweis auf eine geänderte Stelle;
        // ebenso eine neue Person auf derselben Stelle der Führungskraft, wenn sonst nichts auf eine Versetzung deutet.
        const fteChanged = Math.round(person.fte * 100) !== Math.round(seat.fte * 100)
        const statusChanged = person.isInternal !== seat.isInternal
        const leaderOnly = change.leaderChanged === true && change.reasons.length === 0
        if (change.titleChanged || statusChanged || fteChanged || leaderOnly) {
          findings.push({
            ...base,
            ...executive,
            kind: 'STELLENAENDERUNG',
            ...who,
            oldTitle: person.position.title.trim(),
            newTitle: node.title.trim(),
            oldIsInternal: person.isInternal,
            newIsInternal: seat.isInternal,
            ...(fteChanged ? { oldFte: person.fte, newFte: seat.fte } : {}),
            ...(leaderOnly ? { leaderChanged: true } : {}),
          })
        }
      } else if (person) {
        // Die Person stand im IST auf einer anderen Stelle: Stellenwechsel statt Wegfall und Zugang.
        const change = compare(person.position, node)
        const moveBase = { nodeId: node.id, brRelevant: node.isBrRelevant || person.position.isBrRelevant, ...executive }
        const who = forPerson(seat, multi)
        const grading = gradingOf(ownPositionsOf(seat), node)
        findings.push({
          ...moveBase,
          kind: 'VERSETZUNG_99',
          reasons: ['STELLEN_WECHSEL', ...change.reasons],
          ...who,
          fromNodeId: person.positionId,
          ...grading,
          oldManagerId: person.position.managerId,
          newManagerId: node.managerId,
          oldDepartment: change.oldDepartment,
          newDepartment: change.newDepartment,
          oldLocation: change.oldLocation,
          newLocation: change.newLocation,
        })
        if (change.gradeChange) {
          findings.push({
            ...moveBase,
            kind: change.gradeChange,
            ...who,
            oldGrade: person.position.grade,
            newGrade: node.grade,
            ...(grading.intoLeadership ? { intoLeadership: true } : {}),
          })
        } else if (grading.gradeUnknown && grading.intoLeadership) {
          // Wechsel in eine Leitungsfunktion ohne erfasste Grades: Die Ein-/Umgruppierung ist eine eigene Maßnahme (§ 99).
          findings.push({ ...moveBase, kind: 'EINGRUPPIERUNG', ...who, oldGrade: null, newGrade: null, intoLeadership: true })
        }
      } else {
        const concurrent = continuingFor(seat, seat.key)
        if (concurrent) {
          // Personalunion: Die Person bleibt auf ihrer bisherigen Stelle und übernimmt diese zusätzlich – keine Einstellung,
          // sondern die Übertragung zusätzlicher Aufgaben (Indiz für eine Versetzung).
          const main = concurrent.position
          const who = forPerson(seat, multi)
          const grading = gradingOf(ownPositionsOf(seat), node)
          const unionBase = {
            nodeId: node.id,
            brRelevant: base.brRelevant || main.isBrRelevant,
            ...executiveIf(node, main),
          }
          const numbered = normalizePersonnelNumber(seat.personnelNumber) !== '' && normalizePersonnelNumber(concurrent.personnelNumber) !== ''
          findings.push({
            ...unionBase,
            kind: 'VERSETZUNG_99',
            reasons: ['PERSONALUNION'],
            ...who,
            concurrentNodeId: main.id,
            ...(numbered ? {} : { byName: true }),
            ...grading,
            oldManagerId: main.managerId,
            newManagerId: node.managerId,
            oldDepartment: newDepartments.get(main.id) ?? '',
            newDepartment: newDepartments.get(node.id) ?? '',
            oldLocation: normalizeLocation(main.location),
            newLocation: normalizeLocation(node.location),
          })
          if (grading.gradeUnknown && grading.intoLeadership) {
            findings.push({ ...unionBase, kind: 'EINGRUPPIERUNG', ...who, oldGrade: null, newGrade: null, intoLeadership: true })
          }
        } else {
          // Andere oder neue Person auf der Stelle: Die Besetzung selbst ist die zu prüfende Maßnahme.
          const staying = before.filter((old) => nextSeat.get(old.key)?.positionId === node.id)
          findings.push({
            ...base,
            ...executive,
            kind: 'ZUGANG_99',
            isNewPosition: !position,
            personName: occupantName(seat),
            ...(multi ? { personIsInternal: seat.isInternal } : {}),
            previousPersonName: names(leaving),
            ...(staying.length > 0 ? { sharedWith: names(staying) } : {}),
          })
        }
      }
    }

    // Fremdpersonal: externe Besetzung, die neu hinzukommt, Eigenpersonal ersetzt oder bisher intern geführt wurde.
    // Vakante externe Stellen und bleibende Externe sind kein Anlass.
    const replaced = leaving.length > 0 ? { isInternal: leaving.some((old) => old.isInternal) } : undefined
    for (const seat of here) {
      if (seat.isInternal) continue
      const person = previousSeat.get(seat.key)
      const origin = externalStaffOrigin(person, position, replaced)
      if (!origin) continue
      findings.push({
        nodeId: node.id,
        brRelevant: base.brRelevant || (person?.position.isBrRelevant ?? false),
        kind: 'FREMDPERSONAL_92',
        origin,
        personName: occupantName(seat),
        previousPersonName: !person && replaced ? names(leaving) : '',
      })
    }

    // Teilvakanz: Die Stelle bleibt besetzt, aber ein Teil ihrer Kapazität ist neu frei (z. B. 40 % nach dem Weggang einer
    // Teilzeitkraft). Das ist eine zu besetzende Stelle (§ 93 BetrVG), auch mit Blick auf § 9 TzBfG – nicht aber bei einer
    // Stelle für leitende Angestellte.
    const openFte = occupancyOf(node).remainingFte
    if (here.length > 0 && node.isExecutive !== true && openFte > (position ? occupancyOf(position).remainingFte : 0)) {
      findings.push({
        ...base,
        kind: 'NEUE_STELLE_93',
        origin: 'TEILVAKANZ',
        openFte,
        ...(leaving.length > 0 ? successors(leaving) : { previousPersonName: '' }),
      })
    }

    const reports = directReportHeads(node)
    if (reports > MAX_DIRECT_REPORTS) {
      findings.push({
        nodeId: node.id,
        brRelevant: node.isBrRelevant || node.children.some((child) => child.isBrRelevant),
        kind: 'FUEHRUNGSSPANNE',
        directReports: reports,
        previousDirectReports: position ? directReportHeads(position) : null,
      })
    }
  }

  for (const old of oldNodes) {
    if (newById.has(old.id)) continue
    // Eine vakante Stelle entfällt als Ganzes, sonst entfällt jede Person für sich (und wechselt vielleicht weiter).
    const seats = oldSeatsAt.get(old.id) ?? []
    for (const seat of seats.length > 0 ? seats : [undefined]) {
      const movesOn = seat ? nextSeat.get(seat.key) : undefined
      // Ohne Zuordnung, aber weiter auf einer anderen Stelle: Die Personalunion endet, die Person bleibt.
      const remaining = seat && !movesOn ? remainingOf(seat) : {}
      findings.push({
        nodeId: old.id,
        brRelevant: old.isBrRelevant,
        ...executiveIf(old),
        kind: 'WEGFALL',
        positionRemoved: true,
        personName: seat ? occupantName(seat) : '',
        ...(seat && seats.length > 1 ? { personIsInternal: seat.isInternal } : {}),
        ...(movesOn ? { movedToNodeId: movesOn.positionId } : pooled(seat) ? { personInPool: true } : remaining),
      })
    }
  }

  poolNodes.forEach((node, index) => {
    // Ohne Namen und Personalnummer lässt sich niemand erkennen (z. B. in einer von Hand bearbeiteten Datei).
    if (isVacant(node)) return
    findings.push({
      nodeId: pool[index].oldNodeId,
      brRelevant: node.isBrRelevant,
      // Leitende Angestellte (§ 5 Abs. 3 BetrVG) erkennt der Pool an ihrer bisherigen Stelle im IST.
      ...executiveIf(oldById.get(pool[index].oldNodeId)),
      kind: 'VERBLEIB_POOL',
      poolIndex: index,
      personName: displayName(node),
      personnelNumber: (node.personnelNumber ?? '').trim(),
      oldTitle: node.title.trim(),
      oldGrade: node.grade,
      oldLocation: node.location,
      oldDepartment: node.department.trim(),
      isInternal: node.isInternal,
      ...(pool[index].transfer ? { transfer: true } : {}),
      ...(pool[index].transferConsent ? { transferConsent: pool[index].transferConsent } : {}),
      ...(pool[index].transferNoticeDate ? { transferNoticeDate: pool[index].transferNoticeDate } : {}),
      ...(pool[index].objected613a ? { objected613a: true } : {}),
      ...(pool[index].suggestedTargetId ? { suggestedTargetId: pool[index].suggestedTargetId } : {}),
      ...(pool[index].note ? { note: pool[index].note } : {}),
    })
  })

  return {
    findings,
    pool,
    summary: {
      positionsOld: oldNodes.length,
      positionsNew: newNodes.length,
      brRelevantOld: oldNodes.filter((node) => node.isBrRelevant).length,
      brRelevantNew: newNodes.filter((node) => node.isBrRelevant).length,
    },
  }
}

/** Befunde je Stelle. Personen im Mitarbeiter-Pool gehören an keine Stelle und fehlen hier. */
export function groupFindingsByNode(findings: readonly DiffFinding[]): Map<string, DiffFinding[]> {
  const result = new Map<string, DiffFinding[]>()
  for (const finding of findings) {
    if (finding.kind === 'VERBLEIB_POOL') continue
    const list = result.get(finding.nodeId)
    if (list) list.push(finding)
    else result.set(finding.nodeId, [finding])
  }
  return result
}

/**
 * Verbleibsanfrage: Eigenpersonal, dessen Stelle oder Besetzung im SOLL entfällt, ohne dass es auf einer anderen
 * Stelle weitergeführt wird, oder das im Mitarbeiter-Pool ohne Planstelle geführt wird. Bekannte Externe zählen
 * nicht, weil sie nicht in einem Arbeitsverhältnis zum Arbeitgeber stehen, ebenso wenig Personen im Pool, die im
 * Betriebsübergang (§ 613a BGB) übergehen (`transfer`): Ein Übergang ist kein Personalabbau. Wer im Pool liegt, zählt
 * nur dort: Der Wegfall seiner bisherigen Stelle ist dann keine eigene Verbleibsanfrage (`personInPool`). Keine
 * Verbleibsanfrage sind auch das Ende einer Personalunion (`remainsOnNodeId`: die Person bleibt auf einer anderen Stelle)
 * und leitende Angestellte (`executive`, § 5 Abs. 3 BetrVG): Für sie gelten weder § 102 noch § 111 BetrVG.
 * @param oldById Stellen des IST-Zustands; bei „Besetzung entfällt“ steht dort die bisherige Besetzung der Stelle
 */
export function isStaffReduction(finding: DiffFinding, oldById: ReadonlyMap<string, EmployeeNode>): boolean {
  if (finding.executive) return false
  if (finding.kind === 'VERBLEIB_POOL') return finding.isInternal && finding.transfer !== true
  return (
    finding.kind === 'WEGFALL' &&
    !finding.personInPool &&
    finding.personName !== '' &&
    finding.movedToNodeId === undefined &&
    finding.remainsOnNodeId === undefined &&
    (finding.personIsInternal ?? oldById.get(finding.nodeId)?.isInternal) !== false
  )
}

/**
 * Zähler der Verbleibsanfragen im Zuständigkeitsbereich des Betriebsrats, zu vergleichen mit dem Orientierungswert
 * `STAFF_REDUCTION_THRESHOLD` für Personalabbau als Betriebsänderung (§ 111 BetrVG). Personen im Mitarbeiter-Pool
 * zählen mit.
 */
export function countStaffReduction(findings: readonly DiffFinding[], oldTree: OrgTree): number {
  const oldById = new Map(flattenTree(oldTree).map((node) => [node.id, node]))
  return findings.filter((finding) => finding.brRelevant && isStaffReduction(finding, oldById)).length
}

/** Überschrift des Prüfhinweises zur Weiterbeschäftigung (Mitarbeiter-Pool und Vakanzen zugleich). */
export const CONTINUED_EMPLOYMENT_TITLE = HEARING_TEXTS.de.continued.title

/** Die Überschrift in der Sprache der Oberfläche; die Beschlussvorlage nutzt `CONTINUED_EMPLOYMENT_TITLE` (deutsch). */
export function continuedEmploymentTitle(locale: Locale = 'de'): string {
  return HEARING_TEXTS[locale].continued.title
}

export interface ContinuedEmployment {
  /** Eigenpersonal im Zuständigkeitsbereich, das ohne Planstelle im Mitarbeiter-Pool liegt */
  poolPersons: number
  /** Unbesetzte interne Stellen im SOLL, auch außerhalb des Zuständigkeitsbereichs, ohne Stellen leitender Angestellter */
  vacancies: number
  /** Interne Stellen im SOLL, die besetzt sind, aber freie Kapazität haben (Teilvakanz); nur gesetzt, wenn es welche gibt */
  partialVacancies?: number
  /** Überschrift des Hinweises, siehe CONTINUED_EMPLOYMENT_TITLE */
  title: string
  /** Aussage des Hinweises: die Zahlen */
  detail: string
  /** Vollständiger Hinweis: Überschrift, Doppelpunkt und Aussage */
  text: string
}

/**
 * Prüfhinweis zur Weiterbeschäftigung: Liegen Personen ohne Planstelle im Mitarbeiter-Pool, während im SOLL interne
 * Stellen unbesetzt sind, spricht das dafür, die Weiterbeschäftigung auf einer freien Stelle zu prüfen (Widerspruch
 * gegen eine Kündigung, § 102 Abs. 3 Nr. 3 BetrVG; Kündigung als letztes Mittel, § 1 Abs. 2 KSchG). Eine freie Stelle
 * kommt auch außerhalb des Zuständigkeitsbereichs in Betracht, deshalb zählen alle internen Vakanzen; ebenso ein freier
 * Stellenanteil auf einer teilweise besetzten Stelle (Teilvakanz). Externe zählen auf keiner Seite, leitende Angestellte
 * (§ 5 Abs. 3 BetrVG) weder bei den Personen im Pool noch mit ihren Stellen (Beförderungsstellen sind keine vergleichbaren
 * freien Arbeitsplätze). `null`, wenn eine der beiden Seiten leer ist.
 * @param findings Befunde des Vergleichs, der mit dem Pool durchgeführt wurde
 * @param newTree SOLL-Zustand
 * @param locale Sprache von Überschrift und Aussage (die Beschlussvorlage nimmt Deutsch)
 */
export function checkContinuedEmployment(
  findings: readonly DiffFinding[],
  newTree: OrgTree,
  locale: Locale = 'de',
): ContinuedEmployment | null {
  const poolPersons = findings.filter(
    (finding) =>
      finding.kind === 'VERBLEIB_POOL' &&
      finding.brRelevant &&
      finding.isInternal &&
      finding.transfer !== true &&
      finding.executive !== true,
  ).length
  const nodes = flattenTree(newTree)
  // Stellen leitender Angestellter sind keine vergleichbaren freien Arbeitsplätze (Beförderungsstellen).
  const candidates = nodes.filter((node) => node.isInternal && node.isExecutive !== true)
  const vacancies = candidates.filter((node) => isVacant(node)).length
  const partialVacancies = candidates.filter((node) => occupancyOf(node).partiallyVacant).length
  if (poolPersons === 0 || vacancies + partialVacancies === 0) return null

  const texts = HEARING_TEXTS[locale].continued
  const open = [
    vacancies > 0 ? texts.vacancies(vacancies) : '',
    partialVacancies > 0 ? texts.partVacancies(partialVacancies) : '',
  ]
    .filter(Boolean)
    .join(texts.join)
  const detail = texts.detail(poolPersons, open)
  return {
    poolPersons,
    vacancies,
    ...(partialVacancies > 0 ? { partialVacancies } : {}),
    title: texts.title,
    detail,
    text: texts.text(texts.title, detail),
  }
}
