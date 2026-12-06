import { Document, isMap, isSeq, parse } from 'yaml'
import type { DiffResult, EmployeeNode, MeetingMeta, OrgTree, PoolPerson } from '../types.ts'
import { displayName, isVacant, normalizeLocation } from './betrvg.ts'
import { managerLabel, type NodeIndex } from './findingText.ts'
import { SEVERITY_LABELS } from './governanceCheck.ts'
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
  type DocumentOptions,
  type MeetingDocument,
  type PositionRef,
} from './meetingDocument.ts'
import { STRUCTURE_ROLES, parseStructureRole } from './structureRole.ts'
import { buildTree, toRecords, type NodeRecord } from './treeEdit.ts'

export type ExportOptions = DocumentOptions

export interface ImportedBoard {
  meta: MeetingMeta
  ist: OrgTree
  soll: OrgTree
  /** Mitarbeiter-Pool des SOLL; leer, wenn die Datei keinen `soll_pool` enthält */
  sollPool: PoolPerson[]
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

function recordToYaml(record: NodeRecord) {
  return {
    id: record.id,
    name: record.name,
    // Nur gesetzte Personalnummern aufnehmen: Dateien ohne sie bleiben unverändert und mit älteren Ständen vergleichbar.
    ...(record.personnelNumber ? { personalnummer: record.personnelNumber } : {}),
    titel: record.title,
    // Ebenso die Strukturrolle: Fehlt sie, wird sie beim Prüfen aus dem Titel abgeleitet.
    ...(record.structureRole ? { strukturrolle: record.structureRole } : {}),
    grade: record.grade,
    standort: record.location,
    abteilung: record.department,
    intern: record.isInternal,
    manager: record.managerId,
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
  }
}

function renderFrontmatter(document: MeetingDocument): string {
  const { meta, oldById, newById } = document
  const manager = (node: EmployeeNode | undefined, index: NodeIndex) =>
    node && node.managerId !== null ? managerLabel(node.managerId, index) : null
  const pool = document.diff.pool

  const frontmatter = new Document({
    titel: meta.title,
    fachbereich: meta.division,
    sitzungsdatum: meta.meetingDate,
    top: meta.agendaItem,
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
  })

  // Eine Zeile je Stelle bzw. Person hält das Frontmatter kompakt und Git-Diffs lesbar.
  for (const key of ['ist', 'soll', 'soll_pool']) {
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
    lines.push(
      tableRow([
        item.number,
        position(item.position),
        esc(item.location),
        item.measure,
        esc(item.before),
        esc(item.after),
        '[ ]',
        '[ ]',
        '[ ]',
      ]),
    )
  }
  lines.push(
    '',
    `${DOCUMENT_TEXT.consentSeparate}; das Ergebnis der Beschlussfassung mit \`[x]\` kennzeichnen. ${DOCUMENT_TEXT.consentDeadline}`,
  )

  for (const item of document.consent) {
    lines.push(
      '',
      `### Fall ${item.number}: ${esc(item.label)}`,
      '',
      `- **${CASE_FIELDS.measure}:** ${item.measure} (§ 99 BetrVG)`,
      `- **${CASE_FIELDS.location}:** ${esc(item.jurisdiction)}`,
      `- **${CASE_FIELDS.before}:** ${esc(item.before)}`,
      `- **${CASE_FIELDS.after}:** ${esc(item.after)}`,
      `- **${CASE_FIELDS.preliminary}:** ${esc(item.reason)}. ${item.assessment}`,
      `- **${CASE_FIELDS.refusal}:**`,
      `- **${CASE_FIELDS.deadline}:** __________`,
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
  if (document.hints.length === 0 && document.pool.length === 0) lines.push(DOCUMENT_TEXT.hintsEmpty)
  for (const hint of document.hints) {
    lines.push(
      `- **${esc(hint.label)}** – ${hint.measure} (${esc(hint.before)} → ${esc(hint.after)}). ${hint.assessment}`,
    )
    if (hint.inquiry) lines.push(`  - [ ] ${DOCUMENT_TEXT.inquiryCheck}`)
  }

  if (document.pool.length > 0) {
    lines.push('', `### ${DOCUMENT_TEXT.poolTitle}`, '')
    // Prüfhinweis als Zitatblock; die HTML-Fassungen setzen ihn gelb ab (index.css, markdownHtml.ts).
    if (document.continuedEmployment) {
      const { title, detail } = document.continuedEmployment
      lines.push(`> **${title}:** ${detail}`, '')
    }
    lines.push(DOCUMENT_TEXT.poolIntro, '')
    for (const hint of document.pool) {
      lines.push(
        `- **${esc(hint.label)}** – ${hint.measure} (${esc(hint.before)} → ${esc(hint.after)}). ${hint.assessment}`,
      )
      if (hint.inquiry) lines.push(`  - [ ] ${DOCUMENT_TEXT.inquiryCheck}`)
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

  lines.push(`*${DOCUMENT_TEXT.governanceIntro}*`, '')
  for (const finding of document.governance) {
    lines.push(`- **${SEVERITY_LABELS[finding.severity]}:** ${esc(finding.text)}`)
  }
  return lines
}

function renderTree(document: MeetingDocument): string[] {
  const lines = [`## ${SECTION_TITLES.tree}`, '', '```text', ...document.tree]
  if (document.removed.length > 0) lines.push('', DOCUMENT_TEXT.removedTitle, ...document.removed)
  lines.push('```', '', 'Legende: `[+]` neu · `[~]` geändert · `[-]` entfällt · `[INT]`/`[EXT]` intern/extern · `[G…]` Grade')
  return lines
}

function renderNotes(): string[] {
  return [
    `## ${SECTION_TITLES.notes}`,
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
    renderTree(document),
    renderNotes(),
  ]
  return `${renderFrontmatter(document)}\n\n${sections.map((lines) => lines.join('\n')).join('\n\n')}\n`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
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
    return {
      id: readString(item.id),
      name: readString(item.name),
      ...(personnelNumber === '' ? {} : { personnelNumber }),
      title: readString(item.titel),
      ...(structureRole === null ? {} : { structureRole }),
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
    return {
      oldNodeId: readString(item.stelle).trim(),
      name,
      ...(personnelNumber === '' ? {} : { personnelNumber }),
      oldTitle: readString(item.titel),
      oldGrade: grade,
      oldLocation: normalizeLocation(readString(item.standort)),
      oldDepartment: readString(item.abteilung),
      isInternal: item.intern !== false,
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
  return {
    meta: {
      title: readString(data.titel),
      division: readString(data.fachbereich),
      meetingDate: ISO_DATE.test(meetingDate) ? meetingDate : '',
      agendaItem: readString(data.top),
    },
    ist: readTree(data.ist, 'ist'),
    soll: readTree(data.soll, 'soll'),
    sollPool: readPool(data.soll_pool),
  }
}
