import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Lightbulb, Plus, Trash2, User, Users } from 'lucide-react'
import type { PositionOccupant, StructureRole } from '../types.ts'
import { BR_LOCATIONS, isVacancyMarker } from '../utils/betrvg.ts'
import {
  FTE_MAX,
  FTE_MIN,
  formatFte,
  formatPercent,
  formatShareInput,
  normalizeFte,
  parseFteText,
  parseShareInput,
  sumFte,
  type ShareUnit,
} from '../utils/fte.ts'
import {
  canCollapseToSingle,
  getNodeOccupants,
  hasOccupantIdentity,
  normalizePersonnelNumber,
  positionCapacityOf,
} from '../utils/occupancy.ts'
import {
  LEADERSHIP_LEVELS,
  STRUCTURE_ROLES,
  STRUCTURE_ROLE_HINTS,
  STRUCTURE_ROLE_LABELS,
  detectStructureRole,
  isStructureRole,
} from '../utils/structureRole.ts'
import type { NodeAttributes } from '../utils/treeEdit.ts'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, BUTTON_SMALL, INPUT, LABEL } from './ui.ts'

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
  /** Besetzungsvorschläge (§ 613a-Zuordnung) anzeigen und bearbeiten; gibt es nur im SOLL */
  allowSuggestions?: boolean
  onSave: (attributes: NodeAttributes, managerId: string | null) => void
  onClose: () => void
}

const HINT = 'mt-1 text-xs text-slate-500'

/** Eine Zeile der Besetzungen einer Stelle (n:1); der Anteil bleibt als Text, damit halb getippte Zahlen nicht zurückspringen. */
interface OccupantRow {
  key: number
  name: string
  personnelNumber: string
  isInternal: boolean
  share: string
}

/** Auswahltext der Rolle; die Führungsebenen unter dem Vorstand tragen ihre Ebene (Ziff. 5.2.1). */
function roleOptionLabel(role: StructureRole): string {
  const level = LEADERSHIP_LEVELS[role]
  return level === undefined ? STRUCTURE_ROLE_LABELS[role] : `${STRUCTURE_ROLE_LABELS[role]} (Ebene ${level})`
}

/** Anteil als Text in der gewählten Einheit; ungültige Eingaben bleiben beim Wechsel der Einheit unverändert. */
function convertShare(text: string, from: ShareUnit, to: ShareUnit): string {
  const value = parseShareInput(text, from)
  return value === undefined ? text : formatShareInput(value, to)
}

/** Zeile für eine Person (oder eine leere Zeile) mit dem Anteil in der gewählten Einheit; ohne Angabe 100 %. */
function occupantRow(key: number, person: Partial<PositionOccupant> | undefined, unit: ShareUnit): OccupantRow {
  return {
    key,
    name: person?.name ?? '',
    personnelNumber: person?.personnelNumber ?? '',
    isInternal: person?.isInternal ?? true,
    share: formatShareInput(person?.fte ?? FTE_MAX, unit),
  }
}

export function EditDialog({
  heading,
  initial,
  initialManagerId,
  managerOptions,
  gradeOptions,
  locationOptions,
  findPersonnelNumberOwner,
  allowSuggestions = false,
  onSave,
  onClose,
}: EditDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [form, setForm] = useState<NodeAttributes>(initial)
  const [managerId, setManagerId] = useState(initialManagerId)
  // Der Stellenanteil bleibt als Text, damit eine halb getippte Zahl („0,“) nicht zurückspringt; Standard ist Vollzeit.
  const [fteText, setFteText] = useState(String(initial.fte ?? FTE_MAX))
  /**
   * Mehrere Personen bzw. Teilzeit auf einer Stelle (n:1, Ziff. 6 Kompetenzordnung): Die Stelle hat eine Kapazität von
   * höchstens 1,0 FTE, die sich Personen mit ihrem Arbeitszeitanteil teilen. Stellen mit mehreren Besetzungen oder
   * abweichender Kapazität öffnen so; sonst gilt die einfache Eingabe einer Person.
   */
  const [shared, setShared] = useState(initial.occupants !== undefined || initial.positionCapacity !== undefined)
  const [unit, setUnit] = useState<ShareUnit>('percent')
  const [rows, setRows] = useState<OccupantRow[]>(() =>
    getNodeOccupants(initial).map((person, index) => occupantRow(index, person, 'percent')),
  )
  /** Nächste Schlüsselnummer für eine neue Zeile */
  const [rowCounter, setRowCounter] = useState(rows.length)
  const [capacityText, setCapacityText] = useState(() => formatShareInput(positionCapacityOf(initial), 'percent'))
  /** Besetzungsvorschläge (§ 613a-Zuordnung); der Anteil steht immer in Prozent */
  const [suggestionRows, setSuggestionRows] = useState<OccupantRow[]>(() =>
    (initial.suggestedOccupants ?? []).map((person, index) => occupantRow(index, person, 'percent')),
  )
  const [suggestionCounter, setSuggestionCounter] = useState(suggestionRows.length)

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

  // Mehrere Personen: Nur Zeilen mit Name oder Personalnummer zählen; leere Zeilen werden beim Übernehmen ignoriert.
  const filled = rows.filter((row) => hasOccupantIdentity({ name: row.name.trim(), personnelNumber: row.personnelNumber }))
  const shares = filled.map((row) => parseShareInput(row.share, unit))
  const capacity = parseShareInput(capacityText, unit)
  const unitLabel = unit === 'percent' ? 'Prozent (10 bis 100 %)' : `FTE (${formatFte(FTE_MIN)} bis ${formatFte(FTE_MAX)})`
  const capacityError = capacity === undefined ? `Die Stellenkapazität muss in ${unitLabel} angegeben werden.` : null
  /** Fehler je Zeile: Anteil ungültig oder Personalnummer doppelt bzw. an einer anderen Stelle vergeben */
  const rowError = (row: OccupantRow): string | null => {
    const number = normalizePersonnelNumber(row.personnelNumber)
    const identified = hasOccupantIdentity({ name: row.name.trim(), personnelNumber: row.personnelNumber })
    if (!identified) return null
    if (parseShareInput(row.share, unit) === undefined) return `Der Anteil muss in ${unitLabel} angegeben werden.`
    if (number === '') return null
    if (filled.some((other) => other.key !== row.key && normalizePersonnelNumber(other.personnelNumber) === number)) {
      return 'Diese Personalnummer steht in einer anderen Zeile derselben Stelle.'
    }
    const elsewhere = findPersonnelNumberOwner(row.personnelNumber.trim())
    return elsewhere === null ? null : `Diese Personalnummer ist bereits an Stelle ${elsewhere} vergeben.`
  }
  const sharedInvalid = shared && (capacityError !== null || rows.some((row) => rowError(row) !== null))
  const occupiedFte = sumFte(shares.map((share) => share ?? 0))
  const capacityFte = capacity ?? FTE_MAX
  const overbooked = occupiedFte > capacityFte
  const freeFte = sumFte([capacityFte, -occupiedFte])

  // Besetzungsvorschläge: Nur Zeilen mit Name oder Personalnummer zählen; ein ungültiger Anteil sperrt das Übernehmen.
  const filledSuggestions = suggestionRows.filter((row) =>
    hasOccupantIdentity({ name: row.name.trim(), personnelNumber: row.personnelNumber }),
  )
  const suggestionError = (row: OccupantRow): string | null =>
    hasOccupantIdentity({ name: row.name.trim(), personnelNumber: row.personnelNumber }) &&
    parseShareInput(row.share, 'percent') === undefined
      ? 'Der Anteil muss in Prozent (10 bis 100 %) angegeben werden.'
      : null
  const suggestionsInvalid = allowSuggestions && suggestionRows.some((row) => suggestionError(row) !== null)
  const suggestionPatch = (): { suggestedOccupants?: PositionOccupant[] } => {
    if (!allowSuggestions) return {}
    const suggestions: PositionOccupant[] = filledSuggestions.map((row) => ({
      name: row.name.trim(),
      ...(row.personnelNumber.trim() === '' ? {} : { personnelNumber: row.personnelNumber.trim() }),
      fte: parseShareInput(row.share, 'percent')!,
      isInternal: row.isInternal,
    }))
    return { suggestedOccupants: suggestions.length > 0 ? suggestions : undefined }
  }

  const updateSuggestion = (key: number, patch: Partial<OccupantRow>) =>
    setSuggestionRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)))

  const addSuggestion = () => {
    setSuggestionRows((current) => [...current, occupantRow(suggestionCounter, undefined, 'percent')])
    setSuggestionCounter(suggestionCounter + 1)
  }

  const changeUnit = (next: ShareUnit) => {
    if (next === unit) return
    setRows((current) => current.map((row) => ({ ...row, share: convertShare(row.share, unit, next) })))
    setCapacityText((current) => convertShare(current, unit, next))
    setUnit(next)
  }

  const updateRow = (key: number, patch: Partial<OccupantRow>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)))

  const addRow = () => {
    setRows((current) => [...current, occupantRow(rowCounter, undefined, unit)])
    setRowCounter(rowCounter + 1)
  }

  /** Wechselt von der Eingabe einer Person zu mehreren: Die bisherige Person wird die erste Zeile. */
  const startSharing = () => {
    // hasOccupantIdentity weist auch Vakanz-Kennzeichnungen („vakant“, „N.N.“) zurück: Sie werden keine Person.
    const person: Partial<PositionOccupant> | undefined = hasOccupantIdentity({ name: form.name.trim(), personnelNumber })
      ? {
          name: form.name.trim(),
          ...(personnelNumber === '' ? {} : { personnelNumber }),
          isInternal: form.isInternal,
          fte: fteValue ?? FTE_MAX,
        }
      : undefined
    setRows([...(person ? [occupantRow(0, person, unit)] : []), occupantRow(person ? 1 : 0, undefined, unit)])
    setRowCounter(person ? 2 : 1)
    setCapacityText(formatShareInput(FTE_MAX, unit))
    setShared(true)
  }

  /** Zurück zur Einzelansicht, solange höchstens eine Person die ganze Kapazität einnimmt (siehe `canCollapseToSingle`). */
  const canReturnToSingle = shared && canCollapseToSingle(shares, capacity)
  const stopSharing = () => {
    if (!canReturnToSingle || capacity === undefined) return
    const [row] = filled
    const [share] = shares
    setForm((current) => ({
      ...current,
      name: row ? row.name.trim() : '',
      personnelNumber: row && row.personnelNumber.trim() !== '' ? row.personnelNumber.trim() : undefined,
      isInternal: row ? row.isInternal : current.isInternal,
    }))
    setFteText(String(row && share !== undefined ? share : capacity))
    setShared(false)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (suggestionsInvalid) return
    if (shared) {
      if (sharedInvalid || capacity === undefined) return
      const occupants: PositionOccupant[] = filled.map((row, index) => ({
        name: row.name.trim(),
        ...(row.personnelNumber.trim() === '' ? {} : { personnelNumber: row.personnelNumber.trim() }),
        fte: shares[index]!,
        isInternal: row.isInternal,
      }))
      onSave(
        {
          ...form,
          name: '',
          personnelNumber: undefined,
          fte: undefined,
          // Eine Stelle ohne Besetzung behält ihren Status; sonst folgt er den Personen.
          isInternal: occupants.length === 0 ? form.isInternal : occupants.some((person) => person.isInternal),
          positionCapacity: capacity,
          occupants,
          ...suggestionPatch(),
        },
        managerId,
      )
      return
    }
    if (personnelNumberError !== null || fteError !== null) return
    onSave(
      {
        ...form,
        personnelNumber: personnelNumber === '' ? undefined : personnelNumber,
        // Vollzeit (1,0) speichert die Stelle nicht; so bleibt „Übernehmen“ ohne Änderung wirkungslos.
        fte: normalizeFte(fteValue),
        positionCapacity: undefined,
        occupants: undefined,
        ...suggestionPatch(),
      },
      managerId,
    )
  }

  return (
    // Kopf und Fuß bleiben stehen, nur die Felder dazwischen scrollen: So sind „Abbrechen“ und „Übernehmen“ auch bei einer
    // geteilten Stelle mit Besetzungsvorschlägen auf einem kleinen Bildschirm erreichbar. `open:flex` statt `flex`, damit
    // der geschlossene Dialog verborgen bleibt.
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby={`${id}-heading`}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(42rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 open:flex"
    >
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <h2 id={`${id}-heading`} className="shrink-0 border-b border-slate-200 px-5 py-3 text-base font-bold">
          {heading}
        </h2>

        <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-5 py-4 sm:grid-cols-2">
          {shared ? (
            <fieldset className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 sm:col-span-2">
              <legend className="flex items-center gap-1.5 px-1 text-xs font-semibold text-slate-700">
                <Users size={13} aria-hidden />
                Besetzung der Planstelle (n:1, Teilzeit / Job-Sharing)
              </legend>
              <p className={HINT}>
                Die Kapazität einer Stelle beträgt höchstens 1,0 FTE (100 %); mehrere Personen teilen sie sich mit ihrem
                Arbeitszeitanteil. Eine Überbelegung wird als Governance-Warnung gemeldet, sperrt aber nichts.
              </p>

              <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
                <div>
                  <label htmlFor={`${id}-capacity`} className={LABEL}>
                    Stellenkapazität ({unit === 'percent' ? '%' : 'FTE'})
                  </label>
                  <input
                    id={`${id}-capacity`}
                    type="number"
                    inputMode="decimal"
                    step="any"
                    className={`${INPUT} w-28 tabular-nums`}
                    value={capacityText}
                    onChange={(event) => setCapacityText(event.target.value)}
                    aria-invalid={capacityError !== null}
                    aria-describedby={capacityError === null ? undefined : `${id}-capacity-error`}
                  />
                </div>
                <fieldset className="flex items-center gap-3 pb-1.5 text-xs text-slate-700">
                  <legend className="sr-only">Einheit der Eingabe</legend>
                  <span className="font-semibold">Eingabe in:</span>
                  {(['percent', 'fte'] as const).map((option) => (
                    <label key={option} className="flex cursor-pointer items-center gap-1">
                      <input
                        type="radio"
                        name={`${id}-unit`}
                        checked={unit === option}
                        onChange={() => changeUnit(option)}
                      />
                      {option === 'percent' ? 'Prozent (10–100 %)' : 'FTE (0,1–1,0)'}
                    </label>
                  ))}
                </fieldset>
              </div>
              {capacityError !== null && (
                <p id={`${id}-capacity-error`} role="alert" className="text-xs font-semibold text-red-700">
                  {capacityError}
                </p>
              )}

              <div className="hidden gap-2 text-[11px] font-semibold text-slate-600 sm:grid sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_5.5rem_6.5rem_2rem]">
                <span>Name</span>
                <span>Personalnummer</span>
                <span>Anteil ({unit === 'percent' ? '%' : 'FTE'})</span>
                <span>Beschäftigung</span>
                <span />
              </div>
              <ul className="space-y-2">
                {rows.map((row, index) => {
                  const error = rowError(row)
                  const position = index + 1
                  return (
                    <li
                      key={row.key}
                      className="grid gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_5.5rem_6.5rem_2rem] sm:items-center"
                    >
                      <input
                        className={INPUT}
                        value={row.name}
                        onChange={(event) => updateRow(row.key, { name: event.target.value })}
                        placeholder="Name"
                        aria-label={`Name der Besetzung ${position}`}
                      />
                      <input
                        className={INPUT}
                        value={row.personnelNumber}
                        onChange={(event) => updateRow(row.key, { personnelNumber: event.target.value })}
                        placeholder="Personalnummer"
                        autoComplete="off"
                        spellCheck={false}
                        maxLength={32}
                        aria-label={`Personalnummer der Besetzung ${position}`}
                        aria-invalid={error !== null}
                      />
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        className={`${INPUT} tabular-nums`}
                        value={row.share}
                        onChange={(event) => updateRow(row.key, { share: event.target.value })}
                        aria-label={`Arbeitszeitanteil der Besetzung ${position} in ${unit === 'percent' ? 'Prozent' : 'FTE'}`}
                        aria-invalid={error !== null}
                      />
                      <select
                        className={INPUT}
                        value={row.isInternal ? 'INT' : 'EXT'}
                        onChange={(event) => updateRow(row.key, { isInternal: event.target.value === 'INT' })}
                        aria-label={`Beschäftigung der Besetzung ${position}`}
                      >
                        <option value="INT">intern</option>
                        <option value="EXT">extern</option>
                      </select>
                      <button
                        type="button"
                        className="grid size-8 cursor-pointer place-items-center rounded text-slate-500 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                        onClick={() => setRows((current) => current.filter((candidate) => candidate.key !== row.key))}
                        aria-label={`Besetzung ${position} entfernen`}
                        title="Besetzung entfernen"
                      >
                        <Trash2 size={15} aria-hidden />
                      </button>
                      {error !== null && (
                        <p role="alert" className="text-xs font-semibold text-red-700 sm:col-span-5">
                          {error}
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <button type="button" className={BUTTON_SMALL} onClick={addRow}>
                  <Plus size={13} aria-hidden />
                  Weitere Person / Teilzeitkraft
                </button>
                {filled.length <= 1 && (
                  <button
                    type="button"
                    className={BUTTON_SMALL}
                    onClick={stopSharing}
                    disabled={!canReturnToSingle}
                    title={
                      canReturnToSingle
                        ? 'Zurück zur Eingabe einer einzelnen Person bzw. einer Vakanz'
                        : 'Nicht möglich: Die Person nimmt nicht die ganze Stellenkapazität ein (Teilvakanz) oder die Angaben sind ungültig. Anteil und Kapazität angleichen.'
                    }
                  >
                    <User size={13} aria-hidden />
                    Zurück zur Einzelansicht
                  </button>
                )}
                <p
                  role="status"
                  className={[
                    'text-xs',
                    overbooked ? 'font-semibold text-red-700' : freeFte > 0 && filled.length > 0 ? 'text-amber-900' : 'text-slate-600',
                  ].join(' ')}
                >
                  {filled.length} {filled.length === 1 ? 'Person' : 'Personen'} · belegt {formatPercent(occupiedFte)} (
                  {formatFte(occupiedFte)} FTE) von {formatPercent(capacityFte)} Kapazität
                  {overbooked
                    ? ' – Überbelegung (Ziff. 6 Kompetenzordnung), wird als Warnung gemeldet.'
                    : freeFte > 0 && filled.length > 0
                      ? ` – Teilvakanz: ${formatPercent(freeFte)} frei (Ausschreibung § 93 BetrVG / Aufstockung § 9 TzBfG prüfen).`
                      : ''}
                </p>
              </div>
            </fieldset>
          ) : (
            <>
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
            </>
          )}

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

          <div className={shared ? undefined : 'grid grid-cols-2 gap-4'}>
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

            {!shared && (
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
            )}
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

          {!shared && (
            <>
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

              <div className="sm:col-span-2">
                <button
                  type="button"
                  className={BUTTON_SMALL}
                  onClick={startSharing}
                  title="Mehrere Personen mit Teilzeit teilen sich eine Planstelle (Job-Sharing, Kapazität höchstens 1,0 FTE)"
                >
                  <Users size={13} aria-hidden />
                  Mehrere Personen / Teilzeit (Job-Sharing) erfassen
                </button>
              </div>
            </>
          )}

          {allowSuggestions && (
            <fieldset className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/60 px-3 py-2.5 sm:col-span-2">
              <legend className="flex items-center gap-1.5 px-1 text-xs font-semibold text-indigo-900">
                <Lightbulb size={13} aria-hidden />
                Besetzungsvorschläge (§ 613a-Zuordnung, optional)
              </legend>
              <p className={HINT}>
                Vorgeschlagene Personen für diese Stelle, z. B. beim Übergang zu einem neuen Arbeitgeber. Die Stelle bleibt
                formal vakant (Ausschreibung § 93 BetrVG), bis ein Vorschlag mit „Vorschlag übernehmen“ besetzt wird.
              </p>
              {suggestionRows.length > 0 && (
                <ul className="space-y-2">
                  {suggestionRows.map((row, index) => {
                    const error = suggestionError(row)
                    const position = index + 1
                    return (
                      <li
                        key={row.key}
                        className="grid gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_5.5rem_6.5rem_2rem] sm:items-center"
                      >
                        <input
                          className={INPUT}
                          value={row.name}
                          onChange={(event) => updateSuggestion(row.key, { name: event.target.value })}
                          placeholder="Name"
                          aria-label={`Name des Besetzungsvorschlags ${position}`}
                        />
                        <input
                          className={INPUT}
                          value={row.personnelNumber}
                          onChange={(event) => updateSuggestion(row.key, { personnelNumber: event.target.value })}
                          placeholder="Personalnummer"
                          autoComplete="off"
                          spellCheck={false}
                          maxLength={32}
                          aria-label={`Personalnummer des Besetzungsvorschlags ${position}`}
                        />
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          className={`${INPUT} tabular-nums`}
                          value={row.share}
                          onChange={(event) => updateSuggestion(row.key, { share: event.target.value })}
                          aria-label={`Arbeitszeitanteil des Besetzungsvorschlags ${position} in Prozent`}
                          aria-invalid={error !== null}
                        />
                        <select
                          className={INPUT}
                          value={row.isInternal ? 'INT' : 'EXT'}
                          onChange={(event) => updateSuggestion(row.key, { isInternal: event.target.value === 'INT' })}
                          aria-label={`Beschäftigung des Besetzungsvorschlags ${position}`}
                        >
                          <option value="INT">intern</option>
                          <option value="EXT">extern</option>
                        </select>
                        <button
                          type="button"
                          className="grid size-8 cursor-pointer place-items-center rounded text-slate-500 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                          onClick={() => setSuggestionRows((current) => current.filter((candidate) => candidate.key !== row.key))}
                          aria-label={`Besetzungsvorschlag ${position} entfernen`}
                          title="Besetzungsvorschlag entfernen"
                        >
                          <Trash2 size={15} aria-hidden />
                        </button>
                        {error !== null && (
                          <p role="alert" className="text-xs font-semibold text-red-700 sm:col-span-5">
                            {error}
                          </p>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
              <button type="button" className={BUTTON_SMALL} onClick={addSuggestion}>
                <Plus size={13} aria-hidden />
                Besetzungsvorschlag hinzufügen (Anteil in %)
              </button>
            </fieldset>
          )}
        </div>

        <div className="flex shrink-0 justify-end gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" className={BUTTON_SECONDARY} onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="submit"
            className={BUTTON_PRIMARY}
            disabled={(shared ? sharedInvalid : personnelNumberError !== null || fteError !== null) || suggestionsInvalid}
          >
            Übernehmen
          </button>
        </div>
      </form>
    </dialog>
  )
}
