import { BookOpen, Siren, TriangleAlert, UserMinus } from 'lucide-react'
import type { DiffResult, FindingKind, GovernanceFinding } from '../types.ts'
import {
  MAX_DIRECT_REPORTS,
  STAFF_REDUCTION_THRESHOLD,
  type ContinuedEmployment,
} from '../utils/betrvg.ts'
import { OBS_CONFLICT_LABEL } from '../utils/governance.ts'
import { countSeverities } from '../utils/governanceCheck.ts'
import { FINDING_STYLES } from './findingStyles.ts'
import { CARD } from './ui.ts'

interface SummaryItem {
  kind: FindingKind
  label: string
  /** Auch ohne Treffer anzeigen */
  always: boolean
}

const ITEMS: readonly SummaryItem[] = [
  { kind: 'VERSETZUNG_99', label: '§ 99 Versetzungen', always: true },
  { kind: 'HOEHERGRUPPIERUNG', label: 'Höhergruppierungen', always: true },
  { kind: 'NEUE_STELLE_93', label: 'Neue / unbesetzte Stellen (§ 93)', always: true },
  { kind: 'FUEHRUNGSSPANNE', label: `Führungsspannen über ${MAX_DIRECT_REPORTS}`, always: true },
  { kind: 'RUECKGRUPPIERUNG', label: 'Rückgruppierungen', always: false },
  { kind: 'EINGRUPPIERUNG', label: 'Sonstige Ein-/Umgruppierungen', always: false },
  { kind: 'ZUGANG_99', label: '§ 99 Zugänge', always: false },
  { kind: 'FREMDPERSONAL_92', label: 'Fremdpersonal (§ 92)', always: false },
  { kind: 'WEGFALL', label: 'Wegfall', always: false },
  { kind: 'VERBLEIB_POOL', label: 'Mitarbeiter-Pool (Verbleib ungeklärt)', always: false },
  { kind: 'STELLENAENDERUNG', label: 'Geänderte Stellen', always: false },
]

interface SummaryBarProps {
  diff: DiffResult
  /** Verbleibsanfragen: Eigenpersonal im BR-Bereich, dessen Stelle oder Besetzung ohne Weiterverwendung entfällt, und Personen im Mitarbeiter-Pool */
  staffReduction: number
  /** Prüfhinweis zur Weiterbeschäftigung: Personen im Pool und unbesetzte Stellen im SOLL zugleich */
  continuedEmployment: ContinuedEmployment | null
  /** Konflikte mit der Konzern-Regelungsabrede (Bank SE / Service-Gesellschaft OBS, Saarbrücken) */
  obsConflicts: number
  /** Befunde zur bankinternen Kompetenzordnung im Zuständigkeitsbereich des Betriebsrats (nicht blockierend) */
  governance: readonly GovernanceFinding[]
}

/** Live-Erkennung: Zähler der Prüfpunkte im Zuständigkeitsbereich des Betriebsrats. */
export function SummaryBar({ diff, staffReduction, continuedEmployment, obsConflicts, governance }: SummaryBarProps) {
  const relevant = diff.findings.filter((finding) => finding.brRelevant)
  const outside = diff.findings.length - relevant.length
  const { summary } = diff
  const thresholdReached = staffReduction >= STAFF_REDUCTION_THRESHOLD
  const { warnings, infos } = countSeverities(governance)

  return (
    <section aria-label="Live-Erkennung" className={`${CARD} flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3`}>
      <p className="text-sm">
        <span className="font-bold">Live-Erkennung</span>
        <span className="text-slate-500">
          {' '}
          · {summary.positionsNew} Stellen im SOLL (IST: {summary.positionsOld}), davon {summary.brRelevantNew} in
          BR-Zuständigkeit
        </span>
      </p>

      <ul className="flex flex-wrap gap-1.5">
        {obsConflicts > 0 && (
          <li
            title="Stellen aus Saarbrücken (OBS) im Organigramm der Bank SE oder Berichtslinien zwischen OBS und Bank: Details im roten Feld unter dieser Zeile."
            className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-1 text-xs font-bold text-white ring-1 ring-red-800 ring-inset"
          >
            <Siren size={13} aria-hidden />
            {OBS_CONFLICT_LABEL}: {obsConflicts}
          </li>
        )}
        {ITEMS.map((item) => {
          const amount = relevant.filter((finding) => finding.kind === item.kind).length
          if (amount === 0 && !item.always) return null
          const style = FINDING_STYLES[item.kind]
          const Icon = style.icon
          return (
            <li
              key={item.kind}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${amount > 0 ? style.badge : 'bg-slate-50 text-slate-500 ring-slate-300'}`}
            >
              <Icon size={13} aria-hidden />
              {item.label}: {amount}
            </li>
          )
        })}
        {continuedEmployment && (
          <li
            title={`${continuedEmployment.text} Details im Mitarbeiter-Pool unter dem SOLL-Baum.`}
            className="inline-flex items-center gap-1.5 rounded-full bg-amber-200 px-2.5 py-1 text-xs font-bold text-amber-950 ring-2 ring-amber-600 ring-inset"
          >
            <TriangleAlert size={13} aria-hidden />
            Weiterbeschäftigung prüfen: {continuedEmployment.poolPersons} im Pool · {continuedEmployment.vacancies}{' '}
            {continuedEmployment.vacancies === 1 ? 'Vakanz' : 'Vakanzen'}
            {continuedEmployment.partialVacancies !== undefined &&
              ` · ${continuedEmployment.partialVacancies} ${continuedEmployment.partialVacancies === 1 ? 'Teilvakanz' : 'Teilvakanzen'}`}
          </li>
        )}
        {staffReduction > 0 && (
          <li
            title={
              'Verbleibsanfragen: Eigenpersonal, dessen Stelle oder Besetzung entfällt, ohne anderweitig weitergeführt zu werden, ' +
              'und Personen im Mitarbeiter-Pool (ohne Planstelle). ' +
              `Orientierungswert für Personalabbau als Betriebsänderung (§ 111 BetrVG): ${STAFF_REDUCTION_THRESHOLD}.`
            }
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${thresholdReached ? 'bg-red-600 text-white ring-red-700' : FINDING_STYLES.WEGFALL.badge}`}
          >
            <UserMinus size={13} aria-hidden />
            Personalabbau (§ 111): {staffReduction} von {STAFF_REDUCTION_THRESHOLD}
            {thresholdReached && ' – Betriebsänderung prüfen'}
          </li>
        )}
        <li
          title={
            'Abgleich des SOLL-Zustands mit der bankinternen Kompetenzordnung (nicht blockierend): ' +
            `${warnings} ${warnings === 1 ? 'Warnung' : 'Warnungen'}, ${infos} ${infos === 1 ? 'Hinweis' : 'Hinweise'}. ` +
            'Details im ausklappbaren Feld unter dieser Zeile.'
          }
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${governance.length > 0 ? 'bg-blue-50 text-blue-900 ring-blue-300' : 'bg-slate-50 text-slate-500 ring-slate-300'}`}
        >
          <BookOpen size={13} aria-hidden />
          Bank-Governance: {governance.length} {governance.length === 1 ? 'Hinweis' : 'Hinweise'}
        </li>
      </ul>

      {outside > 0 && (
        <p className="text-xs text-slate-500">
          zzgl. {outside} außerhalb der BR-Zuständigkeit (grau gestrichelt, nur zur Information)
        </p>
      )}
    </section>
  )
}
