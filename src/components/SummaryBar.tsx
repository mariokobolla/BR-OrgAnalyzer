import { BookOpen, ShieldUser, Siren, TriangleAlert, UserMinus, type LucideIcon } from 'lucide-react'
import { useI18n, type Messages } from '../i18n/index.ts'
import type { DiffFinding, DiffResult, FindingKind, GovernanceFinding } from '../types.ts'
import {
  MAX_DIRECT_REPORTS,
  STAFF_REDUCTION_THRESHOLD,
  type ContinuedEmployment,
} from '../utils/betrvg.ts'
import { obsConflictLabel } from '../utils/governance.ts'
import { countSeverities } from '../utils/governanceCheck.ts'
import { FINDING_STYLES } from './findingStyles.ts'
import { CARD } from './ui.ts'

/** Kennung eines Zählers; zugleich Schlüssel seiner Bezeichnung im Wörterbuch (`summary.bar.items`) */
type ItemKey = keyof Messages['summary']['bar']['items']

interface SummaryItem {
  /** Eindeutiger Schlüssel; Pool 1 und Pool 2 teilen sich die Befundart `VERBLEIB_POOL` */
  key: ItemKey
  kind: FindingKind
  /** Auch ohne Treffer anzeigen */
  always: boolean
  /** Welche Befunde der Art zählen; ohne Angabe alle */
  matches?: (finding: DiffFinding) => boolean
  /**
   * Zählt nur Befunde zu leitenden Angestellten (§ 5 Abs. 3 BetrVG, Mitteilung nach § 105 BetrVG); alle anderen Zähler
   * lassen sie aus, damit die Zähler zu § 99 BetrVG zur Beschlussvorlage passen.
   */
  executive?: true
  /** Eigene Farben für den Zähler; ohne Angabe die der Befundart */
  badge?: string
  /** Eigenes Symbol; ohne Angabe das der Befundart */
  icon?: LucideIcon
}

const ITEMS: readonly SummaryItem[] = [
  { key: 'VERSETZUNG_99', kind: 'VERSETZUNG_99', always: true },
  { key: 'HOEHERGRUPPIERUNG', kind: 'HOEHERGRUPPIERUNG', always: true },
  { key: 'NEUE_STELLE_93', kind: 'NEUE_STELLE_93', always: true },
  { key: 'FUEHRUNGSSPANNE', kind: 'FUEHRUNGSSPANNE', always: true },
  { key: 'RUECKGRUPPIERUNG', kind: 'RUECKGRUPPIERUNG', always: false },
  { key: 'EINGRUPPIERUNG', kind: 'EINGRUPPIERUNG', always: false },
  { key: 'ZUGANG_99', kind: 'ZUGANG_99', always: false },
  {
    key: 'MITTEILUNG_105',
    kind: 'VERSETZUNG_99',
    always: false,
    matches: () => true,
    executive: true,
    badge: 'bg-slate-100 text-slate-800 ring-slate-500/60',
    icon: ShieldUser,
  },
  { key: 'FREMDPERSONAL_92', kind: 'FREMDPERSONAL_92', always: false },
  { key: 'WEGFALL', kind: 'WEGFALL', always: false },
  {
    key: 'POOL1',
    kind: 'VERBLEIB_POOL',
    always: false,
    matches: (finding) => finding.kind === 'VERBLEIB_POOL' && finding.transfer !== true,
  },
  {
    key: 'POOL2',
    kind: 'VERBLEIB_POOL',
    always: false,
    matches: (finding) => finding.kind === 'VERBLEIB_POOL' && finding.transfer === true,
    badge: 'bg-indigo-50 text-indigo-900 ring-indigo-300',
  },
  { key: 'STELLENAENDERUNG', kind: 'STELLENAENDERUNG', always: false },
]

interface SummaryBarProps {
  diff: DiffResult
  /** Verbleibsanfragen: Eigenpersonal im BR-Bereich, dessen Stelle oder Besetzung ohne Weiterverwendung entfällt, und Personen in Pool 1 */
  staffReduction: number
  /** Prüfhinweis zur Weiterbeschäftigung: Personen in Pool 1 und unbesetzte Stellen im SOLL zugleich */
  continuedEmployment: ContinuedEmployment | null
  /** Konflikte mit der Konzern-Regelungsabrede (Bank SE / Service-Gesellschaft OBS, Saarbrücken) */
  obsConflicts: number
  /** Befunde zur bankinternen Kompetenzordnung im Zuständigkeitsbereich des Betriebsrats (nicht blockierend) */
  governance: readonly GovernanceFinding[]
  /** Käufer-Niederlassung im Aufbau: Pool 2 heißt dort „Übergang ohne Stelle“ (es gibt nur diesen Pool) */
  acquirer?: boolean
}

/** Live-Erkennung: Zähler der Prüfpunkte im Zuständigkeitsbereich des Betriebsrats. */
export function SummaryBar({ diff, staffReduction, continuedEmployment, obsConflicts, governance, acquirer = false }: SummaryBarProps) {
  const { locale, t } = useI18n()
  const text = t.summary.bar
  const relevant = diff.findings.filter((finding) => finding.brRelevant)
  const outside = diff.findings.length - relevant.length
  const { summary } = diff
  const thresholdReached = staffReduction >= STAFF_REDUCTION_THRESHOLD
  const { warnings, infos } = countSeverities(governance)
  const labelOf = (key: ItemKey): string =>
    key === 'FUEHRUNGSSPANNE'
      ? text.items.FUEHRUNGSSPANNE(MAX_DIRECT_REPORTS)
      : key === 'POOL2' && acquirer
        ? text.acquirerPool
        : text.items[key]

  return (
    <section aria-label={text.title} className={`${CARD} flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3`}>
      <p className="text-sm">
        <span className="font-bold">{text.title}</span>
        <span className="text-slate-500">
          {' '}
          {text.headline(summary.positionsNew, summary.positionsOld, summary.brRelevantNew)}
        </span>
      </p>

      <ul className="flex flex-wrap gap-1.5">
        {obsConflicts > 0 && (
          <li
            title={text.obsTitle}
            className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-1 text-xs font-bold text-white ring-1 ring-red-800 ring-inset"
          >
            <Siren size={13} aria-hidden />
            {text.counter(obsConflictLabel(locale), obsConflicts)}
          </li>
        )}
        {ITEMS.map((item) => {
          const amount = relevant.filter(
            (finding) =>
              (finding.executive === true) === (item.executive === true) &&
              (item.matches ? item.matches(finding) : finding.kind === item.kind),
          ).length
          if (amount === 0 && !item.always) return null
          const style = FINDING_STYLES[item.kind]
          const Icon = item.icon ?? style.icon
          return (
            <li
              key={item.key}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${amount > 0 ? (item.badge ?? style.badge) : 'bg-slate-50 text-slate-500 ring-slate-300'}`}
            >
              <Icon size={13} aria-hidden />
              {text.counter(labelOf(item.key), amount)}
            </li>
          )
        })}
        {continuedEmployment && (
          <li
            title={text.continued.title(continuedEmployment.text)}
            className="inline-flex items-center gap-1.5 rounded-full bg-amber-200 px-2.5 py-1 text-xs font-bold text-amber-950 ring-2 ring-amber-600 ring-inset"
          >
            <TriangleAlert size={13} aria-hidden />
            {text.continued.chip(continuedEmployment.poolPersons, continuedEmployment.vacancies)}
            {continuedEmployment.partialVacancies !== undefined &&
              text.continued.partial(continuedEmployment.partialVacancies)}
          </li>
        )}
        {staffReduction > 0 && (
          <li
            title={text.staffReduction.title(STAFF_REDUCTION_THRESHOLD)}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${thresholdReached ? 'bg-red-600 text-white ring-red-700' : FINDING_STYLES.WEGFALL.badge}`}
          >
            <UserMinus size={13} aria-hidden />
            {text.staffReduction.chip(staffReduction, STAFF_REDUCTION_THRESHOLD)}
            {thresholdReached && text.staffReduction.reached}
          </li>
        )}
        <li
          title={text.governanceTitle(warnings, infos)}
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${governance.length > 0 ? 'bg-blue-50 text-blue-900 ring-blue-300' : 'bg-slate-50 text-slate-500 ring-slate-300'}`}
        >
          <BookOpen size={13} aria-hidden />
          {t.summary.governance.heading(governance.length)}
        </li>
      </ul>

      {outside > 0 && <p className="text-xs text-slate-500">{text.outside(outside)}</p>}
    </section>
  )
}
