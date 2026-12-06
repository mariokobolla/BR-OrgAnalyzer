import type { OrgTree } from '../types.ts'
import { buildTree, type NodeRecord } from './treeEdit.ts'

/**
 * Frei erfundene Großorganisation für Tests: `areas` Bereiche (oberste Ebene) mit je `departments` Abteilungen und je
 * `staff` Mitarbeitenden. Mit den Standardwerten sind es 10 + 100 + 900 = 1.010 Stellen. Jede Abteilung trägt ihre
 * eigene Abteilungsbezeichnung („Abteilung 03-04“), die Mitarbeitenden erben sie. In jedem Bereich sitzen die Abteilungen 4
 * und 8 in Paris (außerhalb der BR-Zuständigkeit), die übrigen in Frankfurt.
 *
 * Kennungen: `P0001`, `P0002` … in Baumreihenfolge; Personalnummern `b100001` … (eindeutig, eine je Stelle).
 */
export function buildLargeOrg({ areas = 10, departments = 10, staff = 9 } = {}): OrgTree {
  const records: NodeRecord[] = []
  let counter = 0
  const add = (partial: Pick<NodeRecord, 'title' | 'grade' | 'location' | 'department' | 'managerId'>): string => {
    counter++
    const id = `P${String(counter).padStart(4, '0')}`
    records.push({
      id,
      name: `Person ${counter}`,
      personnelNumber: `b${100000 + counter}`,
      isInternal: true,
      ...partial,
    })
    return id
  }

  for (let area = 1; area <= areas; area++) {
    const areaLabel = String(area).padStart(2, '0')
    const areaId = add({ title: 'Bereichsleitung', grade: 14, location: 'FRA', department: `Bereich ${areaLabel}`, managerId: null })
    for (let unit = 1; unit <= departments; unit++) {
      const unitLabel = `${areaLabel}-${String(unit).padStart(2, '0')}`
      const location = unit % 4 === 0 ? 'PAR' : 'FRA'
      const unitId = add({ title: 'Abteilungsleitung', grade: 12, location, department: `Abteilung ${unitLabel}`, managerId: areaId })
      for (let member = 1; member <= staff; member++) {
        add({ title: member % 3 === 0 ? 'Referent' : 'Sachbearbeiter', grade: 9, location, department: '', managerId: unitId })
      }
    }
  }

  const { tree, issues } = buildTree(records)
  if (issues.length > 0) throw new Error(issues.map((issue) => issue.message).join(' '))
  return tree
}
