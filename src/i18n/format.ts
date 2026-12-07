import { roundFte } from '../utils/fte.ts'
import { LOCALE_TAGS, type Locale } from './locale.ts'

/**
 * Zahlen und Datumsangaben in der Schreibweise der Sprache (`Intl`): Deutsch „6,0“ und „07.12.2026“, Englisch „6.0“ und
 * „07/12/2026“, Französisch „6,0“ und „07/12/2026“. Die deutsche Schreibweise entspricht `formatFte`, `formatPercent` und
 * `formatDate` der Beschlussvorlage Zeichen für Zeichen; die Tests prüfen das.
 */

const numberFormats = new Map<Locale, Intl.NumberFormat>()

function numberFormat(locale: Locale): Intl.NumberFormat {
  let format = numberFormats.get(locale)
  if (!format) {
    // Ohne Tausendertrennzeichen und mit mindestens einer Nachkommastelle, wie `formatFte`.
    format = new Intl.NumberFormat(LOCALE_TAGS[locale], { minimumFractionDigits: 1, maximumFractionDigits: 2, useGrouping: false })
    numberFormats.set(locale, format)
  }
  return format
}

/** Stellenanteil mit mindestens einer Nachkommastelle: 6 → „6,0“ bzw. „6.0“, 2.25 → „2,25“ bzw. „2.25“. */
export function formatFteFor(value: number, locale: Locale = 'de'): string {
  const rounded = roundFte(value)
  return numberFormat(locale).format(Object.is(rounded, -0) ? 0 : rounded)
}

/**
 * Arbeitszeitanteil als Prozent: 0.6 → „60 %“ (Deutsch, Französisch) bzw. „60%“ (Englisch). Das Leerzeichen ist ein normales;
 * wer eine Trennung vom Prozentzeichen am Zeilenende vermeiden will, ersetzt es durch ein geschütztes.
 */
export function formatPercentFor(value: number, locale: Locale = 'de'): string {
  const percent = Math.round(value * 100)
  return locale === 'en' ? `${percent}%` : `${percent} %`
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

const dateFormats = new Map<Locale, Intl.DateTimeFormat>()

function dateFormat(locale: Locale): Intl.DateTimeFormat {
  let format = dateFormats.get(locale)
  if (!format) {
    format = new Intl.DateTimeFormat(LOCALE_TAGS[locale], { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
    dateFormats.set(locale, format)
  }
  return format
}

/**
 * ISO-Datum (JJJJ-MM-TT) in der Schreibweise der Sprache: „07.12.2026“ bzw. „07/12/2026“. Andere Eingaben bleiben unverändert;
 * ein Datum, das es nicht gibt, wird nur umgestellt (wie in der Beschlussvorlage), nicht umgerechnet.
 */
export function formatDateFor(isoDate: string, locale: Locale = 'de'): string {
  const match = ISO_DATE.exec(isoDate)
  if (!match) return isoDate
  const [, year, month, day] = match
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  const exists = date.getUTCFullYear() === Number(year) && date.getUTCMonth() + 1 === Number(month) && date.getUTCDate() === Number(day)
  if (!exists) return locale === 'de' ? `${day}.${month}.${year}` : `${day}/${month}/${year}`
  return dateFormat(locale).format(date)
}
