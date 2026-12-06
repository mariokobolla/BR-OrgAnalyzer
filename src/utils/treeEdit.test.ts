import { describe, expect, it } from 'vitest'
import { parseQuickInput } from './quickInput.ts'
import { flattenTree } from './tree.ts'
import {
  addNode,
  buildTree,
  canFillVacancy,
  canMoveNode,
  clearAllSuggestions,
  clearSuggestionsFor,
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

describe('Mehrere Besetzungen auf einer Stelle (n:1)', () => {
  const LAURA = { name: 'Laura Hoffmann', personnelNumber: 'b20004', fte: 0.6, isInternal: true }
  const JONAS = { name: 'Jonas Richter', personnelNumber: 'b20011', fte: 0.4, isInternal: true }
  const base = { title: 'Sachbearbeitung', grade: 9, location: 'FRA', department: '', isInternal: true }
  const SHARED: NodeRecord[] = [
    { id: 'P001', name: 'Anna', ...base, managerId: null },
    { id: 'P003', name: '', ...base, managerId: 'P001', occupants: [LAURA, JONAS] },
    { id: 'P004', name: 'Carla', personnelNumber: 'b20001', ...base, managerId: 'P001' },
  ]
  const built = () => buildTree(SHARED).tree

  it('baut eine Stelle mit zwei Personen: Namen am Knoten, Besetzungen maßgeblich', () => {
    const result = buildTree(SHARED)
    expect(result.issues).toEqual([])
    const shared = nodeOf(result.tree, 'P003')
    expect(shared.name).toBe('Laura Hoffmann / Jonas Richter')
    expect(shared.occupants).toEqual([LAURA, JONAS])
    expect(shared).not.toHaveProperty('personnelNumber')
    expect(shared).not.toHaveProperty('fte')
  })

  it('weist eine Personalnummer ab, die doppelt vergeben ist – auch innerhalb einer Stelle', () => {
    const twice: NodeRecord[] = [
      { id: 'P003', name: '', ...base, managerId: null, occupants: [LAURA, { ...JONAS, personnelNumber: ' B20004 ' }] },
    ]
    expect(buildTree(twice).issues).toEqual([
      { index: 0, message: 'Personalnummer „B20004“ steht mehrfach auf derselben Stelle.' },
    ])

    const elsewhere = SHARED.map((record) => (record.id === 'P004' ? { ...record, personnelNumber: 'b20011' } : record))
    expect(buildTree(elsewhere).issues).toEqual([
      { index: 2, message: 'Personalnummer „b20011“ ist doppelt vergeben (auch bei „P003“).' },
    ])
  })

  it('gibt die Datensätze unverändert zurück (toRecords und buildTree sind Umkehrungen)', () => {
    const tree = built()
    expect(buildTree(toRecords(tree)).tree).toEqual(tree)
    expect(toRecords(tree).find((record) => record.id === 'P003')?.occupants).toEqual([LAURA, JONAS])
    // Eine abweichende Kapazität bleibt erhalten, die Standardkapazität 1,0 steht nicht im Datensatz.
    const halved = updateNode(tree, 'P003', { positionCapacity: 0.5 })
    expect(toRecords(halved).find((record) => record.id === 'P003')).toMatchObject({ positionCapacity: 0.5 })
    expect(toRecords(tree).find((record) => record.id === 'P003')).not.toHaveProperty('positionCapacity')
  })

  it('findet die Personalnummern aller Besetzungen und lehnt sie bei anderen Stellen ab', () => {
    const tree = built()
    expect(findPersonnelNumberOwner(tree, 'B20011')?.id).toBe('P003')
    expect(findPersonnelNumberOwner(tree, 'b20011', 'P003')).toBeUndefined()
    expect(findPersonnelNumberOwner(tree, 'b99999')).toBeUndefined()

    const attributes = { ...ATTRIBUTES, name: 'Neu' }
    expect(addNode(tree, 'P001', 'P005', { ...attributes, personnelNumber: 'b20004' })).toBe(tree)
    expect(addNode(tree, 'P001', 'P005', { ...attributes, occupants: [LAURA, { ...JONAS, personnelNumber: 'b20001' }] })).toBe(tree)
    const twice = [{ ...LAURA }, { ...JONAS, personnelNumber: 'b20004' }]
    expect(addNode(tree, 'P001', 'P005', { ...attributes, occupants: twice })).toBe(tree)
    expect(updateNode(tree, 'P004', { occupants: [{ ...JONAS, name: 'Doppelt' }, { ...LAURA }] })).toBe(tree)
  })

  it('setzt Besetzungen über updateNode; eine einzelne Person ersetzt die bisherige Besetzung', () => {
    const tree = built()
    // Bleibt nur eine Person, steht sie wieder in den Feldern am Knoten, und die Stelle behält ihre Kapazität 1,0.
    const single = nodeOf(updateNode(tree, 'P003', { occupants: [LAURA] }), 'P003')
    expect(single).toMatchObject({ name: 'Laura Hoffmann', personnelNumber: 'b20004', fte: 0.6, positionCapacity: 1 })
    expect(single).not.toHaveProperty('occupants')

    // Angaben zu einer Person (hier: die Vakanz) ersetzen die gesamte Besetzung.
    const vacated = nodeOf(updateNode(tree, 'P003', { name: '', personnelNumber: undefined }), 'P003')
    expect(vacated).toMatchObject({ name: '' })
    expect(vacated).not.toHaveProperty('occupants')
    const replaced = nodeOf(updateNode(tree, 'P003', { name: 'Neu Person' }), 'P003')
    expect(replaced).toMatchObject({ name: 'Neu Person' })
    expect(replaced).not.toHaveProperty('occupants')

    // Andere Angaben der Stelle lassen die Besetzungen unberührt.
    const regraded = nodeOf(updateNode(tree, 'P003', { grade: 11 }), 'P003')
    expect(regraded.occupants).toEqual([LAURA, JONAS])
  })

  describe('Person auf eine Stelle mit freier Kapazität setzen (canFillVacancy, fillVacancy)', () => {
    // P005 ist mit 60 % besetzt und hat 40 % frei (Teilvakanz), P006 ist vakant, P007 mit 100 % voll besetzt.
    const WITH_FREE = buildTree([
      ...SHARED,
      { id: 'P005', name: 'Mia Weber', personnelNumber: 'b20012', ...base, managerId: 'P001', fte: 0.6, positionCapacity: 1 },
      { id: 'P006', name: '', ...base, managerId: 'P001' },
      { id: 'P007', name: 'Nils', personnelNumber: 'b20013', ...base, managerId: 'P001' },
    ]).tree
    const by = (id: string) => nodeOf(WITH_FREE, id)

    it('erlaubt das Besetzen einer vakanten oder teilweise besetzten Stelle, nicht einer vollen', () => {
      expect(canFillVacancy(by('P007'), by('P006'))).toBe(true)
      expect(canFillVacancy(by('P007'), by('P005'))).toBe(true)
      expect(canFillVacancy(by('P007'), by('P004'))).toBe(false)
      // Bei mehreren Personen auf der Quellstelle muss feststehen, wer wechselt.
      expect(canFillVacancy(by('P003'), by('P006'))).toBe(false)
      expect(canFillVacancy(by('P003'), by('P006'), 1)).toBe(true)
      expect(canFillVacancy(by('P003'), by('P006'), 2)).toBe(false)
      expect(canFillVacancy(by('P005'), by('P005'))).toBe(false)
    })

    it('setzt eine Person zu den übrigen Besetzungen hinzu, mit ihrem Anteil höchstens bis zur freien Kapazität', () => {
      const filled = fillVacancy(WITH_FREE, 'P007', 'P005', { backfill: true })

      expect(nodeOf(filled, 'P005').occupants).toEqual([
        { name: 'Mia Weber', personnelNumber: 'b20012', fte: 0.6, isInternal: true },
        { name: 'Nils', personnelNumber: 'b20013', fte: 0.4, isInternal: true },
      ])
      // Die bisherige Stelle bleibt als Vakanz mit voller Kapazität bestehen.
      expect(nodeOf(filled, 'P007')).toMatchObject({ name: '' })
      expect(nodeOf(filled, 'P007')).not.toHaveProperty('occupants')
      expect(buildTree(toRecords(filled)).issues).toEqual([])
    })

    it('lässt eine Teilzeitkraft ihren eigenen Anteil mitnehmen: Die andere bleibt, die Zielstelle hat einen Rest frei', () => {
      // Jonas (40 %) wechselt von der geteilten Stelle P003 auf die vakante P006.
      const filled = fillVacancy(WITH_FREE, 'P003', 'P006', { backfill: true, occupantIndex: 1 })

      expect(nodeOf(filled, 'P006')).toMatchObject({
        name: 'Jonas Richter',
        personnelNumber: 'b20011',
        fte: 0.4,
        positionCapacity: 1,
      })
      expect(nodeOf(filled, 'P003')).toMatchObject({ name: 'Laura Hoffmann', fte: 0.6, positionCapacity: 1 })
      expect(nodeOf(filled, 'P003')).not.toHaveProperty('occupants')
      // Ohne Nachbesetzung bleibt die geteilte Stelle trotzdem bestehen, denn Laura arbeitet dort weiter.
      const withoutBackfill = fillVacancy(WITH_FREE, 'P003', 'P006', { backfill: false, occupantIndex: 1 })
      expect(nodeOf(withoutBackfill, 'P003')).toBeDefined()
      // Wechselt auch die letzte Person, entfällt die Stelle ohne Nachbesetzung.
      const last = fillVacancy(filled, 'P003', 'P005', { backfill: false })
      expect(nodeOf(last, 'P003')).toBeUndefined()
      expect(nodeOf(last, 'P005').occupants?.map((person) => [person.name, person.fte])).toEqual([
        ['Mia Weber', 0.6],
        ['Laura Hoffmann', 0.4],
      ])
    })

    it('verlangt bei mehreren Personen die Angabe, wer wechselt, und lässt sonst den Baum unverändert', () => {
      expect(fillVacancy(WITH_FREE, 'P003', 'P006', { backfill: true })).toBe(WITH_FREE)
      expect(fillVacancy(WITH_FREE, 'P007', 'P004', { backfill: true })).toBe(WITH_FREE)
    })
  })
})

describe('Besetzungsvorschläge (§ 613a-Zuordnung)', () => {
  const base = { title: 'Sachbearbeitung', grade: 9, location: 'FRA', department: '', isInternal: true }
  const FIONA = { name: 'Fiona Neu', personnelNumber: 'b30001', fte: 0.6, isInternal: true }
  const GERD = { name: 'Gerd Extern', fte: 1, isInternal: false }
  const records: NodeRecord[] = [
    { id: 'P001', name: 'Anna', ...base, managerId: null },
    { id: 'P002', name: '', ...base, managerId: 'P001', suggestedOccupants: [FIONA, GERD] },
    { id: 'P003', name: '', ...base, managerId: 'P001', suggestedOccupants: [{ ...FIONA, fte: 0.4 }] },
    { id: 'P004', name: '', ...base, managerId: 'P001' },
  ]
  const built = () => buildTree(records).tree

  it('speichert bereinigte Vorschläge an der Stelle: erkennbare Personen, jede höchstens einmal, mit gültigem Anteil', () => {
    const suggested = updateNode(built(), 'P004', {
      suggestedOccupants: [
        { name: ' Fiona Neu ', personnelNumber: ' b30001 ', fte: 0.6, isInternal: true },
        { name: 'fiona neu', fte: 1, isInternal: true },
        { name: 'vakant', fte: 1, isInternal: true },
        { name: '', fte: 1, isInternal: true },
        { name: 'Gerd Extern', fte: 7, isInternal: false },
      ],
    })

    // Eine Vakanz-Kennzeichnung, ein leerer Eintrag und die Doppelung (gleicher Name) entfallen; ein ungültiger Anteil wird 1,0.
    expect(nodeOf(suggested, 'P004').suggestedOccupants).toEqual([FIONA, { name: 'Gerd Extern', fte: 1, isInternal: false }])
    expect(nodeOf(suggested, 'P004')).toMatchObject({ name: '' })
  })

  it('lässt das Feld ganz weg, wenn es keine Vorschläge gibt, und entfernt sie über updateNode', () => {
    const tree = built()
    expect(nodeOf(tree, 'P004')).not.toHaveProperty('suggestedOccupants')
    expect(nodeOf(updateNode(tree, 'P002', { suggestedOccupants: [] }), 'P002')).not.toHaveProperty('suggestedOccupants')
    expect(nodeOf(updateNode(tree, 'P002', { suggestedOccupants: undefined }), 'P002')).not.toHaveProperty('suggestedOccupants')
    expect(nodeOf(updateNode(tree, 'P002', { grade: 10 }), 'P002').suggestedOccupants).toEqual([FIONA, GERD])
  })

  it('streicht einen Vorschlag, sobald die Person die Stelle besetzt (der Vorschlag ist dann erfüllt)', () => {
    const seated = updateNode(built(), 'P002', { name: 'Fiona Neu', personnelNumber: 'B30001' })

    expect(nodeOf(seated, 'P002')).toMatchObject({ name: 'Fiona Neu' })
    // Die Person sitzt nun auf der Stelle; ihr Vorschlag für P002 entfällt, der für Gerd bleibt.
    expect(nodeOf(seated, 'P002').suggestedOccupants).toEqual([GERD])
  })

  it('gibt die Datensätze unverändert zurück (toRecords und buildTree sind Umkehrungen)', () => {
    const tree = built()
    expect(toRecords(tree).find((record) => record.id === 'P002')?.suggestedOccupants).toEqual([FIONA, GERD])
    expect(toRecords(tree).find((record) => record.id === 'P004')).not.toHaveProperty('suggestedOccupants')
    expect(buildTree(toRecords(tree)).tree).toEqual(tree)
  })

  it('streicht eine Person aus den Vorschlägen aller Stellen und lässt sonst denselben Baum zurück', () => {
    const tree = built()
    const cleared = clearSuggestionsFor(tree, { name: 'Anderer Name', personnelNumber: 'B30001' })

    expect(nodeOf(cleared, 'P002').suggestedOccupants).toEqual([GERD])
    expect(nodeOf(cleared, 'P003')).not.toHaveProperty('suggestedOccupants')
    expect(clearSuggestionsFor(tree, { name: 'Niemand' })).toBe(tree)
    // Ohne Personalnummer entscheidet der Name, ohne Rücksicht auf Groß- und Kleinschreibung.
    expect(nodeOf(clearSuggestionsFor(tree, { name: 'gerd  EXTERN' }), 'P002').suggestedOccupants).toEqual([FIONA])
  })

  it('entfernt alle Vorschläge für die Ausgangslage und lässt einen Baum ohne Vorschläge unverändert', () => {
    const tree = built()
    const cleared = clearAllSuggestions(tree)

    expect(flattenTree(cleared).some((node) => node.suggestedOccupants !== undefined)).toBe(false)
    expect(nodeOf(tree, 'P002').suggestedOccupants).toEqual([FIONA, GERD])
    expect(clearAllSuggestions(cleared)).toBe(cleared)
  })

  it('zählt Vorschläge nicht als Besetzung: Die Personalnummer eines Vorschlags bleibt für andere Stellen frei', () => {
    const tree = built()

    expect(findPersonnelNumberOwner(tree, 'b30001')).toBeUndefined()
    const seated = updateNode(tree, 'P004', { name: 'Fiona Neu', personnelNumber: 'b30001' })
    expect(seated).not.toBe(tree)
    expect(nodeOf(seated, 'P004')).toMatchObject({ name: 'Fiona Neu', personnelNumber: 'b30001' })
  })
})
