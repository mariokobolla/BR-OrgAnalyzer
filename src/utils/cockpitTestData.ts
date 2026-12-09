import type { Departure, EmployeeNode, EntityData, OrgTree, PoolPerson, TomCapability, UnitTags } from '../types.ts'
import type { CockpitAssemblyInput, CockpitRole, CockpitScenario } from './cockpitDocument.ts'

/**
 * Erfundene Beispieldaten für die Tests des Cockpit-Abschnitts der Beschlussvorlage (kein Teil der Anwendung): Der Musterfall
 * „Teilbetriebsübergang & 36M-TSA“ mit elf Köpfen der Bank SE, von jedem Zustand des Erhaltungssatzes einer bzw. einer fehlt
 * absichtlich (verloren), zwei Szenarien, Perimeter-Angaben und einer Käufer-Niederlassung mit Pflichtfall der Ausschreibung und
 * Verstoß gegen den Besitzstand.
 */

export const TRANSFER_DATE = '2027-01-01'
/** Tag 40 nach dem Stichtag: Monat 2 des TSA, noch 142 Tage Übergangsmandat (grün) */
export const TODAY = '2027-02-09'

export function seat(
  id: string,
  name: string,
  personnelNumber: string | undefined,
  patch: Partial<EmployeeNode> = {},
): EmployeeNode {
  return {
    id,
    name,
    ...(personnelNumber === undefined ? {} : { personnelNumber }),
    title: 'Sachbearbeiter',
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

export function block(id: string, patch: Partial<TomCapability> = {}): TomCapability {
  return {
    id,
    name: `Block ${id}`,
    department: '',
    location: 'FRA',
    targetGrade: null,
    istFte: 0,
    sollKeepFte: 0,
    sollTransferFte: 0,
    sollCutFte: 0,
    sollNewFte: 0,
    sourceNodeIds: [],
    rationale: '',
    ...patch,
  }
}

/** IST der Bank SE: IT/Infrastruktur (6 Köpfe) und Kreditgeschäft (5 Köpfe). */
function bankIst(): OrgTree {
  const it = (id: string, name: string, number: string, title: string, grade: number) =>
    seat(id, name, number, { title, grade, managerId: 'L01' })
  const credit = (id: string, name: string, number: string) =>
    seat(id, name, number, { title: 'Sachbearbeiter Kredit', managerId: 'K01' })
  return [
    seat('L01', 'Ina Muster', 'b001', {
      title: 'Bereichsleitung IT',
      grade: 14,
      department: 'IT/Infrastruktur',
      children: [
        it('I02', 'Jan Muster', 'b002', 'Systemadministrator', 10),
        it('I03', 'Kai Muster', 'b003', 'Systemadministrator', 10),
        it('I04', 'Lea Muster', 'b004', 'Netzwerktechniker', 9),
        it('I05', 'Max Muster', 'b005', 'Operator', 8),
        it('I06', 'Nina Muster', 'b006', 'Operator', 8),
      ],
    }),
    seat('K01', 'Karl Muster', 'b010', {
      title: 'Abteilungsleitung Kredit',
      grade: 13,
      department: 'Kreditgeschäft',
      children: [
        credit('K02', 'Lara Muster', 'b011'),
        credit('K03', 'Olaf Muster', 'b012'),
        credit('K04', 'Paula Muster', 'b013'),
        credit('K05', 'Rolf Muster', 'b014'),
      ],
    }),
  ]
}

/** SOLL der Bank SE: Es bleiben Ina, Jan, Kai und Karl. */
function bankSoll(): OrgTree {
  const ist = bankIst()
  const [it, credit] = ist
  return [
    { ...it, children: it.children.filter((child) => ['I02', 'I03'].includes(child.id)) },
    { ...credit, children: [] },
  ]
}

function poolEntry(name: string, personnelNumber: string, oldNodeId: string, patch: Partial<PoolPerson> = {}): PoolPerson {
  return {
    oldNodeId,
    name,
    personnelNumber,
    oldTitle: 'Operator',
    oldGrade: 8,
    oldLocation: 'FRA',
    oldDepartment: '',
    isInternal: true,
    ...patch,
  }
}

/** TOM der Bank SE (Management-Plan): ausgeglichen, mit TSA in zwei Laufzeiten und Mindestbedarf; zwei Funktionen mit Lücke. */
export function bankTom(): TomCapability[] {
  return [
    block('CAP01', {
      name: 'IT-Betrieb',
      department: 'IT/Infrastruktur',
      istFte: 6,
      sollKeepFte: 2,
      tsaFte: 2,
      tsaDurationMonths: 24,
      sollTransferFte: 1,
      sollCutFte: 1,
      operationalDemandFte: 5,
      sourceNodeIds: ['L01', 'I02', 'I03', 'I04', 'I05', 'I06'],
    }),
    block('CAP02', {
      name: 'Kreditabwicklung',
      department: 'Kreditgeschäft',
      istFte: 5,
      sollKeepFte: 1,
      tsaFte: 1,
      sollTransferFte: 2,
      sollCutFte: 1,
      operationalDemandFte: 6,
      sourceNodeIds: ['K01', 'K02', 'K03', 'K04', 'K05'],
    }),
  ]
}

/** Gegenentwurf des Betriebsrats: IT behält einen Abbau-FTE mehr, kürzere Laufzeit, Zielquote für den Übergang. */
function counterTom(): TomCapability[] {
  const [it, credit] = bankTom()
  return [{ ...it, sollKeepFte: 3, sollCutFte: 0, tsaDurationMonths: 18 }, credit]
}

export function bankEntity(tom: readonly TomCapability[] = bankTom()): EntityData {
  return {
    ist: bankIst(),
    soll: bankSoll(),
    sollPool: [
      poolEntry('Max Muster', 'b005', 'I05'),
      poolEntry('Paula Muster', 'b013', 'K04', { oldTitle: 'Sachbearbeiter Kredit', oldGrade: 9, transfer: true }),
    ],
    tom,
  }
}

/** Käufer-Niederlassung: drei Übergänge (Besitzstand: einmal Grade, einmal Standort), eine freie Planstelle, eine mit Vorschlag. */
export function buyerEntity(): EntityData {
  return {
    ist: [],
    soll: [
      seat('B02', 'Lara Muster', 'b011', { title: 'Sachbearbeiter Kredit' }),
      seat('B03', 'Olaf Muster', 'b012', { title: 'Sachbearbeiter Kredit', grade: 8 }),
      seat('B04', 'Lea Muster', 'b004', { title: 'Netzwerktechniker', location: 'DUS' }),
      seat('B10', '', undefined, { title: 'Sachbearbeiter Zahlungen' }),
      seat('B11', '', undefined, {
        title: 'Teamleitung Kredit',
        grade: 11,
        suggestedOccupants: [{ name: 'Paula Muster', personnelNumber: 'b013', fte: 1, isInternal: true }],
      }),
    ],
    sollPool: [],
    tom: [block('CAP01', { name: 'Kreditabwicklung', department: 'Kreditgeschäft', sollNewFte: 6 })],
  }
}

export const DEPARTURES: readonly Departure[] = [
  { oldNodeId: 'I06', name: 'Nina Muster', personnelNumber: 'b006', fte: 1, reason: 'retirement' },
]

/** Management-Plan und BR-Gegenentwurf (Kennungen wie `nextScenarioId`, ohne Angabe des Urhebers). */
export function scenarioList(): CockpitScenario[] {
  return [
    { id: 'mgmt_proposal', name: 'Management-Plan', tom: bankTom(), parameters: { tsaMonths: 36, targetTransferRatio: 0 } },
    { id: 'br_alternative', name: 'BR-Gegenentwurf', tom: counterTom(), parameters: { tsaMonths: 24, targetTransferRatio: 0.3 } },
  ]
}

/** Zwei Einheiten mit Angaben und ein Eintrag zu einer Stelle, die es nicht gibt (wird verworfen). */
export const UNIT_TAGS: UnitTags = {
  L01: { perimeter: 'hybrid', stage: 2 },
  K01: { perimeter: 'carveout', stage: 3 },
  X99: { perimeter: 'retained' },
}

/**
 * Rohdaten des Musterfalls für `assembleCockpitData`; `patch` ersetzt einzelne Angaben. Ohne `patch`: alles vorhanden
 * (Käufer-Niederlassung, zwei Szenarien, Perimeter, Stichtag).
 */
export function cockpitInput(role: CockpitRole = 'bank', patch: Partial<CockpitAssemblyInput> = {}): CockpitAssemblyInput {
  return {
    role,
    bank: bankEntity(),
    buyer: buyerEntity(),
    departures: DEPARTURES,
    parameters: { tsaMonths: 36, targetTransferRatio: 0 },
    scenarios: scenarioList(),
    unitTags: UNIT_TAGS,
    meta: { transferDate: TRANSFER_DATE },
    today: TODAY,
    ...patch,
  }
}

/** Dieselben Daten ohne alles, was der Abschnitt auswertet: Eine Vorlage damit bleibt wie ohne Cockpit. */
export function plainInput(role: CockpitRole = 'bank'): CockpitAssemblyInput {
  const plain = bankTom().map(({ tsaFte: _tsa, tsaDurationMonths: _months, operationalDemandFte: _demand, ...rest }) => rest)
  return cockpitInput(role, {
    bank: bankEntity(plain),
    buyer: null,
    departures: [],
    scenarios: [],
    unitTags: {},
    meta: {},
  })
}
