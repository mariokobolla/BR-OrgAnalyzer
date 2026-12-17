import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Lightbulb, Plus, Trash2, User, Users } from 'lucide-react'
import { formatFteFor, formatPercentFor, useI18n, type Locale } from '../i18n/index.ts'
import type { PositionOccupant, StructureRole } from '../types.ts'
import { BR_LOCATIONS, isVacancyMarker } from '../utils/betrvg.ts'
import {
  FTE_MAX,
  FTE_MIN,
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
import { LEADERSHIP_LEVELS, STRUCTURE_ROLES, detectStructureRole, isStructureRole } from '../utils/structureRole.ts'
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
function roleOptionLabel(role: StructureRole, name: string, withLevel: (name: string, level: number) => string): string {
  const level = LEADERSHIP_LEVELS[role]
  return level === undefined ? name : withLevel(name, level)
}

/** Anteil als Prozent in der Schreibweise der Sprache; französisch mit geschütztem Leerzeichen, damit „%“ nicht allein umbricht. */
function percentText(value: number, locale: Locale): string {
  const formatted = formatPercentFor(value, locale)
  return locale === 'fr' ? formatted.replace(' ', '\u00A0') : formatted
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
  const { locale, t } = useI18n()
  const text = t.edit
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
  const personnelNumberError = owner === null ? null : text.fields.personnelNumber.taken(owner)

  // Ohne ausdrückliche Rolle zeigt der Dialog, was die Prüfung aus dem Titel ableitet.
  const detectedRole = form.structureRole ? undefined : detectStructureRole(form.title)
  const roleTexts = text.fields.structureRole
  const roleHint = form.structureRole
    ? roleTexts.hints[form.structureRole]
    : detectedRole
      ? roleTexts.detected(t.structureRoles[detectedRole], roleTexts.hints[detectedRole])
      : roleTexts.notDetected

  const fteValue = parseFteText(fteText)
  const fteError =
    fteValue === undefined ? text.fields.fte.invalid(formatFteFor(FTE_MIN, locale), formatFteFor(FTE_MAX, locale)) : null

  // Mehrere Personen: Nur Zeilen mit Name oder Personalnummer zählen; leere Zeilen werden beim Übernehmen ignoriert.
  const filled = rows.filter((row) => hasOccupantIdentity({ name: row.name.trim(), personnelNumber: row.personnelNumber }))
  const shares = filled.map((row) => parseShareInput(row.share, unit))
  const capacity = parseShareInput(capacityText, unit)
  const unitLabel =
    unit === 'percent'
      ? text.shared.unit.percentRange
      : text.shared.unit.fteRange(formatFteFor(FTE_MIN, locale), formatFteFor(FTE_MAX, locale))
  const capacityError = capacity === undefined ? text.shared.capacityInvalid(unitLabel) : null
  /** Fehler je Zeile: Anteil ungültig oder Personalnummer doppelt bzw. an einer anderen Stelle vergeben */
  const rowError = (row: OccupantRow): string | null => {
    const number = normalizePersonnelNumber(row.personnelNumber)
    const identified = hasOccupantIdentity({ name: row.name.trim(), personnelNumber: row.personnelNumber })
    if (!identified) return null
    if (parseShareInput(row.share, unit) === undefined) return text.shared.row.shareInvalid(unitLabel)
    if (number === '') return null
    if (filled.some((other) => other.key !== row.key && normalizePersonnelNumber(other.personnelNumber) === number)) {
      return text.fields.personnelNumber.duplicate
    }
    const elsewhere = findPersonnelNumberOwner(row.personnelNumber.trim())
    return elsewhere === null ? null : text.fields.personnelNumber.taken(elsewhere)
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
      ? text.shared.row.shareInvalid(text.shared.unit.percentRange)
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
                {text.shared.legend}
              </legend>
              <p className={HINT}>{text.shared.hint}</p>

              <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
                <div>
                  <label htmlFor={`${id}-capacity`} className={LABEL}>
                    {text.shared.capacity(text.shared.unit.short[unit])}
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
                  <legend className="sr-only">{text.shared.unit.legend}</legend>
                  <span className="font-semibold">{text.shared.unit.prefix}</span>
                  {(['percent', 'fte'] as const).map((option) => (
                    <label key={option} className="flex cursor-pointer items-center gap-1">
                      <input
                        type="radio"
                        name={`${id}-unit`}
                        checked={unit === option}
                        onChange={() => changeUnit(option)}
                      />
                      {text.shared.unit.option[option]}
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
                <span>{text.shared.columns.name}</span>
                <span>{text.shared.columns.personnelNumber}</span>
                <span>{text.shared.columns.share(text.shared.unit.short[unit])}</span>
                <span>{text.shared.columns.employment}</span>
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
                        placeholder={text.shared.columns.name}
                        aria-label={text.shared.row.name(position)}
                      />
                      <input
                        className={INPUT}
                        value={row.personnelNumber}
                        onChange={(event) => updateRow(row.key, { personnelNumber: event.target.value })}
                        placeholder={text.shared.columns.personnelNumber}
                        autoComplete="off"
                        spellCheck={false}
                        maxLength={32}
                        aria-label={text.shared.row.personnelNumber(position)}
                        aria-invalid={error !== null}
                      />
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        className={`${INPUT} tabular-nums`}
                        value={row.share}
                        onChange={(event) => updateRow(row.key, { share: event.target.value })}
                        aria-label={text.shared.row.share(position, text.shared.unit.name[unit])}
                        aria-invalid={error !== null}
                      />
                      <select
                        className={INPUT}
                        value={row.isInternal ? 'INT' : 'EXT'}
                        onChange={(event) => updateRow(row.key, { isInternal: event.target.value === 'INT' })}
                        aria-label={text.shared.row.employment(position)}
                      >
                        <option value="INT">{text.fields.employment.internal}</option>
                        <option value="EXT">{text.fields.employment.external}</option>
                      </select>
                      <button
                        type="button"
                        className="grid size-8 cursor-pointer place-items-center rounded text-slate-500 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                        onClick={() => setRows((current) => current.filter((candidate) => candidate.key !== row.key))}
                        aria-label={text.shared.row.remove(position)}
                        title={text.shared.row.removeTitle}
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
                  {text.shared.add}
                </button>
                {filled.length <= 1 && (
                  <button
                    type="button"
                    className={BUTTON_SMALL}
                    onClick={stopSharing}
                    disabled={!canReturnToSingle}
                    title={canReturnToSingle ? text.shared.back.title : text.shared.back.blocked}
                  >
                    <User size={13} aria-hidden />
                    {text.shared.back.label}
                  </button>
                )}
                <p
                  role="status"
                  className={[
                    'text-xs',
                    overbooked ? 'font-semibold text-red-700' : freeFte > 0 && filled.length > 0 ? 'text-amber-900' : 'text-slate-600',
                  ].join(' ')}
                >
                  {text.shared.status.occupied(
                    text.shared.status.persons(filled.length),
                    percentText(occupiedFte, locale),
                    formatFteFor(occupiedFte, locale),
                    percentText(capacityFte, locale),
                  )}
                  {overbooked
                    ? text.shared.status.overbooked
                    : freeFte > 0 && filled.length > 0
                      ? text.shared.status.partVacancy(percentText(freeFte, locale))
                      : ''}
                </p>
              </div>
            </fieldset>
          ) : (
            <>
              <div>
                <label htmlFor={`${id}-name`} className={LABEL}>
                  {text.fields.name.label}
                </label>
                <input
                  id={`${id}-name`}
                  className={INPUT}
                  value={form.name}
                  onChange={(event) => set('name', event.target.value)}
                  placeholder={text.fields.name.placeholder}
                />
              </div>

              <div>
                <label htmlFor={`${id}-personnel`} className={LABEL}>
                  {text.fields.personnelNumber.label}
                </label>
                <input
                  id={`${id}-personnel`}
                  className={INPUT}
                  value={form.personnelNumber ?? ''}
                  onChange={(event) => set('personnelNumber', event.target.value)}
                  placeholder={text.fields.personnelNumber.placeholder}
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
                  {personnelNumberError ?? text.fields.personnelNumber.hint}
                </p>
              </div>
            </>
          )}

          <div>
            <label htmlFor={`${id}-title`} className={LABEL}>
              {text.fields.title.label}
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
              {text.fields.manager.label}
            </label>
            <select
              id={`${id}-manager`}
              className={INPUT}
              value={managerId ?? ''}
              onChange={(event) => setManagerId(event.target.value === '' ? null : event.target.value)}
            >
              <option value="">{text.fields.manager.none}</option>
              {managerOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${id}-department`} className={LABEL}>
              {text.fields.department.label}
            </label>
            <input
              id={`${id}-department`}
              className={INPUT}
              value={form.department}
              onChange={(event) => set('department', event.target.value)}
              placeholder={
                inheritedDepartment ? text.fields.department.inherited(inheritedDepartment) : text.fields.department.none
              }
            />
            <p className={HINT}>{text.fields.department.hint}</p>
          </div>

          <div>
            <label htmlFor={`${id}-location`} className={LABEL}>
              {text.fields.location.label}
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
            <p className={HINT}>{text.fields.location.hint(BR_LOCATIONS.join(', '))}</p>
          </div>

          <div className={shared ? undefined : 'grid grid-cols-2 gap-4'}>
            <div>
              <label htmlFor={`${id}-grade`} className={LABEL}>
                {text.fields.grade.label}
              </label>
              <select
                id={`${id}-grade`}
                className={INPUT}
                value={form.grade ?? ''}
                onChange={(event) => set('grade', event.target.value === '' ? null : Number(event.target.value))}
              >
                <option value="">{text.fields.grade.none}</option>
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
                  {text.fields.employment.label}
                </label>
                <select
                  id={`${id}-status`}
                  className={INPUT}
                  value={form.isInternal ? 'INT' : 'EXT'}
                  onChange={(event) => set('isInternal', event.target.value === 'INT')}
                >
                  <option value="INT">{text.fields.employment.internal}</option>
                  <option value="EXT">{text.fields.employment.external}</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <label htmlFor={`${id}-role`} className={LABEL}>
              {roleTexts.label}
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
              <option value="">{roleTexts.automatic}</option>
              {STRUCTURE_ROLES.map((role) => (
                <option key={role} value={role}>
                  {roleOptionLabel(role, t.structureRoles[role], roleTexts.withLevel)}
                </option>
              ))}
            </select>
            <p id={`${id}-role-hint`} className={HINT}>
              {roleHint}
            </p>
          </div>

          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={form.isExecutive === true}
              onChange={(event) => set('isExecutive', event.target.checked ? true : undefined)}
            />
            <span>
              <span className="font-semibold">{text.fields.executive.label}</span>
              <span className={`block ${HINT}`}>{text.fields.executive.hint}</span>
            </span>
          </label>

          {!shared && (
            <>
              <div>
                <label htmlFor={`${id}-fte`} className={LABEL}>
                  {text.fields.fte.label}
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
                  {fteError ?? text.fields.fte.hint}
                </p>
              </div>

              <div className="sm:col-span-2">
                <button type="button" className={BUTTON_SMALL} onClick={startSharing} title={text.shared.start.title}>
                  <Users size={13} aria-hidden />
                  {text.shared.start.label}
                </button>
              </div>
            </>
          )}

          {allowSuggestions && (
            <fieldset className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/60 px-3 py-2.5 sm:col-span-2">
              <legend className="flex items-center gap-1.5 px-1 text-xs font-semibold text-indigo-900">
                <Lightbulb size={13} aria-hidden />
                {text.suggestions.legend}
              </legend>
              <p className={HINT}>{text.suggestions.hint}</p>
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
                          placeholder={text.shared.columns.name}
                          aria-label={text.suggestions.name(position)}
                        />
                        <input
                          className={INPUT}
                          value={row.personnelNumber}
                          onChange={(event) => updateSuggestion(row.key, { personnelNumber: event.target.value })}
                          placeholder={text.shared.columns.personnelNumber}
                          autoComplete="off"
                          spellCheck={false}
                          maxLength={32}
                          aria-label={text.suggestions.personnelNumber(position)}
                        />
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          className={`${INPUT} tabular-nums`}
                          value={row.share}
                          onChange={(event) => updateSuggestion(row.key, { share: event.target.value })}
                          aria-label={text.suggestions.share(position)}
                          aria-invalid={error !== null}
                        />
                        <select
                          className={INPUT}
                          value={row.isInternal ? 'INT' : 'EXT'}
                          onChange={(event) => updateSuggestion(row.key, { isInternal: event.target.value === 'INT' })}
                          aria-label={text.suggestions.employment(position)}
                        >
                          <option value="INT">{text.fields.employment.internal}</option>
                          <option value="EXT">{text.fields.employment.external}</option>
                        </select>
                        <button
                          type="button"
                          className="grid size-8 cursor-pointer place-items-center rounded text-slate-500 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                          onClick={() => setSuggestionRows((current) => current.filter((candidate) => candidate.key !== row.key))}
                          aria-label={text.suggestions.remove(position)}
                          title={text.suggestions.removeTitle}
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
                {text.suggestions.add}
              </button>
            </fieldset>
          )}
        </div>

        <div className="flex shrink-0 justify-end gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button type="button" className={BUTTON_SECONDARY} onClick={onClose}>
            {t.common.cancel}
          </button>
          <button
            type="submit"
            className={BUTTON_PRIMARY}
            disabled={(shared ? sharedInvalid : personnelNumberError !== null || fteError !== null) || suggestionsInvalid}
          >
            {t.common.apply}
          </button>
        </div>
      </form>
    </dialog>
  )
}
