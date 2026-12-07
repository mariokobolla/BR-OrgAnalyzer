import { useId } from 'react'
import { Focus, Scissors } from 'lucide-react'
import type { XmlScope } from '../utils/xmlSerialization.ts'
import { BUTTON_SMALL } from './ui.ts'

/** Was die Exporte (Druckvorschau, Word, PowerPoint, Outlook, Markdown, XML) enthalten: den Gesamtstand oder den Teilbaum im Fokus. */
export type ExportScope = 'full' | 'focus'

interface FocusNoteProps {
  /** Wurzel des Fokus, z. B. „P002 Abteilungsleitung Zahlungsverkehr“ */
  label: string
  /** Wo der Hinweis steht: über der Live-Erkennung im Organigramm oder über dem TOM-Designer */
  subject: 'org' | 'tom'
  exportScope: ExportScope
  onExportScopeChange: (scope: ExportScope) => void
  onClear: () => void
}

/**
 * Hinweis, solange ein Fokus aktiv ist: Die Bäume zeigen nur den Teilbaum, die Auswertung gilt aber weiter für die ganze
 * Organisation. Hier wählt man auch, ob Exporte den Gesamtstand oder nur den Ausschnitt enthalten.
 */
export function FocusNote({ label, subject, exportScope, onExportScopeChange, onClear }: FocusNoteProps) {
  const name = useId()
  return (
    <section
      aria-label="Fokus aktiv"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-blue-300 bg-blue-50 px-4 py-2.5 text-sm text-blue-950"
    >
      <Focus size={16} className="shrink-0 text-blue-800" aria-hidden />
      <p className="min-w-64 flex-1">
        <strong>Fokus auf „{label}“.</strong>{' '}
        {subject === 'org'
          ? 'Die Bäume zeigen nur diesen Teilbaum. Live-Erkennung, Prüfpunkte und der Schwellenwert (§ 111 BetrVG) beziehen sich weiterhin auf die gesamte Organisation.'
          : 'Das TOM und die FTE-Bilanz gelten weiterhin für die gesamte Organisation, nicht nur für den Teilbaum.'}
      </p>
      <div role="radiogroup" aria-label="Umfang der Exporte" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className="font-semibold">Exporte enthalten:</span>
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input type="radio" name={name} checked={exportScope === 'full'} onChange={() => onExportScopeChange('full')} />
          Gesamtstand
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input type="radio" name={name} checked={exportScope === 'focus'} onChange={() => onExportScopeChange('focus')} />
          Fokus-Ausschnitt
        </label>
      </div>
      <button type="button" className={BUTTON_SMALL} onClick={onClear}>
        Fokus aufheben
      </button>
      {exportScope === 'focus' && (
        <p className="basis-full text-xs text-blue-900">
          Im Ausschnitt gelten Prüfpunkte und Schwellenwerte nur für den Teilbaum; Titel und Dateiname tragen den Zusatz
          „Ausschnitt“. Als XML entsteht ein Teilstand, den „Teil-XML zusammenführen“ wieder in den Gesamtstand führt. Das
          Speichern eines Ausschnitts gilt nicht als Sicherung des Gesamtstands.
        </p>
      )}
    </section>
  )
}

/** Hinweis, solange ein Teilstand (Teil-XML) geöffnet ist: Alle Auswertungen beziehen sich nur auf den Ausschnitt. */
export function PartialNote({ scope }: { scope: XmlScope }) {
  const where = [scope.rootId ? `Wurzel ${scope.rootId}` : '', scope.department ?? ''].filter(Boolean).join(', ')
  return (
    <section
      aria-label="Teilstand geöffnet"
      className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-950"
    >
      <Scissors size={16} className="mt-0.5 shrink-0 text-amber-800" aria-hidden />
      <p>
        <strong>Teilstand geöffnet{where ? ` (${where})` : ''}.</strong> Der Datenstand enthält nur diesen Teilbaum:
        Prüfpunkte und Schwellenwerte (§ 111 BetrVG) gelten nur für den Ausschnitt, nicht für die gesamte Organisation. „XML
        speichern“ behält den Umfang; in den Gesamtstand führt ihn „Teil-XML zusammenführen“ zurück.
      </p>
    </section>
  )
}
