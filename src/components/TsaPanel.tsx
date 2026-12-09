import { useEffect, useRef, useState } from 'react'
import { Check, Copy, TriangleAlert } from 'lucide-react'
import { formatFteFor, useI18n } from '../i18n/index.ts'
import { copyTextToClipboard } from '../utils/clipboard.ts'
import { tsaWarning, type TsaOverview, type TsaStatus } from '../utils/tsa.ts'
import { TSA_PHASE1_SHARE, tsaMarkerPercent, useShowMore, type Tone } from './cockpitView.ts'
import { Kpi, ShowMoreBar, StatusChip } from './CockpitParts.tsx'
import { BUTTON_SMALL } from './ui.ts'

/** Zeilen der Tabelle der Funktionsblöcke, bevor „Weitere anzeigen“ erscheint. */
const ROWS_PAGE = 25

/** So lange bleibt die Rückmeldung nach dem Kopieren sichtbar. */
const FEEDBACK_MS = 2500

const STATUS_TONES: Readonly<Record<TsaStatus, Tone>> = { unscheduled: 'neutral', planned: 'info', active: 'info', ended: 'neutral' }

const TH = 'py-1 text-xs font-semibold text-slate-600'
const NUMBER = 'py-1 text-right tabular-nums'

export interface TsaPanelProps {
  /** Lebenszyklus des TSA mit Phasen, Zeitachse und gebundener Kapazität; `reconciliation.tsa` */
  tsa: TsaOverview
  /** Öffnet den TOM-Designer, in dem sich TSA-Kapazität und Laufzeit je Funktionsblock erfassen lassen */
  onShowTom?: () => void
}

/** Kopierknopf mit Rückmeldung für Screenreader (`role="status"`), wie bei der Versionsangabe. */
function CopyWarning({ text }: { text: string }) {
  const { t } = useI18n()
  const labels = t.cockpit.tsa.warning
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const button = useRef<HTMLButtonElement>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const copy = async () => {
    const copied = await copyTextToClipboard(text, button.current)
    setState(copied ? 'copied' : 'failed')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), FEEDBACK_MS)
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button ref={button} type="button" className={BUTTON_SMALL} onClick={copy}>
        {state === 'copied' ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}
        {labels.copy}
      </button>
      <span role="status" className={state === 'idle' ? 'sr-only' : `text-xs font-semibold ${state === 'copied' ? 'text-emerald-700' : 'text-red-700'}`}>
        {state === 'copied' ? labels.copied : state === 'failed' ? labels.failed : ''}
      </span>
    </span>
  )
}

/** TSA-Lebenszyklus: Stand, Kennzahlen, Phase 1 und 2 mit Marke „heute“, Verlauf der gebundenen Kapazität und Auslaufwarnung. */
export function TsaPanel({ tsa, onShowTom }: TsaPanelProps) {
  const { locale, t } = useI18n()
  const text = t.cockpit.tsa
  const unit = t.cockpit.common.fte
  const fte = (value: number) => formatFteFor(value, locale)
  const page = useShowMore(tsa.rows.length, ROWS_PAGE, 'rows')

  const editButton = onShowTom && (
    <button type="button" className={BUTTON_SMALL} onClick={onShowTom}>
      {text.editInTom}
    </button>
  )

  if (tsa.rows.length === 0) {
    return (
      <div className="space-y-3">
        <p className="text-xs text-slate-600">{text.intro}</p>
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          <p className="flex-1">{text.none}</p>
          {editButton}
        </div>
      </div>
    )
  }

  const warning = tsaWarning(tsa, locale)
  const marker = tsaMarkerPercent(tsa)
  const month = tsa.currentMonth
  const statusText =
    tsa.status === 'active'
      ? text.status.active(month ?? 0, tsa.maxMonths)
      : tsa.status === 'planned'
        ? text.status.planned
        : tsa.status === 'ended'
          ? text.status.ended
          : text.status.unscheduled
  // Zeile der Zeitachse, in der der laufende Monat liegt
  const currentPoint = month === undefined ? -1 : tsa.timeline.reduce((found, point, index) => (point.month <= month ? index : found), -1)
  const barProps =
    month === undefined
      ? { 'aria-hidden': true }
      : {
          role: 'progressbar',
          'aria-label': text.phases.label,
          'aria-valuemin': 1,
          'aria-valuemax': tsa.maxMonths,
          'aria-valuenow': Math.min(month, tsa.maxMonths),
          'aria-valuetext': text.phases.progress(month, tsa.maxMonths),
        }
  const phases = [
    { key: 'phase1', title: text.phases.phase1.title, detail: text.phases.phase1.detail(tsa.maxMonths, fte(tsa.totalFte)), number: 1 },
    { key: 'phase2', title: text.phases.phase2.title, detail: text.phases.phase2.detail(tsa.maxMonths + 1, fte(tsa.strandedFte)), number: 2 },
  ] as const

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 text-xs text-slate-600">{text.intro}</p>
        <StatusChip tone={STATUS_TONES[tsa.status]}>{statusText}</StatusChip>
        {editButton}
      </div>
      {tsa.status === 'unscheduled' && <p className="text-xs text-slate-600">{text.noDate}</p>}

      <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={text.kpi.bound.label} value={text.kpi.bound.value(fte(tsa.boundNowFte), fte(tsa.totalFte))} />
        <Kpi label={text.kpi.maxMonths.label} value={text.kpi.maxMonths.value(tsa.maxMonths)} />
        <Kpi label={text.kpi.fteMonths.label} value={fte(tsa.fteMonths)} hint={text.kpi.fteMonths.hint} />
        <Kpi label={text.kpi.stranded.label} value={`${fte(tsa.strandedFte)} ${unit}`} hint={text.kpi.stranded.hint} tone="warn" />
      </dl>

      <div className="space-y-2">
        <div {...barProps} className="relative flex h-3 w-full overflow-hidden rounded-full bg-slate-200">
          <span className="bg-amber-500" style={{ width: `${TSA_PHASE1_SHARE}%` }} />
          <span className="bg-slate-400" style={{ width: `${100 - TSA_PHASE1_SHARE}%` }} />
          {marker !== null && <span className="absolute inset-y-0 w-0.5 bg-slate-900" style={{ left: `${marker}%` }} />}
        </div>
        <ol aria-label={text.phases.label} className="grid gap-2 sm:grid-cols-2">
          {phases.map((phase) => {
            const current = tsa.phase === phase.number
            return (
              <li
                key={phase.key}
                aria-current={current ? 'step' : undefined}
                className={`rounded-lg border px-3 py-2 text-xs ${current ? 'border-blue-600 bg-blue-50' : 'border-slate-200 bg-white'}`}
              >
                <p className="text-sm font-bold">
                  {phase.title}
                  {current && <span className="ml-2 rounded bg-blue-800 px-1.5 py-0.5 text-[11px] font-semibold text-white">{text.phases.current}</span>}
                </p>
                <p className="text-slate-700">{phase.detail}</p>
              </li>
            )
          })}
        </ol>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="relative min-w-0 overflow-x-auto">
          <table className="w-full min-w-[20rem] text-sm">
            <caption className="mb-1 text-left text-xs font-bold text-slate-700">{text.timeline.caption}</caption>
            <thead>
              <tr className="border-b border-slate-200">
                <th scope="col" className={`${TH} text-left`}>
                  {text.timeline.columns.from}
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  {text.timeline.columns.bound}
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  {text.timeline.columns.stranded}
                </th>
              </tr>
            </thead>
            <tbody>
              {tsa.timeline.map((point, index) => (
                <tr key={point.month} aria-current={index === currentPoint ? 'true' : undefined} className={index === currentPoint ? 'bg-blue-50 font-semibold' : ''}>
                  <th scope="row" className="py-1 text-left font-normal tabular-nums">
                    {point.month}
                  </th>
                  <td className={NUMBER}>{fte(point.boundFte)}</td>
                  <td className={NUMBER}>{fte(point.strandedFte)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="min-w-0 space-y-2">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[28rem] text-sm">
              <caption className="mb-1 text-left text-xs font-bold text-slate-700">{text.rows.caption}</caption>
              <thead>
                <tr className="border-b border-slate-200">
                  <th scope="col" className={`${TH} text-left`}>
                    {text.rows.columns.name}
                  </th>
                  <th scope="col" className={`${TH} pl-2 text-right`}>
                    {unit}
                  </th>
                  <th scope="col" className={`${TH} pl-2 text-right`}>
                    {text.rows.columns.months}
                  </th>
                  <th scope="col" className={`${TH} pl-2 text-right`}>
                    {text.rows.columns.fteMonths}
                  </th>
                  <th scope="col" className={`${TH} pl-2 text-right`}>
                    {text.rows.columns.free}
                  </th>
                </tr>
              </thead>
              <tbody>
                {tsa.rows.slice(0, page.limit).map((row) => (
                  <tr key={row.id} className="border-b border-slate-100 last:border-0">
                    <th scope="row" className="py-1 pr-2 text-left font-normal">
                      <span className="font-semibold">{row.name.trim() || row.id}</span>
                      {row.department !== '' && <span className="block text-xs text-slate-500">{row.department}</span>}
                    </th>
                    <td className={`${NUMBER} pl-2`}>{fte(row.fte)}</td>
                    <td className={`${NUMBER} pl-2`}>{row.months}</td>
                    <td className={`${NUMBER} pl-2`}>{fte(row.fteMonths)}</td>
                    <td className={`${NUMBER} pl-2`}>{row.freeFromMonth}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ShowMoreBar shown={page.limit} total={tsa.rows.length} step={ROWS_PAGE} onMore={page.more} onAll={page.all} />
        </div>
      </div>

      {warning !== null && (
        <div className="flex flex-wrap items-start gap-x-3 gap-y-2 rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
          <p className="min-w-0 flex-1">{warning}</p>
          <CopyWarning text={warning} />
        </div>
      )}
    </div>
  )
}
