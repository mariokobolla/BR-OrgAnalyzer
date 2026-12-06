import { useState, type DragEvent } from 'react'
import { MapPin, TriangleAlert, UserMinus, UserPlus, UsersRound } from 'lucide-react'
import type { PoolPerson } from '../types.ts'
import { LOCATION_LABELS, isBrLocation, type ContinuedEmployment } from '../utils/betrvg.ts'
import { formerPositionLabel } from '../utils/findingText.ts'
import { formatFte, formatPercent } from '../utils/fte.ts'
import { POOL_TITLE } from '../utils/pool.ts'
import { BUTTON_SMALL, TAG } from './ui.ts'

interface PoolPanelProps {
  pool: readonly PoolPerson[]
  /** Stellen im SOLL mit freier Kapazität (vakant oder Teilvakanz), auf die sich Personen aus dem Pool setzen lassen */
  vacancies: number
  /** Prüfhinweis, wenn Personen im Pool und unbesetzte Stellen im SOLL zugleich bestehen */
  continuedEmployment: ContinuedEmployment | null
  /** Besetzte SOLL-Kachel, die gerade gezogen wird; nur sie lässt sich in den Pool legen. Sonst null. */
  releasableNodeId: string | null
  /** Wird nur eine Person einer geteilten Stelle gezogen: ihre Position unter den Besetzungen und ihr Name; sonst null */
  releasableOccupant: { index: number; name: string } | null
  /** Index der Person im Pool, die gerade gezogen wird; sonst null */
  draggedPerson: number | null
  onDragPerson: (index: number | null) => void
  /**
   * Eine besetzte SOLL-Kachel oder eine ihrer Personen wurde auf den Pool abgelegt: Person von der Stelle lösen, die
   * Stelle wird vakant bzw. der Anteil frei (Teilvakanz)
   */
  onDropNode: (nodeId: string, occupantIndex?: number) => void
  /** Schaltfläche „Stelle zuweisen“: Stelle im Dialog wählen (ohne Drag & Drop) */
  onAssign: (index: number) => void
  /** Schaltfläche „Als ausgeschieden entfernen“ */
  onDismiss: (index: number) => void
}

/**
 * Mitarbeiter-Pool unter dem SOLL-Baum: Personen ohne Planstelle, Verbleib ungeklärt. Der Bereich erscheint, sobald
 * Personen im Pool liegen oder eine besetzte Kachel gezogen wird (als Ablageziel). Die Kacheln lassen sich auf eine
 * Stelle mit freier Kapazität ziehen; für Tastatur und Touch gibt es „Stelle zuweisen“.
 */
export function PoolPanel({
  pool,
  vacancies,
  continuedEmployment,
  releasableNodeId,
  releasableOccupant,
  draggedPerson,
  onDragPerson,
  onDropNode,
  onAssign,
  onDismiss,
}: PoolPanelProps) {
  const [over, setOver] = useState(false)
  if (pool.length === 0 && releasableNodeId === null) return null

  const dropHandlers =
    releasableNodeId === null
      ? undefined
      : {
          onDragOver: (event: DragEvent<HTMLElement>) => {
            event.preventDefault()
            event.dataTransfer.dropEffect = 'move'
            setOver(true)
          },
          onDragLeave: (event: DragEvent<HTMLElement>) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
          },
          onDrop: (event: DragEvent<HTMLElement>) => {
            event.preventDefault()
            setOver(false)
            onDropNode(releasableNodeId, releasableOccupant?.index)
          },
        }

  return (
    <section
      aria-label={POOL_TITLE}
      {...dropHandlers}
      className={[
        'mt-3 rounded-lg border-2 border-dashed p-3',
        // Nur beim Ziehen einer Kachel klebt der Pool am unteren Fensterrand, damit er auch bei einem langen Baum als
        // Ablageziel erreichbar bleibt; sonst steht er unter dem Baum und verdeckt nichts.
        releasableNodeId !== null
          ? `sticky bottom-3 z-[5] max-h-[60vh] overflow-y-auto shadow-lg ${over ? 'border-blue-600 bg-blue-50' : 'border-amber-500 bg-amber-50'}`
          : 'border-amber-300 bg-amber-50',
      ].join(' ')}
    >
      <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-amber-950">
        <UsersRound size={16} className="shrink-0" aria-hidden />
        {POOL_TITLE}
        <span
          className="rounded-full bg-amber-200 px-2 py-0.5 text-xs"
          aria-label={`${pool.length} ${pool.length === 1 ? 'Person' : 'Personen'}`}
        >
          {pool.length}
        </span>
      </h3>

      {continuedEmployment && (
        <p
          role="status"
          className="mt-2 flex items-start gap-2 rounded-md border border-amber-500 bg-amber-100 px-2.5 py-2 text-sm font-semibold text-amber-950"
        >
          <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
          <span>{continuedEmployment.text}</span>
        </p>
      )}

      {releasableNodeId !== null && (
        <p className="mt-2 text-xs font-semibold text-slate-800">
          {over ? 'Loslassen: ' : 'Hier ablegen: '}
          {releasableOccupant
            ? `${releasableOccupant.name} von Stelle ${releasableNodeId} lösen – die andere Besetzung bleibt, der Stellenanteil wird Teilvakanz, die Person kommt in den Pool.`
            : `Person von Stelle ${releasableNodeId} lösen – die Stelle wird vakant, die Person kommt in den Pool.`}
        </p>
      )}

      {pool.length === 0 ? (
        <p className="mt-2 text-xs text-slate-600">Noch niemand im Pool.</p>
      ) : (
        <>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {pool.map((person, index) => {
              const name = person.name.trim() || (person.personnelNumber ?? '')
              const showNumber = person.name.trim() !== '' && Boolean(person.personnelNumber)
              const brRelevant = isBrLocation(person.oldLocation)
              return (
                <li
                  key={`${index}-${person.oldNodeId}-${name}`}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData('text/plain', `pool:${index}`)
                    event.dataTransfer.effectAllowed = 'move'
                    onDragPerson(index)
                  }}
                  onDragEnd={() => onDragPerson(null)}
                  className={[
                    'cursor-grab rounded-lg border border-amber-400 bg-white px-2.5 py-2 shadow-sm active:cursor-grabbing',
                    draggedPerson === index ? 'opacity-50' : '',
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
                    {person.transfer && (
                      <span
                        className={`${TAG} bg-indigo-50 text-indigo-900 ring-indigo-300`}
                        title="Übergang im Betriebsübergang (§ 613a BGB) vorgesehen: kein Personalabbau, zählt nicht als Verbleibsanfrage"
                      >
                        Übergang § 613a
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    bisher {formerPositionLabel(person)}
                    {person.oldDepartment && <span className="text-slate-500"> · {person.oldDepartment}</span>}
                  </p>
                  {person.note && <p className="mt-0.5 text-xs text-slate-500 italic">{person.note}</p>}
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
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
                    <button
                      type="button"
                      className={BUTTON_SMALL}
                      onClick={() => onDismiss(index)}
                      title="Ohne Stelle aus dem Pool nehmen: gewöhnlicher Wegfall"
                      aria-label={`${name} als ausgeschieden aus dem Pool entfernen`}
                    >
                      <UserMinus size={13} aria-hidden />
                      Als ausgeschieden entfernen
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="mt-2 text-xs text-slate-600">
            Person auf eine vakante SOLL-Stelle oder eine Stelle mit freiem Anteil (Teilvakanz) ziehen oder „Stelle
            zuweisen“ wählen. Wer als ausgeschieden entfernt wird, gilt im Vergleich als gewöhnlicher Wegfall.
          </p>
        </>
      )}
    </section>
  )
}
