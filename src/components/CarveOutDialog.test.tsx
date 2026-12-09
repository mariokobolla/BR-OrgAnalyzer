// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import type { MeetingMeta } from '../types.ts'
import { DEFAULT_CARVE_OUT_OPTIONS, CARVE_OUT_OCCUPANCY_MODES, CARVE_OUT_POOL_SCOPES } from '../utils/carveOut.ts'
import { releasePerson, type PlanState } from '../utils/pool.ts'
import { parseQuickInput } from '../utils/quickInput.ts'
import type { XmlBoardState } from '../utils/xmlSerialization.ts'
import { CarveOutDialog } from './CarveOutDialog.tsx'

/** Neutrale Beispieldaten: Namen und Bezeichnungen sind erfunden und stehen nur in den Daten, nicht in den Texten des Dialogs. */
const ORG = parseQuickInput(`ID;Name;Personalnummer;Titel;Standort;Grade;Abteilung;Manager-ID
A1;Alpha;a1;Role A;FRA;14;Dept A;
A2;Beta;a2;Role B;FRA;12;Dept B;A1
A3;Gamma;a3;Role C;FRA;9;;A2
A4;Delta;a4;Role D;FRA;9;;A2
A5;Epsilon;a5;Role E;FRA;9;;A2
`).tree
const META: MeetingMeta = { title: 'Example', division: '', meetingDate: '2026-12-09', agendaItem: '' }
const FILE_NAME = 'BR-OrgBoard_Uebergang_Example_2026-12-09.xml'

/** A3 und A4 entfallen im SOLL, ihre Personen sind für den Übergang vorgesehen (Pool 2); A5 entfällt ohne Übergang (Pool 1). */
function board(): XmlBoardState {
  let plan: PlanState = { soll: ORG, sollPool: [] }
  for (const id of ['A3', 'A4']) plan = releasePerson(plan, id, 'DISSOLVE', ORG, undefined, true)
  plan = releasePerson(plan, 'A5', 'DISSOLVE', ORG)
  return { meta: META, ist: ORG, soll: plan.soll, sollPool: plan.sollPool, tom: [] }
}

/** Im SOLL entfällt nichts: Es gibt nichts zu übertragen. */
const unchanged = (): XmlBoardState => ({ meta: META, ist: ORG, soll: ORG, sollPool: [], tom: [] })

describe('CarveOutDialog: Übergangs-Export', () => {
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

  const show = (locale: Locale = 'de', state: XmlBoardState = board(), mode?: 'export' | 'buyer') =>
    act(() =>
      root.render(
        <I18nProvider locale={locale} storage={null}>
          <CarveOutDialog state={state} mode={mode} onConfirm={onConfirm} onClose={onClose} />
        </I18nProvider>,
      ),
    )

  const option = (text: string) => [...container.querySelectorAll('label')].find((candidate) => candidate.textContent?.startsWith(text))!.querySelector('input')!
  const button = (text: string) => [...container.querySelectorAll('button')].find((candidate) => candidate.textContent === text)!
  const summary = () => container.querySelector('[role="status"]')?.textContent
  const notes = () => [...container.querySelectorAll('li')].map((item) => item.textContent)
  const fileLine = () => [...container.querySelectorAll('p')].find((paragraph) => paragraph.textContent?.includes(FILE_NAME))?.textContent
  const scopeFieldset = () => container.querySelectorAll('fieldset')[1]

  describe('Deutsch (unverändert)', () => {
    it('öffnet als modaler Dialog mit den bisherigen Texten', () => {
      show()

      expect(container.querySelector('dialog')?.hasAttribute('open')).toBe(true)
      expect(container.querySelector('h2')?.textContent).toBe('Gestrichene / Übergangs-Stellen exportieren (Neuer AG)')
      expect(container.querySelector('dialog')?.getAttribute('aria-labelledby')).toBe(container.querySelector('h2')?.id)
      expect(container.textContent).toContain(
        'Erzeugt einen eigenen Datenstand für den neuen Arbeitgeber (Betriebsübergang § 613a BGB, Übergangsmandat § 21a BetrVG): Es gibt dort noch kein IST; das SOLL besteht aus den im SOLL entfallenen Stellen des IST, die übergehen, mit ihrer Unterstellung. Der aktuelle Stand bleibt unverändert.',
      )
      expect([...container.querySelectorAll('legend')].map((legend) => legend.textContent)).toEqual([
        'Besetzung der übertragenen Stellen',
        'Welche Personen kommen in Frage?',
      ])
      expect(option('Vakant mit Besetzungsvorschlag (Standard für das Übergangsmandat)').checked).toBe(true)
      expect(container.textContent).toContain(
        'Die Stellen gehen mit den Personen über, einschließlich Personalnummer und Teilzeitanteil. Beim neuen Arbeitgeber erscheinen sie als Einstellungen/Zugänge (§ 99 BetrVG).',
      )
      expect(option('Pool 2 (Übergang § 613a BGB)').checked).toBe(true)
      expect(container.textContent).toContain(
        'Personen mit Widerspruch (§ 613a Abs. 6 BGB) bleiben immer beim Alt-Arbeitgeber. Wer keiner Stelle eindeutig zugeordnet werden kann, liegt im Pool 2 des neuen Arbeitgebers.',
      )
      expect(option('Auch gestrichene Stellen (Netto-Abbau) übernehmen').checked).toBe(false)
      expect(option('Ziel-TOM erzeugen').checked).toBe(true)
      expect(option('Übergangsmandat (§ 21a BetrVG, bis 6 Monate) vermerken').checked).toBe(true)
      expect(container.querySelector('section')?.getAttribute('aria-label')).toBe('Vorschau des Übergangs-Exports')
      expect(container.querySelector('h3')?.textContent).toBe('Vorschau')
      expect(fileLine()).toBe(`Dateiname: ${FILE_NAME} · Beim Öffnen entsteht ein neues Projekt mit leerem IST.`)
      expect(button('Abbrechen')).toBeDefined()
      expect(button('Übergangs-XML speichern').disabled).toBe(false)
    })

    it('fasst den Export zusammen und nennt Hinweise', () => {
      show()
      expect(summary()).toBe('2 Stellen (2,0 FTE) werden übertragen, davon 2 Stellen mit Besetzungsvorschlag (2 Personen); Ziel-TOM mit 2 Funktionsblöcken.')
      expect(notes()).toEqual([])

      act(() => option('Direkt besetzt (§ 613a-Übergang)').click())
      expect(summary()).toBe('2 Stellen (2,0 FTE) werden übertragen, davon 2 Stellen direkt besetzt (2 Personen); Ziel-TOM mit 2 Funktionsblöcken.')

      act(() => option('Nur unbesetzte Planstellen (ohne Namen, für freie Ausschreibung)').click())
      expect(summary()).toBe('2 Stellen (2,0 FTE) werden übertragen; Ziel-TOM mit 2 Funktionsblöcken.')
      expect(notes()).toEqual(['Ohne Namen exportiert: 2 Personen aus der Alt-Organisation bleiben unberücksichtigt.'])
      // Ohne Namen gibt es keine Personen zur Auswahl.
      expect(scopeFieldset().disabled).toBe(true)
    })

    it('sperrt den Export, wenn nichts zu übertragen ist, und erklärt es', () => {
      show('de', unchanged())

      expect(summary()).toBe('0 Stellen (0,0 FTE) werden übertragen.')
      expect(notes()).toEqual([
        'Im SOLL ist keine Stelle des IST entfallen: Es gibt nichts zu übertragen. Im TOM-Designer „In SOLL-Organisation & Pool überführen“ ausführen oder Stellen im SOLL streichen.',
        'Es ist kein Ziel-TOM entstanden: Weder Übergangsvolumen im TOM noch übertragene Stellen.',
      ])
      const save = button('Übergangs-XML speichern')
      expect(save.disabled).toBe(true)
      expect(save.title).toBe('Es gibt nichts zu übertragen: siehe Hinweise in der Vorschau')
    })

    it('enthält deutsche Textbausteine (Gegenprobe zur Prüfung der Übersetzungen)', () => {
      show()
      expect(countGermanFragments(container)).toBeGreaterThan(5)
    })
  })

  describe.each([
    ['en', 'Export removed / transferred positions (new employer)'],
    ['fr', 'Exporter les postes supprimés / transférés (nouvel employeur)'],
  ] as const)('%s', (locale, heading) => {
    const text = MESSAGES[locale].transfer.carveOut

    it('schreibt den ganzen Dialog in der Sprache der Oberfläche', () => {
      show(locale)

      expect(container.querySelector('h2')?.textContent).toBe(heading)
      expectNoGerman(container, locale)
      expect([...container.querySelectorAll('legend')].map((legend) => legend.textContent)).toEqual([text.occupancyLegend, text.scopeLegend])
      for (const mode of CARVE_OUT_OCCUPANCY_MODES) {
        expect(option(text.occupancy[mode.value].label)).toBeDefined()
        expect(container.textContent).toContain(text.occupancy[mode.value].hint)
        expect(container.textContent).not.toContain(mode.label)
      }
      for (const scope of CARVE_OUT_POOL_SCOPES) {
        expect(option(text.scope[scope.value].label)).toBeDefined()
        expect(container.textContent).toContain(text.scope[scope.value].hint)
      }
      expect(container.textContent).toContain(text.intro)
      expect(container.textContent).toContain(text.scopeNote)
      expect(option(text.includeCut.label)).toBeDefined()
      expect(option(text.includeTom.label)).toBeDefined()
      expect(option(text.transitionMandate.label)).toBeDefined()
      expect(container.querySelector('section')?.getAttribute('aria-label')).toBe(text.preview.label)
      expect(container.querySelector('h3')?.textContent).toBe(text.preview.heading)
      // Der Dateiname ist ein Name und bleibt deutsch.
      expect(fileLine()).toBe(text.preview.fileLine(FILE_NAME))
      expect(button(MESSAGES[locale].common.cancel)).toBeDefined()
      expect(button(text.save).disabled).toBe(false)
    })

    it('fasst den Export in der Sprache zusammen (Mehrzahl, Stellenanteil, Hinweise)', () => {
      show(locale)
      const [fte, positions, persons, blocks] = locale === 'en' ? ['2.0', 'positions', 'persons', 'blocks'] : ['2,0', 'postes', 'personnes', 'blocs fonctionnels']
      const lead = locale === 'en' ? `2 positions (${fte} FTE) will be transferred` : `2 postes (${fte} ETP) seront transférés`
      const placed =
        locale === 'en'
          ? `, of which 2 ${positions} with a staffing proposal (2 ${persons})`
          : `, dont 2 ${positions} avec proposition d’affectation (2 ${persons})`
      const tom = locale === 'en' ? `; target TOM with 2 functional ${blocks}.` : `\u00A0; TOM cible avec 2 ${blocks}.`
      expect(summary()).toBe(`${lead}${placed}${tom}`)

      act(() => option(text.occupancy.assigned.label).click())
      expect(summary()).toBe(`${lead}${locale === 'en' ? `, of which 2 ${positions} directly staffed (2 ${persons})` : `, dont 2 postes occupés directement (2 ${persons})`}${tom}`)

      act(() => option(text.occupancy.vacantClean.label).click())
      expect(summary()).toBe(`${lead}${tom}`)
      expect(notes()).toEqual([MESSAGES[locale].transfer.carveOutNotes.withoutNames(2)])
      expect(scopeFieldset().disabled).toBe(true)
      expectNoGerman(container, locale)
    })

    it('nennt, wenn nichts zu übertragen ist, die Hinweise und sperrt „Speichern“', () => {
      show(locale, unchanged())

      expect(notes()).toEqual([MESSAGES[locale].transfer.carveOutNotes.nothingRemoved, MESSAGES[locale].transfer.carveOutNotes.noTom])
      const save = button(text.save)
      expect(save.disabled).toBe(true)
      expect(save.title).toBe(text.nothingToTransfer)
      expectNoGerman(container, locale)
    })

    it('gibt die gewählten Einstellungen weiter und schließt auf „Abbrechen“', () => {
      show(locale)

      act(() => option(text.occupancy.assigned.label).click())
      act(() => option(text.scope.allPools.label).click())
      act(() => option(text.includeCut.label).click())
      act(() => option(text.includeTom.label).click())
      act(() => option(text.transitionMandate.label).click())
      act(() => button(text.save).click())

      expect(onConfirm).toHaveBeenCalledExactlyOnceWith({
        includeCutPositions: true,
        poolScope: 'allPools',
        occupancyMode: 'assigned',
        includeTom: false,
        transitionMandate: false,
      })
      expect(onClose).not.toHaveBeenCalled()

      act(() => button(MESSAGES[locale].common.cancel).click())
      expect(onClose).toHaveBeenCalledOnce()
    })
  })

  it('übernimmt ohne Änderung die Voreinstellung und zählt mit den gestrichenen Stellen eine Stelle mehr', () => {
    show('en')
    act(() => button('Save transition XML').click())
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith(DEFAULT_CARVE_OUT_OPTIONS)

    act(() => option('Also take over removed positions (net reduction)').click())
    expect(summary()).toContain('3 positions (3.0 FTE) will be transferred')
  })

  describe('Anlass „Käufer-Niederlassung“ (Cockpit)', () => {
    it('zeigt auf Deutsch Überschrift, Erläuterung, Hinweis und Bestätigung des Anlasses; Einstellungen und Vorschau bleiben', () => {
      show('de', board(), 'buyer')

      expect(container.querySelector('h2')?.textContent).toBe('Käufer-Niederlassung aus dem Plan der Bank SE ableiten')
      expect(container.querySelector('dialog')?.getAttribute('aria-labelledby')).toBe(container.querySelector('h2')?.id)
      expect(container.textContent).toContain(MESSAGES.de.transfer.carveOut.buyer.intro)
      expect(container.textContent).not.toContain('Erzeugt einen eigenen Datenstand für den neuen Arbeitgeber')
      expect(container.querySelector('section')?.getAttribute('aria-label')).toBe('Vorschau der Käufer-Niederlassung')
      expect(container.textContent).toContain(
        'Die Käufer-Niederlassung entsteht als zweiter Datenstand im Projekt; eine vorhandene wird nach Rückfrage ersetzt.',
      )
      // Es entsteht keine Datei: Der Dateiname gehört nur zum Export.
      expect(fileLine()).toBeUndefined()
      expect(container.textContent).not.toContain(FILE_NAME)
      expect([...container.querySelectorAll('legend')].map((legend) => legend.textContent)).toEqual([
        'Besetzung der übertragenen Stellen',
        'Welche Personen kommen in Frage?',
      ])
      expect(summary()).toBe('2 Stellen (2,0 FTE) werden übertragen, davon 2 Stellen mit Besetzungsvorschlag (2 Personen); Ziel-TOM mit 2 Funktionsblöcken.')
      expect(button('Käufer-Niederlassung ableiten').disabled).toBe(false)
      expect(button('Übergangs-XML speichern')).toBeUndefined()
    })

    it('gibt die Einstellungen wie beim Export weiter und sperrt die Bestätigung, wenn nichts zu übertragen ist', () => {
      show('de', board(), 'buyer')
      act(() => option('Direkt besetzt (§ 613a-Übergang)').click())
      act(() => button('Käufer-Niederlassung ableiten').click())

      expect(onConfirm).toHaveBeenCalledExactlyOnceWith({ ...DEFAULT_CARVE_OUT_OPTIONS, occupancyMode: 'assigned' })

      show('de', unchanged(), 'buyer')
      const derive = button('Käufer-Niederlassung ableiten')
      expect(derive.disabled).toBe(true)
      expect(derive.title).toBe('Es gibt nichts zu übertragen: siehe Hinweise in der Vorschau')
    })

    it.each(['en', 'fr'] as const)('schreibt den Anlass in der Sprache (%s), ohne deutschen Text', (locale) => {
      const buyer = MESSAGES[locale].transfer.carveOut.buyer
      show(locale, board(), 'buyer')

      expect(container.querySelector('h2')?.textContent).toBe(buyer.title)
      expect(container.textContent).toContain(buyer.intro)
      expect(container.textContent).toContain(buyer.note)
      expect(container.querySelector('section')?.getAttribute('aria-label')).toBe(buyer.previewLabel)
      expect(button(buyer.save).disabled).toBe(false)
      expect(fileLine()).toBeUndefined()
      expectNoGerman(container, locale)

      act(() => button(buyer.save).click())
      expect(onConfirm).toHaveBeenCalledExactlyOnceWith(DEFAULT_CARVE_OUT_OPTIONS)
    })

    it('bleibt im Anlass „Export“, solange er nicht ausdrücklich gewählt ist', () => {
      show('de', board(), 'export')

      expect(container.querySelector('h2')?.textContent).toBe('Gestrichene / Übergangs-Stellen exportieren (Neuer AG)')
      expect(button('Übergangs-XML speichern')).toBeDefined()
      expect(fileLine()).toBe(`Dateiname: ${FILE_NAME} · Beim Öffnen entsteht ein neues Projekt mit leerem IST.`)
    })
  })

  it('zeigt Fehler beim Vorbereiten des Exports als Meldung (Ausnahmen der Hilfsfunktion bleiben deutsch)', () => {
    const hostile = {
      meta: META,
      get ist(): never {
        throw 'kaputt'
      },
      soll: [],
      sollPool: [],
      tom: [],
    } as unknown as XmlBoardState
    show('fr', hostile)

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(MESSAGES.fr.transfer.carveOut.preview.failed)
    expect(button(MESSAGES.fr.transfer.carveOut.save).disabled).toBe(true)
  })
})
