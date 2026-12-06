import { useState, type DragEvent } from 'react'
import { BookOpen, ChevronDown, ChevronRight, MapPin, Pencil, Plus, Trash2, UserPlus } from 'lucide-react'
import type { DiffFinding, EmployeeNode, GovernanceFinding, OrgTree } from '../types.ts'
import { LOCATION_LABELS, displayName, isVacant } from '../utils/betrvg.ts'
import type { FindingText } from '../utils/findingText.ts'
import { formatFte } from '../utils/fte.ts'
import { SEVERITY_LABELS } from '../utils/governanceCheck.ts'
import { flattenTree } from '../utils/tree.ts'
import { FINDING_STYLES, OUTSIDE_BADGE, tileStyle } from './findingStyles.ts'
import { BUTTON_SMALL, ICON_BUTTON, TAG } from './ui.ts'

/** Besetzen vakanter Stellen; nur im SOLL-Baum belegt. */
export interface VacancyFilling {
  /** Eine besetzte Stelle darf die vakante besetzen (Quelle, Ziel) */
  canFill: (sourceId: string, targetId: string) => boolean
  /** Besetzte Stelle wurde auf eine Vakanz gezogen: nachfragen, ob sie besetzt oder unterstellt werden soll */
  onDropOnVacancy: (sourceId: string, targetId: string) => void
  /** Schaltfläche an der vakanten Stelle: Person im Dialog wählen (ohne Drag & Drop) */
  onFill: (targetId: string) => void
}

/** Zusammenspiel mit dem Mitarbeiter-Pool unter dem SOLL-Baum; nur dort belegt. */
export interface PoolDropSupport {
  /** Index der Person im Pool, die gerade gezogen wird; sonst null */
  draggedPerson: number | null
  /** Die gezogene Person darf die Stelle besetzen: nur vakante Stellen */
  canAssign: (targetId: string) => boolean
  /** Person aus dem Pool wurde auf eine Vakanz abgelegt */
  onDropPerson: (poolIndex: number, targetId: string) => void
  /** Eine Kachel wird gezogen (ID) bzw. nicht mehr (null): Der Pool zeigt sich dann als Ablageziel */
  onDragNode: (nodeId: string | null) => void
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
}

const NO_FINDINGS: readonly DiffFinding[] = []
const NO_GOVERNANCE: readonly GovernanceFinding[] = []

/** Was beim Ablegen geschieht: umhängen, eine Vakanz besetzen (mit Rückfrage) oder eine Person aus dem Pool einsetzen. */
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

export function OrgTreeView({ tree, departments, findingsByNode, describe, governanceByNode, editing, hint }: OrgTreeViewProps) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  const [dragId, setDragId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<{ managerId: string | null; mode: DropMode } | null>(null)
  const fill = editing?.fill
  const pool = editing?.pool
  const draggedPerson = pool?.draggedPerson ?? null

  const setExpanded = (id: string, expanded: boolean) =>
    setCollapsed((current) => {
      const next = new Set(current)
      if (expanded) next.delete(id)
      else next.add(id)
      return next
    })

  const endDrag = () => {
    setDragId(null)
    setDropTarget(null)
    pool?.onDragNode(null)
  }

  /** Ablagefläche für eine Stelle (managerId) bzw. die oberste Ebene (null). */
  const dropHandlers = (managerId: string | null) => {
    if (!editing) return undefined
    /** Eine besetzte Kachel auf einer Vakanz wird nicht stillschweigend unterstellt, sondern besetzt oder erfragt. */
    const fillsVacancy = (sourceId: string) => managerId !== null && fill?.canFill(sourceId, managerId) === true
    /** Eine Person aus dem Pool lässt sich nur auf einer Vakanz ablegen, nie als Führungskraft oder an der Spitze. */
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
        if (!filling && !editing.canMove(dragId, managerId)) return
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
          fill?.onDropOnVacancy(dragId, managerId)
        } else if (dragId !== null && editing.canMove(dragId, managerId)) {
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
    const hasChildren = node.children.length > 0
    const isCollapsed = collapsed.has(node.id)
    const vacant = isVacant(node)
    const removed = findings.some((finding) => finding.kind === 'WEGFALL' && finding.positionRemoved)
    const department = departments.get(node.id) ?? ''
    const locationName = LOCATION_LABELS[node.location] ?? node.location
    // Personalnummer in den Tooltips der Prüfpunkte: „Emil Probe [b10003] – …“
    const personTag =
      !vacant && node.personnelNumber ? `${node.name.trim() ? `${node.name.trim()} ` : ''}[${node.personnelNumber}] – ` : ''

    return (
      <li key={node.id}>
        <div
          data-node-id={node.id}
          draggable={editing !== undefined}
          onDragStart={
            editing &&
            ((event) => {
              event.dataTransfer.setData('text/plain', node.id)
              event.dataTransfer.effectAllowed = 'move'
              setDragId(node.id)
              pool?.onDragNode(node.id)
            })
          }
          onDragEnd={editing && endDrag}
          {...dropHandlers(node.id)}
          className={[
            'flex items-start gap-1.5 rounded-lg border px-2 py-1.5 shadow-sm',
            tileStyle(findings, node.isBrRelevant),
            editing ? 'cursor-grab active:cursor-grabbing' : '',
            dragId === node.id ? 'opacity-50' : '',
            // Beim Ziehen einer Person aus dem Pool zeigen die Vakanzen, wo sie sich ablegen lässt.
            draggedPerson !== null && vacant ? 'outline-2 outline-dashed outline-emerald-600' : '',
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
              className={`${ICON_BUTTON} shrink-0`}
              onClick={() => setExpanded(node.id, isCollapsed)}
              aria-expanded={!isCollapsed}
              aria-label={`Unterstellte Stellen von ${node.id} ${isCollapsed ? 'einblenden' : 'ausblenden'}`}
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
                {vacant ? 'Vakant' : displayName(node)}
              </span>
              {!vacant && node.personnelNumber && node.name.trim() !== '' && (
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
            </p>

            {dropTarget?.managerId === node.id && dropTarget.mode === 'fill' && (
              <p className="mt-1 text-xs font-semibold text-emerald-800">Loslassen: Stelle besetzen oder unterstellen</p>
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

            {vacant && fill && (
              <button
                type="button"
                className={`${BUTTON_SMALL} mt-1.5`}
                onClick={() => fill.onFill(node.id)}
                aria-label={`Vakante Stelle ${node.id} mit vorhandener Person besetzen`}
              >
                <UserPlus size={13} aria-hidden />
                Mit vorhandener Person besetzen
              </button>
            )}
          </div>

          {editing && (
            <div className="flex shrink-0 items-center">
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
            </div>
          )}
        </div>

        {hasChildren && !isCollapsed && (
          <ul className="mt-1.5 ml-3 space-y-1.5 border-l-2 border-slate-200 pl-3">{node.children.map(renderNode)}</ul>
        )}
      </li>
    )
  }

  const isRootTarget = dropTarget !== null && dropTarget.managerId === null

  return (
    <div className="space-y-2">
      {editing ? (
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
        <div className="flex h-8 items-center px-2.5 text-xs text-slate-500">{hint ?? 'Nur zur Ansicht.'}</div>
      )}
      {tree.length === 0 && (
        <p className="rounded-md border border-dashed border-slate-300 px-3 py-4 text-center text-xs text-slate-500">
          Noch keine Stellen. Mit „Neue Stelle“ beginnen.
        </p>
      )}
      <ul className="space-y-1.5">{tree.map(renderNode)}</ul>
    </div>
  )
}
