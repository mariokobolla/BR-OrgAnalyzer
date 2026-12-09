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
    expect(tabs().map((tab) => tab.textContent)).toEqual([MESSAGES[locale].tabs.org, MESSAGES[locale].tabs.tom, MESSAGES[locale].tabs.cockpit])
  })

  it('kennzeichnet den aktiven Reiter und verweist auf seinen Inhalt, auch beim Restrukturierungs-Cockpit', () => {
    show('de', 'cockpit')

    expect(tabs().map((tab) => tab.id)).toEqual(['view-tab-org', 'view-tab-tom', 'view-tab-cockpit'])
    expect(tabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['false', 'false', 'true'])
    expect(tabs().map((tab) => tab.tabIndex)).toEqual([-1, -1, 0])
    expect(tabs()[2].getAttribute('aria-controls')).toBe('view-panel-cockpit')
    expect(container.querySelector('[role="tabpanel"]')?.getAttribute('aria-labelledby')).toBe('view-tab-cockpit')
    expect(tabs()[0].getAttribute('aria-controls')).toBeNull()
  })

  it('nennt am TOM-Reiter die Anzahl der Funktionsblöcke, für Screenreader mit dem Wort der Sprache', () => {
    show('fr', 'org', 3)

    const badge = tabs()[1].querySelector('span.rounded-full')
    expect(badge?.textContent).toBe(`3${MESSAGES.fr.tabs.capabilitiesSuffix}`)
    expect(badge?.querySelector('.sr-only')?.textContent).toBe(MESSAGES.fr.tabs.capabilitiesSuffix)
    expect(tabs()[0].querySelector('span.rounded-full')).toBeNull()
    expect(tabs()[2].querySelector('span.rounded-full')).toBeNull()
  })

  it('wechselt mit den Pfeiltasten, Pos1 und Ende den Reiter: Ende führt zum letzten (Cockpit), die Pfeile laufen im Kreis', () => {
    show('en')
    const list = container.querySelector('[role="tablist"]')!
    const press = (key: string) => act(() => void list.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))

    press('ArrowRight')
    press('End')
    press('Home')
    press('ArrowLeft')

    expect(onChange.mock.calls).toEqual([['tom'], ['cockpit'], ['org'], ['cockpit']])

    onChange.mockClear()
    show('en', 'cockpit')
    press('ArrowRight')
    press('ArrowLeft')
    press('Home')

    expect(onChange.mock.calls).toEqual([['org'], ['tom'], ['org']])
  })

  it('legt den Fokus auf den neuen Reiter und lässt andere Tasten in Ruhe', () => {
    show('en')
    const list = container.querySelector('[role="tablist"]')!
    const press = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      act(() => void list.dispatchEvent(event))
      return event.defaultPrevented
    }

    expect(press('End')).toBe(true)
    expect(document.activeElement).toBe(tabs()[2])
    expect(press('a')).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})
