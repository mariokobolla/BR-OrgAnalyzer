// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

  const show = (overrides: { disabled?: boolean; pptxBusy?: boolean; designActive?: boolean } = {}) =>
    act(() =>
      root.render(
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
        />,
      ),
    )
  const trigger = () =>
    [...container.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="menu"]')].find((button) =>
      button.textContent?.includes('Export / Weitergeben'),
    )!
  const openMenu = () => act(() => trigger().click())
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
})
