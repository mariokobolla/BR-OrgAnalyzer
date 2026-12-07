import type { MeetingMeta } from '../types.ts'
import {
  HEARING_DEADLINE_NOTE,
  calculateHearingDeadline,
  formatDateWithWeekday,
  hearingCountdown,
  type DeadlineUrgency,
} from './betrvg.ts'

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
export const HEARING_LABEL = 'Fristablauf § 99 Abs. 3'

const SUSPENDED_HEADLINE = 'Frist angehalten: Unterrichtung unvollständig'

function days(amount: number): string {
  return `${amount} ${amount === 1 ? 'Tag' : 'Tage'}`
}

/** „vor 1 Tag“ / „vor 3 Tagen“ (Dativ). */
function daysAgo(amount: number): string {
  return `vor ${amount} ${amount === 1 ? 'Tag' : 'Tagen'}`
}

/**
 * Stand der Wochenfrist des Betriebsrats nach § 99 Abs. 3 BetrVG zum Tag `today` (ISO-Datum); `null`, wenn kein gültiger
 * Eingang der Unterrichtung vermerkt ist. Am Fristtag selbst kann der Betriebsrat noch fristgerecht verweigern.
 */
export function hearingStatus(meta: HearingMeta, today: string): HearingStatus | null {
  const result = calculateHearingDeadline(meta.hearingReceivedDate, meta.hearingComplete !== false)
  if (!result) return null

  if (result.status === 'suspended') {
    // Zur Sicherheit auch das Ende, das sich ergäbe, wenn die Frist doch ab dem Eingang liefe.
    const precaution = calculateHearingDeadline(result.receivedDate)
    return {
      tone: 'suspended',
      headline: SUSPENDED_HEADLINE,
      detail:
        'Die Wochenfrist beginnt erst mit der vollständigen Unterrichtung. Fehlende Angaben und Unterlagen schriftlich ' +
        'nachfordern.' +
        (precaution?.status === 'running'
          ? ` Zur Sicherheit: Gerechnet ab dem Eingang läge das Fristende am ${formatDateWithWeekday(precaution.deadline)}.`
          : ''),
    }
  }

  const date = formatDateWithWeekday(result.deadline)
  const countdown = hearingCountdown(result.deadline, today)
  const base = `${HEARING_LABEL}: ${date}`
  const note = result.shifted
    ? `Eingang plus sieben Tage fiel auf ein Wochenende und wurde auf den Montag verschoben. ${HEARING_DEADLINE_NOTE}`
    : HEARING_DEADLINE_NOTE
  if (!countdown) return { tone: 'ok', headline: base, detail: note }

  switch (countdown.urgency) {
    case 'overdue':
      return {
        tone: 'overdue',
        headline: `${base} · abgelaufen ${daysAgo(-countdown.daysLeft)}`,
        detail: `Ohne fristgerechte schriftliche Verweigerung gilt die Zustimmung als erteilt (§ 99 Abs. 3 BetrVG). ${note}`,
      }
    case 'today':
      return { tone: 'today', headline: `${base} · heute letzter Tag`, detail: note }
    default:
      return { tone: countdown.urgency, headline: `${base} · noch ${days(countdown.daysLeft)}`, detail: note }
  }
}

/**
 * Zeile für den Kopf der Beschlussvorlage (Eingang der Unterrichtung und Frist); leer ohne gültigen Eingang, damit
 * Vorlagen ohne die Angabe unverändert bleiben. Die Vorlage nennt nur das Datum, nicht die verbleibenden Tage.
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
