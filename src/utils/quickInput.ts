import type { OrgTree } from '../types.ts'
import { isVacancyMarker, normalizeLocation, normalizePersonnelNumber } from './betrvg.ts'
import { buildTree, type NodeRecord } from './treeEdit.ts'

export interface QuickInputIssue {
  /** 1-basierte Zeilennummer; 0 = betrifft die gesamte Eingabe */
  line: number
  message: string
}

export interface QuickInputResult {
  /** Leer, wenn `issues` Einträge enthält */
  tree: OrgTree
  issues: QuickInputIssue[]
}

type Column = 'id' | 'name' | 'title' | 'location' | 'grade' | 'department' | 'type' | 'manager' | 'personnelNumber'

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
]

export const QUICK_INPUT_FORMAT = 'ID; Name; Titel; Standort; Grade; Abteilung; INT/EXT; Manager-ID; Personalnummer'

/** Spaltenüberschriften einer Kopfzeile, verglichen ohne Groß-/Kleinschreibung und Sonderzeichen. */
const HEADER_ALIASES: Record<Column, string[]> = {
  id: ['id', 'stellenid'],
  name: ['name', 'person', 'stelleninhaber', 'stelleninhaberin', 'mitarbeiter', 'mitarbeiterin'],
  title: ['titel', 'title', 'funktion', 'stelle', 'position', 'stellenbezeichnung'],
  location: ['standort', 'location', 'ort'],
  grade: ['grade', 'stufe', 'tarifgruppe', 'eingruppierung'],
  department: ['abteilung', 'department', 'einheit', 'bereich', 'oe', 'orgeinheit', 'organisationseinheit'],
  type: ['intext', 'internextern', 'intern', 'typ', 'type', 'status'],
  manager: ['manager', 'managerid', 'vorgesetzter', 'vorgesetzte', 'vorgesetzterid', 'führungskraft', 'fuehrungskraft'],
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
}

function detectDelimiter(lines: string[]): string {
  if (lines.some((line) => line.includes(';'))) return ';'
  if (lines.some((line) => line.trim().includes('\t'))) return '\t'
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

/** @returns undefined bei ungültiger Angabe */
function parseGrade(raw: string): number | null | undefined {
  if (raw === '' || /^(at|ohne|-|–)$/i.test(raw)) return null
  const match = /^(?:grade|tg|g)?\s*(\d{1,3})$/i.exec(raw)
  return match ? Number(match[1]) : undefined
}

/** @returns undefined bei ungültiger Angabe */
function parseInternal(raw: string, location: string): boolean | undefined {
  if (raw === '') return location !== 'EXT'
  if (/^(int|intern|internal|ja|yes|true|1)$/i.test(raw)) return true
  if (/^(ext|extern|external|nein|no|false|0)$/i.test(raw)) return false
  return undefined
}

/**
 * Liest die Schnelleingabe bzw. eine CSV-Datei: eine Stelle je Zeile, Spalten getrennt durch
 * Semikolon, Tabulator oder Komma. Ohne Kopfzeile gilt die Reihenfolge aus QUICK_INPUT_FORMAT;
 * mit Kopfzeile (enthält eine Spalte „ID“ oder „Personalnummer“) ist die Reihenfolge frei. Fehlt in der
 * Kopfzeile die Spalte „ID“, werden die Stellen-IDs P001, P002 … fortlaufend vergeben.
 *
 * Die Führungskraft ergibt sich aus der Spalte Manager-ID – dort steht eine Stellen-ID oder die
 * Personalnummer der Führungskraft – oder, wenn diese leer ist, aus der Einrückung: Eine eingerückte Zeile
 * ist der nächsten weniger eingerückten Zeile darüber unterstellt.
 */
export function parseQuickInput(text: string): QuickInputResult {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  const content = lines
    .map((raw, index) => ({ raw, line: index + 1 }))
    .filter(({ raw }) => raw.trim() !== '' && !raw.trim().startsWith('#'))
  if (content.length === 0) return { tree: [], issues: [{ line: 0, message: 'Keine Daten eingegeben.' }] }

  const delimiter = detectDelimiter(content.map(({ raw }) => raw))
  // Bei Tabulator-Trennung sind führende Tabulatoren leere Zellen und keine Einrückung.
  const leadingWhitespace = delimiter === '\t' ? /^ */ : /^[ \t]*/

  let columns: (Column | undefined)[] = DEFAULT_COLUMNS
  const headerCells = splitCells(content[0].raw.trim(), delimiter).map(headerColumn)
  const hasHeader = headerCells.includes('id') || headerCells.includes('personnelNumber')
  if (hasHeader) columns = headerCells
  const generateIds = hasHeader && !headerCells.includes('id')

  const issues: QuickInputIssue[] = []
  const records: NodeRecord[] = []
  const recordLines: number[] = []
  /** Inhalt der Spalte Manager-ID je Datensatz; wird erst aufgelöst, wenn alle Stellen bekannt sind. */
  const managerReferences: string[] = []
  const indentManagers: string[] = []
  const indentStack: { indent: number; id: string }[] = []

  for (const { raw, line } of hasHeader ? content.slice(1) : content) {
    const indentText = leadingWhitespace.exec(raw)![0]
    const indent = [...indentText].reduce((width, char) => width + (char === '\t' ? 4 : 1), 0)
    const cells = splitCells(raw.slice(indentText.length), delimiter)
    const cell = (column: Column) => {
      const index = columns.indexOf(column)
      return index >= 0 ? (cells[index] ?? '') : ''
    }

    const id = generateIds ? `P${String(records.length + 1).padStart(3, '0')}` : cell('id')
    const location = normalizeLocation(cell('location'))
    const grade = parseGrade(cell('grade'))
    const isInternal = parseInternal(cell('type'), location)
    if (location === '') issues.push({ line, message: 'Standort fehlt.' })
    if (grade === undefined) issues.push({ line, message: `Grade „${cell('grade')}“ ist keine Zahl.` })
    if (isInternal === undefined) issues.push({ line, message: `„${cell('type')}“ ist weder INT noch EXT.` })

    while (indentStack.length > 0 && indentStack[indentStack.length - 1].indent >= indent) indentStack.pop()
    indentManagers.push(indentStack.length > 0 ? indentStack[indentStack.length - 1].id : '')
    indentStack.push({ indent, id })

    // Platzhalter wie „-“ in der Spalte Personalnummer (Excel-Export vakanter Stellen) bedeuten: keine Angabe.
    const personnelNumber = isVacancyMarker(cell('personnelNumber')) ? '' : cell('personnelNumber')
    managerReferences.push(cell('manager'))
    records.push({
      id,
      // Vakanz-Kennzeichnungen („vakant“, „N.N.“) erkennt buildTree und verwirft dann auch die Personalnummer.
      name: cell('name'),
      ...(personnelNumber === '' ? {} : { personnelNumber }),
      title: cell('title'),
      grade: grade ?? null,
      location,
      department: cell('department'),
      isInternal: isInternal ?? true,
      managerId: null,
    })
    recordLines.push(line)
  }

  if (records.length === 0) return { tree: [], issues: [{ line: 0, message: 'Die Eingabe enthält nur eine Kopfzeile.' }] }

  // Eine Angabe in der Spalte Manager-ID gilt zuerst als Stellen-ID, sonst als eindeutige Personalnummer.
  const ids = new Set(records.map((record) => record.id))
  const idsByPersonnelNumber = new Map<string, string[]>()
  for (const record of records) {
    const key = isVacancyMarker(record.name) ? '' : normalizePersonnelNumber(record.personnelNumber)
    if (key !== '') idsByPersonnelNumber.set(key, [...(idsByPersonnelNumber.get(key) ?? []), record.id])
  }
  const resolveManager = (reference: string): string => {
    if (ids.has(reference)) return reference
    const owners = idsByPersonnelNumber.get(normalizePersonnelNumber(reference))
    return owners?.length === 1 ? owners[0] : reference
  }
  records.forEach((record, index) => {
    const reference = managerReferences[index]
    record.managerId = reference === '' ? indentManagers[index] || null : resolveManager(reference)
  })

  // Fehlende/doppelte IDs und Personalnummern sowie fehlerhafte Unterstellungen werden zusammen mit den Zellfehlern gemeldet.
  const built = buildTree(records)
  for (const issue of built.issues) issues.push({ line: recordLines[issue.index], message: issue.message })
  issues.sort((a, b) => a.line - b.line)
  return { tree: issues.length > 0 ? [] : built.tree, issues }
}

/** Dekodiert eine hochgeladene Textdatei: UTF-8, ersatzweise Windows-1252 (Excel-CSV-Export). */
export function decodeTextFile(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1252').decode(buffer)
  }
}
