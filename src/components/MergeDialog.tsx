import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { CircleAlert, Info, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useI18n, type Messages } from '../i18n/index.ts'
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

type MergeItemTexts = Messages['transfer']['merge']['item']

const GROUPS: readonly { severity: MergeConflictSeverity; icon: LucideIcon; box: string }[] = [
  { severity: 'error', icon: CircleAlert, box: 'border-red-300 bg-red-50 text-red-900' },
  { severity: 'warning', icon: TriangleAlert, box: 'border-amber-300 bg-amber-50 text-amber-900' },
  { severity: 'info', icon: Info, box: 'border-slate-200 bg-slate-50 text-slate-700' },
]

function positions(text: MergeItemTexts, { replaced, changed, added, removed }: PositionChange): string {
  return text.positions(replaced, changed, added, removed)
}

/** Was mit dem Teilstand geschieht, in einem Satz. */
function actionText(text: MergeItemTexts, item: MergeItem): string {
  switch (item.action) {
    case 'replace':
      return item.parentId === null ? text.replace(item.label) : text.replaceUnder(item.label, item.parentId)
    case 'add':
      return item.parentId === null ? text.addTop(item.label) : text.addUnder(item.label, item.parentId)
    case 'remove':
      return text.remove(item.label)
    default:
      return text.skipped
  }
}

function ItemSummary({ item }: { item: MergeItem }) {
  const text = useI18n().t.transfer.merge.item
  const { capabilities, pool } = item
  return (
    <span className="mt-0.5 block space-y-0.5 text-xs text-slate-600">
      <span className="block font-semibold text-slate-800">{actionText(text, item)}</span>
      {item.action !== 'skipped' && (
        <>
          <span className="block">
            {text.targetAndCurrent(positions(text, item.soll), item.ist ? positions(text, item.ist) : text.currentUnchanged)}
          </span>
          <span className="block">
            {text.blocksAndPool(capabilities.replaced, capabilities.added, capabilities.removed, pool.added, pool.removed)}
          </span>
          {item.renumbered.length > 0 && (
            <span className="block">{text.renumbered(item.renumbered.map(([from, to]) => `${from} → ${to}`).join(', '))}</span>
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
  const { locale, t } = useI18n()
  const text = t.transfer.merge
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
        { updateIst, renumber, missingAnchor, labels: used.map((entry) => entry.name), locale },
      ),
    [master, used, updateIst, renumber, missingAnchor, locale],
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
          {text.title}
        </h2>

        <div className="max-h-[68vh] space-y-4 overflow-auto px-5 py-4">
          <p className="text-sm text-slate-700">{text.intro}</p>

          <fieldset>
            <legend className={LABEL}>{text.files(used.length, readable)}</legend>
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
            <legend className={LABEL}>{text.options.legend}</legend>
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={updateIst} onChange={(event) => setUpdateIst(event.target.checked)} />
              <span>
                {text.options.updateIst.label}
                <span className={HINT_TEXT}>{text.options.updateIst.hint}</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={renumber} onChange={(event) => setRenumber(event.target.checked)} />
              <span>
                {text.options.renumber.label}
                <span className={HINT_TEXT}>{text.options.renumber.hint}</span>
              </span>
            </label>
            <div role="radiogroup" aria-label={text.options.missingAnchor.label} className="space-y-1">
              <span className="block text-sm">{text.options.missingAnchor.question}</span>
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <input type="radio" name={`${id}-anchor`} checked={missingAnchor === 'root'} onChange={() => setMissingAnchor('root')} />
                {text.options.missingAnchor.root}
              </label>
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <input type="radio" name={`${id}-anchor`} checked={missingAnchor === 'skip'} onChange={() => setMissingAnchor('skip')} />
                {text.options.missingAnchor.skip}
              </label>
            </div>
          </fieldset>

          <div role="status" className={`rounded-md border px-3 py-2 text-sm ${plan.canApply ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-slate-300 bg-slate-50 text-slate-800'}`}>
            {used.length === 0 ? (
              <strong>{text.status.noFile}</strong>
            ) : plan.canApply ? (
              <>
                <strong>{text.status.readyLead}</strong> {text.status.ready(used.length, positions(text.item, total))}
              </>
            ) : errors > 0 ? (
              <>
                <strong>{text.status.blockedLead}</strong> {text.status.blocked(errors)}
              </>
            ) : (
              <>
                <strong>{text.status.nothingLead}</strong> {text.status.nothing}
              </>
            )}
          </div>

          {GROUPS.map(({ severity, icon: Icon, box }) => {
            const conflicts = plan.conflicts.filter((conflict) => conflict.severity === severity)
            if (conflicts.length === 0) return null
            const title = text.groups[severity]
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
            {t.common.cancel}
          </button>
          <button type="submit" className={BUTTON_PRIMARY} disabled={!plan.canApply}>
            {text.submit}
          </button>
        </div>
      </form>
    </dialog>
  )
}
