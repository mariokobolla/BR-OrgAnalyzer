import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  FileCode,
  FolderOpen,
  Network,
  Plus,
  TriangleAlert,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react'
import { DocumentViewerModal } from './components/DocumentViewerModal.tsx'
import { EditDialog, type ManagerOption } from './components/EditDialog.tsx'
import { ExportButtons } from './components/ExportButtons.tsx'
import { FillVacancyDialog, type FillCandidate, type FillChoice } from './components/FillVacancyDialog.tsx'
import { GovernancePanel } from './components/GovernancePanel.tsx'
import { OrgTreeView, type TreeEditing } from './components/OrgTreeView.tsx'
import { PoolAssignDialog, type AssignCandidate } from './components/PoolAssignDialog.tsx'
import { PoolPanel } from './components/PoolPanel.tsx'
import { QuickInputPanel } from './components/QuickInputPanel.tsx'
import { ReleasePersonDialog } from './components/ReleasePersonDialog.tsx'
import { SummaryBar } from './components/SummaryBar.tsx'
import { TomDesigner, type TomApplyNotice } from './components/TomDesigner.tsx'
import { BUTTON_SECONDARY, BUTTON_SMALL, CARD, INPUT, LABEL } from './components/ui.ts'
import { ViewTabs, type ViewTab } from './components/ViewTabs.tsx'
import { SAMPLE_CHOICES, SAMPLE_HYBRID_BANK, SAMPLE_PART_TIME_BANK, SAMPLE_QUICK_INPUT, type SampleId } from './sampleData.ts'
import type { DiffFinding, MeetingMeta, OrgTree, PoolPerson, TomCapability } from './types.ts'
import {
  LOCATION_LABELS,
  analyzeDiff,
  checkContinuedEmployment,
  countStaffReduction,
  isVacant,
} from './utils/betrvg.ts'
import {
  adoptSollAsIst,
  applyTom,
  assignFromPool,
  copyIstToSoll,
  createBoard,
  dismissFromPool,
  editIst,
  editSoll,
  editTom,
  releaseSollPerson,
  sameTree,
  undoBoard,
  type Board,
} from './utils/board.ts'
import { downloadBlob } from './utils/download.ts'
import {
  describeFinding,
  describeOccupation,
  describePoolAssignment,
  describeRelease,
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
import { EMPTY_META, meetingFileName } from './utils/meetingDocument.ts'
import { getNodeOccupants, occupancyOf, occupantName, sameOccupants } from './utils/occupancy.ts'
import { copyFormattedEmailToClipboard, downloadOutlookDraft } from './utils/outlookExport.ts'
import type { ReleaseMode } from './utils/pool.ts'
import { parseQuickInput, summarizeWarnings, type QuickInputIssue } from './utils/quickInput.ts'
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
  fillVacancy,
  findPersonnelNumberOwner,
  moveNode,
  nextNodeId,
  removeNode,
  updateNode,
  type NodeAttributes,
} from './utils/treeEdit.ts'
import { exportToXml, importFromXml, xmlFileName, type XmlBoardState } from './utils/xmlSerialization.ts'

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

export default function App() {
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
  /** Aktiver Reiter: Organigramm (IST / SOLL) oder TOM-Designer */
  const [tab, setTab] = useState<ViewTab>('org')
  /** Ergebnis der letzten Überführung des TOM ins SOLL; gilt nur, solange das Board unverändert ist */
  const [applied, setApplied] = useState<{ board: Board; notice: TomApplyNotice } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const xmlInputRef = useRef<HTMLInputElement>(null)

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
      /** Verbleibsanfragen im BR-Bereich (auch Personen im Pool) für den Zähler gegenüber dem Orientierungswert (§ 111 BetrVG) */
      staffReduction: countStaffReduction(diff.findings, istTree),
      /** Personen im Pool und unbesetzte Stellen im SOLL zugleich: Weiterbeschäftigung prüfen */
      continuedEmployment: checkContinuedEmployment(diff.findings, sollTree),
      /** Stellen im SOLL mit freier Kapazität (vakant oder Teilvakanz): Ziele für Personen aus dem Pool */
      vacancies: [...sollById.values()].filter((node) => occupancyOf(node).remainingFte > 0),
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
      /** SOLL entspricht dem IST: nichts geplant, nichts zu übertragen. Der Pool zählt zur Planung. */
      baselineEqual: sameTree(istTree, sollTree),
      planEqual: sameTree(istTree, sollTree) && poolPersons.length === 0,
      gradeOptions: [...grades].sort((a, b) => a - b),
      locationOptions: [...locations],
      describe: (finding: DiffFinding) => describeFinding(finding, istById, sollById),
    }
  }, [istTree, sollTree, poolPersons])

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

  const openBoard = (
    ist: OrgTree,
    soll: OrgTree,
    nextMeta: MeetingMeta,
    sollPool: readonly PoolPerson[] = [],
    tom: readonly TomCapability[] = [],
  ) => {
    const next = createBoard(ist, soll, sollPool, tom)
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
    setInputOpen(false)
  }

  const loadIst = () => {
    const result = parseQuickInput(inputText)
    setInputIssues(result.issues)
    if (result.issues.length > 0 || !confirmDiscard()) return
    openBoard(result.tree, result.tree, meta)
    const loaded = `IST-Zustand mit ${flattenTree(result.tree).length} Stellen geladen. Der SOLL-Baum startet als Kopie.`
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
      openBoard(imported.ist, imported.soll, imported.meta, imported.sollPool, imported.tom)
      setInputIssues([])
      setNotice({ kind: 'success', text: `„${file.name}“ geladen.` })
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

  const transferIstToSoll = () => {
    if (!board || (sameTree(board.ist, board.soll) && board.sollPool.length === 0)) return
    const pool = board.sollPool.length > 0 ? ' einschließlich des Mitarbeiter-Pools' : ''
    const question =
      `Die geplanten Änderungen im SOLL${pool} werden verworfen: Das SOLL entspricht danach wieder dem IST. ` +
      '„Rückgängig“ stellt sie wieder her. Fortfahren?'
    if (!window.confirm(question)) return
    setBoard(copyIstToSoll(board))
    setNotice({ kind: 'success', text: 'Das SOLL entspricht jetzt dem IST-Stand.' })
  }

  const adoptSollAsBaseline = () => {
    if (!board || sameTree(board.ist, board.soll)) return
    const unsaved = dirty ? 'Der aktuelle Stand ist noch nicht als Markdown (.md) oder XML gesichert. ' : ''
    const pool =
      board.sollPool.length > 0
        ? ' Der Mitarbeiter-Pool bleibt bestehen: Wer ohne Planstelle ist, bleibt ein ungeklärter Fall.'
        : ''
    const tomHint =
      board.tom.length > 0 ? ' Das TOM bezieht sich weiter auf den bisherigen IST-Stand und lässt sich neu ableiten.' : ''
    const question =
      `${unsaved}Der SOLL-Stand wird zur neuen Ausgangslage: Der bisherige IST-Stand wird ersetzt, und die Befunde ` +
      `beginnen von vorn.${pool}${tomHint} „Rückgängig“ stellt den vorherigen Stand wieder her. Fortfahren?`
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

  /** Beschlussvorlage zum aktuellen Stand; null, solange keine Organisation geladen ist. */
  const currentMarkdown = () =>
    board && view ? exportToMeetingMarkdown(board.ist, board.soll, view.diff, { meta, tom: board.tom }) : null

  const exportMarkdown = () => {
    const markdown = currentMarkdown()
    if (markdown === null) return
    const fileName = meetingFileName(meta)
    downloadBlob(fileName, new Blob([markdown], { type: 'text/markdown;charset=utf-8' }))
    setSaved({ board, meta })
    setNotice({ kind: 'success', text: `Sitzungsvorlage „${fileName}“ erzeugt (Download-Ordner des Browsers).` })
  }

  /** Sichert den gesamten Datenstand (IST, SOLL, Pool und TOM) lokal als XML-Datei. */
  const exportXml = () => {
    if (!board) return
    try {
      const fileName = xmlFileName(meta)
      const xml = exportToXml({ meta, ist: board.ist, soll: board.soll, sollPool: board.sollPool, tom: board.tom })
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

  const exportWord = async () => {
    if (!board || !view || wordBusy) return
    setWordBusy(true)
    try {
      // Die Word-Bibliothek ist groß und wird erst beim ersten Export nachgeladen.
      const { downloadWordDocument } = await import('./utils/wordExport.ts')
      const fileName = await downloadWordDocument(board.ist, board.soll, view.diff, meta, board.tom)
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

  const exportOutlookDraft = () => {
    const markdown = currentMarkdown()
    if (markdown === null) return
    const fileName = downloadOutlookDraft(meta, markdown)
    setNotice({
      kind: 'success',
      text: `Outlook-Entwurf „${fileName}“ erzeugt (Download-Ordner des Browsers). Per Doppelklick in Outlook öffnen, Empfänger ergänzen und senden.`,
    })
  }

  const copyMail = async () => {
    const markdown = currentMarkdown()
    if (markdown === null) return
    try {
      await copyFormattedEmailToClipboard(meta, markdown)
      setNotice({ kind: 'success', text: 'In Zwischenablage kopiert! In Outlook mit Strg+V in die Nachricht einfügen.' })
    } catch (error) {
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Kopieren war nicht möglich.' })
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
        onClose={() => setEditor(null)}
        onSave={(attributes, managerId) => {
          const unchanged =
            node !== undefined &&
            managerId === initialManagerId &&
            (Object.keys(initial) as (keyof NodeAttributes)[]).every((key) =>
              key === 'occupants'
                ? sameOccupants(attributes.occupants, initial.occupants)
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
   * Entfernt die Besetzung einer SOLL-Stelle: Person in den Pool (Stelle bleibt vakant bzw. wird gestrichen) oder Stelle
   * und Person komplett entfernen. Mit `occupantIndex` betrifft es nur diese Person einer geteilten Stelle.
   */
  const confirmRelease = (nodeId: string, mode: ReleaseMode, occupantIndex?: number) => {
    setReleaseRequest(null)
    setDraggedSollNode(null)
    if (!board || !view) return
    const node = view.sollById.get(nodeId)
    const next = releaseSollPerson(board, nodeId, mode, occupantIndex)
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
        onConfirm={(mode) => confirmRelease(node.id, mode, releaseRequest.occupantIndex)}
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

  const setMetaField = (field: keyof MeetingMeta) => (event: ChangeEvent<HTMLInputElement>) =>
    setMeta((current) => ({ ...current, [field]: event.target.value }))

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
              <h1 className="text-lg leading-tight font-bold">BR-OrgBoard</h1>
              <p className="text-xs text-slate-500">Reorganisations-Analyse für den Betriebsrat · läuft lokal im Browser</p>
            </div>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button type="button" className={BUTTON_SECONDARY} onClick={() => fileInputRef.current?.click()}>
              <FolderOpen size={16} aria-hidden />
              Vorlage öffnen (.md)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.markdown,text/markdown"
              className="hidden"
              onChange={openSession(importFromMeetingMarkdown)}
            />
            <button
              type="button"
              className={BUTTON_SECONDARY}
              onClick={() => xmlInputRef.current?.click()}
              title="Öffnet einen mit „XML speichern“ gesicherten Datenstand einschließlich TOM"
            >
              <FileCode size={16} aria-hidden />
              XML öffnen (.xml)
            </button>
            <input
              ref={xmlInputRef}
              type="file"
              accept=".xml,application/xml,text/xml"
              className="hidden"
              onChange={openSession(importFromXml)}
            />
            <ExportButtons
              disabled={!board}
              wordBusy={wordBusy}
              onPreview={() => setPreview(currentMarkdown())}
              onWord={exportWord}
              onOutlookDraft={exportOutlookDraft}
              onCopyMail={copyMail}
              onMarkdown={exportMarkdown}
              onXml={exportXml}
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
                herunterladen oder per Outlook weitergeben. Die Markdown-Datei enthält zusätzlich den vollständigen
                Datenstand; in der Folgesitzung wird sie geöffnet und der SOLL-Stand zum neuen IST übernommen.
                Alternativ sichert „XML speichern“ denselben Datenstand samt TOM.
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
          onStartEmpty={startEmpty}
          samples={SAMPLE_CHOICES}
          onLoadSample={loadSample}
        />

        {board && view && (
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
            </section>

            <ViewTabs active={tab} onChange={setTab} capabilityCount={board.tom.length}>
              {tab === 'org' ? (
                <>
                  <SummaryBar
                    diff={view.diff}
                    staffReduction={view.staffReduction}
                    continuedEmployment={view.continuedEmployment}
                    obsConflicts={view.obsConflicts.length}
                    governance={view.governance}
                  />
                  <GovernancePanel findings={view.governance} conflicts={view.obsConflicts} />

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
                      title="Letzte Änderung an IST oder SOLL rückgängig machen"
                    >
                      <Undo2 size={16} aria-hidden />
                      Rückgängig
                    </button>
                    <p className="basis-full text-xs text-slate-500 lg:ml-auto lg:basis-auto">
                      IST-Korrekturen werden im SOLL nachgeführt, soweit dort nicht anders geplant.
                    </p>
                  </section>

                  <div className="grid items-start gap-4 md:grid-cols-2">
                    <section className={CARD} aria-labelledby="ist-heading">
                      <header className="flex min-h-12 items-center gap-2 border-b border-slate-200 px-4 py-2">
                        <h2 id="ist-heading" className="shrink-0 text-sm font-bold">
                          IST-Organisation
                        </h2>
                        <span className="truncate text-xs text-slate-500">{view.diff.summary.positionsOld} Stellen</span>
                        <div className="ml-auto flex shrink-0 gap-1.5">
                          <button
                            type="button"
                            className={BUTTON_SMALL}
                            onClick={() => setEditor({ side: 'ist', mode: 'create', managerId: null })}
                            title="Neue Stelle im IST"
                          >
                            <Plus size={14} aria-hidden />
                            <span className="max-xl:sr-only">Neue Stelle</span>
                          </button>
                        </div>
                      </header>
                      <div className="p-3">
                        <OrgTreeView
                          tree={board.ist}
                          departments={view.istDepartments}
                          findingsByNode={view.istFindings}
                          describe={view.describe}
                          editing={treeEditing('ist')}
                          hint="Ausgangslage aufbauen oder korrigieren: Kacheln per Drag & Drop umhängen."
                        />
                      </div>
                    </section>

                    <section className={CARD} aria-labelledby="soll-heading">
                      <header className="flex min-h-12 items-center gap-2 border-b border-slate-200 px-4 py-2">
                        <h2 id="soll-heading" className="shrink-0 text-sm font-bold">
                          SOLL-Organisation
                        </h2>
                        <span className="truncate text-xs text-slate-500">{view.diff.summary.positionsNew} Stellen</span>
                        <div className="ml-auto flex shrink-0 gap-1.5">
                          <button
                            type="button"
                            className={BUTTON_SMALL}
                            onClick={() => setEditor({ side: 'soll', mode: 'create', managerId: null })}
                            title="Neue Stelle im SOLL"
                          >
                            <Plus size={14} aria-hidden />
                            <span className="max-xl:sr-only">Neue Stelle</span>
                          </button>
                        </div>
                      </header>
                      <div className="p-3">
                        <OrgTreeView
                          tree={board.soll}
                          departments={view.sollDepartments}
                          findingsByNode={view.sollFindings}
                          describe={view.describe}
                          governanceByNode={view.governanceByNode}
                          editing={treeEditing('soll')}
                          hint="Kacheln per Drag & Drop umhängen; Personen ohne Stelle kommen in den Mitarbeiter-Pool."
                        />
                        <PoolPanel
                          pool={board.sollPool}
                          vacancies={view.vacancies.length}
                          continuedEmployment={view.continuedEmployment}
                          releasableNodeId={releasableNodeId}
                          releasableOccupant={releasableOccupant}
                          draggedPerson={draggedPoolPerson}
                          onDragPerson={setDraggedPoolPerson}
                          onDropNode={(nodeId, occupantIndex) => confirmRelease(nodeId, 'VACATE', occupantIndex)}
                          onAssign={setAssignRequest}
                          onDismiss={dismissPoolPerson}
                        />
                      </div>
                    </section>
                  </div>
                </>
              ) : (
                tomView && (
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
                    applied={applied?.board === board ? applied.notice : null}
                    onUndo={undo}
                    onDerive={deriveTom}
                    onAdd={addCapability}
                    onChange={editCapability}
                    onRemove={removeCapability}
                    onApply={applyTomPlan}
                    onDismissApplied={() => setApplied(null)}
                    onShowOrg={() => setTab('org')}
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
      {preview !== null && <DocumentViewerModal meta={meta} markdown={preview} onClose={() => setPreview(null)} />}
    </div>
  )
}
