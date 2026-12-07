import { CalendarClock } from 'lucide-react'
import type { ChangeEvent } from 'react'
import { hearingStatus, type HearingMeta, type HearingTone } from '../utils/hearing.ts'
import { todayIso } from '../utils/meetingDocument.ts'
import { INPUT, LABEL } from './ui.ts'

const TONE_STYLES: Record<HearingTone, string> = {
  overdue: 'border-red-300 bg-red-50 text-red-900',
  today: 'border-red-300 bg-red-50 text-red-900',
  soon: 'border-amber-300 bg-amber-50 text-amber-900',
  ok: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  suspended: 'border-blue-300 bg-blue-50 text-blue-900',
}

interface HearingDeadlineFieldsProps {
  meta: HearingMeta
  onReceivedChange: (event: ChangeEvent<HTMLInputElement>) => void
  onCompleteChange: (event: ChangeEvent<HTMLInputElement>) => void
  /** Heutiges Datum (ISO); Standard: der heutige Tag */
  today?: string
}

/**
 * Fristenwächter zu § 99 Abs. 3 BetrVG in den Sitzungsdaten: Eingang der Unterrichtung, Vermerk „vollständig“ und die
 * daraus berechnete Frist als Ampel. Gehört in das Raster der Sitzungsdaten (liefert dessen Zellen).
 */
export function HearingDeadlineFields({ meta, onReceivedChange, onCompleteChange, today }: HearingDeadlineFieldsProps) {
  const status = hearingStatus(meta, today ?? todayIso())
  return (
    <>
      <label>
        <span className={LABEL}>Unterrichtung eingegangen am</span>
        <input
          type="date"
          className={INPUT}
          value={meta.hearingReceivedDate ?? ''}
          onChange={onReceivedChange}
          title="Tag, an dem der Arbeitgeber den Betriebsrat unterrichtet hat: Es beginnt die Wochenfrist für die Zustimmungsverweigerung (§ 99 Abs. 3 BetrVG)."
        />
      </label>
      <label className="flex cursor-pointer items-start gap-2 text-sm sm:pt-6">
        <input
          type="checkbox"
          className="mt-1"
          checked={meta.hearingComplete !== false}
          onChange={onCompleteChange}
        />
        <span>
          <span className="font-semibold">Unterrichtung vollständig</span>
          <span className="block text-xs text-slate-500">
            Alle erforderlichen Angaben und Unterlagen liegen vor. Ohne Haken läuft die Frist noch nicht.
          </span>
        </span>
      </label>
      {status && (
        <div
          role="status"
          className={`flex items-start gap-2 rounded-md border px-3 py-2 text-sm sm:col-span-2 ${TONE_STYLES[status.tone]}`}
        >
          <CalendarClock size={16} className="mt-0.5 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">{status.headline}</p>
            <p className="mt-0.5 text-xs">{status.detail}</p>
          </div>
        </div>
      )}
    </>
  )
}
