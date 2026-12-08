import { useId, useRef, useState, type ChangeEvent } from 'react'
import { ChevronDown, ChevronRight, ClipboardPaste, FileSpreadsheet, FileText, FileUp, ListTree, Plus } from 'lucide-react'
import { useI18n } from '../i18n/index.ts'
import type { SampleId } from '../sampleData.ts'
import { decodeTextFile, type QuickInputIssue } from '../utils/quickInput.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CARD, INPUT } from './ui.ts'

interface QuickInputPanelProps {
  open: boolean
  onToggle: () => void
  text: string
  onTextChange: (text: string) => void
  issues: readonly QuickInputIssue[]
  onLoad: () => void
  /** Rücklauf von Human Resources als neuen SOLL-Stand laden; nur mit geladener Organisation (sonst fehlt die Schaltfläche) */
  onLoadReturn?: () => void
  onStartEmpty: () => void
  /** Beispiele zur Auswahl; Bezeichnung und Erläuterung stehen in der Sprache der Oberfläche im Wörterbuch (`samples`) */
  samples: readonly { id: SampleId; label: string; description: string }[]
  onLoadSample: (id: SampleId) => void
}

/** Rückmeldung zum Einfügen aus der Zwischenablage; `ok: false` weist auf ein Problem hin. */
interface PasteHint {
  ok: boolean
  text: string
}

export function QuickInputPanel({
  open,
  onToggle,
  text,
  onTextChange,
  issues,
  onLoad,
  onLoadReturn,
  onStartEmpty,
  samples,
  onLoadSample,
}: QuickInputPanelProps) {
  const { t } = useI18n()
  const texts = t.quickInput
  const panel = texts.panel
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const sampleSelectId = useId()
  const [pasteHint, setPasteHint] = useState<PasteHint | null>(null)
  const [sampleId, setSampleId] = useState<SampleId>(samples[0].id)
  const sample = samples.find((candidate) => candidate.id === sampleId) ?? samples[0]

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onTextChange(decodeTextFile(await file.arrayBuffer()))
  }

  const pasteFromClipboard = async () => {
    setPasteHint(null)
    let clipboardText: string
    try {
      clipboardText = await navigator.clipboard.readText()
    } catch {
      // Ohne Berechtigung, in älteren Browsern oder in unsicheren Kontexten bleibt nur das Einfügen von Hand.
      textareaRef.current?.focus()
      setPasteHint({ ok: false, text: panel.clipboardBlocked })
      return
    }
    const lineCount = clipboardText.split(/\r?\n/).filter((line) => line.trim() !== '').length
    if (lineCount === 0) {
      setPasteHint({ ok: false, text: panel.clipboardEmpty })
      return
    }
    if (text.trim() !== '' && !window.confirm(panel.confirmReplace)) {
      return
    }
    onTextChange(clipboardText)
    setPasteHint({ ok: true, text: panel.pasted(lineCount) })
  }

  return (
    <section className={CARD}>
      <h2>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-4 py-3 text-left text-sm font-bold focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          {open ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
          {panel.title}
        </button>
      </h2>

      {open && (
        <div className="space-y-3 border-t border-slate-200 px-4 py-3">
          <p className="text-xs leading-relaxed text-slate-600">
            {panel.formatIntro}{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800">{texts.format}</code>
            <br />
            {panel.help}
          </p>
          {onLoadReturn && (
            <p className="text-xs leading-relaxed text-slate-600">
              <strong>{panel.returnTitle}</strong> {panel.returnHelp}
            </p>
          )}

          <textarea
            ref={textareaRef}
            aria-label={panel.inputLabel}
            className="block h-56 w-full resize-y rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-2 focus:outline-blue-600/30"
            value={text}
            onChange={(event) => {
              setPasteHint(null)
              onTextChange(event.target.value)
            }}
            placeholder={`${panel.placeholderRoot}\n  ${panel.placeholderChild}`}
            spellCheck={false}
            wrap="off"
          />

          {pasteHint && (
            <p
              role="status"
              className={`rounded-md border px-3 py-2 text-xs ${pasteHint.ok ? 'border-slate-300 bg-slate-50 text-slate-700' : 'border-amber-300 bg-amber-50 text-amber-900'}`}
            >
              {pasteHint.text}
            </p>
          )}

          {issues.length > 0 && (
            <ul role="alert" className="space-y-0.5 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900">
              {issues.map((issue, index) => (
                <li key={index}>
                  {issue.line > 0 && <strong>{panel.line(issue.line)}</strong>}
                  {issue.message}
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" className={BUTTON_PRIMARY} onClick={onLoad}>
              <ListTree size={16} aria-hidden />
              {panel.load}
            </button>
            {onLoadReturn && (
              <button type="button" className={BUTTON_SECONDARY} onClick={onLoadReturn} title={panel.loadReturnTitle}>
                <FileSpreadsheet size={16} aria-hidden />
                {panel.loadReturn}
              </button>
            )}
            <button type="button" className={BUTTON_SECONDARY} onClick={pasteFromClipboard}>
              <ClipboardPaste size={16} aria-hidden />
              {panel.paste}
            </button>
            <button type="button" className={BUTTON_SECONDARY} onClick={onStartEmpty}>
              <Plus size={16} aria-hidden />
              {panel.startEmpty}
            </button>
            <button type="button" className={BUTTON_SECONDARY} onClick={() => fileInputRef.current?.click()}>
              <FileUp size={16} aria-hidden />
              {panel.readFile}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              className="hidden"
              onChange={readFile}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
            <label htmlFor={sampleSelectId} className="text-xs font-semibold text-slate-600">
              {panel.example}
            </label>
            <select
              id={sampleSelectId}
              className={`${INPUT} w-auto max-w-full`}
              value={sample.id}
              onChange={(event) => setSampleId(event.target.value as SampleId)}
            >
              {samples.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {texts.samples[candidate.id].label}
                </option>
              ))}
            </select>
            <button type="button" className={BUTTON_SECONDARY} onClick={() => onLoadSample(sample.id)}>
              <FileText size={16} aria-hidden />
              {panel.loadExample}
            </button>
            <p className="basis-full text-xs leading-relaxed text-slate-500">{texts.samples[sample.id].description}</p>
          </div>
        </div>
      )}
    </section>
  )
}
