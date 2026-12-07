import { DEFAULT_LOCALE, isLocale, type Locale } from './locale.ts'

/**
 * Merkt die gewählte Sprache der Oberfläche im Browser dieses Rechners. Gespeichert wird nur das Kürzel („de“, „en“, „fr“),
 * nichts Personenbezogenes und keine Organisationsdaten. Der Speicher des Browsers kann fehlen oder gesperrt sein (privates
 * Fenster, Richtlinien, manche `file://`-Seiten): Dann gilt die Sprache bis zum Neuladen der Seite, nichts bricht.
 */

export const LOCALE_STORAGE_KEY = 'br-orgboard:locale'

/** Der Teil des Browser-Speichers, den dieses Modul braucht (zum Austauschen in Tests). */
export type LocaleStorage = Pick<Storage, 'getItem' | 'setItem'>

function browserStorage(): LocaleStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** Die gemerkte Sprache; `null`, wenn keine (oder eine unbekannte) gemerkt ist. */
export function loadStoredLocale(storage: LocaleStorage | null = browserStorage()): Locale | null {
  if (!storage) return null
  try {
    const value = storage.getItem(LOCALE_STORAGE_KEY)
    return isLocale(value) ? value : null
  } catch {
    return null
  }
}

/** Merkt die Sprache. Gibt `false` zurück, wenn der Browser es nicht speichern lässt. */
export function storeLocale(locale: Locale, storage: LocaleStorage | null = browserStorage()): boolean {
  if (!storage) return false
  try {
    storage.setItem(LOCALE_STORAGE_KEY, locale)
    return true
  } catch {
    return false
  }
}

/** Die Sprache beim Start: die gemerkte, sonst Deutsch. */
export function initialLocale(storage?: LocaleStorage | null): Locale {
  return (storage === undefined ? loadStoredLocale() : loadStoredLocale(storage)) ?? DEFAULT_LOCALE
}
