import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { CircleAlert, Info, TriangleAlert, type LucideIcon } from 'lucide-react'
import {
  planXmlMerge,
  type MergeConflictSeverity,
  type MergeItem,
  type PositionChange,
  type XmlMergePlan,
} from '../utils/xmlMerge.ts'
import type { XmlBoardState } from '../utils/xmlSerialization.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, HINT_TEXT, LABEL } from './ui.ts'

/** Eine gewählte Datei: der gelesene Teilstand oder der Grund, warum sie sich nicht lesen ließ. */
export interface MergeFile {
  name: string
  state?: XmlBoardState
  error?: string
}

interface MergeDialogProps {
  /** Der aktuelle Stand, in den die Teilstände zurückgeführt werden */
  master: XmlBoardState
  files: readonly MergeFile[]
  /** Übernimmt den geprüften Plan; nur möglich, wenn er keinen Fehler enthält */
  onConfirm: (plan: XmlMergePlan) => void
  onClose: () => void
}

const GROUPS: readonly { severity: MergeConflictSeverity; title: string; icon: LucideIcon; box: string }[] = [
  { severity: 'error', title: 'Fehler: So lässt sich nicht zusammenführen', icon: CircleAlert, box: 'border-red-300 bg-red-50 text-red-900' },
  { severity: 'warning', title: 'Warnungen', icon: TriangleAlert, box: 'border-amber-300 bg-amber-50 text-amber-900' },
  { severity: 'info', title: 'Hinweise', icon: Info, box: 'border-slate-200 bg-slate-50 text-slate-700' },
]

function positions({ replaced, changed, added, removed }: PositionChange): string {
  return `${replaced} Stellen übernommen (davon ${changed} geändert), ${added} neu, ${removed} entfallen`
}

/** Was mit dem Teilstand geschieht, in einem Satz. */
function actionText(item: MergeItem): string {
  switch (item.action) {
    case 'replace':
      return `Ersetzt den Teilbaum ${item.label}${item.parentId === null ? '' : ` (unter ${item.parentId})`}`
    case 'add':
      return `Hängt den neuen Teilbaum ${item.label} ${item.parentId === null ? 'auf oberster Ebene' : `unter ${item.parentId}`} ein`
    case 'remove':
      return `Entfernt den Teilbaum ${item.label}`
    default:
      return 'Wird nicht übernommen'
  }
}

function ItemSummary({ item }: { item: MergeItem }) {
  const { capabilities, pool } = item
  return (
    <span className="mt-0.5 block space-y-0.5 text-xs text-slate-600">
      <span className="block font-semibold text-slate-800">{actionText(item)}</span>
      {item.action !== 'skipped' && (
        <>
          <span className="block">
            SOLL: {positions(item.soll)} · IST: {item.ist ? positions(item.ist) : 'bleibt unverändert'}
          </span>
          <span className="block">
            Funktionsblöcke: {capabilities.replaced} ersetzt, {capabilities.added} neu, {capabilities.removed} entfallen · Pool:{' '}
            {pool.added} hinzu, {pool.removed} entfallen
          </span>
          {item.renumbered.length > 0 && (
            <span className="block">Neu vergebene Stellen-Kennungen: {item.renumbered.map(([from, to]) => `${from} → ${to}`).join(', ')}</span>
          )}
        </>
      )}
    </span>
  )
}

/**
 * Zusammenführen mehrerer Teil-XML-Dateien in den aktuellen Stand: Der Dialog plant zuerst (ohne etwas zu ändern) und
 * zeigt, was ersetzt oder hinzugefügt wird und welche Konflikte erkannt wurden. Erst „Zusammenführen“ übernimmt den
 * Plan; das Board nimmt es in einem einzigen Schritt über „Rückgängig“ zurück.
 */
export function MergeDialog({ master, files, onConfirm, onClose }: MergeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()
  /** Abgewählte Dateien (Position in `files`) */
  const [excluded, setExcluded] = useState<ReadonlySet<number>>(new Set())
  const [updateIst, setUpdateIst] = useState(false)
  const [renumber, setRenumber] = useState(true)
  const [missingAnchor, setMissingAnchor] = useState<'root' | 'skip'>('root')

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    // Sonst bekäme der Rollbereich den Anfangsfokus: lieber die erste Auswahl bzw. „Abbrechen“.
    dialog.querySelector<HTMLElement>('input:not(:disabled), button:not(:disabled)')?.focus()
  }, [])

  const used = useMemo(
    () => files.flatMap((file, index) => (file.state && !excluded.has(index) ? [{ index, name: file.name, state: file.state }] : [])),
    [files, excluded],
  )
  const plan = useMemo(
    () =>
      planXmlMerge(
        master,
        used.map((entry) => entry.state),
        { updateIst, renumber, missingAnchor, labels: used.map((entry) => entry.name) },
      ),
    [master, used, updateIst, renumber, missingAnchor],
  )
  const itemOf = new Map(used.map((entry, position) => [entry.index, plan.items[position]]))

  const errors = plan.conflicts.filter((conflict) => conflict.severity === 'error').length
  const total = plan.items.reduce(
    (sum, item) => ({
      replaced: sum.replaced + item.soll.replaced,
      changed: sum.changed + item.soll.changed,
      added: sum.added + item.soll.added,
      removed: sum.removed + item.soll.removed,
    }),
    { replaced: 0, changed: 0, added: 0, removed: 0 },
  )
  const readable = files.filter((file) => file.state).length

  const toggle = (index: number) => {
    const next = new Set(excluded)
    if (!next.delete(index)) next.add(index)
    setExcluded(next)
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby={`${id}-heading`}
      className="m-auto w-[min(52rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (plan.canApply) onConfirm(plan)
        }}
      >
        <h2 id={`${id}-heading`} className="border-b border-slate-200 px-5 py-3 text-base font-bold">
          Teil-XML zusammenführen (Merge)
        </h2>

        <div className="max-h-[68vh] space-y-4 overflow-auto px-5 py-4">
          <p className="text-sm text-slate-700">
            Jeder Teilstand ersetzt den Teilbaum seiner Wurzel im aktuellen Stand; andere Abteilungen bleiben unberührt.
            Übernommen wird erst mit „Zusammenführen“; „Rückgängig“ nimmt es in einem Schritt zurück.
          </p>

          <fieldset>
            <legend className={LABEL}>Dateien ({used.length} von {readable} lesbaren gewählt)</legend>
            <ul className="space-y-2">
              {files.map((file, index) => {
                const item = itemOf.get(index)
                return (
                  <li
                    key={index}
                    className={`rounded-md border px-3 py-2 ${file.error ? 'border-red-300 bg-red-50' : excluded.has(index) ? 'border-slate-200 bg-slate-50 opacity-70' : 'border-slate-200'}`}
                  >
                    <label className="flex cursor-pointer items-start gap-2 text-sm has-[:disabled]:cursor-default">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={file.state !== undefined && !excluded.has(index)}
                        disabled={file.state === undefined}
                        onChange={() => toggle(index)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="font-medium break-all">{file.name}</span>
                        {file.error && <span className="block text-xs text-red-800">{file.error}</span>}
                        {item && <ItemSummary item={item} />}
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className={LABEL}>Optionen</legend>
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={updateIst} onChange={(event) => setUpdateIst(event.target.checked)} />
              <span>
                Auch das IST der Teilbäume ersetzen
                <span className={HINT_TEXT}>
                  Standard: Nur das SOLL (die Planung) wird ersetzt, das IST bleibt. Ein neuer Teilbaum bringt sein IST immer
                  mit.
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={renumber} onChange={(event) => setRenumber(event.target.checked)} />
              <span>
                Kollidierende neue Stellen-Kennungen automatisch neu vergeben
                <span className={HINT_TEXT}>
                  Teilstände zählen neue Kennungen oft unabhängig voneinander weiter, so dass dieselbe Kennung zweimal
                  entsteht. Ohne diese Option gilt das als Fehler.
                </span>
              </span>
            </label>
            <div role="radiogroup" aria-label="Fehlende Führungskraft im aktuellen Stand" className="space-y-1">
              <span className="block text-sm">Fehlt die Führungskraft eines neuen Teilbaums im aktuellen Stand (z. B. gelöscht):</span>
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <input type="radio" name={`${id}-anchor`} checked={missingAnchor === 'root'} onChange={() => setMissingAnchor('root')} />
                Teilbaum auf oberster Ebene einhängen (mit Warnung)
              </label>
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <input type="radio" name={`${id}-anchor`} checked={missingAnchor === 'skip'} onChange={() => setMissingAnchor('skip')} />
                Teilbaum überspringen
              </label>
            </div>
          </fieldset>

          <div role="status" className={`rounded-md border px-3 py-2 text-sm ${plan.canApply ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-slate-300 bg-slate-50 text-slate-800'}`}>
            {used.length === 0 ? (
              <strong>Es ist keine Datei gewählt.</strong>
            ) : plan.canApply ? (
              <>
                <strong>Bereit zum Zusammenführen:</strong> {used.length} {used.length === 1 ? 'Teilstand' : 'Teilstände'}. SOLL:{' '}
                {positions(total)}.
              </>
            ) : errors > 0 ? (
              <>
                <strong>Das Zusammenführen ist nicht möglich:</strong> {errors} Fehler, siehe unten. Die Dateien oder
                Optionen anpassen, bis kein Fehler mehr bleibt.
              </>
            ) : (
              <>
                <strong>Es gibt nichts zu übernehmen:</strong> Alle gewählten Teilstände werden übersprungen.
              </>
            )}
          </div>

          {GROUPS.map(({ severity, title, icon: Icon, box }) => {
            const conflicts = plan.conflicts.filter((conflict) => conflict.severity === severity)
            if (conflicts.length === 0) return null
            return (
              <section key={severity} aria-label={title} className={`rounded-md border px-3 py-2 ${box}`}>
                <h3 className="flex items-center gap-1.5 text-sm font-bold">
                  <Icon size={15} aria-hidden />
                  {title} ({conflicts.length})
                </h3>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                  {conflicts.map((conflict, index) => (
                    <li key={index}>{conflict.message}</li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>

        <div className="flex justify-end gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" className={BUTTON_SECONDARY} onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className={BUTTON_PRIMARY} disabled={!plan.canApply}>
            Zusammenführen
          </button>
        </div>
      </form>
    </dialog>
  )
}
