import type { EmployeeNode, OrgTree } from '../types.ts'
import { displayName, isObsLocation, isVacant, normalizeLocation } from './betrvg.ts'
import { nodeLabel } from './findingText.ts'
import { flattenTree, indexTree } from './tree.ts'

/**
 * Governance-Prüfungen gegen die bankinterne Kompetenzordnung. Sie liefern Hinweise für die Sitzung, blockieren aber
 * nichts und ersetzen keine Prüfung durch Human Resources bzw. Organisation. Die Regeln stehen bewusst gesammelt in
 * dieser Datei, damit sie bei einer neuen Fassung der Kompetenzordnung an einer Stelle angepasst oder entfernt werden
 * können. Fundstellen nennen nur die Ziffer: Dokumentnummer, Version, Stand und Seitenzahlen des internen Dokuments
 * gehören nicht in dieses öffentliche Repository.
 *
 * Daneben prüft `analyzeObsConflicts` die Konzern-Regelungsabrede zwischen der Bank SE und der Service-Gesellschaft
 * (OBS). Deren Konflikte sind Alarme und werden in Oberfläche und Beschlussvorlage gesondert hervorgehoben. Auch dafür
 * gilt: keine Klarnamen der Gesellschaften und kein voller Vertragstitel, nur die Bezeichnungen und Ziffern unten.
 */
export type GovernanceRule =
  | 'FUEHRUNGSEBENEN'
  | 'LEITUNGSSPANNE'
  | 'BERICHTSLINIE'
  | 'PLANSTELLEN'
  | 'GRADING_COMMITTEE'
  | 'MARISK'

/** Konflikte mit der Konzern-Regelungsabrede (Bank SE / Service-Gesellschaft OBS), siehe `analyzeObsConflicts`. */
export type ObsRule = 'OBS_EINGLIEDERUNG' | 'OBS_WEISUNGSLINIE'

export interface GovernanceHint {
  rule: GovernanceRule | ObsRule
  /** Betroffene Stellen: bei Prüfungen je Stelle genau eine, bei übergreifenden Hinweisen alle Anlässe */
  nodeIds: string[]
  /** Mindestens eine betroffene Stelle liegt in der Zuständigkeit des Betriebsrats; OBS-Konflikte betreffen ihn immer */
  brRelevant: boolean
  title: string
  text: string
  /** Fundstelle in der Kompetenzordnung bzw. in der Regelungsabrede */
  source: string
}

/** Höchstzahl disziplinarisch-fachlicher Führungsebenen unter dem Vorstand: Bereichs-, Abteilungs- und Gruppenleitung. */
export const MAX_LEADERSHIP_LEVELS = 3

/** Rahmen der Leitungsspanne: fünf bis zehn bei komplexen Aufgaben, zehn bis fünfzehn in ausführenden Einheiten. */
export const SPAN_RANGE = { min: 5, max: 15 } as const

const DOCUMENT = 'Bankinterne Kompetenzordnung'
const ORGANIZATION_CLAUSE = `${DOCUMENT}, Ziff. 5.1 „Einrichtung und Veränderung von Organisationseinheiten“`

/** Fundstellen der Regeln in der Kompetenzordnung (nur die Ziffer, siehe oben). */
export const GOVERNANCE_SOURCES: Readonly<Record<GovernanceRule, string>> = {
  FUEHRUNGSEBENEN: `${DOCUMENT}, Ziff. 5.2.1 „Führungsebenen“`,
  LEITUNGSSPANNE: `${DOCUMENT}, Ziff. 5.2.3 „Regel-Leitungsspanne“`,
  BERICHTSLINIE: `${DOCUMENT}, Ziff. 5.2.4 „Berichtswesen“`,
  PLANSTELLEN: `${ORGANIZATION_CLAUSE}: Mehrung von Stellen`,
  GRADING_COMMITTEE: `${ORGANIZATION_CLAUSE}: Änderung und Einwertung von AT-Stellen`,
  MARISK: `${ORGANIZATION_CLAUSE}: MaRisk AT 8.2`,
}

/** Kurzbezeichnung der Regelungsabrede in Fundstellen und Alarmtexten (bewusst ohne Klarnamen und vollen Titel). */
const OBS_AGREEMENT = 'Konzern-Regelungsabrede (Matrix- und Weisungsverbot)'

/** Fundstellen der Regeln in der Konzern-Regelungsabrede. */
export const OBS_SOURCES: Readonly<Record<ObsRule, string>> = {
  OBS_EINGLIEDERUNG: `${OBS_AGREEMENT}, Ziff. 1 b)`,
  OBS_WEISUNGSLINIE: `${OBS_AGREEMENT}, Ziff. 1 a)`,
}

/** Bezeichnung des Konflikts in Zusammenfassung, Live-Erkennung und Beschlussvorlage. */
export const OBS_CONFLICT_LABEL = 'Regelungsabrede-Konflikt (OBS Saarbrücken)'

/** Titel und Text des Warnkastens, den Oberfläche und Beschlussvorlage bei einem OBS-Konflikt zeigen. */
export const OBS_NOTICE_TITLE = 'Rechtlicher Sonderprüfhinweis'
export const OBS_NOTICE_TEXT =
  `Konflikt mit der ${OBS_AGREEMENT} zwischen Bank SE und Service-Gesellschaft (OBS, Saarbrücken). Das Gremium muss ` +
  'die Trennung der Gesellschaften und das Matrixverbot gem. Ziff. 1 der Vereinbarung einfordern.'

/** Teams und Sachgebiete beschränken sich auf fachliche Führung und bilden keine Führungsebene. */
const PURELY_TECHNICAL_LEAD = /team|sachgebiet/i
const BOARD = /vorstand/i

/** Längere Aufzählungen von Stellen werden nach so vielen Einträgen gekürzt. */
const LISTED = 8

const gradeText = (grade: number | null) => (grade === null ? 'ohne Grade' : `G${grade}`)

function list(ids: readonly string[]): string {
  return ids.length > LISTED ? `${ids.slice(0, LISTED).join(', ')} u. a.` : ids.join(', ')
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

/** Interne Stellen unter einer Führungskraft, vakante eingeschlossen. */
function span(node: EmployeeNode | undefined): number {
  return node ? node.children.filter((child) => child.isInternal).length : 0
}

function isBrRelevant(...nodes: readonly (EmployeeNode | undefined)[]): boolean {
  return nodes.some((node) => node?.isBrRelevant === true)
}

/**
 * Prüft den SOLL-Zustand gegen die Kompetenzordnung. Gemeldet wird nur, was die Reorganisation herbeiführt oder
 * verschlechtert; Abweichungen, die schon im IST bestanden, bleiben außen vor.
 *
 * - Ziff. 5.2.1: mehr als drei Führungsebenen unter dem Vorstand
 * - Ziff. 5.2.3: Leitungsspanne außerhalb von 5 bis 15
 * - Ziff. 5.2.4: Führungsstelle berichtet an eine Führungsstelle gleicher Stufe
 * - Ziff. 5.1: Mehrung von Planstellen, Grading-Committee bei geänderten Stellen, MaRisk AT 8.2 bei Änderungen der
 *   Aufbauorganisation
 *
 * Die Prüfungen arbeiten mit Näherungen: Die oberste Ebene des Organigramms gilt als Bereichsleitung, die Stufe
 * ergibt sich aus dem Grade, die Führungsstruktur aus unterstellten Stellen, AT-Stellen sind nicht erkennbar.
 */
export function analyzeGovernance(oldTree: OrgTree, newTree: OrgTree): GovernanceHint[] {
  const oldNodes = flattenTree(oldTree)
  const newNodes = flattenTree(newTree)
  const oldById = indexTree(oldTree)
  const newById = indexTree(newTree)
  const hints: GovernanceHint[] = []

  // Ziff. 5.2.1: Es wird jeweils die oberste zu tiefe Stelle einer Linie gemeldet.
  const oldLevels = leadershipLevels(oldTree)
  const newLevels = leadershipLevels(newTree)
  const checkLevels = (nodes: readonly EmployeeNode[], reported: boolean) => {
    for (const node of nodes) {
      const level = newLevels.get(node.id)
      const before = oldLevels.get(node.id)
      const tooDeep =
        !reported && level !== undefined && level > MAX_LEADERSHIP_LEVELS && (before === undefined || level > before)
      if (tooDeep) {
        hints.push({
          rule: 'FUEHRUNGSEBENEN',
          nodeIds: [node.id],
          brRelevant: isBrRelevant(node, oldById.get(node.id)),
          title: `${nodeLabel(node)}: ${level}. Führungsebene`,
          text:
            `Die Kompetenzordnung sieht höchstens ${MAX_LEADERSHIP_LEVELS} disziplinarisch-fachliche Führungsebenen unter ` +
            'dem Vorstand vor (Bereichs-, Abteilungs- und Gruppenleitung); Teams und Sachgebiete beschränken sich auf ' +
            'fachliche Führung. Angenommen ist, dass die oberste Ebene des Organigramms die Bereichsleitung ist; ' +
            'Stellen mit „Team“ oder „Sachgebiet“ in der Bezeichnung zählen nicht als Ebene. ' +
            'Die zusätzliche Führungsebene mit dem Arbeitgeber klären.',
          source: GOVERNANCE_SOURCES.FUEHRUNGSEBENEN,
        })
      }
      checkLevels(node.children, reported || tooDeep)
    }
  }
  checkLevels(newTree, false)

  for (const node of newNodes) {
    if (node.children.length === 0) continue
    const old = oldById.get(node.id)

    // Ziff. 5.2.3: Nur Verschlechterungen und neue Führungsstellen außerhalb des Rahmens werden gemeldet.
    const current = span(node)
    const previous = span(old) || undefined
    const tooWide = current > SPAN_RANGE.max && (previous === undefined || current > previous)
    const tooNarrow = current > 0 && current < SPAN_RANGE.min && (previous === undefined || current < previous)
    if (tooWide || tooNarrow) {
      hints.push({
        rule: 'LEITUNGSSPANNE',
        nodeIds: [node.id],
        brRelevant: isBrRelevant(node, old),
        title: `${nodeLabel(node)}: ${current} Unterstellte (bisher ${previous ?? 'keine'})`,
        text:
          `Die Leitungsspanne liegt ${tooWide ? 'über' : 'unter'} dem Rahmen von ${SPAN_RANGE.min} bis ${SPAN_RANGE.max}: ` +
          'Regel sind zehn Mitarbeiter, bei unterschiedlichen und komplexen Aufgaben (z. B. Zentralbereiche, Stabseinheiten) ' +
          'fünf bis zehn, in ausführenden Einheiten zehn bis fünfzehn. Gezählt sind interne Stellen einschließlich vakanter. ' +
          `Die Spanne mit dem Arbeitgeber erörtern${tooWide ? ' (Arbeitsbelastung, §§ 90, 92 BetrVG)' : ''}.`,
        source: GOVERNANCE_SOURCES.LEITUNGSSPANNE,
      })
    }

    // Ziff. 5.2.4: Führungsstruktur (Stelle mit Unterstellten) berichtet nicht an Führungsstruktur gleicher Stufe.
    const parent = node.managerId === null ? undefined : newById.get(node.managerId)
    if (parent && node.grade !== null && parent.grade !== null && node.grade >= parent.grade) {
      const oldParent = old && old.managerId !== null ? oldById.get(old.managerId) : undefined
      const unchanged =
        old !== undefined &&
        old.children.length > 0 &&
        old.managerId === node.managerId &&
        old.grade === node.grade &&
        oldParent?.grade === parent.grade
      if (!unchanged) {
        hints.push({
          rule: 'BERICHTSLINIE',
          nodeIds: [node.id],
          brRelevant: isBrRelevant(node, parent, old),
          title: `${nodeLabel(node)} berichtet an ${nodeLabel(parent)}`,
          text:
            `Beide Stellen haben Unterstellte (Führungsstruktur) bei Grade ${node.grade} gegenüber Grade ${parent.grade}. ` +
            'Laut Kompetenzordnung berichtet Führungsstruktur nicht an Führungsstruktur gleicher Stufe; ein sachlicher ' +
            'Grund (Sonderaufgaben) kann die Abweichung rechtfertigen. Die Stufe ist hier näherungsweise aus dem ' +
            'Grade abgeleitet, die Berichtslinie mit dem Arbeitgeber klären.',
          source: GOVERNANCE_SOURCES.BERICHTSLINIE,
        })
      }
    }
  }

  // Ziff. 5.1: Mehrung von Planstellen. Entfallende Stellen gleichen neue aus, nur die Netto-Erhöhung zählt.
  const oldInternal = oldNodes.filter((node) => node.isInternal)
  const newInternal = newNodes.filter((node) => node.isInternal)
  const created = newInternal.filter((node) => !oldById.get(node.id)?.isInternal)
  if (newInternal.length > oldInternal.length) {
    hints.push({
      rule: 'PLANSTELLEN',
      nodeIds: created.map((node) => node.id),
      brRelevant: isBrRelevant(...created),
      title: `Planstellen: ${oldInternal.length} → ${newInternal.length} (+${newInternal.length - oldInternal.length})`,
      text:
        'Eine Mehrung der Planstellen erfordert eine Entscheidung des Vorstands (zwingend Personalvorstand und ' +
        'Fachvorstand) und ist nur im Rahmen der genehmigten Budgets für Stellen und Kosten möglich; bei einer Verlagerung ' +
        `aus einem anderen Bereich mit Budgetübertragung liegt keine Mehrung vor. Neue Stellen: ${list(created.map((node) => node.id))}. ` +
        'Nachweis der Genehmigung vom Arbeitgeber anfordern.',
      source: GOVERNANCE_SOURCES.PLANSTELLEN,
    })
  }

  // Ziff. 5.1: Grading-Committee. AT-Stellen sind aus den Daten nicht erkennbar, deshalb gilt der Hinweis allen
  // neuen Stellen sowie Stellen mit geändertem Grade oder geänderter Funktion.
  const regraded: { node: EmployeeNode; reason: string }[] = []
  for (const node of newInternal) {
    const old = oldById.get(node.id)
    if (!old?.isInternal) regraded.push({ node, reason: 'neue Stelle' })
    else if (old.grade !== node.grade) regraded.push({ node, reason: `${gradeText(old.grade)} → ${gradeText(node.grade)}` })
    else if (old.title.trim() !== node.title.trim()) regraded.push({ node, reason: 'Funktion geändert' })
  }
  if (regraded.length > 0) {
    const affected = regraded.map(({ node, reason }) => `${node.id} (${reason})`)
    hints.push({
      rule: 'GRADING_COMMITTEE',
      nodeIds: regraded.map(({ node }) => node.id),
      brRelevant: isBrRelevant(...regraded.map(({ node }) => node)),
      title: `Grading-Committee: ${regraded.length} ${regraded.length === 1 ? 'Stelle' : 'Stellen'} mit neuer oder geänderter Einwertung`,
      text:
        'Bei einer tatsächlichen Änderung von AT-Stellen und der Einwertung neuer AT-Stellen ist immer das ' +
        'Grading-Committee (über den Bereich Human Resources) einzubeziehen und der Mapping-Prozess zu starten. ' +
        `Ob AT-Stellen betroffen sind, ist anhand der Eingruppierung zu klären. Betroffen: ${list(affected)}.`,
      source: GOVERNANCE_SOURCES.GRADING_COMMITTEE,
    })
  }

  // Ziff. 5.1: MaRisk AT 8.2 gilt vor wesentlichen Veränderungen der Aufbauorganisation, hier: Stellen kommen hinzu,
  // entfallen oder erhalten eine andere Führungskraft.
  const restructured = [
    ...newNodes.filter((node) => {
      const old = oldById.get(node.id)
      return !old || old.managerId !== node.managerId
    }),
    ...oldNodes.filter((node) => !newById.has(node.id)),
  ]
  if (restructured.length > 0) {
    hints.push({
      rule: 'MARISK',
      nodeIds: restructured.map((node) => node.id),
      brRelevant: isBrRelevant(...restructured),
      title: 'MaRisk AT 8.2: Auswirkungen auf Kontrollverfahren prüfen',
      text:
        'Vor wesentlichen Veränderungen der Aufbau- und Ablauforganisation sind die Auswirkungen auf Kontrollverfahren ' +
        'und Kontrollintensität zu analysieren (MaRisk AT 8.2). Laut Kompetenzordnung beurteilt der ' +
        'Bereichsleiter, ob wesentliche Auswirkungen bestehen, und bezieht Compliance, Finance (Risiko-Controlling), ' +
        'Credit Risk Management und Audit ein; das Ergebnis geht dem zuständigen Vorstandsmitglied schriftlich zu. ' +
        `Nachweis der Beurteilung anfordern. Betroffene Stellen: ${list(restructured.map((node) => node.id))}.`,
      source: GOVERNANCE_SOURCES.MARISK,
    })
  }

  return hints
}

/** Standort für extern geführte Stellen ohne nähere Angabe; solche Stellen zählen nicht als Stelle der Bank. */
const EXTERNAL_LOCATION = 'EXT'

/** „P007 Gregor Exempel“ bzw. „P009 (vakant)“: Stelle in den Alarmtexten. */
function positionName(node: EmployeeNode): string {
  return isVacant(node) ? `${node.id} (vakant)` : `${node.id} ${displayName(node)}`
}

/** Stelle der Bank im Sinne der Regelungsabrede: weder bei der OBS noch an einem nicht näher bestimmten externen Standort. */
function isBankPosition(node: EmployeeNode): boolean {
  const location = normalizeLocation(node.location)
  return location !== '' && !isObsLocation(location) && location !== EXTERNAL_LOCATION
}

/**
 * Prüft den SOLL-Zustand gegen die Konzern-Regelungsabrede zwischen der Bank SE und der Service-Gesellschaft (OBS).
 * Anders als die Kompetenzordnung gilt sie unabhängig von Änderungen und von der BR-Zuständigkeit: Jede Stelle am
 * OBS-Standort (Saarbrücken) im Organigramm der Bank SE und jede Berichtslinie zwischen OBS und Bank ist ein Konflikt.
 * Die Konflikte betreffen den Betriebsrat stets (`brRelevant`), auch wenn die OBS-Stelle selbst außerhalb seiner
 * Zuständigkeit liegt.
 *
 * - Ziff. 1 b): Stelle der OBS im Organigramm der Bank SE (`OBS_EINGLIEDERUNG`, eine Meldung je Stelle)
 * - Ziff. 1 a): Berichtslinie zwischen einer Stelle der Bank und einer OBS-Stelle in beide Richtungen
 *   (`OBS_WEISUNGSLINIE`, eine Meldung je Linie, Führungskraft zuerst)
 */
export function analyzeObsConflicts(newTree: OrgTree): GovernanceHint[] {
  const nodes = flattenTree(newTree)
  const byId = indexTree(newTree)
  const conflicts: GovernanceHint[] = []

  for (const node of nodes) {
    if (!isObsLocation(node.location)) continue
    conflicts.push({
      rule: 'OBS_EINGLIEDERUNG',
      nodeIds: [node.id],
      brRelevant: true,
      title: `${positionName(node)}: Eingliederung in das Organigramm der Bank SE`,
      text:
        '🚨 Unzulässige gesellschaftsübergreifende Eingliederung: Stelle ' +
        `${positionName(node)} aus Saarbrücken (OBS) darf nicht im Organigramm der Bank SE abgebildet werden ` +
        `[Ziff. 1 b) ${OBS_AGREEMENT}].`,
      source: OBS_SOURCES.OBS_EINGLIEDERUNG,
    })
  }

  for (const node of nodes) {
    const manager = node.managerId === null ? undefined : byId.get(node.managerId)
    if (!manager) continue
    const crossing =
      (isObsLocation(manager.location) && isBankPosition(node)) || (isBankPosition(manager) && isObsLocation(node.location))
    if (!crossing) continue
    conflicts.push({
      rule: 'OBS_WEISUNGSLINIE',
      nodeIds: [manager.id, node.id],
      brRelevant: true,
      title: `Berichtslinie ${manager.id} → ${node.id}`,
      text:
        '🚨 Verstoß gegen Weisungsverbot / Matrixverbot: Berichtslinie zwischen ' +
        `${manager.id} (${normalizeLocation(manager.location)}) und ${node.id} (${normalizeLocation(node.location)}) ` +
        'unzulässig. Es existiert keine Matrixorganisation; fachliche und disziplinarische Weisungen sind ' +
        `gesellschaftsfremd unzulässig [Ziff. 1 a) ${OBS_AGREEMENT}].`,
      source: OBS_SOURCES.OBS_WEISUNGSLINIE,
    })
  }

  return conflicts
}
