import { useId, type ReactNode } from 'react'
import { Gauge, Scale, Users, type LucideIcon } from 'lucide-react'
import { formatFteFor, useI18n } from '../i18n/index.ts'
import { PERSON_DISPOSITIONS, dispositionLabel, type PersonBalance, type PersonDisposition, type PersonLink } from '../utils/personBalance.ts'
import type { CapacityBalance, FunctionBalance } from '../utils/reconciliation.ts'
import { DISPOSITION_STYLES, NONE, useShowMore } from './cockpitView.ts'
import { Kpi, ShowMoreBar, StackedBar, StatusChip, WarningList, type BarSegment } from './CockpitParts.tsx'
import { BUTTON_SMALL, CARD } from './ui.ts'

/** So viele Köpfe nennt die Karte der Personenbilanz je Liste; die Zuordnungsmatrix zeigt alle. */
const HEAD_LIST_LIMIT = 6

/** Zeilen der Funktionsbilanz, bevor „Weitere anzeigen“ erscheint. */
const FUNCTION_PAGE = 25

const CAPACITY_PARTS = [
  { key: 'keep', bar: 'bg-emerald-500' },
  { key: 'tsa', bar: 'bg-amber-500' },
  { key: 'transfer', bar: 'bg-indigo-500' },
  { key: 'cut', bar: 'bg-slate-400' },
] as const

export interface BalanceCardsProps {
  /** Personenbilanz (Köpfe, Erhaltungssatz); `reconciliation.persons` */
  persons: PersonBalance
  /** Kapazitätsbilanz (FTE); `reconciliation.capacity` */
  capacity: CapacityBalance
  /** Funktionsbilanz (Mindestbedarf); `reconciliation.functions` */
  functions: FunctionBalance
  /** Zeigt die Köpfe eines Zustands (verloren, doppelt zugeordnet) in der Zuordnungsmatrix an */
  onShowPersons?: (disposition: PersonDisposition) => void
  /** Öffnet den TOM-Designer (Funktionsblöcke ableiten, Mindestbedarf erfassen) */
  onShowTom?: () => void
}

interface HeadListProps {
  title: string
  links: readonly PersonLink[]
  showLabel: string
  onShow?: () => void
}

/** Köpfe, die zu klären sind (verloren oder doppelt zugeordnet): die ersten sechs mit ihrer Stelle im IST. */
function HeadList({ title, links, showLabel, onShow }: HeadListProps) {
  const { locale, t } = useI18n()
  const visible = links.slice(0, HEAD_LIST_LIMIT)
  return (
    <div className="space-y-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-2">
      <h4 className="text-xs font-bold text-red-900">{title}</h4>
      <ul className="space-y-0.5 text-xs text-red-950">
        {visible.map((link) => (
          <li key={link.key}>
            <span className="font-semibold">{link.name}</span> <span className="font-mono">{link.istNodeId}</span>
            {link.istTitle !== '' && <> {link.istTitle}</>} · {formatFteFor(link.fte, locale)} {t.cockpit.common.fte}
          </li>
        ))}
        {links.length > visible.length && <li>{t.cockpit.balances.person.more(links.length - visible.length)}</li>}
      </ul>
      {onShow && (
        <button type="button" className={BUTTON_SMALL} onClick={onShow}>
          {showLabel}
        </button>
      )}
    </div>
  )
}

function CardHeader({ id, icon: Icon, title, status }: { id: string; icon: LucideIcon; title: string; status: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
      <h3 id={id} className="flex items-center gap-2 text-sm font-bold">
        <Icon size={16} className="shrink-0 text-blue-700" aria-hidden />
        {title}
      </h3>
      {status}
    </header>
  )
}

const CARD_CLASS = `${CARD} flex min-w-0 flex-col gap-3 px-4 py-3`
const TH = 'py-1 text-xs font-semibold text-slate-600'
const NUMBER = 'py-1 text-right tabular-nums'

/** Karte „Personenbilanz“: Erhaltungssatz der Köpfe, Zustände mit Köpfen und FTE, Hinweise und die Köpfe, die zu klären sind. */
function PersonCard({ persons, onShowPersons }: Pick<BalanceCardsProps, 'persons' | 'onShowPersons'>) {
  const { locale, t } = useI18n()
  const text = t.cockpit.balances.person
  const id = useId()
  const fte = (value: number) => formatFteFor(value, locale)
  const segments: BarSegment[] = PERSON_DISPOSITIONS.map((disposition) => ({
    key: disposition,
    value: persons.counts[disposition],
    className: DISPOSITION_STYLES[disposition].bar,
  }))

  return (
    <section aria-labelledby={`${id}-title`} className={CARD_CLASS}>
      <CardHeader
        id={`${id}-title`}
        icon={Users}
        title={text.title}
        status={
          persons.balanced ? (
            <StatusChip tone="ok" live>
              {text.ok}
            </StatusChip>
          ) : (
            <StatusChip tone="bad" live>
              {text.violated(persons.counts.lost, persons.counts.conflict)}
            </StatusChip>
          )
        }
      />
      <p className="text-xs text-slate-600">{text.intro}</p>

      {persons.istHeads === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">{text.empty}</p>
      ) : (
        <>
          <p className="text-sm font-semibold">{text.total(persons.istHeads, fte(persons.istFte))}</p>
          <StackedBar segments={segments} total={persons.istHeads} />
          <table className="w-full text-sm">
            <caption className="sr-only">{text.caption}</caption>
            <thead>
              <tr className="border-b border-slate-200">
                <th scope="col" className={`${TH} text-left`}>
                  {text.columns.state}
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  {text.columns.heads}
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  {t.cockpit.common.fte}
                </th>
              </tr>
            </thead>
            <tbody>
              {PERSON_DISPOSITIONS.map((disposition) => {
                const count = persons.counts[disposition]
                const failure = (disposition === 'conflict' || disposition === 'lost') && count > 0
                return (
                  <tr key={disposition} className={failure ? 'font-semibold text-red-800' : count === 0 ? 'text-slate-500' : ''}>
                    <th scope="row" className="py-1 text-left font-normal">
                      <span className="inline-flex items-center gap-2">
                        <span className={`size-2.5 shrink-0 rounded-sm ${DISPOSITION_STYLES[disposition].bar}`} aria-hidden />
                        <span className={failure ? 'font-semibold' : ''}>{dispositionLabel(disposition, locale)}</span>
                      </span>
                      {disposition === 'pool1' && persons.objections > 0 && (
                        <span className="block pl-4.5 text-xs font-normal text-slate-600">{text.objections(persons.objections)}</span>
                      )}
                    </th>
                    <td className={NUMBER}>{count}</td>
                    <td className={NUMBER}>{fte(persons.fte[disposition])}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {(persons.arrivals.bank > 0 || persons.arrivals.buyer > 0) && (
            <p className="text-xs text-slate-600">{text.arrivals(persons.arrivals.bank, persons.arrivals.buyer)}</p>
          )}
        </>
      )}

      <WarningList items={persons.warnings} />
      {persons.lostLinks.length > 0 && (
        <HeadList
          title={text.lost(persons.lostLinks.length)}
          links={persons.lostLinks}
          showLabel={text.showLost}
          onShow={onShowPersons && (() => onShowPersons('lost'))}
        />
      )}
      {persons.conflictLinks.length > 0 && (
        <HeadList
          title={text.conflict(persons.conflictLinks.length)}
          links={persons.conflictLinks}
          showLabel={text.showConflict}
          onShow={onShowPersons && (() => onShowPersons('conflict'))}
        />
      )}
    </section>
  )
}

/** Karte „Kapazitätsbilanz“: IST = Verbleib + TSA + Übergang + Abbau, Day 1 und nach TSA-Ende, Stranded Capacity, Käufer-Niederlassung. */
function CapacityCard({ capacity, onShowTom }: Pick<BalanceCardsProps, 'capacity' | 'onShowTom'>) {
  const { locale, t } = useI18n()
  const text = t.cockpit.balances.capacity
  const unit = t.cockpit.common.fte
  const id = useId()
  const fte = (value: number) => `${formatFteFor(value, locale)} ${unit}`
  const values = {
    keep: capacity.bank.keepFte,
    tsa: capacity.bank.tsaFte,
    transfer: capacity.buyer.transferFte,
    cut: capacity.cutFte,
  }
  const planned = capacity.istFte !== 0 || capacity.bank.newFte !== 0 || Object.values(values).some((value) => value !== 0)
  const segments: BarSegment[] = CAPACITY_PARTS.map((part) => ({ key: part.key, value: values[part.key], className: part.bar }))

  return (
    <section aria-labelledby={`${id}-title`} className={CARD_CLASS}>
      <CardHeader
        id={`${id}-title`}
        icon={Scale}
        title={text.title}
        status={
          !planned ? null : capacity.balanced ? (
            <StatusChip tone="ok" live>
              {text.ok}
            </StatusChip>
          ) : (
            <StatusChip tone="bad" live>
              {capacity.unassignedFte > 0 ? text.open(formatFteFor(capacity.unassignedFte, locale)) : text.over(formatFteFor(-capacity.unassignedFte, locale))}
            </StatusChip>
          )
        }
      />
      <p className="text-xs text-slate-600">{text.intro}</p>

      {!planned ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          <p className="flex-1">{text.empty}</p>
          {onShowTom && (
            <button type="button" className={BUTTON_SMALL} onClick={onShowTom}>
              {text.openTom}
            </button>
          )}
        </div>
      ) : (
        <>
          <StackedBar segments={segments} total={capacity.istFte} />
          <table className="w-full text-sm">
            <caption className="sr-only">{text.caption}</caption>
            <tbody>
              <tr className="border-b border-slate-200 font-semibold">
                <th scope="row" className="py-1 text-left">
                  {text.ist}
                </th>
                <td className={NUMBER}>{fte(capacity.istFte)}</td>
              </tr>
              {CAPACITY_PARTS.map((part) => (
                <tr key={part.key}>
                  <th scope="row" className="py-1 text-left font-normal">
                    <span className="inline-flex items-center gap-2">
                      <span className={`size-2.5 shrink-0 rounded-sm ${part.bar}`} aria-hidden />
                      {text.parts[part.key]}
                    </span>
                  </th>
                  <td className={NUMBER}>{fte(values[part.key])}</td>
                </tr>
              ))}
              {capacity.bank.newFte !== 0 && (
                <tr className="border-t border-slate-200">
                  <th scope="row" className="py-1 text-left font-normal">
                    {text.newFte}
                  </th>
                  <td className={NUMBER}>{fte(capacity.bank.newFte)}</td>
                </tr>
              )}
            </tbody>
          </table>

          <dl className="grid gap-2 sm:grid-cols-2">
            <Kpi label={text.day1.label} value={fte(capacity.bank.day1Fte)} hint={text.day1.hint} />
            <Kpi label={text.afterTsa.label} value={fte(capacity.bank.afterTsaFte)} hint={text.afterTsa.hint} />
            {capacity.stranded.fte > 0 && (
              <Kpi label={text.stranded.label} value={fte(capacity.stranded.fte)} hint={text.stranded.hint} tone="warn" className="sm:col-span-2">
                {capacity.stranded.byEndMonth.length > 1 && (
                  <ul className="list-disc pl-4">
                    {capacity.stranded.byEndMonth.map((entry) => (
                      <li key={entry.month}>{text.stranded.afterMonth(entry.month, formatFteFor(entry.fte, locale))}</li>
                    ))}
                  </ul>
                )}
              </Kpi>
            )}
          </dl>

          <div>
            <h4 className="mb-1 text-xs font-bold text-slate-700">{text.buyer.title}</h4>
            <dl className="grid gap-2 sm:grid-cols-3">
              <Kpi label={text.buyer.transfer} value={fte(capacity.buyer.transferFte)} />
              <Kpi
                label={text.buyer.target}
                value={capacity.buyer.targetFte === null ? NONE : fte(capacity.buyer.targetFte)}
                hint={capacity.buyer.targetFte === null ? text.buyer.noTarget : undefined}
              />
              <Kpi label={text.buyer.buildUp} value={fte(capacity.buyer.buildUpFte)} />
            </dl>
          </div>
        </>
      )}

      <WarningList items={capacity.warnings} />
    </section>
  )
}

/** Karte „Funktionsbilanz“: Lücken gegenüber dem operativen Mindestbedarf je Funktionsblock mit den vorgeschriebenen Warnungen. */
function FunctionCard({ functions, onShowTom }: Pick<BalanceCardsProps, 'functions' | 'onShowTom'>) {
  const { locale, t } = useI18n()
  const text = t.cockpit.balances.functions
  const id = useId()
  const fte = (value: number) => formatFteFor(value, locale)
  const page = useShowMore(functions.rows.length, FUNCTION_PAGE, 'rows')
  const recorded = functions.recordedCount > 0
  const gap = (value: number) => (value > 0 ? <strong className="font-bold text-red-800">{fte(value)}</strong> : NONE)

  return (
    <section aria-labelledby={`${id}-title`} className={`${CARD_CLASS} lg:col-span-2`}>
      <CardHeader
        id={`${id}-title`}
        icon={Gauge}
        title={text.title}
        status={
          !recorded ? null : functions.gaps.length > 0 ? (
            <StatusChip tone="bad" live>
              {text.gaps(functions.gaps.length, fte(functions.totalGapDay1Fte))}
            </StatusChip>
          ) : functions.gapsAfterTsa.length > 0 ? (
            <StatusChip tone="warn" live>
              {text.afterTsa(functions.gapsAfterTsa.length)}
            </StatusChip>
          ) : (
            <StatusChip tone="ok" live>
              {text.ok(functions.recordedCount)}
            </StatusChip>
          )
        }
      />
      <p className="text-xs text-slate-600">{text.intro}</p>

      {!recorded ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          <p className="flex-1">{text.none}</p>
          {onShowTom && (
            <button type="button" className={BUTTON_SMALL} onClick={onShowTom}>
              {t.cockpit.balances.capacity.openTom}
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[32rem] text-sm">
              <caption className="sr-only">{text.caption}</caption>
              <thead>
                <tr className="border-b border-slate-200">
                  <th scope="col" className={`${TH} text-left`}>
                    {text.columns.name}
                  </th>
                  {(['demand', 'day1', 'gapDay1', 'afterTsa', 'gapAfterTsa'] as const).map((column) => (
                    <th key={column} scope="col" className={`${TH} pl-2 text-right`}>
                      {text.columns[column]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {functions.rows.slice(0, page.limit).map((row) => (
                  <tr key={row.id} className="border-b border-slate-100 last:border-0">
                    <th scope="row" className="py-1 pr-2 text-left font-normal">
                      <span className="font-semibold">{row.name.trim() || row.id}</span>
                      {row.department !== '' && <span className="block text-xs text-slate-500">{row.department}</span>}
                    </th>
                    <td className={`${NUMBER} pl-2`}>{fte(row.demandFte)}</td>
                    <td className={`${NUMBER} pl-2`}>{fte(row.assignedDay1Fte)}</td>
                    <td className={`${NUMBER} pl-2`}>{gap(row.gapDay1Fte)}</td>
                    <td className={`${NUMBER} pl-2`}>{fte(row.assignedAfterTsaFte)}</td>
                    <td className={`${NUMBER} pl-2`}>{gap(row.gapAfterTsaFte)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ShowMoreBar shown={page.limit} total={functions.rows.length} step={FUNCTION_PAGE} onMore={page.more} onAll={page.all} />
        </>
      )}

      <WarningList items={[...functions.gaps.map((entry) => entry.text), ...functions.gapsAfterTsa.map((entry) => entry.text)]} />
    </section>
  )
}

/** Die drei Bilanzen des Cockpits als Karten nebeneinander (Personen, Kapazität, Funktionen). */
export function BalanceCards({ persons, capacity, functions, onShowPersons, onShowTom }: BalanceCardsProps) {
  const { t } = useI18n()
  return (
    <div role="group" aria-label={t.cockpit.balances.region} className="grid gap-4 lg:grid-cols-2">
      <PersonCard persons={persons} onShowPersons={onShowPersons} />
      <CapacityCard capacity={capacity} onShowTom={onShowTom} />
      <FunctionCard functions={functions} onShowTom={onShowTom} />
    </div>
  )
}
