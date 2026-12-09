import { useId } from 'react'
import { Download, FilePlus2, FileText, Gavel, Info, RefreshCw, Send, TriangleAlert, Upload } from 'lucide-react'
import { formatFteFor, useI18n } from '../i18n/index.ts'
import { shortGrade } from '../utils/findingText.ts'
import { entitlementAlarm, postingRequestText, type BuildUp, type EntitlementFinding, type PostingMonitor } from '../utils/mandate.ts'
import type { BuyerConsent } from '../utils/projectState.ts'
import { NONE, postingOrder, useShowMore, type CockpitEntity } from './cockpitView.ts'
import { Kpi, ShowMoreBar, StackedBar, StatusChip } from './CockpitParts.tsx'
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from './ui.ts'

/** Zeilen der Tabelle der Stellen und Befunde, bevor „Weitere anzeigen“ erscheint. */
const POSTING_PAGE = 20
const ENTITLEMENT_PAGE = 10

const CELL = 'px-2 py-1.5 align-top'

/** Auswertungen der Käufer-Niederlassung für das Cockpit: Aufbau, Ausschreibungs-Monitor, Besitzstands-Radar und Beschlüsse zu § 99 BetrVG. */
export interface BuyerCockpitData {
  /** `buildUpOverview(buyer.soll)` */
  buildUp: BuildUp
  /** `buildPostingMonitor(buyer.soll)` */
  posting: PostingMonitor
  /** `checkEntitlements(bank.ist, buyer.soll, locale)` */
  entitlements: readonly EntitlementFinding[]
  /** `buyerConsentOf(buyer)`: Fälle nach § 99 BetrVG je Stand des Beschlusses und noch nicht übernommene Besetzungsvorschläge */
  consent: BuyerConsent
}

export interface BuyerPanelProps {
  /** Auswertungen der angelegten Käufer-Niederlassung; `null`, solange es sie nicht gibt */
  buyer: BuyerCockpitData | null
  /** Legt die Käufer-Niederlassung aus dem Plan der Bank SE an bzw. leitet sie neu ab (die Anwendung öffnet die Optionen und fragt nach) */
  onCreate: () => void
  /** Exportiert den Datenstand der Käufer-Niederlassung als XML */
  onExport: () => void
  /** Lädt einen gesicherten Datenstand der Käufer-Niederlassung (Dateiauswahl der Anwendung) */
  onLoad: () => void
  /** Zeigt die Aufforderung zur internen Stellenausschreibung (§ 93 BetrVG) an; nur bei Pflichtfällen möglich */
  onShowPostingLetter: () => void
  /** Wechselt zur Käufer-Niederlassung und zum Organigramm mit der Beschlussfassung zu den § 99-Maßnahmen; ohne Angabe entfällt der Knopf */
  onShowDecisions?: () => void
  /** Zeigt die Beschlussvorlage einer Gesellschaft (1 = Bank SE, 2 = Käufer-Niederlassung) an; ohne Angabe entfallen die Knöpfe */
  onOpenDocument?: (entity: CockpitEntity) => void
}

function BuildUpBlock({ buildUp }: { buildUp: BuildUp }) {
  const { locale, t } = useI18n()
  const text = t.cockpit.buyer.buildUp
  const fte = (value: number) => formatFteFor(value, locale)
  const unit = t.cockpit.common.fte
  return (
    <section className="space-y-2">
      <h4 className="text-sm font-bold">{text.title}</h4>
      <StackedBar
        segments={[
          { key: 'day1', value: buildUp.day1.fte, className: 'bg-emerald-500' },
          { key: 'day100', value: buildUp.day100.fte, className: 'bg-amber-500' },
        ]}
        total={buildUp.totalFte}
      />
      <dl className="grid gap-2 sm:grid-cols-2">
        <Kpi
          label={text.day1.label}
          value={`${fte(buildUp.day1.fte)} ${unit}`}
          hint={text.day1.detail(buildUp.day1.positions, fte(buildUp.day1.fte), buildUp.day1.heads, buildUp.day1.proposals)}
          tone="ok"
        />
        <Kpi
          label={text.day100.label}
          value={`${fte(buildUp.day100.fte)} ${unit}`}
          hint={text.day100.detail(buildUp.day100.positions, fte(buildUp.day100.fte))}
          tone={buildUp.day100.positions > 0 ? 'warn' : 'neutral'}
        />
      </dl>
      <p className="text-xs text-slate-600">{text.total(buildUp.totalPositions, fte(buildUp.totalFte))}</p>
    </section>
  )
}

function PostingBlock({ posting, onShowPostingLetter }: { posting: PostingMonitor; onShowPostingLetter: () => void }) {
  const { locale, t } = useI18n()
  const text = t.cockpit.buyer.posting
  const fte = (value: number) => formatFteFor(value, locale)
  const cases = postingOrder(posting.cases)
  const page = useShowMore(cases.length, POSTING_PAGE, 'cases')
  const mandatory = posting.mandatory.length

  return (
    <section className="space-y-2">
      <h4 className="text-sm font-bold">{text.title}</h4>
      <p className="text-xs text-slate-600">{text.intro}</p>
      <div className="flex flex-wrap items-center gap-2">
        {posting.cases.length === 0 ? (
          <StatusChip tone="ok">{text.none}</StatusChip>
        ) : (
          <>
            <StatusChip tone={mandatory > 0 ? 'bad' : 'ok'}>{text.mandatory(mandatory, fte(posting.mandatoryFte))}</StatusChip>
            {posting.covered.length > 0 && <StatusChip tone="info">{text.covered(posting.covered.length)}</StatusChip>}
          </>
        )}
        <button
          type="button"
          className={`${BUTTON_SECONDARY} ml-auto`}
          onClick={onShowPostingLetter}
          disabled={mandatory === 0}
          title={mandatory === 0 ? text.letter.disabled : text.letter.title(t.document.germanOnlyNote)}
        >
          <Send size={16} aria-hidden />
          {text.letter.label}
        </button>
      </div>
      {mandatory > 0 && <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800">{postingRequestText(mandatory, locale)}</p>}

      {cases.length > 0 && (
        <>
          <div role="region" aria-label={text.caption} tabIndex={0} className="relative max-h-96 overflow-auto rounded-lg border border-slate-200 focus-visible:outline-2 focus-visible:outline-blue-600">
            <table className="w-full min-w-[52rem] border-collapse text-left text-xs">
              <caption className="sr-only">{text.caption}</caption>
              <thead className="sticky top-0 z-[1] bg-slate-100">
                <tr>
                  {(['position', 'title', 'department', 'grade', 'location', 'free', 'toFill', 'status'] as const).map((column) => (
                    <th key={column} scope="col" className={`${CELL} font-semibold text-slate-700 ${column === 'free' || column === 'toFill' ? 'text-right' : ''}`}>
                      {text.columns[column]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cases.slice(0, page.limit).map((entry) => (
                  <tr key={entry.nodeId} className="border-t border-slate-200">
                    <th scope="row" className={`${CELL} text-left font-mono font-normal`}>
                      {entry.nodeId}
                    </th>
                    <td className={CELL}>{entry.title === '' ? NONE : entry.title}</td>
                    <td className={CELL}>{entry.department === '' ? NONE : entry.department}</td>
                    <td className={CELL}>{shortGrade(entry.grade, locale)}</td>
                    <td className={CELL}>{entry.location === '' ? NONE : entry.location}</td>
                    <td className={`${CELL} text-right tabular-nums`}>{fte(entry.remainingFte)}</td>
                    <td className={`${CELL} text-right tabular-nums`}>{fte(entry.uncoveredFte)}</td>
                    <td className={CELL}>
                      <StatusChip tone={entry.covered ? 'ok' : 'bad'}>{entry.covered ? text.status.covered : text.status.mandatory}</StatusChip>
                      {entry.partVacant && <span className="mt-0.5 block text-slate-600">{text.status.partVacant}</span>}
                      {entry.proposals.length > 0 && <span className="mt-0.5 block text-slate-600">{text.proposals(entry.proposals.join(', '))}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ShowMoreBar shown={page.limit} total={cases.length} step={POSTING_PAGE} onMore={page.more} onAll={page.all} />
        </>
      )}
    </section>
  )
}

function EntitlementBlock({ findings }: { findings: readonly EntitlementFinding[] }) {
  const { locale, t } = useI18n()
  const text = t.cockpit.buyer.entitlements
  const page = useShowMore(findings.length, ENTITLEMENT_PAGE, 'findings')
  const warnings = findings.filter((finding) => finding.severity === 'warning').length

  return (
    <section className="space-y-2">
      <h4 className="text-sm font-bold">{text.title}</h4>
      <p className="text-xs text-slate-600">{text.intro}</p>
      {findings.length === 0 ? (
        <StatusChip tone="ok">{text.none}</StatusChip>
      ) : (
        <>
          <StatusChip tone={warnings > 0 ? 'bad' : 'info'}>{text.summary(warnings, findings.length - warnings)}</StatusChip>
          {warnings > 0 && (
            <p className="rounded-lg border border-red-400 bg-red-50 px-3 py-2 text-sm font-semibold text-red-950">
              {entitlementAlarm(locale)}
            </p>
          )}
          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {findings.slice(0, page.limit).map((finding, index) => {
              const warning = finding.severity === 'warning'
              const Icon = warning ? TriangleAlert : Info
              return (
                <li key={`${index}:${finding.istNodeId}:${finding.buyerNodeId}:${finding.person}`} className="flex items-start gap-2 px-3 py-2 text-xs">
                  <Icon size={14} className={`mt-0.5 shrink-0 ${warning ? 'text-red-700' : 'text-blue-700'}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="sr-only">{warning ? text.severity.warning : text.severity.info}: </span>
                    <span className="font-semibold">{finding.person}</span>
                    {finding.personnelNumber !== undefined && (
                      <>
                        {' '}
                        <span className="font-mono text-slate-500">[{finding.personnelNumber}]</span>
                      </>
                    )}{' '}
                    <span className="font-mono">{text.route(finding.istNodeId, finding.buyerNodeId)}</span>
                    {finding.viaProposal && (
                      <>
                        {' '}
                        <span className="text-slate-600">({text.viaProposal})</span>
                      </>
                    )}
                    <span className="block text-slate-800">{finding.detail}</span>
                    {!warning && <span className="block text-slate-600">{finding.text}</span>}
                  </span>
                </li>
              )
            })}
          </ul>
          <ShowMoreBar shown={page.limit} total={findings.length} step={ENTITLEMENT_PAGE} onMore={page.more} onAll={page.all} />
        </>
      )}
    </section>
  )
}

/** Beschlüsse zu den Einzelmaßnahmen nach § 99 BetrVG: Fälle, offene und gefasste Beschlüsse, noch nicht übernommene Besetzungsvorschläge. */
function ConsentBlock({ consent, onShowDecisions }: { consent: BuyerConsent; onShowDecisions?: () => void }) {
  const { t } = useI18n()
  const text = t.cockpit.buyer.consent
  const id = useId()
  const decided = consent.approved + consent.rejected + consent.postponed

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-2">
      <h4 id={`${id}-title`} className="text-sm font-bold">
        {text.title}
      </h4>
      <p className="text-xs text-slate-600">{text.intro}</p>
      <div role="group" aria-label={text.region} className="flex flex-wrap items-center gap-2">
        {consent.cases === 0 ? (
          <StatusChip tone="neutral">{text.none}</StatusChip>
        ) : (
          <>
            <StatusChip tone="info">{text.cases(consent.cases)}</StatusChip>
            <StatusChip tone={consent.open > 0 ? 'warn' : 'ok'}>{text.open(consent.open)}</StatusChip>
            {decided > 0 && (
              <StatusChip tone="neutral">{text.decided(decided, consent.approved, consent.rejected, consent.postponed)}</StatusChip>
            )}
          </>
        )}
      </div>
      <p className="text-xs text-slate-800">{text.proposals(consent.proposals)}</p>
      {onShowDecisions && (
        <button type="button" className={BUTTON_SECONDARY} onClick={onShowDecisions} title={text.show.title}>
          <Gavel size={16} aria-hidden />
          {text.show.label}
        </button>
      )}
    </section>
  )
}

/**
 * Käufer-Niederlassung im Cockpit: Datenstand anlegen, neu ableiten, exportieren und laden, der Aufbau am Day 1 und Day 100,
 * der Ausschreibungs-Monitor (§ 93 BetrVG) mit dem Aufforderungsschreiben, das Besitzstands-Radar (§ 613a Abs. 1 BGB), der Stand
 * der Beschlüsse zu den Einzelmaßnahmen (§ 99 BetrVG) und die Beschlussvorlagen beider Gesellschaften.
 */
export function BuyerPanel({ buyer, onCreate, onExport, onLoad, onShowPostingLetter, onShowDecisions, onOpenDocument }: BuyerPanelProps) {
  const { t } = useI18n()
  const text = t.cockpit.buyer
  const id = useId()

  return (
    <div className="space-y-5">
      <div role="group" aria-label={text.actions.region} className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={buyer === null ? BUTTON_PRIMARY : BUTTON_SECONDARY}
          onClick={onCreate}
          title={buyer === null ? text.actions.create.title : text.actions.refresh.title}
        >
          {buyer === null ? <FilePlus2 size={16} aria-hidden /> : <RefreshCw size={16} aria-hidden />}
          {buyer === null ? text.actions.create.label : text.actions.refresh.label}
        </button>
        <button type="button" className={BUTTON_SECONDARY} onClick={onExport} disabled={buyer === null} title={text.actions.export.title}>
          <Download size={16} aria-hidden />
          {text.actions.export.label}
        </button>
        <button type="button" className={BUTTON_SECONDARY} onClick={onLoad} title={text.actions.load.title}>
          <Upload size={16} aria-hidden />
          {text.actions.load.label}
        </button>
      </div>

      {buyer === null ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">{text.missing}</p>
      ) : (
        <>
          <BuildUpBlock buildUp={buyer.buildUp} />
          <PostingBlock posting={buyer.posting} onShowPostingLetter={onShowPostingLetter} />
          <EntitlementBlock findings={buyer.entitlements} />
          <ConsentBlock consent={buyer.consent} onShowDecisions={onShowDecisions} />
        </>
      )}

      {onOpenDocument && (
        <section aria-labelledby={`${id}-documents`} className="space-y-2">
          <h4 id={`${id}-documents`} className="text-sm font-bold">
            {text.documents.legend}
          </h4>
          <p className="text-xs text-slate-600">{text.documents.intro}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={BUTTON_SECONDARY} onClick={() => onOpenDocument('bank')}>
              <FileText size={16} aria-hidden />
              {text.documents.bank}
            </button>
            <button type="button" className={BUTTON_SECONDARY} onClick={() => onOpenDocument('buyer')} disabled={buyer === null}>
              <FileText size={16} aria-hidden />
              {text.documents.buyer}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
