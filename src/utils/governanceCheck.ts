import type {
  EmployeeNode,
  GovernanceFinding,
  GovernanceRuleId,
  GovernanceSeverity,
  OrgTree,
  StructureRole,
} from '../types.ts'
import { TEXTS } from '../i18n/areas/governance.ts'
import { formatFteFor, formatPercentFor } from '../i18n/format.ts'
import type { Locale } from '../i18n/locale.ts'
import { nodeLabel, positionName } from './findingText.ts'
import { sumFte } from './fte.ts'
import { getNodeOccupants, occupancyOf, positionCapacityOf } from './occupancy.ts'
import { LEADERSHIP_LEVELS, structureRoleOf } from './structureRole.ts'
import { effectiveDepartments, flattenTree, indexTree } from './tree.ts'

/**
 * Prüfung des SOLL-Zustands und der geplanten Änderungen gegen die bankinterne Kompetenzordnung. Die Befunde sind
 * Warnungen oder Hinweise für die Sitzung: Sie sperren weder Bearbeiten und Drag & Drop noch Exporte und ersetzen keine
 * Prüfung durch Human Resources bzw. Organisation. Jeder Befund nennt seine Fundstelle in eckigen Klammern. Die Texte der
 * Befunde stehen in `i18n/areas/governance.ts` in Deutsch, Englisch und Französisch; die Beschlussvorlage und alle anderen
 * Dokumente verwenden immer die deutschen.
 *
 * Die Regeln stehen bewusst gesammelt in dieser Datei, damit sie bei einer neuen Fassung der Kompetenzordnung an einer
 * Stelle angepasst oder entfernt werden können. Fundstellen nennen nur Ziffer und Absatz: Klarnamen, Dokumentnummer,
 * Version, Stand und Seitenzahlen des internen Dokuments gehören nicht in dieses öffentliche Repository.
 *
 * Leitungsspanne, Führungsebenen und Berichtslinien melden nur, was die Reorganisation herbeiführt oder verschlechtert;
 * Abweichungen, die schon im IST bestanden, bleiben außen vor. Die Leitungsspanne zählt Köpfe, nicht Kacheln und nicht
 * FTE: Eine Teilzeitkraft ist ein ganzer Mitarbeiter. Die Stellenkapazität (Ziff. 6: höchstens 1,0 FTE je Stelle) meldet
 * eine Überbelegung, die die Reorganisation herbeiführt oder vergrößert. Führungsebenen und Berichtslinien richten sich nach der
 * Strukturrolle der Stellen (Bereichs-, Abteilungs-, Gruppen-, Team-/Sachgebietsleitung, Fachstruktur, Vorstand): Sie
 * steht im Datensatz oder wird aus der Stellenbezeichnung erkannt (siehe structureRole.ts). Ist sie unbekannt, bleibt es
 * bei Näherungen: Die oberste Ebene des Organigramms gilt als Bereichsleitung, die Stufe ergibt sich aus dem Grade,
 * Führungsstruktur aus unterstellten Stellen. Die Passung der Rolle zur Ebene der Führungskraft (Regel
 * `BERICHTSLINIE_EBENE`) gilt nur, wenn beide Rollen bekannt sind. Die Rolle einer Stelle ändert sich beim Umhängen nie von
 * selbst: Eine Abweichung bleibt sichtbar, statt stillschweigend überschrieben zu werden. Zentral-, Stabs- und
 * Spezialisteneinheiten sowie AT-Stellen werden an Stellenbezeichnung, Abteilung und Grade erkannt (Muster unten).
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

const GERMAN = TEXTS.de

/**
 * Gewicht und Fundstellen (deutsch) der Regeln. Der Befund hängt die Fundstelle in eckigen Klammern an seinen Text; in
 * einer anderen Sprache nennt er die Fundstelle dieser Sprache (siehe `i18n/areas/governance.ts`).
 */
export const GOVERNANCE_RULES: Readonly<Record<GovernanceRuleId, { severity: GovernanceSeverity; source: string }>> = {
  LEITUNGSSPANNE_KRITISCH: { severity: 'warning', source: GERMAN.sources.LEITUNGSSPANNE_KRITISCH },
  LEITUNGSSPANNE_ERHOEHT: { severity: 'warning', source: GERMAN.sources.LEITUNGSSPANNE_ERHOEHT },
  LEITUNGSSPANNE_GERING: { severity: 'info', source: GERMAN.sources.LEITUNGSSPANNE_GERING },
  FUEHRUNGSEBENEN: { severity: 'warning', source: GERMAN.sources.FUEHRUNGSEBENEN },
  BERICHTSLINIE_TEAMLEITUNG: { severity: 'warning', source: GERMAN.sources.BERICHTSLINIE_TEAMLEITUNG },
  BERICHTSLINIE_GLEICHE_STUFE: { severity: 'warning', source: GERMAN.sources.BERICHTSLINIE_GLEICHE_STUFE },
  BERICHTSLINIE_FACHSTRUKTUR: { severity: 'warning', source: GERMAN.sources.BERICHTSLINIE_FACHSTRUKTUR },
  BERICHTSLINIE_REIHENFOLGE: { severity: 'warning', source: GERMAN.sources.BERICHTSLINIE_REIHENFOLGE },
  BERICHTSLINIE_EBENE: { severity: 'warning', source: GERMAN.sources.BERICHTSLINIE_EBENE },
  STELLENKAPAZITAET: { severity: 'warning', source: GERMAN.sources.STELLENKAPAZITAET },
  GRADING_COMMITTEE: { severity: 'info', source: GERMAN.sources.GRADING_COMMITTEE },
  PLANSTELLENMEHRUNG: { severity: 'info', source: GERMAN.sources.PLANSTELLENMEHRUNG },
  MARISK: { severity: 'info', source: GERMAN.sources.MARISK },
}

/** Bezeichnungen des Gewichts (deutsch); `severityLabel` liefert sie in der Sprache der Oberfläche. */
export const SEVERITY_LABELS: Readonly<Record<GovernanceSeverity, string>> = GERMAN.severity

/** Bezeichnung des Gewichts eines Befunds („Warnung“, „Hinweis“) in der Sprache. */
export function severityLabel(severity: GovernanceSeverity, locale: Locale = 'de'): string {
  return TEXTS[locale].severity[severity]
}

/** Bezeichnung des Gewichts mit Doppelpunkt vor dem Befundtext; im Französischen steht davor ein geschütztes Leerzeichen. */
export function severityPrefix(severity: GovernanceSeverity, locale: Locale = 'de'): string {
  return `${severityLabel(severity, locale)}${locale === 'fr' ? '\u00A0' : ''}:`
}

/** Rückmeldung nach dem Umhängen oder Bearbeiten, wenn die Strukturrolle nicht zur neuen Führungsebene passt. */
export const LEVEL_MISFIT_NOTICE = GERMAN.levelMisfitNotice

/** Die Rückmeldung `LEVEL_MISFIT_NOTICE` in der Sprache der Oberfläche. */
export function levelMisfitNotice(locale: Locale = 'de'): string {
  return TEXTS[locale].levelMisfitNotice
}

/**
 * Ohne bekannte Strukturrolle: Teams und Sachgebiete beschränken sich auf fachliche Führung und bilden keine
 * Führungsebene.
 */
const PURELY_TECHNICAL_LEAD = /team|sachgebiet/i

/** Rollen ohne disziplinarische Führung unter dem Vorstand: Die Regel-Leitungsspanne gilt für sie nicht. */
const NON_LEADING_ROLES: ReadonlySet<StructureRole> = new Set(['vorstand', 'teamleitung', 'fachstruktur'])

/** Zentral- und Stabsbereiche: Regelspanne fünf bis zehn. Erkannt an Stellenbezeichnung oder Abteilung. */
export const STAFF_UNIT = /zentral|central|(?:^|[^a-zäöüß])stab(?!il)|stab\b|\bstaff\b/i

/** Spezialisten- und Stabseinheiten: Die Mindestspanne gilt in der Regel nicht. Erkannt wie `STAFF_UNIT`. */
export const SPECIALIST_UNIT = /(?:^|[^a-zäöüß])stab(?!il)|stab\b|spezialist|specialist|expert/i

/** AT-Stellen (Ziff. 5.1 Abs. 10): ab `AT_MIN_GRADE` oder an der Bezeichnung erkannt. */
const AT_ABBREVIATION = /\bAT\b/
const AT_TITLE = /außertarif|leitende[rn]?\s+angestellte|direktor|director|prokurist/i

function isAtPosition(node: EmployeeNode | undefined): boolean {
  if (!node) return false
  return (
    (node.grade !== null && node.grade >= AT_MIN_GRADE) || AT_ABBREVIATION.test(node.title) || AT_TITLE.test(node.title)
  )
}

/** Führungsebene der Strukturrolle (Bereichsleitung 1 bis Gruppenleitung 3); `undefined`, wenn die Rolle unbekannt ist oder keine Ebene bildet. */
function roleLevel(node: EmployeeNode): number | undefined {
  const role = structureRoleOf(node)
  return role === undefined ? undefined : LEADERSHIP_LEVELS[role]
}

function roleLabel(node: EmployeeNode, locale: Locale): string {
  const role = structureRoleOf(node)
  const texts = TEXTS[locale]
  return role === undefined ? texts.unknownRole : texts.roles[role]
}

/** Interne Köpfe einer Stelle: eine vakante interne Stelle zählt als einer, sonst jede interne Person. */
function internalHeads(node: EmployeeNode): number {
  const occupants = getNodeOccupants(node)
  if (occupants.length === 0) return node.isInternal ? 1 : 0
  return occupants.filter((occupant) => occupant.isInternal).length
}

/**
 * Interne Mitarbeitende (Köpfe) unter einer Führungskraft, vakante Stellen eingeschlossen; Externe zählen nicht. Die
 * Leitungsspanne (Ziff. 5.2.3) zählt Köpfe: Auch eine Teilzeitkraft ist ein ganzer Mitarbeiter, nicht ein Bruchteil FTE.
 */
function span(node: EmployeeNode | undefined): number {
  return node ? node.children.reduce((sum, child) => sum + internalHeads(child), 0) : 0
}

/** Arbeitszeitanteile der Mitarbeitenden aus `span` in FTE; eine vakante Stelle zählt mit ihrer Kapazität. */
function spanFte(node: EmployeeNode): number {
  return sumFte(
    node.children.flatMap((child) => {
      const occupants = getNodeOccupants(child)
      if (occupants.length === 0) return child.isInternal ? [positionCapacityOf(child)] : []
      return occupants.filter((occupant) => occupant.isInternal).map((occupant) => occupant.fte)
    }),
  )
}

/**
 * Umfang der Leitungsspanne im Befundtext: „16 Mitarbeiter“; ist Teilzeit im Spiel, zusätzlich die FTE:
 * „16 Mitarbeitende (12,4 FTE)“.
 */
function staffText(heads: number, fte: number, locale: Locale): string {
  const texts = TEXTS[locale].staff
  return fte === heads ? texts.heads(heads) : texts.headsWithFte(heads, formatFteFor(fte, locale))
}

function involvesBr(...nodes: readonly (EmployeeNode | undefined)[]): boolean {
  return nodes.some((node) => node?.isBrRelevant === true)
}

function createFinding(
  rule: GovernanceRuleId,
  message: string,
  nodeIds: string[],
  brRelevant: boolean,
  locale: Locale,
): GovernanceFinding {
  const { severity } = GOVERNANCE_RULES[rule]
  const source = TEXTS[locale].sources[rule]
  return { rule, severity, nodeIds, brRelevant, text: `${message} [${source}].`, source }
}

/**
 * Führungsebene einer Stelle, die disziplinarisch führt (mit Unterstellten): Bei bekannter Strukturrolle ergibt sie sich
 * aus der Rolle (Bereichsleitung 1 bis Gruppenleitung 3), sonst aus der Tiefe unter der nächsthöheren Führungsstelle
 * (`above`), wobei die oberste Ebene als Bereichsleitung gilt. Team-/Sachgebietsleitung, Fachstruktur und Vorstand
 * bilden keine Ebene.
 */
function leadershipLevel(node: EmployeeNode, above: number): number | undefined {
  if (node.children.length === 0) return undefined
  const role = structureRoleOf(node)
  if (role !== undefined) return LEADERSHIP_LEVELS[role]
  return PURELY_TECHNICAL_LEAD.test(node.title) ? undefined : above + 1
}

/** Führungsebene je Stelle, die disziplinarisch führt, siehe `leadershipLevel`. */
function leadershipLevels(tree: OrgTree): Map<string, number> {
  const levels = new Map<string, number>()
  const walk = (nodes: readonly EmployeeNode[], above: number) => {
    for (const node of nodes) {
      const level = leadershipLevel(node, above)
      if (level !== undefined) levels.set(node.id, level)
      walk(node.children, level ?? above)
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
  locale: Locale,
): GovernanceFinding[] {
  const critical: GovernanceFinding[] = []
  const elevated: GovernanceFinding[] = []
  const low: GovernanceFinding[] = []
  const texts = TEXTS[locale].rules

  for (const node of newNodes) {
    // Vorstand, Team-/Sachgebietsleitung und Fachstruktur führen nicht disziplinarisch: Die Regel-Leitungsspanne gilt
    // nicht für sie. Unterstellte Stellen unter einer Team-/Sachgebietsleitung oder Fachstruktur meldet die Regel dazu.
    const role = structureRoleOf(node)
    if (role !== undefined && NON_LEADING_ROLES.has(role)) continue
    const current = span(node)
    if (current === 0) continue

    const old = oldById.get(node.id)
    const previous = span(old) || undefined
    const grewOrNew = previous === undefined || current > previous
    const shrankOrNew = previous === undefined || current < previous
    const involved = involvesBr(node, old)
    const label = nodeLabel(node, locale)
    const staff = staffText(current, spanFte(node), locale)
    const unit = `${node.title} ${departments.get(node.id) ?? ''}`

    if (current > SPAN.maximum) {
      if (grewOrNew) {
        critical.push(
          createFinding(
            'LEITUNGSSPANNE_KRITISCH',
            texts.spanCritical(label, staff, SPAN.maximum),
            [node.id],
            involved,
            locale,
          ),
        )
      }
    } else if (current > SPAN.regular && STAFF_UNIT.test(unit)) {
      if (grewOrNew) {
        elevated.push(
          createFinding(
            'LEITUNGSSPANNE_ERHOEHT',
            texts.spanElevated(label, staff, SPAN.regular, SPAN.minimum),
            [node.id],
            involved,
            locale,
          ),
        )
      }
    } else if (current < SPAN.minimum && !SPECIALIST_UNIT.test(unit)) {
      if (shrankOrNew) {
        low.push(
          createFinding(
            'LEITUNGSSPANNE_GERING',
            texts.spanLow(label, staff, SPAN.minimum),
            [node.id],
            involved,
            locale,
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
  locale: Locale,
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
            TEXTS[locale].rules.levels(nodeLabel(node, locale), level, MAX_LEADERSHIP_LEVELS),
            [node.id],
            involvesBr(node, oldById.get(node.id)),
            locale,
          ),
        )
      }
      walk(node.children, reported || tooDeep)
    }
  }
  walk(newTree, false)
  return found
}

/**
 * Ziff. 5.2.1 & 5.2.5 (Team-/Sachgebietsleitung) und Ziff. 5.2.4 (Fachstruktur): Eine Stelle ohne disziplinarische
 * Führung hat unterstellte interne Stellen. Gemeldet wird je Stelle, wenn die Reorganisation das herbeiführt (neue Stelle,
 * neue Rolle, vorher keine Unterstellten) oder die Zahl der Unterstellten erhöht. Externe zählen nicht mit: Für sie gibt
 * es keine disziplinarische Personalverantwortung.
 */
function checkRoleLeads(
  role: 'teamleitung' | 'fachstruktur',
  rule: GovernanceRuleId,
  describe: (node: EmployeeNode) => string,
  newNodes: readonly EmployeeNode[],
  oldById: ReadonlyMap<string, EmployeeNode>,
  locale: Locale,
): GovernanceFinding[] {
  const found: GovernanceFinding[] = []
  for (const node of newNodes) {
    if (structureRoleOf(node) !== role) continue
    const old = oldById.get(node.id)
    const previous = old !== undefined && structureRoleOf(old) === role ? span(old) : 0
    const current = span(node)
    if (current === 0 || current <= previous) continue
    found.push(createFinding(rule, describe(node), [node.id], involvesBr(node, old), locale))
  }
  return found
}

/**
 * Berichtslinien (Stelle → Führungskraft), die gegen eine Regel verstoßen. Eine Linie, die schon im IST gegen dieselbe
 * Regel verstieß, bleibt außen vor: Sie ist keine Folge der Reorganisation.
 */
function checkLines(
  rule: GovernanceRuleId,
  violates: (node: EmployeeNode, manager: EmployeeNode) => boolean,
  describe: (node: EmployeeNode, manager: EmployeeNode) => string,
  newNodes: readonly EmployeeNode[],
  oldById: ReadonlyMap<string, EmployeeNode>,
  newById: ReadonlyMap<string, EmployeeNode>,
  locale: Locale,
): GovernanceFinding[] {
  const found: GovernanceFinding[] = []
  for (const node of newNodes) {
    const manager = node.managerId === null ? undefined : newById.get(node.managerId)
    if (!manager || !violates(node, manager)) continue
    const old = oldById.get(node.id)
    const oldManager = old && old.managerId !== null ? oldById.get(old.managerId) : undefined
    if (old && oldManager && old.managerId === node.managerId && violates(old, oldManager)) continue
    found.push(createFinding(rule, describe(node, manager), [node.id, manager.id], involvesBr(node, manager, old), locale))
  }
  return found
}

/**
 * Ziff. 5.2.4: Eine Führungsstelle berichtet an eine Führungsstelle gleicher Stufe. Mit bekannten Strukturrollen ist das
 * Bereichs- an Bereichsleitung, Abteilungs- an Abteilungsleitung und Gruppen- an Gruppenleitung, unabhängig vom Grade.
 * Ist eine Rolle unbekannt, gilt die Näherung: Beide Stellen haben Unterstellte (Führungsstruktur) und denselben Grade.
 * Team-/Sachgebietsleitung, Fachstruktur und Vorstand führen nicht disziplinarisch; für sie gelten andere Regeln.
 */
function reportsToSameLevel(node: EmployeeNode, manager: EmployeeNode): boolean {
  const nodeLevel = roleLevel(node)
  const managerLevel = roleLevel(manager)
  if (nodeLevel !== undefined && managerLevel !== undefined) return nodeLevel === managerLevel
  const nodeNonLeading = structureRoleOf(node) !== undefined && nodeLevel === undefined
  const managerNonLeading = structureRoleOf(manager) !== undefined && managerLevel === undefined
  if (nodeNonLeading || managerNonLeading) return false
  return node.children.length > 0 && node.grade !== null && node.grade === manager.grade
}

/** Ziff. 5.2.1: Eine höhere Führungsebene ist einer niedrigeren unterstellt, z. B. Abteilungsleitung unter Gruppenleitung. */
function reportsAgainstOrder(node: EmployeeNode, manager: EmployeeNode): boolean {
  const nodeLevel = roleLevel(node)
  const managerLevel = roleLevel(manager)
  return nodeLevel !== undefined && managerLevel !== undefined && nodeLevel < managerLevel
}

/**
 * Ziff. 5.2.1 und 5.2.4: Die Rolle einer Stelle muss zur Ebene ihrer Führungskraft passen. Unmittelbar unter dem Vorstand
 * stehen Bereichsleitungen, unter einer Bereichsleitung Abteilungsleitungen, unter einer Abteilungsleitung Gruppen- und
 * Teamleitungen; Fachstruktur (Stäbe, Referenten, Fachexperten) passt unter jede Führungskraft. Je Führungsrolle stehen
 * hier die Rollen, die eine Ebene überspringen, und die erwartete Ebene. Gleiche Stufe und umgekehrte Reihenfolge melden
 * eigene Regeln (`reportsToSameLevel`, `reportsAgainstOrder`).
 */
const LEVEL_FIT: Readonly<
  Partial<
    Record<
      StructureRole,
      { skipping: readonly StructureRole[]; expected: StructureRole; manager: 'vorstand' | 'bereichsleitung' }
    >
  >
> = {
  vorstand: {
    skipping: ['abteilungsleitung', 'gruppenleitung', 'teamleitung'],
    expected: 'bereichsleitung',
    manager: 'vorstand',
  },
  bereichsleitung: {
    skipping: ['gruppenleitung', 'teamleitung'],
    expected: 'abteilungsleitung',
    manager: 'bereichsleitung',
  },
}

/**
 * Befundtext, wenn die Rolle der Stelle eine Ebene unter ihrer Führungskraft überspringt (`LEVEL_FIT`); sonst
 * `undefined`. Ist eine der beiden Rollen unbekannt, wird nichts gemeldet.
 */
function skippedLevelText(node: EmployeeNode, manager: EmployeeNode, locale: Locale): string | undefined {
  const role = structureRoleOf(node)
  const managerRole = structureRoleOf(manager)
  if (role === undefined || managerRole === undefined) return undefined
  const fit = LEVEL_FIT[managerRole]
  if (!fit?.skipping.includes(role)) return undefined
  const texts = TEXTS[locale]
  const roleName = role === 'teamleitung' ? texts.teamLeadShort : texts.roles[role]
  return texts.rules.skippedLevel(
    positionName(node, locale),
    roleName,
    texts.fitManager[fit.manager],
    texts.roles[fit.expected],
  )
}

/** Prozentangabe der Sprache; im Französischen mit geschütztem Leerzeichen vor dem Prozentzeichen. */
function percentText(value: number, locale: Locale): string {
  const text = formatPercentFor(value, locale)
  return locale === 'fr' ? text.replace(' ', '\u00A0') : text
}

/**
 * Ziff. 6: Die Kapazität einer Stelle beträgt höchstens 1,0 FTE (Zuordnung von Mitarbeitern zur Stelle n:1). Gemeldet
 * wird die Überbelegung, die die Reorganisation herbeiführt oder vergrößert, z. B. 80 % + 60 % = 1,4 FTE.
 */
function checkCapacity(
  newNodes: readonly EmployeeNode[],
  oldById: ReadonlyMap<string, EmployeeNode>,
  locale: Locale,
): GovernanceFinding[] {
  const found: GovernanceFinding[] = []
  for (const node of newNodes) {
    const { capacity, occupiedFte, overbookedFte } = occupancyOf(node)
    const old = oldById.get(node.id)
    if (overbookedFte === 0 || (old !== undefined && occupancyOf(old).overbookedFte >= overbookedFte)) continue
    found.push(
      createFinding(
        'STELLENKAPAZITAET',
        TEXTS[locale].rules.capacity(
          nodeLabel(node, locale),
          formatFteFor(occupiedFte, locale),
          percentText(occupiedFte, locale),
          formatFteFor(capacity, locale),
        ),
        [node.id],
        involvesBr(node, old),
        locale,
      ),
    )
  }
  return found
}

/** Ziff. 5.1 Abs. 10: neue AT-Stelle oder geänderter Grade einer AT-Stelle (vorher oder nachher AT). */
function checkGrading(
  newNodes: readonly EmployeeNode[],
  oldById: ReadonlyMap<string, EmployeeNode>,
  locale: Locale,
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
        TEXTS[locale].rules.grading(nodeLabel(node, locale)),
        [node.id],
        involvesBr(node, old),
        locale,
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
  locale: Locale,
): GovernanceFinding[] {
  const newInternal = newNodes.filter((node) => node.isInternal)
  const increase = newInternal.length - oldNodes.filter((node) => node.isInternal).length
  if (increase <= 0) return []

  const created = newInternal.filter((node) => !oldById.get(node.id)?.isInternal)
  return [
    createFinding(
      'PLANSTELLENMEHRUNG',
      TEXTS[locale].rules.increase(increase),
      created.map((node) => node.id),
      involvesBr(...created),
      locale,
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
  locale: Locale,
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
      TEXTS[locale].rules.marisk,
      affected.map((node) => node.id),
      involvesBr(...affected),
      locale,
    ),
  ]
}

/**
 * Prüft das SOLL (und dessen Änderungen gegenüber dem IST) gegen die Kompetenzordnung. Die Befunde stehen in der
 * Reihenfolge der Regeln: Leitungsspanne (kritisch, erhöht, gering), Führungsebenen, Berichtslinien (Team-/Sachgebiets-
 * leitung, gleiche Führungsstufe, Fachstruktur, Hierarchiereihenfolge, unpassende Hierarchiestufe), Stellenkapazität,
 * Grading-Committee, Planstellenmehrung, MaRisk. Befunde außerhalb der BR-Zuständigkeit tragen `brRelevant: false`.
 *
 * `locale` bestimmt die Sprache der Befundtexte und ihrer Fundstellen (Oberfläche); Beschlussvorlage, CSV und alle
 * anderen Dokumente rufen die Prüfung ohne Angabe auf und erhalten stets Deutsch.
 */
export function checkGovernance(oldTree: OrgTree, newTree: OrgTree, locale: Locale = 'de'): GovernanceFinding[] {
  const oldNodes = flattenTree(oldTree)
  const newNodes = flattenTree(newTree)
  const oldById = indexTree(oldTree)
  const newById = indexTree(newTree)
  const texts = TEXTS[locale].rules

  return [
    ...checkSpans(newNodes, oldById, effectiveDepartments(newTree), locale),
    ...checkLeadershipLevels(oldTree, newTree, oldById, locale),
    ...checkRoleLeads(
      'teamleitung',
      'BERICHTSLINIE_TEAMLEITUNG',
      (node) => texts.teamLead(positionName(node, locale)),
      newNodes,
      oldById,
      locale,
    ),
    ...checkLines(
      'BERICHTSLINIE_GLEICHE_STUFE',
      reportsToSameLevel,
      (node, manager) => texts.sameLevel(positionName(node, locale), positionName(manager, locale)),
      newNodes,
      oldById,
      newById,
      locale,
    ),
    ...checkRoleLeads(
      'fachstruktur',
      'BERICHTSLINIE_FACHSTRUKTUR',
      (node) => texts.specialist(positionName(node, locale)),
      newNodes,
      oldById,
      locale,
    ),
    ...checkLines(
      'BERICHTSLINIE_REIHENFOLGE',
      reportsAgainstOrder,
      (node, manager) =>
        texts.order(
          roleLabel(node, locale),
          positionName(node, locale),
          roleLabel(manager, locale),
          positionName(manager, locale),
        ),
      newNodes,
      oldById,
      newById,
      locale,
    ),
    ...checkLines(
      'BERICHTSLINIE_EBENE',
      (node, manager) => skippedLevelText(node, manager, locale) !== undefined,
      (node, manager) => skippedLevelText(node, manager, locale) ?? '',
      newNodes,
      oldById,
      newById,
      locale,
    ),
    ...checkCapacity(newNodes, oldById, locale),
    ...checkGrading(newNodes, oldById, locale),
    ...checkPositionIncrease(oldNodes, newNodes, oldById, locale),
    ...checkMaRisk(oldNodes, newNodes, oldById, newById, locale),
  ]
}

/** Regeln, die prüfen, ob die Strukturrolle einer Stelle zur Ebene ihrer Führungskraft passt. */
const LEVEL_RULES: ReadonlySet<GovernanceRuleId> = new Set([
  'BERICHTSLINIE_GLEICHE_STUFE',
  'BERICHTSLINIE_REIHENFOLGE',
  'BERICHTSLINIE_EBENE',
])

/**
 * Entsteht durch die Änderung des SOLL von `before` zu `after` ein neuer Befund im BR-Bereich, dass die Strukturrolle
 * einer Stelle nicht zur Ebene ihrer Führungskraft passt (`LEVEL_MISFIT_NOTICE`)? Bereits vor der Änderung bestehende
 * Befunde zählen nicht noch einmal. `ist` ist der Vergleichsstand der Prüfung.
 */
export function introducesLevelMisfit(ist: OrgTree, before: OrgTree, after: OrgTree): boolean {
  const lines = (soll: OrgTree) =>
    checkGovernance(ist, soll)
      .filter((finding) => finding.brRelevant && LEVEL_RULES.has(finding.rule))
      .map((finding) => `${finding.rule} ${finding.nodeIds.join('>')}`)
  const known = new Set(lines(before))
  return lines(after).some((line) => !known.has(line))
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
