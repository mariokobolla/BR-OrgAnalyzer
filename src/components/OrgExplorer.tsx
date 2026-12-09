import {
  useDeferredValue,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import {
  ArrowRightLeft,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Focus,
  ListChecks,
  Lock,
  Search,
  TriangleAlert,
} from 'lucide-react'
import { LOCALE_TAGS, formatFteFor, useI18n } from '../i18n/index.ts'
import type { EmployeeNode, OrgTree, PerimeterStatus, StageGate, UnitTags } from '../types.ts'
import { buildExplorerRows, explorerTotals, visibleWindow, type ExplorerRow } from '../utils/orgExplorer.ts'
import {
  PERIMETER_STATUSES,
  STAGE_GATES,
  isUnitRoot,
  perimeterLabel,
  stageLabel,
  summarizePerimeter,
  untriagedLabel,
  type UnitTagPatch,
} from '../utils/perimeter.ts'
import { effectiveDepartments, flattenTree } from '../utils/tree.ts'
import { filterTree } from '../utils/treeFilter.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, BUTTON_SMALL, ICON_BUTTON, INPUT } from './ui.ts'

/** Welche Organisation der Explorer zeigt: die aktuelle (IST) oder die geplante (SOLL). */
export type ExplorerSide = 'ist' | 'soll'

/**
 * Hierarchischer Explorer für große Organisationen (1.000 Stellen und mehr) im Restrukturierungs-Cockpit: ein zugängliches
 * Baumgitter (`role="treegrid"`) mit Roll-up von FTE und Köpfen, Teilzeitüberhang, Triage (Perimeter) und Reifegrad je Einheit,
 * Sammelauswahl, Suche und „Perimeter in TOM übernehmen“. Die Komponente rechnet nichts selbst: Zeilen, Summen, Vererbung und
 * Fenster kommen aus `utils/orgExplorer.ts` und `utils/perimeter.ts`; sie hält nur Zustand der Oberfläche (Auf-/Zuklappen,
 * Auswahl, Suchtext, Bildlauf, Seite).
 *
 * Entscheidungen:
 * - Triage und Reifegrad lassen sich nur in der Ansicht IST bearbeiten: Sie gehören zu den Einheiten des IST (dort liest
 *   `seedTomFromPerimeter` sie). Die Ansicht SOLL zeigt dieselben Angaben nur an (nach Stellen-ID), ohne Auswahlfelder und
 *   Sammelauswahl. `readOnly` macht auch das IST schreibgeschützt (z. B. für die Käufer-Niederlassung).
 * - Nur Einheiten (Führungsstellen) tragen Triage und Reifegrad; Einzelstellen (Blätter, mit „Einzelstellen anzeigen“) zeigen
 *   die geerbten Werte, ohne Auswahlfeld.
 * - Die Auswahl besteht nur aus den angezeigten Einheiten: Was durch Zuklappen oder Suchen verschwindet, zählt und wird nicht
 *   angewendet. „Alle sichtbaren auswählen“ nimmt unter einer Suche nur die Treffer, nicht die Einheiten darüber (sonst
 *   erbte der ganze Teilbaum die Angabe).
 * - Ein leerer Wert im Triage-Feld („Nicht triagiert“) entfernt die eigene Angabe der Einheit; sie erbt dann wieder. Abgeblendete
 *   Werte sind geerbt oder (beim Reifegrad) der Standard. Reifegrad 4 („Frozen“) zeigt einen Schloss-Hinweis und sperrt nichts.
 * - Ein Klick auf eine Einheit (oder „Fokus“, bei der Tastatur Enter auf einer Einheit ohne Zeilen darunter) meldet `onFocus`;
 *   was die App damit tut (Teilbaum fokussieren, Reiter wechseln), bleibt ihr überlassen. Einzelstellen melden nichts: Auf
 *   einen Teilbaum lässt sich nur eine Einheit fokussieren.
 * - Die Komponente hat weder Überschrift noch eigene Kartenfläche: Sie sitzt im Abschnitt des Cockpits (bzw. in der Karte, die
 *   die App ihr gibt) und füllt dessen Breite; das Baumgitter ist höchstens 70 % der Fensterhöhe hoch und scrollt selbst.
 * - Gehört der Explorer zu einer geöffneten Organisation, gibt die App ihm einen `key`, damit der Zustand der Oberfläche mit
 *   einem anderen Datenstand zurückgesetzt wird.
 *
 * Tastatur (Fokus auf dem Baumgitter, die Markierung folgt `aria-activedescendant`): Pfeil hoch/runter, Pos1/Ende und
 * Bild hoch/runter bewegen die Markierung; → klappt auf (aufgeklappt: zur ersten Zeile darunter), ← klappt zu (sonst zur
 * Zeile darüber); Enter klappt um (ohne Zeilen darunter: `onFocus`); Leertaste wählt die Einheit aus (ohne Auswahl, also im
 * SOLL und schreibgeschützt: klappt um); `*` klappt alle Geschwister auf; Strg+A wählt alle sichtbaren aus; Esc hebt die
 * Auswahl auf. Mit Tab erreicht man die Felder der markierten Zeile (nur dort sind sie in der Tabulatorreihenfolge).
 */
export interface OrgExplorerProps {
  /** IST-Baum (aktuelle Organisation): Hier werden Triage und Reifegrad gepflegt. */
  ist: OrgTree
  /** SOLL-Baum; ohne Angabe gibt es keinen Seitenschalter. Das SOLL ist nur zur Ansicht. */
  soll?: OrgTree
  /** Triage und Reifegrad je Einheit (Schlüssel: Stellen-ID der Führungsstelle) */
  tags: UnitTags
  /** Wirksame Abteilung je Stelle des IST (`effectiveDepartments`), wenn die App sie schon hat; sonst wird sie hier abgeleitet */
  istDepartments?: ReadonlyMap<string, string>
  /** Wie `istDepartments`, für das SOLL */
  sollDepartments?: ReadonlyMap<string, string>
  /** Triage und/oder Reifegrad der Einheiten `ids` setzen (`null` löscht die eigene Angabe); `patch` wie bei `setUnitTags` */
  onSetTags: (ids: readonly string[], patch: UnitTagPatch) => void
  /** Einheit angeklickt (oder „Fokus“ gewählt): auf den Teilbaum dieser Einheit fokussieren; ohne Angabe gibt es keine „Fokus“-Schaltfläche */
  onFocus?: (id: string, side: ExplorerSide) => void
  /** „Perimeter in TOM übernehmen“, nach der Rückfrage des Explorers; ohne Angabe gibt es die Schaltfläche nicht */
  onSeedTom?: () => void
  /** Das Übernehmen ist möglich (das TOM hat Funktionsblöcke mit Quellstellen); Standard: ja */
  canSeedTom?: boolean
  /** Nur zur Ansicht: Auch das IST lässt sich nicht bearbeiten (keine Auswahlfelder, keine Sammelauswahl, kein Übernehmen) */
  readOnly?: boolean
  /** Ansicht beim Start (Standard: IST); ohne `soll` gilt immer IST */
  initialSide?: ExplorerSide
  /** Der Nutzer hat die Ansicht gewechselt */
  onSideChange?: (side: ExplorerSide) => void
}

/** Zeilenhöhe in Pixeln. Sie ist fest, damit `visibleWindow` Zeilen ohne Messung auslassen kann; lange Texte werden gekürzt. */
export const EXPLORER_ROW_HEIGHT = 44

/** Höhe der Kopfzeile, die beim Bildlauf stehen bleibt */
const HEADER_HEIGHT = 36
/** Einrückung je Ebene in Pixeln */
const INDENT = 18
/** Höhe des sichtbaren Ausschnitts, solange sie sich nicht messen lässt (erste Darstellung, Umgebungen ohne Layout) */
const FALLBACK_VIEWPORT_HEIGHT = 520
/** Wert der Sammelauswahl für „Angabe entfernen“ */
const REMOVE = 'remove'

const NONE: ReadonlySet<string> = new Set()
const NO_BATCH = { perimeter: '', stage: '' }

/** Spalten (mit und ohne Auswahlfeld); die Klassen stehen ausgeschrieben, damit Tailwind sie findet. Unit, Triage und Reifegrad wachsen mit. */
const COLUMNS_EDIT =
  'min-w-[75rem] grid-cols-[2.25rem_minmax(17rem,1.3fr)_4.75rem_4.75rem_5.75rem_6.75rem_minmax(16rem,1fr)_minmax(15rem,0.9fr)_2.5rem]'
const COLUMNS_VIEW =
  'min-w-[73rem] grid-cols-[minmax(17rem,1.3fr)_4.75rem_4.75rem_5.75rem_6.75rem_minmax(16rem,1fr)_minmax(15rem,0.9fr)_2.5rem]'

const CHIP = 'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset'
/** Kennzeichen ohne Ring, dessen Farben (Rand, Grund, Schrift) der Reifegrad vorgibt */
const CHIP_PLAIN = 'inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold'
const FIELD =
  'h-7 w-full min-w-0 cursor-pointer rounded border px-1.5 text-xs focus:outline-2 focus:outline-blue-600/40 disabled:cursor-not-allowed'

/** Farbpunkt und Farben des Auswahlfelds je Triage: Bank SE grün, Käufer rot, hybrid gelb, nicht triagiert neutral. */
const PERIMETER_STYLES: Readonly<Record<PerimeterStatus | 'none', { dot: string; field: string }>> = {
  retained: { dot: 'bg-emerald-500', field: 'border-emerald-300 bg-emerald-50 text-emerald-950' },
  carveout: { dot: 'bg-red-500', field: 'border-red-300 bg-red-50 text-red-950' },
  hybrid: { dot: 'bg-amber-400', field: 'border-amber-400 bg-amber-50 text-amber-950' },
  none: { dot: 'bg-white ring-1 ring-slate-400 ring-inset', field: 'border-slate-300 bg-white text-slate-600' },
}

/** Farben je Reifegrad: grau, gelb, blau, grün */
const STAGE_STYLES: Readonly<Record<StageGate, string>> = {
  1: 'border-slate-300 bg-slate-100 text-slate-800',
  2: 'border-amber-400 bg-amber-100 text-amber-950',
  3: 'border-blue-300 bg-blue-100 text-blue-950',
  4: 'border-emerald-400 bg-emerald-100 text-emerald-950',
}

/** Geerbte und Standardwerte: gestrichelter Rand, schräg, abgeblendet */
const DIMMED = 'border-dashed font-normal italic opacity-70'

/** Tooltip eines Feldes: der volle Wert (das Feld kürzt lange Bezeichnungen) und, falls vorhanden, seine Herkunft. */
function fieldTitle(value: string, origin: string | undefined): string {
  return origin === undefined ? value : `${value} · ${origin}`
}

/** Der Bildlauf zählt in ganzen Zeilen: So ändert sich das Fenster nur, wenn eine Zeile den Rand überschreitet. */
function snapToRow(scrollTop: number): number {
  return Math.floor(scrollTop / EXPLORER_ROW_HEIGHT) * EXPLORER_ROW_HEIGHT
}

/** Gibt es eine Taste oder ein Feld, das das Ereignis selbst behandelt (Auswahlfeld, Schaltfläche, Kontrollkästchen)? */
function isControl(target: EventTarget): boolean {
  return target instanceof Element && target.closest('button, input, select, textarea, a[href]') !== null
}

/** Eigene Triage der Einheit; ungültige Werte im Eintrag zählen wie bei `effectiveTags` nicht. */
function ownPerimeterOf(row: ExplorerRow): PerimeterStatus | undefined {
  return PERIMETER_STATUSES.find((status) => status === row.ownTag?.perimeter)
}

function ownStageOf(row: ExplorerRow): StageGate | undefined {
  return STAGE_GATES.find((gate) => gate === row.ownTag?.stage)
}

/** Lage jeder Zeile im Baum (für `aria-posinset`/`aria-setsize` und die Tastatur): Index der Elternzeile, Platz unter den Geschwistern. */
interface RowStructure {
  parent: number[]
  posInSet: number[]
  setSize: number[]
}

/** Die Zeilen stehen in Tiefensuche-Reihenfolge, jede Einheit vor ihren Zeilen darunter: Die Elternzeile ist die letzte der Ebene darüber. */
function rowStructure(rows: readonly ExplorerRow[]): RowStructure {
  const parent: number[] = []
  const posInSet: number[] = []
  const setSize: number[] = []
  const lastAtDepth: number[] = []
  const children = new Map<number, number>()
  rows.forEach((row, index) => {
    lastAtDepth.length = row.depth
    const up = row.depth === 0 ? -1 : (lastAtDepth[row.depth - 1] ?? -1)
    lastAtDepth[row.depth] = index
    const position = (children.get(up) ?? 0) + 1
    children.set(up, position)
    parent.push(up)
    posInSet.push(position)
  })
  for (const up of parent) setSize.push(children.get(up) ?? 0)
  return { parent, posInSet, setSize }
}

export function OrgExplorer({
  ist,
  soll,
  tags,
  istDepartments,
  sollDepartments,
  onSetTags,
  onFocus: onFocusUnit,
  onSeedTom,
  canSeedTom = true,
  readOnly = false,
  initialSide = 'ist',
  onSideChange,
}: OrgExplorerProps) {
  const { locale, t } = useI18n()
  const text = t.explorer
  const uid = useId()
  const number = useMemo(() => new Intl.NumberFormat(LOCALE_TAGS[locale]), [locale])
  const fteText = (value: number) => formatFteFor(value, locale)

  const [side, setSide] = useState<ExplorerSide>(initialSide)
  const [collapsedBySide, setCollapsedBySide] = useState<Readonly<Record<ExplorerSide, ReadonlySet<string>>>>({
    ist: NONE,
    soll: NONE,
  })
  const [showLeaves, setShowLeaves] = useState(false)
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [selected, setSelected] = useState<ReadonlySet<string>>(NONE)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [measuredHeight, setMeasuredHeight] = useState(0)
  const [batch, setBatch] = useState(NO_BATCH)
  /** Anzahl der Einheiten, auf die die Sammelauswahl zuletzt angewendet wurde (für die Statusmeldung) */
  const [appliedCount, setAppliedCount] = useState<number | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const seedButton = useRef<HTMLButtonElement>(null)
  const acceptButton = useRef<HTMLButtonElement>(null)

  const activeSide: ExplorerSide = soll === undefined ? 'ist' : side
  const tree = activeSide === 'soll' && soll !== undefined ? soll : ist
  const editable = !readOnly && activeSide === 'ist'
  const givenDepartments = activeSide === 'soll' ? sollDepartments : istDepartments
  const departments = useMemo(() => givenDepartments ?? effectiveDepartments(tree), [givenDepartments, tree])

  // Die Suche läuft über die Stellen wie in der Baumansicht; das Tippen bleibt flüssig, der Filter folgt im Hintergrund.
  const filterResult = useMemo(
    () => filterTree(tree, { query: deferredQuery, mode: 'all' }, { changedIds: NONE, conflictIds: NONE, departments }),
    [tree, deferredQuery, departments],
  )
  const filter = useMemo(
    () => (filterResult === null ? undefined : (node: EmployeeNode) => filterResult.matches.has(node.id)),
    [filterResult],
  )
  const searching = filter !== undefined

  const collapsed = collapsedBySide[activeSide]
  const rows = useMemo(
    () => buildExplorerRows(tree, { collapsed, tags, showLeaves, filter, departments }),
    [tree, collapsed, tags, showLeaves, filter, departments],
  )
  const structure = useMemo(() => rowStructure(rows), [rows])
  const summary = useMemo(() => summarizePerimeter(tree, tags), [tree, tags])
  const totals = useMemo(() => explorerTotals(tree), [tree])

  const unitRowIds = useMemo(() => new Set(rows.filter((row) => row.kind === 'unit').map((row) => row.id)), [rows])
  const selectedIds = useMemo(() => [...selected].filter((id) => unitRowIds.has(id)), [selected, unitRowIds])
  const matchCount = useMemo(() => rows.filter((row) => row.matches).length, [rows])

  const activeIndex = useMemo(
    () => (rows.length === 0 ? -1 : Math.max(0, rows.findIndex((row) => row.id === activeId))),
    [rows, activeId],
  )

  const viewportHeight = measuredHeight > 0 ? measuredHeight : FALLBACK_VIEWPORT_HEIGHT
  const bodyHeight = Math.max(0, viewportHeight - HEADER_HEIGHT)
  const visible = useMemo(
    () => visibleWindow(rows.length, scrollTop, bodyHeight, EXPLORER_ROW_HEIGHT),
    [rows.length, scrollTop, bodyHeight],
  )

  useLayoutEffect(() => {
    const element = scrollRef.current
    if (element === null) return
    const measure = () => setMeasuredHeight(element.clientHeight)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (confirmOpen) acceptButton.current?.focus()
  }, [confirmOpen])

  const rowDomId = (index: number) => `${uid}-row-${index}`
  const keysId = `${uid}-keys`
  const confirmTextId = `${uid}-confirm`

  /** Bildlauf in Pixeln; der Zustand folgt der Zeile (nicht dem Pixel), damit das Fenster nur beim Wechsel einer Zeile neu gezeichnet wird. */
  const scrollTo = (top: number) => {
    if (scrollRef.current !== null) scrollRef.current.scrollTop = top
    setScrollTop(snapToRow(top))
  }

  /** Scrollt die Zeile in den sichtbaren Ausschnitt (feste Zeilenhöhe: reine Rechnung). */
  const reveal = (index: number) => {
    const element = scrollRef.current
    if (element === null) return
    const height = (element.clientHeight > 0 ? element.clientHeight : FALLBACK_VIEWPORT_HEIGHT) - HEADER_HEIGHT
    const top = index * EXPLORER_ROW_HEIGHT
    if (top < element.scrollTop) scrollTo(top)
    else if (top + EXPLORER_ROW_HEIGHT > element.scrollTop + height) scrollTo(top + EXPLORER_ROW_HEIGHT - height)
  }

  const moveTo = (index: number) => {
    if (rows.length === 0) return
    const target = Math.min(rows.length - 1, Math.max(0, index))
    setActiveId(rows[target].id)
    reveal(target)
  }

  const setExpanded = (ids: readonly string[], expanded: boolean) =>
    setCollapsedBySide((current) => {
      const next = new Set(current[activeSide])
      for (const id of ids) {
        if (expanded) next.delete(id)
        else next.add(id)
      }
      return { ...current, [activeSide]: next }
    })

  const expandAll = () => setCollapsedBySide((current) => ({ ...current, [activeSide]: NONE }))
  const collapseAll = () =>
    setCollapsedBySide((current) => ({
      ...current,
      [activeSide]: new Set(flattenTree(tree).filter(isUnitRoot).map((node) => node.id)),
    }))

  const changeSide = (next: ExplorerSide) => {
    if (next === activeSide) return
    setSide(next)
    setSelected(NONE)
    setActiveId(null)
    setAppliedCount(null)
    setConfirmOpen(false)
    scrollTo(0)
    onSideChange?.(next)
  }

  const changeQuery = (value: string) => {
    setQuery(value)
    scrollTo(0)
  }

  const changeLeaves = (checked: boolean) => {
    setShowLeaves(checked)
    scrollTo(0)
  }

  const toggleSelected = (id: string) => {
    setAppliedCount(null)
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const selectMatching = () => {
    setAppliedCount(null)
    setSelected((current) => {
      const next = new Set(current)
      for (const row of rows) if (row.kind === 'unit' && row.matches) next.add(row.id)
      return next
    })
  }

  const clearSelection = () => {
    setAppliedCount(null)
    setSelected(NONE)
  }

  const applyBatch = () => {
    const patch: UnitTagPatch = {}
    if (batch.perimeter === REMOVE) patch.perimeter = null
    else {
      const status = PERIMETER_STATUSES.find((candidate) => candidate === batch.perimeter)
      if (status !== undefined) patch.perimeter = status
    }
    if (batch.stage === REMOVE) patch.stage = null
    else {
      const gate = STAGE_GATES.find((candidate) => String(candidate) === batch.stage)
      if (gate !== undefined) patch.stage = gate
    }
    if (selectedIds.length === 0 || (patch.perimeter === undefined && patch.stage === undefined)) return
    onSetTags(selectedIds, patch)
    setAppliedCount(selectedIds.length)
    setBatch(NO_BATCH)
  }

  const setPerimeterOf = (row: ExplorerRow, value: string) => {
    const status = PERIMETER_STATUSES.find((candidate) => candidate === value)
    if (status !== undefined) onSetTags([row.id], { perimeter: status })
    // „Nicht triagiert“ entfernt nur die eigene Angabe; ohne eigene gibt es nichts zu entfernen
    else if (ownPerimeterOf(row) !== undefined) onSetTags([row.id], { perimeter: null })
  }

  const setStageOf = (row: ExplorerRow, value: string) => {
    const gate = STAGE_GATES.find((candidate) => String(candidate) === value)
    if (gate !== undefined) onSetTags([row.id], { stage: gate })
  }

  const closeConfirm = () => {
    setConfirmOpen(false)
    seedButton.current?.focus()
  }

  const confirmSeed = () => {
    closeConfirm()
    onSeedTom?.()
  }

  const onGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Auswahlfelder, Schaltflächen und Kontrollkästchen behandeln ihre Tasten selbst
    if (event.altKey || event.metaKey || isControl(event.target) || rows.length === 0) return
    const row = rows[activeIndex]
    const parent = structure.parent[activeIndex]
    const page = Math.max(1, Math.floor(bodyHeight / EXPLORER_ROW_HEIGHT) - 1)
    switch (event.key) {
      case 'ArrowDown':
        moveTo(activeIndex + 1)
        break
      case 'ArrowUp':
        moveTo(activeIndex - 1)
        break
      case 'Home':
        moveTo(0)
        break
      case 'End':
        moveTo(rows.length - 1)
        break
      case 'PageDown':
        moveTo(activeIndex + page)
        break
      case 'PageUp':
        moveTo(activeIndex - page)
        break
      case 'ArrowRight':
        if (row.hasChildRows && !row.expanded) setExpanded([row.id], true)
        else if (row.expanded) moveTo(activeIndex + 1)
        break
      case 'ArrowLeft':
        if (row.expanded && !searching) setExpanded([row.id], false)
        else if (parent >= 0) moveTo(parent)
        break
      case 'Enter':
        if (row.hasChildRows && !searching) setExpanded([row.id], !row.expanded)
        else if (row.kind === 'unit') onFocusUnit?.(row.id, activeSide)
        break
      case ' ':
        // Ohne Auswahl (Ansicht SOLL, schreibgeschützt) klappt die Leertaste wie Enter um
        if (editable) {
          if (row.kind === 'unit') toggleSelected(row.id)
        } else if (row.hasChildRows && !searching) setExpanded([row.id], !row.expanded)
        break
      case '*': {
        if (searching) break
        // Geschwister: die Zeilen derselben Ebene unter derselben Elternzeile
        const siblings: string[] = []
        for (let index = parent + 1; index < rows.length && rows[index].depth >= row.depth; index++) {
          if (rows[index].depth === row.depth && rows[index].hasChildRows && !rows[index].expanded) siblings.push(rows[index].id)
        }
        if (siblings.length > 0) setExpanded(siblings, true)
        break
      }
      case 'a':
      case 'A':
        if (!event.ctrlKey || !editable) return
        selectMatching()
        break
      case 'Escape':
        if (selectedIds.length === 0) return
        clearSelection()
        break
      default:
        return
    }
    event.preventDefault()
  }

  const onRowClick = (row: ExplorerRow, event: MouseEvent<HTMLDivElement>) => {
    // Auswahlfelder, Schaltflächen und Kontrollkästchen handeln selbst
    if (isControl(event.target)) return
    setActiveId(row.id)
    // Auf einen Teilbaum lässt sich nur eine Einheit fokussieren, keine Einzelstelle
    if (row.kind === 'unit') onFocusUnit?.(row.id, activeSide)
  }

  const renderRow = (row: ExplorerRow, index: number) => {
    const selectable = editable && row.kind === 'unit'
    const active = index === activeIndex
    const tabIndex = active ? 0 : -1
    const dimmed = searching && !row.matches
    const ownPerimeter = ownPerimeterOf(row)
    const perimeterSource = ownPerimeter !== undefined ? 'own' : row.tag.perimeter !== undefined ? 'inherited' : 'none'
    const stageSource = ownStageOf(row) !== undefined ? 'own' : row.tag.stageFrom !== undefined ? 'inherited' : 'default'
    const perimeterName = row.tag.perimeter === undefined ? untriagedLabel(locale) : perimeterLabel(row.tag.perimeter, locale)
    const stageName = stageLabel(row.tag.stage, locale)
    const perimeterStyle = PERIMETER_STYLES[row.tag.perimeter ?? 'none']
    const perimeterTitle = fieldTitle(
      perimeterName,
      perimeterSource === 'inherited'
        ? text.row.inherited(row.tag.perimeterFrom ?? '')
        : perimeterSource === 'own'
          ? text.row.ownPerimeter(untriagedLabel(locale))
          : undefined,
    )
    const stageTitle = fieldTitle(
      stageName,
      stageSource === 'inherited'
        ? text.row.inherited(row.tag.stageFrom ?? '')
        : stageSource === 'default'
          ? text.row.defaultStage
          : undefined,
    )
    const details = [row.department, row.location, row.grade === null ? '' : `G${row.grade}`]
      .filter((part) => part !== '')
      .join(' · ')

    return (
      <div
        key={row.id}
        id={rowDomId(index)}
        role="row"
        aria-rowindex={index + 2}
        aria-level={row.depth + 1}
        aria-posinset={structure.posInSet[index]}
        aria-setsize={structure.setSize[index]}
        aria-expanded={row.hasChildRows ? row.expanded : undefined}
        aria-selected={selectable ? selected.has(row.id) : undefined}
        data-row-id={row.id}
        data-kind={row.kind}
        data-active={active ? '' : undefined}
        data-filter-role={searching ? (row.matches ? 'match' : 'context') : undefined}
        title={dimmed ? text.row.context : undefined}
        style={{ height: EXPLORER_ROW_HEIGHT }}
        onClick={(event) => onRowClick(row, event)}
        onFocus={() => setActiveId(row.id)}
        className={[
          'grid items-center border-b border-slate-100 hover:bg-slate-50 aria-selected:bg-blue-50',
          'data-[active]:shadow-[inset_3px_0_0_0_#2563eb] group-focus-within/grid:data-[active]:bg-blue-100',
          'group-focus-within/grid:data-[active]:outline-2 group-focus-within/grid:data-[active]:-outline-offset-2 group-focus-within/grid:data-[active]:outline-blue-600',
          row.kind === 'unit' && onFocusUnit !== undefined ? 'cursor-pointer' : '',
          editable ? COLUMNS_EDIT : COLUMNS_VIEW,
          dimmed ? 'opacity-60' : '',
        ].join(' ')}
      >
        {editable && (
          <div role="gridcell" className="grid place-items-center">
            {selectable && (
              <input
                type="checkbox"
                className="size-4 cursor-pointer"
                checked={selected.has(row.id)}
                tabIndex={tabIndex}
                aria-label={text.row.select(row.id)}
                onChange={() => toggleSelected(row.id)}
              />
            )}
          </div>
        )}

        <div role="rowheader" className="flex min-w-0 items-center gap-1 px-1" style={{ paddingLeft: row.depth * INDENT + 4 }}>
          {row.hasChildRows ? (
            <button
              type="button"
              tabIndex={-1}
              className={`${ICON_BUTTON} shrink-0 disabled:cursor-default disabled:hover:bg-transparent`}
              disabled={searching}
              title={searching ? text.toolbar.whileSearching : undefined}
              aria-label={row.expanded ? text.row.toggle.hide(row.id) : text.row.toggle.show(row.id)}
              onClick={() => {
                setActiveId(row.id)
                setExpanded([row.id], !row.expanded)
              }}
            >
              {row.expanded ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
            </button>
          ) : (
            <span className="size-6 shrink-0" aria-hidden />
          )}
          <div className="min-w-0">
            <p className="flex items-baseline gap-1.5 truncate">
              <span className="font-mono text-xs font-semibold text-slate-500">{row.id}</span>
              <span className="truncate text-sm font-semibold text-slate-900">{row.title || text.row.noTitle}</span>
              {row.kind === 'leaf' && (
                <span
                  className="shrink-0 rounded bg-slate-100 px-1 py-px text-[10px] font-semibold text-slate-600"
                  title={text.row.leaf.title}
                >
                  {text.row.leaf.tag}
                </span>
              )}
            </p>
            <p className="truncate text-xs text-slate-600">
              {row.vacant ? <span className="italic">{text.row.vacant}</span> : row.name}
              {details !== '' && <span className="text-slate-500"> · {details}</span>}
            </p>
          </div>
        </div>

        <div role="gridcell" className="px-2 text-right text-sm tabular-nums" title={text.row.positions(number.format(row.own.positions))}>
          {fteText(row.own.fte)}
        </div>
        <div role="gridcell" className="px-2 text-right text-sm tabular-nums">
          {number.format(row.own.heads)}
        </div>
        <div
          role="gridcell"
          className="px-2 text-right text-sm font-semibold tabular-nums"
          title={text.row.positions(number.format(row.total.positions))}
        >
          {fteText(row.total.fte)}
        </div>
        <div role="gridcell" className="flex items-center justify-end gap-1 px-2 text-sm font-semibold tabular-nums">
          {row.partTimeOverhang && (
            <span
              role="img"
              aria-label={text.row.overhang.label}
              title={text.row.overhang.title(number.format(row.total.heads), fteText(row.total.fte))}
              className="inline-flex text-amber-700"
            >
              <TriangleAlert size={14} aria-hidden />
            </span>
          )}
          {number.format(row.total.heads)}
        </div>

        <div role="gridcell" className="flex min-w-0 items-center gap-1.5 px-2" data-source={perimeterSource}>
          <span
            aria-hidden
            className={`size-2.5 shrink-0 rounded-full ${perimeterStyle.dot} ${perimeterSource === 'own' ? '' : 'opacity-60'}`}
          />
          {selectable ? (
            <select
              className={`${FIELD} ${perimeterStyle.field} ${perimeterSource === 'own' ? 'font-semibold' : DIMMED}`}
              aria-label={text.row.perimeter(row.id)}
              title={perimeterTitle}
              value={row.tag.perimeter ?? ''}
              tabIndex={tabIndex}
              onChange={(event) => setPerimeterOf(row, event.target.value)}
            >
              <option value="">{untriagedLabel(locale)}</option>
              {PERIMETER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {perimeterLabel(status, locale)}
                </option>
              ))}
            </select>
          ) : (
            <span
              className={`min-w-0 truncate rounded border px-1.5 py-0.5 text-xs ${perimeterStyle.field} ${perimeterSource === 'own' ? 'font-semibold' : DIMMED}`}
              title={perimeterTitle}
            >
              {perimeterName}
            </span>
          )}
        </div>

        <div role="gridcell" className="flex min-w-0 items-center gap-1.5 px-2" data-source={stageSource}>
          {selectable ? (
            <select
              className={`${FIELD} ${STAGE_STYLES[row.tag.stage]} ${stageSource === 'own' ? 'font-semibold' : DIMMED}`}
              aria-label={text.row.stage(row.id)}
              title={stageTitle}
              value={String(row.tag.stage)}
              tabIndex={tabIndex}
              onChange={(event) => setStageOf(row, event.target.value)}
            >
              {STAGE_GATES.map((gate) => (
                <option key={gate} value={gate}>
                  {stageLabel(gate, locale)}
                </option>
              ))}
            </select>
          ) : (
            <span
              className={`min-w-0 truncate rounded border px-1.5 py-0.5 text-xs ${STAGE_STYLES[row.tag.stage]} ${stageSource === 'own' ? 'font-semibold' : DIMMED}`}
              title={stageTitle}
            >
              {stageName}
            </span>
          )}
          {row.tag.stage === 4 && (
            <span
              role="img"
              aria-label={text.row.frozen.label}
              title={text.row.frozen.title}
              className={`inline-flex shrink-0 text-emerald-800 ${stageSource === 'own' ? '' : 'opacity-60'}`}
            >
              <Lock size={14} aria-hidden />
            </span>
          )}
        </div>

        <div role="gridcell" className="grid place-items-center">
          {row.kind === 'unit' && onFocusUnit !== undefined && (
            <button
              type="button"
              className={ICON_BUTTON}
              tabIndex={tabIndex}
              aria-label={text.row.focus.label(row.id)}
              title={text.row.focus.title}
              onClick={() => {
                setActiveId(row.id)
                onFocusUnit(row.id, activeSide)
              }}
            >
              <Focus size={14} aria-hidden />
            </button>
          )}
        </div>
      </div>
    )
  }

  const perimeterEntries = [
    ...PERIMETER_STATUSES.map((status) => ({
      key: status,
      label: perimeterLabel(status, locale),
      dot: PERIMETER_STYLES[status].dot,
    })),
    { key: 'untriaged' as const, label: untriagedLabel(locale), dot: PERIMETER_STYLES.none.dot },
  ]
  const valuesText = (entry: { positions: number; fte: number; heads: number }) =>
    text.summary.values(number.format(entry.positions), fteText(entry.fte), number.format(entry.heads))
  /** Warum „Perimeter in TOM übernehmen“ gesperrt ist; `undefined`, wenn es möglich ist */
  const seedUnavailable = readOnly
    ? text.seed.button.viewOnly
    : activeSide !== 'ist'
      ? text.seed.button.onlyIst
      : !canSeedTom
        ? text.seed.button.unavailable
        : undefined
  const batchReady = selectedIds.length > 0 && (batch.perimeter !== '' || batch.stage !== '')
  const emptyText = tree.length === 0 ? (activeSide === 'soll' ? text.empty.soll : text.empty.none) : text.empty.noMatch
  const activeRendered = activeIndex >= visible.start && activeIndex < visible.end

  return (
    <section aria-label={text.region} className="space-y-3">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="relative min-w-64 flex-1">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              type="search"
              className={`${INPUT} pl-8`}
              value={query}
              onChange={(event) => changeQuery(event.target.value)}
              placeholder={text.toolbar.search.placeholder}
              aria-label={text.toolbar.search.label}
              title={text.toolbar.search.title}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          {soll !== undefined && (
            <div role="group" aria-label={text.toolbar.side.group} className="flex gap-1">
              {(['ist', 'soll'] as const).map((option) => {
                const pressed = activeSide === option
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={pressed}
                    title={text.toolbar.side[option].title}
                    onClick={() => changeSide(option)}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                      pressed
                        ? 'border-blue-800 bg-blue-800 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {text.toolbar.side[option].label}
                  </button>
                )
              })}
            </div>
          )}
          <label
            className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700"
            title={text.toolbar.leaves.title}
          >
            <input type="checkbox" checked={showLeaves} onChange={(event) => changeLeaves(event.target.checked)} />
            {text.toolbar.leaves.label}
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            className={BUTTON_SMALL}
            onClick={expandAll}
            disabled={searching}
            title={searching ? text.toolbar.whileSearching : text.toolbar.expandAll.title}
          >
            <ChevronsUpDown size={14} aria-hidden />
            {text.toolbar.expandAll.label}
          </button>
          <button
            type="button"
            className={BUTTON_SMALL}
            onClick={collapseAll}
            disabled={searching}
            title={searching ? text.toolbar.whileSearching : text.toolbar.collapseAll.title}
          >
            <ChevronsDownUp size={14} aria-hidden />
            {text.toolbar.collapseAll.label}
          </button>
          {searching && (
            <p role="status" className="ml-1 text-xs text-slate-600">
              {text.toolbar.matches(matchCount)}
            </p>
          )}
          {onSeedTom !== undefined && (
            <button
              ref={seedButton}
              type="button"
              className={`${BUTTON_PRIMARY} ml-auto`}
              onClick={() => setConfirmOpen(true)}
              disabled={seedUnavailable !== undefined}
              title={seedUnavailable ?? text.seed.button.title}
            >
              <ArrowRightLeft size={16} aria-hidden />
              {text.seed.button.label}
            </button>
          )}
        </div>

        {confirmOpen && onSeedTom !== undefined && (
          <div
            role="group"
            aria-label={text.seed.confirm.region}
            aria-describedby={confirmTextId}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return
              event.stopPropagation()
              closeConfirm()
            }}
            className="flex flex-wrap items-start gap-3 rounded-lg border border-amber-400 bg-amber-50 px-3 py-2.5 text-amber-950"
          >
            <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
            <div className="min-w-64 flex-1 space-y-1">
              <p className="text-sm font-semibold">{text.seed.confirm.title}</p>
              <p id={confirmTextId} className="text-xs leading-relaxed">
                {text.seed.confirm.text(perimeterLabel('retained', locale), perimeterLabel('carveout', locale))}
              </p>
            </div>
            <div className="flex gap-2">
              <button ref={acceptButton} type="button" className={BUTTON_PRIMARY} onClick={confirmSeed}>
                {t.common.apply}
              </button>
              <button type="button" className={BUTTON_SECONDARY} onClick={closeConfirm}>
                {t.common.cancel}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <ul aria-label={text.summary.label} className="flex flex-wrap gap-1.5">
            <li className={`${CHIP} bg-slate-50 text-slate-800 ring-slate-300`}>
              {text.summary.chip(text.summary.total, valuesText(totals))}
            </li>
            {perimeterEntries.map(({ key, label, dot }) => {
              const entry = summary[key]
              const units = number.format(entry.units)
              return (
                <li
                  key={key}
                  title={key === 'untriaged' ? text.summary.unitsOpen(units) : text.summary.unitsOwn(units)}
                  className={`${CHIP} bg-white text-slate-800 ring-slate-300`}
                >
                  <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${dot}`} />
                  {text.summary.chip(label, valuesText(entry))}
                </li>
              )
            })}
          </ul>
          <ul aria-label={text.summary.stagesLabel} className="flex flex-wrap gap-1.5">
            {STAGE_GATES.map((gate) => (
              <li key={gate} className={`${CHIP_PLAIN} ${STAGE_STYLES[gate]}`}>
                {text.summary.stage(stageLabel(gate, locale), number.format(summary.stages[gate]))}
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-0.5 text-xs text-slate-600">
          <p>{text.hints.inheritance}</p>
          {!editable && <p className="font-semibold">{readOnly ? text.hints.viewOnly : text.hints.sollViewOnly}</p>}
        </div>

        {editable && (
          <div
            role="group"
            aria-label={text.batch.region}
            className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
          >
            <p role="status" className="text-xs font-semibold text-slate-700">
              {selectedIds.length === 0 ? text.batch.none : text.batch.count(selectedIds.length)}
              {appliedCount !== null && ` · ${text.batch.applied(appliedCount)}`}
            </p>
            <button type="button" className={BUTTON_SMALL} onClick={selectMatching} title={text.batch.selectVisible.title}>
              <ListChecks size={14} aria-hidden />
              {text.batch.selectVisible.label}
            </button>
            <button
              type="button"
              className={BUTTON_SMALL}
              onClick={clearSelection}
              disabled={selectedIds.length === 0}
              title={text.batch.clear.title}
            >
              {text.batch.clear.label}
            </button>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              {text.batch.perimeter.label}
              <select
                className={`${INPUT} h-7 w-auto min-w-0 py-0 text-xs`}
                value={batch.perimeter}
                disabled={selectedIds.length === 0}
                onChange={(event) => setBatch((current) => ({ ...current, perimeter: event.target.value }))}
              >
                <option value="">{text.batch.perimeter.unchanged}</option>
                {PERIMETER_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {perimeterLabel(status, locale)}
                  </option>
                ))}
                <option value={REMOVE}>{text.batch.perimeter.remove}</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              {text.batch.stage.label}
              <select
                className={`${INPUT} h-7 w-auto min-w-0 py-0 text-xs`}
                value={batch.stage}
                disabled={selectedIds.length === 0}
                onChange={(event) => setBatch((current) => ({ ...current, stage: event.target.value }))}
              >
                <option value="">{text.batch.stage.unchanged}</option>
                {STAGE_GATES.map((gate) => (
                  <option key={gate} value={gate}>
                    {stageLabel(gate, locale)}
                  </option>
                ))}
                <option value={REMOVE}>{text.batch.stage.remove}</option>
              </select>
            </label>
            <button type="button" className={BUTTON_SECONDARY} onClick={applyBatch} disabled={!batchReady} title={text.batch.apply.title}>
              {text.batch.apply.label}
            </button>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div
          ref={scrollRef}
          role="treegrid"
          aria-label={text.grid.label}
          aria-describedby={keysId}
          aria-rowcount={rows.length + 1}
          aria-colcount={editable ? 9 : 8}
          aria-multiselectable={editable ? true : undefined}
          aria-activedescendant={activeRendered ? rowDomId(activeIndex) : undefined}
          aria-busy={query !== deferredQuery}
          tabIndex={0}
          onKeyDown={onGridKeyDown}
          onScroll={(event) => setScrollTop(snapToRow(event.currentTarget.scrollTop))}
          className="group/grid relative max-h-[70vh] overflow-auto rounded-md border border-slate-200 [overflow-anchor:none] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <div role="rowgroup" className="sticky top-0 z-10">
            <div
              role="row"
              aria-rowindex={1}
              style={{ height: HEADER_HEIGHT }}
              className={`grid items-center border-b border-slate-300 bg-slate-100 text-xs font-semibold text-slate-700 ${editable ? COLUMNS_EDIT : COLUMNS_VIEW}`}
            >
              {editable && (
                <div role="columnheader" className="px-1 text-center">
                  <span className="sr-only">{text.grid.columns.select}</span>
                </div>
              )}
              <div role="columnheader" className="px-3">
                {text.grid.columns.unit}
              </div>
              <div role="columnheader" className="px-2 text-right" title={text.grid.columns.ownFteTitle}>
                {text.grid.columns.ownFte}
              </div>
              <div role="columnheader" className="px-2 text-right" title={text.grid.columns.ownHeadsTitle}>
                {text.grid.columns.ownHeads}
              </div>
              <div role="columnheader" className="px-2 text-right" title={text.grid.columns.totalFteTitle}>
                {text.grid.columns.totalFte}
              </div>
              <div role="columnheader" className="px-2 text-right" title={text.grid.columns.totalHeadsTitle}>
                {text.grid.columns.totalHeads}
              </div>
              <div role="columnheader" className="px-2">
                {text.grid.columns.perimeter}
              </div>
              <div role="columnheader" className="px-2">
                {text.grid.columns.stage}
              </div>
              <div role="columnheader" className="px-1 text-center">
                <span className="sr-only">{text.grid.columns.actions}</span>
              </div>
            </div>
          </div>
          <div role="rowgroup" style={{ paddingTop: visible.padTop, paddingBottom: visible.padBottom }}>
            {rows.slice(visible.start, visible.end).map((row, offset) => renderRow(row, visible.start + offset))}
          </div>
        </div>
        {rows.length === 0 && <p className="px-2 py-3 text-center text-xs text-slate-500">{emptyText}</p>}
        <p id={keysId} className="px-1 text-xs text-slate-500">
          {editable ? text.grid.keysEdit : text.grid.keysView}
        </p>
      </div>
    </section>
  )
}
