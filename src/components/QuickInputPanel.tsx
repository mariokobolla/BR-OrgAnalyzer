import { useId, useRef, useState, type ChangeEvent } from 'react'
import { ChevronDown, ChevronRight, ClipboardPaste, FileSpreadsheet, FileText, FileUp, ListTree, Plus } from 'lucide-react'
import type { SampleId } from '../sampleData.ts'
import { QUICK_INPUT_FORMAT, decodeTextFile, type QuickInputIssue } from '../utils/quickInput.ts'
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
  /** Beispiele zur Auswahl; die Erläuterung steht unter der Auswahl */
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
            steuert die Governance-Prüfung; ohne Angabe wird sie aus der Stellenbezeichnung abgeleitet. Die optionale
            Spalte „FTE“ (auch „Teilzeitquote“, „Beschäftigungsgrad“, „Arbeitszeitanteil“, „Prozent“, „Kapazität“ oder
            „Stellenanteil“, z. B. 0,6 oder 60 %) nennt den Arbeitszeitanteil der Person von 0,1 bis 1,0; ohne Angabe
            gilt 1,0. Mehrere Zeilen mit derselben Stellen-ID und gleichen Stellenangaben, aber verschiedenen Personen
            (Job-Sharing, z. B. 60 % + 40 %) werden zu einer Stelle mit mehreren Besetzungen zusammengefasst; die
            Kapazität einer Stelle beträgt höchstens 1,0 FTE. Eine abweichende Planstellenkapazität nennt die
            optionale Spalte „Stellenkapazität“. Zeilen aus Excel lassen
            sich samt Kopfzeile einfügen – mit Strg+V oder über den Button „Aus Zwischenablage einfügen“.
          </p>
          {onLoadReturn && (
            <p className="text-xs leading-relaxed text-slate-600">
              <strong>HR-Rücklauf:</strong> Die von HR in Excel bearbeitete Datei „CSV: Alle Daten für HR“ (Spalte „Zustand“)
              einlesen oder einfügen und „Als neuen SOLL-Stand laden (HR-Rücklauf)“ wählen. Die Zeilen IST und Entfallen werden
              übersprungen, die Zeilen SOLL bilden den neuen SOLL-Stand, die Zeilen Pool 1 und Pool 2 den Mitarbeiter-Pool; das
              IST bleibt unverändert, „Rückgängig“ stellt den bisherigen Stand wieder her. Personalnummern mit führenden Nullen
              dürfen Excel nicht in Zahlen umwandeln (Spalte als Text formatieren).
            </p>
          )}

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
            {onLoadReturn && (
              <button
                type="button"
                className={BUTTON_SECONDARY}
                onClick={onLoadReturn}
                title="Für die von HR bearbeitete Datei „CSV: Alle Daten für HR“: Ersetzt das SOLL (und den Mitarbeiter-Pool), das IST bleibt unverändert."
              >
                <FileSpreadsheet size={16} aria-hidden />
                Als neuen SOLL-Stand laden (HR-Rücklauf)
              </button>
            )}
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
              Beispiel
            </label>
            <select
              id={sampleSelectId}
              className={`${INPUT} w-auto max-w-full`}
              value={sample.id}
              onChange={(event) => setSampleId(event.target.value as SampleId)}
            >
              {samples.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.label}
                </option>
              ))}
            </select>
            <button type="button" className={BUTTON_SECONDARY} onClick={() => onLoadSample(sample.id)}>
              <FileText size={16} aria-hidden />
              Beispiel laden
            </button>
            <p className="basis-full text-xs leading-relaxed text-slate-500">{sample.description}</p>
          </div>
        </div>
      )}
    </section>
  )
}
