/**
 * Sprachen der Oberfläche und der PowerPoint-Folien. Deutsch ist die Standardsprache und die Sprache aller
 * Beschlussvorlagen für den Betriebsrat (Druckvorschau / PDF, Word, Markdown, Outlook): Sie erscheinen unabhängig von der
 * gewählten Sprache immer auf Deutsch.
 */

export const LOCALES = ['de', 'en', 'fr'] as const

export type Locale = (typeof LOCALES)[number]

export const DEFAULT_LOCALE: Locale = 'de'

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
}

/** Sprachkennungen nach BCP 47: Sprache des Textes in PowerPoint (Rechtschreibprüfung) und für `Intl`. */
export const LOCALE_TAGS: Readonly<Record<Locale, string>> = { de: 'de-DE', en: 'en-GB', fr: 'fr-FR' }

/** Kürzel im Sprachumschalter und im Dateinamen („BR-OrgChart_…_DE.pptx“). */
export const LOCALE_CODES: Readonly<Record<Locale, string>> = { de: 'DE', en: 'EN', fr: 'FR' }

/** Namen der Sprachen in der jeweiligen Sprache selbst; in jeder Oberflächensprache gleich. */
export const LOCALE_NAMES: Readonly<Record<Locale, string>> = { de: 'Deutsch', en: 'English', fr: 'Français' }
