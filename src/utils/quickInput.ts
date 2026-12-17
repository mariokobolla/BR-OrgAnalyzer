import type { OrgTree, PoolPerson, PositionOccupant, TransferConsent } from '../types.ts'
import { TEXTS } from '../i18n/areas/quickInput.ts'
import { formatFteFor } from '../i18n/format.ts'
import type { Locale } from '../i18n/locale.ts'
import { isKnownLocation, isSamePerson, isVacancyMarker, normalizeLocation, normalizePersonnelNumber } from './betrvg.ts'
import { FTE_MAX, FTE_MIN, isValidFte, normalizeFte, parseFteText, roundFte, sumFte } from './fte.ts'
import { getNodeOccupants, hasOccupantIdentity, sameOccupantPerson } from './occupancy.ts'
import {
  LEGACY_TRANSFER_CONSENT_LABELS,
  OBJECTION_LABEL,
  TRANSFER_CONSENT_LABELS,
  TRANSFER_CONSENT_VALUES,
} from './pool.ts'
import { detectStructureRole, parseStructureRole } from './structureRole.ts'
import { buildTree, type NodeRecord } from './treeEdit.ts'

export interface QuickInputIssue {
  /** 1-basierte Zeilennummer; 0 = betrifft die gesamte Eingabe */
  line: number
  /** Meldung in der Sprache, die beim Lesen angegeben wurde (Standard: Deutsch) */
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
  // Nur im CSV „Alle Daten für HR“ (siehe csvExport.ts) und im HR-Rücklauf (`parseSollReturnInput`)
  | 'state'
  | 'poolStatus'
  | 'proposal'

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

export const QUICK_INPUT_FORMAT = TEXTS.de.format

/**
 * Spaltenüberschriften einer Kopfzeile, verglichen ohne Groß-/Kleinschreibung, Akzente, Leer- und Sonderzeichen (siehe
 * `normalizeHeader`): „Employee ID“, „EmployeeID“ und „employee-id“ sind dieselbe Überschrift, ebenso „Département“ und
 * „Departement“. Hier stehen die deutschen und die bisher schon bekannten englischen Überschriften; weitere englische und
 * französische enthält `EXTRA_HEADER_ALIASES`. Steht eine Überschrift bei mehreren Spalten, gilt die erste Spalte dieser
 * Aufstellung.
 */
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
    'führungskraftid',
    'fuehrungskraftid',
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
    // Spalte „Personen-Anteil (FTE)“ des CSV „Alle Daten für HR“
    'personenanteilfte',
    'personenanteil',
  ],
  // Kapazität der Planstelle (höchstens 1,0), nur nötig, wenn sie vom Standard abweicht; siehe utils/occupancy.ts
  positionCapacity: [
    'stellenkapazität',
    'stellenkapazitaet',
    'planstellenkapazität',
    'planstellenkapazitaet',
    'stellenvolumen',
    'positioncapacity',
    // Spalte „Stellenkapazität (FTE)“ des CSV „Alle Daten für HR“
    'stellenkapazitätfte',
    'stellenkapazitaetfte',
  ],
  // „Zustand“ des CSV „Alle Daten für HR“ (IST, SOLL, Pool 1, Pool 2, Entfallen); „Status“ gilt nur, wenn die Zellen es hergeben
  state: ['zustand', 'stand'],
  // Spalte „Status § 613a / Widerspruch“: Stand der Unterrichtung in Pool 2 bzw. Widerspruch in Pool 1
  poolStatus: ['status613awiderspruch', 'status613a'],
  // Spalte „Vorgeschlagene Besetzung (§ 613a)“: Besetzungsvorschlag einer Vakanz bzw. Zielstelle einer Person in Pool 2
  proposal: ['vorgeschlagenebesetzung613a', 'vorgeschlagenebesetzung', 'besetzungsvorschlag'],
}

/**
 * Weitere englische und französische Überschriften in üblicher Schreibweise („Job Title“, „Poste“, „Département“, „Échelon“,
 * „N+1“ …). Eine Überschrift daraus gilt nicht, wenn die Kopfzeile dieselbe Spalte schon unter einem Namen aus
 * `HEADER_ALIASES` hat: So bleibt eine Datei mit den bisherigen Überschriften gleich, auch wenn sie daneben Spalten wie „Division“
 * oder „Level“ führt.
 */
const EXTRA_HEADER_ALIASES: Record<Column, string[]> = {
  id: [
    'Position ID',
    'Position Number',
    'Job ID',
    'Identifier',
    'Identifiant',
    'ID du poste',
    'Identifiant du poste',
    'Numéro de poste',
  ],
  name: [
    'Employee',
    'Employee Name',
    'Full Name',
    'Staff Member',
    'Incumbent',
    'Job Holder',
    'Post Holder',
    'Position Holder',
    'Nom',
    'Nom complet',
    'Nom et prénom',
    'Nom prénom',
    'Prénom nom',
    'Nom du collaborateur',
    'Collaborateur',
    'Collaboratrice',
    'Employé',
    'Salarié',
    'Titulaire',
    'Occupant',
    'Personne',
  ],
  title: [
    'Job Title',
    'Position Title',
    'Role Title',
    'Job',
    'Job Role',
    'Function',
    'Designation',
    'Titre',
    'Intitulé',
    'Intitulé du poste',
    'Intitulé de poste',
    'Titre du poste',
    'Titre de poste',
    'Poste',
    'Fonction',
    'Emploi',
    'Libellé du poste',
  ],
  location: [
    'Site',
    'Office',
    'City',
    'Work Location',
    'Office Location',
    'Place of Work',
    'Lieu',
    'Lieu de travail',
    'Localisation',
    'Implantation',
    'Ville',
    'Établissement',
  ],
  grade: ['Level', 'Job Level', 'Pay Level', 'Salary Grade', 'Band', 'Career Level', 'Niveau', 'Échelon', 'Niveau de grade'],
  department: [
    'Dept',
    'Division',
    'Unit',
    'Org Unit',
    'Organisational Unit',
    'Organizational Unit',
    'Business Unit',
    'Département',
    'Service',
    'Direction',
    'Unité',
    'Unité organisationnelle',
    "Unité d'organisation",
    'Entité',
  ],
  type: ['Internal/External', 'Internal', 'Interne/Externe', 'Interne', 'Type de personnel', 'Type de collaborateur'],
  manager: [
    'Manager Name',
    'Supervisor ID',
    'Line Manager ID',
    'Direct Manager',
    'Direct Supervisor',
    'Superior',
    'Reporting To',
    'Reporting Manager',
    'Reporting Line',
    'Parent',
    'Parent ID',
    'Manager Personnel Number',
    'Manager Employee ID',
    'Responsable',
    'Responsable hiérarchique',
    'Responsable direct',
    'Responsable hiérarchique direct',
    'Supérieur hiérarchique',
    'Supérieur hiérarchique direct',
    'Supérieur direct',
    'Supérieur',
    'N+1',
    'Manager N+1',
    'Responsable N+1',
    'ID du responsable',
    'ID responsable',
    'Identifiant du responsable',
    'Matricule du responsable',
    'Matricule responsable',
    'Matricule N+1',
    'Nom du responsable',
    'Nom du N+1',
    'Rattaché à',
    'Rattachement',
    'Rattachement hiérarchique',
    'Chef',
    'Chef direct',
  ],
  personnelNumber: [
    'Personnel Number',
    'Personnel No',
    'Personnel ID',
    'Personal Number',
    'Staff Number',
    'Staff No',
    'Staff ID',
    'Employee Code',
    'Payroll Number',
    'Payroll ID',
    'Pers. No.',
    'Worker ID',
    'Matricule',
    'Numéro de personnel',
    'N° de personnel',
    'N° personnel',
    'Numéro de matricule',
    'N° matricule',
    'Numéro employé',
    "Numéro d'employé",
    'N° employé',
    'Matricule employé',
    'Matricule salarié',
    'Matricule collaborateur',
    'ID employé',
    'ID collaborateur',
    'Identifiant employé',
    'Identifiant collaborateur',
    'Numéro de collaborateur',
    'Numéro de salarié',
    'Code employé',
  ],
  structureRole: [
    'Structural Role',
    'Structure Level',
    'OHB Structure Role',
    'Rôle structurel',
    'Rôle de structure',
    'Rôle dans la structure',
    'Niveau structurel',
    'Rôle structurel OHB',
  ],
  fte: [
    'Part-time',
    'Part-time Rate',
    'Part-time Quota',
    'Part-time Share',
    'Part-time Percentage',
    'Full-time Equivalent',
    'Working Time',
    'Working Time Share',
    'Working Time Ratio',
    'Work Time Percentage',
    'Employment Level',
    'Employment Rate',
    'Activity Rate',
    'Occupancy Rate',
    'Workload',
    'Percentage',
    'Share',
    'Person Share (FTE)',
    'Person Share',
    'ETP',
    'Équivalent temps plein',
    'Temps partiel',
    'Quotité',
    'Quotité de travail',
    'Quotité de temps de travail',
    "Taux d'activité",
    "Taux d'occupation",
    'Taux de temps partiel',
    'Temps de travail',
    'Capacité',
    'Pourcentage',
    'ETP de la personne',
    'Quote-part de la personne',
  ],
  positionCapacity: [
    'Position Capacity (FTE)',
    'Position FTE',
    'Post Capacity',
    'Job Capacity',
    'Position Volume',
    'Capacité du poste',
    'Capacité de poste',
    'Capacité du poste (ETP)',
    'ETP du poste',
    'Volume du poste',
  ],
  state: ['State', 'État', 'Situation'],
  poolStatus: ['Status § 613a / Objection', 'Statut § 613a / Opposition', 'Statut 613a'],
  proposal: [
    'Proposed Staffing (§ 613a)',
    'Proposed Staffing',
    'Staffing Proposal',
    'Affectation proposée (§ 613a)',
    'Affectation proposée',
    "Proposition d'affectation",
  ],
}

/**
 * Vergleichsform einer Spaltenüberschrift: klein, „ß“ als „ss“, Akzente entfernt („Échelon“ = „Echelon“, „Département“ =
 * „Departement“), „N+1“ als „nplus1“ (damit „N-1“ nicht damit zusammenfällt) und ohne Leer- und Sonderzeichen.
 */
function normalizeHeader(text: string): string {
  return text
    .toLowerCase()
    .replace(/\bn\s*\+\s*1\b/g, 'nplus1')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

/** Spalte einer bekannten Überschrift. */
interface HeaderMatch {
  column: Column
  /** Nur unter einem der weiteren Namen (`EXTRA_HEADER_ALIASES`) bekannt */
  extra: boolean
}

/** Überschrift in Vergleichsform → Spalte; bei einer Überschrift mehrerer Spalten gewinnt die zuerst genannte. */
const MATCH_BY_HEADER: ReadonlyMap<string, HeaderMatch> = (() => {
  const matches = new Map<string, HeaderMatch>()
  // Zuerst die bisherigen Namen: Ein weiterer Name nimmt keinem von ihnen die Spalte weg.
  for (const [aliases, extra] of [
    [HEADER_ALIASES, false],
    [EXTRA_HEADER_ALIASES, true],
  ] as const) {
    for (const column of Object.keys(aliases) as Column[]) {
      for (const alias of aliases[column]) {
        const key = normalizeHeader(alias)
        if (!matches.has(key)) matches.set(key, { column, extra })
      }
    }
  }
  return matches
})()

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

/**
 * Die Spalten einer Kopfzeile (`undefined` = unbekannte Überschrift). Ein weiterer Name (`EXTRA_HEADER_ALIASES`) zählt nicht,
 * wenn die Kopfzeile dieselbe Spalte schon unter einem bisherigen Namen hat („Abteilung“ geht vor „Division“).
 */
function headerColumns(headers: readonly string[]): (Column | undefined)[] {
  const matches = headers.map((header) => MATCH_BY_HEADER.get(normalizeHeader(header)))
  const known = new Set(matches.flatMap((match) => (match && !match.extra ? [match.column] : [])))
  return matches.map((match) => (match && !(match.extra && known.has(match.column)) ? match.column : undefined))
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
  if (raw === '' || /^(at|ohne|-|–|none|n\/a|sans|aucune?)$/i.test(raw)) return null
  const match = /^(?:grade|tg|eg|g|level|lvl|niveau|échelon|echelon)?\s*(\d{1,3})$/i.exec(raw)
  return match ? Number(match[1]) : undefined
}

/** @returns undefined bei ungültiger Angabe */
function parseInternal(raw: string, location: string): boolean | undefined {
  if (raw === '') return location !== 'EXT'
  if (/^(int|intern|internal|interne|ja|yes|oui|true|vrai|1)$/i.test(raw)) return true
  if (/^(ext|extern|external|externe|nein|no|non|false|faux|0)$/i.test(raw)) return false
  return undefined
}

/** Meldungen der Schnelleingabe in einer Sprache (Bereich `quickInput`). */
type Messages = (typeof TEXTS)['de']['messages']

/** „in Zeile 5“ bzw. „in den Zeilen 5, 7“ (höchstens fünf, dann „u. a.“) für Hinweise, die mehrere Zeilen betreffen. */
function describeLines(lines: readonly number[], texts: Messages): string {
  if (lines.length === 1) return texts.where.one(lines[0])
  const listed = lines.slice(0, 5).join(', ')
  return lines.length > 5 ? texts.where.severalMore(listed) : texts.where.several(listed)
}

/** Meldungen von `buildTree` (deutsch), erkannt an ihrer Form; die Form der Texte steht in `messages.build` des Bereichs. */
const BUILD_ISSUES: readonly (readonly [RegExp, (match: RegExpExecArray, texts: Messages['build']) => string])[] = [
  [/^ID fehlt\.$/, (_match, texts) => texts.idMissing],
  [/^ID „(.*)“ ist doppelt vergeben\.$/, (match, texts) => texts.duplicateId(match[1])],
  [/^Personalnummer „(.*)“ steht mehrfach auf derselben Stelle\.$/, (match, texts) => texts.personnelNumberTwice(match[1])],
  [
    /^Personalnummer „(.*)“ ist doppelt vergeben \(auch bei „(.*)“\)\.$/,
    (match, texts) => texts.personnelNumberDuplicate(match[1], match[2]),
  ],
  [/^„(.*)“ kann nicht die eigene Führungskraft sein\.$/, (match, texts) => texts.ownManager(match[1])],
  [/^Führungskraft „(.*)“ ist nicht vorhanden\.$/, (match, texts) => texts.managerMissing(match[1])],
  [/^Zirkuläre Unterstellung: (.*)\.$/, (match, texts) => texts.circular(match[1])],
]

/** Meldung von `buildTree` in der Sprache der Meldungen; Deutsch und nicht erkannte Texte bleiben unverändert. */
export function localizeBuildIssue(message: string, locale: Locale): string {
  if (locale === 'de') return message
  for (const [shape, translate] of BUILD_ISSUES) {
    const match = shape.exec(message)
    if (match) return translate(match, TEXTS[locale].messages.build)
  }
  return message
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
 * Spalten samt „Name“. Die Überschriften dürfen deutsch, englisch oder französisch sein (siehe `HEADER_ALIASES`:
 * „Employee ID“, „Matricule“, „Job Title“, „Poste“, „Département“ …).
 *
 * Zeilen ohne ID erhalten fortlaufende IDs (P001, P002 …), die vorhandene IDs auslassen.
 *
 * Die optionale Spalte Strukturrolle (Bereichsleitung, Abteilungsleitung, Gruppenleitung, Teamleitung, Fachstruktur,
 * Vorstand, auch englisch oder französisch) legt die Rolle nach der Kompetenzordnung fest; ohne Angabe wird sie aus dem
 * Titel abgeleitet. Eine unbekannte Angabe führt zu einem Hinweis und gilt als nicht gesetzt.
 *
 * Die optionale Spalte FTE (auch Kapazität, Stellenanteil, Beschäftigungsgrad, Teilzeit, Teilzeitquote,
 * Arbeitszeitanteil, Prozent, englisch „Part-time“, „Capacity“, französisch „Temps partiel“, „Capacité“) nennt den
 * Arbeitszeitanteil der Person von 0,1 bis 1,0 – „0,5“, „0.5“, „50 %“ oder „60,0 %“;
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
 *
 * @param locale Sprache der Fehler und Hinweise (Standard: Deutsch)
 */
export function parseQuickInput(text: string, locale: Locale = 'de'): QuickInputResult {
  const table = readTable(text, { locale })
  if (!('rows' in table)) return table
  // Jede fortgeführte Stelle steht im CSV „Alle Daten für HR“ zweimal (IST und SOLL): Statt einer Fehlerflut ein klarer Hinweis.
  if (table.columns.includes('state')) {
    return { tree: [], issues: [{ line: 0, message: TEXTS[locale].messages.stateColumn }], warnings: [] }
  }
  return buildFromRows(table.rows, { locale })
}

/** Eine Datenzeile der Eingabe mit Zugriff auf ihre Zellen nach Spalte. */
interface TableRow {
  /** 1-basierte Zeilennummer der Eingabe */
  line: number
  indent: number
  cell: (column: Column) => string
  /** Alle Zellen leer (z. B. Zeilen aus Semikolons am Ende einer Excel-Datei) */
  blank: boolean
}

interface Table {
  rows: TableRow[]
  /** Spalten der Kopfzeile in ihrer Reihenfolge bzw. die Standardreihenfolge; `undefined` = unbekannte Spalte */
  columns: (Column | undefined)[]
}

/** Zustand einer Zeile im CSV „Alle Daten für HR“. */
type RowState = 'ist' | 'soll' | 'removed' | 'pool1' | 'pool2'

/** @returns undefined, wenn die Angabe keiner der Zustände IST, SOLL, Entfallen, Pool 1 oder Pool 2 entspricht (auch englisch und französisch) */
function parseState(raw: string): RowState | undefined {
  const value = raw.trim().toLowerCase().replace(/\s+/g, ' ')
  if (/^(ist|current|actuel)$/.test(value)) return 'ist'
  if (/^(soll|target|cible)$/.test(value)) return 'soll'
  if (/^(entfallen|removed|supprim[ée]e?)$/.test(value)) return 'removed'
  if (/^pool ?1\b/.test(value)) return 'pool1'
  if (/^pool ?2\b/.test(value)) return 'pool2'
  return undefined
}

/** Excel-Schutz des CSV-Exports rückgängig machen: Das Hochkomma vor „=“, „+“, „-“, „@“ gehört nicht zum Text. */
const FORMULA_GUARD = /^'(?=[=+\-@\t\r])/

interface ReadOptions {
  /** Zeilen aus lauter leeren Zellen überspringen und das Hochkomma des Formelschutzes entfernen (HR-Rücklauf) */
  fromExport?: boolean
  /** Sprache der Meldungen (Standard: Deutsch) */
  locale?: Locale
}

/**
 * Teilt die Eingabe in Kopfzeile und Zeilen (siehe `parseQuickInput` zu den Regeln). Eine Spalte „Zustand“ (auch „Stand“,
 * oder „Status“, wenn die Zellen Zustände nennen) gilt nur, wenn mindestens eine Zelle einer der Zustände ist.
 * @returns die Tabelle, bei leerer Eingabe das Ergebnis mit Fehler
 */
function readTable(text: string, options: ReadOptions = {}): Table | QuickInputResult {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  const content = lines
    .map((raw, index) => ({ raw, line: index + 1 }))
    .filter(({ raw }) => raw.trim() !== '' && !raw.trim().startsWith('#'))
  if (content.length === 0) {
    return { tree: [], issues: [{ line: 0, message: TEXTS[options.locale ?? 'de'].messages.noData }], warnings: [] }
  }

  const delimiter = detectDelimiter(content.map(({ raw }) => raw))
  // Bei Tabulator-Trennung sind führende Tabulatoren leere Zellen und keine Einrückung.
  const leadingWhitespace = delimiter === '\t' ? /^ */ : /^[ \t]*/

  let columns: (Column | undefined)[] = [...DEFAULT_COLUMNS]
  // Bei Tabulator-Trennung gehören führende und nachgestellte Tabulatoren zu leeren Spalten der Kopfzeile.
  const headerLine = delimiter === '\t' ? content[0].raw.replace(/^ +| +$/g, '') : content[0].raw.trim()
  const headerTexts = splitCells(headerLine, delimiter)
  const headerCells = headerColumns(headerTexts)
  const recognized = headerCells.filter((column) => column !== undefined).length
  const hasHeader =
    headerCells.includes('id') ||
    headerCells.includes('personnelNumber') ||
    (headerCells.includes('name') && recognized >= 2)
  if (hasHeader) columns = headerCells

  const rows = (hasHeader ? content.slice(1) : content).map(({ raw, line }): TableRow => {
    const indentText = leadingWhitespace.exec(raw)![0]
    const indent = [...indentText].reduce((width, char) => width + (char === '\t' ? 4 : 1), 0)
    const cells = splitCells(raw.slice(indentText.length), delimiter)
    const cell = (column: Column) => {
      const index = columns.indexOf(column)
      const value = index >= 0 ? (cells[index] ?? '') : ''
      return options.fromExport ? value.replace(FORMULA_GUARD, '') : value
    }
    return { line, indent, cell, blank: cells.every((value) => value === '') }
  })

  if (hasHeader) {
    // „Status“ heißt sonst Intern/Extern (siehe HEADER_ALIASES); nur wenn die Zellen Zustände nennen, ist es der Zustand.
    const statusIndex = headerTexts.findIndex(
      (header, index) => columns[index] === 'type' && header.toLowerCase().replace(/[^a-z]/g, '') === 'status',
    )
    if (!columns.includes('state') && statusIndex >= 0 && rows.some((row) => parseState(row.cell('type')) !== undefined)) {
      columns[statusIndex] = 'state'
    }
    // Eine Spalte „Zustand“ ohne einen einzigen bekannten Zustand ist etwas anderes (z. B. ein Stand-Datum).
    const stateIndex = columns.indexOf('state')
    if (stateIndex >= 0 && !rows.some((row) => parseState(row.cell('state')) !== undefined)) columns[stateIndex] = undefined
  }

  return { rows: options.fromExport ? rows.filter((row) => !row.blank) : rows, columns }
}

/** Zusätze für den Aufbau der Stellen aus einem HR-Rücklauf. */
interface BuildExtras {
  /** Besetzungsvorschläge (§ 613a) je Stellen-ID, die an die Stelle kommen */
  proposals?: ReadonlyMap<string, PositionOccupant[]>
  /**
   * Die Spalte „OHB-Strukturrolle“ des Exports nennt auch die aus der Stellenbezeichnung erkannte Rolle. Eine Rolle, die
   * die Bezeichnung ohnehin ergibt, gilt als nicht ausdrücklich gesetzt (sie wird weiter aus dem Titel abgeleitet).
   */
  dropDerivedRoles?: boolean
  /** Sprache der Meldungen (Standard: Deutsch) */
  locale?: Locale
}

/**
 * Baut aus den Zeilen die Stellen: Spalten lesen, Besetzungen derselben Stelle zusammenfassen, Führungskräfte auflösen und
 * den Baum aufbauen (siehe `parseQuickInput`).
 */
function buildFromRows(rows: readonly TableRow[], extras: BuildExtras = {}): QuickInputResult {
  const { proposals, dropDerivedRoles = false, locale = 'de' } = extras
  const texts = TEXTS[locale].messages
  const issues: QuickInputIssue[] = []
  const warnings: QuickInputIssue[] = []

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
    if (location === '') issues.push({ line, message: texts.locationMissing })
    else if (!isKnownLocation(location)) {
      const entry = unknownLocations.get(location) ?? { label: rawLocation, lines: [] }
      entry.lines.push(line)
      unknownLocations.set(location, entry)
    }
    if (grade === undefined) issues.push({ line, message: texts.gradeInvalid(cell('grade')) })
    if (isInternal === undefined) issues.push({ line, message: texts.typeInvalid(cell('type')) })

    const rawRole = cell('structureRole')
    const parsedRole = parseStructureRole(rawRole)
    if (parsedRole === undefined) {
      const entry = unknownRoles.get(rawRole.toLowerCase()) ?? { label: rawRole, lines: [] }
      entry.lines.push(line)
      unknownRoles.set(rawRole.toLowerCase(), entry)
    }
    const structureRole = dropDerivedRoles && parsedRole && detectStructureRole(cell('title')) === parsedRole ? null : parsedRole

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
    warnings.push({ line: lines[0], message: texts.unknownLocation(label, describeLines(lines, texts)) })
  }
  for (const { label, lines } of unknownRoles.values()) {
    warnings.push({ line: lines[0], message: texts.unknownRole(label, describeLines(lines, texts)) })
  }
  const shareRange = [formatFteFor(FTE_MIN, locale), formatFteFor(FTE_MAX, locale)] as const
  for (const { label, lines } of invalidFte.values()) {
    warnings.push({ line: lines[0], message: texts.invalidFte(label, describeLines(lines, texts), ...shareRange) })
  }
  for (const { label, lines } of invalidCapacity.values()) {
    warnings.push({ line: lines[0], message: texts.invalidCapacity(label, describeLines(lines, texts), ...shareRange) })
  }
  if (sharedLines.size > 0) {
    const listed = [...sharedLines]
      .slice(0, 5)
      .map(([id, lines]) => texts.sharedEntry(id, lines.join(', ')))
      .join(', ')
    warnings.push({
      line: [...sharedLines.values()][0][0],
      message: sharedLines.size > 5 ? texts.sharedMore(listed) : texts.shared(listed),
    })
    // Fehlt der Arbeitszeitanteil, ergeben mehrere Vollzeit-Besetzungen mehr als die Kapazität der Stelle.
    for (const [id, lines] of sharedLines) {
      const shared = records[recordIndexById.get(id)!]
      const occupied = sumFte(shared.occupants!.map((entry) => entry.fte))
      const capacity = shared.positionCapacity ?? FTE_MAX
      if (occupied > capacity) {
        warnings.push({
          line: lines[0],
          message: texts.overCapacity(id, lines.join(', '), formatFteFor(occupied, locale), formatFteFor(capacity, locale)),
        })
      }
    }
  }

  if (records.length === 0) {
    return { tree: [], issues: [{ line: 0, message: texts.onlyHeader }], warnings }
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
        issues.push({ line: recordLines[index], message: texts.managerAmbiguous(reference, matches.join(', ')) })
      }
      // Ohne Treffer meldet buildTree, dass die Führungskraft nicht vorhanden ist.
      record.managerId = matches.length === 1 ? matches[0] : matches.length === 0 ? reference : null
    }
  })

  if (proposals) {
    for (const record of records) {
      const suggested = proposals.get(record.id)
      if (suggested && suggested.length > 0) record.suggestedOccupants = suggested.map((person) => ({ ...person }))
    }
  }

  // Doppelte IDs und Personalnummern sowie fehlerhafte Unterstellungen werden zusammen mit den Zellfehlern gemeldet.
  const built = buildTree(records)
  for (const issue of built.issues) {
    issues.push({ line: recordLines[issue.index], message: localizeBuildIssue(issue.message, locale) })
  }
  issues.sort((a, b) => a.line - b.line)
  return { tree: issues.length > 0 ? [] : built.tree, issues, warnings }
}

// ---------------------------------------------------------------------------------------------------------------------
// HR-Rücklauf

/** Ergebnis von `parseSollReturnInput`. */
export interface SollReturnResult {
  /** Neuer SOLL-Baum; leer, wenn `issues` Einträge enthält */
  soll: OrgTree
  /**
   * Mitarbeiter-Pool aus den Zeilen „Pool 1“ und „Pool 2“. Fehlt die Spalte „Zustand“, gibt es keine Angabe zum Pool
   * (`undefined`): Der bisherige Pool bleibt.
   */
  pool?: PoolPerson[]
  /** Fehler: Der Rücklauf wird nicht geladen */
  issues: QuickInputIssue[]
  warnings: QuickInputIssue[]
  /** Zeilen je Zustand; nur mit Spalte „Zustand“ */
  counts?: { soll: number; pool1: number; pool2: number; ist: number; removed: number }
}

/** Zielstelle einer Person in Pool 2, z. B. „Zielstelle ZV05“ in „Zielstelle ZV05 / Vorschlag für Stelle ZV07“. */
const TARGET_PATTERN = /Zielstelle\s+([^\s/]+)/i

/**
 * Besetzungsvorschläge aus der Spalte „Vorgeschlagene Besetzung (§ 613a)“: „Anna Beispiel [b20001] · 60 % / Berta Muster ·
 * 40 %“. Ohne Anteil gilt 1,0. Unlesbare Teile erscheinen als Hinweis und entfallen.
 */
function parseProposals(raw: string, line: number, warnings: QuickInputIssue[], texts: Messages): PositionOccupant[] {
  const result: PositionOccupant[] = []
  for (const part of raw.split(/\s+\/\s+/).map((entry) => entry.trim()).filter((entry) => entry !== '')) {
    const match = /^(.*?)(?:\s*\[([^\]]+)\])?(?:\s*·\s*(\d+(?:[.,]\d+)?)\s*%)?$/.exec(part)
    const name = match?.[1].trim() ?? ''
    const personnelNumber = match?.[2]?.trim() ?? ''
    const share = match?.[3] === undefined ? FTE_MAX : roundFte(Number(match[3].replace(',', '.')) / 100)
    const person: PositionOccupant = {
      name,
      ...(personnelNumber === '' ? {} : { personnelNumber }),
      fte: share,
      isInternal: true,
    }
    if (!hasOccupantIdentity(person) || !isValidFte(share)) {
      warnings.push({ line, message: texts.proposalUnreadable(part) })
      continue
    }
    result.push(person)
  }
  return result
}

/**
 * Stand des Übergangs bzw. Widerspruch aus der Spalte „Status § 613a / Widerspruch“: die Texte aus pool.ts (auch die
 * früheren, siehe `LEGACY_TRANSFER_CONSENT_LABELS`), sonst sinngemäß. „Verzicht“ und „noch möglich“ prüft die Erkennung vor
 * dem bloßen Wort „Widerspruch“, das sonst einen Widerspruch bedeutet.
 */
function parsePoolStatus(raw: string): { consent: TransferConsent; objected: boolean } {
  const value = raw.trim().toLowerCase()
  if (value === '') return { consent: 'pending', objected: false }
  const exact = TRANSFER_CONSENT_VALUES.find(
    (consent) =>
      TRANSFER_CONSENT_LABELS[consent].toLowerCase() === value ||
      LEGACY_TRANSFER_CONSENT_LABELS[consent].toLowerCase() === value,
  )
  if (exact) return { consent: exact, objected: false }
  if (value === OBJECTION_LABEL.toLowerCase()) return { consent: 'pending', objected: true }
  if (/\bkein\w*\s+widerspruch/.test(value) || /frist\s+abgelaufen/.test(value)) return { consent: 'no_objection', objected: false }
  if (value.includes('verzicht') || value.includes('zustimm')) return { consent: 'consented', objected: false }
  if (/\boffen\b/.test(value) || value.includes('noch möglich')) return { consent: 'pending', objected: false }
  if (value.includes('widerspruch')) return { consent: 'pending', objected: true }
  return { consent: 'pending', objected: false }
}

/**
 * Liest den Rücklauf von Human Resources: das CSV „Alle Daten für HR“ (siehe csvExport.ts), in Excel bearbeitet, als neuen
 * SOLL-Stand. Mit Spalte „Zustand“ (auch „Stand“, „Status“) gilt:
 * - Zeilen „IST“ und „Entfallen“ werden übersprungen (das IST bleibt, wie es ist), es gibt keine Fehler für doppelte IDs;
 * - Zeilen „SOLL“ bauen das SOLL, mehrere Zeilen derselben Stelle ergeben eine Stelle mit mehreren Besetzungen (n:1); Zeilen
 *   „Teilvakanz“ sind keine Person (ihr Besetzungsvorschlag gehört an die Stelle);
 * - Zeilen „Pool 1“ und „Pool 2“ bauen den Mitarbeiter-Pool wieder auf (Stand des Übergangs, Widerspruch nach § 613a
 *   Abs. 6 BGB, Zielstelle); die Hinweise zu Personen im bisherigen Pool (`existingPool`) bleiben erhalten, ebenso der
 *   Zugang der Unterrichtung (§ 613a Abs. 5 BGB) bei Personen, die in Pool 2 bleiben;
 * - Spalten wie „BetrVG-Befunde“ und „Governance-Hinweise“ bleiben unbeachtet; ein Hochkomma, das der Export vor „=“, „+“,
 *   „-“ und „@“ gesetzt hat, entfällt.
 * Ohne Spalte „Zustand“ wird die gesamte Eingabe wie die Schnelleingabe gelesen und ist der neue SOLL-Stand; der Pool bleibt.
 * Die Überschriften der Spalten dürfen wie bei der Schnelleingabe deutsch, englisch oder französisch sein; `options.locale`
 * ist die Sprache der Fehler und Hinweise (Standard: Deutsch).
 */
export function parseSollReturnInput(
  text: string,
  options: { existingPool?: readonly PoolPerson[]; locale?: Locale } = {},
): SollReturnResult {
  const locale = options.locale ?? 'de'
  const texts = TEXTS[locale].messages
  const table = readTable(text, { fromExport: true, locale })
  if (!('rows' in table)) return { soll: [], issues: table.issues, warnings: table.warnings }
  if (!table.columns.includes('state')) {
    const result = buildFromRows(table.rows, { dropDerivedRoles: true, locale })
    return { soll: result.tree, issues: result.issues, warnings: result.warnings }
  }

  const issues: QuickInputIssue[] = []
  const warnings: QuickInputIssue[] = []
  const counts = { soll: 0, pool1: 0, pool2: 0, ist: 0, removed: 0 }
  const sollRows: TableRow[] = []
  const poolRows: { row: TableRow; transfer: boolean }[] = []
  const proposals = new Map<string, PositionOccupant[]>()
  const unknownStates = new Map<string, { label: string; lines: number[] }>()
  const missingStates: number[] = []

  for (const row of table.rows) {
    const raw = row.cell('state').trim()
    if (raw === '') missingStates.push(row.line)
    const state = raw === '' ? 'soll' : parseState(raw)
    if (state === undefined) {
      const entry = unknownStates.get(raw.toLowerCase()) ?? { label: raw, lines: [] }
      entry.lines.push(row.line)
      unknownStates.set(raw.toLowerCase(), entry)
      continue
    }
    if (state !== 'soll') counts[state] += 1
    if (state === 'pool1' || state === 'pool2') poolRows.push({ row, transfer: state === 'pool2' })
    if (state !== 'soll') continue

    // Die Zeile „Teilvakanz“ ist keine Person; ihr Besetzungsvorschlag gehört an die Stelle. Dasselbe gilt für eine Vakanz.
    const name = row.cell('name').trim()
    const partial = /^(?:teilvakanz|part[- ]vacancy|partial vacancy|vacance partielle)$/i.test(name)
    if (partial || name === '' || isVacancyMarker(name)) {
      const suggested = parseProposals(row.cell('proposal'), row.line, warnings, texts)
      if (suggested.length > 0) proposals.set(row.cell('id'), [...(proposals.get(row.cell('id')) ?? []), ...suggested])
    }
    if (!partial) sollRows.push(row)
  }
  counts.soll = sollRows.length

  for (const { label, lines } of unknownStates.values()) {
    issues.push({ line: lines[0], message: texts.stateUnknown(label, describeLines(lines, texts)) })
  }
  if (missingStates.length > 0) {
    warnings.push({ line: missingStates[0], message: texts.stateMissing(describeLines(missingStates, texts)) })
  }
  if (sollRows.length === 0 && issues.length === 0) {
    issues.push({ line: 0, message: texts.noSoll })
  }

  const built: QuickInputResult =
    sollRows.length > 0
      ? buildFromRows(sollRows, { proposals, dropDerivedRoles: true, locale })
      : { tree: [], issues: [], warnings: [] }
  issues.push(...built.issues)
  warnings.push(...built.warnings)

  const pool: PoolPerson[] = []
  for (const { row, transfer } of poolRows) {
    const person = poolPersonFromRow(row, transfer, issues, texts)
    if (person === undefined) continue
    if (pool.some((other) => sameOccupantPerson(other, person))) {
      warnings.push({ line: row.line, message: texts.poolDuplicate(person.name || person.personnelNumber || '') })
      continue
    }
    const known = options.existingPool?.find((other) => sameOccupantPerson(other, person))
    pool.push(withKnownDetails(person, known))
  }

  issues.sort((a, b) => a.line - b.line)
  return { soll: issues.length > 0 ? [] : built.tree, pool, issues, warnings, counts }
}

/**
 * Angaben des bisherigen Pools, die das CSV nicht trägt und die der Rücklauf behält: der Hinweis und – wenn die Person in
 * Pool 2 bleibt – der Zugang der Unterrichtung (§ 613a Abs. 5 BGB), mit dem die Widerspruchsfrist läuft.
 */
function withKnownDetails(person: PoolPerson, known: PoolPerson | undefined): PoolPerson {
  if (known === undefined) return person
  const noticeDate = person.transfer === true && known.transfer === true ? known.transferNoticeDate : undefined
  return {
    ...person,
    ...(known.note ? { note: known.note } : {}),
    ...(noticeDate ? { transferNoticeDate: noticeDate } : {}),
  }
}

/** Person im Pool aus einer Zeile „Pool 1“ bzw. „Pool 2“; `undefined` (mit Fehler in `issues`), wenn sie nicht erkennbar ist. */
function poolPersonFromRow(
  row: TableRow,
  transfer: boolean,
  issues: QuickInputIssue[],
  texts: Messages,
): PoolPerson | undefined {
  const line = row.line
  const rawNumber = row.cell('personnelNumber')
  const personnelNumber = isVacancyMarker(rawNumber) ? '' : rawNumber
  const rawName = row.cell('name')
  // Ohne Namen nennt der Export die Personalnummer im Namensfeld.
  const name = isVacancyMarker(rawName) || (personnelNumber !== '' && rawName.toUpperCase() === personnelNumber.toUpperCase()) ? '' : rawName
  if (name === '' && personnelNumber === '') {
    issues.push({ line, message: texts.poolPersonMissing })
    return undefined
  }
  const location = normalizeLocation(row.cell('location'))
  const grade = parseGrade(row.cell('grade'))
  const isInternal = parseInternal(row.cell('type'), location)
  if (grade === undefined) issues.push({ line, message: texts.gradeInvalid(row.cell('grade')) })
  if (isInternal === undefined) issues.push({ line, message: texts.typeInvalid(row.cell('type')) })

  const share = parseFteText(row.cell('fte'))
  const fte = typeof share === 'number' ? normalizeFte(share) : undefined
  const { consent, objected } = parsePoolStatus(row.cell('poolStatus'))
  const target = TARGET_PATTERN.exec(row.cell('proposal'))?.[1]
  return {
    oldNodeId: row.cell('id'),
    name,
    ...(personnelNumber === '' ? {} : { personnelNumber }),
    oldTitle: row.cell('title'),
    oldGrade: grade ?? null,
    oldLocation: location,
    oldDepartment: row.cell('department'),
    isInternal: isInternal ?? true,
    ...(fte === undefined ? {} : { fte }),
    // Zustimmung und Zielstelle gehören zu Pool 2, ein Widerspruch (§ 613a Abs. 6 BGB) zu Pool 1.
    ...(transfer ? { transfer: true } : {}),
    ...(transfer && consent !== 'pending' ? { transferConsent: consent } : {}),
    ...(!transfer && objected ? { objected613a: true } : {}),
    ...(transfer && target ? { suggestedTargetId: target } : {}),
  }
}

/** Fasst Import-Warnungen für eine Meldung zusammen: die ersten drei im Wortlaut, der Rest als Anzahl (in der Sprache `locale`). */
export function summarizeWarnings(warnings: readonly QuickInputIssue[], locale: Locale = 'de'): string {
  const shown = warnings.slice(0, 3).map(({ message }) => message)
  const rest = warnings.length - shown.length
  return [...shown, ...(rest > 0 ? [TEXTS[locale].messages.moreNotes(rest)] : [])].join(' ')
}

/** Dekodiert eine hochgeladene Textdatei: UTF-8, ersatzweise Windows-1252 (Excel-CSV-Export). */
export function decodeTextFile(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1252').decode(buffer)
  }
}
