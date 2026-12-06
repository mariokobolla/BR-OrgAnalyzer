import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { StructureRole } from '../types.ts'
import { BR_LOCATIONS, isVacancyMarker } from '../utils/betrvg.ts'
import { FTE_MAX, FTE_MIN, formatFte, normalizeFte, parseFteText } from '../utils/fte.ts'
import {
  LEADERSHIP_LEVELS,
  STRUCTURE_ROLES,
  STRUCTURE_ROLE_HINTS,
  STRUCTURE_ROLE_LABELS,
  detectStructureRole,
  isStructureRole,
} from '../utils/structureRole.ts'
import type { NodeAttributes } from '../utils/treeEdit.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, INPUT, LABEL } from './ui.ts'

export interface ManagerOption {
  id: string
  label: string
  /** Wirksame Abteilung der Führungskraft; wird vererbt, wenn die Stelle keine eigene hat */
  department: string
}

interface EditDialogProps {
  heading: string
  initial: NodeAttributes
  initialManagerId: string | null
  managerOptions: readonly ManagerOption[]
  gradeOptions: readonly number[]
  locationOptions: readonly string[]
  /** ID der Stelle, die die Personalnummer bereits führt (ohne die bearbeitete Stelle); null = frei */
  findPersonnelNumberOwner: (personnelNumber: string) => string | null
  onSave: (attributes: NodeAttributes, managerId: string | null) => void
  onClose: () => void
}

const HINT = 'mt-1 text-xs text-slate-500'

/** Auswahltext der Rolle; die Führungsebenen unter dem Vorstand tragen ihre Ebene (Ziff. 5.2.1). */
function roleOptionLabel(role: StructureRole): string {
  const level = LEADERSHIP_LEVELS[role]
  return level === undefined ? STRUCTURE_ROLE_LABELS[role] : `${STRUCTURE_ROLE_LABELS[role]} (Ebene ${level})`
}

export function EditDialog({
  heading,
  initial,
  initialManagerId,
  managerOptions,
  gradeOptions,
  locationOptions,
  findPersonnelNumberOwner,
  onSave,
  onClose,
}: EditDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [form, setForm] = useState<NodeAttributes>(initial)
  const [managerId, setManagerId] = useState(initialManagerId)
  // Der Stellenanteil bleibt als Text, damit eine halb getippte Zahl („0,“) nicht zurückspringt; Standard ist Vollzeit.
  const [fteText, setFteText] = useState(String(initial.fte ?? FTE_MAX))

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const set = <Key extends keyof NodeAttributes>(key: Key, value: NodeAttributes[Key]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const inheritedDepartment = managerOptions.find((option) => option.id === managerId)?.department ?? ''

  const personnelNumber = (form.personnelNumber ?? '').trim()
  // Eine Vakanz-Kennzeichnung im Namen verwirft die Personalnummer; dann ist sie auch nicht zu prüfen.
  const owner = personnelNumber === '' || isVacancyMarker(form.name) ? null : findPersonnelNumberOwner(personnelNumber)
  const personnelNumberError = owner === null ? null : `Diese Personalnummer ist bereits an Stelle ${owner} vergeben.`

  // Ohne ausdrückliche Rolle zeigt der Dialog, was die Prüfung aus dem Titel ableitet.
  const detectedRole = form.structureRole ? undefined : detectStructureRole(form.title)
  const roleHint = form.structureRole
    ? STRUCTURE_ROLE_HINTS[form.structureRole]
    : detectedRole
      ? `Aus dem Titel erkannt: ${STRUCTURE_ROLE_LABELS[detectedRole]}. ${STRUCTURE_ROLE_HINTS[detectedRole]}`
      : 'Im Titel nicht erkannt: Die Prüfung schätzt die Rolle aus Unterstellten und Grade.'

  const fteValue = parseFteText(fteText)
  const fteError =
    fteValue === undefined ? `Der Stellenanteil muss zwischen ${formatFte(FTE_MIN)} und ${formatFte(FTE_MAX)} liegen.` : null

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (personnelNumberError !== null || fteError !== null) return
    onSave(
      {
        ...form,
        personnelNumber: personnelNumber === '' ? undefined : personnelNumber,
        // Vollzeit (1,0) speichert die Stelle nicht; so bleibt „Übernehmen“ ohne Änderung wirkungslos.
        fte: normalizeFte(fteValue),
      },
      managerId,
    )
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby={`${id}-heading`}
      className="m-auto w-[min(42rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50"
    >
      <form onSubmit={submit}>
        <h2 id={`${id}-heading`} className="border-b border-slate-200 px-5 py-3 text-base font-bold">
          {heading}
        </h2>

        <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-name`} className={LABEL}>
              Name
            </label>
            <input
              id={`${id}-name`}
              className={INPUT}
              value={form.name}
              onChange={(event) => set('name', event.target.value)}
              placeholder="leer, „vakant“ oder „N.N.“ = vakante Stelle"
            />
          </div>

          <div>
            <label htmlFor={`${id}-personnel`} className={LABEL}>
              Personalnummer
            </label>
            <input
              id={`${id}-personnel`}
              className={INPUT}
              value={form.personnelNumber ?? ''}
              onChange={(event) => set('personnelNumber', event.target.value)}
              placeholder="optional, z. B. b10003"
              autoComplete="off"
              spellCheck={false}
              maxLength={32}
              aria-invalid={personnelNumberError !== null}
              aria-describedby={`${id}-personnel-hint`}
            />
            <p
              id={`${id}-personnel-hint`}
              role={personnelNumberError === null ? undefined : 'alert'}
              className={personnelNumberError === null ? HINT : 'mt-1 text-xs font-semibold text-red-700'}
            >
              {personnelNumberError ??
                'Ordnet die Person im Vergleich eindeutig zu, auch bei einem Stellenwechsel. Name und Personalnummer leer = vakant.'}
            </p>
          </div>

          <div>
            <label htmlFor={`${id}-title`} className={LABEL}>
              Titel / Funktion
            </label>
            <input
              id={`${id}-title`}
              className={INPUT}
              value={form.title}
              onChange={(event) => set('title', event.target.value)}
            />
          </div>

          <div>
            <label htmlFor={`${id}-manager`} className={LABEL}>
              Führungskraft
            </label>
            <select
              id={`${id}-manager`}
              className={INPUT}
              value={managerId ?? ''}
              onChange={(event) => setManagerId(event.target.value === '' ? null : event.target.value)}
            >
              <option value="">– keine (oberste Ebene) –</option>
              {managerOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${id}-department`} className={LABEL}>
              Abteilung / Einheit
            </label>
            <input
              id={`${id}-department`}
              className={INPUT}
              value={form.department}
              onChange={(event) => set('department', event.target.value)}
              placeholder={inheritedDepartment ? `geerbt: ${inheritedDepartment}` : 'keine Angabe'}
            />
            <p className={HINT}>Leer lassen, um die Abteilung der Führungskraft zu übernehmen.</p>
          </div>

          <div>
            <label htmlFor={`${id}-location`} className={LABEL}>
              Standort
            </label>
            <input
              id={`${id}-location`}
              className={INPUT}
              value={form.location}
              onChange={(event) => set('location', event.target.value.toUpperCase())}
              list={`${id}-locations`}
              maxLength={12}
              required
            />
            <datalist id={`${id}-locations`}>
              {locationOptions.map((location) => (
                <option key={location} value={location} />
              ))}
            </datalist>
            <p className={HINT}>BR-Zuständigkeit: {BR_LOCATIONS.join(', ')}</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor={`${id}-grade`} className={LABEL}>
                Grade
              </label>
              <select
                id={`${id}-grade`}
                className={INPUT}
                value={form.grade ?? ''}
                onChange={(event) => set('grade', event.target.value === '' ? null : Number(event.target.value))}
              >
                <option value="">– ohne –</option>
                {gradeOptions.map((grade) => (
                  <option key={grade} value={grade}>
                    {grade}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${id}-status`} className={LABEL}>
                Beschäftigung
              </label>
              <select
                id={`${id}-status`}
                className={INPUT}
                value={form.isInternal ? 'INT' : 'EXT'}
                onChange={(event) => set('isInternal', event.target.value === 'INT')}
              >
                <option value="INT">intern</option>
                <option value="EXT">extern</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor={`${id}-role`} className={LABEL}>
              OHB-Strukturrolle
            </label>
            <select
              id={`${id}-role`}
              className={INPUT}
              value={form.structureRole ?? ''}
              onChange={(event) =>
                set('structureRole', isStructureRole(event.target.value) ? event.target.value : undefined)
              }
              aria-describedby={`${id}-role-hint`}
            >
              <option value="">Automatisch aus Titel ableiten</option>
              {STRUCTURE_ROLES.map((role) => (
                <option key={role} value={role}>
                  {roleOptionLabel(role)}
                </option>
              ))}
            </select>
            <p id={`${id}-role-hint`} className={HINT}>
              {roleHint}
            </p>
          </div>

          <div>
            <label htmlFor={`${id}-fte`} className={LABEL}>
              FTE / Stellenanteil
            </label>
            <input
              id={`${id}-fte`}
              type="number"
              inputMode="decimal"
              min={FTE_MIN}
              max={FTE_MAX}
              step={0.1}
              className={INPUT}
              value={fteText}
              onChange={(event) => setFteText(event.target.value)}
              aria-invalid={fteError !== null}
              aria-describedby={`${id}-fte-hint`}
            />
            <p
              id={`${id}-fte-hint`}
              role={fteError === null ? undefined : 'alert'}
              className={fteError === null ? HINT : 'mt-1 text-xs font-semibold text-red-700'}
            >
              {fteError ?? 'Kapazität der Stelle: 1,0 = Vollzeit, höchstens 1,0 (z. B. 0,5 = halbe Stelle).'}
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" className={BUTTON_SECONDARY} onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className={BUTTON_PRIMARY} disabled={personnelNumberError !== null || fteError !== null}>
            Übernehmen
          </button>
        </div>
      </form>
    </dialog>
  )
}
