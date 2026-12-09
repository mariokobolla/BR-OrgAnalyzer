import { describe, expect, it } from 'vitest'
import {
  SAMPLE_CHOICES,
  SAMPLE_HYBRID_BANK,
  SAMPLE_PART_TIME_BANK,
  SAMPLE_QUICK_INPUT,
  SAMPLE_TSA_BANK,
  sampleMeta,
  type SampleScenario,
} from './sampleData.ts'
import type { EmployeeNode } from './types.ts'
import { analyzeDiff } from './utils/betrvg.ts'
import { createBoard } from './utils/board.ts'
import { DEFAULT_CARVE_OUT_OPTIONS } from './utils/carveOut.ts'
import { getNodeOccupants, positionCapacityOf } from './utils/occupancy.ts'
import { splitPool } from './utils/pool.ts'
import { buyerMeta, deriveBuyer, entityState, evaluateCockpit } from './utils/projectState.ts'
import { parseQuickInput } from './utils/quickInput.ts'
import { calculateFunctionBalance } from './utils/reconciliation.ts'
import { capabilityDifference, capabilityHeads, staleCapabilityIds, summarizeTom } from './utils/tom.ts'
import { effectiveDepartments, flattenTree } from './utils/tree.ts'

const SCENARIOS: readonly (readonly [string, SampleScenario])[] = [
  ['hybridBank', SAMPLE_HYBRID_BANK],
  ['partTimeBank', SAMPLE_PART_TIME_BANK],
  ['tsaBank', SAMPLE_TSA_BANK],
]

const TODAY = '2026-12-09'
/** Echte Firmen-, Personen- und Systembezeichnungen dürfen nirgends vorkommen; sie sind hier zusammengesetzt, damit sie selbst nicht im Repository stehen. */
const FORBIDDEN = new RegExp(['od' + 'do', 'b' + 'hf', 'phi' + 'lia', 'v02c0' + '2020', 'b43' + '646'].join('|'), 'i')

const heads = (nodes: readonly EmployeeNode[]) => nodes.reduce((sum, node) => sum + getNodeOccupants(node).length, 0)

describe('Beispiele: alle Musterfälle bauen sich ohne Fehler auf', () => {
  it('liest das Beispiel der Schnelleingabe ohne Beanstandung', () => {
    const { tree, issues } = parseQuickInput(SAMPLE_QUICK_INPUT)

    expect(issues).toEqual([])
    expect(flattenTree(tree)).toHaveLength(11)
  })

  it('bietet vier Beispiele in der Auswahl, die neuen am Ende, mit den deutschen Bezeichnungen der Musterfälle', () => {
    expect(SAMPLE_CHOICES.map((choice) => choice.id)).toEqual(['pwm', 'hybridBank', 'partTimeBank', 'tsaBank'])
    const tsa = SAMPLE_CHOICES[3]
    expect(tsa.label).toBe('Musterfall: Teilbetriebsübergang & 36M-TSA')
    expect(tsa.label).toBe(SAMPLE_TSA_BANK.label)
    expect(tsa.description.startsWith(SAMPLE_TSA_BANK.description)).toBe(true)
    expect(tsa.description).toContain('Wird sofort geladen')
  })

  describe.each(SCENARIOS)('%s', (_name, sample) => {
    const nodes = flattenTree(sample.ist)

    it('hat eine Organisation und ein TOM, dessen Blöcke das IST-Volumen vollständig und je Stelle genau einmal abdecken', () => {
      expect(nodes.length).toBeGreaterThanOrEqual(10)
      const internal = nodes.filter((node) => node.isInternal)
      const claimed = sample.tom.flatMap((capability) => capability.sourceNodeIds)

      expect(new Set(claimed).size).toBe(claimed.length)
      expect([...claimed].sort()).toEqual(internal.map((node) => node.id).sort())
      for (const capability of sample.tom) {
        const positions = capability.sourceNodeIds.map((id) => nodes.find((node) => node.id === id)!)
        expect(capability.istFte).toBe(Math.round(positions.reduce((sum, node) => sum + positionCapacityOf(node), 0) * 100) / 100)
      }
      expect(staleCapabilityIds(sample.ist, sample.tom)).toEqual([])
    })

    it('plant jeden Funktionsblock auf: IST = Verbleib + TSA + Übergang + Abbau', () => {
      expect(sample.tom.map(capabilityDifference)).toEqual(sample.tom.map(() => 0))
      expect(summarizeTom(sample.tom).unbalancedIds).toEqual([])
    })

    it('enthält nur erfundene Angaben und eindeutige Kennungen, Namen und Personalnummern', () => {
      expect(JSON.stringify(sample)).not.toMatch(FORBIDDEN)
      const occupants = nodes.flatMap((node) => getNodeOccupants(node))
      const numbers = occupants.map((person) => person.personnelNumber).filter(Boolean)

      expect(new Set(nodes.map((node) => node.id)).size).toBe(nodes.length)
      expect(new Set(numbers).size).toBe(numbers.length)
      expect(new Set(occupants.map((person) => person.name)).size).toBe(occupants.length)
    })
  })
})

describe('Die beiden bisherigen Musterfälle bleiben unverändert', () => {
  it('bringen weder SOLL noch Pool, Triage, Szenarien, Ausscheiden noch Stichtag mit: Das SOLL startet als Kopie des IST', () => {
    for (const sample of [SAMPLE_HYBRID_BANK, SAMPLE_PART_TIME_BANK]) {
      expect(Object.keys(sample).sort()).toEqual(['description', 'ist', 'label', 'meta', 'tom'])
      expect(sampleMeta(sample, TODAY)).toBe(sample.meta)
    }
    expect(flattenTree(SAMPLE_HYBRID_BANK.ist)).toHaveLength(10)
    expect(SAMPLE_HYBRID_BANK.tom).toHaveLength(4)
    expect(heads(flattenTree(SAMPLE_PART_TIME_BANK.ist))).toBe(12)
  })
})

describe('Musterfall „Teilbetriebsübergang & 36M-TSA“', () => {
  const sample = SAMPLE_TSA_BANK
  const ist = flattenTree(sample.ist)
  const soll = flattenTree(sample.soll!)
  const pool = sample.sollPool!
  const { retention, transfer } = splitPool(pool)

  it('hat 34 Stellen und 36 Personen, davon zwei Stellen im Job-Sharing, und ein TOM aus 16 Funktionsblöcken', () => {
    expect(ist).toHaveLength(34)
    expect(heads(ist)).toBe(36)
    expect(ist.filter((node) => getNodeOccupants(node).length > 1).map((node) => node.id)).toEqual(['ZV04', 'ZV06'])
    // Zwei Köpfe teilen sich je eine Stelle von 1,0 FTE (60 % + 40 %, 80 % + 20 %).
    expect(getNodeOccupants(ist.find((node) => node.id === 'ZV04')!).map((person) => person.fte)).toEqual([0.6, 0.4])
    expect(getNodeOccupants(ist.find((node) => node.id === 'ZV06')!).map((person) => person.fte)).toEqual([0.8, 0.2])
    expect(sample.tom).toHaveLength(16)
    expect(summarizeTom(sample.tom).istFte).toBe(34)
    expect(sample.ist.map((node) => node.id)).toEqual(['OP01'])
    expect(new Set([...effectiveDepartments(sample.ist).values()])).toEqual(
      new Set(['Operations', 'Zahlungsverkehr', 'IT & Infrastruktur', 'Kreditgeschäft', 'Recht & Compliance']),
    )
    expect(ist.every((node) => /^b3\d{4}$/.test(node.personnelNumber ?? '') || getNodeOccupants(node).length > 1)).toBe(true)
  })

  it('plant ein TSA im IT-Betrieb (4,0 FTE: 1,0 Verbleib, 2,0 TSA über 36 Monate, 1,0 Übergang) und im Service-Desk über 24 Monate', () => {
    const block = (name: string) => sample.tom.find((capability) => capability.name === name)!

    expect(block('IT-Betrieb')).toMatchObject({
      istFte: 4,
      sollKeepFte: 1,
      tsaFte: 2,
      tsaDurationMonths: 36,
      sollTransferFte: 1,
      sollCutFte: 0,
      operationalDemandFte: 3,
    })
    expect(block('IT-Service-Desk')).toMatchObject({ istFte: 3, sollKeepFte: 1, tsaFte: 2, tsaDurationMonths: 24 })
    expect(sample.tom.filter((capability) => capability.tsaFte !== undefined).map((capability) => capability.name)).toEqual([
      'IT-Betrieb',
      'IT-Service-Desk',
    ])
    const summary = summarizeTom(sample.tom)
    expect(summary).toMatchObject({ istFte: 34, keepFte: 22, tsaFte: 4, transferFte: 7, cutFte: 1, newFte: 0, sollFte: 26 })
    // Das Kreditgeschäft geht ganz über (6,0 FTE), dazu eine Stelle im IT-Betrieb.
    expect(sample.tom.filter((capability) => capability.sollTransferFte > 0).map((capability) => capability.name)).toEqual([
      'IT-Betrieb',
      'Steuerung & Führung Kreditgeschäft',
      'Kreditabwicklung',
      'Kreditanalyse',
    ])
  })

  it('hat genau eine Lücke zum Mindestbedarf am Tag 1 (Compliance) und eine, die erst nach dem Ende des TSA entsteht (IT-Betrieb)', () => {
    const balance = calculateFunctionBalance(sample.tom)

    expect(balance.recordedCount).toBe(7)
    expect(balance.gaps.map(({ row }) => [row.name, row.gapDay1Fte])).toEqual([['Compliance', 1]])
    expect(balance.gapsAfterTsa.map(({ row }) => [row.name, row.gapAfterTsaFte, row.gapDay1Fte])).toEqual([['IT-Betrieb', 1, -1]])
  })

  it('bringt ein aus dem TOM abgeleitetes SOLL mit: 8 Stellen entfallen, sieben Personen im Pool (6 × Pool 2, 1 × Pool 1 mit Widerspruch)', () => {
    expect(soll).toHaveLength(26)
    expect(ist.filter((node) => !soll.some((entry) => entry.id === node.id)).map((node) => node.id)).toEqual([
      'ZV07',
      'IT06',
      'KG01',
      'KG02',
      'KG03',
      'KG04',
      'KG05',
      'KG06',
    ])
    expect(pool).toHaveLength(7)
    expect(transfer.map((entry) => entry.person.name).sort()).toEqual(
      ['Gerd Ahlers', 'Heike Bader', 'Ingo Claus', 'Kurt Engel', 'Laura Fuchs', 'Silke Reuter'].sort(),
    )
    expect(retention.map((entry) => [entry.person.name, entry.person.objected613a])).toEqual([['Jana Decker', true]])
    expect(pool.every((person) => person.isInternal)).toBe(true)
    // Die Person mit der wegfallenden Stelle im Ruhestand liegt nicht im Pool.
    expect(pool.some((person) => person.name === 'Uwe Jansen')).toBe(false)
  })

  it('hält Stand der Unterrichtung und Zielstellen in Pool 2 fest: ein Tausch der Stellen gibt später einen Hinweis zum Besitzstand', () => {
    const byName = (name: string) => pool.find((person) => person.name === name)!

    expect(byName('Gerd Ahlers').transferConsent).toBe('consented')
    expect(byName('Heike Bader').transferConsent).toBe('consented')
    expect(byName('Ingo Claus').transferConsent).toBe('no_objection')
    expect(byName('Silke Reuter').transferConsent).toBeUndefined()
    expect(byName('Kurt Engel').suggestedTargetId).toBe('KG03')
    expect(byName('Ingo Claus').suggestedTargetId).toBe('KG05')
    expect(byName('Jana Decker')).not.toHaveProperty('suggestedTargetId')
  })

  it('erfasst ein Ausscheiden (Rente) einer Person, deren Stelle im SOLL entfällt', () => {
    expect(sample.departures).toEqual([
      {
        oldNodeId: 'ZV07',
        name: 'Uwe Jansen',
        personnelNumber: 'b30010',
        reason: 'retirement',
        note: 'Altersrente zum Stichtag; die Stelle entfällt ohne Kündigung.',
      },
    ])
    expect(getNodeOccupants(ist.find((node) => node.id === 'ZV07')!)[0].name).toBe('Uwe Jansen')
  })

  it('triagiert einige Einheiten, aber nicht alle: Kreditgeschäft (Käufer, Reifegrad 2), Recht (Bank SE, 3), Zahlungsverkehr und IT hybrid', () => {
    const tags = sample.unitTags!
    const units = ist.filter((node) => node.children.length > 0).map((node) => node.id)

    expect(tags.KG01).toEqual({ perimeter: 'carveout', stage: 2 })
    expect(tags.RC01).toEqual({ perimeter: 'retained', stage: 3 })
    expect(tags.ZV01?.perimeter).toBe('hybrid')
    expect(tags.IT01?.perimeter).toBe('hybrid')
    // Nur Einheiten tragen Angaben, und nicht jede Einheit ist triagiert.
    expect(Object.keys(tags).every((id) => units.includes(id))).toBe(true)
    expect(units.filter((id) => tags[id] === undefined)).toEqual(['OP01', 'ZV02', 'IT02', 'KG02'])
  })

  it('bringt das Szenario „Management-Plan“ als aktives mit: 24 Monate TSA, Zielquote 20 %, TOM wie das des Musterfalls', () => {
    expect(sample.scenarios).toHaveLength(1)
    const [scenario] = sample.scenarios!
    expect(scenario).toMatchObject({
      id: 'mgmt_proposal',
      name: 'Management-Plan',
      author: 'management',
      parameters: { tsaMonths: 24, targetTransferRatio: 0.2 },
      createdAt: '2026-12-01',
    })
    expect(scenario.tom).toBe(sample.tom)
    expect(sample.activeScenarioId).toBe('mgmt_proposal')

    const board = createBoard(sample.ist, sample.soll, sample.sollPool, sample.tom, undefined, {
      scenarios: sample.scenarios,
      activeScenarioId: sample.activeScenarioId,
      unitTags: sample.unitTags,
      departures: sample.departures,
    })
    expect(board.scenarios).toEqual(sample.scenarios)
    expect(board.activeScenarioId).toBe('mgmt_proposal')
  })

  it('legt den Stichtag beim Laden 30 Tage hinter den heutigen Tag, auch über Monats- und Jahresgrenzen', () => {
    expect(sample.transferDays).toBe(30)
    expect(sampleMeta(sample, '2026-12-09').transferDate).toBe('2027-01-08')
    expect(sampleMeta(sample, '2026-12-31').transferDate).toBe('2027-01-30')
    expect(sampleMeta(sample, '2027-02-01').transferDate).toBe('2027-03-03')
    expect(sampleMeta(sample, '2028-02-01').transferDate).toBe('2028-03-02')
    expect(sampleMeta(sample, TODAY)).toMatchObject({ title: sample.meta.title, division: 'Operations' })
    expect(sample.meta).not.toHaveProperty('transferDate')
  })

  it('weist ohne Käufer-Niederlassung die Personenbilanz aus: 28 verbleiben, 6 in Pool 2, 1 widersprochen, 1 ausgeschieden, keiner verloren', () => {
    const board = createBoard(sample.ist, sample.soll, sample.sollPool, sample.tom, undefined, {
      scenarios: sample.scenarios,
      activeScenarioId: sample.activeScenarioId,
      unitTags: sample.unitTags,
      departures: sample.departures,
    })

    const { reconciliation } = evaluateCockpit({ bank: board, buyer: null }, sampleMeta(sample, TODAY), TODAY)!

    expect(reconciliation.persons.istHeads).toBe(36)
    expect(reconciliation.persons.counts).toEqual({
      retained: 28,
      transferred: 0,
      pool1: 1,
      pool2: 6,
      departed: 1,
      conflict: 0,
      lost: 0,
    })
    expect(reconciliation.persons.balanced).toBe(true)
    expect(reconciliation.persons.objections).toBe(1)
    expect(reconciliation.capacity.balanced).toBe(true)
    expect(reconciliation.capacity.bank).toMatchObject({ keepFte: 22, tsaFte: 4, day1Fte: 26, afterTsaFte: 22 })
    expect(reconciliation.capacity.stranded).toEqual({
      fte: 4,
      byEndMonth: [
        { month: 24, fte: 2 },
        { month: 36, fte: 2 },
      ],
    })
  })

  describe('nach „Käufer-Niederlassung anlegen“ (Voreinstellung des Übergangs-Exports)', () => {
    const meta = sampleMeta(sample, TODAY)
    const bank = createBoard(sample.ist, sample.soll, sample.sollPool, sample.tom, undefined, {
      scenarios: sample.scenarios,
      activeScenarioId: sample.activeScenarioId,
      unitTags: sample.unitTags,
      departures: sample.departures,
    })
    const derived = deriveBuyer(entityState(bank, meta), DEFAULT_CARVE_OUT_OPTIONS)
    const result = evaluateCockpit({ bank, buyer: derived.board }, meta, TODAY)!

    it('übernimmt sieben Stellen mit sechs Besetzungsvorschlägen; der Widerspruch bleibt bei der Bank SE und wird gemeldet', () => {
      expect(derived.counts).toEqual({ positions: 7, vacancies: 7, proposals: 6, poolPersons: 0, capabilities: 4 })
      expect(derived.notes).toHaveLength(1)
      expect(derived.meta).toEqual(buyerMeta(meta))
      expect(flattenTree(derived.board.soll).map((node) => node.id).sort()).toEqual(['IT06', 'KG01', 'KG02', 'KG03', 'KG04', 'KG05', 'KG06'])
    })

    it('lässt die Personenbilanz ausgeglichen: alle Köpfe sind zugeordnet, die sechs Übergänge stehen als Vorschlag beim Käufer', () => {
      const { persons } = result.reconciliation

      expect(persons.balanced).toBe(true)
      expect(persons.counts).toMatchObject({ lost: 0, conflict: 0, pool2: 6, pool1: 1, departed: 1, retained: 28 })
      expect(persons.unrecordedPool2).toBe(0)
      expect(persons.links.filter((link) => link.disposition === 'pool2').every((link) => link.suggestedBuyerNodeId !== undefined)).toBe(true)
    })

    it('macht Ausschreibung (§ 93), Besitzstand und Fristenwächter greifbar: ein Pflichtfall, eine Warnung, Ampel grün', () => {
      expect(result.buyer?.posting.mandatory.map((entry) => entry.nodeId)).toEqual(['KG04'])
      expect(result.buyer?.posting.covered).toHaveLength(6)
      expect(result.buyer?.buildUp).toMatchObject({ totalPositions: 7, day1: { positions: 6 }, day100: { positions: 1 } })
      expect(result.buyer?.entitlements.filter((finding) => finding.severity === 'warning').map((finding) => finding.person)).toEqual(['Kurt Engel'])
      expect(result.mandate).toMatchObject({ transferDate: '2027-01-08', urgency: 'green' })
      expect(result.scenarioName).toBe('Management-Plan')
    })

    it('zeigt die Hinweise der Bilanzen: Stranded Capacity (24 und 36 Monate), Lücke am Tag 1 und Lücke nach dem TSA-Ende', () => {
      const { warnings, functions, tsa } = result.reconciliation

      expect(warnings.some((text) => text.includes('Stranded Capacity') && text.includes('24 Monaten'))).toBe(true)
      expect(warnings.some((text) => text.includes('Stranded Capacity') && text.includes('36 Monaten'))).toBe(true)
      expect(functions.gaps).toHaveLength(1)
      expect(functions.gapsAfterTsa).toHaveLength(1)
      expect(tsa).toMatchObject({ totalFte: 4, status: 'planned' })
      expect(tsa.rows.map((row) => row.months)).toEqual([36, 24])
    })

    it('hat im Bestand keine Verstöße gegen den Plan: Köpfe des IST bleiben bei der Auswertung des Unterschieds nachvollziehbar', () => {
      const diff = analyzeDiff(sample.ist, sample.soll!, sample.sollPool!)

      expect(diff.summary).toMatchObject({ positionsOld: 34, positionsNew: 26 })
      expect([...capabilityHeads(sample.ist, sample.tom).values()].reduce((sum, entry) => sum + entry.istHeads, 0)).toBe(36)
    })
  })
})
