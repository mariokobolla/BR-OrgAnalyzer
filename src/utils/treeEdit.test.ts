import { describe, expect, it } from 'vitest'
import { parseQuickInput } from './quickInput.ts'
import { flattenTree } from './tree.ts'
import {
  addNode,
  buildTree,
  canFillVacancy,
  canMoveNode,
  fillVacancy,
  findPersonnelNumberOwner,
  moveNode,
  nextNodeId,
  removeNode,
  toRecords,
  updateNode,
  type NodeAttributes,
  type NodeRecord,
} from './treeEdit.ts'

const TREE = parseQuickInput(`
P001; Anna; Bereichsleitung; FRA
  P002; Bernd; Teamleitung; FRA
    P003; Carla; Sachbearbeiterin; FRA
    P004; David; Sachbearbeiter; FRA
  P005; Emil; Referent; FRA
`).tree

const ATTRIBUTES: NodeAttributes = {
  name: 'Fiona',
  title: 'Referentin',
  grade: null,
  location: 'FRA',
  department: '',
  isInternal: true,
}

function nodeOf(tree: typeof TREE, id: string) {
  return flattenTree(tree).find((node) => node.id === id)!
}

describe('moveNode', () => {
  it('hängt eine Stelle nicht unter sich selbst oder eine ihr unterstellte Stelle', () => {
    expect(canMoveNode(TREE, 'P001', 'P003')).toBe(false)
    expect(canMoveNode(TREE, 'P002', 'P002')).toBe(false)
    expect(moveNode(TREE, 'P001', 'P003')).toBe(TREE)
  })

  it('verschiebt eine Stelle samt Unterbau und lässt den Ausgangsbaum unverändert', () => {
    const moved = moveNode(TREE, 'P002', 'P005')
    expect(moved[0].children.map((node) => node.id)).toEqual(['P005'])
    expect(moved[0].children[0].children[0]).toMatchObject({ id: 'P002', managerId: 'P005' })
    expect(moved[0].children[0].children[0].children.map((node) => node.id)).toEqual(['P003', 'P004'])
    expect(TREE[0].children.map((node) => node.id)).toEqual(['P002', 'P005'])
  })
})

describe('removeNode', () => {
  it('lässt unterstellte Stellen an die Position der entfernten Stelle aufrücken', () => {
    const [root] = removeNode(TREE, 'P002')
    expect(root.children.map((node) => [node.id, node.managerId])).toEqual([
      ['P003', 'P001'],
      ['P004', 'P001'],
      ['P005', 'P001'],
    ])
  })
})

describe('nextNodeId', () => {
  it('vergibt keine ID erneut, die nur noch im IST vorkommt', () => {
    const soll = removeNode(TREE, 'P005')
    expect(nextNodeId(TREE, soll)).toBe('P006')
  })
})

describe('Vakanz-Kennzeichnung im Namen', () => {
  it('gilt bei Bearbeiten und Anlegen als leerer Name und verwirft die Personalnummer', () => {
    const numbered = updateNode(TREE, 'P004', { personnelNumber: 'b0004' })
    expect(nodeOf(numbered, 'P004').personnelNumber).toBe('b0004')

    const vacated = updateNode(numbered, 'P004', { name: ' N.N. ' })
    expect(nodeOf(vacated, 'P004')).toMatchObject({ name: '' })
    expect(nodeOf(vacated, 'P004')).not.toHaveProperty('personnelNumber')

    const added = addNode(TREE, 'P001', 'P006', { ...ATTRIBUTES, name: 'vakant', personnelNumber: 'b0006' })
    expect(nodeOf(added, 'P006')).toMatchObject({ name: '' })
    expect(nodeOf(added, 'P006')).not.toHaveProperty('personnelNumber')
  })
})

describe('Personalnummer', () => {
  it('wird bereinigt und nur gespeichert, wenn sie gesetzt ist', () => {
    const numbered = updateNode(TREE, 'P003', { personnelNumber: ' b10003 ' })
    expect(nodeOf(numbered, 'P003').personnelNumber).toBe('b10003')
    expect(nodeOf(updateNode(numbered, 'P003', { personnelNumber: '  ' }), 'P003')).not.toHaveProperty('personnelNumber')
    expect(nodeOf(updateNode(numbered, 'P003', { personnelNumber: undefined }), 'P003')).not.toHaveProperty(
      'personnelNumber',
    )
  })

  it('gehört höchstens einer Stelle, unabhängig von der Schreibweise', () => {
    const numbered = updateNode(TREE, 'P003', { personnelNumber: 'b10003' })
    expect(updateNode(numbered, 'P004', { personnelNumber: 'B10003' })).toBe(numbered)
    expect(addNode(numbered, 'P001', 'P006', { ...ATTRIBUTES, personnelNumber: ' B10003' })).toBe(numbered)
    expect(updateNode(numbered, 'P003', { personnelNumber: 'B10003', grade: 11 })).not.toBe(numbered)

    expect(findPersonnelNumberOwner(numbered, 'B10003')?.id).toBe('P003')
    expect(findPersonnelNumberOwner(numbered, 'B10003', 'P003')).toBeUndefined()
    expect(findPersonnelNumberOwner(numbered, '')).toBeUndefined()
  })

  it('wird beim Aufbau aus Datensätzen auf Doppelte geprüft; eine Vakanz-Kennzeichnung zählt nicht', () => {
    const record = (id: string, name: string, personnelNumber: string, managerId: string | null): NodeRecord => ({
      id,
      name,
      personnelNumber,
      title: '',
      grade: null,
      location: 'FRA',
      department: '',
      isInternal: true,
      managerId,
    })
    expect(buildTree([record('P001', 'Anna', 'b1', null), record('P002', 'Bernd', ' B1 ', 'P001')]).issues).toEqual([
      { index: 1, message: 'Personalnummer „B1“ ist doppelt vergeben (auch bei „P001“).' },
    ])
    expect(buildTree([record('P001', 'Anna', 'b1', null), record('P002', 'N.N.', 'b1', 'P001')]).issues).toEqual([])
  })

  it('bleibt beim Umwandeln in Datensätze und zurück erhalten', () => {
    const numbered = updateNode(updateNode(TREE, 'P002', { personnelNumber: 'x123456' }), 'P003', {
      personnelNumber: 'p0001234',
    })
    const records = toRecords(numbered)
    expect(records.find((record) => record.id === 'P002')?.personnelNumber).toBe('x123456')
    expect(records.find((record) => record.id === 'P001')).not.toHaveProperty('personnelNumber')
    expect(buildTree(records).tree).toEqual(numbered)
  })
})

describe('Strukturrolle', () => {
  it('wird nur gespeichert, wenn sie gesetzt und gültig ist', () => {
    const set = updateNode(TREE, 'P002', { structureRole: 'teamleitung' })
    expect(nodeOf(set, 'P002').structureRole).toBe('teamleitung')
    expect(nodeOf(set, 'P001')).not.toHaveProperty('structureRole')
    // „Automatisch aus dem Titel ableiten“ entfernt das Feld wieder.
    expect(nodeOf(updateNode(set, 'P002', { structureRole: undefined }), 'P002')).not.toHaveProperty('structureRole')
    // Ein ungültiger Wert, etwa aus einer fremden Datei, wird verworfen statt gespeichert.
    expect(nodeOf(updateNode(set, 'P002', { structureRole: 'chef' as never }), 'P002')).not.toHaveProperty('structureRole')
  })

  it('wird beim Anlegen übernommen und bleibt beim Umwandeln in Datensätze und zurück erhalten', () => {
    const added = addNode(TREE, 'P001', 'P006', { ...ATTRIBUTES, structureRole: 'fachstruktur' })
    expect(nodeOf(added, 'P006').structureRole).toBe('fachstruktur')
    expect(nodeOf(addNode(TREE, 'P001', 'P006', ATTRIBUTES), 'P006')).not.toHaveProperty('structureRole')

    const records = toRecords(added)
    expect(records.find((record) => record.id === 'P006')?.structureRole).toBe('fachstruktur')
    expect(records.find((record) => record.id === 'P001')).not.toHaveProperty('structureRole')
    expect(buildTree(records).tree).toEqual(added)
  })

  it('bleibt bei der Besetzung einer Vakanz an der Stelle, nicht an der Person', () => {
    const staffing = parseQuickInput(`
P001; Anna; Bereichsleitung; FRA
  P002; Bernd; Teamleitung; FRA
  P003; N.N.; Leiter; FRA
`).tree
    const withRoles = updateNode(updateNode(staffing, 'P002', { structureRole: 'teamleitung' }), 'P003', {
      structureRole: 'gruppenleitung',
    })
    const filled = fillVacancy(withRoles, 'P002', 'P003', { backfill: true })
    expect(nodeOf(filled, 'P003')).toMatchObject({ name: 'Bernd', structureRole: 'gruppenleitung' })
    expect(nodeOf(filled, 'P002')).toMatchObject({ name: '', structureRole: 'teamleitung' })
  })
})

describe('Stellenanteil (FTE)', () => {
  it('wird nur bei Teilzeit gespeichert und auf zwei Nachkommastellen gerundet', () => {
    const half = updateNode(TREE, 'P002', { fte: 0.5 })
    expect(nodeOf(half, 'P002').fte).toBe(0.5)
    expect(nodeOf(half, 'P001')).not.toHaveProperty('fte')
    expect(nodeOf(updateNode(TREE, 'P002', { fte: 0.504 }), 'P002').fte).toBe(0.5)
    // Vollzeit, „kein Wert“ und ungültige Werte entfernen das Feld wieder.
    for (const value of [1, undefined, 0, 1.5, Number.NaN, '0,5' as never]) {
      expect(nodeOf(updateNode(half, 'P002', { fte: value }), 'P002'), String(value)).not.toHaveProperty('fte')
    }
  })

  it('bleibt beim Anlegen sowie beim Umwandeln in Datensätze und zurück erhalten', () => {
    const added = addNode(TREE, 'P001', 'P006', { ...ATTRIBUTES, fte: 0.6 })
    expect(nodeOf(added, 'P006').fte).toBe(0.6)
    expect(nodeOf(addNode(TREE, 'P001', 'P006', { ...ATTRIBUTES, fte: 1 }), 'P006')).not.toHaveProperty('fte')

    const records = toRecords(added)
    expect(records.find((record) => record.id === 'P006')?.fte).toBe(0.6)
    expect(records.find((record) => record.id === 'P001')).not.toHaveProperty('fte')
    expect(buildTree(records).tree).toEqual(added)
  })

  it('bleibt bei der Besetzung einer Vakanz an der Stelle, nicht an der Person', () => {
    const staffing = parseQuickInput(`
P001; Anna; Bereichsleitung; FRA
  P002; Bernd; Sachbearbeiter; FRA
  P003; N.N.; Sachbearbeiter; FRA
`).tree
    const withShares = updateNode(updateNode(staffing, 'P002', { fte: 0.5 }), 'P003', { fte: 0.8 })
    const filled = fillVacancy(withShares, 'P002', 'P003', { backfill: true })
    expect(nodeOf(filled, 'P003')).toMatchObject({ name: 'Bernd', fte: 0.8 })
    expect(nodeOf(filled, 'P002')).toMatchObject({ name: '', fte: 0.5 })
  })
})

describe('canFillVacancy und fillVacancy', () => {
  const STAFFING = parseQuickInput(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Head of Ordering; FRA; 12; Ordering
    P003; Carla; Sachbearbeiterin; FRA; 9
    P004; N.N.; Senior Analyst; FRA; 11
  P005; Emil Probe; Sachbearbeiter; DUS; 9; Client Output; EXT; ; b10003
    P006; Fiona; Praktikantin; DUS; 5
`).tree

  it('erlaubt nur, dass eine besetzte Stelle eine andere, vakante besetzt', () => {
    const by = (id: string) => nodeOf(STAFFING, id)
    expect(canFillVacancy(by('P005'), by('P004'))).toBe(true)
    expect(canFillVacancy(by('P005'), by('P005'))).toBe(false)
    expect(canFillVacancy(by('P004'), by('P005'))).toBe(false)
    expect(canFillVacancy(by('P003'), by('P005'))).toBe(false)
    expect(canFillVacancy(undefined, by('P004'))).toBe(false)
    expect(canFillVacancy(by('P005'), undefined)).toBe(false)
  })

  it('überträgt Person, Personalnummer und Status und lässt die ausgeschriebene Stelle sonst unverändert', () => {
    const filled = fillVacancy(STAFFING, 'P005', 'P004', { backfill: true })

    expect(nodeOf(filled, 'P004')).toMatchObject({
      name: 'Emil Probe',
      personnelNumber: 'b10003',
      isInternal: false,
      title: 'Senior Analyst',
      grade: 11,
      location: 'FRA',
      department: '',
      managerId: 'P002',
    })
    // Die bisherige Stelle bleibt mit ihren Angaben und ihrem Team als Vakanz bestehen.
    expect(nodeOf(filled, 'P005')).toMatchObject({
      name: '',
      title: 'Sachbearbeiter',
      grade: 9,
      location: 'DUS',
      department: 'Client Output',
      managerId: 'P001',
    })
    expect(nodeOf(filled, 'P005')).not.toHaveProperty('personnelNumber')
    expect(nodeOf(filled, 'P006').managerId).toBe('P005')
    // Die Personalnummer ist danach weiterhin nur einmal vergeben; der Ausgangsbaum bleibt unberührt.
    expect(buildTree(toRecords(filled)).issues).toEqual([])
    expect(nodeOf(STAFFING, 'P004').name).toBe('')
    expect(nodeOf(STAFFING, 'P005').name).toBe('Emil Probe')
  })

  it('lässt die bisherige Stelle ohne Nachbesetzung entfallen und ihr Team aufrücken', () => {
    const filled = fillVacancy(STAFFING, 'P005', 'P004', { backfill: false })
    expect(nodeOf(filled, 'P005')).toBeUndefined()
    expect(nodeOf(filled, 'P006').managerId).toBe('P001')
    expect(nodeOf(filled, 'P004')).toMatchObject({ name: 'Emil Probe', personnelNumber: 'b10003' })

    // Eine Führungskraft kann auch die Vakanz in ihrem eigenen Team besetzen.
    const below = fillVacancy(STAFFING, 'P002', 'P004', { backfill: false })
    expect(nodeOf(below, 'P002')).toBeUndefined()
    expect(nodeOf(below, 'P004')).toMatchObject({ name: 'Bernd', managerId: 'P001' })
    expect(nodeOf(below, 'P003').managerId).toBe('P001')
  })

  it('lässt den Baum unverändert, wenn die Voraussetzungen nicht erfüllt sind', () => {
    for (const [source, target] of [
      ['P004', 'P005'],
      ['P003', 'P005'],
      ['P005', 'P005'],
      ['P005', 'P999'],
      ['P999', 'P004'],
    ]) {
      expect(fillVacancy(STAFFING, source, target, { backfill: true })).toBe(STAFFING)
    }
  })
})
