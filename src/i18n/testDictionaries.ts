import type { Locale } from './locale.ts'
import { messagesFor } from './messages.ts'
import { slideTextsFor } from './pptx/index.ts'

/**
 * Hilfen der Tests, die die Wörterbücher prüfen (nicht Teil der Anwendung): alle Einträge eines Wörterbuchs auflisten, Funktionen
 * mit erkennbaren Platzhaltern aufrufen und die deutschen Textbausteine finden, die in einer Übersetzung nicht vorkommen dürfen.
 */

export type Template = (...args: unknown[]) => string
export type Leaf = string | RegExp | Template
export type Dictionary = (locale: Locale) => unknown

/** Die beiden Wörterbücher: das der Oberfläche und das der Folientexte. */
export const DICTIONARIES: readonly (readonly [name: string, group: 'ui' | 'pptx', dictionary: Dictionary])[] = [
  ['der Oberfläche', 'ui', (locale) => messagesFor(locale)],
  ['der Folientexte', 'pptx', (locale) => slideTextsFor(locale)],
]

/** Alle Einträge eines Wörterbuchs mit ihrem Pfad („menu.file.label“). */
export function leavesOf(dictionary: unknown): Map<string, Leaf> {
  const leaves = new Map<string, Leaf>()
  const visit = (value: unknown, path: string) => {
    if (typeof value === 'string' || typeof value === 'function' || value instanceof RegExp) leaves.set(path, value as Leaf)
    else if (value !== null && typeof value === 'object') for (const [key, child] of Object.entries(value)) visit(child, path === '' ? key : `${path}.${key}`)
    else throw new Error(`Unerwarteter Wert bei ${path}`)
  }
  visit(dictionary, '')
  return leaves
}

/** Aufrufe mit erkennbaren Platzhaltern: Jeder muss im Ergebnis stehen, sonst fehlt in der Übersetzung eine Angabe. */
const SAMPLES: Readonly<Record<string, { args: unknown[]; placeholders: string[] }>> = {
  'pptxExport.success': { args: [['S1.pptx', 'S2.pptx'], true], placeholders: ['S1.pptx', 'S2.pptx'] },
}

export interface Rendered {
  text: string
  placeholders: string[]
}

/** Jeder Eintrag als Text; Funktionen sind mit Platzhaltern aufgerufen (Stelligkeit wie im Deutschen). Muster entfallen. */
export function renderAll(dictionary: Dictionary, locale: Locale): Map<string, Rendered> {
  const german = leavesOf(dictionary('de'))
  const rendered = new Map<string, Rendered>()
  for (const [path, leaf] of leavesOf(dictionary(locale))) {
    if (leaf instanceof RegExp) continue
    if (typeof leaf === 'string') {
      rendered.set(path, { text: leaf, placeholders: [] })
      continue
    }
    const sample = SAMPLES[path]
    const arity = (german.get(path) as Template).length
    const placeholders = sample?.placeholders ?? Array.from({ length: arity }, (_, index) => `S${index + 1}`)
    rendered.set(path, { text: leaf(...(sample?.args ?? placeholders)), placeholders })
  }
  return rendered
}

/**
 * Feste deutsche Textbausteine, die in der Übersetzung nicht vorkommen: Bei Funktionen die Stücke zwischen den Platzhaltern.
 * Erst ab acht Zeichen, damit kurze Wörter nicht mit Namen und Eingaben der Nutzer verwechselt werden.
 */
export function germanOnlyFragments(dictionary: Dictionary, locale: Locale, minimumLength = 8): string[] {
  const translated = renderAll(dictionary, locale)
  const fragments = new Set<string>()
  for (const [path, { text }] of renderAll(dictionary, 'de')) {
    const other = translated.get(path)?.text ?? ''
    for (const piece of text.split(/S\d+(?:\.pptx)?/)) {
      const fragment = piece.trim()
      if (fragment.length >= minimumLength && !other.includes(fragment)) fragments.add(fragment)
    }
  }
  return [...fragments]
}
