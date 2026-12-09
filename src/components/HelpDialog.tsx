import { useEffect, useId, useRef } from 'react'
import { BookOpen, ExternalLink, Gauge, Keyboard, ListOrdered, Palette, Presentation } from 'lucide-react'
import { useI18n, type Messages } from '../i18n/index.ts'
import type { FindingKind } from '../types.ts'
import { MAX_DIRECT_REPORTS } from '../utils/betrvg.ts'
import { FINDING_STYLES, OUTSIDE_BADGE } from './findingStyles.ts'
import { BUTTON_PRIMARY, TAG } from './ui.ts'
import { VersionBadge } from './VersionBadge.tsx'

interface HelpDialogProps {
  onClose: () => void
}

/** Eine Zeile der Farblegende: Farbmarke mit Namen und Bedeutung. Die Farben stammen aus `FINDING_STYLES`, wie die Kacheln. */
interface LegendEntry {
  /** Kennung der Farbe (Schlüssel im Wörterbuch) */
  id: string
  /** Klassen der Farbmarke */
  chip: string
  name: string
  text: string
}

const badge = (kind: FindingKind) => FINDING_STYLES[kind].badge

/** Die fünf Hauptfarben, nach denen man im Organigramm zuerst schaut. */
function mainLegend({ main }: Messages['help']['colors']): readonly LegendEntry[] {
  return [
    { id: 'yellow', chip: badge('VERSETZUNG_99'), ...main.yellow },
    { id: 'green', chip: badge('NEUE_STELLE_93'), ...main.green },
    { id: 'purple', chip: badge('HOEHERGRUPPIERUNG'), ...main.purple },
    { id: 'red', chip: badge('WEGFALL'), ...main.red },
    { id: 'blue', chip: 'bg-blue-100 text-blue-900 ring-blue-400/70', ...main.blue },
  ]
}

/** Weitere Kennzeichnungen. */
function moreLegend({ more }: Messages['help']['colors']): readonly LegendEntry[] {
  return [
    { id: 'orange', chip: badge('FUEHRUNGSSPANNE'), name: more.orange.name, text: more.orange.text(MAX_DIRECT_REPORTS) },
    { id: 'teal', chip: badge('FREMDPERSONAL_92'), ...more.teal },
    { id: 'skyBlue', chip: badge('STELLENAENDERUNG'), ...more.skyBlue },
    { id: 'amber', chip: badge('VERBLEIB_POOL'), ...more.amber },
    { id: 'indigo', chip: 'bg-indigo-50 text-indigo-900 ring-indigo-300', ...more.indigo },
    { id: 'grey', chip: OUTSIDE_BADGE, ...more.grey },
  ]
}

const SHORTCUT_IDS = ['undo', 'redo', 'search', 'close'] as const

const STEP_IDS = ['record', 'plan', 'share'] as const

/** Die Punkte des Abschnitts zum Restrukturierungs-Cockpit in der Reihenfolge der Darstellung. */
const COCKPIT_IDS = ['entities', 'balances', 'tsa', 'scenarios', 'explorer', 'mandate', 'posting', 'documents'] as const

/** Kurzanleitung in drei Schritten, Farblegende der Kacheln, Tastenkürzel und Restrukturierungs-Cockpit; öffnet über das Hilfe-Symbol der Kopfzeile. */
export function HelpDialog({ onClose }: HelpDialogProps) {
  const { t } = useI18n()
  const text = t.help
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const legend = (entries: readonly LegendEntry[]) => (
    <ul className="space-y-1.5">
      {entries.map(({ id: entryId, chip, name, text: meaning }) => (
        <li key={entryId} className="flex items-start gap-2 text-sm text-slate-700">
          <span className={`${TAG} mt-0.5 w-24 shrink-0 justify-center ${chip}`}>{name}</span>
          <span>{meaning}</span>
        </li>
      ))}
    </ul>
  )

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby={`${id}-heading`}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(44rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 open:flex"
    >
      <h2 id={`${id}-heading`} className="shrink-0 border-b border-slate-200 px-5 py-3 text-base font-bold">
        {text.title}
      </h2>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <section aria-labelledby={`${id}-steps`}>
          <h3 id={`${id}-steps`} className="flex items-center gap-1.5 text-sm font-bold">
            <ListOrdered size={15} className="text-blue-800" aria-hidden />
            {text.steps.heading}
          </h3>
          <ol className="mt-2 space-y-2 text-sm text-slate-700">
            {STEP_IDS.map((stepId, index) => (
              <li key={stepId} className="flex gap-2.5">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-blue-900 text-xs font-bold text-white" aria-hidden>
                  {index + 1}
                </span>
                <span>
                  <strong>{text.label(text.steps[stepId].title)}</strong> {text.steps[stepId].text}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby={`${id}-colors`}>
          <h3 id={`${id}-colors`} className="flex items-center gap-1.5 text-sm font-bold">
            <Palette size={15} className="text-blue-800" aria-hidden />
            {text.colors.heading}
          </h3>
          <div className="mt-2 space-y-3">
            {legend(mainLegend(text.colors))}
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-semibold text-blue-900 [&::-webkit-details-marker]:hidden">
                <BookOpen size={13} aria-hidden />
                {text.colors.moreToggle}
              </summary>
              <div className="mt-2">{legend(moreLegend(text.colors))}</div>
            </details>
          </div>
        </section>

        <section aria-labelledby={`${id}-keys`}>
          <h3 id={`${id}-keys`} className="flex items-center gap-1.5 text-sm font-bold">
            <Keyboard size={15} className="text-blue-800" aria-hidden />
            {text.shortcuts.heading}
          </h3>
          <dl className="mt-2 grid gap-x-4 gap-y-1.5 text-sm text-slate-700 sm:grid-cols-[auto_1fr]">
            {SHORTCUT_IDS.map((shortcutId) => (
              <div key={shortcutId} className="contents">
                <dt>
                  <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-xs text-slate-800">{text.shortcuts[shortcutId].keys}</kbd>
                </dt>
                <dd>{text.shortcuts[shortcutId].action}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-1.5 text-xs text-slate-500">{text.shortcuts.note}</p>
        </section>

        <section aria-labelledby={`${id}-cockpit`}>
          <h3 id={`${id}-cockpit`} className="flex items-center gap-1.5 text-sm font-bold">
            <Gauge size={15} className="text-blue-800" aria-hidden />
            {text.cockpit.heading}
          </h3>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
            {COCKPIT_IDS.map((itemId) => (
              <li key={itemId}>
                <strong>{text.label(text.cockpit[itemId].title)}</strong> {text.cockpit[itemId].text}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby={`${id}-pptx`}>
          <h3 id={`${id}-pptx`} className="flex items-center gap-1.5 text-sm font-bold">
            <Presentation size={15} className="text-blue-800" aria-hidden />
            {text.powerpoint.heading}
          </h3>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
            <li>
              <strong>{text.label(text.powerpoint.design.title)}</strong> {text.powerpoint.design.text}
            </li>
            <li>
              <strong>{text.label(text.powerpoint.master.title)}</strong> {text.powerpoint.master.text}
            </li>
          </ul>
        </section>

        <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200 ring-inset">
          {text.privacy.text}{' '}
          <a
            href="https://github.com/mariokobolla/BR-OrgAnalyzer#readme"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-semibold text-blue-800 underline underline-offset-2"
          >
            {text.privacy.readme}
            <ExternalLink size={11} aria-hidden />
          </a>
          .
        </p>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          {text.versionLabel}
          <VersionBadge />
        </div>
        <button type="button" className={BUTTON_PRIMARY} onClick={() => dialogRef.current?.close()}>
          {t.common.close}
        </button>
      </div>
    </dialog>
  )
}
