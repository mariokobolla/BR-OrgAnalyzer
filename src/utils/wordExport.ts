import {
  AlignmentType,
  BorderStyle,
  CheckBox,
  Document,
  Header,
  HeadingLevel,
  HeightRule,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlignTable,
  WidthType,
  type IParagraphOptions,
  type IRunOptions,
  type ParagraphChild,
} from 'docx'
import type { DiffResult, MeetingMeta, OrgTree, TomCapability } from '../types.ts'
import type { CockpitBlock, CockpitDocumentData } from './cockpitDocument.ts'
import type { DecisionMap } from './decisions.ts'
import { downloadBlob } from './download.ts'
import { SEVERITY_LABELS } from './governanceCheck.ts'
import {
  CASE_FIELDS,
  CONSENT_COLUMNS,
  DOCUMENT_TEXT,
  DOCUMENT_TITLE,
  NOTE_LINES,
  SECTION_TITLES,
  SPAN_COLUMNS,
  VACANCY_COLUMNS,
  agendaLabel,
  buildMeetingDocument,
  formatDate,
  governanceIntroText,
  hasTomTsa,
  meetingFileName,
  tomColumns,
  tomIntroText,
  tomUnbalancedText,
  type LabeledValue,
  type MeetingDocument,
  type PositionRef,
} from './meetingDocument.ts'

const BLUE = '1E3A8A'
const TEXT = '1F2937'
const MUTED = '6B7280'
const BORDER = 'BFBFBF'
const HEADER_FILL = 'E8EDF7'
const BOX_FILL = 'F2F2F2'
const RED = 'B91C1C'
const RED_FILL = 'FEF2F2'
const AMBER = 'B45309'
const AMBER_FILL = 'FFFBEB'
const LABEL_FILL = 'F7F7F7'
const FONT = 'Calibri'
const MONO = 'Consolas'

/** Schriftgrößen in halben Punkt */
const SIZE = { body: 21, table: 18, small: 16 } as const

/** DIN A4 mit 2 cm Seitenrand, in Twips (1/20 Punkt) */
const PAGE = { width: 11906, height: 16838, margin: 1134, headerDistance: 567 } as const
const CONTENT_WIDTH = PAGE.width - 2 * PAGE.margin
const BOX_PADDING = 180

const LINE = { style: BorderStyle.SINGLE, size: 6, color: BORDER } as const
const NO_LINE = { style: BorderStyle.NONE, size: 0, color: 'auto' } as const
const GRID = { top: LINE, bottom: LINE, left: LINE, right: LINE, insideHorizontal: LINE, insideVertical: LINE }
const CELL_MARGINS = { top: 50, bottom: 50, left: 90, right: 90 }

type Block = Paragraph | Table
type CellContent = string | Paragraph | readonly Paragraph[]

function run(text: string, options: IRunOptions = {}): TextRun {
  return new TextRun({ text, ...options })
}

function para(children: string | readonly ParagraphChild[], options: IParagraphOptions = {}): Paragraph {
  return new Paragraph({
    ...options,
    children: typeof children === 'string' ? [run(children)] : children,
  })
}

function heading(text: string, level: 1 | 2, pageBreakBefore = false): Paragraph {
  return new Paragraph({
    heading: level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2,
    pageBreakBefore,
    children: [run(text)],
  })
}

/** Anklickbares Kontrollkästchen (Inhaltssteuerelement) mit Beschriftung; `checked` setzt den Haken (gefasster Beschluss). */
function checkLine(label: string, options: IParagraphOptions & { checked?: boolean } = {}): Paragraph {
  const { checked = false, ...paragraph } = options
  return para(
    [
      new CheckBox({
        checked,
        checkedState: { value: '2612', font: 'MS Gothic' },
        uncheckedState: { value: '2610', font: 'MS Gothic' },
      }),
      run(` ${label}`, { size: SIZE.table }),
    ],
    { spacing: { after: 30 }, ...paragraph },
  )
}

function cell(content: CellContent, width: number, options: { fill?: string; bold?: boolean; center?: boolean } = {}) {
  const children =
    typeof content === 'string'
      ? [
          para([run(content, { size: SIZE.table, bold: options.bold })], {
            spacing: { after: 0 },
            alignment: options.center ? AlignmentType.CENTER : AlignmentType.LEFT,
          }),
        ]
      : content instanceof Paragraph
        ? [content]
        : content
  return new TableCell({
    children,
    width: { size: width, type: WidthType.DXA },
    margins: CELL_MARGINS,
    verticalAlign: VerticalAlignTable.TOP,
    shading: options.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: options.fill } : undefined,
  })
}

function positionCell(position: PositionRef, width: number): TableCell {
  return cell(
    para([run(position.id, { size: SIZE.table, bold: true }), run(` ${position.description}`, { size: SIZE.table })], {
      spacing: { after: 0 },
    }),
    width,
  )
}

function headerRow(labels: readonly string[], widths: readonly number[]): TableRow {
  return new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: labels.map((label, index) => cell(label, widths[index], { fill: HEADER_FILL, bold: true })),
  })
}

function grid(widths: readonly number[], rows: readonly TableRow[]): Table {
  return new Table({
    rows,
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: widths,
    layout: TableLayoutType.FIXED,
    borders: GRID,
  })
}

/** Einspaltiger Kasten mit Hintergrundfarbe, z. B. für die Management Summary; `accent` färbt den linken Rand. */
function box(children: readonly Paragraph[], fill: string, accent?: string): Table {
  return new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: [CONTENT_WIDTH],
    layout: TableLayoutType.FIXED,
    borders: {
      ...GRID,
      left: accent ? { style: BorderStyle.SINGLE, size: 24, color: accent } : LINE,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            children,
            width: { size: CONTENT_WIDTH, type: WidthType.DXA },
            margins: { top: 120, bottom: 120, left: BOX_PADDING, right: BOX_PADDING },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill },
          }),
        ],
      }),
    ],
  })
}

function labeledLine({ label, value }: LabeledValue): Paragraph {
  return para([run(`${label}: `, { bold: true }), run(value)], { spacing: { after: 60 } })
}

/**
 * Kopfzeile als zweispaltige Tabelle ohne Gitter: Ein langer Titel bricht links um,
 * ohne Datum und Seitenzahl rechts zu verdrängen.
 */
function pageHeader(document: MeetingDocument): Header {
  const { meta } = document
  const subject = [document.subject, agendaLabel(meta)].filter(Boolean).join(' · ')
  const date = meta.meetingDate ? `Sitzung ${formatDate(meta.meetingDate)}` : `Stand ${formatDate(document.createdAt)}`
  const widths = [CONTENT_WIDTH - 3200, 3200]
  return new Header({
    children: [
      new Table({
        width: { size: CONTENT_WIDTH, type: WidthType.DXA },
        columnWidths: widths,
        layout: TableLayoutType.FIXED,
        borders: {
          top: NO_LINE,
          left: NO_LINE,
          right: NO_LINE,
          insideHorizontal: NO_LINE,
          insideVertical: NO_LINE,
          bottom: LINE,
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: widths[0], type: WidthType.DXA },
                margins: { top: 0, bottom: 60, left: 0, right: 120 },
                verticalAlign: VerticalAlignTable.BOTTOM,
                children: [
                  para(
                    [
                      run(`${DOCUMENT_TITLE}: `, { size: SIZE.small, color: MUTED }),
                      run(subject, { size: SIZE.small, bold: true, color: BLUE }),
                    ],
                    { spacing: { after: 0 } },
                  ),
                ],
              }),
              new TableCell({
                width: { size: widths[1], type: WidthType.DXA },
                margins: { top: 0, bottom: 60, left: 120, right: 0 },
                verticalAlign: VerticalAlignTable.BOTTOM,
                children: [
                  para(
                    [
                      new TextRun({
                        size: SIZE.small,
                        color: MUTED,
                        children: [`${date} · Seite `, PageNumber.CURRENT, ' von ', PageNumber.TOTAL_PAGES],
                      }),
                    ],
                    { alignment: AlignmentType.RIGHT, spacing: { after: 0 } },
                  ),
                ],
              }),
            ],
          }),
        ],
      }),
      // Word verlangt nach einer Tabelle einen Absatz; dieser bleibt so klein wie möglich.
      para([run('', { size: 2 })], { spacing: { after: 0 } }),
    ],
  })
}

function titleBlock(document: MeetingDocument): Block[] {
  const widths = [2400, CONTENT_WIDTH - 2400]
  return [
    para([run(DOCUMENT_TITLE.toUpperCase(), { size: SIZE.table, bold: true, color: MUTED, characterSpacing: 40 })], {
      spacing: { after: 40 },
    }),
    new Paragraph({ heading: HeadingLevel.TITLE, children: [run(document.subject)] }),
    new Table({
      width: { size: CONTENT_WIDTH, type: WidthType.DXA },
      columnWidths: widths,
      layout: TableLayoutType.FIXED,
      borders: { ...GRID, left: NO_LINE, right: NO_LINE, insideVertical: NO_LINE },
      rows: document.header.map(
        ({ label, value }) =>
          new TableRow({
            cantSplit: true,
            children: [cell(label, widths[0], { bold: true }), cell(value, widths[1])],
          }),
      ),
    }),
  ]
}

function summarySection(document: MeetingDocument): Block[] {
  const blocks: Block[] = [
    heading(SECTION_TITLES.summary, 1),
    box(
      [
        para([run(DOCUMENT_TEXT.summaryIntro, { italics: true, color: MUTED })], { spacing: { after: 100 } }),
        ...document.summary.map(labeledLine),
      ],
      BOX_FILL,
      BLUE,
    ),
  ]
  if (document.obsConflicts.length > 0) {
    blocks.push(
      // Zwischen zwei Tabellen braucht Word einen Absatz, sonst verschmelzen sie.
      para([run('', { size: 2 })], { spacing: { after: 120 } }),
      box(
        [
          para(
            [run(`${DOCUMENT_TEXT.obsNoticeTitle}: `, { bold: true, color: RED }), run(DOCUMENT_TEXT.obsNotice)],
            { spacing: { after: 100 } },
          ),
          ...document.obsConflicts.map((conflict) => para(conflict.text, { spacing: { after: 60 } })),
        ],
        RED_FILL,
        RED,
      ),
    )
  }
  return blocks
}

function caseForm(item: MeetingDocument['consent'][number]): Table {
  const widths = [2700, CONTENT_WIDTH - 2700]
  const { decision } = item
  const rows: [label: string, value: string, minHeight?: number][] = [
    [CASE_FIELDS.measure, `${item.measure} (§ 99 BetrVG)`],
    [CASE_FIELDS.location, item.jurisdiction],
    [CASE_FIELDS.before, item.before],
    [CASE_FIELDS.after, item.after],
    [CASE_FIELDS.preliminary, `${item.reason}. ${item.assessment}`],
  ]
  // Ein gefasster Beschluss füllt seine Felder vor; ohne Beschluss bleiben sie leer zum Ausfüllen.
  if (decision) rows.push([CASE_FIELDS.outcome, decision.outcome])
  rows.push(
    [decision?.refusalLabel ?? CASE_FIELDS.refusal, decision?.refusal ?? '', 800],
    [CASE_FIELDS.deadline, decision?.deadline ?? '', 500],
    [CASE_FIELDS.vote, CASE_FIELDS.voteBlank],
  )
  return grid(
    widths,
    rows.map(
      ([label, value, minHeight], index) =>
        new TableRow({
          cantSplit: true,
          // Hält den Formularblock eines Falls auf einer Seite zusammen.
          keepNext: index < rows.length - 1,
          height: minHeight ? { value: minHeight, rule: HeightRule.ATLEAST } : undefined,
          children: [cell(label, widths[0], { fill: LABEL_FILL, bold: true }), cell(value, widths[1])],
        }),
    ),
  )
}

function consentSection(document: MeetingDocument): Block[] {
  const blocks: Block[] = [heading(SECTION_TITLES.consent, 1, true)]
  if (document.consent.length === 0) return [...blocks, para(DOCUMENT_TEXT.consentEmpty)]

  const widths = [420, 1700, 960, 1600, 1729, 1729, 1500]
  const [, , , , , , approve, refuse, postpone] = CONSENT_COLUMNS
  blocks.push(
    grid(widths, [
      headerRow([...CONSENT_COLUMNS.slice(0, 6), 'Beschluss'], widths),
      ...document.consent.map(
        (item) =>
          new TableRow({
            cantSplit: true,
            children: [
              cell(String(item.number), widths[0], { center: true }),
              positionCell(item.position, widths[1]),
              cell(item.location, widths[2]),
              cell(item.measure, widths[3], { bold: true }),
              cell(item.before, widths[4]),
              cell(item.after, widths[5]),
              cell(
                [
                  checkLine(approve, { checked: item.decision?.status === 'approved' }),
                  checkLine(refuse, { checked: item.decision?.status === 'rejected' }),
                  checkLine(postpone, { checked: item.decision?.status === 'postponed' }),
                ],
                widths[6],
              ),
            ],
          }),
      ),
    ]),
    para(
      [
        run(
          `${DOCUMENT_TEXT.consentSeparate}; das Ergebnis der Beschlussfassung ankreuzen. ${DOCUMENT_TEXT.consentDeadline}`,
          { size: SIZE.table },
        ),
      ],
      { spacing: { before: 120 } },
    ),
  )

  for (const item of document.consent) {
    blocks.push(heading(`Fall ${item.number}: ${item.label}`, 2), caseForm(item))
  }
  return blocks
}

function vacancySection(document: MeetingDocument): Block[] {
  const blocks: Block[] = [heading(SECTION_TITLES.vacancies, 1)]
  if (document.vacancies.length === 0) return [...blocks, para(DOCUMENT_TEXT.vacanciesEmpty)]

  const widths = [420, 1900, 960, 1250, 1408, 700, 1300, 1700]
  blocks.push(
    para(DOCUMENT_TEXT.vacanciesIntro),
    grid(widths, [
      headerRow([...VACANCY_COLUMNS.slice(0, 7), 'Interne Ausschreibung'], widths),
      ...document.vacancies.map(
        (row) =>
          new TableRow({
            cantSplit: true,
            children: [
              cell(String(row.number), widths[0], { center: true }),
              positionCell(row.position, widths[1]),
              cell(row.location, widths[2]),
              cell(row.department, widths[3]),
              cell(row.manager, widths[4]),
              cell(row.grade, widths[5], { center: true }),
              cell(row.reason, widths[6]),
              cell([checkLine('erfolgt'), checkLine('nicht erfolgt'), checkLine('verlangen')], widths[7]),
            ],
          }),
      ),
    ]),
  )
  return blocks
}

function spanSection(document: MeetingDocument): Block[] {
  const blocks: Block[] = [heading(SECTION_TITLES.spans, 1)]
  if (document.spans.length === 0) return [...blocks, para(DOCUMENT_TEXT.spansEmpty)]

  const widths = [CONTENT_WIDTH - 4800, 1200, 1800, 1800]
  blocks.push(
    grid(widths, [
      headerRow(SPAN_COLUMNS, widths),
      ...document.spans.map(
        (row) =>
          new TableRow({
            cantSplit: true,
            children: [
              positionCell(row.position, widths[0]),
              cell(row.location, widths[1]),
              cell(row.previous, widths[2], { center: true }),
              cell(row.current, widths[3], { center: true }),
            ],
          }),
      ),
    ]),
    para(DOCUMENT_TEXT.spansNote, { spacing: { before: 120 } }),
  )
  return blocks
}

function hintSection(document: MeetingDocument): Block[] {
  const blocks: Block[] = [heading(SECTION_TITLES.hints, 1)]
  if (
    document.hints.length === 0 &&
    document.executive.length === 0 &&
    document.pool.length === 0 &&
    document.transferPool.length === 0
  ) {
    blocks.push(para(DOCUMENT_TEXT.hintsEmpty))
  }
  const bullet = (hint: MeetingDocument['hints'][number]) => {
    blocks.push(
      para(
        [
          run(hint.label, { bold: true }),
          run(` – ${hint.measure} (${hint.before} → ${hint.after}). ${hint.assessment}`),
        ],
        { bullet: { level: 0 } },
      ),
    )
    if (hint.inquiry) blocks.push(checkLine(DOCUMENT_TEXT.inquiryCheck, { indent: { left: 720 } }))
  }
  document.hints.forEach(bullet)

  if (document.executive.length > 0) {
    blocks.push(
      heading(DOCUMENT_TEXT.executiveTitle, 2),
      para([run(DOCUMENT_TEXT.executiveIntro, { italics: true, color: MUTED })], { spacing: { after: 100 } }),
    )
    document.executive.forEach(bullet)
  }

  if (document.pool.length > 0) {
    blocks.push(heading(DOCUMENT_TEXT.poolTitle, 2))
    if (document.continuedEmployment) {
      const { title, detail } = document.continuedEmployment
      blocks.push(
        // Gelber Kasten wie in der Vorschau; zwischen zwei Tabellen braucht Word einen Absatz, sonst verschmelzen sie.
        box([para([run(`${title}: `, { bold: true, color: AMBER }), run(detail)])], AMBER_FILL, AMBER),
        para([run('', { size: 2 })], { spacing: { after: 120 } }),
      )
    }
    blocks.push(para([run(DOCUMENT_TEXT.poolIntro, { italics: true, color: MUTED })], { spacing: { after: 100 } }))
    if (document.pool.some((hint) => hint.objection)) {
      blocks.push(para([run(DOCUMENT_TEXT.poolObjectionNote, { italics: true, color: MUTED })], { spacing: { after: 100 } }))
    }
    document.pool.forEach(bullet)
  }

  if (document.transferPool.length > 0) {
    const { title, intro } = document.transferPoolHeading
    blocks.push(
      heading(title, 2),
      para([run(intro, { italics: true, color: MUTED })], { spacing: { after: 100 } }),
    )
    document.transferPool.forEach(bullet)
  }

  if (document.outside.length > 0) {
    blocks.push(heading(DOCUMENT_TEXT.outsideTitle, 2))
    for (const hint of document.outside) {
      blocks.push(
        para(`${hint.label}, ${hint.location} – ${hint.measure} (${hint.before} → ${hint.after})`, {
          bullet: { level: 0 },
        }),
      )
    }
  }
  return blocks
}

function governanceSection(document: MeetingDocument): Block[] {
  const blocks: Block[] = [heading(SECTION_TITLES.governance, 1)]
  if (document.governance.length === 0) return [...blocks, para(DOCUMENT_TEXT.governanceEmpty)]

  blocks.push(para([run(governanceIntroText(document), { italics: true, color: MUTED })], { spacing: { after: 100 } }))
  for (const finding of document.governance) {
    blocks.push(
      para(
        [
          run(`${SEVERITY_LABELS[finding.severity]}: `, { bold: true, color: finding.severity === 'warning' ? AMBER : BLUE }),
          run(finding.text),
        ],
        { bullet: { level: 0 } },
      ),
    )
  }
  return blocks
}

/**
 * Abschnitt „TOM- und FTE-Bilanz“: Tabelle mit Summenzeile, Hinweis zu Betriebsänderung und Sozialplan; sonst nichts.
 * Enthält das TOM TSA-Kapazität, kommt die Spalte „TSA-FTE“ dazu.
 */
function tomSection(document: MeetingDocument): Block[] {
  const { tom } = document
  if (!tom) return []

  const withTsa = hasTomTsa(tom)
  const widths = withTsa
    ? [2150, 750, 850, 750, 900, 900, 800, CONTENT_WIDTH - 7100]
    : [2700, 800, 900, 900, 900, 800, CONTENT_WIDTH - 7000]
  const rationale = widths.length - 1
  const numbers = (row: (typeof tom.rows)[number], fill?: string, bold = false) =>
    [row.istFte, row.keepFte, ...(row.tsaFte === undefined ? [] : [row.tsaFte]), row.transferFte, row.cutFte, row.newFte].map(
      (text, index) => cell(text, widths[index + 1], { center: true, fill, bold }),
    )
  const blocks: Block[] = [
    heading(document.titles.tom, 1),
    para([run(tomIntroText(tom), { italics: true, color: MUTED })], { spacing: { after: 100 } }),
    grid(widths, [
      headerRow(tomColumns(tom), widths),
      ...tom.rows.map(
        (row) =>
          new TableRow({
            cantSplit: true,
            children: [cell(row.name, widths[0]), ...numbers(row), cell(row.rationale, widths[rationale])],
          }),
      ),
      new TableRow({
        cantSplit: true,
        children: [
          cell(tom.total.name, widths[0], { fill: LABEL_FILL, bold: true }),
          ...numbers(tom.total, LABEL_FILL, true),
          cell('', widths[rationale], { fill: LABEL_FILL }),
        ],
      }),
    ]),
  ]
  if (tom.alert) {
    blocks.push(
      // Gelber Kasten wie in der Vorschau; zwischen zwei Tabellen braucht Word einen Absatz, sonst verschmelzen sie.
      para([run('', { size: 2 })], { spacing: { after: 120 } }),
      box([para([run(`${tom.alert.title}: `, { bold: true, color: AMBER }), run(tom.alert.detail)])], AMBER_FILL, AMBER),
    )
  }
  if (tom.unbalanced.length > 0) {
    blocks.push(
      para([run(`${tomUnbalancedText(tom)}: `, { bold: true }), run(tom.unbalanced.join('; '))], {
        spacing: { before: 120 },
      }),
    )
  }
  blocks.push(para([run(DOCUMENT_TEXT.tomNote, { italics: true, color: MUTED })], { spacing: { before: 120 } }))
  return blocks
}

type CockpitTable = Extract<CockpitBlock, { kind: 'table' }>

/**
 * Spaltenbreiten (Twips, Summe `CONTENT_WIDTH`) einer Tabelle des Cockpit-Abschnitts: Jede Spalte erhält ihre Breite nach dem
 * Inhalt (Zahlenspalten schmal, Textspalten bis etwa 30 Zeichen). Reicht die Seite nicht, werden die Textspalten schmaler, sonst
 * wachsen alle anteilig; Zahlenspalten werden dabei nicht breiter als nötig, den Rest erhalten die Textspalten.
 */
function cockpitWidths(table: CockpitTable): number[] {
  const MIN = 760
  const MAX_NUMERIC = 1700
  const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
  const longestWord = (text: string) => Math.max(1, ...text.split(/\s+/).map((word) => word.length))
  const isNumeric = (index: number) => table.align[index] !== 'left'
  const natural = table.columns.map((column, index) => {
    const longest = table.rows.reduce((max, row) => Math.max(max, (row[index] ?? '').length), 0)
    const chars = Math.max(longestWord(column), isNumeric(index) ? longest : Math.min(longest, 30))
    return Math.min(isNumeric(index) ? 1500 : 3600, Math.max(MIN, chars * 95 + 180))
  })
  const texts = natural.map((_, index) => index).filter((index) => !isNumeric(index))
  const room = CONTENT_WIDTH - sum(natural.filter((_, index) => isNumeric(index)))
  const textTotal = sum(texts.map((index) => natural[index]))
  const widths =
    sum(natural) > CONTENT_WIDTH && texts.length > 0 && room >= MIN * texts.length
      ? natural.map((width, index) => (isNumeric(index) ? width : Math.max(MIN, Math.floor((width * room) / textTotal))))
      : natural.map((width) => Math.max(MIN, Math.floor((width * CONTENT_WIDTH) / sum(natural))))
  if (texts.length > 0) {
    let excess = 0
    for (const [index, width] of widths.entries()) {
      if (isNumeric(index) && width > MAX_NUMERIC) {
        excess += width - MAX_NUMERIC
        widths[index] = MAX_NUMERIC
      }
    }
    const grown = sum(texts.map((index) => widths[index]))
    for (const index of texts) widths[index] += Math.floor((excess * widths[index]) / grown)
  }
  // Der Rundungsrest geht an die breiteste Spalte, damit die Summe stimmt.
  widths[widths.indexOf(Math.max(...widths))] += CONTENT_WIDTH - sum(widths)
  return widths
}

/** Absatz zwischen zwei Tabellen: Ohne ihn verschmelzen sie in Word. */
function tableSpacer(): Paragraph {
  return para([run('', { size: 2 })], { spacing: { after: 120 } })
}

function cockpitBlock(block: CockpitBlock): Block[] {
  switch (block.kind) {
    case 'heading':
      return [heading(block.text, 2)]
    case 'paragraph': {
      const style = block.style === 'note' ? { italics: true, color: MUTED } : block.style === 'strong' ? { bold: true } : {}
      return [para([run(block.text, style)], { spacing: { after: 100 } })]
    }
    case 'facts':
      return block.items.map(labeledLine)
    case 'bullets':
      return block.items.map((item) => (block.checkboxes ? checkLine(item) : para(item, { bullet: { level: 0 } })))
    case 'warning':
      // Gelber Kasten wie in der Vorschau
      return [box(block.items.map((item) => para(item, { spacing: { after: 60 } })), AMBER_FILL, AMBER), tableSpacer()]
    case 'table': {
      const widths = cockpitWidths(block)
      const lastRow = block.rows.length - 1
      return [
        grid(widths, [
          headerRow(block.columns, widths),
          ...block.rows.map((row, index) => {
            const total = block.total === true && index === lastRow
            return new TableRow({
              cantSplit: true,
              children: row.map((text, column) =>
                cell(text, widths[column], {
                  center: block.align[column] !== 'left',
                  fill: total ? LABEL_FILL : undefined,
                  bold: total,
                }),
              ),
            })
          }),
        ]),
        tableSpacer(),
      ]
    }
  }
}

/** Abschnitt des Restrukturierungs-Cockpits (Bilanzen, TSA, Übergangsmandat); ohne `cockpit` bzw. ohne Anlass gibt es ihn nicht. */
function cockpitSection(document: MeetingDocument): Block[] {
  const { cockpit } = document
  if (!cockpit) return []
  return [heading(document.titles.cockpit, 1), ...cockpit.blocks.flatMap(cockpitBlock)]
}

function treeSection(document: MeetingDocument): Block[] {
  const texts = [...document.tree]
  if (document.removed.length > 0) texts.push('', DOCUMENT_TEXT.removedTitle, ...document.removed)

  // Consolas ist 0,55 em breit. Die Schrift wird zwischen 6,5 und 8 pt so gewählt, dass die
  // längste Zeile möglichst in den Kasten passt; was dennoch umbricht, wird hängend eingerückt.
  const longest = Math.max(1, ...texts.map((text) => text.length))
  const innerWidth = (CONTENT_WIDTH - 2 * BOX_PADDING) / 20
  const size = Math.max(13, Math.min(16, Math.floor((2 * innerWidth) / (longest * 0.55))))
  const charWidth = (size / 2) * 0.55 * 20
  const lines = texts.map((text) => {
    const indent = Math.round((/^[\s│├└─]*/.exec(text)![0].length + 4) * charWidth)
    return para([run(text, { font: MONO, size })], {
      spacing: { after: 0 },
      keepLines: true,
      indent: { left: indent, hanging: indent },
    })
  })

  return [
    heading(document.titles.tree, 1, true),
    box(lines, 'F8FAFC'),
    para([run(DOCUMENT_TEXT.treeLegend, { size: SIZE.small, color: MUTED })], { spacing: { before: 100 } }),
  ]
}

function notesSection(document: MeetingDocument): Block[] {
  // Ohne „between“ zieht Word gleich gerahmte Absätze zu einem Block mit einer einzigen Linie zusammen.
  const ruled = Array.from({ length: NOTE_LINES }, () =>
    para('', { spacing: { before: 280, after: 0 }, border: { bottom: LINE, between: LINE } }),
  )
  return [
    heading(document.titles.notes, 1),
    para([run(DOCUMENT_TEXT.notesHint, { italics: true, color: MUTED })]),
    ...ruled,
    para([run(DOCUMENT_TEXT.disclaimer, { italics: true, size: SIZE.small, color: MUTED })], {
      spacing: { before: 480 },
    }),
  ]
}

/** Setzt die Beschlussvorlage als Word-Dokument (DIN A4, Kopfzeile mit „Seite X von Y“). */
export function buildWordDocument(document: MeetingDocument): Document {
  return new Document({
    title: `${DOCUMENT_TITLE}: ${document.subject}`,
    creator: 'BR-OrgBoard',
    styles: {
      default: {
        document: {
          run: { font: FONT, size: SIZE.body, color: TEXT, language: { value: 'de-DE' } },
          paragraph: { spacing: { after: 120 } },
        },
        title: {
          run: { font: FONT, size: 40, bold: true, color: BLUE },
          paragraph: { spacing: { after: 200 } },
        },
        heading1: {
          run: { font: FONT, size: 28, bold: true, color: BLUE },
          paragraph: { spacing: { before: 360, after: 140 }, keepNext: true },
        },
        heading2: {
          run: { font: FONT, size: 23, bold: true, color: BLUE },
          paragraph: { spacing: { before: 280, after: 100 }, keepNext: true },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE.width, height: PAGE.height },
            margin: {
              top: PAGE.margin,
              right: PAGE.margin,
              bottom: PAGE.margin,
              left: PAGE.margin,
              header: PAGE.headerDistance,
              footer: PAGE.headerDistance,
            },
          },
        },
        headers: { default: pageHeader(document) },
        children: [
          ...titleBlock(document),
          ...summarySection(document),
          ...consentSection(document),
          ...vacancySection(document),
          ...spanSection(document),
          ...hintSection(document),
          ...governanceSection(document),
          ...tomSection(document),
          ...cockpitSection(document),
          ...treeSection(document),
          ...notesSection(document),
        ],
      },
    ],
  })
}

/**
 * Erzeugt die Word-Datei als Blob. Mit `tom` enthält sie den Abschnitt „TOM- und FTE-Bilanz“, mit `decisions` sind die
 * gefassten Beschlüsse zu den § 99-Maßnahmen angekreuzt und in den Einzelfällen vorausgefüllt, und mit `cockpit` (siehe
 * `assembleCockpitData`) kommt, wenn es etwas zu berichten gibt, der Abschnitt „Bilanzen & TSA-Restrukturierung“ bzw. – für die
 * Käufer-Niederlassung – „Übergangsmandat und Aufbau“ hinzu.
 */
export function createWordBlob(
  ist: OrgTree,
  soll: OrgTree,
  diff: DiffResult,
  meta: MeetingMeta,
  createdAt?: string,
  tom?: readonly TomCapability[],
  decisions?: DecisionMap,
  cockpit?: CockpitDocumentData,
): Promise<Blob> {
  return Packer.toBlob(
    buildWordDocument(buildMeetingDocument(ist, soll, diff, { meta, createdAt, tom, decisions, cockpit })),
  )
}

/** Lädt die Beschlussvorlage als BR-Vorlage_<Titel>_<Datum>.docx herunter und gibt den Dateinamen zurück. */
export async function downloadWordDocument(
  ist: OrgTree,
  soll: OrgTree,
  diff: DiffResult,
  meta: MeetingMeta,
  tom?: readonly TomCapability[],
  decisions?: DecisionMap,
  cockpit?: CockpitDocumentData,
): Promise<string> {
  const fileName = meetingFileName(meta, undefined, 'docx')
  downloadBlob(fileName, await createWordBlob(ist, soll, diff, meta, undefined, tom, decisions, cockpit))
  return fileName
}
