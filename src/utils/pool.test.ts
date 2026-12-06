import { describe, expect, it } from 'vitest'
import type { EmployeeNode, OrgTree, PoolPerson } from '../types.ts'
import { isVacant } from './betrvg.ts'
import { assignPoolPerson, dismissPoolPerson, reconcilePool, releasePerson, type PlanState } from './pool.ts'
import { parseQuickInput } from './quickInput.ts'
import { flattenTree } from './tree.ts'
import { addNode, moveNode, updateNode } from './treeEdit.ts'

function tree(text: string): OrgTree {
  const result = parseQuickInput(text)
  expect(result.issues).toEqual([])
  return result.tree
}

const IST = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Head of Ordering; FRA; 12; Ordering
    P003; Carla; Sachbearbeiterin; FRA; 9; ; ; ; b10003
    P004; David; Sachbearbeiter; FRA; 9
      P007; Hugo; Praktikant; FRA; 5
  P005; Emil Probe; Referent; DUS; 10; Client Output; EXT
  P006; N.N.; Senior Analyst; FRA; 11
`)

const CARLA: PoolPerson = {
  oldNodeId: 'P003',
  name: 'Carla',
  personnelNumber: 'b10003',
  oldTitle: 'Sachbearbeiterin',
  oldGrade: 9,
  oldLocation: 'FRA',
  oldDepartment: 'Ordering',
  isInternal: true,
}

const node = (from: OrgTree, id: string): EmployeeNode => flattenTree(from).find((candidate) => candidate.id === id)!
const start = (soll: OrgTree = IST, sollPool: readonly PoolPerson[] = []): PlanState => ({ soll, sollPool })

describe('releasePerson', () => {
  it('löst nur die Person von der Stelle: Die Stelle bleibt vakant, die Person liegt mit ihrer bisherigen Stelle im Pool', () => {
    const next = releasePerson(start(), 'P003', 'VACATE', IST)

    expect(node(next.soll, 'P003')).toMatchObject({ name: '', title: 'Sachbearbeiterin', grade: 9, managerId: 'P002' })
    expect(node(next.soll, 'P003')).not.toHaveProperty('personnelNumber')
    expect(isVacant(node(next.soll, 'P003'))).toBe(true)
    expect(next.sollPool).toEqual([CARLA])
    // Der Ausgangsbaum bleibt unberührt.
    expect(node(IST, 'P003')).toMatchObject({ name: 'Carla', personnelNumber: 'b10003' })
  })

  it('streicht die Stelle samt Kachel: Unterstellte rücken auf, die Person liegt im Pool', () => {
    const next = releasePerson(start(), 'P004', 'DISSOLVE', IST)

    expect(flattenTree(next.soll).map((candidate) => candidate.id)).toEqual(['P001', 'P002', 'P003', 'P007', 'P005', 'P006'])
    expect(node(next.soll, 'P007').managerId).toBe('P002')
    expect(next.sollPool).toEqual([
      {
        oldNodeId: 'P004',
        name: 'David',
        oldTitle: 'Sachbearbeiter',
        oldGrade: 9,
        oldLocation: 'FRA',
        oldDepartment: 'Ordering',
        isInternal: true,
      },
    ])
  })

  it('entfernt Stelle und Person komplett, ohne Pool', () => {
    const pool = [CARLA]
    const next = releasePerson(start(IST, pool), 'P004', 'REMOVE', IST)

    expect(node(next.soll, 'P004')).toBeUndefined()
    expect(node(next.soll, 'P007').managerId).toBe('P002')
    expect(next.sollPool).toBe(pool)
  })

  it('lässt den Stand bei vakanten und unbekannten Stellen unverändert', () => {
    const initial = start()
    for (const mode of ['VACATE', 'DISSOLVE', 'REMOVE'] as const) {
      expect(releasePerson(initial, 'P006', mode, IST)).toBe(initial)
      expect(releasePerson(initial, 'P999', mode, IST)).toBe(initial)
    }
  })

  it('nimmt die bisherige Stelle aus dem IST, auch wenn das SOLL die Person inzwischen verändert hat', () => {
    const planned = updateNode(moveNode(IST, 'P003', 'P005'), 'P003', { grade: 11, title: 'Senior Sachbearbeiterin' })
    const next = releasePerson(start(planned), 'P003', 'VACATE', IST)

    expect(next.sollPool).toEqual([CARLA])
  })

  it('nimmt ohne Stelle im IST (geplante Einstellung) die Stelle im SOLL', () => {
    const planned = addNode(IST, 'P002', 'P008', {
      name: 'Fiona Neu',
      title: 'Referentin',
      grade: 10,
      location: 'FRA',
      department: '',
      isInternal: true,
    })
    const next = releasePerson(start(planned), 'P008', 'VACATE', IST)

    expect(next.sollPool).toEqual([
      {
        oldNodeId: 'P008',
        name: 'Fiona Neu',
        oldTitle: 'Referentin',
        oldGrade: 10,
        oldLocation: 'FRA',
        oldDepartment: 'Ordering',
        isInternal: true,
      },
    ])
  })

  it('führt externe Personen mit Status und der Abteilung ihrer bisherigen Stelle', () => {
    const next = releasePerson(start(), 'P005', 'DISSOLVE', IST)
    expect(next.sollPool).toMatchObject([
      { oldNodeId: 'P005', name: 'Emil Probe', oldLocation: 'DUS', oldDepartment: 'Client Output', isInternal: false },
    ])
  })

  it('legt dieselbe Person nie doppelt in den Pool', () => {
    const pool = [CARLA]
    const next = releasePerson(start(IST, pool), 'P003', 'VACATE', IST)

    expect(isVacant(node(next.soll, 'P003'))).toBe(true)
    expect(next.sollPool).toBe(pool)
  })
})

describe('assignPoolPerson', () => {
  const pooled = releasePerson(start(), 'P003', 'VACATE', IST)

  it('besetzt die Vakanz mit der Person: Name, Personalnummer und Status wechseln, die Stelle bleibt die ausgeschriebene', () => {
    const next = assignPoolPerson(pooled, 0, 'P006')

    expect(node(next.soll, 'P006')).toMatchObject({
      name: 'Carla',
      personnelNumber: 'b10003',
      isInternal: true,
      title: 'Senior Analyst',
      grade: 11,
      managerId: 'P001',
    })
    expect(next.sollPool).toEqual([])
  })

  it('setzt die Person auch auf ihre bisherige Stelle zurück', () => {
    const next = assignPoolPerson(pooled, 0, 'P003')
    expect(node(next.soll, 'P003')).toMatchObject({ name: 'Carla', personnelNumber: 'b10003' })
    expect(next.sollPool).toEqual([])
  })

  it('übernimmt den Status extern der Person', () => {
    const external = releasePerson(start(), 'P005', 'VACATE', IST)
    const next = assignPoolPerson(external, 0, 'P006')
    expect(node(next.soll, 'P006')).toMatchObject({ name: 'Emil Probe', isInternal: false })
  })

  it('lässt den Stand unverändert, wenn die Stelle nicht vakant oder unbekannt ist oder die Person fehlt', () => {
    expect(assignPoolPerson(pooled, 0, 'P002')).toBe(pooled)
    expect(assignPoolPerson(pooled, 0, 'P999')).toBe(pooled)
    expect(assignPoolPerson(pooled, 1, 'P006')).toBe(pooled)
    expect(assignPoolPerson(pooled, -1, 'P006')).toBe(pooled)
  })

  it('lässt den Stand unverändert, wenn die Personalnummer im SOLL schon an anderer Stelle geführt wird', () => {
    const clash = start(updateNode(pooled.soll, 'P004', { personnelNumber: 'B10003' }), pooled.sollPool)
    expect(assignPoolPerson(clash, 0, 'P006')).toBe(clash)
  })
})

describe('dismissPoolPerson', () => {
  const pooled = releasePerson(releasePerson(start(), 'P003', 'VACATE', IST), 'P004', 'DISSOLVE', IST)

  it('nimmt die gewählte Person aus dem Pool und lässt das SOLL unverändert', () => {
    expect(pooled.sollPool.map((person) => person.name)).toEqual(['Carla', 'David'])
    const next = dismissPoolPerson(pooled, 0)

    expect(next.sollPool.map((person) => person.name)).toEqual(['David'])
    expect(next.soll).toBe(pooled.soll)
  })

  it('lässt den Stand bei unbekanntem Eintrag unverändert', () => {
    expect(dismissPoolPerson(pooled, 2)).toBe(pooled)
    expect(dismissPoolPerson(pooled, -1)).toBe(pooled)
    expect(dismissPoolPerson(pooled, 0.5)).toBe(pooled)
  })
})

describe('reconcilePool', () => {
  const pooled = releasePerson(start(), 'P003', 'VACATE', IST)

  it('nimmt Personen aus dem Pool, die im SOLL inzwischen auf einer Stelle geführt werden', () => {
    // Der Name wird von Hand in eine Vakanz eingetragen, die Personalnummer in anderer Schreibweise.
    const typed = updateNode(pooled.soll, 'P006', { name: 'Carla', personnelNumber: 'B10003' })
    expect(reconcilePool(typed, pooled.sollPool)).toEqual([])
  })

  it('erkennt dieselbe Person auch ohne Personalnummer am Namen', () => {
    const withoutNumber: PoolPerson = { ...CARLA, personnelNumber: undefined }
    const typed = updateNode(pooled.soll, 'P006', { name: ' carla ' })
    expect(reconcilePool(typed, [withoutNumber])).toEqual([])
  })

  it('belässt Personen im Pool, die im SOLL nicht stehen, und liefert dann dieselbe Liste', () => {
    expect(reconcilePool(pooled.soll, pooled.sollPool)).toBe(pooled.sollPool)
    expect(reconcilePool(pooled.soll, [])).toEqual([])
  })

  it('belässt gleichnamige Personen ohne Personalnummer im Pool, damit kein ungeklärter Fall verloren geht', () => {
    const twins = tree(`
P001; Anna; Leitung; FRA
  P002; Maria Müller; Referentin; FRA
  P003; Maria Müller; Analystin; FRA
`)
    const pool: PoolPerson[] = [{ ...CARLA, name: 'Maria Müller', personnelNumber: undefined }]
    expect(reconcilePool(twins, pool)).toBe(pool)
  })

  it('unterscheidet Personen mit verschiedener Personalnummer trotz gleichen Namens', () => {
    const typed = updateNode(pooled.soll, 'P006', { name: 'Carla', personnelNumber: 'x999' })
    expect(reconcilePool(typed, pooled.sollPool)).toBe(pooled.sollPool)
  })
})
