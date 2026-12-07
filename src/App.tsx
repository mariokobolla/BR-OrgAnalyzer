import { useEffect, useEffectEvent, useMemo, useRef, useState, type ChangeEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  Network,
  Plus,
  Redo2,
  TriangleAlert,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react'
import { CarveOutDialog } from './components/CarveOutDialog.tsx'
import { ConsentDecisions } from './components/ConsentDecisions.tsx'
import { DocumentViewerModal } from './components/DocumentViewerModal.tsx'
import { EditDialog, type ManagerOption } from './components/EditDialog.tsx'
import { ExportButtons } from './components/ExportButtons.tsx'
import { FillVacancyDialog, type FillCandidate, type FillChoice } from './components/FillVacancyDialog.tsx'
import { GovernancePanel } from './components/GovernancePanel.tsx'
import { HearingDeadlineFields } from './components/HearingDeadlineFields.tsx'
import { HelpDialog } from './components/HelpDialog.tsx'
import { LanguageSwitch } from './components/LanguageSwitch.tsx'
import { MergeDialog, type MergeFile } from './components/MergeDialog.tsx'
import { OrgTreeView, type TreeEditing } from './components/OrgTreeView.tsx'
import { PoolAssignDialog, type AssignCandidate } from './components/PoolAssignDialog.tsx'
import { PoolPanel, type PoolTarget } from './components/PoolPanel.tsx'
import { PptxDesignDialog } from './components/PptxDesignDialog.tsx'
import { PptxExportDialog } from './components/PptxExportDialog.tsx'
import { QuickInputPanel } from './components/QuickInputPanel.tsx'
import { ReleasePersonDialog } from './components/ReleasePersonDialog.tsx'
import { FocusNote, PartialNote, type ExportScope } from './components/ScopeNotes.tsx'
import { SplitDialog } from './components/SplitDialog.tsx'
import { SummaryBar } from './components/SummaryBar.tsx'
import { TomDesigner, type TomApplyNotice } from './components/TomDesigner.tsx'
import { TreeToolbar, TREE_SEARCH_ID, type FocusCrumb } from './components/TreeToolbar.tsx'
import { BUTTON_SECONDARY, BUTTON_SMALL, CARD, INPUT, LABEL } from './components/ui.ts'
import { VersionBadge } from './components/VersionBadge.tsx'
import { ViewTabs, type ViewTab } from './components/ViewTabs.tsx'
import { useI18n, type Locale } from './i18n/index.ts'
import { SAMPLE_CHOICES, SAMPLE_HYBRID_BANK, SAMPLE_PART_TIME_BANK, SAMPLE_QUICK_INPUT, type SampleId } from './sampleData.ts'
import type { BrDecision, DiffFinding, EmployeeNode, MeetingMeta, OrgTree, PoolPerson, TomCapability, TransferConsent } from './types.ts'
import {
  LOCATION_LABELS,
  STAFF_REDUCTION_THRESHOLD,
  analyzeDiff,
  checkContinuedEmployment,
  countStaffReduction,
  isSamePerson,
  isVacant,
} from './utils/betrvg.ts'
import {
  acceptSuggestion,
  adoptSollAsIst,
  applyMerge,
  applyTom,
  assignFromPool,
  copyIstToSoll,
  createBoard,
  dismissFromPool,
  editDecisions,
  editIst,
  editSoll,
  editTom,
  movePoolPerson,
  objectTransfer,
  redoBoard,
  releaseSollPerson,
  replaceSoll,
  sameTree,
  setPoolConsent,
  setPoolTarget,
  undoBoard,
  type Board,
} from './utils/board.ts'
import { buildCopyText } from './utils/buildInfo.ts'
import { extractCarveOutXml, type CarveOutOptions } from './utils/carveOut.ts'
import { csvFileName, exportOrgToCsv, exportTomToCsv } from './utils/csvExport.ts'
import { NO_DECISIONS, decisionsFor, hasDecisions, withDecision, type DecisionMap } from './utils/decisions.ts'
import { downloadBlob } from './utils/download.ts'
import { DOWNLOAD_GAP, DownloadFailure, pause } from './utils/multiDownload.ts'
import {
  describeFinding,
  describeObjection,
  describeOccupation,
  describePoolAssignment,
  describePoolMove,
  describeRelease,
  describeSuggestionAccepted,
  formerPositionLabel,
  nodeLabel,
  nodeLabelWithNumber,
  personLabel,
  poolPersonLabel,
} from './utils/findingText.ts'
import { formatFte, formatPercent } from './utils/fte.ts'
import { analyzeObsConflicts } from './utils/governance.ts'
import {
  LEVEL_MISFIT_NOTICE,
  checkGovernance,
  groupGovernanceByNode,
  introducesLevelMisfit,
} from './utils/governanceCheck.ts'
import { exportToMeetingMarkdown, importFromMeetingMarkdown } from './utils/markdownExport.ts'
import { EMPTY_META, TRANSITION_MANDATE_LABEL, listConsentCases, meetingFileName } from './utils/meetingDocument.ts'
import { getNodeOccupants, occupancyOf, occupantName, sameOccupants } from './utils/occupancy.ts'
import { copyFormattedEmailToClipboard, downloadOutlookDraft } from './utils/outlookExport.ts'
import type { ReleaseMode } from './utils/pool.ts'
import { clearStoredDesign, loadStoredDesign, storeDesign } from './utils/pptxDesignStore.ts'
import { orgChartFileName, type PowerPointScope } from './utils/pptxFileName.ts'
import type { PptxDesignProfile } from './utils/pptxTheme.ts'
import { parseQuickInput, parseSollReturnInput, summarizeWarnings, type QuickInputIssue } from './utils/quickInput.ts'
import { isTextEntryTarget, shortcutAction } from './utils/shortcuts.ts'
import {
  capabilityHeads,
  newCapability,
  reverseEngineerTom,
  staleCapabilityIds,
  summarizeTom,
  tomAlert,
  updateCapability,
  type TomApplyMode,
  type TomCapabilityEdit,
} from './utils/tom.ts'
import { effectiveDepartments, flattenTree, indexTree, isInSubtree } from './utils/tree.ts'
import {
  addNode,
  canFillVacancy,
  canMoveNode,
  clearAllSuggestions,
  fillVacancy,
  findPersonnelNumberOwner,
  moveNode,
  nextNodeId,
  removeNode,
  updateNode,
  type NodeAttributes,
} from './utils/treeEdit.ts'
import {
  NO_TREE_FILTER,
  branchIds,
  changedNodeIds,
  collapsedExceptChanges,
  conflictNodeIds,
  filterTree,
  initialCollapsed,
  pathTo,
  type TreeFilterState,
} from './utils/treeFilter.ts'
import {
  applyXmlMerge,
  extractPartialState,
  extractPartialXml,
  extractPartialXmls,
  partialFileName,
  type XmlMergePlan,
} from './utils/xmlMerge.ts'
import { exportToXml, importFromXml, xmlFileName, type XmlBoardState, type XmlScope } from './utils/xmlSerialization.ts'
import { APP_BUILD_INFO } from './version.ts'

/** Welcher Baum bearbeitet wird: die Ausgangslage (IST) oder der geplante Stand (SOLL). */
type Side = 'ist' | 'soll'

type Editor = { side: Side } & ({ mode: 'edit'; nodeId: string } | { mode: 'create'; managerId: string | null })

/** Offener Besetzen-Dialog: die Zielstelle (vakant oder mit freier Kapazität) und – beim Ziehen – die gewählte Person. */
interface FillRequest {
  targetId: string
  sourceId?: string
  /** Wechselt eine von mehreren Personen auf der Quellstelle: ihre Position unter den Besetzungen */
  occupantIndex?: number
}

/** Offene Rückfrage zum Entfernen einer besetzten SOLL-Stelle, ganz oder – bei einer geteilten Stelle – für eine Person. */
interface ReleaseRequest {
  nodeId: string
  occupantIndex?: number
}

interface Notice {
  kind: 'success' | 'warning' | 'error'
  text: string
}

const NOTICE_STYLES: Record<Notice['kind'], { box: string; icon: LucideIcon }> = {
  success: { box: 'border-emerald-300 bg-emerald-50 text-emerald-900', icon: Check },
  warning: { box: 'border-amber-300 bg-amber-50 text-amber-900', icon: TriangleAlert },
  error: { box: 'border-red-300 bg-red-50 text-red-900', icon: CircleAlert },
}

const DEFAULT_GRADES = Array.from({ length: 15 }, (_, index) => index + 1)

/** Anzeigedauer von Erfolgsmeldungen in Millisekunden; Warnungen und Fehler bleiben bis zum Schließen stehen. */
const NOTICE_DURATION = 8000

/** Nichts zugeklappt: Alle Äste stehen offen. */
const NO_COLLAPSED: ReadonlySet<string> = new Set()

/** Stelle mit Bezeichnung, aber ohne Personennamen, z. B. „P002 Abteilungsleitung Zahlungsverkehr“. */
const positionTitle = (node: EmployeeNode) => `${node.id} ${node.title.trim() || 'Stelle'}`

/** Zusatz zur Meldung nach dem Laden einer großen Organisation, deren Bäume zunächst nur zum Teil aufgeklappt sind. */
const LARGE_TREE_NOTICE =
  ' Die Organisation ist groß: Die Bäume zeigen zunächst nur die obersten Ebenen. „Alles aufklappen“, Suche, Filter und Fokus führen zu den Einzelheiten.'

export default function App() {
  const { t } = useI18n()
  const [board, setBoard] = useState<Board | null>(null)
  const [meta, setMeta] = useState<MeetingMeta>(EMPTY_META)
  const [saved, setSaved] = useState<{ board: Board | null; meta: MeetingMeta }>({ board: null, meta: EMPTY_META })
  const [inputText, setInputText] = useState('')
  const [inputIssues, setInputIssues] = useState<QuickInputIssue[]>([])
  const [inputOpen, setInputOpen] = useState(true)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [fillRequest, setFillRequest] = useState<FillRequest | null>(null)
  /** Die besetzte SOLL-Stelle, deren Entfernen gerade erfragt wird: Pool, streichen oder komplett entfernen */
  const [releaseRequest, setReleaseRequest] = useState<ReleaseRequest | null>(null)
  /** Index der Person im Pool, der gerade eine Vakanz zugewiesen wird (Dialog) */
  const [assignRequest, setAssignRequest] = useState<number | null>(null)
  /** Gezogene Person aus dem Pool (Index) bzw. gezogene SOLL-Kachel oder Person darauf: Beide Seiten zeigen Ablageziele */
  const [draggedPoolPerson, setDraggedPoolPerson] = useState<number | null>(null)
  const [draggedSollNode, setDraggedSollNode] = useState<ReleaseRequest | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  /** Markdown der Beschlussvorlage, solange die Druckvorschau geöffnet ist */
  const [preview, setPreview] = useState<string | null>(null)
  const [wordBusy, setWordBusy] = useState(false)
  const [pptxBusy, setPptxBusy] = useState(false)
  /** Dialog „PowerPoint-Export“ geöffnet: der vorgewählte Umfang (der gewählte Menüeintrag) und die Sitzungsdaten für die Dateinamen */
  const [pptxDialog, setPptxDialog] = useState<{ scope: PowerPointScope; meta: MeetingMeta } | null>(null)
  /** Aktiver Reiter: Organigramm (IST / SOLL) oder TOM-Designer */
  const [tab, setTab] = useState<ViewTab>('org')
  /** Ergebnis der letzten Überführung des TOM ins SOLL; gilt nur, solange das Board unverändert ist */
  const [applied, setApplied] = useState<{ board: Board; notice: TomApplyNotice } | null>(null)
  /** Suche und Filter über den Bäumen (IST und SOLL); die Leiste setzt sie im Hintergrund, damit das Tippen flüssig bleibt */
  const [filter, setFilter] = useState<TreeFilterState>(NO_TREE_FILTER)
  /** Zählt die geöffneten Organisationen: Mit jeder beginnt die Leiste über den Bäumen neu (leeres Suchfeld) */
  const [session, setSession] = useState(0)
  /** Stelle, auf deren Teilbaum die Bäume zugeschnitten sind (Fokus); null = Gesamtbank */
  const [focusId, setFocusId] = useState<string | null>(null)
  /** Was die Exporte enthalten, solange ein Fokus aktiv ist */
  const [exportScope, setExportScope] = useState<ExportScope>('full')
  /** Zugeklappte Äste je Baum (IDs der Stellen) */
  const [istCollapsed, setIstCollapsed] = useState<ReadonlySet<string>>(NO_COLLAPSED)
  const [sollCollapsed, setSollCollapsed] = useState<ReadonlySet<string>>(NO_COLLAPSED)
  /** Umfang der geöffneten Teil-XML; null bei einem Gesamtstand */
  const [partialScope, setPartialScope] = useState<XmlScope | null>(null)
  /** Gewählte Teil-XML-Dateien, solange der Dialog zum Zusammenführen offen ist */
  const [mergeFiles, setMergeFiles] = useState<MergeFile[] | null>(null)
  const [splitOpen, setSplitOpen] = useState(false)
  /** Einstellungsdialog „Gestrichene / Übergangs-Stellen exportieren (Neuer AG)“ geöffnet */
  const [carveOutOpen, setCarveOutOpen] = useState(false)
  /** Kurzanleitung mit Farblegende geöffnet */
  const [helpOpen, setHelpOpen] = useState(false)
  /** Design einer lokalen PowerPoint-Vorlage für die PowerPoint-Exporte (Schrift, Farben, sicherer Bereich) und ob es gemerkt ist */
  const [pptxDesign, setPptxDesign] = useState<{ profile: PptxDesignProfile | null; remembered: boolean }>(() => {
    const profile = loadStoredDesign()
    return { profile, remembered: profile !== null }
  })
  const [designOpen, setDesignOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const xmlInputRef = useRef<HTMLInputElement>(null)
  const mergeInputRef = useRef<HTMLInputElement>(null)

  const dirty = board !== null && (board !== saved.board || meta !== saved.meta)

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  useEffect(() => {
    if (notice?.kind !== 'success') return
    const timer = setTimeout(() => setNotice(null), NOTICE_DURATION)
    return () => clearTimeout(timer)
  }, [notice])

  const istTree = board?.ist
  const sollTree = board?.soll
  const poolPersons = board?.sollPool
  const capabilities = board?.tom

  /** Hängt nur an IST, SOLL und Pool: Eingaben im TOM stoßen die aufwendige Auswertung nicht neu an. */
  const view = useMemo(() => {
    if (!istTree || !sollTree || !poolPersons) return null
    const diff = analyzeDiff(istTree, sollTree, poolPersons)
    const istById = indexTree(istTree)
    const sollById = indexTree(sollTree)

    // Entfallene Stellen gibt es nur noch im IST-Baum; alle übrigen Prüfpunkte gehören an die SOLL-Kachel.
    // Personen im Mitarbeiter-Pool gehören an keine Kachel, sondern in den Pool.
    const istFindings = new Map<string, DiffFinding[]>()
    const sollFindings = new Map<string, DiffFinding[]>()
    for (const finding of diff.findings) {
      if (finding.kind === 'VERBLEIB_POOL') continue
      const target = sollById.has(finding.nodeId) ? sollFindings : istFindings
      target.set(finding.nodeId, [...(target.get(finding.nodeId) ?? []), finding])
    }

    const grades = new Set(DEFAULT_GRADES)
    const locations = new Set(Object.keys(LOCATION_LABELS))
    for (const node of [...istById.values(), ...sollById.values()]) {
      if (node.grade !== null) grades.add(node.grade)
      locations.add(node.location)
    }

    /** Befunde zur Kompetenzordnung im BR-Bereich: nur Anzeige, sie sperren weder Bearbeiten noch Exporte */
    const governance = checkGovernance(istTree, sollTree).filter((finding) => finding.brRelevant)

    return {
      diff,
      /** Zustimmungspflichtige Maßnahmen (§ 99 BetrVG) im BR-Bereich in der Nummerierung der Beschlussvorlage, für die Beschlussfassung */
      consentCases: listConsentCases(istTree, sollTree, diff),
      /** Verbleibsanfragen im BR-Bereich (auch Personen im Pool) für den Zähler gegenüber dem Orientierungswert (§ 111 BetrVG) */
      staffReduction: countStaffReduction(diff.findings, istTree),
      /** Personen im Pool und unbesetzte Stellen im SOLL zugleich: Weiterbeschäftigung prüfen */
      continuedEmployment: checkContinuedEmployment(diff.findings, sollTree),
      /** Stellen im SOLL mit freier Kapazität (vakant oder Teilvakanz): Ziele für Personen aus dem Pool */
      vacancies: [...sollById.values()].filter((node) => occupancyOf(node).remainingFte > 0),
      /** Mögliche Zielstellen beim neuen Arbeitgeber für Pool 2: Stellen des IST, die es im SOLL nicht mehr gibt */
      poolTargets: [...istById.values()]
        .filter((node) => !sollById.has(node.id))
        .map(
          (node): PoolTarget => ({
            id: node.id,
            label: `${nodeLabelWithNumber(node)}${node.grade === null ? '' : ` · G${node.grade}`} · ${node.location}`,
          }),
        ),
      governance,
      governanceByNode: groupGovernanceByNode(governance),
      /** Konflikte mit der Konzern-Regelungsabrede: gelten unabhängig von der BR-Zuständigkeit der betroffenen Stelle */
      obsConflicts: analyzeObsConflicts(sollTree),
      istById,
      sollById,
      istFindings,
      sollFindings,
      istDepartments: effectiveDepartments(istTree),
      sollDepartments: effectiveDepartments(sollTree),
      /** SOLL entspricht dem IST: nichts geplant, nichts zu übertragen. Der Pool und Besetzungsvorschläge zählen zur Planung. */
      baselineEqual: sameTree(istTree, clearAllSuggestions(sollTree)),
      planEqual: sameTree(istTree, sollTree) && poolPersons.length === 0,
      gradeOptions: [...grades].sort((a, b) => a - b),
      locationOptions: [...locations],
      describe: (finding: DiffFinding) => describeFinding(finding, istById, sollById),
    }
  }, [istTree, sollTree, poolPersons])

  /** Stellen mit Prüfpunkt bzw. Befund: Grundlage der Filtermodi und von „Nur geänderte Äste aufklappen“ */
  const filterFacts = useMemo(
    () =>
      view && {
        changedIds: changedNodeIds(view.istFindings, view.sollFindings),
        conflictIds: conflictNodeIds(view.governanceByNode, view.obsConflicts),
      },
    [view],
  )

  /**
   * Zuschnitt der Bäume: Fokus auf einen Teilbaum, darin Suche und Filter (je Baum ein Durchlauf, auch bei 1.000 Stellen).
   * Eine fokussierte Stelle, die es nicht mehr gibt (z. B. nach „Rückgängig“), gilt als aufgehoben.
   */
  const shown = useMemo(() => {
    if (!istTree || !sollTree || !view || !filterFacts) return null
    const focus = focusId !== null && (view.istById.has(focusId) || view.sollById.has(focusId)) ? focusId : null
    const cut = (tree: OrgTree, byId: ReadonlyMap<string, EmployeeNode>): OrgTree => {
      if (focus === null) return tree
      const root = byId.get(focus)
      return root ? [root] : []
    }
    const ist = cut(istTree, view.istById)
    const soll = cut(sollTree, view.sollById)
    const path = focus === null ? [] : pathTo(view.sollById.has(focus) ? view.sollById : view.istById, focus)
    return {
      focus,
      ist,
      soll,
      istFilter: filterTree(ist, filter, { ...filterFacts, departments: view.istDepartments }),
      sollFilter: filterTree(soll, filter, { ...filterFacts, departments: view.sollDepartments }),
      istTotal: flattenTree(ist).length,
      sollTotal: flattenTree(soll).length,
      focusLabel: path.length > 0 ? positionTitle(path[path.length - 1]) : '',
      focusPath: path.map(
        (node): FocusCrumb => ({
          id: node.id,
          label: node.department.trim() || node.title.trim() || node.id,
          title: positionTitle(node),
        }),
      ),
    }
  }, [istTree, sollTree, view, filterFacts, focusId, filter])

  /** Der gesamte Datenstand für Zerlegen, Zusammenführen und XML; eine geöffnete Teil-XML behält ihren Umfang. */
  const boardDecisions = board?.decisions
  const masterState = useMemo<XmlBoardState | null>(
    () =>
      istTree && sollTree && poolPersons && capabilities
        ? {
            meta,
            ist: istTree,
            soll: sollTree,
            sollPool: poolPersons,
            tom: capabilities,
            ...(boardDecisions ? { decisions: boardDecisions } : {}),
            ...(partialScope ? { scope: partialScope } : {}),
          }
        : null,
    [istTree, sollTree, poolPersons, capabilities, boardDecisions, meta, partialScope],
  )

  /** Bilanz, Hinweis zu Betriebsänderung und Sozialplan, Köpfe sowie veraltete Funktionsblöcke des TOM */
  const tomView = useMemo(() => {
    if (!istTree || !capabilities) return null
    const heads = capabilityHeads(istTree, capabilities)
    const summary = summarizeTom(capabilities, heads)
    const unbalanced = new Set(summary.unbalancedIds)
    return {
      summary,
      heads,
      alert: tomAlert(summary),
      unbalancedNames: capabilities.filter(({ id }) => unbalanced.has(id)).map(({ id, name }) => name.trim() || id),
      staleIds: new Set(staleCapabilityIds(istTree, capabilities)),
    }
  }, [istTree, capabilities])

  const confirmDiscard = () => !dirty || window.confirm('Nicht exportierte Änderungen gehen verloren. Fortfahren?')

  /** Öffnet eine Organisation; gibt an, ob sie so groß ist, dass die Bäume zunächst nur zum Teil aufgeklappt sind. */
  const openBoard = (
    ist: OrgTree,
    soll: OrgTree,
    nextMeta: MeetingMeta,
    sollPool: readonly PoolPerson[] = [],
    tom: readonly TomCapability[] = [],
    scope: XmlScope | null = null,
    decisions?: DecisionMap,
  ): boolean => {
    const next = createBoard(ist, soll, sollPool, tom, decisions)
    const istClosed = initialCollapsed(ist)
    const sollClosed = initialCollapsed(soll)
    setBoard(next)
    setMeta(nextMeta)
    setSaved({ board: next, meta: nextMeta })
    setApplied(null)
    setTab('org')
    setEditor(null)
    setFillRequest(null)
    setReleaseRequest(null)
    setAssignRequest(null)
    setDraggedPoolPerson(null)
    setDraggedSollNode(null)
    setFilter(NO_TREE_FILTER)
    setSession((count) => count + 1)
    setFocusId(null)
    setExportScope('full')
    setIstCollapsed(istClosed.size > 0 ? istClosed : NO_COLLAPSED)
    setSollCollapsed(sollClosed.size > 0 ? sollClosed : NO_COLLAPSED)
    setPartialScope(scope)
    setMergeFiles(null)
    setSplitOpen(false)
    setCarveOutOpen(false)
    setInputOpen(false)
    return istClosed.size > 0 || sollClosed.size > 0
  }

  const loadIst = () => {
    const result = parseQuickInput(inputText)
    setInputIssues(result.issues)
    if (result.issues.length > 0 || !confirmDiscard()) return
    const large = openBoard(result.tree, result.tree, meta)
    const loaded =
      `IST-Zustand mit ${flattenTree(result.tree).length} Stellen geladen. Der SOLL-Baum startet als Kopie.` +
      (large ? LARGE_TREE_NOTICE : '')
    setNotice(
      result.warnings.length === 0
        ? { kind: 'success', text: loaded }
        : { kind: 'warning', text: `${loaded} Bitte prüfen: ${summarizeWarnings(result.warnings)}` },
    )
  }

  const startEmpty = () => {
    if (!confirmDiscard()) return
    openBoard([], [], meta)
    setInputIssues([])
    setNotice({
      kind: 'success',
      text: 'Leere Organisation angelegt. Im IST mit „Neue Stelle“ beginnen; das SOLL folgt dem IST, bis dort geplant wird.',
    })
  }

  /**
   * HR-Rücklauf: Die von Human Resources bearbeitete Datei „CSV: Alle Daten für HR“ wird der neue SOLL-Stand (und
   * Mitarbeiter-Pool); das IST bleibt unverändert. Ein einziger Schritt für „Rückgängig“. Ohne Spalte „Zustand“ gilt die
   * ganze Eingabe als neues SOLL.
   */
  const loadSollReturn = () => {
    if (!board || !view) return
    const result = parseSollReturnInput(inputText, { existingPool: board.sollPool })
    setInputIssues(result.issues)
    if (result.issues.length > 0) return

    const next = replaceSoll(board, result.soll, result.pool)
    if (next === board) {
      setNotice({ kind: 'success', text: 'Der Rücklauf entspricht dem aktuellen SOLL-Stand: Es gab nichts zu ändern.' })
      return
    }
    const question =
      `Der aktuelle SOLL-Stand${board.sollPool.length > 0 ? ' samt Mitarbeiter-Pool' : ''} wird durch den Rücklauf ersetzt. ` +
      'Das IST bleibt unverändert; „Rückgängig“ stellt den bisherigen Stand wieder her. Fortfahren?'
    if (!view.planEqual && !window.confirm(question)) return

    setBoard(next)
    const positions = flattenTree(result.soll)
    const { counts } = result
    const istIds = new Set(flattenTree(board.ist).map((node) => node.id))
    const placed = (result.pool?.length ?? board.sollPool.length) - next.sollPool.length
    const extra: string[] = []
    if (istIds.size > 0 && !positions.some((node) => istIds.has(node.id))) {
      extra.push(
        'Keine Stellen-ID des Rücklaufs gibt es im IST: Stammt die Datei aus einem anderen Datenstand? Das SOLL besteht nur aus neuen Stellen.',
      )
    }
    if (placed > 0) {
      extra.push(
        `${placed === 1 ? '1 Person' : `${placed} Personen`} aus dem Pool ${placed === 1 ? 'hat' : 'haben'} im neuen SOLL eine Stelle und ` +
          `${placed === 1 ? 'liegt' : 'liegen'} nicht mehr im Pool.`,
      )
    }
    const hints = [...extra, ...(result.warnings.length > 0 ? [summarizeWarnings(result.warnings)] : [])]
    const loaded =
      `HR-Rücklauf geladen: ${positions.length} ${positions.length === 1 ? 'Stelle' : 'Stellen'} im neuen SOLL ` +
      `(${positions.filter(isVacant).length} vakant)` +
      (counts ? `, Pool 1: ${counts.pool1}, Pool 2: ${counts.pool2}; ${counts.ist + counts.removed} Zeilen IST/Entfallen übersprungen` : '') +
      '. Das IST bleibt unverändert; „Rückgängig“ stellt den bisherigen Stand wieder her.'
    setNotice(hints.length === 0 ? { kind: 'success', text: loaded } : { kind: 'warning', text: `${loaded} Bitte prüfen: ${hints.join(' ')}` })
    setInputOpen(false)
  }

  /** Das Beispiel „PWM“ landet als Text im Eingabefeld, die Musterfälle öffnen sofort eine vollständige Sitzung. */
  const loadSample = (id: SampleId) => {
    if (id === 'pwm') {
      setInputText(SAMPLE_QUICK_INPUT)
      setInputIssues([])
      return
    }
    if (!confirmDiscard()) return
    const { ist, meta: sampleMeta, tom } = id === 'partTimeBank' ? SAMPLE_PART_TIME_BANK : SAMPLE_HYBRID_BANK
    openBoard(ist, ist, sampleMeta, [], tom)
    setTab('tom')
    setInputIssues([])
    const heads = flattenTree(ist).reduce((sum, node) => sum + getNodeOccupants(node).length, 0)
    setNotice({
      kind: 'success',
      text:
        `Musterfall geladen: ${flattenTree(ist).length} Stellen mit ${heads} ${heads === 1 ? 'Person' : 'Personen'}, ${tom.length} Funktionsblöcke. ` +
        'Das SOLL startet als Kopie des IST; mit „In SOLL-Organisation & Pool überführen“ entsteht es aus dem vorbereiteten TOM.',
    })
  }

  /** Öffnet eine gesicherte Sitzung, als Markdown (.md) oder als XML-Datei (.xml). */
  const openSession = (parse: (text: string) => XmlBoardState) => async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !confirmDiscard()) return
    try {
      const imported = parse(await file.text())
      const scope = imported.scope?.type === 'partial' ? imported.scope : null
      // Ein Übergangs-Export für den neuen Arbeitgeber (carveout) ist ein eigenes Projekt: leeres IST, übertragene Stellen im SOLL.
      const carveOut = imported.scope?.type === 'carveout'
      const large = openBoard(imported.ist, imported.soll, imported.meta, imported.sollPool, imported.tom, scope, imported.decisions)
      setInputIssues([])
      if (carveOut) {
        const positions = flattenTree(imported.soll)
        const proposals = positions.reduce((sum, node) => sum + (node.suggestedOccupants?.length ?? 0), 0)
        const blocks = imported.tom.length
        setNotice({
          kind: 'success',
          text:
            `„${file.name}“ geladen: Übergangs-Export für den neuen Arbeitgeber als neues Projekt. Es gibt noch kein IST; im SOLL ` +
            `${positions.length === 1 ? 'steht 1 übertragene Stelle' : `stehen ${positions.length} übertragene Stellen`} ` +
            `(${positions.filter(isVacant).length} vakant${proposals > 0 ? `, ${proposals} ${proposals === 1 ? 'Besetzungsvorschlag' : 'Besetzungsvorschläge'} nach § 613a` : ''}), ` +
            `${imported.sollPool.length} in Pool 2, ${blocks} ${blocks === 1 ? 'Funktionsblock' : 'Funktionsblöcke'} im TOM.` +
            `${proposals > 0 ? ' „Vorschlag übernehmen“ besetzt eine Stelle mit der vorgeschlagenen Person.' : ''}` +
            `${imported.meta.transitionMandate ? ' Übergangsmandat (§ 21a BetrVG) ist vermerkt.' : ''}` +
            `${large ? LARGE_TREE_NOTICE : ''}`,
        })
        return
      }
      setNotice(
        scope
          ? {
              kind: 'warning',
              text:
                `„${file.name}“ geladen. Es ist ein Teilstand${scope.rootId ? ` (Wurzel ${scope.rootId})` : ''}: Prüfpunkte und ` +
                'Schwellenwerte gelten nur für diesen Ausschnitt. „Teil-XML zusammenführen“ führt ihn in den Gesamtstand zurück.' +
                (large ? LARGE_TREE_NOTICE : ''),
            }
          : { kind: 'success', text: `„${file.name}“ geladen.${large ? LARGE_TREE_NOTICE : ''}` },
      )
    } catch (error) {
      setNotice({
        kind: 'error',
        text: error instanceof Error ? error.message : 'Die Datei konnte nicht gelesen werden.',
      })
    }
  }

  /**
   * Rückmeldung nach einer Änderung des SOLL: die Meldung zur Aktion und, wenn die Strukturrolle einer Stelle dadurch
   * nicht zur neuen Führungsebene passt, der Hinweis darauf. Die Rolle bleibt dabei unverändert, der Befund sichtbar;
   * gesperrt wird nichts.
   */
  const announce = (before: Board, after: Board, message?: string) => {
    if (introducesLevelMisfit(before.ist, before.soll, after.soll)) {
      setNotice({ kind: 'warning', text: message ? `${message} ${LEVEL_MISFIT_NOTICE}` : LEVEL_MISFIT_NOTICE })
    } else if (message) {
      setNotice({ kind: 'success', text: message })
    }
  }

  const changeSoll = (update: (soll: OrgTree) => OrgTree, message?: string) => {
    if (!board) return
    const next = editSoll(board, update)
    if (next === board) return
    setBoard(next)
    announce(board, next, message)
  }

  /** Ändert das IST und führt das SOLL nach; lässt sich das nicht widerspruchsfrei verbinden, bleibt das SOLL stehen. */
  const changeIst = (update: (ist: OrgTree) => OrgTree) => {
    if (!board) return
    const result = editIst(board, update)
    setBoard(result.board)
    if (result.sync === 'conflict') {
      setNotice({
        kind: 'error',
        text: `Das IST wurde geändert, im SOLL aber nicht nachgeführt: ${result.issues[0].message} Bitte das SOLL prüfen.`,
      })
    }
  }

  const changeTree = (side: Side, update: (tree: OrgTree) => OrgTree) =>
    side === 'ist' ? changeIst(update) : changeSoll(update)

  const undo = () => setBoard((current) => (current ? undoBoard(current) : current))
  const redo = () => setBoard((current) => (current ? redoBoard(current) : current))

  /**
   * Tastenkürzel: Strg+Z (Rückgängig), Strg+Y bzw. Strg+Umschalt+Z (Wiederholen) und Strg+F (Suchfeld über den Bäumen). In
   * Eingabefeldern und bei geöffnetem Dialog bleiben sie dem Browser, denn dort gilt Rückgängig für den Text.
   */
  const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
    const action = shortcutAction(event)
    if (action === null || !board || event.defaultPrevented) return
    if (isTextEntryTarget(event.target) || document.querySelector('dialog[open]')) return
    if (action === 'search') {
      // Das Suchfeld gibt es nur im Reiter „Organigramm“; sonst bleibt Strg+F die Suche des Browsers.
      const search = document.getElementById(TREE_SEARCH_ID)
      if (!(search instanceof HTMLInputElement)) return
      event.preventDefault()
      search.focus()
      search.select()
      return
    }
    event.preventDefault()
    if (action === 'undo') undo()
    else redo()
  })

  useEffect(() => {
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  const transferIstToSoll = () => {
    if (!board || (sameTree(board.ist, board.soll) && board.sollPool.length === 0)) return
    const pool = board.sollPool.length > 0 ? ' einschließlich des Mitarbeiter-Pools' : ''
    const decided = hasDecisions(board.decisions) ? ' Die festgehaltenen Beschlüsse zu den § 99-Maßnahmen entfallen damit ebenfalls.' : ''
    const question =
      `Die geplanten Änderungen im SOLL${pool} werden verworfen: Das SOLL entspricht danach wieder dem IST.${decided} ` +
      '„Rückgängig“ stellt sie wieder her. Fortfahren?'
    if (!window.confirm(question)) return
    setBoard(copyIstToSoll(board))
    setNotice({ kind: 'success', text: 'Das SOLL entspricht jetzt dem IST-Stand.' })
  }

  const adoptSollAsBaseline = () => {
    if (!board || sameTree(board.ist, clearAllSuggestions(board.soll))) return
    const unsaved = dirty ? 'Der aktuelle Stand ist noch nicht als Markdown (.md) oder XML gesichert. ' : ''
    const pool =
      board.sollPool.length > 0
        ? ' Der Mitarbeiter-Pool bleibt bestehen: Wer ohne Planstelle ist, bleibt ein ungeklärter Fall.'
        : ''
    const tomHint =
      board.tom.length > 0 ? ' Das TOM bezieht sich weiter auf den bisherigen IST-Stand und lässt sich neu ableiten.' : ''
    const decided = hasDecisions(board.decisions) ? ' Die festgehaltenen Beschlüsse zu den bisherigen § 99-Maßnahmen entfallen.' : ''
    const question =
      `${unsaved}Der SOLL-Stand wird zur neuen Ausgangslage: Der bisherige IST-Stand wird ersetzt, und die Befunde ` +
      `beginnen von vorn.${pool}${tomHint}${decided} „Rückgängig“ stellt den vorherigen Stand wieder her. Fortfahren?`
    if (!window.confirm(question)) return
    setBoard(adoptSollAsIst(board))
    setNotice({
      kind: 'success',
      text: 'Der SOLL-Stand ist jetzt das IST. Weitere Änderungen im SOLL werden gegen diesen Stand verglichen.',
    })
  }

  /** Ändert das TOM; Eingaben im selben Feld bilden mit `coalesceKey` einen einzigen Schritt für „Rückgängig“. */
  const changeTom = (
    update: (capabilities: readonly TomCapability[]) => readonly TomCapability[],
    coalesceKey?: string,
  ) => setBoard((current) => (current ? editTom(current, update, coalesceKey) : current))

  /** Hält den Beschluss des Betriebsrats zu einer § 99-Maßnahme fest (`undefined` = wieder offen); wirkt wie jede Änderung mit „Rückgängig“. */
  const decide = (key: string, decision: BrDecision | undefined, coalesceKey?: string) =>
    setBoard((current) =>
      current
        ? editDecisions(current, (decided) => withDecision(decided, key, decision), coalesceKey)
        : current,
    )

  const deriveTom = () => {
    if (!board) return
    const derived = reverseEngineerTom(board.ist)
    if (derived.length === 0) {
      setNotice({
        kind: 'warning',
        text: 'Das IST enthält keine internen Stellen: Es lässt sich kein Funktionsblock ableiten.',
      })
      return
    }
    const question =
      'Das vorhandene TOM wird durch die Ableitung aus dem IST-Organigramm ersetzt: Die bisherige Planung (Verbleib, ' +
      'Übergang, Abbau, Begründungen) geht verloren. „Rückgängig“ stellt sie wieder her. Fortfahren?'
    if (board.tom.length > 0 && !window.confirm(question)) return
    changeTom(() => derived)
    setNotice({
      kind: 'success',
      text:
        `${derived.length} Funktionsblöcke mit ${formatFte(summarizeTom(derived).istFte)} FTE aus dem IST abgeleitet. ` +
        'Zunächst bleibt alles in der Bank SE; die Planung tragen Sie im SOLL-TOM ein.',
    })
  }

  const addCapability = () => changeTom((capabilities) => [...capabilities, newCapability(capabilities)])

  const editCapability = (id: string, edit: TomCapabilityEdit, field: keyof TomCapabilityEdit) =>
    changeTom((capabilities) => updateCapability(capabilities, id, edit), `${id}:${field}`)

  const removeCapability = (id: string) =>
    changeTom((capabilities) => capabilities.filter((capability) => capability.id !== id))

  /** Ersetzt SOLL-Organisation und Mitarbeiter-Pool durch den aus dem TOM abgeleiteten Stand. */
  const applyTomPlan = (mode: TomApplyMode, keepLeaders: boolean) => {
    if (!board || !view) return
    if (!view.planEqual) {
      const subject = board.sollPool.length > 0 ? 'Die SOLL-Organisation und der Mitarbeiter-Pool werden' : 'Die SOLL-Organisation wird'
      const question =
        `${subject} durch den aus dem TOM abgeleiteten Stand ersetzt: Geplante Änderungen im SOLL gehen dabei ` +
        'verloren. „Rückgängig“ stellt den bisherigen Stand wieder her. Fortfahren?'
      if (!window.confirm(question)) return
    }
    try {
      const { board: next, result } = applyTom(board, { mode, keepLeaders })
      const positions = flattenTree(result.soll)
      setBoard(next)
      setApplied({
        board: next,
        notice: {
          mode,
          positions: positions.length,
          vacancies: positions.filter(isVacant).length,
          poolPersons: result.sollPool.length,
          transferPersons: result.sollPool.filter((person) => person.transfer).length,
          notes: result.notes,
        },
      })
      announce(board, next)
    } catch (error) {
      console.error(error)
      setNotice({
        kind: 'error',
        text: error instanceof Error ? error.message : 'Das SOLL konnte nicht aus dem TOM abgeleitet werden.',
      })
    }
  }

  /**
   * Daten der Exporte: der Gesamtstand oder – wenn unter einem Fokus „Fokus-Ausschnitt“ gewählt ist – nur der Teilbaum.
   * Im Ausschnitt rechnen die Prüfpunkte nur über den Teilbaum, und der Titel trägt den Zusatz „Ausschnitt“.
   */
  const exportData = () => {
    if (!board || !view || !masterState) return null
    const focus = exportScope === 'focus' ? (shown?.focus ?? null) : null
    if (focus === null) {
      return { ist: board.ist, soll: board.soll, diff: view.diff, meta, tom: board.tom, decisions: board.decisions, excerpt: false }
    }
    const { state } = extractPartialState(masterState, focus)
    const root = flattenTree(state.soll)[0] ?? flattenTree(state.ist)[0]
    const name = state.scope?.department || root?.title.trim() || focus
    const diff = analyzeDiff(state.ist, state.soll, state.sollPool)
    return {
      ist: state.ist,
      soll: state.soll,
      diff,
      meta: { ...meta, title: `${meta.title.trim() || 'Reorganisation'} – Ausschnitt ${name}` },
      tom: state.tom,
      // Der Ausschnitt trägt nur die Beschlüsse zu seinen eigenen Maßnahmen, nicht die zu Personen anderer Bereiche.
      decisions: decisionsFor(
        board.decisions,
        listConsentCases(state.ist, state.soll, diff).map((item) => item.key),
      ),
      excerpt: true,
    }
  }

  /** Beschlussvorlage zum aktuellen Stand bzw. Ausschnitt; null, solange keine Organisation geladen ist. */
  const currentDocument = () => {
    const data = exportData()
    if (!data) return null
    return {
      markdown: exportToMeetingMarkdown(data.ist, data.soll, data.diff, {
        meta: data.meta,
        tom: data.tom,
        decisions: data.decisions,
      }),
      meta: data.meta,
      excerpt: data.excerpt,
    }
  }

  const exportMarkdown = () => {
    const doc = currentDocument()
    if (doc === null) return
    const fileName = meetingFileName(doc.meta)
    downloadBlob(fileName, new Blob([doc.markdown], { type: 'text/markdown;charset=utf-8' }))
    if (doc.excerpt) {
      setNotice({
        kind: 'success',
        text: `Sitzungsvorlage „${fileName}“ für den Ausschnitt erzeugt (Download-Ordner des Browsers). Das gilt nicht als Sicherung des Gesamtstands.`,
      })
      return
    }
    setSaved({ board, meta })
    setNotice({ kind: 'success', text: `Sitzungsvorlage „${fileName}“ erzeugt (Download-Ordner des Browsers).` })
  }

  /** Sichert den Fokus-Teilbaum mit Funktionsblöcken und Pool-Personen als Teil-XML; der Gesamtstand gilt dadurch nicht als gesichert. */
  const exportFocusXml = () => {
    const focus = shown?.focus
    if (!masterState || !focus) return
    try {
      const file = extractPartialXml(masterState, focus)
      downloadBlob(file.fileName, new Blob([file.xml], { type: 'application/xml;charset=utf-8' }))
      setNotice({
        kind: file.notes.length > 0 ? 'warning' : 'success',
        text:
          `Teil-XML „${file.fileName}“ gesichert (Download-Ordner des Browsers): ${flattenTree(file.state.soll).length} Stellen im SOLL, ` +
          `${file.state.tom.length} Funktionsblöcke, ${file.state.sollPool.length} Personen im Pool. Das gilt nicht als Sicherung des ` +
          `Gesamtstands; „Teil-XML zusammenführen“ führt sie in den Gesamtstand zurück.${file.notes.length > 0 ? ` ${file.notes.join(' ')}` : ''}`,
      })
    } catch (error) {
      console.error(error)
      setNotice({
        kind: 'error',
        text: error instanceof Error ? error.message : 'Die Teil-XML konnte nicht erzeugt werden.',
      })
    }
  }

  /** Sichert den gesamten Datenstand (IST, SOLL, Pool und TOM) lokal als XML-Datei; unter einem Fokus auf Wunsch nur den Ausschnitt. */
  const exportXml = () => {
    if (!board || !masterState) return
    if (exportScope === 'focus' && shown?.focus) {
      exportFocusXml()
      return
    }
    try {
      const fileName = partialScope ? partialFileName(masterState) : xmlFileName(meta)
      const xml = exportToXml(masterState)
      downloadBlob(fileName, new Blob([xml], { type: 'application/xml;charset=utf-8' }))
      setSaved({ board, meta })
      setNotice({
        kind: 'success',
        text: `XML-Datei „${fileName}“ gesichert (Download-Ordner des Browsers). „XML öffnen“ lädt sie wieder.`,
      })
    } catch (error) {
      console.error(error)
      setNotice({
        kind: 'error',
        text: 'Die XML-Datei konnte nicht erzeugt werden. Bitte den Stand als Markdown (.md) sichern.',
      })
    }
  }

  /**
   * Alle Daten als CSV für Human Resources / Excel (Stellen, Besetzungen, beide Pools, Befunde). Unter einem Fokus mit
   * „Fokus-Ausschnitt“ enthält die Datei nur den Teilbaum, sonst den Gesamtstand; die Prüfpunkte gelten für genau diesen Stand.
   */
  const exportCsvData = () => {
    const data = exportData()
    if (!data) return
    try {
      // HR erhält die Befunde zur Kompetenzordnung für alle Standorte; die außerhalb der BR-Zuständigkeit sind in der Datei
      // gekennzeichnet (wie die Befunde zum Gesetz), die Oberfläche zeigt nur die im Zuständigkeitsbereich.
      const governance = checkGovernance(data.ist, data.soll)
      const csv = exportOrgToCsv({ ist: data.ist, soll: data.soll, sollPool: data.diff.pool }, data.diff, governance)
      const fileName = csvFileName('daten', data.meta)
      downloadBlob(fileName, new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      // Kopfzeile und abschließender Zeilenumbruch gehören nicht zu den Datenzeilen.
      const rows = csv.split('\r\n').length - 2
      setNotice({
        kind: 'success',
        text:
          `CSV-Datei „${fileName}“ erzeugt (Download-Ordner des Browsers): ${rows} ${rows === 1 ? 'Zeile' : 'Zeilen'}${data.excerpt ? ' für den Ausschnitt' : ''}. ` +
          'Per Doppelklick im deutschen Excel öffnen. Die Datei enthält personenbezogene Daten (Namen, Personalnummern): bitte vertraulich behandeln.',
      })
    } catch (error) {
      console.error(error)
      setNotice({ kind: 'error', text: 'Die CSV-Datei konnte nicht erzeugt werden.' })
    }
  }

  /** TOM-Bilanz als CSV: je Funktionsblock IST, Verbleib, Übergang, Abbau und Aufbau, dazu eine Summenzeile. */
  const exportCsvTom = () => {
    const data = exportData()
    if (!data) return
    if (data.tom.length === 0) {
      setNotice({ kind: 'warning', text: 'Das TOM hat noch keine Funktionsblöcke: Es gibt keine Bilanz zu exportieren.' })
      return
    }
    try {
      const heads = capabilityHeads(data.ist, data.tom)
      const csv = exportTomToCsv(data.tom, summarizeTom(data.tom, heads), heads)
      const fileName = csvFileName('tom', data.meta)
      downloadBlob(fileName, new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      setNotice({
        kind: 'success',
        text: `TOM-Bilanz „${fileName}“ als CSV erzeugt (Download-Ordner des Browsers): ${data.tom.length} ${data.tom.length === 1 ? 'Funktionsblock' : 'Funktionsblöcke'} und Summenzeile.`,
      })
    } catch (error) {
      console.error(error)
      setNotice({ kind: 'error', text: 'Die TOM-Bilanz konnte nicht als CSV erzeugt werden.' })
    }
  }

  /**
   * Übergangs-Export für den neuen Arbeitgeber (§ 613a BGB, § 21a BetrVG): speichert die übertragenen Stellen samt
   * Besetzungsvorschlägen, Pool 2 und Ziel-TOM als eigenen Datenstand mit leerem IST. Der aktuelle Stand bleibt unverändert.
   */
  const confirmCarveOut = (options: CarveOutOptions) => {
    setCarveOutOpen(false)
    if (!masterState) return
    try {
      const file = extractCarveOutXml(masterState, options)
      downloadBlob(file.fileName, new Blob([file.xml], { type: 'application/xml;charset=utf-8' }))
      const { summary } = file
      setNotice({
        kind: file.notes.length > 0 ? 'warning' : 'success',
        text:
          `Übergangs-XML „${file.fileName}“ gesichert (Download-Ordner des Browsers): ` +
          `${summary.positions} ${summary.positions === 1 ? 'Stelle' : 'Stellen'}, ${summary.placedPersons} ` +
          `${options.occupancyMode === 'assigned' ? 'direkt besetzt' : 'als Besetzungsvorschlag'}, ${summary.poolPersons} in Pool 2, ` +
          `${summary.capabilities} ${summary.capabilities === 1 ? 'Funktionsblock' : 'Funktionsblöcke'} im Ziel-TOM. ` +
          `Der aktuelle Stand bleibt unverändert; beim neuen Arbeitgeber öffnet die Datei als neues Projekt mit leerem IST.` +
          `${file.notes.length > 0 ? ` ${file.notes.join(' ')}` : ''}`,
      })
    } catch (error) {
      console.error(error)
      setNotice({
        kind: 'error',
        text: error instanceof Error ? error.message : 'Die Übergangs-XML konnte nicht erzeugt werden.',
      })
    }
  }

  const exportWord = async () => {
    const data = exportData()
    if (!data || wordBusy) return
    setWordBusy(true)
    try {
      // Die Word-Bibliothek ist groß und wird erst beim ersten Export nachgeladen.
      const { downloadWordDocument } = await import('./utils/wordExport.ts')
      const fileName = await downloadWordDocument(data.ist, data.soll, data.diff, data.meta, data.tom, data.decisions)
      setNotice({ kind: 'success', text: `Word-Datei „${fileName}“ erzeugt (Download-Ordner des Browsers).` })
    } catch (error) {
      console.error(error)
      setNotice({
        kind: 'error',
        text: 'Die Word-Datei konnte nicht erzeugt werden. Bitte den Stand als Markdown (.md) sichern und die Seite neu laden.',
      })
    } finally {
      setWordBusy(false)
    }
  }

  /** Öffnet den Dialog „PowerPoint-Export“; der gewählte Menüeintrag bestimmt den vorgewählten Umfang. */
  const openPowerPointDialog = (scope: PowerPointScope) => {
    const data = exportData()
    if (!data || pptxBusy) return
    // Unter einem Fokus rechnet `exportData` den Teilbaum aus: Bei offenem Dialog ändert sich der Titel nicht mehr, einmal genügt.
    setPptxDialog({ scope, meta: data.meta })
  }

  /** Organigramm als PowerPoint-Datei je gewählter Sprache; unter einem Fokus mit „Fokus-Ausschnitt“ nur der Teilbaum (siehe `exportData`). */
  const confirmPowerPoint = async (scope: PowerPointScope, locales: Locale[]) => {
    setPptxDialog(null)
    const data = exportData()
    if (!data || pptxBusy || locales.length === 0) return
    setPptxBusy(true)
    const text = t.pptxExport
    try {
      // Die PowerPoint-Bibliothek ist groß und wird erst beim ersten Export nachgeladen.
      const { downloadOrgPowerPoints } = await import('./utils/pptxExport.ts')
      const fileNames = await downloadOrgPowerPoints({
        ist: data.ist,
        soll: data.soll,
        diff: data.diff,
        meta: data.meta,
        tom: data.tom,
        scope,
        versionLabel: buildCopyText(APP_BUILD_INFO),
        design: pptxDesign.profile,
        locales,
      })
      setNotice({ kind: 'success', text: text.success(fileNames, pptxDesign.profile !== null) })
    } catch (error) {
      console.error(error)
      const done = error instanceof DownloadFailure ? error.done.length : 0
      setNotice({ kind: 'error', text: done > 0 ? text.errorPartial(done, locales.length) : text.error })
    } finally {
      setPptxBusy(false)
    }
  }

  /** Übernimmt das Design einer Vorlage für die PowerPoint-Exporte; auf Wunsch wird nur das bereinigte Profil im Browser gemerkt. */
  const applyPptxDesign = (profile: PptxDesignProfile, remember: boolean) => {
    let stored = false
    if (remember) stored = storeDesign(profile)
    else clearStoredDesign()
    setPptxDesign({ profile, remembered: stored })
    setDesignOpen(false)
    setNotice({
      kind: remember && !stored ? 'warning' : 'success',
      text:
        'PowerPoint-Design übernommen: Die nächsten PowerPoint-Exporte verwenden Schrift, Farben und den sicheren Bereich der Vorlage.' +
        (remember ? (stored ? ' Das bereinigte Profil ist in diesem Browser gemerkt.' : ' Der Browser erlaubt kein Merken; das Design gilt bis zum Neuladen der Seite.') : ''),
    })
  }

  const resetPptxDesign = () => {
    clearStoredDesign()
    setPptxDesign({ profile: null, remembered: false })
    setDesignOpen(false)
    setNotice({ kind: 'success', text: 'PowerPoint-Design zurückgesetzt: Die Exporte verwenden wieder den Standardentwurf.' })
  }

  const exportOutlookDraft = () => {
    const doc = currentDocument()
    if (doc === null) return
    const fileName = downloadOutlookDraft(doc.meta, doc.markdown)
    setNotice({
      kind: 'success',
      text: `Outlook-Entwurf „${fileName}“ erzeugt (Download-Ordner des Browsers). Per Doppelklick in Outlook öffnen, Empfänger ergänzen und senden.`,
    })
  }

  const copyMail = async () => {
    const doc = currentDocument()
    if (doc === null) return
    try {
      await copyFormattedEmailToClipboard(doc.meta, doc.markdown)
      setNotice({ kind: 'success', text: 'In Zwischenablage kopiert! In Outlook mit Strg+V in die Nachricht einfügen.' })
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Kopieren war nicht möglich.' })
    }
  }

  const expandAll = () => {
    setIstCollapsed(NO_COLLAPSED)
    setSollCollapsed(NO_COLLAPSED)
  }

  const collapseAll = () => {
    if (!shown) return
    setIstCollapsed(branchIds(shown.ist))
    setSollCollapsed(branchIds(shown.soll))
  }

  /** Klappt nur die Äste auf, unter denen sich etwas geändert hat; alles andere wird zugeklappt. */
  const expandChanged = () => {
    if (!shown || !filterFacts) return
    setIstCollapsed(collapsedExceptChanges(shown.ist, filterFacts.changedIds))
    setSollCollapsed(collapsedExceptChanges(shown.soll, filterFacts.changedIds))
  }

  /** Fokussiert den Teilbaum der Stelle bzw. hebt den Fokus auf (`null`); ohne Fokus gibt es auch keinen Ausschnitt-Export mehr. */
  const changeFocus = (nodeId: string | null) => {
    setFocusId(nodeId)
    if (nodeId === null) setExportScope('full')
  }

  /** Liest die gewählten Teil-XML-Dateien und öffnet den Dialog; unlesbare Dateien erscheinen dort mit ihrer Fehlermeldung. */
  const openMergeFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = [...(event.target.files ?? [])]
    event.target.value = ''
    if (selected.length === 0) return
    const files = await Promise.all(
      selected.map(async (file): Promise<MergeFile> => {
        try {
          return { name: file.name, state: importFromXml(await file.text()) }
        } catch (error) {
          return { name: file.name, error: error instanceof Error ? error.message : 'Die Datei konnte nicht gelesen werden.' }
        }
      }),
    )
    setMergeFiles(files)
  }

  /** Übernimmt den geprüften Plan in einem einzigen Schritt, den „Rückgängig“ vollständig zurücknimmt. */
  const confirmMerge = (plan: XmlMergePlan) => {
    setMergeFiles(null)
    if (!board || !masterState) return
    try {
      const next = applyMerge(board, applyXmlMerge(masterState, plan))
      if (next === board) {
        setNotice({ kind: 'success', text: 'Das Zusammenführen hat nichts geändert: Der Stand entspricht schon den Teilständen.' })
        return
      }
      setBoard(next)
      const count = plan.items.filter((item) => item.action !== 'skipped').length
      const warnings = plan.conflicts.filter((conflict) => conflict.severity === 'warning').length
      setNotice({
        kind: warnings > 0 ? 'warning' : 'success',
        text:
          `${count} ${count === 1 ? 'Teilstand' : 'Teilstände'} zusammengeführt.` +
          `${warnings > 0 ? ` ${warnings} ${warnings === 1 ? 'Warnung' : 'Warnungen'} bitte prüfen.` : ''} ` +
          '„Rückgängig“ nimmt das Zusammenführen in einem Schritt zurück.',
      })
    } catch (error) {
      console.error(error)
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Das Zusammenführen war nicht möglich.' })
    }
  }

  /** Speichert je gewähltem Bereich bzw. je gewählter Abteilung eine Teil-XML; der Gesamtstand bleibt unverändert. */
  const confirmSplit = async (rootIds: string[]) => {
    setSplitOpen(false)
    if (!masterState) return
    try {
      const files = extractPartialXmls(masterState, rootIds)
      for (const [index, file] of files.entries()) {
        if (index > 0) await pause(DOWNLOAD_GAP)
        downloadBlob(file.fileName, new Blob([file.xml], { type: 'application/xml;charset=utf-8' }))
      }
      const notes = [...new Set(files.flatMap((file) => file.notes))]
      setNotice({
        kind: notes.length > 0 ? 'warning' : 'success',
        text:
          `${files.length} ${files.length === 1 ? 'Teil-XML-Datei' : 'Teil-XML-Dateien'} gesichert (Download-Ordner des Browsers). ` +
          'Der Gesamtstand bleibt unverändert; „Teil-XML zusammenführen“ führt die bearbeiteten Teile wieder ein.' +
          `${notes.length > 0 ? ` ${notes.join(' ')}` : ''}`,
      })
    } catch (error) {
      console.error(error)
      setNotice({
        kind: 'error',
        text: error instanceof Error ? error.message : 'Die Teil-XML-Dateien konnten nicht erzeugt werden.',
      })
    }
  }

  const renderEditor = () => {
    if (!board || !view || !editor) return null
    const { side } = editor
    const tree = side === 'ist' ? board.ist : board.soll
    const byId = side === 'ist' ? view.istById : view.sollById
    const departments = side === 'ist' ? view.istDepartments : view.sollDepartments
    const node = editor.mode === 'edit' ? byId.get(editor.nodeId) : undefined
    if (editor.mode === 'edit' && !node) return null

    const newId = nextNodeId(board.ist, board.soll)
    const manager = editor.mode === 'create' && editor.managerId !== null ? byId.get(editor.managerId) : undefined
    const initialManagerId = node ? node.managerId : (manager?.id ?? null)
    const initial: NodeAttributes = node
      ? {
          name: node.name,
          personnelNumber: node.personnelNumber,
          title: node.title,
          structureRole: node.structureRole,
          fte: node.fte,
          positionCapacity: node.positionCapacity,
          occupants: node.occupants,
          suggestedOccupants: node.suggestedOccupants,
          grade: node.grade,
          location: node.location,
          department: node.department,
          isInternal: node.isInternal,
        }
      : {
          name: '',
          personnelNumber: undefined,
          title: '',
          structureRole: undefined,
          fte: undefined,
          positionCapacity: undefined,
          occupants: undefined,
          suggestedOccupants: undefined,
          grade: null,
          location: manager?.location ?? '',
          department: '',
          isInternal: true,
        }
    const managerOptions: ManagerOption[] = flattenTree(tree)
      .filter((candidate) => !node || !isInSubtree(node, candidate.id))
      .map((candidate) => ({
        id: candidate.id,
        label: nodeLabelWithNumber(candidate),
        department: departments.get(candidate.id) ?? '',
      }))

    return (
      <EditDialog
        key={`${side}-${node ? node.id : `neu-${newId}`}`}
        heading={`${node ? `Stelle ${node.id} bearbeiten` : `Neue Stelle ${newId}`} · ${side === 'ist' ? 'IST' : 'SOLL'}`}
        initial={initial}
        initialManagerId={initialManagerId}
        managerOptions={managerOptions}
        gradeOptions={view.gradeOptions}
        locationOptions={view.locationOptions}
        findPersonnelNumberOwner={(personnelNumber) =>
          findPersonnelNumberOwner(tree, personnelNumber, node?.id)?.id ?? null
        }
        allowSuggestions={side === 'soll'}
        onClose={() => setEditor(null)}
        onSave={(attributes, managerId) => {
          const unchanged =
            node !== undefined &&
            managerId === initialManagerId &&
            (Object.keys(initial) as (keyof NodeAttributes)[]).every((key) =>
              key === 'occupants' || key === 'suggestedOccupants'
                ? sameOccupants(attributes[key], initial[key])
                : attributes[key] === initial[key],
            )
          if (!unchanged) {
            changeTree(side, (current) =>
              node
                ? moveNode(updateNode(current, node.id, attributes), node.id, managerId)
                : addNode(current, managerId, newId, attributes),
            )
          }
          setEditor(null)
        }}
      />
    )
  }

  /** Setzt die gewählte Person auf die Stelle oder unterstellt sie ihr, je nach Antwort im Dialog. */
  const confirmFill = (targetId: string, choice: FillChoice) => {
    setFillRequest(null)
    if (!board) return
    if (choice.action === 'subordinate') {
      changeSoll((soll) => moveNode(soll, choice.sourceId, targetId))
      return
    }
    const source = view?.sollById.get(choice.sourceId)
    const mover = source ? getNodeOccupants(source)[choice.occupantIndex ?? 0] : undefined
    const next = fillVacancy(board.soll, choice.sourceId, targetId, {
      backfill: choice.backfill,
      occupantIndex: choice.occupantIndex,
    })
    const target = flattenTree(next).find((node) => node.id === targetId)
    if (next === board.soll || !target) {
      setNotice({
        kind: 'error',
        text: 'Die Stelle konnte nicht besetzt werden: Sie hat keine freie Kapazität mehr, oder die Person ist nicht mehr verfügbar.',
      })
      return
    }
    // Bleiben andere auf der bisherigen Stelle, bleibt sie bestehen; der frei gewordene Anteil ist eine Teilvakanz.
    const stays = flattenTree(next).find((node) => node.id === choice.sourceId)
    const staying = stays && !isVacant(stays) ? stays : undefined
    changeSoll(
      () => next,
      describeOccupation({
        target,
        previousId: choice.sourceId,
        backfill: choice.backfill,
        findings: analyzeDiff(board.ist, next, board.sollPool).findings,
        ...(mover ? { person: poolPersonLabel(mover) } : {}),
        ...(staying ? { stays: personLabel(staying) } : {}),
      }),
    )
  }

  const renderFillDialog = () => {
    if (!board || !view || !fillRequest) return null
    const target = view.sollById.get(fillRequest.targetId)
    if (!target || occupancyOf(target).remainingFte <= 0) return null
    const preset = fillRequest.sourceId === undefined ? undefined : view.sollById.get(fillRequest.sourceId)
    if (fillRequest.sourceId !== undefined && !canFillVacancy(preset, target, fillRequest.occupantIndex)) return null

    // Je Person ein Eintrag: Auf einer geteilten Stelle kann jede einzeln wechseln, die übrigen bleiben.
    const candidates: FillCandidate[] = flattenTree(board.soll).flatMap((candidate): FillCandidate[] => {
      const occupants = getNodeOccupants(candidate)
      if (occupants.length > 1) {
        return occupants.flatMap((person, index): FillCandidate[] =>
          canFillVacancy(candidate, target, index)
            ? [
                {
                  key: `${candidate.id}#${index}`,
                  id: candidate.id,
                  occupantIndex: index,
                  label:
                    `${candidate.id} ${occupantName(person)}${person.personnelNumber && person.name.trim() ? ` [${person.personnelNumber}]` : ''} · ` +
                    `${formatPercent(person.fte)} (${candidate.title.trim() || 'ohne Bezeichnung'})`,
                  reports: candidate.children.length,
                  stays: occupants
                    .filter((_, position) => position !== index)
                    .map(occupantName)
                    .join(' / '),
                },
              ]
            : [],
        )
      }
      return canFillVacancy(candidate, target)
        ? [{ key: candidate.id, id: candidate.id, label: nodeLabelWithNumber(candidate), reports: candidate.children.length }]
        : []
    })
    const presetKey =
      fillRequest.sourceId === undefined
        ? undefined
        : fillRequest.occupantIndex === undefined
          ? fillRequest.sourceId
          : `${fillRequest.sourceId}#${fillRequest.occupantIndex}`

    return (
      <FillVacancyDialog
        key={`${target.id}-${presetKey ?? 'auswahl'}`}
        targetLabel={`${nodeLabel(target)}${isVacant(target) ? '' : ` – ${formatPercent(occupancyOf(target).remainingFte)} frei`}`}
        partial={!isVacant(target)}
        candidates={candidates}
        presetKey={presetKey}
        canSubordinate={
          fillRequest.sourceId !== undefined &&
          fillRequest.occupantIndex === undefined &&
          canMoveNode(board.soll, fillRequest.sourceId, target.id)
        }
        onConfirm={(choice) => confirmFill(target.id, choice)}
        onClose={() => setFillRequest(null)}
      />
    )
  }

  /**
   * Entfernt die Besetzung einer SOLL-Stelle: Person in einen Pool (Stelle bleibt vakant bzw. wird gestrichen) oder Stelle
   * und Person komplett entfernen. Mit `occupantIndex` betrifft es nur diese Person einer geteilten Stelle; mit
   * `transfer` kommt die Person in Pool 2 (Übergang § 613a BGB) statt in Pool 1.
   */
  const confirmRelease = (nodeId: string, mode: ReleaseMode, occupantIndex?: number, transfer = false) => {
    setReleaseRequest(null)
    setDraggedSollNode(null)
    if (!board || !view) return
    const node = view.sollById.get(nodeId)
    const next = releaseSollPerson(board, nodeId, mode, occupantIndex, transfer)
    if (!node || next === board) {
      setNotice({ kind: 'error', text: 'Die Stelle konnte nicht entfernt werden: Sie ist nicht mehr besetzt.' })
      return
    }
    setBoard(next)
    const occupants = getNodeOccupants(node)
    const leaving = occupantIndex !== undefined && mode !== 'DISSOLVE' ? occupants[occupantIndex] : undefined
    const staying = leaving ? occupants.filter((_, position) => position !== occupantIndex) : []
    announce(
      board,
      next,
      describeRelease(
        mode,
        node.id,
        leaving ? poolPersonLabel(leaving) : personLabel(node),
        staying.length > 0 ? staying.map(occupantName).join(' / ') : undefined,
        transfer,
      ),
    )
  }

  /** Setzt die Person `index` aus dem Pool auf die Stelle `targetId` (vakant oder mit freier Kapazität). */
  const assignFromPoolTo = (index: number, targetId: string) => {
    setAssignRequest(null)
    setDraggedPoolPerson(null)
    if (!board) return
    const person = board.sollPool[index]
    const next = assignFromPool(board, index, targetId)
    const target = flattenTree(next.soll).find((node) => node.id === targetId)
    if (!person || next === board || !target) {
      setNotice({
        kind: 'error',
        text: 'Die Stelle konnte nicht besetzt werden: Sie hat keine freie Kapazität mehr, oder die Personalnummer ist im SOLL schon vergeben.',
      })
      return
    }
    setBoard(next)
    setNotice({
      kind: 'success',
      text: describePoolAssignment({
        target,
        findings: analyzeDiff(board.ist, next.soll, next.sollPool).findings,
        remaining: next.sollPool.length,
        person: poolPersonLabel(person),
      }),
    })
  }

  /** Nimmt die Person `index` ohne Stelle aus dem Pool: Sie gilt als ausgeschieden (gewöhnlicher Wegfall). */
  const dismissPoolPerson = (index: number) => {
    if (!board) return
    const person = board.sollPool[index]
    const next = dismissFromPool(board, index)
    if (!person || next === board) return
    setBoard(next)
    setNotice({
      kind: 'success',
      text: `${poolPersonLabel(person)} ist aus dem Pool entfernt und gilt als ausgeschieden (gewöhnlicher Wegfall). „Rückgängig“ stellt den Eintrag wieder her.`,
    })
  }

  /** Verschiebt die Person `index` zwischen Pool 1 und Pool 2 (ohne Widerspruch). */
  const movePool = (index: number, toTransferPool: boolean) => {
    setDraggedPoolPerson(null)
    if (!board) return
    const person = board.sollPool[index]
    const next = movePoolPerson(board, index, toTransferPool)
    if (!person || next === board) return
    setBoard(next)
    setNotice({ kind: 'success', text: describePoolMove(poolPersonLabel(person), toTransferPool) })
  }

  /**
   * Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB): Die Person wechselt von Pool 2 nach Pool 1; Verbleibsanfragen
   * (§ 111 BetrVG) und Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG) sind sofort neu bewertet.
   */
  const objectInPool = (index: number) => {
    if (!board) return
    const person = board.sollPool[index]
    const next = objectTransfer(board, index)
    if (!person || next === board) return
    setBoard(next)
    const { findings } = analyzeDiff(next.ist, next.soll, next.sollPool)
    const inquiries = countStaffReduction(findings, next.ist)
    const continued = checkContinuedEmployment(findings, next.soll)
    setNotice({
      kind: continued !== null || inquiries >= STAFF_REDUCTION_THRESHOLD ? 'warning' : 'success',
      text: describeObjection(poolPersonLabel(person), inquiries, STAFF_REDUCTION_THRESHOLD, continued?.text),
    })
  }

  const consentInPool = (index: number, consent: TransferConsent) => {
    if (!board) return
    const next = setPoolConsent(board, index, consent)
    if (next !== board) setBoard(next)
  }

  const targetInPool = (index: number, targetId: string | undefined) => {
    if (!board) return
    const next = setPoolTarget(board, index, targetId)
    if (next !== board) setBoard(next)
  }

  /** „Vorschlag übernehmen“: Die vorgeschlagene Person besetzt die Stelle (§ 613a-Zuordnung) und verlässt Pool 1 bzw. Pool 2. */
  const acceptSuggestionOn = (nodeId: string, suggestionIndex: number) => {
    if (!board || !view) return
    const suggestion = view.sollById.get(nodeId)?.suggestedOccupants?.[suggestionIndex]
    const next = acceptSuggestion(board, nodeId, suggestionIndex)
    const target = flattenTree(next.soll).find((node) => node.id === nodeId)
    if (!suggestion || next === board || !target) {
      setNotice({
        kind: 'error',
        text:
          'Der Vorschlag konnte nicht übernommen werden: Die Stelle hat keine freie Kapazität mehr, oder die Person ' +
          'ist im SOLL schon an anderer Stelle geführt.',
      })
      return
    }
    const pooled = board.sollPool.find((person) => isSamePerson(person, suggestion))
    setBoard(next)
    announce(
      board,
      next,
      describeSuggestionAccepted({
        target,
        findings: analyzeDiff(board.ist, next.soll, next.sollPool).findings,
        person: poolPersonLabel(suggestion),
        fromPool: pooled ? (pooled.transfer === true ? 2 : 1) : null,
      }),
    )
  }

  const renderReleaseDialog = () => {
    if (!view || releaseRequest === null) return null
    const node = view.sollById.get(releaseRequest.nodeId)
    if (!node || isVacant(node)) return null
    const occupants = getNodeOccupants(node)
    const person = releaseRequest.occupantIndex === undefined ? undefined : occupants[releaseRequest.occupantIndex]
    if (releaseRequest.occupantIndex !== undefined && !person) return null
    return (
      <ReleasePersonDialog
        key={`${node.id}-${releaseRequest.occupantIndex ?? 'alle'}`}
        positionLabel={nodeLabelWithNumber(node)}
        reports={node.children.length}
        external={person ? !person.isInternal : !node.isInternal}
        persons={occupants.length}
        {...(person
          ? {
              person: poolPersonLabel(person),
              sharedWith: occupants
                .filter((_, position) => position !== releaseRequest.occupantIndex)
                .map(occupantName)
                .join(' / '),
            }
          : {})}
        onConfirm={(mode, transfer) => confirmRelease(node.id, mode, releaseRequest.occupantIndex, transfer)}
        onClose={() => setReleaseRequest(null)}
      />
    )
  }

  const renderAssignDialog = () => {
    if (!board || !view || assignRequest === null) return null
    const person = board.sollPool[assignRequest]
    if (!person || view.vacancies.length === 0) return null

    // Die bisherige Stelle der Person steht vorn und ist vorgewählt, sofern sie noch frei ist.
    const candidates: AssignCandidate[] = [...view.vacancies]
      .sort((a, b) => Number(b.id === person.oldNodeId) - Number(a.id === person.oldNodeId))
      .map((node) => {
        const { remainingFte, headcount } = occupancyOf(node)
        return {
          id: node.id,
          label:
            `${nodeLabel(node)}${headcount > 0 ? ` – ${formatPercent(remainingFte)} frei` : ''}` +
            `${node.grade === null ? '' : ` · G${node.grade}`} · ${node.location}`,
        }
      })
    return (
      <PoolAssignDialog
        key={`${assignRequest}-${person.oldNodeId}`}
        personLabel={poolPersonLabel(person)}
        formerPosition={formerPositionLabel(person)}
        candidates={candidates}
        presetId={candidates.find((candidate) => candidate.id === person.oldNodeId)?.id}
        onConfirm={(targetId) => assignFromPoolTo(assignRequest, targetId)}
        onClose={() => setAssignRequest(null)}
      />
    )
  }

  const treeEditing = (side: Side): TreeEditing | undefined => {
    if (!board || !view) return undefined
    const tree = side === 'ist' ? board.ist : board.soll
    const byId = side === 'ist' ? view.istById : view.sollById
    return {
      gradeOptions: view.gradeOptions,
      canMove: (nodeId, managerId) => canMoveNode(tree, nodeId, managerId),
      onMove: (nodeId, managerId) => changeTree(side, (current) => moveNode(current, nodeId, managerId)),
      onGradeChange: (nodeId, grade) => changeTree(side, (current) => updateNode(current, nodeId, { grade })),
      onEdit: (nodeId) => setEditor({ side, mode: 'edit', nodeId }),
      onAdd: (managerId) => setEditor({ side, mode: 'create', managerId }),
      onRemove: (nodeId) => {
        // Eine besetzte Stelle im SOLL wird nicht stillschweigend gelöscht: Die Person kann in den Pool wandern.
        const node = side === 'soll' ? byId.get(nodeId) : undefined
        if (node && !isVacant(node)) setReleaseRequest({ nodeId })
        else changeTree(side, (current) => removeNode(current, nodeId))
      },
      // Besetzen von Stellen mit freier Kapazität und der Mitarbeiter-Pool gehören zur Planung und gibt es nur im SOLL.
      fill:
        side === 'soll'
          ? {
              canFill: (sourceId, targetId, occupantIndex) =>
                canFillVacancy(byId.get(sourceId), byId.get(targetId), occupantIndex),
              onDropOnVacancy: (sourceId, targetId, occupantIndex) =>
                setFillRequest({ targetId, sourceId, ...(occupantIndex === undefined ? {} : { occupantIndex }) }),
              onFill: (targetId) => setFillRequest({ targetId }),
              onAcceptSuggestion: acceptSuggestionOn,
            }
          : undefined,
      pool:
        side === 'soll'
          ? {
              draggedPerson: draggedPoolPerson,
              canAssign: (targetId) => {
                const target = byId.get(targetId)
                return target !== undefined && occupancyOf(target).remainingFte > 0
              },
              onDropPerson: assignFromPoolTo,
              onDragNode: (nodeId, occupantIndex) =>
                setDraggedSollNode(
                  nodeId === null ? null : { nodeId, ...(occupantIndex === undefined ? {} : { occupantIndex }) },
                ),
              onReleaseOccupant: (nodeId, occupantIndex) => setReleaseRequest({ nodeId, occupantIndex }),
            }
          : undefined,
    }
  }

  const setMetaField = (
    field: Exclude<keyof MeetingMeta, 'transitionMandate' | 'hearingReceivedDate' | 'hearingComplete'>,
  ) => (event: ChangeEvent<HTMLInputElement>) => setMeta((current) => ({ ...current, [field]: event.target.value }))

  /** Übergangsmandat (§ 21a BetrVG): Das Kennzeichen steht nur, wenn es gesetzt ist; ohne Haken fehlt es ganz. */
  const setTransitionMandate = (event: ChangeEvent<HTMLInputElement>) =>
    setMeta((current) => {
      const { transitionMandate: _previous, ...rest } = current
      return event.target.checked ? { ...rest, transitionMandate: true } : rest
    })

  /** Eingang der Unterrichtung (§ 99 Abs. 3 BetrVG): Ein leeres Feld entfernt die Angabe samt Fristüberwachung. */
  const setHearingReceived = (event: ChangeEvent<HTMLInputElement>) => {
    const { value } = event.target
    setMeta((current) => {
      const { hearingReceivedDate: _previous, ...rest } = current
      return value === '' ? rest : { ...rest, hearingReceivedDate: value }
    })
  }

  /** „Unterrichtung vollständig“ ist der Standard und steht nicht in den Daten; nur der Vermerk „unvollständig“ wird gespeichert. */
  const setHearingComplete = (event: ChangeEvent<HTMLInputElement>) => {
    const { checked } = event.target
    setMeta((current) => {
      const { hearingComplete: _previous, ...rest } = current
      return checked ? rest : { ...rest, hearingComplete: false }
    })
  }

  const noticeStyle = notice ? NOTICE_STYLES[notice.kind] : null

  // Nur eine besetzte SOLL-Kachel oder eine Person darauf lässt sich in den Pool legen: Die Stelle wird vakant bzw. der
  // Anteil frei, die Person kommt in den Pool.
  const draggedNode = view && draggedSollNode !== null ? view.sollById.get(draggedSollNode.nodeId) : undefined
  const releasableNodeId = draggedNode && !isVacant(draggedNode) ? draggedNode.id : null
  const draggedOccupant =
    draggedNode && draggedSollNode?.occupantIndex !== undefined
      ? getNodeOccupants(draggedNode)[draggedSollNode.occupantIndex]
      : undefined
  const releasableOccupant =
    draggedSollNode?.occupantIndex !== undefined && draggedOccupant
      ? { index: draggedSollNode.occupantIndex, name: occupantName(draggedOccupant) }
      : null

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-lg bg-blue-900 text-white">
              <Network size={20} aria-hidden />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg leading-tight font-bold">BR-OrgBoard</h1>
                <VersionBadge />
              </div>
              {/* Auf schmalen Fenstern (14-Zoll-Laptop bei hoher Skalierung) entfällt der Untertitel, damit die Aktionen in einer Zeile bleiben. */}
              <p className="hidden text-xs text-slate-500 xl:block">{t.app.subtitle}</p>
            </div>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <ExportButtons
              disabled={!board}
              wordBusy={wordBusy}
              pptxBusy={pptxBusy}
              onOpenMarkdown={() => fileInputRef.current?.click()}
              onOpenXml={() => xmlInputRef.current?.click()}
              onPreview={() => setPreview(currentDocument()?.markdown ?? null)}
              onWord={exportWord}
              onPowerPoint={openPowerPointDialog}
              onPowerPointDesign={() => setDesignOpen(true)}
              powerPointDesignActive={pptxDesign.profile !== null}
              onOutlookDraft={exportOutlookDraft}
              onCopyMail={copyMail}
              onMarkdown={exportMarkdown}
              onXml={exportXml}
              xmlSavesFocus={exportScope === 'focus' && Boolean(shown?.focus)}
              canSaveFocus={Boolean(shown?.focus)}
              onFocusXml={exportFocusXml}
              onSplitXml={() => setSplitOpen(true)}
              onMergeXml={() => mergeInputRef.current?.click()}
              onCarveOutXml={() => setCarveOutOpen(true)}
              onCsvData={exportCsvData}
              onCsvTom={exportCsvTom}
              canExportTomCsv={(board?.tom.length ?? 0) > 0}
              onHelp={() => setHelpOpen(true)}
            />
            <LanguageSwitch />
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.markdown,text/markdown"
              className="hidden"
              aria-label="Beschlussvorlage (.md) zum Öffnen wählen"
              onChange={openSession(importFromMeetingMarkdown)}
            />
            <input
              ref={xmlInputRef}
              type="file"
              accept=".xml,application/xml,text/xml"
              className="hidden"
              aria-label="XML-Datenstand (.xml) zum Öffnen wählen"
              onChange={openSession(importFromXml)}
            />
            <input
              ref={mergeInputRef}
              type="file"
              multiple
              accept=".xml,application/xml,text/xml"
              className="hidden"
              aria-label="Teil-XML-Dateien zum Zusammenführen wählen"
              onChange={openMergeFiles}
            />
          </div>
        </div>

        {/* Hängt unter der fixierten Kopfzeile und bleibt so auch in einem weit gescrollten Organigramm sichtbar. */}
        {notice && noticeStyle && (
          <div className="pointer-events-none absolute inset-x-0 top-full flex justify-center px-4 pt-2">
            <div
              role={notice.kind === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex max-w-3xl items-start gap-2 rounded-lg border px-3 py-2 text-sm shadow-lg ${noticeStyle.box}`}
            >
              <noticeStyle.icon size={18} className="mt-0.5 shrink-0" aria-hidden />
              <p className="flex-1">{notice.text}</p>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Meldung schließen"
                className="cursor-pointer rounded p-0.5 hover:bg-black/10 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <X size={16} aria-hidden />
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-[1600px] space-y-4 px-4 py-4">
        {!board && (
          <section className={`${CARD} px-4 py-4`}>
            <h2 className="text-base font-bold">So entsteht die Sitzungsvorlage</h2>
            <ol className="mt-2 grid gap-x-6 gap-y-2 text-sm text-slate-700 md:grid-cols-3">
              <li>
                <strong>1. IST erfassen:</strong> Stellen per Schnelleingabe, CSV oder aus Excel einfügen – oder die
                Organisation leer beginnen und im IST-Baum Kacheln anlegen.
              </li>
              <li>
                <strong>2. SOLL nachbauen:</strong> Kacheln im SOLL-Baum umhängen, Grades ändern, Stellen ergänzen.
                Versetzungen (§ 99), Höhergruppierungen und neue Stellen (§ 93) werden sofort markiert. Größere
                Vorhaben wie ein Teilbetriebsübergang lassen sich im Reiter „TOM-Designer“ nach Funktionsblöcken in FTE
                planen; daraus entsteht das SOLL samt Mitarbeiter-Pool.
              </li>
              <li>
                <strong>3. Exportieren:</strong> Die Beschlussvorlage drucken oder als PDF speichern, als Word-Datei
                herunterladen oder per Outlook weitergeben; das Organigramm gibt es zusätzlich als PowerPoint-Datei.
                Die Markdown-Datei enthält zusätzlich den vollständigen Datenstand; in der Folgesitzung wird sie
                geöffnet und der SOLL-Stand zum neuen IST übernommen. Alternativ sichert „XML speichern“ denselben
                Datenstand samt TOM.
              </li>
            </ol>
            <p className="mt-3 text-xs text-slate-500">
              Alle Daten bleiben im Browser auf diesem Rechner. Es werden keine Daten an einen Server übertragen.
            </p>
          </section>
        )}

        <QuickInputPanel
          open={inputOpen}
          onToggle={() => setInputOpen((open) => !open)}
          text={inputText}
          onTextChange={setInputText}
          issues={inputIssues}
          onLoad={loadIst}
          onLoadReturn={board ? loadSollReturn : undefined}
          onStartEmpty={startEmpty}
          samples={SAMPLE_CHOICES}
          onLoadSample={loadSample}
        />

        {board && view && shown && (
          <>
            <section aria-label="Sitzungsdaten" className={`${CARD} grid gap-3 px-4 py-3 sm:grid-cols-2 xl:grid-cols-4`}>
              <label>
                <span className={LABEL}>Titel der Reorganisation</span>
                <input
                  className={INPUT}
                  value={meta.title}
                  onChange={setMetaField('title')}
                  placeholder="z. B. Reorganisation PWM"
                />
              </label>
              <label>
                <span className={LABEL}>Fachbereich</span>
                <input
                  className={INPUT}
                  value={meta.division}
                  onChange={setMetaField('division')}
                  placeholder="z. B. COO Private Wealth Management"
                />
              </label>
              <label>
                <span className={LABEL}>Sitzungsdatum</span>
                <input type="date" className={INPUT} value={meta.meetingDate} onChange={setMetaField('meetingDate')} />
              </label>
              <label>
                <span className={LABEL}>TOP</span>
                <input
                  className={INPUT}
                  value={meta.agendaItem}
                  onChange={setMetaField('agendaItem')}
                  placeholder="z. B. 4.1 Reorganisation Business Services"
                />
              </label>
              <HearingDeadlineFields
                meta={meta}
                onReceivedChange={setHearingReceived}
                onCompleteChange={setHearingComplete}
              />
              <label className="flex cursor-pointer items-start gap-2 text-sm sm:col-span-2 xl:col-span-4">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={meta.transitionMandate === true}
                  onChange={setTransitionMandate}
                />
                <span>
                  <span className="font-semibold">{TRANSITION_MANDATE_LABEL}</span>
                  <span className="block text-xs text-slate-500">
                    Der bisherige Betriebsrat führt die Geschäfte für übergegangene Betriebsteile weiter (höchstens sechs
                    Monate, § 21a BetrVG). Vermerk in der Beschlussvorlage; typisch beim neuen Arbeitgeber ohne bestehendes IST.
                  </span>
                </span>
              </label>
            </section>

            {partialScope && <PartialNote scope={partialScope} />}

            <ViewTabs active={tab} onChange={setTab} capabilityCount={board.tom.length}>
              {tab === 'org' ? (
                <>
                  {shown.focus && (
                    <FocusNote
                      label={shown.focusLabel}
                      subject="org"
                      exportScope={exportScope}
                      onExportScopeChange={setExportScope}
                      onClear={() => changeFocus(null)}
                    />
                  )}
                  <SummaryBar
                    diff={view.diff}
                    staffReduction={view.staffReduction}
                    continuedEmployment={view.continuedEmployment}
                    obsConflicts={view.obsConflicts.length}
                    governance={view.governance}
                  />
                  <GovernancePanel findings={view.governance} conflicts={view.obsConflicts} />
                  <ConsentDecisions
                    cases={view.consentCases}
                    decisions={board.decisions ?? NO_DECISIONS}
                    onDecide={decide}
                  />

                  <section
                    aria-label="Ausgangslage und Planung"
                    className={`${CARD} flex flex-wrap items-center gap-2 px-4 py-2.5`}
                  >
                    <button
                      type="button"
                      className={BUTTON_SECONDARY}
                      onClick={transferIstToSoll}
                      disabled={view.planEqual}
                      title="Verwirft die geplanten Änderungen: Das SOLL wird eine Kopie des IST"
                    >
                      <ArrowRight size={16} aria-hidden />
                      IST nach SOLL übertragen
                    </button>
                    <button
                      type="button"
                      className={BUTTON_SECONDARY}
                      onClick={adoptSollAsBaseline}
                      disabled={view.baselineEqual}
                      title="Macht den geplanten Stand zur neuen Ausgangslage, z. B. für die Folgesitzung"
                    >
                      <ArrowLeft size={16} aria-hidden />
                      SOLL als neues IST übernehmen
                    </button>
                    <button
                      type="button"
                      className={BUTTON_SECONDARY}
                      onClick={undo}
                      disabled={board.past.length === 0}
                      title="Letzte Änderung an IST oder SOLL rückgängig machen (Strg+Z)"
                    >
                      <Undo2 size={16} aria-hidden />
                      Rückgängig
                    </button>
                    <button
                      type="button"
                      className={BUTTON_SECONDARY}
                      onClick={redo}
                      disabled={board.future.length === 0}
                      title="Zuletzt rückgängig gemachte Änderung wiederholen (Strg+Y oder Strg+Umschalt+Z)"
                    >
                      <Redo2 size={16} aria-hidden />
                      Wiederholen
                    </button>
                    <p className="basis-full text-xs text-slate-500 lg:ml-auto lg:basis-auto">
                      IST-Korrekturen werden im SOLL nachgeführt, soweit dort nicht anders geplant.
                    </p>
                  </section>

                  <TreeToolbar
                    key={session}
                    filter={filter}
                    onFilterChange={setFilter}
                    counts={
                      shown.istFilter && shown.sollFilter
                        ? {
                            ist: { shown: shown.istFilter.matchCount, total: shown.istTotal },
                            soll: { shown: shown.sollFilter.matchCount, total: shown.sollTotal },
                          }
                        : null
                    }
                    onExpandAll={expandAll}
                    onCollapseAll={collapseAll}
                    onExpandChanges={expandChanged}
                    hasChanges={(filterFacts?.changedIds.size ?? 0) > 0}
                    focusPath={shown.focusPath}
                    onFocusCrumb={changeFocus}
                  />

                  <div className="grid items-start gap-4 md:grid-cols-2">
                    <section className={CARD} aria-labelledby="ist-heading">
                      <header className="flex min-h-12 items-center gap-2 border-b border-slate-200 px-4 py-2">
                        <h2 id="ist-heading" className="shrink-0 text-sm font-bold">
                          IST-Organisation
                        </h2>
                        <span className="truncate text-xs text-slate-500">
                          {shown.focus
                            ? `${shown.istTotal} von ${view.diff.summary.positionsOld} Stellen (Fokus)`
                            : `${view.diff.summary.positionsOld} Stellen`}
                        </span>
                        <div className="ml-auto flex shrink-0 gap-1.5">
                          <button
                            type="button"
                            className={BUTTON_SMALL}
                            onClick={() => setEditor({ side: 'ist', mode: 'create', managerId: null })}
                            disabled={shown.focus !== null}
                            title={
                              shown.focus !== null
                                ? 'Unter einem Fokus nicht verfügbar: Fokus aufheben oder das Plus an einer Kachel nutzen'
                                : 'Neue Stelle im IST'
                            }
                          >
                            <Plus size={14} aria-hidden />
                            <span className="max-xl:sr-only">Neue Stelle</span>
                          </button>
                        </div>
                      </header>
                      <div className="p-3">
                        <OrgTreeView
                          tree={shown.ist}
                          departments={view.istDepartments}
                          findingsByNode={view.istFindings}
                          describe={view.describe}
                          editing={treeEditing('ist')}
                          hint={
                            shown.focus
                              ? 'Teilbaum im Fokus: Kacheln per Drag & Drop innerhalb des Teilbaums umhängen.'
                              : 'Ausgangslage aufbauen oder korrigieren: Kacheln per Drag & Drop umhängen.'
                          }
                          collapsed={istCollapsed}
                          onCollapsedChange={setIstCollapsed}
                          filter={shown.istFilter}
                          onFocus={changeFocus}
                          focusRootId={shown.focus}
                          showRootDrop={shown.focus === null}
                          emptyText={
                            shown.focus !== null && shown.ist.length === 0
                              ? 'Die fokussierte Stelle gibt es im IST nicht (neue Stelle im SOLL).'
                              : board.ist.length === 0 && board.soll.length > 0
                                ? 'Es gibt noch kein IST (z. B. beim neuen Arbeitgeber nach einem Übergangs-Export): Alle Stellen im SOLL gelten als neu (Ausschreibung § 93, Einstellung § 99 BetrVG).'
                                : undefined
                          }
                        />
                      </div>
                    </section>

                    <section className={CARD} aria-labelledby="soll-heading">
                      <header className="flex min-h-12 items-center gap-2 border-b border-slate-200 px-4 py-2">
                        <h2 id="soll-heading" className="shrink-0 text-sm font-bold">
                          SOLL-Organisation
                        </h2>
                        <span className="truncate text-xs text-slate-500">
                          {shown.focus
                            ? `${shown.sollTotal} von ${view.diff.summary.positionsNew} Stellen (Fokus)`
                            : `${view.diff.summary.positionsNew} Stellen`}
                        </span>
                        <div className="ml-auto flex shrink-0 gap-1.5">
                          <button
                            type="button"
                            className={BUTTON_SMALL}
                            onClick={() => setEditor({ side: 'soll', mode: 'create', managerId: null })}
                            disabled={shown.focus !== null}
                            title={
                              shown.focus !== null
                                ? 'Unter einem Fokus nicht verfügbar: Fokus aufheben oder das Plus an einer Kachel nutzen'
                                : 'Neue Stelle im SOLL'
                            }
                          >
                            <Plus size={14} aria-hidden />
                            <span className="max-xl:sr-only">Neue Stelle</span>
                          </button>
                        </div>
                      </header>
                      <div className="p-3">
                        <OrgTreeView
                          tree={shown.soll}
                          departments={view.sollDepartments}
                          findingsByNode={view.sollFindings}
                          describe={view.describe}
                          governanceByNode={view.governanceByNode}
                          editing={treeEditing('soll')}
                          hint={
                            shown.focus
                              ? 'Teilbaum im Fokus: Kacheln per Drag & Drop innerhalb des Teilbaums umhängen; Personen ohne Stelle kommen in Pool 1 (Verbleib ungeklärt) oder Pool 2 (Übergang § 613a).'
                              : 'Kacheln per Drag & Drop umhängen; Personen ohne Stelle kommen in Pool 1 (Verbleib ungeklärt) oder Pool 2 (Übergang § 613a).'
                          }
                          collapsed={sollCollapsed}
                          onCollapsedChange={setSollCollapsed}
                          filter={shown.sollFilter}
                          onFocus={changeFocus}
                          focusRootId={shown.focus}
                          showRootDrop={shown.focus === null}
                          emptyText={
                            shown.focus !== null && shown.soll.length === 0
                              ? 'Die fokussierte Stelle gibt es im SOLL nicht (Stelle entfällt).'
                              : undefined
                          }
                        />
                        <PoolPanel
                          pool={board.sollPool}
                          vacancies={view.vacancies.length}
                          continuedEmployment={view.continuedEmployment}
                          releasableNodeId={releasableNodeId}
                          releasableOccupant={releasableOccupant}
                          draggedPerson={draggedPoolPerson}
                          targets={view.poolTargets}
                          onDragPerson={setDraggedPoolPerson}
                          onDropNode={(nodeId, occupantIndex, transfer) =>
                            confirmRelease(nodeId, 'VACATE', occupantIndex, transfer)
                          }
                          onMove={movePool}
                          onObject={objectInPool}
                          onConsent={consentInPool}
                          onTarget={targetInPool}
                          onAssign={setAssignRequest}
                          onDismiss={dismissPoolPerson}
                        />
                      </div>
                    </section>
                  </div>
                </>
              ) : (
                tomView && (
                  <>
                    {shown.focus && (
                      <FocusNote
                        label={shown.focusLabel}
                        subject="tom"
                        exportScope={exportScope}
                        onExportScopeChange={setExportScope}
                        onClear={() => changeFocus(null)}
                      />
                    )}
                    <TomDesigner
                      tom={board.tom}
                      summary={tomView.summary}
                      heads={tomView.heads}
                      alert={tomView.alert}
                      unbalancedNames={tomView.unbalancedNames}
                      staleIds={tomView.staleIds}
                      gradeOptions={view.gradeOptions}
                      locationOptions={view.locationOptions}
                      canUndo={board.past.length > 0}
                      canRedo={board.future.length > 0}
                      applied={applied?.board === board ? applied.notice : null}
                      onUndo={undo}
                      onRedo={redo}
                      onDerive={deriveTom}
                      onAdd={addCapability}
                      onChange={editCapability}
                      onRemove={removeCapability}
                      onApply={applyTomPlan}
                      onDismissApplied={() => setApplied(null)}
                      onShowOrg={() => setTab('org')}
                    />
                  </>
                )
              )}
            </ViewTabs>
          </>
        )}
      </main>

      {renderEditor()}
      {renderFillDialog()}
      {renderReleaseDialog()}
      {renderAssignDialog()}
      {mergeFiles !== null && masterState && (
        <MergeDialog master={masterState} files={mergeFiles} onConfirm={confirmMerge} onClose={() => setMergeFiles(null)} />
      )}
      {splitOpen && masterState && (
        <SplitDialog state={masterState} onConfirm={confirmSplit} onClose={() => setSplitOpen(false)} />
      )}
      {carveOutOpen && masterState && (
        <CarveOutDialog state={masterState} onConfirm={confirmCarveOut} onClose={() => setCarveOutOpen(false)} />
      )}
      {preview !== null && <DocumentViewerModal meta={meta} markdown={preview} onClose={() => setPreview(null)} />}
      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
      {pptxDialog !== null && (
        <PptxExportDialog
          initialScope={pptxDialog.scope}
          designActive={pptxDesign.profile !== null}
          fileNameFor={(scope, locale) => orgChartFileName(pptxDialog.meta, scope, undefined, locale)}
          onConfirm={confirmPowerPoint}
          onClose={() => setPptxDialog(null)}
        />
      )}
      {designOpen && (
        <PptxDesignDialog
          profile={pptxDesign.profile}
          remembered={pptxDesign.remembered}
          onApply={applyPptxDesign}
          onReset={resetPptxDesign}
          onClose={() => setDesignOpen(false)}
        />
      )}
    </div>
  )
}
