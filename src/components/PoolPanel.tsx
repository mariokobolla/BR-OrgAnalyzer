import { useState, type DragEvent } from 'react'
import { ArrowRightLeft, Ban, MapPin, TriangleAlert, Undo2, UserMinus, UserPlus, UsersRound } from 'lucide-react'
import { formatFteFor, formatPercentFor, useI18n, type Locale } from '../i18n/index.ts'
import type { PoolPerson, TransferConsent } from '../types.ts'
import { calculateObjectionDeadline, isBrLocation, type ContinuedEmployment } from '../utils/betrvg.ts'
import { formerPositionLabel } from '../utils/findingText.ts'
import { TRANSFER_CONSENT_VALUES, splitPool, transferConsentOf } from '../utils/pool.ts'
import { describeObjectionDeadline, type StatusView } from '../utils/transferStatus.ts'
import { BUTTON_SMALL, STATUS_TONE_TEXT, TAG } from './ui.ts'

/** Mögliche Zielstelle beim neuen Arbeitgeber einer Person in Pool 2: eine im SOLL entfallene Stelle des IST. */
export interface PoolTarget {
  id: string
  label: string
}

/**
 * Käufer-Niederlassung im Aufbau (`isAcquirerBuildUp` in projectState.ts): ein Pool „Übergang ohne Stelle – Zuordnung offen“
 * statt Pool 1 und Pool 2. Den Stand des Übergangs pflegt die Bank SE; `statusOf` liefert ihn je Person zur Ansicht (`null`:
 * nichts anzuzeigen). Personen mit Widerspruch (`blocked`) lassen sich keiner Stelle zuweisen.
 */
export interface AcquirerPool {
  statusOf: (person: PoolPerson) => StatusView | null
}

interface PoolPanelProps {
  pool: readonly PoolPerson[]
  /** Stellen im SOLL mit freier Kapazität (vakant oder Teilvakanz), auf die sich Personen aus dem Pool setzen lassen */
  vacancies: number
  /** Prüfhinweis, wenn Personen in Pool 1 und unbesetzte Stellen im SOLL zugleich bestehen */
  continuedEmployment: ContinuedEmployment | null
  /** Besetzte SOLL-Kachel, die gerade gezogen wird; nur sie lässt sich in einen Pool legen. Sonst null. */
  releasableNodeId: string | null
  /** Wird nur eine Person einer geteilten Stelle gezogen: ihre Position unter den Besetzungen und ihr Name; sonst null */
  releasableOccupant: { index: number; name: string } | null
  /** Index der Person im Pool, die gerade gezogen wird; sonst null */
  draggedPerson: number | null
  /** Zielstellen, aus denen die Zielstelle einer Person in Pool 2 gewählt wird */
  targets: readonly PoolTarget[]
  /** Heutiges Datum (ISO): Grundlage der Widerspruchsfrist in Pool 2 */
  today: string
  /** Käufer-Niederlassung im Aufbau: ein Pool, der Stand des Übergangs nur zur Ansicht; ohne Angabe Pool 1 und Pool 2 */
  acquirer?: AcquirerPool
  onDragPerson: (index: number | null) => void
  /**
   * Eine besetzte SOLL-Kachel oder eine ihrer Personen wurde auf Pool 1 (`transfer` false) oder Pool 2 (`transfer`
   * true) abgelegt: Person von der Stelle lösen, die Stelle wird vakant bzw. der Anteil frei (Teilvakanz). Bei der
   * Käufer-Niederlassung im Aufbau ist `transfer` immer true.
   */
  onDropNode: (nodeId: string, occupantIndex: number | undefined, transfer: boolean) => void
  /** Eine Person aus dem Pool wurde in den anderen Pool gezogen bzw. „In Übergangs-Pool verschieben“ / „Zurück in Pool 1“ */
  onMove: (index: number, toTransferPool: boolean) => void
  /**
   * Schaltfläche „Widerspruch eingelegt (§ 613a Abs. 6)“ in Pool 2: Person wechselt in Pool 1. Bei der Käufer-Niederlassung im
   * Aufbau „Widerspruch erfassen“ bzw. „Bei der Bank SE erfassen“: Der Widerspruch wirkt bei der Bank SE, hier entfällt die Person.
   */
  onObject: (index: number) => void
  /** Stand des Übergangs in Pool 2 */
  onConsent: (index: number, consent: TransferConsent) => void
  /** Zugang der Unterrichtung in Pool 2 (§ 613a Abs. 5 BGB); `undefined` entfernt ihn */
  onNoticeDate: (index: number, date: string | undefined) => void
  /** Zielstelle beim neuen Arbeitgeber in Pool 2; `undefined` = automatisch */
  onTarget: (index: number, targetId: string | undefined) => void
  /** Schaltfläche „Stelle zuweisen“: Stelle im Dialog wählen (ohne Drag & Drop) */
  onAssign: (index: number) => void
  /** Schaltfläche „Als ausgeschieden entfernen“ bzw. „Entfernen“ (Käufer-Niederlassung im Aufbau: ohne Ausscheiden) */
  onDismiss: (index: number) => void
}

type PoolNumber = 1 | 2

interface TileProps
  extends Pick<
    PoolPanelProps,
    | 'vacancies'
    | 'targets'
    | 'today'
    | 'onDragPerson'
    | 'onMove'
    | 'onObject'
    | 'onConsent'
    | 'onNoticeDate'
    | 'onTarget'
    | 'onAssign'
    | 'onDismiss'
  > {
  person: PoolPerson
  index: number
  dragged: boolean
  /** Käufer-Niederlassung im Aufbau: Stand nach den Angaben der Bank SE (`null`: nichts anzuzeigen); fehlt sonst */
  acquirerStatus?: StatusView | null
}

const SELECT =
  'h-[26px] min-w-0 max-w-full cursor-pointer rounded border border-slate-300 bg-white px-1 text-xs text-slate-800 ' +
  'focus:outline-2 focus:outline-blue-600/40'

/** Prozent in der Schreibweise der Sprache; im Französischen mit geschütztem Leerzeichen vor dem Prozentzeichen. */
function percentText(value: number, locale: Locale): string {
  const text = formatPercentFor(value, locale)
  return locale === 'fr' ? text.replace(' ', '\u00A0') : text
}

/** Klarname des Standorts in der Sprache der Oberfläche; ein unbekanntes Kürzel bleibt unverändert. */
function locationName(code: string, names: Readonly<Record<string, string>>): string {
  return Object.hasOwn(names, code) ? names[code] : code
}

/**
 * Eine Person in Pool 1 oder Pool 2 als ziehbare Kachel mit den Aktionen des jeweiligen Pools. Bei der Käufer-Niederlassung im
 * Aufbau (`acquirerStatus` gesetzt) zeigt sie den Stand des Übergangs nur an; eine Person mit Widerspruch lässt sich nicht
 * ziehen und keiner Stelle zuweisen.
 */
function PoolTile({
  person,
  index,
  dragged,
  vacancies,
  targets,
  today,
  acquirerStatus,
  onDragPerson,
  onMove,
  onObject,
  onConsent,
  onNoticeDate,
  onTarget,
  onAssign,
  onDismiss,
}: TileProps) {
  const { locale, t } = useI18n()
  const text = t.pool.tile
  const acquirer = acquirerStatus !== undefined
  const transfer = !acquirer && person.transfer === true
  const blocked = acquirer && acquirerStatus?.blocked === true
  /** Widerspruch nur bei der Käufer-Niederlassung erfasst (ältere Stände): „Bei der Bank SE erfassen“ */
  const objectedHere = acquirer && person.objected613a === true && person.transfer !== true
  const name = person.name.trim() || (person.personnelNumber ?? '')
  const showNumber = person.name.trim() !== '' && Boolean(person.personnelNumber)
  const brRelevant = isBrLocation(person.oldLocation)
  const target = person.suggestedTargetId ?? ''
  const place = locationName(person.oldLocation, t.locations)
  const consent = transferConsentOf(person)
  const deadline = transfer
    ? describeObjectionDeadline(calculateObjectionDeadline(person.transferNoticeDate), consent, today, locale)
    : null
  const border = acquirer ? (blocked ? 'border-rose-300' : 'border-indigo-300') : transfer ? 'border-indigo-300' : 'border-amber-400'
  return (
    <li
      draggable={!blocked}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', `pool:${index}`)
        event.dataTransfer.effectAllowed = 'move'
        onDragPerson(index)
      }}
      onDragEnd={() => onDragPerson(null)}
      className={[
        'rounded-lg border bg-white px-2.5 py-2 shadow-sm',
        blocked ? '' : 'cursor-grab active:cursor-grabbing',
        border,
        dragged ? 'opacity-50' : '',
      ].join(' ')}
    >
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <span className="text-sm font-semibold text-slate-900">{name}</span>
        {showNumber && (
          <span className="font-mono text-[11px] text-slate-500" title={text.personnelNumber(person.personnelNumber ?? '')}>
            [{person.personnelNumber}]
          </span>
        )}
        {person.fte !== undefined && (
          <span className="font-mono text-[11px] text-slate-500" title={text.fteTitle}>
            [{text.share(percentText(person.fte, locale), formatFteFor(person.fte, locale))}]
          </span>
        )}
        <span
          className={`${TAG} ${brRelevant ? 'bg-blue-100 text-blue-900 ring-blue-300' : 'bg-slate-100 text-slate-500 ring-slate-300'}`}
          title={brRelevant ? text.locationInBr(place) : text.locationOutsideBr(place)}
        >
          <MapPin size={11} aria-hidden />
          {person.oldLocation}
        </span>
        <span
          className={`${TAG} ${person.isInternal ? 'bg-white text-slate-600 ring-slate-300' : 'bg-slate-700 text-white ring-slate-700'}`}
          title={person.isInternal ? text.internalTitle : text.externalTitle}
        >
          {person.isInternal ? text.internalTag : text.externalTag}
        </span>
        {transfer && (
          <span className={`${TAG} bg-indigo-50 text-indigo-900 ring-indigo-300`} title={text.transferTitle}>
            {text.transferTag}
          </span>
        )}
        {!acquirer && person.objected613a && !transfer && (
          <span className={`${TAG} bg-rose-50 text-rose-900 ring-rose-300`} title={text.objectionTitle}>
            {t.pool.names.objection}
          </span>
        )}
      </div>
      <p className="mt-0.5 text-xs text-slate-600">
        {text.former(formerPositionLabel(person, locale))}
        {person.oldDepartment && <span className="text-slate-500"> · {person.oldDepartment}</span>}
      </p>
      {person.note && <p className="mt-0.5 text-xs text-slate-500 italic">{person.note}</p>}

      {acquirerStatus && (
        <p className={`mt-1 text-xs font-semibold ${STATUS_TONE_TEXT[acquirerStatus.tone]}`} title={acquirerStatus.title}>
          {acquirerStatus.text}
        </p>
      )}

      {transfer && (
        <div className="mt-1.5 grid grid-cols-1 gap-1 text-xs text-slate-700">
          <label className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold">{text.status}</span>
            <select
              className={SELECT}
              value={consent}
              onChange={(event) => onConsent(index, event.target.value as TransferConsent)}
              aria-label={text.consentLabel(name)}
            >
              {TRANSFER_CONSENT_VALUES.map((value) => (
                <option key={value} value={value}>
                  {t.pool.names.consent[value]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-wrap items-center gap-1.5" title={text.notice.title}>
            <span className="font-semibold">{text.notice.label}</span>
            <input
              type="date"
              className={SELECT}
              value={person.transferNoticeDate ?? ''}
              onChange={(event) => onNoticeDate(index, event.target.value === '' ? undefined : event.target.value)}
              aria-label={text.notice.ariaLabel(name)}
            />
          </label>
          {deadline && (
            <p className={`font-semibold ${STATUS_TONE_TEXT[deadline.tone]}`} title={t.pool.deadline.note}>
              {deadline.text}
            </p>
          )}
          <label className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold">{text.target.label}</span>
            <select
              className={SELECT}
              value={target}
              onChange={(event) => onTarget(index, event.target.value === '' ? undefined : event.target.value)}
              aria-label={text.target.ariaLabel(name)}
            >
              <option value="">{text.target.automatic}</option>
              {target !== '' && !targets.some((entry) => entry.id === target) && <option value={target}>{target}</option>}
              {targets.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {acquirer ? (
          person.isInternal && (
            <button
              type="button"
              className={BUTTON_SMALL}
              onClick={() => onObject(index)}
              title={objectedHere ? t.pool.acquirer.record.title : t.pool.acquirer.object.title}
              aria-label={objectedHere ? t.pool.acquirer.record.aria(name) : t.pool.acquirer.object.aria(name)}
            >
              <Ban size={13} aria-hidden />
              {objectedHere ? t.pool.acquirer.record.label : t.pool.acquirer.object.label}
            </button>
          )
        ) : transfer ? (
          <button
            type="button"
            className={BUTTON_SMALL}
            onClick={() => onObject(index)}
            title={text.object.title}
            aria-label={text.object.aria(name)}
          >
            <Ban size={13} aria-hidden />
            {text.object.label}
          </button>
        ) : (
          <button
            type="button"
            className={BUTTON_SMALL}
            onClick={() => onMove(index, true)}
            title={text.moveToTransfer.title}
            aria-label={text.moveToTransfer.aria(name)}
          >
            <ArrowRightLeft size={13} aria-hidden />
            {text.moveToTransfer.label}
          </button>
        )}
        <button
          type="button"
          className={BUTTON_SMALL}
          onClick={() => onAssign(index)}
          disabled={vacancies === 0 || blocked}
          title={blocked ? t.pool.acquirer.blocked : vacancies === 0 ? t.pool.shared.noCapacity : text.assign.title}
          aria-label={text.assign.aria(name)}
        >
          <UserPlus size={13} aria-hidden />
          {text.assign.label}
        </button>
        {transfer && (
          <button
            type="button"
            className={BUTTON_SMALL}
            onClick={() => onMove(index, false)}
            title={text.back.title}
            aria-label={text.back.aria(name)}
          >
            <Undo2 size={13} aria-hidden />
            {text.back.label}
          </button>
        )}
        <button
          type="button"
          className={BUTTON_SMALL}
          onClick={() => onDismiss(index)}
          title={acquirer ? t.pool.acquirer.dismiss.title : text.dismiss.title}
          aria-label={
            acquirer ? t.pool.acquirer.dismiss.aria(name) : transfer ? text.dismiss.ariaTransfer(name) : text.dismiss.aria(name)
          }
        >
          <UserMinus size={13} aria-hidden />
          {acquirer || transfer ? t.common.remove : text.dismiss.label}
        </button>
      </div>
    </li>
  )
}

/**
 * Mitarbeiter-Pools unter dem SOLL-Baum: Pool 1 „Ohne Stelle / Verbleib ungeklärt (Alt-AG)“ und Pool 2 „Übergang zum neuen
 * Arbeitgeber (§ 613a BGB)“. Der Bereich erscheint, sobald Personen in einem Pool liegen oder eine besetzte Kachel gezogen
 * wird (als Ablageziel). Kacheln und Personen lassen sich auf einen Pool ziehen; die Personen lassen sich zwischen den Pools
 * und auf eine Stelle mit freier Kapazität ziehen. Für Tastatur und Touch gibt es die Schaltflächen je Kachel. Bei der
 * Käufer-Niederlassung im Aufbau (`acquirer`) gibt es nur den Pool „Übergang ohne Stelle (§ 613a BGB) – Zuordnung offen“:
 * Pool 1, das Verschieben zwischen den Pools, Stand, Unterrichtung und Zielstelle gehören zur Bank SE.
 */
export function PoolPanel({
  pool,
  vacancies,
  continuedEmployment,
  releasableNodeId,
  releasableOccupant,
  draggedPerson,
  targets,
  today,
  acquirer,
  onDragPerson,
  onDropNode,
  onMove,
  onObject,
  onConsent,
  onNoticeDate,
  onTarget,
  onAssign,
  onDismiss,
}: PoolPanelProps) {
  const { t } = useI18n()
  const text = t.pool
  const [over, setOver] = useState<PoolNumber | null>(null)
  if (pool.length === 0 && releasableNodeId === null) return null

  const { retention, transfer } = splitPool(pool)
  const dragging = releasableNodeId !== null
  const dragged = draggedPerson === null ? undefined : pool[draggedPerson]

  /** Ablagefläche eines Pools: eine Kachel (oder Person) vom SOLL-Baum bzw. eine Person aus dem anderen Pool. */
  const dropHandlers = (toTransfer: boolean) => {
    const movesPerson = acquirer === undefined && dragged !== undefined && (dragged.transfer === true) !== toTransfer
    if (!dragging && !movesPerson) return undefined
    const number: PoolNumber = toTransfer ? 2 : 1
    return {
      onDragOver: (event: DragEvent<HTMLElement>) => {
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        setOver(number)
      },
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null)
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        event.preventDefault()
        setOver(null)
        if (releasableNodeId !== null) onDropNode(releasableNodeId, releasableOccupant?.index, toTransfer)
        else if (draggedPerson !== null) onMove(draggedPerson, toTransfer)
      },
    }
  }

  const sectionClass = (number: PoolNumber) => {
    const accepting = dropHandlers(number === 2) !== undefined
    const colors =
      number === 1
        ? accepting && over === 1
          ? 'border-blue-600 bg-blue-50'
          : `${accepting ? 'border-amber-500' : 'border-amber-300'} bg-amber-50`
        : accepting && over === 2
          ? 'border-blue-600 bg-blue-50'
          : `${accepting ? 'border-indigo-500' : 'border-indigo-300'} bg-indigo-50`
    return `rounded-lg border-2 border-dashed p-3 ${colors}`
  }

  /** Hinweis beim Ziehen: Was geschieht, wenn die Kachel bzw. Person hier abgelegt wird. */
  const dropHint = (number: PoolNumber) => {
    if (dropHandlers(number === 2) === undefined) return null
    const lead = over === number ? text.drop.release : text.drop.here
    if (releasableNodeId !== null) {
      const where = acquirer ? text.drop.acquirer : number === 1 ? text.drop.pool1 : text.drop.pool2
      return lead(
        releasableOccupant
          ? text.drop.detachShared(releasableOccupant.name, releasableNodeId, where)
          : text.drop.detach(releasableNodeId, where),
      )
    }
    const name = dragged?.name.trim() || dragged?.personnelNumber
    return lead(name ? text.drop.movePerson(name, number) : text.drop.moveUnnamed(number))
  }

  const tile = (entry: { person: PoolPerson; index: number }) => (
    <PoolTile
      key={`${entry.index}-${entry.person.oldNodeId}-${entry.person.name.trim() || entry.person.personnelNumber}`}
      person={entry.person}
      index={entry.index}
      dragged={draggedPerson === entry.index}
      vacancies={vacancies}
      targets={targets}
      today={today}
      {...(acquirer ? { acquirerStatus: acquirer.statusOf(entry.person) } : {})}
      onDragPerson={onDragPerson}
      onMove={onMove}
      onObject={onObject}
      onConsent={onConsent}
      onNoticeDate={onNoticeDate}
      onTarget={onTarget}
      onAssign={onAssign}
      onDismiss={onDismiss}
    />
  )

  // Nur beim Ziehen einer Kachel kleben die Pools am unteren Fensterrand, damit sie auch bei einem langen Baum als Ablageziel
  // erreichbar bleiben; sonst stehen sie unter dem Baum und verdecken nichts.
  const frame = ['mt-3 space-y-3', dragging ? 'sticky bottom-3 z-[5] max-h-[60vh] overflow-y-auto rounded-lg shadow-lg' : ''].join(' ')

  if (acquirer) {
    const hint = dropHint(2)
    const entries = pool.map((person, index) => ({ person, index }))
    return (
      <div className={frame}>
        <section aria-label={text.names.acquirerPool} {...dropHandlers(true)} className={sectionClass(2)}>
          <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-indigo-950">
            <ArrowRightLeft size={16} className="shrink-0" aria-hidden />
            {text.names.acquirerPool}
            <span className="rounded-full bg-indigo-200 px-2 py-0.5 text-xs" aria-label={text.panel.persons(entries.length)}>
              {entries.length}
            </span>
          </h3>
          <p className="mt-1 text-xs text-slate-700">{text.acquirer.description}</p>

          {hint && <p className="mt-2 text-xs font-semibold text-slate-800">{hint}</p>}

          {entries.length === 0 ? (
            <p className="mt-2 text-xs text-slate-600">{text.acquirer.empty}</p>
          ) : (
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">{entries.map(tile)}</ul>
          )}
        </section>

        {pool.length > 0 && <p className="px-1 text-xs text-slate-600">{text.acquirer.footer}</p>}
      </div>
    )
  }

  const hint1 = dropHint(1)
  const hint2 = dropHint(2)

  return (
    <div className={frame}>
      <section aria-label={text.names.pool1} {...dropHandlers(false)} className={sectionClass(1)}>
        <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-amber-950">
          <UsersRound size={16} className="shrink-0" aria-hidden />
          {text.names.pool1}
          <span className="rounded-full bg-amber-200 px-2 py-0.5 text-xs" aria-label={text.panel.persons(retention.length)}>
            {retention.length}
          </span>
        </h3>
        <p className="mt-1 text-xs text-slate-700">{text.panel.description1}</p>

        {continuedEmployment && (
          <p
            role="status"
            className="mt-2 flex items-start gap-2 rounded-md border border-amber-500 bg-amber-100 px-2.5 py-2 text-sm font-semibold text-amber-950"
          >
            <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
            <span>{continuedEmployment.text}</span>
          </p>
        )}

        {hint1 && <p className="mt-2 text-xs font-semibold text-slate-800">{hint1}</p>}

        {retention.length === 0 ? (
          <p className="mt-2 text-xs text-slate-600">{text.panel.empty1}</p>
        ) : (
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">{retention.map(tile)}</ul>
        )}
      </section>

      <section aria-label={text.names.pool2} {...dropHandlers(true)} className={sectionClass(2)}>
        <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-indigo-950">
          <ArrowRightLeft size={16} className="shrink-0" aria-hidden />
          {text.names.pool2}
          <span className="rounded-full bg-indigo-200 px-2 py-0.5 text-xs" aria-label={text.panel.persons(transfer.length)}>
            {transfer.length}
          </span>
        </h3>
        <p className="mt-1 text-xs text-slate-700">{text.panel.description2}</p>

        {hint2 && <p className="mt-2 text-xs font-semibold text-slate-800">{hint2}</p>}

        {transfer.length === 0 ? (
          <p className="mt-2 text-xs text-slate-600">{text.panel.empty2}</p>
        ) : (
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">{transfer.map(tile)}</ul>
        )}
      </section>

      {pool.length > 0 && <p className="px-1 text-xs text-slate-600">{text.panel.footer}</p>}
    </div>
  )
}
