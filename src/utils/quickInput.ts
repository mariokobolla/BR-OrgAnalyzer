import type { OrgTree, PositionOccupant } from '../types.ts'
import { isKnownLocation, isSamePerson, isVacancyMarker, normalizeLocation, normalizePersonnelNumber } from './betrvg.ts'
import { FTE_MAX, FTE_MIN, formatFte, parseFteText, sumFte } from './fte.ts'
import { getNodeOccupants, hasOccupantIdentity } from './occupancy.ts'
import { parseStructureRole } from './structureRole.ts'
import { buildTree, type NodeRecord } from './treeEdit.ts'

export interface QuickInputIssue {
  /** 1-basierte Zeilennummer; 0 = betrifft die gesamte Eingabe */
  line: number
  message: string
}

export interface QuickInputResult {
  /** Leer, wenn `issues` Einträge enthält */
  tree: OrgTree
  /** Fehler: Die Eingabe wird nicht geladen */
  issues: QuickInputIssue[]
  /** Hinweise, die das Laden nicht verhindern (z. B. unbekannter Standort) */
  warnings: QuickInputIssue[]
}

type Column =
  | 'id'
  | 'name'
  | 'title'
  | 'location'
  | 'grade'
  | 'department'
  | 'type'
  | 'manager'
  | 'personnelNumber'
  | 'structureRole'
  | 'fte'
  | 'positionCapacity'

/** Spaltenreihenfolge, wenn die Eingabe keine Kopfzeile hat. */
const DEFAULT_COLUMNS: Column[] = [
  'id',
  'name',
  'title',
  'location',
  'grade',
  'department',
  'type',
  'manager',
  'personnelNumber',
  'structureRole',
  'fte',
]

export const QUICK_INPUT_FORMAT =
  'ID; Name; Titel; Standort; Grade; Abteilung; INT/EXT; Manager-ID; Personalnummer; Strukturrolle; FTE'

/** Spaltenüberschriften einer Kopfzeile, verglichen ohne Groß-/Kleinschreibung und Sonderzeichen. */
const HEADER_ALIASES: Record<Column, string[]> = {
  id: ['id', 'stellenid'],
  name: ['name', 'person', 'stelleninhaber', 'stelleninhaberin', 'mitarbeiter', 'mitarbeiterin'],
  title: ['titel', 'title', 'funktion', 'stelle', 'position', 'stellenbezeichnung'],
  location: ['standort', 'location', 'ort'],
  grade: ['grade', 'stufe', 'tarifgruppe', 'entgeltgruppe', 'gehaltsgruppe', 'eg', 'paygrade', 'jobgrade', 'eingruppierung'],
  department: ['abteilung', 'department', 'einheit', 'bereich', 'oe', 'orgeinheit', 'organisationseinheit'],
  type: ['intext', 'internextern', 'intern', 'typ', 'type', 'status'],
  manager: [
    'manager',
    'managerid',
    'vorgesetzter',
    'vorgesetzte',
    'vorgesetzterid',
    'vorgesetztenid',
    'vorgesetztenpersonalnummer',
    'disziplinarischervorgesetzter',
    'disziplinarischevorgesetzte',
    'disziplinarischeführungskraft',
    'disziplinarischefuehrungskraft',
    'führungskraft',
    'fuehrungskraft',
    'reportsto',
    'reportstoid',
    'linemanager',
    'supervisor',
  ],
  personnelNumber: [
    'personalnummer',
    'personalnr',
    'persnr',
    'pnr',
    'mitarbeiternummer',
    'mitarbeiternr',
    'mitarbeiterid',
    'employeeid',
    'employeenumber',
    'employeeno',
    'user',
    'userid',
    'benutzerkennung',
  ],
  structureRole: ['strukturrolle', 'ohbstrukturrolle', 'strukturebene', 'structurerole'],
  // Arbeitszeitanteil der Person: Dezimalwert („0,6“) oder Prozent („60 %“)
  fte: [
    'fte',
    'kapazität',
    'kapazitaet',
    'stellenanteil',
    'capacity',
    'beschäftigungsgrad',
    'beschaeftigungsgrad',
    'teilzeit',
    'teilzeitquote',
    'arbeitszeitanteil',
    'prozent',
  ],
  // Kapazität der Planstelle (höchstens 1,0), nur nötig, wenn sie vom Standard abweicht; siehe utils/occupancy.ts
  positionCapacity: [
    'stellenkapazität',
    'stellenkapazitaet',
    'planstellenkapazität',
    'planstellenkapazitaet',
    'stellenvolumen',
    'positioncapacity',
  ],
}

/** Tabulatoren (Excel-Kopie per Strg+C) haben Vorrang vor Semikolon und Komma, weil Zellen diese enthalten können. */
function detectDelimiter(lines: string[]): string {
  if (lines.some((line) => line.trim().includes('\t'))) return '\t'
  if (lines.some((line) => line.includes(';'))) return ';'
  if (lines.some((line) => line.includes(','))) return ','
  return ';'
}

function splitCells(line: string, delimiter: string): string[] {
  const cells: string[] = []
  let current = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (quoted) {
      if (char !== '"') current += char
      else if (line[i + 1] === '"') {
        current += '"'
        i++
      } else quoted = false
    } else if (char === '"' && current.trim() === '') {
      quoted = true
      current = ''
    } else if (char === delimiter) {
      cells.push(current.trim())
      current = ''
    } else current += char
  }
  cells.push(current.trim())
  return cells
}

function headerColumn(cell: string): Column | undefined {
  const normalized = cell.toLowerCase().replace(/[^a-z0-9äöüß]/g, '')
  return (Object.keys(HEADER_ALIASES) as Column[]).find((column) => HEADER_ALIASES[column].includes(normalized))
}

/** Akademische Titel, die beim Vergleich von Namen unberücksichtigt bleiben. */
const NAME_TITLES = new Set(['dr', 'prof', 'dipl', 'ing', 'mag'])

/**
 * Schlüssel zum Vergleich von Namen: ohne Titel, Groß-/Kleinschreibung und Umlaut-Schreibweise und unabhängig von
 * der Reihenfolge der Namensbestandteile. „Muster, Bernd“ und „Dr. Bernd Muster“ ergeben denselben Schlüssel.
 */
function nameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/\./g, ' ')
    .split(/[\s,]+/)
    .map((token) => token.replace(/^-+|-+$/g, ''))
    .filter((token) => token !== '' && !NAME_TITLES.has(token))
    .sort()
    .join(' ')
}

/**
 * Ordnet die IDs der Datensätze einem Schlüssel zu; Datensätze ohne Schlüssel bleiben außen vor. Bei einer Stelle mit
 * mehreren Besetzungen zählt jede Person.
 */
function idsByKey(records: readonly NodeRecord[], keys: (occupant: PositionOccupant) => string): Map<string, string[]> {
  const result = new Map<string, string[]>()
  for (const record of records) {
    for (const occupant of getNodeOccupants(record)) {
      const value = keys(occupant)
      if (value === '') continue
      const ids = result.get(value) ?? []
      if (!ids.includes(record.id)) result.set(value, [...ids, record.id])
    }
  }
  return result
}

/** @returns undefined bei ungültiger Angabe */
function parseGrade(raw: string): number | null | undefined {
  if (raw === '' || /^(at|ohne|-|–)$/i.test(raw)) return null
  const match = /^(?:grade|tg|eg|g)?\s*(\d{1,3})$/i.exec(raw)
  return match ? Number(match[1]) : undefined
}

/** @returns undefined bei ungültiger Angabe */
function parseInternal(raw: string, location: string): boolean | undefined {
  if (raw === '') return location !== 'EXT'
  if (/^(int|intern|internal|ja|yes|true|1)$/i.test(raw)) return true
  if (/^(ext|extern|external|nein|no|false|0)$/i.test(raw)) return false
  return undefined
}

/** „Zeile 5“ bzw. „den Zeilen 5, 7“ (höchstens fünf, dann „u. a.“) für Hinweise, die mehrere Zeilen betreffen. */
function describeLines(lines: readonly number[]): string {
  return lines.length === 1
    ? `Zeile ${lines[0]}`
    : `den Zeilen ${lines.slice(0, 5).join(', ')}${lines.length > 5 ? ' u. a.' : ''}`
}

/** Führungskraft nach der Einrückung, ohne die Zeile in den Stapel aufzunehmen: die nächste weniger eingerückte darüber. */
function peekIndentManager(stack: readonly { indent: number; id: string }[], indent: number): string {
  for (let index = stack.length - 1; index >= 0; index--) if (stack[index].indent < indent) return stack[index].id
  return ''
}

/**
 * Liest die Schnelleingabe bzw. eine CSV-Datei oder Excel-Kopie: eine Stelle je Zeile, Spalten getrennt durch
 * Tabulator (hat Vorrang, weil Zellen Semikolon und Komma enthalten können), Semikolon oder Komma. Ohne
 * Kopfzeile gilt die Reihenfolge aus QUICK_INPUT_FORMAT; mit Kopfzeile ist die Reihenfolge frei. Als Kopfzeile
 * gilt die erste Zeile, wenn sie eine Spalte „ID“ oder „Personalnummer“ enthält oder mindestens zwei bekannte
 * Spalten samt „Name“.
 *
 * Zeilen ohne ID erhalten fortlaufende IDs (P001, P002 …), die vorhandene IDs auslassen.
 *
 * Die optionale Spalte Strukturrolle (Bereichsleitung, Abteilungsleitung, Gruppenleitung, Teamleitung, Fachstruktur,
 * Vorstand) legt die Rolle nach der Kompetenzordnung fest; ohne Angabe wird sie aus dem Titel abgeleitet. Eine
 * unbekannte Angabe führt zu einem Hinweis und gilt als nicht gesetzt.
 *
 * Die optionale Spalte FTE (auch Kapazität, Stellenanteil, Beschäftigungsgrad, Teilzeit, Teilzeitquote,
 * Arbeitszeitanteil, Prozent) nennt den Arbeitszeitanteil der Person von 0,1 bis 1,0 – „0,5“, „0.5“, „50 %“ oder „60,0 %“;
 * ohne Angabe gilt 1,0. Eine ungültige Angabe führt zu einem Hinweis und gilt als 1,0. Die optionale Spalte
 * Stellenkapazität (nur mit Kopfzeile) nennt die Kapazität der Planstelle, wenn sie vom Standard abweicht (siehe
 * utils/occupancy.ts).
 *
 * Mehrere Zeilen mit derselben Stellen-ID, gleichen Stellenangaben (Titel, Grade, Standort, Abteilung, Strukturrolle,
 * Führungskraft) und verschiedenen Personen sind Besetzungen derselben Stelle (n:1, z. B. Job-Sharing 60 % + 40 % in einem
 * HR-Export); sie werden zu einer Stelle mit mehreren Besetzungen zusammengefasst. Bei abweichenden Stellenangaben oder
 * derselben Person bleibt es beim Fehler „ID doppelt vergeben“.
 *
 * Die Führungskraft ergibt sich aus der Spalte Manager-ID oder – wenn diese leer ist – aus der Einrückung: Eine
 * eingerückte Zeile ist der nächsten weniger eingerückten Zeile darüber unterstellt. In der Spalte steht eine
 * Stellen-ID, eine Personalnummer oder der Name der Führungskraft („Nachname, Vorname“ oder „Vorname Nachname“,
 * Titel unerheblich); in dieser Reihenfolge wird sie aufgelöst.
 */
export function parseQuickInput(text: string): QuickInputResult {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  const content = lines
    .map((raw, index) => ({ raw, line: index + 1 }))
    .filter(({ raw }) => raw.trim() !== '' && !raw.trim().startsWith('#'))
  if (content.length === 0) {
    return { tree: [], issues: [{ line: 0, message: 'Keine Daten eingegeben.' }], warnings: [] }
  }

  const delimiter = detectDelimiter(content.map(({ raw }) => raw))
  // Bei Tabulator-Trennung sind führende Tabulatoren leere Zellen und keine Einrückung.
  const leadingWhitespace = delimiter === '\t' ? /^ */ : /^[ \t]*/

  let columns: (Column | undefined)[] = DEFAULT_COLUMNS
  // Bei Tabulator-Trennung gehören führende und nachgestellte Tabulatoren zu leeren Spalten der Kopfzeile.
  const headerLine = delimiter === '\t' ? content[0].raw.replace(/^ +| +$/g, '') : content[0].raw.trim()
  const headerCells = splitCells(headerLine, delimiter).map(headerColumn)
  const recognized = headerCells.filter((column) => column !== undefined).length
  const hasHeader =
    headerCells.includes('id') ||
    headerCells.includes('personnelNumber') ||
    (headerCells.includes('name') && recognized >= 2)
  if (hasHeader) columns = headerCells

  const issues: QuickInputIssue[] = []
  const warnings: QuickInputIssue[] = []

  const rows = (hasHeader ? content.slice(1) : content).map(({ raw, line }) => {
    const indentText = leadingWhitespace.exec(raw)![0]
    const indent = [...indentText].reduce((width, char) => width + (char === '\t' ? 4 : 1), 0)
    const cells = splitCells(raw.slice(indentText.length), delimiter)
    const cell = (column: Column) => {
      const index = columns.indexOf(column)
      return index >= 0 ? (cells[index] ?? '') : ''
    }
    return { line, indent, cell }
  })

  // Fortlaufende IDs für Zeilen ohne ID; vorhandene IDs bleiben unberührt, auch wenn sie später in der Eingabe stehen.
  const explicitIds = new Set(rows.map((row) => row.cell('id')).filter((id) => id !== ''))
  let autoNumber = 0
  const nextAutoId = () => {
    let id: string
    do id = `P${String(++autoNumber).padStart(3, '0')}`
    while (explicitIds.has(id))
    return id
  }

  const records: NodeRecord[] = []
  const recordLines: number[] = []
  /** Unbekannte Standorte mit den Zeilen, in denen sie vorkommen; eine Warnung je Standort statt je Zeile. */
  const unknownLocations = new Map<string, { label: string; lines: number[] }>()
  /** Unbekannte Angaben in der Spalte Strukturrolle, ebenfalls eine Warnung je Angabe. */
  const unknownRoles = new Map<string, { label: string; lines: number[] }>()
  /** Ungültige Angaben in der Spalte FTE, ebenfalls eine Warnung je Angabe. */
  const invalidFte = new Map<string, { label: string; lines: number[] }>()
  /** Ungültige Angaben in der Spalte Stellenkapazität */
  const invalidCapacity = new Map<string, { label: string; lines: number[] }>()
  /** Position der Datensätze je Stellen-ID; Zeilen mit derselben ID können sich eine Stelle teilen (n:1) */
  const recordIndexById = new Map<string, number>()
  /** Stellen, die aus mehreren Zeilen zusammengeführt wurden, mit allen Zeilen (die erste zuerst) */
  const sharedLines = new Map<string, number[]>()
  /** Inhalt der Spalte Manager-ID je Datensatz; wird erst aufgelöst, wenn alle Stellen bekannt sind. */
  const managerReferences: string[] = []
  const indentManagers: string[] = []
  const indentStack: { indent: number; id: string }[] = []

  for (const { line, indent, cell } of rows) {
    const id = cell('id') || nextAutoId()
    const rawLocation = cell('location')
    const location = normalizeLocation(rawLocation)
    const grade = parseGrade(cell('grade'))
    const isInternal = parseInternal(cell('type'), location)
    if (location === '') issues.push({ line, message: 'Standort fehlt.' })
    else if (!isKnownLocation(location)) {
      const entry = unknownLocations.get(location) ?? { label: rawLocation, lines: [] }
      entry.lines.push(line)
      unknownLocations.set(location, entry)
    }
    if (grade === undefined) issues.push({ line, message: `Grade „${cell('grade')}“ ist keine Zahl.` })
    if (isInternal === undefined) issues.push({ line, message: `„${cell('type')}“ ist weder INT noch EXT.` })

    const rawRole = cell('structureRole')
    const structureRole = parseStructureRole(rawRole)
    if (structureRole === undefined) {
      const entry = unknownRoles.get(rawRole.toLowerCase()) ?? { label: rawRole, lines: [] }
      entry.lines.push(line)
      unknownRoles.set(rawRole.toLowerCase(), entry)
    }

    const rawFte = cell('fte')
    const fte = parseFteText(rawFte)
    if (fte === undefined) {
      const entry = invalidFte.get(rawFte.toLowerCase()) ?? { label: rawFte, lines: [] }
      entry.lines.push(line)
      invalidFte.set(rawFte.toLowerCase(), entry)
    }

    const rawCapacity = cell('positionCapacity')
    const capacity = parseFteText(rawCapacity)
    if (capacity === undefined) {
      const entry = invalidCapacity.get(rawCapacity.toLowerCase()) ?? { label: rawCapacity, lines: [] }
      entry.lines.push(line)
      invalidCapacity.set(rawCapacity.toLowerCase(), entry)
    }

    // Platzhalter wie „-“ in der Spalte Personalnummer (Excel-Export vakanter Stellen) bedeuten: keine Angabe.
    const personnelNumber = isVacancyMarker(cell('personnelNumber')) ? '' : cell('personnelNumber')
    // Vakanz-Kennzeichnungen („vakant“, „N.N.“) erkennt buildTree und verwirft dann auch die Personalnummer.
    const occupant: PositionOccupant = {
      name: cell('name'),
      ...(personnelNumber === '' ? {} : { personnelNumber }),
      // Vollzeit (1,0) speichert buildTree nicht; eine ungültige Angabe (undefined) gilt als nicht gesetzt.
      fte: typeof fte === 'number' ? fte : FTE_MAX,
      isInternal: isInternal ?? true,
    }

    // Dieselbe Stellen-ID in mehreren Zeilen mit gleichen Stellenangaben, aber verschiedenen Personen (Job-Sharing in
    // einem HR-Export): eine Stelle mit mehreren Besetzungen statt eines Duplikatfehlers. Weichen die Stellenangaben ab
    // oder ist es dieselbe Person, bleibt es beim Duplikatfehler.
    const firstIndex = recordIndexById.get(id)
    if (firstIndex !== undefined) {
      const first = records[firstIndex]
      const sameManager =
        cell('manager') === managerReferences[firstIndex] &&
        (cell('manager') !== '' || peekIndentManager(indentStack, indent) === indentManagers[firstIndex])
      const samePosition =
        cell('title').trim().toLowerCase() === first.title.trim().toLowerCase() &&
        (grade ?? null) === first.grade &&
        location === first.location &&
        cell('department').trim() === first.department.trim() &&
        (structureRole || undefined) === first.structureRole &&
        (typeof capacity === 'number' ? capacity : undefined) === first.positionCapacity &&
        sameManager
      const known = getNodeOccupants(first)
      if (
        samePosition &&
        known.length > 0 &&
        hasOccupantIdentity(occupant) &&
        !known.some((other) => isSamePerson(other, occupant))
      ) {
        if (!first.occupants) {
          first.occupants = known
          delete first.fte
          delete first.personnelNumber
        }
        first.occupants.push(occupant)
        sharedLines.set(id, [...(sharedLines.get(id) ?? [recordLines[firstIndex]]), line])
        continue
      }
    }

    while (indentStack.length > 0 && indentStack[indentStack.length - 1].indent >= indent) indentStack.pop()
    indentManagers.push(indentStack.length > 0 ? indentStack[indentStack.length - 1].id : '')
    indentStack.push({ indent, id })

    managerReferences.push(cell('manager'))
    if (firstIndex === undefined) recordIndexById.set(id, records.length)
    records.push({
      id,
      name: occupant.name,
      ...(occupant.personnelNumber ? { personnelNumber: occupant.personnelNumber } : {}),
      title: cell('title'),
      ...(structureRole ? { structureRole } : {}),
      ...(typeof fte === 'number' ? { fte } : {}),
      ...(typeof capacity === 'number' ? { positionCapacity: capacity } : {}),
      grade: grade ?? null,
      location,
      department: cell('department'),
      isInternal: occupant.isInternal,
      managerId: null,
    })
    recordLines.push(line)
  }

  for (const { label, lines } of unknownLocations.values()) {
    warnings.push({
      line: lines[0],
      message: `Standort „${label}“ in ${describeLines(lines)} ist unbekannt und begründet keine BR-Zuständigkeit.`,
    })
  }
  for (const { label, lines } of unknownRoles.values()) {
    warnings.push({
      line: lines[0],
      message: `Strukturrolle „${label}“ in ${describeLines(lines)} ist unbekannt und wird aus der Stellenbezeichnung abgeleitet.`,
    })
  }
  for (const { label, lines } of invalidFte.values()) {
    warnings.push({
      line: lines[0],
      message:
        `FTE „${label}“ in ${describeLines(lines)} ist ungültig (zulässig: ${formatFte(FTE_MIN)} bis ${formatFte(FTE_MAX)}, ` +
        'z. B. „0,5“ oder „50 %“) und wird als 1,0 gewertet.',
    })
  }
  for (const { label, lines } of invalidCapacity.values()) {
    warnings.push({
      line: lines[0],
      message:
        `Stellenkapazität „${label}“ in ${describeLines(lines)} ist ungültig (zulässig: ${formatFte(FTE_MIN)} bis ` +
        `${formatFte(FTE_MAX)}) und wird ignoriert.`,
    })
  }
  if (sharedLines.size > 0) {
    const listed = [...sharedLines].slice(0, 5).map(([id, lines]) => `${id} (Zeilen ${lines.join(', ')})`)
    warnings.push({
      line: [...sharedLines.values()][0][0],
      message:
        'Zeilen mit derselben Stellen-ID und gleichen Stellenangaben, aber verschiedenen Personen wurden zu einer Stelle ' +
        `mit mehreren Besetzungen (n:1) zusammengefasst: ${listed.join(', ')}${sharedLines.size > 5 ? ' u. a.' : ''}.`,
    })
    // Fehlt der Arbeitszeitanteil, ergeben mehrere Vollzeit-Besetzungen mehr als die Kapazität der Stelle.
    for (const [id, lines] of sharedLines) {
      const shared = records[recordIndexById.get(id)!]
      const occupied = sumFte(shared.occupants!.map((entry) => entry.fte))
      const capacity = shared.positionCapacity ?? FTE_MAX
      if (occupied > capacity) {
        warnings.push({
          line: lines[0],
          message:
            `Stelle „${id}“ (Zeilen ${lines.join(', ')}): Die Besetzungen ergeben zusammen ${formatFte(occupied)} FTE ` +
            `und überschreiten die Kapazität von ${formatFte(capacity)} FTE. Bitte die Spalte FTE bzw. den ` +
            'Arbeitszeitanteil prüfen.',
        })
      }
    }
  }

  if (records.length === 0) {
    return { tree: [], issues: [{ line: 0, message: 'Die Eingabe enthält nur eine Kopfzeile.' }], warnings }
  }

  // Eine Angabe in der Spalte Manager-ID gilt zuerst als Stellen-ID, dann als Personalnummer, zuletzt als Name.
  const ids = new Set(records.map((record) => record.id))
  const byPersonnelNumber = idsByKey(records, (record) =>
    isVacancyMarker(record.name) ? '' : normalizePersonnelNumber(record.personnelNumber),
  )
  const byName = idsByKey(records, (record) => (isVacancyMarker(record.name) ? '' : nameKey(record.name)))
  records.forEach((record, index) => {
    const reference = managerReferences[index]
    if (reference === '') {
      record.managerId = indentManagers[index] || null
    } else if (ids.has(reference)) {
      record.managerId = reference
    } else {
      const matches = byPersonnelNumber.get(normalizePersonnelNumber(reference)) ?? byName.get(nameKey(reference)) ?? []
      if (matches.length > 1) {
        issues.push({
          line: recordLines[index],
          message: `Führungskraft „${reference}“ ist nicht eindeutig (${matches.join(', ')}). Bitte Stellen-ID oder Personalnummer angeben.`,
        })
      }
      // Ohne Treffer meldet buildTree, dass die Führungskraft nicht vorhanden ist.
      record.managerId = matches.length === 1 ? matches[0] : matches.length === 0 ? reference : null
    }
  })

  // Doppelte IDs und Personalnummern sowie fehlerhafte Unterstellungen werden zusammen mit den Zellfehlern gemeldet.
  const built = buildTree(records)
  for (const issue of built.issues) issues.push({ line: recordLines[issue.index], message: issue.message })
  issues.sort((a, b) => a.line - b.line)
  return { tree: issues.length > 0 ? [] : built.tree, issues, warnings }
}

/** Fasst Import-Warnungen für eine Meldung zusammen: die ersten drei im Wortlaut, der Rest als Anzahl. */
export function summarizeWarnings(warnings: readonly QuickInputIssue[]): string {
  const shown = warnings.slice(0, 3).map(({ message }) => message)
  const rest = warnings.length - shown.length
  return [...shown, ...(rest > 0 ? [`… und ${rest} weitere Hinweise.`] : [])].join(' ')
}

/** Dekodiert eine hochgeladene Textdatei: UTF-8, ersatzweise Windows-1252 (Excel-CSV-Export). */
export function decodeTextFile(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1252').decode(buffer)
  }
}
