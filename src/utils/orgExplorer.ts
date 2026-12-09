import type { EmployeeNode, OrgTree, UnitTag, UnitTags } from '../types.ts'
import { sumFte } from './fte.ts'
import { displayName, getNodeOccupants, isVacant } from './occupancy.ts'
import { effectiveTags, isUnitRoot, ownUnitTag, type EffectiveTag } from './perimeter.ts'
import { flattenTree } from './tree.ts'

/**
 * Hierarchischer Explorer für große Organisationen (1.000 Stellen und mehr): Die Zeilen des Baumgitters mit Roll-up von
 * FTE und Köpfen, Triage und Reifegrad. Alles hier ist reine Logik; `components/OrgExplorer.tsx` zeigt nur an, was
 * `buildExplorerRows` liefert, und zeichnet mit `visibleWindow` nur die sichtbaren Zeilen.
 *
 * Die Zeilen sind Einheiten (Stellen mit Unterstellten, siehe `isUnitRoot`). Die Stellen ohne Unterstellte („Blätter“)
 * fasst die Spalte „eigene“ der Einheit zusammen; auf Wunsch (`showLeaves`) erscheinen sie als eigene Zeilen.
 *
 * Gezählt werden nur interne Personen (Köpfe) und deren Arbeitszeitanteil (FTE): Externe stehen in keinem Arbeitsverhältnis zum
 * Arbeitgeber. Stellen zählen alle (auch vakante und externe); eine Vakanz hat 0 Köpfe und 0 FTE. Auf einer n:1-Stelle zählt
 * jede Person als Kopf. Die FTE-Summen laufen über `sumFte` (Hundertstel). Jede Funktion arbeitet in einem Durchlauf über den
 * Baum.
 */

/** Summe über eine Gruppe von Stellen: belegte FTE und Köpfe der internen Personen sowie die Zahl der Stellen. */
export interface Rollup {
  fte: number
  heads: number
  positions: number
}

export interface ExplorerRow {
  /** Stellen-ID */
  id: string
  /** Ebene im Baum; die oberste Ebene hat 0 */
  depth: number
  kind: 'unit' | 'leaf'
  title: string
  /** Name der Person auf der Stelle (bei mehreren: alle, getrennt durch „ / “); leer bei einer Vakanz, siehe `vacant` */
  name: string
  vacant: boolean
  /** Wirksame Abteilung (eigene Angabe, sonst die der Führungskraft) */
  department: string
  location: string
  grade: number | null
  /** Die Einheit hat Zeilen darunter (Einheiten, mit `showLeaves` auch Blätter; mit Filter nur angezeigte) */
  hasChildRows: boolean
  /** Die Zeilen darunter sind aufgeklappt; ohne Zeilen darunter immer `false` */
  expanded: boolean
  /** Einheit: die Führungsstelle und ihre unmittelbaren Blätter; Blatt: die Stelle selbst */
  own: Rollup
  /** Der ganze Teilbaum einschließlich der Stelle selbst; bei einem Blatt wie `own` */
  total: Rollup
  /** Mehr Köpfe als FTE im Teilbaum: Teilzeit, bei gleicher Kapazität mehr Personen (§ 111 BetrVG, § 17 KSchG zählen Köpfe) */
  partTimeOverhang: boolean
  /** Wirksame Triage und wirksamer Reifegrad, siehe `effectiveTag` */
  tag: EffectiveTag
  /** Eigener Eintrag der Stelle (das Ziel beim Bearbeiten); `undefined`, wenn sie keinen hat */
  ownTag: UnitTag | undefined
  /** Erfüllt den Suchfilter; ohne Filter immer `true`. Einheiten über Treffern bleiben sichtbar, sind aber kein Treffer. */
  matches: boolean
}

export interface ExplorerOptions {
  /** IDs der zugeklappten Einheiten */
  collapsed: ReadonlySet<string>
  /** Triage und Reifegrad je Einheit */
  tags: UnitTags
  /** Blätter als eigene Zeilen zeigen (Standard: nein) */
  showLeaves?: boolean
  /**
   * Suchfilter je Stelle. Angezeigt werden die Treffer und die Einheiten über ihnen; solange er gesetzt ist, sind alle diese
   * Einheiten aufgeklappt (`collapsed` gilt erst danach wieder), wie in der Baumansicht. Ohne `showLeaves` steht für ein
   * Blatt seine Einheit: Trifft das Blatt, trifft die Zeile der Einheit.
   */
  filter?: (node: EmployeeNode) => boolean
  /** Wirksame Abteilung je Stelle, wenn der Aufrufer sie schon hat (`effectiveDepartments`); sonst wird sie hier abgeleitet */
  departments?: ReadonlyMap<string, string>
}

/** Die Stelle allein: ihre internen Personen und deren FTE. */
function selfRollup(node: EmployeeNode): Rollup {
  const internal = getNodeOccupants(node).filter((occupant) => occupant.isInternal)
  return { fte: sumFte(internal.map((occupant) => occupant.fte)), heads: internal.length, positions: 1 }
}

function sumRollups(parts: readonly Rollup[]): Rollup {
  return {
    fte: sumFte(parts.map((part) => part.fte)),
    heads: parts.reduce((sum, part) => sum + part.heads, 0),
    positions: parts.reduce((sum, part) => sum + part.positions, 0),
  }
}

/**
 * Roll-up jeder Stelle (Schlüssel: Stellen-ID): `total` ist der ganze Teilbaum einschließlich der Stelle, `own` bei einer
 * Einheit die Führungsstelle mit ihren unmittelbaren Blättern, bei einem Blatt die Stelle selbst (dann wie `total`).
 * Untereinheiten zählen nicht zu `own`, sondern nur zu `total`.
 */
export function computeRollups(tree: OrgTree): Map<string, { own: Rollup; total: Rollup }> {
  const result = new Map<string, { own: Rollup; total: Rollup }>()
  const visit = (node: EmployeeNode): Rollup => {
    const self = selfRollup(node)
    const totals = [self]
    const owns = [self]
    for (const child of node.children) {
      const childTotal = visit(child)
      totals.push(childTotal)
      if (!isUnitRoot(child)) owns.push(childTotal)
    }
    const total = sumRollups(totals)
    result.set(node.id, { own: owns.length === totals.length ? { ...total } : sumRollups(owns), total })
    return total
  }
  for (const root of tree) visit(root)
  return result
}

/** Summe der ganzen Organisation: das Roll-up der Stellen der obersten Ebene. */
export function explorerTotals(tree: OrgTree): Rollup {
  return sumRollups(flattenTree(tree).map(selfRollup))
}

/**
 * Die Zeilen des Baumgitters, flach und in Baumreihenfolge (Tiefensuche): Jede Einheit steht vor ihren Zeilen darunter.
 *
 * - Ohne `showLeaves` sind es nur die Einheiten; eine Stelle der obersten Ebene ohne Unterstellte hat keine Einheit, die
 *   sie zusammenfasst, und erscheint deshalb immer (als Blatt), damit keine Stelle fehlt.
 * - `collapsed` blendet die Zeilen unter einer zugeklappten Einheit aus.
 * - Mit `filter` erscheinen nur Treffer und die Einheiten über ihnen (`matches` ist bei diesen Einheiten `false`);
 *   `collapsed` bleibt dabei außer Kraft, so dass alle Treffer zu sehen sind.
 *
 * Ein Durchlauf über den Baum; der Filter wird je Stelle höchstens einmal aufgerufen.
 */
export function buildExplorerRows(tree: OrgTree, options: ExplorerOptions): ExplorerRow[] {
  const { collapsed, tags, filter, departments } = options
  const showLeaves = options.showLeaves === true
  const rollups = computeRollups(tree)
  const effective = effectiveTags(tree, tags)
  const rows: ExplorerRow[] = []

  const rowOf = (node: EmployeeNode, depth: number, department: string, matches: boolean): ExplorerRow => {
    const rollup = rollups.get(node.id)!
    return {
      id: node.id,
      depth,
      kind: isUnitRoot(node) ? 'unit' : 'leaf',
      title: node.title,
      name: displayName(node),
      vacant: isVacant(node),
      department,
      location: node.location,
      grade: node.grade,
      hasChildRows: false,
      expanded: false,
      own: rollup.own,
      total: rollup.total,
      partTimeOverhang: rollup.total.heads > rollup.total.fte,
      tag: effective.get(node.id)!,
      ownTag: ownUnitTag(tags, node.id),
      matches,
    }
  }
  const departmentOf = (node: EmployeeNode, inherited: string) =>
    departments?.get(node.id) ?? (node.department.trim() || inherited)
  /** Ein Blatt hat eine Zeile, wenn Blätter gezeigt werden oder es zur obersten Ebene gehört (keine Einheit fasst es zusammen). */
  const hasLeafRow = (depth: number) => showLeaves || depth === 0

  if (filter === undefined) {
    const addAll = (node: EmployeeNode, depth: number, inherited: string) => {
      const department = departmentOf(node, inherited)
      if (!isUnitRoot(node)) {
        if (hasLeafRow(depth)) rows.push(rowOf(node, depth, department, true))
        return
      }
      const row = rowOf(node, depth, department, true)
      row.hasChildRows = showLeaves || node.children.some(isUnitRoot)
      row.expanded = row.hasChildRows && !collapsed.has(node.id)
      rows.push(row)
      if (!row.expanded) return
      for (const child of node.children) if (showLeaves || isUnitRoot(child)) addAll(child, depth + 1, department)
    }
    for (const root of tree) addAll(root, 0, '')
    return rows
  }

  const passes = filter
  const addMatching = (node: EmployeeNode, depth: number, inherited: string) => {
    const department = departmentOf(node, inherited)
    if (!isUnitRoot(node)) {
      if (hasLeafRow(depth) && passes(node)) rows.push(rowOf(node, depth, department, true))
      return
    }
    const matches = passes(node) || (!showLeaves && node.children.some((child) => !isUnitRoot(child) && passes(child)))
    // Die Zeile steht vor den Zeilen darunter; findet sich weder ein Treffer noch eine Zeile darunter, entfällt sie wieder.
    const index = rows.length
    const row = rowOf(node, depth, department, matches)
    rows.push(row)
    let childRows = 0
    for (const child of node.children) {
      if (!showLeaves && !isUnitRoot(child)) continue
      const before = rows.length
      addMatching(child, depth + 1, department)
      if (rows.length > before) childRows++
    }
    if (!matches && childRows === 0) {
      rows.length = index
      return
    }
    row.hasChildRows = childRows > 0
    row.expanded = row.hasChildRows
  }
  for (const root of tree) addMatching(root, 0, '')
  return rows
}

/** Zeilen, die zusätzlich über und unter dem sichtbaren Ausschnitt gezeichnet werden, damit beim Scrollen nichts aufblitzt. */
export const DEFAULT_OVERSCAN = 8

/** Ausschnitt der Zeilen, die gezeichnet werden (siehe `visibleWindow`). */
export interface RowWindow {
  /** Index der ersten gezeichneten Zeile */
  start: number
  /** Index hinter der letzten gezeichneten Zeile (`rows.slice(start, end)`) */
  end: number
  /** Höhe der ausgelassenen Zeilen davor und dahinter, z. B. als Abstandshalter */
  padTop: number
  padBottom: number
}

/**
 * Welche Zeilen eine Liste fester Zeilenhöhe zeichnen muss, damit auch 1.000 Zeilen und mehr flüssig bleiben: die im Ausschnitt
 * sichtbaren plus `overscan` Zeilen davor und dahinter. `padTop` und `padBottom` füllen die Höhe der übrigen Zeilen, so dass
 * die Bildlaufleiste die Gesamthöhe zeigt. Ist die Liste kürzer geworden, als der Bildlauf noch annimmt, bleibt mindestens
 * die letzte Zeile (mit ihren Nachbarn). Ohne verwertbare Zeilenhöhe lässt sich nichts auslassen: Es sind alle Zeilen.
 * @param rowCount Zahl der Zeilen
 * @param scrollTop Bildlaufposition in Pixeln
 * @param viewportHeight Höhe des sichtbaren Ausschnitts in Pixeln; ohne Messung (0) bleiben nur die Zeilen am Rand des Bildlaufs
 * @param rowHeight Höhe einer Zeile in Pixeln
 */
export function visibleWindow(
  rowCount: number,
  scrollTop: number,
  viewportHeight: number,
  rowHeight: number,
  overscan: number = DEFAULT_OVERSCAN,
): RowWindow {
  const count = Number.isFinite(rowCount) ? Math.max(0, Math.floor(rowCount)) : 0
  if (count === 0) return { start: 0, end: 0, padTop: 0, padBottom: 0 }
  if (!Number.isFinite(rowHeight) || rowHeight <= 0) return { start: 0, end: count, padTop: 0, padBottom: 0 }
  const margin = Number.isFinite(overscan) ? Math.max(0, Math.floor(overscan)) : 0
  const top = Number.isFinite(scrollTop) ? Math.max(0, scrollTop) : 0
  const height = Number.isFinite(viewportHeight) ? Math.max(0, viewportHeight) : 0
  const first = Math.min(count - 1, Math.floor(top / rowHeight))
  const last = Math.min(count, Math.max(first + 1, Math.ceil((top + height) / rowHeight)))
  const start = Math.max(0, first - margin)
  const end = Math.min(count, last + margin)
  return { start, end, padTop: start * rowHeight, padBottom: (count - end) * rowHeight }
}
