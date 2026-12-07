import { createContext, useContext } from 'react'
import { DEFAULT_LOCALE, type Locale } from './locale.ts'
import { MESSAGES, type Messages } from './messages.ts'

export interface I18nValue {
  /** Sprache der Oberfläche */
  locale: Locale
  /** Wechselt die Sprache und merkt sie im Browser */
  setLocale: (locale: Locale) => void
  /** Texte der Oberfläche in der gewählten Sprache */
  t: Messages
}

/** Ohne Provider (etwa in Tests einzelner Komponenten) gilt Deutsch. */
const DEFAULT_VALUE: I18nValue = { locale: DEFAULT_LOCALE, setLocale: () => undefined, t: MESSAGES[DEFAULT_LOCALE] }

export const I18nContext = createContext<I18nValue>(DEFAULT_VALUE)

/** Sprache und Texte der Oberfläche für Komponenten; ohne `I18nProvider` Deutsch. */
export function useI18n(): I18nValue {
  return useContext(I18nContext)
}
