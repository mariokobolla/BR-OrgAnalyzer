import { Fragment, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRightLeft,
  Check,
  Network,
  Plus,
  Redo2,
  ScanSearch,
  Trash2,
  TriangleAlert,
  Undo2,
  X,
} from 'lucide-react'
import { formatFteFor, useI18n } from '../i18n/index.ts'
import type { TomCapability, TomSummary } from '../types.ts'
import { roundFte } from '../utils/fte.ts'
import type { FunctionBalance, FunctionRow } from '../utils/reconciliation.ts'
import {
  DEFAULT_TOM_APPLY_MODE,
  TOM_APPLY_MODE_LABELS,
  capabilityBalance,
  nextCapabilityId,
  tomApplyModeLabel,
  tomPreserveWarning,
  type CapabilityHeads,
  type CapabilityStatus,
  type TomApplyMode,
  type TomCapabilityEdit,
} from '../utils/tom.ts'
import { DEFAULT_TSA_MONTHS, MAX_TSA_INPUT_MONTHS, tsaFteOf, type TsaOverview } from '../utils/tsa.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CARD, HINT_TEXT, INPUT, LABEL, RADIO_OPTION, TAG } from './ui.ts'

/** Ergebnis von „In SOLL-Organisation & Pool überführen“ für die Meldung im TOM-Designer. */
export interface TomApplyNotice {
  mode: TomApplyMode
  /** Stellen im SOLL nach der Überführung */
  positions: number
  /** Vakanzen im SOLL (§ 93 BetrVG): bestehende, die frei werden, und neu angelegte */
  vacancies: number
  poolPersons: number
  /** Davon mit vorgesehenem Übergang nach § 613a BGB */
  transferPersons: number
  /** Hinweise aus `applyTomToSoll`: Sie stehen schon in der Sprache, die beim Überführen galt (`options.locale`) */
  notes: readonly string[]
}

interface TomDesignerProps {
  tom: readonly TomCapability[]
  summary: TomSummary
  /** Köpfe je Funktionsblock aus dem IST-Organigramm (Schlüssel: Kennung); das Arbeitsrecht zählt Köpfe, nicht FTE */
  heads: ReadonlyMap<string, CapabilityHeads>
  /** Hinweis zu Betriebsänderung und Sozialplan, in der Sprache der Oberfläche (`tomAlert(summary, locale)`); null ohne Anlass */
  alert: { title: string; detail: string } | null
  /** Namen der Funktionsblöcke, deren Verbleib, Übergang und Abbau nicht dem IST-FTE entsprechen */
  unbalancedNames: readonly string[]
  /** Funktionsblöcke, deren IST-Stellen sich seit der Ableitung geändert haben */
  staleIds: ReadonlySet<string>
  gradeOptions: readonly number[]
  locationOptions: readonly string[]
  canUndo: boolean
  /** Es gibt eine rückgängig gemachte Änderung, die sich wiederholen lässt */
  canRedo: boolean
  /** Meldung zur letzten Überführung; null, solange es keine gibt oder sie geschlossen ist */
  applied: TomApplyNotice | null
  onUndo: () => void
  onRedo: () => void
  onDerive: () => void
  onAdd: () => void
  /** `field` benennt das geänderte Feld; aufeinanderfolgende Eingaben darin bilden einen Schritt für „Rückgängig“ */
  onChange: (id: string, edit: TomCapabilityEdit, field: keyof TomCapabilityEdit) => void
  onRemove: (id: string) => void
  onApply: (mode: TomApplyMode, keepLeaders: boolean) => void
  onDismissApplied: () => void
  onShowOrg: () => void
  /**
   * Standard-Laufzeit des TSA in Monaten (Parameter des aktiven Szenarios). Mit Angabe zeigt jede SOLL-Karte die zweite Zeile
   * „TSA und Mindestbedarf“; die Standard-Laufzeit steht als Platzhalter im Feld der Laufzeit. Ohne Angabe erscheint die Zeile
   * nur bei Funktionsblöcken, die schon TSA- oder Bedarfswerte tragen.
   */
  defaultTsaMonths?: number
  /** TSA-Lebenszyklus des TOM (`computeTsaOverview`): Laufzeit und Umfang im Tooltip des Chips „TSA-Kapazität“ */
  tsaOverview?: TsaOverview
  /** Funktionsbilanz des TOM (`calculateFunctionBalance`): Chips für Lücken gegenüber dem Mindestbedarf und Stand je Karte */
  functionBalance?: FunctionBalance
  /** Leiste der Szenarien (`ScenarioBar`): steht über der Überschrift des Reiters */
  scenarioBar?: ReactNode
}

const CHIP = 'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset'

const BALANCE_STYLES: Record<CapabilityStatus, string> = {
  balanced: 'bg-emerald-50 text-emerald-900 ring-emerald-300',
  transfer: 'bg-indigo-50 text-indigo-900 ring-indigo-300',
  cut: 'bg-amber-100 text-amber-950 ring-amber-500',
  mismatch: 'bg-red-600 text-white ring-red-800',
}

/** Größte Menge in FTE, die ein Feld annimmt. */
const MAX_AMOUNT = 1_000_000

/** Menge in FTE aus Text („2,5“ oder „2.5“); `undefined`, wenn leer oder ungültig. */
function parseAmount(text: string): number | undefined {
  const raw = text.trim()
  if (!/^\d+(?:[.,]\d+)?$/.test(raw)) return undefined
  const value = Number(raw.replace(',', '.'))
  return value <= MAX_AMOUNT ? roundFte(value) : undefined
}

interface AmountFieldProps {
  label: string
  value: number
  onChange: (value: number) => void
  /** Erläuterung als Tooltip des Feldes */
  title?: string
}

/**
 * Zahlenfeld für FTE in 0,5er Schritten. Solange man tippt, zeigt es den getippten Text (eine halb getippte Zahl wie „2,“
 * springt nicht zurück) und gibt eine gültige Menge sofort ans TOM weiter; beim Verlassen zeigt es wieder den
 * gespeicherten Wert.
 */
function AmountField({ label, value, onChange, title }: AmountFieldProps) {
  const id = useId()
  /** Getippter Text, solange das Feld bearbeitet wird; sonst null */
  const [draft, setDraft] = useState<string | null>(null)
  const invalid = draft !== null && draft.trim() !== '' && parseAmount(draft) === undefined

  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={0}
        step={0.5}
        title={title}
        className={`${INPUT} tabular-nums aria-invalid:border-red-600`}
        value={draft ?? String(value)}
        aria-invalid={invalid}
        onChange={(event) => {
          setDraft(event.target.value)
          const next = parseAmount(event.target.value)
          if (next !== undefined) onChange(next)
        }}
        onBlur={() => setDraft(null)}
      />
    </div>
  )
}

/** Ergebnis der Prüfung eines optionalen Feldes: gültig mit Wert (`undefined` = leer) oder ungültig. */
type Parsed = { valid: true; value: number | undefined } | { valid: false }

/** Optionale Menge in FTE (Mindestbedarf): leer = nicht erfasst; 0 ist eine gültige Angabe. */
function parseOptionalAmount(text: string): Parsed {
  if (text.trim() === '') return { valid: true, value: undefined }
  const value = parseAmount(text)
  return value === undefined ? { valid: false } : { valid: true, value }
}

/** Laufzeit des TSA: leer = Standard des Szenarios, sonst ganze Monate von 1 bis `MAX_TSA_INPUT_MONTHS`. */
function parseMonths(text: string): Parsed {
  const raw = text.trim()
  if (raw === '') return { valid: true, value: undefined }
  const months = Number(raw)
  const valid = /^\d+$/.test(raw) && months >= 1 && months <= MAX_TSA_INPUT_MONTHS
  return valid ? { valid: true, value: months } : { valid: false }
}

interface OptionalFieldProps {
  label: string
  title: string
  placeholder: string
  /** Gespeicherter Wert; `undefined` = leer */
  value: number | undefined
  parse: (text: string) => Parsed
  inputMode: 'numeric' | 'decimal'
  min: number
  max?: number
  step: number
  /** Gültige Eingabe; `undefined`, wenn das Feld geleert wird (die Angabe entfällt) */
  onChange: (value: number | undefined) => void
}

/**
 * Zahlenfeld für eine optionale Angabe (TSA-Laufzeit, Mindestbedarf). Wie `AmountField` zeigt es beim Tippen den getippten Text
 * und meldet nur gültige Werte; ein leeres Feld meldet `undefined`, ein ungültiger Text nichts und wird markiert.
 */
function OptionalField({ label, title, placeholder, value, parse, inputMode, min, max, step, onChange }: OptionalFieldProps) {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const invalid = draft !== null && !parse(draft).valid

  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode={inputMode}
        min={min}
        max={max}
        step={step}
        title={title}
        placeholder={placeholder}
        className={`${INPUT} tabular-nums aria-invalid:border-red-600`}
        value={draft ?? (value === undefined ? '' : String(value))}
        aria-invalid={invalid}
        onChange={(event) => {
          setDraft(event.target.value)
          const parsed = parse(event.target.value)
          if (parsed.valid) onChange(parsed.value)
        }}
        onBlur={() => setDraft(null)}
      />
    </div>
  )
}

function idList(ids: readonly string[]): string {
  const shown = ids.slice(0, 8).join(', ')
  return ids.length > 8 ? `${shown} … (+${ids.length - 8})` : shown
}

function gradeText(grade: number | null, none: string): string {
  return grade === null ? none : `G${grade}`
}

/** Hat der Funktionsblock schon Angaben zu TSA oder Mindestbedarf (auch 0)? Dann zeigt seine Karte die Zeile dafür. */
function hasTsaData(capability: TomCapability): boolean {
  return (
    capability.tsaFte !== undefined || capability.tsaDurationMonths !== undefined || capability.operationalDemandFte !== undefined
  )
}

/** Bezeichnung einer Funktion in der Funktionsbilanz: der Name, ohne Namen die Kennung (wie in `calculateFunctionBalance`). */
function functionName(row: FunctionRow): string {
  return row.name.trim() || row.id
}

export function TomDesigner({
  tom,
  summary,
  heads,
  alert,
  unbalancedNames,
  staleIds,
  gradeOptions,
  locationOptions,
  canUndo,
  canRedo,
  applied,
  onUndo,
  onRedo,
  onDerive,
  onAdd,
  onChange,
  onRemove,
  onApply,
  onDismissApplied,
  onShowOrg,
  defaultTsaMonths,
  tsaOverview,
  functionBalance,
  scenarioBar,
}: TomDesignerProps) {
  const id = useId()
  const { locale, t } = useI18n()
  const texts = t.tom
  const fteText = (value: number) => formatFteFor(value, locale)
  const [mode, setMode] = useState<TomApplyMode>(DEFAULT_TOM_APPLY_MODE)
  const [keepLeaders, setKeepLeaders] = useState(true)
  /** Kennung des gerade angelegten Funktionsblocks, dessen Namensfeld den Fokus bekommt, sobald er dasteht */
  const focusAfterAdd = useRef<string | null>(null)
  /** Funktionen mit erfasstem Mindestbedarf nach Kennung des Funktionsblocks */
  const functionRows = useMemo(() => new Map((functionBalance?.rows ?? []).map((row) => [row.id, row])), [functionBalance])

  useEffect(() => {
    const target = focusAfterAdd.current
    if (target === null || !tom.some((capability) => capability.id === target)) return
    focusAfterAdd.current = null
    const input = document.getElementById(`${id}-${target}-name`) as HTMLInputElement | null
    input?.focus()
    input?.select()
  }, [tom, id])

  const add = () => {
    focusAfterAdd.current = nextCapabilityId(tom)
    onAdd()
  }

  const chipTexts = texts.balance.chips
  const tsaFte = summary.tsaFte ?? 0
  const chips: { id: string; label: string; value: number; style: string; title: string }[] = [
    {
      id: 'ist',
      ...chipTexts.ist,
      value: summary.istFte,
      style: 'bg-slate-50 text-slate-800 ring-slate-300',
    },
    {
      id: 'keep',
      ...chipTexts.keep,
      value: summary.keepFte,
      style: 'bg-emerald-50 text-emerald-900 ring-emerald-300',
    },
    ...(tsaFte > 0
      ? [
          {
            id: 'tsa',
            label: chipTexts.tsa.label,
            title:
              tsaOverview && tsaOverview.rows.length > 0
                ? `${chipTexts.tsa.title}. ${texts.balance.tsaTerm(tsaOverview.maxMonths, fteText(tsaOverview.fteMonths))}`
                : chipTexts.tsa.title,
            value: tsaFte,
            style: 'bg-violet-50 text-violet-900 ring-violet-300',
          },
        ]
      : []),
    {
      id: 'transfer',
      ...chipTexts.transfer,
      value: summary.transferFte,
      style: summary.transferFte > 0 ? 'bg-indigo-50 text-indigo-900 ring-indigo-300' : 'bg-slate-50 text-slate-500 ring-slate-300',
    },
    {
      id: 'cut',
      ...chipTexts.cut,
      value: summary.cutFte,
      style: summary.cutFte > 0 ? 'bg-red-600 text-white ring-red-800' : 'bg-slate-50 text-slate-500 ring-slate-300',
    },
    {
      id: 'build',
      ...chipTexts.build,
      value: summary.newFte,
      style: summary.newFte > 0 ? 'bg-blue-50 text-blue-900 ring-blue-300' : 'bg-slate-50 text-slate-500 ring-slate-300',
    },
  ]

  // Lücken gegenüber dem Mindestbedarf: Die Tooltips nennen die Funktionen im vorgegebenen Wortlaut der Funktionsbilanz.
  const gaps = functionBalance?.gaps ?? []
  const gapsAfterTsa = functionBalance?.gapsAfterTsa ?? []
  const gapSentences = {
    day1: gaps.map(({ row }) => t.balanceText.functions.gap(functionName(row), fteText(row.gapDay1Fte))).join('\n'),
    afterTsa: gapsAfterTsa
      .map(({ row }) => t.balanceText.functions.gapAfterTsa(functionName(row), fteText(row.gapAfterTsaFte)))
      .join('\n'),
  }
  const demandCovered =
    functionBalance !== undefined && functionBalance.recordedCount > 0 && gaps.length === 0 && gapsAfterTsa.length === 0
  const defaultMonths = defaultTsaMonths ?? DEFAULT_TSA_MONTHS
  const demandStatus = texts.soll.tsaDemand.status
  /** Stand einer Funktion gegenüber dem Mindestbedarf: Lücke am Day 1, Lücke erst nach dem Ende des TSA oder gedeckt */
  const demandNoteOf = (row: FunctionRow): { text: string; style: string } =>
    row.gapDay1Fte > 0
      ? { text: demandStatus.gap(fteText(row.gapDay1Fte)), style: 'bg-red-600 text-white ring-red-800' }
      : row.gapAfterTsaFte > 0
        ? { text: demandStatus.gapAfterTsa(fteText(row.gapAfterTsaFte)), style: 'bg-amber-100 text-amber-950 ring-amber-500' }
        : { text: demandStatus.covered, style: 'bg-emerald-50 text-emerald-900 ring-emerald-300' }

  return (
    <div className="space-y-4">
      {scenarioBar}
      <section aria-label={texts.header.region} className={`${CARD} space-y-3 px-4 py-3`}>
        <div>
          <h2 className="text-base font-bold">{texts.header.title}</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">{texts.header.intro}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={BUTTON_SECONDARY} onClick={onDerive} title={texts.actions.derive.title}>
            <ScanSearch size={16} aria-hidden />
            {texts.actions.derive.label}
          </button>
          <button type="button" className={BUTTON_SECONDARY} onClick={add} title={texts.actions.add.title}>
            <Plus size={16} aria-hidden />
            {texts.actions.add.label}
          </button>
          <button
            type="button"
            className={BUTTON_SECONDARY}
            onClick={onUndo}
            disabled={!canUndo}
            title={texts.actions.undoTitle}
          >
            <Undo2 size={16} aria-hidden />
            {t.common.undo}
          </button>
          <button
            type="button"
            className={BUTTON_SECONDARY}
            onClick={onRedo}
            disabled={!canRedo}
            title={texts.actions.redoTitle}
          >
            <Redo2 size={16} aria-hidden />
            {t.common.redo}
          </button>
        </div>

        <fieldset className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
          <legend className="px-1 text-xs font-semibold text-slate-700">{texts.apply.legend}</legend>
          <div className="grid gap-2 lg:grid-cols-3">
            {(Object.keys(TOM_APPLY_MODE_LABELS) as TomApplyMode[]).map((option) => (
              <label key={option} className={RADIO_OPTION}>
                <input
                  type="radio"
                  name={`${id}-mode`}
                  className="mt-0.5"
                  checked={mode === option}
                  onChange={() => setMode(option)}
                />
                <span>
                  {tomApplyModeLabel(option, locale)}
                  <span className={HINT_TEXT}>{texts.apply.hints[option]}</span>
                  {option === 'preserve' && (
                    <span className="mt-1 flex items-start gap-1 text-xs font-semibold text-amber-900">
                      <TriangleAlert size={13} className="mt-0.5 shrink-0" aria-hidden />
                      {tomPreserveWarning(locale)}
                    </span>
                  )}
                </span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
              <input
                type="checkbox"
                checked={keepLeaders}
                disabled={mode !== 'tabulaRasa'}
                onChange={(event) => setKeepLeaders(event.target.checked)}
              />
              {texts.apply.keepLeaders}
            </label>
            <button
              type="button"
              className={`${BUTTON_PRIMARY} ml-auto`}
              onClick={() => onApply(mode, keepLeaders)}
              disabled={tom.length === 0}
              title={texts.apply.button.title}
            >
              <ArrowRightLeft size={16} aria-hidden />
              {texts.apply.button.label}
            </button>
          </div>
        </fieldset>
      </section>

      {applied && (
        <section
          aria-label={texts.notice.region}
          className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-950"
        >
          <Check size={18} className="mt-0.5 shrink-0" aria-hidden />
          <div className="flex-1 space-y-1">
            <p>
              <strong>{texts.notice.headline}</strong>{' '}
              {texts.notice.summary(
                texts.notice.modeNames[applied.mode],
                applied.positions,
                applied.vacancies,
                applied.poolPersons,
                applied.transferPersons > 0 ? texts.notice.transfer(applied.transferPersons) : '',
              )}{' '}
              {texts.notice.undoHint}
            </p>
            {applied.mode === 'preserve' && (
              <p className="flex items-start gap-1.5 rounded-md border border-amber-400 bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-950">
                <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden />
                {tomPreserveWarning(locale)}
              </p>
            )}
            {applied.mode === 'affectedToPool' && applied.poolPersons > 0 && (
              <p className="text-xs">{texts.notice.assignment}</p>
            )}
            {applied.notes.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-5 text-xs">
                {applied.notes.map((note, index) => (
                  <li key={`${index}:${note}`}>{note}</li>
                ))}
              </ul>
            )}
            <button type="button" className={`${BUTTON_SECONDARY} mt-1`} onClick={onShowOrg}>
              <Network size={16} aria-hidden />
              {texts.notice.showOrg}
            </button>
          </div>
          <button
            type="button"
            onClick={onDismissApplied}
            aria-label={texts.notice.dismiss}
            className="cursor-pointer rounded p-0.5 hover:bg-black/10 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <X size={16} aria-hidden />
          </button>
        </section>
      )}

      <section aria-label={texts.balance.region} className={`${CARD} space-y-2 px-4 py-3`}>
        <ul className="flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <li key={chip.id} title={chip.title} className={`${CHIP} ${chip.style}`}>
              {texts.balance.chip(chip.label, fteText(chip.value))}
            </li>
          ))}
          {summary.istHeads !== undefined && (
            <li
              title={texts.balance.istHeads.title(fteText(2))}
              className={`${CHIP} bg-slate-50 text-slate-800 ring-slate-300`}
            >
              {texts.balance.istHeads.text(summary.istHeads)}
            </li>
          )}
          {summary.cutHeads !== undefined && summary.transferHeads !== undefined && summary.cutHeads + summary.transferHeads > 0 && (
            <li
              title={texts.balance.affectedHeads.title}
              className={`${CHIP} ${summary.headsExceedFte ? 'bg-amber-100 text-amber-950 ring-amber-500' : 'bg-slate-50 text-slate-800 ring-slate-300'}`}
            >
              {texts.balance.affectedHeads.text(summary.cutHeads, summary.transferHeads)}
              {summary.headsExceedFte ? texts.balance.affectedHeads.exceeds : ''}
            </li>
          )}
          {unbalancedNames.length > 0 && (
            <li
              title={(tsaFte > 0 ? texts.balance.unbalanced.titleTsa : texts.balance.unbalanced.title)(unbalancedNames.join('; '))}
              className={`${CHIP} bg-red-600 text-white ring-red-800`}
            >
              {texts.balance.unbalanced.text(unbalancedNames.length)}
            </li>
          )}
          {gaps.length > 0 && (
            <li title={gapSentences.day1} className={`${CHIP} bg-red-600 text-white ring-red-800`}>
              {texts.balance.gaps.day1(gaps.length)}
            </li>
          )}
          {gapsAfterTsa.length > 0 && (
            <li title={gapSentences.afterTsa} className={`${CHIP} bg-amber-100 text-amber-950 ring-amber-500`}>
              {texts.balance.gaps.afterTsa(gapsAfterTsa.length)}
            </li>
          )}
          {demandCovered && (
            <li title={texts.balance.gaps.coveredTitle} className={`${CHIP} bg-emerald-50 text-emerald-900 ring-emerald-300`}>
              {texts.balance.gaps.covered(functionBalance.recordedCount)}
            </li>
          )}
        </ul>
        {alert && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-400 bg-amber-100 px-3 py-2 text-sm text-amber-950">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
            <span>
              <strong>{texts.balance.alertTitle(alert.title)}</strong> {alert.detail}
            </span>
          </p>
        )}
        {staleIds.size > 0 && (
          <p className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            {texts.balance.stale(staleIds.size)}
          </p>
        )}
      </section>

      {tom.length === 0 ? (
        <section className={`${CARD} px-4 py-6 text-center text-sm text-slate-600`}>{texts.empty}</section>
      ) : (
        <div className="grid items-stretch gap-x-4 gap-y-3 md:grid-cols-2">
          <h3 className="px-1 text-sm font-bold max-md:hidden">
            {texts.columns.ist.title} <span className="text-xs font-normal text-slate-500">{texts.columns.ist.note}</span>
          </h3>
          <h3 className="px-1 text-sm font-bold max-md:hidden">
            {texts.columns.soll.title} <span className="text-xs font-normal text-slate-500">{texts.columns.soll.note}</span>
          </h3>

          {tom.map((capability) => {
            const balance = capabilityBalance(capability, locale)
            const capabilityTsaFte = tsaFteOf(capability)
            const showTsaRow = defaultTsaMonths !== undefined || hasTsaData(capability)
            const functionRow = functionRows.get(capability.id)
            const demandNote = functionRow === undefined ? undefined : demandNoteOf(functionRow)
            // Von Hand angelegte Funktionsblöcke haben keine Stellen im IST und damit keine Köpfe.
            const capabilityHeadcount = capability.sourceNodeIds.length === 0 ? undefined : heads.get(capability.id)
            const patch =
              <K extends keyof TomCapabilityEdit>(field: K) =>
              (value: TomCapabilityEdit[K]) =>
                onChange(capability.id, { [field]: value } as TomCapabilityEdit, field)
            // Ein Grade außerhalb der üblichen Auswahl (z. B. aus einer Datei) bleibt wählbar.
            const grades =
              capability.targetGrade === null || gradeOptions.includes(capability.targetGrade)
                ? gradeOptions
                : [...gradeOptions, capability.targetGrade].sort((a, b) => a - b)
            return (
              <Fragment key={capability.id}>
                <article
                  aria-label={texts.ist.label(capability.name)}
                  className="flex flex-col gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5"
                >
                  <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase md:hidden">{texts.columns.ist.title}</p>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold break-words text-slate-900">{capability.name || texts.none.name}</h4>
                      <p className="text-xs text-slate-600">
                        {capability.department || texts.none.department} · {capability.location || texts.none.location} ·{' '}
                        {gradeText(capability.targetGrade, texts.none.grade)}
                      </p>
                    </div>
                    <p className="shrink-0 text-right">
                      <span className="text-xl font-bold tabular-nums">{fteText(capability.istFte)}</span>
                      <span className="text-xs text-slate-500"> {texts.ist.fteUnit}</span>
                      {capabilityHeadcount && (
                        <span className="block text-xs text-slate-600 tabular-nums" title={texts.ist.headsTitle}>
                          {texts.ist.headsCount(capabilityHeadcount.istHeads)}
                        </span>
                      )}
                    </p>
                  </div>
                  <p className="text-xs text-slate-500">
                    {capability.sourceNodeIds.length === 0
                      ? texts.ist.handMade
                      : texts.ist.sources(capability.sourceNodeIds.length, idList(capability.sourceNodeIds))}
                  </p>
                  {staleIds.has(capability.id) && (
                    <p className={`${TAG} w-fit bg-amber-100 text-amber-950 ring-amber-500`}>
                      <TriangleAlert size={11} aria-hidden />
                      {texts.ist.stale}
                    </p>
                  )}
                </article>

                <article
                  aria-label={texts.soll.label(capability.name)}
                  className="flex flex-col gap-2.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 shadow-sm"
                >
                  <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase md:hidden">{texts.columns.soll.title}</p>
                  <div className="flex items-center gap-2">
                    <input
                      id={`${id}-${capability.id}-name`}
                      className={`${INPUT} font-semibold`}
                      value={capability.name}
                      onChange={(event) => patch('name')(event.target.value)}
                      aria-label={texts.soll.nameAria(capability.id)}
                      placeholder={texts.soll.namePlaceholder}
                    />
                    <button
                      type="button"
                      onClick={() => onRemove(capability.id)}
                      aria-label={texts.soll.removeAria(capability.name || capability.id)}
                      title={texts.soll.removeTitle}
                      className="grid size-8 shrink-0 cursor-pointer place-items-center rounded text-slate-500 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                    >
                      <Trash2 size={16} aria-hidden />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <div>
                      <label className={LABEL} htmlFor={`${id}-${capability.id}-department`}>
                        {texts.soll.department}
                      </label>
                      <input
                        id={`${id}-${capability.id}-department`}
                        className={INPUT}
                        value={capability.department}
                        onChange={(event) => patch('department')(event.target.value)}
                        placeholder={texts.none.department}
                      />
                    </div>
                    <div>
                      <label className={LABEL} htmlFor={`${id}-${capability.id}-location`}>
                        {texts.soll.location}
                      </label>
                      <input
                        id={`${id}-${capability.id}-location`}
                        className={INPUT}
                        list={`${id}-locations`}
                        value={capability.location}
                        onChange={(event) => patch('location')(event.target.value.toUpperCase())}
                        maxLength={12}
                        autoComplete="off"
                      />
                    </div>
                    <div>
                      <label className={LABEL} htmlFor={`${id}-${capability.id}-grade`}>
                        {texts.soll.grade.label}
                      </label>
                      <select
                        id={`${id}-${capability.id}-grade`}
                        className={INPUT}
                        value={capability.targetGrade ?? ''}
                        onChange={(event) => patch('targetGrade')(event.target.value === '' ? null : Number(event.target.value))}
                      >
                        <option value="">{texts.soll.grade.none}</option>
                        {grades.map((grade) => (
                          <option key={grade} value={grade}>
                            {grade}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <AmountField label={texts.soll.amounts.keep} value={capability.sollKeepFte} onChange={patch('sollKeepFte')} />
                    <AmountField label={texts.soll.amounts.transfer} value={capability.sollTransferFte} onChange={patch('sollTransferFte')} />
                    <AmountField label={texts.soll.amounts.cut} value={capability.sollCutFte} onChange={patch('sollCutFte')} />
                    <AmountField label={texts.soll.amounts.build} value={capability.sollNewFte} onChange={patch('sollNewFte')} />
                  </div>

                  {showTsaRow && (
                    <div role="group" aria-label={texts.soll.tsaDemand.group} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <AmountField
                        label={texts.soll.tsaDemand.fte.label}
                        title={texts.soll.tsaDemand.fte.title}
                        value={capabilityTsaFte}
                        onChange={patch('tsaFte')}
                      />
                      <OptionalField
                        label={texts.soll.tsaDemand.months.label}
                        title={texts.soll.tsaDemand.months.title(defaultMonths, MAX_TSA_INPUT_MONTHS)}
                        placeholder={String(defaultMonths)}
                        value={capability.tsaDurationMonths}
                        parse={parseMonths}
                        inputMode="numeric"
                        min={1}
                        max={MAX_TSA_INPUT_MONTHS}
                        step={1}
                        onChange={patch('tsaDurationMonths')}
                      />
                      <OptionalField
                        label={texts.soll.tsaDemand.demand.label}
                        title={texts.soll.tsaDemand.demand.title}
                        placeholder={texts.soll.tsaDemand.demand.placeholder}
                        value={capability.operationalDemandFte}
                        parse={parseOptionalAmount}
                        inputMode="decimal"
                        min={0}
                        step={0.5}
                        onChange={patch('operationalDemandFte')}
                      />
                    </div>
                  )}

                  {capabilityHeadcount && (capabilityHeadcount.cutHeads > 0 || capabilityHeadcount.transferHeads > 0) && (
                    <p
                      className={`${CHIP} w-fit ${capabilityHeadcount.headsExceedFte ? 'bg-amber-100 text-amber-950 ring-amber-500' : 'bg-slate-50 text-slate-700 ring-slate-300'}`}
                      title={texts.soll.affected.title}
                    >
                      {texts.soll.affected.text(capabilityHeadcount.cutHeads, capabilityHeadcount.transferHeads)}
                      {capabilityHeadcount.headsExceedFte ? texts.soll.affected.exceeds : ''}
                    </p>
                  )}

                  {functionRow && demandNote && (
                    <p
                      role="status"
                      title={demandStatus.title(
                        fteText(functionRow.demandFte),
                        fteText(functionRow.assignedDay1Fte),
                        fteText(functionRow.assignedAfterTsaFte),
                      )}
                      className={`${CHIP} w-fit ${demandNote.style}`}
                    >
                      {demandNote.text}
                    </p>
                  )}

                  <div>
                    <label className={LABEL} htmlFor={`${id}-${capability.id}-rationale`}>
                      {texts.soll.rationale.label}
                    </label>
                    <textarea
                      id={`${id}-${capability.id}-rationale`}
                      className={`${INPUT} resize-y`}
                      rows={2}
                      value={capability.rationale}
                      onChange={(event) => patch('rationale')(event.target.value)}
                      placeholder={texts.soll.rationale.placeholder}
                    />
                  </div>

                  <p
                    role="status"
                    title={
                      capabilityTsaFte > 0
                        ? texts.soll.balanceTitleTsa(
                            fteText(capability.istFte),
                            fteText(capability.sollKeepFte),
                            fteText(capabilityTsaFte),
                            fteText(capability.sollTransferFte),
                            fteText(capability.sollCutFte),
                          )
                        : texts.soll.balanceTitle(
                            fteText(capability.istFte),
                            fteText(capability.sollKeepFte),
                            fteText(capability.sollTransferFte),
                            fteText(capability.sollCutFte),
                          )
                    }
                    className={`${CHIP} w-fit ${BALANCE_STYLES[balance.status]}`}
                  >
                    {balance.label}
                  </p>
                </article>
              </Fragment>
            )
          })}
        </div>
      )}

      <datalist id={`${id}-locations`}>
        {locationOptions.map((location) => (
          <option key={location} value={location} />
        ))}
      </datalist>
    </div>
  )
}
