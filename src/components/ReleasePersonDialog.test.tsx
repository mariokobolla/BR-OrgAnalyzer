// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { POOL1_TITLE } from '../utils/pool.ts'
import type { ReleaseMode } from '../utils/pool.ts'
import { ReleasePersonDialog } from './ReleasePersonDialog.tsx'

type Props = ComponentProps<typeof ReleasePersonDialog>

/** Neutrale Beispieldaten: erfundene Namen und Bezeichnungen, die nur in den Daten stehen. */
const POSITION = 'A1 Alpha [a1] (Role A)'
const BASE: Props = {
  positionLabel: POSITION,
  reports: 0,
  external: false,
  onConfirm: () => undefined,
  onClose: () => undefined,
}

/** Eine Person ohne Unterstellte, mehrere Personen mit zwei Unterstellten, eine einzelne Person einer geteilten Stelle. */
const ONE: Partial<Props> = {}
const MANY: Partial<Props> = { persons: 2, reports: 2 }
const SINGLE: Partial<Props> = { persons: 2, person: 'Alpha [a1]', sharedWith: 'Beta' }

describe('ReleasePersonDialog: Besetzte Stelle im SOLL entfernen', () => {
  let container: HTMLDivElement
  let root: Root
  const onConfirm = vi.fn<(mode: ReleaseMode, transfer: boolean, objection?: boolean) => void>()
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
    const dialog = <ReleasePersonDialog {...BASE} onConfirm={onConfirm} onClose={onClose} {...overrides} />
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
  const lead = () => [...container.querySelectorAll('.px-5.py-4 > p:not(.rounded-md)')].map((paragraph) => paragraph.textContent)
  const legends = () => [...container.querySelectorAll('legend')].map((legend) => legend.textContent)
  /** Beschriftung und Erläuterung jeder Auswahl: Optionsfeld, Name und Hinweis. */
  const choices = () =>
    [...container.querySelectorAll('label')].map((label) => [
      label.querySelector('.font-semibold')?.firstChild?.textContent,
      label.querySelector('.font-semibold > span')?.textContent,
    ])
  const radio = (text: string) =>
    [...container.querySelectorAll('label')].find((label) => label.querySelector('.font-semibold')?.firstChild?.textContent === text)!.querySelector('input')!
  const external = () => container.querySelector('p.rounded-md')?.textContent
  const button = (text: string) => [...container.querySelectorAll('button')].find((candidate) => candidate.textContent === text)!

  describe('Deutsch (unverändert)', () => {
    it('fragt bei einer besetzten Stelle ohne Unterstellte nach Stelle und Person', () => {
      show(ONE)

      expect(container.querySelector('dialog')?.hasAttribute('open')).toBe(true)
      expect(heading()).toBe('Besetzte Stelle entfernen')
      expect(lead()).toEqual(['Stelle: A1 Alpha [a1] (Role A)'])
      expect(legends()).toEqual(['Was soll geschehen?', 'In welchen Pool kommt die Person?'])
      expect(choices()).toEqual([
        [
          'Nur Person von Stelle lösen (Stelle wird vakant)',
          'Die Kachel bleibt als vakante Stelle im Baum und wird zur Ausschreibung (§ 93) vorgemerkt. Die Person kommt in den gewählten Pool.',
        ],
        ['Stelle streichen, Person in den Pool verschieben', 'Die Kachel wird gelöscht. Die Person kommt in den gewählten Pool.'],
        [
          'Stelle und Person komplett entfernen (z. B. Austritt/Rente)',
          'Wie bisheriges Löschen: Die Kachel wird gelöscht. Die Person kommt nicht in den Pool; im Vergleich gilt das als Wegfall.',
        ],
        [
          'Pool 1: Ohne Stelle / Verbleib ungeklärt (Alt-AG)',
          'Zählt voll bei den Verbleibsanfragen (§ 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG).',
        ],
        [
          'In Pool 2 verschieben (Übergang § 613a BGB)',
          'Übergang zum neuen Arbeitgeber: kein Personalabbau und keine Verbleibsanfrage. Ein Widerspruch (§ 613a Abs. 6 BGB) führt die Person später zurück in Pool 1.',
        ],
      ])
      expect(POOL1_TITLE).toBe('Pool 1: Ohne Stelle / Verbleib ungeklärt (Alt-AG)')
      expect(external()).toBeUndefined()
      expect(button('Abbrechen')).toBeDefined()
      expect(button('Übernehmen')).toBeDefined()
    })

    it('nennt bei mehreren Personen und Unterstellten die Mehrzahl und das Aufrücken', () => {
      show({ ...MANY, external: true })

      expect(heading()).toBe('Besetzte Stelle entfernen')
      expect(legends()[1]).toBe('In welchen Pool kommen die Personen?')
      expect(choices().slice(0, 3)).toEqual([
        [
          'Nur Personen von Stelle lösen (Stelle wird vakant)',
          'Die Kachel bleibt als vakante Stelle im Baum und wird zur Ausschreibung (§ 93) vorgemerkt. Die Personen kommen in den gewählten Pool.',
        ],
        [
          'Stelle streichen, alle Personen in den Pool verschieben',
          'Die Kachel wird gelöscht; 2 unterstellte Stellen rücken zur nächsthöheren Führungskraft auf. Die Personen kommen in den gewählten Pool.',
        ],
        [
          'Stelle und alle Personen komplett entfernen (z. B. Austritt/Rente)',
          'Wie bisheriges Löschen: Die Kachel wird gelöscht; 2 unterstellte Stellen rücken zur nächsthöheren Führungskraft auf. Die Personen kommen nicht in den Pool; im Vergleich gilt das als Wegfall.',
        ],
      ])
      expect(external()).toBe('Die Stelle ist extern besetzt: Externe zählen weder bei Verbleibsanfragen noch beim Personalabbau (§ 111 BetrVG).')
    })

    it('nennt bei genau einem Unterstellten die Einzahl', () => {
      show({ reports: 1 })
      expect(choices()[1][1]).toBe('Die Kachel wird gelöscht; 1 unterstellte Stelle rückt zur nächsthöheren Führungskraft auf. Die Person kommt in den gewählten Pool.')
    })

    it('löst eine einzelne Person einer geteilten Stelle: Teilvakanz, kein Streichen der Stelle', () => {
      show({ ...SINGLE, external: true })

      expect(heading()).toBe('Person von geteilter Stelle lösen')
      expect(lead()).toEqual(['Stelle: A1 Alpha [a1] (Role A)', 'Person: Alpha [a1]'])
      expect(legends()[1]).toBe('In welchen Pool kommt die Person?')
      expect(choices().slice(0, 2)).toEqual([
        [
          'Nur diese Person von der Stelle lösen (Teilvakanz)',
          'Die Stelle bleibt mit Beta besetzt; der frei gewordene Anteil ist eine Teilvakanz (Ausschreibung § 93 BetrVG, Aufstockung § 9 TzBfG). Die Person kommt in den gewählten Pool.',
        ],
        [
          'Diese Person komplett entfernen (z. B. Austritt/Rente)',
          'Die Person kommt nicht in den Pool; die Stelle bleibt mit Beta besetzt, der Anteil ist Teilvakanz. Im Vergleich gilt das als Wegfall.',
        ],
      ])
      expect(container.querySelectorAll('input[name$="-mode"]')).toHaveLength(2)
      expect(external()).toBe('Die Person ist extern: Externe zählen weder bei Verbleibsanfragen noch beim Personalabbau (§ 111 BetrVG).')
    })

    it('nennt bei einer extern besetzten einzelnen Person „Die Person ist extern“', () => {
      show({ external: true })
      expect(external()).toBe('Die Person ist extern: Externe zählen weder bei Verbleibsanfragen noch beim Personalabbau (§ 111 BetrVG).')
    })

    it('meldet Standard, Pool 2 und Streichen mit der Wahl des Pools', () => {
      show(MANY)
      act(() => button('Übernehmen').click())
      expect(onConfirm).toHaveBeenLastCalledWith('VACATE', false)

      act(() => radio('In Pool 2 verschieben (Übergang § 613a BGB)').click())
      act(() => radio('Stelle streichen, alle Personen in den Pool verschieben').click())
      act(() => button('Übernehmen').click())
      expect(onConfirm).toHaveBeenLastCalledWith('DISSOLVE', true)
    })

    it('sperrt die Wahl des Pools beim kompletten Entfernen und meldet „kein Pool“', () => {
      show(ONE)
      act(() => radio('In Pool 2 verschieben (Übergang § 613a BGB)').click())
      act(() => radio('Stelle und Person komplett entfernen (z. B. Austritt/Rente)').click())

      expect(container.querySelectorAll('fieldset')[1].disabled).toBe(true)
      act(() => button('Übernehmen').click())
      expect(onConfirm).toHaveBeenLastCalledWith('REMOVE', false)
    })

    it('schließt mit „Abbrechen“', () => {
      show(ONE)
      act(() => button('Abbrechen').click())
      expect(onClose).toHaveBeenCalledOnce()
      expect(onConfirm).not.toHaveBeenCalled()
    })

    it('enthält deutsche Textbausteine (Gegenprobe zur Prüfung der Übersetzungen)', () => {
      show(MANY)
      expect(countGermanFragments(container)).toBeGreaterThan(5)
    })
  })

  describe('Käufer-Niederlassung im Aufbau: Übergang ohne Stelle oder Widerspruch statt Pool 1 und Pool 2', () => {
    it('fragt nach dem Verbleib im Übergang oder dem Widerspruch und meldet die Wahl', () => {
      show({ ...ONE, acquirer: { canObject: true } })

      expect(legends()).toEqual(['Was soll geschehen?', 'Was geschieht mit der Person?'])
      expect(choices().slice(3)).toEqual([
        [
          'Übergang ohne Stelle (§ 613a BGB) – Zuordnung offen',
          'Das Arbeitsverhältnis geht weiter über; die Person lässt sich einer anderen Stelle zuordnen.',
        ],
        [
          'Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB)',
          'Die Person bleibt bei der Bank SE: Der Widerspruch wird dort erfasst (Pool 1, Verbleib ungeklärt), hier entfällt sie.',
        ],
      ])

      act(() => button('Übernehmen').click())
      expect(onConfirm).toHaveBeenLastCalledWith('VACATE', true, false)

      act(() => radio('Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB)').click())
      act(() => radio('Stelle streichen, Person in den Pool verschieben').click())
      act(() => button('Übernehmen').click())
      expect(onConfirm).toHaveBeenLastCalledWith('DISSOLVE', true, true)

      act(() => radio('Stelle und Person komplett entfernen (z. B. Austritt/Rente)').click())
      act(() => button('Übernehmen').click())
      expect(onConfirm).toHaveBeenLastCalledWith('REMOVE', false, false)
    })

    it('bietet den Widerspruch nur an, wenn er möglich ist (eine interne Person)', () => {
      show({ ...MANY, acquirer: { canObject: false } })

      expect(legends()).toEqual(['Was soll geschehen?', 'Was geschieht mit den Personen?'])
      expect(choices().slice(3).map(([label]) => label)).toEqual(['Übergang ohne Stelle (§ 613a BGB) – Zuordnung offen'])
      act(() => button('Übernehmen').click())
      expect(onConfirm).toHaveBeenLastCalledWith('VACATE', true, false)
    })

    it('übersetzt die Fragen der Käufer-Niederlassung', () => {
      show({ ...ONE, acquirer: { canObject: true } }, 'en')
      expect(legends()).toEqual(['What should happen?', 'What happens to the person?'])
      expectNoGerman(container, 'en')
    })
  })

  describe.each([
    ['en', 'Remove filled position', 'Release person from shared position'],
    ['fr', 'Supprimer un poste occupé', 'Détacher une personne d’un poste partagé'],
  ] as const)('%s', (locale, headingPosition, headingPerson) => {
    const t = MESSAGES[locale].pool
    const common = MESSAGES[locale].common

    it('schreibt den ganzen Dialog für eine Person in der Sprache der Oberfläche', () => {
      show(ONE, locale)

      expect(heading()).toBe(headingPosition)
      expectNoGerman(container, locale)
      expect(lead()).toEqual([locale === 'en' ? 'Position: A1 Alpha [a1] (Role A)' : 'Poste\u00A0: A1 Alpha [a1] (Role A)'])
      expect(legends()).toEqual(
        locale === 'en'
          ? ['What should happen?', 'Which pool does the person go to?']
          : ['Que doit-il se passer\u00A0?', 'Dans quel pool la personne est-elle placée\u00A0?'],
      )
      expect(choices()).toEqual([
        [t.release.vacate.one.label, t.release.vacate.one.hint],
        [t.release.dissolve.one.label, t.release.dissolve.one.hint('')],
        [t.release.remove.one.label, t.release.remove.one.hint('')],
        [t.names.pool1, t.release.pool1Hint],
        [t.release.pool2.label, t.release.pool2.hint],
      ])
      expect(choices()[0][0]).toBe(
        locale === 'en'
          ? 'Release only the person from the position (position becomes vacant)'
          : 'Détacher uniquement la personne du poste (le poste devient vacant)',
      )
      expect(choices()[3][0]).toBe(
        locale === 'en'
          ? 'Pool 1: No position / retention unresolved (former employer)'
          : 'Pool 1\u00A0: Sans poste / maintien non résolu (ancien employeur)',
      )
      expect(button(common.cancel)).toBeDefined()
      expect(button(common.apply)).toBeDefined()
    })

    it('nennt bei mehreren Personen die Mehrzahl, das Aufrücken (Einzahl und Mehrzahl) und externe Besetzung', () => {
      show({ ...MANY, external: true }, locale)

      expectNoGerman(container, locale)
      expect(choices().slice(0, 3)).toEqual([
        [t.release.vacate.many.label, t.release.vacate.many.hint],
        [t.release.dissolve.many.label, t.release.dissolve.many.hint(t.shared.promotion(2))],
        [t.release.remove.many.label, t.release.remove.many.hint(t.shared.promotion(2))],
      ])
      expect(choices()[1][1]).toBe(
        locale === 'en'
          ? 'The tile is deleted; 2 subordinate positions move up to the next higher manager. The persons go to the selected pool.'
          : 'La tuile est supprimée\u00A0; 2 postes subordonnés sont rattachés au supérieur hiérarchique suivant. Les personnes sont placées dans le pool choisi.',
      )
      expect(legends()[1]).toBe(
        locale === 'en' ? 'Which pool do the persons go to?' : 'Dans quel pool les personnes sont-elles placées\u00A0?',
      )
      expect(external()).toBe(t.release.externalPosition)

      show({ reports: 1 }, locale)
      expect(choices()[1][1]).toBe(
        locale === 'en'
          ? 'The tile is deleted; 1 subordinate position moves up to the next higher manager. The person goes to the selected pool.'
          : 'La tuile est supprimée\u00A0; 1 poste subordonné est rattaché au supérieur hiérarchique suivant. La personne est placée dans le pool choisi.',
      )
    })

    it('löst eine einzelne Person einer geteilten Stelle (Teilvakanz) in der Sprache', () => {
      show({ ...SINGLE, external: true }, locale)

      expect(heading()).toBe(headingPerson)
      expect(lead()).toEqual([
        locale === 'en' ? 'Position: A1 Alpha [a1] (Role A)' : 'Poste\u00A0: A1 Alpha [a1] (Role A)',
        locale === 'en' ? 'Person: Alpha [a1]' : 'Personne\u00A0: Alpha [a1]',
      ])
      expect(choices().slice(0, 2)).toEqual([
        [t.release.vacate.single.label, t.release.vacate.single.hint('Beta')],
        [t.release.remove.single.label, t.release.remove.single.hint('Beta')],
      ])
      expect(choices()[0][1]).toBe(
        locale === 'en'
          ? 'The position remains filled by Beta; the share that has become free is a part-vacancy (internal posting § 93 BetrVG, increase in working hours § 9 TzBfG). The person goes to the selected pool.'
          : 'Le poste reste occupé par Beta\u00A0; la quote-part libérée est une vacance partielle (publication interne § 93 BetrVG, augmentation du temps de travail § 9 TzBfG). La personne est placée dans le pool choisi.',
      )
      expect(external()).toBe(t.release.externalPerson)
      expectNoGerman(container, locale)
    })

    it('meldet Streichen mit Pool 2, Standard und komplettes Entfernen wie auf Deutsch', () => {
      show(MANY, locale)
      act(() => button(common.apply).click())
      expect(onConfirm).toHaveBeenLastCalledWith('VACATE', false)

      act(() => radio(t.release.pool2.label).click())
      act(() => radio(t.release.dissolve.many.label).click())
      act(() => button(common.apply).click())
      expect(onConfirm).toHaveBeenLastCalledWith('DISSOLVE', true)

      act(() => radio(t.release.remove.many.label).click())
      expect(container.querySelectorAll('fieldset')[1].disabled).toBe(true)
      act(() => button(common.apply).click())
      expect(onConfirm).toHaveBeenLastCalledWith('REMOVE', false)

      act(() => button(common.cancel).click())
      expect(onClose).toHaveBeenCalledOnce()
    })

    it('lässt Nutzerdaten unübersetzt: Stelle und Person bleiben, wie sie übergeben werden', () => {
      show({ positionLabel: 'P005 Emil Probe [b10003] (Sachbearbeiter Zahlungsverkehr)', ...SINGLE, person: 'Emil Probe [b10003]', sharedWith: 'Erika Muster' }, locale)

      expect(lead()[0]).toContain('P005 Emil Probe [b10003] (Sachbearbeiter Zahlungsverkehr)')
      expect(lead()[1]).toContain('Emil Probe [b10003]')
      expect(choices()[0][1]).toContain('Erika Muster')
      expectNoGerman(container, locale, ['Emil Probe', 'Sachbearbeiter Zahlungsverkehr', 'Erika Muster'])
    })
  })
})
