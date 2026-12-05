import type { MeetingMeta, OrgTree } from '../types.ts'
import { parseQuickInput } from './quickInput.ts'
import { addNode, moveNode, updateNode } from './treeEdit.ts'

/** Gemeinsames Beispiel für die Tests der Exportformate. */
export const IST = parseQuickInput(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Head of Ordering; FRA; 12; Ordering
    P003; Carla; Sachbearbeiterin; FRA; 9
  P004; David; Referent; FRA; 10
  P005; Greta; Head of Client Services; PAR; 12; Client Services
    P006; Hugo; Analyst; PAR; 8
`).tree

export const META: MeetingMeta = {
  title: 'Reorganisation PWM',
  division: 'COO Private Wealth Management',
  meetingDate: '2026-12-09',
  agendaItem: '4.1',
}

/**
 * SOLL mit je einem Fall pro Abschnitt: Höhergruppierung (P003) und Versetzung (P004) in Frankfurt,
 * neue vakante Stelle (P007) und eine Versetzung außerhalb der BR-Zuständigkeit (P006, Paris).
 */
export function buildSoll(): OrgTree {
  let soll = moveNode(IST, 'P004', 'P002')
  soll = updateNode(soll, 'P003', { grade: 10 })
  soll = addNode(soll, 'P002', 'P007', {
    name: '',
    title: 'Sachbearbeiter/in Reporting',
    grade: 9,
    location: 'FRA',
    department: '',
    isInternal: true,
  })
  return moveNode(soll, 'P006', 'P001')
}
