import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { listSplitCandidates, splitLevelSizes } from '../utils/xmlMerge.ts'
import type { XmlBoardState } from '../utils/xmlSerialization.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, HINT_TEXT, INPUT, LABEL } from './ui.ts'

interface SplitDialogProps {
  /** Der Gesamtstand, der zerlegt wird */
  state: XmlBoardState
  /** Die gewählten Wurzeln: Je eine Teil-XML-Datei */
  onConfirm: (rootIds: string[]) => void
  onClose: () => void
}

const EMPTY: ReadonlySet<string> = new Set()

/** Die erste Ebene mit mehreren Teilbäumen; sonst die oberste. */
function defaultLevel(sizes: readonly number[]): number {
  const index = sizes.findIndex((size) => size > 1)
  return index === -1 ? 1 : index + 1
}

/**
 * „Nach Bereichen/Abteilungen zerlegen“: Der Gesamtstand lässt sich ebenenweise in Teilbäume zerlegen, je gewähltem
 * Teilbaum eine Teil-XML-Datei. So bearbeiten mehrere Personen ihren Bereich unabhängig, bevor alles wieder zusammenläuft.
 */
export function SplitDialog({ state, onConfirm, onClose }: SplitDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()
  const sizes = useMemo(() => splitLevelSizes(state), [state])
  const [level, setLevel] = useState(() => defaultLevel(sizes))
  /** Abgewählte Wurzeln einer Ebene; standardmäßig sind alle gewählt */
  const [unchecked, setUnchecked] = useState<{ level: number; ids: ReadonlySet<string> }>({ level, ids: EMPTY })

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const candidates = useMemo(() => (sizes.length === 0 ? [] : listSplitCandidates(state, level)), [state, level, sizes.length])
  const off = unchecked.level === level ? unchecked.ids : EMPTY
  const selected = candidates.filter((candidate) => !off.has(candidate.rootId))

  const toggle = (rootId: string) => {
    const next = new Set(off)
    if (!next.delete(rootId)) next.add(rootId)
    setUnchecked({ level, ids: next })
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby={`${id}-heading`}
      className="m-auto w-[min(44rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (selected.length > 0) onConfirm(selected.map((candidate) => candidate.rootId))
        }}
      >
        <h2 id={`${id}-heading`} className="border-b border-slate-200 px-5 py-3 text-base font-bold">
          Nach Bereichen/Abteilungen zerlegen
        </h2>

        <div className="space-y-4 px-5 py-4">
          {sizes.length === 0 ? (
            <p className="text-sm text-slate-700">
              Es gibt keine Stelle mit Unterstellten: Es lässt sich nichts zerlegen. Einen einzelnen Teilbaum speichert
              „Fokus-Teilbaum speichern“.
            </p>
          ) : (
            <>
              <p className="text-sm text-slate-700">
                Je gewähltem Teilbaum entsteht eine Teil-XML-Datei mit IST, SOLL, den zugehörigen Funktionsblöcken und den
                Personen im Pool. Der Gesamtstand bleibt unverändert; die Teile lassen sich später mit „Teil-XML
                zusammenführen“ wieder einfügen.
              </p>

              <div>
                <label htmlFor={`${id}-level`} className={LABEL}>
                  Ebene im Organigramm
                </label>
                <select
                  id={`${id}-level`}
                  className={INPUT}
                  value={level}
                  onChange={(event) => setLevel(Number(event.target.value))}
                >
                  {sizes.map((size, index) => (
                    <option key={index} value={index + 1}>
                      Ebene {index + 1}
                      {index === 0 ? ' (oberste Ebene)' : ''} – {size} {size === 1 ? 'Teilbaum' : 'Teilbäume'}
                    </option>
                  ))}
                </select>
                <p className={`${HINT_TEXT} mt-1`}>
                  Stellen oberhalb der gewählten Ebene gehören zu keinem Teilstand und bleiben im Gesamtstand.
                </p>
              </div>

              <fieldset>
                <legend className={LABEL}>Teilbäume ({selected.length} von {candidates.length} gewählt)</legend>
                <div className="mb-1.5 flex gap-2">
                  <button
                    type="button"
                    className="cursor-pointer text-xs font-medium text-blue-800 underline-offset-2 hover:underline"
                    onClick={() => setUnchecked({ level, ids: EMPTY })}
                  >
                    Alle wählen
                  </button>
                  <button
                    type="button"
                    className="cursor-pointer text-xs font-medium text-blue-800 underline-offset-2 hover:underline"
                    onClick={() => setUnchecked({ level, ids: new Set(candidates.map((candidate) => candidate.rootId)) })}
                  >
                    Keinen wählen
                  </button>
                </div>
                <ul className="max-h-72 space-y-1 overflow-auto rounded-md border border-slate-200 p-1.5">
                  {candidates.map((candidate) => {
                    const details = [
                      candidate.department,
                      `${candidate.sollPositions} Stellen im SOLL${candidate.istPositions === candidate.sollPositions ? '' : ` (IST: ${candidate.istPositions})`}`,
                      candidate.capabilities > 0 ? `${candidate.capabilities} Funktionsblöcke` : '',
                      candidate.poolPersons > 0 ? `${candidate.poolPersons} im Pool` : '',
                    ].filter(Boolean)
                    return (
                      <li key={candidate.rootId}>
                        <label className="flex cursor-pointer items-start gap-2 rounded px-1.5 py-1 text-sm hover:bg-slate-50">
                          <input
                            type="checkbox"
                            className="mt-1"
                            checked={!off.has(candidate.rootId)}
                            onChange={() => toggle(candidate.rootId)}
                          />
                          <span>
                            <span className="font-medium">{candidate.label}</span>
                            <span className={HINT_TEXT}>{details.join(' · ')}</span>
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
              </fieldset>

              <p className={HINT_TEXT}>
                Der Dateiname lautet „BR-OrgBoard_Teil_&lt;Abteilung&gt;_&lt;Datum&gt;.xml“. Der Browser lädt mehrere
                Dateien nacheinander herunter und fragt eventuell einmalig, ob das erlaubt ist.
              </p>
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" className={BUTTON_SECONDARY} onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className={BUTTON_PRIMARY} disabled={selected.length === 0}>
            {selected.length === 1 ? '1 Teil-XML speichern' : `${selected.length} Teil-XML speichern`}
          </button>
        </div>
      </form>
    </dialog>
  )
}
