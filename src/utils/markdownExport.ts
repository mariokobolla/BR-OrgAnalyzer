import { Document, isMap, isSeq, parse } from 'yaml'
import type { DiffFinding, DiffResult, EmployeeNode, MeetingMeta, OrgTree } from '../types.ts'
import { BR_LOCATIONS, CONSENT_KINDS, MAX_DIRECT_REPORTS, groupFindingsByNode, isVacant } from './betrvg.ts'
import {
  describeFinding,
  formatLocation,
  managerLabel,
  nodeLabel,
  type FindingText,
  type NodeIndex,
} from './findingText.ts'
import { effectiveDepartments, flattenTree, indexTree } from './tree.ts'
import { buildTree, toRecords, type NodeRecord } from './treeEdit.ts'

export interface ExportOptions {
  meta?: Partial<MeetingMeta>
  /** Erstellungsdatum als ISO-Datum (JJJJ-MM-TT); Standard: heute */
  createdAt?: string
}

export interface ImportedBoard {
  meta: MeetingMeta
  ist: OrgTree
  soll: OrgTree
}

interface Entry {
  finding: DiffFinding
  /** Stelle im SOLL, bei entfallenen Stellen im IST */
  node: EmployeeNode
  text: FindingText
}

interface ExportContext {
  meta: MeetingMeta
  createdAt: string
  oldTree: OrgTree
  newTree: OrgTree
  diff: DiffResult
  oldById: NodeIndex
  newById: NodeIndex
  newDepartments: Map<string, string>
  entries: Entry[]
  consent: Entry[]
  vacancies: Entry[]
  spans: Entry[]
  others: Entry[]
  outside: Entry[]
}

export const EMPTY_META: MeetingMeta = { title: '', division: '', meetingDate: '', agendaItem: '' }

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

export function todayIso(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function formatDate(isoDate: string): string {
  const match = ISO_DATE.exec(isoDate)
  return match ? `${match[3]}.${match[2]}.${match[1]}` : isoDate
}

/** Maskiert Zeichen, die Markdown als Formatierung, Tabellenspalte oder HTML deuten würde. */
function esc(text: string): string {
  return text.replace(/\s*\r?\n\s*/g, ' ').replace(/[\\`*_[\]<>|~]/g, '\\$&')
}

function count(amount: number, singular: string, plural: string): string {
  return `${amount} ${amount === 1 ? singular : plural}`
}

function positionCell(node: EmployeeNode): string {
  const title = esc(node.title) || 'ohne Bezeichnung'
  return isVacant(node) ? `**${esc(node.id)}** ${title} (vakant)` : `**${esc(node.id)}** ${esc(node.name)}, ${title}`
}

function tableRow(cells: (string | number)[]): string {
  return `| ${cells.join(' | ')} |`
}

function createContext(oldTree: OrgTree, newTree: OrgTree, diff: DiffResult, options: ExportOptions): ExportContext {
  const oldById = indexTree(oldTree)
  const newById = indexTree(newTree)
  const entries: Entry[] = []
  for (const finding of diff.findings) {
    const node = newById.get(finding.nodeId) ?? oldById.get(finding.nodeId)
    if (node) entries.push({ finding, node, text: describeFinding(finding, oldById, newById) })
  }
  const relevant = entries.filter((entry) => entry.finding.brRelevant)
  return {
    meta: { ...EMPTY_META, ...options.meta },
    createdAt: options.createdAt ?? todayIso(),
    oldTree,
    newTree,
    diff,
    oldById,
    newById,
    newDepartments: effectiveDepartments(newTree),
    entries,
    consent: relevant.filter((entry) => CONSENT_KINDS.includes(entry.finding.kind)),
    vacancies: relevant.filter((entry) => entry.finding.kind === 'NEUE_STELLE_93'),
    spans: relevant.filter((entry) => entry.finding.kind === 'FUEHRUNGSSPANNE'),
    others: relevant.filter((entry) => entry.finding.kind === 'WEGFALL' || entry.finding.kind === 'STELLENAENDERUNG'),
    outside: entries.filter((entry) => !entry.finding.brRelevant),
  }
}

function recordToYaml(record: NodeRecord) {
  return {
    id: record.id,
    name: record.name,
    titel: record.title,
    grade: record.grade,
    standort: record.location,
    abteilung: record.department,
    intern: record.isInternal,
    manager: record.managerId,
  }
}

function renderFrontmatter(context: ExportContext): string {
  const { meta, oldById, newById } = context
  const manager = (node: EmployeeNode | undefined, index: NodeIndex) =>
    node && node.managerId !== null ? managerLabel(node.managerId, index) : null

  const document = new Document({
    titel: meta.title,
    fachbereich: meta.division,
    sitzungsdatum: meta.meetingDate,
    top: meta.agendaItem,
    datum: context.createdAt,
    format_version: 1,
    anzahl_gesamt: context.diff.summary.positionsNew,
    br_relevant: context.diff.summary.brRelevantNew,
    stellen_diff: context.entries.map(({ finding, node, text }) => ({
      id: node.id,
      name: node.name,
      stelle: node.title,
      standort: node.location,
      alt_manager: manager(oldById.get(node.id), oldById),
      neu_manager: manager(newById.get(node.id), newById),
      massnahme: finding.kind,
      begruendung: text.reason,
      br_zustaendig: finding.brRelevant,
    })),
    ist: toRecords(context.oldTree).map(recordToYaml),
    soll: toRecords(context.newTree).map(recordToYaml),
  })

  // Eine Zeile je Stelle hält das Frontmatter kompakt und Git-Diffs lesbar.
  for (const key of ['ist', 'soll']) {
    const list = document.get(key)
    if (isSeq(list)) {
      for (const item of list.items) if (isMap(item)) item.flow = true
    }
  }
  return `---\n${document.toString({ lineWidth: 0 })}---`
}

function renderHeader(context: ExportContext): string[] {
  const { meta } = context
  return [
    `# BR-Beschlussvorlage: ${esc(meta.title) || 'Reorganisation'}`,
    '',
    `- **Fachbereich:** ${esc(meta.division) || '–'}`,
    `- **Sitzungsdatum:** ${meta.meetingDate ? formatDate(meta.meetingDate) : '–'}`,
    `- **TOP:** ${esc(meta.agendaItem) || '–'}`,
    '- **Verfahren:** Mitbestimmung bei personellen Einzelmaßnahmen (§ 99 BetrVG), interne Stellenausschreibung (§ 93 BetrVG)',
    `- **Stand der Vorlage:** ${formatDate(context.createdAt)}, erstellt mit BR-OrgBoard`,
  ]
}

function renderSummary(context: ExportContext): string[] {
  const { summary } = context.diff
  const ofKind = (...kinds: DiffFinding['kind'][]) =>
    context.consent.filter((entry) => kinds.includes(entry.finding.kind)).length
  const breakdown = [
    [ofKind('VERSETZUNG_99'), 'Versetzung', 'Versetzungen'],
    [ofKind('HOEHERGRUPPIERUNG'), 'Höhergruppierung', 'Höhergruppierungen'],
    [ofKind('RUECKGRUPPIERUNG'), 'Rückgruppierung', 'Rückgruppierungen'],
    [ofKind('EINGRUPPIERUNG'), 'sonstige Ein-/Umgruppierung', 'sonstige Ein-/Umgruppierungen'],
    [ofKind('ZUGANG_99'), 'Einstellung/Zugang', 'Einstellungen/Zugänge'],
  ] as const
  const parts = breakdown.filter(([amount]) => amount > 0).map(([amount, one, many]) => count(amount, one, many))
  const consentText =
    context.consent.length === 0
      ? 'keine'
      : `${count(context.consent.length, 'Fall', 'Fälle')} (${parts.join(', ')})`
  const amount = (value: number) => (value === 0 ? 'keine' : String(value))

  return [
    '## 1. Management Summary',
    '',
    '*Automatisch ermittelt aus dem Vergleich der IST- mit der SOLL-Organisation.*',
    '',
    `- **Umfang:** ${count(summary.positionsNew, 'Stelle', 'Stellen')} im SOLL (IST: ${summary.positionsOld})`,
    `- **Zuständigkeitsbereich des Betriebsrats:** ${count(summary.brRelevantNew, 'Stelle', 'Stellen')} an den Standorten ${BR_LOCATIONS.join(', ')}`,
    `- **Zustimmungspflichtige Maßnahmen (§ 99 BetrVG):** ${consentText}`,
    `- **Neue / unbesetzte Stellen (Ausschreibung § 93 BetrVG prüfen):** ${amount(context.vacancies.length)}`,
    `- **Kritische Führungsspannen (mehr als ${MAX_DIRECT_REPORTS} direkte Mitarbeitende):** ${amount(context.spans.length)}`,
    `- **Weitere Prüfhinweise (Wegfall, geänderte Stellen):** ${amount(context.others.length)}`,
    `- **Änderungen außerhalb der BR-Zuständigkeit (nur zur Information):** ${amount(context.outside.length)}`,
  ]
}

function locationCell(entry: Entry): string {
  const { finding, node } = entry
  if (finding.kind === 'VERSETZUNG_99' && finding.oldLocation !== finding.newLocation) {
    return `${esc(finding.oldLocation)} → ${esc(finding.newLocation)}`
  }
  return esc(node.location)
}

function jurisdictionText(entry: Entry, context: ExportContext): string {
  const { node } = entry
  if (node.isBrRelevant) return `${formatLocation(node.location)} – BR-Zuständigkeit gegeben`
  const previous = context.oldById.get(node.id)
  return previous?.isBrRelevant
    ? `${formatLocation(node.location)} – BR-Zuständigkeit über den bisherigen Standort ${formatLocation(previous.location)}`
    : formatLocation(node.location)
}

function renderConsent(context: ExportContext): string[] {
  const lines = ['## 2. Zustimmungspflichtige Einzelmaßnahmen (§ 99 BetrVG)', '']
  if (context.consent.length === 0) {
    return [...lines, 'Im Zuständigkeitsbereich des Betriebsrats wurden keine zustimmungspflichtigen Maßnahmen erkannt.']
  }

  lines.push(
    tableRow(['Nr.', 'Stelle / Person', 'Standort', 'Maßnahme', 'Bisher', 'Neu', 'Zustimmung', 'Verweigerung', 'Vertagt']),
    tableRow(['---:', '---', '---', '---', '---', '---', ':---:', ':---:', ':---:']),
  )
  context.consent.forEach((entry, index) => {
    lines.push(
      tableRow([
        index + 1,
        positionCell(entry.node),
        locationCell(entry),
        entry.text.measure,
        esc(entry.text.before),
        esc(entry.text.after),
        '[ ]',
        '[ ]',
        '[ ]',
      ]),
    )
  })
  lines.push(
    '',
    'Jede Zeile ist eine eigene personelle Einzelmaßnahme; das Ergebnis der Beschlussfassung mit `[x]` kennzeichnen. ' +
      'Eine Zustimmungsverweigerung muss dem Arbeitgeber innerhalb einer Woche nach Unterrichtung schriftlich und ' +
      'unter Angabe von Gründen mitgeteilt werden, sonst gilt die Zustimmung als erteilt (§ 99 Abs. 3 BetrVG).',
  )

  context.consent.forEach((entry, index) => {
    lines.push(
      '',
      `### Fall ${index + 1}: ${esc(nodeLabel(entry.node))}`,
      '',
      `- **Maßnahme:** ${entry.text.measure} (§ 99 BetrVG)`,
      `- **Standort:** ${esc(jurisdictionText(entry, context))}`,
      `- **Bisher:** ${esc(entry.text.before)}`,
      `- **Neu:** ${esc(entry.text.after)}`,
      `- **Automatische Vorprüfung:** ${esc(entry.text.reason)}. ${entry.text.assessment}`,
      '- **Verweigerungsgrund (§ 99 Abs. 2 Nr. ___ BetrVG):**',
      '- **Fristverlängerung / nachgeforderte Unterlagen – Frist bis:** __________',
      '- **Abstimmung:** Ja ___ · Nein ___ · Enthaltung ___',
    )
  })
  return lines
}

function renderVacancies(context: ExportContext): string[] {
  const lines = ['## 3. Interne Stellenausschreibung (§ 93 BetrVG)', '']
  if (context.vacancies.length === 0) {
    return [...lines, 'Im Zuständigkeitsbereich des Betriebsrats wurden keine neuen oder unbesetzten Stellen erkannt.']
  }

  lines.push(
    'Der Betriebsrat kann verlangen, dass zu besetzende Arbeitsplätze vor ihrer Besetzung innerhalb des Betriebs ' +
      'ausgeschrieben werden (§ 93 BetrVG). Unterbleibt eine erforderliche Ausschreibung, kann er die Zustimmung zur ' +
      'Besetzung verweigern (§ 99 Abs. 2 Nr. 5 BetrVG).',
    '',
    tableRow(['Nr.', 'Stelle', 'Standort', 'Abteilung', 'Führungskraft', 'Grade', 'Anlass', 'Intern ausgeschrieben?', 'Ausschreibung verlangen']),
    tableRow(['---:', '---', '---', '---', '---', '---', '---', ':---:', ':---:']),
  )
  context.vacancies.forEach((entry, index) => {
    const { node } = entry
    lines.push(
      tableRow([
        index + 1,
        positionCell(node),
        esc(node.location),
        esc(context.newDepartments.get(node.id) ?? '') || '–',
        esc(managerLabel(node.managerId, context.newById)),
        node.grade === null ? '–' : node.grade,
        esc(entry.text.reason),
        '[ ] ja  [ ] nein',
        '[ ]',
      ]),
    )
  })
  return lines
}

function renderSpans(context: ExportContext): string[] {
  const lines = [`## 4. Kritische Führungsspannen (mehr als ${MAX_DIRECT_REPORTS} direkte Mitarbeitende)`, '']
  if (context.spans.length === 0) {
    return [...lines, `Keine Führungskraft im Zuständigkeitsbereich hat im SOLL mehr als ${MAX_DIRECT_REPORTS} direkte Mitarbeitende.`]
  }

  lines.push(
    tableRow(['Führungskraft', 'Standort', 'Direkte Mitarbeitende IST', 'Direkte Mitarbeitende SOLL']),
    tableRow(['---', '---', '---:', '---:']),
  )
  for (const { finding, node } of context.spans) {
    if (finding.kind !== 'FUEHRUNGSSPANNE') continue
    lines.push(
      tableRow([positionCell(node), esc(node.location), finding.previousDirectReports ?? '–', finding.directReports]),
    )
  }
  lines.push(
    '',
    'Auswirkungen auf Führung und Arbeitsbelastung mit dem Arbeitgeber erörtern ' +
      '(Unterrichtungs- und Beratungsrechte, §§ 90, 92 BetrVG).',
  )
  return lines
}

function renderOthers(context: ExportContext): string[] {
  const lines = ['## 5. Weitere Prüfhinweise', '']
  if (context.others.length === 0) lines.push('Keine weiteren Prüfhinweise im Zuständigkeitsbereich des Betriebsrats.')
  for (const { node, text } of context.others) {
    lines.push(
      `- **${esc(nodeLabel(node))}** – ${text.measure} (${esc(text.before)} → ${esc(text.after)}). ${text.assessment}`,
    )
  }

  if (context.outside.length > 0) {
    lines.push('', '### Änderungen außerhalb der BR-Zuständigkeit (nur zur Information)', '')
    for (const { node, text } of context.outside) {
      lines.push(
        `- ${esc(nodeLabel(node))}, ${esc(node.location)} – ${text.measure} (${esc(text.before)} → ${esc(text.after)})`,
      )
    }
  }
  return lines
}

function treeHints(findings: readonly DiffFinding[]): string[] {
  const hints: string[] = []
  for (const finding of findings) {
    switch (finding.kind) {
      case 'VERSETZUNG_99':
        if (finding.reasons.includes('MANAGER_WECHSEL')) hints.push('NEUE FÜHRUNGSKRAFT')
        if (finding.reasons.includes('ABTEILUNGS_WECHSEL')) hints.push('NEUE ABTEILUNG')
        if (finding.reasons.includes('STANDORT_WECHSEL')) hints.push('NEUER STANDORT')
        break
      case 'HOEHERGRUPPIERUNG':
        hints.push(`HÖHERGRUPPIERUNG G${finding.oldGrade}→G${finding.newGrade}`)
        break
      case 'RUECKGRUPPIERUNG':
        hints.push(`RÜCKGRUPPIERUNG G${finding.oldGrade}→G${finding.newGrade}`)
        break
      case 'EINGRUPPIERUNG':
        hints.push('EINGRUPPIERUNG GEÄNDERT')
        break
      case 'NEUE_STELLE_93':
        hints.push('AUSSCHREIBUNG § 93 PRÜFEN')
        break
      case 'ZUGANG_99':
        hints.push('ZUGANG § 99')
        break
      case 'WEGFALL':
        hints.push('BISHERIGE BESETZUNG ENTFÄLLT')
        break
      case 'STELLENAENDERUNG':
        hints.push('STELLE GEÄNDERT')
        break
      case 'FUEHRUNGSSPANNE':
        hints.push(`FÜHRUNGSSPANNE ${finding.directReports}`)
        break
    }
  }
  return hints
}

function treeLine(node: EmployeeNode, marker: string, hints: string[]): string {
  const tags = `[${node.location}][${node.isInternal ? 'INT' : 'EXT'}]${node.grade === null ? '' : `[G${node.grade}]`}`
  const text = `${marker}${node.id} ${tags} ${node.title || 'ohne Bezeichnung'} – ${isVacant(node) ? 'VAKANT' : node.name}`
  const line = hints.length > 0 ? `${text} (${hints.join(', ')})` : text
  return line.replace(/\s*\r?\n\s*/g, ' ').replace(/`/g, "'")
}

function renderTree(context: ExportContext): string[] {
  const findingsByNode = groupFindingsByNode(context.diff.findings)
  const lines = ['## 6. Organisationsstruktur (SOLL-Zustand)', '', '```text']

  const walk = (nodes: EmployeeNode[], prefix: string, isTopLevel: boolean) => {
    nodes.forEach((node, index) => {
      const isLast = index === nodes.length - 1
      const findings = findingsByNode.get(node.id) ?? []
      const marker = !context.oldById.has(node.id)
        ? '[+] '
        : findings.some((finding) => finding.kind !== 'FUEHRUNGSSPANNE')
          ? '[~] '
          : ''
      const connector = isTopLevel ? '' : isLast ? '└─ ' : '├─ '
      lines.push(prefix + connector + treeLine(node, marker, treeHints(findings)))
      walk(node.children, isTopLevel ? '' : prefix + (isLast ? '   ' : '│  '), false)
    })
  }
  walk(context.newTree, '', true)

  const removed = flattenTree(context.oldTree).filter((node) => !context.newById.has(node.id))
  if (removed.length > 0) {
    lines.push('', 'Entfallene Stellen:')
    for (const node of removed) lines.push(treeLine(node, '[-] ', []))
  }

  lines.push('```', '', 'Legende: `[+]` neu · `[~]` geändert · `[-]` entfällt · `[INT]`/`[EXT]` intern/extern · `[G…]` Grade')
  return lines
}

function renderNotes(): string[] {
  return [
    '## 7. Notizen aus der BR-Sitzung',
    '',
    '*(Hier Notizen und Abstimmungsergebnisse eintragen.)*',
    '',
    '-',
    '',
    '---',
    '',
    '*Diese Vorlage ist eine automatische Vorprüfung auf Basis der erfassten Organisationsdaten und ersetzt keine ' +
      'rechtliche Würdigung des Einzelfalls. Leitende Angestellte (§ 5 Abs. 3 BetrVG) sind gesondert zu betrachten (§ 105 BetrVG).*',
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
  const context = createContext(oldTree, newTree, diffResults, options)
  const sections = [
    renderHeader(context),
    renderSummary(context),
    renderConsent(context),
    renderVacancies(context),
    renderSpans(context),
    renderOthers(context),
    renderTree(context),
    renderNotes(),
  ]
  return `${renderFrontmatter(context)}\n\n${sections.map((lines) => lines.join('\n')).join('\n\n')}\n`
}

export function meetingFileName(meta: MeetingMeta, createdAt: string = todayIso()): string {
  const slug = meta.title
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/Ä/g, 'Ae')
    .replace(/Ö/g, 'Oe')
    .replace(/Ü/g, 'Ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `BR-Vorlage_${slug || 'Reorganisation'}_${ISO_DATE.test(meta.meetingDate) ? meta.meetingDate : createdAt}.md`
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
    return {
      id: readString(item.id),
      name: readString(item.name),
      title: readString(item.titel),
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
  }
}
