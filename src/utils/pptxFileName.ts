import type { MeetingMeta } from '../types.ts'
import { LOCALE_CODES, type Locale } from '../i18n/locale.ts'
import { ISO_DATE, fileNameSlug, todayIso } from './meetingDocument.ts'

/**
 * Dateiname der PowerPoint-Datei. Er steht in einem eigenen kleinen Modul, damit die Oberfläche die Namen schon im
 * Exportdialog zeigen kann, ohne die große PowerPoint-Bibliothek (`pptxExport.ts`) vorab zu laden.
 */

/** Welche Organigramme die Datei enthält; „both“ beginnt mit der Management Summary. */
export type PowerPointScope = 'both' | 'soll' | 'ist'

/**
 * Dateiname: BR-OrgChart_<Titel>_<Datum>.pptx. Beim Export nur des SOLL bzw. nur des IST steht „SOLL“ bzw. „IST“ hinter dem
 * Titel, damit sich die Dateien am selben Tag nicht überschreiben. Mit Sprache folgt das Kürzel hinter dem Datum
 * (BR-OrgChart_<Titel>_<Datum>_EN.pptx), damit auch die Fassungen in mehreren Sprachen nebeneinander bestehen.
 */
export function orgChartFileName(meta: MeetingMeta, scope: PowerPointScope, createdAt: string = todayIso(), locale?: Locale): string {
  const date = ISO_DATE.test(meta.meetingDate) ? meta.meetingDate : createdAt
  const marker = scope === 'both' ? '' : scope === 'soll' ? '_SOLL' : '_IST'
  const language = locale === undefined ? '' : `_${LOCALE_CODES[locale]}`
  return `BR-OrgChart_${fileNameSlug(meta.title) || 'Reorganisation'}${marker}_${date}${language}.pptx`
}
