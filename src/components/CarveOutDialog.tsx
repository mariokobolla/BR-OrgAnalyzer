import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { formatFteFor, useI18n } from '../i18n/index.ts'
import type { CarveOutOccupancyMode, CarveOutPoolScope } from '../types.ts'
import {
  CARVE_OUT_OCCUPANCY_MODES,
  CARVE_OUT_POOL_SCOPES,
  DEFAULT_CARVE_OUT_OPTIONS,
  carveOutFileName,
  extractCarveOutState,
  type CarveOutOptions,
} from '../utils/carveOut.ts'
import type { XmlBoardState } from '../utils/xmlSerialization.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, HINT_TEXT, LABEL, RADIO_OPTION } from './ui.ts'

interface CarveOutDialogProps {
  /** Der Datenstand der Alt-Organisation, aus dem exportiert wird */
  state: XmlBoardState
  /**
   * Wozu die Einstellungen dienen: `export` (Standard) speichert den Übergangs-Export als XML-Datei; `buyer` leitet aus dem Plan
   * der Bank SE die Käufer-Niederlassung als zweiten Datenstand im Projekt ab. Die Einstellungen und die Vorschau sind gleich,
   * Überschrift, Erläuterung, Hinweis zur Vorschau und Beschriftung der Bestätigung folgen dem Anlass.
   */
  mode?: 'export' | 'buyer'
  onConfirm: (options: CarveOutOptions) => void
  onClose: () => void
}

/**
 * „Gestrichene / Übergangs-Stellen exportieren (Neuer AG)“: Einstellungen des Übergangs-Exports mit Vorschau. Der Export
 * erzeugt einen eigenen Datenstand für den neuen Arbeitgeber (leeres IST, übertragene Stellen im SOLL, siehe
 * utils/carveOut.ts); die Alt-Organisation bleibt unverändert. Im Anlass `buyer` entsteht aus demselben Auszug die
 * Käufer-Niederlassung im Projekt (keine Datei).
 */
export function CarveOutDialog({ state, mode = 'export', onConfirm, onClose }: CarveOutDialogProps) {
  const { locale, t } = useI18n()
  const text = t.transfer.carveOut
  const forBuyer = mode === 'buyer'
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [options, setOptions] = useState<CarveOutOptions>(DEFAULT_CARVE_OUT_OPTIONS)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const preview = useMemo(() => {
    try {
      return { result: extractCarveOutState(state, options, locale), error: null }
    } catch (error) {
      return { result: null, error: error instanceof Error ? error.message : text.preview.failed }
    }
  }, [state, options, locale, text])

  const set = <Key extends keyof CarveOutOptions>(key: Key, value: CarveOutOptions[Key]) =>
    setOptions((current) => ({ ...current, [key]: value }))

  const summary = preview.result?.summary
  const empty = summary !== undefined && summary.positions === 0 && summary.poolPersons === 0 && summary.capabilities === 0

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby={`${id}-heading`}
      className="m-auto w-[min(46rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (summary !== undefined && !empty) onConfirm(options)
        }}
      >
        <h2 id={`${id}-heading`} className="border-b border-slate-200 px-5 py-3 text-base font-bold">
          {forBuyer ? text.buyer.title : text.title}
        </h2>

        <div className="max-h-[70vh] space-y-4 overflow-y-auto px-5 py-4">
          <p className="text-sm text-slate-700">{forBuyer ? text.buyer.intro : text.intro}</p>

          <fieldset className="space-y-2">
            <legend className={LABEL}>{text.occupancyLegend}</legend>
            {CARVE_OUT_OCCUPANCY_MODES.map((mode) => (
              <label key={mode.value} className={RADIO_OPTION}>
                <input
                  type="radio"
                  name={`${id}-occupancy`}
                  className="mt-1"
                  checked={options.occupancyMode === mode.value}
                  onChange={() => set('occupancyMode', mode.value as CarveOutOccupancyMode)}
                />
                <span className="font-semibold">
                  {text.occupancy[mode.value].label}
                  <span className={HINT_TEXT}>{text.occupancy[mode.value].hint}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <fieldset className="space-y-2" disabled={options.occupancyMode === 'vacantClean'}>
            <legend className={LABEL}>{text.scopeLegend}</legend>
            {CARVE_OUT_POOL_SCOPES.map((scope) => (
              <label key={scope.value} className={RADIO_OPTION}>
                <input
                  type="radio"
                  name={`${id}-scope`}
                  className="mt-1"
                  checked={options.poolScope === scope.value}
                  onChange={() => set('poolScope', scope.value as CarveOutPoolScope)}
                />
                <span className="font-semibold">
                  {text.scope[scope.value].label}
                  <span className={HINT_TEXT}>{text.scope[scope.value].hint}</span>
                </span>
              </label>
            ))}
            <p className={HINT_TEXT}>{text.scopeNote}</p>
          </fieldset>

          <div className="space-y-2">
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={options.includeCutPositions}
                onChange={(event) => set('includeCutPositions', event.target.checked)}
              />
              <span>
                <span className="font-semibold">{text.includeCut.label}</span>
                <span className={HINT_TEXT}>{text.includeCut.hint}</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={options.includeTom}
                onChange={(event) => set('includeTom', event.target.checked)}
              />
              <span>
                <span className="font-semibold">{text.includeTom.label}</span>
                <span className={HINT_TEXT}>{text.includeTom.hint}</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={options.transitionMandate !== false}
                onChange={(event) => set('transitionMandate', event.target.checked)}
              />
              <span>
                <span className="font-semibold">{text.transitionMandate.label}</span>
                <span className={HINT_TEXT}>{text.transitionMandate.hint}</span>
              </span>
            </label>
          </div>

          <section aria-label={forBuyer ? text.buyer.previewLabel : text.preview.label} className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
            <h3 className="text-xs font-bold text-slate-700">{text.preview.heading}</h3>
            {preview.error !== null && (
              <p role="alert" className="mt-1 text-sm font-semibold text-red-700">
                {preview.error}
              </p>
            )}
            {summary !== undefined && (
              <>
                <p className="mt-1 text-sm text-slate-800" role="status">
                  {text.preview.transferred(summary.positions, formatFteFor(summary.positionFte, locale))}
                  {summary.positions > 0 &&
                    options.occupancyMode !== 'vacantClean' &&
                    (options.occupancyMode === 'assigned'
                      ? text.preview.placedAssigned(summary.occupiedPositions, summary.placedPersons)
                      : text.preview.placedSuggested(summary.occupiedPositions, summary.placedPersons))}
                  {summary.poolPersons > 0 && text.preview.poolPersons(summary.poolPersons)}
                  {summary.capabilities > 0 && text.preview.targetTom(summary.capabilities)}.
                </p>
                {preview.result !== null && preview.result.notes.length > 0 && (
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs text-amber-900">
                    {preview.result.notes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                )}
              </>
            )}
            <p className={`${HINT_TEXT} mt-1.5`}>{forBuyer ? text.buyer.note : text.preview.fileLine(carveOutFileName(state.meta))}</p>
          </section>
        </div>

        <div className="flex justify-end gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" className={BUTTON_SECONDARY} onClick={onClose}>
            {t.common.cancel}
          </button>
          <button
            type="submit"
            className={BUTTON_PRIMARY}
            disabled={summary === undefined || empty}
            title={empty ? text.nothingToTransfer : undefined}
          >
            {forBuyer ? text.buyer.save : text.save}
          </button>
        </div>
      </form>
    </dialog>
  )
}
