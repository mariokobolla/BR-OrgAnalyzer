// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { EmployeeNode, MeetingMeta, OrgTree } from '../types.ts'
import { applyMerge, createBoard, sameTree, undoBoard } from './board.ts'
import { buildLargeOrg } from './largeOrg.ts'
import { releasePerson } from './pool.ts'
import { parseQuickInput } from './quickInput.ts'
import { newCapability, reverseEngineerTom } from './tom.ts'
import { flattenTree } from './tree.ts'
import { addNode, moveNode, nextNodeId, removeNode, setNodeOccupants, updateNode } from './treeEdit.ts'
import {
  applyXmlMerge,
  extractPartialState,
  extractPartialXml,
  extractPartialXmls,
  listSplitCandidates,
  partialFileName,
  planXmlMerge,
  splitLevelSizes,
  splitLevels,
  type MergeConflictKind,
  type XmlMergePlan,
} from './xmlMerge.ts'
import { importFromXml, type XmlBoardState } from './xmlSerialization.ts'

const META: MeetingMeta = { title: 'Reorganisation Operations', division: 'Operations', meetingDate: '', agendaItem: '' }
const CREATED = '2026-12-06'

const ORG_INPUT = `ID;Name;Personalnummer;Titel;Standort;Grade;Abteilung;Manager-ID
P001;Olga Operations;b1;Bereichsleitung Operations;FRA;14;Operations;
P002;Zoe Zahlung;b2;Abteilungsleitung Zahlungsverkehr;FRA;12;Zahlungsverkehr;P001
P003;Sven Sachbearbeiter;b3;Sachbearbeiter Inlandszahlungen;FRA;9;;P002
P004;Tina Test;b4;Sachbearbeiter Inlandszahlungen;FRA;9;;P002
P005;Karl Kredit;b5;Abteilungsleitung Kredit;FRA;12;Kredit;P001
P006;Uwe Unterlagen;b6;Sachbearbeiter Kreditabwicklung;FRA;9;;P005
P007;vakant;;Sachbearbeiter Kreditabwicklung;FRA;9;;P005
P008;Clara Compliance;b8;Abteilungsleitung Compliance;FRA;12;Compliance;P001
P009;Rita Referent;b9;Referent Regulatorik;FRA;10;;P008
P010;Ralf Referent;b10;Referent Regulatorik;FRA;10;;P008
`

function parse(input: string): OrgTree {
  const result = parseQuickInput(input)
  expect(result.issues).toEqual([])
  return result.tree
}

function stateOf(ist: OrgTree, extra: Partial<XmlBoardState> = {}): XmlBoardState {
  return { meta: META, ist, soll: ist, sollPool: [], tom: reverseEngineerTom(ist), ...extra }
}

const ids = (tree: OrgTree) => flattenTree(tree).map((node) => node.id)
const node = (tree: OrgTree, id: string) => flattenTree(tree).find((entry) => entry.id === id)!
const kinds = (plan: XmlMergePlan, kind: MergeConflictKind) => plan.conflicts.filter((entry) => entry.kind === kind)

/** Teilstand einer Abteilung, an dem „jemand“ arbeitet: ändert das SOLL und gibt den Teilstand zurück. */
function edited(master: XmlBoardState, rootId: string, change: (part: XmlBoardState) => Partial<XmlBoardState>): XmlBoardState {
  const part = extractPartialState(master, rootId).state
  return { ...part, ...change(part) }
}

const MASTER = stateOf(parse(ORG_INPUT))
const DEPARTMENTS = ['P002', 'P005', 'P008']

describe('Teilstand herausschneiden: extractPartialState', () => {
  const { state, notes } = extractPartialState(MASTER, 'P002')

  it('schneidet den Teilbaum aus IST und SOLL heraus und hält Wurzel, Anker und Abteilung im scope fest', () => {
    expect(state.scope).toEqual({ type: 'partial', rootId: 'P002', anchorParentId: 'P001', department: 'Zahlungsverkehr' })
    expect(ids(state.ist)).toEqual(['P002', 'P003', 'P004'])
    expect(ids(state.soll)).toEqual(['P002', 'P003', 'P004'])
    // Die Wurzel steht ganz oben; ohne Führungskraft im Teilstand.
    expect(state.soll[0].managerId).toBeNull()
    expect(state.meta).toBe(MASTER.meta)
    expect(notes).toEqual([])
  })

  it('lässt den Master unberührt und teilt keine Veränderung zwischen Teil- und Gesamtstand', () => {
    expect(ids(MASTER.soll)).toHaveLength(10)
    expect(node(MASTER.soll, 'P002').managerId).toBe('P001')
  })

  it('nimmt die Funktionsblöcke der Abteilung mit, die anderen bleiben im Gesamtstand', () => {
    expect(state.tom.length).toBeGreaterThan(0)
    expect(state.tom.every((capability) => capability.department === 'Zahlungsverkehr')).toBe(true)
    const others = MASTER.tom.filter((capability) => capability.department !== 'Zahlungsverkehr')
    expect(others.length).toBeGreaterThan(0)
    expect(MASTER.tom).toHaveLength(state.tom.length + others.length)
  })

  it('behält die wirksame Abteilung einer Wurzel, die sie von der Führungskraft erbt', () => {
    const inherited = extractPartialState(MASTER, 'P003').state
    expect(node(MASTER.soll, 'P003').department).toBe('')
    expect(inherited.soll[0].department).toBe('Zahlungsverkehr')
    expect(inherited.scope).toEqual({ type: 'partial', rootId: 'P003', anchorParentId: 'P002', department: 'Zahlungsverkehr' })
  })

  it('nimmt Personen im Pool mit, deren bisherige Stelle im Ausschnitt liegt', () => {
    const released = releasePerson({ soll: MASTER.soll, sollPool: [] }, 'P003', 'VACATE', MASTER.ist)
    const withPool = stateOf(MASTER.ist, { soll: released.soll, sollPool: released.sollPool })
    expect(extractPartialState(withPool, 'P002').state.sollPool.map((person) => person.personnelNumber)).toEqual(['b3'])
    expect(extractPartialState(withPool, 'P005').state.sollPool).toEqual([])
  })

  it('lässt einen Funktionsblock, der über den Ausschnitt hinausreicht, im Gesamtstand und sagt es', () => {
    const spanning = { ...newCapability([]), id: 'CAP90', name: 'Übergreifend', department: 'Zahlungsverkehr', sourceNodeIds: ['P003', 'P006'] }
    const result = extractPartialState(stateOf(MASTER.ist, { tom: [...MASTER.tom, spanning] }), 'P002')
    expect(result.state.tom.map((capability) => capability.id)).not.toContain('CAP90')
    expect(result.notes).toEqual(['Der Funktionsblock „Übergreifend“ (CAP90) reicht über den Ausschnitt hinaus und bleibt im Gesamtstand.'])
  })

  it('ordnet einen von Hand angelegten Funktionsblock über die Abteilung zu', () => {
    const manual = { ...newCapability([]), id: 'CAP91', name: 'Handarbeit', department: 'zahlungsverkehr', sourceNodeIds: [] }
    const withManual = stateOf(MASTER.ist, { tom: [...MASTER.tom, manual] })
    expect(extractPartialState(withManual, 'P002').state.tom.map((capability) => capability.id)).toContain('CAP91')
    expect(extractPartialState(withManual, 'P005').state.tom.map((capability) => capability.id)).not.toContain('CAP91')
  })

  it('schneidet eine Stelle, die es nur im SOLL gibt, mit leerem IST-Teil heraus', () => {
    const soll = addNode(MASTER.soll, 'P002', 'P020', { name: '', title: 'Neu', grade: 9, location: 'FRA', department: '', isInternal: true })
    const result = extractPartialState(stateOf(MASTER.ist, { soll }), 'P020')
    expect(result.state.ist).toEqual([])
    expect(ids(result.state.soll)).toEqual(['P020'])
    expect(result.state.scope).toMatchObject({ rootId: 'P020', anchorParentId: 'P002' })
    expect(result.notes[0]).toContain('gibt es im IST nicht')
  })

  it('weist eine unbekannte Wurzel ab', () => {
    expect(() => extractPartialState(MASTER, 'GIBT-ES-NICHT')).toThrow('weder im IST noch im SOLL')
  })
})

describe('Teil-XML: extractPartialXml', () => {
  it('erzeugt die Datei mit scope und dem Dateinamen BR-OrgBoard_Teil_<Abteilung>_<Datum>.xml', () => {
    const file = extractPartialXml(MASTER, 'P002', { createdAt: CREATED })

    expect(file.fileName).toBe('BR-OrgBoard_Teil_Zahlungsverkehr_2026-12-06.xml')
    expect(file.xml).toContain('<scope type="partial" rootId="P002" anchorParentId="P001" department="Zahlungsverkehr"/>')
    const imported = importFromXml(file.xml)
    expect(imported.scope).toEqual(file.state.scope)
    expect(ids(imported.soll)).toEqual(['P002', 'P003', 'P004'])
    expect(imported.tom).toEqual(file.state.tom)
  })

  it('nimmt bei gesetztem Sitzungsdatum dieses; ohne Abteilung die Stellenbezeichnung', () => {
    const dated = stateOf(MASTER.ist, { meta: { ...META, meetingDate: '2027-01-15' } })
    expect(partialFileName(extractPartialState(dated, 'P005').state, CREATED)).toBe('BR-OrgBoard_Teil_Kredit_2027-01-15.xml')
    const noDepartment = parse('ID;Name;Titel;Standort;Manager-ID\nA;Anna;Leitung Süd;FRA;\nB;Bernd;Referent;FRA;A\n')
    expect(partialFileName(extractPartialState(stateOf(noDepartment), 'A').state, CREATED)).toBe('BR-OrgBoard_Teil_Leitung-Sued_2026-12-06.xml')
  })

  it('vergibt bei gleichem Namen eine Kennung, damit keine Datei die andere überschreibt', () => {
    const twin = parse(
      'ID;Name;Titel;Standort;Abteilung;Manager-ID\nR;Rolf;Leitung;FRA;Zentrale;\nA;Anna;Leitung;FRA;Kredit;R\nA1;Max;Referent;FRA;;A\nB;Bernd;Leitung;FRA;Kredit;R\nB1;Eva;Referent;FRA;;B\n',
    )
    const files = extractPartialXmls(stateOf(twin), ['A', 'B'], { createdAt: CREATED })
    expect(files.map((file) => file.fileName)).toEqual(['BR-OrgBoard_Teil_Kredit_A_2026-12-06.xml', 'BR-OrgBoard_Teil_Kredit_B_2026-12-06.xml'])
  })
})

describe('Zerlegen nach Bereichen und Abteilungen', () => {
  it('nennt die Ebenen und die Wurzeln je Ebene samt Umfang', () => {
    expect(splitLevels(MASTER)).toBe(2)
    expect(splitLevelSizes(MASTER)).toEqual([1, 3])
    expect(splitLevels(stateOf([]))).toBe(0)
    expect(splitLevelSizes(stateOf([]))).toEqual([])

    const level1 = listSplitCandidates(MASTER, 1)
    expect(level1).toEqual([
      expect.objectContaining({ rootId: 'P001', label: 'P001 Bereichsleitung Operations', department: 'Operations', level: 1, istPositions: 10, sollPositions: 10 }),
    ])
    const level2 = listSplitCandidates(MASTER, 2)
    expect(level2.map((candidate) => [candidate.rootId, candidate.department, candidate.sollPositions])).toEqual([
      ['P002', 'Zahlungsverkehr', 3],
      ['P005', 'Kredit', 3],
      ['P008', 'Compliance', 3],
    ])
    // Auf Ebene 3 gibt es keine Stelle mit Unterstellten.
    expect(listSplitCandidates(MASTER, 3)).toEqual([])
  })

  it('zählt Funktionsblöcke und Personen im Pool je Teilbaum und nimmt Stellen auf, die nur im IST stehen', () => {
    const released = releasePerson({ soll: MASTER.soll, sollPool: [] }, 'P009', 'DISSOLVE', MASTER.ist)
    const state = stateOf(MASTER.ist, { soll: released.soll, sollPool: released.sollPool })
    const compliance = listSplitCandidates(state, 2).find((candidate) => candidate.rootId === 'P008')!
    expect(compliance).toMatchObject({ sollPositions: 2, istPositions: 3, poolPersons: 1 })
    expect(compliance.capabilities).toBeGreaterThan(0)

    // Eine Abteilung, die im SOLL ganz entfallen ist, bleibt als Wurzel wählbar (nur IST).
    const without = stateOf(MASTER.ist, { soll: removeNode(removeNode(removeNode(MASTER.soll, 'P005'), 'P006'), 'P007') })
    expect(listSplitCandidates(without, 2).map((candidate) => candidate.rootId)).toEqual(['P002', 'P008', 'P005'])
  })
})

describe('Zusammenführen: drei Abteilungen zurück in die Gesamtbank', () => {
  const adminAttributes = { name: '', title: 'Sachbearbeiter neu', grade: 9, location: 'FRA', department: '', isInternal: true }

  /** Drei Teilstände, an denen unabhängig gearbeitet wurde – zwei legen eine neue Stelle an (jeder zählt für sich weiter). */
  function threeEditedParts(): XmlBoardState[] {
    const payments = edited(MASTER, 'P002', (part) => ({
      soll: addNode(updateNode(part.soll, 'P003', { grade: 10 }), 'P002', nextNodeId(part.ist, part.soll), adminAttributes),
    }))
    const credit = edited(MASTER, 'P005', (part) => ({
      soll: addNode(part.soll, 'P005', nextNodeId(part.ist, part.soll), adminAttributes),
    }))
    const compliance = edited(MASTER, 'P008', (part) => {
      const released = releasePerson({ soll: part.soll, sollPool: part.sollPool }, 'P009', 'VACATE', part.ist)
      return { soll: released.soll, sollPool: released.sollPool }
    })
    return [payments, credit, compliance]
  }

  it('übernimmt alle drei Teilbäume, ohne andere Abteilungen zu überschreiben', () => {
    const plan = planXmlMerge(MASTER, threeEditedParts())

    expect(plan.canApply).toBe(true)
    expect(plan.conflicts.filter((entry) => entry.severity === 'error')).toEqual([])
    expect(plan.items.map((item) => [item.rootId, item.action, item.parentId])).toEqual([
      ['P002', 'replace', 'P001'],
      ['P005', 'replace', 'P001'],
      ['P008', 'replace', 'P001'],
    ])

    const merged = applyXmlMerge(MASTER, plan)
    // Die neuen Stellen hießen in beiden Teilständen P005 bzw. P008 und kollidierten mit dem Master: neu vergeben.
    expect(ids(merged.soll)).toEqual(['P001', 'P002', 'P003', 'P004', 'P011', 'P005', 'P006', 'P007', 'P012', 'P008', 'P009', 'P010'])
    expect(node(merged.soll, 'P003').grade).toBe(10)
    expect(node(merged.soll, 'P011')).toMatchObject({ managerId: 'P002', title: 'Sachbearbeiter neu' })
    expect(node(merged.soll, 'P012')).toMatchObject({ managerId: 'P005' })
    // Unberührt: Wurzel, Schwester-Abteilungen und alles, was die Teilstände nicht geändert haben.
    expect(node(merged.soll, 'P001')).toEqual(expect.objectContaining({ name: 'Olga Operations', managerId: null }))
    expect(node(merged.soll, 'P006')).toEqual(node(MASTER.soll, 'P006'))
    // Das IST bleibt, wie es war (nicht ersetzt, kein neuer Teilbaum).
    expect(merged.ist).toBe(MASTER.ist)
    expect(merged.meta).toBe(MASTER.meta)
    // Der Pool des dritten Teilstands ist im Gesamtstand; der Rest des Masters bleibt Master.
    expect(merged.sollPool.map((person) => person.personnelNumber)).toEqual(['b9'])
    expect(node(merged.soll, 'P009').name).toBe('')
  })

  it('meldet die Neuvergabe kollidierender Kennungen und fasst die Änderungen je Teilstand zusammen', () => {
    const plan = planXmlMerge(MASTER, threeEditedParts(), { labels: ['Zahlungsverkehr.xml', 'Kredit.xml', 'Compliance.xml'] })

    const renumbered = kinds(plan, 'STELLEN_ID_NEU_VERGEBEN')
    expect(renumbered.map((entry) => entry.severity)).toEqual(['info', 'info'])
    expect(renumbered[0].message).toContain('Zahlungsverkehr.xml: 1 neue Stellen-Kennung war im Master schon vergeben und wurde neu vergeben (P005 → P011)')
    expect(plan.items[0].renumbered).toEqual([['P005', 'P011']])
    expect(plan.items[1].renumbered).toEqual([['P008', 'P012']])

    expect(plan.items[0].soll).toEqual({ replaced: 3, changed: 1, added: 1, removed: 0 })
    expect(plan.items[1].soll).toEqual({ replaced: 3, changed: 0, added: 1, removed: 0 })
    // Der dritte Teilstand gibt P009 in den Pool: Die Stelle bleibt, die Person wechselt.
    expect(plan.items[2].soll).toEqual({ replaced: 3, changed: 1, added: 0, removed: 0 })
    expect(plan.items[2].pool).toEqual({ added: 1, removed: 0 })
    expect(plan.items[0].ist).toBeNull()
  })

  it('führt unveränderte Teilstände verlustfrei zurück (Rundreise: zerlegen und zusammenführen)', () => {
    const parts = DEPARTMENTS.map((id) => extractPartialState(MASTER, id).state)
    const plan = planXmlMerge(MASTER, parts)

    expect(plan.canApply).toBe(true)
    expect(plan.items.every((item) => item.soll.changed === 0 && item.soll.added === 0 && item.soll.removed === 0)).toBe(true)
    const merged = applyXmlMerge(MASTER, plan)
    expect(sameTree(merged.soll, MASTER.soll)).toBe(true)
    expect(ids(merged.soll)).toEqual(ids(MASTER.soll))
    expect([...merged.tom].map((capability) => capability.id).sort()).toEqual([...MASTER.tom].map((capability) => capability.id).sort())
    expect(merged.sollPool).toEqual([])
  })

  it('führt die Teil-XML-Dateien ebenso zusammen, wenn sie vorher gespeichert und wieder geladen wurden', () => {
    const files = DEPARTMENTS.map((id) => importFromXml(extractPartialXml(MASTER, id, { createdAt: CREATED }).xml))
    const merged = applyXmlMerge(MASTER, planXmlMerge(MASTER, files))
    expect(sameTree(merged.soll, MASTER.soll)).toBe(true)
  })

  it('behält den Platz der Abteilung unter ihren Geschwistern', () => {
    const merged = applyXmlMerge(MASTER, planXmlMerge(MASTER, [edited(MASTER, 'P005', (part) => ({ soll: updateNode(part.soll, 'P006', { grade: 11 }) }))]))
    expect(node(merged.soll, 'P001').children.map((child) => child.id)).toEqual(['P002', 'P005', 'P008'])
  })

  it('ersetzt Funktionsblöcke des Teilbaums an ihrer Stelle und vergibt neue Kennungen bei Kollision', () => {
    const credit = MASTER.tom.filter((capability) => capability.department === 'Kredit')
    const target = credit[0]
    const tomIds = MASTER.tom.map((capability) => capability.id)
    const part = edited(MASTER, 'P005', (cut) => ({
      tom: [
        ...cut.tom.map((capability) => (capability.id === target.id ? { ...capability, sollCutFte: 1, rationale: 'geplant' } : capability)),
        // Dieselbe Kennung wie ein Funktionsblock einer anderen Abteilung: Der neue Block erhält eine neue Kennung.
        { ...newCapability([]), id: MASTER.tom.find((capability) => capability.department === 'Compliance')!.id, name: 'Neuer Block', department: 'Kredit' },
      ],
    }))

    const plan = planXmlMerge(MASTER, [part])
    const merged = applyXmlMerge(MASTER, plan)

    expect(merged.tom.map((capability) => capability.id).slice(0, tomIds.length)).toEqual(tomIds)
    expect(merged.tom.find((capability) => capability.id === target.id)).toMatchObject({ sollCutFte: 1, rationale: 'geplant' })
    const created = merged.tom.find((capability) => capability.name === 'Neuer Block')!
    expect(tomIds).not.toContain(created.id)
    expect(kinds(plan, 'FUNKTIONSBLOCK_ID_NEU_VERGEBEN')).toHaveLength(1)
    expect(plan.items[0].capabilities).toEqual({ replaced: credit.length, added: 1, removed: 0 })
    // Die Funktionsblöcke der anderen Abteilungen bleiben unverändert.
    expect(merged.tom.filter((capability) => capability.department !== 'Kredit' && capability.name !== 'Neuer Block')).toEqual(
      MASTER.tom.filter((capability) => capability.department !== 'Kredit'),
    )
  })

  it('führt einen Teilstand auch in einen anderen Master-Stand, indem der Plan neu berechnet wird', () => {
    const plan = planXmlMerge(MASTER, [edited(MASTER, 'P002', (part) => ({ soll: updateNode(part.soll, 'P003', { grade: 10 }) }))])
    // Ein anderer Master (dieselben Abteilungen, in P005 inzwischen etwas geändert): Der Plan gilt für ihn nicht mehr 1:1.
    const other = stateOf(MASTER.ist, { soll: updateNode(MASTER.soll, 'P006', { grade: 12 }) })
    const merged = applyXmlMerge(other, plan)
    expect(node(merged.soll, 'P003').grade).toBe(10)
    expect(node(merged.soll, 'P006').grade).toBe(12)
  })
})

describe('Zusammenführen: Konflikte', () => {
  it('erkennt dieselbe Personalnummer in zwei Abteilungen und blockiert das Zusammenführen', () => {
    // Zwei Kolleginnen planen unabhängig, dieselbe Person (b6) in ihrer Abteilung zu besetzen.
    const payments = edited(MASTER, 'P002', (part) => ({
      soll: addNode(part.soll, 'P002', 'P020', { name: 'Uwe Unterlagen', personnelNumber: 'b6', title: 'Sachbearbeiter', grade: 9, location: 'FRA', department: '', isInternal: true }),
    }))
    const credit = edited(MASTER, 'P005', (part) => ({ soll: part.soll }))
    const plan = planXmlMerge(MASTER, [payments, credit], { labels: ['A.xml', 'B.xml'] })

    expect(plan.canApply).toBe(false)
    expect(plan.result).toBeUndefined()
    const [duplicate] = kinds(plan, 'PERSONALNUMMER_DOPPELT')
    expect(duplicate).toMatchObject({ severity: 'error', partials: [0, 1] })
    expect(duplicate.message).toBe('Personalnummer „b6“ ist im SOLL mehrfach besetzt: P020 (A.xml), P006 (B.xml).')
    expect(plan.conflicts[0].severity).toBe('error')
    expect(() => applyXmlMerge(MASTER, plan)).toThrow('Das Zusammenführen ist nicht möglich: Personalnummer „b6“')
  })

  it('erkennt auch eine Personalnummer, die im Master außerhalb des Teilbaums schon besetzt ist', () => {
    const payments = edited(MASTER, 'P002', (part) => ({
      soll: addNode(part.soll, 'P002', 'P020', { name: 'Doppelt', personnelNumber: 'B8', title: 'Sachbearbeiter', grade: 9, location: 'FRA', department: '', isInternal: true }),
    }))
    const plan = planXmlMerge(MASTER, [payments])
    expect(plan.canApply).toBe(false)
    expect(kinds(plan, 'PERSONALNUMMER_DOPPELT')[0].message).toBe('Personalnummer „B8“ ist im SOLL mehrfach besetzt: P020 (Teil-XML 1), P008 (Master).')
  })

  it('erkennt auch Personen, die sich eine Stelle teilen', () => {
    const shared = edited(MASTER, 'P005', (part) => ({
      soll: setNodeOccupants(part.soll, 'P007', [
        { name: 'Laura', personnelNumber: 'b3', fte: 0.6, isInternal: true },
        { name: 'Jonas', personnelNumber: 'b30', fte: 0.4, isInternal: true },
      ]),
    }))
    const plan = planXmlMerge(MASTER, [shared])
    expect(kinds(plan, 'PERSONALNUMMER_DOPPELT')[0].message).toContain('„b3“')
    expect(plan.canApply).toBe(false)
  })

  it('meldet kollidierende Stellen-Kennungen als Fehler, wenn sie nicht neu vergeben werden sollen', () => {
    const credit = edited(MASTER, 'P005', (part) => ({
      soll: addNode(part.soll, 'P005', nextNodeId(part.ist, part.soll), { name: '', title: 'Neu', grade: 9, location: 'FRA', department: '', isInternal: true }),
    }))
    const plan = planXmlMerge(MASTER, [credit], { renumber: false })

    expect(plan.canApply).toBe(false)
    const [clash] = kinds(plan, 'STELLEN_ID_KOLLISION')
    expect(clash).toMatchObject({ severity: 'error', partials: [0] })
    expect(clash.message).toContain('Die Stellen-Kennungen P008 sind im Master schon für andere Stellen vergeben.')

    const renumbered = planXmlMerge(MASTER, [credit])
    expect(renumbered.canApply).toBe(true)
    expect(kinds(renumbered, 'STELLEN_ID_NEU_VERGEBEN')).toHaveLength(1)
  })

  it('vergibt neue Kennungen auch zwischen zwei Teilständen neu, die dieselbe neue Kennung nutzen', () => {
    const attributes = { name: '', title: 'Neu', grade: 9, location: 'FRA', department: '', isInternal: true }
    const base = parse('ID;Name;Titel;Standort;Abteilung;Manager-ID\nR;Rolf;Leitung;FRA;Zentrale;\nA;Anna;Leitung;FRA;Nord;R\nB;Bernd;Leitung;FRA;Süd;R\n')
    const master = stateOf(base)
    // In beiden Teilständen ist X1 die nächste freie Kennung.
    const north = edited(master, 'A', (part) => ({ soll: addNode(part.soll, 'A', 'X1', attributes) }))
    const south = edited(master, 'B', (part) => ({ soll: addNode(part.soll, 'B', 'X1', { ...attributes, title: 'Neu Süd' }) }))
    const plan = planXmlMerge(master, [north, south])
    const merged = applyXmlMerge(master, plan)

    expect(ids(merged.soll)).toEqual(['R', 'A', 'X1', 'B', 'X2'])
    expect(node(merged.soll, 'X1').managerId).toBe('A')
    expect(node(merged.soll, 'X2')).toMatchObject({ managerId: 'B', title: 'Neu Süd' })
    expect(plan.items[1].renumbered).toEqual([['X1', 'X2']])
  })

  it('wendet neu vergebene Kennungen auch auf Pool und Funktionsblöcke des Teilstands an', () => {
    const attributes = { name: 'Neu Mitarbeiter', personnelNumber: 'b99', title: 'Sachbearbeiter', grade: 9, location: 'FRA', department: '', isInternal: true }
    const credit = edited(MASTER, 'P005', (part) => {
      const soll = addNode(part.soll, 'P005', 'P008', attributes)
      const released = releasePerson({ soll, sollPool: part.sollPool }, 'P008', 'VACATE', soll)
      return { soll: released.soll, sollPool: released.sollPool }
    })
    expect(credit.sollPool[0]).toMatchObject({ oldNodeId: 'P008', personnelNumber: 'b99' })

    const merged = applyXmlMerge(MASTER, planXmlMerge(MASTER, [credit]))
    expect(merged.sollPool.map((person) => [person.personnelNumber, person.oldNodeId])).toEqual([['b99', 'P011']])
    expect(node(merged.soll, 'P008')).toMatchObject({ name: 'Clara Compliance' })
  })

  it('hängt einen neuen Teilbaum unter seinen Anker und bringt sein IST mit', () => {
    const legal = parse('ID;Name;Personalnummer;Titel;Standort;Grade;Abteilung;Manager-ID\nP050;Neue Leitung;b50;Abteilungsleitung Recht;FRA;12;Recht;\nP051;Mia Recht;b51;Referent Recht;FRA;10;;P050\n')
    const part: XmlBoardState = {
      meta: META,
      ist: legal,
      soll: legal,
      sollPool: [],
      tom: [],
      scope: { type: 'partial', rootId: 'P050', anchorParentId: 'P001', department: 'Recht' },
    }
    const plan = planXmlMerge(MASTER, [part])
    const merged = applyXmlMerge(MASTER, plan)

    expect(plan.items[0]).toMatchObject({ action: 'add', parentId: 'P001', soll: { replaced: 0, added: 2, removed: 0 }, ist: { added: 2 } })
    expect(ids(merged.soll)).toEqual([...ids(MASTER.soll), 'P050', 'P051'])
    expect(node(merged.soll, 'P050').managerId).toBe('P001')
    expect(ids(merged.ist)).toEqual([...ids(MASTER.ist), 'P050', 'P051'])
    // Als letzte Stelle unter dem Anker.
    expect(node(merged.soll, 'P001').children.map((child) => child.id)).toEqual(['P002', 'P005', 'P008', 'P050'])
  })

  describe('fehlender Anker im Master', () => {
    const legal = parse('ID;Name;Titel;Standort;Abteilung;Manager-ID\nP050;Neue Leitung;Abteilungsleitung Recht;FRA;Recht;\nP051;Mia Recht;Referent Recht;FRA;;P050\n')
    const orphan: XmlBoardState = {
      meta: META,
      ist: [],
      soll: legal,
      sollPool: [],
      tom: [],
      scope: { type: 'partial', rootId: 'P050', anchorParentId: 'P099', department: 'Recht' },
    }

    it('hängt den Teilbaum standardmäßig auf oberster Ebene ein und warnt', () => {
      const plan = planXmlMerge(MASTER, [orphan], { labels: ['Recht.xml'] })

      expect(plan.canApply).toBe(true)
      const [warning] = kinds(plan, 'ANKER_FEHLT')
      expect(warning.severity).toBe('warning')
      expect(warning.message).toBe('Recht.xml: Die Führungskraft „P099“ gibt es im SOLL des Masters nicht (mehr). Der Teilbaum „P050“ hängt stattdessen auf oberster Ebene.')
      const merged = applyXmlMerge(MASTER, plan)
      expect(merged.soll.map((root) => root.id)).toEqual(['P001', 'P050'])
      expect(plan.items[0]).toMatchObject({ action: 'add', parentId: null })
    })

    it('überspringt den Teilbaum auf Wunsch; ohne weitere Teilstände gibt es dann nichts zu übernehmen', () => {
      const plan = planXmlMerge(MASTER, [orphan], { missingAnchor: 'skip' })

      expect(kinds(plan, 'ANKER_FEHLT')[0].message).toContain('wird im SOLL übersprungen')
      expect(plan.items[0].action).toBe('skipped')
      expect(plan.canApply).toBe(false)
      expect(plan.result).toBeUndefined()

      // Mit einem weiteren Teilstand wird nur der andere übernommen.
      const credit = edited(MASTER, 'P005', (part) => ({ soll: updateNode(part.soll, 'P006', { grade: 11 }) }))
      const both = planXmlMerge(MASTER, [orphan, credit], { missingAnchor: 'skip' })
      expect(both.canApply).toBe(true)
      expect(both.items.map((item) => item.action)).toEqual(['skipped', 'replace'])
      expect(applyXmlMerge(MASTER, both).soll.map((root) => root.id)).toEqual(['P001'])
    })

    it('findet einen Anker, der erst durch einen anderen Teilstand entsteht', () => {
      const parent = parse('ID;Name;Titel;Standort;Abteilung;Manager-ID\nP040;Neue Bereichsleitung;Bereichsleitung Recht;FRA;Recht;\n')
      const first: XmlBoardState = { meta: META, ist: [], soll: parent, sollPool: [], tom: [], scope: { type: 'partial', rootId: 'P040', anchorParentId: 'P001' } }
      const second: XmlBoardState = { ...orphan, scope: { type: 'partial', rootId: 'P050', anchorParentId: 'P040' } }
      // Der zweite Teilstand steht in der Liste vor dem ersten, dessen neuer Baum sein Anker ist.
      const merged = applyXmlMerge(MASTER, planXmlMerge(MASTER, [second, first]))
      expect(node(merged.soll, 'P050').managerId).toBe('P040')
      expect(node(merged.soll, 'P040').managerId).toBe('P001')
    })
  })

  it('behält die Führungskraft des Masters, wenn der Anker im Teilstand abweicht, und sagt es', () => {
    const part = edited(MASTER, 'P005', (cut) => ({ scope: { ...cut.scope!, anchorParentId: 'P002' } }))
    const plan = planXmlMerge(MASTER, [part])
    expect(kinds(plan, 'ANKER_ABWEICHEND')[0]).toMatchObject({ severity: 'info', message: 'Teil-XML 1: Im Master hängt „P005“ unter „P001“, im Teilstand unter „P002“. Der Master behält seine Führungskraft.' })
    expect(node(applyXmlMerge(MASTER, plan).soll, 'P005').managerId).toBe('P001')
  })

  it('entfernt den Teilbaum im Master, wenn der Teilstand seine Wurzel nicht mehr enthält', () => {
    const part = edited(MASTER, 'P008', () => ({ soll: [] }))
    const plan = planXmlMerge(MASTER, [part])

    expect(plan.items[0]).toMatchObject({ action: 'remove', soll: { replaced: 0, removed: 3 } })
    expect(kinds(plan, 'TEILBAUM_ENTFERNT')[0].severity).toBe('warning')
    const merged = applyXmlMerge(MASTER, plan)
    expect(ids(merged.soll)).toEqual(['P001', 'P002', 'P003', 'P004', 'P005', 'P006', 'P007'])
    // Das IST bleibt; ersetzt wird es nur auf Wunsch.
    expect(ids(merged.ist)).toHaveLength(10)
    expect(ids(applyXmlMerge(MASTER, planXmlMerge(MASTER, [part], { updateIst: false })).ist)).toHaveLength(10)
  })

  it('lehnt Dateien ab, die keine Teilstände sind', () => {
    const plan = planXmlMerge(MASTER, [MASTER, { ...MASTER, scope: { type: 'full' } }], { labels: ['voll.xml', 'voll2.xml'] })

    expect(plan.canApply).toBe(false)
    expect(kinds(plan, 'KEIN_TEILSTAND').map((entry) => entry.partials)).toEqual([[0], [1]])
    expect(kinds(plan, 'KEIN_TEILSTAND')[0].message).toContain('voll.xml ist kein Teilstand')
    expect(plan.items.map((item) => item.action)).toEqual(['skipped', 'skipped'])
  })

  it('lehnt einen Übergangs-Export für einen neuen Arbeitgeber (carveout) ab und verweist auf „XML öffnen“', () => {
    const carveOut: XmlBoardState = { ...MASTER, ist: [], scope: { type: 'carveout', occupancyMode: 'assigned' } }
    const plan = planXmlMerge(MASTER, [carveOut], { labels: ['uebergang.xml'] })

    expect(plan.canApply).toBe(false)
    expect(kinds(plan, 'KEIN_TEILSTAND')).toHaveLength(1)
    expect(kinds(plan, 'KEIN_TEILSTAND')[0].message).toContain('uebergang.xml ist ein Übergangs-Export für einen neuen Arbeitgeber')
    expect(kinds(plan, 'KEIN_TEILSTAND')[0].message).toContain('„XML öffnen“ lädt ihn als eigenes Projekt')
    expect(plan.items.map((item) => item.action)).toEqual(['skipped'])
  })

  it('erkennt überlappende Teilbäume', () => {
    const whole = extractPartialState(MASTER, 'P001').state
    const inner = extractPartialState(MASTER, 'P002').state
    const plan = planXmlMerge(MASTER, [whole, inner])
    expect(plan.canApply).toBe(false)
    expect(kinds(plan, 'UEBERLAPP')[0]).toMatchObject({ severity: 'error', partials: [0, 1] })
    expect(kinds(plan, 'UEBERLAPP')[0].message).toContain('überschneiden sich')
  })

  it('meldet einen leeren Teilstand ohne Gegenstück im Master', () => {
    const empty: XmlBoardState = { meta: META, ist: [], soll: [], sollPool: [], tom: [], scope: { type: 'partial', rootId: 'P077' } }
    const plan = planXmlMerge(MASTER, [empty])
    expect(kinds(plan, 'LEER')).toHaveLength(1)
    expect(plan.canApply).toBe(false)
  })

  it('führt beim Pool doppelte Einträge und Personen zusammen, die inzwischen auf einer Stelle stehen', () => {
    // Teilstand A gibt b3 in den Pool, Teilstand B setzt b3 auf die freie Stelle P007 – und liegt auch selbst im Pool von A.
    const payments = edited(MASTER, 'P002', (part) => {
      const released = releasePerson({ soll: part.soll, sollPool: part.sollPool }, 'P003', 'VACATE', part.ist)
      return { soll: released.soll, sollPool: released.sollPool }
    })
    const credit = edited(MASTER, 'P005', (part) => ({
      soll: updateNode(part.soll, 'P007', { name: 'Sven Sachbearbeiter', personnelNumber: 'b3' }),
    }))
    const plan = planXmlMerge(MASTER, [payments, credit])

    expect(plan.canApply).toBe(true)
    const [seated] = kinds(plan, 'POOL_UND_STELLE')
    expect(seated.severity).toBe('warning')
    expect(seated.message).toContain('Sven Sachbearbeiter [b3]')
    expect(applyXmlMerge(MASTER, plan).sollPool).toEqual([])
  })

  it('nimmt dieselbe Person aus zwei Teilständen nur einmal in den Pool', () => {
    const first = edited(MASTER, 'P002', (part) => {
      const released = releasePerson({ soll: part.soll, sollPool: part.sollPool }, 'P004', 'VACATE', part.ist)
      return { soll: released.soll, sollPool: released.sollPool }
    })
    // Der zweite Teilstand führt dieselbe Person noch im Pool, z. B. von einem früheren Stand.
    const second: XmlBoardState = { ...edited(MASTER, 'P005', () => ({})), sollPool: [{ ...first.sollPool[0], oldNodeId: 'P006' }] }
    const plan = planXmlMerge(MASTER, [first, second])

    expect(plan.canApply).toBe(true)
    expect(kinds(plan, 'POOL_DOPPELT')[0].partials).toEqual([1])
    expect(applyXmlMerge(MASTER, plan).sollPool.map((person) => person.personnelNumber)).toEqual(['b4'])
  })
})

describe('Zusammenführen: IST', () => {
  const retitled = (master: XmlBoardState) =>
    edited(master, 'P005', (part) => ({ ist: updateNode(part.ist, 'P006', { title: 'Sachbearbeiter Kredit (korrigiert)' }) }))

  it('ersetzt das IST nur auf Wunsch', () => {
    const part = retitled(MASTER)
    const without = applyXmlMerge(MASTER, planXmlMerge(MASTER, [part]))
    expect(node(without.ist, 'P006').title).toBe('Sachbearbeiter Kreditabwicklung')
    expect(without.ist).toBe(MASTER.ist)

    const plan = planXmlMerge(MASTER, [part], { updateIst: true })
    expect(plan.items[0].ist).toEqual({ replaced: 3, changed: 1, added: 0, removed: 0 })
    const withIst = applyXmlMerge(MASTER, plan)
    expect(node(withIst.ist, 'P006').title).toBe('Sachbearbeiter Kredit (korrigiert)')
    expect(ids(withIst.ist)).toEqual(ids(MASTER.ist))
  })

  it('erkennt eine Person, die im IST und im SOLL derselben Teilbäume doppelt auftaucht', () => {
    const moved = edited(MASTER, 'P005', (part) => ({
      ist: addNode(part.ist, 'P005', 'P060', { name: 'Doppelt', personnelNumber: 'b2', title: 'X', grade: 9, location: 'FRA', department: '', isInternal: true }),
    }))
    const plan = planXmlMerge(MASTER, [moved], { updateIst: true })
    expect(plan.canApply).toBe(false)
    expect(kinds(plan, 'PERSONALNUMMER_DOPPELT')[0].message).toContain('im IST mehrfach besetzt')
  })
})

describe('Zusammenführen: Rückgängig im Board', () => {
  it('ist ein einziger Schritt für alle Teilstände und lässt sich vollständig zurücknehmen', () => {
    const board = createBoard(MASTER.ist, MASTER.soll, MASTER.sollPool, MASTER.tom)
    const parts = [
      edited(MASTER, 'P002', (part) => ({ soll: updateNode(part.soll, 'P003', { grade: 10 }) })),
      edited(MASTER, 'P005', (part) => ({ soll: updateNode(part.soll, 'P006', { grade: 11 }) })),
      edited(MASTER, 'P008', (part) => ({ soll: moveNode(part.soll, 'P010', 'P009') })),
    ]
    const merged = applyXmlMerge(MASTER, planXmlMerge(MASTER, parts))

    const next = applyMerge(board, merged)
    expect(next.past).toHaveLength(1)
    expect(node(next.soll, 'P003').grade).toBe(10)
    expect(node(next.soll, 'P006').grade).toBe(11)
    expect(node(next.soll, 'P010').managerId).toBe('P009')

    const undone = undoBoard(next)
    expect(undone.soll).toBe(board.soll)
    expect(undone.ist).toBe(board.ist)
    expect(undone.tom).toBe(board.tom)
    expect(undone.sollPool).toBe(board.sollPool)
    expect(undone.past).toHaveLength(0)
  })

  it('lässt das Board unverändert, wenn das Zusammenführen nichts ändert', () => {
    const board = createBoard(MASTER.ist, MASTER.soll, MASTER.sollPool, MASTER.tom)
    expect(applyMerge(board, { ist: board.ist, soll: board.soll, sollPool: board.sollPool, tom: board.tom })).toBe(board)
  })

  it('erkennt auch ein Zusammenführen unveränderter Teilstände als „nichts geändert“, obwohl die Bäume neu aufgebaut sind', () => {
    const board = createBoard(MASTER.ist, MASTER.soll, MASTER.sollPool, MASTER.tom)
    const parts = DEPARTMENTS.map((id) => extractPartialState(MASTER, id).state)
    const merged = applyXmlMerge(MASTER, planXmlMerge(MASTER, parts))

    expect(merged.soll).not.toBe(MASTER.soll)
    expect(applyMerge(board, merged)).toBe(board)
    // Schon eine einzige geänderte Angabe ist ein Schritt für „Rückgängig“.
    const changed = applyXmlMerge(MASTER, planXmlMerge(MASTER, [edited(MASTER, 'P005', (part) => ({ soll: updateNode(part.soll, 'P006', { grade: 11 }) }))]))
    expect(applyMerge(board, changed).past).toHaveLength(1)
  })
})

describe('Großorganisation mit mehr als 1.000 Stellen', () => {
  const large = buildLargeOrg()
  const master = stateOf(large)

  it('zerlegt nach Bereichen und Abteilungen', () => {
    expect(flattenTree(large)).toHaveLength(1010)
    expect(splitLevels(master)).toBe(2)
    expect(splitLevelSizes(master)).toEqual([10, 100])
    expect(listSplitCandidates(master, 1)).toHaveLength(10)
    const departments = listSplitCandidates(master, 2)
    expect(departments).toHaveLength(100)
    expect(departments[0]).toMatchObject({ rootId: 'P0002', department: 'Abteilung 01-01', sollPositions: 10 })
    // Ein Bereich enthält 101 Stellen: Leitung und 10 Abteilungen mit je 10.
    expect(listSplitCandidates(master, 1)[0]).toMatchObject({ rootId: 'P0001', sollPositions: 101, istPositions: 101 })
  })

  it('führt zehn Bereiche in kurzer Zeit verlustfrei zurück', () => {
    const parts = large.map((root) => extractPartialState(master, root.id).state)
    const started = performance.now()
    const plan = planXmlMerge(master, parts)
    const merged = applyXmlMerge(master, plan)
    const elapsed = performance.now() - started

    expect(plan.canApply).toBe(true)
    expect(flattenTree(merged.soll)).toHaveLength(1010)
    expect(sameTree(merged.soll, master.soll)).toBe(true)
    expect(merged.tom).toHaveLength(master.tom.length)
    // Großzügige Grenze gegen einen quadratischen Aufwand; der Durchlauf braucht einen Bruchteil davon.
    expect(elapsed).toBeLessThan(5000)
  })

  it('ersetzt drei von hundert Abteilungen und lässt die übrigen 97 unberührt', () => {
    // Abteilungsleitungen: P0002, P0012, P0022 … (je Abteilung eine Leitung und neun Mitarbeitende).
    const parts = ['P0002', 'P0012', 'P0022'].map((rootId) =>
      edited(master, rootId, (part) => {
        const member = flattenTree(part.soll)[1].id
        return { soll: updateNode(part.soll, member, { grade: 13 }) }
      }),
    )
    const plan = planXmlMerge(master, parts)
    const merged = applyXmlMerge(master, plan)

    const changed = flattenTree(merged.soll).filter((entry) => entry.grade === 13)
    expect(changed.map((entry) => entry.id)).toEqual(['P0003', 'P0013', 'P0023'])
    expect(plan.items.map((item) => item.soll.changed)).toEqual([1, 1, 1])
    expect(flattenTree(merged.soll)).toHaveLength(1010)
    // Alle anderen 1.007 Stellen sind unverändert (verglichen ohne die Inhalte der Unterstellten).
    const shape = (entry: EmployeeNode) => ({ ...entry, children: entry.children.map((child) => child.id) })
    const changedIds = new Set(changed.map((entry) => entry.id))
    const rest = (tree: OrgTree) => flattenTree(tree).filter((entry) => !changedIds.has(entry.id)).map(shape)
    expect(rest(merged.soll)).toHaveLength(1007)
    expect(rest(merged.soll)).toEqual(rest(master.soll))
  })
})
