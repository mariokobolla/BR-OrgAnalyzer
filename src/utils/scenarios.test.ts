import { describe, expect, it } from 'vitest'
import type { OrgTree, RestructuringScenario, ScenarioParameters, TomCapability } from '../types.ts'
import { parseQuickInput } from './quickInput.ts'
import { reverseEngineerTom } from './tom.ts'
import { updateNode } from './treeEdit.ts'
import {
  DEFAULT_SCENARIO_PARAMETERS,
  SCENARIO_KPI_KEYS,
  activeScenario,
  compareScenarios,
  copyTom,
  nextScenarioId,
  scenarioAuthorLabel,
  scenarioDefaultName,
  scenarioDisplayName,
  scenarioInputs,
  scenarioMetricLabel,
  type ScenarioInput,
} from './scenarios.ts'

/** Ein Funktionsblock mit neutralen Angaben; die Planung ändert jeder Test über `change`. */
const block = (id: string, change: Partial<TomCapability> = {}): TomCapability => ({
  id,
  name: `Block ${id}`,
  department: '',
  location: 'FRA',
  targetGrade: null,
  istFte: 4,
  sollKeepFte: 4,
  sollTransferFte: 0,
  sollCutFte: 0,
  sollNewFte: 0,
  sourceNodeIds: [],
  rationale: '',
  ...change,
})

const input = (id: string, name: string, tom: TomCapability[], parameters: Partial<ScenarioParameters> = {}): ScenarioInput => ({
  id,
  name,
  tom,
  parameters: { ...DEFAULT_SCENARIO_PARAMETERS, ...parameters },
})

const stored = (id: string, tom: TomCapability[] = []): RestructuringScenario => ({
  id,
  name: id,
  description: '',
  author: 'management',
  tom,
  parameters: { ...DEFAULT_SCENARIO_PARAMETERS },
  createdAt: '2026-12-08',
})

// IST 18,0 = Verbleib 7,0 + TSA 5,0 + Übergang 5,0 + Abbau 1,0; Aufbau 1,0 kommt in der Bank SE hinzu.
const MANAGEMENT = [
  block('CAP01', { name: 'Zahlungsverkehr Inland', department: 'Zahlungsverkehr', istFte: 10, sollKeepFte: 4, tsaFte: 2, sollTransferFte: 3, sollCutFte: 1, sollNewFte: 1, operationalDemandFte: 6 }),
  block('CAP02', { name: 'IT-Betrieb', department: 'IT/Infrastruktur', istFte: 6, sollKeepFte: 1, tsaFte: 3, tsaDurationMonths: 12, sollTransferFte: 2, operationalDemandFte: 5 }),
  block('CAP03', { name: 'Steuerung', department: 'Steuerung', istFte: 2, sollKeepFte: 2 }),
]

// Gegenentwurf: mehr Übergang statt Abbau in CAP01, weniger TSA (länger) und mehr Abbau in CAP02, neue Funktion CAP04.
const WORKS_COUNCIL = [
  { ...MANAGEMENT[0], sollTransferFte: 4, sollCutFte: 0 },
  { ...MANAGEMENT[1], tsaFte: 1, tsaDurationMonths: 24, sollCutFte: 2 },
  MANAGEMENT[2],
  block('CAP04', { name: 'Neue Funktion', department: 'Betrieb', istFte: 0, sollKeepFte: 0, sollNewFte: 2 }),
]

describe('Kennungen, Namen und Zugriffe', () => {
  it('vergibt die Kennung nach Urheber und zählt bei Wiederholung hoch, auch in Lücken', () => {
    const ids = (...list: string[]) => list.map((id) => stored(id))
    expect(nextScenarioId([], 'management')).toBe('mgmt_proposal')
    expect(nextScenarioId([], 'works_council')).toBe('br_alternative')
    expect(nextScenarioId(ids('mgmt_proposal'), 'works_council')).toBe('br_alternative')
    expect(nextScenarioId(ids('mgmt_proposal'), 'management')).toBe('mgmt_proposal_2')
    expect(nextScenarioId(ids('br_alternative', 'br_alternative_2'), 'works_council')).toBe('br_alternative_3')
    expect(nextScenarioId(ids('br_alternative', 'br_alternative_3'), 'works_council')).toBe('br_alternative_2')
  })

  it('nennt Vorschlagsnamen und Urheber in der Sprache; ohne Angabe Deutsch', () => {
    expect([scenarioDefaultName('management'), scenarioDefaultName('works_council')]).toEqual(['Management-Plan', 'BR-Gegenentwurf'])
    expect([scenarioAuthorLabel('management'), scenarioAuthorLabel('works_council')]).toEqual(['Management', 'Betriebsrat'])
    expect(scenarioDefaultName('works_council', 'en')).toBe('Works council counter-proposal')
    expect(scenarioDefaultName('management', 'fr')).toBe('Plan de la direction')
    expect(scenarioAuthorLabel('works_council', 'fr')).toBe('Comité d’entreprise')
    expect(scenarioMetricLabel('tsaFteMonths', 'de')).toContain('FTE-Monate')
    expect(scenarioDisplayName({ id: 'br_alternative', name: ' Gegenentwurf ' })).toBe('Gegenentwurf')
    expect(scenarioDisplayName({ id: 'br_alternative', name: ' ' })).toBe('br_alternative')
  })

  it('liefert das aktive Szenario mit dem TOM des Boards und nichts ohne (gültiges) aktives Szenario', () => {
    const tom = [block('X')]
    const own = stored('mgmt_proposal', tom)
    const other = stored('br_alternative', [block('Y')])
    expect(activeScenario({ tom, scenarios: [other, own], activeScenarioId: 'mgmt_proposal' })).toBe(own)

    // Weicht das TOM des Szenarios ab, gilt das des Boards; das gespeicherte Szenario bleibt unberührt.
    const stale = activeScenario({ tom, scenarios: [other], activeScenarioId: 'br_alternative' })
    expect(stale?.tom).toBe(tom)
    expect(other.tom).toEqual([block('Y')])

    expect(activeScenario({ tom })).toBeUndefined()
    expect(activeScenario({ tom, scenarios: [own], activeScenarioId: 'unbekannt' })).toBeUndefined()
  })

  it('wandelt die Szenarien des Boards in Eingaben um: das aktive mit dem TOM des Boards, leer ohne Szenarien', () => {
    const tom = [block('X')]
    const first = stored('mgmt_proposal', [block('A')])
    const second = stored('br_alternative', [block('B')])
    const inputs = scenarioInputs({ tom, scenarios: [first, second], activeScenarioId: 'br_alternative' })
    expect(inputs.map((entry) => entry.id)).toEqual(['mgmt_proposal', 'br_alternative'])
    expect(inputs[0].tom).toBe(first.tom)
    expect(inputs[1].tom).toBe(tom)
    expect(inputs[1].parameters).toBe(second.parameters)
    expect(scenarioInputs({ tom })).toEqual([])
  })

  it('kopiert ein TOM tief: Änderungen an der Kopie lassen das Original unberührt', () => {
    const original = [block('CAP01', { sourceNodeIds: ['P001', 'P002'], tsaFte: 1 })]
    const copy = copyTom(original)
    expect(copy).toEqual(original)
    expect(copy[0]).not.toBe(original[0])
    expect(copy[0].sourceNodeIds).not.toBe(original[0].sourceNodeIds)
    copy[0].sollKeepFte = 99
    copy[0].sourceNodeIds.push('P003')
    expect(original[0].sollKeepFte).toBe(4)
    expect(original[0].sourceNodeIds).toEqual(['P001', 'P002'])
  })
})

describe('compareScenarios', () => {
  const management = input('mgmt_proposal', 'Management-Plan', MANAGEMENT)
  const worksCouncil = input('br_alternative', 'BR-Gegenentwurf', WORKS_COUNCIL)

  it('erkennt gleiche Szenarien an Funktionsblöcken, Kennzahlen und Parametern, nicht an Kennung und Name', () => {
    const copy = compareScenarios(management, input('copy', 'Kopie', structuredClone(MANAGEMENT)))
    expect(copy.identical).toBe(true)
    expect(copy.cells.every((cell) => cell.presence === 'both' && !cell.changed)).toBe(true)
    expect(copy.departments).toEqual([])
    expect(SCENARIO_KPI_KEYS.every((key) => copy.kpis[key].delta === 0)).toBe(true)
    expect(copy.summary).toEqual([
      'Die Szenarien „Management-Plan“ und „Kopie“ stimmen überein: Funktionsblöcke, Planungsparameter und Kennzahlen sind gleich.',
    ])
    expect(compareScenarios(management, management).identical).toBe(true)
    // Auch ein leerer Vergleich ist gleich.
    expect(compareScenarios(input('a', 'A', []), input('b', 'B', [])).identical).toBe(true)
  })

  it('vergleicht die Kennzahlen der Bank SE: Tag 1, nach dem TSA, Stranded Capacity, TSA-Umfang, Lücken und Übergangsquote', () => {
    const { kpis } = compareScenarios(management, worksCouncil)
    expect(kpis).toMatchObject({
      istFte: { a: 18, b: 18, delta: 0 },
      keepFte: { a: 7, b: 7, delta: 0 },
      tsaFte: { a: 5, b: 3, delta: -2 },
      transferFte: { a: 5, b: 6, delta: 1 },
      cutFte: { a: 1, b: 2, delta: 1 },
      newFte: { a: 1, b: 3, delta: 2 },
      day1Fte: { a: 13, b: 13, delta: 0 },
      afterTsaFte: { a: 8, b: 10, delta: 2 },
      strandedFte: { a: 5, b: 3, delta: -2 },
      // FTE × Monate: 2 × 36 + 3 × 12 = 108 gegenüber 2 × 36 + 1 × 24 = 96
      tsaFteMonths: { a: 108, b: 96, delta: -12 },
      // In CAP02 fehlt dem Gegenentwurf am Tag 1 eine FTE zum Mindestbedarf von 5,0 (Verbleib 1 + TSA 1 + Übergang 2).
      gapCount: { a: 0, b: 1, delta: 1 },
      gapFte: { a: 0, b: 1, delta: 1 },
      unbalancedCount: { a: 0, b: 0, delta: 0 },
      transferRatio: { a: 0.2778, b: 0.3333, delta: 0.0555 },
      targetTransferRatio: { a: 0, b: 0, delta: 0 },
      transferRatioDeviation: { a: 0.2778, b: 0.3333, delta: 0.0555 },
    })
  })

  it('stellt Funktionsblock für Funktionsblock gegenüber: Differenzen B − A, Laufzeit wirksam, Block nur in B markiert', () => {
    const { cells, identical } = compareScenarios(management, worksCouncil)
    expect(identical).toBe(false)
    expect(cells.map((cell) => [cell.id, cell.presence, cell.changed])).toEqual([
      ['CAP01', 'both', true],
      ['CAP02', 'both', true],
      ['CAP03', 'both', false],
      ['CAP04', 'onlyB', true],
    ])
    expect(cells[0].delta).toEqual({
      sollKeepFte: 0,
      tsaFte: 0,
      sollTransferFte: 1,
      sollCutFte: -1,
      sollNewFte: 0,
      operationalDemandFte: 0,
      // ohne eigene Laufzeit gilt in beiden Szenarien die Standard-Laufzeit von 36 Monaten
      tsaDurationMonths: 0,
    })
    expect(cells[1]).toMatchObject({
      a: { tsaFte: 3, tsaDurationMonths: 12 },
      b: { tsaFte: 1, tsaDurationMonths: 24 },
      delta: { tsaFte: -2, sollCutFte: 2, tsaDurationMonths: 12 },
    })
    expect(cells[3]).toMatchObject({
      name: 'Neue Funktion',
      a: null,
      delta: { sollKeepFte: 0, sollNewFte: 2, operationalDemandFte: null, tsaDurationMonths: null },
    })
  })

  it('kennzeichnet Funktionsblöcke, die es nur in A gibt, und ordnet erst A, dann die nur in B', () => {
    const only = compareScenarios(
      input('a', 'A', [block('X', { sollNewFte: 1 }), block('Y')]),
      input('b', 'B', [block('Z'), block('Y')]),
    )
    expect(only.cells.map((cell) => [cell.id, cell.presence])).toEqual([
      ['X', 'onlyA'],
      ['Y', 'both'],
      ['Z', 'onlyB'],
    ])
    // Fehlt der Block in B, zählt er dort mit 0 FTE: Aufbau −1.
    expect(only.cells[0]).toMatchObject({ b: null, changed: true, delta: { sollNewFte: -1 } })
    expect(only.kpis.istFte).toEqual({ a: 8, b: 8, delta: 0 })
  })

  it('fasst die betroffenen Abteilungen mit der Summe ihrer FTE-Differenzen zusammen', () => {
    expect(compareScenarios(management, worksCouncil).departments).toEqual([
      {
        department: 'Zahlungsverkehr',
        capabilityIds: ['CAP01'],
        delta: { sollKeepFte: 0, tsaFte: 0, sollTransferFte: 1, sollCutFte: -1, sollNewFte: 0 },
      },
      {
        department: 'IT/Infrastruktur',
        capabilityIds: ['CAP02'],
        delta: { sollKeepFte: 0, tsaFte: -2, sollTransferFte: 0, sollCutFte: 2, sollNewFte: 0 },
      },
      {
        department: 'Betrieb',
        capabilityIds: ['CAP04'],
        delta: { sollKeepFte: 0, tsaFte: 0, sollTransferFte: 0, sollCutFte: 0, sollNewFte: 2 },
      },
    ])

    // Mehrere Blöcke einer Abteilung ergeben einen Eintrag; Blöcke ohne Abteilung stehen unter ''.
    const shared = compareScenarios(
      input('a', 'A', [block('A1', { department: 'IT' }), block('A2', { department: ' IT ' }), block('A3'), block('A4', { department: 'IT' })]),
      input('b', 'B', [
        block('A1', { department: 'IT', sollKeepFte: 3, sollCutFte: 1 }),
        block('A2', { department: ' IT ', sollKeepFte: 3.1, sollCutFte: 0.9 }),
        block('A3', { sollKeepFte: 3, sollCutFte: 1 }),
        block('A4', { department: 'IT' }),
      ]),
    )
    expect(shared.departments.map((entry) => [entry.department, entry.capabilityIds, entry.delta.sollKeepFte, entry.delta.sollCutFte])).toEqual([
      ['IT', ['A1', 'A2'], -1.9, 1.9],
      ['', ['A3'], -1, 1],
    ])
  })

  it('rechnet die TSA-Laufzeit ohne eigene Angabe mit der Standard-Laufzeit des jeweiligen Szenarios', () => {
    const shorter = compareScenarios(management, input('b', 'B', MANAGEMENT, { tsaMonths: 24 }))
    expect(shorter.parameters).toEqual({ a: DEFAULT_SCENARIO_PARAMETERS, b: { tsaMonths: 24, targetTransferRatio: 0 }, changed: true })
    // Nur CAP01 hat keine eigene Laufzeit: 2 FTE × 36 → 2 FTE × 24; CAP02 behält die eigenen 12 Monate.
    expect(shorter.cells.map((cell) => cell.delta.tsaDurationMonths)).toEqual([-12, 0, null])
    expect(shorter.kpis.tsaFteMonths).toEqual({ a: 108, b: 84, delta: -24 })
    // Gleiche Funktionsblöcke, aber nicht gleiche Szenarien: Die Parameter unterscheiden sich.
    expect(shorter.identical).toBe(false)
    expect(shorter.cells.every((cell) => cell.changed === (cell.id === 'CAP01'))).toBe(true)
    expect(shorter.summary).toEqual([
      '„B“ weicht von „Management-Plan“ in 1 von 3 Funktionsblöcken ab.',
      'TSA-Umfang (FTE-Monate, Kostenindikator): 84,0 in „B“ gegenüber 108,0 in „Management-Plan“ (−24,0).',
      'Standard-Laufzeit des TSA (Monate): 24 in „B“ gegenüber 36 in „Management-Plan“ (−12).',
      'Betroffene Abteilungen: Zahlungsverkehr.',
    ])
  })

  it('unterscheidet einen nicht erfassten Mindestbedarf von 0: nicht vergleichbar, aber ein Unterschied', () => {
    const recorded = input('a', 'A', [block('X', { operationalDemandFte: 0 }), block('Y', { operationalDemandFte: 2 })])
    const open = input('b', 'B', [block('X'), block('Y', { operationalDemandFte: 3.5 })])
    const { cells } = compareScenarios(recorded, open)
    expect(cells[0]).toMatchObject({ changed: true, a: { operationalDemandFte: 0 }, b: { operationalDemandFte: null }, delta: { operationalDemandFte: null } })
    expect(cells[1]).toMatchObject({ changed: true, delta: { operationalDemandFte: 1.5 } })
  })

  it('rechnet in Hundertsteln: 0,1 + 0,2 ist 0,3, ohne Gleitkomma-Artefakt und ohne Scheinunterschied', () => {
    const a = input('a', 'A', [block('X', { istFte: 0.3, sollKeepFte: 0, sollTransferFte: 0.3 })])
    const b = input('b', 'B', [block('X', { istFte: 0.3, sollKeepFte: 0, sollTransferFte: 0.1 + 0.2 })])
    const comparison = compareScenarios(a, b)
    expect(comparison.identical).toBe(true)
    expect(comparison.cells[0].delta.sollTransferFte).toBe(0)
    expect(Object.is(comparison.cells[0].delta.sollTransferFte, -0)).toBe(false)
  })

  it('nennt mit der Zielquote die Abweichung der Übergangsquote; die Zielquote ist ein Parameter des Szenarios', () => {
    // Übergang 6 von IST 10: 60 %. A will 50 %, B 70 %.
    const a = input('a', 'A', [block('X', { istFte: 10, sollKeepFte: 4, sollTransferFte: 6 })], { targetTransferRatio: 0.5 })
    const b = input('b', 'B', [block('X', { istFte: 10, sollKeepFte: 4, sollTransferFte: 6 })], { targetTransferRatio: 0.7 })
    const comparison = compareScenarios(a, b)
    expect(comparison.kpis.transferRatio).toEqual({ a: 0.6, b: 0.6, delta: 0 })
    expect(comparison.kpis.targetTransferRatio).toEqual({ a: 0.5, b: 0.7, delta: 0.2 })
    expect(comparison.kpis.transferRatioDeviation).toEqual({ a: 0.1, b: -0.1, delta: -0.2 })
    expect(comparison.summary).toEqual(['Ziel-Übergangsquote: 70 % in „B“ gegenüber 50 % in „A“ (+20 Prozentpunkte).'])

    // Ändert sich die Quote selbst, steht die Zielquote dabei (nur, wenn sie gesetzt ist).
    const more = compareScenarios(a, input('c', 'C', [block('X', { istFte: 10, sollKeepFte: 3, sollTransferFte: 7 })], { targetTransferRatio: 0.5 }))
    expect(more.summary).toContain('Übergangsquote: 70 % (Ziel 50 %) in „C“ gegenüber 60 % (Ziel 50 %) in „A“ (+10 Prozentpunkte).')
    const free = compareScenarios(input('a', 'A', [block('X', { istFte: 10, sollKeepFte: 4, sollTransferFte: 6 })]), input('c', 'C', [block('X', { istFte: 10, sollKeepFte: 3, sollTransferFte: 7 })]))
    expect(free.summary).toContain('Übergangsquote: 70 % in „C“ gegenüber 60 % in „A“ (+10 Prozentpunkte).')
    // Ohne IST gibt es keine Quote.
    expect(compareScenarios(input('a', 'A', []), input('b', 'B', [])).kpis.transferRatio).toEqual({ a: 0, b: 0, delta: 0 })
  })

  it('fasst den Vergleich in Sätzen zusammen: nur Unterschiede, in der Sprache, deutsch ohne Angabe', () => {
    const { summary } = compareScenarios(management, worksCouncil)
    expect(summary).toEqual([
      '„BR-Gegenentwurf“ weicht von „Management-Plan“ in 3 von 4 Funktionsblöcken ab.',
      'Nur in „BR-Gegenentwurf“ vorhanden: „Neue Funktion“.',
      'Abbau: 2,0 FTE in „BR-Gegenentwurf“ gegenüber 1,0 FTE in „Management-Plan“ (+1,0 FTE).',
      'Übergang § 613a BGB: 6,0 FTE in „BR-Gegenentwurf“ gegenüber 5,0 FTE in „Management-Plan“ (+1,0 FTE).',
      'TSA-Kapazität: 3,0 FTE in „BR-Gegenentwurf“ gegenüber 5,0 FTE in „Management-Plan“ (−2,0 FTE).',
      'Aufbau: 3,0 FTE in „BR-Gegenentwurf“ gegenüber 1,0 FTE in „Management-Plan“ (+2,0 FTE).',
      'TSA-Umfang (FTE-Monate, Kostenindikator): 96,0 in „BR-Gegenentwurf“ gegenüber 108,0 in „Management-Plan“ (−12,0).',
      'Funktionen unter dem Mindestbedarf: 1 in „BR-Gegenentwurf“ gegenüber 0 in „Management-Plan“ (+1).',
      'Übergangsquote: 33 % in „BR-Gegenentwurf“ gegenüber 28 % in „Management-Plan“ (+5 Prozentpunkte).',
      'Betroffene Abteilungen: Zahlungsverkehr, IT/Infrastruktur, Betrieb.',
    ])

    const english = compareScenarios(management, worksCouncil, {}, 'en').summary
    expect(english[0]).toBe('“BR-Gegenentwurf” differs from “Management-Plan” in 3 of 4 functional blocks.')
    expect(english).toContain('Reduction: 2.0 FTE in “BR-Gegenentwurf” compared with 1.0 FTE in “Management-Plan” (+1.0 FTE).')
    expect(english).toContain('Transfer ratio: 33% in “BR-Gegenentwurf” compared with 28% in “Management-Plan” (+5 percentage points).')
    expect(english.at(-1)).toBe('Affected departments: Zahlungsverkehr, IT/Infrastruktur, Betrieb.')

    const french = compareScenarios(management, worksCouncil, {}, 'fr').summary
    expect(french[0]).toBe('«\u00A0BR-Gegenentwurf\u00A0» diffère de «\u00A0Management-Plan\u00A0» pour 3 blocs fonctionnels sur 4.')
    expect(french).toContain('Réduction\u00A0: 2,0 ETP dans «\u00A0BR-Gegenentwurf\u00A0» contre 1,0 ETP dans «\u00A0Management-Plan\u00A0» (+1,0 ETP).')
    expect(french).toContain('Taux de transfert\u00A0: 33\u00A0% dans «\u00A0BR-Gegenentwurf\u00A0» contre 28\u00A0% dans «\u00A0Management-Plan\u00A0» (+5 points de pourcentage).')
    for (const text of [...english, ...french]) expect(text).not.toMatch(/undefined|NaN|\[object|Funktionsblock\b/)
  })

  it('nennt höchstens fünf Namen und zählt den Rest; Blöcke ohne Namen erscheinen mit ihrer Kennung, ohne Abteilung mit Hinweis', () => {
    const many = Array.from({ length: 7 }, (_, index) => block(`N${index + 1}`, { name: index === 0 ? ' ' : `Neu ${index + 1}` }))
    const { summary } = compareScenarios(input('a', 'A', []), input('b', 'B', many))
    expect(summary[1]).toBe('Nur in „B“ vorhanden: „N1“, „Neu 2“, „Neu 3“, „Neu 4“, „Neu 5“ … (+2).')
    expect(summary.at(-1)).toBe('Betroffene Abteilungen: ohne Abteilung.')
    expect(compareScenarios(input('a', 'A', []), input('b', 'B', many), {}, 'fr').summary.at(-1)).toBe('Départements concernés\u00A0: sans département.')
    // Ohne Namen der Szenarien gilt ihre Kennung.
    expect(compareScenarios(input('mgmt_proposal', ' ', []), input('b', 'B', many)).summary[0]).toContain('„B“ weicht von „mgmt_proposal“')
  })

  describe('Köpfe mit dem IST', () => {
    const parsed = parseQuickInput(`
P001; Anna; Bereichsleitung; FRA; 14; Zahlungsverkehr
  P002; Bernd; Teamleiter; FRA; 12
    P003; Carla; Sachbearbeiterin SEPA; FRA; 9
    P004; David; Sachbearbeiter SEPA; FRA; 9
    P005; Eva; Sachbearbeiterin SEPA; FRA; 9
    P006; Finn; Sachbearbeiter SEPA; FRA; 9
`)
    const ist: OrgTree = parsed.tree
    const baseline = reverseEngineerTom(ist)
    const sepa = baseline.find((capability) => capability.name === 'SEPA')!
    const plan = (change: Partial<TomCapability>) => baseline.map((capability) => (capability === sepa ? { ...capability, ...change } : capability))

    it('hat eine Grundlage: Das IST ist fehlerfrei, und der Block „SEPA“ umfasst vier Stellen', () => {
      expect(parsed.issues).toEqual([])
      expect(sepa).toMatchObject({ istFte: 4, sollKeepFte: 4, sourceNodeIds: ['P003', 'P004', 'P005', 'P006'] })
    })

    it('schätzt die Köpfe im Abbau und im Übergang je Szenario und lässt sie ohne IST weg', () => {
      const asIs = input('a', 'A', baseline)
      const cut = compareScenarios(asIs, input('b', 'B', plan({ sollKeepFte: 2, sollCutFte: 2 })), { ist })
      expect(cut.heads).toEqual({
        istHeads: { a: 6, b: 6, delta: 0 },
        cutHeads: { a: 0, b: 2, delta: 2 },
        transferHeads: { a: 0, b: 0, delta: 0 },
        exceedsFte: { a: false, b: false },
      })
      expect(cut.summary).toContain('Köpfe im Abbau (Schätzung): 2 in „B“ gegenüber 0 in „A“ (+2).')

      const transfer = compareScenarios(asIs, input('c', 'C', plan({ sollKeepFte: 3, sollTransferFte: 1 })), { ist })
      expect(transfer.heads?.transferHeads).toEqual({ a: 0, b: 1, delta: 1 })

      // Ohne IST (auch ohne Kontext) gibt es keine Köpfe und keinen Satz dazu.
      for (const context of [undefined, {}]) {
        const without = compareScenarios(asIs, input('b', 'B', plan({ sollKeepFte: 2, sollCutFte: 2 })), context)
        expect(without).not.toHaveProperty('heads')
        expect(without.summary.some((text) => text.includes('Köpfe'))).toBe(false)
      }
    })

    it('meldet Teilzeit: Von Abbau sind mehr Köpfe als FTE betroffen', () => {
      const shared = updateNode(ist, 'P006', {
        occupants: [
          { name: 'Finn', fte: 0.6, isInternal: true },
          { name: 'Jonas', fte: 0.4, isInternal: true },
        ],
      })
      const comparison = compareScenarios(input('a', 'A', baseline), input('b', 'B', plan({ sollKeepFte: 2, sollCutFte: 2 })), { ist: shared })
      expect(comparison.heads).toMatchObject({
        istHeads: { a: 7, b: 7 },
        cutHeads: { a: 0, b: 3, delta: 3 },
        exceedsFte: { a: false, b: true },
      })
    })
  })

  it('vergleicht auch sehr viele Funktionsblöcke vollständig', () => {
    const blocks = (cut: number) =>
      Array.from({ length: 2000 }, (_, index) =>
        block(`CAP${index}`, { department: `D${index % 40}`, istFte: 3, sollKeepFte: 3 - (index % 7 === 0 ? cut : 0), sollCutFte: index % 7 === 0 ? cut : 0 }),
      )
    const comparison = compareScenarios(input('a', 'A', blocks(0)), input('b', 'B', blocks(1)))
    const changed = Array.from({ length: 2000 }, (_, index) => index).filter((index) => index % 7 === 0)
    expect(comparison.cells).toHaveLength(2000)
    expect(comparison.cells.filter((cell) => cell.changed)).toHaveLength(changed.length)
    expect(comparison.kpis.cutFte).toEqual({ a: 0, b: changed.length, delta: changed.length })
    expect(new Set(comparison.departments.map((entry) => entry.department))).toEqual(new Set(changed.map((index) => `D${index % 40}`)))
    expect(comparison.departments.reduce((sum, entry) => sum + entry.delta.sollCutFte, 0)).toBe(changed.length)
  })
})
