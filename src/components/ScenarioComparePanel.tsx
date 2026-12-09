import { useId, useMemo, useState } from 'react'
import { ArrowLeftRight, X } from 'lucide-react'
import { formatFteFor, formatPercentFor, useI18n, type Locale } from '../i18n/index.ts'
import type { RestructuringScenario } from '../types.ts'
import { roundFte } from '../utils/fte.ts'
import {
  SCENARIO_HEADS_KEYS,
  SCENARIO_KPI_KEYS,
  SCENARIO_KPI_UNITS,
  scenarioAuthorLabel,
  scenarioDisplayName,
  scenarioMetricLabel,
  type ScenarioCellComparison,
  type ScenarioCellField,
  type ScenarioCellValues,
  type ScenarioComparison,
  type ScenarioFteDelta,
  type ScenarioKpiUnit,
} from '../utils/scenarios.ts'
import { BUTTON_SMALL, CARD, INPUT, LABEL } from './ui.ts'

export interface ScenarioComparePanelProps {
  /** Alle Szenarien des Boards; zum Vergleichen sind mindestens zwei nötig */
  scenarios: readonly RestructuringScenario[]
  /** Aktives Szenario: Vorgabe für Szenario A (sonst das erste); Szenario B ist zunächst ein anderes */
  activeScenarioId?: string
  /**
   * Rechnet den Vergleich von Szenario B mit Szenario A (`compareScenarios` aus utils/scenarios.ts, mit dem IST für die Köpfe
   * und der Sprache der Oberfläche für die Sätze der Zusammenfassung). Die Funktion muss ihre Identität wechseln, sobald sich
   * Daten oder Sprache ändern (`useCallback`), sonst bleibt das Ergebnis stehen; `null` = nicht vergleichbar.
   */
  compare: (aId: string, bId: string) => ScenarioComparison | null
  /** Schließt die Ansicht; ohne Angabe gibt es keine Schaltfläche „Schließen“ */
  onClose?: () => void
  /**
   * Eingebettet in einen Abschnitt, der schon Karte und Überschrift trägt (Restrukturierungs-Cockpit): ohne eigene Karte,
   * Überschrift und „Schließen“; die Erläuterung und der Vergleich bleiben.
   */
  embedded?: boolean
}

const TH = 'py-1 text-xs font-semibold text-slate-600'
const NUMBER = 'py-1 text-right tabular-nums'
const CHANGED_ROW = 'bg-amber-50'
const MINUS = '−'
/** Platzhalter für eine fehlende Angabe (Mindestbedarf nicht erfasst, kein TSA) */
const EMPTY = '–'

/** Spalten der Tabelle der Funktionsblöcke in der Reihenfolge von `SCENARIO_CELL_FIELDS`. */
const CELL_COLUMNS = {
  sollKeepFte: 'keep',
  tsaFte: 'tsa',
  sollTransferFte: 'transfer',
  sollCutFte: 'cut',
  sollNewFte: 'build',
  operationalDemandFte: 'demand',
  tsaDurationMonths: 'months',
} as const satisfies Record<ScenarioCellField, string>

const CELL_FIELDS = Object.keys(CELL_COLUMNS) as ScenarioCellField[]

/** Die Mengen, deren Differenz je Abteilung genannt wird. */
const DEPARTMENT_FIELDS = [
  'sollKeepFte',
  'tsaFte',
  'sollTransferFte',
  'sollCutFte',
  'sollNewFte',
] as const satisfies readonly (keyof ScenarioFteDelta)[]

const signOf = (value: number) => (value > 0 ? '+' : value < 0 ? MINUS : '')

/** Quote als Prozent in der Schreibweise der Sprache; negative Werte (Abweichung vom Ziel) mit Minuszeichen. */
function percentText(value: number, locale: Locale): string {
  const text = formatPercentFor(value, locale).replace('-', MINUS)
  return locale === 'fr' ? text.replace(' %', '\u00A0%') : text
}

/** Wert einer Kennzahl nach ihrer Einheit: FTE (auch FTE-Monate) mit Dezimalstellen, Anzahl ganz, Quote als Prozent. */
function kpiText(unit: ScenarioKpiUnit, value: number, locale: Locale): string {
  switch (unit) {
    case 'ratio':
      return percentText(value, locale)
    case 'count':
      return String(value)
    default:
      return formatFteFor(value, locale)
  }
}

/**
 * Differenz einer Kennzahl mit Vorzeichen. Quoten stehen in Prozentpunkten der angezeigten (gerundeten) Prozentwerte, wie in
 * den Sätzen der Zusammenfassung; `changed` sagt, ob die Zeile als geändert gilt.
 */
function deltaText(
  unit: ScenarioKpiUnit,
  metric: { a: number; b: number; delta: number },
  locale: Locale,
  points: (value: number) => string,
): { text: string; changed: boolean } {
  if (unit === 'ratio') {
    const difference = Math.round(metric.b * 100) - Math.round(metric.a * 100)
    return { text: `${signOf(difference)}${points(Math.abs(difference))}`, changed: difference !== 0 }
  }
  return { text: `${signOf(metric.delta)}${kpiText(unit, Math.abs(metric.delta), locale)}`, changed: metric.delta !== 0 }
}

/** Menge oder Laufzeit eines Funktionsblocks; `null` (nicht erfasst, kein TSA) als Platzhalter. */
function cellText(field: ScenarioCellField, value: number | null, locale: Locale): string {
  if (value === null) return EMPTY
  return field === 'tsaDurationMonths' ? String(value) : formatFteFor(value, locale)
}

/** Differenz einer Angabe mit Vorzeichen; `null`, wenn die Angabe in A oder B fehlt. */
function cellDeltaText(field: ScenarioCellField, delta: number | null, locale: Locale): string | null {
  return delta === null ? null : `${signOf(delta)}${cellText(field, Math.abs(delta), locale)}`
}

/** Unterscheidet sich die Angabe in A und B? FTE auf Hundertstel verglichen, wie `compareScenarios`. */
function fieldChanged(field: ScenarioCellField, a: ScenarioCellValues, b: ScenarioCellValues): boolean {
  const x = a[field]
  const y = b[field]
  return x === null || y === null ? x !== y : roundFte(x) !== roundFte(y)
}

interface KpiRow {
  key: string
  label: string
  unit: ScenarioKpiUnit
  a: number
  b: number
  delta: number
}

/** Kopfzelle eines Szenarios: „Szenario A“ mit dem Namen darunter. */
function ScenarioHeader({ label, name }: { label: string; name: string }) {
  return (
    <th scope="col" className={`${TH} pl-2 text-right`}>
      {label} <span className="block font-normal break-words text-slate-800">{name}</span>
    </th>
  )
}

/** Kennzahlen der Bank SE und die Standard-Laufzeit des TSA: A, B und Differenz. */
function KpiTable({ comparison }: { comparison: ScenarioComparison }) {
  const { locale, t } = useI18n()
  const text = t.scenarioUi.compare
  const { a, b } = comparison.parameters
  const rows: KpiRow[] = SCENARIO_KPI_KEYS.flatMap((key) => {
    const row: KpiRow = { key, label: scenarioMetricLabel(key, locale), unit: SCENARIO_KPI_UNITS[key], ...comparison.kpis[key] }
    // Die Standard-Laufzeit des TSA ist ein Parameter, kein Ergebnis: Sie steht neben dem TSA-Umfang, den sie bestimmt.
    return key === 'tsaFteMonths'
      ? [
          row,
          {
            key: 'tsaMonths',
            label: scenarioMetricLabel('tsaMonths', locale),
            unit: 'count' as const,
            a: a.tsaMonths,
            b: b.tsaMonths,
            delta: b.tsaMonths - a.tsaMonths,
          },
        ]
      : [row]
  })

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[32rem] text-sm">
        <caption className="sr-only">{text.kpis.caption}</caption>
        <thead>
          <tr>
            <th scope="col" className={`${TH} text-left`}>
              {text.kpis.measure}
            </th>
            <ScenarioHeader label={text.scenarioA} name={scenarioDisplayName(comparison.a)} />
            <ScenarioHeader label={text.scenarioB} name={scenarioDisplayName(comparison.b)} />
            <th scope="col" className={`${TH} pl-2 text-right`}>
              {text.kpis.delta}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const delta = deltaText(row.unit, row, locale, text.kpis.points)
            return (
              <tr key={row.key} data-changed={delta.changed} className={delta.changed ? CHANGED_ROW : undefined}>
                <th scope="row" className="py-1 pr-2 text-left font-normal">
                  {row.label}
                </th>
                <td className={`${NUMBER} pl-2`}>{kpiText(row.unit, row.a, locale)}</td>
                <td className={`${NUMBER} pl-2`}>{kpiText(row.unit, row.b, locale)}</td>
                <td className={`${NUMBER} pl-2 ${delta.changed ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>{delta.text}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** Köpfe (Anhaltswerte): nur, wenn der Vergleich mit dem IST gerechnet wurde. */
function HeadsTable({ comparison, heads }: { comparison: ScenarioComparison; heads: NonNullable<ScenarioComparison['heads']> }) {
  const { locale, t } = useI18n()
  const text = t.scenarioUi.compare
  const nameA = scenarioDisplayName(comparison.a)
  const nameB = scenarioDisplayName(comparison.b)

  return (
    <div className="space-y-1.5">
      <h4 className="text-sm font-bold">{text.heads.title}</h4>
      <p className="text-xs text-slate-600">{text.heads.note}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-sm">
          <caption className="sr-only">{text.heads.caption}</caption>
          <thead>
            <tr>
              <th scope="col" className={`${TH} text-left`}>
                {text.kpis.measure}
              </th>
              <ScenarioHeader label={text.scenarioA} name={nameA} />
              <ScenarioHeader label={text.scenarioB} name={nameB} />
              <th scope="col" className={`${TH} pl-2 text-right`}>
                {text.kpis.delta}
              </th>
            </tr>
          </thead>
          <tbody>
            {SCENARIO_HEADS_KEYS.map((key) => {
              const metric = heads[key]
              const delta = deltaText('count', metric, locale, text.kpis.points)
              return (
                <tr key={key} data-changed={delta.changed} className={delta.changed ? CHANGED_ROW : undefined}>
                  <th scope="row" className="py-1 pr-2 text-left font-normal">
                    {scenarioMetricLabel(key, locale)}
                  </th>
                  <td className={`${NUMBER} pl-2`}>{metric.a}</td>
                  <td className={`${NUMBER} pl-2`}>{metric.b}</td>
                  <td className={`${NUMBER} pl-2 ${delta.changed ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>{delta.text}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {heads.exceedsFte.a && <p className="text-xs font-semibold text-amber-900">{text.heads.exceeds(nameA)}</p>}
      {heads.exceedsFte.b && <p className="text-xs font-semibold text-amber-900">{text.heads.exceeds(nameB)}</p>}
    </div>
  )
}

/** Ein Funktionsblock: je Angabe der Wert, bei Änderung „A → B“ mit der Differenz; Blöcke nur in A oder B tragen eine Marke. */
function CellRow({ cell, nameA, nameB, locale }: { cell: ScenarioCellComparison; nameA: string; nameB: string; locale: Locale }) {
  const { t } = useI18n()
  const text = t.scenarioUi.compare.cells
  const only = cell.presence === 'onlyA' ? cell.a : cell.presence === 'onlyB' ? cell.b : null

  return (
    <tr data-presence={cell.presence} data-changed={cell.changed} className={`align-top ${cell.changed ? CHANGED_ROW : ''}`}>
      <th scope="row" className="py-1 pr-2 text-left font-normal">
        <span className="font-semibold break-words">{cell.name.trim() || cell.id}</span>
        {cell.department.trim() !== '' && <span className="block text-xs text-slate-500">{cell.department}</span>}
        {only !== null && (
          <span className="mt-0.5 inline-block rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-800">
            {text.onlyIn(cell.presence === 'onlyA' ? nameA : nameB)}
          </span>
        )}
      </th>
      {CELL_FIELDS.map((field) => {
        if (only !== null) {
          return (
            <td key={field} className={`${NUMBER} pl-2 text-slate-500 italic`}>
              {cellText(field, only[field], locale)}
            </td>
          )
        }
        const { a, b } = cell
        if (a === null || b === null || !fieldChanged(field, a, b)) {
          return (
            <td key={field} className={`${NUMBER} pl-2 text-slate-500`}>
              {cellText(field, (b ?? a)?.[field] ?? null, locale)}
            </td>
          )
        }
        const delta = cellDeltaText(field, cell.delta[field], locale)
        return (
          <td key={field} className={`${NUMBER} pl-2 font-semibold text-slate-900`}>
            {cellText(field, a[field], locale)} → {cellText(field, b[field], locale)}
            {delta !== null && (
              <>
                {' '}
                <span className="block text-xs font-normal">({delta})</span>
              </>
            )}
          </td>
        )
      })}
    </tr>
  )
}

/** Tabelle der Funktionsblöcke aus `comparison.cells`; standardmäßig nur die mit Unterschied. */
function CellsTable({ comparison }: { comparison: ScenarioComparison }) {
  const { locale, t } = useI18n()
  const text = t.scenarioUi.compare
  const id = useId()
  const [onlyChanges, setOnlyChanges] = useState(true)
  const { cells } = comparison
  const shown = onlyChanges ? cells.filter((cell) => cell.changed) : cells

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h4 className="text-sm font-bold">{text.cells.title}</h4>
        <label htmlFor={`${id}-changes`} className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
          <input id={`${id}-changes`} type="checkbox" checked={onlyChanges} onChange={(event) => setOnlyChanges(event.target.checked)} />
          {text.cells.onlyChanges}
        </label>
        <p role="status" className="text-xs text-slate-600">
          {text.cells.count(shown.length, cells.length)}
        </p>
      </div>
      <p className="text-xs text-slate-600">{text.cells.note}</p>
      {shown.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          {cells.length === 0 ? text.cells.empty : text.cells.none}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-sm">
            <caption className="sr-only">{text.cells.caption}</caption>
            <thead>
              <tr>
                <th scope="col" className={`${TH} text-left`}>
                  {text.cells.columns.block}
                </th>
                {CELL_FIELDS.map((field) => (
                  <th key={field} scope="col" className={`${TH} pl-2 text-right`}>
                    {text.cells.columns[CELL_COLUMNS[field]]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((cell) => (
                <CellRow
                  key={cell.id}
                  cell={cell}
                  nameA={scenarioDisplayName(comparison.a)}
                  nameB={scenarioDisplayName(comparison.b)}
                  locale={locale}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/** Abteilungen mit mindestens einem Funktionsblock mit Unterschied und ihre FTE-Differenzen. */
function DepartmentList({ comparison }: { comparison: ScenarioComparison }) {
  const { locale, t } = useI18n()
  const text = t.scenarioUi.compare

  return (
    <div className="space-y-1.5">
      <h4 className="text-sm font-bold">{text.departments.title}</h4>
      {comparison.departments.length === 0 ? (
        <p className="text-xs text-slate-600">{text.departments.none}</p>
      ) : (
        <ul className="space-y-1.5">
          {comparison.departments.map((change) => (
            <li key={change.department} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
              <span className="font-semibold break-words">{change.department || text.departments.noDepartment}</span>
              <span className="text-xs text-slate-600">{text.departments.blocks(change.capabilityIds.length)}</span>
              {DEPARTMENT_FIELDS.filter((field) => change.delta[field] !== 0).map((field) => (
                <span
                  key={field}
                  className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-950 ring-1 ring-amber-400 ring-inset"
                >
                  {text.cells.columns[CELL_COLUMNS[field]]} {signOf(change.delta[field])}
                  {formatFteFor(Math.abs(change.delta[field]), locale)}
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Vergleich zweier Szenarien: Auswahl von A und B, Zusammenfassung in Sätzen, Kennzahlen der Bank SE (A, B, Differenz B − A),
 * Köpfe (nur mit IST), Funktionsblöcke Zelle für Zelle (Unterschiede hervorgehoben, Blöcke nur in A oder B markiert) und die
 * betroffenen Abteilungen. Reine Darstellung: Der Vergleich kommt aus `compare` (`compareScenarios`).
 */
export function ScenarioComparePanel({ scenarios, activeScenarioId, compare, onClose, embedded = false }: ScenarioComparePanelProps) {
  const { locale, t } = useI18n()
  const text = t.scenarioUi.compare
  const id = useId()
  /** Ausdrücklich gewählte Szenarien; fehlt die Wahl oder gibt es das Szenario nicht mehr, gilt die Vorgabe */
  const [picked, setPicked] = useState<{ a?: string; b?: string }>({})

  const ids = scenarios.map((scenario) => scenario.id)
  const known = (candidate: string | undefined): candidate is string => candidate !== undefined && ids.includes(candidate)
  const aId = known(picked.a) ? picked.a : known(activeScenarioId) ? activeScenarioId : ids[0]
  const bId = known(picked.b) ? picked.b : (ids.find((candidate) => candidate !== aId) ?? aId)
  const comparable = ids.length >= 2 && aId !== undefined && bId !== undefined

  const comparison = useMemo(() => (comparable ? compare(aId, bId) : null), [comparable, compare, aId, bId])

  const select = (side: 'a' | 'b', label: string, value: string | undefined) => (
    <div>
      <label htmlFor={`${id}-${side}`} className={LABEL}>
        {label}
      </label>
      <select
        id={`${id}-${side}`}
        className={INPUT}
        value={value ?? ''}
        onChange={(event) => setPicked((current) => ({ ...current, [side]: event.target.value }))}
      >
        {scenarios.map((scenario) => (
          <option key={scenario.id} value={scenario.id}>
            {text.option(scenarioDisplayName(scenario), scenarioAuthorLabel(scenario.author, locale))}
          </option>
        ))}
      </select>
    </div>
  )

  return (
    <section aria-label={text.region} className={embedded ? 'space-y-4' : `${CARD} space-y-4 px-4 py-3`}>
      {embedded ? (
        <p className="text-xs leading-relaxed text-slate-600">{text.intro}</p>
      ) : (
        <div className="flex items-start gap-2">
          <div className="flex-1">
            <h3 className="text-base font-bold">{text.title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">{text.intro}</p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t.common.close}
              title={t.common.close}
              className="grid size-8 shrink-0 cursor-pointer place-items-center rounded text-slate-500 hover:bg-slate-900/10 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <X size={16} aria-hidden />
            </button>
          )}
        </div>
      )}

      {!comparable ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">{text.needTwo}</p>
      ) : (
        <>
          <div className="grid items-end gap-2 sm:grid-cols-[1fr_auto_1fr]">
            {select('a', text.scenarioA, aId)}
            <button type="button" className={BUTTON_SMALL} title={text.swap.title} onClick={() => setPicked({ a: bId, b: aId })}>
              <ArrowLeftRight size={14} aria-hidden />
              {text.swap.label}
            </button>
            {select('b', text.scenarioB, bId)}
          </div>

          {comparison && (
            <>
              <div className="space-y-1.5">
                <h4 className="text-sm font-bold">{text.summary.title}</h4>
                <ul
                  className={`list-disc space-y-0.5 rounded-lg border px-3 py-2 pl-7 text-sm ${
                    comparison.identical ? 'border-emerald-300 bg-emerald-50 text-emerald-950' : 'border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  {comparison.summary.map((sentence, index) => (
                    <li key={`${index}:${sentence}`}>{sentence}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1.5">
                <h4 className="text-sm font-bold">{text.kpis.title}</h4>
                <KpiTable comparison={comparison} />
              </div>
              {comparison.heads && <HeadsTable comparison={comparison} heads={comparison.heads} />}
              <CellsTable comparison={comparison} />
              <DepartmentList comparison={comparison} />
            </>
          )}
        </>
      )}
    </section>
  )
}
