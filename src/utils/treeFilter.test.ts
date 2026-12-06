import { describe, expect, it } from 'vitest'
import type { DiffFinding, GovernanceFinding, OrgTree } from '../types.ts'
import { buildLargeOrg } from './largeOrg.ts'
import { parseQuickInput } from './quickInput.ts'
import { effectiveDepartments, flattenTree, indexTree } from './tree.ts'
import { buildTree, type NodeRecord } from './treeEdit.ts'
import {
  NO_TREE_FILTER,
  branchIds,
  changedNodeIds,
  collapsedExceptChanges,
  conflictNodeIds,
  filterTree,
  hiddenCounts,
  initialCollapsed,
  isShownByFilter,
  isTreeFilterActive,
  normalizeSearchText,
  pathTo,
  searchTerms,
  type TreeFilterFacts,
  type TreeFilterMode,
} from './treeFilter.ts'

const ORG = parseQuickInput(`
P001; Dr. Anna Müller; Bereichsleitung; FRA; 14; PWM
  P002; Bernd Muster; Head of Ordering; FRA; 12; Ordering; ; ; b10002
    P003; Carla Test; Sachbearbeiterin Ordering; FRA; 9
    P004; David Modell; Sachbearbeiter Ordering; PAR; 9
  P005; Emil Probe; Referent Reporting; FRA; 10
`).tree

const finding = (kind: DiffFinding['kind'], nodeId: string): DiffFinding => ({ kind, nodeId, brRelevant: true }) as DiffFinding

function facts(tree: OrgTree, extra: Partial<TreeFilterFacts> = {}): TreeFilterFacts {
  return { changedIds: new Set(), conflictIds: new Set(), departments: effectiveDepartments(tree), ...extra }
}

const search = (tree: OrgTree, query: string, mode: TreeFilterMode = 'all', extra: Partial<TreeFilterFacts> = {}) =>
  filterTree(tree, { query, mode }, facts(tree, extra))

const sorted = (ids: ReadonlySet<string> | undefined) => [...(ids ?? [])].sort()

describe('Suchtext', () => {
  it('löst Umlaute auf, ignoriert Groß-/Kleinschreibung und Akzente', () => {
    expect(normalizeSearchText('Müller')).toBe('mueller')
    expect(normalizeSearchText('MÜLLER')).toBe('mueller')
    expect(normalizeSearchText('Straße')).toBe('strasse')
    expect(normalizeSearchText('Café José')).toBe('cafe jose')
    expect(searchTerms('  Carla   Test ')).toEqual(['carla', 'test'])
    expect(searchTerms('   ')).toEqual([])
  })

  it('gilt ohne Suchtext und im Modus „Alle“ als inaktiv', () => {
    expect(isTreeFilterActive(NO_TREE_FILTER)).toBe(false)
    expect(isTreeFilterActive({ query: '  ', mode: 'all' })).toBe(false)
    expect(isTreeFilterActive({ query: 'x', mode: 'all' })).toBe(true)
    expect(isTreeFilterActive({ query: '', mode: 'changes' })).toBe(true)
    expect(filterTree(ORG, NO_TREE_FILTER, facts(ORG))).toBeNull()
  })
})

describe('filterTree: Live-Suche', () => {
  it('findet nach Name, Personalnummer, Stellen-ID, Stellenbezeichnung und Abteilung', () => {
    expect(sorted(search(ORG, 'carla')?.matches)).toEqual(['P003'])
    expect(sorted(search(ORG, 'B10002')?.matches)).toEqual(['P002'])
    expect(sorted(search(ORG, 'p004')?.matches)).toEqual(['P004'])
    expect(sorted(search(ORG, 'referent')?.matches)).toEqual(['P005'])
    // Die Abteilung der Führungskraft gilt auch für ihre Unterstellten.
    expect(sorted(search(ORG, 'ordering')?.matches)).toEqual(['P002', 'P003', 'P004'])
  })

  it('ignoriert Umlaut-Schreibweise und verlangt bei mehreren Wörtern alle', () => {
    expect(sorted(search(ORG, 'mueller')?.matches)).toEqual(['P001'])
    expect(sorted(search(ORG, 'MÜLLER')?.matches)).toEqual(['P001'])
    expect(sorted(search(ORG, 'sachbearbeiter ordering')?.matches)).toEqual(['P003', 'P004'])
    expect(sorted(search(ORG, 'sachbearbeiter carla')?.matches)).toEqual(['P003'])
    expect(search(ORG, 'carla david')?.matchCount).toBe(0)
  })

  it('durchsucht alle Personen einer geteilten Stelle', () => {
    const shared = parseQuickInput(
      ['ID;Name;Personalnummer;Titel;Standort;Teilzeitquote;Manager-ID', 'P001;Anna;b1;Leitung;FRA;;', 'P002;Laura;b2;Sachbearbeiter;FRA;60%;P001', 'P002;Jonas;b3;Sachbearbeiter;FRA;40%;P001'].join(
        '\n',
      ),
    ).tree
    expect(sorted(search(shared, 'jonas')?.matches)).toEqual(['P002'])
    expect(sorted(search(shared, 'b2')?.matches)).toEqual(['P002'])
  })

  it('lässt den Vorgesetzten-Pfad bis zum Treffer stehen: Führungskräfte, die nicht passen, sind Kontext', () => {
    const result = search(ORG, 'carla')!
    expect(sorted(result.matches)).toEqual(['P003'])
    expect(sorted(result.context)).toEqual(['P001', 'P002'])
    expect(result.matchCount).toBe(1)
    // Ein passender Vorgesetzter ist Treffer und kein Kontext; Geschwister ohne Treffer fehlen.
    const both = search(ORG, 'ordering')!
    expect(sorted(both.context)).toEqual(['P001'])
    expect(both.matches.has('P005')).toBe(false)
    expect(both.context.has('P005')).toBe(false)
  })

  it('zeigt Unterstellte eines Treffers nur, wenn sie selbst passen', () => {
    const result = search(ORG, 'bernd')!
    expect(sorted(result.matches)).toEqual(['P002'])
    expect(sorted(result.context)).toEqual(['P001'])
    expect(result.matches.has('P003')).toBe(false)
    expect(result.context.has('P003')).toBe(false)
  })

  it('liefert ohne Treffer leere Mengen', () => {
    const result = search(ORG, 'gibt-es-nicht')!
    expect(result).toEqual({ matches: new Set(), context: new Set(), matchCount: 0 })
  })
})

describe('filterTree: Modi', () => {
  const changedIds = changedNodeIds(new Map([['P003', [finding('HOEHERGRUPPIERUNG', 'P003')]]]), new Map([['P005', [finding('NEUE_STELLE_93', 'P005')]]]))

  it('„Nur Änderungen“ zeigt Stellen mit Prüfpunkt samt Pfad; die Führungsspanne zählt nicht als Änderung', () => {
    expect(sorted(changedIds)).toEqual(['P003', 'P005'])
    expect(sorted(changedNodeIds(new Map([['P001', [finding('FUEHRUNGSSPANNE', 'P001')]]])))).toEqual([])

    const result = search(ORG, '', 'changes', { changedIds })!
    expect(sorted(result.matches)).toEqual(['P003', 'P005'])
    expect(sorted(result.context)).toEqual(['P001', 'P002'])
  })

  it('„Nur BR-Zuständig“ blendet Stellen außerhalb der Zuständigkeit aus', () => {
    const result = search(ORG, '', 'brOnly')!
    expect(sorted(result.matches)).toEqual(['P001', 'P002', 'P003', 'P005'])
    expect(result.context.size).toBe(0)
    // P004 (Paris) fehlt; sein Vorgesetzter ist ohnehin Treffer.
    expect(result.matches.has('P004')).toBe(false)
  })

  it('„Nur Governance-/OBS-Konflikte“ nimmt Befunde zur Kompetenzordnung und zur Regelungsabrede', () => {
    const governance = new Map<string, readonly GovernanceFinding[]>([
      ['P002', [{ rule: 'MARISK', severity: 'info', nodeIds: ['P002'], brRelevant: true, text: 't', source: 's' }]],
    ])
    const conflictIds = conflictNodeIds(governance, [{ nodeIds: ['P004', 'P002'] }])
    expect(sorted(conflictIds)).toEqual(['P002', 'P004'])

    const result = search(ORG, '', 'conflicts', { conflictIds })!
    expect(sorted(result.matches)).toEqual(['P002', 'P004'])
    expect(sorted(result.context)).toEqual(['P001'])
  })

  it('verbindet Modus und Suche: Beides muss zutreffen', () => {
    const result = search(ORG, 'ordering', 'brOnly')!
    expect(sorted(result.matches)).toEqual(['P002', 'P003'])
    expect(sorted(result.context)).toEqual(['P001'])
  })
})

describe('Auf- und Zuklappen', () => {
  const changedIds = new Set(['P003'])

  it('kennt die Stellen mit Unterstellten', () => {
    expect(sorted(branchIds(ORG))).toEqual(['P001', 'P002'])
    expect(branchIds([])).toEqual(new Set())
  })

  it('„Nur geänderte Äste“ lässt die Führungskräfte über Änderungen offen und klappt alles andere zu', () => {
    expect(sorted(collapsedExceptChanges(ORG, changedIds))).toEqual([])
    expect(sorted(collapsedExceptChanges(ORG, new Set(['P005'])))).toEqual(['P002'])
    // Eine geänderte Führungskraft ohne Änderungen darunter bleibt selbst sichtbar, ihre Unterstellten nicht.
    expect(sorted(collapsedExceptChanges(ORG, new Set(['P002'])))).toEqual(['P002'])
    // Ohne Änderung ist alles zu.
    expect(sorted(collapsedExceptChanges(ORG, new Set()))).toEqual(['P001', 'P002'])
  })
})

describe('pathTo', () => {
  const byId = indexTree(ORG)

  it('nennt den Weg von der obersten Ebene bis zur Stelle', () => {
    expect(pathTo(byId, 'P003').map((node) => node.id)).toEqual(['P001', 'P002', 'P003'])
    expect(pathTo(byId, 'P001').map((node) => node.id)).toEqual(['P001'])
    expect(pathTo(byId, 'GIBT-ES-NICHT')).toEqual([])
  })
})

describe('initialCollapsed', () => {
  const countShown = (tree: OrgTree, collapsed: ReadonlySet<string>): number => {
    const walk = (nodes: OrgTree): number =>
      nodes.reduce((sum, node) => sum + 1 + (collapsed.has(node.id) ? 0 : walk(node.children)), 0)
    return walk(tree)
  }

  it('lässt kleine Bäume ganz offen', () => {
    expect(initialCollapsed(ORG).size).toBe(0)
    const small = buildLargeOrg({ areas: 1, departments: 5, staff: 9 })
    expect(flattenTree(small)).toHaveLength(51)
    expect(initialCollapsed(small).size).toBe(0)
    expect(initialCollapsed([]).size).toBe(0)
  })

  it('zeigt bei 1.010 Stellen die Bereiche und Abteilungen und klappt die Abteilungen zu', () => {
    const large = buildLargeOrg()
    const collapsed = initialCollapsed(large)
    expect(collapsed.size).toBe(100)
    const byId = indexTree(large)
    expect([...collapsed].every((id) => byId.get(id)?.title === 'Abteilungsleitung')).toBe(true)
    expect(countShown(large, collapsed)).toBe(110)
  })

  it('wählt bei einem tieferen Baum die tiefste Ebene, die noch in die Obergrenze passt', () => {
    // 1 + 5 + 30 + 300 = 336 Stellen: Die Ebenen 1 bis 3 ergeben 36 Kacheln, mit Ebene 4 wären es 336.
    const records: NodeRecord[] = []
    let counter = 0
    const add = (managerId: string | null): string => {
      const id = `D${++counter}`
      records.push({ id, name: `Person ${counter}`, title: 'Stelle', grade: 9, location: 'FRA', department: '', isInternal: true, managerId })
      return id
    }
    const root = add(null)
    for (let area = 0; area < 5; area++) {
      const areaId = add(root)
      for (let unit = 0; unit < 6; unit++) {
        const unitId = add(areaId)
        for (let group = 0; group < 10; group++) add(unitId)
      }
    }
    const deep = buildTree(records).tree
    const collapsed = initialCollapsed(deep)
    expect(flattenTree(deep)).toHaveLength(336)
    expect(collapsed.size).toBe(30)
    expect(countShown(deep, collapsed)).toBe(36)
  })

  it('zeigt mindestens die oberste Ebene, auch wenn sie allein über der Obergrenze liegt', () => {
    const wide = buildLargeOrg({ areas: 200, departments: 1, staff: 1 })
    expect(flattenTree(wide)).toHaveLength(600)
    const collapsed = initialCollapsed(wide)
    expect(collapsed.size).toBe(200)
    expect(countShown(wide, collapsed)).toBe(200)
  })
})

describe('hiddenCounts', () => {
  it('zählt je angezeigter Stelle die ausgeblendeten Unterstellten, auch tiefer liegende', () => {
    // Treffer Carla (P003): P002 zeigt noch David (P004) nicht, P001 zusätzlich Emil (P005) nicht.
    const result = search(ORG, 'carla')!
    expect([...hiddenCounts(ORG, result)]).toEqual([
      ['P002', 1],
      ['P001', 2],
    ])
    // Passt die Führungskraft selbst, sind ihre Unterstellten ausgeblendet.
    expect([...hiddenCounts(ORG, search(ORG, 'bernd')!)]).toEqual([
      ['P002', 2],
      ['P001', 3],
    ])
  })

  it('meldet nichts, wenn alle Unterstellten angezeigt werden oder die Stelle selbst ausgeblendet ist', () => {
    expect(hiddenCounts(ORG, search(ORG, 'ordering')!).has('P005')).toBe(false)
    expect(hiddenCounts(ORG, search(ORG, 'carla')!).has('P005')).toBe(false)
    expect(isShownByFilter(search(ORG, 'carla')!, 'P003')).toBe(true)
    expect(isShownByFilter(search(ORG, 'carla')!, 'P005')).toBe(false)
  })
})

describe('Großorganisation mit mehr als 1.000 Stellen', () => {
  const large = buildLargeOrg()
  const nodes = flattenTree(large)

  it('hat 1.010 Stellen in drei Ebenen', () => {
    expect(nodes).toHaveLength(1010)
    expect(large).toHaveLength(10)
    expect(new Set(nodes.map((node) => node.personnelNumber)).size).toBe(1010)
  })

  it('findet eine Personalnummer mit ihrem Pfad (Abteilung und Bereich) in kurzer Zeit', () => {
    const started = performance.now()
    const result = search(large, 'b100500')!
    const elapsed = performance.now() - started

    expect(result.matchCount).toBe(1)
    expect(result.matches.has('P0500')).toBe(true)
    expect(result.context.size).toBe(2)
    // Großzügige Grenze: Der Durchlauf braucht wenige Millisekunden; sie schützt nur vor einem quadratischen Aufwand.
    expect(elapsed).toBeLessThan(500)
  })

  it('findet eine Abteilung samt ihrer Mitarbeitenden und deren Bereich', () => {
    const result = search(large, 'abteilung 03-04')!
    // Abteilungsleitung und 9 Mitarbeitende tragen die Abteilung (wirksam), der Bereich steht als Kontext darüber.
    expect(result.matchCount).toBe(10)
    expect(result.context.size).toBe(1)
    expect([...result.context].every((id) => large.some((root) => root.id === id))).toBe(true)
  })

  it('wendet die Modi auf alle Stellen an', () => {
    const started = performance.now()
    const br = search(large, '', 'brOnly')!
    const changes = search(large, 'sachbearbeiter', 'changes', { changedIds: new Set(['P0003', 'P0500', 'P1000']) })!
    const elapsed = performance.now() - started

    // 10 Bereiche + 100 Abteilungen mit 9 Mitarbeitenden; je Bereich sitzen die Abteilungen 4 und 8 in Paris (20 insgesamt).
    const inParis = 20 * (1 + 9)
    expect(br.matchCount).toBe(1010 - inParis)
    expect(sorted(changes.matches)).toEqual(['P0003', 'P0500', 'P1000'].filter((id) => nodes.find((node) => node.id === id)?.title === 'Sachbearbeiter'))
    expect(elapsed).toBeLessThan(1000)
  })

  it('wiederholte Eingaben bleiben schnell (Live-Suche)', () => {
    const started = performance.now()
    for (const query of ['p', 'pe', 'per', 'pers', 'perso', 'person', 'person 1', 'person 12', 'person 123']) search(large, query)
    expect(performance.now() - started).toBeLessThan(2000)
  })

  it('klappt „nur geänderte Äste“ auch bei 1.000 Stellen in einem Durchlauf', () => {
    const collapsed = collapsedExceptChanges(large, new Set(['P0500']))
    // Offen bleiben der Bereich und die Abteilung über P0500; alle übrigen 109 Äste sind zu.
    expect(collapsed.size).toBe(110 - 2)
    expect(branchIds(large).size).toBe(110)
    expect(collapsed.has('P0500')).toBe(false)
  })
})
