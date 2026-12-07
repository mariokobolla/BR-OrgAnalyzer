import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, HINT_TEXT, INPUT, LABEL } from './ui.ts'

/** Vakante Stelle, die die Person aus dem Pool übernehmen kann. */
export interface AssignCandidate {
  id: string
  /** Stelle mit Eckdaten, z. B. „P012 Senior Analyst (vakant) · G11 · FRA“ */
  label: string
}

interface PoolAssignDialogProps {
  /** Person aus dem Pool, z. B. „Emil Probe [b10003]“ */
  personLabel: string
  /** Bisherige Stelle der Person, z. B. „P005 Sachbearbeiter, Grade 9, FRA“ */
  formerPosition: string
  /** Vakanzen im SOLL; die bisherige Stelle der Person (sofern vakant) steht vorn */
  candidates: readonly AssignCandidate[]
  /** Vorgewählte Stelle: die bisherige Stelle der Person, wenn sie noch vakant ist */
  presetId?: string
  onConfirm: (targetId: string) => void
  onClose: () => void
}

/** Weist einer Person aus dem Mitarbeiter-Pool eine vakante Stelle zu – ohne Drag & Drop, auch per Tastatur oder Touch. */
export function PoolAssignDialog({
  personLabel,
  formerPosition,
  candidates,
  presetId,
  onConfirm,
  onClose,
}: PoolAssignDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [targetId, setTargetId] = useState(presetId ?? '')
  const [filter, setFilter] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const query = filter.trim().toLocaleLowerCase('de')
  const visible = candidates.filter((candidate) => query === '' || candidate.label.toLocaleLowerCase('de').includes(query))
  // Ist die gewählte Stelle durch die Suche ausgeblendet, gilt die erste sichtbare: So zeigt die Liste, was übernommen wird.
  const target = visible.find((candidate) => candidate.id === targetId) ?? visible[0]

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (target) onConfirm(target.id)
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby={`${id}-heading`}
      className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50"
    >
      <form onSubmit={submit}>
        <h2 id={`${id}-heading`} className="border-b border-slate-200 px-5 py-3 text-base font-bold">
          Stelle zuweisen
        </h2>

        <div className="space-y-4 px-5 py-4">
          <p className="text-sm text-slate-700">
            Person: <strong>{personLabel}</strong>
            <span className={HINT_TEXT}>Bisher: {formerPosition}</span>
          </p>

          <div>
            <label htmlFor={`${id}-filter`} className={LABEL}>
              Stelle suchen (vakant oder mit freiem Anteil)
            </label>
            <input
              id={`${id}-filter`}
              type="search"
              className={INPUT}
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="ID, Funktion, Standort oder Grade"
              autoComplete="off"
              spellCheck={false}
            />
            <label htmlFor={`${id}-target`} className={`${LABEL} mt-3`}>
              Vakante Stelle bzw. Teilvakanz
            </label>
            <select
              id={`${id}-target`}
              className={INPUT}
              size={Math.min(8, Math.max(3, visible.length))}
              value={target?.id ?? ''}
              onChange={(event) => setTargetId(event.target.value)}
              // Ein Doppelklick auf die gewählte Stelle der Liste übernimmt sie sofort.
              onDoubleClick={(event) => {
                const option = event.target
                if (!(option instanceof HTMLOptionElement) || option.value !== target?.id) return
                onConfirm(target.id)
              }}
              aria-describedby={`${id}-count`}
            >
              {visible.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.label}
                </option>
              ))}
            </select>
            <p id={`${id}-count`} className={`${HINT_TEXT} mt-1`}>
              {candidates.length === 0
                ? 'Im SOLL gibt es keine Stelle mit freier Kapazität.'
                : `${visible.length} von ${candidates.length} Stellen mit freier Kapazität`}
            </p>
          </div>

          <p className={HINT_TEXT}>
            Die Person wechselt auf die Stelle und verlässt den Pool. Titel, Grade, Abteilung, Standort und Führungskraft
            der Stelle bleiben, denn das ist die ausgeschriebene Stelle. Bei einer Teilvakanz kommt die Person zu den
            übrigen Besetzungen hinzu; sie erhält ihren Arbeitszeitanteil, höchstens den freien Anteil.
          </p>
        </div>

        <div className="flex justify-end gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" className={BUTTON_SECONDARY} onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className={BUTTON_PRIMARY} disabled={!target}>
            Übernehmen
          </button>
        </div>
      </form>
    </dialog>
  )
}
