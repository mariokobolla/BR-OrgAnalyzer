import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, HINT_TEXT, INPUT, LABEL, RADIO_OPTION } from './ui.ts'

/** Person, die die Stelle übernehmen kann: die einer besetzten Stelle bzw. eine von mehreren auf einer geteilten Stelle. */
export interface FillCandidate {
  /** Eindeutig je Person: die Stellen-ID, bei einer geteilten Stelle mit Position der Person, z. B. „P003#1“ */
  key: string
  id: string
  /** Position der Person unter den Besetzungen der Stelle; nur bei einer geteilten Stelle gesetzt */
  occupantIndex?: number
  /** Stelle samt Person, z. B. „P005 Emil Probe [b10003] (Sachbearbeiter)“ */
  label: string
  /** Direkt unterstellte Stellen; sie rücken auf, wenn die bisherige Stelle entfällt */
  reports: number
  /** Personen, die auf der bisherigen Stelle bleiben (geteilte Stelle): Sie bleibt bestehen, der frei gewordene Anteil ist Teilvakanz */
  stays?: string
}

export interface FillChoice {
  sourceId: string
  /** Position der wechselnden Person unter den Besetzungen der bisherigen Stelle; nur bei einer geteilten Stelle gesetzt */
  occupantIndex?: number
  action: 'fill' | 'subordinate'
  /** Bisherige Stelle der Person als Vakanz erhalten (Nachbesetzung) statt sie zu streichen */
  backfill: boolean
}

interface FillVacancyDialogProps {
  /** Zielstelle, z. B. „P012 Senior Analyst (vakant)“ */
  targetLabel: string
  /** Die Zielstelle ist besetzt, hat aber freie Kapazität (Teilvakanz): Die Person kommt zu den übrigen hinzu */
  partial?: boolean
  candidates: readonly FillCandidate[]
  /** Beim Ziehen steht die Person fest (`FillCandidate.key`); ohne Angabe wird sie im Dialog gewählt (auch per Tastatur oder Touch) */
  presetKey?: string
  /** Ob die gezogene Person der Vakanz alternativ als Führungskraft zugeordnet werden darf */
  canSubordinate?: boolean
  onConfirm: (choice: FillChoice) => void
  onClose: () => void
}

const HINT = HINT_TEXT

const OPTION = RADIO_OPTION

export function FillVacancyDialog({
  targetLabel,
  partial = false,
  candidates,
  presetKey,
  canSubordinate = false,
  onConfirm,
  onClose,
}: FillVacancyDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [pickedKey, setPickedKey] = useState('')
  const [action, setAction] = useState<FillChoice['action']>('fill')
  const [backfill, setBackfill] = useState(true)
  const [filter, setFilter] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const picking = presetKey === undefined
  const query = filter.trim().toLocaleLowerCase('de')
  const visible = candidates.filter((candidate) => query === '' || candidate.label.toLocaleLowerCase('de').includes(query))
  // Eine durch die Suche ausgeblendete Person gilt nicht mehr als gewählt.
  const source = picking
    ? visible.find((candidate) => candidate.key === pickedKey)
    : candidates.find((candidate) => candidate.key === presetKey)
  const filling = picking || action === 'fill'

  const confirm = (candidate: FillCandidate) =>
    onConfirm({
      sourceId: candidate.id,
      ...(candidate.occupantIndex === undefined ? {} : { occupantIndex: candidate.occupantIndex }),
      action: filling ? 'fill' : 'subordinate',
      backfill,
    })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (source) confirm(source)
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby={`${id}-heading`}
      // Oben verankert statt zentriert: Wählt man eine Person, erscheint die Frage zur Nachbesetzung, und der Dialog wächst.
      // Zentriert spränge dabei die Liste nach oben, und ein Doppelklick träfe eine andere Person.
      className="mx-auto mt-[8vh] mb-auto max-h-[calc(100dvh-8vh-1rem)] w-[min(36rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50"
    >
      <form onSubmit={submit}>
        <h2 id={`${id}-heading`} className="border-b border-slate-200 px-5 py-3 text-base font-bold">
          {partial ? 'Teilvakanz besetzen' : 'Vakante Stelle besetzen'}
        </h2>

        <div className="space-y-4 px-5 py-4">
          <p className="text-sm text-slate-700">
            {partial ? 'Stelle mit freiem Anteil' : 'Vakante Stelle'}: <strong>{targetLabel}</strong>
          </p>
          {partial && (
            <p className={HINT}>
              Die Person kommt zu den bisherigen Besetzungen hinzu; sie erhält ihren Arbeitszeitanteil, höchstens den freien
              Anteil der Stelle.
            </p>
          )}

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
                value={source?.key ?? ''}
                onChange={(event) => setPickedKey(event.target.value)}
                // Ein Doppelklick auf eine Person der Liste übernimmt sie sofort (mit der vorgewählten Nachbesetzung). Nur die
                // gewählte Person zählt: Springt die Liste nach dem ersten Klick, trifft der zweite eine andere – dann nichts tun.
                onDoubleClick={(event) => {
                  const option = event.target
                  if (!(option instanceof HTMLOptionElement) || option.value !== source?.key) return
                  if (source) confirm(source)
                }}
                aria-describedby={`${id}-count`}
              >
                {visible.map((candidate) => (
                  <option key={candidate.key} value={candidate.key}>
                    {candidate.label}
                  </option>
                ))}
              </select>
              <p id={`${id}-count`} className={`${HINT} mt-1`}>
                {candidates.length === 0
                  ? 'Es gibt keine besetzte Stelle, deren Person die Stelle übernehmen könnte.'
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
                    Die Person wechselt auf die Stelle. Titel, Grade, Abteilung, Standort und Führungskraft der Stelle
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
                      : 'Nicht möglich: Die Person ist der Stelle bereits unterstellt oder ihr übergeordnet, oder sie teilt sich ihre Stelle mit anderen.'}
                  </span>
                </span>
              </label>
            </fieldset>
          )}

          {filling && source?.stays !== undefined && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-950 ring-1 ring-amber-300 ring-inset">
              Die bisherige Stelle {source.id} bleibt mit {source.stays} besetzt; der frei gewordene Anteil ist eine
              Teilvakanz (Ausschreibung § 93 BetrVG / Aufstockung § 9 TzBfG prüfen).
            </p>
          )}

          {filling && source && source.stays === undefined && (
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
