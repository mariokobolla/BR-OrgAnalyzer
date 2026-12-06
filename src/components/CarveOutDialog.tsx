import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { CarveOutOccupancyMode, CarveOutPoolScope } from '../types.ts'
import { formatFte } from '../utils/fte.ts'
import {
  CARVE_OUT_OCCUPANCY_MODES,
  CARVE_OUT_POOL_SCOPES,
  DEFAULT_CARVE_OUT_OPTIONS,
  carveOutFileName,
  extractCarveOutState,
  type CarveOutOptions,
} from '../utils/carveOut.ts'
import { TRANSITION_MANDATE_LABEL } from '../utils/meetingDocument.ts'
import type { XmlBoardState } from '../utils/xmlSerialization.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, HINT_TEXT, LABEL, RADIO_OPTION } from './ui.ts'

interface CarveOutDialogProps {
  /** Der Datenstand der Alt-Organisation, aus dem exportiert wird */
  state: XmlBoardState
  onConfirm: (options: CarveOutOptions) => void
  onClose: () => void
}

function count(amount: number, one: string, many: string): string {
  return `${amount} ${amount === 1 ? one : many}`
}

/**
 * „Gestrichene / Übergangs-Stellen exportieren (Neuer AG)“: Einstellungen des Übergangs-Exports mit Vorschau. Der Export
 * erzeugt einen eigenen Datenstand für den neuen Arbeitgeber (leeres IST, übertragene Stellen im SOLL, siehe
 * utils/carveOut.ts); die Alt-Organisation bleibt unverändert.
 */
export function CarveOutDialog({ state, onConfirm, onClose }: CarveOutDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [options, setOptions] = useState<CarveOutOptions>(DEFAULT_CARVE_OUT_OPTIONS)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const preview = useMemo(() => {
    try {
      return { result: extractCarveOutState(state, options), error: null }
    } catch (error) {
      return { result: null, error: error instanceof Error ? error.message : 'Der Export konnte nicht vorbereitet werden.' }
    }
  }, [state, options])

  const set = <Key extends keyof CarveOutOptions>(key: Key, value: CarveOutOptions[Key]) =>
    setOptions((current) => ({ ...current, [key]: value }))

  const summary = preview.result?.summary
  const empty = summary !== undefined && summary.positions === 0 && summary.poolPersons === 0 && summary.capabilities === 0
  const placedLabel = options.occupancyMode === 'assigned' ? 'direkt besetzt' : 'mit Besetzungsvorschlag'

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
          Gestrichene / Übergangs-Stellen exportieren (Neuer AG)
        </h2>

        <div className="max-h-[70vh] space-y-4 overflow-y-auto px-5 py-4">
          <p className="text-sm text-slate-700">
            Erzeugt einen eigenen Datenstand für den neuen Arbeitgeber (Betriebsübergang § 613a BGB, Übergangsmandat
            § 21a BetrVG): Es gibt dort noch kein IST; das SOLL besteht aus den im SOLL entfallenen Stellen des IST, die
            übergehen, mit ihrer Unterstellung. Der aktuelle Stand bleibt unverändert.
          </p>

          <fieldset className="space-y-2">
            <legend className={LABEL}>Besetzung der übertragenen Stellen</legend>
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
                  {mode.label}
                  <span className={HINT_TEXT}>{mode.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <fieldset className="space-y-2" disabled={options.occupancyMode === 'vacantClean'}>
            <legend className={LABEL}>Welche Personen kommen in Frage?</legend>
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
                  {scope.label}
                  <span className={HINT_TEXT}>{scope.hint}</span>
                </span>
              </label>
            ))}
            <p className={HINT_TEXT}>
              Personen mit Widerspruch (§ 613a Abs. 6 BGB) bleiben immer beim Alt-Arbeitgeber. Wer keiner Stelle eindeutig
              zugeordnet werden kann, liegt im Pool 2 des neuen Arbeitgebers.
            </p>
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
                <span className="font-semibold">Auch gestrichene Stellen (Netto-Abbau) übernehmen</span>
                <span className={HINT_TEXT}>
                  Ohne Haken gehen nur die übergehenden Stellen über: Stellen mit einer Person in Pool 2, mit gewählter
                  Zielstelle oder im Übergangsvolumen eines Funktionsblocks.
                </span>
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
                <span className="font-semibold">Ziel-TOM erzeugen</span>
                <span className={HINT_TEXT}>
                  Das Übergangsvolumen (FTE) der Funktionsblöcke steht beim neuen Arbeitgeber als geplanter Aufbau; das IST
                  ist 0.
                </span>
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
                <span className="font-semibold">{TRANSITION_MANDATE_LABEL} vermerken</span>
                <span className={HINT_TEXT}>Der Vermerk steht in den Sitzungsdaten und in der Beschlussvorlage.</span>
              </span>
            </label>
          </div>

          <section aria-label="Vorschau des Übergangs-Exports" className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
            <h3 className="text-xs font-bold text-slate-700">Vorschau</h3>
            {preview.error !== null && (
              <p role="alert" className="mt-1 text-sm font-semibold text-red-700">
                {preview.error}
              </p>
            )}
            {summary !== undefined && (
              <>
                <p className="mt-1 text-sm text-slate-800" role="status">
                  {count(summary.positions, 'Stelle', 'Stellen')} ({formatFte(summary.positionFte)} FTE) werden übertragen
                  {summary.positions > 0 && options.occupancyMode !== 'vacantClean' && (
                    <>
                      , davon {count(summary.occupiedPositions, 'Stelle', 'Stellen')} {placedLabel} (
                      {count(summary.placedPersons, 'Person', 'Personen')})
                    </>
                  )}
                  {summary.poolPersons > 0 && <>; {count(summary.poolPersons, 'Person', 'Personen')} ohne Stelle im Pool 2</>}
                  {summary.capabilities > 0 && <>; Ziel-TOM mit {count(summary.capabilities, 'Funktionsblock', 'Funktionsblöcken')}</>}.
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
            <p className={`${HINT_TEXT} mt-1.5`}>
              Dateiname: {carveOutFileName(state.meta)} · Beim Öffnen entsteht ein neues Projekt mit leerem IST.
            </p>
          </section>
        </div>

        <div className="flex justify-end gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" className={BUTTON_SECONDARY} onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="submit"
            className={BUTTON_PRIMARY}
            disabled={summary === undefined || empty}
            title={empty ? 'Es gibt nichts zu übertragen: siehe Hinweise in der Vorschau' : undefined}
          >
            Übergangs-XML speichern
          </button>
        </div>
      </form>
    </dialog>
  )
}
