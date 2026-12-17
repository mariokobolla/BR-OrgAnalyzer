import { describe, expect, it } from 'vitest'
import { LOCALES } from '../i18n/locale.ts'
import type { BilateralInput, Departure, EmployeeNode, EntityData, OrgTree, PoolPerson } from '../types.ts'
import { isSamePerson } from './betrvg.ts'
import {
  DEPARTURE_REASONS,
  PERSON_DISPOSITIONS,
  calculatePersonBalance,
  departureReasonLabel,
  dispositionBasis,
  dispositionLabel,
  type PersonBalance,
  type PersonDisposition,
  type PersonLink,
} from './personBalance.ts'

/**
 * Personenbilanz (Erhaltungssatz) und Zuordnungsmatrix. Alle Daten sind erfunden: Musterfall „Teilbetriebsübergang & 36M-TSA“
 * einer Bank SE mit einer Käufer-Niederlassung.
 */

/** Planstelle mit einer Person in den Feldern am Knoten; leerer Name = Vakanz. */
function stelle(id: string, name: string, patch: Partial<EmployeeNode> = {}): EmployeeNode {
  return {
    id,
    name,
    title: `Funktion ${id}`,
    grade: 9,
    location: 'FRA',
    department: '',
    isInternal: true,
    isBrRelevant: true,
    managerId: null,
    children: [],
    ...patch,
  }
}

/** Person im Pool; ohne Angaben in Pool 1 (Verbleib ungeklärt). */
function eintrag(name: string, patch: Partial<PoolPerson> = {}): PoolPerson {
  return {
    oldNodeId: '',
    name,
    oldTitle: '',
    oldGrade: null,
    oldLocation: 'FRA',
    oldDepartment: '',
    isInternal: true,
    ...patch,
  }
}

function gesellschaft(ist: OrgTree, soll: OrgTree, sollPool: readonly PoolPerson[] = []): EntityData {
  return { ist, soll, sollPool, tom: [] }
}

/**
 * Musterfall mit 13 Köpfen im IST der Bank SE (12 Stellen mit Person, eine davon mit zwei Personen): Anna, Lena und Jana
 * bleiben, Ben und Kai gehen über, Cora und Dirk (mit Widerspruch) liegen in Pool 1, Eva, Finn und Olga in Pool 2, Gita
 * scheidet aus, Ina ist doppelt zugeordnet und Hans fehlt überall.
 */
function musterfall(): BilateralInput {
  const ist: OrgTree = [
    stelle('P001', 'Lena Lenz', {
      personnelNumber: 'b001',
      title: 'Leitung Zahlungsverkehr',
      grade: 14,
      department: 'Zahlungsverkehr',
      children: [
        stelle('P002', 'Anna Alt', { personnelNumber: 'b002', managerId: 'P001' }),
        stelle('P003', 'Ben Brücke', { personnelNumber: 'b003', managerId: 'P001' }),
        stelle('P004', 'Cora Cent', { personnelNumber: 'b004', managerId: 'P001' }),
        stelle('P005', 'Dirk Dach', { personnelNumber: 'b005', managerId: 'P001' }),
        stelle('P006', 'Eva Edel', { personnelNumber: 'b006', managerId: 'P001' }),
        stelle('P007', 'Finn Fels', { personnelNumber: 'b007', managerId: 'P001' }),
        stelle('P008', 'Gita Gold', { personnelNumber: 'b008', managerId: 'P001' }),
        stelle('P009', 'Hans Hell', { personnelNumber: 'b009', managerId: 'P001' }),
        stelle('P010', 'Ina Iris', { personnelNumber: 'b010', managerId: 'P001', grade: 11 }),
        stelle('P011', 'Jana Jung / Kai Kern', {
          managerId: 'P001',
          occupants: [
            { name: 'Jana Jung', personnelNumber: 'b011', fte: 0.6, isInternal: true },
            { name: 'Kai Kern', personnelNumber: 'b012', fte: 0.4, isInternal: true },
          ],
        }),
        stelle('P012', 'Olga Opal', { personnelNumber: 'b013', managerId: 'P001', department: 'Treasury' }),
        stelle('P013', '', { managerId: 'P001' }),
        stelle('P014', 'Extern Max', { managerId: 'P001', isInternal: false }),
      ],
    }),
  ]
  const bankSoll: OrgTree = [
    stelle('P001', 'Lena Lenz', {
      personnelNumber: 'b001',
      children: [
        stelle('P002', 'Anna Alt', { personnelNumber: 'b002', managerId: 'P001' }),
        stelle('P004', '', { managerId: 'P001' }),
        stelle('P010', 'Ina Iris', { personnelNumber: 'b010', managerId: 'P001' }),
        stelle('P011', 'Jana Jung', { personnelNumber: 'b011', managerId: 'P001', fte: 0.6, positionCapacity: 1 }),
        stelle('P020', 'Nora Neu', { personnelNumber: 'b090', managerId: 'P001' }),
      ],
    }),
  ]
  const buyerSoll: OrgTree = [
    stelle('B003', 'Ben Brücke', { personnelNumber: 'b003' }),
    stelle('B010', 'Ina Iris', { personnelNumber: 'b010' }),
    stelle('B011', 'Kai Kern', { personnelNumber: 'b012', fte: 0.4, positionCapacity: 1 }),
    stelle('B020', 'Nils Neu', { personnelNumber: 'b091' }),
    stelle('B021', 'Nele Neu', { personnelNumber: 'b092' }),
    stelle('B030', '', {
      suggestedOccupants: [{ name: 'Eva Edel', personnelNumber: 'b006', fte: 1, isInternal: true }],
    }),
  ]
  return {
    bank: gesellschaft(ist, bankSoll, [
      eintrag('Cora Cent', { personnelNumber: 'b004', oldNodeId: 'P004' }),
      eintrag('Dirk Dach', { personnelNumber: 'b005', oldNodeId: 'P005', objected613a: true }),
      eintrag('Eva Edel', { personnelNumber: 'b006', oldNodeId: 'P006', transfer: true, transferConsent: 'consented' }),
      eintrag('Olga Opal', { personnelNumber: 'b013', oldNodeId: 'P012', transfer: true }),
      eintrag('Extern Pia', { isInternal: false, transfer: true }),
      eintrag('Zora Zeit', { personnelNumber: 'b999', transfer: true }),
    ]),
    buyer: gesellschaft([], buyerSoll, [eintrag('Finn Fels', { personnelNumber: 'b007', transfer: true })]),
    departures: [{ oldNodeId: 'P008', name: 'Gita Gold', personnelNumber: 'b008', reason: 'retirement' }],
  }
}

/** Nur die Bank SE: einfache Eingabe aus IST, SOLL, Pool und Ausscheidenden. */
function nurBank(
  ist: OrgTree,
  soll: OrgTree = [],
  sollPool: readonly PoolPerson[] = [],
  departures: readonly Departure[] = [],
): BilateralInput {
  return { bank: gesellschaft(ist, soll, sollPool), departures }
}

const verknuepfung = (disposition: PersonDisposition, patch: Partial<PersonLink> = {}): PersonLink => ({
  key: 'P001#0',
  name: 'Anna Alt',
  fte: 1,
  istNodeId: 'P001',
  istTitle: 'Funktion P001',
  istGrade: 9,
  istDepartment: '',
  disposition,
  ...patch,
})

const dispositionOf = (balance: PersonBalance, key: string) => balance.links.find((link) => link.key === key)?.disposition

describe('Personenbilanz: Musterfall', () => {
  const balance = calculatePersonBalance(musterfall())

  it('ordnet jeden internen Kopf des IST genau einem Zustand zu; Fremdpersonal und Vakanzen zählen nicht', () => {
    expect(balance.istHeads).toBe(13)
    expect(balance.istFte).toBe(12)
    expect(balance.counts).toEqual({
      retained: 3,
      transferred: 2,
      pool1: 2,
      pool2: 3,
      departed: 1,
      conflict: 1,
      lost: 1,
    })
    expect(Object.values(balance.counts).reduce((sum, count) => sum + count, 0)).toBe(balance.istHeads)
    expect(balance.fte).toEqual({ retained: 2.6, transferred: 1.4, pool1: 2, pool2: 3, departed: 1, conflict: 1, lost: 1 })
    expect(balance.objections).toBe(1)
  })

  it('meldet verlorene und doppelt zugeordnete Köpfe: nicht ausgeglichen, Differenz = verlorene Köpfe', () => {
    expect(balance.difference).toBe(1)
    expect(balance.balanced).toBe(false)
    expect(balance.lostLinks.map((link) => link.name)).toEqual(['Hans Hell'])
    expect(balance.conflictLinks.map((link) => link.name)).toEqual(['Ina Iris'])
  })

  it('führt die Köpfe in der Reihenfolge des Organigramms; bei n:1 hat jede Person eine eigene Zeile', () => {
    expect(balance.links.map((link) => [link.key, link.disposition])).toEqual([
      ['P001#0', 'retained'],
      ['P002#0', 'retained'],
      ['P003#0', 'transferred'],
      ['P004#0', 'pool1'],
      ['P005#0', 'pool1'],
      ['P006#0', 'pool2'],
      ['P007#0', 'pool2'],
      ['P008#0', 'departed'],
      ['P009#0', 'lost'],
      ['P010#0', 'conflict'],
      ['P011#0', 'retained'],
      ['P011#1', 'transferred'],
      ['P012#0', 'pool2'],
    ])
    expect(new Set(balance.links.map((link) => link.key)).size).toBe(balance.links.length)
  })

  it('übernimmt Person, Stelle im IST, wirksame Abteilung und die Stellen im SOLL', () => {
    const byKey = (key: string) => balance.links.find((link) => link.key === key)
    expect(byKey('P010#0')).toEqual({
      key: 'P010#0',
      name: 'Ina Iris',
      personnelNumber: 'b010',
      fte: 1,
      istNodeId: 'P010',
      istTitle: 'Funktion P010',
      istGrade: 11,
      istDepartment: 'Zahlungsverkehr',
      disposition: 'conflict',
      bankNodeId: 'P010',
      buyerNodeId: 'B010',
    })
    expect(byKey('P012#0')).toMatchObject({ istDepartment: 'Treasury', name: 'Olga Opal' })
    expect(byKey('P011#0')).toMatchObject({ name: 'Jana Jung', fte: 0.6, istNodeId: 'P011', bankNodeId: 'P011' })
    expect(byKey('P011#1')).toMatchObject({ name: 'Kai Kern', fte: 0.4, istNodeId: 'P011', buyerNodeId: 'B011' })
    expect(byKey('P003#0')).not.toHaveProperty('bankNodeId')
    expect(byKey('P002#0')).not.toHaveProperty('buyerNodeId')
  })

  it('hält je Zustand fest, was dazugehört: Pool-Seite, Zustimmung, Widerspruch, Besetzungsvorschlag, Grund', () => {
    const byKey = (key: string) => balance.links.find((link) => link.key === key)
    expect(byKey('P004#0')).toMatchObject({ disposition: 'pool1', poolSide: 'bank' })
    expect(byKey('P004#0')).not.toHaveProperty('objected')
    expect(byKey('P005#0')).toMatchObject({ disposition: 'pool1', poolSide: 'bank', objected: true })
    expect(byKey('P006#0')).toMatchObject({
      disposition: 'pool2',
      poolSide: 'bank',
      consent: 'consented',
      suggestedBuyerNodeId: 'B030',
    })
    expect(byKey('P007#0')).toMatchObject({ disposition: 'pool2', poolSide: 'buyer', consent: 'pending' })
    expect(byKey('P012#0')).toMatchObject({ disposition: 'pool2', poolSide: 'bank', consent: 'pending' })
    expect(byKey('P012#0')).not.toHaveProperty('suggestedBuyerNodeId')
    expect(byKey('P008#0')).toMatchObject({ disposition: 'departed', departureReason: 'retirement' })
    expect(byKey('P009#0')).not.toHaveProperty('bankNodeId')
    expect(byKey('P009#0')).not.toHaveProperty('buyerNodeId')
  })

  it('zählt Köpfe im SOLL, die nicht im IST stehen, als Zugänge, getrennt nach Bank SE und Käufer-Niederlassung', () => {
    expect(balance.arrivals).toEqual({ bank: 1, buyer: 2 })
  })

  it('meldet Personen aus Pool 2, die bei der Käufer-Niederlassung nirgends vorkommen', () => {
    // Eva hat einen Vorschlag, Finn einen Eintrag im Pool der Käufer-Niederlassung, nur Olga fehlt dort ganz.
    expect(balance.unrecordedPool2).toBe(1)
    expect(balance.unrecordedPool2Links.map((link) => link.name)).toEqual(['Olga Opal'])
  })

  it('formuliert die Hinweise deutsch, mit Namen', () => {
    expect(balance.warnings).toEqual([
      '⚠ Erhaltungssatz verletzt: 1 Kopf des IST ist weder einer SOLL-Stelle noch einem Pool noch einem Ausscheiden zugeordnet (verlorener Kopf: Hans Hell). Pool oder Ausscheiden erfassen.',
      '⚠ Doppelzuordnung: 1 Person ist im SOLL sowohl der Bank SE als auch der Käufer-Niederlassung zugeordnet (Ina Iris). Klären, wo die Person arbeitet.',
      'Hinweis: 1 Person aus Pool 2 ist bei der Käufer-Niederlassung noch nicht erfasst, weder auf einer Stelle noch als Besetzungsvorschlag noch im Pool (Olga Opal).',
    ])
  })

  it('verändert die Eingabe nicht', () => {
    const input = musterfall()
    const copy = structuredClone(input)
    calculatePersonBalance(input)
    expect(input).toEqual(copy)
  })
})

describe('Personenbilanz: Erhaltungssatz', () => {
  it('ist ausgeglichen, wenn jeder Kopf erfasst und keiner doppelt zugeordnet ist', () => {
    const input = musterfall()
    // Hans kommt in Pool 1, Ina verliert die Stelle bei der Käufer-Niederlassung, Olga erhält einen Vorschlag.
    input.bank.sollPool = [...input.bank.sollPool, eintrag('Hans Hell', { personnelNumber: 'b009' })]
    input.buyer!.soll = input.buyer!.soll.filter((node) => node.id !== 'B010')
    input.buyer!.soll.push(
      stelle('B031', '', { suggestedOccupants: [{ name: 'Olga Opal', personnelNumber: 'b013', fte: 1, isInternal: true }] }),
    )

    const balance = calculatePersonBalance(input)

    expect(balance.counts.lost).toBe(0)
    expect(balance.counts.conflict).toBe(0)
    expect(balance.difference).toBe(0)
    expect(balance.balanced).toBe(true)
    expect(balance.warnings).toEqual([])
    expect(balance.counts).toEqual({ retained: 4, transferred: 2, pool1: 3, pool2: 3, departed: 1, conflict: 0, lost: 0 })
  })

  it('verlangt, dass kein Kopf doppelt zugeordnet ist, auch wenn keiner verloren ist', () => {
    const ist = [stelle('P1', 'Anna Alt', { personnelNumber: 'b1' })]
    const balance = calculatePersonBalance({
      bank: gesellschaft(ist, ist),
      buyer: gesellschaft([], [stelle('B1', 'Anna Alt', { personnelNumber: 'b1' })]),
    })

    expect(balance.difference).toBe(0)
    expect(balance.counts.conflict).toBe(1)
    expect(balance.balanced).toBe(false)
  })

  it('kennt auch ohne Daten alle sieben Zustände und ist dann ausgeglichen', () => {
    const balance = calculatePersonBalance(nurBank([]))

    expect(balance).toMatchObject({
      istHeads: 0,
      istFte: 0,
      objections: 0,
      difference: 0,
      balanced: true,
      arrivals: { bank: 0, buyer: 0 },
      links: [],
      lostLinks: [],
      conflictLinks: [],
      unrecordedPool2: 0,
      warnings: [],
    })
    expect(Object.keys(balance.counts)).toEqual([...PERSON_DISPOSITIONS])
    expect(Object.keys(balance.fte)).toEqual([...PERSON_DISPOSITIONS])
    expect(Object.values(balance.fte).every((fte) => fte === 0)).toBe(true)
  })
})

describe('Personenbilanz: Rangfolge der Zustände', () => {
  type Ort = 'bankStelle' | 'kaeuferStelle' | 'bankPool2' | 'kaeuferPool' | 'bankPool1' | 'widerspruch' | 'ausscheiden'

  /** Paula steht im IST und genau an den genannten Orten; „widerspruch“ ist ein Eintrag in Pool 1 der Bank SE mit Widerspruch. */
  function mitOrten(orte: readonly Ort[]): BilateralInput {
    const paula = { name: 'Paula Probe', personnelNumber: 'b777' }
    const hat = (ort: Ort) => orte.includes(ort)
    return {
      bank: gesellschaft(
        [stelle('P1', paula.name, { personnelNumber: paula.personnelNumber })],
        hat('bankStelle') ? [stelle('P1', paula.name, { personnelNumber: paula.personnelNumber })] : [],
        [
          ...(hat('bankPool2') ? [eintrag(paula.name, { ...paula, transfer: true })] : []),
          ...(hat('bankPool1') ? [eintrag(paula.name, paula)] : []),
          ...(hat('widerspruch') ? [eintrag(paula.name, { ...paula, objected613a: true })] : []),
        ],
      ),
      buyer: gesellschaft(
        [],
        hat('kaeuferStelle') ? [stelle('B1', paula.name, { personnelNumber: paula.personnelNumber })] : [],
        hat('kaeuferPool') ? [eintrag(paula.name, { ...paula, transfer: true })] : [],
      ),
      departures: hat('ausscheiden') ? [{ oldNodeId: 'P1', ...paula, reason: 'retirement' }] : [],
    }
  }

  it.each<[string, Ort[], PersonDisposition]>([
    ['überall', ['bankStelle', 'kaeuferStelle', 'bankPool2', 'kaeuferPool', 'bankPool1', 'ausscheiden'], 'conflict'],
    ['Doppelzuordnung geht dem Widerspruch vor', ['bankStelle', 'kaeuferStelle', 'widerspruch'], 'conflict'],
    ['Widerspruch geht der Stelle bei der Käufer-Niederlassung vor', ['kaeuferStelle', 'widerspruch', 'ausscheiden'], 'pool1'],
    ['Widerspruch geht dem Pool der Käufer-Niederlassung vor', ['kaeuferPool', 'widerspruch'], 'pool1'],
    ['Widerspruch geht auch einer Stelle bei der Bank SE vor', ['bankStelle', 'widerspruch'], 'pool1'],
    ['ohne Widerspruch: Stelle bei der Käufer-Niederlassung', ['kaeuferStelle', 'bankPool2', 'bankPool1', 'ausscheiden'], 'transferred'],
    ['ohne Stelle bei der Käufer-Niederlassung', ['bankStelle', 'bankPool2', 'bankPool1', 'ausscheiden'], 'retained'],
    ['ohne Stellen, in Pool 2 der Bank SE', ['bankPool2', 'bankPool1', 'ausscheiden'], 'pool2'],
    ['ohne Stellen, im Pool der Käufer-Niederlassung', ['kaeuferPool', 'bankPool1', 'ausscheiden'], 'pool2'],
    ['nur in Pool 1 und unter den Ausscheidenden', ['bankPool1', 'ausscheiden'], 'pool1'],
    ['nur unter den Ausscheidenden', ['ausscheiden'], 'departed'],
    ['nirgends', [], 'lost'],
  ])('%s', (_beschreibung, orte, erwartet) => {
    expect(calculatePersonBalance(mitOrten(orte)).links.map((link) => link.disposition)).toEqual([erwartet])
  })

  it('nennt bei Pool 2 in Bank SE und Käufer-Niederlassung die Käufer-Seite und die Zustimmung der Bank SE', () => {
    const input = mitOrten(['bankPool2', 'kaeuferPool'])
    input.bank.sollPool = [eintrag('Paula Probe', { personnelNumber: 'b777', transfer: true, transferConsent: 'no_objection' })]

    expect(calculatePersonBalance(input).links[0]).toMatchObject({ disposition: 'pool2', poolSide: 'buyer', consent: 'no_objection' })
  })
})

describe('Personenbilanz: Zuordnung der Personen', () => {
  it('erkennt die Person über die Personalnummer, sonst über den Namen, auch auf einer anderen Stelle', () => {
    const ist = [
      stelle('P1', 'Anna Alt', { personnelNumber: 'b1' }),
      stelle('P2', 'Ben Brücke'),
      stelle('P3', 'Cora Cent', { personnelNumber: 'b3' }),
      stelle('P4', 'Eva  Edel', { personnelNumber: 'b4' }),
      stelle('P5', 'Dirk Dach', { personnelNumber: 'b5' }),
    ]
    const soll = [
      stelle('X1', 'Anna Alt'), // nur der Name: die Personalnummer fehlt im SOLL
      stelle('X2', 'Ben Brücke', { personnelNumber: 'b2' }), // nur der Name: die Personalnummer fehlt im IST
      stelle('X3', 'C. Cent', { personnelNumber: ' B3 ' }), // Personalnummer in anderer Schreibweise, Name abweichend
      stelle('X4', '  eva edel ', { personnelNumber: 'b4' }),
      stelle('X5', 'Dirk Dach', { personnelNumber: 'b99' }), // gleicher Name, andere Personalnummer: eine andere Person
    ]
    const balance = calculatePersonBalance(nurBank(ist, soll))

    expect(balance.links.map((link) => [link.istNodeId, link.disposition, link.bankNodeId])).toEqual([
      ['P1', 'retained', 'X1'],
      ['P2', 'retained', 'X2'],
      ['P3', 'retained', 'X3'],
      ['P4', 'retained', 'X4'],
      ['P5', 'lost', undefined],
    ])
    expect(balance.arrivals.bank).toBe(1)
  })

  it('hält zwei Personen mit gleichem Namen, aber verschiedener Personalnummer auseinander', () => {
    const ist = [
      stelle('P1', 'Maria Muster', { personnelNumber: 'b100' }),
      stelle('P2', 'Maria Muster', { personnelNumber: 'b101' }),
    ]
    const soll = [stelle('P1', 'Maria Muster', { personnelNumber: 'b100' })]
    const balance = calculatePersonBalance(nurBank(ist, soll, [eintrag('Maria Muster', { personnelNumber: 'b102' })]))

    expect(balance.links.map((link) => link.disposition)).toEqual(['retained', 'lost'])
    expect(balance.lostLinks[0]).toMatchObject({ istNodeId: 'P2', personnelNumber: 'b101' })
  })

  it('führt eine Person nur mit Personalnummer unter dieser Nummer', () => {
    const balance = calculatePersonBalance(nurBank([stelle('P1', '', { personnelNumber: 'b55' })], [stelle('P1', '', { personnelNumber: 'B55' })]))

    expect(balance.links).toEqual([
      expect.objectContaining({ name: 'b55', personnelNumber: 'b55', disposition: 'retained', bankNodeId: 'P1' }),
    ])
  })

  it('findet dieselben Personen wie isSamePerson (Personalnummer, Name, Schreibweise) – in SOLL, Pools und Ausscheiden', () => {
    const namen = ['Anna Alt', '  anna   ALT ', 'Ben Brücke', '']
    const nummern = ['', 'b1', ' B1 ', 'b2']
    const personen = namen
      .flatMap((name) => nummern.map((personnelNumber) => ({ name, personnelNumber })))
      .filter((person) => person.name !== '' || person.personnelNumber !== '')
    const knoten = (id: string, person: { name: string; personnelNumber: string }) =>
      stelle(id, person.name, person.personnelNumber === '' ? {} : { personnelNumber: person.personnelNumber })
    let verglichen = 0

    for (const gesucht of personen) {
      for (const andere of personen) {
        const gleich = isSamePerson(gesucht, andere)
        const ist = [knoten('P1', gesucht)]
        const eigenschaften = { personnelNumber: andere.personnelNumber }
        const ergebnisse = [
          calculatePersonBalance(nurBank(ist, [knoten('X1', andere)])),
          calculatePersonBalance(nurBank(ist, [], [eintrag(andere.name, eigenschaften)])),
          calculatePersonBalance(nurBank(ist, [], [eintrag(andere.name, { ...eigenschaften, transfer: true })])),
          calculatePersonBalance(nurBank(ist, [], [], [{ oldNodeId: '', name: andere.name, ...eigenschaften, reason: 'other' }])),
        ]
        const zustaende: PersonDisposition[] = ['retained', 'pool1', 'pool2', 'departed']
        ergebnisse.forEach((ergebnis, index) => {
          expect(ergebnis.links[0].disposition, `${JSON.stringify(gesucht)} ~ ${JSON.stringify(andere)}`).toBe(
            gleich ? zustaende[index] : 'lost',
          )
        })
        expect(ergebnisse[0].arrivals.bank).toBe(gleich ? 0 : 1)
        verglichen++
      }
    }
    expect(verglichen).toBe(personen.length ** 2)
  })

  it('zählt Fremdpersonal nie: weder im IST noch als Stelle im SOLL noch im Pool', () => {
    const ist = [
      stelle('P1', 'Extern Max', { isInternal: false }),
      stelle('P2', 'Ida Ist', {
        personnelNumber: 'b2',
        occupants: [
          { name: 'Extern Eva', fte: 0.5, isInternal: false },
          { name: 'Ida Ist', personnelNumber: 'b2', fte: 0.5, isInternal: true },
        ],
      }),
      stelle('P3', 'vakant'),
      stelle('P4', ''),
      stelle('P5', 'Uwe Unten', { personnelNumber: 'b5' }),
    ]
    // Ida arbeitet im SOLL nur noch als Externe; Neue sind extern oder vakant, Uwe liegt als Externer im Pool.
    const soll = [
      stelle('X1', 'Ida Ist', { personnelNumber: 'b2', isInternal: false }),
      stelle('X2', 'Extern Neu', { isInternal: false }),
      stelle('X3', ''),
    ]
    const pool = [eintrag('Uwe Unten', { personnelNumber: 'b5', isInternal: false })]
    const balance = calculatePersonBalance(nurBank(ist, soll, pool))

    expect(balance.links.map((link) => [link.key, link.name, link.disposition])).toEqual([
      ['P2#1', 'Ida Ist', 'lost'],
      ['P5#0', 'Uwe Unten', 'lost'],
    ])
    expect(balance.arrivals).toEqual({ bank: 0, buyer: 0 })
    expect(balance.istFte).toBe(1.5)
  })

  it('zählt bei n:1 jede Person: 60 % und 40 % sind zwei Köpfe mit eigenen Zuständen', () => {
    const ist = [
      stelle('P1', 'Laura Lang / Jonas Jung', {
        occupants: [
          { name: 'Laura Lang', personnelNumber: 'b20004', fte: 0.6, isInternal: true },
          { name: 'Jonas Jung', personnelNumber: 'b20011', fte: 0.4, isInternal: true },
        ],
      }),
    ]
    const soll = [stelle('P1', 'Laura Lang', { personnelNumber: 'b20004', fte: 0.6, positionCapacity: 1 })]
    const buyer = gesellschaft([], [stelle('B1', 'Jonas Jung', { personnelNumber: 'b20011', fte: 0.4, positionCapacity: 1 })])
    const balance = calculatePersonBalance({ bank: gesellschaft(ist, soll), buyer })

    expect(balance.istHeads).toBe(2)
    expect(balance.istFte).toBe(1)
    expect(balance.links.map((link) => [link.key, link.fte, link.disposition])).toEqual([
      ['P1#0', 0.6, 'retained'],
      ['P1#1', 0.4, 'transferred'],
    ])
    expect(balance.fte).toMatchObject({ retained: 0.6, transferred: 0.4 })
    expect(balance.balanced).toBe(true)
  })

  it('ordnet auch beide Personen einer geteilten Stelle bei der Käufer-Niederlassung zu', () => {
    const ist = [stelle('P1', 'Laura Lang', { personnelNumber: 'b20004' }), stelle('P2', 'Jonas Jung', { personnelNumber: 'b20011' })]
    const geteilt = stelle('B1', 'Laura Lang / Jonas Jung', {
      occupants: [
        { name: 'Laura Lang', personnelNumber: 'b20004', fte: 0.6, isInternal: true },
        { name: 'Jonas Jung', personnelNumber: 'b20011', fte: 0.4, isInternal: true },
      ],
    })
    const balance = calculatePersonBalance({ bank: gesellschaft(ist, []), buyer: gesellschaft([], [geteilt]) })

    expect(balance.links.map((link) => [link.disposition, link.buyerNodeId])).toEqual([
      ['transferred', 'B1'],
      ['transferred', 'B1'],
    ])
    expect(balance.arrivals.buyer).toBe(0)
  })

  it('rechnet FTE ohne Gleitkomma-Artefakte', () => {
    const ist = [stelle('P1', 'Anna Alt', { fte: 0.1 }), stelle('P2', 'Ben Brücke', { fte: 0.2 })]
    const balance = calculatePersonBalance(nurBank(ist, ist))

    expect(balance.istFte).toBe(0.3)
    expect(balance.fte.retained).toBe(0.3)
  })
})

describe('Personenbilanz: Käufer-Niederlassung, Vorschläge und Pools', () => {
  it('behandelt einen Besetzungsvorschlag nicht als Besetzung: Die Person bleibt in Pool 2 bzw. verloren', () => {
    const ist = [stelle('P1', 'Anna Alt', { personnelNumber: 'b1' }), stelle('P2', 'Ben Brücke', { personnelNumber: 'b2' })]
    const vorschlag = (name: string, personnelNumber: string) => ({ name, personnelNumber, fte: 1, isInternal: true })
    const buyer = gesellschaft(
      [],
      [
        stelle('B1', '', { suggestedOccupants: [vorschlag('Anna Alt', 'b1')] }),
        stelle('B2', '', { suggestedOccupants: [vorschlag('Ben Brücke', 'b2')] }),
      ],
    )
    const bank = gesellschaft(ist, [], [eintrag('Anna Alt', { personnelNumber: 'b1', transfer: true })])
    const balance = calculatePersonBalance({ bank, buyer })

    expect(balance.links).toEqual([
      expect.objectContaining({ disposition: 'pool2', suggestedBuyerNodeId: 'B1', poolSide: 'bank' }),
      expect.objectContaining({ disposition: 'lost', suggestedBuyerNodeId: 'B2' }),
    ])
    expect(balance.counts.transferred).toBe(0)
    // Mit Vorschlag steht Anna bei der Käufer-Niederlassung: nicht „noch nicht erfasst“.
    expect(balance.unrecordedPool2).toBe(0)
  })

  it('kennt ohne Käufer-Niederlassung keinen Übergang, keine Doppelzuordnung und keine nicht erfassten Personen', () => {
    const input = musterfall()
    const ohne = { ...input, buyer: null }
    const balance = calculatePersonBalance(ohne)

    expect(calculatePersonBalance({ bank: input.bank, departures: input.departures })).toEqual(balance)
    expect(balance.counts).toMatchObject({ transferred: 0, conflict: 0 })
    expect(balance.unrecordedPool2).toBe(0)
    expect(balance.arrivals).toEqual({ bank: 1, buyer: 0 })
    // Ben, Kai und Finn finden ohne Käufer-Niederlassung keinen Ort mehr; Ina bleibt bei der Bank SE.
    expect(balance.lostLinks.map((link) => link.name)).toEqual(['Ben Brücke', 'Finn Fels', 'Hans Hell', 'Kai Kern'])
    expect(dispositionOf(balance, 'P010#0')).toBe('retained')
    expect(balance.warnings).toHaveLength(1)
  })

  it('zählt jede Person im Pool der Käufer-Niederlassung zu Pool 2, auch ohne Kennzeichen „Übergang“', () => {
    const ist = [stelle('P1', 'Anna Alt', { personnelNumber: 'b1' })]
    const buyer = gesellschaft([], [], [eintrag('Anna Alt', { personnelNumber: 'b1' })])
    const balance = calculatePersonBalance({ bank: gesellschaft(ist, []), buyer })

    expect(balance.links[0]).toMatchObject({ disposition: 'pool2', poolSide: 'buyer', consent: 'pending' })
    expect(balance.unrecordedPool2).toBe(0)
  })

  it('weist auf einen Widerspruch hin, der nur im Pool der Käufer-Niederlassung steht, und nennt den Zugang der Unterrichtung', () => {
    const ist = [stelle('P1', 'Anna Alt', { personnelNumber: 'b1' }), stelle('P2', 'Ben Brücke', { personnelNumber: 'b2' })]
    const bank = gesellschaft(ist, [], [
      eintrag('Anna Alt', { personnelNumber: 'b1', transfer: true }),
      eintrag('Ben Brücke', { personnelNumber: 'b2', transfer: true, transferNoticeDate: '2026-12-17' }),
    ])
    const buyer = gesellschaft([], [], [eintrag('Anna Alt', { personnelNumber: 'b1', objected613a: true })])
    const balance = calculatePersonBalance({ bank, buyer })

    expect(balance.objectedOnlyAtBuyerLinks.map((link) => link.name)).toEqual(['Anna Alt'])
    expect(balance.warnings).toContain(
      'Hinweis: Bei 1 Person ist der Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB) nur bei der Käufer-Niederlassung ' +
        'erfasst (Anna Alt). Er wirkt bei der Bank SE: im Pool der Käufer-Niederlassung „Bei der Bank SE erfassen“ wählen.',
    )
    expect(balance.links.find((link) => link.name === 'Ben Brücke')).toMatchObject({ disposition: 'pool2', noticeDate: '2026-12-17' })
    // Bei der Bank SE erfasst, ist es kein Hinweis mehr dieser Art.
    const recorded = gesellschaft(ist, [], [eintrag('Anna Alt', { personnelNumber: 'b1', objected613a: true })])
    expect(calculatePersonBalance({ bank: recorded, buyer }).objectedOnlyAtBuyerLinks).toEqual([])
  })

  it('zählt Pool 2 der Bank SE ohne Spur bei der Käufer-Niederlassung als nicht erfasst, bei leerem Käufer-Stand ebenso', () => {
    const ist = [stelle('P1', 'Anna Alt', { personnelNumber: 'b1' }), stelle('P2', 'Ben Brücke', { personnelNumber: 'b2' })]
    const bank = gesellschaft(ist, [], [
      eintrag('Anna Alt', { personnelNumber: 'b1', transfer: true }),
      eintrag('Ben Brücke', { personnelNumber: 'b2' }),
    ])
    const balance = calculatePersonBalance({ bank, buyer: gesellschaft([], []) })

    expect(balance.unrecordedPool2).toBe(1)
    expect(balance.unrecordedPool2Links.map((link) => link.name)).toEqual(['Anna Alt'])
    expect(balance.counts).toMatchObject({ pool1: 1, pool2: 1 })
  })

  it('zählt Widerspruch nur in Pool 1; ein Eintrag in Pool 2 mit Widerspruchskennzeichen bleibt Pool 2', () => {
    const ist = [stelle('P1', 'Anna Alt', { personnelNumber: 'b1' }), stelle('P2', 'Ben Brücke', { personnelNumber: 'b2' })]
    const pool = [
      eintrag('Anna Alt', { personnelNumber: 'b1', objected613a: true }),
      eintrag('Ben Brücke', { personnelNumber: 'b2', transfer: true, objected613a: true }),
    ]
    const balance = calculatePersonBalance(nurBank(ist, [], pool))

    expect(balance.links.map((link) => [link.disposition, link.objected])).toEqual([
      ['pool1', true],
      ['pool2', undefined],
    ])
    expect(balance.objections).toBe(1)
  })

  it('lässt den Widerspruch bei der Bank SE gegen den Stand der Käufer-Niederlassung gelten und weist auf die Bereinigung hin', () => {
    const ist = [
      stelle('P1', 'Anna Alt', { personnelNumber: 'b1' }),
      stelle('P2', 'Ben Brücke', { personnelNumber: 'b2' }),
      stelle('P3', 'Cora Cent', { personnelNumber: 'b3' }),
      stelle('P4', 'Dirk Dach', { personnelNumber: 'b4' }),
    ]
    // Alle vier haben widersprochen (Pool 1 der Bank SE); der Stand der Käufer-Niederlassung ist von vorher: Anna hat dort
    // eine Stelle, Ben einen Besetzungsvorschlag, Cora einen Pool-Eintrag, nur Dirk steht dort nicht.
    const pool = ist.map((node) => eintrag(node.name, { personnelNumber: node.personnelNumber, objected613a: true }))
    const buyer = gesellschaft(
      [],
      [
        stelle('B1', 'Anna Alt', { personnelNumber: 'b1' }),
        stelle('B2', '', { suggestedOccupants: [{ name: 'Ben Brücke', personnelNumber: 'b2', fte: 1, isInternal: true }] }),
      ],
      [eintrag('Cora Cent', { personnelNumber: 'b3', transfer: true })],
    )
    const input = { bank: gesellschaft(ist, [], pool), buyer }
    const balance = calculatePersonBalance(input)

    // Jeder Kopf zählt genau einmal, als Pool 1 mit Widerspruch; nichts geht verloren, nichts geht über.
    expect(balance.links.map((link) => [link.disposition, link.objected])).toEqual([
      ['pool1', true],
      ['pool1', true],
      ['pool1', true],
      ['pool1', true],
    ])
    expect(balance.counts).toEqual({ retained: 0, transferred: 0, pool1: 4, pool2: 0, departed: 0, conflict: 0, lost: 0 })
    expect(balance.objections).toBe(4)
    expect(balance.istHeads).toBe(4)
    expect(balance.difference).toBe(0)
    expect(balance.balanced).toBe(true)
    expect(balance.unrecordedPool2).toBe(0)
    // Am Link steht weder die Stelle noch der Vorschlag der Käufer-Niederlassung, die Matrix liest keinen Übergang heraus.
    for (const link of balance.links) {
      expect(link).not.toHaveProperty('buyerNodeId')
      expect(link).not.toHaveProperty('suggestedBuyerNodeId')
      expect(dispositionBasis(link)).toBe('Widerspruch (§ 613a Abs. 6 BGB): bleibt bei der Bank SE, Kündigungsschutz, Pool 1')
    }
    // Der Hinweis nennt nur die, die die Käufer-Niederlassung noch führt: Dirk fehlt dort zu Recht.
    expect(balance.objectedAtBuyerLinks.map((link) => link.name)).toEqual(['Anna Alt', 'Ben Brücke', 'Cora Cent'])
    expect(balance.warnings).toEqual([
      'Hinweis: 3 Personen haben dem Übergang widersprochen (§ 613a Abs. 6 BGB), stehen aber noch bei der Käufer-Niederlassung, auf einer Stelle, als Besetzungsvorschlag oder als Pool-Eintrag (Anna Alt, Ben Brücke, Cora Cent). Die Personen bleiben bei der Bank SE (Pool 1): Käufer-Niederlassung bereinigen.',
    ])
    expect(calculatePersonBalance(input, 'en').warnings[0]).toContain('Note: 3 persons have objected to the transfer (§ 613a para. 6 BGB)')
    expect(calculatePersonBalance(input, 'fr').warnings[0]).toContain('Remarque\u00A0: 3 personnes se sont opposées au transfert (§ 613a al. 6 BGB)')
    // Ohne Käufer-Niederlassung gibt es nichts zu bereinigen.
    expect(calculatePersonBalance({ bank: input.bank }).warnings).toEqual([])
    expect(calculatePersonBalance({ bank: input.bank }).objectedAtBuyerLinks).toEqual([])
  })

  it('wertet einen Kopf mit Widerspruch und Stelle bei der Käufer-Niederlassung nur einmal und warnt im Singular', () => {
    const ist = [stelle('P1', 'Anna Alt', { personnelNumber: 'b1' })]
    const bank = gesellschaft(ist, [], [eintrag('Anna Alt', { personnelNumber: 'b1', objected613a: true })])
    const balance = calculatePersonBalance({ bank, buyer: gesellschaft([], [stelle('B1', 'Anna Alt', { personnelNumber: 'b1' })]) })

    expect(balance.counts).toMatchObject({ pool1: 1, transferred: 0, lost: 0 })
    expect(Object.values(balance.counts).reduce((sum, count) => sum + count, 0)).toBe(1)
    expect(balance.objections).toBe(1)
    expect(balance.balanced).toBe(true)
    expect(balance.warnings).toEqual([
      'Hinweis: 1 Person hat dem Übergang widersprochen (§ 613a Abs. 6 BGB), steht aber noch bei der Käufer-Niederlassung, auf einer Stelle, als Besetzungsvorschlag oder als Pool-Eintrag (Anna Alt). Die Person bleibt bei der Bank SE (Pool 1): Käufer-Niederlassung bereinigen.',
    ])
  })

  it('lässt die Doppelzuordnung dem Widerspruch vorgehen: conflict, nicht in den Widersprüchen, aber mit Hinweis', () => {
    const ist = [stelle('P1', 'Anna Alt', { personnelNumber: 'b1' })]
    // Dateninkonsistenz: Anna ist trotz Eintrag in Pool 1 (Widerspruch) in beiden SOLL besetzt.
    const bank = gesellschaft(ist, ist, [eintrag('Anna Alt', { personnelNumber: 'b1', objected613a: true })])
    const balance = calculatePersonBalance({ bank, buyer: gesellschaft([], [stelle('B1', 'Anna Alt', { personnelNumber: 'b1' })]) })

    expect(balance.links).toEqual([expect.objectContaining({ disposition: 'conflict', bankNodeId: 'P1', buyerNodeId: 'B1' })])
    expect(balance.objections).toBe(0)
    expect(balance.balanced).toBe(false)
    expect(balance.objectedAtBuyerLinks.map((link) => link.name)).toEqual(['Anna Alt'])
    expect(balance.warnings).toHaveLength(2)
  })

  it('zählt Zugänge im SOLL (Einstellungen), nicht aber Köpfe des IST, Vakanzen oder Fremdpersonal', () => {
    const ist = [stelle('P1', 'Anna Alt', { personnelNumber: 'b1' }), stelle('P2', 'Extern Eva', { isInternal: false })]
    const soll = [stelle('P1', 'Anna Alt', { personnelNumber: 'b1' }), stelle('X1', 'Neu Nina'), stelle('X2', 'Extern Eva')]
    const buyerSoll = [stelle('B1', 'Neu Nils', { personnelNumber: 'b9' }), stelle('B2', ''), stelle('B3', 'Extern X', { isInternal: false })]
    const balance = calculatePersonBalance({ bank: gesellschaft(ist, soll), buyer: gesellschaft([], buyerSoll) })

    // Eva ist im IST extern, im SOLL intern: eine Einstellung.
    expect(balance.arrivals).toEqual({ bank: 2, buyer: 1 })
    expect(balance.istHeads).toBe(1)
  })

  it('zählt Personen aus dem eigenen IST der Käufer-Niederlassung dort nicht als Zugang', () => {
    const bank = gesellschaft([stelle('P1', 'Anna Alt', { personnelNumber: 'b1' })], [])
    const buyer = gesellschaft(
      [stelle('Z1', 'Bea Bestand', { personnelNumber: 'b8' })],
      [
        stelle('B1', 'Anna Alt', { personnelNumber: 'b1' }),
        stelle('B2', 'Bea Bestand', { personnelNumber: 'b8' }),
        stelle('B3', 'Neu Nils', { personnelNumber: 'b9' }),
      ],
    )
    const balance = calculatePersonBalance({ bank, buyer })

    expect(balance.arrivals).toEqual({ bank: 0, buyer: 1 })
    expect(balance.counts.transferred).toBe(1)
    expect(balance.istHeads).toBe(1)
  })
})

describe('Personenbilanz: Ausscheiden', () => {
  it('erkennt Ausscheidende über Personalnummer oder Name; ohne Name und Personalnummer lässt sich niemand zuordnen', () => {
    const ist = [
      stelle('P1', 'Anna Alt', { personnelNumber: 'b1' }),
      stelle('P2', 'Ben Brücke'),
      stelle('P3', 'Cora Cent', { personnelNumber: 'b3' }),
    ]
    const departures: Departure[] = [
      { oldNodeId: 'P1', name: '', personnelNumber: 'B1', reason: 'partial_retirement' },
      { oldNodeId: 'P2', name: 'ben  brücke', reason: 'termination_agreement', fte: 0.5, note: 'zum 30.06.' },
      { oldNodeId: 'P3', name: '', reason: 'other' },
    ]
    const balance = calculatePersonBalance(nurBank(ist, [], [], departures))

    expect(balance.links.map((link) => [link.disposition, link.departureReason])).toEqual([
      ['departed', 'partial_retirement'],
      ['departed', 'termination_agreement'],
      ['lost', undefined],
    ])
    expect(balance.counts.departed).toBe(2)
  })

  it('geht vor „verloren“, aber hinter jeder Stelle und jedem Pool', () => {
    const ist = [stelle('P1', 'Anna Alt', { personnelNumber: 'b1' }), stelle('P2', 'Ben Brücke', { personnelNumber: 'b2' })]
    const departures: Departure[] = [
      { oldNodeId: 'P1', name: 'Anna Alt', personnelNumber: 'b1', reason: 'retirement' },
      { oldNodeId: 'P2', name: 'Ben Brücke', personnelNumber: 'b2', reason: 'retirement' },
    ]
    const balance = calculatePersonBalance(
      nurBank(ist, [stelle('P1', 'Anna Alt', { personnelNumber: 'b1' })], [eintrag('Ben Brücke', { personnelNumber: 'b2' })], departures),
    )

    expect(balance.links.map((link) => link.disposition)).toEqual(['retained', 'pool1'])
  })
})

describe('Personenbilanz: Leistung', () => {
  it('rechnet 5.000 Stellen mit Pools und Ausscheidenden linear und weit unter einer Sekunde', () => {
    const anzahl = 5000
    const person = (index: number, mitNummer: boolean) => ({
      name: `Person ${index}`,
      ...(mitNummer ? { personnelNumber: `b${index}` } : {}),
    })
    // 50 Einheiten mit vakanter Leitung: Die Köpfe sind genau die 5.000 Personen darunter.
    const einheiten = Array.from({ length: 50 }, (_, einheit) =>
      stelle(`U${einheit}`, '', { department: `Einheit ${einheit}` }),
    )
    const ist = einheiten.map((einheit) => ({ ...einheit, children: [] as EmployeeNode[] }))
    const bankSoll = einheiten.map((einheit) => ({ ...einheit, children: [] as EmployeeNode[] }))
    const buyerSoll: OrgTree = []
    const pool1: PoolPerson[] = []
    const pool2: PoolPerson[] = []
    const departures: Departure[] = []
    for (let index = 0; index < anzahl; index++) {
      // Jede zweite Person hat keine Personalnummer: Dann entscheidet der Name.
      const angaben = person(index, index % 2 === 0)
      const einheit = index % 50
      ist[einheit].children.push(stelle(`P${index}`, angaben.name, angaben))
      if (index < 2000) bankSoll[einheit].children.push(stelle(`P${index}`, angaben.name, angaben))
      else if (index < 3500) buyerSoll.push(stelle(`B${index}`, angaben.name, angaben))
      else if (index < 4000) pool1.push(eintrag(angaben.name, angaben))
      else if (index < 4500) pool2.push(eintrag(angaben.name, { ...angaben, transfer: true }))
      else if (index < 4800) departures.push({ oldNodeId: `P${index}`, ...angaben, reason: 'retirement' })
    }
    const eingabe: BilateralInput = {
      bank: gesellschaft(ist, bankSoll, [...pool1, ...pool2]),
      buyer: gesellschaft([], buyerSoll),
      departures,
    }

    const start = performance.now()
    const balance = calculatePersonBalance(eingabe)
    const dauer = performance.now() - start

    expect(balance.istHeads).toBe(anzahl)
    expect(balance.counts).toEqual({ retained: 2000, transferred: 1500, pool1: 500, pool2: 500, departed: 300, conflict: 0, lost: 200 })
    expect(balance.unrecordedPool2).toBe(500)
    expect(dauer).toBeLessThan(1500)
  })
})

describe('Personenbilanz: Texte in drei Sprachen', () => {
  const FREMDE = /Verbleib|Übergang|Stelle|Käufer-|Ausscheiden|Erhaltungssatz|Kündigungsschutz|Besetzung|Hinweis|Pool oder/

  it('nennt die sieben Zustände deutsch wie in den Dokumenten', () => {
    expect(PERSON_DISPOSITIONS.map((zustand) => dispositionLabel(zustand))).toEqual([
      'Verbleib Bank SE',
      'Übergang Käufer-Niederlassung',
      'Pool 1 (Bank SE): Verbleib ungeklärt',
      'Pool 2: Übergang ohne Day-1-Stelle',
      'Reales Ausscheiden',
      'Doppelt zugeordnet',
      'Nicht zugeordnet (verloren)',
    ])
    expect(DEPARTURE_REASONS.map((grund) => departureReasonLabel(grund))).toEqual([
      'Rente',
      'Altersteilzeit',
      'Aufhebungsvertrag',
      'Eigenkündigung',
      'Sonstiges',
    ])
  })

  it('wählt Rechtsgrundlage und Verfahren nach Zustand und Besonderheit', () => {
    expect(dispositionBasis(verknuepfung('retained'))).toBe('Verbleib Bank SE (§ 99 BetrVG bei Versetzung oder Umgruppierung)')
    expect(dispositionBasis(verknuepfung('transferred'))).toBe(
      'Übergang (§ 613a BGB) → § 99 BetrVG Eingruppierung bei der Käufer-Niederlassung, Besitzstand wahren',
    )
    expect(dispositionBasis(verknuepfung('pool1'))).toBe('Pool 1: Weiterbeschäftigung und Sozialplan prüfen (§§ 102, 111, 112 BetrVG)')
    expect(dispositionBasis(verknuepfung('pool1', { objected: true }))).toBe(
      'Widerspruch (§ 613a Abs. 6 BGB): bleibt bei der Bank SE, Kündigungsschutz, Pool 1',
    )
    expect(dispositionBasis(verknuepfung('pool2'))).toBe(
      'Übergang vorgesehen, noch ohne Day-1-Stelle bei der Käufer-Niederlassung: Stelle zuordnen',
    )
    expect(dispositionBasis(verknuepfung('pool2', { suggestedBuyerNodeId: 'B1' }))).toBe(
      'Übergang vorgesehen, Besetzungsvorschlag liegt vor, noch ohne Day-1-Stelle bei der Käufer-Niederlassung: Vorschlag übernehmen',
    )
    expect(dispositionBasis(verknuepfung('conflict'))).toBe('Doppelzuordnung: klären, wo die Person arbeitet')
    expect(dispositionBasis(verknuepfung('lost'))).toBe('Keine Zuordnung: Pool oder Ausscheiden erfassen')
  })

  it('nennt beim Ausscheiden den Grund, sonst nur das geordnete Ausscheiden', () => {
    expect(DEPARTURE_REASONS.map((grund) => dispositionBasis(verknuepfung('departed', { departureReason: grund })))).toEqual([
      'Rente: geordnetes Ausscheiden',
      'Altersteilzeit: geordnetes Ausscheiden',
      'Aufhebungsvertrag: geordnetes Ausscheiden',
      'Eigenkündigung: geordnetes Ausscheiden',
      'Sonstiges: geordnetes Ausscheiden',
    ])
    expect(dispositionBasis(verknuepfung('departed'))).toBe('Geordnetes Ausscheiden')
    expect(dispositionBasis(verknuepfung('departed', { departureReason: 'retirement' }), 'en')).toBe('Retirement: orderly departure')
    expect(dispositionBasis(verknuepfung('departed', { departureReason: 'retirement' }), 'fr')).toBe('Retraite\u00A0: départ organisé')
  })

  it.each(['en', 'fr'] as const)('übersetzt Bezeichnungen und Rechtsgrundlagen ins %s, ohne deutsche Textbausteine', (locale) => {
    const zustaende = PERSON_DISPOSITIONS.map((zustand) => dispositionLabel(zustand, locale))
    expect(new Set(zustaende).size).toBe(PERSON_DISPOSITIONS.length)
    const verknuepfungen = [
      ...PERSON_DISPOSITIONS.map((zustand) => verknuepfung(zustand)),
      verknuepfung('pool1', { objected: true }),
      verknuepfung('pool2', { suggestedBuyerNodeId: 'B1' }),
      ...DEPARTURE_REASONS.map((grund) => verknuepfung('departed', { departureReason: grund })),
    ]
    const texte = [
      ...zustaende,
      ...DEPARTURE_REASONS.map((grund) => departureReasonLabel(grund, locale)),
      ...verknuepfungen.map((link) => dispositionBasis(link, locale)),
    ]
    for (const text of texte) {
      expect(text).not.toMatch(FREMDE)
      expect(text).not.toMatch(/ {2,}/)
    }
    for (const zustand of PERSON_DISPOSITIONS) {
      expect(dispositionBasis(verknuepfung(zustand), locale)).not.toBe(dispositionBasis(verknuepfung(zustand)))
    }
  })

  it('lässt Rechtsnormen in allen Sprachen deutsch', () => {
    for (const locale of LOCALES) {
      expect(dispositionBasis(verknuepfung('pool1'), locale)).toContain('§§ 102, 111, 112 BetrVG')
      expect(dispositionBasis(verknuepfung('transferred'), locale)).toContain('§ 613a BGB')
    }
  })

  it.each(['en', 'fr'] as const)('übersetzt die Hinweise ins %s: ohne deutsche Textbausteine, mit den Namen', (locale) => {
    const balance = calculatePersonBalance(musterfall(), locale)

    expect(balance.warnings).toHaveLength(3)
    expect(balance.warnings[0]).toContain('Hans Hell')
    expect(balance.warnings[1]).toContain('Ina Iris')
    expect(balance.warnings[2]).toContain('Olga Opal')
    for (const text of balance.warnings) expect(text).not.toMatch(FREMDE)
    expect(balance.warnings).not.toEqual(calculatePersonBalance(musterfall()).warnings)
  })

  it('beugt die Hinweise im Plural und nennt höchstens fünf Namen, danach „…“', () => {
    const namen = ['Anna Alt', 'Ben Brücke', 'Cora Cent', 'Dirk Dach', 'Eva Edel', 'Finn Fels', 'Gita Gold']
    const ist = namen.map((name, index) => stelle(`P${index}`, name, { personnelNumber: `b${index}` }))
    const balance = calculatePersonBalance(nurBank(ist))

    expect(balance.counts.lost).toBe(7)
    expect(balance.warnings).toEqual([
      '⚠ Erhaltungssatz verletzt: 7 Köpfe des IST sind weder einer SOLL-Stelle noch einem Pool noch einem Ausscheiden zugeordnet (verlorene Köpfe: Anna Alt, Ben Brücke, Cora Cent, Dirk Dach, Eva Edel, …). Pool oder Ausscheiden erfassen.',
    ])
    expect(calculatePersonBalance(nurBank(ist.slice(0, 5))).warnings[0]).toContain('Dirk Dach, Eva Edel). Pool')
    expect(calculatePersonBalance(nurBank(ist), 'en').warnings[0]).toContain('7 heads')
    expect(calculatePersonBalance(nurBank(ist), 'fr').warnings[0]).toContain('7 têtes')
    expect(calculatePersonBalance(nurBank(ist.slice(0, 1)), 'fr').warnings[0]).toContain('1 tête de la situation actuelle')
  })

  it('beugt die Hinweise zu Doppelzuordnung und nicht erfassten Personen im Plural', () => {
    const ist = [stelle('P1', 'Anna Alt', { personnelNumber: 'b1' }), stelle('P2', 'Ben Brücke', { personnelNumber: 'b2' })]
    const buyerSoll = ist.map((node) => stelle(`B${node.id}`, node.name, { personnelNumber: node.personnelNumber }))
    const doppelt = { bank: gesellschaft(ist, ist), buyer: gesellschaft([], buyerSoll) }
    const pool = [eintrag('Anna Alt', { personnelNumber: 'b1', transfer: true }), eintrag('Ben Brücke', { personnelNumber: 'b2', transfer: true })]
    const unerfasst = { bank: gesellschaft(ist, [], pool), buyer: gesellschaft([], []) }

    expect(calculatePersonBalance(doppelt).warnings).toEqual([
      '⚠ Doppelzuordnung: 2 Personen sind im SOLL sowohl der Bank SE als auch der Käufer-Niederlassung zugeordnet (Anna Alt, Ben Brücke). Klären, wo die Personen arbeiten.',
    ])
    expect(calculatePersonBalance(unerfasst).warnings).toEqual([
      'Hinweis: 2 Personen aus Pool 2 sind bei der Käufer-Niederlassung noch nicht erfasst, weder auf einer Stelle noch als Besetzungsvorschlag noch im Pool (Anna Alt, Ben Brücke).',
    ])
    expect(calculatePersonBalance(doppelt, 'en').warnings[0]).toContain('2 persons')
    expect(calculatePersonBalance(unerfasst, 'fr').warnings[0]).toContain('2 personnes du Pool 2 ne sont pas encore saisies')
  })
})
