import type {
  BrDecision,
  DiffFinding,
  DiffResult,
  EmployeeNode,
  GovernanceFinding,
  MeetingMeta,
  OrgTree,
  PoolFinding,
  TomCapability,
  TomSummary,
} from '../types.ts'
import { TEXTS as FINDING_TEXTS } from '../i18n/areas/findings.ts'
import type { Locale } from '../i18n/locale.ts'
import {
  BR_LOCATIONS,
  CONSENT_KINDS,
  CONTINUED_EMPLOYMENT_TITLE,
  MAX_DIRECT_REPORTS,
  SECTION_99_REASONS,
  STAFF_REDUCTION_THRESHOLD,
  checkContinuedEmployment,
  countStaffReduction,
  displayName,
  groupFindingsByNode,
  isConsentFinding,
  isStaffReduction,
  isVacant,
  type ContinuedEmployment,
} from './betrvg.ts'
import {
  COCKPIT_TITLES,
  buildCockpitSection,
  type CockpitDocumentData,
  type CockpitRole,
  type CockpitSection,
} from './cockpitDocument.ts'
import {
  DECISION_OUTCOMES,
  NO_DECISIONS,
  decisionKey,
  listNumbers,
  normalizeDecision,
  type DecidedStatus,
  type DecisionMap,
} from './decisions.ts'
import {
  describeFinding,
  findingPerson,
  formatLocation,
  managerLabel,
  nodeLabel,
  poolFindingLabel,
  type FindingText,
  type NodeIndex,
} from './findingText.ts'
import {
  OBS_CONFLICT_LABEL,
  OBS_NOTICE_TEXT,
  OBS_NOTICE_TITLE,
  analyzeObsConflicts,
  type ObsConflict,
} from './governance.ts'
import { checkGovernance, countSeverities } from './governanceCheck.ts'
import { formatFte, formatPercent } from './fte.ts'
import { hearingHeaderLines } from './hearing.ts'
import { occupancyOf, occupantName } from './occupancy.ts'
import { ACQUIRER_POOL_TITLE, POOL_TITLE } from './pool.ts'
import { capabilityDifference, capabilityHeads, summarizeTom, tomAlert, type CapabilityHeads } from './tom.ts'
import { tsaFteOf } from './tsa.ts'
import { effectiveDepartments, flattenTree, indexTree } from './tree.ts'

export interface DocumentOptions {
  meta?: Partial<MeetingMeta>
  /** Erstellungsdatum als ISO-Datum (JJJJ-MM-TT); Standard: heute */
  createdAt?: string
  /** Funktionsblöcke des TOM: Mit mindestens einem erscheint der Abschnitt „TOM- und FTE-Bilanz“ und steht im Frontmatter */
  tom?: readonly TomCapability[]
  /**
   * Beschlüsse des Betriebsrats zu den § 99-Maßnahmen: Gefasste Beschlüsse füllen Tabelle und Einzelfälle des Abschnitts 2
   * vor und stehen im Frontmatter (`beschluesse`). Beschlüsse zu Maßnahmen, die es im Stand nicht gibt, bleiben unbeachtet.
   */
  decisions?: DecisionMap
  /**
   * Auswertungen des Restrukturierungs-Cockpits (siehe `assembleCockpitData` in cockpitDocument.ts): Gibt es etwas zu berichten
   * (TSA, Mindestbedarf, Szenarien, Perimeter, Stichtag, Käufer-Niederlassung), erscheint der Abschnitt „Bilanzen &
   * TSA-Restrukturierung“ bzw. – für die Käufer-Niederlassung – „Übergangsmandat und Aufbau“ hinter dem TOM-Abschnitt. Ohne
   * die Angabe oder ohne Anlass bleibt die Vorlage unverändert. Der Abschnitt steht nur in der Vorlage, nicht im Frontmatter.
   */
  cockpit?: CockpitDocumentData
}

export interface DocumentEntry {
  finding: DiffFinding
  /** Stelle im SOLL, bei entfallenen Stellen im IST */
  node: EmployeeNode
  text: FindingText
}

export interface LabeledValue {
  label: string
  value: string
}

/** Stelle in Tabellen: die ID wird hervorgehoben, dahinter stehen Person und Bezeichnung. */
export interface PositionRef {
  id: string
  description: string
}

/**
 * Beschluss des Betriebsrats zu einer Maßnahme in der Darstellung der Vorlage: Die Felder ersetzen die leeren
 * Schreiblinien des Einzelfalls. Ohne Beschluss bleiben sie wie bisher leer.
 */
export interface ConsentDecision {
  status: DecidedStatus
  /** Zeile „Beschluss“, z. B. „Zustimmung verweigert“; bei Zustimmung und Vertagung mit der Anmerkung */
  outcome: string
  /** Bezeichnung des Feldes „Verweigerungsgrund“; bei Verweigerung mit den gewählten Nummern */
  refusalLabel: string
  /** Inhalt des Feldes „Verweigerungsgrund“: Wortlaut der Gründe und Begründung; sonst leer */
  refusal: string
  /** Inhalt des Feldes „Frist bis“ (TT.MM.JJJJ); leer ohne Datum */
  deadline: string
}

/** Eine zustimmungspflichtige Einzelmaßnahme (§ 99 BetrVG). */
export interface ConsentCase {
  number: number
  /** Schlüssel der Maßnahme für den Beschluss, siehe `decisionKey` */
  key: string
  position: PositionRef
  /** Stelle für die Überschrift des Einzelfalls, z. B. „P003 Carla Test (Sachbearbeiterin)“ */
  label: string
  /** Standort-Kürzel für die Tabelle, bei Standortwechsel „ALT → NEU“ */
  location: string
  /** Standort im Klartext samt Aussage zur BR-Zuständigkeit */
  jurisdiction: string
  measure: string
  before: string
  after: string
  reason: string
  assessment: string
  /** Beschluss des Betriebsrats; fehlt, solange die Maßnahme offen ist */
  decision?: ConsentDecision
}

export interface VacancyRow {
  number: number
  position: PositionRef
  location: string
  department: string
  manager: string
  grade: string
  reason: string
}

export interface SpanRow {
  position: PositionRef
  location: string
  previous: string
  current: string
}

export interface Hint {
  label: string
  location: string
  measure: string
  before: string
  after: string
  assessment: string
  /** Verbleibsanfrage an den Arbeitgeber: Die Vorlage bietet ein Ankreuzfeld, ob sie gestellt wurde. */
  inquiry?: boolean
  /** Person in Pool 1 mit Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB) */
  objection?: boolean
}

/** Eine Zeile der TOM- und FTE-Bilanz: FTE in deutscher Schreibweise („6,0“). */
export interface TomRow {
  /** Funktionsblock, mit Abteilung und Standort in Klammern */
  name: string
  istFte: string
  keepFte: string
  /** Für das TSA gebundene Kapazität; nur gesetzt (in allen Zeilen), wenn das TOM TSA-Kapazität enthält */
  tsaFte?: string
  transferFte: string
  cutFte: string
  newFte: string
  rationale: string
}

/** Abschnitt „TOM- und FTE-Bilanz“ der Beschlussvorlage. */
export interface TomSection {
  capabilities: readonly TomCapability[]
  rows: TomRow[]
  /** Summenzeile */
  total: TomRow
  summary: TomSummary
  /** Köpfe im IST, wenn sie für alle Funktionsblöcke mit IST-Volumen bekannt sind (siehe `capabilityHeads`) */
  istHeads?: number
  /** Hinweis zu Betriebsänderung und Sozialplan bei Abbau oder Übergang; `null` ohne Anlass */
  alert: { title: string; detail: string } | null
  /** Funktionsblöcke, deren Verbleib, Übergang und Abbau nicht dem IST-Volumen entsprechen */
  unbalanced: string[]
}

/**
 * Inhalt der Beschlussvorlage, unabhängig vom Ausgabeformat. Markdown- und Word-Export
 * stellen dieselben Angaben dar und unterscheiden sich nur in der Gestaltung.
 */
export interface MeetingDocument {
  meta: MeetingMeta
  createdAt: string
  oldTree: OrgTree
  newTree: OrgTree
  diff: DiffResult
  oldById: NodeIndex
  newById: NodeIndex
  /** Alle Prüfpunkte, auch außerhalb der BR-Zuständigkeit */
  entries: DocumentEntry[]
  /** Titel der Reorganisation bzw. Platzhalter, wenn keiner angegeben ist */
  subject: string
  header: LabeledValue[]
  summary: LabeledValue[]
  consent: ConsentCase[]
  /** Beschlüsse des Betriebsrats, wie übergeben (auch zu Maßnahmen, die der Stand nicht kennt); leer, wenn keine vorliegen */
  decisions: DecisionMap
  vacancies: VacancyRow[]
  spans: SpanRow[]
  hints: Hint[]
  /**
   * Maßnahmen, die leitende Angestellte (§ 5 Abs. 3 BetrVG) betreffen, im Zuständigkeitsbereich des Betriebsrats: keine
   * Zustimmung nach § 99 BetrVG und keine Verbleibsanfrage, sondern Mitteilung nach § 105 BetrVG. Steht in Abschnitt 5.
   */
  executive: Hint[]
  outside: Hint[]
  /**
   * Pool 1 (ohne Stelle, Verbleib ungeklärt beim Alt-Arbeitgeber) im Zuständigkeitsbereich des Betriebsrats, auch mit
   * Widerspruch nach § 613a Abs. 6 BGB. Jede Person ist eine offene Verbleibsanfrage (`inquiry`) und steht in Abschnitt 5.
   */
  pool: Hint[]
  /**
   * Pool 2 (vorgesehener Übergang nach § 613a BGB) im Zuständigkeitsbereich des Betriebsrats: Dokumentation für den
   * Interessenausgleich; kein Personalabbau und keine Verbleibsanfrage. Steht in Abschnitt 5.
   */
  transferPool: Hint[]
  /**
   * Überschrift und Einleitung des Abschnitts zu `transferPool`: in der Vorlage der Käufer-Niederlassung
   * (`options.cockpit.role === 'buyer'`) „Übergang ohne Stelle (§ 613a BGB) – Zuordnung offen“, denn dort gibt es keinen Pool 1,
   * und den Stand des Übergangs führt die Bank SE; sonst „Pool 2: Vorgesehene Übergänge …“ wie bisher.
   */
  transferPoolHeading: { title: string; intro: string }
  /** Prüfhinweis zur Weiterbeschäftigung, wenn Personen im Pool und unbesetzte Stellen im SOLL zugleich bestehen */
  continuedEmployment: ContinuedEmployment | null
  /** Befunde der Prüfung gegen die bankinterne Kompetenzordnung im Zuständigkeitsbereich des Betriebsrats; nicht blockierend */
  governance: GovernanceFinding[]
  /**
   * Zusatz zur Einleitung des Abschnitts 6 in der Vorlage der Käufer-Niederlassung (`options.cockpit.role === 'buyer'`): Die
   * Kompetenzordnung der Bank SE gilt für sie nicht ohne Weiteres. `null` sonst, auch in der Vorlage der Bank SE und ohne
   * Cockpit-Daten; die Einleitung bleibt dann wie bisher (siehe `governanceIntroText`).
   */
  governanceNote: string | null
  /** TOM- und FTE-Bilanz; `null` ohne Funktionsblöcke. Dann entfällt der Abschnitt, und die Nummerierung bleibt wie bisher. */
  tom: TomSection | null
  /**
   * Abschnitt des Restrukturierungs-Cockpits („Bilanzen & TSA-Restrukturierung“ bzw. „Übergangsmandat und Aufbau“); `null`
   * ohne `options.cockpit` oder ohne Anlass. Dann entfällt der Abschnitt, und die Nummerierung bleibt wie bisher.
   */
  cockpit: CockpitSection | null
  /** Überschriften der Abschnitte; mit TOM- und Cockpit-Abschnitt rücken Organigramm und Notizen auf 9 und 10 */
  titles: SectionTitleSet
  /**
   * Konflikte mit der Konzern-Regelungsabrede (Bank SE / Service-Gesellschaft OBS, Saarbrücken). Sie gelten unabhängig
   * von der BR-Zuständigkeit der betroffenen Stelle und stehen in einem eigenen Warnkasten statt unter den Hinweisen.
   */
  obsConflicts: ObsConflict[]
  /** SOLL-Baum als Textgrafik, eine Zeile je Stelle */
  tree: string[]
  /** Im SOLL entfallene Stellen in derselben Schreibweise */
  removed: string[]
}

export const EMPTY_META: MeetingMeta = { title: '', division: '', meetingDate: '', agendaItem: '' }

export const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

export const DOCUMENT_TITLE = 'BR-Beschlussvorlage'

/** Schreiblinien im Notizenblock der Druck- und der Word-Fassung */
export const NOTE_LINES = 8

export const SECTION_TITLES = {
  summary: '1. Management Summary',
  consent: '2. Zustimmungspflichtige Einzelmaßnahmen (§ 99 BetrVG)',
  vacancies: '3. Interne Stellenausschreibung (§ 93 BetrVG)',
  spans: `4. Kritische Führungsspannen (mehr als ${MAX_DIRECT_REPORTS} direkte Mitarbeitende)`,
  hints: '5. Weitere Prüfhinweise',
  governance: '6. Prüfung interne Bank-Governance (bankinterne Kompetenzordnung)',
  tree: '7. Organisationsstruktur (SOLL-Zustand)',
  notes: '8. Notizen aus der BR-Sitzung',
} as const

/** Überschriften aller Abschnitte einer Vorlage, siehe `sectionTitles`. */
export interface SectionTitleSet {
  summary: string
  consent: string
  vacancies: string
  spans: string
  hints: string
  governance: string
  /** Nur mit TOM-Abschnitt in der Vorlage */
  tom: string
  /** Nur mit Cockpit-Abschnitt in der Vorlage; für die Käufer-Niederlassung mit deren Überschrift */
  cockpit: string
  tree: string
  notes: string
}

/** Überschrift des TOM-Abschnitts; er steht hinter der Prüfung gegen die Kompetenzordnung. */
export const TOM_SECTION_TITLE = '7. TOM- und FTE-Bilanz (Makro-Übersicht §§ 111, 112 BetrVG / § 613a BGB)'

/** Setzt eine neue Abschnittsnummer vor die Überschrift („7. Organisationsstruktur“ → „9. Organisationsstruktur“). */
function renumber(title: string, number: number): string {
  return title.replace(/^\d+\./, `${number}.`)
}

/**
 * Überschriften der Abschnitte. Ohne TOM und Cockpit bleiben Nummerierung und Wortlaut wie in `SECTION_TITLES`; mit TOM steht
 * der Abschnitt „TOM- und FTE-Bilanz“ an Stelle 7, der Cockpit-Abschnitt (Auswertungen zu Bilanzen, TSA und Übergangsmandat)
 * folgt ihm an Stelle 7 (ohne TOM) bzw. 8 (mit TOM), und Organigramm und Notizen rücken je Abschnitt um eins nach hinten
 * (8 und 9, mit beiden 9 und 10). Die Verweise auf die Abschnitte 5 und 6 bleiben gültig.
 * @param withCockpit `true` bzw. `'bank'`: Abschnitt der Bank SE; `'buyer'`: Abschnitt der Käufer-Niederlassung (andere Überschrift)
 */
export function sectionTitles(withTom: boolean, withCockpit: boolean | CockpitRole = false): SectionTitleSet {
  const role: CockpitRole = withCockpit === 'buyer' ? 'buyer' : 'bank'
  const shift = (withTom ? 1 : 0) + (withCockpit === false ? 0 : 1)
  return {
    ...SECTION_TITLES,
    tom: TOM_SECTION_TITLE,
    cockpit: `${withTom ? 8 : 7}. ${COCKPIT_TITLES[role]}`,
    tree: shift === 0 ? SECTION_TITLES.tree : renumber(SECTION_TITLES.tree, 7 + shift),
    notes: shift === 0 ? SECTION_TITLES.notes : renumber(SECTION_TITLES.notes, 8 + shift),
  }
}

export const TOM_COLUMNS = [
  'Funktionsblock',
  'IST-FTE',
  'Verbleib Bank SE',
  'Übergang § 613a',
  'Netto-Abbau',
  'Aufbau',
  'Begründung',
] as const

/** Spalte der für das TSA gebundenen Kapazität; sie steht nur in der Tabelle, wenn das TOM TSA-Kapazität enthält (wie auf den Folien). */
export const TOM_TSA_COLUMN = 'TSA-FTE'

/** Das TOM enthält für das TSA gebundene Kapazität: Dann kommen Spalte und Aussagen zum TSA in den Abschnitt „TOM- und FTE-Bilanz“. */
export function hasTomTsa(tom: Pick<TomSection, 'summary'>): boolean {
  return (tom.summary.tsaFte ?? 0) > 0
}

/** Spaltenköpfe der TOM-Tabelle: `TOM_COLUMNS`, mit TSA-Kapazität hinter „Verbleib Bank SE“ um „TSA-FTE“ ergänzt. */
export function tomColumns(tom: Pick<TomSection, 'summary'>): readonly string[] {
  if (!hasTomTsa(tom)) return TOM_COLUMNS
  return [...TOM_COLUMNS.slice(0, 3), TOM_TSA_COLUMN, ...TOM_COLUMNS.slice(3)]
}

export const CONSENT_COLUMNS = [
  'Nr.',
  'Stelle / Person',
  'Standort',
  'Maßnahme',
  'Bisher',
  'Neu',
  'Zustimmung',
  'Verweigerung',
  'Vertagt',
] as const

export const VACANCY_COLUMNS = [
  'Nr.',
  'Stelle',
  'Standort',
  'Abteilung',
  'Führungskraft',
  'Grade',
  'Anlass',
  'Intern ausgeschrieben?',
  'Ausschreibung verlangen',
] as const

export const SPAN_COLUMNS = [
  'Führungskraft',
  'Standort',
  'Direkte Mitarbeitende IST',
  'Direkte Mitarbeitende SOLL',
] as const

export const CASE_FIELDS = {
  measure: 'Maßnahme',
  location: 'Standort',
  before: 'Bisher',
  after: 'Neu',
  preliminary: 'Automatische Vorprüfung',
  outcome: 'Beschluss des Betriebsrats',
  refusal: 'Verweigerungsgrund (§ 99 Abs. 2 Nr. ___ BetrVG)',
  deadline: 'Fristverlängerung / nachgeforderte Unterlagen – Frist bis',
  vote: 'Abstimmung',
  voteBlank: 'Ja ___ · Nein ___ · Enthaltung ___',
} as const

/** Überschrift der Mitteilungen nach § 105 BetrVG in Abschnitt 5; benennt auch die Zeile der Management Summary. */
export const EXECUTIVE_TITLE = 'Leitende Angestellte – Mitteilung nach § 105 BetrVG'

export const DOCUMENT_TEXT = {
  summaryIntro: 'Automatisch ermittelt aus dem Vergleich der IST- mit der SOLL-Organisation.',
  consentEmpty: 'Im Zuständigkeitsbereich des Betriebsrats wurden keine zustimmungspflichtigen Maßnahmen erkannt.',
  consentSeparate: 'Jede Zeile ist eine eigene personelle Einzelmaßnahme',
  consentDeadline:
    'Eine Zustimmungsverweigerung muss dem Arbeitgeber innerhalb einer Woche nach Unterrichtung schriftlich und ' +
    'unter Angabe von Gründen mitgeteilt werden, sonst gilt die Zustimmung als erteilt (§ 99 Abs. 3 BetrVG).',
  // Abschnitt 3 führt nur Vakanzen, die die Planung schafft oder ändert: Neu besetzte Stellen stehen bei den
  // Einzelmaßnahmen, unveränderte Vakanzen zählen nur beim Hinweis zur Weiterbeschäftigung.
  vacanciesEmpty:
    'Im Zuständigkeitsbereich des Betriebsrats wurden keine neuen oder geänderten Vakanzen erkannt; Vakanzen, die ' +
    'unverändert aus dem IST fortbestehen, zählen hier nicht. Stellen, die mit der Planung neu besetzt werden (auch neu ' +
    'geschaffene), stehen bei den zustimmungspflichtigen Einzelmaßnahmen (§ 99 BetrVG); dort ist mitzuprüfen, ob sie ' +
    'intern ausgeschrieben wurden.',
  vacanciesIntro:
    'Der Betriebsrat kann verlangen, dass zu besetzende Arbeitsplätze vor ihrer Besetzung innerhalb des Betriebs ' +
    'ausgeschrieben werden (§ 93 BetrVG). Unterbleibt eine erforderliche Ausschreibung, kann er die Zustimmung zur ' +
    'Besetzung verweigern (§ 99 Abs. 2 Nr. 5 BetrVG).',
  spansEmpty: `Keine Führungskraft im Zuständigkeitsbereich hat im SOLL mehr als ${MAX_DIRECT_REPORTS} direkte Mitarbeitende.`,
  spansNote:
    'Auswirkungen auf Führung und Arbeitsbelastung mit dem Arbeitgeber erörtern ' +
    '(Unterrichtungs- und Beratungsrechte, §§ 90, 92 BetrVG).',
  hintsEmpty: 'Keine weiteren Prüfhinweise im Zuständigkeitsbereich des Betriebsrats.',
  inquiryCheck: 'Verbleibsanfrage gestellt',
  executiveTitle: EXECUTIVE_TITLE,
  executiveIntro:
    'Personelle Maßnahmen, die leitende Angestellte (§ 5 Abs. 3 BetrVG) betreffen, bedürfen nicht der Zustimmung nach ' +
    '§ 99 BetrVG und sind keine Verbleibsanfragen; der Arbeitgeber muss sie dem Betriebsrat rechtzeitig mitteilen (§ 105 ' +
    'BetrVG). Aufgeführt sind Maßnahmen auf Stellen, die im Datenstand als Stellen leitender Angestellter gekennzeichnet ' +
    'sind. Ob der Status vorliegt, richtet sich nach Arbeitsvertrag und tatsächlicher Stellung (§ 5 Abs. 3 Satz 2 BetrVG); ' +
    'liegt er nicht vor, gilt § 99 BetrVG.',
  // Beginnt mit dem Titel des Mitarbeiter-Pools, der auch die Zeile der Management Summary benennt.
  poolTitle: `${POOL_TITLE} – Pool 1: offene Verbleibsanfragen (Alt-AG)`,
  poolIntro:
    'Personen, die im SOLL keine Planstelle mehr haben und deren Verbleib ungeklärt ist. Jede ist eine offene ' +
    'Verbleibsanfrage: Der Arbeitgeber soll mitteilen, wo sie künftig beschäftigt wird. Sie zählen beim Personalabbau mit ' +
    '(Orientierungswert § 111 BetrVG); Externe zählen nicht.',
  poolObjectionNote:
    'Personen mit Widerspruch nach § 613a Abs. 6 BGB bleiben beim bisherigen Arbeitgeber. Ohne Planstelle zählen sie wie ' +
    'alle Personen in Pool 1 bei den Verbleibsanfragen (§ 111 BetrVG) und bei der Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG).',
  transferPoolTitle: 'Pool 2: Vorgesehene Übergänge nach § 613a BGB (neuer Arbeitgeber)',
  transferPoolIntro:
    'Personen, deren Arbeitsverhältnis nach dem Plan im Betriebsübergang (§ 613a BGB) auf den neuen Arbeitgeber ' +
    'übergeht – zur Dokumentation für den Interessenausgleich (§ 112 BetrVG). Ein Übergang ist kein Personalabbau und ' +
    'keine Verbleibsanfrage. Jede Person kann dem Übergang innerhalb eines Monats nach der Unterrichtung widersprechen ' +
    '(§ 613a Abs. 6 BGB); sie bleibt dann beim bisherigen Arbeitgeber und steht in Pool 1.',
  /** Pool der Käufer-Niederlassung im Aufbau (Vorlage 2) statt Pool 2, siehe `ACQUIRER_POOL_TITLE` in pool.ts */
  acquirerPoolTitle: ACQUIRER_POOL_TITLE,
  acquirerPoolIntro:
    'Personen, deren Arbeitsverhältnis nach dem Plan der Bank SE im Betriebsübergang (§ 613a BGB) auf die ' +
    'Käufer-Niederlassung übergeht und die dort noch keine Stelle haben. Jede Zuordnung zu einer Stelle ist vorläufig, ' +
    'solange ein Widerspruch noch möglich ist (§ 613a Abs. 6 BGB: ein Monat nach Zugang einer ordnungsgemäßen ' +
    'Unterrichtung). Den Stand des Übergangs und einen Widerspruch führt die Bank SE; wer widerspricht, bleibt dort beschäftigt.',
  continuedEmploymentTitle: CONTINUED_EMPLOYMENT_TITLE,
  governanceEmpty:
    'Im Zuständigkeitsbereich des Betriebsrats wurden keine Auffälligkeiten gegenüber der bankinternen Kompetenzordnung erkannt.',
  governanceIntro:
    'Vorprüfung für den Betriebsrat: automatischer Abgleich des SOLL-Zustands und der geplanten Änderungen mit der ' +
    'bankinternen Kompetenzordnung. Eine Warnung weist auf eine mögliche Abweichung von einer Regel hin, ein Hinweis auf ' +
    'eine Genehmigungs- oder Beteiligungspflicht; jeder Befund nennt seine Fundstelle. Die Befunde können dem Arbeitgeber ' +
    'als Hinweis auf mögliche bankinterne Verfahrensfehler dienen. Sie blockieren nichts, richten sich nach der ' +
    'Strukturrolle der Stellen (gepflegt oder aus der Stellenbezeichnung erkannt, sonst nach Näherungen: oberste Ebene = ' +
    'Bereichsleitung, Stufe aus dem Grade, Führungsstruktur aus unterstellten Stellen), erkennen AT-Stellen an ' +
    'Stellenbezeichnung und Grade und ersetzen keine Prüfung durch Human Resources bzw. Organisation.',
  /**
   * Zusatz zur Einleitung des Abschnitts 6 nur in der Vorlage der Käufer-Niederlassung: Die Kompetenzordnung der Bank SE gilt für
   * den Erwerber nicht ohne Weiteres (siehe `governanceIntroText`).
   */
  governanceBuyerNote:
    'Hinweis zur Käufer-Niederlassung: Die Prüfung beruht auf der bankinternen Kompetenzordnung der Bank SE und dient hier ' +
    'nur zur Orientierung; für die Käufer-Niederlassung gilt sie nur, soweit der Erwerber dieselben Regeln anwendet.',
  obsNoticeTitle: OBS_NOTICE_TITLE,
  obsNotice: OBS_NOTICE_TEXT,
  tomIntro:
    'Makro-Übersicht zur Personalplanung: Das Stellenvolumen der Funktionsblöcke (Target Operating Model) in FTE – im ' +
    'IST, davon im SOLL in der Bank SE verbleibend, im Betriebsübergang (§ 613a BGB) an die Käufer-Gesellschaft ' +
    'übergehend und netto wegfallend, dazu ein geplanter Aufbau. Grundlage für die Prüfung einer Betriebsänderung sowie ' +
    'für Interessenausgleich und Sozialplan (§§ 111, 112 BetrVG).',
  /** Wie `tomIntro`, wenn das TOM TSA-Kapazität enthält */
  tomIntroTsa:
    'Makro-Übersicht zur Personalplanung: Das Stellenvolumen der Funktionsblöcke (Target Operating Model) in FTE – im ' +
    'IST, davon im SOLL in der Bank SE verbleibend, für das TSA (Übergangsdienstleistungsvertrag) befristet gebunden, im ' +
    'Betriebsübergang (§ 613a BGB) an die Käufer-Gesellschaft übergehend und netto wegfallend, dazu ein geplanter Aufbau. ' +
    'Grundlage für die Prüfung einer Betriebsänderung sowie für Interessenausgleich und Sozialplan (§§ 111, 112 BetrVG).',
  tomNote:
    'Welche Personen verbleiben, übergehen oder ausscheiden, ist damit nicht entschieden: Dafür gelten ' +
    'Auswahlrichtlinien (§ 95 BetrVG) und bei Kündigungen die Sozialauswahl (§ 1 Abs. 3 KSchG). Der Mitarbeiter-Pool im ' +
    'Organigramm zeigt, wessen Verbleib ungeklärt ist.',
  tomUnbalanced: 'Nicht vollständig zugeordnet (Verbleib, Übergang und Abbau entsprechen nicht dem IST-FTE)',
  /** Wie `tomUnbalanced`, wenn das TOM TSA-Kapazität enthält: Auch sie gehört zur Bilanz */
  tomUnbalancedTsa: 'Nicht vollständig zugeordnet (Verbleib, TSA-FTE, Übergang und Abbau entsprechen nicht dem IST-FTE)',
  tomTotal: 'Summe',
  outsideTitle: 'Änderungen außerhalb der BR-Zuständigkeit (nur zur Information)',
  removedTitle: 'Entfallene Stellen:',
  treeLegend:
    'Legende: [+] neu · [~] geändert · [-] entfällt · [INT]/[EXT] intern/extern · [LA] leitende Angestellte · [G…] Grade',
  notesHint: 'Hier Notizen und Abstimmungsergebnisse eintragen.',
  disclaimer:
    'Diese Vorlage ist eine automatische Vorprüfung auf Basis der erfassten Organisationsdaten und ersetzt keine ' +
    'rechtliche Würdigung des Einzelfalls. Leitende Angestellte (§ 5 Abs. 3 BetrVG) sind gesondert zu betrachten (§ 105 BetrVG).',
} as const

const PROCEDURE =
  'Mitbestimmung bei personellen Einzelmaßnahmen (§ 99 BetrVG), interne Stellenausschreibung (§ 93 BetrVG)'

/** Einleitung des Abschnitts „TOM- und FTE-Bilanz“; mit TSA-Kapazität im TOM nennt sie auch die befristet gebundene Kapazität. */
export function tomIntroText(tom: Pick<TomSection, 'summary'>): string {
  return hasTomTsa(tom) ? DOCUMENT_TEXT.tomIntroTsa : DOCUMENT_TEXT.tomIntro
}

/**
 * Einleitung des Abschnitts 6 (Prüfung interne Bank-Governance): der bisherige Text; in der Vorlage der Käufer-Niederlassung
 * (`governanceNote`) folgt ihm im selben Absatz der Hinweis, dass die Kompetenzordnung der Bank SE dort nur zur Orientierung dient.
 */
export function governanceIntroText(document: Pick<MeetingDocument, 'governanceNote'>): string {
  return document.governanceNote === null
    ? DOCUMENT_TEXT.governanceIntro
    : `${DOCUMENT_TEXT.governanceIntro} ${document.governanceNote}`
}

/** Überschrift der Liste nicht ausgeglichener Funktionsblöcke; mit TSA-Kapazität im TOM gehört „TSA-FTE“ zur Bilanz. */
export function tomUnbalancedText(tom: Pick<TomSection, 'summary'>): string {
  return hasTomTsa(tom) ? DOCUMENT_TEXT.tomUnbalancedTsa : DOCUMENT_TEXT.tomUnbalanced
}

/** Kopfzeile der Vorlage und Bezeichnung des Kennzeichens in den Sitzungsdaten. */
export const TRANSITION_MANDATE_LABEL = 'Übergangsmandat (§ 21a BetrVG, bis 6 Monate)'

export function todayIso(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** ISO-Datum als TT.MM.JJJJ; andere Eingaben bleiben unverändert. */
export function formatDate(isoDate: string): string {
  const match = ISO_DATE.exec(isoDate)
  return match ? `${match[3]}.${match[2]}.${match[1]}` : isoDate
}

/** Tagesordnungspunkt mit vorangestelltem „TOP“, sofern die Angabe nicht schon so beginnt; leer ohne Angabe. */
export function agendaLabel(meta: MeetingMeta): string {
  const item = meta.agendaItem.replace(/\s+/g, ' ').trim()
  return item === '' || /^top\b/i.test(item) ? item : `TOP ${item}`
}

/** Namensbestandteil für Dateien: Umlaute aufgelöst, übrige Sonderzeichen und Leerzeichen zu „-“. */
export function fileNameSlug(text: string): string {
  return text
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/Ä/g, 'Ae')
    .replace(/Ö/g, 'Oe')
    .replace(/Ü/g, 'Ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Dateiname für Exporte: BR-Vorlage_<Titel>_<Sitzungsdatum bzw. Erstellungsdatum>.<Endung> */
export function meetingFileName(meta: MeetingMeta, createdAt: string = todayIso(), extension = 'md'): string {
  const date = ISO_DATE.test(meta.meetingDate) ? meta.meetingDate : createdAt
  return `BR-Vorlage_${fileNameSlug(meta.title) || 'Reorganisation'}_${date}.${extension}`
}

function count(amount: number, singular: string, plural: string): string {
  return `${amount} ${amount === 1 ? singular : plural}`
}

function positionRef(node: EmployeeNode, person = ''): PositionRef {
  const title = node.title || 'ohne Bezeichnung'
  if (person !== '') return { id: node.id, description: `${person}, ${title}` }
  return { id: node.id, description: isVacant(node) ? `${title} (vakant)` : `${displayName(node)}, ${title}` }
}

function locationCell({ finding, node }: DocumentEntry): string {
  return finding.kind === 'VERSETZUNG_99' && finding.oldLocation !== finding.newLocation
    ? `${finding.oldLocation} → ${finding.newLocation}`
    : node.location
}

function jurisdictionText(node: EmployeeNode, oldById: NodeIndex): string {
  if (node.isBrRelevant) return `${formatLocation(node.location)} – BR-Zuständigkeit gegeben`
  const previous = oldById.get(node.id)
  return previous?.isBrRelevant
    ? `${formatLocation(node.location)} – BR-Zuständigkeit über den bisherigen Standort ${formatLocation(previous.location)}`
    : formatLocation(node.location)
}

/**
 * Name der Stelle mit der Person, wenn der Befund nur eine von mehreren Personen auf der Stelle betrifft (n:1). `locale` bestimmt
 * die Wörter des Namens („vakant“, „ohne Bezeichnung“); die Beschlussvorlage ruft die Funktion ohne Angabe auf und erhält Deutsch.
 */
function entryLabel({ finding, node }: DocumentEntry, locale: Locale = 'de'): string {
  const person = findingPerson(finding)
  return person === ''
    ? nodeLabel(node, locale)
    : `${node.id} ${person} (${node.title.trim() || FINDING_TEXTS[locale].labels.untitled})`
}

/**
 * Prüfpunkte und Pool-Befunde des Vergleichs mit ihrem Text; Prüfpunkte zu unbekannten Stellen entfallen. `locale` bestimmt die
 * Sprache der Texte der Prüfpunkte (Oberfläche); die Beschlussvorlage ruft die Funktion ohne Angabe auf und erhält Deutsch.
 */
function collectEntries(
  diff: DiffResult,
  oldById: NodeIndex,
  newById: NodeIndex,
  locale: Locale = 'de',
): { entries: DocumentEntry[]; poolFindings: PoolFinding[] } {
  const entries: DocumentEntry[] = []
  const poolFindings: PoolFinding[] = []
  for (const finding of diff.findings) {
    if (finding.kind === 'VERBLEIB_POOL') {
      poolFindings.push(finding)
      continue
    }
    const node = newById.get(finding.nodeId) ?? oldById.get(finding.nodeId)
    if (node) entries.push({ finding, node, text: describeFinding(finding, oldById, newById, locale) })
  }
  return { entries, poolFindings }
}

/**
 * Zustimmungspflichtige Maßnahme (§ 99 BetrVG) im Zuständigkeitsbereich des Betriebsrats: ein Fall in Abschnitt 2. Maßnahmen
 * für leitende Angestellte (§ 5 Abs. 3 BetrVG) gehören nicht dazu; sie stehen als Mitteilung nach § 105 BetrVG in Abschnitt 5.
 */
function isConsentEntry({ finding }: DocumentEntry): boolean {
  return finding.brRelevant && isConsentFinding(finding)
}

/** Wortlaut der Gründe einer Verweigerung samt Begründung, z. B. „Nr. 5: Unterbliebene … – Begründung: …“. */
function refusalText(decision: BrDecision): string {
  const reasons = (decision.reasonNos ?? []).map((no) => {
    const reason = SECTION_99_REASONS.find((item) => item.no === no)
    return reason ? `Nr. ${no}: ${reason.text}` : `Nr. ${no}`
  })
  const note = decision.note?.trim() ?? ''
  return [reasons.join('; '), note === '' ? '' : `Begründung: ${note}`].filter(Boolean).join(' – ')
}

/** Beschluss in der Darstellung der Vorlage; `undefined` bei einer offenen Maßnahme. */
function describeDecision(decision: BrDecision | undefined): ConsentDecision | undefined {
  const normalized = decision === undefined ? undefined : normalizeDecision(decision)
  if (normalized === undefined || normalized.status === 'open') return undefined
  const { status } = normalized
  const reasonNos = normalized.reasonNos ?? []
  const note = status === 'rejected' ? '' : (normalized.note?.trim() ?? '')
  return {
    status,
    outcome: note === '' ? DECISION_OUTCOMES[status] : `${DECISION_OUTCOMES[status]} – ${note}`,
    refusalLabel:
      reasonNos.length > 0 ? `Verweigerungsgrund (§ 99 Abs. 2 Nr. ${listNumbers(reasonNos)} BetrVG)` : CASE_FIELDS.refusal,
    refusal: status === 'rejected' ? refusalText(normalized) : '',
    deadline: status === 'postponed' && normalized.extensionUntil ? formatDate(normalized.extensionUntil) : '',
  }
}

function toConsentCase(
  entry: DocumentEntry,
  index: number,
  oldById: NodeIndex,
  decisions: DecisionMap | undefined,
): ConsentCase {
  const key = decisionKey(entry.finding, entry.node)
  const decision = describeDecision(decisions?.[key])
  return {
    number: index + 1,
    key,
    position: positionRef(entry.node, findingPerson(entry.finding)),
    label: entryLabel(entry),
    location: locationCell(entry),
    jurisdiction: jurisdictionText(entry.node, oldById),
    measure: entry.text.measure,
    before: entry.text.before,
    after: entry.text.after,
    reason: entry.text.reason,
    assessment: entry.text.assessment,
    ...(decision ? { decision } : {}),
  }
}

/**
 * Die zustimmungspflichtigen Einzelmaßnahmen (§ 99 BetrVG) im Zuständigkeitsbereich des Betriebsrats in der Reihenfolge
 * und Nummerierung des Abschnitts 2 der Beschlussvorlage (dieselbe Liste wie `MeetingDocument.consent`), mit dem
 * gefassten Beschluss aus `decisions`.
 *
 * `locale` bestimmt die Sprache der Texte, die die Oberfläche zeigt: Name der Stelle (`label`) und Texte des Prüfpunkts
 * (`measure`, `before`, `after`; `reason` und `assessment` stammen aus demselben Text). `position`, `location`, `jurisdiction` und
 * `decision` bleiben deutsch, der Schlüssel (`key`) hängt nicht von der Sprache ab. Die Beschlussvorlage baut ihre Liste
 * unabhängig davon und bleibt immer deutsch.
 */
export function listConsentCases(
  oldTree: OrgTree,
  newTree: OrgTree,
  diff: DiffResult,
  decisions?: DecisionMap,
  locale: Locale = 'de',
): ConsentCase[] {
  const oldById = indexTree(oldTree)
  const { entries } = collectEntries(diff, oldById, indexTree(newTree), locale)
  return entries.filter(isConsentEntry).map((entry, index) => {
    const item = toConsentCase(entry, index, oldById, decisions)
    // `toConsentCase` benennt die Stelle deutsch; die Texte des Prüfpunkts stehen schon in der Sprache.
    return locale === 'de' ? item : { ...item, label: entryLabel(entry, locale) }
  })
}

function toHint(entry: DocumentEntry, oldById: NodeIndex): Hint {
  const { finding, node, text } = entry
  return {
    label: entryLabel(entry),
    location: node.location,
    measure: text.measure,
    before: text.before,
    after: text.after,
    assessment: text.assessment,
    ...(isStaffReduction(finding, oldById) ? { inquiry: true } : {}),
  }
}

/** Person im Mitarbeiter-Pool als Prüfhinweis; sie gehört an keine Stelle des SOLL. Eigenpersonal ist eine Verbleibsanfrage. */
function poolToHint(finding: PoolFinding, oldById: NodeIndex, newById: NodeIndex): Hint {
  const text = describeFinding(finding, oldById, newById)
  return {
    label: poolFindingLabel(finding),
    location: finding.oldLocation,
    measure: text.measure,
    before: text.before,
    after: text.after,
    assessment: text.assessment,
    ...(isStaffReduction(finding, oldById) ? { inquiry: true } : {}),
    ...(finding.objected613a && finding.transfer !== true ? { objection: true } : {}),
  }
}

/** Zähler der Verbleibsanfragen im Verhältnis zum Orientierungswert für Personalabbau (§ 111 BetrVG). */
function staffReductionText(inquiries: number): string {
  if (inquiries === 0) return 'keine'
  const status =
    inquiries >= STAFF_REDUCTION_THRESHOLD
      ? 'Orientierungswert erreicht: Betriebsänderung prüfen (§§ 111 ff. BetrVG)'
      : 'Orientierungswert nicht erreicht'
  return `${count(inquiries, 'Verbleibsanfrage', 'Verbleibsanfragen')} von ${STAFF_REDUCTION_THRESHOLD} – ${status}`
}

/**
 * Mitarbeiter-Pool in der Management Summary (Pool 1 und Pool 2 zusammen), mit Verweis auf Abschnitt 5 und ggf. dem
 * Hinweis zur Weiterbeschäftigung.
 */
function poolText(
  persons: number,
  continued: ContinuedEmployment | null,
  transfers: number,
  objections: number,
): string {
  const parts = [
    transfers > 0 ? `${count(transfers, 'Person', 'Personen')} mit vorgesehenem Übergang nach § 613a BGB` : '',
    objections > 0 ? `${count(objections, 'Person', 'Personen')} mit Widerspruch nach § 613a Abs. 6 BGB` : '',
  ].filter(Boolean)
  const detail = parts.length > 0 ? ` (davon ${parts.join(', ')})` : ''
  const text = `${count(persons, 'Person', 'Personen')} ohne Planstelle, Verbleib ungeklärt${detail} – siehe Abschnitt 5`
  if (!continued) return text
  const open = [
    continued.vacancies > 0 ? count(continued.vacancies, 'unbesetzte Vakanz', 'unbesetzte Vakanzen') : '',
    continued.partialVacancies ? count(continued.partialVacancies, 'Teilvakanz', 'Teilvakanzen') : '',
  ]
    .filter(Boolean)
    .join(' und ')
  return `${text}; Weiterbeschäftigung prüfen: ${open} im SOLL`
}

/** Zähler der Befunde zur Kompetenzordnung mit Verweis auf den Abschnitt der Beschlussvorlage. */
function governanceText({ total, warnings }: { total: number; warnings: number }): string {
  if (total === 0) return 'keine'
  const warningPart = warnings > 0 ? ` (davon ${count(warnings, 'Warnung', 'Warnungen')})` : ''
  return `${count(total, 'Hinweis', 'Hinweise')}${warningPart} – siehe Abschnitt 6`
}

/** TOM- und FTE-Bilanz in der Management Summary, mit Verweis auf Abschnitt 7; mit TSA-Kapazität (wie auf den Folien) auch „TSA-FTE“. */
function tomText(summary: TomSummary, istHeads: number | undefined): string {
  const tsaFte = summary.tsaFte ?? 0
  const parts = [
    `Verbleib Bank SE ${formatFte(summary.keepFte)}`,
    ...(tsaFte > 0 ? [`${TOM_TSA_COLUMN} ${formatFte(tsaFte)}`] : []),
    `Übergang § 613a ${formatFte(summary.transferFte)}`,
    `Abbau ${formatFte(summary.cutFte)}`,
    ...(summary.newFte > 0 ? [`Aufbau ${formatFte(summary.newFte)}`] : []),
  ]
  const heads = istHeads === undefined || istHeads === summary.istFte ? '' : ` (${count(istHeads, 'Kopf', 'Köpfe')})`
  return `IST ${formatFte(summary.istFte)} FTE${heads} → ${parts.join(', ')} – siehe Abschnitt 7`
}

/**
 * IST-Volumen mit den Köpfen, wenn sie von den FTE abweichen (Teilzeit): „4,0 (5 Köpfe)“. Ohne Teilzeit steht nur die
 * Zahl, damit Vorlagen ohne Teilzeit unverändert bleiben.
 */
function istText(fte: number, heads: number | undefined): string {
  const text = formatFte(fte)
  return heads === undefined || heads === fte ? text : `${text} (${count(heads, 'Kopf', 'Köpfe')})`
}

/** Abschnitt „TOM- und FTE-Bilanz“; `null` ohne Funktionsblöcke. Mit `ist` werden die IST-Köpfe mitgerechnet. */
function buildTomSection(capabilities: readonly TomCapability[] | undefined, ist: OrgTree): TomSection | null {
  if (!capabilities || capabilities.length === 0) return null
  const heads = capabilityHeads(ist, capabilities)
  const summary = summarizeTom(capabilities, heads)
  const alert = tomAlert(summary)
  const headsOf = (capability: TomCapability): CapabilityHeads | undefined =>
    capability.sourceNodeIds.length === 0 ? undefined : heads.get(capability.id)
  // Die Köpfe eines von Hand angelegten Funktionsblocks mit IST-Volumen sind unbekannt: Dann gibt es keine Gesamtzahl.
  const istHeads = capabilities.every((capability) => capability.sourceNodeIds.length > 0 || capability.istFte === 0)
    ? summary.istHeads
    : undefined
  // Die TSA-Spalte gibt es nur, wenn das TOM TSA-Kapazität enthält; sonst bleiben Zeilen und Tabelle wie bisher.
  const tsaTotal = summary.tsaFte ?? 0
  return {
    capabilities,
    rows: capabilities.map((capability) => {
      const scope = [capability.department, capability.location].filter(Boolean).join(', ')
      return {
        name: scope === '' ? capability.name : `${capability.name} (${scope})`,
        istFte: istText(capability.istFte, headsOf(capability)?.istHeads),
        keepFte: formatFte(capability.sollKeepFte),
        ...(tsaTotal > 0 ? { tsaFte: formatFte(tsaFteOf(capability)) } : {}),
        transferFte: formatFte(capability.sollTransferFte),
        cutFte: formatFte(capability.sollCutFte),
        newFte: formatFte(capability.sollNewFte),
        rationale: capability.rationale.replace(/\s*\r?\n\s*/g, ' ').trim(),
      }
    }),
    total: {
      name: DOCUMENT_TEXT.tomTotal,
      istFte: istText(summary.istFte, istHeads),
      keepFte: formatFte(summary.keepFte),
      ...(tsaTotal > 0 ? { tsaFte: formatFte(tsaTotal) } : {}),
      transferFte: formatFte(summary.transferFte),
      cutFte: formatFte(summary.cutFte),
      newFte: formatFte(summary.newFte),
      rationale: '',
    },
    summary,
    ...(istHeads === undefined ? {} : { istHeads }),
    alert: alert ? { title: alert.title, detail: alert.detail } : null,
    unbalanced: capabilities.filter((capability) => capabilityDifference(capability) !== 0).map(({ name }) => name),
  }
}

function summarize(
  diff: DiffResult,
  consent: DocumentEntry[],
  amounts: {
    vacancies: number
    spans: number
    hints: number
    /** Mitteilungen nach § 105 BetrVG (leitende Angestellte) */
    executive: number
    outside: number
    inquiries: number
    pool: { persons: number; transfers: number; objections: number; continued: ContinuedEmployment | null }
    governance: { total: number; warnings: number }
    obs: number
    tom: TomSection | null
    /** Zeile des Cockpit-Abschnitts samt seiner Nummer; `null` ohne Abschnitt */
    cockpit: { summary: LabeledValue; section: number } | null
  },
): LabeledValue[] {
  const ofKind = (kind: DiffFinding['kind']) => consent.filter((entry) => entry.finding.kind === kind).length
  const breakdown = [
    [ofKind('VERSETZUNG_99'), 'Versetzung', 'Versetzungen'],
    [ofKind('HOEHERGRUPPIERUNG'), 'Höhergruppierung', 'Höhergruppierungen'],
    [ofKind('RUECKGRUPPIERUNG'), 'Rückgruppierung', 'Rückgruppierungen'],
    [ofKind('EINGRUPPIERUNG'), 'sonstige Ein-/Umgruppierung', 'sonstige Ein-/Umgruppierungen'],
    [ofKind('ZUGANG_99'), 'Einstellung/Zugang', 'Einstellungen/Zugänge'],
  ] as const
  const parts = breakdown.filter(([amount]) => amount > 0).map(([amount, one, many]) => count(amount, one, many))
  const amount = (value: number) => (value === 0 ? 'keine' : String(value))
  const { summary } = diff

  return [
    {
      label: 'Umfang',
      value: `${count(summary.positionsNew, 'Stelle', 'Stellen')} im SOLL (IST: ${summary.positionsOld})`,
    },
    {
      label: 'Zuständigkeitsbereich des Betriebsrats',
      value: `${count(summary.brRelevantNew, 'Stelle', 'Stellen')} an den Standorten ${BR_LOCATIONS.join(', ')}`,
    },
    {
      label: 'Zustimmungspflichtige Maßnahmen (§ 99 BetrVG)',
      value: consent.length === 0 ? 'keine' : `${count(consent.length, 'Fall', 'Fälle')} (${parts.join(', ')})`,
    },
    {
      label: 'Neue oder geänderte Vakanzen (Ausschreibung § 93 BetrVG prüfen)',
      value: amount(amounts.vacancies),
    },
    {
      label: `Kritische Führungsspannen (mehr als ${MAX_DIRECT_REPORTS} direkte Mitarbeitende)`,
      value: amount(amounts.spans),
    },
    { label: 'Weitere Prüfhinweise (Wegfall, geänderte Stellen, Fremdpersonal)', value: amount(amounts.hints) },
    // Nur mit leitenden Angestellten: Vorlagen ohne sie behalten ihre Zeilen.
    ...(amounts.executive > 0
      ? [{ label: EXECUTIVE_TITLE, value: `${count(amounts.executive, 'Maßnahme', 'Maßnahmen')} – siehe Abschnitt 5` }]
      : []),
    // Nur mit Personen im Pool: Wer den Pool nicht nutzt, sieht keine zusätzliche Zeile.
    ...(amounts.pool.persons > 0
      ? [
          {
            label: POOL_TITLE,
            value: poolText(
              amounts.pool.persons,
              amounts.pool.continued,
              amounts.pool.transfers,
              amounts.pool.objections,
            ),
          },
        ]
      : []),
    {
      label: 'Personalabbau: Verbleibsanfragen (Orientierungswert § 111 BetrVG)',
      value: staffReductionText(amounts.inquiries),
    },
    // Nur mit TOM: Wer kein TOM pflegt, sieht keine zusätzliche Zeile.
    ...(amounts.tom
      ? [{ label: 'TOM- und FTE-Bilanz (Makro-Übersicht)', value: tomText(amounts.tom.summary, amounts.tom.istHeads) }]
      : []),
    // Ebenso der Cockpit-Abschnitt: Ohne ihn bleibt die Management Summary wie bisher.
    ...(amounts.cockpit
      ? [
          {
            label: amounts.cockpit.summary.label,
            value: `${amounts.cockpit.summary.value} – siehe Abschnitt ${amounts.cockpit.section}`,
          },
        ]
      : []),
    {
      label: 'Prüfung interne Bank-Governance (Kompetenzordnung, nicht blockierend)',
      value: governanceText(amounts.governance),
    },
    {
      label: OBS_CONFLICT_LABEL,
      value: amounts.obs === 0 ? 'keine' : `${amounts.obs} – siehe Sonderprüfhinweis`,
    },
    {
      label: 'Änderungen außerhalb der BR-Zuständigkeit (nur zur Information)',
      value: amount(amounts.outside),
    },
  ]
}

function treeHints(findings: readonly DiffFinding[]): string[] {
  const hints: string[] = []
  for (const finding of findings) {
    // Leitende Angestellte (§ 5 Abs. 3 BetrVG): Statt der Zustimmung nach § 99 gilt die Mitteilung nach § 105 BetrVG.
    if (finding.executive && CONSENT_KINDS.includes(finding.kind)) hints.push('MITTEILUNG § 105')
    switch (finding.kind) {
      case 'VERSETZUNG_99':
        if (finding.reasons.includes('STELLEN_WECHSEL')) hints.push(`STELLENWECHSEL VON ${finding.fromNodeId ?? '?'}`)
        if (finding.reasons.includes('PERSONALUNION')) hints.push(`PERSONALUNION MIT ${finding.concurrentNodeId ?? '?'}`)
        if (finding.reasons.includes('MANAGER_WECHSEL')) hints.push('NEUE FÜHRUNGSKRAFT')
        if (finding.leaderChanged) hints.push('NEUE FÜHRUNGSPERSON')
        if (finding.reasons.includes('ABTEILUNGS_WECHSEL')) hints.push('NEUE ABTEILUNG')
        if (finding.reasons.includes('STANDORT_WECHSEL')) hints.push('NEUER STANDORT')
        break
      case 'HOEHERGRUPPIERUNG':
        hints.push(`HÖHERGRUPPIERUNG G${finding.oldGrade}→G${finding.newGrade}`)
        break
      case 'RUECKGRUPPIERUNG':
        hints.push(`RÜCKGRUPPIERUNG G${finding.oldGrade}→G${finding.newGrade}`)
        break
      case 'EINGRUPPIERUNG':
        hints.push(finding.oldGrade === null && finding.newGrade === null ? 'EIN-/UMGRUPPIERUNG OFFEN' : 'EINGRUPPIERUNG GEÄNDERT')
        break
      case 'NEUE_STELLE_93':
        hints.push('AUSSCHREIBUNG § 93 PRÜFEN')
        break
      case 'ZUGANG_99':
        if (!finding.executive) hints.push('ZUGANG § 99')
        break
      case 'WEGFALL':
        hints.push(finding.remainsOnNodeId ? `PERSONALUNION ENDET, BLEIBT AUF ${finding.remainsOnNodeId}` : 'BISHERIGE BESETZUNG ENTFÄLLT')
        break
      case 'FREMDPERSONAL_92':
        hints.push('FREMDPERSONAL § 92')
        break
      case 'STELLENAENDERUNG': {
        const otherChange =
          finding.oldTitle !== finding.newTitle ||
          finding.oldIsInternal !== finding.newIsInternal ||
          finding.oldFte !== undefined
        if (otherChange) hints.push('STELLE GEÄNDERT')
        if (finding.leaderChanged) hints.push('NEUE FÜHRUNGSPERSON')
        break
      }
      case 'FUEHRUNGSSPANNE':
        hints.push(`FÜHRUNGSSPANNE ${finding.directReports}`)
        break
      case 'VERBLEIB_POOL':
        // Personen im Pool gehören an keine Stelle des Organigramms.
        break
    }
  }
  // Bei Stellen mit mehreren Personen (n:1) nennt jede Person denselben Hinweis; im Organigramm genügt er einmal.
  return [...new Set(hints)]
}

/**
 * Besetzung einer Stelle im Organigramm: der Name, bei mehreren Personen (n:1) oder freiem Stellenanteil mit den
 * Anteilen, z. B. „Laura Hoffmann 60 % / Jonas Richter 40 %“ bzw. „Laura Hoffmann 60 % · TEILVAKANZ 40 %“.
 */
function occupationText(node: EmployeeNode): string {
  const { occupants, partiallyVacant, remainingFte } = occupancyOf(node)
  if (occupants.length === 0) return 'VAKANT'
  if (occupants.length === 1 && !partiallyVacant) return displayName(node)
  const names = occupants.map((person) => `${occupantName(person)} ${formatPercent(person.fte)}`).join(' / ')
  return partiallyVacant ? `${names} · TEILVAKANZ ${formatPercent(remainingFte)}` : names
}

function treeLine(node: EmployeeNode, marker: string, hints: string[]): string {
  const executive = node.isExecutive ? '[LA]' : ''
  const tags = `[${node.location}][${node.isInternal ? 'INT' : 'EXT'}]${executive}${node.grade === null ? '' : `[G${node.grade}]`}`
  const text = `${marker}${node.id} ${tags} ${node.title || 'ohne Bezeichnung'} – ${occupationText(node)}`
  const line = hints.length > 0 ? `${text} (${hints.join(', ')})` : text
  return line.replace(/\s*\r?\n\s*/g, ' ').replace(/`/g, "'")
}

function renderTree(newTree: OrgTree, diff: DiffResult, oldById: NodeIndex): string[] {
  const findingsByNode = groupFindingsByNode(diff.findings)
  const lines: string[] = []
  const walk = (nodes: EmployeeNode[], prefix: string, isTopLevel: boolean) => {
    nodes.forEach((node, index) => {
      const isLast = index === nodes.length - 1
      const findings = findingsByNode.get(node.id) ?? []
      const marker = !oldById.has(node.id)
        ? '[+] '
        : findings.some((finding) => finding.kind !== 'FUEHRUNGSSPANNE')
          ? '[~] '
          : ''
      const connector = isTopLevel ? '' : isLast ? '└─ ' : '├─ '
      lines.push(prefix + connector + treeLine(node, marker, treeHints(findings)))
      walk(node.children, isTopLevel ? '' : prefix + (isLast ? '   ' : '│  '), false)
    })
  }
  walk(newTree, '', true)
  return lines
}

/** Stellt aus IST, SOLL und den Prüfpunkten den Inhalt der Beschlussvorlage zusammen. */
export function buildMeetingDocument(
  oldTree: OrgTree,
  newTree: OrgTree,
  diff: DiffResult,
  options: DocumentOptions = {},
): MeetingDocument {
  const meta: MeetingMeta = { ...EMPTY_META, ...options.meta }
  const createdAt = options.createdAt ?? todayIso()
  const oldById = indexTree(oldTree)
  const newById = indexTree(newTree)
  const newDepartments = effectiveDepartments(newTree)

  const { entries, poolFindings } = collectEntries(diff, oldById, newById)
  const relevant = entries.filter((entry) => entry.finding.brRelevant)
  const consent = entries.filter(isConsentEntry)
  const vacancies = relevant.filter((entry) => entry.finding.kind === 'NEUE_STELLE_93')
  const hints = relevant.filter(
    (entry) =>
      entry.finding.executive !== true &&
      (entry.finding.kind === 'WEGFALL' ||
        entry.finding.kind === 'STELLENAENDERUNG' ||
        entry.finding.kind === 'FREMDPERSONAL_92'),
  )
  const outside = [
    ...entries.filter((entry) => !entry.finding.brRelevant).map((entry) => toHint(entry, oldById)),
    ...poolFindings.filter((finding) => !finding.brRelevant).map((finding) => poolToHint(finding, oldById, newById)),
  ]
  // Leitende Angestellte (§ 5 Abs. 3 BetrVG): Mitteilung nach § 105 BetrVG – weder ein Fall nach § 99 noch eine
  // Verbleibsanfrage; auch eine Person im Pool steht deshalb hier und nicht im Pool.
  const executive = [
    ...relevant.filter((entry) => entry.finding.executive === true).map((entry) => toHint(entry, oldById)),
    ...poolFindings
      .filter((finding) => finding.brRelevant && finding.executive === true)
      .map((finding) => poolToHint(finding, oldById, newById)),
  ]
  const pool = poolFindings
    .filter((finding) => finding.brRelevant && finding.transfer !== true && finding.executive !== true)
    .map((finding) => poolToHint(finding, oldById, newById))
  const transferPool = poolFindings
    .filter((finding) => finding.brRelevant && finding.transfer === true && finding.executive !== true)
    .map((finding) => poolToHint(finding, oldById, newById))
  const continuedEmployment = checkContinuedEmployment(diff.findings, newTree)
  const governance = checkGovernance(oldTree, newTree).filter((finding) => finding.brRelevant)
  const obsConflicts = analyzeObsConflicts(newTree)
  const tom = buildTomSection(options.tom, oldTree)
  const cockpit = options.cockpit === undefined ? null : buildCockpitSection(options.cockpit)
  const titles = sectionTitles(tom !== null, cockpit === null ? false : cockpit.role)

  const spans: SpanRow[] = []
  for (const { finding, node } of relevant) {
    if (finding.kind !== 'FUEHRUNGSSPANNE') continue
    spans.push({
      position: positionRef(node),
      location: node.location,
      previous: String(finding.previousDirectReports ?? '–'),
      current: String(finding.directReports),
    })
  }

  return {
    meta,
    createdAt,
    oldTree,
    newTree,
    diff,
    oldById,
    newById,
    entries,
    subject: meta.title || 'Reorganisation',
    header: [
      { label: 'Fachbereich', value: meta.division || '–' },
      { label: 'Sitzungsdatum', value: meta.meetingDate ? formatDate(meta.meetingDate) : '–' },
      { label: 'TOP', value: meta.agendaItem || '–' },
      // Nur beim Übergangsmandat: Vorlagen ohne die Angabe behalten ihre Kopfzeilen; ebenso ohne Eingang der Unterrichtung.
      ...(meta.transitionMandate ? [{ label: TRANSITION_MANDATE_LABEL, value: 'Ja' }] : []),
      ...hearingHeaderLines(meta),
      { label: 'Verfahren', value: PROCEDURE },
      { label: 'Stand der Vorlage', value: `${formatDate(createdAt)}, erstellt mit BR-OrgBoard` },
    ],
    summary: summarize(diff, consent, {
      vacancies: vacancies.length,
      spans: spans.length,
      hints: hints.length,
      executive: executive.length,
      outside: outside.length,
      inquiries: countStaffReduction(diff.findings, oldTree),
      pool: {
        persons: pool.length + transferPool.length,
        transfers: transferPool.length,
        objections: pool.filter((hint) => hint.objection).length,
        continued: continuedEmployment,
      },
      governance: { total: governance.length, warnings: countSeverities(governance).warnings },
      obs: obsConflicts.length,
      tom,
      cockpit: cockpit === null ? null : { summary: cockpit.summary, section: Number.parseInt(titles.cockpit, 10) },
    }),
    consent: consent.map((entry, index) => toConsentCase(entry, index, oldById, options.decisions)),
    decisions: options.decisions ?? NO_DECISIONS,
    vacancies: vacancies.map(({ node, text }, index) => ({
      number: index + 1,
      position: positionRef(node),
      location: node.location,
      department: newDepartments.get(node.id) || '–',
      manager: managerLabel(node.managerId, newById),
      grade: node.grade === null ? '–' : String(node.grade),
      reason: text.reason,
    })),
    spans,
    hints: hints.map((entry) => toHint(entry, oldById)),
    executive,
    outside,
    pool,
    transferPool,
    transferPoolHeading:
      options.cockpit?.role === 'buyer'
        ? { title: DOCUMENT_TEXT.acquirerPoolTitle, intro: DOCUMENT_TEXT.acquirerPoolIntro }
        : { title: DOCUMENT_TEXT.transferPoolTitle, intro: DOCUMENT_TEXT.transferPoolIntro },
    continuedEmployment,
    governance,
    // Nur in der Vorlage der Käufer-Niederlassung, unabhängig davon, ob der Cockpit-Abschnitt Inhalt hat.
    governanceNote: options.cockpit?.role === 'buyer' ? DOCUMENT_TEXT.governanceBuyerNote : null,
    tom,
    cockpit,
    titles,
    obsConflicts,
    tree: renderTree(newTree, diff, oldById),
    removed: flattenTree(oldTree)
      .filter((node) => !newById.has(node.id))
      .map((node) => treeLine(node, '[-] ', [])),
  }
}
