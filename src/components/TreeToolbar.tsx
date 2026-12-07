import { useState, useTransition } from 'react'
import { ChevronRight, ChevronsDownUp, ChevronsUpDown, Focus, GitBranch, House, Search, X } from 'lucide-react'
import { NO_TREE_FILTER, TREE_FILTER_MODES, isTreeFilterActive, type TreeFilterState } from '../utils/treeFilter.ts'
import { BUTTON_SMALL, CARD, INPUT } from './ui.ts'

/** Ein Schritt im Pfad bis zur fokussierten Stelle. */
export interface FocusCrumb {
  id: string
  /** Kurz im Pfad, z. B. die Abteilung „Zahlungsverkehr“ */
  label: string
  /** Ausführlich als Tooltip, z. B. „P002 Abteilungsleitung Zahlungsverkehr“ */
  title: string
}

/** Wie viele Stellen ein Baum nach Suche und Filter zeigt. */
export interface FilterCount {
  /** Treffer */
  shown: number
  /** Stellen im gezeigten Ausschnitt (Gesamtbank oder Fokus) */
  total: number
}

interface TreeToolbarProps {
  filter: TreeFilterState
  onFilterChange: (filter: TreeFilterState) => void
  /** Treffer je Baum; nur bei aktiver Suche bzw. aktivem Filter */
  counts: { ist: FilterCount; soll: FilterCount } | null
  onExpandAll: () => void
  onCollapseAll: () => void
  onExpandChanges: () => void
  /** Es gibt Stellen mit Prüfpunkt: Nur dann hat „Nur geänderte Äste aufklappen“ etwas zu zeigen */
  hasChanges: boolean
  /** Pfad von der obersten Ebene bis zur fokussierten Stelle; leer ohne Fokus */
  focusPath: readonly FocusCrumb[]
  /** Springt zur Stelle im Pfad; `null` hebt den Fokus auf („Gesamtbank“) */
  onFocusCrumb: (id: string | null) => void
}

const number = new Intl.NumberFormat('de-DE')

/** Kennung des Suchfelds: Das Tastenkürzel Strg+F in App.tsx springt dorthin. */
export const TREE_SEARCH_ID = 'tree-search'

const CRUMB_BUTTON =
  'inline-flex cursor-pointer items-center gap-1 rounded px-1 py-0.5 font-medium text-blue-800 underline-offset-2 hover:bg-blue-50 ' +
  'hover:underline focus-visible:outline-2 focus-visible:outline-blue-600'

/**
 * Leiste über den Bäumen (IST und SOLL): Live-Suche, Filtermodi, Auf- und Zuklappen sowie – unter einem Fokus – der Pfad
 * bis zur Stelle mit Rücksprung. Filter und Fokus gehören der App; die Leiste hält nur den getippten Text. Er erscheint
 * sofort, der Filter folgt im Hintergrund (`useTransition`): Das Tippen bleibt auch bei 1.000 Stellen flüssig. Die Leiste
 * gehört mit `key` zu einer geöffneten Organisation, damit ein dort zurückgesetzter Filter auch den Text leert.
 */
export function TreeToolbar({
  filter,
  onFilterChange,
  counts,
  onExpandAll,
  onCollapseAll,
  onExpandChanges,
  hasChanges,
  focusPath,
  onFocusCrumb,
}: TreeToolbarProps) {
  const active = isTreeFilterActive(filter)
  const [pending, startTransition] = useTransition()
  const [draft, setDraft] = useState(filter.query)
  const whileFiltering = 'Beim Filtern stehen alle Treffer aufgeklappt.'

  return (
    <section aria-label="Suche, Filter und Navigation" className={`${CARD} space-y-2.5 px-4 py-3`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="relative min-w-64 flex-1">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            id={TREE_SEARCH_ID}
            type="search"
            className={`${INPUT} pl-8`}
            value={draft}
            onChange={(event) => {
              const query = event.target.value
              setDraft(query)
              startTransition(() => onFilterChange({ query, mode: filter.mode }))
            }}
            placeholder="Suchen: Name, Personalnummer, Stellen-ID, Jobtitel oder Abteilung"
            aria-label="Stellen suchen"
            title="Mehrere Wörter müssen alle vorkommen; Groß-/Kleinschreibung und Umlaute spielen keine Rolle. Tastenkürzel: Strg+F"
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <div role="group" aria-label="Filtermodus" className="flex flex-wrap gap-1">
          {TREE_FILTER_MODES.map((mode) => {
            const selected = filter.mode === mode.id
            return (
              <button
                key={mode.id}
                type="button"
                aria-pressed={selected}
                title={mode.hint}
                onClick={() => onFilterChange({ query: draft, mode: mode.id })}
                className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  selected
                    ? 'border-blue-800 bg-blue-800 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {mode.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          className={BUTTON_SMALL}
          onClick={onExpandAll}
          disabled={active}
          title={active ? whileFiltering : 'Alle Äste in IST und SOLL aufklappen'}
        >
          <ChevronsUpDown size={14} aria-hidden />
          Alles aufklappen
        </button>
        <button
          type="button"
          className={BUTTON_SMALL}
          onClick={onCollapseAll}
          disabled={active}
          title={active ? whileFiltering : 'Alle Äste in IST und SOLL zuklappen'}
        >
          <ChevronsDownUp size={14} aria-hidden />
          Alles zuklappen
        </button>
        <button
          type="button"
          className={BUTTON_SMALL}
          onClick={onExpandChanges}
          disabled={active || !hasChanges}
          title={
            active
              ? whileFiltering
              : hasChanges
                ? 'Klappt nur die Äste auf, unter denen etwas geändert ist (§ 99, § 93, Wegfall, Zugang …); alles andere wird zugeklappt'
                : 'Es gibt noch keine geplanten Änderungen'
          }
        >
          <GitBranch size={14} aria-hidden />
          Nur geänderte Äste aufklappen
        </button>

        <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
          {pending ? (
            <p role="status" className="text-xs text-slate-500">
              Filter wird angewandt …
            </p>
          ) : (
            active &&
            counts && (
              <p role="status" className="text-xs text-slate-600">
                <strong>Treffer:</strong> IST {number.format(counts.ist.shown)} von {number.format(counts.ist.total)} · SOLL{' '}
                {number.format(counts.soll.shown)} von {number.format(counts.soll.total)} Stellen
                <span className="text-slate-500"> · Führungskräfte über Treffern bleiben gedimmt sichtbar</span>
              </p>
            )
          )}
          {(active || draft !== '') && (
            <button
              type="button"
              className={BUTTON_SMALL}
              onClick={() => {
                setDraft('')
                onFilterChange(NO_TREE_FILTER)
              }}
              title="Suche und Filter zurücksetzen"
            >
              <X size={13} aria-hidden />
              Filter zurücksetzen
            </button>
          )}
        </div>
      </div>

      {focusPath.length > 0 && (
        <nav aria-label="Fokus-Pfad" className="flex flex-wrap items-center gap-x-1 gap-y-1 border-t border-slate-200 pt-2 text-xs">
          <Focus size={14} className="shrink-0 text-blue-800" aria-hidden />
          <span className="mr-1 font-semibold text-slate-600">Fokus:</span>
          <ol className="flex flex-wrap items-center gap-x-0.5 gap-y-1">
            <li>
              <button type="button" className={CRUMB_BUTTON} onClick={() => onFocusCrumb(null)} title="Fokus aufheben: gesamte Organisation">
                <House size={12} aria-hidden />
                Gesamtbank
              </button>
            </li>
            {focusPath.map((crumb, index) => (
              <li key={crumb.id} className="flex items-center gap-0.5">
                <ChevronRight size={12} className="text-slate-400" aria-hidden />
                {index === focusPath.length - 1 ? (
                  <span aria-current="location" className="px-1 py-0.5 font-bold text-slate-900" title={crumb.title}>
                    {crumb.label}
                  </span>
                ) : (
                  <button type="button" className={CRUMB_BUTTON} onClick={() => onFocusCrumb(crumb.id)} title={crumb.title}>
                    {crumb.label}
                  </button>
                )}
              </li>
            ))}
          </ol>
          <button type="button" className={`${BUTTON_SMALL} ml-auto`} onClick={() => onFocusCrumb(null)}>
            <X size={13} aria-hidden />
            Fokus aufheben
          </button>
        </nav>
      )}
    </section>
  )
}
