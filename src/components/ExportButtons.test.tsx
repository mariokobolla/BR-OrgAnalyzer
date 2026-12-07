// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { ExportButtons } from './ExportButtons.tsx'

const POWERPOINT_LABELS = [
  'PowerPoint: IST & SOLL (.pptx)',
  'PowerPoint: Nur SOLL-Organigramm (.pptx)',
  'PowerPoint: Nur IST-Organigramm (.pptx)',
]
const DESIGN_LABEL = 'PowerPoint-Design aus Vorlage laden …'
const DESIGN_ACTIVE_LABEL = 'PowerPoint-Design: aktiv (ändern …)'

describe('ExportButtons: PowerPoint im Menü „Export / Weitergeben“', () => {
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
  })

  const onPowerPoint = vi.fn()
  const onPowerPointDesign = vi.fn()

  const show = (overrides: { disabled?: boolean; pptxBusy?: boolean; designActive?: boolean; locale?: Locale } = {}) => {
    const buttons: ReactNode = (
      <ExportButtons
        disabled={overrides.disabled ?? false}
        wordBusy={false}
        pptxBusy={overrides.pptxBusy ?? false}
        onOpenMarkdown={vi.fn()}
        onOpenXml={vi.fn()}
        onPreview={vi.fn()}
        onWord={vi.fn()}
        onPowerPoint={onPowerPoint}
        onPowerPointDesign={onPowerPointDesign}
        powerPointDesignActive={overrides.designActive ?? false}
        onOutlookDraft={vi.fn()}
        onCopyMail={vi.fn()}
        onMarkdown={vi.fn()}
        onXml={vi.fn()}
        xmlSavesFocus={false}
        canSaveFocus={false}
        onFocusXml={vi.fn()}
        onSplitXml={vi.fn()}
        onMergeXml={vi.fn()}
        onCarveOutXml={vi.fn()}
        onCsvData={vi.fn()}
        onCsvTom={vi.fn()}
        canExportTomCsv={false}
        onHelp={vi.fn()}
      />
    )
    act(() =>
      root.render(
        overrides.locale === undefined ? (
          buttons
        ) : (
          <I18nProvider locale={overrides.locale} storage={null}>
            {buttons}
          </I18nProvider>
        ),
      ),
    )
  }
  const trigger = (name = 'Export / Weitergeben') =>
    [...container.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="menu"]')].find((button) =>
      button.textContent?.includes(name),
    )!
  const openMenu = (name?: string) => act(() => trigger(name).click())
  const items = () => [...container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')]
  const item = (label: string) => items().find((button) => button.textContent === label)!

  beforeEach(() => {
    onPowerPoint.mockClear()
    onPowerPointDesign.mockClear()
  })

  it('bietet die drei Einträge und danach den Design-Eintrag zwischen den Mail-Einträgen und den CSV-Einträgen an', () => {
    show()
    openMenu()

    const labels = items().map((button) => button.textContent)
    expect(labels.slice(labels.indexOf('Als Mail kopieren (Strg+V)') + 1, labels.indexOf('CSV: Alle Daten für HR (.csv)'))).toEqual([
      ...POWERPOINT_LABELS,
      DESIGN_LABEL,
    ])
    for (const label of POWERPOINT_LABELS) expect(item(label).disabled).toBe(false)
  })

  it('öffnet mit dem Design-Eintrag den Dialog und schließt das Menü; der Eintrag erzeugt keine Datei', () => {
    show()
    openMenu()

    act(() => item(DESIGN_LABEL).click())

    expect(onPowerPointDesign).toHaveBeenCalledOnce()
    expect(onPowerPoint).not.toHaveBeenCalled()
    expect(items()).toHaveLength(0)
  })

  it('zeigt bei aktivem Design „aktiv“ im Eintrag und erklärt im Tooltip, dass die Exporte das Design verwenden', () => {
    show({ designActive: true })
    openMenu()

    expect(item(DESIGN_ACTIVE_LABEL)).toBeDefined()
    expect(item(DESIGN_ACTIVE_LABEL).title).toContain('verwenden das Design')
    expect(items().some((button) => button.textContent === DESIGN_LABEL)).toBe(false)
  })

  it('lässt den Design-Eintrag bedienbar, auch während eine Datei erzeugt wird', () => {
    show({ pptxBusy: true })
    openMenu()

    expect(item(DESIGN_LABEL).disabled).toBe(false)
  })

  it.each([
    [POWERPOINT_LABELS[0], 'both'],
    [POWERPOINT_LABELS[1], 'soll'],
    [POWERPOINT_LABELS[2], 'ist'],
  ] as const)('„%s“ erzeugt die Datei für den Bereich „%s“ und schließt das Menü', (label, scope) => {
    show()
    openMenu()

    act(() => item(label).click())

    expect(onPowerPoint).toHaveBeenCalledExactlyOnceWith(scope)
    expect(items()).toHaveLength(0)
  })

  it('sperrt die Einträge und zeigt das Wartesymbol, solange die Datei erzeugt wird', () => {
    show({ pptxBusy: true })
    expect(trigger().getAttribute('aria-busy')).toBe('true')
    openMenu()

    for (const label of POWERPOINT_LABELS) {
      expect(item(label).disabled).toBe(true)
      expect(item(label).querySelector('svg')?.getAttribute('class')).toContain('animate-spin')
    }
    // Die übrigen Einträge bleiben bedienbar.
    expect(item('Outlook-Entwurf (.eml)').disabled).toBe(false)
  })

  it('bleibt ohne geladene Organisation gesperrt', () => {
    show({ disabled: true })

    expect(trigger().disabled).toBe(true)
  })

  it('sagt im Deutschen nichts über die Sprache der Beschlussvorlagen, denn sie ist dieselbe', () => {
    show()
    openMenu()

    expect(item('Word-Beschlussvorlage (.docx)').title).toBe(MESSAGES.de.menu.export.word.title)
    expect(item('Als Mail kopieren (Strg+V)').title).toBe('')
    const print = [...container.querySelectorAll('button')].find((button) => button.textContent === 'Druckvorschau / PDF')
    expect(print?.title).toBe(MESSAGES.de.menu.print.title)
  })

  describe.each(['en', 'fr'] as const)('bei Oberfläche in %s', (locale) => {
    const text = MESSAGES[locale]
    const note = text.document.germanOnlyNote

    it('beschriftet Menüs und Einträge in der Sprache der Oberfläche', () => {
      show({ locale })
      expect(trigger(text.menu.file.label)).toBeDefined()
      openMenu(text.menu.export.label)

      const labels = items().map((button) => button.textContent)
      expect(labels).toContain(text.menu.export.word.label)
      expect(labels).toContain(text.menu.export.pptxBoth.label)
      expect(labels).toContain(text.menu.export.pptxSoll.label)
      expect(labels).toContain(text.menu.export.pptxIst.label)
      expect(labels).toContain(text.menu.export.design.label)
      expect(labels).toContain(text.menu.export.csvData.label)
      // Keine Beschriftung ist unübersetzt Deutsch geblieben.
      for (const german of ['Word-Beschlussvorlage (.docx)', 'Outlook-Entwurf (.eml)', 'PowerPoint: IST & SOLL (.pptx)', 'CSV: Alle Daten für HR (.csv)']) {
        expect(labels).not.toContain(german)
      }
    })

    it('weist an den Beschlussvorlagen für den Betriebsrat darauf hin, dass sie immer deutsch entstehen', () => {
      show({ locale })
      openMenu(text.menu.export.label)

      expect(item(text.menu.export.word.label).title).toBe(`${text.menu.export.word.title} ${note}`)
      expect(item(text.menu.export.outlook.label).title).toBe(note)
      expect(item(text.menu.export.copyMail.label).title).toBe(note)
      // Folien und CSV folgen der Sprache und tragen den Hinweis nicht.
      expect(item(text.menu.export.csvData.label).title).not.toContain(note)
      expect(item(text.menu.export.pptxBoth.label).title).not.toContain(note)

      const print = [...container.querySelectorAll('button')].find((button) => button.textContent === text.menu.print.label)
      expect(print?.title).toBe(`${text.menu.print.title} ${note}`)
    })

    it('weist an den PowerPoint-Einträgen auf die Wahl der Sprachen im folgenden Dialog hin', () => {
      show({ locale })
      openMenu(text.menu.export.label)

      for (const entry of [text.menu.export.pptxBoth, text.menu.export.pptxSoll, text.menu.export.pptxIst]) {
        expect(item(entry.label).title).toContain(text.menu.export.pptxLanguagesHint)
      }
    })

    it('meldet den Umfang unabhängig von der Sprache und schließt das Menü', () => {
      show({ locale })
      openMenu(text.menu.export.label)

      act(() => item(text.menu.export.pptxSoll.label).click())

      expect(onPowerPoint).toHaveBeenCalledExactlyOnceWith('soll')
      expect(items()).toHaveLength(0)
    })
  })
})
