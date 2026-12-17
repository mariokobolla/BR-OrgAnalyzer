// @vitest-environment jsdom
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Locale } from '../i18n/locale.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { dispositionBasis, type PersonBalance } from '../utils/personBalance.ts'
import { cockpitFixture, largeBilateralInput } from './cockpitFixtures.ts'
import { button, click, enter, setupDom, textOf } from './cockpitTestKit.tsx'
import type { MatrixFilter } from './cockpitView.ts'
import { ReconciliationMatrix } from './ReconciliationMatrix.tsx'

/** Zuordnungsmatrix der Köpfe in Deutsch, Englisch und Französisch, auch mit tausenden Köpfen. */

const personsOf = (locale: Locale = 'de', input?: Parameters<typeof cockpitFixture>[1]) => cockpitFixture(locale, input).reconciliation.persons

/** Hält den Filter wie das Cockpit. */
function Host({ persons, onFilter }: { persons: PersonBalance; onFilter?: (filter: MatrixFilter) => void }) {
  const [filter, setFilter] = useState<MatrixFilter>('all')
  return (
    <ReconciliationMatrix
      persons={persons}
      filter={filter}
      onFilterChange={(next) => {
        onFilter?.(next)
        setFilter(next)
      }}
    />
  )
}

describe('ReconciliationMatrix', () => {
  const dom = setupDom()
  const rows = () => [...dom.container.querySelectorAll('tbody tr')]
  const cells = (row: Element) => [...row.children].map((cell) => textOf(cell))
  const rowOf = (name: string) => rows().find((row) => textOf(row.firstElementChild).startsWith(name))!
  const chips = () => [...dom.container.querySelectorAll<HTMLButtonElement>('[role="group"] button')]
  const status = () => textOf(dom.container.querySelector('p[role="status"]'))

  describe('Deutsch (ohne Provider)', () => {
    it('zeigt je Kopf eine Zeile mit Stellen in beiden Gesellschaften, Zustand und Rechtsgrundlage', () => {
      const persons = personsOf()
      dom.show(<Host persons={persons} />)

      expect(rows()).toHaveLength(13)
      expect([...dom.container.querySelectorAll('thead th')].map((cell) => textOf(cell))).toEqual([
        'Person',
        'FTE',
        'Stelle im IST',
        'SOLL Bank SE',
        'SOLL Käufer-Niederlassung',
        'Zustand',
        'Rechtsgrundlage / BR-Verfahren',
      ])
      const conflict = persons.links.find((link) => link.name === 'Person J')!
      expect(cells(rowOf('Person J'))).toEqual([
        'Person Ja010',
        '1,0',
        'P010 Role AUnit A · G9',
        'P010',
        'B010',
        'Doppelt zugeordnet',
        dispositionBasis(conflict),
      ])
      expect(cells(rowOf('Person K')).slice(3, 6)).toEqual(['–', '–', 'Nicht zugeordnet (verloren)'])
      expect(cells(rowOf('Person L'))[1]).toBe('0,6')
      expect(cells(rowOf('Person M')).slice(3, 5)).toEqual(['–', 'B011'])
      expect(countGermanFragments(dom.container)).toBeGreaterThan(0)
    })

    it('kennzeichnet Widerspruch, Besetzungsvorschlag und den Stand der Unterrichtung in Pool 2', () => {
      dom.show(<Host persons={personsOf()} />)

      expect(cells(rowOf('Person F'))[5]).toBe('Pool 1 (Bank SE): Verbleib ungeklärtWiderspruch § 613a Abs. 6')
      expect(cells(rowOf('Person G')).slice(4, 6)).toEqual(['Vorschlag: B030', 'Pool 2: Übergang ohne Day-1-StelleOffen – Widerspruch noch möglich'])
      expect(cells(rowOf('Person G'))[6]).toBe(
        'Übergang vorgesehen, Besetzungsvorschlag liegt vor, noch ohne Day-1-Stelle bei der Käufer-Niederlassung: Vorschlag übernehmen',
      )
      expect(cells(rowOf('Person H'))[5]).toBe('Pool 2: Übergang ohne Day-1-StelleVerzicht auf Widerspruch erklärt')
      expect(cells(rowOf('Person I'))[6]).toBe('Rente: geordnetes Ausscheiden')
    })

    it('filtert nach Zustand: Die Auswahl zählt die Köpfe, markiert sich als gedrückt und lässt nur den Zustand stehen', () => {
      const onFilter = vi.fn()
      dom.show(<Host persons={personsOf()} onFilter={onFilter} />)

      expect(chips().map((chip) => textOf(chip))).toEqual([
        'Alle (13)',
        'Verbleib (3)',
        'Übergang (3)',
        'Pool 1 (2)',
        'Pool 2 (2)',
        'Ausgeschieden (1)',
        'Doppelt (1)',
        'Verloren (1)',
      ])
      expect(chips().map((chip) => chip.getAttribute('aria-pressed'))).toEqual(['true', ...Array(7).fill('false')])

      click(button(dom.container, 'Übergang (3)'))
      expect(onFilter).toHaveBeenLastCalledWith('transferred')
      expect(rows().map((row) => textOf(row.firstElementChild))).toEqual(['Person Ca003', 'Person Da004', 'Person Ma013'])
      expect(button(dom.container, 'Übergang (3)').getAttribute('aria-pressed')).toBe('true')
      expect(status()).toBe('3 von 13 Köpfen')

      click(button(dom.container, 'Alle (13)'))
      expect(rows()).toHaveLength(13)
    })

    it('sucht nach Name, Personalnummer und Stelle und meldet, wenn nichts passt', () => {
      dom.show(<Host persons={personsOf()} />)
      const search = dom.container.querySelector<HTMLInputElement>('input[type="search"]')!

      enter(search, 'person c')
      expect(rows().map((row) => textOf(row.firstElementChild))).toEqual(['Person Ca003'])
      enter(search, 'B010')
      expect(rows().map((row) => textOf(row.firstElementChild))).toEqual(['Person Ja010'])
      expect(status()).toBe('1 von 13 Köpfen')

      enter(search, 'zzz')
      expect(rows()).toHaveLength(0)
      expect(dom.container.textContent).toContain('Keine Person entspricht Filter und Suche.')
    })

    it('verbindet Filter und Suche', () => {
      dom.show(<Host persons={personsOf()} />)
      click(button(dom.container, 'Übergang (3)'))
      enter(dom.container.querySelector<HTMLInputElement>('input[type="search"]')!, 'person m')

      expect(rows().map((row) => textOf(row.firstElementChild))).toEqual(['Person Ma013'])
    })

    it('ist als Tabelle bedienbar: Überschrift für Screenreader, Spalten- und Zeilenköpfe, per Tastatur scrollbar', () => {
      dom.show(<Host persons={personsOf()} />)
      const region = dom.container.querySelector('[role="region"]')!

      expect(region.getAttribute('aria-label')).toBe('Zuordnung der Köpfe')
      expect(region.getAttribute('tabindex')).toBe('0')
      expect(textOf(dom.container.querySelector('caption'))).toBe('Zuordnung der Köpfe des IST der Bank SE')
      expect(dom.container.querySelectorAll('thead th[scope="col"]')).toHaveLength(7)
      expect(dom.container.querySelectorAll('tbody th[scope="row"]')).toHaveLength(13)
    })

    it('sagt, wenn das IST keine internen Köpfe hat', () => {
      dom.show(<Host persons={personsOf('de', { input: { bank: { ist: [], soll: [], sollPool: [], tom: [] } } })} />)

      expect(dom.container.querySelector('table')).toBeNull()
      expect(dom.container.textContent).toContain('Im IST der Bank SE gibt es keine internen Köpfe.')
    })
  })

  describe('über tausend Köpfe', () => {
    const persons = personsOf('de', { input: largeBilateralInput(1200) })
    /** jsdom zeichnet über tausend Zeilen deutlich langsamer als ein Browser */
    const SLOW = 30_000

    it('zeichnet anfangs nur eine Seite und zeigt auf Wunsch mehr oder alles', () => {
      dom.show(<Host persons={persons} />)
      const statuses = () => [...dom.container.querySelectorAll('p[role="status"]')].map((element) => textOf(element))

      expect(persons.istHeads).toBe(1201)
      expect(rows()).toHaveLength(100)
      expect(statuses()).toEqual(['1201 von 1201 Köpfen', '100 von 1201 angezeigt'])

      click(button(dom.container, '100 weitere anzeigen'))
      expect(rows()).toHaveLength(200)
      expect(statuses()[1]).toBe('200 von 1201 angezeigt')
      click(button(dom.container, 'Alle 1201 anzeigen'))
      expect(rows()).toHaveLength(1201)
      expect(statuses()).toEqual(['1201 von 1201 Köpfen'])
    }, SLOW)

    it('beginnt nach einem Wechsel von Filter oder Suche wieder bei einer Seite', () => {
      dom.show(<Host persons={persons} />)
      click(button(dom.container, 'Alle 1201 anzeigen'))
      expect(rows()).toHaveLength(1201)

      click(button(dom.container, 'Verloren (1201)'))
      expect(rows()).toHaveLength(100)

      enter(dom.container.querySelector<HTMLInputElement>('input[type="search"]')!, 'unit b')
      expect(status()).toBe('600 von 1201 Köpfen')
      expect(rows()).toHaveLength(100)
    }, SLOW)

    it('findet einen Kopf unter tausenden über die Personalnummer', () => {
      dom.show(<Host persons={persons} />)
      enter(dom.container.querySelector<HTMLInputElement>('input[type="search"]')!, 'n01050')

      expect(rows().map((row) => textOf(row.firstElementChild))).toEqual(['Person 01050n01050'])
    }, SLOW)
  })

  describe.each([
    {
      locale: 'en' as const,
      chips: ['All (13)', 'Remaining (3)', 'Transfer (3)', 'Pool 1 (2)', 'Pool 2 (2)', 'Departed (1)', 'Double-assigned (1)', 'Lost (1)'],
      status: '13 of 13 heads',
      state: 'Double assignment',
      proposal: 'Proposal: B030',
    },
    {
      locale: 'fr' as const,
      chips: ['Toutes (13)', 'Maintien (3)', 'Transfert (3)', 'Pool 1 (2)', 'Pool 2 (2)', 'Départs (1)', 'Doublons (1)', 'Perdues (1)'],
      status: '13 sur 13 têtes',
      state: 'Double affectation',
      proposal: 'Proposition\u00A0: B030',
    },
  ])('in $locale', ({ locale, chips: expectedChips, status: expectedStatus, state, proposal }) => {
    it('übersetzt Filter, Spaltenköpfe, Zustände, Rechtsgrundlagen und Vorschläge ohne deutschen Text', () => {
      dom.show(<Host persons={personsOf(locale)} />, locale)

      expect(chips().map((chip) => textOf(chip))).toEqual(expectedChips)
      expect(status()).toBe(expectedStatus)
      expect(cells(rowOf('Person J'))[5]).toBe(state)
      expect(cells(rowOf('Person G'))[4]).toBe(proposal)
      expectNoGerman(dom.container, locale)
    })

    it('übersetzt auch die Meldungen bei leerer Suche und leerem IST', () => {
      dom.show(<Host persons={personsOf(locale)} />, locale)
      enter(dom.container.querySelector<HTMLInputElement>('input[type="search"]')!, 'zzz')
      expectNoGerman(dom.container, locale)

      dom.show(<Host persons={personsOf(locale, { input: { bank: { ist: [], soll: [], sollPool: [], tom: [] } } })} />, locale)
      expectNoGerman(dom.container, locale)
    })
  })
})
