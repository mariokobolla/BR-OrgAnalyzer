import { describe, expect, it } from 'vitest'
import type { EmployeeNode, PositionOccupant } from '../types.ts'
import {
  canCollapseToSingle,
  displayName,
  getNodeOccupants,
  hasOccupantIdentity,
  headcountOf,
  isVacancyMarker,
  isVacant,
  isVacantName,
  normalizeOccupancy,
  occupancyOf,
  occupiedFteOf,
  positionCapacityOf,
  setOccupants,
} from './occupancy.ts'

const person = (name: string, fte: number, personnelNumber?: string): PositionOccupant => ({
  name,
  fte,
  isInternal: true,
  ...(personnelNumber ? { personnelNumber } : {}),
})

const node = (overrides: Partial<EmployeeNode> = {}): EmployeeNode => ({
  id: 'P003',
  name: '',
  title: 'Sachbearbeitung',
  grade: 9,
  location: 'FRA',
  department: '',
  isInternal: true,
  isBrRelevant: true,
  managerId: null,
  children: [],
  ...overrides,
})

const LAURA = person('Laura Hoffmann', 0.6, 'b20004')
const JONAS = person('Jonas Richter', 0.4, 'b20011')

describe('getNodeOccupants und isVacant', () => {
  it('liest bei älteren Ständen die eine Person der Felder am Knoten', () => {
    expect(getNodeOccupants({ name: ' Anna Beispiel ', personnelNumber: ' b1 ', fte: 0.5 })).toEqual([
      { name: 'Anna Beispiel', personnelNumber: 'b1', fte: 0.5, isInternal: true },
    ])
    expect(getNodeOccupants({ name: 'Extern Eva', isInternal: false })).toEqual([
      { name: 'Extern Eva', fte: 1, isInternal: false },
    ])
  })

  it('kennt keine Person bei Vakanz, Kennzeichnung oder leeren Angaben, wohl aber bei nur einer Personalnummer', () => {
    expect(getNodeOccupants({ name: '' })).toEqual([])
    expect(getNodeOccupants({ name: 'vakant', personnelNumber: 'b1' })).toEqual([])
    expect(getNodeOccupants({ name: '', personnelNumber: 'b2' })).toEqual([
      { name: '', personnelNumber: 'b2', fte: 1, isInternal: true },
    ])
    expect(isVacant({ name: 'N.N.' })).toBe(true)
    expect(isVacant({ name: '', personnelNumber: 'b2' })).toBe(false)
  })

  it('nimmt bei gesetzten Besetzungen diese – ohne leere Einträge – und ignoriert die Felder am Knoten', () => {
    const occupants = [LAURA, person('', 0.4), person('vakant', 0.4), JONAS]
    expect(getNodeOccupants({ name: 'Ignoriert', occupants }).map((occupant) => occupant.name)).toEqual([
      'Laura Hoffmann',
      'Jonas Richter',
    ])
    expect(isVacant({ name: 'Ignoriert', occupants: [] })).toBe(true)
    expect(isVacant({ name: '', occupants: [LAURA, JONAS] })).toBe(false)
  })

  it('nennt mehrere Personen mit „ / “ getrennt, sonst Name bzw. Personalnummer', () => {
    expect(displayName({ name: '', occupants: [LAURA, JONAS] })).toBe('Laura Hoffmann / Jonas Richter')
    expect(displayName({ name: '', personnelNumber: 'b2' })).toBe('b2')
    expect(displayName({ name: 'vakant' })).toBe('')
  })
})

describe('hasOccupantIdentity: Vakanz-Kennzeichnungen sind keine Person', () => {
  // Der Dialog „Stelle bearbeiten“ nutzt das beim Wechsel zu mehreren Personen: „vakant“ darf nicht als erste Person erscheinen.
  it.each(['vakant', 'Vakant', 'N.N.', 'N. N.', 'nn', 'tbd', 'offen', '-', '–', '  unbesetzt  '])(
    '„%s“ ist keine Person, auch nicht mit Personalnummer',
    (name) => {
      expect(hasOccupantIdentity({ name })).toBe(false)
      expect(hasOccupantIdentity({ name, personnelNumber: 'b1' })).toBe(false)
    },
  )

  it('erkennt einen Namen und eine reine Personalnummer als Person, nicht aber leere Angaben', () => {
    expect(hasOccupantIdentity({ name: 'Anna Beispiel' })).toBe(true)
    expect(hasOccupantIdentity({ name: '', personnelNumber: 'b2' })).toBe(true)
    expect(hasOccupantIdentity({ name: '  ', personnelNumber: '  ' })).toBe(false)
  })
})

describe('isVacancyMarker: englische und französische Kennzeichnungen', () => {
  it.each([
    'open',
    'Open',
    'OPEN',
    'vacant',
    'TBD',
    'to be determined',
    'To Be Determined',
    'unfilled',
    'to be hired',
    'poste vacant',
    'Poste vacant',
    'non pourvu',
    'Non pourvu',
    'à pourvoir',
    'À pourvoir',
    'a pourvoir',
    'poste à pourvoir',
    'Poste a pourvoir',
    'vacance',
    '  Open  ',
    'poste   vacant',
    'poste\u00A0vacant',
  ])('„%s“ kennzeichnet eine unbesetzte Stelle', (name) => {
    expect(isVacancyMarker(name)).toBe(true)
    expect(isVacantName(name)).toBe(true)
    expect(hasOccupantIdentity({ name, personnelNumber: 'b1' })).toBe(false)
    expect(isVacant({ name, personnelNumber: 'b1' })).toBe(true)
    expect(getNodeOccupants({ name, personnelNumber: 'b1' })).toEqual([])
  })

  // Es zählt immer der ganze Name: Ein Teil eines Namens oder ähnliche Wörter sind keine Kennzeichnung.
  it.each([
    'Anna',
    'Anna Open',
    'Open Source Spezialist',
    'Opening',
    'Vacancy',
    'Vacance Müller',
    'Poste',
    'pourvoir',
    'Non pourvu Anna',
    'Unfilled Positions',
    'To be',
    'Hired',
    'to be determined later',
    'Tbdx',
    '?',
    '',
  ])('„%s“ kennzeichnet keine unbesetzte Stelle', (name) => {
    expect(isVacancyMarker(name)).toBe(false)
    expect(hasOccupantIdentity({ name })).toBe(name.trim() !== '')
  })

  it('lässt die deutschen Kennzeichnungen unverändert gelten', () => {
    for (const name of ['vakant', 'Vakant', 'VAKANT', 'unbesetzt', 'offen', 'N.N.', 'N. N.', 'NN', 'n.n', 'tbd', '-', '–']) {
      expect(isVacancyMarker(name), name).toBe(true)
    }
    for (const name of ['Vakanz', 'frei', 'Neu', '#NV', 'xxx']) expect(isVacancyMarker(name), name).toBe(false)
    // Ein leerer Name ist keine ausdrückliche Kennzeichnung, aber eine Vakanz.
    expect(isVacancyMarker('')).toBe(false)
    expect(isVacantName('')).toBe(true)
  })

  it('verwirft die Personalnummer bei der Normalisierung wie bei „vakant“', () => {
    const vacant = node({ name: 'poste vacant', personnelNumber: 'b1' })
    normalizeOccupancy(vacant)
    expect(vacant.name).toBe('')
    expect(vacant).not.toHaveProperty('personnelNumber')
  })
})

describe('canCollapseToSingle: Rückweg von mehreren Personen zur Einzelansicht', () => {
  it('erlaubt ihn bei einer Vakanz und bei einer Person, die die ganze Kapazität einnimmt', () => {
    expect(canCollapseToSingle([], 1)).toBe(true)
    expect(canCollapseToSingle([], 0.6)).toBe(true)
    expect(canCollapseToSingle([1], 1)).toBe(true)
    expect(canCollapseToSingle([0.6], 0.6)).toBe(true)
    // Ohne Gleitkomma-Artefakte: 0,1 + 0,2 = 0,3
    expect(canCollapseToSingle([0.3], 0.1 + 0.2)).toBe(true)
  })

  it('verweigert ihn bei einer Teilvakanz, mehreren Personen und ungültigen Angaben', () => {
    // Die Einzelansicht kennt keine Teilvakanz: 60 % einer 100-%-Stelle gingen verloren.
    expect(canCollapseToSingle([0.6], 1)).toBe(false)
    expect(canCollapseToSingle([0.6, 0.4], 1)).toBe(false)
    expect(canCollapseToSingle([undefined], 1)).toBe(false)
    expect(canCollapseToSingle([0.6], undefined)).toBe(false)
    expect(canCollapseToSingle([], undefined)).toBe(false)
  })
})

describe('Kapazität der Stelle', () => {
  it('folgt bei älteren Ständen mit einer Person dem Stellenanteil, damit sich nichts ändert', () => {
    expect(positionCapacityOf({ name: 'A' })).toBe(1)
    expect(positionCapacityOf({ name: 'A', fte: 0.5 })).toBe(0.5)
    expect(positionCapacityOf({ name: '', fte: 0.5 })).toBe(0.5)
  })

  it('beträgt bei mehreren Besetzungen standardmäßig 1,0 und ist ausdrücklich setzbar', () => {
    expect(positionCapacityOf({ name: '', occupants: [LAURA, JONAS] })).toBe(1)
    expect(positionCapacityOf({ name: '', occupants: [LAURA, JONAS], positionCapacity: 0.5 })).toBe(0.5)
    expect(positionCapacityOf({ name: 'A', fte: 0.6, positionCapacity: 1 })).toBe(1)
  })

  it('ignoriert eine ungültige Kapazität (über 1,0 oder unter 0,1)', () => {
    expect(positionCapacityOf({ name: 'A', positionCapacity: 1.5 })).toBe(1)
    expect(positionCapacityOf({ name: 'A', fte: 0.5, positionCapacity: 0.05 })).toBe(0.5)
  })
})

describe('occupancyOf: Kapazität, Besetzung, freie Kapazität und Köpfe', () => {
  it('Job-Sharing 60 % + 40 % füllt eine 1,0-Stelle mit zwei Köpfen', () => {
    const result = occupancyOf({ name: '', occupants: [LAURA, JONAS] })
    expect(result).toMatchObject({
      capacity: 1,
      occupiedFte: 1,
      remainingFte: 0,
      headcount: 2,
      partiallyVacant: false,
      overbookedFte: 0,
    })
  })

  it('eine 60-%-Kraft auf einer 1,0-Stelle lässt eine Teilvakanz von 0,4 FTE', () => {
    const result = occupancyOf({ name: 'Laura', fte: 0.6, positionCapacity: 1 })
    expect(result).toMatchObject({ capacity: 1, occupiedFte: 0.6, remainingFte: 0.4, headcount: 1, partiallyVacant: true })
  })

  it('eine Halbtagsstelle eines älteren Stands ist mit ihrer Person voll besetzt, keine Teilvakanz', () => {
    expect(occupancyOf({ name: 'Anna', fte: 0.5 })).toMatchObject({
      capacity: 0.5,
      occupiedFte: 0.5,
      remainingFte: 0,
      partiallyVacant: false,
    })
  })

  it('80 % + 60 % überbelegen die Stelle um 0,4 FTE', () => {
    const result = occupancyOf({ name: '', occupants: [person('A', 0.8), person('B', 0.6)] })
    expect(result).toMatchObject({ occupiedFte: 1.4, remainingFte: 0, overbookedFte: 0.4, headcount: 2 })
  })

  it('eine Vakanz ist nicht „teilweise“ vakant, ihre ganze Kapazität ist frei', () => {
    expect(occupancyOf({ name: '', fte: 0.5 })).toMatchObject({
      capacity: 0.5,
      occupiedFte: 0,
      remainingFte: 0.5,
      headcount: 0,
      partiallyVacant: false,
    })
  })

  it('rechnet ohne Gleitkomma-Artefakte (0,1 + 0,2 füllt eine 0,3-Stelle)', () => {
    const result = occupancyOf({ name: '', occupants: [person('A', 0.1), person('B', 0.2)], positionCapacity: 0.3 })
    expect(result).toMatchObject({ occupiedFte: 0.3, remainingFte: 0, overbookedFte: 0 })
    expect(occupiedFteOf({ name: '', occupants: [person('A', 0.7), person('B', 0.1)] })).toBe(0.8)
    expect(headcountOf({ name: '', occupants: [person('A', 0.7), person('B', 0.1)] })).toBe(2)
  })
})

describe('normalizeOccupancy: gespeicherte Form', () => {
  it('lässt eine einzelne Person in den Feldern am Knoten und Vollzeit ohne Stellenanteil', () => {
    const single = node({ name: ' Anna ', personnelNumber: ' b1 ', fte: 1 })
    normalizeOccupancy(single)
    expect(single).toMatchObject({ name: 'Anna', personnelNumber: 'b1' })
    expect(single).not.toHaveProperty('fte')
    expect(single).not.toHaveProperty('positionCapacity')
    expect(single).not.toHaveProperty('occupants')
  })

  it('fasst mehrere Besetzungen zusammen: Namen am Knoten, keine Personalnummer, kein Stellenanteil', () => {
    const shared = node({ name: 'x', personnelNumber: 'x', fte: 0.5, occupants: [LAURA, JONAS] })
    normalizeOccupancy(shared)
    expect(shared.name).toBe('Laura Hoffmann / Jonas Richter')
    expect(shared.occupants).toEqual([LAURA, JONAS])
    expect(shared).not.toHaveProperty('personnelNumber')
    expect(shared).not.toHaveProperty('fte')
    expect(shared).not.toHaveProperty('positionCapacity')
  })

  it('speichert eine abweichende Kapazität bei mehreren Besetzungen', () => {
    const shared = node({ occupants: [person('A', 0.3), person('B', 0.2)], positionCapacity: 0.5 })
    normalizeOccupancy(shared)
    expect(shared.positionCapacity).toBe(0.5)
  })

  it('führt eine einzelne Besetzung aus einer Liste auf die Felder am Knoten zurück und behält die Kapazität 1,0', () => {
    const single = node({ occupants: [LAURA] })
    normalizeOccupancy(single)
    expect(single).toMatchObject({ name: 'Laura Hoffmann', personnelNumber: 'b20004', fte: 0.6, positionCapacity: 1 })
    expect(single).not.toHaveProperty('occupants')
    expect(occupancyOf(single)).toMatchObject({ remainingFte: 0.4, partiallyVacant: true })
  })

  it('lässt eine einzelne Vollzeit-Besetzung aus einer Liste ohne Kapazität zurück', () => {
    const single = node({ occupants: [person('Anna', 1)] })
    normalizeOccupancy(single)
    expect(single).not.toHaveProperty('positionCapacity')
    expect(single).not.toHaveProperty('fte')
  })

  it('macht eine leere Liste zur Vakanz mit der Kapazität als Stellenanteil', () => {
    const vacant = node({ name: 'Anna', occupants: [], positionCapacity: 0.5 })
    normalizeOccupancy(vacant)
    expect(vacant.name).toBe('')
    expect(vacant.fte).toBe(0.5)
    expect(vacant).not.toHaveProperty('occupants')
    expect(vacant).not.toHaveProperty('positionCapacity')
  })

  it('ersetzt einen ungültigen Arbeitszeitanteil durch 1,0 und verwirft Einträge ohne Person', () => {
    const shared = node({
      occupants: [person('A', 5), person('', 0.5), person('vakant', 0.5), person('B', 0.04)],
    })
    normalizeOccupancy(shared)
    expect(shared.occupants).toEqual([person('A', 1), person('B', 1)])
  })

  it('ist idempotent für jede Form', () => {
    const forms = [
      node({ name: 'Anna' }),
      node({ name: 'Anna', fte: 0.5 }),
      node({ name: 'Laura', fte: 0.6, positionCapacity: 1 }),
      node({ name: '', fte: 0.5 }),
      node({ name: '', personnelNumber: 'b2' }),
      node({ occupants: [LAURA, JONAS] }),
      node({ occupants: [LAURA, JONAS], positionCapacity: 0.8 }),
    ]
    for (const form of forms) {
      normalizeOccupancy(form)
      const once = structuredClone(form)
      normalizeOccupancy(form)
      expect(form).toEqual(once)
    }
  })

  it('übernimmt bei Namen aus Kennzeichnungen keine Person', () => {
    const vacant = node({ name: 'N.N.', personnelNumber: 'b1' })
    normalizeOccupancy(vacant)
    expect(vacant.name).toBe('')
    expect(vacant).not.toHaveProperty('personnelNumber')
  })
})

describe('setOccupants', () => {
  it('hält die Kapazität einer Halbtagsstelle fest, auch wenn sie bisher aus dem Stellenanteil folgte', () => {
    const half = node({ name: 'Anna', fte: 0.5 })
    setOccupants(half, [person('A', 0.3), person('B', 0.2)])
    expect(half.occupants).toHaveLength(2)
    expect(half.positionCapacity).toBe(0.5)
    expect(occupancyOf(half)).toMatchObject({ capacity: 0.5, remainingFte: 0 })
  })

  it('wird eine Stelle einzeln besetzt, entsteht die Teilvakanz; wird sie geräumt, bleibt die Kapazität als Stellenanteil', () => {
    const full = node({ occupants: [LAURA, JONAS] })
    setOccupants(full, [LAURA])
    expect(occupancyOf(full)).toMatchObject({ headcount: 1, remainingFte: 0.4, capacity: 1 })
    setOccupants(full, [])
    expect(isVacant(full)).toBe(true)
    expect(positionCapacityOf(full)).toBe(1)
  })
})
