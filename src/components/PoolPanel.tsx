import { useState, type DragEvent } from 'react'
import { ArrowRightLeft, Ban, MapPin, TriangleAlert, Undo2, UserMinus, UserPlus, UsersRound } from 'lucide-react'
import type { PoolPerson, TransferConsent } from '../types.ts'
import { LOCATION_LABELS, isBrLocation, type ContinuedEmployment } from '../utils/betrvg.ts'
import { formerPositionLabel } from '../utils/findingText.ts'
import { formatFte, formatPercent } from '../utils/fte.ts'
import {
  OBJECTION_LABEL,
  POOL1_TITLE,
  POOL2_TITLE,
  TRANSFER_CONSENT_LABELS,
  TRANSFER_CONSENT_VALUES,
  splitPool,
  transferConsentOf,
} from '../utils/pool.ts'
import { BUTTON_SMALL, TAG } from './ui.ts'

/** Mögliche Zielstelle beim neuen Arbeitgeber einer Person in Pool 2: eine im SOLL entfallene Stelle des IST. */
export interface PoolTarget {
  id: string
  label: string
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
  onDragPerson: (index: number | null) => void
  /**
   * Eine besetzte SOLL-Kachel oder eine ihrer Personen wurde auf Pool 1 (`transfer` false) oder Pool 2 (`transfer`
   * true) abgelegt: Person von der Stelle lösen, die Stelle wird vakant bzw. der Anteil frei (Teilvakanz)
   */
  onDropNode: (nodeId: string, occupantIndex: number | undefined, transfer: boolean) => void
  /** Eine Person aus dem Pool wurde in den anderen Pool gezogen bzw. „In Übergangs-Pool verschieben“ / „Zurück in Pool 1“ */
  onMove: (index: number, toTransferPool: boolean) => void
  /** Schaltfläche „Widerspruch eingelegt (§ 613a Abs. 6)“ in Pool 2: Person wechselt in Pool 1 */
  onObject: (index: number) => void
  /** Stand der Unterrichtung bzw. Zustimmung in Pool 2 */
  onConsent: (index: number, consent: TransferConsent) => void
  /** Zielstelle beim neuen Arbeitgeber in Pool 2; `undefined` = automatisch */
  onTarget: (index: number, targetId: string | undefined) => void
  /** Schaltfläche „Stelle zuweisen“: Stelle im Dialog wählen (ohne Drag & Drop) */
  onAssign: (index: number) => void
  /** Schaltfläche „Als ausgeschieden entfernen“ bzw. „Entfernen“ */
  onDismiss: (index: number) => void
}

type PoolNumber = 1 | 2

interface TileProps
  extends Pick<
    PoolPanelProps,
    'vacancies' | 'targets' | 'onDragPerson' | 'onMove' | 'onObject' | 'onConsent' | 'onTarget' | 'onAssign' | 'onDismiss'
  > {
  person: PoolPerson
  index: number
  dragged: boolean
}

const SELECT =
  'h-[26px] min-w-0 max-w-full cursor-pointer rounded border border-slate-300 bg-white px-1 text-xs text-slate-800 ' +
  'focus:outline-2 focus:outline-blue-600/40'

/** Eine Person in Pool 1 oder Pool 2 als ziehbare Kachel mit den Aktionen des jeweiligen Pools. */
function PoolTile({
  person,
  index,
  dragged,
  vacancies,
  targets,
  onDragPerson,
  onMove,
  onObject,
  onConsent,
  onTarget,
  onAssign,
  onDismiss,
}: TileProps) {
  const transfer = person.transfer === true
  const name = person.name.trim() || (person.personnelNumber ?? '')
  const showNumber = person.name.trim() !== '' && Boolean(person.personnelNumber)
  const brRelevant = isBrLocation(person.oldLocation)
  const target = person.suggestedTargetId ?? ''
  return (
    <li
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', `pool:${index}`)
        event.dataTransfer.effectAllowed = 'move'
        onDragPerson(index)
      }}
      onDragEnd={() => onDragPerson(null)}
      className={[
        'cursor-grab rounded-lg border bg-white px-2.5 py-2 shadow-sm active:cursor-grabbing',
        transfer ? 'border-indigo-300' : 'border-amber-400',
        dragged ? 'opacity-50' : '',
      ].join(' ')}
    >
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <span className="text-sm font-semibold text-slate-900">{name}</span>
        {showNumber && (
          <span className="font-mono text-[11px] text-slate-500" title={`Personalnummer ${person.personnelNumber}`}>
            [{person.personnelNumber}]
          </span>
        )}
        {person.fte !== undefined && (
          <span className="font-mono text-[11px] text-slate-500" title="Arbeitszeitanteil in FTE (1,0 = Vollzeit)">
            [{formatPercent(person.fte)} · {formatFte(person.fte)} FTE]
          </span>
        )}
        <span
          className={`${TAG} ${brRelevant ? 'bg-blue-100 text-blue-900 ring-blue-300' : 'bg-slate-100 text-slate-500 ring-slate-300'}`}
          title={`${LOCATION_LABELS[person.oldLocation] ?? person.oldLocation} – ${brRelevant ? 'BR-Zuständigkeit gegeben' : 'außerhalb der BR-Zuständigkeit'}`}
        >
          <MapPin size={11} aria-hidden />
          {person.oldLocation}
        </span>
        <span
          className={`${TAG} ${person.isInternal ? 'bg-white text-slate-600 ring-slate-300' : 'bg-slate-700 text-white ring-slate-700'}`}
          title={person.isInternal ? 'Intern' : 'Extern: zählt nicht bei Verbleibsanfragen'}
        >
          {person.isInternal ? 'INT' : 'EXT'}
        </span>
        {transfer && (
          <span
            className={`${TAG} bg-indigo-50 text-indigo-900 ring-indigo-300`}
            title="Übergang im Betriebsübergang (§ 613a BGB) vorgesehen: kein Personalabbau, zählt nicht als Verbleibsanfrage"
          >
            Übergang § 613a
          </span>
        )}
        {person.objected613a && !transfer && (
          <span
            className={`${TAG} bg-rose-50 text-rose-900 ring-rose-300`}
            title="Die Person hat dem Übergang widersprochen (§ 613a Abs. 6 BGB) und bleibt beim Alt-Arbeitgeber: Sie zählt bei den Verbleibsanfragen (§ 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG)"
          >
            {OBJECTION_LABEL}
          </span>
        )}
      </div>
      <p className="mt-0.5 text-xs text-slate-600">
        bisher {formerPositionLabel(person)}
        {person.oldDepartment && <span className="text-slate-500"> · {person.oldDepartment}</span>}
      </p>
      {person.note && <p className="mt-0.5 text-xs text-slate-500 italic">{person.note}</p>}

      {transfer && (
        <div className="mt-1.5 grid grid-cols-1 gap-1 text-xs text-slate-700">
          <label className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold">Status:</span>
            <select
              className={SELECT}
              value={transferConsentOf(person)}
              onChange={(event) => onConsent(index, event.target.value as TransferConsent)}
              aria-label={`Stand der Unterrichtung von ${name} (§ 613a BGB)`}
            >
              {TRANSFER_CONSENT_VALUES.map((value) => (
                <option key={value} value={value}>
                  {TRANSFER_CONSENT_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold">Zielstelle (neuer AG):</span>
            <select
              className={SELECT}
              value={target}
              onChange={(event) => onTarget(index, event.target.value === '' ? undefined : event.target.value)}
              aria-label={`Geplante Zielstelle von ${name} beim neuen Arbeitgeber`}
            >
              <option value="">automatisch (bisherige Stelle)</option>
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
        {transfer ? (
          <button
            type="button"
            className={BUTTON_SMALL}
            onClick={() => onObject(index)}
            title="Die Person widerspricht dem Übergang (§ 613a Abs. 6 BGB): Sie wechselt nach Pool 1 und zählt dort bei den Verbleibsanfragen (§ 111 BetrVG) und der Weiterbeschäftigung (§ 102 BetrVG)"
            aria-label={`Widerspruch von ${name} gegen den Übergang eingelegt (§ 613a Abs. 6 BGB)`}
          >
            <Ban size={13} aria-hidden />
            Widerspruch eingelegt (§ 613a Abs. 6)
          </button>
        ) : (
          <button
            type="button"
            className={BUTTON_SMALL}
            onClick={() => onMove(index, true)}
            title="Übergang zum neuen Arbeitgeber (§ 613a BGB) vorsehen: kein Personalabbau, keine Verbleibsanfrage"
            aria-label={`${name} in den Übergangs-Pool (§ 613a BGB) verschieben`}
          >
            <ArrowRightLeft size={13} aria-hidden />
            In Übergangs-Pool (§ 613a) verschieben
          </button>
        )}
        <button
          type="button"
          className={BUTTON_SMALL}
          onClick={() => onAssign(index)}
          disabled={vacancies === 0}
          title={
            vacancies === 0
              ? 'Im SOLL gibt es keine Stelle mit freier Kapazität.'
              : 'Einer vakanten Stelle oder Teilvakanz zuweisen'
          }
          aria-label={`${name} einer vakanten Stelle zuweisen`}
        >
          <UserPlus size={13} aria-hidden />
          Stelle zuweisen
        </button>
        {transfer && (
          <button
            type="button"
            className={BUTTON_SMALL}
            onClick={() => onMove(index, false)}
            title="Übergang nicht mehr vorsehen: Die Person liegt wieder in Pool 1 (Verbleib ungeklärt), ohne Widerspruch"
            aria-label={`${name} zurück in Pool 1 verschieben`}
          >
            <Undo2 size={13} aria-hidden />
            Zurück in Pool 1
          </button>
        )}
        <button
          type="button"
          className={BUTTON_SMALL}
          onClick={() => onDismiss(index)}
          title="Ohne Stelle aus dem Pool nehmen: gewöhnlicher Wegfall"
          aria-label={`${name} ${transfer ? 'aus Pool 2 entfernen' : 'als ausgeschieden aus dem Pool entfernen'}`}
        >
          <UserMinus size={13} aria-hidden />
          {transfer ? 'Entfernen' : 'Als ausgeschieden entfernen'}
        </button>
      </div>
    </li>
  )
}

/**
 * Mitarbeiter-Pools unter dem SOLL-Baum: Pool 1 „Ohne Stelle / Verbleib ungeklärt (Alt-AG)“ und Pool 2 „Übergang zum neuen
 * Arbeitgeber (§ 613a BGB)“. Der Bereich erscheint, sobald Personen in einem Pool liegen oder eine besetzte Kachel gezogen
 * wird (als Ablageziel). Kacheln und Personen lassen sich auf einen Pool ziehen; die Personen lassen sich zwischen den Pools
 * und auf eine Stelle mit freier Kapazität ziehen. Für Tastatur und Touch gibt es die Schaltflächen je Kachel.
 */
export function PoolPanel({
  pool,
  vacancies,
  continuedEmployment,
  releasableNodeId,
  releasableOccupant,
  draggedPerson,
  targets,
  onDragPerson,
  onDropNode,
  onMove,
  onObject,
  onConsent,
  onTarget,
  onAssign,
  onDismiss,
}: PoolPanelProps) {
  const [over, setOver] = useState<PoolNumber | null>(null)
  if (pool.length === 0 && releasableNodeId === null) return null

  const { retention, transfer } = splitPool(pool)
  const dragging = releasableNodeId !== null
  const dragged = draggedPerson === null ? undefined : pool[draggedPerson]

  /** Ablagefläche eines Pools: eine Kachel (oder Person) vom SOLL-Baum bzw. eine Person aus dem anderen Pool. */
  const dropHandlers = (toTransfer: boolean) => {
    const movesPerson = dragged !== undefined && (dragged.transfer === true) !== toTransfer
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
    const lead = over === number ? 'Loslassen: ' : 'Hier ablegen: '
    if (releasableNodeId !== null) {
      const where = number === 1 ? 'Pool 1 (Verbleib ungeklärt)' : 'Pool 2 (Übergang § 613a BGB)'
      return releasableOccupant
        ? `${lead}${releasableOccupant.name} von Stelle ${releasableNodeId} lösen – die andere Besetzung bleibt, der Stellenanteil wird Teilvakanz, die Person kommt in ${where}.`
        : `${lead}Person von Stelle ${releasableNodeId} lösen – die Stelle wird vakant, die Person kommt in ${where}.`
    }
    return `${lead}${dragged?.name.trim() || dragged?.personnelNumber || 'Person'} nach Pool ${number} verschieben.`
  }

  const tile = (entry: { person: PoolPerson; index: number }) => (
    <PoolTile
      key={`${entry.index}-${entry.person.oldNodeId}-${entry.person.name.trim() || entry.person.personnelNumber}`}
      person={entry.person}
      index={entry.index}
      dragged={draggedPerson === entry.index}
      vacancies={vacancies}
      targets={targets}
      onDragPerson={onDragPerson}
      onMove={onMove}
      onObject={onObject}
      onConsent={onConsent}
      onTarget={onTarget}
      onAssign={onAssign}
      onDismiss={onDismiss}
    />
  )

  const hint1 = dropHint(1)
  const hint2 = dropHint(2)

  return (
    <div
      className={[
        'mt-3 space-y-3',
        // Nur beim Ziehen einer Kachel kleben die Pools am unteren Fensterrand, damit sie auch bei einem langen Baum als
        // Ablageziel erreichbar bleiben; sonst stehen sie unter dem Baum und verdecken nichts.
        dragging ? 'sticky bottom-3 z-[5] max-h-[60vh] overflow-y-auto rounded-lg shadow-lg' : '',
      ].join(' ')}
    >
      <section aria-label={POOL1_TITLE} {...dropHandlers(false)} className={sectionClass(1)}>
        <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-amber-950">
          <UsersRound size={16} className="shrink-0" aria-hidden />
          {POOL1_TITLE}
          <span
            className="rounded-full bg-amber-200 px-2 py-0.5 text-xs"
            aria-label={`${retention.length} ${retention.length === 1 ? 'Person' : 'Personen'}`}
          >
            {retention.length}
          </span>
        </h3>
        <p className="mt-1 text-xs text-slate-700">
          Zählt voll bei den Verbleibsanfragen (Orientierungswert § 111 BetrVG) und für die Weiterbeschäftigung
          (§ 102 Abs. 3 Nr. 3 BetrVG).
        </p>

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
          <p className="mt-2 text-xs text-slate-600">Noch niemand in Pool 1.</p>
        ) : (
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">{retention.map(tile)}</ul>
        )}
      </section>

      <section aria-label={POOL2_TITLE} {...dropHandlers(true)} className={sectionClass(2)}>
        <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-indigo-950">
          <ArrowRightLeft size={16} className="shrink-0" aria-hidden />
          {POOL2_TITLE}
          <span
            className="rounded-full bg-indigo-200 px-2 py-0.5 text-xs"
            aria-label={`${transfer.length} ${transfer.length === 1 ? 'Person' : 'Personen'}`}
          >
            {transfer.length}
          </span>
        </h3>
        <p className="mt-1 text-xs text-slate-700">
          Kein Personalabbau bei der Alt-Bank, sondern Übergang nach § 613a BGB (Dokumentation für den Interessenausgleich).
          Ein Widerspruch (§ 613a Abs. 6 BGB) führt die Person nach Pool 1.
        </p>

        {hint2 && <p className="mt-2 text-xs font-semibold text-slate-800">{hint2}</p>}

        {transfer.length === 0 ? (
          <p className="mt-2 text-xs text-slate-600">
            Noch niemand in Pool 2. Personen hierher ziehen oder in Pool 1 „In Übergangs-Pool (§ 613a) verschieben“ wählen.
          </p>
        ) : (
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">{transfer.map(tile)}</ul>
        )}
      </section>

      {pool.length > 0 && (
        <p className="px-1 text-xs text-slate-600">
          Person auf eine vakante SOLL-Stelle oder eine Stelle mit freiem Anteil (Teilvakanz) ziehen oder „Stelle zuweisen“
          wählen. Wer als ausgeschieden entfernt wird, gilt im Vergleich als gewöhnlicher Wegfall.
        </p>
      )}
    </div>
  )
}
