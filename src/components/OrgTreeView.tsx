import { useEffect, useEffectEvent, useMemo, useState, type DragEvent } from 'react'
import { BookOpen, Check, ChevronDown, ChevronRight, Focus, MapPin, Pencil, Plus, Trash2, UserMinus, UserPlus } from 'lucide-react'
import type { DiffFinding, EmployeeNode, GovernanceFinding, OrgTree } from '../types.ts'
import { LOCATION_LABELS, displayName } from '../utils/betrvg.ts'
import type { FindingText } from '../utils/findingText.ts'
import { formatFte, formatPercent } from '../utils/fte.ts'
import { SEVERITY_LABELS } from '../utils/governanceCheck.ts'
import { occupancyOf, occupantName } from '../utils/occupancy.ts'
import { flattenTree } from '../utils/tree.ts'
import { hiddenCounts, isShownByFilter, type TreeFilterResult } from '../utils/treeFilter.ts'
import { FINDING_STYLES, OUTSIDE_BADGE, tileStyle } from './findingStyles.ts'
import { BUTTON_SMALL, ICON_BUTTON, TAG } from './ui.ts'

/** Besetzen von Stellen mit freier Kapazität (vakant oder Teilvakanz); nur im SOLL-Baum belegt. */
export interface VacancyFilling {
  /**
   * Eine besetzte Stelle darf die Stelle mit freier Kapazität besetzen (Quelle, Ziel); bei mehreren Personen auf der
   * Quelle gilt die Person mit `occupantIndex`
   */
  canFill: (sourceId: string, targetId: string, occupantIndex?: number) => boolean
  /** Besetzte Stelle oder eine ihrer Personen wurde auf eine Vakanz gezogen: nachfragen, ob sie besetzt oder unterstellt werden soll */
  onDropOnVacancy: (sourceId: string, targetId: string, occupantIndex?: number) => void
  /** Schaltfläche an der Stelle mit freier Kapazität: Person im Dialog wählen (ohne Drag & Drop) */
  onFill: (targetId: string) => void
  /** „Vorschlag übernehmen“: Besetzungsvorschlag Nr. `suggestionIndex` der Stelle als Besetzung eintragen (§ 613a-Zuordnung) */
  onAcceptSuggestion?: (targetId: string, suggestionIndex: number) => void
}

/** Zusammenspiel mit dem Mitarbeiter-Pool unter dem SOLL-Baum; nur dort belegt. */
export interface PoolDropSupport {
  /** Index der Person im Pool, die gerade gezogen wird; sonst null */
  draggedPerson: number | null
  /** Die gezogene Person darf die Stelle besetzen: vakante Stellen und Stellen mit freier Kapazität */
  canAssign: (targetId: string) => boolean
  /** Person aus dem Pool wurde auf eine Stelle mit freier Kapazität abgelegt */
  onDropPerson: (poolIndex: number, targetId: string) => void
  /**
   * Eine Kachel (ID) oder eine Person darauf (Position unter den Besetzungen) wird gezogen bzw. nicht mehr (null): Der
   * Pool zeigt sich dann als Ablageziel
   */
  onDragNode: (nodeId: string | null, occupantIndex?: number) => void
  /** Schaltfläche „Aus der Stelle lösen“ bei einer Person auf einer geteilten Stelle: Rückfrage im Dialog */
  onReleaseOccupant: (nodeId: string, occupantIndex: number) => void
}

export interface TreeEditing {
  gradeOptions: readonly number[]
  canMove: (nodeId: string, managerId: string | null) => boolean
  onMove: (nodeId: string, managerId: string | null) => void
  onGradeChange: (nodeId: string, grade: number | null) => void
  onEdit: (nodeId: string) => void
  onAdd: (managerId: string) => void
  onRemove: (nodeId: string) => void
  fill?: VacancyFilling
  pool?: PoolDropSupport
}

interface OrgTreeViewProps {
  tree: OrgTree
  /** Wirksame Abteilung je Stelle */
  departments: ReadonlyMap<string, string>
  findingsByNode: ReadonlyMap<string, readonly DiffFinding[]>
  describe: (finding: DiffFinding) => FindingText
  /** Befunde zur bankinternen Kompetenzordnung je Stelle: Die Kachel zeigt dafür ein dezentes Symbol mit Fundstelle */
  governanceByNode?: ReadonlyMap<string, readonly GovernanceFinding[]>
  /** Aktiviert Drag & Drop und Bearbeitung; ohne diese Angabe ist der Baum nur zur Ansicht */
  editing?: TreeEditing
  /** Hinweis in der Zeile über dem Baum, solange nichts gezogen wird */
  hint?: string
  /** IDs der zugeklappten Stellen; der Aufrufer verwaltet sie, damit „Alles auf-/zuklappen“ beide Bäume erreicht */
  collapsed: ReadonlySet<string>
  onCollapsedChange: (collapsed: ReadonlySet<string>) => void
  /**
   * Ergebnis von Suche und Filter: Treffer erscheinen normal, ihre Führungskräfte gedimmt, alles andere entfällt. Solange
   * es gesetzt ist, stehen alle Treffer aufgeklappt (der Zustand von `collapsed` bleibt erhalten, gilt aber erst danach wieder).
   */
  filter?: TreeFilterResult | null
  /** „Auf Teilbaum fokussieren“ an Stellen mit Unterstellten; ohne diese Angabe gibt es die Schaltfläche nicht */
  onFocus?: (nodeId: string) => void
  /** Wurzel des aktiven Fokus: An ihr entfällt die Schaltfläche */
  focusRootId?: string | null
  /** Ablage „oberste Ebene“ anbieten (Standard); unter einem Fokus gibt es keine oberste Ebene zum Ablegen */
  showRootDrop?: boolean
  /** Text, wenn der gezeigte Baum leer ist; sonst der Standardtext zu „Noch keine Stellen“ bzw. „Keine Treffer“ */
  emptyText?: string
}

const NO_FINDINGS: readonly DiffFinding[] = []
const NO_GOVERNANCE: readonly GovernanceFinding[] = []

/** Was beim Ablegen geschieht: umhängen, eine Stelle besetzen (mit Rückfrage) oder eine Person aus dem Pool einsetzen. */
type DropMode = 'move' | 'fill' | 'pool'

/** Dezentes Buch-Symbol: Befunde zur Kompetenzordnung an dieser Stelle. Der Tooltip nennt Befund und Fundstelle. */
function GovernanceMark({ findings }: { findings: readonly GovernanceFinding[] }) {
  const details = findings.map((finding) => `${SEVERITY_LABELS[finding.severity]}: ${finding.text}`).join('\n')
  return (
    <span
      role="img"
      aria-label={`Bank-Governance, ${findings.length} ${findings.length === 1 ? 'Hinweis' : 'Hinweise'}: ${details}`}
      title={`Bank-Governance (nicht blockierend)\n${details}`}
      className="inline-flex shrink-0 text-blue-600"
    >
      <BookOpen size={14} aria-hidden />
    </span>
  )
}

export function OrgTreeView({
  tree,
  departments,
  findingsByNode,
  describe,
  governanceByNode,
  editing,
  hint,
  collapsed,
  onCollapsedChange,
  filter = null,
  onFocus,
  focusRootId = null,
  showRootDrop = true,
  emptyText,
}: OrgTreeViewProps) {
  const [dragId, setDragId] = useState<string | null>(null)
  /** Gezogene Person einer geteilten Stelle (Position unter den Besetzungen von `dragId`); null = ganze Kachel */
  const [dragOccupant, setDragOccupant] = useState<number | null>(null)
  const [dropTarget, setDropTarget] = useState<{ managerId: string | null; mode: DropMode } | null>(null)
  const fill = editing?.fill
  const pool = editing?.pool
  const draggedPerson = pool?.draggedPerson ?? null
  /** Je angezeigter Stelle die Zahl der durch den Filter ausgeblendeten Unterstellten */
  const hiddenByFilter = useMemo(() => (filter ? hiddenCounts(tree, filter) : null), [tree, filter])

  const setExpanded = (id: string, expanded: boolean) => {
    if (collapsed.has(id) === !expanded) return
    const next = new Set(collapsed)
    if (expanded) next.delete(id)
    else next.add(id)
    onCollapsedChange(next)
  }

  const endDrag = () => {
    setDragId(null)
    setDragOccupant(null)
    setDropTarget(null)
    pool?.onDragNode(null)
  }

  /**
   * Zieht man eine Person einer geteilten Stelle in den Pool, ist ihre Zeile danach aus dem Baum entfernt: Ihr
   * dragend-Ereignis erreicht React nicht mehr, und der Ablagezustand bliebe hängen (grüne Rahmen, „Hier ablegen“). Das
   * drop am Ablageziel steigt dagegen bis zum Fenster auf, dragend bei jedem Abbruch (Esc, Ablegen außerhalb).
   */
  const endDragAnywhere = useEffectEvent(endDrag)
  useEffect(() => {
    if (dragId === null) return
    window.addEventListener('dragend', endDragAnywhere)
    window.addEventListener('drop', endDragAnywhere)
    return () => {
      window.removeEventListener('dragend', endDragAnywhere)
      window.removeEventListener('drop', endDragAnywhere)
    }
  }, [dragId])

  /** Ablagefläche für eine Stelle (managerId) bzw. die oberste Ebene (null). */
  const dropHandlers = (managerId: string | null) => {
    if (!editing) return undefined
    const occupantIndex = dragOccupant ?? undefined
    /** Eine besetzte Kachel auf einer freien Kapazität wird nicht stillschweigend unterstellt, sondern besetzt oder erfragt. */
    const fillsVacancy = (sourceId: string) =>
      managerId !== null && fill?.canFill(sourceId, managerId, occupantIndex) === true
    /** Eine Person aus dem Pool lässt sich nur auf einer Stelle mit freier Kapazität ablegen, nie als Führungskraft. */
    const assignsFromPool = managerId !== null && draggedPerson !== null && pool?.canAssign(managerId) === true
    const show = (mode: DropMode) => {
      if (dropTarget?.managerId !== managerId || dropTarget.mode !== mode) setDropTarget({ managerId, mode })
    }
    return {
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (draggedPerson !== null) {
          if (!assignsFromPool) return
          event.preventDefault()
          event.dataTransfer.dropEffect = 'move'
          show('pool')
          return
        }
        if (dragId === null) return
        const filling = fillsVacancy(dragId)
        // Eine einzelne Person lässt sich nur auf eine Stelle mit freier Kapazität setzen, nicht umhängen.
        if (!filling && (occupantIndex !== undefined || !editing.canMove(dragId, managerId))) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        show(filling ? 'fill' : 'move')
      },
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
        setDropTarget((current) => (current?.managerId === managerId ? null : current))
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        event.preventDefault()
        if (draggedPerson !== null) {
          if (assignsFromPool && managerId !== null) pool?.onDropPerson(draggedPerson, managerId)
        } else if (dragId !== null && managerId !== null && fillsVacancy(dragId)) {
          fill?.onDropOnVacancy(dragId, managerId, occupantIndex)
        } else if (dragId !== null && occupantIndex === undefined && editing.canMove(dragId, managerId)) {
          editing.onMove(dragId, managerId)
          if (managerId !== null) setExpanded(managerId, true)
        }
        // Die gezogene Kachel wird beim Umhängen neu aufgebaut; ihr dragend-Ereignis bleibt dann aus.
        endDrag()
      },
    }
  }

  const renderNode = (node: EmployeeNode) => {
    const findings = findingsByNode.get(node.id) ?? NO_FINDINGS
    const governance = governanceByNode?.get(node.id) ?? NO_GOVERNANCE
    // Beim Filtern erscheinen nur Treffer und ihre Führungskräfte; alle Treffer stehen aufgeklappt.
    const children = filter ? node.children.filter((child) => isShownByFilter(filter, child.id)) : node.children
    const hasChildren = children.length > 0
    const isCollapsed = filter === null && collapsed.has(node.id)
    /** Führungskraft eines Treffers, die selbst nicht zum Filter passt: gedimmt */
    const context = filter?.context.has(node.id) === true
    const hiddenBelow = hiddenByFilter?.get(node.id) ?? 0
    const occupancy = occupancyOf(node)
    const vacant = occupancy.headcount === 0
    /** Mehrere Personen teilen sich die Stelle (n:1): Jede steht in einer eigenen Zeile. */
    const shared = occupancy.headcount > 1
    const freeCapacity = occupancy.remainingFte > 0
    const removed = findings.some((finding) => finding.kind === 'WEGFALL' && finding.positionRemoved)
    const department = departments.get(node.id) ?? ''
    const locationName = LOCATION_LABELS[node.location] ?? node.location
    // Personalnummer in den Tooltips der Prüfpunkte: „Emil Probe [b10003] – …“
    const personTag =
      !vacant && !shared && node.personnelNumber
        ? `${node.name.trim() ? `${node.name.trim()} ` : ''}[${node.personnelNumber}] – `
        : ''
    // Beim Ziehen einer Person (aus dem Pool oder von einer geteilten Stelle) zeigen die Stellen mit freier Kapazität, wo sie sich ablegen lässt.
    const acceptsPerson =
      freeCapacity &&
      (draggedPerson !== null || (dragOccupant !== null && dragId !== node.id)) &&
      (draggedPerson !== null || fill?.canFill(dragId ?? '', node.id, dragOccupant ?? undefined) === true)

    return (
      <li key={node.id}>
        <div
          data-node-id={node.id}
          data-filter-role={filter ? (context ? 'context' : 'match') : undefined}
          draggable={editing !== undefined}
          onDragStart={
            editing &&
            ((event) => {
              event.dataTransfer.setData('text/plain', node.id)
              event.dataTransfer.effectAllowed = 'move'
              setDragId(node.id)
              setDragOccupant(null)
              pool?.onDragNode(node.id)
            })
          }
          onDragEnd={editing && endDrag}
          {...dropHandlers(node.id)}
          className={[
            'flex items-start gap-1.5 rounded-lg border px-2 py-1.5 shadow-sm',
            tileStyle(findings, node.isBrRelevant),
            editing ? 'cursor-grab active:cursor-grabbing' : '',
            dragId === node.id && dragOccupant === null ? 'opacity-50' : '',
            context ? 'opacity-60' : '',
            acceptsPerson ? 'outline-2 outline-dashed outline-emerald-600' : '',
            occupancy.overbookedFte > 0 ? 'border-red-500' : '',
            dropTarget?.managerId === node.id
              ? dropTarget.mode === 'move'
                ? 'ring-2 ring-blue-600 ring-offset-1'
                : 'ring-2 ring-emerald-600 ring-offset-1'
              : '',
          ].join(' ')}
        >
          {hasChildren ? (
            <button
              type="button"
              className={`${ICON_BUTTON} shrink-0 disabled:cursor-default disabled:hover:bg-transparent`}
              onClick={() => setExpanded(node.id, isCollapsed)}
              disabled={filter !== null}
              aria-expanded={!isCollapsed}
              aria-label={`Unterstellte Stellen von ${node.id} ${isCollapsed ? 'einblenden' : 'ausblenden'}`}
              title={filter ? 'Beim Filtern stehen alle Treffer aufgeklappt' : undefined}
            >
              {isCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
            </button>
          ) : (
            <span className="size-6 shrink-0" aria-hidden />
          )}

          <div className="min-w-0 flex-1">
            <div className="flex min-h-6 flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className="font-mono text-xs font-semibold text-slate-500">{node.id}</span>
              <span
                title={node.personnelNumber ? `Personalnummer ${node.personnelNumber}` : undefined}
                className={[
                  'text-sm font-semibold',
                  vacant ? 'italic text-slate-500' : 'text-slate-900',
                  removed ? 'line-through' : '',
                ].join(' ')}
              >
                {vacant ? 'Vakant' : shared ? `Geteilte Stelle (${occupancy.headcount} Personen)` : displayName(node)}
              </span>
              {!vacant && !shared && node.personnelNumber && node.name.trim() !== '' && (
                <span
                  className="font-mono text-[11px] text-slate-400"
                  title={`Personalnummer ${node.personnelNumber}`}
                >
                  [{node.personnelNumber}]
                </span>
              )}
              {node.fte !== undefined && (
                <span className="font-mono text-[11px] text-slate-500" title="Stellenanteil in FTE (1,0 = Vollzeit)">
                  [{formatFte(node.fte)} FTE]
                </span>
              )}
              {(shared || node.positionCapacity !== undefined) && (
                <span
                  className="font-mono text-[11px] text-slate-500"
                  title="Kapazität der Planstelle in FTE (höchstens 1,0); mehrere Personen können sich die Stelle teilen"
                >
                  [Kapazität {formatFte(occupancy.capacity)} FTE]
                </span>
              )}
              <span
                className={`${TAG} ${node.isBrRelevant ? 'bg-blue-100 text-blue-900 ring-blue-300' : 'bg-slate-100 text-slate-500 ring-slate-300'}`}
                title={`${locationName} – ${node.isBrRelevant ? 'BR-Zuständigkeit gegeben' : 'außerhalb der BR-Zuständigkeit'}`}
              >
                <MapPin size={11} aria-hidden />
                {node.location}
              </span>
              <span
                className={`${TAG} ${node.isInternal ? 'bg-white text-slate-600 ring-slate-300' : 'bg-slate-700 text-white ring-slate-700'}`}
                title={node.isInternal ? 'Intern' : 'Extern'}
              >
                {node.isInternal ? 'INT' : 'EXT'}
              </span>
              {editing ? (
                <select
                  aria-label={`Grade von ${node.id}`}
                  title="Grade"
                  className="h-[22px] cursor-pointer rounded border border-slate-300 bg-white px-1 text-[11px] font-semibold text-slate-700 focus:outline-2 focus:outline-blue-600/40"
                  value={node.grade ?? ''}
                  onChange={(event) =>
                    editing.onGradeChange(node.id, event.target.value === '' ? null : Number(event.target.value))
                  }
                >
                  <option value="">G –</option>
                  {editing.gradeOptions.map((grade) => (
                    <option key={grade} value={grade}>
                      G{grade}
                    </option>
                  ))}
                </select>
              ) : (
                node.grade !== null && <span className={`${TAG} bg-white text-slate-700 ring-slate-300`}>G{node.grade}</span>
              )}
              {governance.length > 0 && <GovernanceMark findings={governance} />}
            </div>

            <p className="mt-0.5 text-xs text-slate-600">
              {node.title || 'ohne Bezeichnung'}
              {department && <span className="text-slate-500"> · {department}</span>}
              {isCollapsed && (
                <span className="text-slate-500"> · {flattenTree(node.children).length} unterstellte Stellen ausgeblendet</span>
              )}
              {context && <span className="text-slate-500"> · Führungskraft eines Treffers</span>}
              {hiddenBelow > 0 && (
                <span className="text-slate-500">
                  {' '}
                  · {hiddenBelow} {hiddenBelow === 1 ? 'Stelle' : 'Stellen'} durch Filter ausgeblendet
                </span>
              )}
            </p>

            {(shared || (!vacant && freeCapacity) || occupancy.overbookedFte > 0) && (
              <ul className="mt-1 space-y-0.5" aria-label={`Besetzung von ${node.id}`}>
                {shared &&
                  occupancy.occupants.map((person, index) => {
                    const name = occupantName(person)
                    return (
                      <li
                        key={`${index}-${name}`}
                        draggable={pool !== undefined}
                        onDragStart={
                          pool &&
                          ((event) => {
                            // Nur die Person wird gezogen, nicht die ganze Kachel.
                            event.stopPropagation()
                            event.dataTransfer.setData('text/plain', `${node.id}#${index}`)
                            event.dataTransfer.effectAllowed = 'move'
                            setDragId(node.id)
                            setDragOccupant(index)
                            pool.onDragNode(node.id, index)
                          })
                        }
                        onDragEnd={
                          pool &&
                          ((event) => {
                            event.stopPropagation()
                            endDrag()
                          })
                        }
                        className={[
                          'flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded px-1 text-xs text-slate-800',
                          pool ? 'cursor-grab hover:bg-white/70 active:cursor-grabbing' : '',
                          dragId === node.id && dragOccupant === index ? 'opacity-50' : '',
                        ].join(' ')}
                        title={pool ? 'Person per Drag & Drop auf eine Stelle mit freier Kapazität oder in den Pool ziehen' : undefined}
                      >
                        <span aria-hidden>•</span>
                        <span className="font-semibold">{name}</span>
                        {person.personnelNumber && person.name.trim() !== '' && (
                          <span className="font-mono text-[11px] text-slate-400" title={`Personalnummer ${person.personnelNumber}`}>
                            [{person.personnelNumber}]
                          </span>
                        )}
                        <span>
                          · {formatPercent(person.fte)} ({formatFte(person.fte)} FTE)
                        </span>
                        {!person.isInternal && <span className={`${TAG} bg-slate-700 text-white ring-slate-700`}>EXT</span>}
                        {pool && (
                          <button
                            type="button"
                            className={`${ICON_BUTTON} size-5`}
                            onClick={() => pool.onReleaseOccupant(node.id, index)}
                            aria-label={`${name} von Stelle ${node.id} lösen`}
                            title="Person von der Stelle lösen (Pool oder Austritt); die andere Besetzung bleibt"
                          >
                            <UserMinus size={12} aria-hidden />
                          </button>
                        )}
                      </li>
                    )
                  })}
                {!vacant && freeCapacity && (
                  <li className="text-xs font-semibold text-amber-800">
                    • [Teilvakanz: {formatPercent(occupancy.remainingFte)} / {formatFte(occupancy.remainingFte)} FTE offen]
                  </li>
                )}
                {occupancy.overbookedFte > 0 && (
                  <li className="text-xs font-bold text-red-700" role="alert">
                    ⚠ Überbelegung: {formatPercent(occupancy.occupiedFte)} ({formatFte(occupancy.occupiedFte)} FTE) bei einer
                    Kapazität von {formatPercent(occupancy.capacity)} – Ziff. 6 Kompetenzordnung
                  </li>
                )}
              </ul>
            )}

            {freeCapacity && node.suggestedOccupants && node.suggestedOccupants.length > 0 && (
              <ul className="mt-1 space-y-1" aria-label={`Besetzungsvorschläge für ${node.id}`}>
                {node.suggestedOccupants.map((person, index) => {
                  const name = occupantName(person)
                  return (
                    <li
                      key={`${index}-${name}`}
                      title="Besetzungsvorschlag (§ 613a BGB): Die Stelle bleibt vakant, bis der Vorschlag übernommen wird"
                      className="flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs text-indigo-950"
                    >
                      <span>
                        <span aria-hidden>💡 </span>
                        Vorschlag (§ 613a): <strong>{name}</strong>
                        {person.personnelNumber && person.name.trim() !== '' && (
                          <span className="font-mono text-[11px] text-indigo-700"> [{person.personnelNumber}]</span>
                        )}{' '}
                        · {formatPercent(person.fte)}
                        {!person.isInternal && ' · extern'}
                      </span>
                      {fill?.onAcceptSuggestion && (
                        <button
                          type="button"
                          className={BUTTON_SMALL}
                          onClick={() => fill.onAcceptSuggestion?.(node.id, index)}
                          aria-label={`Vorschlag ${name} für Stelle ${node.id} übernehmen`}
                          title="Die vorgeschlagene Person auf diese Stelle setzen; sie verschwindet aus Pool 1 bzw. Pool 2"
                        >
                          <Check size={13} aria-hidden />
                          Vorschlag übernehmen
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}

            {dropTarget?.managerId === node.id && dropTarget.mode === 'fill' && (
              <p className="mt-1 text-xs font-semibold text-emerald-800">
                {dragOccupant === null ? 'Loslassen: Stelle besetzen oder unterstellen' : 'Loslassen: Person auf diese Stelle setzen'}
              </p>
            )}
            {dropTarget?.managerId === node.id && dropTarget.mode === 'pool' && (
              <p className="mt-1 text-xs font-semibold text-emerald-800">Loslassen: Person aus dem Pool auf diese Stelle setzen</p>
            )}

            {findings.length > 0 && (
              <ul className="mt-1 flex flex-wrap gap-1">
                {findings.map((finding, index) => {
                  const text = describe(finding)
                  const Icon = FINDING_STYLES[finding.kind].icon
                  return (
                    <li
                      key={`${finding.kind}-${index}`}
                      title={`${personTag}${finding.brRelevant ? text.assessment : `${text.before} → ${text.after}`}`}
                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${finding.brRelevant ? FINDING_STYLES[finding.kind].badge : OUTSIDE_BADGE}`}
                    >
                      <Icon size={12} className="shrink-0" aria-hidden />
                      {finding.brRelevant ? text.badge : `${text.measure} (außerhalb BR-Zuständigkeit)`}
                    </li>
                  )
                })}
              </ul>
            )}

            {freeCapacity && fill && (
              <button
                type="button"
                className={`${BUTTON_SMALL} mt-1.5`}
                onClick={() => fill.onFill(node.id)}
                aria-label={
                  vacant
                    ? `Vakante Stelle ${node.id} mit vorhandener Person besetzen`
                    : `Teilvakanz der Stelle ${node.id} mit vorhandener Person besetzen`
                }
              >
                <UserPlus size={13} aria-hidden />
                {vacant ? 'Mit vorhandener Person besetzen' : 'Teilvakanz besetzen'}
              </button>
            )}
          </div>

          {(editing || (onFocus && node.children.length > 0 && node.id !== focusRootId)) && (
            <div className="flex shrink-0 items-center">
              {onFocus && node.children.length > 0 && node.id !== focusRootId && (
                <button
                  type="button"
                  className={ICON_BUTTON}
                  onClick={() => onFocus(node.id)}
                  aria-label={`Auf Teilbaum von ${node.id} fokussieren`}
                  title="Auf Teilbaum fokussieren"
                >
                  <Focus size={14} />
                </button>
              )}
              {editing && (
                <>
                  <button
                    type="button"
                    className={ICON_BUTTON}
                    onClick={() => {
                      setExpanded(node.id, true)
                      editing.onAdd(node.id)
                    }}
                    aria-label={`Neue Stelle unter ${node.id}`}
                    title="Neue unterstellte Stelle"
                  >
                    <Plus size={15} />
                  </button>
                  <button
                    type="button"
                    className={ICON_BUTTON}
                    onClick={() => editing.onEdit(node.id)}
                    aria-label={`${node.id} bearbeiten`}
                    title="Bearbeiten"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    className={ICON_BUTTON}
                    onClick={() => editing.onRemove(node.id)}
                    aria-label={`${node.id} entfernen`}
                    title="Stelle entfernen"
                  >
                    <Trash2 size={14} />
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {hasChildren && !isCollapsed && (
          <ul className="mt-1.5 ml-3 space-y-1.5 border-l-2 border-slate-200 pl-3">{children.map(renderNode)}</ul>
        )}
      </li>
    )
  }

  const isRootTarget = dropTarget !== null && dropTarget.managerId === null
  const roots = filter ? tree.filter((node) => isShownByFilter(filter, node.id)) : tree

  return (
    <div className="space-y-2">
      {editing && showRootDrop ? (
        <div
          {...dropHandlers(null)}
          className={[
            'flex h-8 items-center rounded-md border border-dashed px-2.5 text-xs',
            isRootTarget
              ? 'border-blue-600 bg-blue-50 font-semibold text-blue-900'
              : dragId !== null
                ? 'border-slate-400 text-slate-600'
                : 'border-transparent text-slate-500',
          ].join(' ')}
        >
          {dragId !== null
            ? 'Hier ablegen: oberste Ebene (ohne Führungskraft)'
            : (hint ?? 'Kacheln per Drag & Drop umhängen.')}
        </div>
      ) : (
        <div className="flex h-8 items-center px-2.5 text-xs text-slate-500">
          {hint ?? (editing ? 'Kacheln per Drag & Drop umhängen.' : 'Nur zur Ansicht.')}
        </div>
      )}
      {roots.length === 0 && (
        <p className="rounded-md border border-dashed border-slate-300 px-3 py-4 text-center text-xs text-slate-500">
          {emptyText ?? (tree.length === 0 ? 'Noch keine Stellen. Mit „Neue Stelle“ beginnen.' : 'Keine Stelle erfüllt Suche und Filter.')}
        </p>
      )}
      <ul className="space-y-1.5">{roots.map(renderNode)}</ul>
    </div>
  )
}
