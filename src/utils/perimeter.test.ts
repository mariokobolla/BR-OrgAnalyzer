import { describe, expect, it } from 'vitest'
import type { EmployeeNode, OrgTree, TomCapability, UnitTags } from '../types.ts'
import {
  PERIMETER_STATUSES,
  STAGE_GATES,
  effectiveTag,
  effectiveTags,
  isUnitRoot,
  perimeterLabel,
  pruneUnitTags,
  seedTomFromPerimeter,
  setUnitTags,
  stageLabel,
  summarizePerimeter,
  untriagedLabel,
} from './perimeter.ts'
import { flattenTree } from './tree.ts'
import { buildTree, type NodeRecord } from './treeEdit.ts'

const record = (id: string, managerId: string | null, name: string, patch: Partial<NodeRecord> = {}): NodeRecord => ({
  id,
  name,
  title: 'Sachbearbeitung',
  grade: 9,
  location: 'FRA',
  department: '',
  isInternal: true,
  managerId,
  ...patch,
})

function organisation(records: NodeRecord[]): OrgTree {
  const { tree, issues } = buildTree(records)
  expect(issues).toEqual([])
  return tree
}

/**
 * Musterfall: Bereichsleitung P001 mit den Abteilungen P010 (darunter die Gruppe P020) und P030; P100 steht allein auf der
 * obersten Ebene. P012 arbeitet 60 %, P022 50 %, P032 ist vakant, P015 ist extern.
 */
const ORG = organisation([
  record('P001', null, 'Person 1', { title: 'Bereichsleitung', department: 'Betrieb' }),
  record('P010', 'P001', 'Person 2', { title: 'Abteilungsleitung', department: 'Zahlungsverkehr' }),
  record('P011', 'P010', 'Person 3'),
  record('P012', 'P010', 'Person 4', { fte: 0.6 }),
  record('P015', 'P010', 'Extern 1', { isInternal: false }),
  record('P020', 'P010', 'Person 5', { title: 'Gruppenleitung' }),
  record('P021', 'P020', 'Person 6'),
  record('P022', 'P020', 'Person 7', { fte: 0.5 }),
  record('P030', 'P001', 'Person 8', { title: 'Abteilungsleitung', department: 'Controlling' }),
  record('P031', 'P030', 'Person 9', { title: 'Referent' }),
  record('P032', 'P030', '', { title: 'Referent' }),
  record('P100', null, 'Person 10', { title: 'Assistenz' }),
])

/** Wurzel Bank SE (Verbleib, Reifegrad 2), darunter P010 übergehend, die Gruppe P020 mit Reifegrad 3. */
const TAGS: UnitTags = {
  P001: { perimeter: 'retained', stage: 2 },
  P010: { perimeter: 'carveout' },
  P020: { stage: 3 },
}

describe('Bezeichnungen', () => {
  it('nennt Triage und Reifegrad deutsch im Wortlaut der Beschlussvorlage', () => {
    expect(PERIMETER_STATUSES.map((status) => perimeterLabel(status))).toEqual([
      'Bank SE (Retained / Out-of-Scope)',
      'Käufer § 613a (Carve-Out)',
      'Hybride Einheit (Split / Reorg & TSA)',
    ])
    expect(STAGE_GATES.map((stage) => stageLabel(stage))).toEqual([
      '1. Baseline erfasst',
      '2. In Bearbeitung / TOM-Entwurf',
      '3. BR-Ausschuss geprüft',
      '4. Beschluss gefasst / Frozen',
    ])
    expect(untriagedLabel()).toBe('Nicht triagiert')
  })

  it('folgt der Sprache des Aufrufs', () => {
    expect(perimeterLabel('carveout', 'en')).toBe('Buyer § 613a (carve-out)')
    expect(stageLabel(3, 'fr')).toBe('3. Examiné par la commission du comité d’entreprise')
    expect(untriagedLabel('en')).toBe('Not triaged')
    for (const locale of ['en', 'fr'] as const) {
      for (const status of PERIMETER_STATUSES) expect(perimeterLabel(status, locale)).not.toBe(perimeterLabel(status))
    }
  })
})

describe('isUnitRoot', () => {
  it('ist eine Stelle mit Unterstellten die Führungsstelle einer Einheit', () => {
    const byId = new Map(flattenTree(ORG).map((node) => [node.id, node]))
    expect(isUnitRoot(byId.get('P010')!)).toBe(true)
    expect(isUnitRoot(byId.get('P011')!)).toBe(false)
    expect(isUnitRoot(byId.get('P100')!)).toBe(false)
  })
})

describe('effectiveTag: Vererbung', () => {
  it('nimmt die eigene Angabe, sonst die des nächsthöheren Vorfahren, getrennt für Triage und Reifegrad', () => {
    expect(effectiveTag(TAGS, ['P001'])).toStrictEqual({ perimeter: 'retained', stage: 2 })
    expect(effectiveTag(TAGS, ['P001', 'P010'])).toStrictEqual({ perimeter: 'carveout', stage: 2, stageFrom: 'P001' })
    expect(effectiveTag(TAGS, ['P001', 'P010', 'P020'])).toStrictEqual({
      perimeter: 'carveout',
      perimeterFrom: 'P010',
      stage: 3,
    })
    expect(effectiveTag(TAGS, ['P001', 'P010', 'P020', 'P021'])).toStrictEqual({
      perimeter: 'carveout',
      perimeterFrom: 'P010',
      stage: 3,
      stageFrom: 'P020',
    })
    expect(effectiveTag(TAGS, ['P001', 'P030', 'P031'])).toStrictEqual({
      perimeter: 'retained',
      perimeterFrom: 'P001',
      stage: 2,
      stageFrom: 'P001',
    })
  })

  it('ist ohne Angabe nicht triagiert und im Reifegrad 1', () => {
    expect(effectiveTag(TAGS, ['P100'])).toStrictEqual({ stage: 1 })
    expect(effectiveTag({}, ['P001', 'P010'])).toStrictEqual({ stage: 1 })
    expect(effectiveTag(TAGS, [])).toStrictEqual({ stage: 1 })
  })

  it('erbt auch den Reifegrad 1 und lässt ihn überschreiben, ohne ihn mit dem Standard zu verwechseln', () => {
    const tags: UnitTags = { A: { stage: 1 }, B: { stage: 3 }, D: { stage: 1 } }
    expect(effectiveTag(tags, ['A', 'C'])).toStrictEqual({ stage: 1, stageFrom: 'A' })
    expect(effectiveTag(tags, ['B', 'D'])).toStrictEqual({ stage: 1 })
    expect(effectiveTag(tags, ['B', 'D', 'E'])).toStrictEqual({ stage: 1, stageFrom: 'D' })
  })

  it('ignoriert leere und ungültige Einträge sowie Schlüssel der Prototypkette', () => {
    const tags = { A: { perimeter: 'carveout' }, B: {}, C: { perimeter: 'unbekannt', stage: 9 } } as unknown as UnitTags
    expect(effectiveTag(tags, ['A', 'B', 'C'])).toStrictEqual({ perimeter: 'carveout', perimeterFrom: 'A', stage: 1 })
    expect(effectiveTag({}, ['constructor', 'toString', '__proto__'])).toStrictEqual({ stage: 1 })
  })

  it('liefert für den ganzen Baum dasselbe wie der Pfad je Stelle', () => {
    const tags: UnitTags = { ...TAGS, P030: { perimeter: 'hybrid' }, P031: { stage: 4 } }
    const all = effectiveTags(ORG, tags)
    const visit = (node: EmployeeNode, path: string[]) => {
      const next = [...path, node.id]
      expect(all.get(node.id), node.id).toStrictEqual(effectiveTag(tags, next))
      for (const child of node.children) visit(child, next)
    }
    for (const root of ORG) visit(root, [])
    expect(all.size).toBe(12)
  })
})

describe('setUnitTags', () => {
  it('setzt Triage und Reifegrad für mehrere Einheiten und lässt die Eingabe unverändert', () => {
    const before: UnitTags = { P010: { perimeter: 'carveout' } }
    const next = setUnitTags(before, ['P010', 'P030'], { perimeter: 'retained', stage: 2 })
    expect(next).toEqual({ P010: { perimeter: 'retained', stage: 2 }, P030: { perimeter: 'retained', stage: 2 } })
    expect(before).toEqual({ P010: { perimeter: 'carveout' } })
  })

  it('gibt ohne Änderung dieselbe Abbildung zurück', () => {
    const before: UnitTags = { P010: { perimeter: 'carveout', stage: 2 } }
    expect(setUnitTags(before, ['P010'], { perimeter: 'carveout' })).toBe(before)
    expect(setUnitTags(before, ['P010'], { perimeter: 'carveout', stage: 2 })).toBe(before)
    expect(setUnitTags(before, ['P010'], {})).toBe(before)
    expect(setUnitTags(before, [], { perimeter: 'hybrid' })).toBe(before)
    expect(setUnitTags(before, ['P999'], { perimeter: null, stage: null })).toBe(before)
    expect(setUnitTags(before, ['P010'], { perimeter: 'unbekannt' as never, stage: 7 as never })).toBe(before)
  })

  it('löscht mit null einzeln und entfernt den Eintrag, sobald er leer ist', () => {
    const before: UnitTags = { P010: { perimeter: 'carveout', stage: 2 }, P030: { stage: 3 } }
    const withoutPerimeter = setUnitTags(before, ['P010'], { perimeter: null })
    expect(withoutPerimeter).toEqual({ P010: { stage: 2 }, P030: { stage: 3 } })
    expect(setUnitTags(withoutPerimeter, ['P010', 'P030'], { stage: null })).toEqual({})
  })

  it('behandelt doppelte IDs wie eine und bleibt bei ungewöhnlichen IDs ein gewöhnlicher Schlüssel', () => {
    const next = setUnitTags({}, ['P010', 'P010', '__proto__'], { perimeter: 'hybrid' })
    expect(Object.keys(next)).toEqual(['P010', '__proto__'])
    expect(Object.getPrototypeOf(next)).toBe(Object.prototype)
    expect(effectiveTag(next, ['__proto__'])).toStrictEqual({ perimeter: 'hybrid', stage: 1 })
  })
})

describe('pruneUnitTags', () => {
  it('verwirft Angaben zu fehlenden Stellen, Blättern und leere Einträge', () => {
    const tags = { P010: { perimeter: 'carveout' }, P011: { stage: 2 }, P999: { stage: 3 }, P030: {} } as UnitTags
    expect(pruneUnitTags(tags, ORG)).toEqual({ P010: { perimeter: 'carveout' } })
  })

  it('gibt ohne Verworfenes dieselbe Abbildung zurück', () => {
    expect(pruneUnitTags(TAGS, ORG)).toBe(TAGS)
    const empty: UnitTags = {}
    expect(pruneUnitTags(empty, ORG)).toBe(empty)
  })
})

describe('summarizePerimeter', () => {
  it('zählt jede Stelle einmal unter ihrer wirksamen Triage', () => {
    const summary = summarizePerimeter(ORG, TAGS)
    expect(summary.carveout).toEqual({ units: 1, positions: 7, heads: 6, fte: 5.1 })
    expect(summary.retained).toEqual({ units: 1, positions: 4, heads: 3, fte: 3 })
    expect(summary.hybrid).toEqual({ units: 0, positions: 0, heads: 0, fte: 0 })
    expect(summary.untriaged).toEqual({ units: 0, positions: 1, heads: 1, fte: 1 })
    // Führungsstellen: P001, P010, P030 (Reifegrad 2 geerbt) und P020 (3)
    expect(summary.stages).toEqual({ 1: 0, 2: 3, 3: 1, 4: 0 })
  })

  it('zählt eine Einheit mit eigener Triage einmal, auch wenn Untereinheiten sie überschreiben', () => {
    const tags: UnitTags = { P001: { perimeter: 'retained' }, P010: { perimeter: 'carveout' }, P020: { perimeter: 'hybrid' } }
    const summary = summarizePerimeter(ORG, tags)
    expect([summary.retained.units, summary.carveout.units, summary.hybrid.units]).toEqual([1, 1, 1])
    expect(summary.hybrid.positions).toBe(3)
    expect(summary.carveout.positions).toBe(4)
    expect(summary.retained.positions).toBe(4)
    expect(summary.untriaged.positions).toBe(1)
  })

  it('nennt ohne Angaben alles nicht triagiert, mit allen Führungsstellen als Einheiten im Reifegrad 1', () => {
    const summary = summarizePerimeter(ORG, {})
    expect(summary.untriaged).toEqual({ units: 4, positions: 12, heads: 10, fte: 9.1 })
    expect(summary.stages).toEqual({ 1: 4, 2: 0, 3: 0, 4: 0 })
    expect(summarizePerimeter([], TAGS).untriaged).toEqual({ units: 0, positions: 0, heads: 0, fte: 0 })
  })

  it('zählt Köpfe der internen Personen: Externe und Vakanzen keinen, jede Person einer n:1-Stelle', () => {
    const shared = organisation([
      record('L1', null, 'Person 1', { title: 'Leitung' }),
      record('S1', 'L1', 'Person 2 / Person 3', {
        occupants: [
          { name: 'Person 2', personnelNumber: 'n2', fte: 0.6, isInternal: true },
          { name: 'Person 3', personnelNumber: 'n3', fte: 0.4, isInternal: true },
        ],
      }),
      record('S2', 'L1', 'Extern 1', { isInternal: false }),
      record('S3', 'L1', 'vakant'),
    ])
    expect(summarizePerimeter(shared, { L1: { perimeter: 'hybrid' } }).hybrid).toEqual({
      units: 1,
      positions: 4,
      heads: 3,
      fte: 2,
    })
  })
})

describe('seedTomFromPerimeter', () => {
  const capability = (id: string, sourceNodeIds: string[], istFte: number, patch: Partial<TomCapability> = {}): TomCapability => ({
    id,
    name: `Funktion ${id}`,
    department: '',
    location: 'FRA',
    targetGrade: null,
    istFte,
    sollKeepFte: istFte,
    sollTransferFte: 0,
    sollCutFte: 0,
    sollNewFte: 0,
    sourceNodeIds,
    rationale: '',
    ...patch,
  })
  const identity = (c: TomCapability) =>
    Math.round((c.sollKeepFte + (c.tsaFte ?? 0) + c.sollTransferFte + c.sollCutFte) * 100) / 100

  const TOM: TomCapability[] = [
    capability('CAP01', ['P011', 'P012', 'P021', 'P022'], 3.1, { sollCutFte: 0.5, sollKeepFte: 2.6, rationale: 'Plan' }),
    capability('CAP02', ['P001', 'P010', 'P030'], 3, { sollNewFte: 1 }),
    capability('CAP03', ['P031', 'P032'], 2, { tsaFte: 0.5, sollKeepFte: 0.5, sollTransferFte: 1 }),
    capability('CAP04', [], 2, { sollCutFte: 1, sollKeepFte: 1 }),
    capability('CAP05', ['P100'], 1, { sollTransferFte: 1, sollKeepFte: 0 }),
  ]

  it('belegt Übergang aus Käufer-Einheiten und Verbleib aus allen übrigen Stellen vor', () => {
    const { tom, changedIds, skippedIds } = seedTomFromPerimeter(ORG, TOM, TAGS)
    // CAP01: alle Stellen übergehend (60 % und 50 % zählen mit ihrer Kapazität), der geplante Abbau entfällt
    expect(tom[0]).toMatchObject({ sollKeepFte: 0, sollTransferFte: 3.1, sollCutFte: 0, rationale: 'Plan' })
    // CAP02: P010 übergehend, P001 und P030 bleiben; der Aufbau bleibt unberührt
    expect(tom[1]).toMatchObject({ sollKeepFte: 2, sollTransferFte: 1, sollCutFte: 0, sollNewFte: 1 })
    expect(changedIds).toEqual(['CAP01', 'CAP02', 'CAP03'])
    expect(skippedIds).toEqual([])
    for (const c of tom) expect(identity(c), c.id).toBe(c.istFte)
  })

  it('zieht die TSA-Kapazität vom Verbleib ab und lässt sie sonst unberührt', () => {
    const { tom } = seedTomFromPerimeter(ORG, TOM, TAGS)
    expect(tom[2]).toMatchObject({ sollKeepFte: 1.5, sollTransferFte: 0, tsaFte: 0.5 })
  })

  it('lässt Blöcke ohne Triage, ohne Quellstellen und ohne Änderung als dasselbe Objekt', () => {
    const { tom } = seedTomFromPerimeter(ORG, TOM, TAGS)
    // CAP04 von Hand angelegt, CAP05 nicht triagiert: die Planung bleibt
    expect(tom[3]).toBe(TOM[3])
    expect(tom[4]).toBe(TOM[4])
    const again = seedTomFromPerimeter(ORG, tom, TAGS)
    expect(again.changedIds).toEqual([])
    expect(again.tom.every((c, index) => c === tom[index])).toBe(true)
  })

  it('behandelt hybride Einheiten wie nicht triagiert und verändert die Eingaben nicht', () => {
    const snapshot = structuredClone(TOM)
    const hybrid = seedTomFromPerimeter(ORG, TOM, { P001: { perimeter: 'hybrid' } })
    expect(hybrid.changedIds).toEqual([])
    expect(seedTomFromPerimeter(ORG, TOM, { P010: { perimeter: 'hybrid' }, P030: { perimeter: 'retained' } }).changedIds).toEqual([
      'CAP03',
    ])
    expect(TOM).toEqual(snapshot)
  })

  it('übernimmt Blöcke nicht, deren TSA den Verbleib übersteigt oder deren Stellen im IST nicht mehr passen', () => {
    const tsaTooLarge = capability('CAP06', ['P021', 'P022'], 1.5, { tsaFte: 0.5, sollKeepFte: 1 })
    const stale = capability('CAP07', ['P031', 'P999'], 2)
    const changedVolume = capability('CAP08', ['P031', 'P032'], 1.5)
    const result = seedTomFromPerimeter(ORG, [tsaTooLarge, stale, changedVolume], TAGS)
    expect(result.skippedIds).toEqual(['CAP06', 'CAP07', 'CAP08'])
    expect(result.changedIds).toEqual([])
    expect(result.tom).toEqual([tsaTooLarge, stale, changedVolume])
  })
})
