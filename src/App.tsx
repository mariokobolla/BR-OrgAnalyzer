import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Check, CircleAlert, FolderOpen, Network, Plus, RotateCcw, Undo2, X } from 'lucide-react'
import { DocumentViewerModal } from './components/DocumentViewerModal.tsx'
import { EditDialog, type ManagerOption } from './components/EditDialog.tsx'
import { ExportButtons } from './components/ExportButtons.tsx'
import { OrgTreeView, type TreeEditing } from './components/OrgTreeView.tsx'
import { QuickInputPanel } from './components/QuickInputPanel.tsx'
import { SummaryBar } from './components/SummaryBar.tsx'
import { BUTTON_SECONDARY, BUTTON_SMALL, CARD, INPUT, LABEL } from './components/ui.ts'
import { SAMPLE_QUICK_INPUT } from './sampleData.ts'
import type { DiffFinding, MeetingMeta, OrgTree } from './types.ts'
import { LOCATION_LABELS, analyzeDiff } from './utils/betrvg.ts'
import { downloadBlob } from './utils/download.ts'
import { describeFinding, nodeLabel } from './utils/findingText.ts'
import { exportToMeetingMarkdown, importFromMeetingMarkdown } from './utils/markdownExport.ts'
import { EMPTY_META, meetingFileName } from './utils/meetingDocument.ts'
import { copyFormattedEmailToClipboard, downloadOutlookDraft } from './utils/outlookExport.ts'
import { parseQuickInput, type QuickInputIssue } from './utils/quickInput.ts'
import { effectiveDepartments, flattenTree, indexTree, isInSubtree } from './utils/tree.ts'
import {
  addNode,
  canMoveNode,
  moveNode,
  nextNodeId,
  removeNode,
  updateNode,
  type NodeAttributes,
} from './utils/treeEdit.ts'

interface Board {
  ist: OrgTree
  soll: OrgTree
  /** Frühere SOLL-Stände für „Rückgängig“ */
  past: OrgTree[]
}

type Editor = { mode: 'edit'; nodeId: string } | { mode: 'create'; managerId: string | null }

interface Notice {
  kind: 'success' | 'error'
  text: string
}

const DEFAULT_GRADES = Array.from({ length: 15 }, (_, index) => index + 1)

/** Anzeigedauer von Erfolgsmeldungen in Millisekunden; Fehlermeldungen bleiben bis zum Schließen stehen. */
const NOTICE_DURATION = 8000

export default function App() {
  const [board, setBoard] = useState<Board | null>(null)
  const [meta, setMeta] = useState<MeetingMeta>(EMPTY_META)
  const [saved, setSaved] = useState<{ board: Board | null; meta: MeetingMeta }>({ board: null, meta: EMPTY_META })
  const [inputText, setInputText] = useState('')
  const [inputIssues, setInputIssues] = useState<QuickInputIssue[]>([])
  const [inputOpen, setInputOpen] = useState(true)
  const [editor, setEditor] = useState<Editor | null>(null)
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

    return {
      diff,
      sollById,
      istFindings,
      sollFindings,
      istDepartments: effectiveDepartments(board.ist),
      sollDepartments: effectiveDepartments(board.soll),
      gradeOptions: [...grades].sort((a, b) => a - b),
      locationOptions: [...locations],
      describe: (finding: DiffFinding) => describeFinding(finding, istById, sollById),
    }
  }, [board])

  const confirmDiscard = () => !dirty || window.confirm('Nicht exportierte Änderungen gehen verloren. Fortfahren?')

  const openBoard = (ist: OrgTree, soll: OrgTree, nextMeta: MeetingMeta) => {
    const next: Board = { ist, soll, past: [] }
    setBoard(next)
    setMeta(nextMeta)
    setSaved({ board: next, meta: nextMeta })
    setEditor(null)
    setInputOpen(false)
  }

  const loadIst = () => {
    const result = parseQuickInput(inputText)
    setInputIssues(result.issues)
    if (result.issues.length > 0 || !confirmDiscard()) return
    openBoard(result.tree, result.tree, meta)
    setNotice({
      kind: 'success',
      text: `IST-Zustand mit ${flattenTree(result.tree).length} Stellen geladen. Der SOLL-Baum startet als Kopie.`,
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
    setBoard((current) => {
      if (!current) return current
      const soll = update(current.soll)
      return soll === current.soll ? current : { ...current, soll, past: [...current.past, current.soll] }
    })

  const undo = () =>
    setBoard((current) =>
      current && current.past.length > 0
        ? { ...current, soll: current.past[current.past.length - 1], past: current.past.slice(0, -1) }
        : current,
    )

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
    const node = editor.mode === 'edit' ? view.sollById.get(editor.nodeId) : undefined
    if (editor.mode === 'edit' && !node) return null

    const newId = nextNodeId(board.ist, board.soll)
    const manager = editor.mode === 'create' && editor.managerId !== null ? view.sollById.get(editor.managerId) : undefined
    const initialManagerId = node ? node.managerId : (manager?.id ?? null)
    const initial: NodeAttributes = node
      ? {
          name: node.name,
          title: node.title,
          grade: node.grade,
          location: node.location,
          department: node.department,
          isInternal: node.isInternal,
        }
      : { name: '', title: '', grade: null, location: manager?.location ?? '', department: '', isInternal: true }
    const managerOptions: ManagerOption[] = flattenTree(board.soll)
      .filter((candidate) => !node || !isInSubtree(node, candidate.id))
      .map((candidate) => ({
        id: candidate.id,
        label: nodeLabel(candidate),
        department: view.sollDepartments.get(candidate.id) ?? '',
      }))

    return (
      <EditDialog
        key={node ? node.id : `neu-${newId}`}
        heading={node ? `Stelle ${node.id} bearbeiten` : `Neue Stelle ${newId}`}
        initial={initial}
        initialManagerId={initialManagerId}
        managerOptions={managerOptions}
        gradeOptions={view.gradeOptions}
        locationOptions={view.locationOptions}
        onClose={() => setEditor(null)}
        onSave={(attributes, managerId) => {
          const unchanged =
            node !== undefined &&
            managerId === initialManagerId &&
            (Object.keys(initial) as (keyof NodeAttributes)[]).every((key) => attributes[key] === initial[key])
          if (!unchanged) {
            changeSoll((soll) =>
              node
                ? moveNode(updateNode(soll, node.id, attributes), node.id, managerId)
                : addNode(soll, managerId, newId, attributes),
            )
          }
          setEditor(null)
        }}
      />
    )
  }

  const editing: TreeEditing | undefined =
    board && view
      ? {
          gradeOptions: view.gradeOptions,
          canMove: (nodeId, managerId) => canMoveNode(board.soll, nodeId, managerId),
          onMove: (nodeId, managerId) => changeSoll((soll) => moveNode(soll, nodeId, managerId)),
          onGradeChange: (nodeId, grade) => changeSoll((soll) => updateNode(soll, nodeId, { grade })),
          onEdit: (nodeId) => setEditor({ mode: 'edit', nodeId }),
          onAdd: (managerId) => setEditor({ mode: 'create', managerId }),
          onRemove: (nodeId) => changeSoll((soll) => removeNode(soll, nodeId)),
        }
      : undefined

  const setMetaField = (field: keyof MeetingMeta) => (event: ChangeEvent<HTMLInputElement>) =>
    setMeta((current) => ({ ...current, [field]: event.target.value }))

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
        {notice && (
          <div className="pointer-events-none absolute inset-x-0 top-full flex justify-center px-4 pt-2">
            <div
              role={notice.kind === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex max-w-3xl items-start gap-2 rounded-lg border px-3 py-2 text-sm shadow-lg ${notice.kind === 'error' ? 'border-red-300 bg-red-50 text-red-900' : 'border-emerald-300 bg-emerald-50 text-emerald-900'}`}
            >
              {notice.kind === 'error' ? (
                <CircleAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
              ) : (
                <Check size={18} className="mt-0.5 shrink-0" aria-hidden />
              )}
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
                <strong>1. IST laden:</strong> Stellen per Schnelleingabe oder CSV erfassen und als IST-Zustand laden.
              </li>
              <li>
                <strong>2. SOLL nachbauen:</strong> Kacheln im SOLL-Baum umhängen, Grades ändern, Stellen ergänzen.
                Versetzungen (§ 99), Höhergruppierungen und neue Stellen (§ 93) werden sofort markiert.
              </li>
              <li>
                <strong>3. Exportieren:</strong> Die Beschlussvorlage drucken oder als PDF speichern, als Word-Datei
                herunterladen oder per Outlook weitergeben. Die Markdown-Datei enthält zusätzlich den vollständigen
                Datenstand und lässt sich später wieder öffnen.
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

            <SummaryBar diff={view.diff} />

            <div className="grid items-start gap-4 md:grid-cols-2">
              <section className={CARD} aria-labelledby="ist-heading">
                <header className="flex min-h-12 items-center gap-2 border-b border-slate-200 px-4 py-2">
                  <h2 id="ist-heading" className="shrink-0 text-sm font-bold">
                    IST-Organisation
                  </h2>
                  <span className="truncate text-xs text-slate-500">{view.diff.summary.positionsOld} Stellen</span>
                </header>
                <div className="p-3">
                  <OrgTreeView
                    tree={board.ist}
                    departments={view.istDepartments}
                    findingsByNode={view.istFindings}
                    describe={view.describe}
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
                      onClick={() => setEditor({ mode: 'create', managerId: null })}
                      title="Neue Stelle"
                    >
                      <Plus size={14} aria-hidden />
                      <span className="max-xl:sr-only">Neue Stelle</span>
                    </button>
                    <button
                      type="button"
                      className={BUTTON_SMALL}
                      onClick={undo}
                      disabled={board.past.length === 0}
                      title="Letzte Änderung rückgängig machen"
                    >
                      <Undo2 size={14} aria-hidden />
                      <span className="max-xl:sr-only">Rückgängig</span>
                    </button>
                    <button
                      type="button"
                      className={BUTTON_SMALL}
                      onClick={() => changeSoll(() => board.ist)}
                      disabled={board.soll === board.ist}
                      title="SOLL auf den IST-Zustand zurücksetzen"
                    >
                      <RotateCcw size={14} aria-hidden />
                      <span className="max-xl:sr-only">Zurücksetzen</span>
                    </button>
                  </div>
                </header>
                <div className="p-3">
                  <OrgTreeView
                    tree={board.soll}
                    departments={view.sollDepartments}
                    findingsByNode={view.sollFindings}
                    describe={view.describe}
                    editing={editing}
                  />
                </div>
              </section>
            </div>
          </>
        )}
      </main>

      {renderEditor()}
      {preview !== null && <DocumentViewerModal meta={meta} markdown={preview} onClose={() => setPreview(null)} />}
    </div>
  )
}
