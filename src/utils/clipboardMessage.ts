import { TEXTS } from '../i18n/areas/app.ts'
import type { Locale } from '../i18n/locale.ts'

/**
 * Meldung zu einem Fehler beim Kopieren der Beschlussvorlage in die Zwischenablage (`copyFormattedEmailToClipboard`), in der
 * Sprache der Oberfläche. Die beiden Fehler dieser Funktion sind deutsch: Das Deutsche zeigt jede Meldung unverändert wie
 * bisher, Englisch und Französisch ersetzen diese beiden durch ihre Übersetzung und stellen jeder anderen Meldung (etwa der
 * des Browsers) einen Satz voran.
 */
export function clipboardMessage(error: unknown, locale: Locale = 'de'): string {
  const texts = TEXTS[locale]
  if (!(error instanceof Error)) return texts.clipboard.failed
  if (locale === 'de') return error.message
  if (error.message === TEXTS.de.clipboard.unsupported) return texts.clipboard.unsupported
  if (error.message === TEXTS.de.clipboard.denied) return texts.clipboard.denied
  return texts.errors.withOriginal(texts.clipboard.failed, error.message)
}
