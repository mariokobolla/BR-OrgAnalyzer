// @vitest-environment jsdom
import { act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { useI18n } from '../i18n/index.ts'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { SAMPLE_CHOICES } from '../sampleData.ts'
import { QUICK_INPUT_FORMAT, parseQuickInput, type QuickInputIssue } from '../utils/quickInput.ts'
import { QuickInputPanel } from './QuickInputPanel.tsx'

/**
 * Deutsch bleiben dürfen die Namen der Zustände und der Spalte in der deutschen CSV-Datei „Alle Daten für HR“, die der Hilfetext
 * nennt: Sie stehen so in der Datei.
 */
const FILE_VALUES = ['Zustand', 'Entfallen']

describe('QuickInputPanel', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.restoreAllMocks()
    Reflect.deleteProperty(navigator, 'clipboard')
  })

  const onToggle = vi.fn()
  const onTextChange = vi.fn()
  const onLoad = vi.fn()
  const onLoadReturn = vi.fn()
  const onStartEmpty = vi.fn()
  const onLoadSample = vi.fn()

  beforeEach(() => {
    for (const handler of [onToggle, onTextChange, onLoad, onLoadReturn, onStartEmpty, onLoadSample]) handler.mockClear()
  })

  interface Options {
    locale?: Locale
    open?: boolean
    text?: string
    issues?: readonly QuickInputIssue[]
    withReturn?: boolean
  }

  const show = ({ locale, open = true, text = '', issues = [], withReturn = true }: Options = {}) => {
    const panel: ReactElement = (
      <QuickInputPanel
        open={open}
        onToggle={onToggle}
        text={text}
        onTextChange={onTextChange}
        issues={issues}
        onLoad={onLoad}
        onLoadReturn={withReturn ? onLoadReturn : undefined}
        onStartEmpty={onStartEmpty}
        samples={SAMPLE_CHOICES}
        onLoadSample={onLoadSample}
      />
    )
    act(() =>
      root.render(
        locale === undefined ? (
          panel
        ) : (
          <I18nProvider locale={locale} storage={null}>
            {panel}
          </I18nProvider>
        ),
      ),
    )
  }

  const button = (label: string) => [...container.querySelectorAll('button')].find((candidate) => candidate.textContent === label)!
  const textarea = () => container.querySelector('textarea')!
  const select = () => container.querySelector('select')!
  const description = () => container.querySelector('p.basis-full')?.textContent
  const choose = (id: string) =>
    act(() => {
      select().value = id
      select().dispatchEvent(new Event('change', { bubbles: true }))
    })
  const withClipboard = (readText: () => Promise<string>) =>
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText } })
  const click = (label: string) => act(async () => button(label).click())

  describe('auf Deutsch (ohne Sprachwahl)', () => {
    it('zeigt Überschrift, Format, Hinweise, Beschriftungen und Beispiele wie bisher', () => {
      show({ issues: [{ line: 3, message: 'Standort fehlt.' }] })

      expect(container.querySelector('h2')?.textContent).toBe('IST-Zustand laden (Schnelleingabe / CSV)')
      expect(container.querySelector('code')?.textContent).toBe(QUICK_INPUT_FORMAT)
      const text = container.textContent ?? ''
      expect(text).toContain('Eine Stelle je Zeile: ID; Name; Titel;')
      expect(text).toContain('Einrückung mit Leerzeichen bedeutet Unterstellung. Alternativ nennt die Spalte Manager-ID (auch „Vorgesetzter“ oder „Reports To“)')
      expect(text).toContain('Zeilen aus Excel lassen sich samt Kopfzeile einfügen – mit Strg+V oder über den Button „Aus Zwischenablage einfügen“.')
      expect(text).toContain('HR-Rücklauf: Die von HR in Excel bearbeitete Datei „CSV: Alle Daten für HR“')
      expect(textarea().getAttribute('aria-label')).toBe('Schnelleingabe der Stellen')
      expect(textarea().getAttribute('placeholder')).toBe('P001; Anna Beispiel; Bereichsleitung; FRA; 14; PWM\n  P002; Bernd Muster; Teamleitung; FRA; 12')
      expect(container.querySelector('ul[role="alert"]')?.textContent).toBe('Zeile 3: Standort fehlt.')
      expect([...container.querySelectorAll('button')].map((candidate) => candidate.textContent)).toEqual([
        'IST-Zustand laden (Schnelleingabe / CSV)',
        'Als IST-Zustand laden',
        'Als neuen SOLL-Stand laden (HR-Rücklauf)',
        'Aus Zwischenablage einfügen',
        'Leere Organisation beginnen',
        'CSV-/Textdatei einlesen',
        'Beispiel laden',
      ])
      expect(button('Als neuen SOLL-Stand laden (HR-Rücklauf)').title).toBe(
        'Für die von HR bearbeitete Datei „CSV: Alle Daten für HR“: Ersetzt das SOLL (und den Mitarbeiter-Pool), das IST bleibt unverändert.',
      )
      expect([...select().options].map((option) => option.textContent)).toEqual(SAMPLE_CHOICES.map((choice) => choice.label))
      expect(description()).toBe(SAMPLE_CHOICES[0].description)
      expect(countGermanFragments(container)).toBeGreaterThan(0)
    })

    it('zeigt ohne geladene Organisation weder den Hinweis noch die Schaltfläche zum HR-Rücklauf', () => {
      show({ withReturn: false })

      expect(container.textContent).not.toContain('HR-Rücklauf')
      expect(container.querySelectorAll('button')).toHaveLength(6)
    })

    it('zeigt zugeklappt nur die Überschrift', () => {
      show({ open: false })

      expect(container.querySelectorAll('button')).toHaveLength(1)
      expect(container.querySelector('textarea')).toBeNull()
      expect(container.querySelector('button')?.getAttribute('aria-expanded')).toBe('false')
    })
  })

  describe.each(['en', 'fr'] as const)('bei Oberfläche in %s', (locale) => {
    const text = MESSAGES[locale].quickInput
    const NBSP = '\u00A0'
    // Meldungen so, wie die Anwendung sie beim Laden mit dieser Sprache erzeugt
    const issues = parseQuickInput('P001; Alpha; Role A; ; 9', locale).issues

    it('hat keinen deutschen Text mehr: Überschrift, Hilfen, Beschriftungen, Beispiele und Meldungen', () => {
      show({ locale, text: 'P001; Alpha; Role A; FRA; 9', issues })

      expect(issues).toHaveLength(1)
      expectNoGerman(container, locale, FILE_VALUES)
      expect(container.textContent).not.toContain('Musterfall')
      expect(container.textContent).not.toContain('Beispiel-Organisation')
    })

    it('beschriftet alles in der Sprache und nennt die Namen der Spalten, die der Import kennt', () => {
      show({ locale, issues })

      expect(container.querySelector('h2')?.textContent).toBe(text.panel.title)
      expect(container.querySelector('code')?.textContent).toBe(text.format)
      expect(text.format).not.toBe(QUICK_INPUT_FORMAT)
      expect(textarea().getAttribute('aria-label')).toBe(text.panel.inputLabel)
      expect(textarea().getAttribute('placeholder')).toBe(`${text.panel.placeholderRoot}\n  ${text.panel.placeholderChild}`)
      expect([...container.querySelectorAll('button')].map((candidate) => candidate.textContent)).toEqual([
        text.panel.title,
        text.panel.load,
        text.panel.loadReturn,
        text.panel.paste,
        text.panel.startEmpty,
        text.panel.readFile,
        text.panel.loadExample,
      ])
      expect(button(text.panel.loadReturn).title).toBe(text.panel.loadReturnTitle)
      const help = container.textContent ?? ''
      expect(help).toContain(text.panel.formatIntro)
      expect(help).toContain(text.panel.help)
      expect(help).toContain(text.panel.returnTitle)
      // Der Hilfetext nennt englische und französische Spaltennamen, nicht nur die deutschen.
      for (const alias of ['Employee ID', 'Matricule', 'Job Title', 'Poste', 'Département', 'Échelon', 'Part-time', 'Temps partiel']) {
        expect(help, alias).toContain(alias)
      }
      expect(container.querySelector('ul[role="alert"]')?.textContent).toBe(`${text.panel.line(1)}${issues[0].message}`)
    })

    it('übersetzt die Beispiele, auch wenn die Vorlagen der Anwendung deutsch sind', () => {
      show({ locale })

      const labels = [...select().options].map((option) => option.textContent)
      expect(labels).toEqual(SAMPLE_CHOICES.map((choice) => text.samples[choice.id].label))
      for (const [index, choice] of SAMPLE_CHOICES.entries()) {
        expect(labels[index]).not.toBe(choice.label)
        choose(choice.id)
        expect(description()).toBe(text.samples[choice.id].description)
        expect(description()).not.toBe(choice.description)
      }
      expectNoGerman(container, locale, FILE_VALUES)
    })

    it('behält die Bedienung: aufklappen, laden, Beispiel wählen und laden, leer beginnen, Text eingeben', () => {
      show({ locale })

      act(() => button(text.panel.title).click())
      expect(onToggle).toHaveBeenCalledOnce()
      act(() => button(text.panel.load).click())
      expect(onLoad).toHaveBeenCalledOnce()
      act(() => button(text.panel.loadReturn).click())
      expect(onLoadReturn).toHaveBeenCalledOnce()
      act(() => button(text.panel.startEmpty).click())
      expect(onStartEmpty).toHaveBeenCalledOnce()

      act(() => button(text.panel.loadExample).click())
      expect(onLoadSample).toHaveBeenLastCalledWith('pwm')
      choose('partTimeBank')
      act(() => button(text.panel.loadExample).click())
      expect(onLoadSample).toHaveBeenLastCalledWith('partTimeBank')

      const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
      act(() => {
        setValue.call(textarea(), 'P001; Alpha')
        textarea().dispatchEvent(new Event('input', { bubbles: true }))
      })
      expect(onTextChange).toHaveBeenLastCalledWith('P001; Alpha')
    })

    it('lässt Hinweis und Schaltfläche zum HR-Rücklauf ohne geladene Organisation weg', () => {
      show({ locale, withReturn: false })

      expect(container.textContent).not.toContain(text.panel.returnTitle)
      expect([...container.querySelectorAll('button')].map((candidate) => candidate.textContent)).not.toContain(text.panel.loadReturn)
    })

    it('übernimmt die Zwischenablage, fragt vor dem Ersetzen und meldet die Zeilen in der Sprache', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
      withClipboard(() => Promise.resolve('A1; Alpha\nA2; Beta\n\nA3; Gamma'))
      show({ locale, text: 'P001; Alpha' })

      await click(text.panel.paste)

      expect(confirm).toHaveBeenCalledExactlyOnceWith(text.panel.confirmReplace)
      expect(onTextChange).toHaveBeenCalledExactlyOnceWith('A1; Alpha\nA2; Beta\n\nA3; Gamma')
      expect(container.querySelector('[role="status"]')?.textContent).toBe(text.panel.pasted(3))
      expectNoGerman(container, locale, FILE_VALUES)
    })

    it('bricht ab, wenn die vorhandene Eingabe nicht ersetzt werden soll', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(false)
      withClipboard(() => Promise.resolve('A1; Alpha'))
      show({ locale, text: 'P001; Alpha' })

      await click(text.panel.paste)

      expect(onTextChange).not.toHaveBeenCalled()
      expect(container.querySelector('[role="status"]')).toBeNull()
    })

    it('fragt bei leerem Eingabefeld nicht und nennt eine einzelne Zeile in der Einzahl', async () => {
      const confirm = vi.spyOn(window, 'confirm')
      withClipboard(() => Promise.resolve('A1; Alpha'))
      show({ locale, text: '  ' })

      await click(text.panel.paste)

      expect(confirm).not.toHaveBeenCalled()
      expect(container.querySelector('[role="status"]')?.textContent).toBe(text.panel.pasted(1))
      expect(text.panel.pasted(1)).toContain(locale === 'en' ? '1 line pasted' : `1 ligne collée`)
    })

    it('meldet eine leere Zwischenablage und eine gesperrte Zwischenablage in der Sprache', async () => {
      withClipboard(() => Promise.resolve(' \n '))
      show({ locale })
      await click(text.panel.paste)
      expect(container.querySelector('[role="status"]')?.textContent).toBe(text.panel.clipboardEmpty)

      withClipboard(() => Promise.reject(new Error('gesperrt')))
      await click(text.panel.paste)
      expect(container.querySelector('[role="status"]')?.textContent).toBe(text.panel.clipboardBlocked)
      expect(document.activeElement).toBe(textarea())
      expectNoGerman(container, locale, FILE_VALUES)
    })

    it('schreibt die Zeilennummer vor der Meldung mit der Zeichensetzung der Sprache', () => {
      show({ locale, issues: [{ line: 7, message: 'X' }, { line: 0, message: 'Y' }] })

      const items = [...container.querySelectorAll('li')].map((item) => item.textContent)
      expect(items).toEqual([`${text.panel.line(7)}X`, 'Y'])
      expect(text.panel.line(7)).toBe(locale === 'en' ? 'Line 7: ' : `Ligne 7${NBSP}: `)
    })
  })

  it('bleibt beim Wechsel der Sprache bedienbar: Die Auswahl des Beispiels bleibt erhalten', () => {
    let setLocale: (locale: Locale) => void = () => undefined
    function Capture() {
      setLocale = useI18n().setLocale
      return null
    }
    act(() =>
      root.render(
        <I18nProvider locale="en" storage={null}>
          <Capture />
          <QuickInputPanel
            open
            onToggle={onToggle}
            text=""
            onTextChange={onTextChange}
            issues={[]}
            onLoad={onLoad}
            onStartEmpty={onStartEmpty}
            samples={SAMPLE_CHOICES}
            onLoadSample={onLoadSample}
          />
        </I18nProvider>,
      ),
    )
    choose('hybridBank')
    expect(description()).toBe(MESSAGES.en.quickInput.samples.hybridBank.description)

    act(() => setLocale('fr'))
    expect(select().value).toBe('hybridBank')
    expect(description()).toBe(MESSAGES.fr.quickInput.samples.hybridBank.description)
    expect(container.querySelector('h2')?.textContent).toBe(MESSAGES.fr.quickInput.panel.title)

    act(() => setLocale('de'))
    expect(description()).toBe(SAMPLE_CHOICES[1].description)
  })
})
