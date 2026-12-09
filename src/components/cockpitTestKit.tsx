import { act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'

/**
 * Hilfen der Komponententests des Restrukturierungs-Cockpits (kein Teil der Anwendung): Einhängen in jsdom mit und ohne
 * Sprachwahl, Eingaben wie ein Mensch und das Aufklappen der Abschnitte. Ohne Sprache gilt wie ohne Provider Deutsch.
 */

/** Richtet je Test einen Container ein (im `describe` aufrufen) und liefert `show` sowie den Container. */
export function setupDom() {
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

  return {
    get container() {
      return container
    },
    /** Zeigt die Oberfläche; mit `locale` in einem `I18nProvider`, ohne Angabe wie ohne Provider (Deutsch) */
    show(ui: ReactElement, locale?: Locale) {
      act(() =>
        root.render(
          locale === undefined ? (
            ui
          ) : (
            <I18nProvider locale={locale} storage={null}>
              {ui}
            </I18nProvider>
          ),
        ),
      )
    },
  }
}

export const click = (element: Element | null | undefined) => {
  if (!element) throw new Error('Kein Element zum Klicken')
  act(() => (element as HTMLElement).click())
}

/** Gibt einen Wert so ein wie ein Mensch: React liest ihn über das native Setzen und das Ereignis (`input` bzw. `change`). */
export function enter(element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) {
  const prototype =
    element instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : element instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype
  act(() => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  })
}

/** Verlässt ein Feld (React meldet „onBlur“ über `focusout`). */
export const leave = (element: Element) => act(() => void element.dispatchEvent(new FocusEvent('focusout', { bubbles: true })))

export const press = (element: Element, key: string) =>
  act(() => void element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))

/** Klappt alle (oder die benannten) Abschnitte auf, wie ein Klick auf die Titelzeile: `open` setzen und `toggle` melden. */
export function openSections(container: Element, ids?: readonly string[]) {
  act(() => {
    for (const details of container.querySelectorAll('details')) {
      if (details.open || (ids !== undefined && !ids.some((id) => details.id.endsWith(`-${id}`)))) continue
      details.open = true
      details.dispatchEvent(new Event('toggle'))
    }
  })
}

/** Klappt einen Abschnitt auf oder zu, wie ein Klick auf seine Titelzeile. */
export function setSection(details: HTMLDetailsElement, open: boolean) {
  act(() => {
    details.open = open
    details.dispatchEvent(new Event('toggle'))
  })
}

/** Sichtbarer Text eines Elements in einer Zeile (Leerraum zusammengefasst, geschützte Leerzeichen bleiben erhalten). */
export const textOf = (element: Element | null | undefined) => (element?.textContent ?? '').replace(/[ \t\n\r\f]+/g, ' ').trim()

/** Schaltfläche (oder Optionsfeld, Eingabe) nach sichtbarem Text oder `aria-label`. */
export function button(container: ParentNode, label: string): HTMLButtonElement {
  const found = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (element) => textOf(element) === label || element.getAttribute('aria-label') === label,
  )
  if (!found) throw new Error(`Keine Schaltfläche „${label}“`)
  return found
}

/** Eingabefeld zu einer Beschriftung (`<label for>`). */
export function field<T extends HTMLElement>(container: ParentNode, label: string): T {
  const found = [...container.querySelectorAll<HTMLLabelElement>('label')].find((element) => textOf(element.firstElementChild ?? element).startsWith(label) || textOf(element).startsWith(label))
  if (!found) throw new Error(`Kein Feld „${label}“`)
  const target = found.htmlFor === '' ? found.querySelector<T>('input,select,textarea') : (document.getElementById(found.htmlFor) as T | null)
  if (!target) throw new Error(`Kein Feld zu „${label}“`)
  return target
}
