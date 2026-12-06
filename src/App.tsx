import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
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
import { QuickInputPanel } from './components/QuickInputPanel.tsx'
import { SummaryBar } from './components/SummaryBar.tsx'
import { BUTTON_SECONDARY, BUTTON_SMALL, CARD, INPUT, LABEL } from './components/ui.ts'
import { SAMPLE_QUICK_INPUT } from './sampleData.ts'
import type { DiffFinding, MeetingMeta, OrgTree } from './types.ts'
import { LOCATION_LABELS, analyzeDiff, countStaffReduction, isVacant } from './utils/betrvg.ts'
import {
  adoptSollAsIst,
  copyIstToSoll,
  createBoard,
  editIst,
  editSoll,
  sameTree,
  undoBoard,
  type Board,
} from './utils/board.ts'
import { downloadBlob } from './utils/download.ts'
import { describeFinding, describeOccupation, nodeLabel, nodeLabelWithNumber } from './utils/findingText.ts'
import { analyzeObsConflicts } from './utils/governance.ts'
import { checkGovernance, groupGovernanceByNode } from './utils/governanceCheck.ts'
import { exportToMeetingMarkdown, importFromMeetingMarkdown } from './utils/markdownExport.ts'
import { EMPTY_META, meetingFileName } from './utils/meetingDocument.ts'
import { copyFormattedEmailToClipboard, downloadOutlookDraft } from './utils/outlookExport.ts'
import { parseQuickInput, summarizeWarnings, type QuickInputIssue } from './utils/quickInput.ts'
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

/** Welcher Baum bearbeitet wird: die Ausgangslage (IST) oder der geplante Stand (SOLL). */
type Side = 'ist' | 'soll'

type Editor = { side: Side } & ({ mode: 'edit'; nodeId: string } | { mode: 'create'; managerId: string | null })

/** Offener Besetzen-Dialog: die vakante Zielstelle und – beim Ziehen – die gewählte Person. */
interface FillRequest {
  targetId: string
  sourceId?: string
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
  const [notice, setNotice] = useState<Notice | null>(null)
  /** Markdown der Beschlussvorlage, solange die Druckvorschau geöffnet ist */
  const [preview, setPreview] = useState<string | null>(null)
  const [wordBusy, setWordBusy] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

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

  const view = useMemo(() => {
    if (!board) return null
    const diff = analyzeDiff(board.ist, board.soll)
    const istById = indexTree(board.ist)
    const sollById = indexTree(board.soll)

    // Entfallene Stellen gibt es nur noch im IST-Baum; alle übrigen Prüfpunkte gehören an die SOLL-Kachel.
    const istFindings = new Map<string, DiffFinding[]>()
    const sollFindings = new Map<string, DiffFinding[]>()
    for (const finding of diff.findings) {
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
    const governance = checkGovernance(board.ist, board.soll).filter((finding) => finding.brRelevant)

    return {
      diff,
      /** Verbleibsanfragen im BR-Bereich für den Zähler gegenüber dem Orientierungswert (§ 111 BetrVG) */
      staffReduction: countStaffReduction(diff.findings, board.ist),
      governance,
      governanceByNode: groupGovernanceByNode(governance),
      /** Konflikte mit der Konzern-Regelungsabrede: gelten unabhängig von der BR-Zuständigkeit der betroffenen Stelle */
      obsConflicts: analyzeObsConflicts(board.soll),
      istById,
      sollById,
      istFindings,
      sollFindings,
      istDepartments: effectiveDepartments(board.ist),
      sollDepartments: effectiveDepartments(board.soll),
      /** SOLL entspricht dem IST: nichts geplant, nichts zu übertragen */
      baselineEqual: sameTree(board.ist, board.soll),
      gradeOptions: [...grades].sort((a, b) => a - b),
      locationOptions: [...locations],
      describe: (finding: DiffFinding) => describeFinding(finding, istById, sollById),
    }
  }, [board])

  const confirmDiscard = () => !dirty || window.confirm('Nicht exportierte Änderungen gehen verloren. Fortfahren?')

  const openBoard = (ist: OrgTree, soll: OrgTree, nextMeta: MeetingMeta) => {
    const next = createBoard(ist, soll)
    setBoard(next)
    setMeta(nextMeta)
    setSaved({ board: next, meta: nextMeta })
    setEditor(null)
    setFillRequest(null)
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

  const openFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !confirmDiscard()) return
    try {
      const imported = importFromMeetingMarkdown(await file.text())
      openBoard(imported.ist, imported.soll, imported.meta)
      setInputIssues([])
      setNotice({ kind: 'success', text: `„${file.name}“ geladen.` })
    } catch (error) {
      setNotice({
        kind: 'error',
        text: error instanceof Error ? error.message : 'Die Datei konnte nicht gelesen werden.',
      })
    }
  }

  const changeSoll = (update: (soll: OrgTree) => OrgTree) =>
    setBoard((current) => (current ? editSoll(current, update) : current))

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
    if (!board || sameTree(board.ist, board.soll)) return
    const question =
      'Die geplanten Änderungen im SOLL werden verworfen: Das SOLL entspricht danach wieder dem IST. ' +
      '„Rückgängig“ stellt sie wieder her. Fortfahren?'
    if (!window.confirm(question)) return
    setBoard(copyIstToSoll(board))
    setNotice({ kind: 'success', text: 'Das SOLL entspricht jetzt dem IST-Stand.' })
  }

  const adoptSollAsBaseline = () => {
    if (!board || sameTree(board.ist, board.soll)) return
    const unsaved = dirty ? 'Der aktuelle Stand ist noch nicht als Markdown (.md) gesichert. ' : ''
    const question =
      `${unsaved}Der SOLL-Stand wird zur neuen Ausgangslage: Der bisherige IST-Stand wird ersetzt, und die Befunde ` +
      'beginnen von vorn. „Rückgängig“ stellt den vorherigen Stand wieder her. Fortfahren?'
    if (!window.confirm(question)) return
    setBoard(adoptSollAsIst(board))
    setNotice({
      kind: 'success',
      text: 'Der SOLL-Stand ist jetzt das IST. Weitere Änderungen im SOLL werden gegen diesen Stand verglichen.',
    })
  }

  /** Beschlussvorlage zum aktuellen Stand; null, solange keine Organisation geladen ist. */
  const currentMarkdown = () =>
    board && view ? exportToMeetingMarkdown(board.ist, board.soll, view.diff, { meta }) : null

  const exportMarkdown = () => {
    const markdown = currentMarkdown()
    if (markdown === null) return
    const fileName = meetingFileName(meta)
    downloadBlob(fileName, new Blob([markdown], { type: 'text/markdown;charset=utf-8' }))
    setSaved({ board, meta })
    setNotice({ kind: 'success', text: `Sitzungsvorlage „${fileName}“ erzeugt (Download-Ordner des Browsers).` })
  }

  const exportWord = async () => {
    if (!board || !view || wordBusy) return
    setWordBusy(true)
    try {
      // Die Word-Bibliothek ist groß und wird erst beim ersten Export nachgeladen.
      const { downloadWordDocument } = await import('./utils/wordExport.ts')
      const fileName = await downloadWordDocument(board.ist, board.soll, view.diff, meta)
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
            (Object.keys(initial) as (keyof NodeAttributes)[]).every((key) => attributes[key] === initial[key])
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

  /** Setzt die gewählte Person auf die Vakanz oder unterstellt sie ihr, je nach Antwort im Dialog. */
  const confirmFill = (targetId: string, choice: FillChoice) => {
    setFillRequest(null)
    if (!board) return
    if (choice.action === 'subordinate') {
      changeSoll((soll) => moveNode(soll, choice.sourceId, targetId))
      return
    }
    const next = fillVacancy(board.soll, choice.sourceId, targetId, { backfill: choice.backfill })
    const target = flattenTree(next).find((node) => node.id === targetId)
    if (next === board.soll || !target) {
      setNotice({ kind: 'error', text: 'Die Stelle konnte nicht besetzt werden: Sie ist nicht mehr vakant oder die Person ist nicht mehr verfügbar.' })
      return
    }
    changeSoll(() => next)
    setNotice({
      kind: 'success',
      text: describeOccupation({
        target,
        previousId: choice.sourceId,
        backfill: choice.backfill,
        findings: analyzeDiff(board.ist, next).findings,
      }),
    })
  }

  const renderFillDialog = () => {
    if (!board || !view || !fillRequest) return null
    const target = view.sollById.get(fillRequest.targetId)
    if (!target || !isVacant(target)) return null
    const preset = fillRequest.sourceId === undefined ? undefined : view.sollById.get(fillRequest.sourceId)
    if (fillRequest.sourceId !== undefined && !canFillVacancy(preset, target)) return null

    const candidates: FillCandidate[] = flattenTree(board.soll)
      .filter((candidate) => canFillVacancy(candidate, target))
      .map((candidate) => ({
        id: candidate.id,
        label: nodeLabelWithNumber(candidate),
        reports: candidate.children.length,
      }))

    return (
      <FillVacancyDialog
        key={`${target.id}-${fillRequest.sourceId ?? 'auswahl'}`}
        targetLabel={nodeLabel(target)}
        candidates={candidates}
        presetSourceId={fillRequest.sourceId}
        canSubordinate={fillRequest.sourceId !== undefined && canMoveNode(board.soll, fillRequest.sourceId, target.id)}
        onConfirm={(choice) => confirmFill(target.id, choice)}
        onClose={() => setFillRequest(null)}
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
      onRemove: (nodeId) => changeTree(side, (current) => removeNode(current, nodeId)),
      // Besetzen vakanter Stellen gehört zur Planung und gibt es nur im SOLL.
      fill:
        side === 'soll'
          ? {
              canFill: (sourceId, targetId) => canFillVacancy(byId.get(sourceId), byId.get(targetId)),
              onDropOnVacancy: (sourceId, targetId) => setFillRequest({ targetId, sourceId }),
              onFill: (targetId) => setFillRequest({ targetId }),
            }
          : undefined,
    }
  }

  const setMetaField = (field: keyof MeetingMeta) => (event: ChangeEvent<HTMLInputElement>) =>
    setMeta((current) => ({ ...current, [field]: event.target.value }))

  const noticeStyle = notice ? NOTICE_STYLES[notice.kind] : null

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
              onChange={openFile}
            />
            <ExportButtons
              disabled={!board}
              wordBusy={wordBusy}
              onPreview={() => setPreview(currentMarkdown())}
              onWord={exportWord}
              onOutlookDraft={exportOutlookDraft}
              onCopyMail={copyMail}
              onMarkdown={exportMarkdown}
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
                Versetzungen (§ 99), Höhergruppierungen und neue Stellen (§ 93) werden sofort markiert.
              </li>
              <li>
                <strong>3. Exportieren:</strong> Die Beschlussvorlage drucken oder als PDF speichern, als Word-Datei
                herunterladen oder per Outlook weitergeben. Die Markdown-Datei enthält zusätzlich den vollständigen
                Datenstand; in der Folgesitzung wird sie geöffnet und der SOLL-Stand zum neuen IST übernommen.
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
          onInsertSample={() => {
            setInputText(SAMPLE_QUICK_INPUT)
            setInputIssues([])
          }}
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

            <SummaryBar
              diff={view.diff}
              staffReduction={view.staffReduction}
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
                disabled={view.baselineEqual}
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
                  />
                </div>
              </section>
            </div>
          </>
        )}
      </main>

      {renderEditor()}
      {renderFillDialog()}
      {preview !== null && <DocumentViewerModal meta={meta} markdown={preview} onClose={() => setPreview(null)} />}
    </div>
  )
}
