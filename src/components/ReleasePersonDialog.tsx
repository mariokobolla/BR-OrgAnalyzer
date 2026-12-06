import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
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
  /** `transfer`: Die Person kommt in Pool 2 (Übergang § 613a BGB) statt in Pool 1; ohne Wirkung bei `REMOVE` */
  onConfirm: (mode: ReleaseMode, transfer: boolean) => void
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
  onConfirm,
  onClose,
}: ReleasePersonDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [mode, setMode] = useState<ReleaseMode>('VACATE')
  const [transfer, setTransfer] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onConfirm(mode, mode !== 'REMOVE' && transfer)
  }

  const promotion =
    reports > 0
      ? `${reports} unterstellte ${reports === 1 ? 'Stelle rückt' : 'Stellen rücken'} zur nächsthöheren Führungskraft auf.`
      : ''
  const many = persons > 1
  const everyone = many ? 'alle Personen' : 'Person'
  const single = person !== undefined
  const target = many && !single ? 'Die Personen kommen' : 'Die Person kommt'

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby={`${id}-heading`}
      className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50"
    >
      <form onSubmit={submit}>
        <h2 id={`${id}-heading`} className="border-b border-slate-200 px-5 py-3 text-base font-bold">
          {single ? 'Person von geteilter Stelle lösen' : 'Besetzte Stelle entfernen'}
        </h2>

        <div className="space-y-4 px-5 py-4">
          <p className="text-sm text-slate-700">
            Stelle: <strong>{positionLabel}</strong>
          </p>
          {single && (
            <p className="text-sm text-slate-700">
              Person: <strong>{person}</strong>
            </p>
          )}

          <fieldset className="space-y-2">
            <legend className={LABEL}>Was soll geschehen?</legend>
            <label className={RADIO_OPTION}>
              <input
                type="radio"
                name={`${id}-mode`}
                className="mt-1"
                checked={mode === 'VACATE'}
                onChange={() => setMode('VACATE')}
              />
              <span className="font-semibold">
                {single
                  ? 'Nur diese Person von der Stelle lösen (Teilvakanz)'
                  : `Nur ${many ? 'Personen' : 'Person'} von Stelle lösen (Stelle wird vakant)`}
                <span className={HINT_TEXT}>
                  {single
                    ? `Die Stelle bleibt mit ${sharedWith} besetzt; der frei gewordene Anteil ist eine Teilvakanz (Ausschreibung § 93 BetrVG, Aufstockung § 9 TzBfG). Die Person kommt in den gewählten Pool.`
                    : `Die Kachel bleibt als vakante Stelle im Baum und wird zur Ausschreibung (§ 93) vorgemerkt. ${target} in den gewählten Pool.`}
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
                  Stelle streichen, {everyone} in den Pool verschieben
                  <span className={HINT_TEXT}>
                    Die Kachel wird gelöscht{promotion ? `; ${promotion}` : '.'} {target} in den gewählten Pool.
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
                {single
                  ? 'Diese Person komplett entfernen (z. B. Austritt/Rente)'
                  : `Stelle und ${many ? 'alle Personen' : 'Person'} komplett entfernen (z. B. Austritt/Rente)`}
                <span className={HINT_TEXT}>
                  {single
                    ? `Die Person kommt nicht in den Pool; die Stelle bleibt mit ${sharedWith} besetzt, der Anteil ist Teilvakanz. Im Vergleich gilt das als Wegfall.`
                    : `Wie bisheriges Löschen: Die Kachel wird gelöscht${promotion ? `; ${promotion}` : '.'} ${many ? 'Die Personen kommen' : 'Die Person kommt'} nicht in den Pool; im Vergleich gilt das als Wegfall.`}
                </span>
              </span>
            </label>
          </fieldset>

          <fieldset className="space-y-2" disabled={mode === 'REMOVE'}>
            <legend className={LABEL}>In welchen Pool {many && !single ? 'kommen die Personen' : 'kommt die Person'}?</legend>
            <label className={RADIO_OPTION}>
              <input
                type="radio"
                name={`${id}-pool`}
                className="mt-1"
                checked={mode !== 'REMOVE' && !transfer}
                onChange={() => setTransfer(false)}
              />
              <span className="font-semibold">
                Pool 1: Ohne Stelle / Verbleib ungeklärt (Alt-AG)
                <span className={HINT_TEXT}>
                  Zählt voll bei den Verbleibsanfragen (§ 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG).
                </span>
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
                In Pool 2 verschieben (Übergang § 613a BGB)
                <span className={HINT_TEXT}>
                  Übergang zum neuen Arbeitgeber: kein Personalabbau und keine Verbleibsanfrage. Ein Widerspruch (§ 613a Abs. 6 BGB)
                  führt die Person später zurück in Pool 1.
                </span>
              </span>
            </label>
          </fieldset>

          {external && (
            <p className="rounded-md bg-slate-100 px-3 py-2 text-xs text-slate-700">
              {single ? 'Die Person ist extern' : many ? 'Die Stelle ist extern besetzt' : 'Die Person ist extern'}: Externe zählen
              weder bei Verbleibsanfragen noch beim Personalabbau (§ 111 BetrVG).
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" className={BUTTON_SECONDARY} onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className={BUTTON_PRIMARY}>
            Übernehmen
          </button>
        </div>
      </form>
    </dialog>
  )
}
