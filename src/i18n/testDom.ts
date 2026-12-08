import { expect } from 'vitest'
import type { Locale } from './locale.ts'
import { DICTIONARIES, germanOnlyFragments, renderAll } from './testDictionaries.ts'

/**
 * Hilfen für die Komponententests (nicht Teil der Anwendung): Eine englische oder französische Darstellung darf keinen
 * deutschen Text des Wörterbuchs mehr enthalten. Eingaben der Nutzer und Beispieldaten bleiben deutsch; sie werden mit
 * `ignore` ausgenommen oder gar nicht erst im Test verwendet (neutrale Werte wie „Alpha“ nehmen).
 */

const ui = DICTIONARIES[0][2]
const cache = new Map<string, string[]>()

/** Deutsche Textbausteine (ab acht Zeichen), die in keinem Text der Sprache vorkommen. */
function fragmentsFor(locale: 'en' | 'fr'): string[] {
  let found = cache.get(locale)
  if (!found) {
    const translated = [...renderAll(ui, locale).values()].map(({ text }) => text).join('\n')
    found = germanOnlyFragments(ui, locale).filter((fragment) => !translated.includes(fragment))
    cache.set(locale, found)
  }
  return found
}

/** Sichtbarer Text eines Elements und seine Beschriftungen (title, aria-label, placeholder, alt). */
export function visibleTextOf(root: Element): string {
  const parts: string[] = [root.textContent ?? '']
  for (const element of root.querySelectorAll('[title],[aria-label],[placeholder],[alt]')) {
    for (const name of ['title', 'aria-label', 'placeholder', 'alt']) {
      const value = element.getAttribute(name)
      if (value) parts.push(value)
    }
  }
  return parts.join('\n')
}

/**
 * Prüft, dass in `root` kein deutscher Textbaustein des Wörterbuchs steht. `ignore` nennt Texte, die deutsch bleiben dürfen
 * (Namen, Bezeichnungen, Beispieldaten); sie werden vor der Prüfung entfernt.
 */
export function expectNoGerman(root: Element, locale: Exclude<Locale, 'de'>, ignore: readonly string[] = []): void {
  let text = visibleTextOf(root)
  for (const entry of ignore) text = text.split(entry).join(' ')
  const found = fragmentsFor(locale).filter((fragment) => text.includes(fragment))
  expect(found, `Deutscher Text in der Darstellung (${locale})`).toEqual([])
}

/** Das Gegenstück zur Probe: In der deutschen Darstellung stehen deutsche Textbausteine (der Prüfer ist also nicht blind). */
export function countGermanFragments(root: Element): number {
  const text = visibleTextOf(root)
  return fragmentsFor('en').filter((fragment) => text.includes(fragment)).length
}
