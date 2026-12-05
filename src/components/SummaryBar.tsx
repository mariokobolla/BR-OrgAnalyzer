import type { DiffResult, FindingKind } from '../types.ts'
import { MAX_DIRECT_REPORTS } from '../utils/betrvg.ts'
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
  { kind: 'WEGFALL', label: 'Wegfall', always: false },
  { kind: 'STELLENAENDERUNG', label: 'Geänderte Stellen', always: false },
]

/** Live-Erkennung: Zähler der Prüfpunkte im Zuständigkeitsbereich des Betriebsrats. */
export function SummaryBar({ diff }: { diff: DiffResult }) {
  const relevant = diff.findings.filter((finding) => finding.brRelevant)
  const outside = diff.findings.length - relevant.length
  const { summary } = diff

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
      </ul>

      {outside > 0 && (
        <p className="text-xs text-slate-500">
          zzgl. {outside} außerhalb der BR-Zuständigkeit (grau gestrichelt, nur zur Information)
        </p>
      )}
    </section>
  )
}
