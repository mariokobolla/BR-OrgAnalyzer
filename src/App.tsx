import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type ChangeEvent } from 'react'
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
import { EntitySwitch } from './components/EntitySwitch.tsx'
import { ExportButtons } from './components/ExportButtons.tsx'
import { FillVacancyDialog, type FillCandidate, type FillChoice } from './components/FillVacancyDialog.tsx'
import { GovernancePanel } from './components/GovernancePanel.tsx'
import { HearingDeadlineFields } from './components/HearingDeadlineFields.tsx'
import { HelpDialog } from './components/HelpDialog.tsx'
import { LanguageSwitch } from './components/LanguageSwitch.tsx'
import { MergeDialog, type MergeFile } from './components/MergeDialog.tsx'
import { OrgExplorer } from './components/OrgExplorer.tsx'
import { OrgTreeView, type TreeEditing } from './components/OrgTreeView.tsx'
import { PoolAssignDialog, type AssignCandidate } from './components/PoolAssignDialog.tsx'
import { PoolPanel, type AcquirerPool, type PoolTarget } from './components/PoolPanel.tsx'
import { PptxDesignDialog } from './components/PptxDesignDialog.tsx'
import { PptxExportDialog } from './components/PptxExportDialog.tsx'
import { QuickInputPanel } from './components/QuickInputPanel.tsx'
import { ReleasePersonDialog } from './components/ReleasePersonDialog.tsx'
import { RestructuringCockpit, type CockpitSectionId } from './components/RestructuringCockpit.tsx'
import { ScenarioBar } from './components/ScenarioBar.tsx'
import { ScenarioComparePanel } from './components/ScenarioComparePanel.tsx'
import { FocusNote, PartialNote, type ExportScope } from './components/ScopeNotes.tsx'
import { SplitDialog } from './components/SplitDialog.tsx'
import { SummaryBar } from './components/SummaryBar.tsx'
import { TomDesigner, type TomApplyNotice } from './components/TomDesigner.tsx'
import { TreeToolbar, TREE_SEARCH_ID, type FocusCrumb } from './components/TreeToolbar.tsx'
import { BUTTON_SECONDARY, BUTTON_SMALL, CARD, INPUT, LABEL } from './components/ui.ts'
import { VersionBadge } from './components/VersionBadge.tsx'
import { ViewTabs, type ViewTab } from './components/ViewTabs.tsx'
import { formatFteFor, formatPercentFor, useI18n, type Locale } from './i18n/index.ts'
import {
  SAMPLE_CHOICES,
  SAMPLE_HYBRID_BANK,
  SAMPLE_PART_TIME_BANK,
  SAMPLE_QUICK_INPUT,
  SAMPLE_TSA_BANK,
  sampleMeta,
  type SampleId,
} from './sampleData.ts'
import type {
  BrDecision,
  Departure,
  DiffFinding,
  EmployeeNode,
  MeetingMeta,
  OrgTree,
  PoolPerson,
  PositionOccupant,
  RestructuringScenario,
  TomCapability,
  TransferConsent,
} from './types.ts'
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
  addScenario,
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
  recordDeparture,
  releaseSollPerson,
  removeDeparture,
  removeScenario,
  replaceSoll,
  sameTree,
  setPoolConsent,
  setPoolNoticeDate,
  setPoolTarget,
  switchScenario,
  updateDeparture,
  updateScenario,
  type Board,
  type BoardExtras,
  type ScenarioInit,
  type ScenarioPatch,
} from './utils/board.ts'
import { buildCopyText } from './utils/buildInfo.ts'
import { carveOutFileName, extractCarveOutXml, type CarveOutOptions } from './utils/carveOut.ts'
import { clipboardMessage } from './utils/clipboardMessage.ts'
import { csvFileName, exportOrgToCsv, exportTomToCsv } from './utils/csvExport.ts'
import { NO_DECISIONS, decisionsFor, hasDecisions, withDecision, type DecisionMap } from './utils/decisions.ts'
import { downloadBlob } from './utils/download.ts'
import { DOWNLOAD_GAP, DownloadFailure, pause } from './utils/multiDownload.ts'
import {
  describeBuyerCleanup,
  describeBuyerObjection,
  describeFinding,
  describeObjection,
  describeOccupation,
  describePoolAssignment,
  describePoolMove,
  describeRelease,
  describeSuggestionAccepted,
  describeTransferBlocked,
  formerPositionLabel,
  nodeLabel,
  nodeLabelWithNumber,
  personLabel,
  poolPersonLabel,
  shortGrade,
} from './utils/findingText.ts'
import { analyzeObsConflicts } from './utils/governance.ts'
import {
  checkGovernance,
  groupGovernanceByNode,
  introducesLevelMisfit,
  levelMisfitNotice,
} from './utils/governanceCheck.ts'
import { exportToMeetingMarkdown, importFromMeetingMarkdown } from './utils/markdownExport.ts'
import { buildPostingLetter, buildPostingMonitor, calculateMandateTracker } from './utils/mandate.ts'
import { EMPTY_META, listConsentCases, meetingFileName, todayIso } from './utils/meetingDocument.ts'
import { getNodeOccupants, occupancyOf, occupantName, sameOccupants } from './utils/occupancy.ts'
import { copyFormattedEmailToClipboard, downloadOutlookDraft } from './utils/outlookExport.ts'
import { pruneUnitTags, type UnitTagPatch } from './utils/perimeter.ts'
import type { ReleaseMode } from './utils/pool.ts'
import { clearStoredDesign, loadStoredDesign, storeDesign } from './utils/pptxDesignStore.ts'
import { orgChartFileName, type PowerPointScope } from './utils/pptxFileName.ts'
import type { PptxDesignProfile } from './utils/pptxTheme.ts'
import {
  NO_BOARDS,
  NO_METAS,
  NO_SAVED,
  applyMandatePatch,
  boardExtrasOf,
  buyerXmlState,
  cockpitDocumentData,
  compareScenariosOf,
  csvCockpitOptions,
  defaultTsaMonthsOf,
  deriveBuyer,
  entityFromState,
  entityState,
  evaluateCockpit,
  isAcquirerBuildUp,
  isEntityDirty,
  isProjectDirty,
  markSaved,
  normalizeAcquirerPool,
  objectAtBank,
  objectFromBuyer,
  projectXmlState,
  redoProject,
  seedTomFromTags,
  tagUnits,
  tomCsvOptions,
  undoProject,
  updateEntity,
  type Entity,
  type EntityBoard,
  type MandateFields,
  type MandatePatch,
  type PerEntity,
  type SavedEntity,
} from './utils/projectState.ts'
import {
  localizeBuildIssue,
  parseQuickInput,
  parseSollReturnInput,
  summarizeWarnings,
  type QuickInputIssue,
} from './utils/quickInput.ts'
import { calculateFunctionBalance } from './utils/reconciliation.ts'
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
import { DEFAULT_TSA_MONTHS, computeTsaOverview } from './utils/tsa.ts'
import { describeProvisional, describeTransferStatus, transferStatusIn } from './utils/transferStatus.ts'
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

/**
 * Die Aktionen der Projektebene für das Restrukturierungs-Cockpit und seine Einbettungen (Organisationsexplorer, Szenario-Leiste);
 * `App` bündelt sie als `cockpitActions`. Alle Änderungen wirken auf die Bank SE (Sitzungsdaten bzw. Board), unabhängig von der
 * aktiven Gesellschaft – bis auf den Wechsel der Gesellschaft und die Aktionen der Käufer-Niederlassung.
 */
interface CockpitActions {
  /** Wechselt die Gesellschaft der Reiter (zur Käufer-Niederlassung nur, wenn es sie gibt) */
  switchEntity: (next: Entity) => void
  /** Stichtag, Wahlvorstand bestellt, Mandat verlängert; ein leerer Wert entfernt die Angabe */
  changeMandate: (patch: MandatePatch) => void
  addDeparture: (departure: Departure) => void
  changeDeparture: (index: number, patch: Partial<Departure>) => void
  deleteDeparture: (index: number) => void
  /** Triage und/oder Reifegrad der Einheiten `ids` im IST der Bank SE; `null` löscht die eigene Angabe */
  changeUnitTags: (ids: readonly string[], patch: UnitTagPatch) => void
  /** „Perimeter in TOM übernehmen“ (mit Meldung); die Rückfrage stellt der Aufrufer */
  seedTom: () => void
  createScenario: (init?: ScenarioInit) => void
  activateScenario: (id: string) => void
  changeScenario: (id: string, patch: ScenarioPatch, coalesceKey?: string) => void
  deleteScenario: (id: string) => void
  /** Öffnet die Übergangs-Einstellungen; ihre Bestätigung legt die Käufer-Niederlassung an bzw. ersetzt sie (nach Rückfrage) */
  requestBuyerBoard: () => void
  exportBuyerXml: () => void
  /** Öffnet die Dateiauswahl für „Käufer-XML laden“ */
  chooseBuyerFile: () => void
  /** Zeigt die Aufforderung zur internen Ausschreibung (§ 93 BetrVG) für die Pflichtfälle der Käufer-Niederlassung */
  showPostingLetter: () => void
  /** „Zu den Beschlüssen der Käufer-Niederlassung“ (§ 99 BetrVG): wechselt zur Käufer-Niederlassung und öffnet das Organigramm mit der Beschlussfassung */
  showBuyerDecisions: () => void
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

/** Stelle mit Bezeichnung, aber ohne Personennamen, z. B. „P002 Abteilungsleitung Zahlungsverkehr“; `fallback` steht ohne Bezeichnung. */
const positionTitle = (node: EmployeeNode, fallback: string) => `${node.id} ${node.title.trim() || fallback}`

/** Prozent in der Schreibweise der Sprache; im Französischen mit geschütztem Leerzeichen vor dem Prozentzeichen. */
function percentText(value: number, locale: Locale): string {
  const text = formatPercentFor(value, locale)
  return locale === 'fr' ? text.replace(' ', '\u00A0') : text
}

const NO_NODES: readonly EmployeeNode[] = []

/** Noch keine Szenarien bzw. kein erfasstes Ausscheiden: stabile Werte, damit die Komponenten nicht ohne Anlass neu zeichnen. */
const NO_SCENARIOS: readonly RestructuringScenario[] = []
const NO_DEPARTURES: readonly Departure[] = []

export default function App() {
  const { locale, t } = useI18n()
  const texts = t.app
  /** Die beiden Gesellschaften des Projekts: Bank SE und – sobald angelegt oder geladen – Käufer-Niederlassung, je mit eigenem Board */
  const [boards, setBoards] = useState<PerEntity<Board | null>>(NO_BOARDS)
  const [metas, setMetas] = useState<PerEntity<MeetingMeta>>(NO_METAS)
  /** Welche Gesellschaft die Reiter zeigen und bearbeiten */
  const [entity, setEntity] = useState<Entity>('bank')
  /** Stand je Gesellschaft beim letzten Sichern; Grundlage der Frage, ob es ungesicherte Änderungen gibt */
  const [saved, setSaved] = useState<PerEntity<SavedEntity>>(NO_SAVED)
  /**
   * Das Board und die Sitzungsdaten der aktiven Gesellschaft: Alle Aktionen der Reiter arbeiten darauf. `setBoard` und `setMeta`
   * ändern die Gesellschaft, die beim Aufruf aktiv war (auch eine Funktion als Wert wird erst im Zustand angewendet).
   */
  const board = boards[entity]
  const meta = metas[entity]
  const setBoard = (update: Board | null | ((current: Board | null) => Board | null)) =>
    setBoards((current) => updateEntity(current, entity, update))
  const setMeta = (update: MeetingMeta | ((current: MeetingMeta) => MeetingMeta)) =>
    setMetas((current) => updateEntity(current, entity, update))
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
  /** Die Beschlussvorlage (Markdown) und die Sitzungsdaten der Gesellschaft, zu der sie gehört, solange die Druckvorschau geöffnet ist */
  const [preview, setPreview] = useState<{ markdown: string; meta: MeetingMeta } | null>(null)
  const [wordBusy, setWordBusy] = useState(false)
  const [pptxBusy, setPptxBusy] = useState(false)
  /** Dialog „PowerPoint-Export“ geöffnet: der vorgewählte Umfang (der gewählte Menüeintrag) und die Sitzungsdaten für die Dateinamen */
  const [pptxDialog, setPptxDialog] = useState<{ scope: PowerPointScope; meta: MeetingMeta } | null>(null)
  /** Aktiver Reiter: Organigramm (IST / SOLL), TOM-Designer oder Restrukturierungs-Cockpit */
  const [tab, setTab] = useState<ViewTab>('org')
  /** Aufgeklappte Abschnitte des Cockpits; sie bleiben über den Wechsel der Reiter erhalten (`undefined`: die Voreinstellung des Cockpits) */
  const [cockpitSections, setCockpitSections] = useState<readonly CockpitSectionId[] | undefined>(undefined)
  /** Zählt die geöffneten Projekte (`openBoard`, nicht der Wechsel der Gesellschaft): Mit jedem beginnt der Organisationsexplorer neu */
  const [project, setProject] = useState(0)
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
  /** Umfang der geöffneten Teil-XML der Bank SE; null bei einem Gesamtstand. Die Käufer-Niederlassung hat nie einen Teilstand. */
  const [bankScope, setBankScope] = useState<XmlScope | null>(null)
  /** Gewählte Teil-XML-Dateien, solange der Dialog zum Zusammenführen offen ist */
  const [mergeFiles, setMergeFiles] = useState<MergeFile[] | null>(null)
  const [splitOpen, setSplitOpen] = useState(false)
  /** Einstellungsdialog „Gestrichene / Übergangs-Stellen exportieren (Neuer AG)“ geöffnet */
  const [carveOutOpen, setCarveOutOpen] = useState(false)
  /** Wozu der Dialog dient: den Übergangs-Export der aktiven Gesellschaft speichern oder die Käufer-Niederlassung aus der Bank SE ableiten */
  const [carveOutMode, setCarveOutMode] = useState<'export' | 'buyer'>('export')
  /** Aufforderung zur internen Stellenausschreibung (§ 93 BetrVG) als Markdown, solange das Schreiben angezeigt wird */
  const [letter, setLetter] = useState<string | null>(null)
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
  const buyerInputRef = useRef<HTMLInputElement>(null)

  /** Umfang der Teil-XML, die die aktive Gesellschaft geöffnet hat: Nur die Bank SE kann einen Teilstand sein. */
  const partialScope = entity === 'bank' ? bankScope : null
  /** Ungesicherte Änderungen in einer der beiden Gesellschaften (auch eine neue Käufer-Niederlassung zählt) bzw. in der aktiven */
  const dirty = isProjectDirty(boards, metas, saved)
  const activeDirty = isEntityDirty(entity, boards, metas, saved)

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

    return {
      diff,
      /** Verbleibsanfragen im BR-Bereich (auch Personen im Pool) für den Zähler gegenüber dem Orientierungswert (§ 111 BetrVG) */
      staffReduction: countStaffReduction(diff.findings, istTree),
      /** Stellen im SOLL mit freier Kapazität (vakant oder Teilvakanz): Ziele für Personen aus dem Pool */
      vacancies: [...sollById.values()].filter((node) => occupancyOf(node).remainingFte > 0),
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
      /** Die Texte eines Prüfpunkts entstehen erst bei der Anzeige in der Sprache der Oberfläche, nicht in dieser Auswertung. */
      describe: (finding: DiffFinding, language: Locale) => describeFinding(finding, istById, sollById, language),
    }
  }, [istTree, sollTree, poolPersons])

  /**
   * Prüfhinweise in der Sprache der Oberfläche: Kompetenzordnung, Regelungsabrede (OBS) und Weiterbeschäftigung. Sie hängen an
   * der Sprache und nicht an der aufwendigen Auswertung in `view`: Ein Wechsel der Sprache rechnet `analyzeDiff` nicht neu.
   */
  const checks = useMemo(() => {
    if (!istTree || !sollTree || !view) return null
    /** Befunde zur Kompetenzordnung im BR-Bereich: nur Anzeige, sie sperren weder Bearbeiten noch Exporte */
    const governance = checkGovernance(istTree, sollTree, locale).filter((finding) => finding.brRelevant)
    return {
      governance,
      governanceByNode: groupGovernanceByNode(governance),
      /** Konflikte mit der Konzern-Regelungsabrede: gelten unabhängig von der BR-Zuständigkeit der betroffenen Stelle */
      obsConflicts: analyzeObsConflicts(sollTree, locale),
      /** Personen im Pool und unbesetzte Stellen im SOLL zugleich: Weiterbeschäftigung prüfen */
      continuedEmployment: checkContinuedEmployment(view.diff.findings, sollTree, locale),
    }
  }, [istTree, sollTree, view, locale])

  /**
   * Zustimmungspflichtige Maßnahmen (§ 99 BetrVG) im BR-Bereich in der Nummerierung der Beschlussvorlage, für die Beschlussfassung.
   * Die Texte der Fälle stehen in der Sprache der Oberfläche; die Beschlussvorlage erzeugt ihre eigene, deutsche Liste (`exportData`).
   */
  const consentCases = useMemo(
    () => (istTree && sollTree && view ? listConsentCases(istTree, sollTree, view.diff, undefined, locale) : []),
    [istTree, sollTree, view, locale],
  )

  /** Mögliche Zielstellen beim neuen Arbeitgeber für Pool 2: Stellen des IST, die es im SOLL nicht mehr gibt */
  const poolTargets = useMemo(
    () =>
      view
        ? [...view.istById.values()]
            .filter((node) => !view.sollById.has(node.id))
            .map(
              (node): PoolTarget => ({
                id: node.id,
                label: `${nodeLabelWithNumber(node, locale)}${node.grade === null ? '' : ` · ${shortGrade(node.grade, locale)}`} · ${node.location}`,
              }),
            )
        : [],
    [view, locale],
  )

  /**
   * Käufer-Niederlassung im Aufbau (leeres IST): ein Pool „Übergang ohne Stelle (§ 613a BGB) – Zuordnung offen“. Den Stand des
   * Übergangs (Unterrichtung, Widerspruchsfrist, Widerspruch) pflegt die Bank SE; die Käufer-Niederlassung zeigt ihn an ihren
   * Besetzungsvorschlägen und im Pool an und sperrt Personen mit Widerspruch.
   */
  const acquirer = isAcquirerBuildUp(entity, board)
  const bankPool = boards.bank?.sollPool
  /** Heutiges Datum (ISO): Grundlage der Widerspruchsfrist (§ 613a Abs. 6 BGB) */
  const isoToday = todayIso()
  /** Stand des Übergangs der Person nach den Angaben der Bank SE; `fallback` ist ihr Pool-Eintrag bei der Käufer-Niederlassung */
  const transferStatusView = (person: PositionOccupant | PoolPerson, fallback?: PoolPerson) =>
    describeTransferStatus(transferStatusIn(bankPool ?? [], person), isoToday, locale, fallback)
  const acquirerPool: AcquirerPool | undefined = acquirer
    ? { statusOf: (person) => transferStatusView(person, person) }
    : undefined
  /** Zusatz zur Meldung nach einer Zuordnung bei der Käufer-Niederlassung: vorläufig, solange der Übergang offen ist */
  const provisionalNote = (person: PositionOccupant | PoolPerson) =>
    entity === 'buyer' ? describeProvisional(poolPersonLabel(person), transferStatusIn(bankPool ?? [], person), isoToday, locale) : ''

  /** Stellen mit Prüfpunkt bzw. Befund: Grundlage der Filtermodi und von „Nur geänderte Äste aufklappen“ */
  const filterFacts = useMemo(
    () =>
      view &&
      checks && {
        changedIds: changedNodeIds(view.istFindings, view.sollFindings),
        conflictIds: conflictNodeIds(checks.governanceByNode, checks.obsConflicts),
      },
    [view, checks],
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
    const path = focus === null ? NO_NODES : pathTo(view.sollById.has(focus) ? view.sollById : view.istById, focus)
    return {
      focus,
      ist,
      soll,
      istFilter: filterTree(ist, filter, { ...filterFacts, departments: view.istDepartments }),
      sollFilter: filterTree(soll, filter, { ...filterFacts, departments: view.sollDepartments }),
      istTotal: flattenTree(ist).length,
      sollTotal: flattenTree(soll).length,
      /** Die Stellen vom obersten Ast bis zur fokussierten Stelle; ihre Bezeichnungen stehen in `focusTexts` */
      focusNodes: path,
    }
  }, [istTree, sollTree, view, filterFacts, focusId, filter])

  /** Bezeichnungen des Fokus in der Sprache der Oberfläche (eine Stelle ohne Bezeichnung nennt Kennung und ein Wort) */
  const untitledPosition = t.findings.labels.position
  const focusTexts = useMemo(() => {
    const path = shown?.focusNodes ?? NO_NODES
    return {
      label: path.length > 0 ? positionTitle(path[path.length - 1], untitledPosition) : '',
      path: path.map(
        (node): FocusCrumb => ({
          id: node.id,
          label: node.department.trim() || node.title.trim() || node.id,
          title: positionTitle(node, untitledPosition),
        }),
      ),
    }
  }, [shown?.focusNodes, untitledPosition])

  /**
   * Der Datenstand der aktiven Gesellschaft für Zerlegen, Zusammenführen, Teil-XML und den Übergangs-Export; eine geöffnete
   * Teil-XML behält ihren Umfang. „XML speichern“ sichert dagegen das ganze Projekt (`projectXmlState`).
   */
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

  /** Der Datenstand der Bank SE, auch wenn die Käufer-Niederlassung aktiv ist: Grundlage der Käufer-Niederlassung (Ableitung aus dem Plan) */
  const bankBoard = boards.bank
  const bankMeta = metas.bank
  const bankState = useMemo(() => (bankBoard ? entityState(bankBoard, bankMeta) : null), [bankBoard, bankMeta])

  /** Bilanz, Köpfe sowie veraltete Funktionsblöcke des TOM */
  const tomView = useMemo(() => {
    if (!istTree || !capabilities) return null
    const heads = capabilityHeads(istTree, capabilities)
    const summary = summarizeTom(capabilities, heads)
    const unbalanced = new Set(summary.unbalancedIds)
    return {
      summary,
      heads,
      unbalancedNames: capabilities.filter(({ id }) => unbalanced.has(id)).map(({ id, name }) => name.trim() || id),
      staleIds: new Set(staleCapabilityIds(istTree, capabilities)),
    }
  }, [istTree, capabilities])

  /** Hinweis zu Betriebsänderung und Sozialplan in der Sprache der Oberfläche (die Beschlussvorlage erzeugt ihn selbst, deutsch) */
  const tomAlertNote = useMemo(() => (tomView ? tomAlert(tomView.summary, locale) : null), [tomView, locale])

  /** Standard-Laufzeit des TSA im TOM: der Parameter des aktiven Szenarios, sonst 36 Monate */
  const defaultTsaMonths = board ? defaultTsaMonthsOf(board) : DEFAULT_TSA_MONTHS
  /**
   * TSA-Lebenszyklus und Funktionsbilanz (Mindestbedarf, Lücken am Tag 1 und nach dem TSA-Ende) des TOM. Nur der Reiter
   * „TOM-Designer“ zeigt sie; die Texte der Bilanz entstehen beim Berechnen, deshalb hängt sie an der Sprache.
   */
  const tomBalances = useMemo(
    () =>
      tab === 'tom' && capabilities
        ? {
            tsaOverview: computeTsaOverview(capabilities, { defaultMonths: defaultTsaMonths }),
            functionBalance: calculateFunctionBalance(capabilities, locale),
          }
        : null,
    [tab, capabilities, defaultTsaMonths, locale],
  )

  /**
   * Angaben der Sitzungsdaten der Bank SE zum Übergangsmandat (Stichtag, Wahlvorstand bestellt, Mandat verlängert): Die
   * Auswertungen des Cockpits hängen nur daran, nicht an Titel, Datum oder Tagesordnungspunkt der Sitzung.
   */
  const { transferDate, electionCommitteeAppointed, mandateExtended } = bankMeta
  const mandateMeta = useMemo<MandateFields>(
    () => ({ transferDate, electionCommitteeAppointed, mandateExtended }),
    [transferDate, electionCommitteeAppointed, mandateExtended],
  )
  /** Fristenwächter für den Umschalter der Gesellschaften: billig und deshalb stets berechnet; das Cockpit rechnet erst im aktiven Reiter */
  const mandate = useMemo(() => calculateMandateTracker(mandateMeta, todayIso(), locale), [mandateMeta, locale])

  /**
   * Auswertung des Cockpits: die drei Bilanzen mit dem TSA-Lebenszyklus, der Fristenwächter und die Käufer-Niederlassung. Sie
   * gilt für das Projekt (Bank SE und Käufer-Niederlassung), nicht für die aktive Gesellschaft, rechnet nur im aktiven Reiter
   * „Restrukturierungs-Cockpit“ und folgt der Sprache (die Hinweise der Bilanzen entstehen beim Berechnen).
   */
  const buyerBoard = boards.buyer
  const cockpit = useMemo(
    () =>
      tab === 'cockpit'
        ? evaluateCockpit({ bank: bankBoard, buyer: buyerBoard }, mandateMeta, todayIso(), locale)
        : null,
    [tab, bankBoard, buyerBoard, mandateMeta, locale],
  )

  /**
   * Daten des Organisationsexplorers im Cockpit (er zeigt immer die Bank SE): Triage der Einheiten ohne Angaben zu entfallenen
   * Stellen, die Abteilungen beider Bäume und die Frage, ob sich der Perimeter ins TOM übernehmen lässt (triagierte Einheiten
   * und Funktionsblöcke mit Quellstellen).
   */
  const bankIst = bankBoard?.ist
  const bankSoll = bankBoard?.soll
  const bankTags = bankBoard?.unitTags
  const bankTom = bankBoard?.tom
  const explorerData = useMemo(() => {
    if (tab !== 'cockpit' || !bankIst || !bankSoll) return null
    const tags = pruneUnitTags(bankTags ?? {}, bankIst)
    return {
      tags,
      istDepartments: effectiveDepartments(bankIst),
      sollDepartments: effectiveDepartments(bankSoll),
      canSeedTom: Object.keys(tags).length > 0 && (bankTom ?? []).some((capability) => capability.sourceNodeIds.length > 0),
    }
  }, [tab, bankIst, bankSoll, bankTags, bankTom])

  /**
   * Vergleich zweier Szenarien der Bank SE für Szenario-Leiste und Szenario-Vergleich. Die Funktion wechselt mit dem Board und
   * der Sprache; so rechnen die Anzeigen nach jeder Änderung und jedem Sprachwechsel neu.
   */
  const compareScenarioPair = useCallback(
    (aId: string, bId: string) => (bankBoard ? compareScenariosOf(bankBoard, aId, bId, locale) : null),
    [bankBoard, locale],
  )

  const confirmDiscard = () => !dirty || window.confirm(texts.confirms.discard)

  /** Hängt den Hinweis zur großen Organisation an eine Meldung an: Deren Bäume sind nach dem Laden zunächst nur zum Teil aufgeklappt. */
  const withLargeNotice = (text: string, large: boolean) => (large ? `${text} ${texts.notices.largeTree}` : text)

  /**
   * Meldung zu einem Fehler aus einer Datei oder einer Prüfung: Deren `Error.message` ist deutsch (siehe `errors.withOriginal`);
   * ohne Fehlerobjekt steht nur der Satz der Aktion.
   */
  const failureText = (error: unknown, action: string) =>
    error instanceof Error ? texts.errors.withOriginal(action, error.message) : action

  /**
   * Setzt zurück, was zur angezeigten Organisation gehört: Änderungsergebnis des TOM, Editoren und Rückfragen, gezogene Kacheln,
   * Suche und Filter, Fokus, zugeklappte Äste und die Dialoge zum Zerlegen, Zusammenführen und Übergangs-Export. Gibt an, ob die
   * Organisation so groß ist, dass die Bäume zunächst nur zum Teil aufgeklappt sind.
   */
  const resetView = (ist: OrgTree, soll: OrgTree): boolean => {
    const istClosed = initialCollapsed(ist)
    const sollClosed = initialCollapsed(soll)
    setApplied(null)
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
    setMergeFiles(null)
    setSplitOpen(false)
    setCarveOutOpen(false)
    return istClosed.size > 0 || sollClosed.size > 0
  }

  /**
   * Öffnet eine Organisation als neues Projekt: Sie wird die Bank SE; eine bisherige Käufer-Niederlassung entfällt, es sei denn,
   * `buyer` bringt eine mit (aus der Datei). `extras` sind die Angaben des Cockpits (Szenarien, Einheiten, Ausscheiden). Gibt an,
   * ob die Organisation so groß ist, dass die Bäume zunächst nur zum Teil aufgeklappt sind.
   */
  const openBoard = (
    ist: OrgTree,
    soll: OrgTree,
    nextMeta: MeetingMeta,
    sollPool: readonly PoolPerson[] = [],
    tom: readonly TomCapability[] = [],
    scope: XmlScope | null = null,
    decisions?: DecisionMap,
    extras?: BoardExtras,
    buyer?: EntityBoard,
  ): boolean => {
    const next = createBoard(ist, soll, sollPool, tom, decisions, extras)
    const nextBoards: PerEntity<Board | null> = { bank: next, buyer: buyer?.board ?? null }
    const nextMetas: PerEntity<MeetingMeta> = { bank: nextMeta, buyer: buyer?.meta ?? EMPTY_META }
    setBoards(nextBoards)
    setMetas(nextMetas)
    setSaved(markSaved(NO_SAVED, nextBoards, nextMetas, ['bank', 'buyer']))
    setEntity('bank')
    setTab('org')
    setProject((count) => count + 1)
    setBankScope(scope)
    setCarveOutMode('export')
    setInputOpen(false)
    return resetView(ist, soll)
  }

  /**
   * Wechselt die Gesellschaft, die die Reiter zeigen und bearbeiten. Der Reiter bleibt; was zur angezeigten Organisation gehört
   * (Suche, Fokus, zugeklappte Äste, offene Editoren und Dialoge), beginnt wie nach dem Öffnen neu. Zur Käufer-Niederlassung
   * lässt sich nur wechseln, wenn es sie gibt.
   */
  const switchEntity = (next: Entity) => {
    const target = boards[next]
    if (next === entity || target === null) return
    setEntity(next)
    resetView(target.ist, target.soll)
  }

  const loadIst = () => {
    const result = parseQuickInput(inputText, locale)
    setInputIssues(result.issues)
    if (result.issues.length > 0 || !confirmDiscard()) return
    const large = openBoard(result.tree, result.tree, bankMeta)
    const loaded = withLargeNotice(texts.notices.istLoaded(flattenTree(result.tree).length), large)
    setNotice(
      result.warnings.length === 0
        ? { kind: 'success', text: loaded }
        : { kind: 'warning', text: texts.notices.check(loaded, summarizeWarnings(result.warnings, locale)) },
    )
  }

  const startEmpty = () => {
    if (!confirmDiscard()) return
    openBoard([], [], bankMeta)
    setInputIssues([])
    setNotice({ kind: 'success', text: texts.notices.emptyCreated })
  }

  /**
   * HR-Rücklauf: Die von Human Resources bearbeitete Datei „CSV: Alle Daten für HR“ wird der neue SOLL-Stand (und
   * Mitarbeiter-Pool); das IST bleibt unverändert. Ein einziger Schritt für „Rückgängig“. Ohne Spalte „Zustand“ gilt die
   * ganze Eingabe als neues SOLL. Bei der Käufer-Niederlassung im Aufbau ist jede Person im Pool im Übergang.
   */
  const loadSollReturn = () => {
    if (!board || !view) return
    const result = parseSollReturnInput(inputText, { existingPool: board.sollPool, locale })
    setInputIssues(result.issues)
    if (result.issues.length > 0) return

    const returnedPool = result.pool && acquirer ? normalizeAcquirerPool(result.pool) : result.pool
    const next = replaceSoll(board, result.soll, returnedPool)
    if (next === board) {
      setNotice({ kind: 'success', text: texts.notices.returnSame })
      return
    }
    if (!view.planEqual && !window.confirm(texts.confirms.replaceReturn(board.sollPool.length > 0))) return

    setBoard(next)
    const positions = flattenTree(result.soll)
    const { counts } = result
    const istIds = new Set(flattenTree(board.ist).map((node) => node.id))
    const placed = (result.pool?.length ?? board.sollPool.length) - next.sollPool.length
    const extra: string[] = []
    if (istIds.size > 0 && !positions.some((node) => istIds.has(node.id))) extra.push(texts.notices.returnNoKnownIds)
    if (placed > 0) extra.push(texts.notices.returnPlaced(placed))
    const hints = [...extra, ...(result.warnings.length > 0 ? [summarizeWarnings(result.warnings, locale)] : [])]
    const loaded = texts.notices.returnLoaded(
      positions.length,
      positions.filter(isVacant).length,
      counts ? texts.notices.returnCounts(counts.pool1, counts.pool2, counts.ist + counts.removed) : '',
    )
    setNotice(
      hints.length === 0
        ? { kind: 'success', text: loaded }
        : { kind: 'warning', text: texts.notices.check(loaded, hints.join(' ')) },
    )
    setInputOpen(false)
  }

  /**
   * Das Beispiel „PWM“ landet als Text im Eingabefeld, die Musterfälle öffnen sofort eine vollständige Sitzung. Der Musterfall mit
   * TSA kommt fertig geplant (SOLL mit Pool 1 und Pool 2, TOM, Szenario, Einheiten, Ausscheiden, Stichtag) und öffnet wie eine
   * XML-Datei des ganzen Projekts; danach steht das Restrukturierungs-Cockpit vorn.
   */
  const loadSample = (id: SampleId) => {
    if (id === 'pwm') {
      setInputText(SAMPLE_QUICK_INPUT)
      setInputIssues([])
      return
    }
    if (!confirmDiscard()) return
    const sample = id === 'tsaBank' ? SAMPLE_TSA_BANK : id === 'partTimeBank' ? SAMPLE_PART_TIME_BANK : SAMPLE_HYBRID_BANK
    const { ist, tom } = sample
    const planned = sample.soll !== undefined
    openBoard(
      ist,
      sample.soll ?? ist,
      sampleMeta(sample, todayIso()),
      sample.sollPool ?? [],
      tom,
      null,
      undefined,
      boardExtrasOf(sample),
    )
    setTab(planned ? 'cockpit' : 'tom')
    setInputIssues([])
    const positions = flattenTree(ist).length
    const heads = flattenTree(ist).reduce((sum, node) => sum + getNodeOccupants(node).length, 0)
    setNotice({
      kind: 'success',
      text: planned
        ? texts.notices.sampleLoadedCockpit(positions, heads, tom.length, t.tabs.cockpit)
        : texts.notices.sampleLoaded(positions, heads, tom.length, t.tom.apply.button.label),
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
      // Eine XML-Datei kann das ganze Projekt enthalten: die Angaben des Cockpits der Bank SE und die Käufer-Niederlassung.
      const large = openBoard(
        imported.ist,
        imported.soll,
        imported.meta,
        imported.sollPool,
        imported.tom,
        scope,
        imported.decisions,
        boardExtrasOf(imported),
        imported.buyer && entityFromState(imported.buyer),
      )
      const withBuyer = (text: string) => (imported.buyer ? `${text} ${texts.notices.includesBuyer}` : text)
      setInputIssues([])
      if (carveOut) {
        const positions = flattenTree(imported.soll)
        const proposals = positions.reduce((sum, node) => sum + (node.suggestedOccupants?.length ?? 0), 0)
        setNotice({
          kind: 'success',
          text: withLargeNotice(
            texts.notices.openedCarveOut(
              file.name,
              positions.length,
              positions.filter(isVacant).length,
              proposals,
              imported.sollPool.length,
              imported.tom.length,
              Boolean(imported.meta.transitionMandate),
            ),
            large,
          ),
        })
        return
      }
      setNotice(
        scope
          ? { kind: 'warning', text: withLargeNotice(withBuyer(texts.notices.openedPartial(file.name, scope.rootId ?? '')), large) }
          : { kind: 'success', text: withLargeNotice(withBuyer(texts.notices.openedFile(file.name)), large) },
      )
    } catch (error) {
      setNotice({ kind: 'error', text: failureText(error, texts.errors.readFile) })
    }
  }

  /**
   * Rückmeldung nach einer Änderung des SOLL: die Meldung zur Aktion und, wenn die Strukturrolle einer Stelle dadurch
   * nicht zur neuen Führungsebene passt, der Hinweis darauf. Die Rolle bleibt dabei unverändert, der Befund sichtbar;
   * gesperrt wird nichts.
   */
  const announce = (before: Board, after: Board, message?: string) => {
    if (introducesLevelMisfit(before.ist, before.soll, after.soll)) {
      const misfit = levelMisfitNotice(locale)
      setNotice({ kind: 'warning', text: message ? `${message} ${misfit}` : misfit })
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
        text: texts.notices.istNotFollowed(localizeBuildIssue(result.issues[0].message, locale)),
      })
    }
  }

  const changeTree = (side: Side, update: (tree: OrgTree) => OrgTree) =>
    side === 'ist' ? changeIst(update) : changeSoll(update)

  /**
   * Nimmt die letzte Änderung der Gesellschaft `target` zurück bzw. stellt sie wieder her (jede Gesellschaft hat ihren eigenen
   * Verlauf). Eine Aktion, die beide Gesellschaften geändert hat (Widerspruch nach § 613a Abs. 6 BGB), ist ein Schritt für beide.
   */
  const undoOn = (target: Entity) => setBoards((current) => undoProject(current, target))
  const redoOn = (target: Entity) => setBoards((current) => redoProject(current, target))
  const undo = () => undoOn(entity)
  const redo = () => redoOn(entity)

  /**
   * Tastenkürzel: Strg+Z (Rückgängig), Strg+Y bzw. Strg+Umschalt+Z (Wiederholen) und Strg+F (Suchfeld über den Bäumen). In
   * Eingabefeldern und bei geöffnetem Dialog bleiben sie dem Browser, denn dort gilt Rückgängig für den Text. Rückgängig und
   * Wiederholen wirken auf die aktive Gesellschaft; im Cockpit auf die Bank SE, denn dort ändern alle Eingaben deren Board.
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
    const target = tab === 'cockpit' ? 'bank' : entity
    if (action === 'undo') undoOn(target)
    else redoOn(target)
  })

  useEffect(() => {
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  const transferIstToSoll = () => {
    if (!board || (sameTree(board.ist, board.soll) && board.sollPool.length === 0)) return
    if (!window.confirm(texts.confirms.copyIstToSoll(board.sollPool.length > 0, hasDecisions(board.decisions)))) return
    setBoard(copyIstToSoll(board))
    setNotice({ kind: 'success', text: texts.notices.sollEqualsIst })
  }

  const adoptSollAsBaseline = () => {
    if (!board || sameTree(board.ist, clearAllSuggestions(board.soll))) return
    const question = texts.confirms.adoptSoll(
      activeDirty,
      board.sollPool.length > 0,
      board.tom.length > 0,
      hasDecisions(board.decisions),
    )
    if (!window.confirm(question)) return
    setBoard(adoptSollAsIst(board))
    setNotice({ kind: 'success', text: texts.notices.sollAdopted })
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
    const derived = reverseEngineerTom(board.ist, locale)
    if (derived.length === 0) {
      setNotice({ kind: 'warning', text: texts.notices.deriveNone })
      return
    }
    if (board.tom.length > 0 && !window.confirm(texts.confirms.deriveTom)) return
    changeTom(() => derived)
    setNotice({
      kind: 'success',
      text: texts.notices.derived(derived.length, formatFteFor(summarizeTom(derived).istFte, locale)),
    })
  }

  const addCapability = () => changeTom((capabilities) => [...capabilities, newCapability(capabilities, locale)])

  const editCapability = (id: string, edit: TomCapabilityEdit, field: keyof TomCapabilityEdit) =>
    changeTom((capabilities) => updateCapability(capabilities, id, edit), `${id}:${field}`)

  const removeCapability = (id: string) =>
    changeTom((capabilities) => capabilities.filter((capability) => capability.id !== id))

  /** Ersetzt SOLL-Organisation und Mitarbeiter-Pool durch den aus dem TOM abgeleiteten Stand. */
  const applyTomPlan = (mode: TomApplyMode, keepLeaders: boolean) => {
    if (!board || !view) return
    if (!view.planEqual && !window.confirm(texts.confirms.applyTom(board.sollPool.length > 0))) return
    try {
      // Die Hinweise des Ergebnisses entstehen in der Sprache, die jetzt gilt, und bleiben danach unverändert stehen.
      const { board: next, result } = applyTom(board, { mode, keepLeaders, locale })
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
      setNotice({ kind: 'error', text: failureText(error, texts.errors.applyTom) })
    }
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Restrukturierungs-Cockpit (Projektebene): Angaben, die zur Bank SE gehören und über beide Gesellschaften hinweg gelten.
  // Sie wirken stets auf das Board bzw. die Sitzungsdaten der Bank SE, auch wenn die Käufer-Niederlassung aktiv ist.

  /** Ändert das Board der Bank SE, unabhängig von der aktiven Gesellschaft; die Funktion bekommt den Stand beim Anwenden. */
  const changeBank = (update: (bank: Board) => Board) =>
    setBoards((current) => updateEntity(current, 'bank', (bank) => (bank ? update(bank) : bank)))

  /**
   * Angaben zum Übergangsmandat des Projekts (Stichtag Day 1, Wahlvorstand bestellt, Mandat verlängert): Sie stehen in den
   * Sitzungsdaten der Bank SE. Ein leerer Wert (kein Datum, kein Haken) entfernt die Angabe wie beim Kennzeichen „Übergangsmandat“.
   */
  const changeMandate = (patch: MandatePatch) =>
    setMetas((current) => {
      const next = applyMandatePatch(current.bank, patch)
      return next === current.bank ? current : { ...current, bank: next }
    })

  /** Erfasst eine Person als geordnet ausscheidend (Rente, Altersteilzeit, Aufhebungsvertrag …): der vierte Zustand der Personenbilanz. */
  const addDeparture = (departure: Departure) => changeBank((bank) => recordDeparture(bank, departure))

  /** Ändert Grund oder Anmerkung eines erfassten Ausscheidens; `index` ist die Stelle in der Liste des Boards. */
  const changeDeparture = (index: number, patch: Partial<Departure>) =>
    changeBank((bank) => updateDeparture(bank, index, patch))

  const deleteDeparture = (index: number) => changeBank((bank) => removeDeparture(bank, index))

  /**
   * Setzt Triage (Perimeter) und/oder Reifegrad der Einheiten `ids` im IST der Bank SE; `null` löscht die eigene Angabe. Ein
   * Schritt für „Rückgängig“; Angaben zu Stellen, die keine Einheit sind, entfallen dabei (siehe `tagUnits`).
   */
  const changeUnitTags = (ids: readonly string[], patch: UnitTagPatch) =>
    changeBank((bank) => tagUnits(bank, ids, patch))

  /**
   * „Perimeter in TOM übernehmen“: belegt Verbleib, Übergang und Abbau der Funktionsblöcke der Bank SE aus der Triage vor
   * (siehe `seedTomFromPerimeter`), ein Schritt für „Rückgängig“. Die Meldung nennt, wie viele Funktionsblöcke sich geändert
   * haben und wie viele sich nicht übernehmen ließen.
   */
  const seedTom = () => {
    const bank = boards.bank
    if (!bank) return
    const { board: seeded, changed, skipped } = seedTomFromTags(bank)
    if (changed === 0) {
      setNotice({ kind: skipped > 0 ? 'warning' : 'success', text: texts.notices.tomSeedNothing(skipped) })
      return
    }
    changeBank(() => seeded)
    setNotice({ kind: skipped > 0 ? 'warning' : 'success', text: texts.notices.tomSeeded(changed, skipped) })
  }

  /**
   * Szenarien der Bank SE (TOM-Varianten, z. B. Management-Plan und BR-Gegenentwurf): Sie entstehen nur auf ausdrücklichen
   * Wunsch. Gibt es noch keines, legt `createScenario` zuerst den „Management-Plan“ aus dem TOM an. Jede Aktion ist ein Schritt
   * für „Rückgängig“; das SOLL bleibt dabei unverändert und folgt dem TOM erst mit „In SOLL-Organisation & Pool überführen“.
   */
  const createScenario = (init: ScenarioInit = {}) => {
    const today = todayIso()
    changeBank((bank) => addScenario(bank, init, today, locale))
  }

  const activateScenario = (id: string) => changeBank((bank) => switchScenario(bank, id))

  const changeScenario = (id: string, patch: ScenarioPatch, coalesceKey?: string) =>
    changeBank((bank) => updateScenario(bank, id, patch, coalesceKey))

  const deleteScenario = (id: string) => changeBank((bank) => removeScenario(bank, id))

  /**
   * Daten der Exporte: der Gesamtstand oder – wenn unter einem Fokus „Fokus-Ausschnitt“ gewählt ist – nur der Teilbaum.
   * Im Ausschnitt rechnen die Prüfpunkte nur über den Teilbaum, und der Titel trägt den Zusatz „Ausschnitt“. Die Exporte gelten
   * für die aktive Gesellschaft: Beschlussvorlage 1 für die Bank SE, Beschlussvorlage 2 für die Käufer-Niederlassung. Mit
   * `forEntity` entsteht der Gesamtstand dieser Gesellschaft, auch wenn sie nicht aktiv ist (Fokus und Ausschnitt gehören zur
   * aktiven). `cockpit` sind die Auswertungen des Abschnitts „Bilanzen & TSA-Restrukturierung“ der Beschlussvorlage; sie
   * gelten für den ganzen Datenstand und fehlen daher im Ausschnitt und bei einer geöffneten Teil-XML.
   */
  const exportData = (forEntity?: Entity) => {
    const target = forEntity ?? entity
    const targetBoard = boards[target]
    if (!targetBoard || !view || !masterState) return null
    const targetMeta = metas[target]
    const focus = forEntity === undefined && exportScope === 'focus' ? (shown?.focus ?? null) : null
    if (focus === null) {
      return {
        ist: targetBoard.ist,
        soll: targetBoard.soll,
        diff: target === entity ? view.diff : analyzeDiff(targetBoard.ist, targetBoard.soll, targetBoard.sollPool),
        meta: targetMeta,
        tom: targetBoard.tom,
        decisions: targetBoard.decisions,
        cockpit: bankScope === null ? cockpitDocumentData(boards, bankMeta, target, todayIso()) : undefined,
        excerpt: false,
        focus: null,
      }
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
      // Der Ausschnitt trägt nur die Beschlüsse zu seinen eigenen Maßnahmen, nicht die zu Personen anderer Bereiche; die Schlüssel
      // der Fälle sind sprachunabhängig.
      decisions: decisionsFor(
        targetBoard.decisions,
        listConsentCases(state.ist, state.soll, diff).map((item) => item.key),
      ),
      cockpit: undefined,
      excerpt: true,
      focus,
    }
  }

  /** Beschlussvorlage zum aktuellen Stand bzw. Ausschnitt (mit `forEntity`: zum Gesamtstand dieser Gesellschaft); null, solange keine Organisation geladen ist. */
  const currentDocument = (forEntity?: Entity) => {
    const data = exportData(forEntity)
    if (!data) return null
    return {
      markdown: exportToMeetingMarkdown(data.ist, data.soll, data.diff, {
        meta: data.meta,
        tom: data.tom,
        decisions: data.decisions,
        cockpit: data.cockpit,
      }),
      meta: data.meta,
      excerpt: data.excerpt,
    }
  }

  /** Druckvorschau der Beschlussvorlage der aktiven Gesellschaft (unter einem Fokus mit „Fokus-Ausschnitt“ nur der Teilbaum). */
  const openPreview = () => {
    const doc = currentDocument()
    setPreview(doc && { markdown: doc.markdown, meta })
  }

  /** Druckvorschau der Beschlussvorlage 1 (Bank SE) bzw. 2 (Käufer-Niederlassung), ohne die aktive Gesellschaft zu wechseln. */
  const openDocument = (target: Entity) => {
    const doc = currentDocument(target)
    if (doc) setPreview({ markdown: doc.markdown, meta: metas[target] })
  }

  /** Hält den jetzigen Stand der genannten Gesellschaften als gesichert fest (Aufruf im Ereignis, in dem die Datei entstanden ist). */
  const markAsSaved = (...entities: Entity[]) => setSaved((current) => markSaved(current, boards, metas, entities))

  /** Die Markdown-Datei enthält den Datenstand der aktiven Gesellschaft; nur diese gilt danach als gesichert. */
  const exportMarkdown = () => {
    const doc = currentDocument()
    if (doc === null) return
    const fileName = meetingFileName(doc.meta)
    downloadBlob(fileName, new Blob([doc.markdown], { type: 'text/markdown;charset=utf-8' }))
    if (doc.excerpt) {
      setNotice({ kind: 'success', text: texts.notices.templateExcerptSaved(fileName) })
      return
    }
    markAsSaved(entity)
    setNotice({ kind: 'success', text: texts.notices.templateSaved(fileName) })
  }

  /** Sichert den Fokus-Teilbaum mit Funktionsblöcken und Pool-Personen als Teil-XML; der Gesamtstand gilt dadurch nicht als gesichert. */
  const exportFocusXml = () => {
    const focus = shown?.focus
    if (!masterState || !focus) return
    try {
      // Die Hinweise erscheinen in der Oberfläche und folgen deren Sprache; Datei und Dateiname bleiben deutsch.
      const file = extractPartialXml(masterState, focus, { locale })
      downloadBlob(file.fileName, new Blob([file.xml], { type: 'application/xml;charset=utf-8' }))
      const message = texts.notices.focusXmlSaved(
        file.fileName,
        flattenTree(file.state.soll).length,
        file.state.tom.length,
        file.state.sollPool.length,
      )
      setNotice({
        kind: file.notes.length > 0 ? 'warning' : 'success',
        text: file.notes.length > 0 ? `${message} ${file.notes.join(' ')}` : message,
      })
    } catch (error) {
      console.error(error)
      setNotice({ kind: 'error', text: failureText(error, texts.errors.partialXml) })
    }
  }

  /**
   * Sichert das ganze Projekt lokal als XML-Datei: die Bank SE (IST, SOLL, Pool, TOM, Beschlüsse und die Angaben des Cockpits:
   * Szenarien, Einheiten, Ausscheiden) und, wenn es sie gibt, die Käufer-Niederlassung – auch bei aktiver Käufer-Niederlassung.
   * Danach gelten beide Gesellschaften als gesichert. Unter einem Fokus sichert es auf Wunsch nur den Ausschnitt der aktiven.
   */
  const exportXml = () => {
    if (!board || !masterState) return
    if (exportScope === 'focus' && shown?.focus) {
      exportFocusXml()
      return
    }
    try {
      const project = projectXmlState(boards, metas, bankScope)
      if (project === null) return
      const fileName = bankScope ? partialFileName(project) : xmlFileName(bankMeta)
      const xml = exportToXml(project)
      downloadBlob(fileName, new Blob([xml], { type: 'application/xml;charset=utf-8' }))
      markAsSaved('bank', 'buyer')
      const message = texts.notices.xmlSaved(fileName)
      setNotice({ kind: 'success', text: project.buyer ? `${message} ${texts.notices.includesBuyer}` : message })
    } catch (error) {
      console.error(error)
      setNotice({ kind: 'error', text: texts.errors.xml })
    }
  }

  /**
   * Alle Daten als CSV für Human Resources / Excel (Stellen, Besetzungen, beide Pools, Befunde). Unter einem Fokus mit
   * „Fokus-Ausschnitt“ enthält die Datei nur den Teilbaum, sonst den Gesamtstand; die Prüfpunkte gelten für genau diesen Stand.
   */
  const exportCsvData = () => {
    const data = exportData()
    if (!data || !board) return
    try {
      // HR erhält die Befunde zur Kompetenzordnung für alle Standorte; die außerhalb der BR-Zuständigkeit sind in der Datei
      // gekennzeichnet (wie die Befunde zum Gesetz), die Oberfläche zeigt nur die im Zuständigkeitsbereich.
      const governance = checkGovernance(data.ist, data.soll)
      // Perimeter, Reifegrad und TSA je Stelle stehen nur in der Datei, wenn das Projekt solche Angaben hat (sonst wie bisher).
      const csv = exportOrgToCsv(
        { ist: data.ist, soll: data.soll, sollPool: data.diff.pool },
        data.diff,
        governance,
        csvCockpitOptions(board, data.focus),
      )
      const fileName = csvFileName('daten', data.meta)
      downloadBlob(fileName, new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      // Kopfzeile und abschließender Zeilenumbruch gehören nicht zu den Datenzeilen.
      const rows = csv.split('\r\n').length - 2
      setNotice({ kind: 'success', text: texts.notices.csvSaved(fileName, rows, data.excerpt) })
    } catch (error) {
      console.error(error)
      setNotice({ kind: 'error', text: texts.errors.csv })
    }
  }

  /** TOM-Bilanz als CSV: je Funktionsblock IST, Verbleib, Übergang, Abbau und Aufbau, dazu eine Summenzeile. */
  const exportCsvTom = () => {
    const data = exportData()
    if (!data || !board) return
    if (data.tom.length === 0) {
      setNotice({ kind: 'warning', text: texts.notices.csvTomEmpty })
      return
    }
    try {
      const heads = capabilityHeads(data.ist, data.tom)
      // Mit Szenarien nennt die Datei das aktive Szenario; ohne Szenarien und ohne TSA bleibt sie wie bisher.
      const csv = exportTomToCsv(data.tom, summarizeTom(data.tom, heads), heads, tomCsvOptions(board))
      const fileName = csvFileName('tom', data.meta)
      downloadBlob(fileName, new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      setNotice({ kind: 'success', text: texts.notices.csvTomSaved(fileName, data.tom.length) })
    } catch (error) {
      console.error(error)
      setNotice({ kind: 'error', text: texts.errors.csvTom })
    }
  }

  /**
   * Der Dialog der Übergangs-Einstellungen ist zugleich der der Käufer-Niederlassung: Je nach Anlass (`mode`) speichert er den
   * Übergangs-Export der aktiven Gesellschaft oder leitet die Käufer-Niederlassung aus dem Plan der Bank SE ab.
   */
  const openCarveOut = (mode: 'export' | 'buyer') => {
    setCarveOutMode(mode)
    setCarveOutOpen(true)
  }

  /**
   * Übergangs-Export für den neuen Arbeitgeber (§ 613a BGB, § 21a BetrVG): speichert die übertragenen Stellen samt
   * Besetzungsvorschlägen, Pool 2 und Ziel-TOM als eigenen Datenstand mit leerem IST. Der aktuelle Stand bleibt unverändert.
   * Im Anlass „Käufer-Niederlassung“ entsteht stattdessen das Board der Käufer-Niederlassung (`createBuyerBoard`).
   */
  const confirmCarveOut = (options: CarveOutOptions) => {
    setCarveOutOpen(false)
    if (carveOutMode === 'buyer') {
      createBuyerBoard(options)
      return
    }
    if (!masterState) return
    try {
      // Die Hinweise erscheinen in der Oberfläche und folgen deren Sprache; Datei und Dateiname bleiben deutsch.
      const file = extractCarveOutXml(masterState, options, { locale })
      downloadBlob(file.fileName, new Blob([file.xml], { type: 'application/xml;charset=utf-8' }))
      const { summary } = file
      const message = texts.notices.carveOutSaved(
        file.fileName,
        summary.positions,
        summary.placedPersons,
        options.occupancyMode === 'assigned',
        summary.poolPersons,
        summary.capabilities,
      )
      setNotice({
        kind: file.notes.length > 0 ? 'warning' : 'success',
        text: file.notes.length > 0 ? `${message} ${file.notes.join(' ')}` : message,
      })
    } catch (error) {
      console.error(error)
      setNotice({ kind: 'error', text: failureText(error, texts.errors.carveOutXml) })
    }
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Käufer-Niederlassung: das zweite Board des Projekts (anlegen, als eigene XML sichern, laden)

  /**
   * Setzt die Käufer-Niederlassung ein (neu angelegt oder aus einer Datei geladen). Sie gilt als ungesichert, bis „XML speichern“
   * das Projekt oder „Käufer-XML exportieren“ sie sichert. Ist sie gerade aktiv, beginnt die Ansicht ihrer Organisation neu.
   */
  const replaceBuyer = (next: EntityBoard) => {
    setBoards((current) => ({ ...current, buyer: next.board }))
    setMetas((current) => ({ ...current, buyer: next.meta }))
    if (entity === 'buyer') resetView(next.board.ist, next.board.soll)
  }

  /**
   * Legt die Käufer-Niederlassung aus dem Plan der Bank SE an (Optionen des Übergangs-Exports, siehe `openCarveOut`): leeres IST,
   * übergehende Stellen im SOLL, Pool 2 und Ziel-TOM; danach ist sie frei bearbeitbar. Die Bank SE bleibt unverändert. Eine
   * vorhandene Käufer-Niederlassung wird erst nach Rückfrage ersetzt: Ihre Eingaben gehen verloren, „Rückgängig“ stellt sie nicht wieder her.
   */
  const createBuyerBoard = (options: CarveOutOptions) => {
    if (!bankState) return
    if (boards.buyer && !window.confirm(texts.confirms.replaceBuyer)) return
    try {
      // Die Hinweise erscheinen in der Oberfläche und folgen deren Sprache; Daten und Sitzungsdaten der Käufer-Niederlassung bleiben deutsch.
      const { board: created, meta: createdMeta, notes, counts } = deriveBuyer(bankState, options, locale)
      replaceBuyer({ board: created, meta: createdMeta })
      const message = texts.notices.buyerCreated(
        counts.positions,
        counts.vacancies,
        counts.proposals,
        counts.poolPersons,
        counts.capabilities,
      )
      setNotice({
        kind: notes.length > 0 ? 'warning' : 'success',
        text: notes.length > 0 ? `${message} ${notes.join(' ')}` : message,
      })
    } catch (error) {
      console.error(error)
      setNotice({ kind: 'error', text: failureText(error, texts.errors.buyerCreate) })
    }
  }

  /**
   * Sichert die Käufer-Niederlassung als eigene XML-Datei im Format des Übergangs-Exports (leeres oder gepflegtes IST, SOLL, Pool,
   * TOM, Beschlüsse); sie lässt sich mit „Käufer-XML laden“ wieder einlesen oder als eigenes Projekt öffnen. Danach gilt die
   * Käufer-Niederlassung als gesichert.
   */
  const exportBuyerXml = () => {
    const buyerBoard = boards.buyer
    if (!buyerBoard) return
    try {
      const buyerMeta = metas.buyer
      const fileName = carveOutFileName(buyerMeta)
      downloadBlob(
        fileName,
        new Blob([exportToXml(buyerXmlState(buyerBoard, buyerMeta))], { type: 'application/xml;charset=utf-8' }),
      )
      markAsSaved('buyer')
      setNotice({ kind: 'success', text: texts.notices.buyerXmlSaved(fileName) })
    } catch (error) {
      console.error(error)
      setNotice({ kind: 'error', text: texts.errors.buyerXml })
    }
  }

  /**
   * Lädt den Datenstand der Käufer-Niederlassung aus einer XML-Datei (Käufer-XML oder Übergangs-Export) und ersetzt damit die
   * Käufer-Niederlassung, nach Rückfrage, wenn es schon eine gibt. Eine darin enthaltene Käufer-Niederlassung und die Angaben
   * des Cockpits der Bank SE (Szenarien, Einheiten, Ausscheiden) bleiben unberücksichtigt; die Meldung weist darauf hin.
   */
  const loadBuyerXml = async (file: File) => {
    if (!bankBoard) return
    try {
      const imported = importFromXml(await file.text())
      if (boards.buyer && !window.confirm(texts.confirms.replaceBuyer)) return
      replaceBuyer(entityFromState(imported))
      const message = texts.notices.buyerLoaded(
        file.name,
        flattenTree(imported.ist).length,
        flattenTree(imported.soll).length,
        imported.sollPool.length,
        imported.tom.length,
      )
      const ignored =
        imported.buyer !== undefined ||
        imported.scenarios !== undefined ||
        imported.unitTags !== undefined ||
        imported.departures !== undefined
      setNotice({
        kind: ignored ? 'warning' : 'success',
        text: ignored ? `${message} ${texts.notices.buyerLoadedIgnored}` : message,
      })
    } catch (error) {
      setNotice({ kind: 'error', text: failureText(error, texts.errors.readFile) })
    }
  }

  const openBuyerFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) await loadBuyerXml(file)
  }

  /** Öffnet die Dateiauswahl für „Käufer-XML laden“ (das Dateifeld ist verborgen, wie die der Kopfzeile). */
  const chooseBuyerFile = () => buyerInputRef.current?.click()

  /**
   * Zeigt die Aufforderung zur internen Stellenausschreibung (§ 93 BetrVG) für die Pflichtfälle der Käufer-Niederlassung im
   * Dokumentenfenster (Markdown aus `buildPostingLetter`; das Schreiben ist deutsch). Ohne Pflichtfälle gibt es kein Schreiben.
   */
  const showPostingLetter = () => {
    const buyerBoard = boards.buyer
    if (!buyerBoard) return
    const posting = buildPostingLetter(buildPostingMonitor(buyerBoard.soll), metas.buyer)
    if (posting === null) {
      setNotice({ kind: 'warning', text: texts.notices.postingNone })
      return
    }
    setLetter(posting.markdown)
  }

  const exportWord = async () => {
    const data = exportData()
    if (!data || wordBusy) return
    setWordBusy(true)
    try {
      // Die Word-Bibliothek ist groß und wird erst beim ersten Export nachgeladen.
      const { downloadWordDocument } = await import('./utils/wordExport.ts')
      const fileName = await downloadWordDocument(
        data.ist,
        data.soll,
        data.diff,
        data.meta,
        data.tom,
        data.decisions,
        data.cockpit,
      )
      setNotice({ kind: 'success', text: texts.notices.wordSaved(fileName) })
    } catch (error) {
      console.error(error)
      setNotice({ kind: 'error', text: texts.errors.word })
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
    const { designApplied, designRemembered, designNotRemembered } = texts.notices
    setNotice({
      kind: remember && !stored ? 'warning' : 'success',
      text: remember ? `${designApplied} ${stored ? designRemembered : designNotRemembered}` : designApplied,
    })
  }

  const resetPptxDesign = () => {
    clearStoredDesign()
    setPptxDesign({ profile: null, remembered: false })
    setDesignOpen(false)
    setNotice({ kind: 'success', text: texts.notices.designReset })
  }

  const exportOutlookDraft = () => {
    const doc = currentDocument()
    if (doc === null) return
    const fileName = downloadOutlookDraft(doc.meta, doc.markdown)
    setNotice({ kind: 'success', text: texts.notices.outlookDraftSaved(fileName) })
  }

  const copyMail = async () => {
    const doc = currentDocument()
    if (doc === null) return
    try {
      await copyFormattedEmailToClipboard(doc.meta, doc.markdown)
      setNotice({ kind: 'success', text: texts.notices.mailCopied })
    } catch (error) {
      setNotice({ kind: 'error', text: clipboardMessage(error, locale) })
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

  /**
   * „Im Organigramm anzeigen“ des Organisationsexplorers: Er zeigt den Plan der Bank SE. Die Aktion wechselt zur Bank SE (falls
   * nötig), fokussiert die Einheit und öffnet den Reiter „Organigramm“. Gibt es die Stelle nicht mehr (z. B. nach „Rückgängig“),
   * bleibt alles, wie es ist, und eine Meldung nennt es.
   */
  const focusFromExplorer = (nodeId: string) => {
    const bank = boards.bank
    if (!bank) return
    const exists = (tree: OrgTree) => flattenTree(tree).some((node) => node.id === nodeId)
    if (!exists(bank.ist) && !exists(bank.soll)) {
      setNotice({ kind: 'warning', text: texts.notices.focusNotFound(nodeId) })
      return
    }
    switchEntity('bank')
    changeFocus(nodeId)
    setTab('org')
  }

  /** „Zum TOM-Designer“ im Cockpit: Das TOM mit TSA, Laufzeit und Mindestbedarf ist das der Bank SE. */
  const showBankTom = () => {
    switchEntity('bank')
    setTab('tom')
  }

  /**
   * „Zu den Beschlüssen der Käufer-Niederlassung“ im Cockpit: Die Beschlussfassung zu den § 99-Maßnahmen steht im Organigramm
   * der Gesellschaft; die Aktion wechselt zur Käufer-Niederlassung (die es dafür geben muss) und öffnet den Reiter „Organigramm“.
   */
  const showBuyerDecisions = () => {
    switchEntity('buyer')
    setTab('org')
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
          return { name: file.name, error: failureText(error, texts.errors.readFile) }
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
        setNotice({ kind: 'success', text: texts.notices.mergeNothing })
        return
      }
      setBoard(next)
      const count = plan.items.filter((item) => item.action !== 'skipped').length
      const warnings = plan.conflicts.filter((conflict) => conflict.severity === 'warning').length
      setNotice({
        kind: warnings > 0 ? 'warning' : 'success',
        text: [
          texts.notices.merged(count),
          ...(warnings > 0 ? [texts.notices.mergedWarnings(warnings)] : []),
          texts.notices.mergedUndo,
        ].join(' '),
      })
    } catch (error) {
      console.error(error)
      setNotice({ kind: 'error', text: failureText(error, texts.errors.merge) })
    }
  }

  /** Speichert je gewähltem Bereich bzw. je gewählter Abteilung eine Teil-XML; der Gesamtstand bleibt unverändert. */
  const confirmSplit = async (rootIds: string[]) => {
    setSplitOpen(false)
    if (!masterState) return
    try {
      const files = extractPartialXmls(masterState, rootIds, { locale })
      for (const [index, file] of files.entries()) {
        if (index > 0) await pause(DOWNLOAD_GAP)
        downloadBlob(file.fileName, new Blob([file.xml], { type: 'application/xml;charset=utf-8' }))
      }
      const notes = [...new Set(files.flatMap((file) => file.notes))]
      const message = texts.notices.splitSaved(files.length)
      setNotice({
        kind: notes.length > 0 ? 'warning' : 'success',
        text: notes.length > 0 ? `${message} ${notes.join(' ')}` : message,
      })
    } catch (error) {
      console.error(error)
      setNotice({ kind: 'error', text: failureText(error, texts.errors.partialXmls) })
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
          isExecutive: node.isExecutive,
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
          isExecutive: undefined,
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
        label: nodeLabelWithNumber(candidate, locale),
        department: departments.get(candidate.id) ?? '',
      }))

    const heading = t.edit.heading
    return (
      <EditDialog
        key={`${side}-${node ? node.id : `neu-${newId}`}`}
        heading={node ? heading.edit(node.id, heading.side[side]) : heading.create(newId, heading.side[side])}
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
      setNotice({ kind: 'error', text: texts.errors.fill })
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
        locale,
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
                    `${percentText(person.fte, locale)} (${candidate.title.trim() || t.findings.labels.untitled})`,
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
        ? [
            {
              key: candidate.id,
              id: candidate.id,
              label: nodeLabelWithNumber(candidate, locale),
              reports: candidate.children.length,
            },
          ]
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
        targetLabel={`${nodeLabel(target, locale)}${isVacant(target) ? '' : texts.labels.free(percentText(occupancyOf(target).remainingFte, locale))}`}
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
   * `transfer` kommt die Person in Pool 2 (Übergang § 613a BGB) statt in Pool 1. Bei der Käufer-Niederlassung im Aufbau bleibt
   * die Person im Übergang (Pool „Übergang ohne Stelle“); mit `objection` widerspricht sie dem Übergang (`objectAtBuyerPosition`).
   */
  const confirmRelease = (
    nodeId: string,
    mode: ReleaseMode,
    occupantIndex?: number,
    transfer = false,
    objection = false,
  ) => {
    setReleaseRequest(null)
    setDraggedSollNode(null)
    if (!board || !view) return
    if (objection && mode !== 'REMOVE') {
      objectAtBuyerPosition(nodeId, mode, occupantIndex)
      return
    }
    const toTransferPool = mode !== 'REMOVE' && (transfer || acquirer)
    const node = view.sollById.get(nodeId)
    const next = releaseSollPerson(board, nodeId, mode, occupantIndex, toTransferPool)
    if (!node || next === board) {
      setNotice({ kind: 'error', text: texts.errors.release })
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
        toTransferPool,
        locale,
        acquirer,
      ),
    )
  }

  /**
   * Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB), bekannt geworden bei der Käufer-Niederlassung, für die Person auf der
   * Stelle `nodeId`: Die Stelle bleibt vakant bzw. entfällt, bei der Bank SE kommt die Person nach Pool 1 mit Widerspruch. Ein
   * Schritt für „Rückgängig“ in beiden Gesellschaften.
   */
  const objectAtBuyerPosition = (nodeId: string, mode: 'VACATE' | 'DISSOLVE', occupantIndex?: number) => {
    const node = view?.sollById.get(nodeId)
    const occupants = node ? getNodeOccupants(node) : []
    const person = occupantIndex === undefined ? (occupants.length === 1 ? occupants[0] : undefined) : occupants[occupantIndex]
    const result = objectFromBuyer(boards, { nodeId, mode, ...(occupantIndex === undefined ? {} : { occupantIndex }) })
    if (!person || !result) {
      setNotice({ kind: 'error', text: texts.errors.release })
      return
    }
    setBoards(result.boards)
    setNotice({
      kind: result.bank === 'unknown' ? 'warning' : 'success',
      text: describeBuyerObjection(poolPersonLabel(person), result.bank, { nodeId, mode }, result.buyer, locale),
    })
  }

  /** Setzt die Person `index` aus dem Pool auf die Stelle `targetId` (vakant oder mit freier Kapazität). */
  const assignFromPoolTo = (index: number, targetId: string) => {
    setAssignRequest(null)
    setDraggedPoolPerson(null)
    if (!board) return
    const person = board.sollPool[index]
    // Wer dem Übergang widersprochen hat, bleibt bei der Bank SE: keine Stelle bei der Käufer-Niederlassung.
    if (person && acquirer && transferStatusView(person, person)?.blocked === true) {
      setNotice({ kind: 'error', text: describeTransferBlocked(poolPersonLabel(person), locale) })
      return
    }
    const next = assignFromPool(board, index, targetId)
    const target = flattenTree(next.soll).find((node) => node.id === targetId)
    if (!person || next === board || !target) {
      setNotice({ kind: 'error', text: texts.errors.assign })
      return
    }
    setBoard(next)
    const assigned = describePoolAssignment({
      target,
      findings: analyzeDiff(board.ist, next.soll, next.sollPool).findings,
      remaining: next.sollPool.length,
      person: poolPersonLabel(person),
      locale,
    })
    const note = acquirer ? provisionalNote(person) : ''
    setNotice({ kind: 'success', text: note ? `${assigned} ${note}` : assigned })
  }

  /**
   * Nimmt die Person `index` ohne Stelle aus dem Pool: Sie gilt als ausgeschieden (gewöhnlicher Wegfall). Bei der
   * Käufer-Niederlassung im Aufbau entfällt nur der Pool-Eintrag; ein Ausscheiden erfasst die Bank SE.
   */
  const dismissPoolPerson = (index: number) => {
    if (!board) return
    const person = board.sollPool[index]
    const next = dismissFromPool(board, index, !acquirer)
    if (!person || next === board) return
    setBoard(next)
    const label = poolPersonLabel(person)
    setNotice({ kind: 'success', text: acquirer ? texts.notices.poolRemoved(label) : texts.notices.poolDismissed(label) })
  }

  /** Verschiebt die Person `index` zwischen Pool 1 und Pool 2 (ohne Widerspruch). */
  const movePool = (index: number, toTransferPool: boolean) => {
    setDraggedPoolPerson(null)
    if (!board) return
    const person = board.sollPool[index]
    const next = movePoolPerson(board, index, toTransferPool)
    if (!person || next === board) return
    setBoard(next)
    setNotice({ kind: 'success', text: describePoolMove(poolPersonLabel(person), toTransferPool, locale) })
  }

  /**
   * Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB): Bei der Bank SE wechselt die Person von Pool 2 nach Pool 1;
   * Verbleibsanfragen (§ 111 BetrVG) und Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG) sind sofort neu bewertet. Die
   * Käufer-Niederlassung führt die Person danach nicht mehr (Stelle wieder vakant, Vorschlag und Pool-Eintrag entfallen); beides
   * ist ein Schritt für „Rückgängig“. Bei der Käufer-Niederlassung im Aufbau wird der Widerspruch bei der Bank SE erfasst.
   */
  const objectInPool = (index: number) => {
    if (!board) return
    const person = board.sollPool[index]
    if (!person) return
    if (acquirer) {
      const result = objectFromBuyer(boards, { poolIndex: index })
      if (!result) return
      setBoards(result.boards)
      setNotice({
        kind: result.bank === 'unknown' ? 'warning' : 'success',
        text: describeBuyerObjection(poolPersonLabel(person), result.bank, null, result.buyer, locale),
      })
      return
    }
    const result = entity === 'bank' ? objectAtBank(boards, index) : null
    const next = result ? result.boards[entity] : objectTransfer(board, index)
    if (!next || next === board) return
    if (result) setBoards(result.boards)
    else setBoard(next)
    const { findings } = analyzeDiff(next.ist, next.soll, next.sollPool)
    const inquiries = countStaffReduction(findings, next.ist)
    const continued = checkContinuedEmployment(findings, next.soll, locale)
    const objected = describeObjection(poolPersonLabel(person), inquiries, STAFF_REDUCTION_THRESHOLD, continued?.text, locale)
    const cleanup = describeBuyerCleanup(result?.buyer ?? null, locale)
    setNotice({
      kind: continued !== null || inquiries >= STAFF_REDUCTION_THRESHOLD ? 'warning' : 'success',
      text: cleanup ? `${objected} ${cleanup}` : objected,
    })
  }

  const consentInPool = (index: number, consent: TransferConsent) => {
    if (!board) return
    const next = setPoolConsent(board, index, consent)
    if (next !== board) setBoard(next)
  }

  /** Zugang der Unterrichtung nach § 613a Abs. 5 BGB in Pool 2: Beginn der Widerspruchsfrist */
  const noticeDateInPool = (index: number, date: string | undefined) => {
    if (!board) return
    const next = setPoolNoticeDate(board, index, date)
    if (next !== board) setBoard(next)
  }

  const targetInPool = (index: number, targetId: string | undefined) => {
    if (!board) return
    const next = setPoolTarget(board, index, targetId)
    if (next !== board) setBoard(next)
  }

  /**
   * „Vorschlag übernehmen“: Die vorgeschlagene Person besetzt die Stelle (§ 613a-Zuordnung) und verlässt Pool 1 bzw. Pool 2.
   * Bei der Käufer-Niederlassung gilt der Stand bei der Bank SE: Wer widersprochen hat, kann die Stelle nicht besetzen; ist der
   * Übergang noch offen, ist die Zuordnung vorläufig (Hinweis in der Meldung).
   */
  const acceptSuggestionOn = (nodeId: string, suggestionIndex: number) => {
    if (!board || !view) return
    const suggestion = view.sollById.get(nodeId)?.suggestedOccupants?.[suggestionIndex]
    const pooled = suggestion ? board.sollPool.find((person) => isSamePerson(person, suggestion)) : undefined
    if (suggestion && entity === 'buyer' && transferStatusView(suggestion, pooled)?.blocked === true) {
      setNotice({ kind: 'error', text: describeTransferBlocked(poolPersonLabel(suggestion), locale) })
      return
    }
    const next = acceptSuggestion(board, nodeId, suggestionIndex)
    const target = flattenTree(next.soll).find((node) => node.id === nodeId)
    if (!suggestion || next === board || !target) {
      setNotice({ kind: 'error', text: texts.errors.suggestion })
      return
    }
    setBoard(next)
    const accepted = describeSuggestionAccepted({
      target,
      findings: analyzeDiff(board.ist, next.soll, next.sollPool).findings,
      person: poolPersonLabel(suggestion),
      // Bei der Käufer-Niederlassung im Aufbau gibt es nur einen Pool, keinen „Pool 2“.
      fromPool: pooled && !acquirer ? (pooled.transfer === true ? 2 : 1) : null,
      locale,
    })
    const note = provisionalNote(suggestion)
    announce(board, next, note ? `${accepted} ${note}` : accepted)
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
        positionLabel={nodeLabelWithNumber(node, locale)}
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
        // Widerspruch nur für eine einzelne interne Person: Er ist eine Erklärung der Person, Fremdpersonal geht nicht über.
        {...(acquirer
          ? {
              acquirer: {
                canObject: person ? person.isInternal : occupants.length === 1 && occupants[0].isInternal,
              },
            }
          : {})}
        onConfirm={(mode, transfer, objection) =>
          confirmRelease(node.id, mode, releaseRequest.occupantIndex, transfer, objection === true)
        }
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
            `${nodeLabel(node, locale)}${headcount > 0 ? texts.labels.free(percentText(remainingFte, locale)) : ''}` +
            `${node.grade === null ? '' : ` · ${shortGrade(node.grade, locale)}`} · ${node.location}`,
        }
      })
    return (
      <PoolAssignDialog
        key={`${assignRequest}-${person.oldNodeId}`}
        personLabel={poolPersonLabel(person)}
        formerPosition={formerPositionLabel(person, locale)}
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
              ...(entity === 'buyer'
                ? {
                    suggestionStatus: (person: PositionOccupant) =>
                      transferStatusView(person, board.sollPool.find((entry) => isSamePerson(entry, person))),
                  }
                : {}),
            }
          : undefined,
      pool:
        side === 'soll'
          ? {
              draggedPerson: draggedPoolPerson,
              canAssign: (targetId) => {
                const target = byId.get(targetId)
                const dragged = draggedPoolPerson === null ? undefined : board.sollPool[draggedPoolPerson]
                // Bei der Käufer-Niederlassung im Aufbau lässt sich eine Person mit Widerspruch keiner Stelle zuweisen.
                if (acquirer && dragged && transferStatusView(dragged, dragged)?.blocked === true) return false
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

  const setMetaField = (field: 'title' | 'division' | 'meetingDate' | 'agendaItem') => (event: ChangeEvent<HTMLInputElement>) =>
    setMeta((current) => ({ ...current, [field]: event.target.value }))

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

  /** Datenstand, aus dem der Dialog der Übergangs-Einstellungen rechnet: der der aktiven Gesellschaft bzw. – für die Käufer-Niederlassung – der der Bank SE */
  const carveOutSource = carveOutMode === 'buyer' ? bankState : masterState

  /**
   * Aktionen des Restrukturierungs-Cockpits (Projektebene), gebündelt für die Komponenten, die sie aufrufen (Cockpit,
   * Organisationsexplorer, Szenario-Leiste, Umschalter der Gesellschaft); alle Änderungen wirken auf die Bank SE, außer denen
   * der Käufer-Niederlassung.
   */
  const cockpitActions: CockpitActions = {
    switchEntity,
    changeMandate,
    addDeparture,
    changeDeparture,
    deleteDeparture,
    changeUnitTags,
    seedTom,
    createScenario,
    activateScenario,
    changeScenario,
    deleteScenario,
    requestBuyerBoard: () => openCarveOut('buyer'),
    exportBuyerXml,
    chooseBuyerFile,
    showPostingLetter,
    showBuyerDecisions,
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
              onPreview={openPreview}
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
              onCarveOutXml={() => openCarveOut('export')}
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
              aria-label={texts.files.openTemplate}
              onChange={openSession(importFromMeetingMarkdown)}
            />
            <input
              ref={xmlInputRef}
              type="file"
              accept=".xml,application/xml,text/xml"
              className="hidden"
              aria-label={texts.files.openXml}
              onChange={openSession(importFromXml)}
            />
            <input
              ref={mergeInputRef}
              type="file"
              multiple
              accept=".xml,application/xml,text/xml"
              className="hidden"
              aria-label={texts.files.openPartial}
              onChange={openMergeFiles}
            />
            <input
              ref={buyerInputRef}
              type="file"
              accept=".xml,application/xml,text/xml"
              className="hidden"
              aria-label={texts.files.openBuyer}
              onChange={openBuyerFile}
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
                aria-label={texts.notice.close}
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
            <h2 className="text-base font-bold">{texts.start.heading}</h2>
            <ol className="mt-2 grid gap-x-6 gap-y-2 text-sm text-slate-700 md:grid-cols-3">
              <li>
                <strong>{texts.start.capture.title}</strong> {texts.start.capture.text}
              </li>
              <li>
                <strong>{texts.start.plan.title}</strong> {texts.start.plan.text}
              </li>
              <li>
                <strong>{texts.start.share.title}</strong> {texts.start.share.text}
              </li>
            </ol>
            <p className="mt-3 text-xs text-slate-500">{texts.start.privacy}</p>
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

        {board && view && shown && checks && (
          <>
            <EntitySwitch
              entity={entity}
              hasBuyer={boards.buyer !== null}
              mandate={mandate}
              onChange={cockpitActions.switchEntity}
              onOpenCockpit={() => setTab('cockpit')}
            />

            <section aria-label={texts.meeting.region} className={`${CARD} grid gap-3 px-4 py-3 sm:grid-cols-2 xl:grid-cols-4`}>
              <label>
                <span className={LABEL}>{texts.meeting.title.label}</span>
                <input
                  className={INPUT}
                  value={meta.title}
                  onChange={setMetaField('title')}
                  placeholder={texts.meeting.title.placeholder}
                />
              </label>
              <label>
                <span className={LABEL}>{texts.meeting.division.label}</span>
                <input
                  className={INPUT}
                  value={meta.division}
                  onChange={setMetaField('division')}
                  placeholder={texts.meeting.division.placeholder}
                />
              </label>
              <label>
                <span className={LABEL}>{texts.meeting.date.label}</span>
                <input type="date" className={INPUT} value={meta.meetingDate} onChange={setMetaField('meetingDate')} />
              </label>
              <label>
                <span className={LABEL}>{texts.meeting.agenda.label}</span>
                <input
                  className={INPUT}
                  value={meta.agendaItem}
                  onChange={setMetaField('agendaItem')}
                  placeholder={texts.meeting.agenda.placeholder}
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
                  <span className="font-semibold">{texts.meeting.transitionMandate.label}</span>
                  <span className="block text-xs text-slate-500">{texts.meeting.transitionMandate.hint}</span>
                </span>
              </label>
            </section>

            {partialScope && <PartialNote scope={partialScope} />}

            <ViewTabs active={tab} onChange={setTab} capabilityCount={board.tom.length}>
              {tab === 'org' ? (
                <>
                  {shown.focus && (
                    <FocusNote
                      label={focusTexts.label}
                      subject="org"
                      exportScope={exportScope}
                      onExportScopeChange={setExportScope}
                      onClear={() => changeFocus(null)}
                    />
                  )}
                  <SummaryBar
                    diff={view.diff}
                    staffReduction={view.staffReduction}
                    continuedEmployment={checks.continuedEmployment}
                    obsConflicts={checks.obsConflicts.length}
                    governance={checks.governance}
                    acquirer={acquirer}
                  />
                  <GovernancePanel findings={checks.governance} conflicts={checks.obsConflicts} />
                  <ConsentDecisions
                    cases={consentCases}
                    decisions={board.decisions ?? NO_DECISIONS}
                    onDecide={decide}
                  />

                  <section
                    aria-label={texts.actions.region}
                    className={`${CARD} flex flex-wrap items-center gap-2 px-4 py-2.5`}
                  >
                    <button
                      type="button"
                      className={BUTTON_SECONDARY}
                      onClick={transferIstToSoll}
                      disabled={view.planEqual}
                      title={texts.actions.istToSoll.title}
                    >
                      <ArrowRight size={16} aria-hidden />
                      {texts.actions.istToSoll.label}
                    </button>
                    <button
                      type="button"
                      className={BUTTON_SECONDARY}
                      onClick={adoptSollAsBaseline}
                      disabled={view.baselineEqual}
                      title={texts.actions.sollAsIst.title}
                    >
                      <ArrowLeft size={16} aria-hidden />
                      {texts.actions.sollAsIst.label}
                    </button>
                    <button
                      type="button"
                      className={BUTTON_SECONDARY}
                      onClick={undo}
                      disabled={board.past.length === 0}
                      title={texts.actions.undoTitle}
                    >
                      <Undo2 size={16} aria-hidden />
                      {t.common.undo}
                    </button>
                    <button
                      type="button"
                      className={BUTTON_SECONDARY}
                      onClick={redo}
                      disabled={board.future.length === 0}
                      title={texts.actions.redoTitle}
                    >
                      <Redo2 size={16} aria-hidden />
                      {t.common.redo}
                    </button>
                    <p className="basis-full text-xs text-slate-500 lg:ml-auto lg:basis-auto">{texts.actions.followNote}</p>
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
                    focusPath={focusTexts.path}
                    onFocusCrumb={changeFocus}
                  />

                  <div className="grid items-start gap-4 md:grid-cols-2">
                    <section className={CARD} aria-labelledby="ist-heading">
                      <header className="flex min-h-12 items-center gap-2 border-b border-slate-200 px-4 py-2">
                        <h2 id="ist-heading" className="shrink-0 text-sm font-bold">
                          {texts.panel.istHeading}
                        </h2>
                        <span className="truncate text-xs text-slate-500">
                          {shown.focus
                            ? texts.panel.positionsFocus(shown.istTotal, view.diff.summary.positionsOld)
                            : texts.panel.positions(view.diff.summary.positionsOld)}
                        </span>
                        <div className="ml-auto flex shrink-0 gap-1.5">
                          <button
                            type="button"
                            className={BUTTON_SMALL}
                            onClick={() => setEditor({ side: 'ist', mode: 'create', managerId: null })}
                            disabled={shown.focus !== null}
                            title={shown.focus !== null ? texts.panel.newBlockedByFocus : texts.panel.newInIst}
                          >
                            <Plus size={14} aria-hidden />
                            <span className="max-xl:sr-only">{texts.panel.newPosition}</span>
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
                          hint={shown.focus ? texts.panel.hints.istFocus : texts.panel.hints.ist}
                          collapsed={istCollapsed}
                          onCollapsedChange={setIstCollapsed}
                          filter={shown.istFilter}
                          onFocus={changeFocus}
                          focusRootId={shown.focus}
                          showRootDrop={shown.focus === null}
                          emptyText={
                            shown.focus !== null && shown.ist.length === 0
                              ? texts.panel.empty.focusNotInIst
                              : board.ist.length === 0 && board.soll.length > 0
                                ? texts.panel.empty.noIst
                                : undefined
                          }
                        />
                      </div>
                    </section>

                    <section className={CARD} aria-labelledby="soll-heading">
                      <header className="flex min-h-12 items-center gap-2 border-b border-slate-200 px-4 py-2">
                        <h2 id="soll-heading" className="shrink-0 text-sm font-bold">
                          {texts.panel.sollHeading}
                        </h2>
                        <span className="truncate text-xs text-slate-500">
                          {shown.focus
                            ? texts.panel.positionsFocus(shown.sollTotal, view.diff.summary.positionsNew)
                            : texts.panel.positions(view.diff.summary.positionsNew)}
                        </span>
                        <div className="ml-auto flex shrink-0 gap-1.5">
                          <button
                            type="button"
                            className={BUTTON_SMALL}
                            onClick={() => setEditor({ side: 'soll', mode: 'create', managerId: null })}
                            disabled={shown.focus !== null}
                            title={shown.focus !== null ? texts.panel.newBlockedByFocus : texts.panel.newInSoll}
                          >
                            <Plus size={14} aria-hidden />
                            <span className="max-xl:sr-only">{texts.panel.newPosition}</span>
                          </button>
                        </div>
                      </header>
                      <div className="p-3">
                        <OrgTreeView
                          tree={shown.soll}
                          departments={view.sollDepartments}
                          findingsByNode={view.sollFindings}
                          describe={view.describe}
                          governanceByNode={checks.governanceByNode}
                          editing={treeEditing('soll')}
                          hint={
                            shown.focus
                              ? acquirer
                                ? texts.panel.hints.sollFocusAcquirer
                                : texts.panel.hints.sollFocus
                              : acquirer
                                ? texts.panel.hints.sollAcquirer
                                : texts.panel.hints.soll
                          }
                          collapsed={sollCollapsed}
                          onCollapsedChange={setSollCollapsed}
                          filter={shown.sollFilter}
                          onFocus={changeFocus}
                          focusRootId={shown.focus}
                          showRootDrop={shown.focus === null}
                          emptyText={
                            shown.focus !== null && shown.soll.length === 0 ? texts.panel.empty.focusNotInSoll : undefined
                          }
                        />
                        <PoolPanel
                          pool={board.sollPool}
                          vacancies={view.vacancies.length}
                          continuedEmployment={checks.continuedEmployment}
                          releasableNodeId={releasableNodeId}
                          releasableOccupant={releasableOccupant}
                          draggedPerson={draggedPoolPerson}
                          targets={poolTargets}
                          today={isoToday}
                          {...(acquirerPool ? { acquirer: acquirerPool } : {})}
                          onDragPerson={setDraggedPoolPerson}
                          onDropNode={(nodeId, occupantIndex, transfer) =>
                            confirmRelease(nodeId, 'VACATE', occupantIndex, transfer)
                          }
                          onMove={movePool}
                          onObject={objectInPool}
                          onConsent={consentInPool}
                          onNoticeDate={noticeDateInPool}
                          onTarget={targetInPool}
                          onAssign={setAssignRequest}
                          onDismiss={dismissPoolPerson}
                        />
                      </div>
                    </section>
                  </div>
                </>
              ) : tab === 'tom' ? (
                tomView && (
                  <>
                    {shown.focus && (
                      <FocusNote
                        label={focusTexts.label}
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
                      alert={tomAlertNote}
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
                      defaultTsaMonths={defaultTsaMonths}
                      tsaOverview={tomBalances?.tsaOverview}
                      functionBalance={tomBalances?.functionBalance}
                      scenarioBar={
                        entity === 'bank' ? (
                          <ScenarioBar
                            scenarios={board.scenarios ?? NO_SCENARIOS}
                            activeScenarioId={board.activeScenarioId}
                            onSwitch={cockpitActions.activateScenario}
                            onCreate={cockpitActions.createScenario}
                            onUpdate={cockpitActions.changeScenario}
                            onRemove={cockpitActions.deleteScenario}
                            compare={compareScenarioPair}
                          />
                        ) : undefined
                      }
                    />
                  </>
                )
              ) : (
                cockpit &&
                explorerData &&
                bankBoard && (
                  <RestructuringCockpit
                    reconciliation={cockpit.reconciliation}
                    meta={mandateMeta}
                    mandate={cockpit.mandate}
                    buyer={cockpit.buyer}
                    departures={cockpit.input.departures ?? NO_DEPARTURES}
                    scenarioName={cockpit.scenarioName}
                    explorer={
                      <OrgExplorer
                        key={project}
                        ist={bankBoard.ist}
                        soll={bankBoard.soll}
                        tags={explorerData.tags}
                        istDepartments={explorerData.istDepartments}
                        sollDepartments={explorerData.sollDepartments}
                        onSetTags={cockpitActions.changeUnitTags}
                        onFocus={focusFromExplorer}
                        onSeedTom={cockpitActions.seedTom}
                        canSeedTom={explorerData.canSeedTom}
                      />
                    }
                    scenarioCompare={
                      <ScenarioComparePanel
                        embedded
                        scenarios={bankBoard.scenarios ?? NO_SCENARIOS}
                        activeScenarioId={bankBoard.activeScenarioId}
                        compare={compareScenarioPair}
                      />
                    }
                    openSections={cockpitSections}
                    onOpenSectionsChange={setCockpitSections}
                    onMetaChange={cockpitActions.changeMandate}
                    onCreateBuyer={cockpitActions.requestBuyerBoard}
                    onExportBuyer={cockpitActions.exportBuyerXml}
                    onLoadBuyer={cockpitActions.chooseBuyerFile}
                    onShowPostingLetter={cockpitActions.showPostingLetter}
                    onOpenDocument={openDocument}
                    onShowBuyerDecisions={cockpitActions.showBuyerDecisions}
                    onAddDeparture={cockpitActions.addDeparture}
                    onUpdateDeparture={cockpitActions.changeDeparture}
                    onRemoveDeparture={cockpitActions.deleteDeparture}
                    onShowTom={showBankTom}
                  />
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
      {carveOutOpen && carveOutSource && (
        <CarveOutDialog
          state={carveOutSource}
          mode={carveOutMode}
          onConfirm={confirmCarveOut}
          onClose={() => setCarveOutOpen(false)}
        />
      )}
      {preview !== null && (
        <DocumentViewerModal meta={preview.meta} markdown={preview.markdown} onClose={() => setPreview(null)} />
      )}
      {letter !== null && <DocumentViewerModal meta={metas.buyer} markdown={letter} onClose={() => setLetter(null)} />}
      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
      {pptxDialog !== null && (
        <PptxExportDialog
          initialScope={pptxDialog.scope}
          designActive={pptxDesign.profile !== null}
          fileNameFor={(scope, slideLocale) => orgChartFileName(pptxDialog.meta, scope, undefined, slideLocale)}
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
