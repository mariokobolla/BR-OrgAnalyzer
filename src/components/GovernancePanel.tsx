import { ChevronDown, ShieldCheck, Siren } from 'lucide-react'
import { OBS_CONFLICT_LABEL, OBS_NOTICE_TEXT, OBS_NOTICE_TITLE, type GovernanceHint } from '../utils/governance.ts'
import { CARD } from './ui.ts'

/** Roter Alarm bei Konflikten mit der Konzern-Regelungsabrede (Bank SE / OBS): immer sichtbar, nicht ausklappbar. */
function ObsConflictAlert({ conflicts }: { conflicts: readonly GovernanceHint[] }) {
  return (
    <section
      role="alert"
      aria-labelledby="obs-conflict-heading"
      className="rounded-xl border-2 border-red-600 bg-red-50 text-red-950 shadow-sm"
    >
      <h2 id="obs-conflict-heading" className="flex items-center gap-2 px-4 pt-3 text-sm font-bold text-red-900">
        <Siren size={18} className="shrink-0 text-red-700" aria-hidden />
        {OBS_CONFLICT_LABEL}
        <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">{conflicts.length}</span>
      </h2>
      <p className="px-4 pt-1.5 text-sm">
        <strong>{OBS_NOTICE_TITLE}:</strong> {OBS_NOTICE_TEXT}
      </p>
      {/* Bei vielen Konflikten scrollt die Liste, damit sie die Seite nicht verdrängt; per Tastatur erreichbar. */}
      <ul
        tabIndex={0}
        aria-label="Konflikte mit der Regelungsabrede"
        className="max-h-72 space-y-1.5 overflow-y-auto px-4 pt-2 pb-3 text-sm focus-visible:outline-2 focus-visible:outline-red-700"
      >
        {conflicts.map((conflict) => (
          <li key={`${conflict.rule}:${conflict.nodeIds.join(',')}`}>{conflict.text}</li>
        ))}
      </ul>
    </section>
  )
}

/** Hinweise zur Kompetenzordnung: ausklappbar, nicht blockierend. */
function KompetenzordnungHints({ hints }: { hints: readonly GovernanceHint[] }) {
  return (
    <details className={`${CARD} group`}>
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold focus-visible:outline-2 focus-visible:outline-blue-600 [&::-webkit-details-marker]:hidden">
        <ShieldCheck size={16} className="shrink-0 text-slate-600" aria-hidden />
        Governance-Hinweise zur Kompetenzordnung
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-300 ring-inset">
          {hints.length}
        </span>
        <span className="text-xs font-normal text-slate-500">nicht blockierend</span>
        <ChevronDown size={16} className="ml-auto shrink-0 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="space-y-3 border-t border-slate-200 px-4 py-3 text-sm">
        {hints.map((hint) => (
          <li key={`${hint.rule}:${hint.nodeIds.join(',')}`}>
            <p className="font-semibold">{hint.title}</p>
            <p className="mt-0.5 text-slate-700">{hint.text}</p>
            <p className="mt-0.5 text-xs text-slate-500 italic">Fundstelle: {hint.source}</p>
          </li>
        ))}
      </ul>
    </details>
  )
}

interface GovernancePanelProps {
  /** Hinweise zur Kompetenzordnung im Zuständigkeitsbereich des Betriebsrats */
  hints: readonly GovernanceHint[]
  /** Konflikte mit der Konzern-Regelungsabrede (Bank SE / Service-Gesellschaft OBS, Saarbrücken) */
  conflicts: readonly GovernanceHint[]
}

/**
 * Abgleich mit Regelungsabrede und Kompetenzordnung. Konflikte mit der Regelungsabrede stehen als roter Alarm oben,
 * die Hinweise zur Kompetenzordnung in einem ausklappbaren Feld. Nichts davon blockiert; ohne beides bleibt das Feld leer.
 */
export function GovernancePanel({ hints, conflicts }: GovernancePanelProps) {
  if (hints.length === 0 && conflicts.length === 0) return null

  return (
    <>
      {conflicts.length > 0 && <ObsConflictAlert conflicts={conflicts} />}
      {hints.length > 0 && <KompetenzordnungHints hints={hints} />}
    </>
  )
}
