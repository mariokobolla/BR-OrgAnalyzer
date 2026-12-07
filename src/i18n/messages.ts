import type { Locale } from './locale.ts'
import { de, type Messages } from './de.ts'
import { en } from './en.ts'
import { fr } from './fr.ts'

export type { Messages }

/** Wörterbücher der Oberfläche aller Sprachen. */
export const MESSAGES: Readonly<Record<Locale, Messages>> = { de, en, fr }

export function messagesFor(locale: Locale): Messages {
  return MESSAGES[locale]
}
