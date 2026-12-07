// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { ViewTabs, type ViewTab } from './ViewTabs.tsx'

describe('ViewTabs', () => {
  let container: HTMLDivElement
  let root: Root
  const onChange = vi.fn()

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    onChange.mockClear()
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  const show = (locale: Locale, active: ViewTab = 'org', capabilityCount = 0) =>
    act(() =>
      root.render(
        <I18nProvider locale={locale} storage={null}>
          <ViewTabs active={active} onChange={onChange} capabilityCount={capabilityCount}>
            <p>Inhalt</p>
          </ViewTabs>
        </I18nProvider>,
      ),
    )
  const tabs = () => [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')]

  it.each(['de', 'en', 'fr'] as const)('beschriftet die Reiter und die Gruppe in der Sprache der Oberfläche (%s)', (locale) => {
    show(locale)

    expect(container.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe(MESSAGES[locale].tabs.groupLabel)
    expect(tabs().map((tab) => tab.textContent)).toEqual([MESSAGES[locale].tabs.org, MESSAGES[locale].tabs.tom])
  })

  it('nennt am TOM-Reiter die Anzahl der Funktionsblöcke, für Screenreader mit dem Wort der Sprache', () => {
    show('fr', 'org', 3)

    const badge = tabs()[1].querySelector('span.rounded-full')
    expect(badge?.textContent).toBe(`3${MESSAGES.fr.tabs.capabilitiesSuffix}`)
    expect(badge?.querySelector('.sr-only')?.textContent).toBe(MESSAGES.fr.tabs.capabilitiesSuffix)
    expect(tabs()[0].querySelector('span.rounded-full')).toBeNull()
  })

  it('wechselt wie bisher mit den Pfeiltasten, Pos1 und Ende den Reiter', () => {
    show('en')
    const list = container.querySelector('[role="tablist"]')!
    const press = (key: string) => act(() => void list.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))

    press('ArrowRight')
    press('End')
    press('Home')

    expect(onChange.mock.calls).toEqual([['tom'], ['tom'], ['org']])
  })
})
