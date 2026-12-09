import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { Blocks, Gauge, Network, type LucideIcon } from 'lucide-react'
import { useI18n } from '../i18n/index.ts'

export type ViewTab = 'org' | 'tom' | 'cockpit'

const TABS: readonly { id: ViewTab; icon: LucideIcon }[] = [
  { id: 'org', icon: Network },
  { id: 'tom', icon: Blocks },
  { id: 'cockpit', icon: Gauge },
]

interface ViewTabsProps {
  active: ViewTab
  onChange: (tab: ViewTab) => void
  /** Funktionsblöcke im TOM; solange es welche gibt, zeigt der Reiter die Anzahl */
  capabilityCount: number
  /** Inhalt des aktiven Reiters */
  children: ReactNode
}

/**
 * Drei Reiter über dem Arbeitsbereich (Organigramm, TOM-Designer, Restrukturierungs-Cockpit); wie bei Reitern üblich wechseln
 * die Pfeiltasten, Pos1 und Ende den Reiter.
 */
export function ViewTabs({ active, onChange, capabilityCount, children }: ViewTabsProps) {
  const { t } = useI18n()
  const buttons = useRef<Partial<Record<ViewTab, HTMLButtonElement | null>>>({})

  const onKeyDown = (event: KeyboardEvent) => {
    const index = TABS.findIndex((tab) => tab.id === active)
    const target =
      event.key === 'ArrowRight'
        ? TABS[(index + 1) % TABS.length]
        : event.key === 'ArrowLeft'
          ? TABS[(index - 1 + TABS.length) % TABS.length]
          : event.key === 'Home'
            ? TABS[0]
            : event.key === 'End'
              ? TABS[TABS.length - 1]
              : undefined
    if (!target) return
    event.preventDefault()
    onChange(target.id)
    buttons.current[target.id]?.focus()
  }

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label={t.tabs.groupLabel} onKeyDown={onKeyDown} className="flex flex-wrap gap-1 border-b border-slate-300">
        {TABS.map(({ id, icon: Icon }) => {
          const selected = id === active
          return (
            <button
              key={id}
              ref={(element) => {
                buttons.current[id] = element
              }}
              type="button"
              role="tab"
              id={`view-tab-${id}`}
              aria-selected={selected}
              aria-controls={selected ? `view-panel-${id}` : undefined}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(id)}
              className={`-mb-px inline-flex cursor-pointer items-center gap-2 border-b-2 px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-600 ${
                selected
                  ? 'border-blue-800 text-blue-900'
                  : 'border-transparent text-slate-600 hover:border-slate-400 hover:text-slate-900'
              }`}
            >
              <Icon size={16} aria-hidden />
              {t.tabs[id]}
              {id === 'tom' && capabilityCount > 0 && (
                <span className="rounded-full bg-blue-800 px-1.5 py-px text-[11px] leading-4 font-bold text-white tabular-nums">
                  {capabilityCount}
                  <span className="sr-only">{t.tabs.capabilitiesSuffix}</span>
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div role="tabpanel" id={`view-panel-${active}`} aria-labelledby={`view-tab-${active}`} className="space-y-4">
        {children}
      </div>
    </div>
  )
}
