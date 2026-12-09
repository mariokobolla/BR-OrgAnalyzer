// @vitest-environment jsdom
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Locale } from '../i18n/locale.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import type { Departure } from '../types.ts'
import { cockpitFixture, largeBilateralInput } from './cockpitFixtures.ts'
import { button, click, enter, field, leave, press, setupDom, textOf } from './cockpitTestKit.tsx'
import { DeparturesPanel, type DeparturesPanelProps } from './DeparturesPanel.tsx'

/** Reales Ausscheiden: Liste, Erfassen mit Suche und Vorschlägen, Bearbeiten und Entfernen, in Deutsch, Englisch und Französisch. */

function propsFor(locale: Locale, patch: Partial<DeparturesPanelProps> = {}, input?: Parameters<typeof cockpitFixture>[1]): DeparturesPanelProps {
  const { reconciliation, departures } = cockpitFixture(locale, input)
  return {
    departures,
    persons: reconciliation.persons,
    onAdd: vi.fn(),
    onUpdate: vi.fn(),
    onRemove: vi.fn(),
    ...patch,
  }
}

describe('DeparturesPanel', () => {
  const dom = setupDom()
  const listRows = () => [...dom.container.querySelectorAll('table tbody tr')]
  const candidates = () => [...dom.container.querySelectorAll('fieldset li')]
  const search = () => dom.container.querySelector<HTMLInputElement>('input[type="search"]')!
  const status = () => textOf(dom.container.querySelector('fieldset p[role="status"]'))

  describe('Deutsch (ohne Provider)', () => {
    it('listet die erfassten Ausscheidenden mit Stelle, Stellenanteil, Grund und Anmerkung', () => {
      dom.show(<DeparturesPanel {...propsFor('de')} />)

      expect([...dom.container.querySelectorAll('thead th')].map((cell) => textOf(cell))).toEqual(['Person', 'Stelle im IST', 'FTE', 'Grund', 'Anmerkung', 'Entfernen'])
      const row = listRows()[0]
      expect([...row.children].slice(0, 3).map((cell) => textOf(cell))).toEqual(['Person Ia009', 'P009', '1,0'])
      const reason = row.querySelector('select')!
      expect(reason.value).toBe('retirement')
      expect([...reason.options].map((option) => textOf(option))).toEqual(['Rente', 'Altersteilzeit', 'Aufhebungsvertrag', 'Eigenkündigung', 'Sonstiges'])
      expect(reason.getAttribute('aria-label')).toBe('Grund des Ausscheidens von Person I')
      expect(row.querySelector('input')!.value).toBe('Note A')
      expect(countGermanFragments(dom.container)).toBeGreaterThan(0)
    })

    it('schlägt ohne Suche die Köpfe ohne Zuordnung vor und erfasst einen mit dem gewählten Grund', () => {
      const props = propsFor('de')
      dom.show(<DeparturesPanel {...props} />)

      expect(status()).toBe('Vorschläge: Köpfe ohne Zuordnung')
      expect(candidates().map((item) => textOf(item))).toEqual(['Person K [a011] P011 Role A · 1,0 FTENicht zugeordnet (verloren)Erfassen'])
      click(button(dom.container, 'Person K als ausgeschieden erfassen'))

      expect(props.onAdd).toHaveBeenCalledExactlyOnceWith({ oldNodeId: 'P011', name: 'Person K', personnelNumber: 'a011', fte: 1, reason: 'other' })
    })

    it('erfasst mit Grund und Anmerkung aus dem Formular und leert danach die Anmerkung', () => {
      const props = propsFor('de')
      dom.show(<DeparturesPanel {...props} />)
      enter(field<HTMLSelectElement>(dom.container, 'Grund'), 'partial_retirement')
      enter(field<HTMLInputElement>(dom.container, 'Anmerkung (optional)'), '  Note B ')

      click(button(dom.container, 'Person K als ausgeschieden erfassen'))

      expect(props.onAdd).toHaveBeenCalledExactlyOnceWith({
        oldNodeId: 'P011',
        name: 'Person K',
        personnelNumber: 'a011',
        fte: 1,
        reason: 'partial_retirement',
        note: 'Note B',
      })
      expect(field<HTMLInputElement>(dom.container, 'Anmerkung (optional)').value).toBe('')
      expect(field<HTMLSelectElement>(dom.container, 'Grund').value).toBe('partial_retirement')
    })

    it('sucht in allen Köpfen des IST außer den bereits Ausgeschiedenen und nennt den Zustand der Treffer', () => {
      const props = propsFor('de')
      dom.show(<DeparturesPanel {...props} />)

      enter(search(), 'person c')
      expect(status()).toBe('1 Treffer')
      expect(textOf(candidates()[0])).toContain('Übergang Käufer-Niederlassung')
      click(button(dom.container, 'Person C als ausgeschieden erfassen'))
      expect(props.onAdd).toHaveBeenCalledWith(expect.objectContaining({ oldNodeId: 'P003', name: 'Person C', reason: 'other' }))

      enter(search(), 'a009')
      expect(candidates()).toHaveLength(0)
      expect(status()).toBe('Keine Person gefunden.')
    })

    it('sagt ohne Köpfe ohne Zuordnung, wie man sucht', () => {
      const base = cockpitFixture('de').input
      const departures: Departure[] = [...(base.departures ?? []), { oldNodeId: 'P011', name: 'Person K', personnelNumber: 'a011', reason: 'other' }]
      dom.show(<DeparturesPanel {...propsFor('de', {}, { input: { ...base, departures } })} />)

      expect(candidates()).toHaveLength(0)
      expect(status()).toBe('Name, Personalnummer oder Stelle eingeben, um einen Kopf des IST der Bank SE zu suchen.')
    })

    it('zeigt höchstens acht Vorschläge und Treffer und nennt die übrigen', () => {
      const props = propsFor('de', {}, { input: largeBilateralInput(30) })
      dom.show(<DeparturesPanel {...props} />)

      expect(candidates()).toHaveLength(8)
      expect(dom.container.textContent).toContain('… und 23 weitere Treffer: Suche eingrenzen')

      enter(search(), 'unit b')
      expect(candidates()).toHaveLength(8)
      expect(status()).toBe('15 Treffer')
      expect(dom.container.textContent).toContain('… und 7 weitere Treffer: Suche eingrenzen')
    })

    it('meldet einen anderen Grund sofort und eine Anmerkung erst beim Verlassen des Felds, ein Tippen ist so ein Schritt', () => {
      const props = propsFor('de')
      dom.show(<DeparturesPanel {...props} />)
      const row = listRows()[0]

      enter(row.querySelector('select')!, 'resignation')
      expect(props.onUpdate).toHaveBeenLastCalledWith(0, { reason: 'resignation' })

      const note = row.querySelector('input')!
      expect(note.getAttribute('aria-label')).toBe('Anmerkung zum Ausscheiden von Person I')
      enter(note, 'Note')
      enter(note, 'Note B')
      expect(props.onUpdate).toHaveBeenCalledTimes(1)
      leave(note)
      expect(props.onUpdate).toHaveBeenCalledTimes(2)
      expect(props.onUpdate).toHaveBeenLastCalledWith(0, { note: 'Note B' })
    })

    it('übernimmt eine Anmerkung auch mit Enter und meldet nichts, wenn sie unverändert bleibt', () => {
      const props = propsFor('de')
      dom.show(<DeparturesPanel {...props} />)
      const note = listRows()[0].querySelector('input')!

      enter(note, 'Note A')
      leave(note)
      expect(props.onUpdate).not.toHaveBeenCalled()

      enter(note, '')
      press(note, 'Enter')
      expect(props.onUpdate).toHaveBeenCalledExactlyOnceWith(0, { note: '' })
    })

    it('entfernt einen Eintrag über seine Schaltfläche (mit dem Namen als Beschriftung)', () => {
      const props = propsFor('de')
      dom.show(<DeparturesPanel {...props} />)

      click(button(dom.container, 'Ausscheiden von Person I entfernen'))
      expect(props.onRemove).toHaveBeenCalledExactlyOnceWith(0)
    })

    it('setzt nach dem Entfernen den Fokus auf den nächsten Eintrag und ohne Einträge auf das Suchfeld', () => {
      const initial: Departure[] = ['A', 'B', 'C'].map((letter) => ({ oldNodeId: `P0${letter}`, name: `Person ${letter}`, reason: 'other' }))
      function Host() {
        const [departures, setDepartures] = useState(initial)
        return <DeparturesPanel {...propsFor('de', { departures, onRemove: (index) => setDepartures((current) => current.filter((_, at) => at !== index)) })} />
      }
      dom.show(<Host />)
      const removeButton = (name: string) => button(dom.container, `Ausscheiden von ${name} entfernen`)

      click(removeButton('Person B'))
      expect(document.activeElement).toBe(removeButton('Person C'))
      click(removeButton('Person C'))
      expect(document.activeElement).toBe(removeButton('Person A'))
      click(removeButton('Person A'))
      expect(document.activeElement).toBe(search())
    })

    it('begrenzt die Liste auf 50 Einträge und zeigt auf Wunsch alle; Änderungen adressieren weiter den Index im Datenstand', () => {
      const many: Departure[] = Array.from({ length: 60 }, (_, index) => ({ oldNodeId: `P${index}`, name: `Person ${index}`, reason: 'other' }))
      const props = propsFor('de', { departures: many })
      dom.show(<DeparturesPanel {...props} />)

      expect(listRows()).toHaveLength(50)
      click(button(dom.container, 'Alle 60 anzeigen'))
      expect(listRows()).toHaveLength(60)
      click(button(dom.container, 'Ausscheiden von Person 59 entfernen'))
      expect(props.onRemove).toHaveBeenCalledExactlyOnceWith(59)
    })

    it('nennt ohne Einträge den leeren Stand und zeigt einen Eintrag ohne Namen mit der Personalnummer', () => {
      dom.show(<DeparturesPanel {...propsFor('de', { departures: [] })} />)
      expect(dom.container.querySelector('table')).toBeNull()
      expect(dom.container.textContent).toContain('Noch kein Ausscheiden erfasst.')

      const nameless: Departure[] = [
        { oldNodeId: '', name: '', personnelNumber: 'a099', reason: 'other' },
        { oldNodeId: 'P020', name: '', reason: 'other' },
      ]
      dom.show(<DeparturesPanel {...propsFor('de', { departures: nameless })} />)
      expect(listRows().map((row) => [...row.children].slice(0, 3).map((cell) => textOf(cell)))).toEqual([
        ['a099', '–', '–'],
        ['ohne Namen', 'P020', '–'],
      ])
    })
  })

  describe.each([
    {
      locale: 'en' as const,
      reasons: ['Retirement', 'Partial retirement', 'Termination agreement', 'Resignation', 'Other'],
      suggestions: 'Suggestions: heads without an assignment',
      candidate: 'Record Person K as departed',
      remove: 'Remove the departure of Person I',
    },
    {
      locale: 'fr' as const,
      reasons: ['Retraite', 'Retraite progressive', 'Rupture conventionnelle', 'Démission', 'Autre'],
      suggestions: 'Suggestions\u00A0: têtes sans affectation',
      candidate: 'Saisir le départ de Person K',
      remove: 'Retirer le départ de Person I',
    },
  ])('in $locale', ({ locale, reasons, suggestions, candidate, remove }) => {
    it('übersetzt Formular, Liste, Gründe und Beschriftungen ohne deutschen Text', () => {
      dom.show(<DeparturesPanel {...propsFor(locale)} />, locale)

      expect([...listRows()[0].querySelector('select')!.options].map((option) => textOf(option))).toEqual(reasons)
      expect(status()).toBe(suggestions)
      expect(button(dom.container, candidate)).toBeDefined()
      expect(button(dom.container, remove)).toBeDefined()
      expectNoGerman(dom.container, locale)
    })

    it('übersetzt Suche, Treffer und leere Zustände', () => {
      dom.show(<DeparturesPanel {...propsFor(locale)} />, locale)
      enter(search(), 'person')
      expectNoGerman(dom.container, locale)
      enter(search(), 'zzz')
      expectNoGerman(dom.container, locale)

      dom.show(<DeparturesPanel {...propsFor(locale, { departures: [] })} />, locale)
      expectNoGerman(dom.container, locale)
    })
  })
})
