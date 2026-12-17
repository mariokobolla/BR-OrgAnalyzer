// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { LOCALES, type Locale } from '../i18n/locale.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import type { DiffFinding, EmployeeNode, GovernanceFinding, OrgTree, PositionOccupant } from '../types.ts'
import { analyzeDiff, groupFindingsByNode } from '../utils/betrvg.ts'
import { describeFinding } from '../utils/findingText.ts'
import { parseQuickInput } from '../utils/quickInput.ts'
import type { StatusView } from '../utils/transferStatus.ts'
import { effectiveDepartments, flattenTree, indexTree } from '../utils/tree.ts'
import { filterTree, type TreeFilterResult } from '../utils/treeFilter.ts'
import { OrgTreeView, type TreeEditing } from './OrgTreeView.tsx'

const noop = () => {}

/** P002 teilen sich Bernd (60 %) und Carla (40 %); P003 ist vakant. */
const SHARED: OrgTree = parseQuickInput(
  [
    'ID; Name; Titel; Standort; Grade; Abteilung; Manager-ID; FTE',
    'P001; Anna Leitung; Bereichsleitung; FRA; 14; PWM; ;',
    'P002; Bernd Teil; Sachbearbeiter; FRA; 9; PWM; P001; 60 %',
    'P002; Carla Teil; Sachbearbeiter; FRA; 9; PWM; P001; 40 %',
    'P003; ; Referent; FRA; 10; PWM; P001;',
  ].join('\n'),
).tree

/** Dieselbe Organisation, nachdem Bernd die geteilte Stelle verlassen hat: P002 ist nur noch mit Carla besetzt. */
const AFTER_RELEASE: OrgTree = parseQuickInput(
  [
    'ID; Name; Titel; Standort; Grade; Abteilung; Manager-ID; FTE',
    'P001; Anna Leitung; Bereichsleitung; FRA; 14; PWM; ;',
    'P002; Carla Teil; Sachbearbeiter; FRA; 9; PWM; P001; 40 %',
    'P003; ; Referent; FRA; 10; PWM; P001;',
  ].join('\n'),
).tree

/** Browser-Ereignis des Ziehens; jsdom kennt DragEvent nicht, React liest nur `dataTransfer`. */
function dragEvent(type: string): Event {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'dataTransfer', {
    value: { setData: vi.fn(), effectAllowed: 'none', dropEffect: 'none' },
  })
  return event
}

describe('OrgTreeView: Ablagezustand beim Ziehen einer Person einer geteilten Stelle', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  const view = (tree: OrgTree, onDragNode: (nodeId: string | null, occupantIndex?: number) => void) => {
    const editing: TreeEditing = {
      gradeOptions: [9, 10, 14],
      canMove: () => true,
      onMove: noop,
      onGradeChange: noop,
      onEdit: noop,
      onAdd: noop,
      onRemove: noop,
      fill: { canFill: () => true, onDropOnVacancy: noop, onFill: noop },
      pool: { draggedPerson: null, canAssign: () => false, onDropPerson: noop, onDragNode, onReleaseOccupant: noop },
    }
    return (
      <OrgTreeView
        tree={tree}
        departments={effectiveDepartments(tree)}
        findingsByNode={new Map()}
        describe={() => {
          throw new Error('Es sind keine Befunde zu beschreiben.')
        }}
        editing={editing}
        hint="Kacheln per Drag & Drop umhängen."
        collapsed={new Set()}
        onCollapsedChange={noop}
      />
    )
  }

  /** Zeile über dem Baum: der Hinweis, solange nichts gezogen wird, sonst die Ablage „oberste Ebene“ */
  const hint = () => container.querySelector('div.h-8')?.textContent ?? ''
  const occupantRow = () => container.querySelector('ul[aria-label="Besetzung von P002"] li[draggable="true"]')!

  it('räumt auf, wenn die gezogene Person beim Ablegen im Pool aus dem Baum verschwindet (dragend erreicht React nicht)', () => {
    const onDragNode = vi.fn()
    act(() => root.render(view(SHARED, onDragNode)))
    expect(hint()).toBe('Kacheln per Drag & Drop umhängen.')

    const row = occupantRow()
    act(() => {
      row.dispatchEvent(dragEvent('dragstart'))
    })
    expect(onDragNode).toHaveBeenLastCalledWith('P002', 0)
    expect(hint()).toContain('Hier ablegen')

    // Der Pool nimmt die Person auf: P002 hat nur noch eine Besetzung, die Zeile der Person entfällt.
    act(() => root.render(view(AFTER_RELEASE, onDragNode)))
    expect(container.contains(row)).toBe(false)
    // Am ausgehängten Knoten endet sein dragend, ohne den Baum zu erreichen: Der Zustand bleibt stehen …
    act(() => {
      row.dispatchEvent(dragEvent('dragend'))
    })
    expect(hint()).toContain('Hier ablegen')

    // … bis das drop am Ablageziel (hier stellvertretend am Dokument) bis zum Fenster aufsteigt.
    act(() => {
      document.body.dispatchEvent(dragEvent('drop'))
    })
    expect(hint()).toBe('Kacheln per Drag & Drop umhängen.')
    expect(onDragNode).toHaveBeenLastCalledWith(null)
  })

  it('räumt auch bei einem Abbruch auf, der nur das Fenster erreicht (dragend)', () => {
    const onDragNode = vi.fn()
    act(() => root.render(view(SHARED, onDragNode)))
    act(() => {
      occupantRow().dispatchEvent(dragEvent('dragstart'))
    })
    expect(hint()).toContain('Hier ablegen')

    act(() => {
      document.body.dispatchEvent(dragEvent('dragend'))
    })
    expect(hint()).toBe('Kacheln per Drag & Drop umhängen.')
    expect(onDragNode).toHaveBeenLastCalledWith(null)
  })

  it('hört nach dem Aufräumen nicht mehr auf das Fenster', () => {
    const onDragNode = vi.fn()
    act(() => root.render(view(SHARED, onDragNode)))
    act(() => {
      occupantRow().dispatchEvent(dragEvent('dragstart'))
    })
    act(() => {
      document.body.dispatchEvent(dragEvent('drop'))
    })
    const calls = onDragNode.mock.calls.length

    act(() => {
      document.body.dispatchEvent(dragEvent('drop'))
      document.body.dispatchEvent(dragEvent('dragend'))
    })
    expect(onDragNode).toHaveBeenCalledTimes(calls)
  })
})

/** Eine Stelle mit neutralen Daten (Namen wie „Alpha“, Bezeichnungen wie „Role P002“): Übersetzt erscheint nur die Oberfläche. */
const position = (id: string, overrides: Partial<EmployeeNode> = {}): EmployeeNode => ({
  id,
  name: '',
  title: `Role ${id}`,
  grade: 9,
  location: 'FRA',
  department: '',
  isInternal: true,
  isBrRelevant: true,
  managerId: null,
  children: [],
  ...overrides,
})

const under = (id: string, managerId: string, overrides: Partial<EmployeeNode> = {}) => position(id, { managerId, ...overrides })

const NEUTRAL_IST: OrgTree = [
  position('P001', {
    name: 'Alpha',
    title: 'Role A',
    grade: 14,
    department: 'Unit X',
    children: [
      under('P002', 'P001', { name: 'Beta', personnelNumber: 'b10002' }),
      under('P003', 'P001', { name: 'Gamma' }),
      under('P004', 'P001', { name: 'Delta', fte: 0.6, positionCapacity: 1 }),
      under('P005', 'P001', { name: 'Epsilon' }),
      under('P006', 'P001', { name: 'Zeta', location: 'PAR', isBrRelevant: false }),
    ],
  }),
]

/**
 * P002 teilen sich Beta (60 %) und Eta (40 %, extern); P003 ist vakant, hat drei Besetzungsvorschläge und einen Wegfall;
 * P004 hat eine Teilvakanz (40 %); P005 ist höhergruppiert und hat Unterstellte; P006 liegt außerhalb der BR-Zuständigkeit;
 * P007 ist eine externe Einstellung; P012 ist überbelegt (140 %).
 */
const NEUTRAL_SOLL: OrgTree = [
  position('P001', {
    name: 'Alpha',
    title: 'Role A',
    grade: 14,
    department: 'Unit X',
    children: [
      under('P002', 'P001', {
        name: 'Beta / Eta',
        occupants: [
          { name: 'Beta', personnelNumber: 'b10002', fte: 0.6, isInternal: true },
          { name: 'Eta', fte: 0.4, isInternal: false },
        ],
      }),
      under('P003', 'P001', {
        suggestedOccupants: [
          { name: 'Gamma', personnelNumber: 'b10003', fte: 1, isInternal: true },
          { name: 'Kappa', fte: 0.5, isInternal: false },
          { name: '', personnelNumber: 'b10009', fte: 0.5, isInternal: true },
        ],
      }),
      under('P004', 'P001', { name: 'Delta', fte: 0.6, positionCapacity: 1 }),
      under('P005', 'P001', {
        name: 'Epsilon',
        grade: 11,
        children: [
          under('P009', 'P005', { name: 'Lambda', title: 'Role L', children: [under('P010', 'P009', { name: 'Mu' })] }),
        ],
      }),
      under('P006', 'P001', { name: 'Zeta', title: 'Role Z2', location: 'PAR', isBrRelevant: false }),
      under('P007', 'P001', { name: 'Theta', isInternal: false, personnelNumber: 'b10007' }),
      under('P012', 'P001', {
        name: 'Xi / Omikron',
        occupants: [
          { name: 'Xi', fte: 0.7, isInternal: true },
          { name: 'Omikron', fte: 0.7, isInternal: true },
        ],
      }),
    ],
  }),
]

const IST_INDEX = indexTree(NEUTRAL_IST)
const SOLL_INDEX = indexTree(NEUTRAL_SOLL)
const SOLL_FINDINGS = groupFindingsByNode(analyzeDiff(NEUTRAL_IST, NEUTRAL_SOLL).findings.filter((finding) => SOLL_INDEX.has(finding.nodeId)))
const DEPARTMENTS = effectiveDepartments(NEUTRAL_SOLL)
const NOT_COLLAPSED: ReadonlySet<string> = new Set()

const WARNING: GovernanceFinding = {
  rule: 'STELLENKAPAZITAET',
  severity: 'warning',
  nodeIds: ['P012'],
  brRelevant: true,
  text: 'Neutral finding A [Ref 6]',
  source: 'Ref 6',
}
const NOTE: GovernanceFinding = {
  rule: 'MARISK',
  severity: 'info',
  nodeIds: ['P012', 'P005'],
  brRelevant: true,
  text: 'Neutral note B [Ref 5]',
  source: 'Ref 5',
}
const GOVERNANCE = new Map<string, GovernanceFinding[]>([
  ['P012', [WARNING, NOTE]],
  ['P005', [NOTE]],
])

const FILTER_FACTS = { changedIds: new Set<string>(), conflictIds: new Set<string>(), departments: DEPARTMENTS }
/** Treffer ist P010 („Mu“); seine Führungskräfte P009, P005 und P001 stehen als Kontext da, sechs Stellen fallen weg. */
const MU_FILTER = filterTree(NEUTRAL_SOLL, { query: 'mu', mode: 'all' }, FILTER_FACTS)!
const ALL_IDS = flattenTree(NEUTRAL_SOLL).map((node) => node.id)
/** Nur P012 fällt weg: Unter P001 fehlt genau eine Stelle. */
const HIDE_ONE: TreeFilterResult = { matches: new Set(ALL_IDS.filter((id) => id !== 'P012')), context: new Set(), matchCount: ALL_IDS.length - 1 }
const NO_MATCH: TreeFilterResult = { matches: new Set(), context: new Set(), matchCount: 0 }

/** Die Texte der Kacheln je Sprache; Deutsch Zeichen für Zeichen wie vor der Übersetzung. */
interface Expected {
  vacant: string
  shared: string
  capacityTag: string
  capacityTitle: string
  fteTag: string
  fteTitle: string
  withinBr: string
  outsideBr: string
  internal: string
  external: string
  gradeLabel: (id: string) => string
  gradeTitle: string
  personnelNumber: (number: string) => string
  occupants: (id: string) => string
  dragTitle: string
  betaRow: readonly string[]
  etaRow: readonly string[]
  releaseLabel: string
  releaseTitle: string
  partVacancy: string
  overbooked: string
  suggestions: string
  suggestionTitle: string
  suggestionRows: readonly string[]
  acceptLabel: string
  acceptAria: string
  acceptTitle: string
  fillVacantAria: string
  fillVacant: string
  fillPartAria: string
  fillPart: string
  governanceTwo: readonly [label: string, title: string]
  governanceOne: string
  focus: readonly [label: (id: string) => string, title: string]
  add: readonly [label: (id: string) => string, title: string]
  edit: readonly [label: (id: string) => string, title: string]
  remove: readonly [label: (id: string) => string, title: string]
  show: (id: string) => string
  hide: (id: string) => string
  whileFiltering: string
  hiddenTwo: string
  hiddenOne: string
  context: string
  filterHiddenOne: string
  filterHiddenSix: string
  dropFill: string
  dropPerson: string
  dropPool: string
  dropTop: string
  hintMove: string
  hintViewOnly: string
  emptyNone: string
  emptyNoMatch: string
  outsideSuffix: string
}

const EXPECTED: Readonly<Record<Locale, Expected>> = {
  de: {
    vacant: 'Vakant',
    shared: 'Geteilte Stelle (2 Personen)',
    capacityTag: '[Kapazität 1,0 FTE]',
    capacityTitle: 'Kapazität der Planstelle in FTE (höchstens 1,0); mehrere Personen können sich die Stelle teilen',
    fteTag: '[0,6 FTE]',
    fteTitle: 'Stellenanteil in FTE (1,0 = Vollzeit)',
    withinBr: 'Frankfurt am Main – BR-Zuständigkeit gegeben',
    outsideBr: 'Paris – außerhalb der BR-Zuständigkeit',
    internal: 'Intern',
    external: 'Extern',
    gradeLabel: (id) => `Grade von ${id}`,
    gradeTitle: 'Grade',
    personnelNumber: (number) => `Personalnummer ${number}`,
    occupants: (id) => `Besetzung von ${id}`,
    dragTitle: 'Person per Drag & Drop auf eine Stelle mit freier Kapazität oder in den Pool ziehen',
    betaRow: ['•', 'Beta', '[b10002]', '· 60 % (0,6 FTE)'],
    etaRow: ['•', 'Eta', '· 40 % (0,4 FTE)', 'EXT'],
    releaseLabel: 'Eta von Stelle P002 lösen',
    releaseTitle: 'Person von der Stelle lösen (Pool oder Austritt); die andere Besetzung bleibt',
    partVacancy: '• [Teilvakanz: 40 % / 0,4 FTE offen]',
    overbooked: '⚠ Überbelegung: 140 % (1,4 FTE) bei einer Kapazität von 100 % – Ziff. 6 Kompetenzordnung',
    suggestions: 'Besetzungsvorschläge für P003',
    suggestionTitle: 'Besetzungsvorschlag (§ 613a BGB): Die Stelle bleibt vakant, bis der Vorschlag übernommen wird',
    suggestionRows: [
      '💡 Vorschlag (§ 613a): Gamma [b10003] · 100 %',
      '💡 Vorschlag (§ 613a): Kappa · 50 % · extern',
      '💡 Vorschlag (§ 613a): b10009 · 50 %',
    ],
    acceptLabel: 'Vorschlag übernehmen',
    acceptAria: 'Vorschlag Gamma für Stelle P003 übernehmen',
    acceptTitle: 'Die vorgeschlagene Person auf diese Stelle setzen; sie verschwindet aus Pool 1 bzw. Pool 2',
    fillVacantAria: 'Vakante Stelle P003 mit vorhandener Person besetzen',
    fillVacant: 'Mit vorhandener Person besetzen',
    fillPartAria: 'Teilvakanz der Stelle P004 mit vorhandener Person besetzen',
    fillPart: 'Teilvakanz besetzen',
    governanceTwo: [
      'Bank-Governance, 2 Hinweise: Warnung: Neutral finding A [Ref 6]\nHinweis: Neutral note B [Ref 5]',
      'Bank-Governance (nicht blockierend)\nWarnung: Neutral finding A [Ref 6]\nHinweis: Neutral note B [Ref 5]',
    ],
    governanceOne: 'Bank-Governance, 1 Hinweis: Hinweis: Neutral note B [Ref 5]',
    focus: [(id) => `Auf Teilbaum von ${id} fokussieren`, 'Auf Teilbaum fokussieren'],
    add: [(id) => `Neue Stelle unter ${id}`, 'Neue unterstellte Stelle'],
    edit: [(id) => `${id} bearbeiten`, 'Bearbeiten'],
    remove: [(id) => `${id} entfernen`, 'Stelle entfernen'],
    show: (id) => `Unterstellte Stellen von ${id} einblenden`,
    hide: (id) => `Unterstellte Stellen von ${id} ausblenden`,
    whileFiltering: 'Beim Filtern stehen alle Treffer aufgeklappt',
    hiddenTwo: '2 unterstellte Stellen ausgeblendet',
    hiddenOne: '1 unterstellte Stellen ausgeblendet',
    context: 'Führungskraft eines Treffers',
    filterHiddenOne: '1 Stelle durch Filter ausgeblendet',
    filterHiddenSix: '6 Stellen durch Filter ausgeblendet',
    dropFill: 'Loslassen: Stelle besetzen oder unterstellen',
    dropPerson: 'Loslassen: Person auf diese Stelle setzen',
    dropPool: 'Loslassen: Person aus dem Pool auf diese Stelle setzen',
    dropTop: 'Hier ablegen: oberste Ebene (ohne Führungskraft)',
    hintMove: 'Kacheln per Drag & Drop umhängen.',
    hintViewOnly: 'Nur zur Ansicht.',
    emptyNone: 'Noch keine Stellen. Mit „Neue Stelle“ beginnen.',
    emptyNoMatch: 'Keine Stelle erfüllt Suche und Filter.',
    outsideSuffix: ' (außerhalb BR-Zuständigkeit)',
  },
  en: {
    vacant: 'Vacant',
    shared: 'Shared position (2 persons)',
    capacityTag: '[Capacity 1.0 FTE]',
    capacityTitle: 'Capacity of the position in FTE (at most 1.0); several persons can share the position',
    fteTag: '[0.6 FTE]',
    fteTitle: 'Position share in FTE (1.0 = full-time)',
    withinBr: 'Frankfurt am Main – within works council (BR) jurisdiction',
    outsideBr: 'Paris – outside works council (BR) jurisdiction',
    internal: 'Internal',
    external: 'External',
    gradeLabel: (id) => `Grade of ${id}`,
    gradeTitle: 'Grade',
    personnelNumber: (number) => `Personnel number ${number}`,
    occupants: (id) => `Occupants of ${id}`,
    dragTitle: 'Drag the person onto a position with free capacity or into the pool',
    betaRow: ['•', 'Beta', '[b10002]', '· 60% (0.6 FTE)'],
    etaRow: ['•', 'Eta', '· 40% (0.4 FTE)', 'EXT'],
    releaseLabel: 'Release Eta from position P002',
    releaseTitle: 'Release the person from the position (pool or departure); the other occupant remains',
    partVacancy: '• [Part-vacancy: 40% / 0.4 FTE open]',
    overbooked: '⚠ Over-occupancy: 140% (1.4 FTE) against a capacity of 100% – No. 6 Competence Regulations (Kompetenzordnung)',
    suggestions: 'Staffing proposals for P003',
    suggestionTitle: 'Staffing proposal (§ 613a BGB): the position stays vacant until the proposal is accepted',
    suggestionRows: [
      '💡 Proposal (§ 613a): Gamma [b10003] · 100%',
      '💡 Proposal (§ 613a): Kappa · 50% · external',
      '💡 Proposal (§ 613a): b10009 · 50%',
    ],
    acceptLabel: 'Accept proposal',
    acceptAria: 'Accept proposal Gamma for position P003',
    acceptTitle: 'Place the proposed person on this position; the person leaves Pool 1 or Pool 2',
    fillVacantAria: 'Fill vacant position P003 with an existing person',
    fillVacant: 'Fill with existing person',
    fillPartAria: 'Fill the part-vacancy of position P004 with an existing person',
    fillPart: 'Fill part-vacancy',
    governanceTwo: [
      'Bank governance, 2 notes: Warning: Neutral finding A [Ref 6]\nNote: Neutral note B [Ref 5]',
      'Bank governance (non-blocking)\nWarning: Neutral finding A [Ref 6]\nNote: Neutral note B [Ref 5]',
    ],
    governanceOne: 'Bank governance, 1 note: Note: Neutral note B [Ref 5]',
    focus: [(id) => `Focus on the sub-tree of ${id}`, 'Focus on sub-tree'],
    add: [(id) => `New position under ${id}`, 'New subordinate position'],
    edit: [(id) => `Edit ${id}`, 'Edit'],
    remove: [(id) => `Remove ${id}`, 'Remove position'],
    show: (id) => `Show subordinate positions of ${id}`,
    hide: (id) => `Hide subordinate positions of ${id}`,
    whileFiltering: 'While filtering, all matches are expanded',
    hiddenTwo: '2 subordinate positions hidden',
    hiddenOne: '1 subordinate position hidden',
    context: 'Manager of a match',
    filterHiddenOne: '1 position hidden by filter',
    filterHiddenSix: '6 positions hidden by filter',
    dropFill: 'Drop: fill the position or place beneath it',
    dropPerson: 'Drop: place the person on this position',
    dropPool: 'Drop: place the person from the pool on this position',
    dropTop: 'Drop here: top level (without manager)',
    hintMove: 'Drag and drop tiles to move them.',
    hintViewOnly: 'View only.',
    emptyNone: 'No positions yet. Start with “New position”.',
    emptyNoMatch: 'No position matches the search and filter.',
    outsideSuffix: ' (outside works council jurisdiction)',
  },
  fr: {
    vacant: 'Vacant',
    shared: 'Poste partagé (2 personnes)',
    capacityTag: '[Capacité 1,0\u00A0ETP]',
    capacityTitle: 'Capacité du poste en ETP (au maximum 1,0)\u00A0; plusieurs personnes peuvent se partager le poste',
    fteTag: '[0,6\u00A0ETP]',
    fteTitle: 'Quote-part du poste en ETP (1,0 = temps plein)',
    withinBr: 'Francfort-sur-le-Main – relève de la compétence du comité d’entreprise (BR)',
    outsideBr: 'Paris – hors compétence du comité d’entreprise (BR)',
    internal: 'Interne',
    external: 'Externe',
    gradeLabel: (id) => `Grade de ${id}`,
    gradeTitle: 'Grade',
    personnelNumber: (number) => `Matricule ${number}`,
    occupants: (id) => `Occupants de ${id}`,
    dragTitle: 'Déplacez la personne par glisser-déposer sur un poste à capacité libre ou dans le pool',
    betaRow: ['•', 'Beta', '[b10002]', '· 60\u00A0% (0,6\u00A0ETP)'],
    etaRow: ['•', 'Eta', '· 40\u00A0% (0,4\u00A0ETP)', 'EXT'],
    releaseLabel: 'Détacher Eta du poste P002',
    releaseTitle: 'Détacher la personne du poste (pool ou départ)\u00A0; l’autre occupant reste',
    partVacancy: '• [Vacance partielle\u00A0: 40\u00A0% / 0,4\u00A0ETP libre]',
    overbooked:
      '⚠ Sur-occupation\u00A0: 140\u00A0% (1,4\u00A0ETP) pour une capacité de 100\u00A0% – Point 6 du règlement des compétences (Kompetenzordnung)',
    suggestions: 'Propositions d’affectation pour P003',
    suggestionTitle: 'Proposition d’affectation (§ 613a BGB)\u00A0: le poste reste vacant tant que la proposition n’est pas acceptée',
    suggestionRows: [
      '💡 Proposition (§ 613a)\u00A0: Gamma [b10003] · 100\u00A0%',
      '💡 Proposition (§ 613a)\u00A0: Kappa · 50\u00A0% · externe',
      '💡 Proposition (§ 613a)\u00A0: b10009 · 50\u00A0%',
    ],
    acceptLabel: 'Accepter la proposition',
    acceptAria: 'Accepter la proposition Gamma pour le poste P003',
    acceptTitle: 'Placer la personne proposée sur ce poste\u00A0; elle disparaît du Pool 1 ou du Pool 2',
    fillVacantAria: 'Pourvoir le poste vacant P003 avec une personne existante',
    fillVacant: 'Pourvoir avec une personne existante',
    fillPartAria: 'Pourvoir la vacance partielle du poste P004 avec une personne existante',
    fillPart: 'Pourvoir la vacance partielle',
    governanceTwo: [
      'Gouvernance bancaire, 2 remarques\u00A0: Avertissement\u00A0: Neutral finding A [Ref 6]\nRemarque\u00A0: Neutral note B [Ref 5]',
      'Gouvernance bancaire (non bloquant)\nAvertissement\u00A0: Neutral finding A [Ref 6]\nRemarque\u00A0: Neutral note B [Ref 5]',
    ],
    governanceOne: 'Gouvernance bancaire, 1 remarque\u00A0: Remarque\u00A0: Neutral note B [Ref 5]',
    focus: [(id) => `Cibler le sous-arbre de ${id}`, 'Cibler le sous-arbre'],
    add: [(id) => `Nouveau poste sous ${id}`, 'Nouveau poste subordonné'],
    edit: [(id) => `Modifier ${id}`, 'Modifier'],
    remove: [(id) => `Retirer ${id}`, 'Retirer le poste'],
    show: (id) => `Afficher les postes subordonnés de ${id}`,
    hide: (id) => `Masquer les postes subordonnés de ${id}`,
    whileFiltering: 'Pendant le filtrage, tous les résultats sont dépliés',
    hiddenTwo: '2 postes subordonnés masqués',
    hiddenOne: '1 poste subordonné masqué',
    context: 'Supérieur hiérarchique d’un résultat',
    filterHiddenOne: '1 poste masqué par le filtre',
    filterHiddenSix: '6 postes masqués par le filtre',
    dropFill: 'Relâcher\u00A0: pourvoir le poste ou placer sous celui-ci',
    dropPerson: 'Relâcher\u00A0: placer la personne sur ce poste',
    dropPool: 'Relâcher\u00A0: placer la personne du pool sur ce poste',
    dropTop: 'Déposer ici\u00A0: niveau supérieur (sans supérieur hiérarchique)',
    hintMove: 'Déplacez les tuiles par glisser-déposer.',
    hintViewOnly: 'Lecture seule.',
    emptyNone: 'Aucun poste pour l’instant. Commencez par «\u00A0Nouveau poste\u00A0».',
    emptyNoMatch: 'Aucun poste ne correspond à la recherche et au filtre.',
    outsideSuffix: ' (hors compétence du BR)',
  },
}

describe('OrgTreeView: Sprache der Oberfläche', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  const calls = {
    onAdd: vi.fn(),
    onEdit: vi.fn(),
    onRemove: vi.fn(),
    onFill: vi.fn(),
    onAcceptSuggestion: vi.fn(),
    onReleaseOccupant: vi.fn(),
    onGradeChange: vi.fn(),
    onFocus: vi.fn(),
    onCollapsedChange: vi.fn(),
  }
  const describeFindings = vi.fn((finding: DiffFinding, locale: Locale) => describeFinding(finding, IST_INDEX, SOLL_INDEX, locale))

  beforeEach(() => {
    for (const callback of [...Object.values(calls), describeFindings]) callback.mockClear()
  })

  /** Bearbeiten mit Besetzen und Pool; `draggedPerson`: Index der Person, die gerade aus dem Pool gezogen wird */
  const editing = (draggedPerson: number | null = null): TreeEditing => ({
    gradeOptions: [9, 11, 14],
    canMove: () => true,
    onMove: noop,
    onGradeChange: calls.onGradeChange,
    onEdit: calls.onEdit,
    onAdd: calls.onAdd,
    onRemove: calls.onRemove,
    fill: { canFill: () => true, onDropOnVacancy: noop, onFill: calls.onFill, onAcceptSuggestion: calls.onAcceptSuggestion },
    pool: { draggedPerson, canAssign: () => true, onDropPerson: noop, onDragNode: noop, onReleaseOccupant: calls.onReleaseOccupant },
  })

  type Props = ComponentProps<typeof OrgTreeView>

  const tree = (extra: Partial<Props> = {}) => (
    <OrgTreeView
      tree={NEUTRAL_SOLL}
      departments={DEPARTMENTS}
      findingsByNode={SOLL_FINDINGS}
      describe={describeFindings}
      governanceByNode={GOVERNANCE}
      collapsed={NOT_COLLAPSED}
      onCollapsedChange={calls.onCollapsedChange}
      {...extra}
    />
  )

  /** Deutsch ohne Sprachwahl (wie bisher), Englisch und Französisch mit `I18nProvider`; `key`: Der Provider übernimmt die Sprache nur beim Start. */
  const show = (locale: Locale, extra: Partial<Props> = {}) =>
    act(() =>
      root.render(
        locale === 'de' ? (
          tree(extra)
        ) : (
          <I18nProvider key={locale} locale={locale} storage={null}>
            {tree(extra)}
          </I18nProvider>
        ),
      ),
    )

  const tile = (id: string) => container.querySelector<HTMLElement>(`[data-node-id="${id}"]`)!
  const nameOf = (id: string) => tile(id).querySelector('span.text-sm')?.textContent
  const rows = (id: string, label: string) => [...tile(id).querySelectorAll<HTMLElement>(`ul[aria-label="${label}"] > li`)]
  const spans = (element: Element) => [...element.querySelectorAll('span')].map((span) => span.textContent)
  const button = (id: string, label: string) => tile(id).querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
  const titled = (id: string, title: string) => tile(id).querySelector<HTMLElement>(`[title="${title}"]`)
  const badges = (id: string) => [...tile(id).querySelectorAll<HTMLElement>('li')].filter((item) => item.className.includes('ring-inset'))
  const subtitle = (id: string) => tile(id).querySelector('p')?.textContent
  const hintLine = () => container.querySelector('div.h-8')?.textContent

  /** Keine Sprache hat deutsche Reste; im Deutschen findet der Prüfer dagegen deutsche Textbausteine (er ist nicht blind). */
  const expectLanguage = (locale: Locale) => {
    if (locale === 'de') expect(countGermanFragments(container)).toBeGreaterThan(0)
    else expectNoGerman(container, locale)
  }

  describe.each(LOCALES)('in der Sprache %s', (locale) => {
    const x = EXPECTED[locale]

    it('beschriftet die Kopfzeile einer geteilten Stelle: Name, Kapazität, Standort, Noten und Besetzung', () => {
      show(locale, { editing: editing() })

      expect(nameOf('P002')).toBe(x.shared)
      expect(titled('P002', x.capacityTitle)?.textContent).toBe(x.capacityTag)
      expect(titled('P002', x.withinBr)?.textContent).toBe('FRA')
      expect(titled('P002', x.internal)?.textContent).toBe('INT')
      expect(tile('P002').querySelector('select')?.getAttribute('aria-label')).toBe(x.gradeLabel('P002'))
      expect(tile('P002').querySelector('select')?.title).toBe(x.gradeTitle)

      const persons = rows('P002', x.occupants('P002'))
      expect(persons.map((person) => spans(person))).toEqual([x.betaRow, x.etaRow])
      expect(persons.map((person) => person.title)).toEqual([x.dragTitle, x.dragTitle])
      expect(persons[0].querySelector(`[title="${x.personnelNumber('b10002')}"]`)?.textContent).toBe('[b10002]')
      const release = persons[1].querySelector('button')!
      expect(release.getAttribute('aria-label')).toBe(x.releaseLabel)
      expect(release.title).toBe(x.releaseTitle)
      act(() => release.click())
      expect(calls.onReleaseOccupant).toHaveBeenLastCalledWith('P002', 1)
      expectLanguage(locale)
    })

    it('beschriftet Standort, Personalnummer und Status einzelner Stellen', () => {
      show(locale)

      expect(titled('P006', x.outsideBr)?.textContent).toBe('PAR')
      expect(titled('P007', x.personnelNumber('b10007'))?.textContent).toBe(nameOf('P007'))
      expect(tile('P007').querySelector('.font-mono.text-slate-400')?.textContent).toBe('[b10007]')
      expect(titled('P007', x.external)?.textContent).toBe('EXT')
    })

    it('beschriftet Vakanz, Besetzungsvorschläge und das Besetzen', () => {
      show(locale, { editing: editing() })

      expect(nameOf('P003')).toBe(x.vacant)
      const proposals = rows('P003', x.suggestions)
      expect(proposals.map((proposal) => proposal.firstElementChild?.textContent)).toEqual(x.suggestionRows)
      expect(proposals.map((proposal) => proposal.title)).toEqual(proposals.map(() => x.suggestionTitle))
      const accept = proposals[0].querySelector('button')!
      expect(accept.textContent).toBe(x.acceptLabel)
      expect(accept.getAttribute('aria-label')).toBe(x.acceptAria)
      expect(accept.title).toBe(x.acceptTitle)
      act(() => accept.click())
      expect(calls.onAcceptSuggestion).toHaveBeenLastCalledWith('P003', 0)

      const fill = button('P003', x.fillVacantAria)
      expect(fill.textContent).toBe(x.fillVacant)
      act(() => fill.click())
      expect(calls.onFill).toHaveBeenLastCalledWith('P003')
      expectLanguage(locale)
    })

    it('beschriftet Teilvakanz und Überbelegung mit Anteilen in der Schreibweise der Sprache', () => {
      show(locale, { editing: editing() })

      expect(titled('P004', x.fteTitle)?.textContent).toBe(x.fteTag)
      expect(titled('P004', x.capacityTitle)?.textContent).toBe(x.capacityTag)
      expect(rows('P004', x.occupants('P004')).map((item) => item.textContent)).toEqual([x.partVacancy])
      const fillPart = button('P004', x.fillPartAria)
      expect(fillPart.textContent).toBe(x.fillPart)
      act(() => fillPart.click())
      expect(calls.onFill).toHaveBeenLastCalledWith('P004')

      const alert = tile('P012').querySelector('[role="alert"]')
      expect(alert?.textContent).toBe(x.overbooked)
      expectLanguage(locale)
    })

    it('beschreibt Prüfpunkte in der Sprache: Badge, Tooltip und „außerhalb der BR-Zuständigkeit“', () => {
      show(locale)

      const higher = describeFinding(SOLL_FINDINGS.get('P005')![0], IST_INDEX, SOLL_INDEX, locale)
      expect(badges('P005').map((badge) => [badge.textContent, badge.title])).toEqual([[higher.badge, higher.assessment]])

      const outside = describeFinding(SOLL_FINDINGS.get('P006')![0], IST_INDEX, SOLL_INDEX, locale)
      expect(SOLL_FINDINGS.get('P006')![0].brRelevant).toBe(false)
      expect(badges('P006').map((badge) => [badge.textContent, badge.title])).toEqual([
        [`${outside.measure}${x.outsideSuffix}`, `${outside.before} → ${outside.after}`],
      ])

      // Der Tooltip beginnt mit Person und Personalnummer: Nutzerdaten, in jeder Sprache gleich.
      expect(badges('P007')[0].title.startsWith('Theta [b10007] – ')).toBe(true)

      // Die Komponente fragt die Beschreibung in der Sprache der Oberfläche ab.
      expect(describeFindings).toHaveBeenCalled()
      expect(describeFindings.mock.calls.every(([, language]) => language === locale)).toBe(true)
    })

    it('beschreibt jeden Prüfpunkt genau einmal je Darstellung', () => {
      show(locale, { editing: editing() })

      const total = [...SOLL_FINDINGS.values()].reduce((sum, findings) => sum + findings.length, 0)
      expect(describeFindings).toHaveBeenCalledTimes(total)
    })

    it('zeigt Befunde zur Kompetenzordnung mit dem Gewicht in der Sprache', () => {
      show(locale)

      const two = tile('P012').querySelector('[role="img"]')!
      expect([two.getAttribute('aria-label'), two.getAttribute('title')]).toEqual(x.governanceTwo)
      expect(tile('P005').querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(x.governanceOne)
    })

    it('beschriftet die Aktionen an der Kachel und ruft sie auf', () => {
      show(locale, { editing: editing(), onFocus: calls.onFocus, focusRootId: 'P001' })

      // An der Wurzel des Fokus und an Stellen ohne Unterstellte gibt es die Schaltfläche nicht.
      expect(button('P001', x.focus[0]('P001'))).toBeNull()
      expect(button('P002', x.focus[0]('P002'))).toBeNull()
      const focus = button('P005', x.focus[0]('P005'))
      expect(focus.title).toBe(x.focus[1])
      act(() => focus.click())
      expect(calls.onFocus).toHaveBeenLastCalledWith('P005')

      for (const [[label, title], callback] of [
        [x.add, calls.onAdd],
        [x.edit, calls.onEdit],
        [x.remove, calls.onRemove],
      ] as const) {
        const action = button('P002', label('P002'))
        expect(action.title).toBe(title)
        act(() => action.click())
        expect(callback).toHaveBeenLastCalledWith('P002')
      }
    })

    it('wählt den Grade in der Sprache der Oberfläche und meldet die Änderung', () => {
      show(locale, { editing: editing() })

      const select = tile('P005').querySelector<HTMLSelectElement>('select')!
      expect([...select.options].map((option) => option.textContent)).toEqual(['G –', 'G9', 'G11', 'G14'])
      act(() => {
        select.value = '14'
        select.dispatchEvent(new Event('change', { bubbles: true }))
      })
      expect(calls.onGradeChange).toHaveBeenLastCalledWith('P005', 14)
    })

    it('klappt Äste auf und zu und nennt die ausgeblendeten Stellen', () => {
      show(locale, { collapsed: new Set(['P005']) })

      const toggle = tile('P005').querySelector<HTMLButtonElement>('button[aria-expanded]')!
      expect(toggle.getAttribute('aria-label')).toBe(x.show('P005'))
      expect(toggle.getAttribute('aria-expanded')).toBe('false')
      expect(subtitle('P005')).toBe(`Role P005 · Unit X · ${x.hiddenTwo}`)
      act(() => toggle.click())
      expect(calls.onCollapsedChange).toHaveBeenLastCalledWith(new Set())

      show(locale, { collapsed: new Set(['P009']) })
      expect(subtitle('P009')).toBe(`Role L · Unit X · ${x.hiddenOne}`)

      show(locale)
      const open = tile('P001').querySelector<HTMLButtonElement>('button[aria-expanded]')!
      expect(open.getAttribute('aria-label')).toBe(x.hide('P001'))
      act(() => open.click())
      expect(calls.onCollapsedChange).toHaveBeenLastCalledWith(new Set(['P001']))
    })

    it('zeigt unter Suche und Filter Treffer, Führungskräfte als Kontext und die Zahl der ausgeblendeten Stellen', () => {
      show(locale, { filter: MU_FILTER })

      expect(subtitle('P001')).toBe(`Role A · Unit X · ${x.context} · ${x.filterHiddenSix}`)
      expect(subtitle('P005')).toBe(`Role P005 · Unit X · ${x.context}`)
      expect(subtitle('P010')).toBe('Role P010 · Unit X')
      const toggle = tile('P001').querySelector<HTMLButtonElement>('button[aria-expanded]')!
      expect(toggle.disabled).toBe(true)
      expect(toggle.title).toBe(x.whileFiltering)
      expectLanguage(locale)

      show(locale, { filter: HIDE_ONE })
      expect(subtitle('P001')).toBe(`Role A · Unit X · ${x.filterHiddenOne}`)
    })

    it('zeigt Hinweise über dem Baum und die leeren Zustände', () => {
      show(locale)
      expect(hintLine()).toBe(x.hintViewOnly)
      show(locale, { editing: editing() })
      expect(hintLine()).toBe(x.hintMove)

      const emptyText = () => container.querySelector('p.text-center')?.textContent
      show(locale, { tree: [] })
      expect(emptyText()).toBe(x.emptyNone)
      show(locale, { filter: NO_MATCH })
      expect(emptyText()).toBe(x.emptyNoMatch)
      expectLanguage(locale)
      // Einen Text des Aufrufers übernimmt die Komponente unverändert.
      show(locale, { tree: [], emptyText: 'Neutral text', hint: 'Neutral hint' })
      expect(emptyText()).toBe('Neutral text')
      expect(hintLine()).toBe('Neutral hint')
    })

    it('zeigt beim Ziehen, wohin sich die Kachel, die Person oder die Person aus dem Pool ablegen lässt', () => {
      show(locale, { editing: editing() })

      act(() => {
        tile('P004').dispatchEvent(dragEvent('dragstart'))
      })
      expect(hintLine()).toBe(x.dropTop)
      act(() => {
        tile('P003').dispatchEvent(dragEvent('dragover'))
      })
      expect(tile('P003').textContent).toContain(x.dropFill)
      act(() => {
        document.body.dispatchEvent(dragEvent('dragend'))
      })
      expect(hintLine()).toBe(x.hintMove)

      act(() => {
        rows('P002', x.occupants('P002'))[0].dispatchEvent(dragEvent('dragstart'))
      })
      act(() => {
        tile('P003').dispatchEvent(dragEvent('dragover'))
      })
      expect(tile('P003').textContent).toContain(x.dropPerson)
      expectLanguage(locale)
      act(() => {
        document.body.dispatchEvent(dragEvent('dragend'))
      })

      show(locale, { editing: editing(0) })
      act(() => {
        tile('P003').dispatchEvent(dragEvent('dragover'))
      })
      expect(tile('P003').textContent).toContain(x.dropPool)
    })

    it('zeigt in keinem Zustand Text einer anderen Sprache', () => {
      const states: Partial<Props>[] = [
        {},
        { editing: editing(), onFocus: calls.onFocus, focusRootId: 'P001', collapsed: new Set(['P005']) },
        { editing: editing(), showRootDrop: false },
        { filter: MU_FILTER },
        { filter: HIDE_ONE },
        { filter: NO_MATCH },
        { tree: [], editing: editing() },
      ]
      for (const state of states) {
        show(locale, state)
        expectLanguage(locale)
      }
    })
  })

  it('zeigt auf Deutsch mit ausdrücklicher Sprachwahl dasselbe wie ohne', () => {
    show('de', { editing: editing(), onFocus: calls.onFocus, collapsed: new Set(['P005']) })
    const german = container.innerHTML
    act(() =>
      root.render(
        <I18nProvider locale="de" storage={null}>
          {tree({ editing: editing(), onFocus: calls.onFocus, collapsed: new Set(['P005']) })}
        </I18nProvider>,
      ),
    )

    expect(container.innerHTML).toBe(german)
    expect(german).toContain('Geteilte Stelle (2 Personen)')
  })

  it('zeigt am Besetzungsvorschlag den Stand des Übergangs und sperrt „Vorschlag übernehmen“ bei einem Widerspruch', () => {
    const base = editing()
    /** Gamma offen, Kappa mit Widerspruch, die Person nur mit Personalnummer ohne Stand */
    const suggestionStatus = (person: PositionOccupant): StatusView | null =>
      person.name === 'Gamma'
        ? { text: 'Bank SE: Offen – Widerspruch noch möglich', title: 'Stand', tone: 'info', blocked: false }
        : person.name === 'Kappa'
          ? { text: 'Bank SE: Widerspruch § 613a Abs. 6 – bleibt bei der Bank SE', title: 'Stand', tone: 'blocked', blocked: true }
          : null
    show('de', { editing: { ...base, fill: { ...base.fill!, suggestionStatus } } })

    const proposals = rows('P003', EXPECTED.de.suggestions)
    expect(proposals.map((proposal) => proposal.querySelector('span.basis-full')?.textContent)).toEqual([
      'Bank SE: Offen – Widerspruch noch möglich',
      'Bank SE: Widerspruch § 613a Abs. 6 – bleibt bei der Bank SE',
      undefined,
    ])
    const [open, blocked, plain] = proposals.map((proposal) => proposal.querySelector('button')!)
    expect([open.disabled, blocked.disabled, plain.disabled]).toEqual([false, true, false])
    expect(blocked.title).toBe(
      'Widerspruch erfasst (§ 613a Abs. 6 BGB): Die Person bleibt bei der Bank SE und kann diese Stelle nicht besetzen',
    )
    expect(open.title).toBe(EXPECTED.de.acceptTitle)
  })
})
