import { ChevronDown, Gavel } from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { useI18n } from '../i18n/index.ts'
import type { BrDecision, BrDecisionStatus } from '../types.ts'
import { SECTION_99_REASONS, type Section99Reason } from '../utils/betrvg.ts'
import { DECISION_STATUSES, type DecisionMap } from '../utils/decisions.ts'
import type { ConsentCase } from '../utils/meetingDocument.ts'
import { CARD, INPUT, LABEL } from './ui.ts'

const STATUS_STYLES: Record<BrDecisionStatus, string> = {
  open: 'border-slate-300 bg-white text-slate-700',
  approved: 'border-emerald-400 bg-emerald-50 text-emerald-900',
  rejected: 'border-red-400 bg-red-50 text-red-900',
  postponed: 'border-blue-400 bg-blue-50 text-blue-900',
}

const BADGE_STYLES: Record<Exclude<BrDecisionStatus, 'open'>, string> = {
  approved: 'bg-emerald-100 text-emerald-900 ring-emerald-300',
  rejected: 'bg-red-100 text-red-900 ring-red-300',
  postponed: 'bg-blue-100 text-blue-900 ring-blue-300',
}

/** Wortlaut eines Verweigerungsgrunds in der Sprache der Oberfläche; eine unbekannte Nummer behält den deutschen Wortlaut. */
function reasonText(reasons: Readonly<Record<number, string>>, reason: Section99Reason): string {
  return Object.hasOwn(reasons, reason.no) ? reasons[reason.no] : reason.text
}

/** Setzt oder entfernt (`undefined`) den Beschluss; `coalesceKey` fasst Eingaben ins selbe Feld zu einem Schritt zusammen. */
export type DecideHandler = (key: string, decision: BrDecision | undefined, coalesceKey?: string) => void

interface CaseRowProps {
  item: ConsentCase
  decision: BrDecision | undefined
  onDecide: DecideHandler
}

function CaseRow({ item, decision, onDecide }: CaseRowProps) {
  const { t } = useI18n()
  const text = t.summary.consent
  const status: BrDecisionStatus = decision?.status ?? 'open'
  const reasonNos = decision?.reasonNos ?? []
  const decide = (patch: Partial<BrDecision>, coalesceKey?: string) =>
    onDecide(item.key, { ...decision, status, ...patch }, coalesceKey && `${item.key}:${coalesceKey}`)

  const changeStatus = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value as BrDecisionStatus
    // Angaben, die zum neuen Stand nicht gehören (Gründe, Fristdatum), fallen beim Bereinigen weg.
    onDecide(item.key, next === 'open' ? undefined : { ...decision, status: next })
  }

  const toggleReason = (no: number) =>
    decide({ reasonNos: reasonNos.includes(no) ? reasonNos.filter((value) => value !== no) : [...reasonNos, no] }, 'reasons')

  return (
    <li className="rounded-lg border border-slate-200 p-3">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            <span className="font-normal text-slate-500">{text.caseNumber(item.number)}</span> {item.label}
          </p>
          <p className="text-xs text-slate-600">{text.measure(item.measure, item.before, item.after)}</p>
        </div>
        <select
          aria-label={text.decisionLabel(item.number, item.label)}
          className={`shrink-0 cursor-pointer rounded-md border px-2.5 py-1.5 text-sm font-semibold ${STATUS_STYLES[status]}`}
          value={status}
          onChange={changeStatus}
        >
          {DECISION_STATUSES.map((value) => (
            <option key={value} value={value}>
              {text.status[value]}
            </option>
          ))}
        </select>
      </div>

      {status === 'rejected' && (
        <fieldset className="mt-2 min-w-0">
          <legend className={LABEL}>{text.reasonsLegend}</legend>
          {SECTION_99_REASONS.map((reason) => (
            <label key={reason.no} className="flex cursor-pointer items-start gap-2 py-0.5 text-xs">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={reasonNos.includes(reason.no)}
                onChange={() => toggleReason(reason.no)}
              />
              <span>
                <strong>{text.reasonNo(reason.no)}</strong> {reasonText(text.reasons, reason)}
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {status === 'postponed' && (
        <label className="mt-2 block sm:max-w-xs">
          <span className={LABEL}>{text.deadline}</span>
          <input
            type="date"
            className={INPUT}
            value={decision?.extensionUntil ?? ''}
            onChange={(event) => decide({ extensionUntil: event.target.value || undefined }, 'until')}
          />
        </label>
      )}

      {status !== 'open' && (
        <label className="mt-2 block">
          <span className={LABEL}>{status === 'rejected' ? text.noteRejected : text.noteOther}</span>
          <input
            className={INPUT}
            value={decision?.note ?? ''}
            onChange={(event) => decide({ note: event.target.value }, 'note')}
          />
        </label>
      )}
    </li>
  )
}

interface ConsentDecisionsProps {
  /** Zustimmungspflichtige Einzelmaßnahmen im Zuständigkeitsbereich des Betriebsrats (Abschnitt 2 der Beschlussvorlage) */
  cases: readonly ConsentCase[]
  decisions: DecisionMap
  onDecide: DecideHandler
}

/**
 * Beschlussfassung zu den § 99-Maßnahmen, ausklappbar unter den Befunden: Je Maßnahme Zugestimmt, Verweigert (mit den
 * Gründen nach § 99 Abs. 2 Nr. 1 bis 6 BetrVG) oder Vertagt (mit Frist). Die Beschlüsse füllen die Beschlussvorlage in
 * Word, Markdown und Outlook vor. Ohne § 99-Maßnahmen gibt es die Karte nicht.
 */
export function ConsentDecisions({ cases, decisions, onDecide }: ConsentDecisionsProps) {
  const { t } = useI18n()
  const text = t.summary.consent
  // Die Zeilen entstehen erst beim Aufklappen: Bei großen Organisationen gibt es viele Maßnahmen.
  const [open, setOpen] = useState(false)
  if (cases.length === 0) return null

  const counts = { approved: 0, rejected: 0, postponed: 0 }
  for (const item of cases) {
    const status = decisions[item.key]?.status
    if (status === 'approved' || status === 'rejected' || status === 'postponed') counts[status] += 1
  }
  const decided = counts.approved + counts.rejected + counts.postponed

  return (
    <details className={`${CARD} group`} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold focus-visible:outline-2 focus-visible:outline-blue-600 [&::-webkit-details-marker]:hidden">
        <Gavel size={16} className="shrink-0 text-blue-700" aria-hidden />
        {text.heading(cases.length)}
        <span className="text-xs font-normal text-slate-500">
          {decided === 0 ? text.allOpen : text.decided(decided, cases.length)}
        </span>
        {(Object.keys(counts) as (keyof typeof counts)[])
          .filter((status) => counts[status] > 0)
          .map((status) => (
            <span
              key={status}
              className={`rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${BADGE_STYLES[status]}`}
            >
              {text.badge[status](counts[status])}
            </span>
          ))}
        <ChevronDown size={16} className="ml-auto shrink-0 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      {open && (
        <div className="border-t border-slate-200 px-4 py-3">
          <p className="mb-2 text-xs text-slate-600">{text.intro}</p>
          <ul className="max-h-[32rem] space-y-2 overflow-y-auto pr-1">
            {cases.map((item) => (
              <CaseRow key={item.key} item={item} decision={decisions[item.key]} onDecide={onDecide} />
            ))}
          </ul>
        </div>
      )}
    </details>
  )
}
