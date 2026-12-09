import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Trash2, UserMinus } from 'lucide-react'
import { formatFteFor, useI18n } from '../i18n/index.ts'
import type { Departure, DepartureReason } from '../types.ts'
import {
  DEPARTURE_REASONS,
  departureReasonLabel,
  dispositionLabel,
  type PersonBalance,
} from '../utils/personBalance.ts'
import { NONE, departureCandidates, departureFromLink, useShowMore } from './cockpitView.ts'
import { ShowMoreBar } from './CockpitParts.tsx'
import { BUTTON_SMALL, INPUT, LABEL } from './ui.ts'

/** So viele Vorschläge und Treffer nennt die Suche höchstens; weitere Treffer verlangen eine engere Suche. */
const CANDIDATE_LIMIT = 8

/** Einträge der Liste, bevor „Weitere anzeigen“ erscheint; bei einem großen Abbau kommen hunderte Ausscheidende zusammen. */
const LIST_PAGE = 50

const CELL = 'px-2 py-1.5 align-top'

export interface DeparturesPanelProps {
  /** Erfasste Ausscheidende in der Reihenfolge des Datenstands; der Index adressiert den Eintrag bei Änderung und Entfernen */
  departures: readonly Departure[]
  /** Personenbilanz: Ihre Köpfe (`links`) lassen sich als ausscheidend erfassen, die Köpfe ohne Zuordnung stehen vorn */
  persons: PersonBalance
  /** Erfasst einen Kopf des IST als ausscheidend (Rente, Altersteilzeit, Aufhebungsvertrag …) */
  onAdd: (departure: Departure) => void
  /** Ändert Grund oder Anmerkung eines Eintrags; Anmerkungen werden erst beim Verlassen des Felds gemeldet */
  onUpdate: (index: number, patch: Partial<Departure>) => void
  onRemove: (index: number) => void
}

interface NoteFieldProps {
  value: string
  label: string
  placeholder: string
  onCommit: (value: string) => void
}

/** Eingabefeld, das seine Eingabe erst beim Verlassen oder mit Enter meldet: Ein Tippen erzeugt so nur einen Schritt für „Rückgängig“. */
function NoteField({ value, label, placeholder, onCommit }: NoteFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft)
    setDraft(null)
  }
  return (
    <input
      className={INPUT}
      aria-label={label}
      placeholder={placeholder}
      value={draft ?? value}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        commit()
      }}
    />
  )
}

interface ReasonSelectProps {
  value: DepartureReason
  label?: string
  id?: string
  onChange: (reason: DepartureReason) => void
}

function ReasonSelect({ value, label, id, onChange }: ReasonSelectProps) {
  const { locale } = useI18n()
  return (
    <select
      id={id}
      className={`${INPUT} cursor-pointer`}
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value as DepartureReason)}
    >
      {DEPARTURE_REASONS.map((reason) => (
        <option key={reason} value={reason}>
          {departureReasonLabel(reason, locale)}
        </option>
      ))}
    </select>
  )
}

/** Reales Ausscheiden: Liste der erfassten Ausscheidenden und das Erfassen weiterer Köpfe des IST (Suche mit Vorschlägen). */
export function DeparturesPanel({ departures, persons, onAdd, onUpdate, onRemove }: DeparturesPanelProps) {
  const { locale, t } = useI18n()
  const text = t.cockpit.departures
  const id = useId()
  const [query, setQuery] = useState('')
  const [reason, setReason] = useState<DepartureReason>('other')
  const [note, setNote] = useState('')
  const deferred = useDeferredValue(query)
  const candidates = useMemo(() => departureCandidates(persons.links, deferred, CANDIDATE_LIMIT), [persons.links, deferred])
  const page = useShowMore(departures.length, LIST_PAGE, 'list')

  // Nach dem Entfernen wandert der Fokus zur Schaltfläche des nächsten Eintrags, ohne Einträge zum Suchfeld.
  const removeButtons = useRef<(HTMLButtonElement | null)[]>([])
  const searchField = useRef<HTMLInputElement>(null)
  const focusAfterRemove = useRef<number | null>(null)
  useEffect(() => {
    const index = focusAfterRemove.current
    if (index === null) return
    focusAfterRemove.current = null
    const buttons = removeButtons.current.filter((element): element is HTMLButtonElement => element !== null)
    ;(buttons[Math.min(index, buttons.length - 1)] ?? searchField.current)?.focus()
  }, [departures])

  const nameOf = (departure: Departure) => departure.name.trim() || (departure.personnelNumber ?? '').trim() || text.list.unnamed

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-600">{text.intro}</p>

      <fieldset className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
        <legend className="px-1 text-xs font-semibold text-slate-700">{text.add.legend}</legend>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,2fr)]">
          <div>
            <label htmlFor={`${id}-search`} className={LABEL}>
              {text.add.search.label}
            </label>
            <input
              id={`${id}-search`}
              ref={searchField}
              type="search"
              className={INPUT}
              value={query}
              placeholder={text.add.search.placeholder}
              autoComplete="off"
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor={`${id}-reason`} className={LABEL}>
              {text.add.reason}
            </label>
            <ReasonSelect id={`${id}-reason`} value={reason} onChange={setReason} />
          </div>
          <div>
            <label htmlFor={`${id}-note`} className={LABEL}>
              {text.add.note.label}
            </label>
            <input
              id={`${id}-note`}
              className={INPUT}
              value={note}
              placeholder={text.add.note.placeholder}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
        </div>

        {candidates.items.length === 0 ? (
          <p role="status" className="text-xs text-slate-600">
            {candidates.suggestions ? text.add.hint : text.add.none}
          </p>
        ) : (
          <>
            <p role="status" className="text-xs font-semibold text-slate-700">
              {candidates.suggestions ? text.add.suggestions : text.add.results(candidates.total)}
            </p>
            <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
              {candidates.items.map((link) => (
                <li key={link.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 text-xs">
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold">{link.name}</span>
                    {link.personnelNumber !== undefined && link.personnelNumber !== link.name && (
                      <>
                        {' '}
                        <span className="font-mono text-slate-500">[{link.personnelNumber}]</span>
                      </>
                    )}{' '}
                    <span className="font-mono">{link.istNodeId}</span>
                    {link.istTitle !== '' && <> {link.istTitle}</>} · {formatFteFor(link.fte, locale)} {t.cockpit.common.fte}
                    <span className="block text-slate-500">{dispositionLabel(link.disposition, locale)}</span>
                  </span>
                  <button
                    type="button"
                    className={BUTTON_SMALL}
                    aria-label={text.add.buttonLabel(link.name)}
                    onClick={() => {
                      onAdd(departureFromLink(link, reason, note))
                      setNote('')
                    }}
                  >
                    <UserMinus size={13} aria-hidden />
                    {text.add.button}
                  </button>
                </li>
              ))}
            </ul>
            {candidates.total > candidates.items.length && (
              <p className="text-xs text-slate-600">{text.add.more(candidates.total - candidates.items.length)}</p>
            )}
          </>
        )}
      </fieldset>

      {departures.length === 0 && (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">{text.list.empty}</p>
      )}
      {departures.length > 0 && (
        <div className="relative overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[44rem] border-collapse text-left text-xs">
            <caption className="sr-only">{text.list.caption}</caption>
            <thead className="bg-slate-100">
              <tr>
                {[text.list.columns.person, text.list.columns.position, t.cockpit.common.fte, text.list.columns.reason, text.list.columns.note].map(
                  (column) => (
                    <th key={column} scope="col" className={`${CELL} font-semibold text-slate-700`}>
                      {column}
                    </th>
                  ),
                )}
                <th scope="col" className={CELL}>
                  <span className="sr-only">{text.list.columns.remove}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {departures.slice(0, page.limit).map((departure, index) => {
                const name = nameOf(departure)
                return (
                  <tr key={`${index}:${departure.oldNodeId}:${name}`} className="border-t border-slate-200">
                    <th scope="row" className={`${CELL} text-left font-normal`}>
                      <span className="font-semibold">{name}</span>
                      {departure.personnelNumber !== undefined && departure.personnelNumber !== name && (
                        <span className="block font-mono text-[11px] text-slate-500">{departure.personnelNumber}</span>
                      )}
                    </th>
                    <td className={`${CELL} font-mono`}>{departure.oldNodeId === '' ? NONE : departure.oldNodeId}</td>
                    <td className={`${CELL} tabular-nums`}>{departure.fte === undefined ? NONE : formatFteFor(departure.fte, locale)}</td>
                    <td className={`${CELL} min-w-40`}>
                      <ReasonSelect
                        value={departure.reason}
                        label={text.list.reasonLabel(name)}
                        onChange={(next) => onUpdate(index, { reason: next })}
                      />
                    </td>
                    <td className={`${CELL} min-w-48`}>
                      <NoteField
                        value={departure.note ?? ''}
                        label={text.list.noteLabel(name)}
                        placeholder={text.list.notePlaceholder}
                        onCommit={(next) => onUpdate(index, { note: next })}
                      />
                    </td>
                    <td className={CELL}>
                      <button
                        type="button"
                        ref={(element) => {
                          removeButtons.current[index] = element
                        }}
                        onClick={() => {
                          focusAfterRemove.current = index
                          onRemove(index)
                        }}
                        aria-label={text.list.remove(name)}
                        title={text.list.removeTitle}
                        className="grid size-8 cursor-pointer place-items-center rounded text-slate-500 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                      >
                        <Trash2 size={16} aria-hidden />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <ShowMoreBar shown={page.limit} total={departures.length} step={LIST_PAGE} onMore={page.more} onAll={page.all} />
    </div>
  )
}
