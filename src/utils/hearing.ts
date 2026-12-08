import type { MeetingMeta } from '../types.ts'
import { TEXTS } from '../i18n/areas/hearing.ts'
import type { Locale } from '../i18n/locale.ts'
import { calculateHearingDeadline, formatDateWithWeekday, hearingCountdown, type DeadlineUrgency } from './betrvg.ts'

/** Angaben der Sitzungsdaten, aus denen sich die Frist nach § 99 Abs. 3 BetrVG ergibt. */
export type HearingMeta = Pick<MeetingMeta, 'hearingReceivedDate' | 'hearingComplete'>

/** Farbton der Fristanzeige: dringend (abgelaufen, heute), bald (ein bis zwei Tage), genug Zeit, angehalten. */
export type HearingTone = DeadlineUrgency | 'suspended'

/** Anzeige der Frist in den Sitzungsdaten: Kurzaussage für das Badge und Erläuterung darunter. */
export interface HearingStatus {
  tone: HearingTone
  headline: string
  detail: string
}

/** Bezeichnung der Frist in der Anzeige und in der Kopfzeile der Beschlussvorlage. */
export const HEARING_LABEL = TEXTS.de.status.label

/**
 * Stand der Wochenfrist des Betriebsrats nach § 99 Abs. 3 BetrVG zum Tag `today` (ISO-Datum); `null`, wenn kein gültiger
 * Eingang der Unterrichtung vermerkt ist. Am Fristtag selbst kann der Betriebsrat noch fristgerecht verweigern. Die Texte
 * stehen in der Sprache der Oberfläche (`locale`).
 */
export function hearingStatus(meta: HearingMeta, today: string, locale: Locale = 'de'): HearingStatus | null {
  const result = calculateHearingDeadline(meta.hearingReceivedDate, meta.hearingComplete !== false)
  if (!result) return null
  const texts = TEXTS[locale].status

  if (result.status === 'suspended') {
    // Zur Sicherheit auch das Ende, das sich ergäbe, wenn die Frist doch ab dem Eingang liefe.
    const precaution = calculateHearingDeadline(result.receivedDate)
    return {
      tone: 'suspended',
      headline: texts.suspendedHeadline,
      detail:
        texts.suspendedDetail +
        (precaution?.status === 'running' ? texts.suspendedPrecaution(formatDateWithWeekday(precaution.deadline, locale)) : ''),
    }
  }

  const countdown = hearingCountdown(result.deadline, today)
  const base = texts.headline(formatDateWithWeekday(result.deadline, locale))
  const note = result.shifted ? `${texts.shifted} ${texts.note}` : texts.note
  if (!countdown) return { tone: 'ok', headline: base, detail: note }

  switch (countdown.urgency) {
    case 'overdue':
      return {
        tone: 'overdue',
        headline: `${base}${texts.overdue(-countdown.daysLeft)}`,
        detail: `${texts.overdueDetail} ${note}`,
      }
    case 'today':
      return { tone: 'today', headline: `${base}${texts.lastDay}`, detail: note }
    default:
      return { tone: countdown.urgency, headline: `${base}${texts.remaining(countdown.daysLeft)}`, detail: note }
  }
}

/**
 * Zeile für den Kopf der Beschlussvorlage (Eingang der Unterrichtung und Frist); leer ohne gültigen Eingang, damit
 * Vorlagen ohne die Angabe unverändert bleiben. Die Vorlage nennt nur das Datum, nicht die verbleibenden Tage. Die Zeile
 * ist immer deutsch, denn die Beschlussvorlage entsteht unabhängig von der Sprache der Oberfläche auf Deutsch.
 */
export function hearingHeaderLines(meta: HearingMeta): { label: string; value: string }[] {
  const result = calculateHearingDeadline(meta.hearingReceivedDate, meta.hearingComplete !== false)
  if (!result) return []
  const received = `Unterrichtung eingegangen ${formatDateWithWeekday(result.receivedDate)}`
  const value =
    result.status === 'suspended'
      ? `${received}, unvollständig – die Wochenfrist läuft noch nicht`
      : `${received} · Frist bis ${formatDateWithWeekday(result.deadline)} (Feiertage nicht berücksichtigt)`
  return [{ label: 'Unterrichtung / Frist (§ 99 Abs. 3 BetrVG)', value }]
}
