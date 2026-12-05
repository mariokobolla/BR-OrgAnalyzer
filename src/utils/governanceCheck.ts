import type {
  EmployeeNode,
  GovernanceFinding,
  GovernanceRuleId,
  GovernanceSeverity,
  OrgTree,
} from '../types.ts'
import { nodeLabel } from './findingText.ts'
import { effectiveDepartments, flattenTree, indexTree } from './tree.ts'

/**
 * Prüfung des SOLL-Zustands und der geplanten Änderungen gegen die bankinterne Kompetenzordnung. Die Befunde sind
 * Warnungen oder Hinweise für die Sitzung: Sie sperren weder Bearbeiten und Drag & Drop noch Exporte und ersetzen keine
 * Prüfung durch Human Resources bzw. Organisation. Jeder Befund nennt seine Fundstelle in eckigen Klammern.
 *
 * Die Regeln stehen bewusst gesammelt in dieser Datei, damit sie bei einer neuen Fassung der Kompetenzordnung an einer
 * Stelle angepasst oder entfernt werden können. Fundstellen nennen nur Ziffer und Absatz: Klarnamen, Dokumentnummer,
 * Version, Stand und Seitenzahlen des internen Dokuments gehören nicht in dieses öffentliche Repository.
 *
 * Leitungsspanne, Führungsebenen und Berichtslinien melden nur, was die Reorganisation herbeiführt oder verschlechtert;
 * Abweichungen, die schon im IST bestanden, bleiben außen vor. Die Prüfungen arbeiten mit Näherungen: Die oberste Ebene
 * des Organigramms gilt als Bereichsleitung, die Stufe ergibt sich aus dem Grade, Führungsstruktur aus unterstellten
 * Stellen; Zentral-, Stabs-, Spezialisten- und Fachstrukturen sowie AT-Stellen werden an Stellenbezeichnung, Abteilung
 * und Grade erkannt (Muster unten).
 */

/** Höchstzahl disziplinarisch-fachlicher Führungsebenen unter dem Vorstand: Bereichs-, Abteilungs- und Gruppenleitung. */
export const MAX_LEADERSHIP_LEVELS = 3

/**
 * Leitungsspanne (Ziff. 5.2.3): Regel sind zehn Mitarbeiter, in Stäben und Zentralbereichen fünf bis zehn, in
 * ausführenden Einheiten bis fünfzehn.
 */
export const SPAN = { minimum: 5, regular: 10, maximum: 15 } as const

/** MaRisk AT 8.2 gilt bei mehr als dieser Zahl betroffener Stellen als wesentliche Reorganisation. */
export const MARISK_THRESHOLD = 5

/** Ab diesem Grade gilt eine Stelle als außertariflich (AT). */
export const AT_MIN_GRADE = 9

/** Fundstellen und Gewicht der Regeln. Der Befund hängt die Fundstelle in eckigen Klammern an seinen Text. */
export const GOVERNANCE_RULES: Readonly<Record<GovernanceRuleId, { severity: GovernanceSeverity; source: string }>> = {
  LEITUNGSSPANNE_KRITISCH: { severity: 'warning', source: 'Ziff. 5.2.3 Kompetenzordnung' },
  LEITUNGSSPANNE_ERHOEHT: { severity: 'warning', source: 'Ziff. 5.2.3 Kompetenzordnung' },
  LEITUNGSSPANNE_GERING: { severity: 'info', source: 'Ziff. 5.2.3 Kompetenzordnung' },
  FUEHRUNGSEBENEN: { severity: 'warning', source: 'Ziff. 5.2.1 Kompetenzordnung' },
  BERICHTSLINIE_GLEICHE_STUFE: { severity: 'warning', source: 'Ziff. 5.2.4 Kompetenzordnung' },
  BERICHTSLINIE_FACHSTRUKTUR: { severity: 'warning', source: 'Ziff. 5.2.4 & 5.2.5 Kompetenzordnung' },
  GRADING_COMMITTEE: { severity: 'info', source: 'Ziff. 5.1 Abs. 10 Kompetenzordnung & BV Grading' },
  PLANSTELLENMEHRUNG: { severity: 'info', source: 'Ziff. 5.1 Abs. 3 Kompetenzordnung' },
  MARISK: { severity: 'info', source: 'Ziff. 5.1 Abs. 5 Kompetenzordnung' },
}

export const SEVERITY_LABELS: Readonly<Record<GovernanceSeverity, string>> = { warning: 'Warnung', info: 'Hinweis' }

/** Teams und Sachgebiete beschränken sich auf fachliche Führung und bilden keine Führungsebene. */
const PURELY_TECHNICAL_LEAD = /team|sachgebiet/i
const BOARD = /vorstand/i

/** Zentral- und Stabsbereiche: Regelspanne fünf bis zehn. Erkannt an Stellenbezeichnung oder Abteilung. */
export const STAFF_UNIT = /zentral|central|(?:^|[^a-zäöüß])stab(?!il)|stab\b|\bstaff\b/i

/** Spezialisten- und Stabseinheiten: Die Mindestspanne gilt in der Regel nicht. Erkannt wie `STAFF_UNIT`. */
export const SPECIALIST_UNIT = /(?:^|[^a-zäöüß])stab(?!il)|stab\b|spezialist|specialist|expert/i

/**
 * Fachstruktur (Ziff. 5.2.1 und 5.2.5): Team- und Sachgebietsleitungen koordinieren nur fachlich, Spezialisten- und
 * Expertenstellen gehören zur Fachlaufbahn. Beide führen nicht disziplinarisch und haben keine Weisungsbefugnis.
 * Erkannt an der Stellenbezeichnung; sonstige Leitungsstellen (z. B. „Leiter Expertenteam“) sind ausgenommen.
 */
export const FACH_STRUCTURE =
  /teamleit|sachgebietsleit|fachstruktur|fachlaufbahn|fachexpert|fachspezialist|spezialist|specialist|expert/i
const LEADERSHIP_TITLE = /leit|head|lead|manager|führ|chief|direktor|director/i

/** AT-Stellen (Ziff. 5.1 Abs. 10): ab `AT_MIN_GRADE` oder an der Bezeichnung erkannt. */
const AT_ABBREVIATION = /\bAT\b/
const AT_TITLE = /außertarif|leitende[rn]?\s+angestellte|direktor|director|prokurist/i

function isAtPosition(node: EmployeeNode | undefined): boolean {
  if (!node) return false
  return (
    (node.grade !== null && node.grade >= AT_MIN_GRADE) || AT_ABBREVIATION.test(node.title) || AT_TITLE.test(node.title)
  )
}

function isFachStructure(node: EmployeeNode | undefined): boolean {
  if (node === undefined || !FACH_STRUCTURE.test(node.title)) return false
  // „Teamleitung“ enthält „leit“, ist aber Fachstruktur: Nur weitere Leitungsbegriffe schließen eine Stelle aus.
  return !LEADERSHIP_TITLE.test(node.title.replace(/teamleit|sachgebietsleit/gi, ''))
}

/** Interne Stellen unter einer Führungskraft, vakante eingeschlossen; Externe zählen nicht. */
function span(node: EmployeeNode | undefined): number {
  return node ? node.children.filter((child) => child.isInternal).length : 0
}

function involvesBr(...nodes: readonly (EmployeeNode | undefined)[]): boolean {
  return nodes.some((node) => node?.isBrRelevant === true)
}

function createFinding(
  rule: GovernanceRuleId,
  message: string,
  nodeIds: string[],
  brRelevant: boolean,
): GovernanceFinding {
  const { severity, source } = GOVERNANCE_RULES[rule]
  return { rule, severity, nodeIds, brRelevant, text: `${message} [${source}].`, source }
}

/** Führungsebene je Stelle mit Unterstellten, gezählt ab der obersten Ebene (angenommen: Bereichsleitung). */
function leadershipLevels(tree: OrgTree): Map<string, number> {
  const levels = new Map<string, number>()
  const walk = (nodes: readonly EmployeeNode[], above: number) => {
    for (const node of nodes) {
      const counts = node.children.length > 0 && !PURELY_TECHNICAL_LEAD.test(node.title) && !BOARD.test(node.title)
      if (counts) levels.set(node.id, above + 1)
      walk(node.children, counts ? above + 1 : above)
    }
  }
  walk(tree, 0)
  return levels
}

/** Ziff. 5.2.3: kritisch (über 15), erhöht (über 10 in Zentral- und Stabsbereichen), gering (unter 5). */
function checkSpans(
  newNodes: readonly EmployeeNode[],
  oldById: ReadonlyMap<string, EmployeeNode>,
  departments: ReadonlyMap<string, string>,
): GovernanceFinding[] {
  const critical: GovernanceFinding[] = []
  const elevated: GovernanceFinding[] = []
  const low: GovernanceFinding[] = []

  for (const node of newNodes) {
    // Der Vorstand ist nicht Gegenstand der Regel-Leitungsspanne.
    if (BOARD.test(node.title)) continue
    const current = span(node)
    if (current === 0) continue

    const old = oldById.get(node.id)
    const previous = span(old) || undefined
    const grewOrNew = previous === undefined || current > previous
    const shrankOrNew = previous === undefined || current < previous
    const involved = involvesBr(node, old)
    const label = nodeLabel(node)
    const unit = `${node.title} ${departments.get(node.id) ?? ''}`

    if (current > SPAN.maximum) {
      if (grewOrNew) {
        critical.push(
          createFinding(
            'LEITUNGSSPANNE_KRITISCH',
            `Kritische Leitungsspanne: ${label} führt ${current} Mitarbeiter ` +
              `(Zulässige Höchstspanne für ausführende Einheiten beträgt max. ${SPAN.maximum})`,
            [node.id],
            involved,
          ),
        )
      }
    } else if (current > SPAN.regular && STAFF_UNIT.test(unit)) {
      if (grewOrNew) {
        elevated.push(
          createFinding(
            'LEITUNGSSPANNE_ERHOEHT',
            `Leitungsspanne erhöht: ${label} führt ${current} Mitarbeiter ` +
              `(Regelspanne beträgt ${SPAN.regular}, in Stäben/Zentralbereichen ${SPAN.minimum} bis ${SPAN.regular})`,
            [node.id],
            involved,
          ),
        )
      }
    } else if (current < SPAN.minimum && !SPECIALIST_UNIT.test(unit)) {
      if (shrankOrNew) {
        low.push(
          createFinding(
            'LEITUNGSSPANNE_GERING',
            `Geringe Leitungsspanne: ${label} führt nur ${current} Mitarbeiter ` +
              `(Mindestspanne in der Regel ${SPAN.minimum} Mitarbeiter, außer Spezialisten-/Stabseinheiten)`,
            [node.id],
            involved,
          ),
        )
      }
    }
  }
  return [...critical, ...elevated, ...low]
}

/** Ziff. 5.2.1: Es wird jeweils die oberste zu tiefe Stelle einer Linie gemeldet. */
function checkLeadershipLevels(
  oldTree: OrgTree,
  newTree: OrgTree,
  oldById: ReadonlyMap<string, EmployeeNode>,
): GovernanceFinding[] {
  const found: GovernanceFinding[] = []
  const oldLevels = leadershipLevels(oldTree)
  const newLevels = leadershipLevels(newTree)

  const walk = (nodes: readonly EmployeeNode[], reported: boolean) => {
    for (const node of nodes) {
      const level = newLevels.get(node.id)
      const before = oldLevels.get(node.id)
      const tooDeep =
        !reported && level !== undefined && level > MAX_LEADERSHIP_LEVELS && (before === undefined || level > before)
      if (tooDeep) {
        found.push(
          createFinding(
            'FUEHRUNGSEBENEN',
            `Zu viele Führungsebenen: Stelle ${nodeLabel(node)} liegt auf Ebene ${level} unter Vorstand ` +
              `(Maximal ${MAX_LEADERSHIP_LEVELS} disziplinarisch-fachliche Führungsebenen zulässig)`,
            [node.id],
            involvesBr(node, oldById.get(node.id)),
          ),
        )
      }
      walk(node.children, reported || tooDeep)
    }
  }
  walk(newTree, false)
  return found
}

/** Ziff. 5.2.4 und 5.2.5: Führungsstruktur an gleicher Stufe, Unterstellung unter eine Fachstruktur. */
function checkReportingLines(
  newNodes: readonly EmployeeNode[],
  oldById: ReadonlyMap<string, EmployeeNode>,
  newById: ReadonlyMap<string, EmployeeNode>,
): GovernanceFinding[] {
  const sameLevel: GovernanceFinding[] = []
  const fachStructure: GovernanceFinding[] = []

  for (const node of newNodes) {
    const parent = node.managerId === null ? undefined : newById.get(node.managerId)
    if (!parent) continue
    const old = oldById.get(node.id)
    const oldParent = old && old.managerId !== null ? oldById.get(old.managerId) : undefined

    // Beide Stellen haben Unterstellte (Führungsstruktur); die Stufe ist näherungsweise der Grade. Fachstruktur wie
    // eine Teamleitung führt nicht disziplinarisch und fällt unter die Regel zur Unterstellung unter eine Fachstruktur.
    if (
      node.children.length > 0 &&
      node.grade !== null &&
      node.grade === parent.grade &&
      !isFachStructure(node) &&
      !isFachStructure(parent)
    ) {
      const unchanged =
        old !== undefined &&
        old.children.length > 0 &&
        old.managerId === node.managerId &&
        old.grade === node.grade &&
        oldParent?.grade === parent.grade
      if (!unchanged) {
        sameLevel.push(
          createFinding(
            'BERICHTSLINIE_GLEICHE_STUFE',
            `Unzulässige Berichtslinie: ${nodeLabel(node)} berichtet an ${nodeLabel(parent)} gleicher Stufe ` +
              '(Führungsstruktur berichtet nicht an gleiche Stufe)',
            [node.id, parent.id],
            involvesBr(node, parent, old),
          ),
        )
      }
    }

    if (isFachStructure(parent)) {
      const unchanged = old !== undefined && old.managerId === node.managerId && isFachStructure(oldParent)
      if (!unchanged) {
        fachStructure.push(
          createFinding(
            'BERICHTSLINIE_FACHSTRUKTUR',
            `${nodeLabel(node)} ist der Fachstruktur ${nodeLabel(parent)} unterstellt ` +
              '(Fachstruktur hat keine Weisungsbefugnis über andere Stellen)',
            [node.id, parent.id],
            involvesBr(node, parent, old),
          ),
        )
      }
    }
  }
  return [...sameLevel, ...fachStructure]
}

/** Ziff. 5.1 Abs. 10: neue AT-Stelle oder geänderter Grade einer AT-Stelle (vorher oder nachher AT). */
function checkGrading(
  newNodes: readonly EmployeeNode[],
  oldById: ReadonlyMap<string, EmployeeNode>,
): GovernanceFinding[] {
  const found: GovernanceFinding[] = []
  for (const node of newNodes) {
    if (!node.isInternal) continue
    const old = oldById.get(node.id)
    const created = !old?.isInternal
    const regraded = old?.isInternal === true && old.grade !== node.grade
    if (!created && !regraded) continue
    if (!isAtPosition(node) && !(regraded && isAtPosition(old))) continue
    found.push(
      createFinding(
        'GRADING_COMMITTEE',
        `Grading-Committee erforderlich: Bei Änderung/Neuschaffung der AT-Stelle ${nodeLabel(node)} ` +
          'ist zwingend das Grading-Committee einzubinden',
        [node.id],
        involvesBr(node, old),
      ),
    )
  }
  return found
}

/** Ziff. 5.1 Abs. 3: Entfallende Stellen gleichen neue aus, nur die Netto-Erhöhung interner Stellen zählt. */
function checkPositionIncrease(
  oldNodes: readonly EmployeeNode[],
  newNodes: readonly EmployeeNode[],
  oldById: ReadonlyMap<string, EmployeeNode>,
): GovernanceFinding[] {
  const newInternal = newNodes.filter((node) => node.isInternal)
  const increase = newInternal.length - oldNodes.filter((node) => node.isInternal).length
  if (increase <= 0) return []

  const created = newInternal.filter((node) => !oldById.get(node.id)?.isInternal)
  return [
    createFinding(
      'PLANSTELLENMEHRUNG',
      `Planstellenmehrung (+${increase} ${increase === 1 ? 'Stelle' : 'Stellen'}): ` +
        'Erfordert zwingend Genehmigung von Personalvorstand und Fachvorstand',
      created.map((node) => node.id),
      involvesBr(...created),
    ),
  ]
}

/**
 * Ziff. 5.1 Abs. 5: MaRisk AT 8.2 bei wesentlichen Änderungen der Aufbauorganisation. Betroffen sind Stellen, die
 * hinzukommen, entfallen oder eine andere Führungskraft erhalten; wesentlich sind mehr als `MARISK_THRESHOLD`.
 */
function checkMaRisk(
  oldNodes: readonly EmployeeNode[],
  newNodes: readonly EmployeeNode[],
  oldById: ReadonlyMap<string, EmployeeNode>,
  newById: ReadonlyMap<string, EmployeeNode>,
): GovernanceFinding[] {
  const affected = [
    ...newNodes.filter((node) => {
      const old = oldById.get(node.id)
      return !old || old.managerId !== node.managerId
    }),
    ...oldNodes.filter((node) => !newById.has(node.id)),
  ]
  if (affected.length <= MARISK_THRESHOLD) return []

  return [
    createFinding(
      'MARISK',
      'MaRisk AT 8.2 Prüfpflicht: Wesentliche Reorganisation erfordert Analyse der Kontrollintensität unter ' +
        'Einbindung von Compliance, Risikocontrolling, Credit Risk Management und Audit',
      affected.map((node) => node.id),
      involvesBr(...affected),
    ),
  ]
}

/**
 * Prüft das SOLL (und dessen Änderungen gegenüber dem IST) gegen die Kompetenzordnung. Die Befunde stehen in der
 * Reihenfolge der Regeln: Leitungsspanne (kritisch, erhöht, gering), Führungsebenen, Berichtslinien, Grading-Committee,
 * Planstellenmehrung, MaRisk. Befunde außerhalb der BR-Zuständigkeit tragen `brRelevant: false`.
 */
export function checkGovernance(oldTree: OrgTree, newTree: OrgTree): GovernanceFinding[] {
  const oldNodes = flattenTree(oldTree)
  const newNodes = flattenTree(newTree)
  const oldById = indexTree(oldTree)
  const newById = indexTree(newTree)

  return [
    ...checkSpans(newNodes, oldById, effectiveDepartments(newTree)),
    ...checkLeadershipLevels(oldTree, newTree, oldById),
    ...checkReportingLines(newNodes, oldById, newById),
    ...checkGrading(newNodes, oldById),
    ...checkPositionIncrease(oldNodes, newNodes, oldById),
    ...checkMaRisk(oldNodes, newNodes, oldById, newById),
  ]
}

/** Anzahl der Warnungen und Hinweise. */
export function countSeverities(findings: readonly GovernanceFinding[]): { warnings: number; infos: number } {
  const warnings = findings.filter((finding) => finding.severity === 'warning').length
  return { warnings, infos: findings.length - warnings }
}

/** Befunde je Stelle, für die Kennzeichnung an den Kacheln. */
export function groupGovernanceByNode(findings: readonly GovernanceFinding[]): Map<string, GovernanceFinding[]> {
  const grouped = new Map<string, GovernanceFinding[]>()
  for (const finding of findings) {
    for (const nodeId of finding.nodeIds) grouped.set(nodeId, [...(grouped.get(nodeId) ?? []), finding])
  }
  return grouped
}
