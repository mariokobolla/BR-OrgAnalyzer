import { useId, useRef, useState } from 'react'
import { GitCompareArrows, Pencil, Plus, Trash2 } from 'lucide-react'
import { formatDateFor, formatPercentFor, useI18n, type Locale } from '../i18n/index.ts'
import type { RestructuringScenario, ScenarioAuthor } from '../types.ts'
import type { ScenarioInit, ScenarioPatch } from '../utils/board.ts'
import {
  SCENARIO_AUTHORS,
  isValidTsaMonths,
  scenarioAuthorLabel,
  scenarioDefaultName,
  scenarioDisplayName,
  type ScenarioComparison,
} from '../utils/scenarios.ts'
import { MAX_TSA_INPUT_MONTHS } from '../utils/tsa.ts'
import { ScenarioComparePanel } from './ScenarioComparePanel.tsx'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CARD, INPUT, LABEL } from './ui.ts'

export interface ScenarioBarProps {
  /** Szenarien des Boards; leer, solange noch keines angelegt wurde (dann gilt das TOM als impliziter „Management-Plan“) */
  scenarios: readonly RestructuringScenario[]
  /** Kennung des aktiven Szenarios (`Board.activeScenarioId`); ohne gültige Angabe gilt das erste */
  activeScenarioId?: string
  /** Wechselt das aktive Szenario (`switchScenario`) */
  onSwitch: (id: string) => void
  /**
   * Legt ein Szenario als Kopie des aktiven an und macht es aktiv (`addScenario`; gibt es noch keines, bleibt das TOM als
   * „Management-Plan“ erhalten). Szenarien entstehen nur auf diese ausdrückliche Handlung.
   */
  onCreate: (init: ScenarioInit) => void
  /**
   * Ändert Name, Beschreibung, Urheber oder Parameter (`updateScenario(board, id, patch, coalesceKey)`). Jede Eingabe wirkt
   * sofort; `coalesceKey` (`<Kennung>:<Feld>`) fasst das Tippen in einem Feld zu einem Schritt für „Rückgängig“ zusammen.
   */
  onUpdate: (id: string, patch: ScenarioPatch, coalesceKey: string) => void
  /** Löscht ein Szenario (`removeScenario`); die Leiste bietet es nur für das aktive und nie für das letzte an */
  onRemove: (id: string) => void
  /**
   * Rechnet den Vergleich von Szenario B mit Szenario A (`compareScenarios`); mit Angabe öffnet „Vergleichen“ die Ansicht
   * `ScenarioComparePanel` unter der Leiste, ohne sie entfällt die Schaltfläche. Siehe `ScenarioComparePanelProps.compare`.
   */
  compare?: (aId: string, bId: string) => ScenarioComparison | null
}

type Panel = 'create' | 'edit' | 'remove'

const CHIP =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1 text-sm font-semibold ' +
  'text-slate-700 transition-colors hover:bg-slate-100 has-[:checked]:border-blue-800 has-[:checked]:bg-blue-800 ' +
  'has-[:checked]:text-white has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-blue-600'

const FORM = 'space-y-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5'

/** Quote als Prozent in der Schreibweise der Sprache (Französisch mit geschütztem Leerzeichen). */
function percentText(value: number, locale: Locale): string {
  const text = formatPercentFor(value, locale)
  return locale === 'fr' ? text.replace(' %', '\u00A0%') : text
}

/** Ganze Monate von 1 bis 120 wie `updateScenario`; `undefined` bei ungültigem Text. */
function parseMonths(text: string): number | undefined {
  const raw = text.trim()
  const months = Number(raw)
  return /^\d+$/.test(raw) && isValidTsaMonths(months) ? months : undefined
}

/** Zielquote in Prozent („35“, „33,5“ oder „33.5“, höchstens zwei Nachkommastellen) als Anteil von 0 bis 1; sonst `undefined`. */
function parseRatio(text: string): number | undefined {
  const raw = text.trim()
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(raw)) return undefined
  const percent = Number(raw.replace(',', '.'))
  return percent <= 100 ? Math.round(percent * 100) / 10000 : undefined
}

interface ParameterInputProps {
  label: string
  title: string
  /** Gespeicherter Wert in der Schreibweise des Feldes */
  value: string
  /** Gültige Eingabe als Wert des Parameters; `undefined` bei ungültigem Text */
  parse: (text: string) => number | undefined
  inputMode: 'numeric' | 'decimal'
  min: number
  max: number
  step: number
  onCommit: (value: number) => void
}

/**
 * Zahlenfeld für einen Parameter des Szenarios. Beim Tippen zeigt es den getippten Text, meldet jede gültige Eingabe sofort
 * und markiert eine ungültige, ohne sie weiterzugeben; beim Verlassen zeigt es wieder den gespeicherten Wert.
 */
function ParameterInput({ label, title, value, parse, inputMode, min, max, step, onCommit }: ParameterInputProps) {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const invalid = draft !== null && draft.trim() !== '' && parse(draft) === undefined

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
        className={`${INPUT} tabular-nums aria-invalid:border-red-600`}
        value={draft ?? value}
        aria-invalid={invalid}
        onChange={(event) => {
          setDraft(event.target.value)
          const parsed = parse(event.target.value)
          if (parsed !== undefined) onCommit(parsed)
        }}
        onBlur={() => setDraft(null)}
      />
    </div>
  )
}

interface AuthorSelectProps {
  label: string
  value: ScenarioAuthor
  onChange: (author: ScenarioAuthor) => void
}

/** Auswahl des Urhebers: Management oder Betriebsrat. */
function AuthorSelect({ label, value, onChange }: AuthorSelectProps) {
  const { locale } = useI18n()
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <select id={id} className={INPUT} value={value} onChange={(event) => onChange(event.target.value as ScenarioAuthor)}>
        {SCENARIO_AUTHORS.map((author) => (
          <option key={author} value={author}>
            {scenarioAuthorLabel(author, locale)}
          </option>
        ))}
      </select>
    </div>
  )
}

interface CreateFormProps {
  /** Name des Szenarios, dessen TOM kopiert wird; `null`, solange noch kein Szenario angelegt ist */
  source: string | null
  /** Name, unter dem das heutige TOM bleibt, wenn es noch kein Szenario gibt */
  implicitName: string
  onSubmit: (init: ScenarioInit) => void
  onCancel: () => void
}

/** Formular „Neues Szenario“: Name und Urheber; ohne Name schlägt das Board den Namen nach dem Urheber vor. */
function CreateForm({ source, implicitName, onSubmit, onCancel }: CreateFormProps) {
  const { locale, t } = useI18n()
  const text = t.scenarioUi.bar.create
  const id = useId()
  const [name, setName] = useState('')
  const [author, setAuthor] = useState<ScenarioAuthor>('works_council')
  const trimmed = name.trim()

  return (
    <form
      aria-label={text.legend}
      className={FORM}
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit({ ...(trimmed === '' ? {} : { name: trimmed }), author })
      }}
    >
      <p className="text-xs font-semibold text-slate-700">{text.legend}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-name`} className={LABEL}>
            {text.name}
          </label>
          <input
            id={`${id}-name`}
            className={INPUT}
            value={name}
            placeholder={scenarioDefaultName(author, locale)}
            onChange={(event) => setName(event.target.value)}
            autoFocus
            autoComplete="off"
          />
        </div>
        <AuthorSelect label={text.author} value={author} onChange={setAuthor} />
      </div>
      <p className="text-xs text-slate-600">{source === null ? text.noteFirst(implicitName) : text.note(source)}</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={BUTTON_PRIMARY}>
          {text.submit}
        </button>
        <button type="button" className={BUTTON_SECONDARY} onClick={onCancel}>
          {t.common.cancel}
        </button>
      </div>
    </form>
  )
}

interface EditFormProps {
  scenario: RestructuringScenario
  onUpdate: ScenarioBarProps['onUpdate']
}

/** Formular „Szenario bearbeiten“: Jede Eingabe wirkt sofort (ein Schritt für „Rückgängig“ je Feld und Tippfolge). */
function EditForm({ scenario, onUpdate }: EditFormProps) {
  const { t } = useI18n()
  const text = t.scenarioUi.bar.edit
  const id = useId()
  const key = (field: string) => `${scenario.id}:${field}`
  const { tsaMonths, targetTransferRatio } = scenario.parameters

  return (
    <div role="group" aria-label={text.legend} className={FORM}>
      <p className="text-xs font-semibold text-slate-700">{text.legend}</p>
      <div>
        <label htmlFor={`${id}-name`} className={LABEL}>
          {text.name}
        </label>
        <input
          id={`${id}-name`}
          className={`${INPUT} font-semibold`}
          value={scenario.name}
          placeholder={text.namePlaceholder}
          onChange={(event) => onUpdate(scenario.id, { name: event.target.value }, key('name'))}
          autoComplete="off"
        />
      </div>
      <div>
        <label htmlFor={`${id}-description`} className={LABEL}>
          {text.description}
        </label>
        <textarea
          id={`${id}-description`}
          className={`${INPUT} resize-y`}
          rows={2}
          value={scenario.description}
          placeholder={text.descriptionPlaceholder}
          onChange={(event) => onUpdate(scenario.id, { description: event.target.value }, key('description'))}
        />
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <AuthorSelect
          label={text.author}
          value={scenario.author}
          onChange={(author) => onUpdate(scenario.id, { author }, key('author'))}
        />
        <ParameterInput
          label={text.tsaMonths.label}
          title={text.tsaMonths.title(MAX_TSA_INPUT_MONTHS)}
          value={String(tsaMonths)}
          parse={parseMonths}
          inputMode="numeric"
          min={1}
          max={MAX_TSA_INPUT_MONTHS}
          step={1}
          onCommit={(value) => onUpdate(scenario.id, { parameters: { tsaMonths: value } }, key('tsaMonths'))}
        />
        <ParameterInput
          label={text.targetRatio.label}
          title={text.targetRatio.title}
          value={String(Math.round(targetTransferRatio * 10000) / 100)}
          parse={parseRatio}
          inputMode="decimal"
          min={0}
          max={100}
          step={1}
          onCommit={(value) => onUpdate(scenario.id, { parameters: { targetTransferRatio: value } }, key('targetTransferRatio'))}
        />
      </div>
    </div>
  )
}

/**
 * Leiste der Szenarien über dem TOM-Designer: Auswahl des aktiven Szenarios (Management-Plan, BR-Gegenentwurf …), Angaben dazu
 * und die Aktionen „Neues Szenario“ (Kopie des aktiven; Urheber und Name wählbar), „Bearbeiten“ (Name, Beschreibung, Urheber,
 * TSA-Laufzeit und Zielquote), „Löschen“ (nie das letzte, nach Rückfrage) und „Vergleichen“. Solange es kein Szenario gibt, steht
 * der implizite „Management-Plan“ da; ein Szenario entsteht nur auf ausdrücklichen Wunsch. Reine Darstellung: Die Änderungen
 * führt die Anwendung über die Aktionen des Boards aus.
 */
export function ScenarioBar({ scenarios, activeScenarioId, onSwitch, onCreate, onUpdate, onRemove, compare }: ScenarioBarProps) {
  const { locale, t } = useI18n()
  const text = t.scenarioUi.bar
  const id = useId()
  const [panel, setPanel] = useState<Panel | null>(null)
  const [compareOpen, setCompareOpen] = useState(false)
  /** Schaltfläche, die das Formular geöffnet hat: Beim Schließen bekommt sie den Fokus zurück */
  const trigger = useRef<HTMLElement | null>(null)

  const implicit = scenarios.length === 0
  const active = scenarios.find((scenario) => scenario.id === activeScenarioId) ?? scenarios[0]
  const implicitName = scenarioDefaultName('management', locale)
  /** Die Vergleichsansicht steht nur, solange es mit Vergleich und mindestens zwei Szenarien etwas zu vergleichen gibt */
  const showCompare = compare !== undefined && compareOpen && scenarios.length >= 2

  const toggle = (next: Panel) => (event: { currentTarget: HTMLElement }) => {
    trigger.current = event.currentTarget
    setPanel((current) => (current === next ? null : next))
  }
  const close = () => {
    setPanel(null)
    trigger.current?.focus()
  }

  return (
    <section aria-label={text.region} className={`${CARD} space-y-3 px-4 py-3`}>
      <div>
        <h2 className="text-base font-bold">{text.title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">{text.intro(t.tom.apply.button.label)}</p>
      </div>

      {implicit ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-800 bg-blue-800 px-3 py-1 text-sm font-semibold text-white">
            {implicitName}{' '}
            <span className="text-[11px] font-medium opacity-80">· {text.implicit.tag}</span>
          </span>
          <p className="flex-1 text-xs text-slate-600">{text.implicit.hint(implicitName)}</p>
        </div>
      ) : (
        <div role="radiogroup" aria-label={text.choose} className="flex flex-wrap gap-1.5">
          {scenarios.map((scenario) => (
            <label key={scenario.id} className={CHIP}>
              <input
                type="radio"
                name={`${id}-scenario`}
                value={scenario.id}
                className="sr-only"
                checked={scenario.id === active?.id}
                onChange={() => onSwitch(scenario.id)}
              />
              {scenarioDisplayName(scenario)}{' '}
              <span className="text-[11px] font-medium opacity-80">· {scenarioAuthorLabel(scenario.author, locale)}</span>
            </label>
          ))}
        </div>
      )}

      {active && (
        <div className="space-y-0.5 text-xs text-slate-600">
          <p>
            {text.details.tsaMonths(active.parameters.tsaMonths)} ·{' '}
            {active.parameters.targetTransferRatio > 0
              ? text.details.targetRatio(percentText(active.parameters.targetTransferRatio, locale))
              : text.details.noTargetRatio}
            {active.createdAt !== '' && <> · {text.details.created(formatDateFor(active.createdAt, locale))}</>}
          </p>
          {active.description.trim() !== '' && <p className="whitespace-pre-line text-slate-700">{active.description}</p>}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={BUTTON_SECONDARY}
          aria-expanded={panel === 'create'}
          title={implicit ? text.actions.createFirst.title : text.actions.create.title}
          onClick={toggle('create')}
        >
          <Plus size={16} aria-hidden />
          {implicit ? text.actions.createFirst.label : text.actions.create.label}
        </button>
        {active && (
          <>
            <button
              type="button"
              className={BUTTON_SECONDARY}
              aria-expanded={panel === 'edit'}
              title={text.actions.edit.title}
              onClick={toggle('edit')}
            >
              <Pencil size={16} aria-hidden />
              {t.common.edit}
            </button>
            <button
              type="button"
              className={BUTTON_SECONDARY}
              aria-expanded={panel === 'remove'}
              disabled={scenarios.length < 2}
              title={scenarios.length < 2 ? text.actions.remove.last : text.actions.remove.title}
              onClick={toggle('remove')}
            >
              <Trash2 size={16} aria-hidden />
              {text.actions.remove.label}
            </button>
          </>
        )}
        {compare && (
          <button
            type="button"
            className={BUTTON_SECONDARY}
            aria-expanded={showCompare}
            aria-controls={showCompare ? `${id}-compare` : undefined}
            disabled={scenarios.length < 2}
            title={scenarios.length < 2 ? text.actions.compare.needTwo : text.actions.compare.title}
            onClick={() => setCompareOpen((current) => !current)}
          >
            <GitCompareArrows size={16} aria-hidden />
            {text.actions.compare.label}
          </button>
        )}
      </div>

      {panel === 'create' && (
        <CreateForm
          source={active ? scenarioDisplayName(active) : null}
          implicitName={implicitName}
          onSubmit={(init) => {
            onCreate(init)
            close()
          }}
          onCancel={close}
        />
      )}
      {panel === 'edit' && active && <EditForm key={active.id} scenario={active} onUpdate={onUpdate} />}
      {panel === 'remove' && active && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2.5 text-sm text-red-950">
          <p className="flex-1">{text.remove.confirm(scenarioDisplayName(active))}</p>
          <button
            type="button"
            className={BUTTON_PRIMARY}
            onClick={() => {
              onRemove(active.id)
              close()
            }}
          >
            {text.remove.submit}
          </button>
          <button type="button" className={BUTTON_SECONDARY} onClick={close}>
            {t.common.cancel}
          </button>
        </div>
      )}

      {showCompare && (
        <div id={`${id}-compare`}>
          <ScenarioComparePanel
            scenarios={scenarios}
            activeScenarioId={active?.id}
            compare={compare}
            onClose={() => setCompareOpen(false)}
          />
        </div>
      )}
    </section>
  )
}
