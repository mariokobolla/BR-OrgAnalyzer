// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { LOCALES, type Locale } from '../i18n/locale.ts'
import { MESSAGES, type Messages } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import type { OrgTree, UnitTags } from '../types.ts'
import { buildLargeOrg } from '../utils/largeOrg.ts'
import { buildTree, type NodeRecord } from '../utils/treeEdit.ts'
import { EXPLORER_ROW_HEIGHT, OrgExplorer } from './OrgExplorer.tsx'

/**
 * OrgExplorer in Deutsch, Englisch und Französisch. Die Daten sind neutral („Role Alpha“, „Unit Beta“, „Person 2“), damit in
 * der Darstellung nur das Wörterbuch spricht; Namen und Bezeichnungen bleiben als Eingaben in jeder Sprache stehen.
 */

type Props = ComponentProps<typeof OrgExplorer>

const record = (id: string, managerId: string | null, name: string, patch: Partial<NodeRecord> = {}): NodeRecord => ({
  id,
  name,
  title: 'Clerk',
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
 * IST: P001 (Role Alpha) mit den Einheiten P010 (darunter die Einheit P020) und P030; P100 steht als Einzelstelle auf der
 * obersten Ebene. In P010: P012 arbeitet 60 %, P013 teilen sich zwei Personen (60 % + 40 %), P014 ist vakant, P015 extern.
 * Einheiten: P001, P010, P020, P030. Köpfe über FTE (Teilzeitüberhang): P001, P010 und P020, nicht P030.
 */
const ORG = organisation([
  record('P001', null, 'Person 1', { title: 'Role Alpha', department: 'Unit Alpha' }),
  record('P010', 'P001', 'Person 2', { title: 'Role Beta', department: 'Unit Beta' }),
  record('P011', 'P010', 'Person 3'),
  record('P012', 'P010', 'Person 4', { fte: 0.6 }),
  record('P013', 'P010', 'Person 5a / Person 5b', {
    occupants: [
      { name: 'Person 5a', personnelNumber: 'n51', fte: 0.6, isInternal: true },
      { name: 'Person 5b', personnelNumber: 'n52', fte: 0.4, isInternal: true },
    ],
  }),
  record('P014', 'P010', ''),
  record('P015', 'P010', 'External 1', { isInternal: false }),
  record('P020', 'P010', 'Person 6', { title: 'Role Gamma', department: 'Unit Gamma' }),
  record('P021', 'P020', 'Person 7'),
  record('P022', 'P020', 'Person 8', { fte: 0.5 }),
  record('P030', 'P001', 'Person 9', { title: 'Role Delta', department: 'Unit Delta' }),
  record('P031', 'P030', 'Person 10'),
  record('P032', 'P030', 'Person 11'),
  record('P100', null, 'Person 12', { title: 'Role Omega' }),
])

/** SOLL: P030 hat keine Unterstellten mehr und ist damit keine Einheit; P010 behält nur eine Person und eine Vakanz. */
const SOLL = organisation([
  record('P001', null, 'Person 1', { title: 'Role Alpha', department: 'Unit Alpha' }),
  record('P010', 'P001', 'Person 2', { title: 'Role Beta', department: 'Unit Beta' }),
  record('P011', 'P010', 'Person 3'),
  record('P014', 'P010', ''),
  record('P030', 'P001', 'Person 9', { title: 'Role Delta' }),
])

/**
 * P001: eigene Triage Bank SE und eigener Reifegrad 3; P010: eigene Triage Käufer (Reifegrad 3 geerbt); P020: beides geerbt;
 * P030: Triage von P001 geerbt, eigener Reifegrad 4 (eingefroren); P100: ohne Angabe (Standard).
 */
const TAGS: UnitTags = {
  P001: { perimeter: 'retained', stage: 3 },
  P010: { perimeter: 'carveout' },
  P030: { stage: 4 },
}

const callbacks = { onSetTags: vi.fn(), onFocus: vi.fn(), onSeedTom: vi.fn(), onSideChange: vi.fn() }

describe('OrgExplorer: Baumgitter, Roll-up, Triage und Reifegrad', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    for (const callback of Object.values(callbacks)) callback.mockReset()
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.restoreAllMocks()
  })

  const explorer = (overrides: Partial<Props> = {}) => (
    <OrgExplorer ist={ORG} soll={SOLL} tags={TAGS} {...callbacks} {...overrides} />
  )

  /** Deutsch ohne Sprachwahl (wie in den übrigen Komponenten), Englisch und Französisch mit `I18nProvider`. */
  const show = (overrides: Partial<Props> = {}, locale: Locale = 'de') =>
    act(() =>
      root.render(
        locale === 'de' ? (
          explorer(overrides)
        ) : (
          <I18nProvider key={locale} locale={locale} storage={null}>
            {explorer(overrides)}
          </I18nProvider>
        ),
      ),
    )

  const grid = () => container.querySelector<HTMLElement>('[role="treegrid"]')!
  const rows = () => [...container.querySelectorAll<HTMLElement>('[role="treegrid"] [role="row"][data-row-id]')]
  const rowIds = () => rows().map((row) => row.dataset.rowId)
  const rowOf = (id: string) => rows().find((row) => row.dataset.rowId === id)!
  const cellsOf = (id: string) => [...rowOf(id).querySelectorAll<HTMLElement>('[role="gridcell"], [role="rowheader"]')]
  /** 0 Auswahl, 1 Einheit, 2 eigene FTE, 3 eigene Köpfe, 4 FTE kaskadiert, 5 Köpfe kaskadiert, 6 Triage, 7 Reifegrad, 8 Aktionen */
  const cellText = (id: string, column: number) => cellsOf(id)[column].textContent
  const perimeterSelect = (id: string) => rowOf(id).querySelectorAll('select')[0]
  const stageSelect = (id: string) => rowOf(id).querySelectorAll('select')[1]
  const checkbox = (id: string) => rowOf(id).querySelector<HTMLInputElement>('input[type="checkbox"]')!
  const button = (label: string) => [...container.querySelectorAll<HTMLButtonElement>('button')].find((candidate) => candidate.textContent === label)!
  const statuses = () => [...container.querySelectorAll('[role="status"]')].map((element) => element.textContent)
  const activeRowId = () => document.getElementById(grid().getAttribute('aria-activedescendant') ?? '')?.dataset.rowId

  const press = (key: string, init: KeyboardEventInit = {}, target: Element = grid()) =>
    act(() => void target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })))

  const changeSelect = (select: HTMLSelectElement, value: string) =>
    act(() => {
      select.value = value
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })

  const type = (input: HTMLInputElement, value: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })

  const searchInput = () => container.querySelector<HTMLInputElement>('input[type="search"]')!
  const leavesToggle = () => container.querySelector<HTMLInputElement>('label input[type="checkbox"]')!

  describe('Aufbau (Deutsch)', () => {
    it('zeigt die Einheiten als Baumgitter mit Ebene, Aufklappzustand und Zeilenindex für Screenreader', () => {
      show({ soll: undefined })

      expect(grid().getAttribute('aria-label')).toBe('Organisationseinheiten mit Roll-up, Triage und Reifegrad')
      // Fünf Zeilen plus Kopfzeile; mehrfach auswählbar, solange sich das IST bearbeiten lässt
      expect(grid().getAttribute('aria-rowcount')).toBe('6')
      expect(grid().getAttribute('aria-multiselectable')).toBe('true')
      expect(rowIds()).toEqual(['P001', 'P010', 'P020', 'P030', 'P100'])
      expect(rows().map((row) => row.getAttribute('aria-level'))).toEqual(['1', '2', '3', '2', '1'])
      expect(rows().map((row) => row.getAttribute('aria-expanded'))).toEqual(['true', 'true', null, null, null])
      expect(rows().map((row) => row.getAttribute('aria-rowindex'))).toEqual(['2', '3', '4', '5', '6'])
      expect(rows().map((row) => `${row.getAttribute('aria-posinset')}/${row.getAttribute('aria-setsize')}`)).toEqual([
        '1/2',
        '1/2',
        '1/1',
        '2/2',
        '2/2',
      ])
      expect(rows().map((row) => row.getAttribute('aria-selected'))).toEqual(['false', 'false', 'false', 'false', null])
      expect(container.querySelector('[role="row"][aria-rowindex="1"]')).not.toBeNull()
      expect([...container.querySelectorAll('[role="columnheader"]')].map((header) => header.textContent)).toEqual([
        'Auswahl',
        'Einheit',
        'Eigene FTE',
        'Eigene Köpfe',
        'FTE kaskadiert',
        'Köpfe kaskadiert',
        'Triage',
        'Reifegrad',
        'Aktionen',
      ])
    })

    it('rollt FTE und Köpfe je Einheit auf (eigene und kaskadierte Spalten)', () => {
      show({ soll: undefined })

      const values = (id: string) => [2, 3, 4, 5].map((column) => cellText(id, column))
      expect(values('P020')).toEqual(['2,5', '3', '2,5', '3'])
      // P010: eigene Stellen ohne die Untereinheit P020, im Teilbaum mit ihr
      expect(values('P010')).toEqual(['3,6', '5', '6,1', '8'])
      expect(values('P001')).toEqual(['1,0', '1', '10,1', '12'])
      expect(values('P030')).toEqual(['3,0', '3', '3,0', '3'])
      expect(values('P100')).toEqual(['1,0', '1', '1,0', '1'])
      expect(cellsOf('P010')[4].title).toBe('Stellen: 9')
    })

    it('warnt vor dem Teilzeitüberhang (mehr Köpfe als FTE) mit Zahlen im Tooltip', () => {
      show({ soll: undefined })

      const mark = (id: string) => rowOf(id).querySelector<HTMLElement>('[aria-label="Teilzeitüberhang"]')
      expect(['P001', 'P010', 'P020'].map((id) => mark(id) !== null)).toEqual([true, true, true])
      expect(['P030', 'P100'].map((id) => mark(id) !== null)).toEqual([false, false])
      expect(mark('P010')!.title).toBe(
        'Teilzeitüberhang: Die Köpfe (8) übersteigen die FTE (6,1). Das Arbeitsrecht (§ 111 BetrVG, § 17 KSchG) zählt Köpfe, nicht FTE.',
      )
    })

    it('zeigt Titel, Person, Abteilung, Standort und Grade der Einheit', () => {
      show({ soll: undefined })

      const unit = cellText('P010', 1)!
      for (const part of ['P010', 'Role Beta', 'Person 2', 'Unit Beta', 'FRA', 'G9']) expect(unit).toContain(part)
      // Die Abteilung von P020 steht eigen; P030 erbt nichts, hat aber eine eigene
      expect(cellText('P020', 1)).toContain('Unit Gamma')
    })

    it('zeigt Triage und Reifegrad: eigene Werte kräftig, geerbte und Standardwerte abgeblendet mit Herkunft', () => {
      show({ soll: undefined })

      expect(perimeterSelect('P001').value).toBe('retained')
      expect(stageSelect('P001').value).toBe('3')
      expect(perimeterSelect('P010').value).toBe('carveout')
      expect(stageSelect('P010').value).toBe('3')
      expect(perimeterSelect('P020').value).toBe('carveout')
      expect(perimeterSelect('P030').value).toBe('retained')
      expect(stageSelect('P030').value).toBe('4')

      const source = (id: string, column: 6 | 7) => cellsOf(id)[column].dataset.source
      expect([source('P001', 6), source('P010', 6), source('P020', 6), source('P030', 6)]).toEqual(['own', 'own', 'inherited', 'inherited'])
      expect([source('P001', 7), source('P010', 7), source('P020', 7), source('P030', 7)]).toEqual(['own', 'inherited', 'inherited', 'own'])
      expect(perimeterSelect('P020').title).toBe('Käufer § 613a (Carve-Out) · Geerbt von Einheit P010')
      expect(stageSelect('P020').title).toBe('3. BR-Ausschuss geprüft · Geerbt von Einheit P001')
      expect(perimeterSelect('P010').title).toContain('Eigene Triage dieser Einheit')
      // Ohne Herkunft ist der Tooltip der volle Wert: Das Feld kürzt lange Bezeichnungen
      expect(stageSelect('P001').title).toBe('3. BR-Ausschuss geprüft')

      // Die Optionen: nicht triagiert und die drei Stände; die vier Reifegrade
      expect([...perimeterSelect('P001').options].map((option) => option.textContent)).toEqual([
        'Nicht triagiert',
        'Bank SE (Retained / Out-of-Scope)',
        'Käufer § 613a (Carve-Out)',
        'Hybride Einheit (Split / Reorg & TSA)',
      ])
      expect([...stageSelect('P001').options].map((option) => option.textContent)).toEqual([
        '1. Baseline erfasst',
        '2. In Bearbeitung / TOM-Entwurf',
        '3. BR-Ausschuss geprüft',
        '4. Beschluss gefasst / Frozen',
      ])
    })

    it('zeigt bei Reifegrad 4 einen Schloss-Hinweis, sperrt aber nichts', () => {
      show({ soll: undefined })

      const lock = (id: string) => rowOf(id).querySelector<HTMLElement>('[aria-label="Eingefroren"]')
      expect(lock('P030')).not.toBeNull()
      expect(lock('P030')!.title).toContain('Reifegrad 4')
      expect(lock('P001')).toBeNull()
      expect(stageSelect('P030').disabled).toBe(false)
      expect(perimeterSelect('P030').disabled).toBe(false)
    })

    it('fasst die Organisation je Triage und je Reifegrad zusammen', () => {
      show({ soll: undefined })

      const summary = [...container.querySelectorAll('ul[aria-label="Perimeter-Übersicht"] li')].map((item) => item.textContent)
      expect(summary).toEqual([
        'Gesamt: Stellen 14 · FTE 11,1 · Köpfe 13',
        'Bank SE (Retained / Out-of-Scope): Stellen 4 · FTE 4,0 · Köpfe 4',
        'Käufer § 613a (Carve-Out): Stellen 9 · FTE 6,1 · Köpfe 8',
        'Hybride Einheit (Split / Reorg & TSA): Stellen 0 · FTE 0,0 · Köpfe 0',
        'Nicht triagiert: Stellen 1 · FTE 1,0 · Köpfe 1',
      ])
      expect([...container.querySelectorAll('ul[aria-label="Einheiten je Reifegrad"] li')].map((item) => item.textContent)).toEqual([
        '1. Baseline erfasst: 0',
        '2. In Bearbeitung / TOM-Entwurf: 0',
        '3. BR-Ausschuss geprüft: 3',
        '4. Beschluss gefasst / Frozen: 1',
      ])
    })

    it('zeigt eine Einzelstelle der obersten Ebene ohne Auswahlfelder, mit den Standardwerten', () => {
      show({ soll: undefined })

      expect(rowOf('P100').dataset.kind).toBe('leaf')
      expect(rowOf('P100').querySelector('select, input')).toBeNull()
      expect(cellText('P100', 1)).toContain('Einzelstelle')
      expect(cellText('P100', 6)).toBe('Nicht triagiert')
      expect(cellText('P100', 7)).toBe('1. Baseline erfasst')
      expect(cellsOf('P100')[7].dataset.source).toBe('default')
    })

    it('zeigt auf Wunsch die Einzelstellen: Vakanz, geteilte Stelle und Externe, ohne Auswahlfelder', () => {
      show({ soll: undefined })
      act(() => leavesToggle().click())

      expect(rowIds()).toEqual(['P001', 'P010', 'P011', 'P012', 'P013', 'P014', 'P015', 'P020', 'P021', 'P022', 'P030', 'P031', 'P032', 'P100'])
      expect(rowOf('P011').dataset.kind).toBe('leaf')
      expect(rowOf('P011').querySelector('select, input')).toBeNull()
      expect(rowOf('P011').getAttribute('aria-level')).toBe('3')
      expect(cellText('P013', 1)).toContain('Person 5a / Person 5b')
      expect([2, 3].map((column) => cellText('P013', column))).toEqual(['1,0', '2'])
      expect(cellText('P014', 1)).toContain('Vakant')
      expect([2, 3].map((column) => cellText('P014', column))).toEqual(['0,0', '0'])
      expect([2, 3].map((column) => cellText('P015', column))).toEqual(['0,0', '0'])
      // Die Einzelstelle zeigt die geerbte Triage und den geerbten Reifegrad
      expect(cellText('P011', 6)).toBe('Käufer § 613a (Carve-Out)')
      expect(cellText('P011', 7)).toBe('3. BR-Ausschuss geprüft')
      expect(grid().getAttribute('aria-rowcount')).toBe('15')
    })

    it('meldet für eine Einzelstelle keinen Fokus: Auf einen Teilbaum lässt sich nur eine Einheit fokussieren', () => {
      show({ soll: undefined })
      act(() => leavesToggle().click())

      expect(rowOf('P011').querySelector('button[aria-label^="Auf Teilbaum"]')).toBeNull()
      expect(rowOf('P010').querySelector('button[aria-label^="Auf Teilbaum"]')).not.toBeNull()
      act(() => cellsOf('P011')[1].querySelector<HTMLElement>('p')!.click())
      expect(activeRowId()).toBe('P011')
      press('Enter')
      expect(callbacks.onFocus).not.toHaveBeenCalled()
    })
  })

  describe('Auf- und Zuklappen', () => {
    it('klappt mit der Schaltfläche einer Einheit zu und wieder auf', () => {
      show({ soll: undefined })
      const toggle = () => rowOf('P010').querySelector<HTMLButtonElement>('button[aria-label^="Unterstellte"]')!

      expect(toggle().getAttribute('aria-label')).toBe('Unterstellte Einheiten von P010 ausblenden')
      act(() => toggle().click())
      expect(rowIds()).toEqual(['P001', 'P010', 'P030', 'P100'])
      expect(rowOf('P010').getAttribute('aria-expanded')).toBe('false')
      expect(toggle().getAttribute('aria-label')).toBe('Unterstellte Einheiten von P010 einblenden')
      expect(grid().getAttribute('aria-rowcount')).toBe('5')
      act(() => toggle().click())
      expect(rowIds()).toEqual(['P001', 'P010', 'P020', 'P030', 'P100'])
    })

    it('klappt mit „Alles zuklappen“ und „Alles aufklappen“ die ganze Organisation um', () => {
      show({ soll: undefined })

      act(() => button('Alles zuklappen').click())
      expect(rowIds()).toEqual(['P001', 'P100'])
      expect(rowOf('P001').getAttribute('aria-expanded')).toBe('false')
      act(() => button('Alles aufklappen').click())
      expect(rowIds()).toEqual(['P001', 'P010', 'P020', 'P030', 'P100'])
    })

    it('merkt sich den Zustand je Ansicht, beim Wechsel zwischen IST und SOLL geht nichts verloren', () => {
      show()
      act(() => button('Alles zuklappen').click())
      act(() => button('SOLL').click())
      expect(rowIds()).toEqual(['P001', 'P010'])
      act(() => button('IST').click())
      expect(rowIds()).toEqual(['P001', 'P100'])
    })
  })

  describe('Tastatur', () => {
    it('bewegt die Markierung mit den Pfeiltasten, Pos1, Ende und Bild hoch/runter (aria-activedescendant)', () => {
      show({ soll: undefined })
      act(() => grid().focus())

      expect(grid().tabIndex).toBe(0)
      expect(activeRowId()).toBe('P001')
      press('ArrowDown')
      press('ArrowDown')
      expect(activeRowId()).toBe('P020')
      expect(rowOf('P020').hasAttribute('data-active')).toBe(true)
      expect(rowOf('P001').hasAttribute('data-active')).toBe(false)
      press('ArrowUp')
      expect(activeRowId()).toBe('P010')
      press('End')
      expect(activeRowId()).toBe('P100')
      press('ArrowDown')
      expect(activeRowId()).toBe('P100')
      press('Home')
      expect(activeRowId()).toBe('P001')
      press('PageDown')
      expect(activeRowId()).toBe('P100')
      press('PageUp')
      expect(activeRowId()).toBe('P001')
    })

    it('klappt mit → auf und ← zu; sonst springt ← zur Zeile darüber und → zur ersten Zeile darunter', () => {
      show({ soll: undefined })
      press('ArrowDown')
      expect(activeRowId()).toBe('P010')

      press('ArrowLeft')
      expect(rowIds()).toEqual(['P001', 'P010', 'P030', 'P100'])
      expect(rowOf('P010').getAttribute('aria-expanded')).toBe('false')
      // Zugeklappt: ← geht zur Zeile darüber
      press('ArrowLeft')
      expect(activeRowId()).toBe('P001')
      press('ArrowDown')
      press('ArrowRight')
      expect(rowIds()).toEqual(['P001', 'P010', 'P020', 'P030', 'P100'])
      expect(activeRowId()).toBe('P010')
      // Aufgeklappt: → geht zur ersten Zeile darunter
      press('ArrowRight')
      expect(activeRowId()).toBe('P020')
      // Ohne Zeilen darunter tut → nichts, ← geht zur Elternzeile
      press('ArrowRight')
      expect(activeRowId()).toBe('P020')
      press('ArrowLeft')
      expect(activeRowId()).toBe('P010')
    })

    it('klappt mit Enter um; auf einer Zeile ohne Zeilen darunter meldet Enter den Fokus', () => {
      show({ soll: undefined })
      press('ArrowDown')

      press('Enter')
      expect(rowIds()).toEqual(['P001', 'P010', 'P030', 'P100'])
      press('Enter')
      expect(rowIds()).toEqual(['P001', 'P010', 'P020', 'P030', 'P100'])
      expect(callbacks.onFocus).not.toHaveBeenCalled()

      press('ArrowDown')
      press('Enter')
      expect(callbacks.onFocus).toHaveBeenCalledExactlyOnceWith('P020', 'ist')
    })

    it('klappt mit * alle Geschwister der markierten Zeile auf, aber nicht deren Untereinheiten', () => {
      show({ soll: undefined })
      act(() => leavesToggle().click())
      act(() => button('Alles zuklappen').click())
      expect(rowIds()).toEqual(['P001', 'P100'])

      press('ArrowRight')
      // Mit Einzelstellen haben beide Einheiten unter P001 Zeilen darunter und sind zu
      expect(rowIds()).toEqual(['P001', 'P010', 'P030', 'P100'])
      press('ArrowDown')
      expect(activeRowId()).toBe('P010')
      press('*')

      expect(rowOf('P010').getAttribute('aria-expanded')).toBe('true')
      expect(rowOf('P030').getAttribute('aria-expanded')).toBe('true')
      expect(rowIds()).toEqual(['P001', 'P010', 'P011', 'P012', 'P013', 'P014', 'P015', 'P020', 'P030', 'P031', 'P032', 'P100'])
      // P020 ist kein Geschwister von P010 und bleibt zu
      expect(rowOf('P020').getAttribute('aria-expanded')).toBe('false')
      // Ohne Geschwister mit Zeilen darunter ändert * nichts
      press('*')
      expect(rowIds()).toHaveLength(12)
    })

    it('wählt mit der Leertaste die markierte Einheit aus, mit Strg+A alle sichtbaren, und hebt die Auswahl mit Esc auf', () => {
      show({ soll: undefined })
      expect(statuses()).toEqual(['Keine Einheit ausgewählt'])

      press('ArrowDown')
      press(' ')
      expect(rowOf('P010').getAttribute('aria-selected')).toBe('true')
      expect(checkbox('P010').checked).toBe(true)
      expect(statuses()).toEqual(['1 Einheit ausgewählt'])
      press(' ')
      expect(statuses()).toEqual(['Keine Einheit ausgewählt'])

      press('a', { ctrlKey: true })
      // Vier Einheiten; die Einzelstelle P100 lässt sich nicht auswählen
      expect(statuses()).toEqual(['4 Einheiten ausgewählt'])
      expect(rowOf('P100').getAttribute('aria-selected')).toBeNull()
      press('Escape')
      expect(statuses()).toEqual(['Keine Einheit ausgewählt'])
      expect(checkbox('P001').checked).toBe(false)
    })

    it('lässt die Tasten in Auswahlfeldern in Ruhe und lässt nur die markierte Zeile mit Tab erreichen', () => {
      show({ soll: undefined })
      press('ArrowDown')

      const tabbable = [...container.querySelectorAll<HTMLElement>('[role="row"][data-row-id] [tabindex="0"]')]
      expect(tabbable.length).toBeGreaterThan(0)
      expect(new Set(tabbable.map((element) => element.closest('[role="row"]')!.getAttribute('data-row-id')))).toEqual(new Set(['P010']))
      expect(rowOf('P001').querySelector('[tabindex="0"]')).toBeNull()

      press('ArrowDown', {}, perimeterSelect('P010'))
      expect(activeRowId()).toBe('P010')
    })

    it('markiert die Zeile eines angeklickten Feldes, damit Tab dort weitergeht', () => {
      show({ soll: undefined })

      act(() => stageSelect('P030').focus())
      expect(activeRowId()).toBe('P030')
      expect(stageSelect('P030').tabIndex).toBe(0)
      expect(stageSelect('P001').tabIndex).toBe(-1)
    })
  })

  describe('Bearbeiten', () => {
    it('meldet Triage und Reifegrad einer Einheit an onSetTags', () => {
      show({ soll: undefined })

      changeSelect(perimeterSelect('P020'), 'hybrid')
      expect(callbacks.onSetTags).toHaveBeenLastCalledWith(['P020'], { perimeter: 'hybrid' })
      changeSelect(stageSelect('P020'), '2')
      expect(callbacks.onSetTags).toHaveBeenLastCalledWith(['P020'], { stage: 2 })
      // „Nicht triagiert“ entfernt die eigene Angabe …
      changeSelect(perimeterSelect('P010'), '')
      expect(callbacks.onSetTags).toHaveBeenLastCalledWith(['P010'], { perimeter: null })
      // … und tut nichts, wo es keine eigene gibt (P020 erbt nur)
      callbacks.onSetTags.mockClear()
      changeSelect(perimeterSelect('P020'), '')
      expect(callbacks.onSetTags).not.toHaveBeenCalled()
    })

    it('wendet die Sammelauswahl auf alle ausgewählten Einheiten an', () => {
      show({ soll: undefined })
      const apply = () => button('Auf Auswahl anwenden')
      const batchPerimeter = () => container.querySelectorAll<HTMLSelectElement>('[role="group"] select')[0]
      const batchStage = () => container.querySelectorAll<HTMLSelectElement>('[role="group"] select')[1]

      // Ohne Auswahl ist alles gesperrt
      expect(apply().disabled).toBe(true)
      expect(batchPerimeter().disabled).toBe(true)
      expect(button('Auswahl aufheben').disabled).toBe(true)

      act(() => checkbox('P010').click())
      act(() => checkbox('P030').click())
      expect(statuses()).toEqual(['2 Einheiten ausgewählt'])
      // Ohne gewählte Änderung gibt es nichts anzuwenden
      expect(apply().disabled).toBe(true)

      changeSelect(batchPerimeter(), 'hybrid')
      changeSelect(batchStage(), 'remove')
      expect(apply().disabled).toBe(false)
      act(() => apply().click())

      expect(callbacks.onSetTags).toHaveBeenCalledExactlyOnceWith(['P010', 'P030'], { perimeter: 'hybrid', stage: null })
      expect(statuses()).toEqual(['2 Einheiten ausgewählt · Angewendet auf 2 Einheiten.'])
      // Die Auswahl bleibt, die Felder stehen wieder auf „Unverändert“
      expect(batchPerimeter().value).toBe('')
      expect(batchStage().value).toBe('')
      expect(apply().disabled).toBe(true)

      act(() => button('Auswahl aufheben').click())
      expect(statuses()).toEqual(['Keine Einheit ausgewählt'])
    })

    it('wählt alle sichtbaren Einheiten aus und zählt nur, was angezeigt wird', () => {
      show({ soll: undefined })

      act(() => button('Alle sichtbaren auswählen').click())
      expect(statuses()).toEqual(['4 Einheiten ausgewählt'])

      // Was zugeklappt verschwindet, zählt nicht mehr und wird nicht angewendet; aufgeklappt ist es wieder da
      act(() => rowOf('P010').querySelector<HTMLButtonElement>('button[aria-label^="Unterstellte"]')!.click())
      expect(statuses()).toEqual(['3 Einheiten ausgewählt'])
      changeSelect(container.querySelectorAll<HTMLSelectElement>('[role="group"] select')[1], '2')
      act(() => button('Auf Auswahl anwenden').click())
      expect(callbacks.onSetTags).toHaveBeenLastCalledWith(['P001', 'P010', 'P030'], { stage: 2 })
      act(() => rowOf('P010').querySelector<HTMLButtonElement>('button[aria-label^="Unterstellte"]')!.click())
      expect(statuses()[0]).toContain('4 Einheiten ausgewählt')
    })

    it('meldet einen Klick auf die Zeile (und die Schaltfläche „Fokus“) an onFocus, einen Klick auf ein Feld nicht', () => {
      show({ soll: undefined })

      act(() => cellsOf('P010')[1].querySelector<HTMLElement>('p')!.click())
      expect(callbacks.onFocus).toHaveBeenLastCalledWith('P010', 'ist')
      expect(activeRowId()).toBe('P010')

      callbacks.onFocus.mockClear()
      act(() => perimeterSelect('P030').click())
      act(() => checkbox('P030').click())
      act(() => rowOf('P010').querySelector<HTMLButtonElement>('button[aria-label^="Unterstellte"]')!.click())
      expect(callbacks.onFocus).not.toHaveBeenCalled()

      act(() => rowOf('P030').querySelector<HTMLButtonElement>('button[aria-label^="Auf Teilbaum"]')!.click())
      expect(callbacks.onFocus).toHaveBeenCalledExactlyOnceWith('P030', 'ist')
    })

    it('lässt die Schaltfläche „Fokus“ ohne onFocus weg', () => {
      show({ soll: undefined, onFocus: undefined })

      expect(container.querySelector('button[aria-label^="Auf Teilbaum"]')).toBeNull()
      act(() => cellsOf('P010')[1].querySelector<HTMLElement>('p')!.click())
      expect(activeRowId()).toBe('P010')
    })

    it('zeigt geänderte Angaben der App an', () => {
      show({ soll: undefined })
      expect(perimeterSelect('P030').value).toBe('retained')

      show({ soll: undefined, tags: { ...TAGS, P030: { perimeter: 'hybrid', stage: 4 } } })
      expect(perimeterSelect('P030').value).toBe('hybrid')
      expect(cellsOf('P030')[6].dataset.source).toBe('own')
    })
  })

  describe('Perimeter in TOM übernehmen', () => {
    it('fragt nach und ruft onSeedTom erst nach der Bestätigung auf', () => {
      show({ soll: undefined })
      const trigger = button('Perimeter in TOM übernehmen')

      expect(trigger.disabled).toBe(false)
      expect(container.querySelector('[role="group"][aria-label="Rückfrage: Perimeter in TOM übernehmen"]')).toBeNull()
      act(() => trigger.click())
      const confirm = container.querySelector<HTMLElement>('[role="group"][aria-label="Rückfrage: Perimeter in TOM übernehmen"]')!
      expect(confirm.textContent).toContain('Perimeter in das TOM übernehmen?')
      expect(confirm.textContent).toContain('„Käufer § 613a (Carve-Out)“')
      expect(confirm.textContent).toContain('„Rückgängig“ stellt den vorherigen Stand wieder her.')
      expect(callbacks.onSeedTom).not.toHaveBeenCalled()
      // Der Fokus liegt auf der Bestätigung
      expect(document.activeElement?.textContent).toBe('Übernehmen')

      act(() => button('Abbrechen').click())
      expect(callbacks.onSeedTom).not.toHaveBeenCalled()
      expect(container.querySelector('[aria-label="Rückfrage: Perimeter in TOM übernehmen"]')).toBeNull()
      expect(document.activeElement).toBe(trigger)

      act(() => trigger.click())
      act(() => button('Übernehmen').click())
      expect(callbacks.onSeedTom).toHaveBeenCalledOnce()
      expect(container.querySelector('[aria-label="Rückfrage: Perimeter in TOM übernehmen"]')).toBeNull()
    })

    it('bricht die Rückfrage mit Esc ab', () => {
      show({ soll: undefined })
      act(() => button('Perimeter in TOM übernehmen').click())

      press('Escape', {}, button('Übernehmen'))

      expect(container.querySelector('[aria-label="Rückfrage: Perimeter in TOM übernehmen"]')).toBeNull()
      expect(callbacks.onSeedTom).not.toHaveBeenCalled()
    })

    it('sperrt die Schaltfläche mit Begründung, wenn das Übernehmen nicht möglich ist, und lässt sie ohne onSeedTom weg', () => {
      show({ soll: undefined, canSeedTom: false })
      const trigger = button('Perimeter in TOM übernehmen')
      expect(trigger.disabled).toBe(true)
      expect(trigger.title).toBe('Nicht möglich: Das TOM hat noch keinen aus dem IST abgeleiteten Funktionsblock')

      show({ soll: undefined, onSeedTom: undefined })
      expect(container.textContent).not.toContain('Perimeter in TOM übernehmen')
    })
  })

  describe('Suche', () => {
    it('zeigt Treffer und die Einheiten darüber gedimmt; unter einer Suche stehen alle Treffer aufgeklappt', () => {
      show({ soll: undefined })
      act(() => button('Alles zuklappen').click())
      expect(rowIds()).toEqual(['P001', 'P100'])

      // „Person 7“ steht in der Einzelstelle P021: Sie trifft die Zeile ihrer Einheit P020
      type(searchInput(), 'person 7')

      expect(rowIds()).toEqual(['P001', 'P010', 'P020'])
      expect(rows().map((row) => row.dataset.filterRole)).toEqual(['context', 'context', 'match'])
      expect(rowOf('P001').title).toBe('Einheit über einem Treffer')
      expect(statuses()).toContain('Treffer: 1 · Einheiten über Treffern bleiben gedimmt sichtbar')
      expect(button('Alles aufklappen').disabled).toBe(true)
      expect(rowOf('P010').querySelector<HTMLButtonElement>('button[aria-label^="Unterstellte"]')!.disabled).toBe(true)

      // „Alle sichtbaren auswählen“ nimmt nur den Treffer, nicht die Einheiten darüber (sonst erbte der Teilbaum die Angabe)
      act(() => button('Alle sichtbaren auswählen').click())
      expect(statuses()).toContain('1 Einheit ausgewählt')
      expect(rowOf('P020').getAttribute('aria-selected')).toBe('true')
      expect(rowOf('P010').getAttribute('aria-selected')).toBe('false')

      // Ohne Suche gilt der alte Zustand wieder
      type(searchInput(), '')
      expect(rowIds()).toEqual(['P001', 'P100'])
      expect(button('Alles aufklappen').disabled).toBe(false)
    })

    it('findet auch nach Abteilung, Stellen-ID und Personalnummer und meldet, wenn nichts passt', () => {
      show({ soll: undefined })

      type(searchInput(), 'unit delta')
      expect(rowIds()).toEqual(['P001', 'P030'])
      type(searchInput(), 'P012')
      expect(rowIds()).toEqual(['P001', 'P010'])
      type(searchInput(), 'n52')
      expect(rowIds()).toEqual(['P001', 'P010'])

      type(searchInput(), 'gibt-es-nicht')
      expect(rowIds()).toEqual([])
      expect(container.textContent).toContain('Keine Einheit erfüllt die Suche.')
      expect(grid().getAttribute('aria-rowcount')).toBe('1')
    })
  })

  describe('Ansicht SOLL und Schreibschutz', () => {
    it('wechselt zwischen IST und SOLL; das SOLL ist nur zur Ansicht', () => {
      show()
      const side = () => [...container.querySelectorAll<HTMLButtonElement>('[role="group"][aria-label="Anzeige"] button')]

      expect(side().map((option) => [option.textContent, option.getAttribute('aria-pressed')])).toEqual([
        ['IST', 'true'],
        ['SOLL', 'false'],
      ])
      act(() => side()[1].click())

      expect(callbacks.onSideChange).toHaveBeenCalledExactlyOnceWith('soll')
      expect(side()[1].getAttribute('aria-pressed')).toBe('true')
      expect(rowIds()).toEqual(['P001', 'P010'])
      // Dieselben Angaben nach Stellen-ID, aber nur zur Ansicht: keine Felder, keine Auswahl, keine Sammelauswahl
      expect(grid().getAttribute('aria-multiselectable')).toBeNull()
      expect(grid().getAttribute('aria-colcount')).toBe('8')
      expect(container.querySelector('select, input[type="checkbox"][aria-label]')).toBeNull()
      expect(container.querySelector('[role="group"][aria-label="Sammelauswahl"]')).toBeNull()
      // Ohne Auswahlfelder fehlt die erste Spalte: 0 Einheit, 1 eigene FTE, 2 eigene Köpfe, 3 FTE kaskadiert, 4 Köpfe kaskadiert, 5 Triage
      expect(cellText('P010', 4)).toBe('2')
      expect(cellText('P010', 5)).toBe('Käufer § 613a (Carve-Out)')
      expect(container.textContent).toContain('Das SOLL ist nur zur Ansicht')
      // „Perimeter in TOM übernehmen“ ist nur im IST möglich
      const seed = button('Perimeter in TOM übernehmen')
      expect(seed.disabled).toBe(true)
      expect(seed.title).toBe('Nur in der Ansicht IST möglich: Die Triage gehört zu den Einheiten des IST')

      act(() => side()[0].click())
      expect(callbacks.onSideChange).toHaveBeenLastCalledWith('ist')
      expect(grid().getAttribute('aria-multiselectable')).toBe('true')
      expect(perimeterSelect('P010').value).toBe('carveout')
    })

    it('zeigt ohne SOLL keinen Seitenschalter', () => {
      show({ soll: undefined })

      expect(container.querySelector('[role="group"][aria-label="Anzeige"]')).toBeNull()
    })

    it('meldet ein leeres SOLL', () => {
      show({ soll: [], initialSide: 'soll' })

      expect(rowIds()).toEqual([])
      expect(container.textContent).toContain('Noch keine SOLL-Organisation.')
    })

    it('macht mit readOnly auch das IST schreibgeschützt', () => {
      show({ soll: undefined, readOnly: true })

      expect(rowIds()).toEqual(['P001', 'P010', 'P020', 'P030', 'P100'])
      expect(container.querySelector('select, input[type="checkbox"][aria-label]')).toBeNull()
      expect(container.querySelector('[role="group"][aria-label="Sammelauswahl"]')).toBeNull()
      expect(container.textContent).toContain('Nur zur Ansicht: Triage und Reifegrad lassen sich hier nicht ändern.')
      expect(button('Perimeter in TOM übernehmen').title).toBe('Nur zur Ansicht: Der Explorer ist schreibgeschützt')
      // Die Werte stehen trotzdem da, auch das Schloss (ohne Auswahlfelder fehlt die erste Spalte)
      expect(cellText('P010', 4)).toBe('8')
      expect(cellText('P010', 5)).toBe('Käufer § 613a (Carve-Out)')
      expect(rowOf('P030').querySelector('[aria-label="Eingefroren"]')).not.toBeNull()
      // Markieren und Aufklappen funktionieren weiter; ohne Auswahl klappt die Leertaste wie Enter um
      press('ArrowDown')
      expect(rowOf('P010').getAttribute('aria-selected')).toBeNull()
      press(' ')
      expect(rowOf('P010').getAttribute('aria-expanded')).toBe('false')
      expect(rowIds()).toEqual(['P001', 'P010', 'P030', 'P100'])
      press(' ')
      expect(rowOf('P010').getAttribute('aria-expanded')).toBe('true')
      expect(document.getElementById(grid().getAttribute('aria-describedby')!)!.textContent).toBe(
        'Tastatur: Pfeiltasten bewegen die Markierung, → klappt auf, ← klappt zu, Enter oder Leertaste klappt um (Enter ohne Unterstellte: fokussiert), * klappt alle Geschwister auf.',
      )
    })

    it('nimmt die Abteilungen der App für Suche und Anzeige', () => {
      const departments = new Map([
        ['P001', 'Dept Q'],
        ['P010', 'Dept Q'],
        ['P030', 'Dept Q'],
      ])
      show({ soll: undefined, istDepartments: departments })

      expect(cellText('P010', 1)).toContain('Dept Q')
      expect(cellText('P010', 1)).not.toContain('Unit Beta')
      type(searchInput(), 'dept q')
      expect(rowIds()).toEqual(['P001', 'P010', 'P030'])
    })
  })

  describe('Randfälle', () => {
    it('zeigt eine leere Organisation ohne Fehler und lässt die Tasten ins Leere laufen', () => {
      show({ ist: [], soll: undefined })

      expect(rowIds()).toEqual([])
      expect(grid().getAttribute('aria-rowcount')).toBe('1')
      expect(container.textContent).toContain('Keine Einheiten: Die Organisation enthält noch keine Stellen.')
      expect(container.querySelector('ul[aria-label="Perimeter-Übersicht"] li')!.textContent).toBe('Gesamt: Stellen 0 · FTE 0,0 · Köpfe 0')
      for (const key of ['ArrowDown', 'End', ' ', 'Enter', '*', 'Escape']) press(key)
      press('a', { ctrlKey: true })
      expect(grid().hasAttribute('aria-activedescendant')).toBe(false)
      expect(statuses()).toEqual(['Keine Einheit ausgewählt'])
      expect(callbacks.onFocus).not.toHaveBeenCalled()
    })
  })

  describe('Sprachen', () => {
    /** Der Zustand mit Einzelstellen, Auswahl und geöffneter Rückfrage: möglichst viele Texte auf einmal */
    const exercise = (x: Messages['explorer']) => {
      act(() => leavesToggle().click())
      act(() => button(x.batch.selectVisible.label).click())
      act(() => button(x.seed.button.label).click())
    }

    describe.each(LOCALES)('in der Sprache %s', (locale) => {
      const x = MESSAGES[locale].explorer
      const perimeterNames = MESSAGES[locale].perimeterText

      it('beschriftet Leiste, Spaltenköpfe, Optionen und Hinweise aus dem Wörterbuch', () => {
        show({}, locale)

        expect(container.querySelector('section')!.getAttribute('aria-label')).toBe(x.region)
        expect(searchInput().placeholder).toBe(x.toolbar.search.placeholder)
        expect(searchInput().getAttribute('aria-label')).toBe(x.toolbar.search.label)
        expect(button(x.toolbar.expandAll.label).title).toBe(x.toolbar.expandAll.title)
        expect(button(x.toolbar.collapseAll.label).title).toBe(x.toolbar.collapseAll.title)
        expect(button(x.toolbar.side.ist.label).title).toBe(x.toolbar.side.ist.title)
        expect(button(x.toolbar.side.soll.label).title).toBe(x.toolbar.side.soll.title)
        expect(leavesToggle().closest('label')!.textContent).toBe(x.toolbar.leaves.label)
        expect([...container.querySelectorAll('[role="columnheader"]')].map((header) => header.textContent)).toEqual([
          x.grid.columns.select,
          x.grid.columns.unit,
          x.grid.columns.ownFte,
          x.grid.columns.ownHeads,
          x.grid.columns.totalFte,
          x.grid.columns.totalHeads,
          x.grid.columns.perimeter,
          x.grid.columns.stage,
          x.grid.columns.actions,
        ])
        expect(grid().getAttribute('aria-label')).toBe(x.grid.label)
        expect(document.getElementById(grid().getAttribute('aria-describedby')!)!.textContent).toBe(x.grid.keysEdit)
        expect([...perimeterSelect('P001').options].map((option) => option.textContent)).toEqual([
          perimeterNames.untriaged,
          perimeterNames.perimeter.retained,
          perimeterNames.perimeter.carveout,
          perimeterNames.perimeter.hybrid,
        ])
        expect([...stageSelect('P001').options].map((option) => option.textContent)).toEqual([
          perimeterNames.stage[1],
          perimeterNames.stage[2],
          perimeterNames.stage[3],
          perimeterNames.stage[4],
        ])
        expect(perimeterSelect('P001').getAttribute('aria-label')).toBe(x.row.perimeter('P001'))
        expect(stageSelect('P001').getAttribute('aria-label')).toBe(x.row.stage('P001'))
        expect(perimeterSelect('P020').title).toBe(`${perimeterNames.perimeter.carveout} · ${x.row.inherited('P010')}`)
        expect(rowOf('P010').querySelector('[role="img"]')!.getAttribute('aria-label')).toBe(x.row.overhang.label)
        expect(rowOf('P030').querySelector(`[aria-label="${x.row.frozen.label}"]`)!.getAttribute('title')).toBe(x.row.frozen.title)
        expect(checkbox('P010').getAttribute('aria-label')).toBe(x.row.select('P010'))
        expect(statuses()).toEqual([x.batch.none])
        expect(container.textContent).toContain(x.hints.inheritance)
        // Das Deutsche enthält deutsche Textbausteine, die anderen Sprachen nicht (der Prüfer ist nicht blind)
        if (locale === 'de') expect(countGermanFragments(container)).toBeGreaterThan(0)
        else expectNoGerman(container, locale)
      })

      it('übersetzt auch Rückfrage, Auswahl, Suche, Einzelstellen und die Ansicht SOLL', () => {
        show({}, locale)
        exercise(x)

        const confirm = container.querySelector<HTMLElement>(`[role="group"][aria-label="${x.seed.confirm.region}"]`)!
        expect(confirm.textContent).toContain(
          x.seed.confirm.text(perimeterNames.perimeter.retained, perimeterNames.perimeter.carveout),
        )
        expect(statuses()).toEqual([x.batch.count(4)])
        if (locale === 'de') expect(countGermanFragments(container)).toBeGreaterThan(0)
        else expectNoGerman(container, locale)

        type(searchInput(), 'person 7')
        expect(statuses()).toContain(x.toolbar.matches(1))
        if (locale !== 'de') expectNoGerman(container, locale)

        act(() => button(x.toolbar.side.soll.label).click())
        expect(container.textContent).toContain(x.hints.sollViewOnly)
        if (locale !== 'de') expectNoGerman(container, locale)
      })
    })
  })

  describe('Fenster für große Organisationen (1.500 Stellen)', () => {
    const BIG = buildLargeOrg({ areas: 10, departments: 10, staff: 14 })

    /** Die Höhe des sichtbaren Ausschnitts messen jsdom-Elemente nicht: 436 px = Kopfzeile + 400 px für Zeilen */
    const measure = (height = 436) => vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(height)
    const scrollTo = (top: number) =>
      act(() => {
        grid().scrollTop = top
        grid().dispatchEvent(new Event('scroll'))
      })
    const indexes = () => rows().map((row) => Number(row.getAttribute('aria-rowindex')))
    const padding = () => {
      const body = grid().querySelectorAll<HTMLElement>('[role="rowgroup"]')[1]
      return Number.parseInt(body.style.paddingTop || '0', 10) + Number.parseInt(body.style.paddingBottom || '0', 10)
    }

    it('zeichnet nur ein Fenster der Zeilen, auch wenn jede der 1.510 Stellen eine Zeile hat', () => {
      measure()
      show({ ist: BIG, soll: undefined })

      // Standard: nur die 110 Einheiten (Bereiche und Abteilungen); die Mitarbeitenden fasst „Eigene FTE“ je Einheit zusammen
      expect(grid().getAttribute('aria-rowcount')).toBe('111')
      expect(rows().length).toBeLessThan(40)
      expect(rows().length).toBeGreaterThan(10)

      // „Alle sichtbaren auswählen“ nimmt alle Zeilen der Liste, nicht nur die gezeichneten
      act(() => button('Alle sichtbaren auswählen').click())
      expect(statuses()).toEqual(['110 Einheiten ausgewählt'])
      expect(rows().every((row) => row.getAttribute('aria-selected') === 'true')).toBe(true)
      act(() => button('Auswahl aufheben').click())

      act(() => leavesToggle().click())

      expect(grid().getAttribute('aria-rowcount')).toBe('1511')
      expect(rows().length).toBeLessThan(40)
      // Zeilen ab dem Anfang; die Zeilenindizes zählen hinter der Kopfzeile (2 = erste Zeile)
      expect(indexes()[0]).toBe(2)
      expect(indexes()).toEqual(Array.from({ length: rows().length }, (_, offset) => offset + 2))
      expect(rowIds()[0]).toBe('P0001')
      // Die ausgelassenen Zeilen füllen Abstandshalter in Zeilenhöhe: die Bildlaufleiste zeigt die Gesamthöhe
      expect(padding()).toBe((1510 - rows().length) * EXPLORER_ROW_HEIGHT)
    })

    it('zeichnet beim Bildlauf das Fenster um die sichtbaren Zeilen, mit Zeilenindex, Ebene und Position', () => {
      measure()
      show({ ist: BIG, soll: undefined })
      act(() => leavesToggle().click())

      scrollTo(700 * EXPLORER_ROW_HEIGHT)

      expect(rowIds()).not.toContain('P0001')
      expect(rows().length).toBeLessThan(40)
      // Zeile 700 (Index ab 0) hat den Zeilenindex 702 und ist im Fenster
      const row700 = rows().find((row) => row.getAttribute('aria-rowindex') === '702')!
      expect(row700.dataset.rowId).toBe('P0701')
      expect(indexes()[0]).toBeLessThan(702)
      expect(indexes().at(-1)).toBeGreaterThan(702)
      expect(padding()).toBe((1510 - rows().length) * EXPLORER_ROW_HEIGHT)
      // Ebene und Platz unter den Geschwistern kommen aus der ganzen Liste, nicht nur aus dem Fenster
      expect(row700.getAttribute('aria-level')).toBe('3')
      expect(row700.getAttribute('aria-setsize')).toBe('14')
    })

    it('scrollt die Markierung mit der Tastatur ins Bild, auch ans Ende der Liste', () => {
      measure()
      show({ ist: BIG, soll: undefined })
      act(() => leavesToggle().click())
      press('End')

      expect(activeRowId()).toBe('P1510')
      expect(rowIds().at(-1)).toBe('P1510')
      expect(rows().at(-1)!.getAttribute('aria-rowindex')).toBe('1511')
      expect(grid().scrollTop).toBeGreaterThan(1500 * EXPLORER_ROW_HEIGHT - 436)
      expect(rows().length).toBeLessThan(40)

      press('Home')
      expect(activeRowId()).toBe('P0001')
      expect(grid().scrollTop).toBe(0)
      expect(rowIds()[0]).toBe('P0001')
      // Bild runter bewegt die Markierung um eine Seite (400 px = 9 Zeilen sichtbar, eine bleibt zur Orientierung)
      press('PageDown')
      expect(activeRowId()).toBe('P0009')
    })

    it('hält das Fenster auch beim Zuklappen klein und die Markierung bei ihrer Zeile', () => {
      measure()
      show({ ist: BIG, soll: undefined })
      scrollTo(60 * EXPLORER_ROW_HEIGHT)
      expect(grid().getAttribute('aria-rowcount')).toBe('111')

      act(() => button('Alles zuklappen').click())

      // Zehn Bereiche bleiben; der Bildlauf wird auf die kürzere Liste begrenzt, die letzte Zeile bleibt im Fenster
      expect(grid().getAttribute('aria-rowcount')).toBe('11')
      expect(rows().length).toBeGreaterThan(0)
      expect(rowIds().at(-1)).toBe(BIG.at(-1)!.id)
    })

    it('rechnet ohne Messung (jsdom) mit einer Ersatzhöhe und zeigt trotzdem nur ein Fenster', () => {
      show({ ist: BIG, soll: undefined })
      act(() => leavesToggle().click())

      expect(rows().length).toBeGreaterThan(10)
      expect(rows().length).toBeLessThan(60)
    })
  })
})
