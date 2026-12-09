import { useId } from 'react'
import { Building2, CalendarClock, Landmark } from 'lucide-react'
import { useI18n } from '../i18n/index.ts'
import type { MandateTracker } from '../utils/mandate.ts'
import { TONE_CLASSES, URGENCY_TONE, mandateChipText, type CockpitEntity } from './cockpitView.ts'
import { BUTTON_SMALL, CARD } from './ui.ts'

const SEGMENT =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold text-slate-700 transition-colors ' +
  'hover:bg-white/70 has-[:checked]:bg-white has-[:checked]:text-blue-900 has-[:checked]:shadow-sm ' +
  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-blue-600 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 ' +
  'has-[:disabled]:hover:bg-transparent'

export interface EntitySwitchProps {
  /** Gesellschaft, deren Datenstand die Anwendung gerade bearbeitet */
  entity: CockpitEntity
  /** Die Käufer-Niederlassung ist angelegt; bis dahin ist ihre Option gesperrt und ein Hinweis führt zum Cockpit */
  hasBuyer: boolean
  /** Fristenwächter des Übergangsmandats (`calculateMandateTracker`); `null` ohne Stichtag, dann entfällt der Chip */
  mandate: MandateTracker | null
  onChange: (entity: CockpitEntity) => void
  /** Wechselt zum Reiter „Restrukturierungs-Cockpit“ (Klick auf den Fristen-Chip bzw. auf „Im Cockpit anlegen“) */
  onOpenCockpit: () => void
}

/**
 * Leiste über den Reitern: Umschalter „Bank SE“ | „Käufer-Niederlassung“ (Optionsfelder, per Pfeiltasten bedienbar) und der
 * Fristen-Chip des Übergangsmandats mit Ampel. Der Umschalter gilt für alle Reiter; das Cockpit selbst zeigt beide Gesellschaften.
 */
export function EntitySwitch({ entity, hasBuyer, mandate, onChange, onOpenCockpit }: EntitySwitchProps) {
  const { t } = useI18n()
  const text = t.cockpit
  const id = useId()
  const options = [
    { value: 'bank', icon: Landmark, label: text.entities.bank, title: text.entitySwitch.bankTitle },
    { value: 'buyer', icon: Building2, label: text.entities.buyer, title: text.entitySwitch.buyerTitle },
  ] as const

  return (
    <section aria-label={text.entitySwitch.region} className={`${CARD} flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2`}>
      <span id={`${id}-legend`} className="text-xs font-semibold text-slate-600">
        {text.entitySwitch.legend}
      </span>
      <div role="radiogroup" aria-labelledby={`${id}-legend`} className="inline-flex gap-0.5 rounded-lg bg-slate-100 p-0.5 ring-1 ring-slate-300">
        {options.map(({ value, icon: Icon, label, title }) => {
          const missing = value === 'buyer' && !hasBuyer
          return (
            <label key={value} title={title} className={SEGMENT}>
              <input
                type="radio"
                name={`${id}-entity`}
                value={value}
                className="sr-only"
                checked={entity === value}
                disabled={missing}
                aria-describedby={missing ? `${id}-missing` : undefined}
                onChange={() => onChange(value)}
              />
              <Icon size={14} aria-hidden />
              {label}
            </label>
          )
        })}
      </div>

      {!hasBuyer && (
        <span id={`${id}-missing`} className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          {text.entitySwitch.missing}{' '}
          <button type="button" className={BUTTON_SMALL} onClick={onOpenCockpit} title={text.entitySwitch.create.title}>
            {text.entitySwitch.create.label}
          </button>
        </span>
      )}

      {mandate !== null && (
        <button
          type="button"
          onClick={onOpenCockpit}
          title={text.entitySwitch.mandateTitle(mandate.text)}
          className={`ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${TONE_CLASSES[URGENCY_TONE[mandate.urgency]]}`}
        >
          <CalendarClock size={13} aria-hidden />
          {mandateChipText(mandate, text.mandate.compact)}
          <span className="sr-only"> ({text.mandate.urgency[mandate.urgency]})</span>
        </button>
      )}
    </section>
  )
}
