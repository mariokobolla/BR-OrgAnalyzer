// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import type { PowerPointScope } from '../utils/pptxFileName.ts'
import { PptxExportDialog } from './PptxExportDialog.tsx'

describe('PptxExportDialog', () => {
  let container: HTMLDivElement
  let root: Root
  const onConfirm = vi.fn()
  const onClose = vi.fn()
  const fileNameFor = (scope: PowerPointScope, locale: Locale) => `Datei_${scope}_${locale}.pptx`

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

  const show = (overrides: { locale?: Locale; initialScope?: PowerPointScope; designActive?: boolean } = {}) =>
    act(() =>
      root.render(
        <I18nProvider locale={overrides.locale ?? 'de'} storage={null}>
          <PptxExportDialog
            initialScope={overrides.initialScope ?? 'both'}
            designActive={overrides.designActive ?? false}
            fileNameFor={fileNameFor}
            onConfirm={onConfirm}
            onClose={onClose}
          />
        </I18nProvider>,
      ),
    )

  const label = (text: string) => [...container.querySelectorAll('label')].find((candidate) => candidate.textContent === text)
  const input = (text: string) => label(text)!.querySelector('input')!
  const button = (text: string) => [...container.querySelectorAll('button')].find((candidate) => candidate.textContent === text)
  const checkedLanguages = () => ['Deutsch', 'English', 'Français'].filter((name) => label(name)?.querySelector('input')?.checked)
  const fileLine = () => container.querySelector('p.font-mono')?.textContent

  it('öffnet als modaler Dialog mit dem gewählten Umfang und der Sprache der Oberfläche', () => {
    show({ initialScope: 'soll' })

    expect(container.querySelector('dialog')?.hasAttribute('open')).toBe(true)
    expect(container.querySelector('h2')?.textContent).toBe('PowerPoint-Export')
    expect(input('Nur SOLL-Organigramm').checked).toBe(true)
    expect(input('IST & SOLL (mit Management Summary)').checked).toBe(false)
    expect(checkedLanguages()).toEqual(['Deutsch'])
    expect(fileLine()).toBe('Dateinamen: Datei_soll_de.pptx')
    expect(button('Datei erzeugen')?.disabled).toBe(false)
    // Mit nur einer Sprache entsteht eine Datei: kein Hinweis auf mehrere Downloads, ohne Design kein Hinweis darauf.
    expect(container.textContent).not.toContain('nacheinander')
    expect(container.textContent).not.toContain('Design der gewählten Vorlage')
  })

  it('wählt bei französischer Oberfläche Französisch vor und schreibt den Dialog französisch', () => {
    show({ locale: 'fr' })

    expect(container.querySelector('h2')?.textContent).toBe(MESSAGES.fr.pptxExport.title)
    expect(checkedLanguages()).toEqual(['Français'])
    expect(fileLine()).toBe(MESSAGES.fr.pptxExport.fileNames('Datei_both_fr.pptx'))
    expect(button(MESSAGES.fr.pptxExport.create(1))).toBeDefined()
  })

  it('erzeugt je gewählter Sprache eine Datei, immer in der Reihenfolge Deutsch, Englisch, Französisch', () => {
    show()

    act(() => input('Français').click())
    act(() => input('English').click())

    expect(checkedLanguages()).toEqual(['Deutsch', 'English', 'Français'])
    expect(fileLine()).toBe('Dateinamen: Datei_both_de.pptx, Datei_both_en.pptx, Datei_both_fr.pptx')
    expect(container.textContent).toContain('lädt 3 Dateien nacheinander herunter')

    act(() => input('Deutsch').click())
    act(() => button('2 Dateien erzeugen')!.click())

    expect(onConfirm).toHaveBeenCalledExactlyOnceWith('both', ['en', 'fr'])
  })

  it('übernimmt den gewählten Umfang und zeigt die Dateinamen dazu', () => {
    show({ initialScope: 'both' })

    act(() => input('Nur IST-Organigramm').click())
    expect(fileLine()).toBe('Dateinamen: Datei_ist_de.pptx')

    act(() => button('Datei erzeugen')!.click())
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith('ist', ['de'])
  })

  it('verlangt mindestens eine Sprache: Hinweis statt Dateinamen, „Erzeugen“ gesperrt', () => {
    show()

    act(() => input('Deutsch').click())

    expect(container.querySelector('[role="alert"]')?.textContent).toBe('Bitte mindestens eine Sprache wählen.')
    expect(fileLine()).toBeUndefined()
    const create = button('Datei erzeugen')!
    expect(create.disabled).toBe(true)
    act(() => create.click())
    expect(onConfirm).not.toHaveBeenCalled()

    act(() => input('English').click())
    expect(container.querySelector('[role="alert"]')).toBeNull()
    expect(button('Datei erzeugen')?.disabled).toBe(false)
  })

  it('weist auf das Design der Vorlage hin, wenn es aktiv ist', () => {
    show({ designActive: true })

    expect(container.textContent).toContain(MESSAGES.de.pptxExport.designActive)
  })

  it('schließt mit „Abbrechen“ ohne etwas zu erzeugen', () => {
    show()

    act(() => button('Abbrechen')!.click())

    expect(onClose).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
    expect(container.querySelector('dialog')?.hasAttribute('open')).toBe(false)
  })
})
