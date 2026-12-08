import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useI18n } from '../i18n/index.ts'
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
  const { t } = useI18n()
  const text = t.pool.fill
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
          {partial ? text.headingPartial : text.headingVacant}
        </h2>

        <div className="space-y-4 px-5 py-4">
          <p className="text-sm text-slate-700">
            {partial ? text.targetPartial : text.targetVacant} <strong>{targetLabel}</strong>
          </p>
          {partial && <p className={HINT}>{text.partialHint}</p>}

          {picking ? (
            <div>
              <label htmlFor={`${id}-filter`} className={LABEL}>
                {text.searchLabel}
              </label>
              <input
                id={`${id}-filter`}
                type="search"
                className={INPUT}
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder={text.searchPlaceholder}
                autoComplete="off"
                spellCheck={false}
              />
              <label htmlFor={`${id}-person`} className={`${LABEL} mt-3`}>
                {text.listLabel}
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
                {candidates.length === 0 ? text.none : text.count(visible.length, candidates.length)}
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-700">
              {t.pool.shared.person} <strong>{source?.label}</strong>
            </p>
          )}

          {!picking && (
            <fieldset className="space-y-2">
              <legend className={LABEL}>{t.pool.shared.whatToDo}</legend>
              <label className={OPTION}>
                <input
                  type="radio"
                  name={`${id}-action`}
                  className="mt-1"
                  checked={action === 'fill'}
                  onChange={() => setAction('fill')}
                />
                <span className="font-semibold">
                  {text.fillOption.label}
                  <span className={HINT}>{text.fillOption.hint}</span>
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
                  {text.subordinateOption.label}
                  <span className={HINT}>
                    {canSubordinate ? text.subordinateOption.hint : text.subordinateOption.notPossible}
                  </span>
                </span>
              </label>
            </fieldset>
          )}

          {filling && source?.stays !== undefined && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-950 ring-1 ring-amber-300 ring-inset">
              {text.stays(source.id, source.stays)}
            </p>
          )}

          {filling && source && source.stays === undefined && (
            <fieldset className="space-y-2">
              <legend className={LABEL}>{text.backfillQuestion(source.id)}</legend>
              <label className={OPTION}>
                <input
                  type="radio"
                  name={`${id}-backfill`}
                  className="mt-1"
                  checked={backfill}
                  onChange={() => setBackfill(true)}
                />
                <span className="font-semibold">
                  {text.backfillYes.label}
                  <span className={HINT}>{text.backfillYes.hint}</span>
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
                  {text.backfillNo.label}
                  <span className={HINT}>
                    {source.reports > 0
                      ? text.backfillNo.hintReports(t.pool.shared.promotion(source.reports))
                      : text.backfillNo.hint}
                  </span>
                </span>
              </label>
            </fieldset>
          )}
        </div>

        <div className="flex justify-end gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" className={BUTTON_SECONDARY} onClick={onClose}>
            {t.common.cancel}
          </button>
          <button type="submit" className={BUTTON_PRIMARY} disabled={!source}>
            {t.common.apply}
          </button>
        </div>
      </form>
    </dialog>
  )
}
