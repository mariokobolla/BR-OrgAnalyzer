import { TEXTS as FINDING_TEXTS } from '../i18n/areas/findings.ts'
import { TEXTS } from '../i18n/areas/pool.ts'
import type { Locale } from '../i18n/locale.ts'
import type { PoolPerson, TransferConsent } from '../types.ts'
import {
  calculateObjectionDeadline,
  formatDateWithWeekday,
  hearingCountdown,
  isSamePerson,
  type DeadlineUrgency,
  type ObjectionDeadline,
} from './betrvg.ts'
import { transferConsentOf, type PersonRef } from './pool.ts'

/**
 * Stand des Übergangs einer Person (§ 613a BGB) nach den Angaben der abgebenden Gesellschaft (Bank SE). Er wird dort gepflegt,
 * denn der Widerspruch richtet sich gegen den Übergang des Arbeitsverhältnisses; die Käufer-Niederlassung zeigt ihn an ihren
 * Besetzungsvorschlägen und in ihrem Pool nur an.
 * - `transfer`: in Pool 2, mit Stand (`consent`) und – wenn der Zugang der Unterrichtung erfasst ist – der Widerspruchsfrist
 * - `objected`: in Pool 1 mit Widerspruch (§ 613a Abs. 6 BGB): Das Arbeitsverhältnis geht nicht über
 * - `retention`: in Pool 1 ohne Widerspruch: Der Übergang ist dort (noch) nicht vorgesehen
 * - `unknown`: nicht im Pool der Bank SE
 */
export type TransferStatus =
  | { kind: 'transfer'; consent: TransferConsent; deadline: ObjectionDeadline | null }
  | { kind: 'objected' }
  | { kind: 'retention' }
  | { kind: 'unknown' }

/** Stand des Übergangs nach einem Pool-Eintrag (Pool 2: Stand und Frist, Pool 1: mit oder ohne Widerspruch). */
export function transferStatusOfEntry(entry: PoolPerson): TransferStatus {
  if (entry.transfer === true) {
    return { kind: 'transfer', consent: transferConsentOf(entry), deadline: calculateObjectionDeadline(entry.transferNoticeDate) }
  }
  return entry.objected613a === true ? { kind: 'objected' } : { kind: 'retention' }
}

/** Stand des Übergangs der Person nach dem Pool `pool` (dem der Bank SE); `unknown`, wenn sie dort nicht liegt. */
export function transferStatusIn(pool: readonly PoolPerson[], person: PersonRef): TransferStatus {
  const entry = pool.find((candidate) => isSamePerson(candidate, person))
  return entry === undefined ? { kind: 'unknown' } : transferStatusOfEntry(entry)
}

/** Gewicht der Anzeige: gesperrt (Widerspruch), Warnung, offen (Information) oder geklärt. */
export type StatusTone = 'blocked' | 'warning' | 'info' | 'ok'

/** Anzeige eines Stands: Text, Erläuterung (Tooltip), Gewicht und ob die Person bei der Käufer-Niederlassung gesperrt ist. */
export interface StatusView {
  text: string
  title: string
  tone: StatusTone
  /** Widerspruch erfasst: Die Person kann bei der Käufer-Niederlassung keine Stelle besetzen */
  blocked: boolean
}

/** Gewicht der Frist: abgelaufen, heute oder in ein bis zwei Tagen ist eine Warnung, sonst offen. */
function urgencyTone(urgency: DeadlineUrgency): StatusTone {
  return urgency === 'ok' ? 'info' : 'warning'
}

/**
 * Die Widerspruchsfrist als Text (Sprache `locale`) mit ihrem Gewicht; `today` ist das heutige Datum (ISO). Ist der Übergang
 * noch offen, zählt sie die Tage bis zum Fristende bzw. meldet den Ablauf; ohne erfassten Zugang der Unterrichtung läuft sie
 * noch nicht. `null` bei geklärtem Stand ohne erfassten Zugang.
 */
export function describeObjectionDeadline(
  deadline: ObjectionDeadline | null,
  consent: TransferConsent,
  today: string,
  locale: Locale = 'de',
): { text: string; tone: StatusTone } | null {
  const t = TEXTS[locale].deadline
  if (deadline === null) return consent === 'pending' ? { text: t.missing, tone: 'info' } : null
  const date = formatDateWithWeekday(deadline.deadline, locale)
  if (consent !== 'pending') return { text: t.ended(date), tone: 'ok' }
  const countdown = hearingCountdown(deadline.deadline, today)
  if (countdown === null) return { text: t.ended(date), tone: 'info' }
  const tone = urgencyTone(countdown.urgency)
  switch (countdown.urgency) {
    case 'overdue':
      return { text: t.overdue(date), tone }
    case 'today':
      return { text: t.today(date), tone }
    default:
      return { text: t.running(date, countdown.daysLeft), tone }
  }
}

/**
 * Anzeige des Stands, wie ihn die Bank SE führt, in der Sprache `locale`: an Besetzungsvorschlägen und im Pool der
 * Käufer-Niederlassung. `fallback` ist der eigene Pool-Eintrag der Käufer-Niederlassung, falls die Bank SE die Person nicht
 * führt (ein dort erfasster Widerspruch ist noch bei der Bank SE zu erfassen). `null`, wenn es nichts anzuzeigen gibt.
 */
export function describeTransferStatus(
  status: TransferStatus,
  today: string,
  locale: Locale = 'de',
  fallback?: PoolPerson,
): StatusView | null {
  const t = TEXTS[locale]
  switch (status.kind) {
    case 'objected':
      return { text: t.status.objected, title: t.status.objectedTitle, tone: 'blocked', blocked: true }
    case 'retention':
      return { text: t.status.retention, title: t.status.retentionTitle, tone: 'warning', blocked: false }
    case 'transfer': {
      const label = t.names.consent[status.consent]
      const deadline = describeObjectionDeadline(status.deadline, status.consent, today, locale)
      if (status.consent !== 'pending' || deadline === null) {
        return { text: t.status.bank(label), title: t.deadline.note, tone: 'ok', blocked: false }
      }
      return {
        text: t.status.bankWithDeadline(label, deadline.text),
        title: t.deadline.note,
        tone: deadline.tone,
        blocked: false,
      }
    }
    case 'unknown':
      if (fallback?.objected613a === true && fallback.transfer !== true) {
        return { text: t.status.objectedHere, title: t.status.objectedHereTitle, tone: 'blocked', blocked: true }
      }
      return null
  }
}

/**
 * Zusatz zur Meldung nach einer Zuordnung bei der Käufer-Niederlassung (Vorschlag übernommen, Stelle zugewiesen), solange der
 * Übergang bei der Bank SE nicht geklärt ist: vorläufig bei offenem Stand (mit der Widerspruchsfrist), ein Hinweis, wenn die
 * Person dort in Pool 1 liegt; sonst leer. Sprache `locale`, `today` ist das heutige Datum (ISO).
 */
export function describeProvisional(person: string, status: TransferStatus, today: string, locale: Locale = 'de'): string {
  const t = FINDING_TEXTS[locale].toast.transfer
  if (status.kind === 'retention') return t.retention(person)
  if (status.kind !== 'transfer' || status.consent !== 'pending') return ''
  const deadline = describeObjectionDeadline(status.deadline, status.consent, today, locale)
  return deadline === null ? '' : t.provisional(person, deadline.text)
}
