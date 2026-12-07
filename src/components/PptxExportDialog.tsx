import { useEffect, useId, useRef, useState } from 'react'
import { Presentation, TriangleAlert } from 'lucide-react'
import { LOCALES, LOCALE_NAMES, useI18n, type Locale } from '../i18n/index.ts'
import type { PowerPointScope } from '../utils/pptxFileName.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, HINT_TEXT, RADIO_OPTION } from './ui.ts'

interface PptxExportDialogProps {
  /** Umfang, der beim Öffnen vorgewählt ist (der gewählte Menüeintrag) */
  initialScope: PowerPointScope
  /** Das Design einer lokalen Vorlage ist aktiv und gilt für alle Dateien */
  designActive: boolean
  /** Name der Datei zu einem Umfang und einer Sprache, wie sie der Browser speichert */
  fileNameFor: (scope: PowerPointScope, locale: Locale) => string
  onConfirm: (scope: PowerPointScope, locales: Locale[]) => void
  onClose: () => void
}

const SCOPES: readonly PowerPointScope[] = ['both', 'soll', 'ist']

/**
 * Dialog „PowerPoint-Export“: Umfang (IST & SOLL, nur SOLL, nur IST) und Sprachen der Folien wählen. Je gewählter Sprache
 * entsteht eine eigene Datei; vorgewählt ist die Sprache der Oberfläche. Der Dialog erzeugt nichts selbst, er meldet nur die
 * Wahl (`onConfirm`).
 */
export function PptxExportDialog({ initialScope, designActive, fileNameFor, onConfirm, onClose }: PptxExportDialogProps) {
  const { locale, t } = useI18n()
  const text = t.pptxExport
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [scope, setScope] = useState<PowerPointScope>(initialScope)
  const [chosen, setChosen] = useState<readonly Locale[]>([locale])

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  // Immer in der festen Reihenfolge Deutsch, Englisch, Französisch, unabhängig von der Reihenfolge des Anklickens.
  const locales = LOCALES.filter((code) => chosen.includes(code))
  const toggle = (code: Locale) => setChosen((current) => (current.includes(code) ? current.filter((entry) => entry !== code) : [...current, code]))

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby={`${id}-heading`}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 open:flex"
    >
      <h2 id={`${id}-heading`} className="flex shrink-0 items-center gap-2 border-b border-slate-200 px-5 py-3 text-base font-bold">
        <Presentation size={18} className="text-orange-700" aria-hidden />
        {text.title}
      </h2>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <p className="text-sm text-slate-700">{text.intro}</p>

        <fieldset className="space-y-1.5">
          <legend className="mb-1 text-xs font-semibold text-slate-600">{text.scopeLegend}</legend>
          {SCOPES.map((value) => (
            <label key={value} className={RADIO_OPTION}>
              <input type="radio" name={`${id}-scope`} className="mt-1" checked={scope === value} onChange={() => setScope(value)} />
              <span>{text.scope[value]}</span>
            </label>
          ))}
        </fieldset>

        <fieldset className="space-y-1.5">
          <legend className="mb-1 text-xs font-semibold text-slate-600">{text.languagesLegend}</legend>
          {LOCALES.map((code) => (
            <label key={code} className={RADIO_OPTION}>
              <input type="checkbox" className="mt-1" checked={chosen.includes(code)} onChange={() => toggle(code)} />
              <span lang={code}>{LOCALE_NAMES[code]}</span>
            </label>
          ))}
          <span className={HINT_TEXT}>{text.languagesHint}</span>
        </fieldset>

        {locales.length === 0 ? (
          <p role="alert" className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 ring-1 ring-amber-200 ring-inset">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
            {text.atLeastOne}
          </p>
        ) : (
          <div className="space-y-1">
            <p className="font-mono text-xs break-all text-slate-600">{text.fileNames(locales.map((code) => fileNameFor(scope, code)).join(', '))}</p>
            {locales.length > 1 && <p className={HINT_TEXT}>{text.multipleDownloads(locales.length)}</p>}
          </div>
        )}
        {designActive && <p className={HINT_TEXT}>{text.designActive}</p>}
      </div>

      <div className="flex shrink-0 justify-end gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
        {/* close() statt onClose: So gibt der Browser den Fokus an die auslösende Schaltfläche zurück. */}
        <button type="button" className={BUTTON_SECONDARY} onClick={() => dialogRef.current?.close()}>
          {text.cancel}
        </button>
        <button type="button" className={BUTTON_PRIMARY} disabled={locales.length === 0} onClick={() => onConfirm(scope, locales)}>
          {text.create(Math.max(locales.length, 1))}
        </button>
      </div>
    </dialog>
  )
}
