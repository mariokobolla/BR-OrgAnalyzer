import { useRef, useState, type ChangeEvent } from 'react'
import { ChevronDown, ChevronRight, ClipboardPaste, FileText, FileUp, ListTree, Plus } from 'lucide-react'
import { QUICK_INPUT_FORMAT, decodeTextFile, type QuickInputIssue } from '../utils/quickInput.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CARD } from './ui.ts'

interface QuickInputPanelProps {
  open: boolean
  onToggle: () => void
  text: string
  onTextChange: (text: string) => void
  issues: readonly QuickInputIssue[]
  onLoad: () => void
  onStartEmpty: () => void
  onInsertSample: () => void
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
  onStartEmpty,
  onInsertSample,
}: QuickInputPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [pasteHint, setPasteHint] = useState<PasteHint | null>(null)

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
      setPasteHint({
        ok: false,
        text: 'Der Browser gibt die Zwischenablage nicht frei. Das Eingabefeld ist aktiv: bitte mit Strg+V einfügen.',
      })
      return
    }
    const lineCount = clipboardText.split(/\r?\n/).filter((line) => line.trim() !== '').length
    if (lineCount === 0) {
      setPasteHint({
        ok: false,
        text: 'Die Zwischenablage enthält keinen Text. In Excel die Zellen markieren, mit Strg+C kopieren und erneut versuchen.',
      })
      return
    }
    if (text.trim() !== '' && !window.confirm('Die vorhandene Eingabe wird durch die Zwischenablage ersetzt. Fortfahren?')) {
      return
    }
    onTextChange(clipboardText)
    setPasteHint({ ok: true, text: `${lineCount === 1 ? '1 Zeile' : `${lineCount} Zeilen`} aus der Zwischenablage eingefügt.` })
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
          IST-Zustand laden (Schnelleingabe / CSV)
        </button>
      </h2>

      {open && (
        <div className="space-y-3 border-t border-slate-200 px-4 py-3">
          <p className="text-xs leading-relaxed text-slate-600">
            Eine Stelle je Zeile:{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800">{QUICK_INPUT_FORMAT}</code>
            <br />
            Einrückung mit Leerzeichen bedeutet Unterstellung. Alternativ nennt die Spalte Manager-ID (auch
            „Vorgesetzter“ oder „Reports To“) Stellen-ID, Personalnummer oder Namen der Führungskraft. Ein leerer Name
            oder „vakant“ kennzeichnet eine unbesetzte Stelle. Standorte dürfen als Klarname stehen („Frankfurt“ wird
            zu FRA). Mit Kopfzeile (Spalte „ID“, „Personalnummer“ oder „Name“ samt weiteren Spalten) ist die
            Spaltenreihenfolge frei; fehlende IDs werden fortlaufend vergeben (P001, P002 …). Die optionale Spalte
            „Strukturrolle“ (Bereichs-, Abteilungs-, Gruppen-, Team-/Sachgebietsleitung, Fachstruktur oder Vorstand)
            steuert die Governance-Prüfung; ohne Angabe wird sie aus der Stellenbezeichnung abgeleitet. Zeilen aus Excel lassen
            sich samt Kopfzeile einfügen – mit Strg+V oder über den Button „Aus Zwischenablage einfügen“.
          </p>

          <textarea
            ref={textareaRef}
            aria-label="Schnelleingabe der Stellen"
            className="block h-56 w-full resize-y rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-2 focus:outline-blue-600/30"
            value={text}
            onChange={(event) => {
              setPasteHint(null)
              onTextChange(event.target.value)
            }}
            placeholder={'P001; Anna Beispiel; Bereichsleitung; FRA; 14; PWM\n  P002; Bernd Muster; Teamleitung; FRA; 12'}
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
                  {issue.line > 0 && <strong>Zeile {issue.line}: </strong>}
                  {issue.message}
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" className={BUTTON_PRIMARY} onClick={onLoad}>
              <ListTree size={16} aria-hidden />
              Als IST-Zustand laden
            </button>
            <button type="button" className={BUTTON_SECONDARY} onClick={pasteFromClipboard}>
              <ClipboardPaste size={16} aria-hidden />
              Aus Zwischenablage einfügen
            </button>
            <button type="button" className={BUTTON_SECONDARY} onClick={onStartEmpty}>
              <Plus size={16} aria-hidden />
              Leere Organisation beginnen
            </button>
            <button type="button" className={BUTTON_SECONDARY} onClick={() => fileInputRef.current?.click()}>
              <FileUp size={16} aria-hidden />
              CSV-/Textdatei einlesen
            </button>
            <button type="button" className={BUTTON_SECONDARY} onClick={onInsertSample}>
              <FileText size={16} aria-hidden />
              Beispiel einfügen
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              className="hidden"
              onChange={readFile}
            />
          </div>
        </div>
      )}
    </section>
  )
}
