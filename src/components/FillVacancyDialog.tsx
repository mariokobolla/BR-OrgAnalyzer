import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, INPUT, LABEL } from './ui.ts'

/** Besetzte Stelle, deren Person die Vakanz übernehmen kann. */
export interface FillCandidate {
  id: string
  /** Stelle samt Person, z. B. „P005 Emil Probe [b10003] (Sachbearbeiter)“ */
  label: string
  /** Direkt unterstellte Stellen; sie rücken auf, wenn die bisherige Stelle entfällt */
  reports: number
}

export interface FillChoice {
  sourceId: string
  action: 'fill' | 'subordinate'
  /** Bisherige Stelle der Person als Vakanz erhalten (Nachbesetzung) statt sie zu streichen */
  backfill: boolean
}

interface FillVacancyDialogProps {
  /** Vakante Zielstelle, z. B. „P012 Senior Analyst (vakant)“ */
  targetLabel: string
  candidates: readonly FillCandidate[]
  /** Beim Ziehen steht die Person fest; ohne Angabe wird sie im Dialog gewählt (auch per Tastatur oder Touch) */
  presetSourceId?: string
  /** Ob die gezogene Person der Vakanz alternativ als Führungskraft zugeordnet werden darf */
  canSubordinate?: boolean
  onConfirm: (choice: FillChoice) => void
  onClose: () => void
}

const HINT = 'block text-xs font-normal text-slate-500'

const OPTION =
  'flex cursor-pointer items-start gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm ' +
  'has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50'

export function FillVacancyDialog({
  targetLabel,
  candidates,
  presetSourceId,
  canSubordinate = false,
  onConfirm,
  onClose,
}: FillVacancyDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [sourceId, setSourceId] = useState('')
  const [action, setAction] = useState<FillChoice['action']>('fill')
  const [backfill, setBackfill] = useState(true)
  const [filter, setFilter] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const picking = presetSourceId === undefined
  const query = filter.trim().toLocaleLowerCase('de')
  const visible = candidates.filter((candidate) => query === '' || candidate.label.toLocaleLowerCase('de').includes(query))
  // Eine durch die Suche ausgeblendete Person gilt nicht mehr als gewählt.
  const source = picking
    ? visible.find((candidate) => candidate.id === sourceId)
    : candidates.find((candidate) => candidate.id === presetSourceId)
  const filling = picking || action === 'fill'

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (source) onConfirm({ sourceId: source.id, action: filling ? 'fill' : 'subordinate', backfill })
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
          Vakante Stelle besetzen
        </h2>

        <div className="space-y-4 px-5 py-4">
          <p className="text-sm text-slate-700">
            Vakante Stelle: <strong>{targetLabel}</strong>
          </p>

          {picking ? (
            <div>
              <label htmlFor={`${id}-filter`} className={LABEL}>
                Person suchen
              </label>
              <input
                id={`${id}-filter`}
                type="search"
                className={INPUT}
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder="Name, Personalnummer, ID oder Funktion"
                autoComplete="off"
                spellCheck={false}
              />
              <label htmlFor={`${id}-person`} className={`${LABEL} mt-3`}>
                Person (besetzte Stelle)
              </label>
              <select
                id={`${id}-person`}
                className={INPUT}
                size={Math.min(8, Math.max(3, visible.length))}
                value={source?.id ?? ''}
                onChange={(event) => setSourceId(event.target.value)}
                aria-describedby={`${id}-count`}
              >
                {visible.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.label}
                  </option>
                ))}
              </select>
              <p id={`${id}-count`} className={`${HINT} mt-1`}>
                {candidates.length === 0
                  ? 'Es gibt keine besetzte Stelle, deren Person die Vakanz übernehmen könnte.'
                  : `${visible.length} von ${candidates.length} Personen`}
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-700">
              Person: <strong>{source?.label}</strong>
            </p>
          )}

          {!picking && (
            <fieldset className="space-y-2">
              <legend className={LABEL}>Was soll geschehen?</legend>
              <label className={OPTION}>
                <input
                  type="radio"
                  name={`${id}-action`}
                  className="mt-1"
                  checked={action === 'fill'}
                  onChange={() => setAction('fill')}
                />
                <span className="font-semibold">
                  Stelle besetzen (empfohlen)
                  <span className={HINT}>
                    Die Person wechselt auf die Vakanz. Titel, Grade, Abteilung, Standort und Führungskraft der Stelle
                    bleiben.
                  </span>
                </span>
              </label>
              <label className={OPTION}>
                <input
                  type="radio"
                  name={`${id}-action`}
                  className="mt-1"
                  checked={action === 'subordinate'}
                  disabled={!canSubordinate}
                  onChange={() => setAction('subordinate')}
                />
                <span className="font-semibold">
                  Als Führungskraft unterstellen
                  <span className={HINT}>
                    {canSubordinate
                      ? 'Die Person wird der vakanten Stelle unterstellt; die Vakanz bleibt bestehen.'
                      : 'Nicht möglich: Die Person ist der Vakanz bereits unterstellt oder ihr übergeordnet.'}
                  </span>
                </span>
              </label>
            </fieldset>
          )}

          {filling && source && (
            <fieldset className="space-y-2">
              <legend className={LABEL}>Bisherige Stelle {source.id} nachbesetzen?</legend>
              <label className={OPTION}>
                <input
                  type="radio"
                  name={`${id}-backfill`}
                  className="mt-1"
                  checked={backfill}
                  onChange={() => setBackfill(true)}
                />
                <span className="font-semibold">
                  Ja, als vakant markieren
                  <span className={HINT}>Die Stelle bleibt bestehen und wird zur Ausschreibung (§ 93) vorgemerkt.</span>
                </span>
              </label>
              <label className={OPTION}>
                <input
                  type="radio"
                  name={`${id}-backfill`}
                  className="mt-1"
                  checked={!backfill}
                  onChange={() => setBackfill(false)}
                />
                <span className="font-semibold">
                  Nein, Stelle entfällt
                  <span className={HINT}>
                    {source.reports > 0
                      ? `Die Stelle wird entfernt; ${source.reports} unterstellte ${source.reports === 1 ? 'Stelle rückt' : 'Stellen rücken'} zur nächsthöheren Führungskraft auf.`
                      : 'Die Stelle wird aus dem SOLL entfernt.'}
                  </span>
                </span>
              </label>
            </fieldset>
          )}
        </div>

        <div className="flex justify-end gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" className={BUTTON_SECONDARY} onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className={BUTTON_PRIMARY} disabled={!source}>
            Übernehmen
          </button>
        </div>
      </form>
    </dialog>
  )
}
