import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { I18nContext, type I18nValue } from './context.ts'
import type { Locale } from './locale.ts'
import { MESSAGES } from './messages.ts'
import { initialLocale, storeLocale, type LocaleStorage } from './storage.ts'

interface I18nProviderProps {
  children: ReactNode
  /** Startsprache; ohne Angabe die im Browser gemerkte, sonst Deutsch */
  locale?: Locale
  /** Speicher für die Sprachwahl; `null` = nicht merken, ohne Angabe der lokale Speicher des Browsers */
  storage?: LocaleStorage | null
}

/**
 * Stellt die Sprache der Oberfläche bereit und hält Seitensprache (`<html lang>`) und Seitentitel aktuell. Die Beschlussvorlagen
 * hängen nicht an dieser Sprache: Sie entstehen immer auf Deutsch.
 */
export function I18nProvider({ children, locale: startLocale, storage }: I18nProviderProps) {
  const [locale, setLocaleState] = useState<Locale>(() => startLocale ?? initialLocale(storage))
  const t = MESSAGES[locale]

  const setLocale = useCallback(
    (next: Locale) => {
      setLocaleState(next)
      storeLocale(next, storage)
    },
    [storage],
  )

  useEffect(() => {
    document.documentElement.lang = locale
    document.title = t.app.pageTitle
  }, [locale, t])

  const value = useMemo<I18nValue>(() => ({ locale, setLocale, t }), [locale, setLocale, t])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}
