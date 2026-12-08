// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import type { MeetingMeta, OrgTree } from '../types.ts'
import { releasePerson } from '../utils/pool.ts'
import { parseQuickInput } from '../utils/quickInput.ts'
import { reverseEngineerTom, newCapability } from '../utils/tom.ts'
import { removeNode, updateNode } from '../utils/treeEdit.ts'
import type { XmlBoardState } from '../utils/xmlSerialization.ts'
import { SplitDialog } from './SplitDialog.tsx'

/** Neutrale Beispieldaten: Namen und Bezeichnungen sind erfunden; sie stehen nur in den Daten, nicht in den Texten des Dialogs. */
const ORG = parseQuickInput(`ID;Name;Personalnummer;Titel;Standort;Grade;Abteilung;Manager-ID
R1;Alpha;p1;Role R;FRA;14;Root Dept;
D1;Beta;p2;Role D1;FRA;12;Dept One;R1
E1;Gamma;p3;Role E1;FRA;9;;D1
E2;Delta;p4;Role E2;FRA;9;;D1
D2;Epsilon;p5;Role D2;FRA;12;Dept Two;R1
E3;Zeta;p6;Role D2;FRA;9;;D2
`).tree
const META: MeetingMeta = { title: 'Example', division: '', meetingDate: '', agendaItem: '' }

const stateOf = (ist: OrgTree, extra: Partial<XmlBoardState> = {}): XmlBoardState => ({ meta: META, ist, soll: ist, sollPool: [], tom: reverseEngineerTom(ist), ...extra })

/** Der Funktionsblock von Dept Two ist von Hand angelegt, damit dort genau einer (Einzahl) zugeordnet ist; Dept One hat drei. */
const manualBlock = { ...newCapability([]), id: 'CAP90', name: 'Block Two', department: 'Dept Two', sourceNodeIds: ['D2', 'E3'] }
const blocks = () => [...reverseEngineerTom(ORG).filter((capability) => capability.department !== 'Dept Two'), manualBlock]

/** In Dept Two entfällt E3 im SOLL, in Dept One liegt die Person von E1 im Pool */
function board(): XmlBoardState {
  const released = releasePerson({ soll: removeNode(ORG, 'E3'), sollPool: [] }, 'E1', 'VACATE', ORG)
  return stateOf(ORG, { soll: released.soll, sollPool: released.sollPool, tom: blocks() })
}

/** Keine Stelle hat Unterstellte: Es lässt sich nichts zerlegen. */
const flat = (): XmlBoardState => stateOf(parseQuickInput('ID;Name;Titel;Standort;Manager-ID\nF1;Alpha;Role F;FRA;\nF2;Beta;Role G;FRA;\n').tree)

/** Die Wurzel hat weder Bezeichnung noch Namen */
const unnamed = (): XmlBoardState => stateOf(updateNode(ORG, 'R1', { title: '', name: '' }))

describe('SplitDialog: Nach Bereichen/Abteilungen zerlegen', () => {
  let container: HTMLDivElement
  let root: Root
  const onConfirm = vi.fn()
  const onClose = vi.fn()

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

  const show = (locale: Locale = 'de', state: XmlBoardState = board()) =>
    act(() =>
      root.render(
        <I18nProvider locale={locale} storage={null}>
          <SplitDialog state={state} onConfirm={onConfirm} onClose={onClose} />
        </I18nProvider>,
      ),
    )

  const button = (text: string) => [...container.querySelectorAll('button')].find((candidate) => candidate.textContent === text)!
  const legend = () => container.querySelector('legend')?.textContent
  const levels = () => [...container.querySelectorAll('option')].map((option) => option.textContent)
  const candidates = () => [...container.querySelectorAll('ul li label')].map((label) => label.textContent)
  const boxes = () => [...container.querySelectorAll<HTMLInputElement>('ul input[type="checkbox"]')]
  const submit = () => container.querySelector<HTMLButtonElement>('button[type="submit"]')!
  const choose = (level: number) =>
    act(() => {
      const select = container.querySelector('select')!
      select.value = String(level)
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })

  describe('Deutsch (unverändert)', () => {
    it('öffnet auf der ersten Ebene mit mehreren Teilbäumen und nennt Umfang und Einzelheiten', () => {
      show()

      expect(container.querySelector('dialog')?.hasAttribute('open')).toBe(true)
      expect(container.querySelector('h2')?.textContent).toBe('Nach Bereichen/Abteilungen zerlegen')
      expect(container.textContent).toContain(
        'Je gewähltem Teilbaum entsteht eine Teil-XML-Datei mit IST, SOLL, den zugehörigen Funktionsblöcken und den Personen im Pool. Der Gesamtstand bleibt unverändert; die Teile lassen sich später mit „Teil-XML zusammenführen“ wieder einfügen.',
      )
      expect(container.querySelector('label[for]')?.textContent).toBe('Ebene im Organigramm')
      expect(levels()).toEqual(['Ebene 1 (oberste Ebene) – 1 Teilbaum', 'Ebene 2 – 2 Teilbäume'])
      expect(container.querySelector('select')?.value).toBe('2')
      expect(container.textContent).toContain('Stellen oberhalb der gewählten Ebene gehören zu keinem Teilstand und bleiben im Gesamtstand.')
      expect(legend()).toBe('Teilbäume (2 von 2 gewählt)')
      expect(candidates()).toEqual([
        'D1 Role D1Dept One · 3 Stellen im SOLL · 3 Funktionsblöcke · 1 im Pool',
        'D2 Role D2Dept Two · 1 Stellen im SOLL (IST: 2) · 1 Funktionsblöcke',
      ])
      expect(container.textContent).toContain(
        'Der Dateiname lautet „BR-OrgBoard_Teil_<Abteilung>_<Datum>.xml“. Der Browser lädt mehrere Dateien nacheinander herunter und fragt eventuell einmalig, ob das erlaubt ist.',
      )
      expect(button('Alle wählen')).toBeDefined()
      expect(button('Keinen wählen')).toBeDefined()
      expect(button('Abbrechen')).toBeDefined()
      expect(submit().textContent).toBe('2 Teil-XML speichern')
    })

    it('wählt ab und an, gibt die Wurzeln weiter und schließt auf „Abbrechen“', () => {
      show()

      act(() => button('Keinen wählen').click())
      expect(legend()).toBe('Teilbäume (0 von 2 gewählt)')
      expect(submit().textContent).toBe('0 Teil-XML speichern')
      expect(submit().disabled).toBe(true)

      act(() => boxes()[1].click())
      expect(legend()).toBe('Teilbäume (1 von 2 gewählt)')
      expect(submit().textContent).toBe('1 Teil-XML speichern')
      act(() => submit().click())
      expect(onConfirm).toHaveBeenCalledExactlyOnceWith(['D2'])

      act(() => button('Alle wählen').click())
      expect(legend()).toBe('Teilbäume (2 von 2 gewählt)')

      act(() => button('Abbrechen').click())
      expect(onClose).toHaveBeenCalledOnce()
    })

    it('wechselt die Ebene und zählt dort neu', () => {
      show()

      choose(1)
      expect(legend()).toBe('Teilbäume (1 von 1 gewählt)')
      expect(candidates()).toEqual(['R1 Role RRoot Dept · 5 Stellen im SOLL (IST: 6) · 5 Funktionsblöcke · 1 im Pool'])
    })

    it('erklärt, wenn sich nichts zerlegen lässt', () => {
      show('de', flat())

      expect(container.textContent).toContain(
        'Es gibt keine Stelle mit Unterstellten: Es lässt sich nichts zerlegen. Einen einzelnen Teilbaum speichert „Fokus-Teilbaum speichern“.',
      )
      expect(container.querySelector('select')).toBeNull()
      expect(submit().disabled).toBe(true)
    })

    it('enthält deutsche Textbausteine (Gegenprobe zur Prüfung der Übersetzungen)', () => {
      show()
      expect(countGermanFragments(container)).toBeGreaterThan(3)
    })
  })

  describe.each([['en'], ['fr']] as const)('%s', (locale) => {
    const text = MESSAGES[locale].transfer.split

    it('schreibt den ganzen Dialog in der Sprache der Oberfläche', () => {
      show(locale)

      expect(container.querySelector('h2')?.textContent).toBe(text.title)
      expectNoGerman(container, locale)
      expect(container.textContent).toContain(text.intro)
      expect(container.querySelector('label[for]')?.textContent).toBe(text.levelLabel)
      expect(levels()).toEqual([text.topLevelOption(1, 1), text.levelOption(2, 2)])
      expect(container.textContent).toContain(text.levelHint)
      expect(legend()).toBe(text.subtrees(2, 2))
      expect(container.textContent).toContain(text.fileHint)
      expect(button(text.selectAll)).toBeDefined()
      expect(button(text.selectNone)).toBeDefined()
      expect(button(MESSAGES[locale].common.cancel)).toBeDefined()
      expect(submit().textContent).toBe(text.save(2))
    })

    it('nennt die Einzelheiten je Teilbaum in der Sprache (Einzahl und Mehrzahl, IST-Abweichung, Pool)', () => {
      show(locale)

      const details =
        locale === 'en'
          ? ['Dept One · 3 positions in the target state · 3 functional blocks · 1 in the pool', 'Dept Two · 1 position in the target state (current: 2) · 1 functional block']
          : ['Dept One · 3 postes dans la situation cible · 3 blocs fonctionnels · 1 dans le pool', 'Dept Two · 1 poste dans la situation cible (actuelle\u00A0: 2) · 1 bloc fonctionnel']
      expect(candidates()).toEqual([`D1 Role D1${details[0]}`, `D2 Role D2${details[1]}`])
    })

    it('wählt ab und an, gibt die Wurzeln weiter und wechselt die Ebene', () => {
      show(locale)

      act(() => button(text.selectNone).click())
      expect(legend()).toBe(text.subtrees(0, 2))
      expect(submit().disabled).toBe(true)
      act(() => boxes()[0].click())
      expect(submit().textContent).toBe(text.save(1))
      act(() => submit().click())
      expect(onConfirm).toHaveBeenCalledExactlyOnceWith(['D1'])

      choose(1)
      expect(legend()).toBe(text.subtrees(1, 1))
      expect(candidates()[0]).toMatch(/^R1 Role R/)
      expectNoGerman(container, locale)

      act(() => button(MESSAGES[locale].common.cancel).click())
      expect(onClose).toHaveBeenCalledOnce()
    })

    it('erklärt, wenn sich nichts zerlegen lässt', () => {
      show(locale, flat())

      expect(container.textContent).toContain(text.nothingToSplit)
      expect(submit().textContent).toBe(text.save(0))
      expect(submit().disabled).toBe(true)
      expectNoGerman(container, locale)
    })
  })

  it.each([
    ['de', 'Stelle', 'Ebene 1 (oberste Ebene) – 1 Teilbaum'],
    ['en', 'Position', 'Level 1 (top level) – 1 sub-tree'],
    ['fr', 'Poste', 'Niveau 1 (niveau le plus élevé) – 1 sous-arbre'],
  ] as const)('nennt eine Stelle ohne Bezeichnung und Namen in %s „%s“', (locale, word, level) => {
    show(locale, unnamed())
    choose(1)
    expect(candidates()[0]).toMatch(new RegExp(`^R1 ${word}`))
    expect(levels()[0]).toBe(level)
  })
})
