import { BookOpen, ChevronDown, Info, Siren, TriangleAlert } from 'lucide-react'
import { useI18n } from '../i18n/index.ts'
import type { GovernanceFinding } from '../types.ts'
import { obsConflictLabel, obsNoticeText, obsNoticeTitle, type ObsConflict } from '../utils/governance.ts'
import { countSeverities, severityPrefix } from '../utils/governanceCheck.ts'
import { CARD } from './ui.ts'

/** Roter Alarm bei Konflikten mit der Konzern-Regelungsabrede (Bank SE / OBS): immer sichtbar, nicht ausklappbar. */
function ObsConflictAlert({ conflicts }: { conflicts: readonly ObsConflict[] }) {
  const { locale, t } = useI18n()
  const text = t.summary.governance
  return (
    <section
      role="alert"
      aria-labelledby="obs-conflict-heading"
      className="rounded-xl border-2 border-red-600 bg-red-50 text-red-950 shadow-sm"
    >
      <h2 id="obs-conflict-heading" className="flex items-center gap-2 px-4 pt-3 text-sm font-bold text-red-900">
        <Siren size={18} className="shrink-0 text-red-700" aria-hidden />
        {obsConflictLabel(locale)}
        <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">{conflicts.length}</span>
      </h2>
      <p className="px-4 pt-1.5 text-sm">
        <strong>{text.noticeLabel(obsNoticeTitle(locale))}</strong> {obsNoticeText(locale)}
      </p>
      {/* Bei vielen Konflikten scrollt die Liste, damit sie die Seite nicht verdrängt; per Tastatur erreichbar. */}
      <ul
        tabIndex={0}
        aria-label={text.conflictsLabel}
        className="max-h-72 space-y-1.5 overflow-y-auto px-4 pt-2 pb-3 text-sm focus-visible:outline-2 focus-visible:outline-red-700"
      >
        {conflicts.map((conflict) => (
          <li key={`${conflict.rule}:${conflict.nodeIds.join(',')}`}>{conflict.text}</li>
        ))}
      </ul>
    </section>
  )
}

/** Bank-Governance: Befunde zur Kompetenzordnung, ausklappbar und nicht blockierend. Jeder Befund nennt seine Fundstelle. */
function BankGovernance({ findings }: { findings: readonly GovernanceFinding[] }) {
  const { locale, t } = useI18n()
  const text = t.summary.governance
  const { warnings } = countSeverities(findings)
  return (
    <details className={`${CARD} group`}>
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold focus-visible:outline-2 focus-visible:outline-blue-600 [&::-webkit-details-marker]:hidden">
        <BookOpen size={16} className="shrink-0 text-blue-700" aria-hidden />
        {text.heading(findings.length)}
        {warnings > 0 && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-300 ring-inset">
            {text.warnings(warnings)}
          </span>
        )}
        <span className="text-xs font-normal text-slate-500">{text.nonBlocking}</span>
        <ChevronDown size={16} className="ml-auto shrink-0 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="space-y-2 border-t border-slate-200 px-4 py-3 text-sm">
        {findings.map((finding, index) => {
          const warning = finding.severity === 'warning'
          const Icon = warning ? TriangleAlert : Info
          return (
            <li key={`${finding.rule}:${finding.nodeIds.join(',')}:${index}`} className="flex gap-2">
              <Icon size={15} className={`mt-0.5 shrink-0 ${warning ? 'text-amber-600' : 'text-blue-600'}`} aria-hidden />
              <p>
                <span className="font-semibold">{severityPrefix(finding.severity, locale)}</span> {finding.text}
              </p>
            </li>
          )
        })}
      </ul>
    </details>
  )
}

interface GovernancePanelProps {
  /** Befunde zur Kompetenzordnung im Zuständigkeitsbereich des Betriebsrats */
  findings: readonly GovernanceFinding[]
  /** Konflikte mit der Konzern-Regelungsabrede (Bank SE / Service-Gesellschaft OBS, Saarbrücken) */
  conflicts: readonly ObsConflict[]
}

/**
 * Abgleich mit Regelungsabrede und Kompetenzordnung. Konflikte mit der Regelungsabrede stehen als roter Alarm oben,
 * die Befunde zur Kompetenzordnung in einem ausklappbaren Feld. Nichts davon blockiert; ohne beides bleibt das Feld leer.
 */
export function GovernancePanel({ findings, conflicts }: GovernancePanelProps) {
  if (findings.length === 0 && conflicts.length === 0) return null

  return (
    <>
      {conflicts.length > 0 && <ObsConflictAlert conflicts={conflicts} />}
      {findings.length > 0 && <BankGovernance findings={findings} />}
    </>
  )
}
