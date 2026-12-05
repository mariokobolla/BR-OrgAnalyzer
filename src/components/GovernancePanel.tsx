import { ChevronDown, ShieldCheck } from 'lucide-react'
import type { GovernanceHint } from '../utils/governance.ts'
import { CARD } from './ui.ts'

/** Abgleich mit der Kompetenzordnung: ausklappbare Hinweise, die nichts blockieren. Ohne Hinweise bleibt das Feld leer. */
export function GovernancePanel({ hints }: { hints: readonly GovernanceHint[] }) {
  if (hints.length === 0) return null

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
