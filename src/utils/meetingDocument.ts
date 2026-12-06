import type {
  DiffFinding,
  DiffResult,
  EmployeeNode,
  GovernanceFinding,
  MeetingMeta,
  OrgTree,
  PoolFinding,
} from '../types.ts'
import {
  BR_LOCATIONS,
  CONSENT_KINDS,
  CONTINUED_EMPLOYMENT_TITLE,
  MAX_DIRECT_REPORTS,
  STAFF_REDUCTION_THRESHOLD,
  checkContinuedEmployment,
  countStaffReduction,
  displayName,
  groupFindingsByNode,
  isStaffReduction,
  isVacant,
  type ContinuedEmployment,
} from './betrvg.ts'
import {
  describeFinding,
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
import { POOL_TITLE } from './pool.ts'
import { effectiveDepartments, flattenTree, indexTree } from './tree.ts'

export interface DocumentOptions {
  meta?: Partial<MeetingMeta>
  /** Erstellungsdatum als ISO-Datum (JJJJ-MM-TT); Standard: heute */
  createdAt?: string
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

/** Eine zustimmungspflichtige Einzelmaßnahme (§ 99 BetrVG). */
export interface ConsentCase {
  number: number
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
  vacancies: VacancyRow[]
  spans: SpanRow[]
  hints: Hint[]
  outside: Hint[]
  /**
   * Personen im Mitarbeiter-Pool im Zuständigkeitsbereich des Betriebsrats: ohne Planstelle, Verbleib ungeklärt.
   * Jede ist eine offene Verbleibsanfrage (`inquiry`) und steht in Abschnitt 5.
   */
  pool: Hint[]
  /** Prüfhinweis zur Weiterbeschäftigung, wenn Personen im Pool und unbesetzte Stellen im SOLL zugleich bestehen */
  continuedEmployment: ContinuedEmployment | null
  /** Befunde der Prüfung gegen die bankinterne Kompetenzordnung im Zuständigkeitsbereich des Betriebsrats; nicht blockierend */
  governance: GovernanceFinding[]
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
  refusal: 'Verweigerungsgrund (§ 99 Abs. 2 Nr. ___ BetrVG)',
  deadline: 'Fristverlängerung / nachgeforderte Unterlagen – Frist bis',
  vote: 'Abstimmung',
  voteBlank: 'Ja ___ · Nein ___ · Enthaltung ___',
} as const

export const DOCUMENT_TEXT = {
  summaryIntro: 'Automatisch ermittelt aus dem Vergleich der IST- mit der SOLL-Organisation.',
  consentEmpty: 'Im Zuständigkeitsbereich des Betriebsrats wurden keine zustimmungspflichtigen Maßnahmen erkannt.',
  consentSeparate: 'Jede Zeile ist eine eigene personelle Einzelmaßnahme',
  consentDeadline:
    'Eine Zustimmungsverweigerung muss dem Arbeitgeber innerhalb einer Woche nach Unterrichtung schriftlich und ' +
    'unter Angabe von Gründen mitgeteilt werden, sonst gilt die Zustimmung als erteilt (§ 99 Abs. 3 BetrVG).',
  vacanciesEmpty: 'Im Zuständigkeitsbereich des Betriebsrats wurden keine neuen oder unbesetzten Stellen erkannt.',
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
  poolTitle: POOL_TITLE,
  poolIntro:
    'Personen, die im SOLL keine Planstelle mehr haben und deren Verbleib ungeklärt ist. Jede ist eine offene ' +
    'Verbleibsanfrage: Der Arbeitgeber soll mitteilen, wo sie künftig beschäftigt wird. Sie zählen beim Personalabbau mit ' +
    '(Orientierungswert § 111 BetrVG); Externe zählen nicht.',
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
  obsNoticeTitle: OBS_NOTICE_TITLE,
  obsNotice: OBS_NOTICE_TEXT,
  outsideTitle: 'Änderungen außerhalb der BR-Zuständigkeit (nur zur Information)',
  removedTitle: 'Entfallene Stellen:',
  treeLegend: 'Legende: [+] neu · [~] geändert · [-] entfällt · [INT]/[EXT] intern/extern · [G…] Grade',
  notesHint: 'Hier Notizen und Abstimmungsergebnisse eintragen.',
  disclaimer:
    'Diese Vorlage ist eine automatische Vorprüfung auf Basis der erfassten Organisationsdaten und ersetzt keine ' +
    'rechtliche Würdigung des Einzelfalls. Leitende Angestellte (§ 5 Abs. 3 BetrVG) sind gesondert zu betrachten (§ 105 BetrVG).',
} as const

const PROCEDURE =
  'Mitbestimmung bei personellen Einzelmaßnahmen (§ 99 BetrVG), interne Stellenausschreibung (§ 93 BetrVG)'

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

/** Dateiname für Exporte: BR-Vorlage_<Titel>_<Sitzungsdatum bzw. Erstellungsdatum>.<Endung> */
export function meetingFileName(meta: MeetingMeta, createdAt: string = todayIso(), extension = 'md'): string {
  const slug = meta.title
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
  const date = ISO_DATE.test(meta.meetingDate) ? meta.meetingDate : createdAt
  return `BR-Vorlage_${slug || 'Reorganisation'}_${date}.${extension}`
}

function count(amount: number, singular: string, plural: string): string {
  return `${amount} ${amount === 1 ? singular : plural}`
}

function positionRef(node: EmployeeNode): PositionRef {
  const title = node.title || 'ohne Bezeichnung'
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

function toHint({ finding, node, text }: DocumentEntry, oldById: NodeIndex): Hint {
  return {
    label: nodeLabel(node),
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

/** Mitarbeiter-Pool in der Management Summary, mit Verweis auf Abschnitt 5 und ggf. dem Hinweis zur Weiterbeschäftigung. */
function poolText(persons: number, continued: ContinuedEmployment | null): string {
  const text = `${count(persons, 'Person', 'Personen')} ohne Planstelle, Verbleib ungeklärt – siehe Abschnitt 5`
  if (!continued) return text
  return `${text}; Weiterbeschäftigung prüfen: ${count(continued.vacancies, 'unbesetzte Vakanz', 'unbesetzte Vakanzen')} im SOLL`
}

/** Zähler der Befunde zur Kompetenzordnung mit Verweis auf den Abschnitt der Beschlussvorlage. */
function governanceText({ total, warnings }: { total: number; warnings: number }): string {
  if (total === 0) return 'keine'
  const warningPart = warnings > 0 ? ` (davon ${count(warnings, 'Warnung', 'Warnungen')})` : ''
  return `${count(total, 'Hinweis', 'Hinweise')}${warningPart} – siehe Abschnitt 6`
}

function summarize(
  diff: DiffResult,
  consent: DocumentEntry[],
  amounts: {
    vacancies: number
    spans: number
    hints: number
    outside: number
    inquiries: number
    pool: { persons: number; continued: ContinuedEmployment | null }
    governance: { total: number; warnings: number }
    obs: number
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
      label: 'Neue / unbesetzte Stellen (Ausschreibung § 93 BetrVG prüfen)',
      value: amount(amounts.vacancies),
    },
    {
      label: `Kritische Führungsspannen (mehr als ${MAX_DIRECT_REPORTS} direkte Mitarbeitende)`,
      value: amount(amounts.spans),
    },
    { label: 'Weitere Prüfhinweise (Wegfall, geänderte Stellen, Fremdpersonal)', value: amount(amounts.hints) },
    // Nur mit Personen im Pool: Wer den Pool nicht nutzt, sieht keine zusätzliche Zeile.
    ...(amounts.pool.persons > 0
      ? [{ label: POOL_TITLE, value: poolText(amounts.pool.persons, amounts.pool.continued) }]
      : []),
    {
      label: 'Personalabbau: Verbleibsanfragen (Orientierungswert § 111 BetrVG)',
      value: staffReductionText(amounts.inquiries),
    },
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
    switch (finding.kind) {
      case 'VERSETZUNG_99':
        if (finding.reasons.includes('STELLEN_WECHSEL')) hints.push(`STELLENWECHSEL VON ${finding.fromNodeId ?? '?'}`)
        if (finding.reasons.includes('MANAGER_WECHSEL')) hints.push('NEUE FÜHRUNGSKRAFT')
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
        hints.push('EINGRUPPIERUNG GEÄNDERT')
        break
      case 'NEUE_STELLE_93':
        hints.push('AUSSCHREIBUNG § 93 PRÜFEN')
        break
      case 'ZUGANG_99':
        hints.push('ZUGANG § 99')
        break
      case 'WEGFALL':
        hints.push('BISHERIGE BESETZUNG ENTFÄLLT')
        break
      case 'FREMDPERSONAL_92':
        hints.push('FREMDPERSONAL § 92')
        break
      case 'STELLENAENDERUNG':
        hints.push('STELLE GEÄNDERT')
        break
      case 'FUEHRUNGSSPANNE':
        hints.push(`FÜHRUNGSSPANNE ${finding.directReports}`)
        break
      case 'VERBLEIB_POOL':
        // Personen im Pool gehören an keine Stelle des Organigramms.
        break
    }
  }
  return hints
}

function treeLine(node: EmployeeNode, marker: string, hints: string[]): string {
  const tags = `[${node.location}][${node.isInternal ? 'INT' : 'EXT'}]${node.grade === null ? '' : `[G${node.grade}]`}`
  const text = `${marker}${node.id} ${tags} ${node.title || 'ohne Bezeichnung'} – ${isVacant(node) ? 'VAKANT' : displayName(node)}`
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

  const entries: DocumentEntry[] = []
  const poolFindings: PoolFinding[] = []
  for (const finding of diff.findings) {
    if (finding.kind === 'VERBLEIB_POOL') {
      poolFindings.push(finding)
      continue
    }
    const node = newById.get(finding.nodeId) ?? oldById.get(finding.nodeId)
    if (node) entries.push({ finding, node, text: describeFinding(finding, oldById, newById) })
  }
  const relevant = entries.filter((entry) => entry.finding.brRelevant)
  const consent = relevant.filter((entry) => CONSENT_KINDS.includes(entry.finding.kind))
  const vacancies = relevant.filter((entry) => entry.finding.kind === 'NEUE_STELLE_93')
  const hints = relevant.filter(
    (entry) =>
      entry.finding.kind === 'WEGFALL' ||
      entry.finding.kind === 'STELLENAENDERUNG' ||
      entry.finding.kind === 'FREMDPERSONAL_92',
  )
  const outside = [
    ...entries.filter((entry) => !entry.finding.brRelevant).map((entry) => toHint(entry, oldById)),
    ...poolFindings.filter((finding) => !finding.brRelevant).map((finding) => poolToHint(finding, oldById, newById)),
  ]
  const pool = poolFindings.filter((finding) => finding.brRelevant).map((finding) => poolToHint(finding, oldById, newById))
  const continuedEmployment = checkContinuedEmployment(diff.findings, newTree)
  const governance = checkGovernance(oldTree, newTree).filter((finding) => finding.brRelevant)
  const obsConflicts = analyzeObsConflicts(newTree)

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
      { label: 'Verfahren', value: PROCEDURE },
      { label: 'Stand der Vorlage', value: `${formatDate(createdAt)}, erstellt mit BR-OrgBoard` },
    ],
    summary: summarize(diff, consent, {
      vacancies: vacancies.length,
      spans: spans.length,
      hints: hints.length,
      outside: outside.length,
      inquiries: countStaffReduction(diff.findings, oldTree),
      pool: { persons: pool.length, continued: continuedEmployment },
      governance: { total: governance.length, warnings: countSeverities(governance).warnings },
      obs: obsConflicts.length,
    }),
    consent: consent.map((entry, index) => ({
      number: index + 1,
      position: positionRef(entry.node),
      label: nodeLabel(entry.node),
      location: locationCell(entry),
      jurisdiction: jurisdictionText(entry.node, oldById),
      measure: entry.text.measure,
      before: entry.text.before,
      after: entry.text.after,
      reason: entry.text.reason,
      assessment: entry.text.assessment,
    })),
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
    outside,
    pool,
    continuedEmployment,
    governance,
    obsConflicts,
    tree: renderTree(newTree, diff, oldById),
    removed: flattenTree(oldTree)
      .filter((node) => !newById.has(node.id))
      .map((node) => treeLine(node, '[-] ', [])),
  }
}
