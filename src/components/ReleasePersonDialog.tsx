import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useI18n } from '../i18n/index.ts'
import type { ReleaseMode } from '../utils/pool.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, HINT_TEXT, LABEL, RADIO_OPTION } from './ui.ts'

interface ReleasePersonDialogProps {
  /** Besetzte Stelle samt Person, z. B. „P005 Emil Probe [b10003] (Sachbearbeiter)“ */
  positionLabel: string
  /** Direkt unterstellte Stellen; sie rücken auf, wenn die Stelle entfällt */
  reports: number
  /** Externe zählen weder bei Verbleibsanfragen noch beim Personalabbau */
  external: boolean
  /** Personen auf der Stelle; mehr als eine bei einer geteilten Stelle (n:1) */
  persons?: number
  /**
   * Nur diese Person einer geteilten Stelle (Name, ggf. mit Personalnummer) soll sich lösen; ohne Angabe betrifft es die
   * Stelle mit allen Personen darauf. Streichen der Stelle steht dann nicht zur Wahl.
   */
  person?: string
  /** Personen, die bei `person` auf der Stelle bleiben */
  sharedWith?: string
  /**
   * Käufer-Niederlassung im Aufbau: Statt Pool 1 oder Pool 2 bleibt die Person im Übergang (Pool „Übergang ohne Stelle –
   * Zuordnung offen“); mit `canObject` (eine interne Person) lässt sich stattdessen ihr Widerspruch gegen den Übergang
   * erfassen, der bei der Bank SE wirkt.
   */
  acquirer?: { canObject: boolean }
  /**
   * `transfer`: Die Person kommt in Pool 2 (Übergang § 613a BGB) statt in Pool 1; ohne Wirkung bei `REMOVE`. Bei der
   * Käufer-Niederlassung im Aufbau (`acquirer`) ist `transfer` außer bei `REMOVE` immer true, und `objection` meldet die Wahl
   * „Widerspruch gegen den Übergang“; sonst fehlt `objection`.
   */
  onConfirm: (mode: ReleaseMode, transfer: boolean, objection?: boolean) => void
  onClose: () => void
}

/** Rückfrage beim Entfernen einer besetzten Stelle im SOLL: Was geschieht mit Stelle und Person? */
export function ReleasePersonDialog({
  positionLabel,
  reports,
  external,
  persons = 1,
  person,
  sharedWith,
  acquirer,
  onConfirm,
  onClose,
}: ReleasePersonDialogProps) {
  const { t } = useI18n()
  const text = t.pool.release
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [mode, setMode] = useState<ReleaseMode>('VACATE')
  const [transfer, setTransfer] = useState(false)
  const [objection, setObjection] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (acquirer) onConfirm(mode, mode !== 'REMOVE', mode !== 'REMOVE' && acquirer.canObject && objection)
    else onConfirm(mode, mode !== 'REMOVE' && transfer)
  }

  const promotion = reports > 0 ? t.pool.shared.promotion(reports) : ''
  const many = persons > 1
  const single = person !== undefined
  const stays = sharedWith ?? ''

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby={`${id}-heading`}
      className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50"
    >
      <form onSubmit={submit}>
        <h2 id={`${id}-heading`} className="border-b border-slate-200 px-5 py-3 text-base font-bold">
          {single ? text.headingPerson : text.headingPosition}
        </h2>

        <div className="space-y-4 px-5 py-4">
          <p className="text-sm text-slate-700">
            {text.position} <strong>{positionLabel}</strong>
          </p>
          {single && (
            <p className="text-sm text-slate-700">
              {t.pool.shared.person} <strong>{person}</strong>
            </p>
          )}

          <fieldset className="space-y-2">
            <legend className={LABEL}>{t.pool.shared.whatToDo}</legend>
            <label className={RADIO_OPTION}>
              <input
                type="radio"
                name={`${id}-mode`}
                className="mt-1"
                checked={mode === 'VACATE'}
                onChange={() => setMode('VACATE')}
              />
              <span className="font-semibold">
                {single ? text.vacate.single.label : many ? text.vacate.many.label : text.vacate.one.label}
                <span className={HINT_TEXT}>
                  {single ? text.vacate.single.hint(stays) : many ? text.vacate.many.hint : text.vacate.one.hint}
                </span>
              </span>
            </label>
            {!single && (
              <label className={RADIO_OPTION}>
                <input
                  type="radio"
                  name={`${id}-mode`}
                  className="mt-1"
                  checked={mode === 'DISSOLVE'}
                  onChange={() => setMode('DISSOLVE')}
                />
                <span className="font-semibold">
                  {many ? text.dissolve.many.label : text.dissolve.one.label}
                  <span className={HINT_TEXT}>
                    {many ? text.dissolve.many.hint(promotion) : text.dissolve.one.hint(promotion)}
                  </span>
                </span>
              </label>
            )}
            <label className={RADIO_OPTION}>
              <input
                type="radio"
                name={`${id}-mode`}
                className="mt-1"
                checked={mode === 'REMOVE'}
                onChange={() => setMode('REMOVE')}
              />
              <span className="font-semibold">
                {single ? text.remove.single.label : many ? text.remove.many.label : text.remove.one.label}
                <span className={HINT_TEXT}>
                  {single
                    ? text.remove.single.hint(stays)
                    : many
                      ? text.remove.many.hint(promotion)
                      : text.remove.one.hint(promotion)}
                </span>
              </span>
            </label>
          </fieldset>

          {acquirer ? (
            <fieldset className="space-y-2" disabled={mode === 'REMOVE'}>
              <legend className={LABEL}>{many && !single ? text.acquirer.question.many : text.acquirer.question.one}</legend>
              <label className={RADIO_OPTION}>
                <input
                  type="radio"
                  name={`${id}-acquirer`}
                  className="mt-1"
                  checked={mode !== 'REMOVE' && !objection}
                  onChange={() => setObjection(false)}
                />
                <span className="font-semibold">
                  {t.pool.names.acquirerPool}
                  <span className={HINT_TEXT}>{text.acquirer.stayHint}</span>
                </span>
              </label>
              {acquirer.canObject && (
                <label className={RADIO_OPTION}>
                  <input
                    type="radio"
                    name={`${id}-acquirer`}
                    className="mt-1"
                    checked={mode !== 'REMOVE' && objection}
                    onChange={() => setObjection(true)}
                  />
                  <span className="font-semibold">
                    {text.acquirer.object.label}
                    <span className={HINT_TEXT}>{text.acquirer.object.hint}</span>
                  </span>
                </label>
              )}
            </fieldset>
          ) : (
            <fieldset className="space-y-2" disabled={mode === 'REMOVE'}>
              <legend className={LABEL}>{many && !single ? text.poolQuestion.many : text.poolQuestion.one}</legend>
              <label className={RADIO_OPTION}>
                <input
                  type="radio"
                  name={`${id}-pool`}
                  className="mt-1"
                  checked={mode !== 'REMOVE' && !transfer}
                  onChange={() => setTransfer(false)}
                />
                <span className="font-semibold">
                  {t.pool.names.pool1}
                  <span className={HINT_TEXT}>{text.pool1Hint}</span>
                </span>
              </label>
              <label className={RADIO_OPTION}>
                <input
                  type="radio"
                  name={`${id}-pool`}
                  className="mt-1"
                  checked={mode !== 'REMOVE' && transfer}
                  onChange={() => setTransfer(true)}
                />
                <span className="font-semibold">
                  {text.pool2.label}
                  <span className={HINT_TEXT}>{text.pool2.hint}</span>
                </span>
              </label>
            </fieldset>
          )}

          {external && (
            <p className="rounded-md bg-slate-100 px-3 py-2 text-xs text-slate-700">
              {!single && many ? text.externalPosition : text.externalPerson}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" className={BUTTON_SECONDARY} onClick={onClose}>
            {t.common.cancel}
          </button>
          <button type="submit" className={BUTTON_PRIMARY}>
            {t.common.apply}
          </button>
        </div>
      </form>
    </dialog>
  )
}
