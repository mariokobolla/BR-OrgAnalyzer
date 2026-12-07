import type {
  DiffFinding,
  DiffResult,
  EmployeeNode,
  GovernanceFinding,
  MeetingMeta,
  OrgTree,
  PoolPerson,
  PositionOccupant,
  TomCapability,
  TomSummary,
} from '../types.ts'
import { displayName, groupFindingsByNode, isBrLocation } from './betrvg.ts'
import { describeFinding, findingPerson, type NodeIndex } from './findingText.ts'
import { formatFte } from './fte.ts'
import { SEVERITY_LABELS, groupGovernanceByNode } from './governanceCheck.ts'
import { ISO_DATE, fileNameSlug, todayIso } from './meetingDocument.ts'
import { occupancyOf, occupantName, sameOccupantPerson } from './occupancy.ts'
import { OBJECTION_LABEL, TRANSFER_CONSENT_LABELS, transferConsentOf } from './pool.ts'
import { STRUCTURE_ROLE_LABELS, structureRoleOf } from './structureRole.ts'
import { capabilityDifference, type CapabilityHeads } from './tom.ts'
import { effectiveDepartments, flattenTree, indexTree } from './tree.ts'

/**
 * CSV-Export für Human Resources und Excel. Format für das deutsche Excel: UTF-8 mit BOM, Semikolon als Trennzeichen,
 * Zeilenende CRLF, Felder nach RFC 4180 in Anführungszeichen, FTE mit Dezimalkomma („0,6“). Textfelder, die Excel als Formel
 * deuten würde (führendes `=`, `+`, `-`, `@` oder Steuerzeichen), erhalten ein vorangestelltes Hochkomma. Zeilenumbrüche in
 * Feldern werden zu Leerzeichen, damit jede Zeile ein Datensatz bleibt. Es werden keine Daten übertragen.
 */

const BOM = '\uFEFF'
const DELIMITER = ';'
const NEWLINE = '\r\n'

/** Spalten des Datenexports, in dieser Reihenfolge. */
export const CSV_COLUMNS = [
  'Zustand',
  'Stellen-ID',
  'Personalnummer',
  'Name',
  'Stellenbezeichnung',
  'OHB-Strukturrolle',
  'Grade',
  'Standort',
  'Abteilung',
  'Intern/Extern',
  'Stellenkapazität (FTE)',
  'Personen-Anteil (FTE)',
  'Anteil (%)',
  'Führungskraft-ID',
  'Führungskraft-Name',
  'Vorgeschlagene Besetzung (§ 613a)',
  'Status § 613a / Widerspruch',
  'BR-Zuständig',
  'BetrVG-Befunde',
  'Governance-Hinweise',
] as const

/** Spalten der TOM-Bilanz, in dieser Reihenfolge. */
export const TOM_CSV_COLUMNS = [
  'ID',
  'Funktionsblock',
  'Abteilung',
  'Standort',
  'IST-FTE',
  'IST-Köpfe',
  'Verbleib Bank SE (FTE)',
  'Übergang § 613a (FTE)',
  'Abbau netto (FTE)',
  'Aufbau (FTE)',
  'Nicht zugeordnet (FTE)',
  'Quell-Stellen',
  'Begründung',
] as const

/** Werte der Spalte „Zustand“. */
export const CSV_STATES = {
  ist: 'IST',
  soll: 'SOLL',
  pool1: 'Pool 1 (Verbleib)',
  pool2: 'Pool 2 (Übergang § 613a)',
  removed: 'Entfallen',
} as const

/** Datenstand, aus dem der Export entsteht (ein Gesamtstand oder der Ausschnitt unter einem Fokus). */
export interface CsvState {
  ist: OrgTree
  soll: OrgTree
  sollPool: readonly PoolPerson[]
}

export interface CsvOptions {
  /** Zeilen „IST“ für die im SOLL fortgeführten Stellen ausgeben (Standard: ja); entfallene Stellen stehen immer da */
  includeIst?: boolean
}

// ---------------------------------------------------------------------------------------------------------------------
// Felder

/** Entschärft Text, den Excel als Formel ausführen würde, durch ein vorangestelltes Hochkomma. */
function neutralize(text: string): string {
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
}

/** Feld nach RFC 4180: in Anführungszeichen, wenn es Trennzeichen, Anführungszeichen oder Zeilenumbruch enthält. */
function quote(text: string): string {
  return /["\r\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Textfeld: einzeilig, gegen Formel-Injektion entschärft und nach RFC 4180 gequotet. */
function text(value: string | undefined | null): string {
  return quote(neutralize((value ?? '').replace(/\s*[\r\n]+\s*/g, ' ').trim()))
}

function line(cells: readonly string[]): string {
  return cells.join(DELIMITER)
}

function csvDocument(header: readonly string[], rows: readonly string[]): string {
  return `${BOM}${[line(header.map(text)), ...rows].join(NEWLINE)}${NEWLINE}`
}

/** Anteil in FTE mit Dezimalkomma, z. B. „0,6“. */
const fte = (value: number): string => formatFte(value)

/** Anteil in Prozent als ganze Zahl, z. B. „60“. */
const percent = (value: number): string => String(Math.round(value * 100))

const BR = (brRelevant: boolean): string => (brRelevant ? 'Ja' : 'Nein')

/** Zusatz bei Befunden außerhalb der BR-Zuständigkeit: Befunde zum Gesetz und zur Kompetenzordnung tragen dieselbe Abgrenzung. */
const OUTSIDE_BR = ' (außerhalb BR-Zuständigkeit)'

// ---------------------------------------------------------------------------------------------------------------------
// Stellen und Personen

interface PositionContext {
  state: string
  byId: NodeIndex
  departments: ReadonlyMap<string, string>
  findings: ReadonlyMap<string, readonly DiffFinding[]>
  governance: ReadonlyMap<string, readonly GovernanceFinding[]>
  describe: (finding: DiffFinding) => string
}

/** Besetzungsvorschlag als Text, z. B. „Anna Beispiel [b20001] · 60 %“. */
function suggestionLabel(person: PositionOccupant): string {
  const number = person.personnelNumber && person.name.trim() !== '' ? ` [${person.personnelNumber}]` : ''
  return `${occupantName(person)}${number} · ${percent(person.fte)} %`
}

/** Person, auf die sich ein Befund bezieht (Name wie in der Besetzung); leer bei Befunden zur ganzen Stelle. */
function findingPersonName(finding: DiffFinding): string {
  switch (finding.kind) {
    case 'WEGFALL':
    case 'FREMDPERSONAL_92':
      return finding.personName
    default:
      return findingPerson(finding)
  }
}

/** Eine Zeile je Besetzung, dazu eine Zeile für eine Vakanz bzw. die Teilvakanz: So ergeben die Zeilen die Kapazität der Stelle. */
function positionRows(node: EmployeeNode, context: PositionContext): string[] {
  const occupancy = occupancyOf(node)
  const role = structureRoleOf(node)
  const manager = node.managerId === null ? undefined : context.byId.get(node.managerId)
  const suggestions = (node.suggestedOccupants ?? []).map(suggestionLabel).join(' / ')

  interface Entry {
    person?: PositionOccupant
    /** Bezeichnung der Zeile ohne Person */
    label?: string
    fte: number
    suggestions: string
  }
  const entries: Entry[] = occupancy.occupants.map((person) => ({ person, fte: person.fte, suggestions: '' }))
  if (occupancy.headcount === 0) entries.push({ label: 'vakant', fte: occupancy.capacity, suggestions })
  else if (occupancy.remainingFte > 0) entries.push({ label: 'Teilvakanz', fte: occupancy.remainingFte, suggestions })

  // Befunde zu einer Person stehen in ihrer Zeile, alle übrigen in der ersten Zeile der Stelle.
  const findingTexts: string[][] = entries.map(() => [])
  for (const finding of context.findings.get(node.id) ?? []) {
    const name = findingPersonName(finding)
    const index = name === '' ? -1 : entries.findIndex((entry) => entry.person !== undefined && occupantName(entry.person) === name)
    findingTexts[Math.max(index, 0)].push(context.describe(finding))
  }
  const governance = (context.governance.get(node.id) ?? [])
    .map((finding) => `${SEVERITY_LABELS[finding.severity]}: ${finding.text}${finding.brRelevant ? '' : OUTSIDE_BR}`)
    .join(' | ')

  return entries.map((entry, index) =>
    line([
      text(context.state),
      text(node.id),
      text(entry.person?.personnelNumber),
      text(entry.person ? occupantName(entry.person) : entry.label),
      text(node.title),
      text(role === undefined ? '' : STRUCTURE_ROLE_LABELS[role]),
      node.grade === null ? '' : String(node.grade),
      text(node.location),
      text(context.departments.get(node.id)),
      (entry.person ? entry.person.isInternal : node.isInternal) ? 'Intern' : 'Extern',
      fte(occupancy.capacity),
      fte(entry.fte),
      percent(entry.fte),
      text(node.managerId),
      text(manager === undefined ? '' : displayName(manager) || 'vakant'),
      text(entry.suggestions),
      '',
      BR(node.isBrRelevant),
      text(findingTexts[index].join(' | ')),
      text(index === 0 ? governance : ''),
    ]),
  )
}

/** Eine Person in Pool 1 oder Pool 2 mit ihrer bisherigen Stelle, dem Stand des Übergangs und dem Befund. */
function poolRow(
  person: PoolPerson,
  index: number,
  pool: { istById: NodeIndex; findings: ReadonlyMap<number, string>; proposals: readonly { nodeId: string; person: PositionOccupant }[] },
): string {
  const transfer = person.transfer === true
  const former = pool.istById.get(person.oldNodeId)
  const manager = former?.managerId ? pool.istById.get(former.managerId) : undefined
  const role = former === undefined ? undefined : structureRoleOf(former)
  const share = person.fte ?? 1
  const targets = [
    person.suggestedTargetId ? `Zielstelle ${person.suggestedTargetId}` : '',
    ...pool.proposals.filter((proposal) => sameOccupantPerson(proposal.person, person)).map((proposal) => `Vorschlag für Stelle ${proposal.nodeId}`),
  ].filter(Boolean)
  const status = transfer
    ? TRANSFER_CONSENT_LABELS[transferConsentOf(person)]
    : person.objected613a
      ? OBJECTION_LABEL
      : 'Verbleib ungeklärt'
  return line([
    text(transfer ? CSV_STATES.pool2 : CSV_STATES.pool1),
    text(person.oldNodeId),
    text(person.personnelNumber),
    text(person.name.trim() || person.personnelNumber),
    text(person.oldTitle),
    text(role === undefined ? '' : STRUCTURE_ROLE_LABELS[role]),
    person.oldGrade === null ? '' : String(person.oldGrade),
    text(person.oldLocation),
    text(person.oldDepartment),
    person.isInternal ? 'Intern' : 'Extern',
    '',
    fte(share),
    percent(share),
    text(former?.managerId),
    text(manager === undefined ? '' : displayName(manager) || 'vakant'),
    text(targets.join(' / ')),
    text(status),
    BR(isBrLocation(person.oldLocation)),
    text(pool.findings.get(index)),
    '',
  ])
}

/**
 * Alle Daten als CSV für HR / Excel: eine Zeile je Besetzung (Teilzeit-Besetzungen einer geteilten Stelle je eine Zeile),
 * je Vakanz bzw. Teilvakanz, je Person in Pool 1 und Pool 2 und je im SOLL entfallener Stelle des IST. Die Spalte „Zustand“
 * trennt `IST` (Stellen, die im SOLL fortgeführt werden), `SOLL`, `Pool 1 (Verbleib)`, `Pool 2 (Übergang § 613a)` und
 * `Entfallen`. Mit Fokus gelten Stand, Prüfpunkte und Befunde des Ausschnitts, wenn der Aufrufer sie so übergibt.
 *
 * @param diff Prüfpunkte des IST/SOLL-Vergleichs (`analyzeDiff`) zu genau diesem Stand
 * @param governance Befunde zur Kompetenzordnung (`checkGovernance`) zu genau diesem Stand, auch außerhalb der BR-Zuständigkeit;
 *   diese tragen wie die Befunde zum Gesetz den Zusatz „(außerhalb BR-Zuständigkeit)“, damit HR und Betriebsrat dieselbe
 *   Abgrenzung sehen
 */
export function exportOrgToCsv(
  state: CsvState,
  diff: DiffResult,
  governance: readonly GovernanceFinding[],
  options: CsvOptions = {},
): string {
  const istById = indexTree(state.ist)
  const sollById = indexTree(state.soll)
  const istNodes = flattenTree(state.ist)
  const sollNodes = flattenTree(state.soll)
  const findingsByNode = groupFindingsByNode(diff.findings)
  const describe = (finding: DiffFinding): string => {
    const found = describeFinding(finding, istById, sollById)
    return finding.brRelevant ? found.badge : `${found.measure}${OUTSIDE_BR}`
  }
  const none: ReadonlyMap<string, readonly DiffFinding[]> = new Map()
  const noGovernance: ReadonlyMap<string, readonly GovernanceFinding[]> = new Map()
  const rows: string[] = []

  const istContext = (stateName: string): PositionContext => ({
    state: stateName,
    byId: istById,
    departments: effectiveDepartments(state.ist),
    // Prüfpunkte gehören an die SOLL-Stelle; entfallene Stellen tragen ihren Befund (z. B. Wegfall) an der IST-Stelle.
    findings: stateName === CSV_STATES.removed ? findingsByNode : none,
    governance: noGovernance,
    describe,
  })

  if (options.includeIst !== false) {
    const context = istContext(CSV_STATES.ist)
    for (const node of istNodes) if (sollById.has(node.id)) rows.push(...positionRows(node, context))
  }

  const sollContext: PositionContext = {
    state: CSV_STATES.soll,
    byId: sollById,
    departments: effectiveDepartments(state.soll),
    findings: findingsByNode,
    governance: groupGovernanceByNode(governance),
    describe,
  }
  for (const node of sollNodes) rows.push(...positionRows(node, sollContext))

  const poolFindings = new Map<number, string>()
  for (const finding of diff.findings) {
    if (finding.kind === 'VERBLEIB_POOL') poolFindings.set(finding.poolIndex, describe(finding))
  }
  const proposals = sollNodes.flatMap((node) => (node.suggestedOccupants ?? []).map((person) => ({ nodeId: node.id, person })))
  const pool = { istById, findings: poolFindings, proposals }
  const people = state.sollPool.map((person, index) => ({ person, index }))
  for (const { person, index } of people) if (person.transfer !== true) rows.push(poolRow(person, index, pool))
  for (const { person, index } of people) if (person.transfer === true) rows.push(poolRow(person, index, pool))

  const removedContext = istContext(CSV_STATES.removed)
  for (const node of istNodes) if (!sollById.has(node.id)) rows.push(...positionRows(node, removedContext))

  return csvDocument(CSV_COLUMNS, rows)
}

// ---------------------------------------------------------------------------------------------------------------------
// TOM-Bilanz

/**
 * TOM-Bilanz als CSV: je Funktionsblock IST-FTE, IST-Köpfe, Verbleib, Übergang (§ 613a BGB), Abbau, Aufbau, die noch nicht
 * zugeordneten FTE, die Quell-Stellen und die Begründung, dazu eine Summenzeile.
 *
 * @param summary Bilanz zu genau diesen Funktionsblöcken (`summarizeTom`), mit Köpfen, wenn `heads` mit angegeben wurde
 * @param heads IST-Köpfe je Funktionsblock (`capabilityHeads`); ohne Angabe bleibt die Spalte leer
 */
export function exportTomToCsv(
  capabilities: readonly TomCapability[],
  summary: TomSummary,
  heads?: ReadonlyMap<string, CapabilityHeads>,
): string {
  const rows = capabilities.map((capability) => {
    const known = heads?.get(capability.id)
    return line([
      text(capability.id),
      text(capability.name),
      text(capability.department),
      text(capability.location),
      fte(capability.istFte),
      known === undefined ? '' : String(known.istHeads),
      fte(capability.sollKeepFte),
      fte(capability.sollTransferFte),
      fte(capability.sollCutFte),
      fte(capability.sollNewFte),
      fte(capabilityDifference(capability)),
      text(capability.sourceNodeIds.join(', ')),
      text(capability.rationale),
    ])
  })
  rows.push(
    line([
      '',
      text('Summe'),
      '',
      '',
      fte(summary.istFte),
      summary.istHeads === undefined ? '' : String(summary.istHeads),
      fte(summary.keepFte),
      fte(summary.transferFte),
      fte(summary.cutFte),
      fte(summary.newFte),
      fte(summary.differenceFte),
      '',
      '',
    ]),
  )
  return csvDocument(TOM_CSV_COLUMNS, rows)
}

/** Dateiname: BR-OrgBoard_Daten_<Titel>_<Datum>.csv bzw. BR-OrgBoard_TOM_<Titel>_<Datum>.csv */
export function csvFileName(kind: 'daten' | 'tom', meta: MeetingMeta, createdAt: string = todayIso()): string {
  const date = ISO_DATE.test(meta.meetingDate) ? meta.meetingDate : createdAt
  return `BR-OrgBoard_${kind === 'tom' ? 'TOM' : 'Daten'}_${fileNameSlug(meta.title) || 'Reorganisation'}_${date}.csv`
}
