// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useI18n } from '../i18n/context.ts'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { MESSAGES } from '../i18n/messages.ts'
import { LOCALE_STORAGE_KEY, type LocaleStorage } from '../i18n/storage.ts'
import { LanguageSwitch } from './LanguageSwitch.tsx'

/** Zeigt einen Text der Oberfläche: So sieht der Test, dass andere Komponenten mit der Sprache mitwechseln. */
function Probe() {
  const { t } = useI18n()
  return <p data-testid="probe">{t.tabs.org}</p>
}

describe('LanguageSwitch', () => {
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
    document.documentElement.lang = ''
  })

  const memory = (initial?: string) => {
    const values = new Map<string, string>(initial === undefined ? [] : [[LOCALE_STORAGE_KEY, initial]])
    const storage: LocaleStorage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => void values.set(key, value) }
    return { storage, values }
  }

  const show = (storage: LocaleStorage | null) =>
    act(() =>
      root.render(
        <I18nProvider storage={storage}>
          <LanguageSwitch />
          <Probe />
        </I18nProvider>,
      ),
    )
  const buttons = () => [...container.querySelectorAll<HTMLButtonElement>('button')]
  const pressed = () => buttons().filter((button) => button.getAttribute('aria-pressed') === 'true').map((button) => button.textContent)
  const probe = () => container.querySelector('[data-testid="probe"]')?.textContent

  it('zeigt „DE“, „EN“ und „FR“ als Gruppe; Deutsch ist ohne gemerkte Sprache gewählt', () => {
    show(memory().storage)

    const group = container.querySelector('[role="group"]')
    expect(group?.getAttribute('aria-label')).toBe(MESSAGES.de.language.groupLabel)
    expect(buttons().map((button) => button.textContent)).toEqual(['DE', 'EN', 'FR'])
    expect(pressed()).toEqual(['DE'])
    expect(document.documentElement.lang).toBe('de')
    expect(probe()).toBe('Organigramm (IST / SOLL)')
  })

  it('nennt jede Sprache in ihrer eigenen Sprache (für Screenreader), mit passendem lang-Attribut', () => {
    show(memory().storage)

    expect(buttons().map((button) => [button.getAttribute('aria-label'), button.lang])).toEqual([
      ['Deutsch', 'de'],
      ['English', 'en'],
      ['Français', 'fr'],
    ])
  })

  it('wechselt die Sprache der Oberfläche, der Seite und des Titels und merkt sie im Browser', () => {
    const { storage, values } = memory()
    show(storage)

    act(() => buttons()[2].click())

    expect(pressed()).toEqual(['FR'])
    expect(probe()).toBe(MESSAGES.fr.tabs.org)
    expect(document.documentElement.lang).toBe('fr')
    expect(document.title).toBe(MESSAGES.fr.app.pageTitle)
    expect(container.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe(MESSAGES.fr.language.groupLabel)
    expect(values.get(LOCALE_STORAGE_KEY)).toBe('fr')

    act(() => buttons()[0].click())
    expect(pressed()).toEqual(['DE'])
    expect(probe()).toBe('Organigramm (IST / SOLL)')
    expect(values.get(LOCALE_STORAGE_KEY)).toBe('de')
  })

  it('startet mit der gemerkten Sprache', () => {
    show(memory('en').storage)

    expect(pressed()).toEqual(['EN'])
    expect(document.documentElement.lang).toBe('en')
    expect(probe()).toBe(MESSAGES.en.tabs.org)
  })

  it('wechselt auch dann, wenn der Browser nichts speichern lässt', () => {
    const locked: LocaleStorage = {
      getItem: () => {
        throw new Error('gesperrt')
      },
      setItem: () => {
        throw new Error('gesperrt')
      },
    }
    show(locked)
    expect(pressed()).toEqual(['DE'])

    act(() => buttons()[1].click())

    expect(pressed()).toEqual(['EN'])
    expect(probe()).toBe(MESSAGES.en.tabs.org)
  })
})
