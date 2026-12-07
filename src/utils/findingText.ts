import type { DiffFinding, EmployeeNode, FindingKind, PoolFinding, PoolPerson } from '../types.ts'
import { LOCATION_LABELS, MAX_DIRECT_REPORTS, displayName, isStaffReduction, isVacant } from './betrvg.ts'
import { formatFte, formatPercent } from './fte.ts'
import { occupancyOf } from './occupancy.ts'
import { TRANSFER_CONSENT_LABELS, type ReleaseMode } from './pool.ts'

export type NodeIndex = ReadonlyMap<string, EmployeeNode>

/** Deutsche Texte zu einem Prüfpunkt, gemeinsam genutzt von Oberfläche und Beschlussvorlage. */
export interface FindingText {
  /** Bezeichnung der Maßnahme, z. B. 'Versetzung' */
  measure: string
  /** Kurztext für das Badge an der Kachel */
  badge: string
  /** Auslöser in einem Satzteil */
  reason: string
  /** Bisheriger Zustand */
  before: string
  /** Geplanter Zustand */
  after: string
  /** Rechtliche Einordnung und Prüfhinweis */
  assessment: string
}

export function nodeLabel(node: EmployeeNode): string {
  const title = node.title.trim()
  if (isVacant(node)) return `${node.id} ${title || 'Stelle'} (vakant)`
  return title ? `${node.id} ${displayName(node)} (${title})` : `${node.id} ${displayName(node)}`
}

/** „P007 Gregor Exempel“ bzw. „P009 (vakant)“: Stelle mit Person, aber ohne Bezeichnung, für die Meldungen der Prüfungen. */
export function positionName(node: EmployeeNode): string {
  return isVacant(node) ? `${node.id} (vakant)` : `${node.id} ${displayName(node)}`
}

/** Name der Person mit Personalnummer, z. B. „Emil Probe [b10003]“; ohne Namen nur die Personalnummer, bei Vakanz leer. */
export function personLabel(node: EmployeeNode): string {
  const name = displayName(node)
  return node.personnelNumber && node.name.trim() !== '' ? `${name} [${node.personnelNumber}]` : name
}

/** Stelle mit Person und Personalnummer für Auswahllisten, z. B. „P005 Emil Probe [b10003] (Sachbearbeiter)“. */
export function nodeLabelWithNumber(node: EmployeeNode): string {
  if (isVacant(node)) return nodeLabel(node)
  const title = node.title.trim()
  return title ? `${node.id} ${personLabel(node)} (${title})` : `${node.id} ${personLabel(node)}`
}

/** Person im Mitarbeiter-Pool mit Personalnummer, z. B. „Emil Probe [b10003]“; ohne Namen nur die Personalnummer. */
export function poolPersonLabel(person: Pick<PoolPerson, 'name' | 'personnelNumber'>): string {
  const name = person.name.trim()
  const number = (person.personnelNumber ?? '').trim()
  if (name === '') return number
  return number ? `${name} [${number}]` : name
}

/** Wie `poolPersonLabel`, für den Befund: Dort steht ohne Namen schon die Personalnummer als Name. */
export function poolFindingLabel(finding: PoolFinding): string {
  const number = finding.personnelNumber
  return number && number !== finding.personName ? `${finding.personName} [${number}]` : finding.personName
}

/** Bisherige Stelle einer Person im Pool, z. B. „P005 Sachbearbeiter, Grade 9, FRA“. */
export function formerPositionLabel(person: {
  oldNodeId: string
  oldTitle: string
  oldGrade: number | null
  oldLocation: string
}): string {
  const position = [person.oldNodeId, person.oldTitle.trim() || 'ohne Bezeichnung'].filter(Boolean).join(' ')
  return `${position}, ${formatGrade(person.oldGrade)}, ${person.oldLocation || 'ohne Standort'}`
}

export function managerLabel(managerId: string | null, index: NodeIndex): string {
  if (managerId === null) return 'keine (oberste Ebene)'
  const manager = index.get(managerId)
  return manager ? nodeLabel(manager) : managerId
}

export function formatLocation(code: string): string {
  if (!code) return 'ohne Angabe'
  const label = LOCATION_LABELS[code]
  return label ? `${label} (${code})` : code
}

export function formatGrade(grade: number | null): string {
  return grade === null ? 'ohne Eingruppierung' : `Grade ${grade}`
}

export function shortGrade(grade: number | null): string {
  return grade === null ? 'ohne' : `G${grade}`
}

/** Bestimmt bei mehreren Prüfpunkten einer Stelle, welcher die Kachelfarbe vorgibt (Oberfläche und PowerPoint-Export). */
export const TILE_PRIORITY: readonly FindingKind[] = [
  'NEUE_STELLE_93',
  'ZUGANG_99',
  'VERSETZUNG_99',
  'HOEHERGRUPPIERUNG',
  'RUECKGRUPPIERUNG',
  'EINGRUPPIERUNG',
  'FREMDPERSONAL_92',
  'WEGFALL',
  'STELLENAENDERUNG',
  'FUEHRUNGSSPANNE',
]

function formatStatus(isInternal: boolean): string {
  return isInternal ? 'intern' : 'extern'
}

const VACANCY_ASSESSMENT =
  'Zu besetzender Arbeitsplatz: Der Betriebsrat kann die interne Ausschreibung verlangen (§ 93 BetrVG). ' +
  'Unterbleibt eine erforderliche Ausschreibung, kann er die Zustimmung zur Besetzung verweigern (§ 99 Abs. 2 Nr. 5 BetrVG).'

const PART_VACANCY_ASSESSMENT =
  'Zu besetzender Stellenanteil: Der Betriebsrat kann die interne Ausschreibung verlangen (§ 93 BetrVG), auch als ' +
  'Teilzeitarbeitsplatz (§ 7 Abs. 1 TzBfG). Teilzeitbeschäftigte, die ihre Arbeitszeit verlängern wollen, sind bei gleicher ' +
  'Eignung bevorzugt zu berücksichtigen (§ 9 TzBfG) und über entsprechende freie Arbeitsplätze zu informieren (§ 7 Abs. 2 ' +
  'TzBfG). Unterbleibt eine erforderliche Ausschreibung, kann der Betriebsrat die Zustimmung zur Besetzung verweigern ' +
  '(§ 99 Abs. 2 Nr. 5 BetrVG).'

const WORKING_TIME_ASSESSMENT =
  'Geänderter Arbeitszeitanteil: Eine dauerhafte Änderung von Dauer oder Lage der Arbeitszeit setzt in der Regel das ' +
  'Einverständnis der Person (Änderungsvertrag) oder eine Änderungskündigung voraus (Anhörung nach § 102 BetrVG). Je nach ' +
  'Umfang kann sie als Einstellung oder Versetzung zustimmungspflichtig sein (§ 99 BetrVG); die Lage der Arbeitszeit ' +
  'unterliegt der Mitbestimmung (§ 87 Abs. 1 Nr. 2 BetrVG). Im Einzelfall rechtlich würdigen.'

/** Anteil als Prozent und FTE, z. B. „40 % (0,4 FTE)“. */
function formatShare(fte: number): string {
  return `${formatPercent(fte)} (${formatFte(fte)} FTE)`
}

/** Besetzung einer Stelle in Worten, z. B. „Laura Hoffmann: 60 % von 100 % besetzt, 40 % offen“. */
function occupationLabel(node: EmployeeNode): string {
  const { headcount, capacity, occupiedFte, remainingFte } = occupancyOf(node)
  if (headcount === 0) return 'vakant'
  const open = remainingFte > 0 ? `, ${formatPercent(remainingFte)} offen` : ''
  return `${displayName(node)}: ${formatPercent(occupiedFte)} von ${formatPercent(capacity)} besetzt${open}`
}

const ARRIVAL_NOTICE =
  'Die Person ist im IST nicht auf dieser Stelle geführt: Einstellung – oder, wenn sie aus einem anderen, nicht erfassten ' +
  'Bereich des Unternehmens kommt, Versetzung (§ 95 Abs. 3 BetrVG). Beides ist zustimmungspflichtig nach § 99 BetrVG. ' +
  'Der Arbeitgeber muss den Betriebsrat vorab unterrichten, die Bewerbungsunterlagen vorlegen sowie den vorgesehenen ' +
  'Arbeitsplatz und die Eingruppierung mitteilen (§ 99 Abs. 1 BetrVG).'

const ARRIVAL_EXTERNAL_NOTICE =
  'Eingliederung einer externen Person, die im IST nicht auf dieser Stelle geführt ist: Auch ohne Arbeitsvertrag mit dem ' +
  'Unternehmen kann das eine Einstellung i. S. d. § 99 Abs. 1 BetrVG sein (bei Arbeitnehmerüberlassung § 14 Abs. 3 AÜG). ' +
  'Vertragsgrundlage klären und den Prüfhinweis Fremdpersonal (§ 92, § 80 Abs. 2 BetrVG) beachten.'

const ARRIVAL_POSTING =
  ' Zusätzlich prüfen, ob die Stelle intern ausgeschrieben wurde (§ 93 BetrVG); unterbleibt eine erforderliche ' +
  'Ausschreibung, kann die Zustimmung verweigert werden (§ 99 Abs. 2 Nr. 5 BetrVG).'

/** Bei einer Einstellung gehört die Eingruppierung zur Maßnahme: Der Betriebsrat prüft sie mit (§ 99 Abs. 1 BetrVG). */
function arrivalRegrading(grade: number | null): string {
  return grade === null
    ? ' Für die Stelle ist keine Eingruppierung erfasst (z. B. AT-Stelle): die vorgesehene Eingruppierung bzw. Einstufung ' +
        'mitteilen lassen.'
    : ` Die Eingruppierung (${formatGrade(grade)}) ist Teil der Maßnahme: Stellenbeschreibung und Vergleich mit ` +
        'gleichwertigen Stellen heranziehen und die zutreffende Einreihung in die Vergütungsordnung prüfen.'
}

const EXTERNAL_STAFF_ASSESSMENT =
  'Beschäftigung einer Person ohne Arbeitsverhältnis zum Arbeitgeber: Der Betriebsrat ist darüber zu unterrichten ' +
  'und kann sich die zugrunde liegenden Verträge vorlegen lassen (§ 80 Abs. 2 BetrVG). Auswirkungen auf Personalbedarf ' +
  'und Personalplanung beraten (§ 92 BetrVG). Vertragsgrundlage klären: Bei Arbeitnehmerüberlassung ist der Betriebsrat ' +
  'vor der Übernahme nach § 99 BetrVG zu beteiligen (§ 14 Abs. 3 AÜG); bei Werk- oder Dienstverträgen auf verdeckte ' +
  'Arbeitnehmerüberlassung und Scheinselbstständigkeit achten.'

const EXTERNAL_REPLACEMENT_NOTE =
  ' Wird Eigenpersonal ersetzt, Alternativen zur Vergabe von Arbeit an Dritte vorschlagen (Beschäftigungssicherung, § 92a BetrVG).'

const INQUIRY_ASSESSMENT =
  'Verbleibsanfrage: Beim Arbeitgeber erfragen, wo die Person künftig beschäftigt wird – Versetzung auf eine freie Stelle ' +
  '(Zustimmung nach § 99 BetrVG), Kündigung (Anhörung nach § 102 BetrVG) oder sonstige Beendigung. Die Person zählt beim ' +
  'Personalabbau mit; wird der Schwellenwert erreicht, eine Betriebsänderung prüfen (§§ 111 ff. BetrVG).'

const POOL_ASSESSMENT =
  'Person ohne Planstelle, Verbleib ungeklärt: Beim Arbeitgeber erfragen, wo die Person künftig beschäftigt wird – ' +
  'Versetzung auf eine freie Stelle (Zustimmung nach § 99 BetrVG), Kündigung (Anhörung nach § 102 BetrVG; der ' +
  'Betriebsrat kann widersprechen, wenn eine Weiterbeschäftigung auf einem anderen Arbeitsplatz möglich ist, ' +
  '§ 102 Abs. 3 Nr. 3 BetrVG, § 1 Abs. 2 KSchG) oder sonstige Beendigung. Die Person zählt beim Personalabbau mit; ' +
  'wird der Schwellenwert erreicht, eine Betriebsänderung prüfen (§§ 111 ff. BetrVG).'

const POOL_EXTERNAL_ASSESSMENT =
  'Externe Person ohne Planstelle: Ihr Einsatz endet bzw. ist ungeklärt. Auswirkungen auf die Personalplanung prüfen ' +
  '(§ 92 BetrVG) und sich über den Fremdpersonaleinsatz unterrichten lassen (§ 80 Abs. 2 BetrVG). Externe zählen ' +
  'nicht beim Personalabbau.'

const POOL_TRANSFER_ASSESSMENT =
  'Person ohne Planstelle im SOLL, Übergang im Betriebsübergang vorgesehen (§ 613a BGB): Der Arbeitgeber muss die ' +
  'Beschäftigten vor dem Übergang unterrichten (§ 613a Abs. 5 BGB); sie können dem Übergang widersprechen (§ 613a ' +
  'Abs. 6 BGB). Ein Übergang ist kein Personalabbau und zählt nicht als Verbleibsanfrage; ob eine Betriebsänderung ' +
  'vorliegt (Spaltung, § 111 BetrVG), prüfen.'

const POOL_OBJECTION_ASSESSMENT =
  'Die Person hat dem Übergang ihres Arbeitsverhältnisses widersprochen (§ 613a Abs. 6 BGB): Das Arbeitsverhältnis geht ' +
  'nicht über und besteht beim Alt-Arbeitgeber fort.'

/** Bewertung einer Person im Pool; ein Hinweis zum Grund (z. B. aus der TOM-Planung) steht vorn. */
function poolAssessment(finding: PoolFinding): string {
  const base = finding.transfer ? POOL_TRANSFER_ASSESSMENT : finding.isInternal ? POOL_ASSESSMENT : POOL_EXTERNAL_ASSESSMENT
  const text = finding.objected613a && !finding.transfer ? `${POOL_OBJECTION_ASSESSMENT} ${base}` : base
  return finding.note ? `${finding.note} ${text}` : text
}

/** Stand der Person in Pool 2 für den Zustand „nach der Planung“: Zustimmung (sofern nicht offen) und Zielstelle. */
function transferDetails(finding: PoolFinding): string {
  const consent = finding.transferConsent && finding.transferConsent !== 'pending' ? TRANSFER_CONSENT_LABELS[finding.transferConsent] : ''
  const target = finding.suggestedTargetId ? `Zielstelle ${finding.suggestedTargetId}` : ''
  const parts = [consent, target].filter(Boolean)
  return parts.length === 0 ? '' : ` (${parts.join(', ')})`
}

const POOL_DEPARTURE_ASSESSMENT =
  'Die bisherige Besetzung ist ohne Planstelle im Mitarbeiter-Pool geführt. Die Verbleibsanfrage und die Zählung beim ' +
  'Personalabbau stehen beim Eintrag der Person im Pool.'

/** Person, für die ein Befund bei einer Stelle mit mehreren Personen (n:1) gilt; sonst leer. */
export function findingPerson(finding: DiffFinding): string {
  switch (finding.kind) {
    case 'VERSETZUNG_99':
    case 'HOEHERGRUPPIERUNG':
    case 'RUECKGRUPPIERUNG':
    case 'EINGRUPPIERUNG':
    case 'STELLENAENDERUNG':
      return finding.personName ?? ''
    case 'ZUGANG_99':
      // Bei mehreren Personen auf der Stelle nennt `personIsInternal`, dass die Zugehende gemeint ist.
      return finding.personIsInternal === undefined ? '' : finding.personName
    default:
      return ''
  }
}

/**
 * @param oldById Stellen des IST-Zustands
 * @param newById Stellen des SOLL-Zustands
 */
export function describeFinding(finding: DiffFinding, oldById: NodeIndex, newById: NodeIndex): FindingText {
  const text = describeKind(finding, oldById, newById)
  const person = finding.kind === 'ZUGANG_99' ? '' : findingPerson(finding)
  return person ? { ...text, badge: `${person}: ${text.badge}`, reason: `${person}: ${text.reason}` } : text
}

function describeKind(finding: DiffFinding, oldById: NodeIndex, newById: NodeIndex): FindingText {
  switch (finding.kind) {
    case 'VERSETZUNG_99': {
      const badge: string[] = []
      const reason: string[] = []
      const before: string[] = []
      const after: string[] = []
      const oldDepartment = finding.oldDepartment || 'ohne Angabe'
      const newDepartment = finding.newDepartment || 'ohne Angabe'
      for (const transferReason of finding.reasons) {
        if (transferReason === 'STELLEN_WECHSEL') {
          const from = finding.fromNodeId ? oldById.get(finding.fromNodeId) : undefined
          const to = newById.get(finding.nodeId)
          badge.push(`Stellenwechsel von ${finding.fromNodeId ?? 'anderer Stelle'}`)
          reason.push(`Wechsel auf eine andere Stelle (bisher ${finding.fromNodeId ?? 'unbekannt'})`)
          before.push(`Stelle: ${from ? nodeLabel(from) : (finding.fromNodeId ?? 'unbekannt')}`)
          after.push(`Stelle: ${to ? nodeLabel(to) : finding.nodeId}`)
        } else if (transferReason === 'MANAGER_WECHSEL') {
          badge.push(
            finding.newManagerId ? `neue Führungskraft ${finding.newManagerId}` : 'künftig ohne Führungskraft',
          )
          reason.push('Disziplinarischer Führungswechsel')
          before.push(`Führungskraft: ${managerLabel(finding.oldManagerId, oldById)}`)
          after.push(`Führungskraft: ${managerLabel(finding.newManagerId, newById)}`)
        } else if (transferReason === 'ABTEILUNGS_WECHSEL') {
          badge.push(`Abteilung ${newDepartment}`)
          reason.push(`Wechsel der Abteilung/Einheit (${oldDepartment} → ${newDepartment})`)
          before.push(`Abteilung: ${oldDepartment}`)
          after.push(`Abteilung: ${newDepartment}`)
        } else {
          badge.push(`Standort ${finding.newLocation || 'ohne Angabe'}`)
          reason.push(
            `Standortwechsel (${finding.oldLocation || 'ohne Angabe'} → ${finding.newLocation || 'ohne Angabe'})`,
          )
          before.push(`Standort: ${formatLocation(finding.oldLocation)}`)
          after.push(`Standort: ${formatLocation(finding.newLocation)}`)
        }
      }
      return {
        measure: 'Versetzung',
        badge: `§ 99 Versetzung: ${badge.join(' · ')}`,
        reason: reason.join(' + '),
        before: before.join('; '),
        after: after.join('; '),
        assessment: finding.reasons.includes('STELLEN_WECHSEL')
          ? 'Wechsel der Person auf eine andere Stelle: Indiz für eine Versetzung i. S. d. § 95 Abs. 3 BetrVG, ' +
            'zustimmungspflichtig nach § 99 BetrVG. Bei einer neu geschaffenen oder bisher unbesetzten Stelle ' +
            'zusätzlich prüfen, ob sie intern ausgeschrieben wurde (§ 93 BetrVG, § 99 Abs. 2 Nr. 5 BetrVG).'
          : 'Indiz für eine Versetzung i. S. d. § 95 Abs. 3 BetrVG: Zuweisung eines anderen Arbeitsbereichs für ' +
            'voraussichtlich mehr als einen Monat oder mit erheblich geänderten Arbeitsumständen. ' +
            'In diesem Fall zustimmungspflichtig nach § 99 BetrVG.',
      }
    }

    case 'HOEHERGRUPPIERUNG':
    case 'RUECKGRUPPIERUNG':
    case 'EINGRUPPIERUNG': {
      const undirected = finding.kind === 'EINGRUPPIERUNG'
      const measure = undirected
        ? 'Ein-/Umgruppierung'
        : finding.kind === 'HOEHERGRUPPIERUNG'
          ? 'Höhergruppierung'
          : 'Rückgruppierung'
      return {
        measure,
        badge: `${undirected ? 'Eingruppierung geändert' : measure}: ${shortGrade(finding.oldGrade)} → ${shortGrade(finding.newGrade)}`,
        reason: `${formatGrade(finding.oldGrade)} → ${formatGrade(finding.newGrade)}`,
        before: formatGrade(finding.oldGrade),
        after: formatGrade(finding.newGrade),
        assessment:
          `${undirected ? 'Ein- bzw. Umgruppierung' : 'Umgruppierung'} i. S. d. § 99 Abs. 1 BetrVG. ` +
          'Zu prüfen ist die zutreffende Einreihung in die geltende Vergütungsordnung (Mitbeurteilungsrecht des Betriebsrats).',
      }
    }

    case 'NEUE_STELLE_93':
      if (finding.origin === 'NEU') {
        return {
          measure: 'Neue Stelle (unbesetzt)',
          badge: 'Neue Stelle – Ausschreibung § 93 prüfen',
          reason: 'Neu geschaffene Stelle ohne Besetzung',
          before: 'nicht vorhanden',
          after: 'vakant',
          assessment: VACANCY_ASSESSMENT,
        }
      }
      if (finding.origin === 'TEILVAKANZ') {
        const old = oldById.get(finding.nodeId)
        const node = newById.get(finding.nodeId)
        const share = formatShare(finding.openFte ?? 0)
        return {
          measure: 'Teilvakanz (freier Stellenanteil)',
          badge: `Teilvakanz ${share} – Ausschreibung § 93 / Aufstockung § 9 TzBfG prüfen`,
          reason: finding.previousPersonName
            ? `Freier Stellenanteil von ${share} auf der weiterhin besetzten Stelle (frei geworden durch den Weggang von ${finding.previousPersonName})`
            : `Freier Stellenanteil von ${share} auf der weiterhin besetzten Stelle`,
          before: old ? occupationLabel(old) : 'nicht vorhanden',
          after: node ? occupationLabel(node) : 'teilweise besetzt',
          assessment: PART_VACANCY_ASSESSMENT,
        }
      }
      if (finding.origin === 'FREI_GEWORDEN') {
        return {
          measure: 'Stelle wird frei',
          badge: 'Wird vakant – Ausschreibung § 93 prüfen',
          reason: finding.movedToNodeId
            ? `Bisherige Besetzung (${finding.previousPersonName}) wechselt auf ${finding.movedToNodeId}`
            : finding.personInPool
              ? `Bisherige Besetzung (${finding.previousPersonName}) wechselt in den Mitarbeiter-Pool`
              : `Bisherige Besetzung (${finding.previousPersonName}) entfällt`,
          before: `besetzt mit ${finding.previousPersonName}`,
          after: 'vakant',
          assessment: VACANCY_ASSESSMENT,
        }
      }
      return {
        measure: 'Vakante Stelle geändert',
        badge: 'Vakanz geändert – Ausschreibung § 93 prüfen',
        reason: 'Unbesetzte Stelle mit geänderter Zuordnung oder Ausstattung',
        before: 'vakant',
        after: 'vakant (geändert)',
        assessment: VACANCY_ASSESSMENT,
      }

    case 'FUEHRUNGSSPANNE':
      return {
        measure: 'Kritische Führungsspanne',
        badge: `Führungsspanne: ${finding.directReports} direkte Mitarbeitende`,
        reason: `Mehr als ${MAX_DIRECT_REPORTS} direkte Mitarbeitende`,
        before:
          finding.previousDirectReports === null
            ? 'Stelle nicht vorhanden'
            : `${finding.previousDirectReports} direkte Mitarbeitende`,
        after: `${finding.directReports} direkte Mitarbeitende`,
        assessment:
          `Die Führungsspanne überschreitet ${MAX_DIRECT_REPORTS} direkte Mitarbeitende. Auswirkungen auf Führung und ` +
          'Arbeitsbelastung mit dem Arbeitgeber erörtern (Unterrichtungs- und Beratungsrechte, §§ 90, 92 BetrVG).',
      }

    case 'ZUGANG_99': {
      const node = newById.get(finding.nodeId)
      const external = (finding.personIsInternal ?? node?.isInternal) === false
      const person = finding.personName
      const shared = finding.sharedWith
      const previous = [shared, finding.previousPersonName].filter(Boolean).join(' / ')
      return {
        measure: 'Einstellung / Zugang',
        badge: `§ 99 Einstellung${external ? '' : '/Eingruppierung'}: ${finding.isNewPosition ? 'neue Stelle besetzt' : shared ? 'zusätzlich besetzt' : 'neu besetzt'}`,
        reason: finding.isNewPosition
          ? 'Neue Stelle mit Besetzung'
          : shared
            ? `Person kommt zur teilbesetzten Stelle hinzu (weiter dort: ${shared})`
            : finding.previousPersonName
              ? `Stelle neu besetzt (bisher ${finding.previousPersonName})`
              : 'Bisher vakante Stelle wird besetzt',
        before: finding.isNewPosition ? 'nicht vorhanden' : previous ? `besetzt mit ${previous}` : 'vakant',
        // Die vorgesehene Eingruppierung steht in der Tabelle der Vorlage, denn sie ist Teil der Zustimmung.
        after: `besetzt mit ${person}${node && !external ? ` (${formatGrade(node.grade)})` : ''}${shared ? `, weiter ${shared}` : ''}`,
        assessment:
          (external ? ARRIVAL_EXTERNAL_NOTICE : ARRIVAL_NOTICE + (node ? arrivalRegrading(node.grade) : '')) +
          ARRIVAL_POSTING,
      }
    }

    case 'FREMDPERSONAL_92': {
      const { personName, previousPersonName } = finding
      const statusChange = finding.origin === 'STATUSWECHSEL'
      const [reason, before] = {
        NEU: ['Neue Stelle mit externer Besetzung', 'nicht vorhanden'],
        VAKANZ_BESETZT: ['Bisher vakante Stelle wird extern besetzt', 'vakant'],
        EIGENPERSONAL_ERSETZT: [
          `Eigenpersonal (${previousPersonName}) wird durch externe Besetzung ersetzt`,
          `intern besetzt mit ${previousPersonName}`,
        ],
        EXTERNE_ERSETZT: [
          `Wechsel der externen Besetzung (bisher ${previousPersonName})`,
          `extern besetzt mit ${previousPersonName}`,
        ],
        STATUSWECHSEL: ['Bisher interne Person wird im SOLL extern geführt', 'intern geführt'],
      }[finding.origin]
      const replacesEmployee = finding.origin === 'EIGENPERSONAL_ERSETZT' || statusChange
      return {
        measure: 'Fremdpersonal',
        badge: `${statusChange ? 'Wird extern geführt' : 'Fremdpersonal'} – § 92 / § 80 Abs. 2 prüfen`,
        reason,
        before,
        after: statusChange ? 'extern geführt' : `extern besetzt mit ${personName}`,
        assessment: replacesEmployee ? EXTERNAL_STAFF_ASSESSMENT + EXTERNAL_REPLACEMENT_NOTE : EXTERNAL_STAFF_ASSESSMENT,
      }
    }

    case 'WEGFALL': {
      if (finding.movedToNodeId) {
        return {
          measure: 'Stelle entfällt',
          badge: `Entfällt im SOLL – Person wechselt auf ${finding.movedToNodeId}`,
          reason: `Stelle im SOLL nicht mehr vorhanden; bisherige Besetzung wechselt auf ${finding.movedToNodeId}`,
          before: finding.personName ? `besetzt mit ${finding.personName}` : 'vakant',
          after: `nicht mehr vorhanden (Person auf ${finding.movedToNodeId})`,
          assessment:
            'Die Stelle entfällt; die bisherige Besetzung wird im SOLL auf einer anderen Stelle geführt ' +
            '(Versetzung siehe dort). Auswirkungen auf die Personalplanung prüfen (§ 92 BetrVG).',
        }
      }
      if (finding.personInPool) {
        const removed = finding.positionRemoved
        return {
          measure: removed ? 'Stelle entfällt' : 'Besetzung entfällt',
          badge: removed ? 'Entfällt im SOLL – Person im Pool' : `Bisherige Besetzung im Pool: ${finding.personName}`,
          reason: removed
            ? 'Stelle im SOLL nicht mehr vorhanden; bisherige Besetzung liegt im Mitarbeiter-Pool'
            : 'Bisherige Besetzung im SOLL nicht mehr auf der Stelle, sondern im Mitarbeiter-Pool',
          before: `besetzt mit ${finding.personName}`,
          after: removed ? 'nicht mehr vorhanden' : 'nicht mehr auf dieser Stelle',
          assessment: POOL_DEPARTURE_ASSESSMENT,
        }
      }
      const inquiry = isStaffReduction(finding, oldById)
      const badge = finding.positionRemoved ? 'Entfällt im SOLL' : `Bisherige Besetzung entfällt: ${finding.personName}`
      return {
        measure: finding.positionRemoved ? 'Stelle entfällt' : 'Besetzung entfällt',
        badge: inquiry ? `${badge} – Verbleibsanfrage` : badge,
        reason: finding.positionRemoved
          ? 'Stelle im SOLL nicht mehr vorhanden'
          : 'Bisherige Besetzung im SOLL nicht mehr auf der Stelle',
        before: finding.personName ? `besetzt mit ${finding.personName}` : 'vakant',
        after: finding.positionRemoved ? 'nicht mehr vorhanden' : 'nicht mehr auf dieser Stelle',
        assessment: inquiry
          ? INQUIRY_ASSESSMENT
          : finding.personName
            ? 'Der Einsatz der externen Person endet. Auswirkungen auf die Personalplanung prüfen (§ 92 BetrVG) und sich über ' +
              'den Fremdpersonaleinsatz unterrichten lassen (§ 80 Abs. 2 BetrVG).'
            : 'Unbesetzte Stelle entfällt. Auswirkungen auf die Personalplanung prüfen (§ 92 BetrVG).',
      }
    }

    case 'STELLENAENDERUNG': {
      const titleChanged = finding.oldTitle !== finding.newTitle
      const statusChanged = finding.oldIsInternal !== finding.newIsInternal
      const { oldFte, newFte } = finding
      const fteChanged = oldFte !== undefined && newFte !== undefined
      const join = (title: string, status: string, fte: string, separator: string) =>
        [titleChanged ? title : '', statusChanged ? status : '', fteChanged ? fte : ''].filter(Boolean).join(separator)
      return {
        measure: fteChanged && !titleChanged && !statusChanged ? 'Geänderter Arbeitszeitanteil' : 'Geänderte Stelle',
        badge: join(
          'Funktion geändert',
          `Status: ${formatStatus(finding.oldIsInternal)} → ${formatStatus(finding.newIsInternal)}`,
          `Arbeitszeit: ${formatPercent(oldFte ?? 1)} → ${formatPercent(newFte ?? 1)}`,
          ' · ',
        ),
        reason: join('Stellenbezeichnung geändert', 'Status intern/extern geändert', 'Arbeitszeitanteil geändert', ' + '),
        before: join(
          `Funktion: ${finding.oldTitle || 'ohne Bezeichnung'}`,
          `Status: ${formatStatus(finding.oldIsInternal)}`,
          `Arbeitszeit: ${formatShare(oldFte ?? 1)}`,
          '; ',
        ),
        after: join(
          `Funktion: ${finding.newTitle || 'ohne Bezeichnung'}`,
          `Status: ${formatStatus(finding.newIsInternal)}`,
          `Arbeitszeit: ${formatShare(newFte ?? 1)}`,
          '; ',
        ),
        assessment: join(
          'Prüfen, ob mit der geänderten Funktion ein anderer Arbeitsbereich zugewiesen wird. Dann liegt eine ' +
            'Versetzung i. S. d. § 95 Abs. 3 BetrVG vor (zustimmungspflichtig nach § 99 BetrVG).',
          'Beim Wechsel zwischen externer und interner Beschäftigung eine Einstellung i. S. d. § 99 BetrVG prüfen.',
          WORKING_TIME_ASSESSMENT,
          ' ',
        ),
      }
    }

    case 'VERBLEIB_POOL': {
      const objected = finding.objected613a === true && !finding.transfer
      return {
        measure: 'Mitarbeiter-Pool',
        badge: finding.transfer
          ? 'Im Pool – Übergang vorgesehen (§ 613a BGB)'
          : objected
            ? 'Im Pool – Widerspruch § 613a Abs. 6'
            : 'Im Pool – Verbleib ungeklärt',
        reason: finding.transfer
          ? 'Person ohne Planstelle, Übergang im Betriebsübergang vorgesehen'
          : objected
            ? 'Person ohne Planstelle / Verbleib ungeklärt (Widerspruch gegen den Übergang, § 613a Abs. 6 BGB)'
            : 'Person ohne Planstelle / Verbleib ungeklärt',
        before: `bisher ${formerPositionLabel({
          oldNodeId: finding.nodeId,
          oldTitle: finding.oldTitle,
          oldGrade: finding.oldGrade,
          oldLocation: finding.oldLocation,
        })}`,
        after: finding.transfer
          ? `ohne Planstelle, Übergang vorgesehen${transferDetails(finding)}`
          : objected
            ? 'ohne Planstelle, Verbleib ungeklärt (Widerspruch § 613a Abs. 6 BGB)'
            : 'ohne Planstelle, Verbleib ungeklärt',
        assessment: poolAssessment(finding),
      }
    }
  }
}

export interface OccupationSummary {
  /** Die Stelle im neuen SOLL, die jetzt besetzt ist: vakant oder mit freier Kapazität (Teilvakanz) */
  target: EmployeeNode
  /** Bisherige Stelle der Person */
  previousId: string
  /** true: die bisherige Stelle bleibt als Vakanz bestehen; false: sie entfällt */
  backfill: boolean
  /** Prüfpunkte des neuen SOLL gegenüber dem IST */
  findings: readonly DiffFinding[]
  /** Die wechselnde Person, wenn sich auf der Zielstelle mehrere Personen die Stelle teilen; sonst die Person der Stelle */
  person?: string
  /**
   * Personen, die auf der bisherigen Stelle bleiben (geteilte Stelle, n:1): Die Stelle bleibt dann mit ihnen besetzt, und
   * der frei gewordene Anteil ist eine Teilvakanz. Leer bzw. fehlend, wenn die Person die Stelle allein innehatte.
   */
  stays?: string
}

const REGRADE_MEASURES = {
  HOEHERGRUPPIERUNG: 'Höhergruppierung',
  RUECKGRUPPIERUNG: 'Rückgruppierung',
  EINGRUPPIERUNG: 'Ein-/Umgruppierung',
} as const

/** Maßnahmen, die ein Besetzen an der Zielstelle auslöst, z. B. „§ 99 Versetzung, Höhergruppierung G9 → G11 erkannt“. */
function describeMeasures(findings: readonly DiffFinding[], nodeId: string): string {
  const measures: string[] = []
  for (const finding of findings) {
    if (finding.nodeId !== nodeId) continue
    switch (finding.kind) {
      case 'VERSETZUNG_99':
        measures.push('Versetzung')
        break
      case 'ZUGANG_99':
        measures.push('Einstellung/Zugang')
        break
      case 'HOEHERGRUPPIERUNG':
      case 'RUECKGRUPPIERUNG':
      case 'EINGRUPPIERUNG':
        measures.push(
          `${REGRADE_MEASURES[finding.kind]} ${shortGrade(finding.oldGrade)} → ${shortGrade(finding.newGrade)}`,
        )
        break
    }
  }
  return measures.length > 0 ? `§ 99 ${measures.join(', ')} erkannt` : 'keine zustimmungspflichtige Maßnahme erkannt'
}

/** Hinweis, wenn nach dem Wechsel einer Teilzeitkraft die übrigen auf der Stelle bleiben und ein Anteil frei wird. */
function partVacancyNote(positionId: string, stays: string): string {
  return (
    `${positionId} bleibt mit ${stays} besetzt; der frei gewordene Stellenanteil ist eine Teilvakanz ` +
    '(Ausschreibung § 93 / Aufstockung § 9 TzBfG prüfen).'
  )
}

/**
 * Rückmeldung nach dem Besetzen einer Vakanz, z. B. „P012 mit Emil Probe [b10003] besetzt (§ 99 Versetzung,
 * Höhergruppierung G9 → G11 erkannt). P005 wird zur Nachbesetzung vakant (Ausschreibung § 93 prüfen).“
 */
export function describeOccupation({ target, previousId, backfill, findings, person, stays }: OccupationSummary): string {
  const previous = stays
    ? partVacancyNote(previousId, stays)
    : backfill
      ? `${previousId} wird zur Nachbesetzung vakant (Ausschreibung § 93 prüfen).`
      : `${previousId} entfällt.`
  return `${target.id} mit ${person ?? personLabel(target)} besetzt (${describeMeasures(findings, target.id)}). ${previous}`
}

export interface PoolAssignmentSummary {
  /** Die Stelle im neuen SOLL, die jetzt besetzt ist: vakant oder mit freier Kapazität (Teilvakanz) */
  target: EmployeeNode
  /** Prüfpunkte des neuen SOLL gegenüber dem IST */
  findings: readonly DiffFinding[]
  /** Personen, die danach noch im Mitarbeiter-Pool liegen */
  remaining: number
  /** Die Person aus dem Pool, wenn sich auf der Zielstelle mehrere Personen die Stelle teilen; sonst die Person der Stelle */
  person?: string
}

/**
 * Rückmeldung nach dem Besetzen einer Vakanz mit einer Person aus dem Pool, z. B. „P012 mit Emil Probe [b10003] aus dem
 * Pool besetzt (§ 99 Versetzung, Höhergruppierung G9 → G11 erkannt). Im Mitarbeiter-Pool liegt noch 1 Person.“
 */
export function describePoolAssignment({ target, findings, remaining, person }: PoolAssignmentSummary): string {
  const rest =
    remaining === 0
      ? 'Der Mitarbeiter-Pool ist jetzt leer.'
      : `Im Mitarbeiter-Pool ${remaining === 1 ? 'liegt noch 1 Person' : `liegen noch ${remaining} Personen`}.`
  return `${target.id} mit ${person ?? personLabel(target)} aus dem Pool besetzt (${describeMeasures(findings, target.id)}). ${rest}`
}

/**
 * Rückmeldung nach dem Entfernen einer besetzten Stelle im SOLL, siehe `ReleaseMode`. Bleiben nach dem Lösen einer
 * einzelnen Person andere auf der geteilten Stelle (`stays`), bleibt die Stelle bestehen und ein Anteil ist frei.
 * Mit `transfer` kommt die Person in Pool 2 (Übergang § 613a BGB) statt in den Mitarbeiter-Pool (Pool 1).
 */
export function describeRelease(
  mode: ReleaseMode,
  positionId: string,
  person: string,
  stays?: string,
  transfer = false,
): string {
  const where = transfer
    ? 'in Pool 2 (Übergang zum neuen Arbeitgeber, § 613a BGB; kein Personalabbau)'
    : 'im Mitarbeiter-Pool (ohne Stelle, Verbleib ungeklärt)'
  if (stays && mode !== 'DISSOLVE') {
    return mode === 'VACATE'
      ? `${person} liegt ${where}. ${partVacancyNote(positionId, stays)}`
      : `${person} ist entfernt (kein Pool). ${partVacancyNote(positionId, stays)}`
  }
  switch (mode) {
    case 'VACATE':
      return `${positionId} ist jetzt vakant (Ausschreibung § 93 prüfen). ${person} liegt ${where}.`
    case 'DISSOLVE':
      return `${positionId} entfällt. ${person} liegt ${where}.`
    case 'REMOVE':
      return `${positionId} und ${person} sind entfernt (kein Pool). Im Vergleich gilt das als Wegfall.`
  }
}

/** Rückmeldung nach dem Verschieben einer Person zwischen Pool 1 und Pool 2 (ohne Widerspruch). */
export function describePoolMove(person: string, toTransferPool: boolean): string {
  return toTransferPool
    ? `${person} liegt jetzt in Pool 2 (Übergang zum neuen Arbeitgeber, § 613a BGB): kein Personalabbau, keine Verbleibsanfrage.`
    : `${person} liegt jetzt in Pool 1 (ohne Stelle, Verbleib ungeklärt): zählt bei den Verbleibsanfragen (§ 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG) mit.`
}

/**
 * Rückmeldung nach einem Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB): Die Person wechselt von Pool 2 nach Pool 1.
 * `inquiries` sind die Verbleibsanfragen im Zuständigkeitsbereich nach dem Wechsel, `continued` der Prüfhinweis zur
 * Weiterbeschäftigung (falls vorhanden).
 */
export function describeObjection(person: string, inquiries: number, threshold: number, continued?: string): string {
  return (
    `${person} hat dem Übergang widersprochen (§ 613a Abs. 6 BGB) und liegt jetzt in Pool 1 (Verbleib ungeklärt beim ` +
    `Alt-Arbeitgeber). Verbleibsanfragen im Zuständigkeitsbereich: ${inquiries} von ${threshold} ` +
    `(Orientierungswert § 111 BetrVG).${continued ? ` ${continued}` : ''}`
  )
}

export interface SuggestionSummary {
  /** Die Stelle im SOLL, die jetzt besetzt ist */
  target: EmployeeNode
  /** Prüfpunkte des neuen SOLL gegenüber dem IST */
  findings: readonly DiffFinding[]
  /** Die übernommene Person */
  person: string
  /** Pool, aus dem die Person entfernt wurde: 1, 2 oder `null`, wenn sie in keinem Pool lag */
  fromPool: 1 | 2 | null
}

/** Rückmeldung nach dem Übernehmen eines Besetzungsvorschlags (§ 613a-Zuordnung). */
export function describeSuggestionAccepted({ target, findings, person, fromPool }: SuggestionSummary): string {
  const pool = fromPool === null ? '' : ` ${person} ist aus Pool ${fromPool} entfernt.`
  return `${target.id} mit ${person} besetzt (Besetzungsvorschlag § 613a übernommen; ${describeMeasures(findings, target.id)}).${pool}`
}
