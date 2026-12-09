import { useState, type ReactNode } from 'react'
import { ChevronDown, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useI18n } from '../i18n/index.ts'
import { sharePercent, TONE_CLASSES, type Tone } from './cockpitView.ts'
import { BUTTON_SMALL, CARD } from './ui.ts'

/** Gemeinsame Bausteine der Bereiche des Restrukturierungs-Cockpits: aufklappbarer Abschnitt, Kennzeichen, Balken, Listenbremse. */

const CHIP = 'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset'

const TONE_ICONS: Readonly<Record<Tone, LucideIcon | null>> = {
  ok: CircleCheck,
  warn: TriangleAlert,
  bad: TriangleAlert,
  info: Info,
  neutral: null,
}

interface StatusChipProps {
  tone: Tone
  children: ReactNode
  title?: string
  /** Eigenes Symbol statt des Symbols der Aussage (✓ bzw. ⚠); `null` ohne Symbol */
  icon?: LucideIcon | null
  /** Meldet Änderungen dem Screenreader (`role="status"`), z. B. wenn die Bilanz ausgeglichen wird */
  live?: boolean
}

/** Kennzeichen mit Symbol und Text: Das Symbol (✓ bzw. ⚠) und der Text tragen die Aussage, die Farbe unterstützt sie nur. */
export function StatusChip({ tone, children, title, icon, live = false }: StatusChipProps) {
  const Icon = icon === undefined ? TONE_ICONS[tone] : icon
  return (
    <span role={live ? 'status' : undefined} title={title} className={`${CHIP} ${TONE_CLASSES[tone]}`}>
      {Icon && <Icon size={13} className="shrink-0" aria-hidden />}
      {children}
    </span>
  )
}

interface CockpitSectionProps {
  /** DOM-Kennung des Abschnitts (Sprungziel) */
  id: string
  icon: LucideIcon
  title: string
  /** Kennzahlen in der Titelzeile; sie bleiben auch zugeklappt sichtbar */
  badges?: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}

/**
 * Aufklappbarer Abschnitt (`<details>`): Per Tastatur bedienbar wie jedes Aufklappfeld. Der Inhalt entsteht erst beim ersten
 * Aufklappen und bleibt danach erhalten (Eingaben, Bildlauf und Auswahl gehen beim Zuklappen nicht verloren).
 */
export function CockpitSection({ id, icon: Icon, title, badges, open, onOpenChange, children }: CockpitSectionProps) {
  const [opened, setOpened] = useState(open)
  if (open && !opened) setOpened(true)
  return (
    <details id={id} open={open} onToggle={(event) => onOpenChange(event.currentTarget.open)} className={`${CARD} group scroll-mt-20`}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl px-4 py-2.5 focus-visible:outline-2 focus-visible:outline-blue-600 [&::-webkit-details-marker]:hidden">
        <Icon size={16} className="shrink-0 text-blue-700" aria-hidden />
        <h3 className="text-sm font-bold">{title}</h3>
        {badges && <span className="flex flex-wrap items-center gap-1.5">{badges}</span>}
        <ChevronDown size={16} className="ml-auto shrink-0 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      {(open || opened) && <div className="space-y-3 border-t border-slate-200 px-4 py-3">{children}</div>}
    </details>
  )
}

export interface BarSegment {
  key: string
  value: number
  className: string
}

/** Gestapelter Balken über die Anteile an `total`; reine Darstellung, die Zahlen stehen daneben als Text. */
export function StackedBar({ segments, total }: { segments: readonly BarSegment[]; total: number }) {
  return (
    <div aria-hidden className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
      {segments
        .filter((segment) => segment.value > 0)
        .map((segment) => (
          <span key={segment.key} className={segment.className} style={{ width: `${sharePercent(segment.value, total)}%` }} />
        ))}
    </div>
  )
}

/** Kennzahl als Kachel einer Beschreibungsliste (`<dl>`); `children` stehen als weitere Angabe (`<dd>`) darunter. */
export function Kpi({
  label,
  value,
  hint,
  tone = 'neutral',
  className = '',
  children,
}: {
  label: string
  value: ReactNode
  hint?: string
  tone?: Tone
  className?: string
  children?: ReactNode
}) {
  return (
    <div className={`rounded-lg px-3 py-2 ring-1 ring-inset ${TONE_CLASSES[tone]} ${className}`}>
      <dt className="text-xs font-semibold">{label}</dt>
      <dd className="text-lg font-bold tabular-nums">{value}</dd>
      {hint && <dd className="text-xs font-normal opacity-80">{hint}</dd>}
      {children && <dd className="mt-1 text-xs font-normal">{children}</dd>}
    </div>
  )
}

/** Hinweise der Bilanzen im Wortlaut der Utils; ein „⚠“ im Text ersetzt das Warnsymbol. */
export function WarningList({ items }: { items: readonly string[] }) {
  if (items.length === 0) return null
  return (
    <ul className="space-y-1.5">
      {items.map((item, index) => (
        <li
          key={`${index}:${item}`}
          className="flex items-start gap-2 rounded-lg border border-amber-400 bg-amber-50 px-2.5 py-2 text-xs text-amber-950"
        >
          {!item.startsWith('⚠') && <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden />}
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

interface ShowMoreBarProps {
  shown: number
  total: number
  step: number
  onMore: () => void
  onAll: () => void
}

/** Zähler und Schaltflächen unter einer begrenzten Liste; ohne Rest entfällt die Leiste. */
export function ShowMoreBar({ shown, total, step, onMore, onAll }: ShowMoreBarProps) {
  const { t } = useI18n()
  const text = t.cockpit.common.showMore
  if (shown >= total) return null
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
      <p role="status">{text.count(shown, total)}</p>
      <button type="button" className={BUTTON_SMALL} onClick={onMore}>
        {text.more(Math.min(step, total - shown))}
      </button>
      <button type="button" className={BUTTON_SMALL} onClick={onAll}>
        {text.all(total)}
      </button>
    </div>
  )
}
