import { Fragment, useEffect, useId, useRef, useState } from 'react'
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
import type { TomCapability, TomSummary } from '../types.ts'
import { formatFte, roundFte } from '../utils/fte.ts'
import {
  DEFAULT_TOM_APPLY_MODE,
  TOM_APPLY_MODE_LABELS,
  TOM_PRESERVE_WARNING,
  capabilityBalance,
  nextCapabilityId,
  type CapabilityHeads,
  type CapabilityStatus,
  type TomApplyMode,
  type TomCapabilityEdit,
} from '../utils/tom.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CARD, HINT_TEXT, INPUT, LABEL, RADIO_OPTION, TAG } from './ui.ts'

/** Erläuterung unter jeder Option von „In SOLL-Organisation & Pool überführen“. */
const MODE_HINTS: Readonly<Record<TomApplyMode, string>> = {
  affectedToPool:
    'Unveränderte Teams bleiben besetzt. Nur gekürzte, geteilte oder übergehende Funktionsblöcke werden geleert: Alle ihre Personen kommen neutral in den Pool (keine Vorauswahl, kein Vermerk „Übergang § 613a“), im SOLL entstehen so viele Vakanzen (§ 93), wie das TOM an Verbleib und Aufbau vorsieht. Wer bleibt, steht danach zur fairen Auswahl.',
  preserve:
    'Je Funktionsblock bleiben Personen bis zum Verbleib-Volumen in der Reihenfolge des Organigramms auf ihren Stellen; wessen Stelle auf Übergang oder Abbau fällt, kommt in den Pool. Neue Stellen entstehen als Vakanz.',
  tabulaRasa:
    'Simulation „freiwillige Neubewerbung“ für flächendeckende Bewerbungsverfahren: Es entstehen so viele Vakanzen (§ 93), wie das TOM an Verbleib und Aufbau vorsieht, und alle Personen kommen in den Pool, auch aus unveränderten Blöcken.',
}

/** Kurzname des Modus in der Meldung nach der Überführung. */
const MODE_NAMES: Readonly<Record<TomApplyMode, string>> = {
  affectedToPool: 'Betroffene Blöcke neutral im Pool',
  preserve: 'Bestand vorläufig fortgeschrieben',
  tabulaRasa: 'Tabula Rasa',
}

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
  notes: readonly string[]
}

interface TomDesignerProps {
  tom: readonly TomCapability[]
  summary: TomSummary
  /** Köpfe je Funktionsblock aus dem IST-Organigramm (Schlüssel: Kennung); das Arbeitsrecht zählt Köpfe, nicht FTE */
  heads: ReadonlyMap<string, CapabilityHeads>
  /** Hinweis zu Betriebsänderung und Sozialplan; null ohne Anlass */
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
}

/**
 * Zahlenfeld für FTE in 0,5er Schritten. Solange man tippt, zeigt es den getippten Text (eine halb getippte Zahl wie „2,“
 * springt nicht zurück) und gibt eine gültige Menge sofort ans TOM weiter; beim Verlassen zeigt es wieder den
 * gespeicherten Wert.
 */
function AmountField({ label, value, onChange }: AmountFieldProps) {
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

function idList(ids: readonly string[]): string {
  const shown = ids.slice(0, 8).join(', ')
  return ids.length > 8 ? `${shown} … (+${ids.length - 8})` : shown
}

function gradeText(grade: number | null): string {
  return grade === null ? 'ohne Grade' : `G${grade}`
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
}: TomDesignerProps) {
  const id = useId()
  const [mode, setMode] = useState<TomApplyMode>(DEFAULT_TOM_APPLY_MODE)
  const [keepLeaders, setKeepLeaders] = useState(true)
  /** Kennung des gerade angelegten Funktionsblocks, dessen Namensfeld den Fokus bekommt, sobald er dasteht */
  const focusAfterAdd = useRef<string | null>(null)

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

  const chips: { label: string; value: number; style: string; title: string }[] = [
    {
      label: 'IST-FTE',
      value: summary.istFte,
      style: 'bg-slate-50 text-slate-800 ring-slate-300',
      title: 'Stellenvolumen aller Funktionsblöcke im IST (Stellen mit Stellenanteil, vakante eingeschlossen)',
    },
    {
      label: 'Verbleib Bank SE (FTE)',
      value: summary.keepFte,
      style: 'bg-emerald-50 text-emerald-900 ring-emerald-300',
      title: 'Stellenvolumen, das in der Bank SE (Alt-AG) verbleibt',
    },
    {
      label: 'Übergang § 613a (FTE)',
      value: summary.transferFte,
      style: summary.transferFte > 0 ? 'bg-indigo-50 text-indigo-900 ring-indigo-300' : 'bg-slate-50 text-slate-500 ring-slate-300',
      title: 'Stellenvolumen, das im Betriebsübergang (§ 613a BGB) an die Käufer-Gesellschaft übergeht',
    },
    {
      label: 'Netto-Abbau (FTE)',
      value: summary.cutFte,
      style: summary.cutFte > 0 ? 'bg-red-600 text-white ring-red-800' : 'bg-slate-50 text-slate-500 ring-slate-300',
      title: 'Stellenvolumen, das netto wegfällt',
    },
    {
      label: 'Aufbau (FTE)',
      value: summary.newFte,
      style: summary.newFte > 0 ? 'bg-blue-50 text-blue-900 ring-blue-300' : 'bg-slate-50 text-slate-500 ring-slate-300',
      title: 'Geplanter Aufbau neuer Stellen (Ausschreibung nach § 93 BetrVG prüfen)',
    },
  ]

  return (
    <div className="space-y-4">
      <section aria-label="TOM-Designer" className={`${CARD} space-y-3 px-4 py-3`}>
        <div>
          <h2 className="text-base font-bold">TOM-Designer (FTE-Planung)</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Target Operating Model: Das IST-Organigramm wird zu Funktionsblöcken mit ihrem Stellenvolumen in FTE
            verdichtet. Im SOLL-TOM planen Sie je Funktionsblock, wie viel in der Bank SE verbleibt, im Betriebsübergang
            (§ 613a BGB) übergeht, wegfällt oder neu aufgebaut wird. Daraus entsteht die SOLL-Organisation samt
            Mitarbeiter-Pool.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={BUTTON_SECONDARY}
            onClick={onDerive}
            title="Verdichtet das IST-Organigramm nach Abteilung, Standort und Funktion zu Funktionsblöcken (ersetzt das vorhandene TOM)"
          >
            <ScanSearch size={16} aria-hidden />
            Aus IST-Organisation ableiten (Reverse Engineering)
          </button>
          <button type="button" className={BUTTON_SECONDARY} onClick={add} title="Legt einen Funktionsblock von Hand an">
            <Plus size={16} aria-hidden />
            Funktionsblock hinzufügen
          </button>
          <button
            type="button"
            className={BUTTON_SECONDARY}
            onClick={onUndo}
            disabled={!canUndo}
            title="Letzte Änderung an IST, SOLL, Pool oder TOM rückgängig machen (Strg+Z)"
          >
            <Undo2 size={16} aria-hidden />
            Rückgängig
          </button>
          <button
            type="button"
            className={BUTTON_SECONDARY}
            onClick={onRedo}
            disabled={!canRedo}
            title="Zuletzt rückgängig gemachte Änderung wiederholen (Strg+Y oder Strg+Umschalt+Z)"
          >
            <Redo2 size={16} aria-hidden />
            Wiederholen
          </button>
        </div>

        <fieldset className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
          <legend className="px-1 text-xs font-semibold text-slate-700">SOLL-Organisation und Pool aus dem TOM erzeugen</legend>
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
                  {TOM_APPLY_MODE_LABELS[option]}
                  <span className={HINT_TEXT}>{MODE_HINTS[option]}</span>
                  {option === 'preserve' && (
                    <span className="mt-1 flex items-start gap-1 text-xs font-semibold text-amber-900">
                      <TriangleAlert size={13} className="mt-0.5 shrink-0" aria-hidden />
                      {TOM_PRESERVE_WARNING}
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
              Führungsstellen bleiben direkt besetzt (nur bei Tabula Rasa)
            </label>
            <button
              type="button"
              className={`${BUTTON_PRIMARY} ml-auto`}
              onClick={() => onApply(mode, keepLeaders)}
              disabled={tom.length === 0}
              title="Ersetzt SOLL-Organisation und Mitarbeiter-Pool durch den aus dem TOM abgeleiteten Stand"
            >
              <ArrowRightLeft size={16} aria-hidden />
              In SOLL-Organisation &amp; Pool überführen
            </button>
          </div>
        </fieldset>
      </section>

      {applied && (
        <section
          aria-label="Ergebnis der Überführung"
          className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-950"
        >
          <Check size={18} className="mt-0.5 shrink-0" aria-hidden />
          <div className="flex-1 space-y-1">
            <p>
              <strong>Das SOLL wurde aus dem TOM abgeleitet</strong> ({MODE_NAMES[applied.mode]}):{' '}
              {applied.positions} {applied.positions === 1 ? 'Stelle' : 'Stellen'} im SOLL, davon {applied.vacancies}{' '}
              {applied.vacancies === 1 ? 'Vakanz' : 'Vakanzen'} (§ 93 BetrVG); {applied.poolPersons}{' '}
              {applied.poolPersons === 1 ? 'Person' : 'Personen'} im Mitarbeiter-Pool
              {applied.transferPersons > 0 ? ` (davon ${applied.transferPersons} mit vorgesehenem Übergang nach § 613a BGB)` : ''}.
              „Rückgängig“ stellt den bisherigen Stand wieder her.
            </p>
            {applied.mode === 'preserve' && (
              <p className="flex items-start gap-1.5 rounded-md border border-amber-400 bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-950">
                <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden />
                {TOM_PRESERVE_WARNING}
              </p>
            )}
            {applied.mode === 'affectedToPool' && applied.poolPersons > 0 && (
              <p className="text-xs">
                Wer auf den Vakanzen bleibt, ist noch offen: Die Zuordnung erfolgt im Organigramm per Drag &amp; Drop oder
                über „Stelle zuweisen“ im Mitarbeiter-Pool.
              </p>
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
              Zum Organigramm wechseln
            </button>
          </div>
          <button
            type="button"
            onClick={onDismissApplied}
            aria-label="Meldung schließen"
            className="cursor-pointer rounded p-0.5 hover:bg-black/10 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <X size={16} aria-hidden />
          </button>
        </section>
      )}

      <section aria-label="FTE-Bilanz" className={`${CARD} space-y-2 px-4 py-3`}>
        <ul className="flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <li key={chip.label} title={chip.title} className={`${CHIP} ${chip.style}`}>
              {chip.label}: {formatFte(chip.value)}
            </li>
          ))}
          {summary.istHeads !== undefined && (
            <li
              title="Köpfe (Personen) auf den Stellen aller Funktionsblöcke im IST: Das Arbeitsrecht (§ 111 BetrVG, § 17 KSchG) zählt Köpfe, nicht FTE. Auf 2,0 FTE können vier Teilzeitkräfte sitzen."
              className={`${CHIP} bg-slate-50 text-slate-800 ring-slate-300`}
            >
              IST-Köpfe (Headcount): {summary.istHeads}
            </li>
          )}
          {summary.cutHeads !== undefined && summary.transferHeads !== undefined && summary.cutHeads + summary.transferHeads > 0 && (
            <li
              title="Köpfe auf den Stellen, die bei „Bestand vorläufig fortschreiben“ (Listenreihenfolge) auf Abbau oder Übergang fallen: ein rechnerischer Anhaltswert, keine Auswahl von Personen"
              className={`${CHIP} ${summary.headsExceedFte ? 'bg-amber-100 text-amber-950 ring-amber-500' : 'bg-slate-50 text-slate-800 ring-slate-300'}`}
            >
              Betroffene Köpfe: {summary.cutHeads} im Abbau · {summary.transferHeads} im Übergang
              {summary.headsExceedFte ? ' (mehr Köpfe als FTE)' : ''}
            </li>
          )}
          {unbalancedNames.length > 0 && (
            <li
              title={`Verbleib, Übergang und Abbau entsprechen nicht dem IST-FTE: ${unbalancedNames.join('; ')}`}
              className={`${CHIP} bg-red-600 text-white ring-red-800`}
            >
              ⚡ Unstimmige Summe: {unbalancedNames.length} {unbalancedNames.length === 1 ? 'Funktionsblock' : 'Funktionsblöcke'}
            </li>
          )}
        </ul>
        {alert && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-400 bg-amber-100 px-3 py-2 text-sm text-amber-950">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
            <span>
              <strong>{alert.title}:</strong> {alert.detail}
            </span>
          </p>
        )}
        {staleIds.size > 0 && (
          <p className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            Das IST-Organigramm hat sich seit der Ableitung geändert ({staleIds.size}{' '}
            {staleIds.size === 1 ? 'Funktionsblock weicht' : 'Funktionsblöcke weichen'} ab). „Aus IST-Organisation
            ableiten“ erstellt das TOM neu; die bisherige Planung geht dabei verloren (Rückgängig möglich).
          </p>
        )}
      </section>

      {tom.length === 0 ? (
        <section className={`${CARD} px-4 py-6 text-center text-sm text-slate-600`}>
          Noch kein TOM. Mit „Aus IST-Organisation ableiten“ entstehen die Funktionsblöcke aus dem Organigramm; alternativ
          lässt sich ein Funktionsblock von Hand anlegen.
        </section>
      ) : (
        <div className="grid items-stretch gap-x-4 gap-y-3 md:grid-cols-2">
          <h3 className="px-1 text-sm font-bold max-md:hidden">
            IST-TOM <span className="text-xs font-normal text-slate-500">Referenz, schreibgeschützt</span>
          </h3>
          <h3 className="px-1 text-sm font-bold max-md:hidden">
            SOLL-TOM <span className="text-xs font-normal text-slate-500">Planung in FTE</span>
          </h3>

          {tom.map((capability) => {
            const balance = capabilityBalance(capability)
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
                  aria-label={`IST: ${capability.name}`}
                  className="flex flex-col gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5"
                >
                  <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase md:hidden">IST-TOM</p>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold break-words text-slate-900">{capability.name || 'ohne Bezeichnung'}</h4>
                      <p className="text-xs text-slate-600">
                        {capability.department || 'ohne Abteilung'} · {capability.location || 'ohne Standort'} ·{' '}
                        {gradeText(capability.targetGrade)}
                      </p>
                    </div>
                    <p className="shrink-0 text-right">
                      <span className="text-xl font-bold tabular-nums">{formatFte(capability.istFte)}</span>
                      <span className="text-xs text-slate-500"> FTE</span>
                      {capabilityHeadcount && (
                        <span
                          className="block text-xs text-slate-600 tabular-nums"
                          title="IST-Köpfe (Headcount): Personen auf den Stellen dieses Funktionsblocks; jede Teilzeitkraft zählt voll"
                        >
                          {capabilityHeadcount.istHeads} {capabilityHeadcount.istHeads === 1 ? 'Kopf' : 'Köpfe'}
                        </span>
                      )}
                    </p>
                  </div>
                  <p className="text-xs text-slate-500">
                    {capability.sourceNodeIds.length === 0
                      ? 'Von Hand angelegt: keine Stellen im IST.'
                      : `${capability.sourceNodeIds.length} ${capability.sourceNodeIds.length === 1 ? 'Stelle' : 'Stellen'}: ${idList(capability.sourceNodeIds)}`}
                  </p>
                  {staleIds.has(capability.id) && (
                    <p className={`${TAG} w-fit bg-amber-100 text-amber-950 ring-amber-500`}>
                      <TriangleAlert size={11} aria-hidden />
                      IST seit der Ableitung geändert
                    </p>
                  )}
                </article>

                <article
                  aria-label={`SOLL: ${capability.name}`}
                  className="flex flex-col gap-2.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 shadow-sm"
                >
                  <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase md:hidden">SOLL-TOM</p>
                  <div className="flex items-center gap-2">
                    <input
                      id={`${id}-${capability.id}-name`}
                      className={`${INPUT} font-semibold`}
                      value={capability.name}
                      onChange={(event) => patch('name')(event.target.value)}
                      aria-label={`Name des Funktionsblocks ${capability.id}`}
                      placeholder="Funktionsblock / Aufgabe"
                    />
                    <button
                      type="button"
                      onClick={() => onRemove(capability.id)}
                      aria-label={`Funktionsblock ${capability.name || capability.id} entfernen`}
                      title="Funktionsblock entfernen (Rückgängig möglich)"
                      className="grid size-8 shrink-0 cursor-pointer place-items-center rounded text-slate-500 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                    >
                      <Trash2 size={16} aria-hidden />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <div>
                      <label className={LABEL} htmlFor={`${id}-${capability.id}-department`}>
                        Abteilung
                      </label>
                      <input
                        id={`${id}-${capability.id}-department`}
                        className={INPUT}
                        value={capability.department}
                        onChange={(event) => patch('department')(event.target.value)}
                        placeholder="ohne Abteilung"
                      />
                    </div>
                    <div>
                      <label className={LABEL} htmlFor={`${id}-${capability.id}-location`}>
                        Standort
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
                        Grade neuer Stellen
                      </label>
                      <select
                        id={`${id}-${capability.id}-grade`}
                        className={INPUT}
                        value={capability.targetGrade ?? ''}
                        onChange={(event) => patch('targetGrade')(event.target.value === '' ? null : Number(event.target.value))}
                      >
                        <option value="">– ohne –</option>
                        {grades.map((grade) => (
                          <option key={grade} value={grade}>
                            {grade}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <AmountField label="Verbleib Bank SE" value={capability.sollKeepFte} onChange={patch('sollKeepFte')} />
                    <AmountField label="Übergang § 613a" value={capability.sollTransferFte} onChange={patch('sollTransferFte')} />
                    <AmountField label="Wegfall / Abbau" value={capability.sollCutFte} onChange={patch('sollCutFte')} />
                    <AmountField label="Neuaufbau" value={capability.sollNewFte} onChange={patch('sollNewFte')} />
                  </div>

                  {capabilityHeadcount && (capabilityHeadcount.cutHeads > 0 || capabilityHeadcount.transferHeads > 0) && (
                    <p
                      className={`${CHIP} w-fit ${capabilityHeadcount.headsExceedFte ? 'bg-amber-100 text-amber-950 ring-amber-500' : 'bg-slate-50 text-slate-700 ring-slate-300'}`}
                      title="Köpfe auf den Stellen, die bei „Bestand vorläufig fortschreiben“ (Listenreihenfolge) auf Abbau oder Übergang fallen: ein rechnerischer Anhaltswert, keine Auswahl von Personen; das Arbeitsrecht zählt Köpfe, nicht FTE"
                    >
                      Betroffen: {capabilityHeadcount.cutHeads} {capabilityHeadcount.cutHeads === 1 ? 'Kopf' : 'Köpfe'} im Abbau
                      · {capabilityHeadcount.transferHeads} im Übergang
                      {capabilityHeadcount.headsExceedFte ? ' – mehr Köpfe als FTE (Teilzeit)' : ''}
                    </p>
                  )}

                  <div>
                    <label className={LABEL} htmlFor={`${id}-${capability.id}-rationale`}>
                      Begründung / Anmerkung
                    </label>
                    <textarea
                      id={`${id}-${capability.id}-rationale`}
                      className={`${INPUT} resize-y`}
                      rows={2}
                      value={capability.rationale}
                      onChange={(event) => patch('rationale')(event.target.value)}
                      placeholder="z. B. Volumenrückgang nach dem Verkauf"
                    />
                  </div>

                  <p
                    role="status"
                    title={`IST ${formatFte(capability.istFte)} FTE = Verbleib ${formatFte(capability.sollKeepFte)} + Übergang ${formatFte(capability.sollTransferFte)} + Abbau ${formatFte(capability.sollCutFte)}`}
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
