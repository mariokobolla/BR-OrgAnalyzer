// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import App from './App.tsx'
import { I18nProvider } from './i18n/I18nProvider.tsx'
import { formatFteFor } from './i18n/format.ts'
import type { Locale } from './i18n/locale.ts'
import { MESSAGES } from './i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from './i18n/testDom.ts'
import { SAMPLE_PART_TIME_BANK, SAMPLE_TSA_BANK, sampleMeta, type SampleScenario } from './sampleData.ts'
import { STAFF_REDUCTION_THRESHOLD, analyzeDiff, continuedEmploymentTitle } from './utils/betrvg.ts'
import { csvFileName } from './utils/csvExport.ts'
import { downloadBlob } from './utils/download.ts'
import { describeObjection, describePoolMove, describeRelease } from './utils/findingText.ts'
import { calculateMandateTracker } from './utils/mandate.ts'
import { EMPTY_META, TRANSITION_MANDATE_LABEL, meetingFileName, todayIso } from './utils/meetingDocument.ts'
import { getNodeOccupants } from './utils/occupancy.ts'
import { parseQuickInput } from './utils/quickInput.ts'
import { applyTomToSoll, reverseEngineerTom, summarizeTom } from './utils/tom.ts'
import { flattenTree } from './utils/tree.ts'
import { extractPartialXml } from './utils/xmlMerge.ts'
import { exportToXml, importFromXml, xmlFileName } from './utils/xmlSerialization.ts'
import { downloadWordDocument } from './utils/wordExport.ts'

// Die aufwendige Auswertung wird mitgezählt: Ein Wechsel der Sprache darf sie nicht neu anstoßen.
vi.mock('./utils/betrvg.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./utils/betrvg.ts')>()
  return { ...actual, analyzeDiff: vi.fn(actual.analyzeDiff) }
})
// Dateien werden nicht heruntergeladen, sondern nur gezählt; das Warten zwischen mehreren Dateien entfällt.
vi.mock('./utils/download.ts', () => ({ downloadBlob: vi.fn() }))
vi.mock('./utils/multiDownload.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./utils/multiDownload.ts')>()),
  pause: vi.fn(async () => undefined),
}))
vi.mock('./utils/wordExport.ts', () => ({ downloadWordDocument: vi.fn(async () => 'BR-Vorlage_Beispiel.docx') }))

/**
 * Deutsch bleiben dürfen die Namen der Zustände und der Spalte in der deutschen CSV-Datei „Alle Daten für HR“, die der Hilfetext
 * der Schnelleingabe nennt: Sie stehen so in der Datei.
 */
const FILE_VALUES = ['Zustand', 'Entfallen']

/** Neutrale Daten: Kurze Namen und Bezeichnungen, die in keinem Text des Wörterbuchs vorkommen. */
const NEUTRAL = ['P001; Alpha; Role A; FRA; 9', '  P002; Beta; Role B; FRA; 8', '  P003; Gamma; Role C; FRA; 8'].join('\n')

/** Die deutschen Eingaben des Musterfalls (Namen, Bezeichnungen, Titel, Begründungen): Nutzerdaten, die nicht übersetzt werden. */
function sampleTexts({ meta, ist, soll, tom, sollPool, scenarios, departures }: SampleScenario): string[] {
  const nodes = [...flattenTree(ist), ...(soll ? flattenTree(soll) : [])]
  const values = [
    meta.title,
    meta.division,
    meta.agendaItem,
    ...nodes.flatMap((node) => [node.title, node.department, node.name, ...getNodeOccupants(node).map((person) => person.name)]),
    ...tom.flatMap((capability) => [capability.name, capability.department, capability.rationale]),
    // Musterfall mit TSA: Personen im Pool samt Hinweisen, Szenarien und erfasstes Ausscheiden sind ebenfalls Eingaben
    ...(sollPool ?? []).flatMap((person) => [person.name, person.oldTitle, person.oldDepartment, person.note ?? '']),
    ...(scenarios ?? []).flatMap((scenario) => [scenario.name, scenario.description]),
    ...(departures ?? []).flatMap((departure) => [departure.name, departure.note ?? '']),
  ]
  // Längere zuerst: Sonst zerlegt ein kurzer Name den längeren, in dem er vorkommt.
  return [...new Set(values.map((value) => value.trim()).filter((value) => value !== ''))].sort((a, b) => b.length - a.length)
}

describe('App', () => {
  let container: HTMLDivElement
  let root: Root
  let confirm: MockInstance<(message?: string) => boolean>

  beforeAll(() => {
    // jsdom kennt `<dialog>`, aber weder `showModal()` noch `close()`.
    const dialog = HTMLDialogElement.prototype
    dialog.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '')
    }
    dialog.close = function close(this: HTMLDialogElement) {
      this.removeAttribute('open')
    }
  })

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.mocked(analyzeDiff).mockClear()
    vi.mocked(downloadBlob).mockClear()
    vi.mocked(downloadWordDocument).mockClear()
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    confirm.mockRestore()
    document.documentElement.lang = ''
  })

  const show = (locale: Locale) =>
    act(() =>
      root.render(
        <I18nProvider locale={locale} storage={null}>
          <App />
        </I18nProvider>,
      ),
    )
  const click = (element: Element | null | undefined) => act(() => (element as HTMLElement).click())
  const button = (label: string) => [...container.querySelectorAll('button')].find((candidate) => candidate.textContent?.trim() === label)
  const byLabel = (label: string, within: ParentNode = container) => within.querySelector(`button[aria-label="${label}"]`)
  const tab = (id: 'org' | 'tom' | 'cockpit') => container.querySelector(`#view-tab-${id}`)
  const dialog = () => container.querySelector('dialog')
  /** Die Meldung unter der Kopfzeile (Erfolg, Warnung oder Fehler) */
  const toast = () => container.querySelector('header [role="status"] p, header [role="alert"] p')?.textContent
  const failure = () => container.querySelector('header [role="alert"] p')?.textContent
  const typeInto = (textarea: HTMLTextAreaElement, value: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, value)
      textarea.dispatchEvent(new Event('input', { bubbles: true }))
    })
  const chooseSample = (id: string) =>
    act(() => {
      const select = container.querySelector('select')!
      select.value = id
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
  const switchTo = (locale: Locale) => click(byLabel({ de: 'Deutsch', en: 'English', fr: 'Français' }[locale], container))
  const section = (name: 'ist' | 'soll') => container.querySelector(`section[aria-labelledby="${name}-heading"]`)!
  /** Wählt einen Eintrag der Menüs „Datei / Projekt“ und „Export / Weitergeben“ */
  const openMenu = (menu: string) =>
    click([...container.querySelectorAll('button[aria-haspopup="menu"]')].find((candidate) => candidate.textContent?.includes(menu)))
  const menuItem = (label: string) => [...container.querySelectorAll('[role="menuitem"]')].find((candidate) => candidate.textContent === label)
  const choose = (menu: string, item: string) => {
    openMenu(menu)
    click(menuItem(item))
  }
  /** Wie `choose`, wartet aber, bis die Aktion fertig ist (Word-Datei, Zwischenablage, Teil-XML-Dateien) */
  const chooseAndWait = async (menu: string, item: string) => {
    openMenu(menu)
    await act(async () => (menuItem(item) as HTMLElement).click())
  }
  /** Öffnet eine Datei über das verborgene Dateifeld der Kopfzeile, ohne einen Dateidialog. */
  const openFile = (label: string, name: string, content: string) => {
    const input = container.querySelector(`input[type="file"][aria-label="${label}"]`)!
    const file = new File([content], name)
    Object.defineProperty(file, 'text', { value: () => Promise.resolve(content) })
    Object.defineProperty(input, 'files', { configurable: true, value: [file] })
    return act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }

  /** Lädt die neutralen Daten über das Eingabefeld der Schnelleingabe. */
  const loadNeutral = (locale: Locale) => {
    const text = MESSAGES[locale]
    typeInto(container.querySelector('textarea')!, NEUTRAL)
    click(button(text.quickInput.panel.load))
  }
  /** Die Daten der neutralen Organisation als Datenstand (für Dateien, die die Anwendung öffnen soll) */
  const neutralState = () => {
    const { tree } = parseQuickInput(NEUTRAL)
    return { meta: EMPTY_META, ist: tree, soll: tree, sollPool: [], tom: [] }
  }
  /** Die deutsche Meldung, mit der der Dateileser eine Datei ablehnt */
  const rejection = (content: string) => {
    try {
      importFromXml(content)
    } catch (error) {
      return (error as Error).message
    }
    throw new Error('Die Datei hätte abgelehnt werden müssen.')
  }

  describe.each(['en', 'fr'] as const)('bei Oberfläche in %s', (locale) => {
    const text = MESSAGES[locale]

    it('zeigt die Startansicht ohne deutschen Text', () => {
      show(locale)

      expect(document.documentElement.lang).toBe(locale)
      expect(container.querySelector('main section h2')?.textContent).toBe(text.app.start.heading)
      const { capture, plan, share } = text.app.start
      expect([...container.querySelectorAll('main section ol li')].map((item) => item.textContent)).toEqual(
        [capture, plan, share].map((step) => `${step.title} ${step.text}`),
      )
      expect(container.querySelector('main section p')?.textContent).toBe(text.app.start.privacy)
      expectNoGerman(container, locale, FILE_VALUES)
    })

    it('lädt Daten aus der Schnelleingabe: Meldung, Sitzungsdaten und beide Bäume sind in der Sprache, ohne deutschen Text', () => {
      show(locale)

      loadNeutral(locale)

      expect(toast()).toBe(text.app.notices.istLoaded(3))
      const form = container.querySelector(`section[aria-label="${text.app.meeting.region}"]`)!
      for (const label of [
        text.app.meeting.title.label,
        text.app.meeting.division.label,
        text.app.meeting.date.label,
        text.app.meeting.agenda.label,
        text.app.meeting.transitionMandate.label,
        text.app.meeting.transitionMandate.hint,
      ]) {
        expect(form.textContent).toContain(label)
      }
      expect([...form.querySelectorAll('input[placeholder]')].map((input) => input.getAttribute('placeholder'))).toEqual(
        expect.arrayContaining([
          text.app.meeting.title.placeholder,
          text.app.meeting.division.placeholder,
          text.app.meeting.agenda.placeholder,
        ]),
      )
      expect(section('ist').querySelector('h2')?.textContent).toBe(text.app.panel.istHeading)
      expect(section('soll').querySelector('h2')?.textContent).toBe(text.app.panel.sollHeading)
      expect(section('ist').querySelector('header span')?.textContent).toBe(text.app.panel.positions(3))
      expect(container.querySelector(`section[aria-label="${text.app.actions.region}"]`)).not.toBeNull()
      expect(button(text.common.undo)?.title).toBe(text.app.actions.undoTitle)
      expect(button(text.common.redo)?.title).toBe(text.app.actions.redoTitle)
      expectNoGerman(container, locale)
    })

    it('führt durch Entfernen, Übernehmen und Zuweisen: Rückfragen, Dialoge und Meldungen sind in der Sprache', () => {
      show(locale)
      loadNeutral(locale)

      // Eine besetzte Stelle im SOLL entfernen: Der Dialog fragt, was mit Stelle und Person geschieht (Standard: Pool 1).
      click(byLabel(text.tree.actions.remove.label('P003'), section('soll')))
      expect(dialog()?.textContent).toContain('P003 Gamma (Role C)')
      expectNoGerman(dialog()!, locale)
      click(dialog()!.querySelector('button[type="submit"]'))
      expect(dialog()).toBeNull()
      expect(toast()).toContain(describeRelease('VACATE', 'P003', 'Gamma', undefined, false, locale))
      expect(container.textContent).toContain('Gamma')
      expectNoGerman(container, locale)

      // Das SOLL zur Ausgangslage machen: Die Rückfrage nennt die Folgen für Pool und ungesicherten Stand.
      click(button(text.app.actions.sollAsIst.label))
      expect(confirm).toHaveBeenLastCalledWith(text.app.confirms.adoptSoll(true, true, false, false))
      expect(toast()).toBe(text.app.notices.sollAdopted)

      // Die Person aus dem Pool der vakanten Stelle zuweisen: Der Dialog nennt Person, bisherige und mögliche Stellen.
      click(byLabel(text.pool.tile.assign.aria('Gamma')))
      expect(dialog()?.textContent).toContain('Gamma')
      expect(dialog()?.textContent).toContain('P003 Role C')
      expectNoGerman(dialog()!, locale)
      click(dialog()!.querySelector('button[type="submit"]'))
      expect(dialog()).toBeNull()
      expect(toast()).toContain('Gamma')
      expectNoGerman(container, locale)

      // Das SOLL gleicht jetzt nicht mehr dem IST: Die Rückfrage entfällt für den Pool, der leer ist.
      click(button(text.app.actions.istToSoll.label))
      expect(confirm).toHaveBeenLastCalledWith(text.app.confirms.copyIstToSoll(false, false))
      expect(toast()).toBe(text.app.notices.sollEqualsIst)
      expectNoGerman(container, locale)
    })

    it('lädt den Musterfall über die Oberfläche und leitet das TOM ab; die Meldungen folgen der Sprache, der Wechsel rechnet nichts neu', () => {
      show(locale)
      const sample = SAMPLE_PART_TIME_BANK
      const ignore = [...FILE_VALUES, ...sampleTexts(sample)]

      chooseSample('partTimeBank')
      click(button(text.quickInput.panel.loadExample))

      const persons = flattenTree(sample.ist).reduce((sum, node) => sum + getNodeOccupants(node).length, 0)
      const loaded = text.app.notices.sampleLoaded(flattenTree(sample.ist).length, persons, sample.tom.length, text.tom.apply.button.label)
      expect(toast()).toBe(loaded)
      // Der Satz nennt die Schaltfläche des TOM-Designers mit ihrer Beschriftung.
      expect(toast()).toContain(text.tom.apply.button.label)
      expect(tab('tom')?.getAttribute('aria-selected')).toBe('true')
      expectNoGerman(container, locale, ignore)

      // Überführen: Das SOLL entspricht noch dem IST, also keine Rückfrage; danach nennt sie Planung und Pool. Die Hinweise der
      // Personen im Pool entstehen bei der Planung und bleiben als gespeicherte Daten deutsch.
      const notes = applyTomToSoll(sample.ist, sample.tom, { mode: 'affectedToPool' }).sollPool.map((person) => person.note ?? '')
      expect(notes.length).toBeGreaterThan(0)
      click(button(text.tom.apply.button.label))
      expect(confirm).not.toHaveBeenCalled()
      click(button(text.tom.apply.button.label))
      expect(confirm).toHaveBeenLastCalledWith(text.app.confirms.applyTom(true))
      expectNoGerman(container, locale, ignore)
      click(tab('org'))
      expectNoGerman(container, locale, [...ignore, ...notes.filter((note) => note !== '')].sort((a, b) => b.length - a.length))
      click(tab('tom'))

      // Aus dem IST ableiten: Es gibt schon ein TOM, also fragt die Anwendung vorher.
      click(button(text.tom.actions.derive.label))
      expect(confirm).toHaveBeenLastCalledWith(text.app.confirms.deriveTom)
      const derived = reverseEngineerTom(sample.ist, locale)
      expect(toast()).toBe(text.app.notices.derived(derived.length, formatFteFor(summarizeTom(derived).istFte, locale)))
      expectNoGerman(container, locale, ignore)

      // Der Organigramm-Reiter nach dem Überführen: Prüfpunkte, Pool und Zähler in der Sprache.
      click(button(text.tom.apply.button.label))
      expectNoGerman(container, locale, ignore)
      click(tab('org'))
      expectNoGerman(container, locale, ignore)

      // Ein Wechsel der Sprache stellt alles um, ohne die aufwendige Auswertung neu zu rechnen, und lässt nichts Deutsches stehen.
      const other: Locale = locale === 'en' ? 'fr' : 'en'
      const calls = vi.mocked(analyzeDiff).mock.calls.length
      switchTo(other)
      expect(document.documentElement.lang).toBe(other)
      expect(section('ist').querySelector('h2')?.textContent).toBe(MESSAGES[other].app.panel.istHeading)
      expectNoGerman(container, other, ignore)
      expect(vi.mocked(analyzeDiff).mock.calls).toHaveLength(calls)

      switchTo('de')
      expect(section('ist').querySelector('h2')?.textContent).toBe('IST-Organisation')
      expect(countGermanFragments(container)).toBeGreaterThan(0)
      expect(vi.mocked(analyzeDiff).mock.calls).toHaveLength(calls)
    })

    it('meldet eine große Organisation mit dem Hinweis auf die zugeklappten Bäume in der Sprache', () => {
      show(locale)
      const rows = ['P001; Alpha; Role A; FRA; 9', ...Array.from({ length: 259 }, (_, index) => `  P${String(index + 2).padStart(3, '0')}; Beta ${index}; Role B; FRA; 8`)]

      typeInto(container.querySelector('textarea')!, rows.join('\n'))
      click(button(text.quickInput.panel.load))

      expect(toast()).toBe(`${text.app.notices.istLoaded(260)} ${text.app.notices.largeTree}`)
      expect(toast()).toContain(text.tree.toolbar.expandAll.label)
      expectNoGerman(container, locale)
    })

    it('verschiebt Personen zwischen den Pools, widerspricht dem Übergang und entfernt sie: Die Meldungen folgen der Sprache', () => {
      show(locale)
      loadNeutral(locale)
      click(byLabel(text.tree.actions.remove.label('P003'), section('soll')))
      click(dialog()!.querySelector('button[type="submit"]'))

      click(byLabel(text.pool.tile.moveToTransfer.aria('Gamma')))
      expect(toast()).toBe(describePoolMove('Gamma', true, locale))
      expectNoGerman(container, locale)

      // Der Widerspruch bringt die Person nach Pool 1 zurück und wertet Verbleibsanfragen und Weiterbeschäftigung neu aus.
      click(byLabel(text.pool.tile.object.aria('Gamma')))
      expect(toast()).toContain(describeObjection('Gamma', 1, STAFF_REDUCTION_THRESHOLD, undefined, locale))
      expect(toast()).toContain(continuedEmploymentTitle(locale))
      expectNoGerman(container, locale)

      click(byLabel(text.pool.tile.dismiss.aria('Gamma')))
      expect(toast()).toBe(text.app.notices.poolDismissed('Gamma'))
      expectNoGerman(container, locale)
    })

    it('zeigt zustimmungspflichtige Maßnahmen in der Beschlussfassung in der Sprache', async () => {
      show(locale)
      loadNeutral(locale)

      // Eine neue Führungskraft ist eine Versetzung (§ 99 BetrVG): Die Beschlussfassung nennt den Fall.
      click(button(text.quickInput.panel.title))
      typeInto(container.querySelector('textarea')!, 'P001; Alpha; Role A; FRA; 9\n  P002; Beta; Role B; FRA; 8\n    P003; Gamma; Role C; FRA; 8')
      click(button(text.quickInput.panel.loadReturn))
      const card = [...container.querySelectorAll('details')].find((candidate) =>
        candidate.querySelector('summary')?.textContent?.includes(text.summary.consent.heading(1)),
      )
      expect(card).toBeDefined()
      await act(async () => {
        card!.querySelector('summary')!.click()
        await new Promise((resolve) => setTimeout(resolve, 0))
      })

      expect(card!.textContent).toContain('P003 Gamma')
      expectNoGerman(card!, locale)
      expectNoGerman(container, locale)
    })

    it('übernimmt einen HR-Rücklauf: Rückfrage, Meldungen und die neuen Prüfpunkte sind in der Sprache', () => {
      show(locale)
      loadNeutral(locale)
      click(button(text.quickInput.panel.title))

      // Das SOLL entspricht noch dem IST: Es gibt nichts zu verwerfen, also keine Rückfrage.
      typeInto(container.querySelector('textarea')!, 'P001; Alpha; Role A; FRA; 9\n  P002; Beta; Role B; FRA; 7')
      click(button(text.quickInput.panel.loadReturn))
      expect(confirm).not.toHaveBeenCalled()
      expect(toast()).toBe(text.app.notices.returnLoaded(2, 0, ''))
      expectNoGerman(container, locale)

      // Ein weiterer Rücklauf ersetzt geplante Änderungen: Die Rückfrage nennt die Folgen.
      click(button(text.quickInput.panel.title))
      typeInto(container.querySelector('textarea')!, 'P001; Alpha; Role A; FRA; 9\n  P002; Beta; Role B; FRA; 6')
      click(button(text.quickInput.panel.loadReturn))
      expect(confirm).toHaveBeenLastCalledWith(text.app.confirms.replaceReturn(false))
      expect(toast()).toBe(text.app.notices.returnLoaded(2, 0, ''))

      // Derselbe Rücklauf noch einmal: Es gibt nichts zu ändern.
      click(button(text.quickInput.panel.title))
      click(button(text.quickInput.panel.loadReturn))
      expect(toast()).toBe(text.app.notices.returnSame)
      expectNoGerman(container, locale)
    })

    it('meldet Speichern und Weitergeben der Beschlussvorlage in der Sprache', async () => {
      show(locale)
      loadNeutral(locale)
      const csv = csvFileName('daten', EMPTY_META)

      choose(text.menu.file.label, text.menu.file.saveMarkdown.label)
      expect(toast()).toBe(text.app.notices.templateSaved(meetingFileName(EMPTY_META)))
      choose(text.menu.file.label, text.menu.file.saveXml.label)
      expect(toast()).toBe(text.app.notices.xmlSaved(xmlFileName(EMPTY_META)))
      choose(text.menu.export.label, text.menu.export.csvData.label)
      expect(toast()).toContain(csv)
      expectNoGerman(container.querySelector('header [role="status"]')!, locale, [csv])
      choose(text.menu.export.label, text.menu.export.outlook.label)
      expect(toast()).toBe(text.app.notices.outlookDraftSaved(meetingFileName(EMPTY_META, undefined, 'eml')))
      expect(downloadBlob).toHaveBeenCalledTimes(4)

      await chooseAndWait(text.menu.export.label, text.menu.export.word.label)
      expect(toast()).toBe(text.app.notices.wordSaved('BR-Vorlage_Beispiel.docx'))

      // jsdom hat keine Zwischenablage: Die deutsche Meldung des Browsers erscheint übersetzt.
      await chooseAndWait(text.menu.export.label, text.menu.export.copyMail.label)
      expect(failure()).toBe(text.app.clipboard.unsupported)
      expectNoGerman(container, locale)
    })

    it('öffnet Dateien: Die Meldungen folgen der Sprache, die deutsche Fehlermeldung der Datei steht als Original dabei', async () => {
      show(locale)
      loadNeutral(locale)
      const state = neutralState()

      await openFile(text.app.files.openXml, 'Alpha.xml', exportToXml(state))
      expect(toast()).toBe(text.app.notices.openedFile('Alpha.xml'))

      await openFile(text.app.files.openXml, 'Teil.xml', extractPartialXml(state, 'P002').xml)
      expect(toast()).toBe(text.app.notices.openedPartial('Teil.xml', 'P002'))
      expectNoGerman(container, locale)

      await openFile(text.app.files.openXml, 'kaputt.xml', 'kein XML')
      const message = rejection('kein XML')
      expect(failure()).toBe(text.app.errors.withOriginal(text.app.errors.readFile, message))
      expect(failure()).toContain(message)
      expectNoGerman(container.querySelector('header [role="alert"]')!, locale, [message])
    })

    it('speichert Teil-XML-Dateien je Abteilung: Dialog und Meldung sind in der Sprache', async () => {
      show(locale)
      loadNeutral(locale)

      choose(text.menu.file.label, text.menu.file.splitXml.label)
      expectNoGerman(dialog()!, locale)
      const files = dialog()!.querySelectorAll('input[type="checkbox"]:checked').length
      expect(files).toBeGreaterThan(0)
      await act(async () => click(dialog()!.querySelector('button[type="submit"]')))

      expect(dialog()).toBeNull()
      expect(downloadBlob).toHaveBeenCalledTimes(files)
      expect(toast()).toBe(text.app.notices.splitSaved(files))
    })

    it('zeigt den Musterfall mit TSA in Cockpit, TOM-Designer und Organigramm in der Sprache: Meldungen, Bilanzen, Szenarien, Käufer-Niederlassung', () => {
      show(locale)
      const ignore = [...FILE_VALUES, ...sampleTexts(SAMPLE_TSA_BANK)]

      chooseSample('tsaBank')
      click(button(text.quickInput.panel.loadExample))

      expect(toast()).toBe(text.app.notices.sampleLoadedCockpit(34, 36, 16, text.tabs.cockpit))
      // Der Satz nennt den Reiter mit seiner Beschriftung, der gerade offen ist.
      expect(toast()).toContain(text.tabs.cockpit)
      expect(tab('cockpit')?.getAttribute('aria-selected')).toBe('true')
      expectNoGerman(container, locale, ignore)

      // Käufer-Niederlassung anlegen: Dialog im Anlass „Käufer-Niederlassung“, Meldung samt Hinweis der Ableitung in der Sprache
      click(button(text.cockpit.buyer.actions.create.label))
      expect(dialog()!.textContent).toContain(text.transfer.carveOut.buyer.title)
      expectNoGerman(dialog()!, locale)
      click(dialog()!.querySelector('button[type="submit"]'))
      expect(toast()).toContain(text.app.notices.buyerCreated(7, 7, 6, 0, 4))
      expectNoGerman(container, locale, ignore)

      // TOM-Designer: Szenario-Leiste mit Vergleich, TSA und Mindestbedarf je Funktionsblock, Funktionsbilanz im Kopf
      click(tab('tom'))
      expectNoGerman(container, locale, ignore)
      click(button(text.scenarioUi.bar.actions.create.label))
      click(container.querySelector('form button[type="submit"]'))
      click(button(text.scenarioUi.bar.actions.compare.label))
      expectNoGerman(container, locale, ignore)

      // Organigramm der Käufer-Niederlassung
      click(container.querySelector('input[type="radio"][value="buyer"]'))
      click(tab('org'))
      expectNoGerman(container, locale, ignore)

      // Die Beschlussvorlagen bleiben deutsch; das Fenster weist darauf hin.
      click(tab('cockpit'))
      click(button(text.cockpit.buyer.documents.buyer))
      expect(dialog()!.textContent).toContain(text.document.germanOnlyBanner)
    })

    it('rechnet das Cockpit beim Wechsel der Sprache neu: Hinweise der Bilanzen und Fristenwächter stehen in der neuen Sprache', () => {
      show('de')
      const ignore = [...FILE_VALUES, ...sampleTexts(SAMPLE_TSA_BANK)]
      chooseSample('tsaBank')
      click(button(MESSAGES.de.quickInput.panel.loadExample))
      const today = todayIso()
      const meta = sampleMeta(SAMPLE_TSA_BANK, today)
      /** Hinweise, die beim Berechnen in der Sprache entstehen: Stranded Capacity nach 24 Monaten und der Fristenwächter */
      const generated = (language: Locale) => {
        const { balanceText } = MESSAGES[language]
        return [
          balanceText.capacity.stranded(balanceText.tsa.afterMonths(24), formatFteFor(2, language)),
          calculateMandateTracker(meta, today, language)!.text,
        ]
      }

      for (const note of generated('de')) expect(container.textContent).toContain(note)
      // Meldungen entstehen in der Sprache, die beim Auslösen galt, und bleiben danach stehen: Die deutsche wird geschlossen.
      click(container.querySelector(`header button[aria-label="${MESSAGES.de.app.notice.close}"]`))

      const other: Locale = locale === 'en' ? 'fr' : 'en'
      for (const language of [locale, other] as const) {
        switchTo(language)
        for (const note of generated(language)) expect(container.textContent).toContain(note)
        expect(container.textContent).not.toContain(generated('de')[0])
        expect(container.textContent).not.toContain(generated('de')[1])
        expectNoGerman(container, language, ignore)
      }

      switchTo('de')
      for (const note of generated('de')) expect(container.textContent).toContain(note)
    })
  })

  describe('auf Deutsch (ohne Sprachwahl)', () => {
    it('zeigt Startansicht, Sitzungsdaten und Rückfragen mit den bisherigen Texten', () => {
      act(() => root.render(<App />))

      expect(container.querySelector('main section h2')?.textContent).toBe('So entsteht die Sitzungsvorlage')
      expect([...container.querySelectorAll('main section ol li')].map((item) => item.textContent)).toEqual([
        '1. IST erfassen: Stellen per Schnelleingabe, CSV oder aus Excel einfügen – oder die Organisation leer beginnen und im IST-Baum Kacheln anlegen.',
        '2. SOLL nachbauen: Kacheln im SOLL-Baum umhängen, Grades ändern, Stellen ergänzen. Versetzungen (§ 99), Höhergruppierungen und neue Stellen (§ 93) werden sofort markiert. Größere Vorhaben wie ein Teilbetriebsübergang lassen sich im Reiter „TOM-Designer“ nach Funktionsblöcken in FTE planen; daraus entsteht das SOLL samt Mitarbeiter-Pool.',
        '3. Exportieren: Die Beschlussvorlage drucken oder als PDF speichern, als Word-Datei herunterladen oder per Outlook weitergeben; das Organigramm gibt es zusätzlich als PowerPoint-Datei. Die Markdown-Datei enthält zusätzlich den vollständigen Datenstand; in der Folgesitzung wird sie geöffnet und der SOLL-Stand zum neuen IST übernommen. Alternativ sichert „XML speichern“ denselben Datenstand samt TOM.',
      ])
      expect(container.querySelector('main section p')?.textContent).toBe(
        'Alle Daten bleiben im Browser auf diesem Rechner. Es werden keine Daten an einen Server übertragen.',
      )
      expect(countGermanFragments(container)).toBeGreaterThan(0)

      loadNeutral('de')

      expect(toast()).toBe('IST-Zustand mit 3 Stellen geladen. Der SOLL-Baum startet als Kopie.')
      const form = container.querySelector('section[aria-label="Sitzungsdaten"]')!
      expect(form.textContent).toContain('Titel der Reorganisation')
      expect(form.textContent).toContain('Fachbereich')
      expect(form.textContent).toContain('Sitzungsdatum')
      expect(form.textContent).toContain(TRANSITION_MANDATE_LABEL)
      expect(form.textContent).toContain(
        'Der bisherige Betriebsrat führt die Geschäfte für übergegangene Betriebsteile weiter (höchstens sechs Monate, § 21a BetrVG). Vermerk in der Beschlussvorlage; typisch beim neuen Arbeitgeber ohne bestehendes IST.',
      )
      expect([...form.querySelectorAll('input[placeholder]')].map((input) => input.getAttribute('placeholder'))).toEqual([
        'z. B. Reorganisation PWM',
        'z. B. COO Private Wealth Management',
        'z. B. 4.1 Reorganisation Business Services',
      ])
      expect(section('ist').querySelector('h2')?.textContent).toBe('IST-Organisation')
      expect(section('ist').querySelector('header span')?.textContent).toBe('3 Stellen')
      expect(section('soll').querySelector('h2')?.textContent).toBe('SOLL-Organisation')
      expect(button('IST nach SOLL übertragen')?.title).toBe('Verwirft die geplanten Änderungen: Das SOLL wird eine Kopie des IST')
      expect(button('Rückgängig')?.title).toBe('Letzte Änderung an IST oder SOLL rückgängig machen (Strg+Z)')
      expect(button('Wiederholen')?.title).toBe('Zuletzt rückgängig gemachte Änderung wiederholen (Strg+Y oder Strg+Umschalt+Z)')

      click(byLabel(MESSAGES.de.tree.actions.remove.label('P003'), section('soll')))
      click(dialog()!.querySelector('button[type="submit"]'))
      click(button('SOLL als neues IST übernehmen'))

      expect(confirm).toHaveBeenLastCalledWith(
        'Der aktuelle Stand ist noch nicht als Markdown (.md) oder XML gesichert. Der SOLL-Stand wird zur neuen Ausgangslage: Der bisherige IST-Stand wird ersetzt, und die Befunde beginnen von vorn. Der Mitarbeiter-Pool bleibt bestehen: Wer ohne Planstelle ist, bleibt ein ungeklärter Fall. „Rückgängig“ stellt den vorherigen Stand wieder her. Fortfahren?',
      )
      expect(toast()).toBe('Der SOLL-Stand ist jetzt das IST. Weitere Änderungen im SOLL werden gegen diesen Stand verglichen.')

      click(byLabel(MESSAGES.de.pool.tile.assign.aria('Gamma')))
      click(dialog()!.querySelector('button[type="submit"]'))
      click(button('IST nach SOLL übertragen'))

      expect(confirm).toHaveBeenLastCalledWith(
        'Die geplanten Änderungen im SOLL werden verworfen: Das SOLL entspricht danach wieder dem IST. „Rückgängig“ stellt sie wieder her. Fortfahren?',
      )
      expect(toast()).toBe('Das SOLL entspricht jetzt dem IST-Stand.')
    })

    it('meldet Pool-Aktionen mit den bisherigen Sätzen', () => {
      act(() => root.render(<App />))
      loadNeutral('de')
      click(byLabel(MESSAGES.de.tree.actions.remove.label('P003'), section('soll')))
      click(dialog()!.querySelector('button[type="submit"]'))

      click(byLabel(MESSAGES.de.pool.tile.moveToTransfer.aria('Gamma')))
      expect(toast()).toBe(describePoolMove('Gamma', true, 'de'))
      click(byLabel(MESSAGES.de.pool.tile.dismiss.ariaTransfer('Gamma')))

      expect(toast()).toBe(
        'Gamma ist aus dem Pool entfernt und gilt als ausgeschieden (gewöhnlicher Wegfall). „Rückgängig“ stellt den Eintrag wieder her.',
      )
    })

    it('meldet eine große Organisation mit dem bisherigen Hinweis auf die zugeklappten Bäume', () => {
      act(() => root.render(<App />))
      const rows = ['P001; Alpha; Role A; FRA; 9', ...Array.from({ length: 259 }, (_, index) => `  P${String(index + 2).padStart(3, '0')}; Beta ${index}; Role B; FRA; 8`)]

      typeInto(container.querySelector('textarea')!, rows.join('\n'))
      click(button(MESSAGES.de.quickInput.panel.load))

      expect(toast()).toBe(
        'IST-Zustand mit 260 Stellen geladen. Der SOLL-Baum startet als Kopie. Die Organisation ist groß: Die Bäume zeigen zunächst nur die obersten Ebenen. „Alles aufklappen“, Suche, Filter und Fokus führen zu den Einzelheiten.',
      )
    })

    it('meldet das Laden des Musterfalls und das Ableiten des TOM mit den bisherigen Sätzen', () => {
      act(() => root.render(<App />))
      const sample = SAMPLE_PART_TIME_BANK

      chooseSample('partTimeBank')
      click(button('Beispiel laden'))

      expect(toast()).toBe(
        'Musterfall geladen: 10 Stellen mit 12 Personen, 4 Funktionsblöcke. Das SOLL startet als Kopie des IST; mit „In SOLL-Organisation & Pool überführen“ entsteht es aus dem vorbereiteten TOM.',
      )
      click(button('Aus IST-Organisation ableiten (Reverse Engineering)'))
      expect(confirm).toHaveBeenLastCalledWith(
        'Das vorhandene TOM wird durch die Ableitung aus dem IST-Organigramm ersetzt: Die bisherige Planung (Verbleib, Übergang, Abbau, Begründungen) geht verloren. „Rückgängig“ stellt sie wieder her. Fortfahren?',
      )
      expect(toast()).toBe(
        `${reverseEngineerTom(sample.ist).length} Funktionsblöcke mit 10,0 FTE aus dem IST abgeleitet. Zunächst bleibt alles in der Bank SE; die Planung tragen Sie im SOLL-TOM ein.`,
      )
    })

    it('meldet HR-Rücklauf, Speichern, Öffnen und Zerlegen mit den bisherigen Sätzen; die Fehlermeldung der Datei bleibt unverändert', async () => {
      act(() => root.render(<App />))
      loadNeutral('de')
      const panel = MESSAGES.de.quickInput.panel
      const returnLoaded = () => click(button(panel.loadReturn))

      click(button(panel.title))
      typeInto(container.querySelector('textarea')!, 'P001; Alpha; Role A; FRA; 9\n  P002; Beta; Role B; FRA; 7')
      returnLoaded()
      expect(confirm).not.toHaveBeenCalled()
      expect(toast()).toBe(
        'HR-Rücklauf geladen: 2 Stellen im neuen SOLL (0 vakant). Das IST bleibt unverändert; „Rückgängig“ stellt den bisherigen Stand wieder her.',
      )
      click(button(panel.title))
      typeInto(container.querySelector('textarea')!, 'P001; Alpha; Role A; FRA; 9\n  P002; Beta; Role B; FRA; 6')
      returnLoaded()
      expect(confirm).toHaveBeenLastCalledWith(
        'Der aktuelle SOLL-Stand wird durch den Rücklauf ersetzt. Das IST bleibt unverändert; „Rückgängig“ stellt den bisherigen Stand wieder her. Fortfahren?',
      )
      click(button(panel.title))
      returnLoaded()
      expect(toast()).toBe('Der Rücklauf entspricht dem aktuellen SOLL-Stand: Es gab nichts zu ändern.')

      const text = MESSAGES.de
      choose(text.menu.file.label, text.menu.file.saveMarkdown.label)
      expect(toast()).toBe(`Sitzungsvorlage „${meetingFileName(EMPTY_META)}“ erzeugt (Download-Ordner des Browsers).`)
      choose(text.menu.file.label, text.menu.file.saveXml.label)
      expect(toast()).toBe(
        `XML-Datei „${xmlFileName(EMPTY_META)}“ gesichert (Download-Ordner des Browsers). „XML öffnen“ lädt sie wieder.`,
      )
      choose(text.menu.export.label, text.menu.export.csvData.label)
      expect(toast()).toMatch(
        new RegExp(
          `^CSV-Datei „${csvFileName('daten', EMPTY_META)}“ erzeugt \\(Download-Ordner des Browsers\\): \\d+ Zeilen\\. ` +
            'Per Doppelklick im deutschen Excel öffnen\\. Die Datei enthält personenbezogene Daten \\(Namen, Personalnummern\\): bitte vertraulich behandeln\\.$',
        ),
      )
      choose(text.menu.export.label, text.menu.export.outlook.label)
      expect(toast()).toBe(
        `Outlook-Entwurf „${meetingFileName(EMPTY_META, undefined, 'eml')}“ erzeugt (Download-Ordner des Browsers). Per Doppelklick in Outlook öffnen, Empfänger ergänzen und senden.`,
      )
      await chooseAndWait(text.menu.export.label, text.menu.export.word.label)
      expect(toast()).toBe('Word-Datei „BR-Vorlage_Beispiel.docx“ erzeugt (Download-Ordner des Browsers).')
      await chooseAndWait(text.menu.export.label, text.menu.export.copyMail.label)
      expect(failure()).toBe(
        'Dieser Browser kann keinen formatierten Text in die Zwischenablage legen. Bitte den Outlook-Entwurf (.eml) verwenden.',
      )

      choose(text.menu.file.label, text.menu.file.splitXml.label)
      const files = dialog()!.querySelectorAll('input[type="checkbox"]:checked').length
      expect(files).toBeGreaterThan(0)
      await act(async () => click(dialog()!.querySelector('button[type="submit"]')))
      expect(toast()).toBe(
        `${files} ${files === 1 ? 'Teil-XML-Datei' : 'Teil-XML-Dateien'} gesichert (Download-Ordner des Browsers). Der Gesamtstand bleibt unverändert; „Teil-XML zusammenführen“ führt die bearbeiteten Teile wieder ein.`,
      )

      const state = neutralState()
      await openFile(text.app.files.openXml, 'Alpha.xml', exportToXml(state))
      expect(toast()).toBe('„Alpha.xml“ geladen.')
      await openFile(text.app.files.openXml, 'Teil.xml', extractPartialXml(state, 'P002').xml)
      expect(toast()).toBe(
        '„Teil.xml“ geladen. Es ist ein Teilstand (Wurzel P002): Prüfpunkte und Schwellenwerte gelten nur für diesen Ausschnitt. „Teil-XML zusammenführen“ führt ihn in den Gesamtstand zurück.',
      )
      await openFile(text.app.files.openXml, 'kaputt.xml', 'kein XML')
      // Auf Deutsch steht die Meldung des Dateilesers allein, wie bisher.
      expect(failure()).toBe(rejection('kein XML'))
    })
  })

  describe.each(['de', 'en', 'fr'] as const)('Texte in Anführungszeichen (%s)', (locale) => {
    const t = MESSAGES[locale]
    /** „XML öffnen (.xml)“ wird als „XML öffnen“ genannt; der Zusatz in Klammern gehört nicht zum Namen. */
    const named = (label: string) => label.replace(/ \([^)]*\)$/, '')

    it('nennen die Schaltflächen und Reiter anderer Bereiche mit deren Beschriftung, damit nichts auseinanderläuft', () => {
      expect(t.app.notices.largeTree).toContain(t.tree.toolbar.expandAll.label)
      expect(t.app.notices.emptyCreated).toContain(t.app.panel.newPosition)
      expect(t.tree.empty.none).toContain(t.app.panel.newPosition)
      expect(t.app.notices.openedCarveOut('Datei', 3, 1, 2, 0, 1, false)).toContain(t.tree.suggestions.accept.label)
      expect(t.app.notices.sampleLoaded(1, 1, 1, t.tom.apply.button.label)).toContain(t.tom.apply.button.label)
      expect(t.app.notices.xmlSaved('Datei')).toContain(named(t.menu.file.openXml.label))
      expect(t.app.start.share.text).toContain(named(t.menu.file.saveXml.label))
      expect(t.app.start.plan.text).toContain(named(t.tabs.tom))
      const merge = named(t.transfer.merge.title)
      expect(t.app.notices.openedPartial('Datei', 'P002')).toContain(merge)
      expect(t.app.notices.focusXmlSaved('Datei', 1, 1, 1)).toContain(merge)
      expect(t.app.notices.splitSaved(2)).toContain(merge)
      // Käufer-Niederlassung: „Käufer-XML laden“ heißt im Cockpit mit einem Auslassungszeichen („…“) für die Dateiauswahl.
      const loadBuyer = t.cockpit.buyer.actions.load.label.replace(/\s…$/, '')
      expect(t.app.notices.buyerXmlSaved('Datei')).toContain(loadBuyer)
      expect(t.app.notices.buyerXmlSaved('Datei')).toContain(named(t.menu.file.openXml.label))
      expect(t.app.notices.buyerLoadedIgnored).toContain(named(t.menu.file.openXml.label))
      // Musterfall mit TSA und Hilfe zum Cockpit: Reiter, Schaltflächen und Abschnitte mit ihrer Beschriftung
      expect(t.app.notices.sampleLoadedCockpit(1, 1, 1, t.tabs.cockpit)).toContain(t.tabs.cockpit)
      const help = t.help.cockpit
      for (const entry of [help.entities, help.tsa, help.scenarios]) expect(entry.text).toContain(named(t.tabs.tom))
      expect(help.entities.text).toContain(named(t.tabs.org))
      expect(help.entities.text).toContain(t.cockpit.buyer.actions.create.label)
      expect(help.explorer.text).toContain(t.explorer.seed.button.label)
      expect(help.explorer.text).toContain(t.explorer.grid.keysEdit)
      expect(help.mandate.text).toContain(named(t.cockpit.sections.mandate))
    })

    it('nennen „Rückgängig“ so, wie die Schaltfläche heißt', () => {
      const messages = [
        t.app.confirms.replaceReturn(true),
        t.app.confirms.copyIstToSoll(true, true),
        t.app.confirms.adoptSoll(true, true, true, true),
        t.app.confirms.deriveTom,
        t.app.confirms.applyTom(true),
        t.app.confirms.replaceBuyer,
        t.app.notices.returnLoaded(1, 0, ''),
        t.app.notices.mergedUndo,
        t.app.notices.poolDismissed('Name'),
        t.app.notices.tomSeeded(1, 0),
      ]
      for (const message of messages) expect(message).toContain(t.common.undo)
    })

    it('geben die Bezeichnung des Übergangsmandats wie die Beschlussvorlage wieder (Deutsch) bzw. in der Sprache', () => {
      if (locale === 'de') expect(t.app.meeting.transitionMandate.label).toBe(TRANSITION_MANDATE_LABEL)
      else expect(t.app.meeting.transitionMandate.label).not.toBe(TRANSITION_MANDATE_LABEL)
    })
  })
})
