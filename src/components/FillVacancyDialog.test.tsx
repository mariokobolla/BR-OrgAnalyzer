// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { FillVacancyDialog, type FillCandidate, type FillChoice } from './FillVacancyDialog.tsx'

type Props = ComponentProps<typeof FillVacancyDialog>

/**
 * Neutrale Beispieldaten: erfundene Namen und Bezeichnungen, die nur in den Daten stehen. Die Beschriftungen der
 * Kandidaten kommen fertig von außen (Teil der Anwendung).
 */
const TARGET = 'N1 Role X (vacant)'
const CANDIDATES: readonly FillCandidate[] = [
  { key: 'A1', id: 'A1', label: 'A1 Alpha [a1] (Role A)', reports: 0 },
  { key: 'A2', id: 'A2', label: 'A2 Beta [a2] (Role B)', reports: 2 },
  { key: 'A3#1', id: 'A3', occupantIndex: 1, label: 'A3 Gamma [a3] · 40% (Role C)', reports: 1, stays: 'Delta' },
]

/** Gibt einen Wert so ein wie ein Mensch: React liest ihn über das native Setzen und das Ereignis `input` bzw. `change`. */
function enter(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const isSelect = element instanceof HTMLSelectElement
  const prototype = isSelect ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  act(() => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(new Event(isSelect ? 'change' : 'input', { bubbles: true }))
  })
}

describe('FillVacancyDialog: Vakante Stelle oder Teilvakanz besetzen', () => {
  let container: HTMLDivElement
  let root: Root
  const onConfirm = vi.fn<(choice: FillChoice) => void>()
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
      <FillVacancyDialog targetLabel={TARGET} candidates={CANDIDATES} onConfirm={onConfirm} onClose={onClose} {...overrides} />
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
  const lead = () => [...container.querySelectorAll('.px-5.py-4 > p')].map((paragraph) => paragraph.textContent)
  const legends = () => [...container.querySelectorAll('legend')].map((legend) => legend.textContent)
  const search = () => container.querySelector<HTMLInputElement>('input[type="search"]')!
  const list = () => container.querySelector('select')!
  const options = () => [...list().options].map((option) => option.textContent)
  const count = () => container.querySelector(`[id$="-count"]`)?.textContent
  const labels = () => [...container.querySelectorAll('label')].map((label) => label.textContent)
  /** Name und Erläuterung jeder Auswahl; `radio(text)` ist das Optionsfeld dazu. */
  const radioLabels = () => [...container.querySelectorAll('label')].filter((label) => label.querySelector('input[type="radio"]') !== null)
  const choices = () =>
    radioLabels().map((label) => [
      label.querySelector('.font-semibold')?.firstChild?.textContent,
      label.querySelector('.font-semibold > span')?.textContent,
    ])
  const radio = (text: string) =>
    radioLabels().find((label) => label.querySelector('.font-semibold')?.firstChild?.textContent === text)!.querySelector('input')!
  const stays = () => container.querySelector('p.rounded-md')?.textContent
  const button = (text: string) => [...container.querySelectorAll('button')].find((candidate) => candidate.textContent === text)!

  describe('Deutsch (unverändert)', () => {
    it('lässt die Person im Dialog wählen und erklärt die Liste', () => {
      show()

      expect(container.querySelector('dialog')?.hasAttribute('open')).toBe(true)
      expect(heading()).toBe('Vakante Stelle besetzen')
      expect(container.querySelector('dialog')?.getAttribute('aria-labelledby')).toBe(container.querySelector('h2')?.id)
      expect(lead()[0]).toBe('Vakante Stelle: N1 Role X (vacant)')
      expect(labels()).toEqual(['Person suchen', 'Person (besetzte Stelle)'])
      expect(search().placeholder).toBe('Name, Personalnummer, ID oder Funktion')
      expect(options()).toEqual(CANDIDATES.map((candidate) => candidate.label))
      expect(count()).toBe('3 von 3 Personen')
      expect(legends()).toEqual([])
      expect(button('Abbrechen')).toBeDefined()
      expect(button('Übernehmen').disabled).toBe(true)
    })

    it('nennt bei einer Teilvakanz den freien Anteil', () => {
      show({ partial: true, targetLabel: 'N1 Role X – 40% frei' })

      expect(heading()).toBe('Teilvakanz besetzen')
      expect(lead()).toEqual([
        'Stelle mit freiem Anteil: N1 Role X – 40% frei',
        'Die Person kommt zu den bisherigen Besetzungen hinzu; sie erhält ihren Arbeitszeitanteil, höchstens den freien Anteil der Stelle.',
      ])
    })

    it('sucht, wählt und übernimmt mit „Übernehmen“ oder Doppelklick (Nachbesetzung vorbelegt)', () => {
      show()

      enter(search(), 'beta')
      expect(count()).toBe('1 von 3 Personen')
      expect(options()).toEqual(['A2 Beta [a2] (Role B)'])
      // Eine ausgeblendete Person gilt nicht als gewählt.
      expect(button('Übernehmen').disabled).toBe(true)
      enter(list(), 'A2')
      act(() => button('Übernehmen').click())
      expect(onConfirm).toHaveBeenLastCalledWith({ sourceId: 'A2', action: 'fill', backfill: true })

      enter(search(), '')
      enter(list(), 'A3#1')
      act(() => [...list().options][2].dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
      expect(onConfirm).toHaveBeenLastCalledWith({ sourceId: 'A3', occupantIndex: 1, action: 'fill', backfill: true })
    })

    it('nennt, wenn niemand die Stelle übernehmen kann', () => {
      show({ candidates: [] })
      expect(count()).toBe('Es gibt keine besetzte Stelle, deren Person die Stelle übernehmen könnte.')
    })

    it('fragt bei feststehender Person nach der Nachbesetzung und nennt aufrückende Unterstellte', () => {
      show({ presetKey: 'A2', canSubordinate: true })

      expect(lead()).toEqual(['Vakante Stelle: N1 Role X (vacant)', 'Person: A2 Beta [a2] (Role B)'])
      expect(legends()).toEqual(['Was soll geschehen?', 'Bisherige Stelle A2 nachbesetzen?'])
      expect(choices()).toEqual([
        ['Stelle besetzen (empfohlen)', 'Die Person wechselt auf die Stelle. Titel, Grade, Abteilung, Standort und Führungskraft der Stelle bleiben.'],
        ['Als Führungskraft unterstellen', 'Die Person wird der vakanten Stelle unterstellt; die Vakanz bleibt bestehen.'],
        ['Ja, als vakant markieren', 'Die Stelle bleibt bestehen und wird zur Ausschreibung (§ 93) vorgemerkt.'],
        ['Nein, Stelle entfällt', 'Die Stelle wird entfernt; 2 unterstellte Stellen rücken zur nächsthöheren Führungskraft auf.'],
      ])

      show({ presetKey: 'A1' })
      expect(choices()[3][1]).toBe('Die Stelle wird aus dem SOLL entfernt.')
      show({ presetKey: 'A3#1' })
      expect(stays()).toBe(
        'Die bisherige Stelle A3 bleibt mit Delta besetzt; der frei gewordene Anteil ist eine Teilvakanz (Ausschreibung § 93 BetrVG / Aufstockung § 9 TzBfG prüfen).',
      )
    })

    it('nennt bei einer Unterstellung, warum sie nicht möglich ist, und meldet die Wahl', () => {
      show({ presetKey: 'A1' })
      expect(choices()[1][1]).toBe(
        'Nicht möglich: Die Person ist der Stelle bereits unterstellt oder ihr übergeordnet, oder sie teilt sich ihre Stelle mit anderen.',
      )
      expect(radio('Als Führungskraft unterstellen').disabled).toBe(true)

      act(() => radio('Nein, Stelle entfällt').click())
      act(() => button('Übernehmen').click())
      expect(onConfirm).toHaveBeenLastCalledWith({ sourceId: 'A1', action: 'fill', backfill: false })

      show({ presetKey: 'A2', canSubordinate: true })
      act(() => radio('Als Führungskraft unterstellen').click())
      act(() => button('Übernehmen').click())
      expect(onConfirm).toHaveBeenLastCalledWith({ sourceId: 'A2', action: 'subordinate', backfill: false })
    })

    it('schließt mit „Abbrechen“', () => {
      show()
      act(() => button('Abbrechen').click())
      expect(onClose).toHaveBeenCalledOnce()
      expect(onConfirm).not.toHaveBeenCalled()
    })

    it('enthält deutsche Textbausteine (Gegenprobe zur Prüfung der Übersetzungen)', () => {
      show({ presetKey: 'A2', canSubordinate: true })
      expect(countGermanFragments(container)).toBeGreaterThan(5)
    })
  })

  describe.each([
    ['en', 'Fill vacant position', 'Fill part-vacancy'],
    ['fr', 'Pourvoir le poste vacant', 'Pourvoir la vacance partielle'],
  ] as const)('%s', (locale, headingVacant, headingPartial) => {
    const t = MESSAGES[locale].pool
    const common = MESSAGES[locale].common

    it('schreibt die Auswahl der Person in der Sprache der Oberfläche', () => {
      show({}, locale)

      expect(heading()).toBe(headingVacant)
      expectNoGerman(container, locale)
      expect(lead()[0]).toBe(locale === 'en' ? 'Vacant position: N1 Role X (vacant)' : 'Poste vacant\u00A0: N1 Role X (vacant)')
      expect(labels()).toEqual(
        locale === 'en' ? ['Find person', 'Person (filled position)'] : ['Rechercher une personne', 'Personne (poste occupé)'],
      )
      expect(search().placeholder).toBe(locale === 'en' ? 'Name, personnel number, ID or function' : 'Nom, matricule, ID ou fonction')
      expect(count()).toBe(locale === 'en' ? '3 of 3 persons' : '3 sur 3 personnes')
      expect(options()).toEqual(CANDIDATES.map((candidate) => candidate.label))
      expect(button(common.cancel)).toBeDefined()
      expect(button(common.apply).disabled).toBe(true)
    })

    it('beugt die Zahl der Personen und nennt, wenn niemand in Frage kommt', () => {
      show({ candidates: [CANDIDATES[0]] }, locale)
      expect(count()).toBe(locale === 'en' ? '1 of 1 person' : '1 sur 1 personne')

      show({ candidates: [] }, locale)
      expect(count()).toBe(t.fill.none)
      expect(t.fill.none).toBe(
        locale === 'en'
          ? 'There is no filled position whose person could take over the position.'
          : 'Il n’existe aucun poste occupé dont la personne pourrait reprendre le poste.',
      )
      expectNoGerman(container, locale)
    })

    it('nennt bei einer Teilvakanz den freien Anteil in der Sprache', () => {
      show({ partial: true, targetLabel: 'N1 Role X – 40% free' }, locale)

      expect(heading()).toBe(headingPartial)
      expect(lead()).toEqual([
        locale === 'en' ? 'Position with a free share: N1 Role X – 40% free' : 'Poste avec quote-part libre\u00A0: N1 Role X – 40% free',
        t.fill.partialHint,
      ])
      expectNoGerman(container, locale)
    })

    it('schreibt bei feststehender Person die Fragen zu Stelle und Nachbesetzung', () => {
      show({ presetKey: 'A2', canSubordinate: true }, locale)

      expectNoGerman(container, locale)
      expect(lead()[1]).toBe(locale === 'en' ? 'Person: A2 Beta [a2] (Role B)' : 'Personne\u00A0: A2 Beta [a2] (Role B)')
      expect(legends()).toEqual(
        locale === 'en'
          ? ['What should happen?', 'Backfill the previous position A2?']
          : ['Que doit-il se passer\u00A0?', 'Repourvoir le poste précédent A2\u00A0?'],
      )
      expect(choices()).toEqual([
        [t.fill.fillOption.label, t.fill.fillOption.hint],
        [t.fill.subordinateOption.label, t.fill.subordinateOption.hint],
        [t.fill.backfillYes.label, t.fill.backfillYes.hint],
        [t.fill.backfillNo.label, t.fill.backfillNo.hintReports(t.shared.promotion(2))],
      ])
      expect(choices()[0][0]).toBe(locale === 'en' ? 'Fill the position (recommended)' : 'Pourvoir le poste (recommandé)')
      expect(choices()[3]).toEqual(
        locale === 'en'
          ? ['No, the position is removed', 'The position is removed; 2 subordinate positions move up to the next higher manager.']
          : ['Non, le poste est supprimé', 'Le poste est supprimé\u00A0; 2 postes subordonnés sont rattachés au supérieur hiérarchique suivant.'],
      )

      show({ presetKey: 'A1' }, locale)
      expect(choices()[1][1]).toBe(t.fill.subordinateOption.notPossible)
      expect(choices()[3][1]).toBe(t.fill.backfillNo.hint)
      expect(choices()[3][1]).toBe(
        locale === 'en' ? 'The position is removed from the target state.' : 'Le poste est supprimé de la situation cible.',
      )
      expectNoGerman(container, locale)

      show({ presetKey: 'A3#1' }, locale)
      expect(stays()).toBe(t.fill.stays('A3', 'Delta'))
      expect(stays()).toBe(
        locale === 'en'
          ? 'The previous position A3 remains filled by Delta; the share that has become free is a part-vacancy (check internal posting § 93 BetrVG / increase in working hours § 9 TzBfG).'
          : 'Le poste précédent A3 reste occupé par Delta\u00A0; la quote-part libérée est une vacance partielle (vérifier la publication interne § 93 BetrVG / l’augmentation du temps de travail § 9 TzBfG).',
      )
      expectNoGerman(container, locale)
    })

    it('sucht, wählt und übernimmt die Person, Nachbesetzung und Unterstellung wie auf Deutsch', () => {
      show({}, locale)
      enter(search(), 'gamma')
      expect(options()).toEqual([CANDIDATES[2].label])
      enter(list(), 'A3#1')
      act(() => button(common.apply).click())
      expect(onConfirm).toHaveBeenLastCalledWith({ sourceId: 'A3', occupantIndex: 1, action: 'fill', backfill: true })

      show({ presetKey: 'A2', canSubordinate: true }, locale)
      act(() => radio(t.fill.backfillNo.label).click())
      act(() => button(common.apply).click())
      expect(onConfirm).toHaveBeenLastCalledWith({ sourceId: 'A2', action: 'fill', backfill: false })

      act(() => radio(t.fill.subordinateOption.label).click())
      act(() => button(common.apply).click())
      expect(onConfirm).toHaveBeenLastCalledWith({ sourceId: 'A2', action: 'subordinate', backfill: false })

      act(() => button(common.cancel).click())
      expect(onClose).toHaveBeenCalledOnce()
    })

    it('lässt Nutzerdaten unübersetzt: Stelle, Personen und Bezeichnungen bleiben deutsch', () => {
      show(
        {
          targetLabel: 'P012 Senior Analyst (vakant)',
          candidates: [{ key: 'P005', id: 'P005', label: 'P005 Emil Probe [b10003] (Sachbearbeiter Zahlungsverkehr)', reports: 0 }],
        },
        locale,
      )

      expect(lead()[0]).toContain('P012 Senior Analyst (vakant)')
      expect(options()).toEqual(['P005 Emil Probe [b10003] (Sachbearbeiter Zahlungsverkehr)'])
      expectNoGerman(container, locale, ['Emil Probe', 'Sachbearbeiter Zahlungsverkehr', '(vakant)'])
    })
  })
})
