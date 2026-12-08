// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { PoolAssignDialog, type AssignCandidate } from './PoolAssignDialog.tsx'

type Props = ComponentProps<typeof PoolAssignDialog>

/** Neutrale Beispieldaten: erfundene Namen und Bezeichnungen; die Texte der Stellen kommen fertig von außen. */
const CANDIDATES: readonly AssignCandidate[] = [
  { id: 'N1', label: 'N1 Role X (vacant) · G9 · FRA' },
  { id: 'N2', label: 'N2 Role Y (vacant) · G10 · HAM' },
  { id: 'N3', label: 'N3 Role Z (filled) – 40% free · G9 · FRA' },
]

const PERSON = 'Alpha [a1]'
const FORMER = 'A1 Role A, Grade 9, FRA'

/** Gibt einen Wert so ein wie ein Mensch: React liest ihn über das native Setzen und das Ereignis `input` bzw. `change`. */
function enter(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const isSelect = element instanceof HTMLSelectElement
  const prototype = isSelect ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  act(() => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(new Event(isSelect ? 'change' : 'input', { bubbles: true }))
  })
}

describe('PoolAssignDialog: Person aus dem Pool einer Stelle zuweisen', () => {
  let container: HTMLDivElement
  let root: Root
  const onConfirm = vi.fn<(targetId: string) => void>()
  const onClose = vi.fn<() => void>()

  beforeAll(() => {
    // jsdom kennt `<dialog>`, aber weder `showModal()` noch `close()`.
    const dialog = HTMLDialogElement.prototype
    dialog.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '')
    }
    dialog.close = function close(this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    }
  })

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    onConfirm.mockClear()
    onClose.mockClear()
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  /** Ohne Sprache wie ohne Provider: Deutsch. */
  const show = (overrides: Partial<Props> = {}, locale?: Locale) => {
    const dialog = (
      <PoolAssignDialog
        personLabel={PERSON}
        formerPosition={FORMER}
        candidates={CANDIDATES}
        presetId="N2"
        onConfirm={onConfirm}
        onClose={onClose}
        {...overrides}
      />
    )
    act(() =>
      root.render(
        locale === undefined ? (
          dialog
        ) : (
          <I18nProvider locale={locale} storage={null}>
            {dialog}
          </I18nProvider>
        ),
      ),
    )
  }

  const heading = () => container.querySelector('h2')?.textContent
  const search = () => container.querySelector<HTMLInputElement>('input[type="search"]')!
  const list = () => container.querySelector('select')!
  const options = () => [...list().options].map((option) => option.textContent)
  const count = () => container.querySelector(`[id$="-count"]`)?.textContent
  const labels = () => [...container.querySelectorAll('label')].map((label) => label.textContent)
  const button = (text: string) => [...container.querySelectorAll('button')].find((candidate) => candidate.textContent === text)!
  const hint = () => container.querySelector('form > div > p:last-child')?.textContent

  describe('Deutsch (unverändert)', () => {
    it('öffnet als modaler Dialog mit den bisherigen Texten', () => {
      show()

      expect(container.querySelector('dialog')?.hasAttribute('open')).toBe(true)
      expect(heading()).toBe('Stelle zuweisen')
      expect(container.querySelector('dialog')?.getAttribute('aria-labelledby')).toBe(container.querySelector('h2')?.id)
      expect(container.querySelector('form > div > p')?.textContent).toBe('Person: Alpha [a1]Bisher: A1 Role A, Grade 9, FRA')
      expect(labels()).toEqual(['Stelle suchen (vakant oder mit freiem Anteil)', 'Vakante Stelle bzw. Teilvakanz'])
      expect(search().placeholder).toBe('ID, Funktion, Standort oder Grade')
      expect(options()).toEqual(CANDIDATES.map((candidate) => candidate.label))
      expect(count()).toBe('3 von 3 Stellen mit freier Kapazität')
      expect(hint()).toBe(
        'Die Person wechselt auf die Stelle und verlässt den Pool. Titel, Grade, Abteilung, Standort und Führungskraft der Stelle bleiben, denn das ist die ausgeschriebene Stelle. Bei einer Teilvakanz kommt die Person zu den übrigen Besetzungen hinzu; sie erhält ihren Arbeitszeitanteil, höchstens den freien Anteil.',
      )
      expect(button('Abbrechen')).toBeDefined()
      expect(button('Übernehmen').disabled).toBe(false)
    })

    it('wählt die vorgewählte Stelle und übernimmt sie', () => {
      show()
      expect(list().value).toBe('N2')

      act(() => button('Übernehmen').click())
      expect(onConfirm).toHaveBeenCalledExactlyOnceWith('N2')
    })

    it('nennt die Zahl der Treffer beim Suchen und übernimmt die erste sichtbare Stelle, wenn die gewählte ausgeblendet ist', () => {
      show()

      enter(search(), 'z (filled)')
      expect(count()).toBe('1 von 3 Stellen mit freier Kapazität')
      expect(options()).toEqual(['N3 Role Z (filled) – 40% free · G9 · FRA'])
      act(() => button('Übernehmen').click())
      expect(onConfirm).toHaveBeenCalledExactlyOnceWith('N3')

      enter(search(), 'gibt es nicht')
      expect(count()).toBe('0 von 3 Stellen mit freier Kapazität')
      expect(button('Übernehmen').disabled).toBe(true)
    })

    it('wählt in der Liste und übernimmt mit Doppelklick auf die gewählte Stelle', () => {
      show()

      enter(list(), 'N1')
      expect(list().value).toBe('N1')
      // Ein Doppelklick auf eine andere als die gewählte Stelle tut nichts …
      act(() => [...list().options][2].dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
      expect(onConfirm).not.toHaveBeenCalled()
      // … auf die gewählte übernimmt sie sofort.
      act(() => [...list().options][0].dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
      expect(onConfirm).toHaveBeenCalledExactlyOnceWith('N1')
    })

    it('sperrt „Übernehmen“ ohne Stelle mit freier Kapazität und erklärt es', () => {
      show({ candidates: [], presetId: undefined })

      expect(count()).toBe('Im SOLL gibt es keine Stelle mit freier Kapazität.')
      expect(button('Übernehmen').disabled).toBe(true)
    })

    it('schließt mit „Abbrechen“', () => {
      show()
      act(() => button('Abbrechen').click())
      expect(onClose).toHaveBeenCalledOnce()
      expect(onConfirm).not.toHaveBeenCalled()
    })

    it('enthält deutsche Textbausteine (Gegenprobe zur Prüfung der Übersetzungen)', () => {
      show()
      expect(countGermanFragments(container)).toBeGreaterThan(2)
    })
  })

  describe.each([
    ['en', 'Assign position'],
    ['fr', 'Affecter un poste'],
  ] as const)('%s', (locale, headingText) => {
    const t = MESSAGES[locale].pool
    const common = MESSAGES[locale].common

    it('schreibt den ganzen Dialog in der Sprache der Oberfläche', () => {
      show({}, locale)

      expect(heading()).toBe(headingText)
      expectNoGerman(container, locale)
      expect(container.querySelector('form > div > p')?.textContent).toBe(
        locale === 'en' ? `Person: Alpha [a1]Formerly: ${FORMER}` : `Personne\u00A0: Alpha [a1]Précédemment\u00A0: ${FORMER}`,
      )
      expect(labels()).toEqual(
        locale === 'en'
          ? ['Find position (vacant or with a free share)', 'Vacant position or part-vacancy']
          : ['Rechercher un poste (vacant ou avec quote-part libre)', 'Poste vacant ou vacance partielle'],
      )
      expect(search().placeholder).toBe(locale === 'en' ? 'ID, function, location or grade' : 'ID, fonction, site ou grade')
      expect(count()).toBe(locale === 'en' ? '3 of 3 positions with free capacity' : '3 sur 3 postes avec capacité libre')
      expect(hint()).toBe(t.assign.hint)
      expect(button(common.cancel)).toBeDefined()
      expect(button(common.apply).disabled).toBe(false)
      // Die Stellen (Bezeichnungen aus den Daten) bleiben unverändert.
      expect(options()).toEqual(CANDIDATES.map((candidate) => candidate.label))
    })

    it('beugt die Zahl der Stellen und nennt, wenn keine frei ist', () => {
      show({ candidates: [CANDIDATES[0]], presetId: undefined }, locale)
      expect(count()).toBe(locale === 'en' ? '1 of 1 position with free capacity' : '1 sur 1 poste avec capacité libre')

      enter(search(), 'gibt es nicht')
      expect(count()).toBe(locale === 'en' ? '0 of 1 position with free capacity' : '0 sur 1 poste avec capacité libre')

      show({ candidates: [], presetId: undefined }, locale)
      expect(count()).toBe(t.shared.noCapacity)
      expect(button(common.apply).disabled).toBe(true)
      expectNoGerman(container, locale)
    })

    it('sucht, wählt und übernimmt wie auf Deutsch', () => {
      show({}, locale)

      enter(search(), 'role x')
      expect(options()).toEqual([CANDIDATES[0].label])
      act(() => button(common.apply).click())
      expect(onConfirm).toHaveBeenLastCalledWith('N1')

      enter(search(), '')
      enter(list(), 'N3')
      act(() => [...list().options][2].dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
      expect(onConfirm).toHaveBeenLastCalledWith('N3')

      act(() => button(common.cancel).click())
      expect(onClose).toHaveBeenCalledOnce()
    })
  })
})
