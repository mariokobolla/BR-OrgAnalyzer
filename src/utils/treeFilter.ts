import type { DiffFinding, EmployeeNode, GovernanceFinding, OrgTree } from '../types.ts'
import { getNodeOccupants } from './occupancy.ts'

/**
 * Suche, Filter und Navigation in großen Organigrammen (1.000 Stellen und mehr). Alles hier ist reine Logik auf den
 * Bäumen: Die Oberfläche (OrgTreeView, TreeToolbar) zeigt nur an, was `filterTree` ermittelt. Jede Funktion arbeitet in
 * einem Durchlauf über den Baum, damit Eingaben auch bei großen Organisationen sofort wirken.
 */

/**
 * - `all`: keine Einschränkung außer der Suche
 * - `changes`: Stellen mit geplanter Änderung (§ 99, § 93, Wegfall, Zugang und die übrigen Prüfpunkte der Kachel)
 * - `brOnly`: Stellen in der Zuständigkeit des Betriebsrats
 * - `conflicts`: Stellen mit Befund zur Kompetenzordnung oder zur Regelungsabrede (OBS)
 */
export type TreeFilterMode = 'all' | 'changes' | 'brOnly' | 'conflicts'

export const TREE_FILTER_MODES: readonly { id: TreeFilterMode; label: string; hint: string }[] = [
  { id: 'all', label: 'Alle', hint: 'Alle Stellen; nur die Suche schränkt ein' },
  {
    id: 'changes',
    label: 'Nur Änderungen (§ 99 / § 93 / Wegfall / Zugang)',
    hint: 'Stellen mit einem Prüfpunkt an der Kachel, z. B. Versetzung, neue Stelle, Wegfall oder Zugang',
  },
  { id: 'brOnly', label: 'Nur BR-Zuständig', hint: 'Stellen an Standorten in der Zuständigkeit des Betriebsrats' },
  {
    id: 'conflicts',
    label: 'Nur Governance-/OBS-Konflikte',
    hint: 'Stellen mit Befund zur Kompetenzordnung (Buch-Symbol) oder zur Regelungsabrede (OBS)',
  },
]

export interface TreeFilterState {
  /** Suchtext; mehrere Wörter müssen alle vorkommen */
  query: string
  mode: TreeFilterMode
}

export const NO_TREE_FILTER: TreeFilterState = { query: '', mode: 'all' }

/**
 * Suchtext in der Form, in der verglichen wird: Kleinschreibung, Umlaute aufgelöst („Müller“ findet „Mueller“ und
 * umgekehrt), übrige Akzente entfernt.
 */
export function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/** Die Suchwörter: durch Leerraum getrennt, normalisiert; leer ohne Eingabe. */
export function searchTerms(query: string): string[] {
  return normalizeSearchText(query).split(/\s+/).filter(Boolean)
}

/** Schränkt die Eingabe die Stellen ein? Ohne Suchtext und im Modus „Alle“ gilt der Baum unverändert. */
export function isTreeFilterActive(filter: TreeFilterState): boolean {
  return filter.mode !== 'all' || searchTerms(filter.query).length > 0
}

/** Prüfpunkte, die keine Änderung an der Stelle bedeuten: Die Führungsspanne wird auch für unveränderte Bäume gemeldet. */
function isChange(finding: DiffFinding): boolean {
  return finding.kind !== 'FUEHRUNGSSPANNE'
}

/** Stellen mit geplanter Änderung: Eine Stelle gilt als geändert, sobald an ihrer Kachel ein Prüfpunkt hängt. */
export function changedNodeIds(...maps: readonly ReadonlyMap<string, readonly DiffFinding[]>[]): Set<string> {
  const ids = new Set<string>()
  for (const map of maps) {
    for (const [id, findings] of map) if (findings.some(isChange)) ids.add(id)
  }
  return ids
}

/** Stellen mit einem Befund zur Kompetenzordnung (Buch-Symbol) oder zur Regelungsabrede (OBS). */
export function conflictNodeIds(
  governanceByNode: ReadonlyMap<string, readonly GovernanceFinding[]>,
  obsConflicts: readonly { nodeIds: readonly string[] }[],
): Set<string> {
  const ids = new Set<string>()
  for (const [id, findings] of governanceByNode) if (findings.length > 0) ids.add(id)
  for (const conflict of obsConflicts) for (const id of conflict.nodeIds) ids.add(id)
  return ids
}

/** Auswertungen, nach denen die Filtermodi auswählen. */
export interface TreeFilterFacts {
  /** Stellen mit geplanter Änderung, siehe `changedNodeIds` */
  changedIds: ReadonlySet<string>
  /** Stellen mit Governance- oder OBS-Befund, siehe `conflictNodeIds` */
  conflictIds: ReadonlySet<string>
  /** Wirksame Abteilung je Stelle; sie ist durchsuchbar */
  departments: ReadonlyMap<string, string>
}

export interface TreeFilterResult {
  /** Stellen, die Suche und Modus erfüllen (Treffer) */
  matches: ReadonlySet<string>
  /**
   * Führungskräfte, die selbst nicht passen, aber über einem Treffer stehen: Der Pfad bis zum Treffer bleibt sichtbar,
   * damit der Zusammenhang nie verloren geht. Die Oberfläche stellt sie gedimmt dar.
   */
  context: ReadonlySet<string>
  matchCount: number
}

/** Alles, was die Suche an einer Stelle durchsucht: Stellen-ID, Namen, Personalnummern, Stellenbezeichnung, Abteilung. */
function searchableText(node: EmployeeNode, department: string): string {
  const people = getNodeOccupants(node).flatMap((occupant) => [occupant.name, occupant.personnelNumber ?? ''])
  return [node.id, node.name, node.personnelNumber ?? '', ...people, node.title, department].join('\n')
}

/**
 * Wählt die Stellen aus, die Suche und Modus erfüllen, und ergänzt den Pfad ihrer Führungskräfte (`context`). Stellen,
 * die weder passen noch über einem Treffer stehen, fehlen im Ergebnis; ihre Unterstellten erscheinen nur, wenn sie
 * selbst passen. Ein Durchlauf über den Baum; `null`, wenn die Eingabe nichts einschränkt.
 */
export function filterTree(tree: OrgTree, filter: TreeFilterState, facts: TreeFilterFacts): TreeFilterResult | null {
  const terms = searchTerms(filter.query)
  if (filter.mode === 'all' && terms.length === 0) return null

  const matches = new Set<string>()
  const context = new Set<string>()

  const matchesMode = (node: EmployeeNode): boolean => {
    switch (filter.mode) {
      case 'changes':
        return facts.changedIds.has(node.id)
      case 'brOnly':
        return node.isBrRelevant
      case 'conflicts':
        return facts.conflictIds.has(node.id)
      default:
        return true
    }
  }
  const matchesQuery = (node: EmployeeNode): boolean => {
    if (terms.length === 0) return true
    const text = normalizeSearchText(searchableText(node, facts.departments.get(node.id) ?? ''))
    return terms.every((term) => text.includes(term))
  }

  /** Wahr, wenn die Stelle selbst oder eine ihr unterstellte Stelle passt. */
  const visit = (node: EmployeeNode): boolean => {
    let below = false
    // Alle Unterstellten besuchen, nicht beim ersten Treffer abbrechen: Jeder Treffer gehört ins Ergebnis.
    for (const child of node.children) if (visit(child)) below = true
    const self = matchesMode(node) && matchesQuery(node)
    if (self) matches.add(node.id)
    else if (below) context.add(node.id)
    return self || below
  }
  for (const root of tree) visit(root)
  return { matches, context, matchCount: matches.size }
}

/** Wird die Stelle angezeigt? Treffer und die Führungskräfte über Treffern bleiben, alles andere fällt weg. */
export function isShownByFilter(result: TreeFilterResult, id: string): boolean {
  return result.matches.has(id) || result.context.has(id)
}

/**
 * Je angezeigter Stelle die Zahl ihrer Unterstellten (auch tiefer liegend), die der Filter ausblendet. Stellen ohne
 * ausgeblendete Unterstellte fehlen im Ergebnis. Ein Durchlauf über den Baum.
 */
export function hiddenCounts(tree: OrgTree, result: TreeFilterResult): Map<string, number> {
  const hidden = new Map<string, number>()
  /** Größe des Teilbaums und Zahl der darin angezeigten Stellen (einschließlich der Wurzel) */
  const visit = (node: EmployeeNode): { size: number; shown: number } => {
    let size = 1
    let shown = 0
    for (const child of node.children) {
      const part = visit(child)
      size += part.size
      shown += part.shown
    }
    // Unter einer ausgeblendeten Stelle steht nie etwas Angezeigtes: Ein Treffer macht seine Führungskräfte zu Kontext.
    if (!isShownByFilter(result, node.id)) return { size, shown: 0 }
    if (size - 1 > shown) hidden.set(node.id, size - 1 - shown)
    return { size, shown: shown + 1 }
  }
  for (const root of tree) visit(root)
  return hidden
}

/** Ab so vielen Stellen gilt ein Baum als groß: Er wird beim Laden nur zum Teil aufgeklappt. */
export const LARGE_TREE = 250

/** So viele Kacheln zeigt ein großer Baum nach dem Laden höchstens (soweit die oberste Ebene es zulässt). */
export const INITIAL_TILES = 150

/**
 * Welche Äste ein Baum beim Laden zugeklappt bekommt. Kleine Bäume (bis `LARGE_TREE` Stellen) stehen ganz offen. Ein großer
 * Baum zeigt die obersten Ebenen, solange sie zusammen höchstens `INITIAL_TILES` Stellen ergeben (mindestens die oberste
 * Ebene); die Stellen der letzten gezeigten Ebene sind zugeklappt. So steht die erste Anzeige auch bei 1.000 Stellen und
 * mehr sofort da; „Alles aufklappen“, Suche, Filter und Fokus führen zu den Einzelheiten.
 */
export function initialCollapsed(tree: OrgTree): Set<string> {
  const byDepth: EmployeeNode[][] = []
  let total = 0
  const walk = (nodes: readonly EmployeeNode[], depth: number) => {
    if (nodes.length === 0) return
    const level = (byDepth[depth - 1] ??= [])
    for (const node of nodes) {
      level.push(node)
      total++
      walk(node.children, depth + 1)
    }
  }
  walk(tree, 1)
  if (total <= LARGE_TREE) return new Set()

  let depth = 1
  let shown = byDepth[0].length
  while (depth < byDepth.length && shown + byDepth[depth].length <= INITIAL_TILES) {
    shown += byDepth[depth].length
    depth++
  }
  return new Set(byDepth[depth - 1].filter((node) => node.children.length > 0).map((node) => node.id))
}

/** Stellen mit Unterstellten: nur sie lassen sich auf- und zuklappen. */
export function branchIds(tree: OrgTree): Set<string> {
  const ids = new Set<string>()
  const walk = (nodes: readonly EmployeeNode[]) => {
    for (const node of nodes) {
      if (node.children.length > 0) ids.add(node.id)
      walk(node.children)
    }
  }
  walk(tree)
  return ids
}

/**
 * „Nur geänderte Äste aufklappen“: Zugeklappt wird jede Stelle, unter der nichts Geändertes steht. Offen bleiben die
 * Führungskräfte über geänderten Stellen, so dass jede Änderung vom obersten Knoten aus sichtbar ist.
 */
export function collapsedExceptChanges(tree: OrgTree, changedIds: ReadonlySet<string>): Set<string> {
  const collapsed = new Set<string>()
  /** Wahr, wenn die Stelle oder eine ihr unterstellte Stelle geändert ist. */
  const visit = (node: EmployeeNode): boolean => {
    let below = false
    for (const child of node.children) if (visit(child)) below = true
    if (node.children.length > 0 && !below) collapsed.add(node.id)
    return below || changedIds.has(node.id)
  }
  for (const root of tree) visit(root)
  return collapsed
}

/** Weg von der obersten Ebene bis zur Stelle (einschließlich), entlang der Führungskräfte; leer, wenn es sie nicht gibt. */
export function pathTo(byId: ReadonlyMap<string, EmployeeNode>, id: string): EmployeeNode[] {
  const path: EmployeeNode[] = []
  const seen = new Set<string>()
  let current = byId.get(id)
  while (current !== undefined && !seen.has(current.id)) {
    seen.add(current.id)
    path.unshift(current)
    current = current.managerId === null ? undefined : byId.get(current.managerId)
  }
  return path
}
