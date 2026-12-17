import { Document, isMap, isSeq, parse } from 'yaml'
import type {
  BrDecision,
  DiffResult,
  EmployeeNode,
  MeetingMeta,
  OrgTree,
  PoolPerson,
  PositionOccupant,
  TomCapability,
  TransferConsent,
} from '../types.ts'
import { displayName, isValidIsoDate, isVacant, normalizeLocation } from './betrvg.ts'
import type { CockpitBlock } from './cockpitDocument.ts'
import { readDecision, type DecidedStatus, type DecisionMap } from './decisions.ts'
import { managerLabel, type NodeIndex } from './findingText.ts'
import { FTE_MAX, FTE_MIN, formatFte, isValidFte, normalizeFte, roundFte } from './fte.ts'
import { SEVERITY_LABELS } from './governanceCheck.ts'
import { hasOccupantIdentity } from './occupancy.ts'
import {
  CASE_FIELDS,
  CONSENT_COLUMNS,
  DOCUMENT_TEXT,
  DOCUMENT_TITLE,
  ISO_DATE,
  SECTION_TITLES,
  SPAN_COLUMNS,
  VACANCY_COLUMNS,
  buildMeetingDocument,
  governanceIntroText,
  tomColumns,
  tomIntroText,
  tomUnbalancedText,
  type DocumentOptions,
  type MeetingDocument,
  type PositionRef,
} from './meetingDocument.ts'
import { STRUCTURE_ROLES, parseStructureRole } from './structureRole.ts'
import { buildTree, toRecords, type NodeRecord } from './treeEdit.ts'
import { demandOf, tsaFteOf } from './tsa.ts'
import { MAX_FILE_TSA_MONTHS, ownTsaMonths } from './tsaFields.ts'

export type ExportOptions = DocumentOptions

export interface ImportedBoard {
  meta: MeetingMeta
  ist: OrgTree
  soll: OrgTree
  /** Mitarbeiter-Pool des SOLL; leer, wenn die Datei keinen `soll_pool` enthält */
  sollPool: PoolPerson[]
  /** Funktionsblöcke des TOM; leer, wenn die Datei kein `tom` enthält */
  tom: TomCapability[]
  /** Beschlüsse des Betriebsrats zu den § 99-Maßnahmen; fehlt, wenn die Datei keine `beschluesse` enthält */
  decisions?: DecisionMap
}

/** Maskiert Zeichen, die Markdown als Formatierung, Tabellenspalte oder HTML deuten würde. */
function esc(text: string): string {
  return text.replace(/\s*\r?\n\s*/g, ' ').replace(/[\\`*_[\]<>|~]/g, '\\$&')
}

function position(ref: PositionRef): string {
  return `**${esc(ref.id)}** ${esc(ref.description)}`
}

function tableRow(cells: readonly (string | number)[]): string {
  return `| ${cells.join(' | ')} |`
}

function occupantToYaml(person: PositionOccupant) {
  return {
    name: person.name,
    ...(person.personnelNumber ? { personalnummer: person.personnelNumber } : {}),
    fte: person.fte,
    intern: person.isInternal,
  }
}

function recordToYaml(record: NodeRecord) {
  return {
    id: record.id,
    name: record.name,
    // Nur gesetzte Personalnummern aufnehmen: Dateien ohne sie bleiben unverändert und mit älteren Ständen vergleichbar.
    ...(record.personnelNumber ? { personalnummer: record.personnelNumber } : {}),
    titel: record.title,
    // Ebenso die Strukturrolle: Fehlt sie, wird sie beim Prüfen aus dem Titel abgeleitet.
    ...(record.structureRole ? { strukturrolle: record.structureRole } : {}),
    // Stelle einer/eines leitenden Angestellten (§ 5 Abs. 3 BetrVG): nur, wenn gekennzeichnet.
    ...(record.isExecutive ? { leitend: true } : {}),
    // Ebenso der Stellenanteil: Er steht nur bei Teilzeitstellen im Frontmatter.
    ...(record.fte !== undefined ? { fte: record.fte } : {}),
    // Die Kapazität der Stelle steht nur, wenn sie vom Anteil der einen Person bzw. vom Standard 1,0 abweicht.
    ...(record.positionCapacity !== undefined ? { kapazitaet: record.positionCapacity } : {}),
    grade: record.grade,
    standort: record.location,
    abteilung: record.department,
    intern: record.isInternal,
    manager: record.managerId,
    // Mehrere Personen auf einer Stelle (n:1) stehen unter „besetzungen“; bei einer Person bleibt das kompakte Format.
    ...(record.occupants ? { besetzungen: record.occupants.map(occupantToYaml) } : {}),
    // Besetzungsvorschläge (§ 613a-Zuordnung) stehen nur an Stellen, die einen haben.
    ...(record.suggestedOccupants ? { vorschlag: record.suggestedOccupants.map(occupantToYaml) } : {}),
  }
}

function capabilityToYaml(capability: TomCapability) {
  const tsaFte = tsaFteOf(capability)
  const tsaMonths = ownTsaMonths(capability)
  const demand = demandOf(capability)
  return {
    id: capability.id,
    name: capability.name,
    abteilung: capability.department,
    standort: capability.location,
    grade: capability.targetGrade,
    ist_fte: capability.istFte,
    verbleib_fte: capability.sollKeepFte,
    // TSA und Mindestbedarf stehen nur, wenn sie erfasst sind: Dateien ohne sie bleiben unverändert.
    ...(tsaFte > 0 ? { tsa_fte: tsaFte } : {}),
    ...(tsaMonths === undefined ? {} : { tsa_laufzeit_monate: tsaMonths }),
    uebergang_fte: capability.sollTransferFte,
    abbau_fte: capability.sollCutFte,
    aufbau_fte: capability.sollNewFte,
    ...(demand === undefined ? {} : { mindestbedarf_fte: demand }),
    // Die Stellen des IST, aus denen der Funktionsblock besteht (leer bei einem von Hand angelegten Block).
    stellen: capability.sourceNodeIds,
    begruendung: capability.rationale,
  }
}

/** Schreibweise des Stands der Unterrichtung im Frontmatter; „offen“ ist der Standard und steht nicht in der Datei. */
const CONSENT_YAML: Readonly<Record<Exclude<TransferConsent, 'pending'>, string>> = {
  no_objection: 'kein_widerspruch',
  consented: 'zugestimmt',
}

/** Schreibweise des Stands eines Beschlusses im Frontmatter (`beschluesse`); „offen“ steht nicht in der Datei. */
const DECISION_YAML: Readonly<Record<DecidedStatus, string>> = {
  approved: 'zugestimmt',
  rejected: 'verweigert',
  postponed: 'vertagt',
}

const DECISION_FROM_YAML = new Map<string, DecidedStatus>(
  (Object.entries(DECISION_YAML) as [DecidedStatus, string][]).map(([status, word]) => [word, status]),
)

function decisionToYaml(key: string, decision: BrDecision) {
  const note = decision.note?.trim() ?? ''
  return {
    schluessel: key,
    status: DECISION_YAML[decision.status as DecidedStatus],
    ...(decision.reasonNos && decision.reasonNos.length > 0 ? { gruende: decision.reasonNos } : {}),
    ...(decision.extensionUntil ? { frist: decision.extensionUntil } : {}),
    ...(note === '' ? {} : { notiz: note }),
  }
}

function poolToYaml(person: PoolPerson) {
  return {
    // „stelle“ ist die bisherige Stelle der Person; alle Angaben sind eine Momentaufnahme.
    stelle: person.oldNodeId,
    name: person.name,
    ...(person.personnelNumber ? { personalnummer: person.personnelNumber } : {}),
    titel: person.oldTitle,
    grade: person.oldGrade,
    standort: person.oldLocation,
    abteilung: person.oldDepartment,
    intern: person.isInternal,
    // Nur gesetzte Angaben: Pools ohne Teilzeit, Hinweis und Übergang bleiben unverändert und mit älteren Ständen vergleichbar.
    ...(person.fte !== undefined ? { fte: person.fte } : {}),
    ...(person.note ? { notiz: person.note } : {}),
    ...(person.transfer ? { uebergang: true } : {}),
    ...(person.transferConsent && person.transferConsent !== 'pending'
      ? { uebergang_status: CONSENT_YAML[person.transferConsent] }
      : {}),
    ...(person.transfer && person.transferNoticeDate && isValidIsoDate(person.transferNoticeDate)
      ? { unterrichtet_am: person.transferNoticeDate }
      : {}),
    ...(person.objected613a ? { widerspruch_613a: true } : {}),
    ...(person.suggestedTargetId ? { zielstelle: person.suggestedTargetId } : {}),
  }
}

function renderFrontmatter(document: MeetingDocument): string {
  const { meta, oldById, newById } = document
  const manager = (node: EmployeeNode | undefined, index: NodeIndex) =>
    node && node.managerId !== null ? managerLabel(node.managerId, index) : null
  const pool = document.diff.pool
  const decided = Object.entries(document.decisions)
    .filter(([, decision]) => decision.status !== 'open')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))

  const frontmatter = new Document({
    titel: meta.title,
    fachbereich: meta.division,
    sitzungsdatum: meta.meetingDate,
    top: meta.agendaItem,
    // Nur beim Übergangsmandat (§ 21a BetrVG): Dateien ohne die Angabe bleiben unverändert.
    ...(meta.transitionMandate ? { uebergangsmandat: true } : {}),
    // Ebenso die Angaben zur Frist nach § 99 Abs. 3 BetrVG: nur mit Eingang bzw. bei unvollständiger Unterrichtung.
    ...(meta.hearingReceivedDate && isValidIsoDate(meta.hearingReceivedDate)
      ? { unterrichtung_am: meta.hearingReceivedDate }
      : {}),
    ...(meta.hearingComplete === false ? { unterrichtung_vollstaendig: false } : {}),
    // Ebenso Stichtag des Betriebsübergangs und die Vermerke zum Übergangsmandat (§ 21a BetrVG): nur, wenn sie gesetzt sind.
    ...(meta.transferDate && isValidIsoDate(meta.transferDate) ? { stichtag: meta.transferDate } : {}),
    ...(meta.electionCommitteeAppointed ? { wahlvorstand_bestellt: true } : {}),
    ...(meta.mandateExtended ? { mandat_verlaengert: true } : {}),
    datum: document.createdAt,
    format_version: 1,
    anzahl_gesamt: document.diff.summary.positionsNew,
    br_relevant: document.diff.summary.brRelevantNew,
    stellen_diff: document.entries.map(({ finding, node, text }) => ({
      id: node.id,
      name: displayName(node),
      stelle: node.title,
      standort: node.location,
      alt_manager: manager(oldById.get(node.id), oldById),
      neu_manager: manager(newById.get(node.id), newById),
      massnahme: finding.kind,
      begruendung: text.reason,
      br_zustaendig: finding.brRelevant,
    })),
    ist: toRecords(document.oldTree).map(recordToYaml),
    soll: toRecords(document.newTree).map(recordToYaml),
    // Nur mit Personen im Pool: Dateien ohne Pool bleiben unverändert und mit älteren Ständen vergleichbar.
    ...(pool.length > 0 ? { soll_pool: pool.map(poolToYaml) } : {}),
    // Ebenso das TOM: Ohne Funktionsblöcke bleibt das Frontmatter unverändert.
    ...(document.tom ? { tom: document.tom.capabilities.map(capabilityToYaml) } : {}),
    // Ebenso die Beschlüsse zu den § 99-Maßnahmen: Ohne gefasste Beschlüsse bleibt das Frontmatter unverändert.
    ...(decided.length > 0 ? { beschluesse: decided.map(([key, decision]) => decisionToYaml(key, decision)) } : {}),
  })

  // Eine Zeile je Stelle bzw. Person hält das Frontmatter kompakt und Git-Diffs lesbar.
  for (const key of ['ist', 'soll', 'soll_pool', 'tom', 'beschluesse']) {
    const list = frontmatter.get(key)
    if (isSeq(list)) {
      for (const item of list.items) if (isMap(item)) item.flow = true
    }
  }
  return `---\n${frontmatter.toString({ lineWidth: 0 })}---`
}

function renderHeader(document: MeetingDocument): string[] {
  return [
    `# ${DOCUMENT_TITLE}: ${esc(document.subject)}`,
    '',
    ...document.header.map(({ label, value }) => `- **${label}:** ${esc(value)}`),
  ]
}

function renderSummary(document: MeetingDocument): string[] {
  const lines = [
    `## ${SECTION_TITLES.summary}`,
    '',
    `*${DOCUMENT_TEXT.summaryIntro}*`,
    '',
    ...document.summary.map(({ label, value }) => `- **${label}:** ${value}`),
  ]
  // Warnkasten als Zitatblock; die HTML-Fassungen setzen ihn rot ab (index.css, markdownHtml.ts).
  if (document.obsConflicts.length > 0) {
    lines.push('', `> **${DOCUMENT_TEXT.obsNoticeTitle}:** ${DOCUMENT_TEXT.obsNotice}`)
    for (const conflict of document.obsConflicts) lines.push('>', `> ${esc(conflict.text)}`)
  }
  return lines
}

function renderConsent(document: MeetingDocument): string[] {
  const lines = [`## ${SECTION_TITLES.consent}`, '']
  if (document.consent.length === 0) return [...lines, DOCUMENT_TEXT.consentEmpty]

  lines.push(tableRow(CONSENT_COLUMNS), tableRow(['---:', '---', '---', '---', '---', '---', ':---:', ':---:', ':---:']))
  for (const item of document.consent) {
    // Ein gefasster Beschluss kreuzt sein Feld an; ohne Beschluss bleiben alle leer.
    const mark = (status: DecidedStatus) => (item.decision?.status === status ? '[x]' : '[ ]')
    lines.push(
      tableRow([
        item.number,
        position(item.position),
        esc(item.location),
        item.measure,
        esc(item.before),
        esc(item.after),
        mark('approved'),
        mark('rejected'),
        mark('postponed'),
      ]),
    )
  }
  lines.push(
    '',
    `${DOCUMENT_TEXT.consentSeparate}; das Ergebnis der Beschlussfassung mit \`[x]\` kennzeichnen. ${DOCUMENT_TEXT.consentDeadline}`,
  )

  const field = (label: string, value: string) => `- **${label}:**${value === '' ? '' : ` ${value}`}`
  for (const item of document.consent) {
    const { decision } = item
    lines.push(
      '',
      `### Fall ${item.number}: ${esc(item.label)}`,
      '',
      `- **${CASE_FIELDS.measure}:** ${item.measure} (§ 99 BetrVG)`,
      `- **${CASE_FIELDS.location}:** ${esc(item.jurisdiction)}`,
      `- **${CASE_FIELDS.before}:** ${esc(item.before)}`,
      `- **${CASE_FIELDS.after}:** ${esc(item.after)}`,
      `- **${CASE_FIELDS.preliminary}:** ${esc(item.reason)}. ${item.assessment}`,
      ...(decision ? [field(CASE_FIELDS.outcome, esc(decision.outcome))] : []),
      field(decision?.refusalLabel ?? CASE_FIELDS.refusal, esc(decision?.refusal ?? '')),
      field(CASE_FIELDS.deadline, decision?.deadline ? esc(decision.deadline) : '__________'),
      `- **${CASE_FIELDS.vote}:** ${CASE_FIELDS.voteBlank}`,
    )
  }
  return lines
}

function renderVacancies(document: MeetingDocument): string[] {
  const lines = [`## ${SECTION_TITLES.vacancies}`, '']
  if (document.vacancies.length === 0) return [...lines, DOCUMENT_TEXT.vacanciesEmpty]

  lines.push(
    DOCUMENT_TEXT.vacanciesIntro,
    '',
    tableRow(VACANCY_COLUMNS),
    tableRow(['---:', '---', '---', '---', '---', '---', '---', ':---:', ':---:']),
  )
  for (const row of document.vacancies) {
    lines.push(
      tableRow([
        row.number,
        position(row.position),
        esc(row.location),
        esc(row.department),
        esc(row.manager),
        row.grade,
        esc(row.reason),
        '[ ] ja  [ ] nein',
        '[ ]',
      ]),
    )
  }
  return lines
}

function renderSpans(document: MeetingDocument): string[] {
  const lines = [`## ${SECTION_TITLES.spans}`, '']
  if (document.spans.length === 0) return [...lines, DOCUMENT_TEXT.spansEmpty]

  lines.push(tableRow(SPAN_COLUMNS), tableRow(['---', '---', '---:', '---:']))
  for (const row of document.spans) {
    lines.push(tableRow([position(row.position), esc(row.location), row.previous, row.current]))
  }
  lines.push('', DOCUMENT_TEXT.spansNote)
  return lines
}

function renderHints(document: MeetingDocument): string[] {
  const lines = [`## ${SECTION_TITLES.hints}`, '']
  if (
    document.hints.length === 0 &&
    document.executive.length === 0 &&
    document.pool.length === 0 &&
    document.transferPool.length === 0
  ) {
    lines.push(DOCUMENT_TEXT.hintsEmpty)
  }
  for (const hint of document.hints) {
    lines.push(
      `- **${esc(hint.label)}** – ${hint.measure} (${esc(hint.before)} → ${esc(hint.after)}). ${hint.assessment}`,
    )
    if (hint.inquiry) lines.push(`  - [ ] ${DOCUMENT_TEXT.inquiryCheck}`)
  }

  if (document.executive.length > 0) {
    lines.push('', `### ${DOCUMENT_TEXT.executiveTitle}`, '', DOCUMENT_TEXT.executiveIntro, '')
    for (const hint of document.executive) {
      lines.push(
        `- **${esc(hint.label)}** – ${hint.measure} (${esc(hint.before)} → ${esc(hint.after)}). ${hint.assessment}`,
      )
    }
  }

  if (document.pool.length > 0) {
    lines.push('', `### ${DOCUMENT_TEXT.poolTitle}`, '')
    // Prüfhinweis als Zitatblock; die HTML-Fassungen setzen ihn gelb ab (index.css, markdownHtml.ts).
    if (document.continuedEmployment) {
      const { title, detail } = document.continuedEmployment
      lines.push(`> **${title}:** ${detail}`, '')
    }
    lines.push(DOCUMENT_TEXT.poolIntro, '')
    if (document.pool.some((hint) => hint.objection)) lines.push(DOCUMENT_TEXT.poolObjectionNote, '')
    for (const hint of document.pool) {
      lines.push(
        `- **${esc(hint.label)}** – ${hint.measure} (${esc(hint.before)} → ${esc(hint.after)}). ${hint.assessment}`,
      )
      if (hint.inquiry) lines.push(`  - [ ] ${DOCUMENT_TEXT.inquiryCheck}`)
    }
  }

  if (document.transferPool.length > 0) {
    const { title, intro } = document.transferPoolHeading
    lines.push('', `### ${title}`, '', intro, '')
    for (const hint of document.transferPool) {
      lines.push(
        `- **${esc(hint.label)}** – ${hint.measure} (${esc(hint.before)} → ${esc(hint.after)}). ${hint.assessment}`,
      )
    }
  }

  if (document.outside.length > 0) {
    lines.push('', `### ${DOCUMENT_TEXT.outsideTitle}`, '')
    for (const hint of document.outside) {
      lines.push(
        `- ${esc(hint.label)}, ${esc(hint.location)} – ${hint.measure} (${esc(hint.before)} → ${esc(hint.after)})`,
      )
    }
  }
  return lines
}

function renderGovernance(document: MeetingDocument): string[] {
  const lines = [`## ${SECTION_TITLES.governance}`, '']
  if (document.governance.length === 0) return [...lines, DOCUMENT_TEXT.governanceEmpty]

  lines.push(`*${governanceIntroText(document)}*`, '')
  for (const finding of document.governance) {
    lines.push(`- **${SEVERITY_LABELS[finding.severity]}:** ${esc(finding.text)}`)
  }
  return lines
}

/** Abschnitt „TOM- und FTE-Bilanz“; ohne Funktionsblöcke gibt es ihn nicht. Mit TSA-Kapazität im TOM kommt die Spalte „TSA-FTE“ dazu. */
function renderTom(document: MeetingDocument): string[] {
  const { tom } = document
  if (!tom) return []
  const columns = tomColumns(tom)
  const lines = [`## ${document.titles.tom}`, '', `*${tomIntroText(tom)}*`, '']
  const cells = (row: (typeof tom.rows)[number], bold = false) => {
    const mark = (text: string) => (bold ? `**${text}**` : text)
    return tableRow([
      mark(esc(row.name)),
      mark(row.istFte),
      mark(row.keepFte),
      ...(row.tsaFte === undefined ? [] : [mark(row.tsaFte)]),
      mark(row.transferFte),
      mark(row.cutFte),
      mark(row.newFte),
      esc(row.rationale),
    ])
  }
  // Name und Begründung linksbündig, alle Spalten dazwischen sind Zahlen.
  lines.push(tableRow(columns), tableRow(['---', ...columns.slice(1, -1).map(() => '---:'), '---']))
  for (const row of tom.rows) lines.push(cells(row))
  lines.push(cells(tom.total, true))
  // Prüfhinweis als Zitatblock; die HTML-Fassungen setzen ihn gelb ab (index.css, markdownHtml.ts).
  if (tom.alert) lines.push('', `> **${tom.alert.title}:** ${tom.alert.detail}`)
  if (tom.unbalanced.length > 0) {
    lines.push('', `**${tomUnbalancedText(tom)}:** ${tom.unbalanced.map(esc).join('; ')}`)
  }
  lines.push('', DOCUMENT_TEXT.tomNote)
  return lines
}

/** Zeilen eines Bausteins des Cockpit-Abschnitts, ohne die Leerzeile davor. */
function renderCockpitBlock(block: CockpitBlock): string[] {
  switch (block.kind) {
    case 'heading':
      return [`### ${esc(block.text)}`]
    case 'paragraph':
      return [
        block.style === 'note' ? `*${esc(block.text)}*` : block.style === 'strong' ? `**${esc(block.text)}**` : esc(block.text),
      ]
    case 'facts':
      return block.items.map(({ label, value }) => `- **${esc(label)}:** ${esc(value)}`)
    case 'bullets':
      return block.items.map((item) => `- ${block.checkboxes ? '[ ] ' : ''}${esc(item)}`)
    case 'warning':
      // Warnkasten als Zitatblock; die Vorschau setzt die Kästen dieses Abschnitts gelb ab (markdownHtml.ts).
      return block.items.flatMap((item, index) => (index === 0 ? [`> ${esc(item)}`] : ['>', `> ${esc(item)}`]))
    case 'table': {
      const lastRow = block.rows.length - 1
      return [
        tableRow(block.columns.map(esc)),
        tableRow(block.align.map((align) => (align === 'right' ? '---:' : align === 'center' ? ':---:' : '---'))),
        ...block.rows.map((row, index) =>
          tableRow(row.map((cell) => (block.total === true && index === lastRow && cell !== '' ? `**${esc(cell)}**` : esc(cell)))),
        ),
      ]
    }
  }
}

/** Abschnitt des Restrukturierungs-Cockpits (Bilanzen, TSA, Übergangsmandat); ohne `options.cockpit` bzw. ohne Anlass gibt es ihn nicht. */
function renderCockpit(document: MeetingDocument): string[] {
  const { cockpit } = document
  if (!cockpit) return []
  const lines = [`## ${document.titles.cockpit}`]
  for (const block of cockpit.blocks) lines.push('', ...renderCockpitBlock(block))
  return lines
}

function renderTree(document: MeetingDocument): string[] {
  const lines = [`## ${document.titles.tree}`, '', '```text', ...document.tree]
  if (document.removed.length > 0) lines.push('', DOCUMENT_TEXT.removedTitle, ...document.removed)
  lines.push(
    '```',
    '',
    'Legende: `[+]` neu · `[~]` geändert · `[-]` entfällt · `[INT]`/`[EXT]` intern/extern · `[LA]` leitende Angestellte · ' +
      '`[G…]` Grade',
  )
  return lines
}

function renderNotes(document: MeetingDocument): string[] {
  return [
    `## ${document.titles.notes}`,
    '',
    `*(${DOCUMENT_TEXT.notesHint})*`,
    '',
    '-',
    '',
    '---',
    '',
    `*${DOCUMENT_TEXT.disclaimer}*`,
  ]
}

/**
 * Erzeugt die Sitzungsunterlage: YAML-Frontmatter mit dem vollständigen Datenzustand (IST und SOLL,
 * wieder einlesbar über `importFromMeetingMarkdown`) und darunter die Beschlussvorlage.
 *
 * Grenze: Das Frontmatter hält die Daten des einen Stands (Stellen, Pool, TOM mit TSA und Mindestbedarf, Beschlüsse, Stichtag
 * und Vermerke zum Übergangsmandat). Szenarien, Perimeter und Reifegrad, Ausscheiden und die Käufer-Niederlassung speichert
 * nur das XML (`exportToXml`, Version 3). Der Abschnitt „Bilanzen & TSA-Restrukturierung“ (`options.cockpit`) ist eine Auswertung
 * dieser Daten und steht nur in der Vorlage, nicht im Frontmatter.
 */
export function exportToMeetingMarkdown(
  oldTree: OrgTree,
  newTree: OrgTree,
  diffResults: DiffResult,
  options: ExportOptions = {},
): string {
  const document = buildMeetingDocument(oldTree, newTree, diffResults, options)
  const sections = [
    renderHeader(document),
    renderSummary(document),
    renderConsent(document),
    renderVacancies(document),
    renderSpans(document),
    renderHints(document),
    renderGovernance(document),
    renderTom(document),
    renderCockpit(document),
    renderTree(document),
    renderNotes(document),
  ]
  return `${renderFrontmatter(document)}\n\n${sections
    .filter((lines) => lines.length > 0)
    .map((lines) => lines.join('\n'))
    .join('\n\n')}\n`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
}

/** Liest den optionalen Stellenanteil; Vollzeit (1,0) und eine fehlende Angabe ergeben `undefined`. */
function readFte(value: unknown, where: string): number | undefined {
  if (value === undefined || value === null || value === '') return undefined
  if (!isValidFte(value)) {
    throw new Error(`${where}: „fte“ muss eine Zahl von ${formatFte(FTE_MIN)} bis ${formatFte(FTE_MAX)} sein.`)
  }
  return normalizeFte(value)
}

/** Liest einen ausdrücklichen Anteil von 0,1 bis 1,0, auch 1,0; `fallback` bei fehlender Angabe. */
function readShare(value: unknown, where: string, field: string, fallback?: number): number | undefined {
  if (value === undefined || value === null || value === '') return fallback
  if (!isValidFte(value)) {
    throw new Error(`${where}: „${field}“ muss eine Zahl von ${formatFte(FTE_MIN)} bis ${formatFte(FTE_MAX)} sein.`)
  }
  return roundFte(value)
}

/** Liest die Besetzungen einer Stelle (n:1) bzw. ihre Besetzungsvorschläge; ältere Dateien kennen sie nicht (`undefined`). */
function readOccupants(
  value: unknown,
  where: string,
  field: 'besetzungen' | 'vorschlag' = 'besetzungen',
): PositionOccupant[] | undefined {
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value)) throw new Error(`${where}: „${field}“ muss eine Liste sein.`)
  return value.map((item, index): PositionOccupant => {
    const label = `${where}, ${field === 'besetzungen' ? 'Besetzung' : 'Besetzungsvorschlag'} ${index + 1}`
    if (!isRecord(item)) throw new Error(`${label}: kein gültiger Datensatz.`)
    const name = readString(item.name).trim()
    const personnelNumber = readString(item.personalnummer).trim()
    if (!hasOccupantIdentity({ name, personnelNumber })) throw new Error(`${label}: Name oder Personalnummer fehlt.`)
    return {
      name,
      ...(personnelNumber === '' ? {} : { personnelNumber }),
      fte: readShare(item.fte, label, 'fte', FTE_MAX)!,
      isInternal: item.intern !== false,
    }
  })
}

function readTree(value: unknown, key: string): OrgTree {
  if (!Array.isArray(value)) throw new Error(`Im Frontmatter fehlt der Abschnitt „${key}“.`)
  const records = value.map((item, index): NodeRecord => {
    if (!isRecord(item)) throw new Error(`Abschnitt „${key}“, Eintrag ${index + 1}: kein gültiger Datensatz.`)
    const grade = item.grade ?? null
    if (grade !== null && typeof grade !== 'number') {
      throw new Error(`Abschnitt „${key}“, Eintrag ${index + 1}: „grade“ muss eine Zahl oder leer sein.`)
    }
    const manager = readString(item.manager)
    const personnelNumber = readString(item.personalnummer).trim()
    // Ältere Dateien kennen das Feld nicht; „automatisch“ und eine leere Angabe bedeuten ebenfalls: nicht gesetzt.
    const structureRole = parseStructureRole(readString(item.strukturrolle))
    if (structureRole === undefined) {
      throw new Error(
        `Abschnitt „${key}“, Eintrag ${index + 1}: „strukturrolle“ muss leer oder eine der Rollen ` +
          `${STRUCTURE_ROLES.join(', ')} sein.`,
      )
    }
    const fte = readFte(item.fte, `Abschnitt „${key}“, Eintrag ${index + 1}`)
    const positionCapacity = readShare(item.kapazitaet, `Abschnitt „${key}“, Eintrag ${index + 1}`, 'kapazitaet')
    const occupants = readOccupants(item.besetzungen, `Abschnitt „${key}“, Eintrag ${index + 1}`)
    const suggestedOccupants = readOccupants(item.vorschlag, `Abschnitt „${key}“, Eintrag ${index + 1}`, 'vorschlag')
    return {
      id: readString(item.id),
      name: readString(item.name),
      ...(personnelNumber === '' ? {} : { personnelNumber }),
      title: readString(item.titel),
      ...(structureRole === null ? {} : { structureRole }),
      ...(item.leitend === true ? { isExecutive: true } : {}),
      ...(fte === undefined ? {} : { fte }),
      ...(positionCapacity === undefined ? {} : { positionCapacity }),
      ...(occupants === undefined ? {} : { occupants }),
      ...(suggestedOccupants === undefined ? {} : { suggestedOccupants }),
      grade,
      location: readString(item.standort),
      department: readString(item.abteilung),
      isInternal: item.intern !== false,
      managerId: manager === '' ? null : manager,
    }
  })
  const { tree, issues } = buildTree(records)
  if (issues.length > 0) {
    const details = issues.map((issue) => `Eintrag ${issue.index + 1}: ${issue.message}`).join(' ')
    throw new Error(`Abschnitt „${key}“ ist fehlerhaft. ${details}`)
  }
  return tree
}

/** Gültige Angaben zum Stand der Unterrichtung im Frontmatter (siehe `CONSENT_YAML`). */
const CONSENT_FROM_YAML = new Map<string, TransferConsent>([
  ['offen', 'pending'],
  ['kein_widerspruch', 'no_objection'],
  ['zugestimmt', 'consented'],
])

/** Liest den optionalen Mitarbeiter-Pool; ältere Dateien ohne `soll_pool` haben einen leeren Pool. */
function readPool(value: unknown): PoolPerson[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new Error('Im Frontmatter ist „soll_pool“ keine Liste.')
  return value.map((item, index): PoolPerson => {
    const where = `Abschnitt „soll_pool“, Eintrag ${index + 1}`
    if (!isRecord(item)) throw new Error(`${where}: kein gültiger Datensatz.`)
    const grade = item.grade ?? null
    if (grade !== null && typeof grade !== 'number') {
      throw new Error(`${where}: „grade“ muss eine Zahl oder leer sein.`)
    }
    const name = readString(item.name).trim()
    const personnelNumber = readString(item.personalnummer).trim()
    if (isVacant({ name, personnelNumber })) throw new Error(`${where}: Name oder Personalnummer fehlt.`)
    const fte = readFte(item.fte, where)
    const note = readString(item.notiz).trim()
    const transfer = item.uebergang === true
    const status = readString(item.uebergang_status).trim()
    const consent = status === '' ? undefined : CONSENT_FROM_YAML.get(status)
    if (status !== '' && consent === undefined) {
      throw new Error(`${where}: „uebergang_status“ muss offen, kein_widerspruch, zugestimmt oder leer sein.`)
    }
    const suggestedTargetId = readString(item.zielstelle).trim()
    // Ein ungültiges Datum wird überlesen (wie `unterrichtung_am` der Sitzungsdaten).
    const noticeDate = readString(item.unterrichtet_am).trim()
    return {
      oldNodeId: readString(item.stelle).trim(),
      name,
      ...(personnelNumber === '' ? {} : { personnelNumber }),
      oldTitle: readString(item.titel),
      oldGrade: grade,
      oldLocation: normalizeLocation(readString(item.standort)),
      oldDepartment: readString(item.abteilung),
      isInternal: item.intern !== false,
      ...(fte === undefined ? {} : { fte }),
      ...(note === '' ? {} : { note }),
      // Stand, Unterrichtung und Zielstelle gehören zu Pool 2, ein Widerspruch (§ 613a Abs. 6 BGB) zu Pool 1.
      ...(transfer ? { transfer: true } : {}),
      ...(transfer && consent !== undefined && consent !== 'pending' ? { transferConsent: consent } : {}),
      ...(transfer && isValidIsoDate(noticeDate) ? { transferNoticeDate: noticeDate } : {}),
      ...(!transfer && item.widerspruch_613a === true ? { objected613a: true } : {}),
      ...(transfer && suggestedTargetId !== '' ? { suggestedTargetId } : {}),
    }
  })
}

/** Liest die optionalen Beschlüsse; ältere Dateien ohne `beschluesse` haben keine (`undefined`). */
function readDecisions(value: unknown): DecisionMap | undefined {
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value)) throw new Error('Im Frontmatter ist „beschluesse“ keine Liste.')
  const decisions = new Map<string, BrDecision>()
  value.forEach((item, index) => {
    const where = `Abschnitt „beschluesse“, Eintrag ${index + 1}`
    if (!isRecord(item)) throw new Error(`${where}: kein gültiger Datensatz.`)
    const key = readString(item.schluessel).trim()
    if (key === '') throw new Error(`${where}: „schluessel“ fehlt.`)
    if (decisions.has(key)) throw new Error(`${where}: Schlüssel „${key}“ ist doppelt vergeben.`)
    const reasons = item.gruende ?? []
    if (!Array.isArray(reasons)) throw new Error(`${where}: „gruende“ muss eine Liste sein.`)
    decisions.set(
      key,
      readDecision(
        {
          status: readString(item.status).trim(),
          reasons,
          extensionUntil: readString(item.frist).trim(),
          note: readString(item.notiz),
        },
        where,
        (word) => DECISION_FROM_YAML.get(word),
        'zugestimmt, verweigert oder vertagt',
      ),
    )
  })
  return decisions.size > 0 ? Object.fromEntries(decisions) : undefined
}

/** Liest eine Menge in FTE aus dem Frontmatter: 0 oder mehr, auf zwei Nachkommastellen gerundet; fehlend = 0. */
function readAmount(value: unknown, where: string, key: string): number {
  if (value === undefined || value === null || value === '') return 0
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1_000_000) {
    throw new Error(`${where}: „${key}“ muss eine Zahl von 0 bis 1000000 sein.`)
  }
  return roundFte(value)
}

/** Liest eine Menge in FTE, die nur gilt, wenn sie erfasst ist (TSA, Mindestbedarf): fehlend = `undefined`. */
function readOptionalAmount(value: unknown, where: string, key: string): number | undefined {
  return value === undefined || value === null || value === '' ? undefined : readAmount(value, where, key)
}

/** Liest die Laufzeit des TSA: ganze Monate von 1 bis zur Obergrenze; fehlend = `undefined`. */
function readMonths(value: unknown, where: string, key: string): number | undefined {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > MAX_FILE_TSA_MONTHS) {
    throw new Error(`${where}: „${key}“ muss eine ganze Zahl von 1 bis ${MAX_FILE_TSA_MONTHS} sein (Monate).`)
  }
  return value
}

/**
 * Liest das optionale TOM; ältere Dateien ohne `tom` haben keine Funktionsblöcke. TSA, Laufzeit und Mindestbedarf stehen nur,
 * wenn die Datei sie nennt (`tsa_fte`, `tsa_laufzeit_monate`, `mindestbedarf_fte`); ein TSA von 0 gilt als nicht gesetzt.
 */
function readTom(value: unknown): TomCapability[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new Error('Im Frontmatter ist „tom“ keine Liste.')
  const ids = new Set<string>()
  return value.map((item, index): TomCapability => {
    const where = `Abschnitt „tom“, Eintrag ${index + 1}`
    if (!isRecord(item)) throw new Error(`${where}: kein gültiger Datensatz.`)
    const id = readString(item.id).trim()
    if (id === '') throw new Error(`${where}: „id“ fehlt.`)
    if (ids.has(id)) throw new Error(`${where}: Kennung „${id}“ ist doppelt vergeben.`)
    ids.add(id)
    const grade = item.grade ?? null
    if (grade !== null && typeof grade !== 'number') {
      throw new Error(`${where}: „grade“ muss eine Zahl oder leer sein.`)
    }
    const sources = item.stellen ?? []
    if (!Array.isArray(sources)) throw new Error(`${where}: „stellen“ muss eine Liste sein.`)
    const tsaFte = readOptionalAmount(item.tsa_fte, where, 'tsa_fte')
    const tsaDurationMonths = readMonths(item.tsa_laufzeit_monate, where, 'tsa_laufzeit_monate')
    const operationalDemandFte = readOptionalAmount(item.mindestbedarf_fte, where, 'mindestbedarf_fte')
    return {
      id,
      name: readString(item.name),
      department: readString(item.abteilung),
      location: normalizeLocation(readString(item.standort)),
      targetGrade: grade,
      istFte: readAmount(item.ist_fte, where, 'ist_fte'),
      sollKeepFte: readAmount(item.verbleib_fte, where, 'verbleib_fte'),
      sollTransferFte: readAmount(item.uebergang_fte, where, 'uebergang_fte'),
      sollCutFte: readAmount(item.abbau_fte, where, 'abbau_fte'),
      sollNewFte: readAmount(item.aufbau_fte, where, 'aufbau_fte'),
      ...(tsaFte !== undefined && tsaFte > 0 ? { tsaFte } : {}),
      ...(tsaDurationMonths === undefined ? {} : { tsaDurationMonths }),
      ...(operationalDemandFte === undefined ? {} : { operationalDemandFte }),
      sourceNodeIds: sources.map((source) => readString(source).trim()).filter((source) => source !== ''),
      rationale: readString(item.begruendung),
    }
  })
}

/** Liest eine mit `exportToMeetingMarkdown` erzeugte Datei wieder ein. Wirft einen Error mit deutscher Meldung. */
export function importFromMeetingMarkdown(markdown: string): ImportedBoard {
  const match = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(markdown)
  if (!match) {
    throw new Error('Die Datei enthält kein YAML-Frontmatter. Bitte eine mit BR-OrgBoard erzeugte Vorlage wählen.')
  }
  let data: unknown
  try {
    data = parse(match[1])
  } catch (error) {
    throw new Error(`Das YAML-Frontmatter ist nicht lesbar: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (!isRecord(data)) throw new Error('Das YAML-Frontmatter enthält keine Daten.')

  const meetingDate = readString(data.sitzungsdatum)
  const hearingReceived = readString(data.unterrichtung_am)
  const transferDate = readString(data.stichtag)
  const decisions = readDecisions(data.beschluesse)
  return {
    meta: {
      title: readString(data.titel),
      division: readString(data.fachbereich),
      meetingDate: ISO_DATE.test(meetingDate) ? meetingDate : '',
      agendaItem: readString(data.top),
      ...(data.uebergangsmandat === true ? { transitionMandate: true } : {}),
      ...(isValidIsoDate(hearingReceived) ? { hearingReceivedDate: hearingReceived } : {}),
      ...(data.unterrichtung_vollstaendig === false ? { hearingComplete: false } : {}),
      ...(isValidIsoDate(transferDate) ? { transferDate } : {}),
      ...(data.wahlvorstand_bestellt === true ? { electionCommitteeAppointed: true } : {}),
      ...(data.mandat_verlaengert === true ? { mandateExtended: true } : {}),
    },
    ist: readTree(data.ist, 'ist'),
    soll: readTree(data.soll, 'soll'),
    sollPool: readPool(data.soll_pool),
    tom: readTom(data.tom),
    ...(decisions === undefined ? {} : { decisions }),
  }
}
