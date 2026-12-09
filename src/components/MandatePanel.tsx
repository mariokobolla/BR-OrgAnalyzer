import { useId } from 'react'
import { formatDateFor, useI18n } from '../i18n/index.ts'
import {
  mandatePreconditions,
  mandatePreconditionsIntro,
  mandateRuleText,
  type MandateTracker,
  type MandateUrgency,
} from '../utils/mandate.ts'
import { URGENCY_TONE, type MandateMeta, type MandateMetaPatch, type Tone } from './cockpitView.ts'
import { Kpi, StatusChip } from './CockpitParts.tsx'
import { HINT_TEXT, INPUT, LABEL } from './ui.ts'

const BOX_TONES: Readonly<Record<Tone, string>> = {
  ok: 'border-emerald-300 bg-emerald-50/50',
  warn: 'border-amber-400 bg-amber-50',
  bad: 'border-red-400 bg-red-50',
  info: 'border-blue-300 bg-blue-50',
  neutral: 'border-slate-300 bg-slate-50',
}

const PROGRESS_COLORS: Readonly<Record<MandateUrgency, string>> = {
  green: 'bg-emerald-500',
  yellow: 'bg-amber-500',
  red: 'bg-red-600',
  expired: 'bg-red-800',
}

export interface MandatePanelProps {
  /** Stichtag, Wahlvorstand und Verlängerung aus den Sitzungsdaten der Bank SE */
  meta: MandateMeta
  /** Fristenwächter (`calculateMandateTracker(meta, today, locale)`); `null` ohne gültigen Stichtag */
  tracker: MandateTracker | null
  /** DOM-Kennung des Stichtag-Felds, damit das Cockpit dorthin springen kann */
  dateInputId?: string
  /** Meldet eine Änderung der Angaben; ein gelöschter Stichtag kommt als `transferDate: undefined` */
  onMetaChange: (patch: MandateMetaPatch) => void
}

/**
 * Übergangsmandat der Käufer-Niederlassung (§ 21a Abs. 1 BetrVG): Eingabe von Stichtag, Wahlvorstand und Verlängerung und der
 * Fristenwächter mit Ampel, Fortschritt und Dringlichkeitshinweis. Die Voraussetzungen sind Hinweise zum Bestätigen durch den
 * Nutzer; die Fristberechnung prüft sie nicht.
 */
export function MandatePanel({ meta, tracker, dateInputId, onMetaChange }: MandatePanelProps) {
  const { locale, t } = useI18n()
  const text = t.cockpit.mandate
  const id = useId()
  const dateId = dateInputId ?? `${id}-date`
  const date = (iso: string) => formatDateFor(iso, locale)
  const tone = tracker === null ? 'neutral' : URGENCY_TONE[tracker.urgency]

  return (
    <div className="space-y-4">
      <div className="grid gap-3 lg:grid-cols-3">
        <div>
          <label htmlFor={dateId} className={LABEL}>
            {text.fields.transferDate.label}
          </label>
          <input
            id={dateId}
            type="date"
            className={`${INPUT} scroll-mt-28`}
            value={meta.transferDate ?? ''}
            aria-describedby={`${id}-date-hint`}
            onChange={(event) => onMetaChange({ transferDate: event.target.value === '' ? undefined : event.target.value })}
          />
          <p id={`${id}-date-hint`} className={`${HINT_TEXT} mt-1`}>
            {text.fields.transferDate.hint}
          </p>
        </div>
        <label className="flex cursor-pointer items-start gap-2 text-sm lg:pt-6">
          <input
            type="checkbox"
            className="mt-1"
            checked={meta.electionCommitteeAppointed === true}
            onChange={(event) => onMetaChange({ electionCommitteeAppointed: event.target.checked })}
          />
          <span>
            <span className="font-semibold">{text.fields.committee.label}</span>
            <span className="block text-xs text-slate-500">{text.fields.committee.hint}</span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-2 text-sm lg:pt-6">
          <input
            type="checkbox"
            className="mt-1"
            checked={meta.mandateExtended === true}
            onChange={(event) => onMetaChange({ mandateExtended: event.target.checked })}
          />
          <span>
            <span className="font-semibold">{text.fields.extended.label}</span>
            <span className="block text-xs text-slate-500">{text.fields.extended.hint}</span>
          </span>
        </label>
      </div>

      <section aria-label={text.tracker.region} className={`space-y-3 rounded-lg border px-3 py-3 ${BOX_TONES[tone]}`}>
        {tracker === null ? (
          <p className="text-sm text-slate-700">{text.tracker.none}</p>
        ) : (
          <>
            <StatusChip tone={tone} live>
              {tracker.text}
              <span className="sr-only"> ({text.urgency[tracker.urgency]})</span>
            </StatusChip>
            <div
              role="progressbar"
              aria-label={text.tracker.region}
              aria-valuemin={0}
              aria-valuemax={tracker.totalDays}
              aria-valuenow={Math.min(tracker.daysElapsed, tracker.totalDays)}
              aria-valuetext={text.tracker.progress(tracker.daysElapsed, tracker.totalDays)}
              className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
            >
              <div className={`h-full ${PROGRESS_COLORS[tracker.urgency]}`} style={{ width: `${Math.round(tracker.progress * 100)}%` }} />
            </div>
            <div role="status">
              {tracker.hint !== null && <p className="text-sm font-semibold text-slate-900">{tracker.hint}</p>}
            </div>
            <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
              <Kpi label={text.tracker.dates.transferDate} value={date(tracker.transferDate)} />
              <Kpi label={text.tracker.dates.baseEnd} value={date(tracker.baseEndDate)} />
              <Kpi label={text.tracker.dates.extendedEnd} value={date(tracker.extendedEndDate)} />
              <Kpi label={text.tracker.dates.end} value={date(tracker.endDate)} tone={tone} />
              <Kpi label={text.tracker.dates.daysLeft} value={tracker.daysLeft} tone={tone} />
            </dl>
          </>
        )}
      </section>

      <div className="space-y-1">
        <h4 className="text-xs font-bold text-slate-700">{text.rule}</h4>
        <p className="text-xs text-slate-700">{mandateRuleText(locale)}</p>
      </div>
      <div className="space-y-1">
        <p className="text-xs font-semibold text-slate-700">{mandatePreconditionsIntro(locale)}</p>
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-700">
          {mandatePreconditions(locale).map((precondition) => (
            <li key={precondition}>{precondition}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}
