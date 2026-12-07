// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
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
})
