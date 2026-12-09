// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import App from './App.tsx'
import { I18nProvider } from './i18n/I18nProvider.tsx'
import { formatFteFor } from './i18n/format.ts'
import type { Locale } from './i18n/locale.ts'
import { MESSAGES } from './i18n/messages.ts'
import { expectNoGerman } from './i18n/testDom.ts'
import { SAMPLE_HYBRID_BANK, SAMPLE_TSA_BANK, sampleMeta } from './sampleData.ts'
import { addScenario, createBoard, recordDeparture } from './utils/board.ts'
import { downloadBlob } from './utils/download.ts'
import { todayIso, meetingFileName } from './utils/meetingDocument.ts'
import { PERSON_DISPOSITIONS, dispositionLabel, type PersonDisposition } from './utils/personBalance.ts'
import { projectXmlState, buyerMeta, buyerXmlState, tagUnits } from './utils/projectState.ts'
import { parseQuickInput } from './utils/quickInput.ts'
import { flattenTree } from './utils/tree.ts'
import { extractPartialXml } from './utils/xmlMerge.ts'
import { exportToXml, importFromXml, xmlFileName, type XmlBoardState } from './utils/xmlSerialization.ts'
import { downloadWordDocument } from './utils/wordExport.ts'

// Dateien werden nicht heruntergeladen, sondern nur gezählt und gelesen.
vi.mock('./utils/download.ts', () => ({ downloadBlob: vi.fn() }))
vi.mock('./utils/wordExport.ts', () => ({ downloadWordDocument: vi.fn(async () => 'BR-Vorlage_Beispiel.docx') }))

const { meta: BANK_META, ist: BANK_IST, tom: BANK_TOM } = SAMPLE_HYBRID_BANK

/** Käufer-Niederlassung mit zwei Stellen (eine besetzt, eine vakant); frei erfundene Person. */
const BUYER_SOLL = parseQuickInput('K01; Kai Kappa; Leitung Kredit; FRA; 11\n  K02; ; Sachbearbeitung Kredit; FRA; 9').tree
const BUYER = createBoard([], BUYER_SOLL, [], [])

/** Projektdatei: Bank SE mit Triage, Ausscheiden und Szenarien sowie die Käufer-Niederlassung. */
function projectFile(): string {
  let bank = createBoard(BANK_IST, BANK_IST, [], BANK_TOM)
  bank = tagUnits(bank, ['ZV01'], { perimeter: 'hybrid', stage: 2 })
  bank = recordDeparture(bank, { oldNodeId: 'ZV05', name: 'Jan Klein', personnelNumber: 'b20005', reason: 'retirement' })
  bank = addScenario(bank, { parameters: { tsaMonths: 24 } }, '2026-12-01')
  const state = projectXmlState({ bank, buyer: BUYER }, { bank: BANK_META, buyer: buyerMeta(BANK_META) })!
  return exportToXml(state, { createdAt: '2026-12-06' })
}

/** Datei der Käufer-Niederlassung allein, im Format des Übergangs-Exports. */
const buyerFile = () => exportToXml(buyerXmlState(BUYER, buyerMeta(BANK_META)), { createdAt: '2026-12-06' })

describe('App: Projekt mit Bank SE und Käufer-Niederlassung', () => {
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
    vi.mocked(downloadBlob).mockClear()
    vi.mocked(downloadWordDocument).mockClear()
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    confirm.mockRestore()
    document.documentElement.lang = ''
  })

  const text = MESSAGES.de
  const show = (locale?: Locale) =>
    act(() =>
      root.render(
        locale === undefined ? (
          <App />
        ) : (
          <I18nProvider locale={locale} storage={null}>
            <App />
          </I18nProvider>
        ),
      ),
    )
  const click = (element: Element | null | undefined) => act(() => (element as HTMLElement).click())
  const button = (label: string) => [...container.querySelectorAll('button')].find((candidate) => candidate.textContent?.trim() === label)
  const toast = () => container.querySelector('header [role="status"] p, header [role="alert"] p')?.textContent
  const failure = () => container.querySelector('header [role="alert"] p')?.textContent
  const dialog = () => container.querySelector('dialog')
  const chooseSample = (id: string) =>
    act(() => {
      const select = container.querySelector('select')!
      select.value = id
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
  const choose = (menu: string, item: string) => {
    click([...container.querySelectorAll('button[aria-haspopup="menu"]')].find((candidate) => candidate.textContent?.includes(menu)))
    click([...container.querySelectorAll('[role="menuitem"]')].find((candidate) => candidate.textContent === item))
  }
  /** Öffnet eine Datei über ein verborgenes Dateifeld der Kopfzeile, ohne einen Dateidialog. */
  const openFile = (label: string, name: string, content: string) => {
    const input = container.querySelector(`input[type="file"][aria-label="${label}"]`)!
    const file = new File([content], name)
    Object.defineProperty(file, 'text', { value: () => Promise.resolve(content) })
    Object.defineProperty(input, 'files', { configurable: true, value: [file] })
    return act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }
  /** Es gibt ungesicherte Änderungen: Dann bittet die Anwendung den Browser, vor dem Schließen zu fragen. */
  const unsaved = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }
  /** Der Inhalt der zuletzt gesicherten Datei */
  const lastDownload = async () => {
    const [fileName, blob] = vi.mocked(downloadBlob).mock.lastCall!
    const content = await new Promise<string>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.readAsText(blob)
    })
    return { fileName, content }
  }
  const rejection = (content: string) => {
    try {
      importFromXml(content)
    } catch (error) {
      return (error as Error).message
    }
    throw new Error('Die Datei hätte abgelehnt werden müssen.')
  }

  it('lädt den Musterfall, hält ihn bis zur ersten Änderung für gesichert und sichert ihn ohne Zubehör wie bisher als XML Version 2', async () => {
    show()
    chooseSample('hybridBank')
    click(button(text.quickInput.panel.loadExample))
    expect(unsaved()).toBe(false)

    const title = container.querySelector<HTMLInputElement>(`input[placeholder="${text.app.meeting.title.placeholder}"]`)!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(title, 'Anderer Titel')
      title.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(unsaved()).toBe(true)

    choose(text.menu.file.label, text.menu.file.saveXml.label)

    expect(toast()).toBe(text.app.notices.xmlSaved(xmlFileName({ ...BANK_META, title: 'Anderer Titel' })))
    expect(unsaved()).toBe(false)
    const { content } = await lastDownload()
    expect(content).toContain('formatVersion="2"')
    for (const element of ['<entity', '<scenarios', '<perimeter', '<departures']) expect(content).not.toContain(element)
    expect(importFromXml(content)).toMatchObject({ meta: { title: 'Anderer Titel' }, ist: BANK_IST, tom: BANK_TOM })
  })

  it('öffnet eine Projektdatei samt Käufer-Niederlassung und Angaben des Cockpits und sichert sie unverändert wieder', async () => {
    show()
    const file = projectFile()

    await openFile(text.app.files.openXml, 'Projekt.xml', file)

    expect(toast()).toBe(`${text.app.notices.openedFile('Projekt.xml')} ${text.app.notices.includesBuyer}`)
    expect(unsaved()).toBe(false)

    choose(text.menu.file.label, text.menu.file.saveXml.label)

    expect(toast()).toBe(`${text.app.notices.xmlSaved(xmlFileName(BANK_META))} ${text.app.notices.includesBuyer}`)
    const { fileName, content } = await lastDownload()
    expect(fileName).toBe(xmlFileName(BANK_META))
    expect(content).toContain('formatVersion="3"')
    const original = importFromXml(file)
    const saved = importFromXml(content)
    expect(saved).toEqual(original)
    expect(saved.buyer).toMatchObject({ name: 'Käufer-Niederlassung', ist: [] })
    expect(flattenTree(saved.buyer!.soll).map((node) => node.id)).toEqual(['K01', 'K02'])
    expect(saved.scenarios?.map((scenario) => scenario.id)).toEqual(['mgmt_proposal', 'br_alternative'])
    expect(saved.activeScenarioId).toBe('br_alternative')
    expect(saved.unitTags).toEqual({ ZV01: { perimeter: 'hybrid', stage: 2 } })
    expect(saved.departures).toHaveLength(1)
    expect(unsaved()).toBe(false)
  })

  it('lädt die Käufer-Niederlassung aus einer eigenen Datei: ungesichert, bis das Projekt gesichert ist; die Bank SE bleibt', async () => {
    show()
    chooseSample('hybridBank')
    click(button(text.quickInput.panel.loadExample))
    expect(unsaved()).toBe(false)

    await openFile(text.app.files.openBuyer, 'Kaeufer.xml', buyerFile())

    expect(confirm).not.toHaveBeenCalled()
    expect(toast()).toBe(text.app.notices.buyerLoaded('Kaeufer.xml', 0, 2, 0, 0))
    // Die Bank SE ist gesichert, die neue Käufer-Niederlassung nicht: Sie zählt mit.
    expect(unsaved()).toBe(true)

    choose(text.menu.file.label, text.menu.file.saveXml.label)

    expect(toast()).toBe(`${text.app.notices.xmlSaved(xmlFileName(BANK_META))} ${text.app.notices.includesBuyer}`)
    expect(unsaved()).toBe(false)
    const saved = importFromXml((await lastDownload()).content)
    expect(saved.buyer).toMatchObject({ meta: buyerMeta(BANK_META), ist: [] })
    expect(flattenTree(saved.buyer!.soll).map((node) => node.id)).toEqual(['K01', 'K02'])
    expect(saved.ist).toEqual(BANK_IST)
  })

  it('ersetzt eine vorhandene Käufer-Niederlassung erst nach Rückfrage', async () => {
    show()
    await openFile(text.app.files.openXml, 'Projekt.xml', projectFile())
    expect(unsaved()).toBe(false)

    confirm.mockReturnValueOnce(false)
    await openFile(text.app.files.openBuyer, 'Kaeufer.xml', buyerFile())

    expect(confirm).toHaveBeenLastCalledWith(text.app.confirms.replaceBuyer)
    expect(toast()).toBe(`${text.app.notices.openedFile('Projekt.xml')} ${text.app.notices.includesBuyer}`)
    expect(unsaved()).toBe(false)

    await openFile(text.app.files.openBuyer, 'Kaeufer.xml', buyerFile())

    expect(confirm).toHaveBeenCalledTimes(2)
    expect(toast()).toBe(text.app.notices.buyerLoaded('Kaeufer.xml', 0, 2, 0, 0))
    expect(unsaved()).toBe(true)
  })

  it('weist darauf hin, dass aus einer Projektdatei nur der Hauptdatenstand als Käufer-Niederlassung übernommen wird', async () => {
    show()
    chooseSample('hybridBank')
    click(button(text.quickInput.panel.loadExample))

    await openFile(text.app.files.openBuyer, 'Projekt.xml', projectFile())

    expect(toast()).toContain(text.app.notices.buyerLoadedIgnored)
    expect(container.querySelector('header [role="status"]')).not.toBeNull()
  })

  it('meldet eine unlesbare Käufer-Datei mit der Meldung des Dateilesers und lässt das Projekt unverändert', async () => {
    show()
    chooseSample('hybridBank')
    click(button(text.quickInput.panel.loadExample))

    await openFile(text.app.files.openBuyer, 'kaputt.xml', 'kein XML')

    expect(failure()).toBe(rejection('kein XML'))
    expect(unsaved()).toBe(false)
  })

  it('speichert den Übergangs-Export der aktiven Gesellschaft wie bisher, auch nach dem Laden einer Käufer-Niederlassung', async () => {
    show()
    chooseSample('hybridBank')
    click(button(text.quickInput.panel.loadExample))
    // Das SOLL aus dem TOM ableiten: Danach gehen Stellen über.
    click(button(text.tom.apply.button.label))
    await openFile(text.app.files.openBuyer, 'Kaeufer.xml', buyerFile())

    choose(text.menu.file.label, text.menu.file.carveOut.label)
    expect(dialog()).not.toBeNull()
    await act(async () => click(dialog()!.querySelector('button[type="submit"]')))

    expect(dialog()).toBeNull()
    const { fileName, content } = await lastDownload()
    expect(fileName).toMatch(/^BR-OrgBoard_Uebergang_.+\.xml$/)
    expect(importFromXml(content).scope).toMatchObject({ type: 'carveout' })
    expect(toast()).toContain(fileName)
    // Der Übergangs-Export legt keine Käufer-Niederlassung an und ersetzt die vorhandene nicht.
    expect(confirm).not.toHaveBeenCalled()
  })

  describe('Restrukturierungs-Cockpit mit dem Musterfall „Teilbetriebsübergang & 36M-TSA“', () => {
    const sample = SAMPLE_TSA_BANK
    const tab = (id: 'org' | 'tom' | 'cockpit') => container.querySelector<HTMLElement>(`#view-tab-${id}`)!
    const entityRadio = (entity: 'bank' | 'buyer') =>
      container.querySelector<HTMLInputElement>(`input[type="radio"][value="${entity}"]`)!
    const loadSample = () => {
      show()
      chooseSample('tsaBank')
      click(button(text.quickInput.panel.loadExample))
    }
    /** Köpfe je Zustand aus der Karte „Personenbilanz“ des Cockpits (die innerste Fläche mit dieser Überschrift) */
    const personCounts = (messages: typeof text = text, locale: Locale = 'de') => {
      const card = [...container.querySelectorAll('section')]
        .filter((candidate) => candidate.querySelector('h3')?.textContent === messages.cockpit.balances.person.title)
        .at(-1)!
      const counts = new Map(
        [...card.querySelectorAll('tbody tr')].map((row) => [row.querySelector('th > span')!.textContent, Number(row.querySelector('td')!.textContent)]),
      )
      return Object.fromEntries(
        PERSON_DISPOSITIONS.map((disposition) => [disposition, counts.get(dispositionLabel(disposition, locale))]),
      ) as Record<PersonDisposition, number>
    }
    /** „Aus dem Plan der Bank SE anlegen …“: Dialog der Übergangs-Einstellungen öffnen, auf Wunsch die direkte Besetzung wählen und bestätigen */
    const createBuyer = (occupancy?: 'assigned') => {
      click(button(text.cockpit.buyer.actions.create.label) ?? button(text.cockpit.buyer.actions.refresh.label))
      if (occupancy === 'assigned') {
        const option = [...dialog()!.querySelectorAll('label')].find((label) => label.textContent?.includes(text.transfer.carveOut.occupancy.assigned.label))
        click(option!.querySelector('input'))
      }
      click(dialog()!.querySelector('button[type="submit"]'))
    }
    /** Der Block „§ 99 BetrVG“ im Abschnitt der Käufer-Niederlassung des Cockpits: Kennzeichen und Hinweis zu den Vorschlägen */
    const consentBlock = () =>
      [...container.querySelectorAll('section')].find((candidate) => candidate.querySelector('h4')?.textContent === text.cockpit.buyer.consent.title)!
    const consentChips = () => [...consentBlock().querySelectorAll('div[role="group"] > span')].map((chip) => chip.textContent)
    const triage = (id: string) => container.querySelector<HTMLSelectElement>(`select[aria-label="${text.explorer.row.perimeter(id)}"]`)!
    const setTriage = (id: string, value: string) =>
      act(() => {
        const select = triage(id)
        select.value = value
        select.dispatchEvent(new Event('change', { bubbles: true }))
      })
    const pressUndo = () =>
      act(() => {
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }))
      })
    const saveProject = () => choose(text.menu.file.label, text.menu.file.saveXml.label)

    it('lädt den Musterfall über die Liste, öffnet das Cockpit und zeigt die drei Bilanzen, den Fristenwächter und das aktive Szenario', () => {
      loadSample()

      expect(toast()).toBe(text.app.notices.sampleLoadedCockpit(34, 36, 16, text.tabs.cockpit))
      expect(unsaved()).toBe(false)
      expect(container.querySelectorAll('[role="tab"]')).toHaveLength(3)
      expect(tab('cockpit').getAttribute('aria-selected')).toBe('true')

      // Umschalter über den Reitern: Die Bank SE ist aktiv, die Käufer-Niederlassung gibt es noch nicht; der Stichtag liegt 30 Tage voraus.
      expect(entityRadio('bank').checked).toBe(true)
      expect(entityRadio('buyer').disabled).toBe(true)
      const compact = text.cockpit.mandate.compact
      expect(container.querySelector(`section[aria-label="${text.cockpit.entitySwitch.region}"]`)!.textContent).toContain(
        compact.chip(compact.notStarted(30)),
      )

      // Personenbilanz: 36 Köpfe sind zugeordnet, niemand ist verloren; der Widerspruch steht in Pool 1.
      expect(personCounts()).toEqual({ retained: 28, transferred: 0, pool1: 1, pool2: 6, departed: 1, conflict: 0, lost: 0 })
      expect(container.textContent).toContain(text.cockpit.balances.person.ok)
      // Funktionsbilanz: eine Lücke am Day 1 (Compliance), die zweite zeigt sich erst nach dem TSA-Ende (IT-Betrieb).
      expect(container.textContent).toContain(text.cockpit.balances.functions.gaps(1, formatFteFor(1, 'de')))
      // Kapazitätsbilanz: Das TSA läuft über 24 und 36 Monate aus; je 2,0 FTE bleiben dann ohne Folgegeschäft.
      expect(container.textContent).toContain(text.cockpit.balances.capacity.stranded.afterMonth(24, formatFteFor(2, 'de')))
      expect(container.textContent).toContain(text.cockpit.balances.capacity.stranded.afterMonth(36, formatFteFor(2, 'de')))
      expect(container.textContent).toContain(text.cockpit.header.scenario('Management-Plan'))
    })

    it('legt die Käufer-Niederlassung im Anlass „Käufer-Niederlassung“ des Übergangs-Dialogs an und meldet Zahlen und den Widerspruch', () => {
      loadSample()

      click(button(text.cockpit.buyer.actions.create.label))

      expect(dialog()!.textContent).toContain(text.transfer.carveOut.buyer.title)
      expect(dialog()!.textContent).not.toContain(text.transfer.carveOut.title)
      click(dialog()!.querySelector('button[type="submit"]'))

      expect(dialog()).toBeNull()
      expect(confirm).not.toHaveBeenCalled()
      expect(toast()).toContain(text.app.notices.buyerCreated(7, 7, 6, 0, 4))
      expect(toast()).toContain('1 Person mit Widerspruch (§ 613a Abs. 6 BGB) wird nicht übernommen')
      expect(unsaved()).toBe(true)
      expect(entityRadio('buyer').disabled).toBe(false)
      expect(entityRadio('bank').checked).toBe(true)
      // Der Ausschreibungs-Monitor nennt den einen Pflichtfall (die Stelle der Person mit Widerspruch), die übrigen sind durch Vorschläge gedeckt.
      expect(container.textContent).toContain(text.cockpit.buyer.posting.mandatory(1, formatFteFor(1, 'de')))
      expect(container.textContent).toContain(text.cockpit.buyer.posting.covered(6))
      // Die Personenbilanz bleibt ausgeglichen: Niemand ging beim Ableiten verloren.
      expect(personCounts()).toEqual({ retained: 28, transferred: 0, pool1: 1, pool2: 6, departed: 1, conflict: 0, lost: 0 })

      // Aufforderungsschreiben (§ 93 BetrVG) für den Pflichtfall im Dokumentenfenster
      click(button(text.cockpit.buyer.posting.letter.label))
      expect(dialog()!.querySelector('article')!.textContent).toContain('KG04')
    })

    it('fragt vor dem Ersetzen der Käufer-Niederlassung nach und lässt sie bei „Abbrechen“ unverändert', () => {
      loadSample()
      createBuyer()
      expect(confirm).not.toHaveBeenCalled()
      click(container.querySelector(`header button[aria-label="${text.app.notice.close}"]`))
      expect(toast()).toBeUndefined()

      confirm.mockReturnValueOnce(false)
      createBuyer()

      expect(confirm).toHaveBeenLastCalledWith(text.app.confirms.replaceBuyer)
      expect(toast()).toBeUndefined()

      createBuyer()

      expect(confirm).toHaveBeenCalledTimes(2)
      expect(toast()).toContain(text.app.notices.buyerCreated(7, 7, 6, 0, 4))
    })

    it('wechselt mit dem Umschalter zur Käufer-Niederlassung: Organigramm und Sitzungsdaten gehören ihr, das Cockpit bleibt bei der Bank SE', () => {
      loadSample()
      createBuyer()

      click(entityRadio('buyer'))

      expect(entityRadio('buyer').checked).toBe(true)
      // Der Reiter bleibt; was zur Organisation gehört, beginnt neu.
      expect(tab('cockpit').getAttribute('aria-selected')).toBe('true')
      expect(container.querySelector<HTMLInputElement>(`input[placeholder="${text.app.meeting.title.placeholder}"]`)!.value).toBe(
        buyerMeta(sampleMeta(sample, todayIso())).title,
      )
      expect(personCounts().retained).toBe(28)

      click(tab('org'))
      expect(container.querySelector('#ist-heading')!.nextElementSibling!.textContent).toBe(text.app.panel.positions(0))
      expect(container.querySelector('#soll-heading')!.nextElementSibling!.textContent).toBe(text.app.panel.positions(7))
      click(entityRadio('bank'))
      expect(container.querySelector('#ist-heading')!.nextElementSibling!.textContent).toBe(text.app.panel.positions(34))
      expect(container.querySelector('#soll-heading')!.nextElementSibling!.textContent).toBe(text.app.panel.positions(26))
    })

    it('zeigt Beschlussvorlage 1 (Bank SE) und 2 (Käufer-Niederlassung) aus dem Cockpit, ohne die aktive Gesellschaft zu wechseln', () => {
      loadSample()
      createBuyer()

      click(button(text.cockpit.buyer.documents.bank))
      const bank = dialog()!.querySelector('article')!.textContent
      expect(bank).toContain('Bilanzen & TSA-Restrukturierung')

      click(button(text.cockpit.buyer.documents.buyer))
      const buyer = dialog()!.querySelector('article')!.textContent
      expect(buyer).toContain('Übergangsmandat und Aufbau der Käufer-Niederlassung')
      expect(buyer).not.toBe(bank)
      expect(entityRadio('bank').checked).toBe(true)
    })

    it('zeigt im Cockpit den Stand der § 99-Beschlüsse der Käufer-Niederlassung: Vorschläge sind noch keine Fälle, direkt besetzte Personen schon', () => {
      loadSample()
      createBuyer()

      // Sechs Besetzungsvorschläge, niemand sitzt: noch kein § 99-Fall.
      expect(consentChips()).toEqual([text.cockpit.buyer.consent.none])
      expect(consentBlock().textContent).toContain(text.cockpit.buyer.consent.proposals(6))

      // Neu ableiten mit direkter Besetzung: Jede der sechs übergehenden Personen sitzt an ihrer Stelle und ist ein offener Fall.
      createBuyer('assigned')
      expect(confirm).toHaveBeenLastCalledWith(text.app.confirms.replaceBuyer)
      expect(consentChips()).toEqual([text.cockpit.buyer.consent.cases(6), text.cockpit.buyer.consent.open(6)])
      expect(consentBlock().textContent).toContain(text.cockpit.buyer.consent.proposals(0))
    })

    it('führt aus dem Cockpit zu den Beschlüssen der Käufer-Niederlassung: Gesellschaft und Reiter wechseln, ein gefasster Beschluss zählt im Cockpit', async () => {
      loadSample()
      createBuyer('assigned')
      expect(entityRadio('bank').checked).toBe(true)

      click(button(text.cockpit.buyer.consent.show.label))

      expect(entityRadio('buyer').checked).toBe(true)
      expect(tab('org').getAttribute('aria-selected')).toBe('true')
      const card = [...container.querySelectorAll('details')].find((candidate) =>
        candidate.querySelector('summary')?.textContent?.includes(text.summary.consent.heading(6)),
      )!
      await act(async () => {
        card.querySelector('summary')!.click()
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      const decision = card.querySelector<HTMLSelectElement>(`select[aria-label^="${text.summary.consent.decisionLabel(1, '')}"]`)!
      act(() => {
        decision.value = 'approved'
        decision.dispatchEvent(new Event('change', { bubbles: true }))
      })

      click(tab('cockpit'))

      expect(consentChips()).toEqual([
        text.cockpit.buyer.consent.cases(6),
        text.cockpit.buyer.consent.open(5),
        text.cockpit.buyer.consent.decided(1, 1, 0, 0),
      ])
      // Das Cockpit zeigt weiter das Projekt der Bank SE; der Wechsel hat nur die aktive Gesellschaft geändert.
      expect(personCounts().retained).toBe(28)
    })

    it('legt im TOM-Designer ein Szenario an und vergleicht es; das Cockpit nennt danach das aktive Szenario', () => {
      loadSample()
      click(tab('tom'))

      const bar = () => container.querySelector(`section[aria-label="${text.scenarioUi.bar.region}"]`)!
      const radios = () => [...bar().querySelectorAll<HTMLInputElement>('input[type="radio"]')]
      expect(radios().map((radio) => radio.value)).toEqual(['mgmt_proposal'])
      // Mit TSA-Daten des Musterfalls: Standard-Laufzeit des Szenarios (24 Monate) und die Lücken stehen im Kopf des TOM-Designers.
      expect(bar().textContent).toContain(text.scenarioUi.bar.details.tsaMonths(24))
      expect(container.textContent).toContain(text.tom.balance.gaps.day1(1))
      expect(container.textContent).toContain(text.tom.balance.gaps.afterTsa(1))

      click(button(text.scenarioUi.bar.actions.create.label))
      click(bar().querySelector('form button[type="submit"]'))

      expect(radios().map((radio) => radio.value)).toEqual(['mgmt_proposal', 'br_alternative'])
      expect(radios().find((radio) => radio.checked)!.value).toBe('br_alternative')
      expect(unsaved()).toBe(true)

      click(button(text.scenarioUi.bar.actions.compare.label))
      const compare = container.querySelector(`section[aria-label="${text.scenarioUi.compare.region}"]`)!
      expect(compare.textContent).toContain(text.scenarioUi.compare.summary.title)
      expect(compare.textContent).not.toContain(text.scenarioUi.compare.needTwo)

      click(tab('cockpit'))
      expect(container.textContent).toContain(text.cockpit.header.scenario('BR-Gegenentwurf'))
    })

    it('triagiert eine Einheit im Explorer und nimmt die Änderung mit Strg+Z zurück, auch wenn die Käufer-Niederlassung aktiv ist', () => {
      loadSample()
      createBuyer()
      click(entityRadio('buyer'))
      // ZV02 erbt die Triage „hybrid“ von ZV01.
      expect(triage('ZV02').value).toBe('hybrid')

      setTriage('ZV02', 'retained')
      expect(triage('ZV02').value).toBe('retained')
      expect(unsaved()).toBe(true)

      pressUndo()

      expect(triage('ZV02').value).toBe('hybrid')
      expect(entityRadio('buyer').disabled).toBe(false)
    })

    it('übernimmt den Perimeter aus der Triage ins TOM: Rückfrage im Explorer, Meldung mit den Zahlen, ein Schritt für „Rückgängig“', () => {
      loadSample()
      const seed = () => {
        click(button(text.explorer.seed.button.label))
        expect(container.querySelector(`[role="group"][aria-label="${text.explorer.seed.confirm.region}"]`)).not.toBeNull()
        click(button(text.common.apply))
        expect(container.querySelector(`[role="group"][aria-label="${text.explorer.seed.confirm.region}"]`)).toBeNull()
      }

      // Der Musterfall ist in sich stimmig: Die Triage ergibt keine Änderung am TOM.
      seed()
      expect(toast()).toBe(text.app.notices.tomSeedNothing(0))
      expect(unsaved()).toBe(false)

      // ZV02 geht über (die Einheit stand hybrid): Zwei Funktionsblöcke der Zahlungsverkehr-Einheit ändern sich.
      setTriage('ZV02', 'carveout')
      seed()
      expect(toast()).toBe(text.app.notices.tomSeeded(2, 0))
      expect(unsaved()).toBe(true)
      seed()
      expect(toast()).toBe(text.app.notices.tomSeedNothing(0))

      // Strg+Z nimmt die Übernahme in einem Schritt zurück (die Triage selbst bleibt): Ein erneutes Übernehmen ändert wieder zwei Blöcke.
      pressUndo()
      expect(triage('ZV02').value).toBe('carveout')
      seed()
      expect(toast()).toBe(text.app.notices.tomSeeded(2, 0))
    })

    it('sichert das ganze Projekt als XML Version 3 mit Käufer-Niederlassung und Angaben des Cockpits und öffnet es wieder', async () => {
      loadSample()
      createBuyer()
      setTriage('ZV02', 'retained')
      const before = personCounts()

      saveProject()

      expect(toast()).toBe(`${text.app.notices.xmlSaved(xmlFileName(sampleMeta(sample, todayIso())))} ${text.app.notices.includesBuyer}`)
      expect(unsaved()).toBe(false)
      const { content } = await lastDownload()
      expect(content).toContain('formatVersion="3"')
      const saved = importFromXml(content)
      expect(saved.meta.transferDate).toBe(sampleMeta(sample, todayIso()).transferDate)
      expect(saved.unitTags).toEqual({ ...sample.unitTags, ZV02: { perimeter: 'retained' } })
      expect(saved.scenarios?.map((scenario) => scenario.id)).toEqual(['mgmt_proposal'])
      expect(saved.activeScenarioId).toBe('mgmt_proposal')
      expect(saved.departures).toEqual(sample.departures)
      expect(flattenTree(saved.buyer!.soll).map((node) => node.id).sort()).toEqual(['IT06', 'KG01', 'KG02', 'KG03', 'KG04', 'KG05', 'KG06'])
      expect(saved.buyer!.ist).toEqual([])

      await openFile(text.app.files.openXml, 'Projekt.xml', content)

      expect(toast()).toBe(`${text.app.notices.openedFile('Projekt.xml')} ${text.app.notices.includesBuyer}`)
      expect(unsaved()).toBe(false)
      expect(tab('org').getAttribute('aria-selected')).toBe('true')
      expect(entityRadio('buyer').disabled).toBe(false)
      click(tab('cockpit'))
      expect(personCounts()).toEqual(before)
      expect(triage('ZV02').value).toBe('retained')
    })

    it('sichert die Beschlussvorlage der aktiven Gesellschaft mit dem Abschnitt des Cockpits: Bank SE als Vorlage 1, Käufer-Niederlassung als Vorlage 2', async () => {
      loadSample()
      createBuyer()
      expect(unsaved()).toBe(true)

      choose(text.menu.file.label, text.menu.file.saveMarkdown.label)
      const bank = await lastDownload()
      expect(bank.fileName).toBe(meetingFileName(sampleMeta(sample, todayIso())))
      expect(bank.content).toContain('Bilanzen & TSA-Restrukturierung')
      expect(bank.content).not.toContain('Übergangsmandat und Aufbau der Käufer-Niederlassung')
      // Nur die Bank SE gilt als gesichert; die Käufer-Niederlassung ist es noch nicht.
      expect(unsaved()).toBe(true)

      click(entityRadio('buyer'))
      choose(text.menu.file.label, text.menu.file.saveMarkdown.label)
      const buyer = await lastDownload()
      expect(buyer.fileName).toBe(meetingFileName(buyerMeta(sampleMeta(sample, todayIso()))))
      expect(buyer.content).toContain('Übergangsmandat und Aufbau der Käufer-Niederlassung')
      expect(buyer.content).not.toContain('Bilanzen & TSA-Restrukturierung')
      expect(unsaved()).toBe(false)
    })

    it('fokussiert eine Einheit aus dem Explorer auch bei aktiver Käufer-Niederlassung; der Ausschnitt trägt den Abschnitt des Cockpits nicht', async () => {
      loadSample()
      createBuyer()
      click(entityRadio('buyer'))

      click(container.querySelector(`button[aria-label="${text.explorer.row.focus.label('ZV01')}"]`))

      // Der Explorer zeigt die Bank SE: Die Anwendung wechselt dorthin, fokussiert die Einheit und öffnet das Organigramm.
      expect(entityRadio('bank').checked).toBe(true)
      expect(tab('org').getAttribute('aria-selected')).toBe('true')
      const focus = text.summary.scope.focus
      expect(container.querySelector(`section[aria-label="${focus.region}"]`)).not.toBeNull()
      click([...container.querySelectorAll('label')].find((label) => label.textContent?.includes(focus.excerpt))!.querySelector('input'))

      choose(text.menu.file.label, text.menu.file.saveMarkdown.label)

      const excerpt = await lastDownload()
      expect(toast()).toBe(text.app.notices.templateExcerptSaved(excerpt.fileName))
      expect(excerpt.content).not.toContain('Bilanzen & TSA-Restrukturierung')

      click([...container.querySelectorAll('label')].find((label) => label.textContent?.includes(focus.full))!.querySelector('input'))
      choose(text.menu.file.label, text.menu.file.saveMarkdown.label)
      expect((await lastDownload()).content).toContain('Bilanzen & TSA-Restrukturierung')
    })

    it('gibt den Abschnitt des Cockpits an die Word-Datei weiter: Rolle der aktiven Gesellschaft; im Ausschnitt entfällt er', async () => {
      const wordCockpit = () => vi.mocked(downloadWordDocument).mock.lastCall![6]
      const exportWord = async () => {
        click([...container.querySelectorAll('button[aria-haspopup="menu"]')].find((candidate) => candidate.textContent?.includes(text.menu.export.label)))
        await act(async () =>
          ([...container.querySelectorAll('[role="menuitem"]')].find((candidate) => candidate.textContent === text.menu.export.word.label) as HTMLElement).click(),
        )
      }
      loadSample()
      createBuyer()

      await exportWord()
      expect(wordCockpit()).toMatchObject({ role: 'bank', hasBuyer: true })

      click(entityRadio('buyer'))
      await exportWord()
      expect(wordCockpit()).toMatchObject({ role: 'buyer', hasBuyer: true })

      click(tab('cockpit'))
      click(container.querySelector(`button[aria-label="${text.explorer.row.focus.label('ZV01')}"]`))
      const focus = text.summary.scope.focus
      click([...container.querySelectorAll('label')].find((label) => label.textContent?.includes(focus.excerpt))!.querySelector('input'))
      await exportWord()
      expect(wordCockpit()).toBeUndefined()
      expect(downloadWordDocument).toHaveBeenCalledTimes(3)
    })

    it('sichert eine geöffnete Teil-XML der Bank SE ohne den Abschnitt des Cockpits: Er gilt für den ganzen Datenstand', async () => {
      show()
      const { xml } = extractPartialXml(
        { meta: sampleMeta(sample, todayIso()), ist: sample.ist, soll: sample.soll!, sollPool: sample.sollPool!, tom: sample.tom },
        'ZV01',
      )
      await openFile(text.app.files.openXml, 'Teil.xml', xml)
      expect(toast()).toContain(text.app.notices.openedPartial('Teil.xml', 'ZV01'))

      choose(text.menu.file.label, text.menu.file.saveMarkdown.label)

      const { content } = await lastDownload()
      expect(content).not.toContain('Bilanzen & TSA-Restrukturierung')
    })

    it('öffnet das Cockpit auch ohne TSA, Szenarien, Stichtag und Käufer-Niederlassung: „Im Cockpit anlegen“ führt dorthin, leere Bilanzen verweisen auf den TOM-Designer', () => {
      show()
      chooseSample('hybridBank')
      click(button(text.quickInput.panel.loadExample))
      expect(tab('tom').getAttribute('aria-selected')).toBe('true')
      const bar = () => container.querySelector(`section[aria-label="${text.cockpit.entitySwitch.region}"]`)!
      expect(bar().textContent).toContain(text.cockpit.entitySwitch.missing)
      expect(bar().textContent).not.toContain('§ 21a BetrVG:')

      click(button(text.cockpit.entitySwitch.create.label))

      expect(tab('cockpit').getAttribute('aria-selected')).toBe('true')
      expect(personCounts()).toMatchObject({ lost: 0, conflict: 0 })
      expect(container.textContent).toContain(text.cockpit.balances.functions.none)
      expect(container.textContent).toContain(text.cockpit.buyer.missing)
      expect(unsaved()).toBe(false)

      // Die Funktionsbilanz verweist auf den TOM-Designer (der der Bank SE).
      click(button(text.cockpit.balances.capacity.openTom))
      expect(tab('tom').getAttribute('aria-selected')).toBe('true')
      expect(entityRadio('bank').checked).toBe(true)
    })

    it('öffnet das Cockpit bei einer leeren Organisation ohne Fehler', () => {
      show()
      click(button(text.quickInput.panel.startEmpty))

      click(tab('cockpit'))

      expect(tab('cockpit').getAttribute('aria-selected')).toBe('true')
      expect(container.textContent).toContain(text.cockpit.balances.person.empty)
      expect(container.querySelector(`[role="treegrid"][aria-label="${text.explorer.grid.label}"]`)).not.toBeNull()
      expect(failure()).toBeUndefined()
    })

    it('sichert die Käufer-Niederlassung aus dem Cockpit als eigene Datei im Format des Übergangs-Exports; danach gilt sie als gesichert', async () => {
      loadSample()
      createBuyer()
      click(entityRadio('buyer'))
      expect(unsaved()).toBe(true)

      click(button(text.cockpit.buyer.actions.export.label))

      const { fileName, content } = await lastDownload()
      expect(fileName).toMatch(/^BR-OrgBoard_Uebergang_.+\.xml$/)
      expect(toast()).toBe(text.app.notices.buyerXmlSaved(fileName))
      const buyer = importFromXml(content)
      expect(buyer.scope).toMatchObject({ type: 'carveout' })
      expect(buyer.meta.title).toBe(buyerMeta(sampleMeta(sample, todayIso())).title)
      expect(flattenTree(buyer.soll)).toHaveLength(7)
      // Die Bank SE war nach dem Laden des Musterfalls gesichert, die Käufer-Niederlassung ist es jetzt auch.
      expect(unsaved()).toBe(false)
    })
  })

  describe.each(['en', 'fr'] as const)('bei Oberfläche in %s', (locale) => {
    const messages = MESSAGES[locale]

    it('meldet Öffnen, Sichern und Laden der Käufer-Niederlassung in der Sprache', async () => {
      show(locale)
      await openFile(messages.app.files.openXml, 'Projekt.xml', projectFile())

      expect(toast()).toBe(`${messages.app.notices.openedFile('Projekt.xml')} ${messages.app.notices.includesBuyer}`)
      expectNoGerman(container.querySelector('header [role="status"]')!, locale)

      choose(messages.menu.file.label, messages.menu.file.saveXml.label)
      expect(toast()).toBe(`${messages.app.notices.xmlSaved(xmlFileName(BANK_META))} ${messages.app.notices.includesBuyer}`)
      expectNoGerman(container.querySelector('header [role="status"]')!, locale, [xmlFileName(BANK_META)])

      confirm.mockClear()
      await openFile(messages.app.files.openBuyer, 'Kaeufer.xml', buyerFile())
      expect(confirm).toHaveBeenLastCalledWith(messages.app.confirms.replaceBuyer)
      expect(toast()).toBe(messages.app.notices.buyerLoaded('Kaeufer.xml', 0, 2, 0, 0))
      expectNoGerman(container.querySelector('header [role="status"]')!, locale)

      await openFile(messages.app.files.openBuyer, 'kaputt.xml', 'kein XML')
      expect(failure()).toBe(messages.app.errors.withOriginal(messages.app.errors.readFile, rejection('kein XML')))
    })
  })
})

describe('Datenstand der Käufer-Datei', () => {
  it('ist die Käufer-Niederlassung allein ohne Zubehör der Bank SE (Format des Übergangs-Exports, Version 2)', () => {
    const state: XmlBoardState = importFromXml(buyerFile())

    expect(state.scope).toEqual({ type: 'carveout', occupancyMode: 'vacantWithSuggestion', poolScope: 'transferPool' })
    for (const key of ['buyer', 'scenarios', 'unitTags', 'departures']) expect(state).not.toHaveProperty(key)
    expect(buyerFile()).toContain('formatVersion="2"')
  })
})
