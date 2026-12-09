import { describe, expect, it } from 'vitest'
import type { EmployeeNode, OrgTree, TomCapability, UnitTags } from '../types.ts'
import { sumFte } from './fte.ts'
import { buildLargeOrg } from './largeOrg.ts'
import {
  buildExplorerRows,
  computeRollups,
  explorerTotals,
  visibleWindow,
  type ExplorerOptions,
  type ExplorerRow,
} from './orgExplorer.ts'
import { seedTomFromPerimeter, summarizePerimeter } from './perimeter.ts'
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
 * obersten Ebene. In P010: P012 arbeitet 60 %, P013 teilen sich 60 % + 40 % (zwei Köpfe, 1,0 FTE), P014 ist vakant, P015 extern.
 */
const ORG = organisation([
  record('P001', null, 'Person 1', { title: 'Bereichsleitung', department: 'Betrieb' }),
  record('P010', 'P001', 'Person 2', { title: 'Abteilungsleitung', department: 'Zahlungsverkehr' }),
  record('P011', 'P010', 'Person 3'),
  record('P012', 'P010', 'Person 4', { fte: 0.6 }),
  record('P013', 'P010', 'Person 5a / Person 5b', {
    occupants: [
      { name: 'Person 5a', personnelNumber: 'n51', fte: 0.6, isInternal: true },
      { name: 'Person 5b', personnelNumber: 'n52', fte: 0.4, isInternal: true },
    ],
  }),
  record('P014', 'P010', ''),
  record('P015', 'P010', 'Extern 1', { isInternal: false }),
  record('P020', 'P010', 'Person 6', { title: 'Gruppenleitung', department: 'SEPA' }),
  record('P021', 'P020', 'Person 7'),
  record('P022', 'P020', 'Person 8', { fte: 0.5 }),
  record('P030', 'P001', 'Person 9', { title: 'Abteilungsleitung', department: 'Controlling' }),
  record('P031', 'P030', 'Person 10', { title: 'Referent' }),
  record('P032', 'P030', 'Person 11', { title: 'Referent' }),
  record('P100', null, 'Person 12', { title: 'Assistenz' }),
])

const NO_TAGS: UnitTags = {}
const options = (patch: Partial<ExplorerOptions> = {}): ExplorerOptions => ({ collapsed: new Set(), tags: NO_TAGS, ...patch })
const ids = (rows: readonly ExplorerRow[]) => rows.map((row) => row.id)
const named = (...names: string[]) => (node: EmployeeNode) => names.includes(node.name)

describe('computeRollups', () => {
  const rollups = computeRollups(ORG)

  it('summiert je Einheit die eigenen Stellen (Führungsstelle und Blätter) und den ganzen Teilbaum', () => {
    // Gruppe P020: Leitung, Person 7 und Person 8 (50 %)
    expect(rollups.get('P020')).toEqual({
      own: { fte: 2.5, heads: 3, positions: 3 },
      total: { fte: 2.5, heads: 3, positions: 3 },
    })
    // P010: eigene Stellen ohne die Gruppe P020, im Teilbaum mit ihr
    expect(rollups.get('P010')).toEqual({
      own: { fte: 3.6, heads: 5, positions: 6 },
      total: { fte: 6.1, heads: 8, positions: 9 },
    })
    // P001 hat nur Untereinheiten: eigene = die Stelle selbst
    expect(rollups.get('P001')).toEqual({
      own: { fte: 1, heads: 1, positions: 1 },
      total: { fte: 10.1, heads: 12, positions: 13 },
    })
  })

  it('zählt je Stelle Köpfe und FTE der internen Personen: Teilzeit, n:1, Vakanz und Externe', () => {
    const own = (id: string) => rollups.get(id)!.own
    expect(own('P012')).toEqual({ fte: 0.6, heads: 1, positions: 1 })
    expect(own('P013')).toEqual({ fte: 1, heads: 2, positions: 1 })
    expect(own('P014')).toEqual({ fte: 0, heads: 0, positions: 1 })
    expect(own('P015')).toEqual({ fte: 0, heads: 0, positions: 1 })
    expect(rollups.get('P100')).toEqual({ own: { fte: 1, heads: 1, positions: 1 }, total: { fte: 1, heads: 1, positions: 1 } })
    expect(rollups.size).toBe(14)
  })

  it('addiert FTE in Hundertstel, ohne Gleitkomma-Artefakte', () => {
    const small = organisation([record('A', null, 'Person 1', { fte: 0.1 }), record('B', 'A', 'Person 2', { fte: 0.2 })])
    expect(computeRollups(small).get('A')!.total.fte).toBe(0.3)
    expect(explorerTotals(small).fte).toBe(0.3)
  })

  it('summiert die Organisation aus den Stellen der obersten Ebene', () => {
    expect(explorerTotals(ORG)).toEqual({ fte: 11.1, heads: 13, positions: 14 })
    expect(explorerTotals([])).toEqual({ fte: 0, heads: 0, positions: 0 })
    expect(computeRollups([]).size).toBe(0)
  })
})

describe('buildExplorerRows', () => {
  it('zeigt die Einheiten in Baumreihenfolge mit Ebene und Summen; die einzelne Stelle der obersten Ebene bleibt sichtbar', () => {
    const rows = buildExplorerRows(ORG, options())
    expect(ids(rows)).toEqual(['P001', 'P010', 'P020', 'P030', 'P100'])
    expect(rows.map((row) => row.depth)).toEqual([0, 1, 2, 1, 0])
    expect(rows.map((row) => row.kind)).toEqual(['unit', 'unit', 'unit', 'unit', 'leaf'])
    expect(rows.every((row) => row.matches)).toBe(true)

    const p010 = rows[1]
    expect(p010).toMatchObject({
      title: 'Abteilungsleitung',
      name: 'Person 2',
      vacant: false,
      department: 'Zahlungsverkehr',
      location: 'FRA',
      grade: 9,
      hasChildRows: true,
      expanded: true,
      own: { fte: 3.6, heads: 5, positions: 6 },
      total: { fte: 6.1, heads: 8, positions: 9 },
    })
    // Eine Einheit nur mit Blättern hat ohne `showLeaves` keine Zeilen darunter
    expect(rows[2]).toMatchObject({ hasChildRows: false, expanded: false })
    expect(rows[4]).toMatchObject({ id: 'P100', hasChildRows: false, own: rows[4].total })
  })

  it('kennzeichnet mehr Köpfe als FTE (Teilzeit) und leitet die Abteilung von der Führungskraft ab', () => {
    const rows = buildExplorerRows(ORG, options({ showLeaves: true }))
    const byId = new Map(rows.map((row) => [row.id, row]))
    expect(byId.get('P010')!.partTimeOverhang).toBe(true)
    expect(byId.get('P030')!.partTimeOverhang).toBe(false)
    expect(byId.get('P013')).toMatchObject({ partTimeOverhang: true, name: 'Person 5a / Person 5b' })
    expect(byId.get('P021')!.department).toBe('SEPA')
    expect(byId.get('P011')!.department).toBe('Zahlungsverkehr')
    expect(byId.get('P100')!.department).toBe('')
    const given = buildExplorerRows(ORG, options({ departments: new Map([['P020', 'Vorgabe']]) }))
    expect(given.find((row) => row.id === 'P020')!.department).toBe('Vorgabe')
    expect(given.find((row) => row.id === 'P010')!.department).toBe('Zahlungsverkehr')
  })

  it('zeigt auf Wunsch auch die Blätter als eigene Zeilen', () => {
    const rows = buildExplorerRows(ORG, options({ showLeaves: true }))
    expect(ids(rows)).toEqual(flattenTree(ORG).map((node) => node.id))
    expect(rows).toHaveLength(14)
    const byId = new Map(rows.map((row) => [row.id, row]))
    expect(byId.get('P011')).toMatchObject({ kind: 'leaf', depth: 2, hasChildRows: false, expanded: false })
    expect(byId.get('P011')!.own).toEqual(byId.get('P011')!.total)
    expect(byId.get('P014')).toMatchObject({ vacant: true, name: '', own: { fte: 0, heads: 0, positions: 1 } })
    expect(byId.get('P015')).toMatchObject({ vacant: false, name: 'Extern 1', own: { fte: 0, heads: 0, positions: 1 } })
    expect(byId.get('P020')).toMatchObject({ hasChildRows: true, expanded: true })
  })

  it('blendet die Zeilen unter zugeklappten Einheiten aus und behält ihre Summen', () => {
    const rows = buildExplorerRows(ORG, options({ collapsed: new Set(['P010']) }))
    expect(ids(rows)).toEqual(['P001', 'P010', 'P030', 'P100'])
    expect(rows[1]).toMatchObject({ hasChildRows: true, expanded: false, total: { fte: 6.1, heads: 8, positions: 9 } })
    expect(ids(buildExplorerRows(ORG, options({ collapsed: new Set(['P010']), showLeaves: true })))).toEqual([
      'P001',
      'P010',
      'P030',
      'P031',
      'P032',
      'P100',
    ])
    expect(ids(buildExplorerRows(ORG, options({ collapsed: new Set(['P001']) })))).toEqual(['P001', 'P100'])
  })

  it('trägt wirksame Triage, Reifegrad und den eigenen Eintrag der Einheit', () => {
    const tags: UnitTags = {
      P001: { perimeter: 'retained', stage: 2 },
      P010: { perimeter: 'carveout' },
      P020: { stage: 3 },
    }
    const rows = buildExplorerRows(ORG, options({ tags, showLeaves: true }))
    const byId = new Map(rows.map((row) => [row.id, row]))
    expect(byId.get('P001')).toMatchObject({ tag: { perimeter: 'retained', stage: 2 }, ownTag: tags.P001 })
    expect(byId.get('P010')).toMatchObject({
      tag: { perimeter: 'carveout', stage: 2, stageFrom: 'P001' },
      ownTag: { perimeter: 'carveout' },
    })
    expect(byId.get('P021')!.tag).toEqual({ perimeter: 'carveout', perimeterFrom: 'P010', stage: 3, stageFrom: 'P020' })
    expect(byId.get('P030')).toMatchObject({
      tag: { perimeter: 'retained', perimeterFrom: 'P001', stage: 2, stageFrom: 'P001' },
      ownTag: undefined,
    })
    expect(byId.get('P100')).toMatchObject({ tag: { stage: 1 }, ownTag: undefined })
  })
})

describe('buildExplorerRows: Filter', () => {
  it('zeigt Treffer und die Einheiten über ihnen; nur Treffer gelten als gefunden', () => {
    // „Person 7“ ist ein Blatt der Gruppe P020: Ohne Blatt-Zeilen steht die Gruppe für das Blatt
    const rows = buildExplorerRows(ORG, options({ filter: named('Person 7') }))
    expect(ids(rows)).toEqual(['P001', 'P010', 'P020'])
    expect(rows.map((row) => row.matches)).toEqual([false, false, true])
    expect(rows.map((row) => row.hasChildRows)).toEqual([true, true, false])
    expect(rows.map((row) => row.expanded)).toEqual([true, true, false])
  })

  it('zeigt mit Blatt-Zeilen nur die passenden Blätter', () => {
    const rows = buildExplorerRows(ORG, options({ filter: named('Person 7'), showLeaves: true }))
    expect(ids(rows)).toEqual(['P001', 'P010', 'P020', 'P021'])
    expect(rows.map((row) => row.matches)).toEqual([false, false, false, true])
    expect(rows[2]).toMatchObject({ hasChildRows: true, expanded: true })
  })

  it('zeigt nur eine passende Einheit ohne ihre übrigen Unterstellten', () => {
    const rows = buildExplorerRows(ORG, options({ filter: named('Person 9'), showLeaves: true }))
    expect(ids(rows)).toEqual(['P001', 'P030'])
    expect(rows[1]).toMatchObject({ matches: true, hasChildRows: false, expanded: false })
  })

  it('lässt die zugeklappten Einheiten außer Kraft, solange gefiltert wird', () => {
    const collapsed = new Set(['P001', 'P010'])
    expect(ids(buildExplorerRows(ORG, options({ collapsed })))).toEqual(['P001', 'P100'])
    const rows = buildExplorerRows(ORG, options({ collapsed, filter: named('Person 7') }))
    expect(ids(rows)).toEqual(['P001', 'P010', 'P020'])
    expect(rows.every((row) => row.expanded === row.hasChildRows)).toBe(true)
  })

  it('zeigt die einzelne Stelle der obersten Ebene, wenn sie passt, sonst nichts', () => {
    expect(ids(buildExplorerRows(ORG, options({ filter: named('Person 12') })))).toEqual(['P100'])
    expect(buildExplorerRows(ORG, options({ filter: () => false }))).toEqual([])
    expect(buildExplorerRows([], options({ filter: () => true }))).toEqual([])
  })

  it('ruft den Filter höchstens einmal je Stelle auf', () => {
    for (const showLeaves of [false, true]) {
      const seen: string[] = []
      buildExplorerRows(
        ORG,
        options({
          showLeaves,
          filter: (node) => {
            seen.push(node.id)
            return node.id === 'P032'
          },
        }),
      )
      expect(new Set(seen).size, `showLeaves ${showLeaves}`).toBe(seen.length)
    }
  })
})

describe('Summen von Explorer und Triage', () => {
  it('ergeben für die Organisation dasselbe: Zeilen der obersten Ebene, Gesamtsumme und alle Triage-Stände', () => {
    const tags: UnitTags = { P001: { perimeter: 'retained' }, P010: { perimeter: 'carveout' }, P020: { perimeter: 'hybrid' } }
    const totals = explorerTotals(ORG)
    const top = buildExplorerRows(ORG, options({ tags })).filter((row) => row.depth === 0)
    expect(sumFte(top.map((row) => row.total.fte))).toBe(totals.fte)
    expect(top.reduce((sum, row) => sum + row.total.heads, 0)).toBe(totals.heads)
    expect(top.reduce((sum, row) => sum + row.total.positions, 0)).toBe(totals.positions)

    const summary = summarizePerimeter(ORG, tags)
    const entries = [summary.retained, summary.carveout, summary.hybrid, summary.untriaged]
    expect(sumFte(entries.map((entry) => entry.fte))).toBe(totals.fte)
    expect(entries.reduce((sum, entry) => sum + entry.heads, 0)).toBe(totals.heads)
    expect(entries.reduce((sum, entry) => sum + entry.positions, 0)).toBe(totals.positions)
  })
})

describe('visibleWindow', () => {
  it('zeichnet die sichtbaren Zeilen plus Überhang und füllt die Höhe der übrigen', () => {
    expect(visibleWindow(2000, 0, 600, 40)).toEqual({ start: 0, end: 23, padTop: 0, padBottom: 79080 })
    const middle = visibleWindow(2000, 4010, 600, 40)
    expect(middle).toEqual({ start: 92, end: 124, padTop: 3680, padBottom: 75040 })
    expect(middle.padTop + (middle.end - middle.start) * 40 + middle.padBottom).toBe(2000 * 40)
    expect(visibleWindow(2000, 4010, 600, 40, 0)).toMatchObject({ start: 100, end: 116 })
  })

  it('bleibt bei kurzen Listen, überholtem Bildlauf und fehlender Messung im gültigen Bereich', () => {
    expect(visibleWindow(0, 500, 600, 40)).toEqual({ start: 0, end: 0, padTop: 0, padBottom: 0 })
    expect(visibleWindow(5, 0, 600, 40)).toEqual({ start: 0, end: 5, padTop: 0, padBottom: 0 })
    // Die Liste ist kürzer geworden, als der Bildlauf noch annimmt: Es bleibt das Ende der Liste
    expect(visibleWindow(30, 1_000_000, 600, 40)).toEqual({ start: 21, end: 30, padTop: 840, padBottom: 0 })
    expect(visibleWindow(30, -50, 600, 40, 2)).toMatchObject({ start: 0, end: 17 })
    // Ohne gemessene Höhe (z. B. in der Testumgebung) bleibt eine Handvoll Zeilen
    expect(visibleWindow(100, 0, 0, 40)).toEqual({ start: 0, end: 9, padTop: 0, padBottom: 91 * 40 })
    // Ohne verwertbare Zeilenhöhe gibt es nichts auszulassen
    expect(visibleWindow(100, 200, 600, 0)).toEqual({ start: 0, end: 100, padTop: 0, padBottom: 0 })
    expect(visibleWindow(100, Number.NaN, Number.NaN, 40, Number.NaN)).toEqual({ start: 0, end: 1, padTop: 0, padBottom: 99 * 40 })
  })
})

describe('große Organisationen', () => {
  const large = buildLargeOrg({ areas: 10, departments: 10, staff: 19 })

  it('verarbeitet 2.000 Stellen (Roll-up, Zeilen, Filter, Triage, TOM-Vorbelegung) in einem Durchlauf je Funktion', () => {
    const nodes = flattenTree(large)
    expect(nodes).toHaveLength(2010)

    // Die ersten fünf Bereiche gehen über, der sechste bleibt, der Rest ist nicht triagiert
    const tags: UnitTags = {
      ...Object.fromEntries(large.slice(0, 5).map((area) => [area.id, { perimeter: 'carveout' as const, stage: 2 as const }])),
      [large[5].id]: { perimeter: 'retained' },
    }
    const tom: TomCapability[] = nodes
      .filter((node) => node.children.length > 0 && node.managerId !== null)
      .map((department, index) => ({
        id: `CAP${index + 1}`,
        name: department.department,
        department: department.department,
        location: department.location,
        targetGrade: null,
        istFte: 19,
        sollKeepFte: 19,
        sollTransferFte: 0,
        sollCutFte: 0,
        sollNewFte: 0,
        sourceNodeIds: department.children.map((child) => child.id),
        rationale: '',
      }))
    let filterCalls = 0
    const filter = (node: EmployeeNode) => {
      filterCalls++
      return node.name.endsWith('7')
    }

    const started = performance.now()
    const totals = explorerTotals(large)
    const unitRows = buildExplorerRows(large, options({ tags }))
    const allRows = buildExplorerRows(large, options({ tags, showLeaves: true }))
    const found = buildExplorerRows(large, options({ tags, showLeaves: true, filter }))
    const summary = summarizePerimeter(large, tags)
    const seeded = seedTomFromPerimeter(large, tom, tags)
    const elapsed = performance.now() - started

    expect(totals).toEqual({ fte: 2010, heads: 2010, positions: 2010 })
    expect(unitRows).toHaveLength(110)
    expect(allRows).toHaveLength(2010)
    expect(allRows.slice(0, 3).map((row) => [row.id, row.depth, row.kind])).toEqual([
      ['P0001', 0, 'unit'],
      ['P0002', 1, 'unit'],
      ['P0003', 2, 'leaf'],
    ])
    expect(filterCalls).toBeLessThanOrEqual(2010)
    // Treffer sind die Stellen mit passendem Namen; alle übrigen Zeilen sind Einheiten über Treffern
    expect(found.filter((row) => row.matches).every((row) => row.name.endsWith('7'))).toBe(true)
    expect(found.filter((row) => !row.matches).every((row) => row.kind === 'unit')).toBe(true)
    expect(found.some((row) => row.matches)).toBe(true)

    expect(summary.carveout).toMatchObject({ units: 5, positions: 5 * 201, heads: 5 * 201, fte: 5 * 201 })
    expect(summary.retained).toMatchObject({ units: 1, positions: 201 })
    expect(summary.untriaged).toMatchObject({ units: 4 * 11, positions: 4 * 201 })
    // 50 Abteilungen der fünf Bereiche gehen vollständig über, die des sechsten bleiben (unverändert)
    expect(seeded.changedIds).toHaveLength(50)
    expect(seeded.skippedIds).toEqual([])
    expect(seeded.tom[0]).toMatchObject({ sollKeepFte: 0, sollTransferFte: 19 })
    expect(seeded.tom[50]).toMatchObject({ sollKeepFte: 19, sollTransferFte: 0 })

    // Mehrere Größenordnungen unter der Grenze: prüft nur, dass nichts quadratisch rechnet
    expect(elapsed).toBeLessThan(1500)
  })

  it('kommt mit einer sehr breiten und einer sehr tiefen Einheit zurecht', () => {
    const wide = organisation([
      record('W0', null, 'Person 0', { title: 'Leitung' }),
      ...Array.from({ length: 2000 }, (_, index) => record(`W${index + 1}`, 'W0', `Person ${index + 1}`)),
    ])
    expect(ids(buildExplorerRows(wide, options()))).toEqual(['W0'])
    expect(buildExplorerRows(wide, options({ showLeaves: true }))).toHaveLength(2001)
    expect(buildExplorerRows(wide, options())[0]).toMatchObject({
      own: { fte: 2001, heads: 2001, positions: 2001 },
      total: { fte: 2001, heads: 2001, positions: 2001 },
    })

    const deep = organisation(
      Array.from({ length: 500 }, (_, index) => record(`D${index}`, index === 0 ? null : `D${index - 1}`, `Person ${index}`)),
    )
    const rows = buildExplorerRows(deep, options({ tags: { D0: { perimeter: 'carveout' } } }))
    expect(rows).toHaveLength(499)
    expect(rows[498]).toMatchObject({ id: 'D498', depth: 498, total: { positions: 2, heads: 2 } })
    expect(rows[498].tag).toEqual({ perimeter: 'carveout', perimeterFrom: 'D0', stage: 1 })
  })
})
