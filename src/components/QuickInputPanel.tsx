import { useRef, type ChangeEvent } from 'react'
import { ChevronDown, ChevronRight, ClipboardPaste, FileUp, ListTree, Plus } from 'lucide-react'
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

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onTextChange(decodeTextFile(await file.arrayBuffer()))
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
            Einrückung mit Leerzeichen bedeutet Unterstellung (alternativ die Spalte Manager-ID mit Stellen-ID oder
            Personalnummer). Ein leerer Name oder „vakant“ kennzeichnet eine unbesetzte Stelle. Mit Kopfzeile (Spalte
            „ID“ oder „Personalnummer“) ist die Spaltenreihenfolge frei; Zeilen aus Excel lassen sich samt Kopfzeile
            mit Strg+V einfügen. Ohne Spalte „ID“ werden die Stellen-IDs automatisch vergeben.
          </p>

          <textarea
            aria-label="Schnelleingabe der Stellen"
            className="block h-56 w-full resize-y rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-2 focus:outline-blue-600/30"
            value={text}
            onChange={(event) => onTextChange(event.target.value)}
            placeholder={'P001; Anna Beispiel; Bereichsleitung; FRA; 14; PWM\n  P002; Bernd Muster; Teamleitung; FRA; 12'}
            spellCheck={false}
            wrap="off"
          />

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
            <button type="button" className={BUTTON_SECONDARY} onClick={onStartEmpty}>
              <Plus size={16} aria-hidden />
              Leere Organisation beginnen
            </button>
            <button type="button" className={BUTTON_SECONDARY} onClick={() => fileInputRef.current?.click()}>
              <FileUp size={16} aria-hidden />
              CSV-/Textdatei einlesen
            </button>
            <button type="button" className={BUTTON_SECONDARY} onClick={onInsertSample}>
              <ClipboardPaste size={16} aria-hidden />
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
