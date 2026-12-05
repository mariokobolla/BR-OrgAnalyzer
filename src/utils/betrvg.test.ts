import { describe, expect, it } from 'vitest'
import type { DiffFinding, OrgTree } from '../types.ts'
import { analyzeDiff } from './betrvg.ts'
import { parseQuickInput } from './quickInput.ts'
import { addNode, moveNode, removeNode, updateNode, type NodeAttributes } from './treeEdit.ts'

function tree(text: string): OrgTree {
  const result = parseQuickInput(text)
  expect(result.issues).toEqual([])
  return result.tree
}

const IST = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Head of Ordering; FRA; 12; Ordering
    P003; Carla; Sachbearbeiterin; FRA; 9
  P004; David; Referent; FRA; 10
  P005; Greta; Head of Client Services; PAR; 12; Client Services
    P006; Hugo; Analyst; PAR; 8
`)

const VACANT: NodeAttributes = {
  name: '',
  title: 'Sachbearbeiter/in',
  grade: 9,
  location: 'FRA',
  department: '',
  isInternal: true,
}

function findingsFor(soll: OrgTree, nodeId: string): DiffFinding[] {
  return analyzeDiff(IST, soll).findings.filter((finding) => finding.nodeId === nodeId)
}

describe('analyzeDiff', () => {
  it('meldet nichts, wenn SOLL dem IST entspricht', () => {
    expect(analyzeDiff(IST, structuredClone(IST)).findings).toEqual([])
  })

  it('erkennt beim Umhängen eine Versetzung mit Führungs- und Abteilungswechsel', () => {
    expect(findingsFor(moveNode(IST, 'P004', 'P002'), 'P004')).toEqual([
      {
        kind: 'VERSETZUNG_99',
        nodeId: 'P004',
        brRelevant: true,
        reasons: ['MANAGER_WECHSEL', 'ABTEILUNGS_WECHSEL'],
        oldManagerId: 'P001',
        newManagerId: 'P002',
        oldDepartment: 'PWM',
        newDepartment: 'Ordering',
        oldLocation: 'FRA',
        newLocation: 'FRA',
      },
    ])
  })

  it('lässt eine Einheit beim Umhängen ihrer Leitung bestehen und meldet deren Team nicht', () => {
    const soll = moveNode(IST, 'P002', 'P005')
    expect(findingsFor(soll, 'P002')).toMatchObject([{ kind: 'VERSETZUNG_99', reasons: ['MANAGER_WECHSEL'] }])
    expect(findingsFor(soll, 'P003')).toEqual([])
  })

  it('meldet die Umbenennung einer Einheit als Abteilungswechsel für alle, die sie erben', () => {
    const soll = updateNode(IST, 'P002', { department: 'Business Services' })
    for (const nodeId of ['P002', 'P003']) {
      expect(findingsFor(soll, nodeId)).toMatchObject([
        { kind: 'VERSETZUNG_99', reasons: ['ABTEILUNGS_WECHSEL'], newDepartment: 'Business Services' },
      ])
    }
  })

  it('leitet die BR-Zuständigkeit aus altem oder neuem Standort ab', () => {
    const leavesJurisdiction = findingsFor(updateNode(IST, 'P004', { location: 'PAR' }), 'P004')
    expect(leavesJurisdiction).toMatchObject([
      { kind: 'VERSETZUNG_99', reasons: ['STANDORT_WECHSEL'], brRelevant: true },
    ])

    const outsideJurisdiction = findingsFor(updateNode(IST, 'P006', { location: 'TUN' }), 'P006')
    expect(outsideJurisdiction).toMatchObject([
      { kind: 'VERSETZUNG_99', reasons: ['STANDORT_WECHSEL'], brRelevant: false },
    ])
  })

  it('unterscheidet Höher-, Rück- und unbestimmte Eingruppierung', () => {
    const kindFor = (grade: number | null) => findingsFor(updateNode(IST, 'P004', { grade }), 'P004')[0]?.kind
    expect(kindFor(11)).toBe('HOEHERGRUPPIERUNG')
    expect(kindFor(9)).toBe('RUECKGRUPPIERUNG')
    expect(kindFor(null)).toBe('EINGRUPPIERUNG')
  })

  it('meldet neue vakante Stellen nach § 93 und neue besetzte Stellen als Zugang', () => {
    const vacant = findingsFor(addNode(IST, 'P002', 'P007', VACANT), 'P007')
    expect(vacant).toMatchObject([{ kind: 'NEUE_STELLE_93', origin: 'NEU', brRelevant: true }])

    const filled = findingsFor(addNode(IST, 'P002', 'P007', { ...VACANT, name: 'Emil' }), 'P007')
    expect(filled).toMatchObject([{ kind: 'ZUGANG_99', isNewPosition: true, personName: 'Emil' }])
  })

  it('meldet eine Führungsspanne erst ab dem neunten direkten Mitarbeitenden', () => {
    let soll = IST
    for (let index = 0; index < 7; index++) soll = addNode(soll, 'P002', `N${index}`, { ...VACANT, name: `Person ${index}` })
    expect(findingsFor(soll, 'P002')).toEqual([])

    soll = addNode(soll, 'P002', 'N7', { ...VACANT, name: 'Person 7' })
    expect(findingsFor(soll, 'P002')).toMatchObject([
      { kind: 'FUEHRUNGSSPANNE', directReports: 9, previousDirectReports: 1 },
    ])
  })

  it('meldet entfallene Stellen und die Folgen für das bisherige Team', () => {
    const soll = removeNode(IST, 'P002')
    expect(findingsFor(soll, 'P002')).toMatchObject([{ kind: 'WEGFALL', positionRemoved: true, personName: 'Bernd' }])
    expect(findingsFor(soll, 'P003')).toMatchObject([
      {
        kind: 'VERSETZUNG_99',
        reasons: ['MANAGER_WECHSEL', 'ABTEILUNGS_WECHSEL'],
        newManagerId: 'P001',
        newDepartment: 'PWM',
      },
    ])
  })

  it('behandelt einen Wechsel der Besetzung als Wegfall und Zugang statt als Versetzung', () => {
    const vacated = updateNode(moveNode(IST, 'P004', 'P002'), 'P004', { name: '' })
    expect(findingsFor(vacated, 'P004').map((finding) => finding.kind)).toEqual(['WEGFALL', 'NEUE_STELLE_93'])

    const replaced = updateNode(moveNode(IST, 'P004', 'P002'), 'P004', { name: 'Emil' })
    expect(findingsFor(replaced, 'P004').map((finding) => finding.kind)).toEqual(['WEGFALL', 'ZUGANG_99'])
  })
})
