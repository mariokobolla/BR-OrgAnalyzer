import type { DiffFinding, EmployeeNode } from '../types.ts'
import { LOCATION_LABELS, MAX_DIRECT_REPORTS, displayName, isStaffReduction, isVacant } from './betrvg.ts'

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

function shortGrade(grade: number | null): string {
  return grade === null ? 'ohne' : `G${grade}`
}

function formatStatus(isInternal: boolean): string {
  return isInternal ? 'intern' : 'extern'
}

const VACANCY_ASSESSMENT =
  'Zu besetzender Arbeitsplatz: Der Betriebsrat kann die interne Ausschreibung verlangen (§ 93 BetrVG). ' +
  'Unterbleibt eine erforderliche Ausschreibung, kann er die Zustimmung zur Besetzung verweigern (§ 99 Abs. 2 Nr. 5 BetrVG).'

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

/**
 * @param oldById Stellen des IST-Zustands
 * @param newById Stellen des SOLL-Zustands
 */
export function describeFinding(finding: DiffFinding, oldById: NodeIndex, newById: NodeIndex): FindingText {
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
      if (finding.origin === 'FREI_GEWORDEN') {
        return {
          measure: 'Stelle wird frei',
          badge: 'Wird vakant – Ausschreibung § 93 prüfen',
          reason: finding.movedToNodeId
            ? `Bisherige Besetzung (${finding.previousPersonName}) wechselt auf ${finding.movedToNodeId}`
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
      const external = node?.isInternal === false
      const person = finding.personName
      return {
        measure: 'Einstellung / Zugang',
        badge: `§ 99 Einstellung${external ? '' : '/Eingruppierung'}: ${finding.isNewPosition ? 'neue Stelle besetzt' : 'neu besetzt'}`,
        reason: finding.isNewPosition
          ? 'Neue Stelle mit Besetzung'
          : finding.previousPersonName
            ? `Stelle neu besetzt (bisher ${finding.previousPersonName})`
            : 'Bisher vakante Stelle wird besetzt',
        before: finding.isNewPosition
          ? 'nicht vorhanden'
          : finding.previousPersonName
            ? `besetzt mit ${finding.previousPersonName}`
            : 'vakant',
        // Die vorgesehene Eingruppierung steht in der Tabelle der Vorlage, denn sie ist Teil der Zustimmung.
        after: node && !external ? `besetzt mit ${person} (${formatGrade(node.grade)})` : `besetzt mit ${person}`,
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
      const join = (title: string, status: string, separator: string) =>
        [titleChanged ? title : '', statusChanged ? status : ''].filter(Boolean).join(separator)
      return {
        measure: 'Geänderte Stelle',
        badge: join(
          'Funktion geändert',
          `Status: ${formatStatus(finding.oldIsInternal)} → ${formatStatus(finding.newIsInternal)}`,
          ' · ',
        ),
        reason: join('Stellenbezeichnung geändert', 'Status intern/extern geändert', ' + '),
        before: join(
          `Funktion: ${finding.oldTitle || 'ohne Bezeichnung'}`,
          `Status: ${formatStatus(finding.oldIsInternal)}`,
          '; ',
        ),
        after: join(
          `Funktion: ${finding.newTitle || 'ohne Bezeichnung'}`,
          `Status: ${formatStatus(finding.newIsInternal)}`,
          '; ',
        ),
        assessment: join(
          'Prüfen, ob mit der geänderten Funktion ein anderer Arbeitsbereich zugewiesen wird. Dann liegt eine ' +
            'Versetzung i. S. d. § 95 Abs. 3 BetrVG vor (zustimmungspflichtig nach § 99 BetrVG).',
          'Beim Wechsel zwischen externer und interner Beschäftigung eine Einstellung i. S. d. § 99 BetrVG prüfen.',
          ' ',
        ),
      }
    }
  }
}

export interface OccupationSummary {
  /** Die bisher vakante Stelle im neuen SOLL; sie ist jetzt besetzt */
  target: EmployeeNode
  /** Bisherige Stelle der Person */
  previousId: string
  /** true: die bisherige Stelle bleibt als Vakanz bestehen; false: sie entfällt */
  backfill: boolean
  /** Prüfpunkte des neuen SOLL gegenüber dem IST */
  findings: readonly DiffFinding[]
}

const REGRADE_MEASURES = {
  HOEHERGRUPPIERUNG: 'Höhergruppierung',
  RUECKGRUPPIERUNG: 'Rückgruppierung',
  EINGRUPPIERUNG: 'Ein-/Umgruppierung',
} as const

/**
 * Rückmeldung nach dem Besetzen einer Vakanz, z. B. „P012 mit Emil Probe [b10003] besetzt (§ 99 Versetzung,
 * Höhergruppierung G9 → G11 erkannt). P005 wird zur Nachbesetzung vakant (Ausschreibung § 93 prüfen).“
 */
export function describeOccupation({ target, previousId, backfill, findings }: OccupationSummary): string {
  const measures: string[] = []
  for (const finding of findings) {
    if (finding.nodeId !== target.id) continue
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
  const assessment =
    measures.length > 0 ? `§ 99 ${measures.join(', ')} erkannt` : 'keine zustimmungspflichtige Maßnahme erkannt'
  const previous = backfill
    ? `${previousId} wird zur Nachbesetzung vakant (Ausschreibung § 93 prüfen).`
    : `${previousId} entfällt.`
  return `${target.id} mit ${personLabel(target)} besetzt (${assessment}). ${previous}`
}
