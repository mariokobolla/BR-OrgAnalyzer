// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import type { MeetingMeta } from '../types.ts'
import { parseQuickInput } from '../utils/quickInput.ts'
import { reverseEngineerTom } from '../utils/tom.ts'
import { addNode, updateNode } from '../utils/treeEdit.ts'
import { extractPartialState, type XmlMergePlan } from '../utils/xmlMerge.ts'
import type { XmlBoardState } from '../utils/xmlSerialization.ts'
import { MergeDialog, type MergeFile } from './MergeDialog.tsx'

/** Neutrale Beispieldaten: Namen, Bezeichnungen und Dateinamen sind erfunden; sie stehen nur in den Daten, nicht in den Texten des Dialogs. */
const ORG = parseQuickInput(`ID;Name;Personalnummer;Titel;Standort;Grade;Abteilung;Manager-ID
R1;Alpha;p1;Role R;FRA;14;Root Dept;
D1;Beta;p2;Role D1;FRA;12;Dept One;R1
E1;Gamma;p3;Role E1;FRA;9;;D1
E2;Delta;p4;Role E2;FRA;9;;D1
D2;Epsilon;p5;Role D2;FRA;12;Dept Two;R1
E3;Zeta;p6;Role E3;FRA;9;;D2
`).tree
const META: MeetingMeta = { title: 'Example', division: '', meetingDate: '', agendaItem: '' }
const MASTER: XmlBoardState = { meta: META, ist: ORG, soll: ORG, sollPool: [], tom: reverseEngineerTom(ORG) }

const attributes = { name: '', title: 'Role N', grade: 9, location: 'FRA', department: '', isInternal: true }

function edited(rootId: string, change: (part: XmlBoardState) => Partial<XmlBoardState>): XmlBoardState {
  const part = extractPartialState(MASTER, rootId).state
  return { ...part, ...change(part) }
}

/** Dept One: E1 ändert sich, N1 kommt hinzu. Dept Two: N1 kommt hinzu – dieselbe neue Kennung, die der Master zweimal nicht vergeben kann. */
const PART_ONE = edited('D1', (part) => ({ soll: addNode(updateNode(part.soll, 'E1', { grade: 10 }), 'D1', 'N1', attributes) }))
const PART_TWO = edited('D2', (part) => ({ soll: addNode(part.soll, 'D2', 'N1', attributes) }))
const BROKEN = 'Broken file: not readable'
const FILES: MergeFile[] = [
  { name: 'part-one.xml', state: PART_ONE },
  { name: 'part-two.xml', state: PART_TWO },
  { name: 'broken.xml', error: BROKEN },
]

/** Ein neuer Teilbaum, dessen Führungskraft im Master fehlt */
const ORPHAN: XmlBoardState = (() => {
  const tree = parseQuickInput('ID;Name;Titel;Standort;Abteilung;Manager-ID\nO1;Omega;Role O;FRA;Dept O;\nO2;Sigma;Role P;FRA;;O1\n').tree
  return { meta: META, ist: [], soll: tree, sollPool: [], tom: [], scope: { type: 'partial', rootId: 'O1', anchorParentId: 'X9', department: 'Dept O' } }
})()

describe('MergeDialog: Teil-XML zusammenführen', () => {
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

  const show = (locale: Locale = 'de', files: readonly MergeFile[] = FILES) =>
    act(() =>
      root.render(
        <I18nProvider locale={locale} storage={null}>
          <MergeDialog master={MASTER} files={files} onConfirm={onConfirm} onClose={onClose} />
        </I18nProvider>,
      ),
    )

  const text = () => container.textContent ?? ''
  const button = (label: string) => [...container.querySelectorAll('button')].find((candidate) => candidate.textContent === label)!
  const submit = () => container.querySelector<HTMLButtonElement>('button[type="submit"]')!
  const fileBoxes = () => [...container.querySelectorAll<HTMLInputElement>('fieldset:first-of-type li input[type="checkbox"]')]
  const option = (label: string) => [...container.querySelectorAll('label')].find((candidate) => candidate.textContent?.startsWith(label))!.querySelector('input')!
  const status = () => container.querySelector('[role="status"]')?.textContent
  const legend = (index: number) => container.querySelectorAll('legend')[index]?.textContent
  const groups = () => [...container.querySelectorAll('section')].map((section) => [section.getAttribute('aria-label'), section.querySelector('h3')?.textContent, [...section.querySelectorAll('li')].map((item) => item.textContent)] as const)
  const fileLine = (name: string) => [...container.querySelectorAll('li')].find((item) => item.querySelector('.font-medium')?.textContent === name)?.textContent

  describe('Deutsch (unverändert)', () => {
    it('plant ohne etwas zu ändern und nennt je Datei, was geschieht', () => {
      show()

      expect(container.querySelector('dialog')?.hasAttribute('open')).toBe(true)
      expect(container.querySelector('h2')?.textContent).toBe('Teil-XML zusammenführen (Merge)')
      expect(text()).toContain(
        'Jeder Teilstand ersetzt den Teilbaum seiner Wurzel im aktuellen Stand; andere Abteilungen bleiben unberührt. Übernommen wird erst mit „Zusammenführen“; „Rückgängig“ nimmt es in einem Schritt zurück.',
      )
      expect(legend(0)).toBe('Dateien (2 von 2 lesbaren gewählt)')
      expect(fileLine('part-one.xml')).toBe(
        'part-one.xmlErsetzt den Teilbaum D1 Role D1 (unter R1)' +
          'SOLL: 3 Stellen übernommen (davon 1 geändert), 1 neu, 0 entfallen · IST: bleibt unverändert' +
          'Funktionsblöcke: 3 ersetzt, 0 neu, 0 entfallen · Pool: 0 hinzu, 0 entfallen',
      )
      expect(fileLine('part-two.xml')).toContain('Neu vergebene Stellen-Kennungen: N1 → N2')
      expect(fileLine('broken.xml')).toBe(`broken.xml${BROKEN}`)
      expect(status()).toBe('Bereit zum Zusammenführen: 2 Teilstände. SOLL: 5 Stellen übernommen (davon 1 geändert), 2 neu, 0 entfallen.')
      expect(groups()).toEqual([
        ['Hinweise', 'Hinweise (1)', ['part-two.xml: 1 neue Stellen-Kennung war im Master schon vergeben und wurde neu vergeben (N1 → N2).']],
      ])
      expect(legend(1)).toBe('Optionen')
      expect(option('Auch das IST der Teilbäume ersetzen').checked).toBe(false)
      expect(text()).toContain('Standard: Nur das SOLL (die Planung) wird ersetzt, das IST bleibt. Ein neuer Teilbaum bringt sein IST immer mit.')
      expect(option('Kollidierende neue Stellen-Kennungen automatisch neu vergeben').checked).toBe(true)
      expect(container.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe('Fehlende Führungskraft im aktuellen Stand')
      expect(text()).toContain('Fehlt die Führungskraft eines neuen Teilbaums im aktuellen Stand (z. B. gelöscht):')
      expect(option('Teilbaum auf oberster Ebene einhängen (mit Warnung)').checked).toBe(true)
      expect(button('Abbrechen')).toBeDefined()
      expect(submit().textContent).toBe('Zusammenführen')
      expect(submit().disabled).toBe(false)
    })

    it('meldet Fehler, solange sich nicht zusammenführen lässt, und sperrt „Zusammenführen“', () => {
      show()

      act(() => option('Kollidierende neue Stellen-Kennungen automatisch neu vergeben').click())

      expect(status()).toBe(
        'Das Zusammenführen ist nicht möglich: 2 Fehler, siehe unten. Die Dateien oder Optionen anpassen, bis kein Fehler mehr bleibt.',
      )
      expect(groups().map(([label, title]) => [label, title])).toEqual([['Fehler: So lässt sich nicht zusammenführen', 'Fehler: So lässt sich nicht zusammenführen (2)']])
      expect(groups()[0][2]).toEqual([
        'part-two.xml: Die Stellen-Kennungen N1 sind im Master schon für andere Stellen vergeben. Mit „Kollidierende Kennungen neu vergeben“ werden sie automatisch ersetzt.',
        'Im SOLL kommen Stellen-Kennungen mehrfach vor: N1. Die Teilbäume überschneiden sich oder enthalten dieselben Stellen.',
      ])
      expect(submit().disabled).toBe(true)
    })

    it('meldet, wenn keine Datei gewählt ist, und wenn nichts zu übernehmen bleibt', () => {
      show()
      act(() => fileBoxes()[0].click())
      act(() => fileBoxes()[1].click())
      expect(status()).toBe('Es ist keine Datei gewählt.')
      expect(legend(0)).toBe('Dateien (0 von 2 lesbaren gewählt)')
      expect(submit().disabled).toBe(true)

      act(() => root.unmount())
      root = createRoot(container)
      show('de', [{ name: 'orphan.xml', state: ORPHAN }])
      act(() => option('Teilbaum überspringen').click())
      expect(status()).toBe('Es gibt nichts zu übernehmen: Alle gewählten Teilstände werden übersprungen.')
      expect(fileLine('orphan.xml')).toBe('orphan.xmlWird nicht übernommen')
    })

    it('zeigt bei einem fehlenden Anker eine Warnung und hängt den Teilbaum oben ein', () => {
      show('de', [{ name: 'orphan.xml', state: ORPHAN }])

      expect(fileLine('orphan.xml')).toContain('Hängt den neuen Teilbaum O1 Role O auf oberster Ebene ein')
      expect(groups()).toEqual([
        [
          'Warnungen',
          'Warnungen (1)',
          ['orphan.xml: Die Führungskraft „X9“ gibt es im SOLL des Masters nicht (mehr). Der Teilbaum „O1“ hängt stattdessen auf oberster Ebene.'],
        ],
      ])
    })

    it('enthält deutsche Textbausteine (Gegenprobe zur Prüfung der Übersetzungen)', () => {
      show()
      expect(countGermanFragments(container)).toBeGreaterThan(5)
    })
  })

  describe.each([['en'], ['fr']] as const)('%s', (locale) => {
    const t = MESSAGES[locale].transfer
    const dialog = t.merge

    it('schreibt den ganzen Dialog in der Sprache der Oberfläche', () => {
      show(locale)

      expect(container.querySelector('h2')?.textContent).toBe(dialog.title)
      expectNoGerman(container, locale)
      expect(text()).toContain(dialog.intro)
      expect(legend(0)).toBe(dialog.files(2, 2))
      expect(legend(1)).toBe(dialog.options.legend)
      expect(option(dialog.options.updateIst.label)).toBeDefined()
      expect(text()).toContain(dialog.options.updateIst.hint)
      expect(option(dialog.options.renumber.label).checked).toBe(true)
      expect(text()).toContain(dialog.options.renumber.hint)
      expect(container.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe(dialog.options.missingAnchor.label)
      expect(text()).toContain(dialog.options.missingAnchor.question)
      expect(option(dialog.options.missingAnchor.root).checked).toBe(true)
      expect(option(dialog.options.missingAnchor.skip).checked).toBe(false)
      expect(button(MESSAGES[locale].common.cancel)).toBeDefined()
      expect(submit().textContent).toBe(dialog.submit)
    })

    it('nennt je Datei, was geschieht, und fasst den Plan zusammen', () => {
      show(locale)

      const item = dialog.item
      expect(fileLine('part-one.xml')).toBe(
        `part-one.xml${item.replaceUnder('D1 Role D1', 'R1')}` +
          `${item.targetAndCurrent(item.positions(3, 1, 1, 0), item.currentUnchanged)}` +
          `${item.blocksAndPool(3, 0, 0, 0, 0)}`,
      )
      expect(fileLine('part-two.xml')).toContain(item.renumbered('N1 → N2'))
      // Die Meldung der Datei, die sich nicht lesen ließ, stammt aus der Eingabe und bleibt unübersetzt.
      expect(fileLine('broken.xml')).toBe(`broken.xml${BROKEN}`)
      expect(status()).toBe(`${dialog.status.readyLead} ${dialog.status.ready(2, item.positions(5, 1, 2, 0))}`)
      expect(status()).toBe(
        locale === 'en'
          ? 'Ready to merge: 2 partial states. Target: 5 positions carried over (1 of them changed), 2 new, 0 removed.'
          : 'Prêt à fusionner\u00A0: 2 états partiels. Cible\u00A0: 5 postes repris (dont 1 modifié), 2 nouveaux, 0 supprimé.',
      )
      expect(groups()).toEqual([[dialog.groups.info, `${dialog.groups.info} (1)`, [t.mergeMessages.conflicts.idsReassigned('part-two.xml', 1, 'N1 → N2')]]])
      expectNoGerman(container, locale)
    })

    it('meldet Fehler und sperrt „Zusammenführen“, bis sie behoben sind', () => {
      show(locale)

      act(() => option(dialog.options.renumber.label).click())

      expect(status()).toBe(`${dialog.status.blockedLead} ${dialog.status.blocked(2)}`)
      expect(groups()).toEqual([
        [
          dialog.groups.error,
          `${dialog.groups.error} (2)`,
          [
            t.mergeMessages.conflicts.idsClash('part-two.xml', 'N1'),
            t.mergeMessages.conflicts.repeatedIds(t.mergeMessages.treeNames.soll, 'N1'),
          ],
        ],
      ])
      expect(submit().disabled).toBe(true)
      act(() => submit().click())
      expect(onConfirm).not.toHaveBeenCalled()
      expectNoGerman(container, locale)

      act(() => option(dialog.options.renumber.label).click())
      expect(submit().disabled).toBe(false)
    })

    it('wählt Dateien ab; ohne Datei und ohne Wirkung gibt es die passende Meldung', () => {
      show(locale)

      act(() => fileBoxes()[0].click())
      expect(legend(0)).toBe(dialog.files(1, 2))
      expect(status()).toBe(`${dialog.status.readyLead} ${dialog.status.ready(1, dialog.item.positions(2, 0, 1, 0))}`)
      act(() => fileBoxes()[1].click())
      expect(status()).toBe(dialog.status.noFile)
      expect(submit().disabled).toBe(true)
    })

    it('zählt bei einer einzigen lesbaren Datei in der Einzahl', () => {
      show(locale, [{ name: 'orphan.xml', state: ORPHAN }, { name: 'broken.xml', error: BROKEN }])

      expect(legend(0)).toBe(locale === 'en' ? 'Files (1 of 1 readable file selected)' : 'Fichiers (1 sur 1 fichier lisible sélectionné)')
    })

    it('ersetzt auf Wunsch auch das IST und zeigt es', () => {
      show(locale)

      act(() => option(dialog.options.updateIst.label).click())

      expect(fileLine('part-one.xml')).toContain(dialog.item.targetAndCurrent(dialog.item.positions(3, 1, 1, 0), dialog.item.positions(3, 0, 0, 0)))
    })

    it('behandelt einen fehlenden Anker nach Wahl: oben einhängen mit Warnung oder überspringen', () => {
      show(locale, [{ name: 'orphan.xml', state: ORPHAN }])

      expect(fileLine('orphan.xml')).toContain(dialog.item.addTop('O1 Role O'))
      expect(groups()).toEqual([
        [
          dialog.groups.warning,
          `${dialog.groups.warning} (1)`,
          [`${t.mergeMessages.conflicts.anchorMissing('orphan.xml', 'X9', t.mergeMessages.treeNames.soll)} ${t.mergeMessages.conflicts.anchorMissingAtTop('O1')}`],
        ],
      ])
      expectNoGerman(container, locale)

      act(() => option(dialog.options.missingAnchor.skip).click())
      expect(fileLine('orphan.xml')).toBe(`orphan.xml${dialog.item.skipped}`)
      expect(status()).toBe(`${dialog.status.nothingLead} ${dialog.status.nothing}`)
      expect(groups()[0][2]).toEqual([`${t.mergeMessages.conflicts.anchorMissing('orphan.xml', 'X9', t.mergeMessages.treeNames.soll)} ${t.mergeMessages.conflicts.anchorMissingSkipped('O1', t.mergeMessages.treeNames.soll)}`])
      expectNoGerman(container, locale)
    })

    it('übergibt den geprüften Plan und schließt auf „Abbrechen“', () => {
      show(locale)

      act(() => submit().click())
      expect(onConfirm).toHaveBeenCalledOnce()
      const plan = onConfirm.mock.calls[0][0] as XmlMergePlan
      expect(plan.canApply).toBe(true)
      expect(plan.items.map((entry) => entry.rootId)).toEqual(['D1', 'D2'])
      // Der Plan merkt sich die Sprache, damit ein neu berechneter Plan dieselben Meldungen hat.
      expect(plan.options.locale).toBe(locale)
      expect(plan.options.labels).toEqual(['part-one.xml', 'part-two.xml'])

      act(() => button(MESSAGES[locale].common.cancel).click())
      expect(onClose).toHaveBeenCalledOnce()
    })
  })
})
