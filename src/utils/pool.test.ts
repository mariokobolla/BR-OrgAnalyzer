import { describe, expect, it } from 'vitest'
import type { EmployeeNode, OrgTree, PoolPerson } from '../types.ts'
import { analyzeDiff, checkContinuedEmployment, countStaffReduction, isVacant } from './betrvg.ts'
import { occupancyOf } from './occupancy.ts'
import {
  acceptSuggestedOccupant,
  assignPoolPerson,
  dismissPoolPerson,
  moveToRetentionPool,
  moveToTransferPool,
  objectToTransfer,
  reconcilePool,
  recordObjection,
  releasePerson,
  setSuggestedTarget,
  setTransferConsent,
  setTransferNoticeDate,
  splitPool,
  withdrawPerson,
  type PlanState,
} from './pool.ts'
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

describe('Pool bei mehreren Besetzungen je Stelle (n:1)', () => {
  // P003 im Job-Sharing (60 % + 40 %), P004 voll besetzt, P005 vakant.
  const SHARED = tree(
    [
      'ID;Name;Personalnummer;Titel;Standort;Grade;Teilzeitquote;Manager',
      'P001;Anna;b1;Bereichsleitung;FRA;14;100%;',
      'P003;Laura Hoffmann;b20004;Sachbearbeitung;FRA;9;60%;P001',
      'P003;Jonas Richter;b20011;Sachbearbeitung;FRA;9;40%;P001',
      'P004;Carla;b4;Sachbearbeitung;FRA;9;100%;P001',
      'P005;N.N.;;Sachbearbeitung;FRA;9;100%;P001',
    ].join('\n'),
  )
  const LAURA_POOL: PoolPerson = {
    oldNodeId: 'P003',
    name: 'Laura Hoffmann',
    personnelNumber: 'b20004',
    oldTitle: 'Sachbearbeitung',
    oldGrade: 9,
    oldLocation: 'FRA',
    oldDepartment: '',
    isInternal: true,
    fte: 0.6,
  }
  const shares = (from: OrgTree, id: string) =>
    (node(from, id).occupants ?? []).map((person) => [person.name, person.fte])

  it('löst nur eine Teilzeitkraft von der Stelle: Die andere bleibt, der Anteil der gelösten ist eine Teilvakanz', () => {
    const next = releasePerson(start(SHARED), 'P003', 'VACATE', SHARED, 0)

    expect(node(next.soll, 'P003')).toMatchObject({
      name: 'Jonas Richter',
      personnelNumber: 'b20011',
      fte: 0.4,
      positionCapacity: 1,
    })
    expect(next.sollPool).toEqual([LAURA_POOL])
    // Der Ausgangsbaum bleibt unberührt.
    expect(shares(SHARED, 'P003')).toEqual([
      ['Laura Hoffmann', 0.6],
      ['Jonas Richter', 0.4],
    ])
  })

  it('löst ohne Angabe der Person alle: Die Stelle wird vakant, beide liegen mit ihrem Anteil im Pool', () => {
    const next = releasePerson(start(SHARED), 'P003', 'VACATE', SHARED)

    expect(isVacant(node(next.soll, 'P003'))).toBe(true)
    expect(node(next.soll, 'P003')).toMatchObject({ name: '' })
    expect(node(next.soll, 'P003')).not.toHaveProperty('occupants')
    expect(next.sollPool.map((person) => [person.name, person.fte])).toEqual([
      ['Laura Hoffmann', 0.6],
      ['Jonas Richter', 0.4],
    ])
  })

  it('streicht beim Auflösen die ganze Stelle; alle Personen darauf liegen im Pool', () => {
    // Auch mit Angabe einer Person: Die Stelle entfällt als Ganzes.
    for (const index of [undefined, 1]) {
      const next = releasePerson(start(SHARED), 'P003', 'DISSOLVE', SHARED, index)
      expect(node(next.soll, 'P003')).toBeUndefined()
      expect(next.sollPool.map((person) => person.name)).toEqual(['Laura Hoffmann', 'Jonas Richter'])
    }
  })

  it('entfernt beim Austritt nur die gewählte Person; die Stelle bleibt, der Pool bleibt unberührt', () => {
    const pool = [LAURA_POOL]
    const next = releasePerson(start(SHARED, pool), 'P003', 'REMOVE', SHARED, 1)

    expect(node(next.soll, 'P003')).toMatchObject({ name: 'Laura Hoffmann', fte: 0.6, positionCapacity: 1 })
    expect(next.sollPool).toBe(pool)
    // Ohne Angabe der Person entfällt die ganze Stelle.
    expect(node(releasePerson(start(SHARED), 'P003', 'REMOVE', SHARED).soll, 'P003')).toBeUndefined()
  })

  it('lässt den Stand bei einer unbekannten Person der Stelle unverändert', () => {
    const initial = start(SHARED)
    for (const index of [2, -1, 0.5]) {
      expect(releasePerson(initial, 'P003', 'VACATE', SHARED, index)).toBe(initial)
      expect(releasePerson(initial, 'P003', 'REMOVE', SHARED, index)).toBe(initial)
    }
  })

  it('besetzt eine Teilvakanz aus dem Pool mit dem eigenen Anteil, höchstens bis zur freien Kapazität', () => {
    const released = releasePerson(start(SHARED), 'P003', 'VACATE', SHARED, 0)

    // Laura (60 %) auf die vakante Stelle P005: eigener Anteil, 40 % bleiben als Teilvakanz offen.
    const vacancy = assignPoolPerson(released, 0, 'P005')
    expect(node(vacancy.soll, 'P005')).toMatchObject({ name: 'Laura Hoffmann', fte: 0.6, positionCapacity: 1 })
    expect(vacancy.sollPool).toEqual([])

    // Carla (100 %) wechselt in den Pool und wird zur Teilvakanz von P003 gesetzt: Sie bekommt nur die freien 60 %.
    const carla = releasePerson(released, 'P004', 'VACATE', SHARED)
    const index = carla.sollPool.findIndex((person) => person.name === 'Carla')
    const filled = assignPoolPerson(carla, index, 'P003')
    expect(shares(filled.soll, 'P003')).toEqual([
      ['Jonas Richter', 0.4],
      ['Carla', 0.6],
    ])
    expect(filled.sollPool.map((person) => person.name)).toEqual(['Laura Hoffmann'])
  })

  it('lässt den Stand unverändert, wenn die Stelle voll besetzt ist', () => {
    const released = releasePerson(start(SHARED), 'P003', 'VACATE', SHARED, 0)
    expect(assignPoolPerson(released, 0, 'P004')).toBe(released)
    // 60 % + 40 % sind die volle Kapazität der Stelle.
    const full = start(SHARED, [LAURA_POOL])
    expect(assignPoolPerson(full, 0, 'P003')).toBe(full)
  })

  it('führt den ganzen Lebenszyklus: Anteil räumen, Pool, andere Vakanz besetzen, Rest im Pool', () => {
    // 1. Laura (60 %) wird von der geteilten Stelle gelöst, Jonas bleibt.
    const step1 = releasePerson(start(SHARED), 'P003', 'VACATE', SHARED, 0)
    // 2. Carla wird von ihrer Stelle gelöst: zwei Personen im Pool, P004 und P005 sind vakant, P003 hat 60 % frei.
    const step2 = releasePerson(step1, 'P004', 'VACATE', SHARED)
    expect(step2.sollPool.map((person) => person.name)).toEqual(['Laura Hoffmann', 'Carla'])
    // 3. Laura besetzt die andere Vakanz P005 – mit 60 %, der Rest von P005 bleibt offen.
    const step3 = assignPoolPerson(step2, 0, 'P005')
    expect(node(step3.soll, 'P005')).toMatchObject({ name: 'Laura Hoffmann', fte: 0.6 })
    // 4. Rest im Pool: Carla bleibt ohne Planstelle.
    expect(step3.sollPool.map((person) => person.name)).toEqual(['Carla'])

    // Der Vergleich zeigt die Person im Pool, die zwei Teilvakanzen und die Versetzung von Laura.
    const { findings } = analyzeDiff(SHARED, step3.soll, step3.sollPool)
    const brief = findings.map((finding) => `${finding.nodeId}:${finding.kind}`)
    expect(brief).toEqual(expect.arrayContaining(['P003:NEUE_STELLE_93', 'P004:NEUE_STELLE_93', 'P005:VERSETZUNG_99', 'P004:VERBLEIB_POOL']))
    const partial = findings.find((finding) => finding.kind === 'NEUE_STELLE_93' && finding.nodeId === 'P003')
    expect(partial).toMatchObject({ origin: 'TEILVAKANZ', openFte: 0.6, movedToNodeId: 'P005' })
    // Weiterbeschäftigung prüfen: Carla im Pool, eine Vakanz (P004) und zwei Teilvakanzen (P003, P005).
    expect(checkContinuedEmployment(findings, step3.soll)?.detail).toBe(
      '1 Mitarbeitende ohne Planstelle im Pool gegenüber 1 unbesetzten Vakanz und 2 Teilvakanzen (freier Stellenanteil) im SOLL.',
    )
  })
})

describe('Zwei Pools: Pool 1 (Verbleib ungeklärt) und Pool 2 (Übergang § 613a BGB)', () => {
  /** SOLL mit einer zusätzlichen Vakanz P008, damit Personen in Pool 1 den Weiterbeschäftigungs-Hinweis auslösen können */
  const WITH_VACANCY = addNode(IST, 'P002', 'P008', {
    name: '',
    title: 'Sachbearbeiter/in',
    grade: 9,
    location: 'FRA',
    department: '',
    isInternal: true,
  })
  const findings = (state: PlanState) => analyzeDiff(IST, state.soll, state.sollPool).findings
  const inquiries = (state: PlanState) => countStaffReduction(findings(state), IST)
  const hint = (state: PlanState) => checkContinuedEmployment(findings(state), state.soll)
  /** Carla verlässt ihre Stelle und liegt in Pool 1 bzw. – mit `transfer` – in Pool 2 */
  const released = (transfer: boolean) => releasePerson(start(WITH_VACANCY), 'P003', 'VACATE', IST, undefined, transfer)
  const IN_POOL_2: PoolPerson = { ...CARLA, transfer: true }
  const SUGGESTION = { name: 'Carla', personnelNumber: 'b10003', fte: 1, isInternal: true }
  const suggestions = (state: PlanState, id: string) => node(state.soll, id).suggestedOccupants

  it('legt beim Lösen wahlweise in Pool 2 (Übergang § 613a): mit Kennzeichen, ohne Wirkung beim Austritt', () => {
    expect(released(true).sollPool).toEqual([IN_POOL_2])
    expect(released(false).sollPool).toEqual([CARLA])
    expect(releasePerson(start(), 'P004', 'DISSOLVE', IST, undefined, true).sollPool).toMatchObject([
      { name: 'David', transfer: true },
    ])
    expect(releasePerson(start(), 'P003', 'REMOVE', IST, undefined, true).sollPool).toEqual([])
  })

  it('trennt den Pool in Pool 1 (auch mit Widerspruch) und Pool 2 und behält die Position im gemeinsamen Pool', () => {
    const pool: PoolPerson[] = [CARLA, { ...CARLA, name: 'David', transfer: true }, { ...CARLA, name: 'Emil', objected613a: true }]
    const { retention, transfer } = splitPool(pool)

    expect(retention.map((entry) => [entry.person.name, entry.index])).toEqual([
      ['Carla', 0],
      ['Emil', 2],
    ])
    expect(transfer.map((entry) => [entry.person.name, entry.index])).toEqual([['David', 1]])
    expect(splitPool([])).toEqual({ retention: [], transfer: [] })
  })

  it('zählt Pool 2 nicht als Personalabbau und löst keinen Weiterbeschäftigungs-Hinweis aus; Pool 1 zählt voll', () => {
    expect(inquiries(released(false))).toBe(1)
    expect(hint(released(false))?.poolPersons).toBe(1)

    expect(inquiries(released(true))).toBe(0)
    expect(hint(released(true))).toBeNull()
  })

  it('Widerspruch nach § 613a Abs. 6 BGB: Die Person wechselt nach Pool 1 und zählt sofort bei § 111 und § 102 mit', () => {
    const before = setSuggestedTarget(setTransferConsent(released(true), 0, 'no_objection'), 0, 'P003')
    expect(before.sollPool).toEqual([{ ...IN_POOL_2, transferConsent: 'no_objection', suggestedTargetId: 'P003' }])
    expect(inquiries(before)).toBe(0)

    const objected = objectToTransfer(before, 0)

    // Status und Zielstelle beim neuen Arbeitgeber entfallen, der Widerspruch ist vermerkt.
    expect(objected.sollPool).toEqual([{ ...CARLA, objected613a: true }])
    expect(objected.soll).toBe(before.soll)
    expect(splitPool(objected.sollPool).retention).toHaveLength(1)
    expect(inquiries(objected)).toBe(1)
    expect(hint(objected)?.detail).toBe(
      '1 Mitarbeitende ohne Planstelle im Pool gegenüber 3 unbesetzten Vakanzen im SOLL.',
    )
    expect(findings(objected).find((finding) => finding.kind === 'VERBLEIB_POOL')).toMatchObject({
      personName: 'Carla',
      objected613a: true,
    })
    expect(findings(objected).find((finding) => finding.kind === 'VERBLEIB_POOL')).not.toHaveProperty('transfer')
  })

  it('verschiebt zwischen den Pools: nach Pool 2 entfällt ein Widerspruch, zurück nach Pool 1 entfallen Status und Zielstelle', () => {
    const objected = objectToTransfer(released(true), 0)

    const back = moveToTransferPool(objected, 0)
    expect(back.sollPool).toEqual([IN_POOL_2])
    expect(inquiries(back)).toBe(0)

    const planned = setSuggestedTarget(setTransferConsent(back, 0, 'consented'), 0, 'P003')
    const retained = moveToRetentionPool(planned, 0)
    expect(retained.sollPool).toEqual([CARLA])
    expect(retained.sollPool[0]).not.toHaveProperty('objected613a')
    expect(inquiries(retained)).toBe(1)
  })

  it('lässt den Stand unverändert, wenn die Person im anderen Pool liegt oder es sie nicht gibt', () => {
    const pool1 = released(false)
    const pool2 = released(true)

    expect(moveToTransferPool(pool2, 0)).toBe(pool2)
    expect(moveToRetentionPool(pool1, 0)).toBe(pool1)
    expect(objectToTransfer(pool1, 0)).toBe(pool1)
    expect(setTransferConsent(pool1, 0, 'consented')).toBe(pool1)
    expect(setSuggestedTarget(pool1, 0, 'P003')).toBe(pool1)
    for (const index of [1, -1, 0.5]) {
      expect(moveToTransferPool(pool1, index)).toBe(pool1)
      expect(moveToRetentionPool(pool2, index)).toBe(pool2)
      expect(objectToTransfer(pool2, index)).toBe(pool2)
    }
  })

  it('setzt Stand der Unterrichtung und Zielstelle nur in Pool 2; „offen“ ist der Standard und wird nicht gespeichert', () => {
    const pool2 = released(true)
    const consented = setTransferConsent(pool2, 0, 'consented')

    expect(consented.sollPool[0].transferConsent).toBe('consented')
    expect(setTransferConsent(consented, 0, 'consented')).toBe(consented)
    expect(setTransferConsent(consented, 0, 'pending').sollPool[0]).not.toHaveProperty('transferConsent')
    expect(setTransferConsent(pool2, 0, 'pending')).toBe(pool2)

    const targeted = setSuggestedTarget(pool2, 0, ' P003 ')
    expect(targeted.sollPool[0].suggestedTargetId).toBe('P003')
    expect(setSuggestedTarget(targeted, 0, 'P003')).toBe(targeted)
    expect(setSuggestedTarget(targeted, 0, '').sollPool[0]).not.toHaveProperty('suggestedTargetId')
    expect(setSuggestedTarget(pool2, 0, undefined)).toBe(pool2)
  })

  it('führt den Zugang der Unterrichtung (§ 613a Abs. 5 BGB) nur in Pool 2; Widerspruch und Rückkehr nach Pool 1 lassen ihn entfallen', () => {
    const pool2 = released(true)
    const informed = setTransferNoticeDate(pool2, 0, ' 2026-12-17 ')

    expect(informed.sollPool).toEqual([{ ...IN_POOL_2, transferNoticeDate: '2026-12-17' }])
    expect(setTransferNoticeDate(informed, 0, '2026-12-17')).toBe(informed)
    // Ein ungültiges Datum (z. B. eine Zwischenstufe beim Tippen) ändert nichts; leer entfernt den Zugang.
    expect(setTransferNoticeDate(informed, 0, '2026-02-30')).toBe(informed)
    expect(setTransferNoticeDate(informed, 0, '').sollPool[0]).not.toHaveProperty('transferNoticeDate')
    expect(setTransferNoticeDate(released(false), 0, '2026-12-17').sollPool).toEqual([CARLA])

    expect(objectToTransfer(informed, 0).sollPool).toEqual([{ ...CARLA, objected613a: true }])
    expect(moveToRetentionPool(informed, 0).sollPool).toEqual([CARLA])
  })

  describe('acceptSuggestedOccupant: Besetzungsvorschlag übernehmen', () => {
    /** Carla liegt im Pool; P006 und P003 (ihre alte Stelle) tragen sie als Vorschlag */
    const planned = (transfer: boolean): PlanState => {
      const pooled = releasePerson(start(), 'P003', 'VACATE', IST, undefined, transfer)
      const soll = updateNode(updateNode(pooled.soll, 'P006', { suggestedOccupants: [SUGGESTION] }), 'P003', {
        suggestedOccupants: [{ ...SUGGESTION, fte: 0.5 }],
      })
      return { soll, sollPool: pooled.sollPool }
    }

    it('besetzt die Stelle mit der vorgeschlagenen Person; sie verlässt Pool 1 bzw. Pool 2 und alle Vorschläge', () => {
      for (const transfer of [false, true]) {
        const state = planned(transfer)
        expect(suggestions(state, 'P006')).toEqual([SUGGESTION])
        expect(state.sollPool).toHaveLength(1)

        const next = acceptSuggestedOccupant(state, 'P006', 0)

        expect(node(next.soll, 'P006')).toMatchObject({ name: 'Carla', personnelNumber: 'b10003', isInternal: true, title: 'Senior Analyst' })
        expect(node(next.soll, 'P006')).not.toHaveProperty('suggestedOccupants')
        expect(node(next.soll, 'P003')).not.toHaveProperty('suggestedOccupants')
        expect(next.sollPool).toEqual([])
        // Stelle, Titel und Grade bleiben die ausgeschriebene Stelle: Der Vergleich meldet einen Stellenwechsel.
        expect(findings(next).filter((finding) => finding.nodeId === 'P006').map((finding) => finding.kind)).toEqual([
          'VERSETZUNG_99',
          'HOEHERGRUPPIERUNG',
        ])
      }
    })

    it('besetzt auch mit einer Person, die in keinem Pool liegt, und lässt den Pool unberührt', () => {
      const FIONA = { name: 'Fiona Neu', fte: 1, isInternal: true }
      const state = start(updateNode(IST, 'P006', { suggestedOccupants: [FIONA] }), [CARLA])
      const next = acceptSuggestedOccupant(state, 'P006', 0)

      expect(node(next.soll, 'P006')).toMatchObject({ name: 'Fiona Neu' })
      expect(next.sollPool).toEqual([CARLA])
    })

    it('übernimmt den Anteil der Person, höchstens die freie Kapazität; ein Rest bleibt als Teilvakanz offen', () => {
      const part = updateNode(IST, 'P006', {
        fte: 0.6,
        suggestedOccupants: [{ name: 'Fiona Neu', fte: 1, isInternal: true }],
      })
      const capped = acceptSuggestedOccupant(start(part), 'P006', 0)
      expect(occupancyOf(node(capped.soll, 'P006'))).toMatchObject({ capacity: 0.6, occupiedFte: 0.6, remainingFte: 0, headcount: 1 })

      const shared = updateNode(
        updateNode(IST, 'P003', { occupants: [{ name: 'Laura Hoffmann', fte: 0.6, isInternal: true }] }),
        'P003',
        { suggestedOccupants: [{ name: 'Jonas Richter', fte: 0.4, isInternal: true }] },
      )
      const filled = acceptSuggestedOccupant(start(shared), 'P003', 0)
      expect((node(filled.soll, 'P003').occupants ?? []).map((person) => [person.name, person.fte])).toEqual([
        ['Laura Hoffmann', 0.6],
        ['Jonas Richter', 0.4],
      ])
      expect(node(filled.soll, 'P003')).not.toHaveProperty('suggestedOccupants')
    })

    it('lässt den Stand unverändert: ohne freie Kapazität, bei unbekanntem Vorschlag oder wenn die Person schon sitzt', () => {
      const FIONA = { name: 'Fiona Neu', fte: 1, isInternal: true }
      const full = start(updateNode(IST, 'P004', { suggestedOccupants: [FIONA] }))
      expect(acceptSuggestedOccupant(full, 'P004', 0)).toBe(full)

      const open = start(updateNode(IST, 'P006', { suggestedOccupants: [FIONA] }))
      for (const index of [1, -1, 0.5]) expect(acceptSuggestedOccupant(open, 'P006', index)).toBe(open)
      expect(acceptSuggestedOccupant(open, 'P999', 0)).toBe(open)
      expect(acceptSuggestedOccupant(open, 'P002', 0)).toBe(open)

      // Carla sitzt im SOLL auf P003: Der Vorschlag für P006 lässt sich nicht übernehmen, auch nicht mit nur der Personalnummer.
      const seated = start(updateNode(IST, 'P006', { suggestedOccupants: [SUGGESTION] }))
      expect(acceptSuggestedOccupant(seated, 'P006', 0)).toBe(seated)
      const byNumber = start(updateNode(IST, 'P006', { suggestedOccupants: [{ name: 'C. Andere', personnelNumber: 'B10003', fte: 1, isInternal: true }] }))
      expect(acceptSuggestedOccupant(byNumber, 'P006', 0)).toBe(byNumber)
    })
  })
})

describe('Widerspruch über zwei Gesellschaften (§ 613a Abs. 6 BGB)', () => {
  const SUGGESTION = { name: 'Carla', personnelNumber: 'b10003', fte: 1, isInternal: true }
  const IN_POOL_2: PoolPerson = { ...CARLA, transfer: true, transferConsent: 'consented', transferNoticeDate: '2026-12-17', suggestedTargetId: 'P006' }

  describe('withdrawPerson: Die Käufer-Niederlassung führt die Person nicht mehr', () => {
    it('räumt Stelle, Besetzungsvorschläge und Pool-Eintrag der Person; die Stelle bleibt als Vakanz', () => {
      const state = start(updateNode(IST, 'P006', { suggestedOccupants: [SUGGESTION] }), [IN_POOL_2])
      const { state: next, vacated, proposals, pooled } = withdrawPerson(state, { name: 'Carla', personnelNumber: 'b10003' })

      expect(isVacant(node(next.soll, 'P003'))).toBe(true)
      expect(node(next.soll, 'P003')).toMatchObject({ title: 'Sachbearbeiterin', managerId: 'P002' })
      expect(node(next.soll, 'P006')).not.toHaveProperty('suggestedOccupants')
      expect(next.sollPool).toEqual([])
      expect({ vacated, proposals, pooled }).toEqual({ vacated: ['P003'], proposals: ['P006'], pooled: true })
    })

    it('lässt bei einer geteilten Stelle die übrigen Personen; der Anteil wird zur Teilvakanz', () => {
      const shared = updateNode(IST, 'P003', {
        occupants: [
          { name: 'Laura Hoffmann', fte: 0.6, isInternal: true },
          { name: 'Jonas Richter', fte: 0.4, isInternal: true },
        ],
      })
      const { state: next, vacated } = withdrawPerson(start(shared), { name: 'jonas  richter' })

      expect(vacated).toEqual(['P003'])
      expect(occupancyOf(node(next.soll, 'P003'))).toMatchObject({ headcount: 1, remainingFte: 0.4 })
    })

    it('lässt den Stand unverändert, wenn die Person nirgends geführt wird', () => {
      const state = start(IST, [CARLA])
      const result = withdrawPerson(state, { name: 'Fiona Neu' })

      expect(result.state.soll).toBe(state.soll)
      expect(result.state.sollPool).toBe(state.sollPool)
      expect(result).toMatchObject({ vacated: [], proposals: [], pooled: false })
    })
  })

  describe('recordObjection: Der Widerspruch wirkt bei der abgebenden Gesellschaft', () => {
    const withoutCarla = releasePerson(start(), 'P003', 'REMOVE', IST)

    it('führt die Person aus Pool 2 nach Pool 1 mit Widerspruch; Stand, Unterrichtung und Zielstelle entfallen', () => {
      const result = recordObjection({ soll: withoutCarla.soll, sollPool: [IN_POOL_2] }, SUGGESTION, IST)

      expect(result.outcome).toBe('recorded')
      expect(result.state.sollPool).toEqual([{ ...CARLA, objected613a: true }])
    })

    it('kennzeichnet eine Person in Pool 1 und erkennt einen schon erfassten Widerspruch', () => {
      const flagged = recordObjection({ soll: withoutCarla.soll, sollPool: [CARLA] }, SUGGESTION, IST)
      expect(flagged).toMatchObject({ outcome: 'recorded', state: { sollPool: [{ ...CARLA, objected613a: true }] } })

      const already = recordObjection(flagged.state, SUGGESTION, IST)
      expect(already.outcome).toBe('already')
      expect(already.state).toBe(flagged.state)
    })

    it('nimmt eine Person ohne Stelle und ohne Pool-Eintrag mit ihrer Stelle im IST in Pool 1 auf', () => {
      const result = recordObjection(withoutCarla, { name: 'Carla', personnelNumber: 'b10003' }, IST)

      expect(result.outcome).toBe('recorded')
      expect(result.state.sollPool).toEqual([{ ...CARLA, objected613a: true }])
      expect(result.state.soll).toBe(withoutCarla.soll)
    })

    it('nimmt ohne Stelle im IST die Ersatzangaben (Pool-Eintrag der Käufer-Niederlassung) ohne die Angaben zu Pool 2', () => {
      const fallback: PoolPerson = { ...IN_POOL_2, oldNodeId: 'K9', name: 'Fiona Neu', personnelNumber: 'k9' }
      const result = recordObjection(withoutCarla, fallback, IST, fallback)

      expect(result.outcome).toBe('recorded')
      expect(result.state.sollPool).toEqual([{ ...CARLA, oldNodeId: 'K9', name: 'Fiona Neu', personnelNumber: 'k9', objected613a: true }])
      expect(recordObjection(withoutCarla, fallback, IST)).toEqual({ state: withoutCarla, outcome: 'unknown' })
    })

    it('lässt eine Person auf einer Stelle des SOLL dort: Ihr Arbeitsverhältnis bleibt ohnehin', () => {
      const state = start()
      expect(recordObjection(state, SUGGESTION, IST)).toEqual({ state, outcome: 'seated' })
    })
  })
})
