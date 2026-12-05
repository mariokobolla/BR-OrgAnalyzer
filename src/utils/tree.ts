import type { EmployeeNode, OrgTree } from '../types.ts'

/** Alle Stellen in Baumreihenfolge (Führungskraft vor ihren Unterstellten). */
export function flattenTree(tree: OrgTree): EmployeeNode[] {
  const result: EmployeeNode[] = []
  const walk = (nodes: EmployeeNode[]) => {
    for (const node of nodes) {
      result.push(node)
      walk(node.children)
    }
  }
  walk(tree)
  return result
}

export function indexTree(tree: OrgTree): Map<string, EmployeeNode> {
  return new Map(flattenTree(tree).map((node) => [node.id, node]))
}

/** Wirksame Abteilung je Stelle: eigene Angabe, sonst die der nächsthöheren Führungskraft. */
export function effectiveDepartments(tree: OrgTree): Map<string, string> {
  const result = new Map<string, string>()
  const walk = (nodes: EmployeeNode[], inherited: string) => {
    for (const node of nodes) {
      const department = node.department.trim() || inherited
      result.set(node.id, department)
      walk(node.children, department)
    }
  }
  walk(tree, '')
  return result
}

/** Prüft, ob `id` die Stelle selbst oder eine ihr (auch mittelbar) unterstellte Stelle ist. */
export function isInSubtree(root: EmployeeNode, id: string): boolean {
  return root.id === id || root.children.some((child) => isInSubtree(child, id))
}
