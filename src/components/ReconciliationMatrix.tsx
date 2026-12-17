import { memo, useDeferredValue, useId, useMemo, useState } from 'react'
import { formatFteFor, useI18n } from '../i18n/index.ts'
import { calculateObjectionDeadline } from '../utils/betrvg.ts'
import { shortGrade } from '../utils/findingText.ts'
import { todayIso } from '../utils/meetingDocument.ts'
import {
  PERSON_DISPOSITIONS,
  dispositionBasis,
  dispositionLabel,
  type PersonBalance,
  type PersonDisposition,
  type PersonLink,
} from '../utils/personBalance.ts'
import { describeObjectionDeadline } from '../utils/transferStatus.ts'
import { DISPOSITION_STYLES, NONE, filterLinks, useShowMore, type MatrixFilter } from './cockpitView.ts'
import { ShowMoreBar } from './CockpitParts.tsx'
import { INPUT, LABEL, STATUS_TONE_TEXT, TAG } from './ui.ts'

/** Zeilen, die die Matrix anfangs und je Klick auf „Weitere anzeigen“ zeichnet; große Organisationen haben tausende Köpfe. */
const DEFAULT_PAGE = 100

const CELL = 'px-2 py-1.5 align-top'

export interface ReconciliationMatrixProps {
  /** Personenbilanz mit den Zeilen der Matrix (`links`) und den Köpfen je Zustand (`counts`); `reconciliation.persons` */
  persons: PersonBalance
  /** Gewählter Zustand; `all` zeigt alle Köpfe (die Wahl hält das Cockpit, damit die Bilanzkarten die Matrix filtern können) */
  filter: MatrixFilter
  onFilterChange: (filter: MatrixFilter) => void
  /** Zeilen je Seite („Weitere anzeigen“); Standard 100 */
  pageSize?: number
}

interface MatrixRowProps {
  link: PersonLink
  /** Heutiges Datum (ISO) für die Widerspruchsfrist in Pool 2 */
  today: string
}

/** Eine Zeile der Matrix. Sie ist gemerkt, damit eine neue Suche nur die geänderten Zeilen zeichnet. */
const MatrixRow = memo(function MatrixRow({ link, today }: MatrixRowProps) {
  const { locale, t } = useI18n()
  const text = t.cockpit.matrix
  const failure = link.disposition === 'lost' || link.disposition === 'conflict'
  const buyerCell =
    link.buyerNodeId !== undefined
      ? link.buyerNodeId
      : link.suggestedBuyerNodeId !== undefined
        ? text.proposal(link.suggestedBuyerNodeId)
        : NONE
  const consent = link.consent ?? 'pending'
  // Nur mit erfasstem Zugang der Unterrichtung: Ohne ihn stünde bei jeder offenen Person derselbe Hinweis.
  const deadline =
    link.disposition === 'pool2' && link.noticeDate !== undefined
      ? describeObjectionDeadline(calculateObjectionDeadline(link.noticeDate), consent, today, locale)
      : null
  return (
    <tr className={`border-t border-slate-200 ${failure ? 'bg-red-50' : ''}`}>
      <th scope="row" className={`${CELL} text-left font-normal`}>
        <span className="font-semibold">{link.name}</span>
        {link.personnelNumber !== undefined && link.personnelNumber !== link.name && (
          <span className="block font-mono text-[11px] text-slate-500">{link.personnelNumber}</span>
        )}
      </th>
      <td className={`${CELL} text-right tabular-nums`}>{formatFteFor(link.fte, locale)}</td>
      <td className={CELL}>
        <span className="font-mono">{link.istNodeId}</span>
        {link.istTitle !== '' && <> {link.istTitle}</>}
        <span className="block text-slate-500">
          {link.istDepartment !== '' && <>{link.istDepartment} · </>}
          {shortGrade(link.istGrade, locale)}
        </span>
      </td>
      <td className={`${CELL} font-mono`}>{link.bankNodeId ?? NONE}</td>
      <td className={`${CELL} font-mono`}>{buyerCell}</td>
      <td className={CELL}>
        <span className="inline-flex flex-wrap items-center gap-1">
          <span className={`${TAG} ${DISPOSITION_STYLES[link.disposition].badge}`}>{dispositionLabel(link.disposition, locale)}</span>
          {link.objected === true && <span className={`${TAG} bg-rose-50 text-rose-900 ring-rose-300`}>{t.pool.names.objection}</span>}
        </span>
        {link.disposition === 'pool2' && <span className="mt-0.5 block text-slate-600">{t.pool.names.consent[consent]}</span>}
        {deadline && (
          <span className={`mt-0.5 block font-semibold ${STATUS_TONE_TEXT[deadline.tone]}`} title={t.pool.deadline.note}>
            {deadline.text}
          </span>
        )}
      </td>
      <td className={`${CELL} text-slate-700`}>{dispositionBasis(link, locale)}</td>
    </tr>
  )
})

/**
 * Zuordnungsmatrix: jeder Kopf des IST der Bank SE mit Zustand, Stellen im SOLL beider Gesellschaften und Rechtsgrundlage. Filter
 * nach Zustand und Suche; die Liste ist begrenzt („Weitere anzeigen“), damit auch tausende Köpfe flüssig bleiben.
 */
export function ReconciliationMatrix({ persons, filter, onFilterChange, pageSize = DEFAULT_PAGE }: ReconciliationMatrixProps) {
  const { t } = useI18n()
  const text = t.cockpit.matrix
  const id = useId()
  const [query, setQuery] = useState('')
  // Die Eingabe bleibt flüssig; die Zeilen folgen, sobald Zeit ist.
  const deferred = useDeferredValue(query)
  const rows = useMemo(() => filterLinks(persons.links, filter, deferred), [persons.links, filter, deferred])
  const page = useShowMore(rows.length, pageSize, `${filter}\u0000${deferred}`)
  const today = todayIso()

  const chip = (value: MatrixFilter, label: string, count: number) => {
    const selected = filter === value
    const failure = (value === 'lost' || value === 'conflict') && count > 0
    return (
      <button
        key={value}
        type="button"
        aria-pressed={selected}
        onClick={() => onFilterChange(value)}
        className={`inline-flex cursor-pointer items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
          selected
            ? 'bg-blue-800 text-white ring-blue-900'
            : failure
              ? 'bg-red-50 text-red-900 ring-red-400 hover:bg-red-100'
              : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-100'
        }`}
      >
        {text.chip(label, count)}
      </button>
    )
  }

  const columns = [
    text.table.columns.person,
    t.cockpit.common.fte,
    text.table.columns.ist,
    text.table.columns.bank,
    text.table.columns.buyer,
    text.table.columns.state,
    text.table.columns.basis,
  ]

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-600">{text.intro}</p>

      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div className="min-w-56 flex-1 sm:max-w-sm">
          <label htmlFor={`${id}-search`} className={LABEL}>
            {text.search.label}
          </label>
          <input
            id={`${id}-search`}
            type="search"
            className={INPUT}
            value={query}
            placeholder={text.search.placeholder}
            autoComplete="off"
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div role="group" aria-label={text.filter.legend} className="flex flex-wrap gap-1.5">
          {chip('all', text.filter.all, persons.istHeads)}
          {PERSON_DISPOSITIONS.map((disposition: PersonDisposition) =>
            chip(disposition, text.filter.short[disposition], persons.counts[disposition]),
          )}
        </div>
      </div>

      <p role="status" className="text-xs text-slate-600">
        {text.result(rows.length, persons.links.length)}
      </p>

      {persons.links.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">{text.emptyAll}</p>
      ) : rows.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">{text.empty}</p>
      ) : (
        <>
          <div
            role="region"
            aria-label={text.table.region}
            tabIndex={0}
            className="relative max-h-[34rem] overflow-auto rounded-lg border border-slate-200 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <table className="w-full min-w-[68rem] border-collapse text-left text-xs">
              <caption className="sr-only">{text.table.caption}</caption>
              <thead className="sticky top-0 z-[1] bg-slate-100">
                <tr>
                  {columns.map((column, index) => (
                    <th key={column} scope="col" className={`${CELL} font-semibold text-slate-700 ${index === 1 ? 'text-right' : ''}`}>
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, page.limit).map((link) => (
                  <MatrixRow key={link.key} link={link} today={today} />
                ))}
              </tbody>
            </table>
          </div>
          <ShowMoreBar shown={page.limit} total={rows.length} step={pageSize} onMore={page.more} onAll={page.all} />
        </>
      )}
    </div>
  )
}
