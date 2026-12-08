// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { META } from '../utils/testScenario.ts'
import { DocumentViewerModal } from './DocumentViewerModal.tsx'

const MARKDOWN = '# Beschlussvorlage\n\nDer Betriebsrat beschließt die Versetzung nach § 99 BetrVG.\n'

describe('DocumentViewerModal: Sprache der Beschlussvorlage', () => {
  let container: HTMLDivElement
  let root: Root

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
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  const show = (locale: Locale) =>
    act(() =>
      root.render(
        <I18nProvider locale={locale} storage={null}>
          <DocumentViewerModal meta={META} markdown={MARKDOWN} onClose={() => undefined} />
        </I18nProvider>,
      ),
    )
  const banner = (locale: Locale) => [...container.querySelectorAll('p')].find((paragraph) => paragraph.textContent === MESSAGES[locale].document.germanOnlyBanner)

  it('zeigt auf Deutsch keinen Hinweis', () => {
    show('de')

    expect(banner('de')).toBeUndefined()
    expect(container.querySelector('p.bg-amber-50')).toBeNull()
  })

  it.each(['en', 'fr'] as const)('weist bei Oberfläche in %s darauf hin, dass die Beschlussvorlage deutsch bleibt', (locale) => {
    show(locale)

    expect(banner(locale)).toBeDefined()
  })

  it.each(['de', 'en', 'fr'] as const)('zeigt die Vorlage bei Oberfläche in %s unverändert deutsch und mit Sprachkennung „de“', (locale) => {
    show(locale)

    const article = container.querySelector('article')
    expect(article?.lang).toBe('de')
    expect(article?.textContent).toContain('Der Betriebsrat beschließt die Versetzung nach § 99 BetrVG.')
    // Auch der Druckbereich unter <body> trägt die Sprache der Vorlage.
    expect(document.body.querySelector('.br-print-root')?.getAttribute('lang')).toBe('de')
  })

  describe('Oberfläche der Druckvorschau', () => {
    afterEach(() => {
      vi.unstubAllGlobals()
      Reflect.deleteProperty(navigator, 'clipboard')
    })

    const heading = () => container.querySelector('h2')?.textContent
    const buttons = () => [...container.querySelectorAll('dialog button')].map((button) => button.textContent)
    const status = () => container.querySelector('[role="status"]')?.textContent
    const copy = (locale: Locale) =>
      act(async () => {
        const label = MESSAGES[locale].app.viewer.copy
        ;[...container.querySelectorAll('button')].find((button) => button.textContent === label)?.click()
      })
    /** Die Zwischenablage des Browsers: Sie nimmt die Vorlage an oder lehnt den Zugriff ab. */
    const withClipboard = (write: () => Promise<void>) => {
      vi.stubGlobal('ClipboardItem', class {})
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { write } })
    }

    it('zeigt auf Deutsch Überschrift und Schaltflächen wie bisher', () => {
      show('de')

      expect(heading()).toBe('Druckvorschau')
      expect(buttons()).toEqual(['Drucken / Als PDF speichern', 'In Zwischenablage kopieren', 'Schließen'])
      expect(countGermanFragments(container)).toBeGreaterThan(0)
    })

    it.each(['en', 'fr'] as const)('übersetzt bei Oberfläche in %s alles außer der Vorlage selbst', (locale) => {
      show(locale)

      const text = MESSAGES[locale]
      expect(heading()).toBe(text.app.viewer.title)
      expect(buttons()).toEqual([text.app.viewer.print, text.app.viewer.copy, text.common.close])
      expect(heading()).not.toBe('Druckvorschau')
      // Die Vorlage im Dialog ist der deutsche Text der Beschlussvorlage und bleibt außen vor.
      const article = container.querySelector('article')
      expectNoGerman(container.querySelector('dialog')!, locale, [article?.textContent ?? ''])
      expect(article?.textContent).toContain('Der Betriebsrat beschließt die Versetzung nach § 99 BetrVG.')
    })

    it.each(['de', 'en', 'fr'] as const)('meldet das erfolgreiche Kopieren bei Oberfläche in %s in der Sprache', async (locale) => {
      withClipboard(() => Promise.resolve())
      show(locale)

      await copy(locale)

      expect(status()).toBe(MESSAGES[locale].app.clipboard.copied)
      expect(container.querySelector('[role="status"]')?.className).toContain('text-emerald-700')
    })

    it.each(['de', 'en', 'fr'] as const)('meldet bei Oberfläche in %s, wenn der Browser keinen formatierten Text kopieren kann', async (locale) => {
      // jsdom kennt weder `ClipboardItem` noch `navigator.clipboard`
      show(locale)

      await copy(locale)

      expect(status()).toBe(MESSAGES[locale].app.clipboard.unsupported)
      expect(container.querySelector('[role="status"]')?.className).toContain('text-red-700')
      if (locale !== 'de') expectNoGerman(container.querySelector('[role="status"]')!, locale)
    })

    it.each(['de', 'en', 'fr'] as const)('meldet bei Oberfläche in %s, wenn der Browser den Zugriff verweigert', async (locale) => {
      withClipboard(() => Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError')))
      show(locale)

      await copy(locale)

      expect(status()).toBe(MESSAGES[locale].app.clipboard.denied)
    })
  })
})
