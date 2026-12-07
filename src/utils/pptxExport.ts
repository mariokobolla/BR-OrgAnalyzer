import PptxGenJS from 'pptxgenjs'
import type { DiffFinding, DiffResult, MeetingMeta, OrgTree, PoolFinding, TomCapability } from '../types.ts'
import { groupFindingsByNode } from './betrvg.ts'
import { downloadBlob } from './download.ts'
import { OBS_NOTICE_TEXT, OBS_NOTICE_TITLE } from './governance.ts'
import {
  ISO_DATE,
  TOM_COLUMNS,
  TRANSITION_MANDATE_LABEL,
  agendaLabel,
  buildMeetingDocument,
  fileNameSlug,
  formatDate,
  todayIso,
  type MeetingDocument,
  type TomRow,
} from './meetingDocument.ts'
import { layoutOrgSlides, type OrgLayoutSlide } from './orgLayout.ts'
import { POOL1_TITLE, POOL2_TITLE } from './pool.ts'
import { resolveStyle, type PageGeometry, type PptxStyle } from './pptxStyle.ts'
import type { PptxDesignProfile } from './pptxTheme.ts'
import {
  LINE_FACTOR,
  TILE_MARGIN,
  buildPoolTile,
  buildTile,
  legendEntries,
  type LegendEntry,
  type Tile,
  type TileKind,
} from './pptxTiles.ts'
import { cleanText, fitLines, fitsWidth, textWidth, truncateText, wrapText } from './textMetrics.ts'
import { effectiveDepartments } from './tree.ts'

/**
 * PowerPoint-Export: Top-Down-Organigramm des IST und/oder SOLL als echte, bearbeitbare PowerPoint-Formen (16:9), dazu
 * Management Summary, TOM-Bilanz und Mitarbeiter-Pools. Die Anordnung berechnet `orgLayout.ts`, Inhalt und Farben der Kacheln
 * `pptxTiles.ts`; hier entstehen die Folien. Alles läuft im Browser, es gehen keine Daten an einen Server.
 *
 * Aussehen: Ohne Design-Profil gilt der Standardentwurf. Mit einem Profil aus einer lokalen Vorlage (`pptxTheme.ts`) übernimmt
 * der Export Schrift und neutrale Farben des Designs und hält Kopfzeile, Organigramm, Legende und Fußzeile im sicheren
 * Bereich der Vorlage (`pptxStyle.ts`). Die Datei selbst enthält weder Master noch Logo der Vorlage; die Signalfarben der
 * Prüfpunkte bleiben in jedem Design gleich.
 *
 * Grenzen: Die Verbindungslinien sind einfache Linien, keine an die Kacheln geklebten Verbinder; wer in PowerPoint eine
 * Kachel verschiebt, muss die Linien nachziehen. Der Text steht in festen Zeilen (vorab gekürzt), nicht in automatisch
 * skalierten Textfeldern.
 */

export type PowerPointScope = 'both' | 'soll' | 'ist'

export interface PowerPointOptions {
  ist: OrgTree
  soll: OrgTree
  /** Vergleich von IST und SOLL; `diff.findings` färben die Kacheln, den Mitarbeiter-Pool des SOLL (Pool 1 und 2) tragen sie mit */
  diff: DiffResult
  meta: MeetingMeta
  /** Welche Organigramme die Datei enthält; „both“ beginnt mit der Management Summary */
  scope: PowerPointScope
  /** Funktionsblöcke des TOM: Mit mindestens einem folgt der Management Summary die TOM-Bilanz (nur bei „both“) */
  tom?: readonly TomCapability[]
  /** Erstellungsdatum (ISO, JJJJ-MM-TT); Standard: heute */
  createdAt?: string
  /** Text in der Fußzeile jeder Folie, z. B. „BR-OrgBoard v1.0.3 (07.12.2026 12:15)“; Standard: „BR-OrgBoard“ */
  versionLabel?: string
  /** Design-Profil aus einer lokalen Vorlage: Schrift, Farben und sichere Ränder; ohne Angabe der Standardentwurf */
  design?: PptxDesignProfile | null
}

/**
 * Dateiname: BR-OrgChart_<Titel>_<Datum>.pptx. Beim Export nur des SOLL bzw. nur des IST steht „SOLL“ bzw. „IST“ hinter dem
 * Titel, damit sich die Dateien am selben Tag nicht überschreiben.
 */
export function orgChartFileName(meta: MeetingMeta, scope: PowerPointScope, createdAt: string = todayIso()): string {
  const date = ISO_DATE.test(meta.meetingDate) ? meta.meetingDate : createdAt
  const marker = scope === 'both' ? '' : scope === 'soll' ? '_SOLL' : '_IST'
  return `BR-OrgChart_${fileNameSlug(meta.title) || 'Reorganisation'}${marker}_${date}.pptx`
}

/** Medientyp einer PowerPoint-Präsentation. */
const PPTX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation'

/** Höhe einer Zeile der Legende in Zoll */
const LEGEND_ROW = 0.17

interface Context {
  pres: PptxGenJS
  /** Bezeichnung des Vorhabens, rechts in der Kopfzeile */
  subject: string
  footer: string
  /** Schrift, Farben und Seitenaufteilung: der Standardentwurf oder das Design einer Vorlage */
  style: PptxStyle
}

/** Sprache der Texte: PowerPoint prüft beim Bearbeiten die Rechtschreibung danach (die Bibliothek nimmt sonst Englisch an). */
const LANGUAGE = 'de-DE'

function addText(slide: PptxGenJS.Slide, text: string | PptxGenJS.TextProps[], options: PptxGenJS.TextPropsOptions): void {
  slide.addText(text, { lang: LANGUAGE, ...options })
}

interface Frame {
  title: string
  subtitle?: string
  /** Rechts in der Kopfzeile, grau */
  side?: string
}

/** Breite der Kopfzeile: vom linken Rand bis zur rechten Grenze, die die Vorlage für Titel und Vorhaben lässt. */
const headerWidth = (geo: PageGeometry) => geo.headerRight - geo.left

/** Fügt eine Folie mit Kopfzeile (Titel, Pfad, Vorhaben), Trennlinie und Fußzeile (Version, Stand, Foliennummer) hinzu. */
function addSlide(context: Context, frame: Frame): PptxGenJS.Slide {
  const { font, widthFactor, palette, geometry: geo } = context.style
  const slide = context.pres.addSlide()
  const sideWidth = frame.side ? 3.6 : 0
  const titleWidth = headerWidth(geo) - (sideWidth > 0 ? sideWidth + 0.2 : 0)
  addText(slide, truncateText(cleanText(frame.title), titleWidth, 22, true, widthFactor), {
    x: geo.left,
    y: geo.titleY,
    w: titleWidth,
    h: 0.5,
    fontFace: font,
    fontSize: 22,
    bold: true,
    color: palette.primary,
    margin: 0,
    valign: 'middle',
    objectName: 'Titel',
  })
  if (frame.side) {
    addText(slide, truncateText(cleanText(frame.side), sideWidth, 10, false, widthFactor), {
      x: geo.headerRight - sideWidth,
      y: geo.titleY + 0.04,
      w: sideWidth,
      h: 0.42,
      fontFace: font,
      fontSize: 10,
      color: palette.muted,
      align: 'right',
      margin: 0,
      valign: 'middle',
      objectName: 'Vorhaben',
    })
  }
  if (frame.subtitle) {
    addText(slide, frame.subtitle, {
      x: geo.left,
      y: geo.subtitleY,
      w: headerWidth(geo),
      h: 0.28,
      fontFace: font,
      fontSize: 11,
      color: palette.muted,
      margin: 0,
      valign: 'middle',
      objectName: 'Pfad',
    })
  }
  slide.addShape('line', {
    x: geo.left,
    y: geo.ruleY,
    w: geo.width,
    h: 0,
    line: { color: palette.rule, width: 0.75 },
    objectName: 'Trennlinie',
  })
  addText(slide, context.footer, {
    x: geo.left,
    y: geo.footerY,
    w: geo.footerWidth,
    h: 0.26,
    fontFace: font,
    fontSize: 8,
    color: palette.muted,
    margin: 0,
    valign: 'middle',
    objectName: 'Fußzeile',
  })
  slide.slideNumber = {
    x: geo.left + geo.width - 1,
    y: geo.footerY + 0.06,
    w: 1,
    h: 0.2,
    fontFace: font,
    fontSize: 8,
    color: palette.muted,
    align: 'right',
    margin: 0,
  }
  return slide
}

/** Pfad für die Kopfzeile; passt er nicht, fallen die obersten Ebenen weg („… › Bereich › Abteilung“). */
function fitPath(segments: readonly string[], maxWidth: number, size: number, widthFactor: number): string {
  const separator = ' › '
  for (let skip = 0; skip < segments.length; skip++) {
    const text = `${skip === 0 ? '' : `…${separator}`}${segments.slice(skip).join(separator)}`
    if (fitsWidth(text, maxWidth, size, false, widthFactor)) return text
  }
  return truncateText(segments[segments.length - 1] ?? '', maxWidth, size, false, widthFactor)
}

const nodeLabel = (node: { id: string; title: string }) => [node.id, node.title.trim()].filter(Boolean).join(' ')

interface OrgDeck {
  /** „IST-Organigramm“ bzw. „SOLL-Organigramm“ */
  name: string
  mode: 'ist' | 'soll'
  /** Nummer der ersten Folie des Organigramms in der Datei (1-basiert); Verweise auf Detail-Folien zählen ab hier */
  first: number
  departments: ReadonlyMap<string, string>
  findings: ReadonlyMap<string, DiffFinding[]>
  obsNodes: ReadonlySet<string>
  /** Stellen in Baumform, um die Abteilung der Führungskraft nachzuschlagen */
  parentOf: ReadonlyMap<string, string | null>
}

function orgTitle(deck: OrgDeck, layout: OrgLayoutSlide): string {
  if (layout.trail.length > 0 || layout.part) return `${deck.name} – Detail`
  return layout.overview ? `${deck.name} – Übersicht` : deck.name
}

function orgPath(layout: OrgLayoutSlide, style: PptxStyle): string {
  const segments = ['Gesamte Organisation', ...layout.trail.map(nodeLabel)]
  if (layout.trail.length > 0 && layout.top) segments.push(nodeLabel(layout.top))
  if (layout.trail.length > 0 && !layout.top) {
    const tops = layout.boxes.filter((box) => box.level === 0).map((box) => box.node.id)
    segments.push(tops.join(', '))
  }
  const path = fitPath(segments, headerWidth(style.geometry) - 1.4, 11, style.widthFactor)
  return layout.part ? `${path} · Teil ${layout.part.index}/${layout.part.count}` : path
}

/** Lage und Größe einer Kachel in Zoll. */
interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** Kachel als eine Form mit mehreren Textzeilen. */
function addTile(context: Context, slide: PptxGenJS.Slide, rect: Rect, tile: Tile, objectName: string): void {
  const runs: PptxGenJS.TextProps[] = tile.lines.map((line, index) => ({
    text: line.text,
    options: {
      fontFace: context.style.font,
      fontSize: line.size,
      bold: line.bold,
      italic: line.italic,
      color: line.color,
      align: 'center',
      breakLine: index < tile.lines.length - 1,
      ...(line.link === undefined ? {} : { hyperlink: { slide: line.link, tooltip: `Zu Folie ${line.link}` } }),
    },
  }))
  addText(slide, runs, {
    shape: 'roundRect',
    rectRadius: 0.06,
    x: rect.x,
    y: rect.y,
    w: rect.width,
    h: rect.height,
    fill: { color: tile.style.fill },
    line: { color: tile.style.border, width: tile.style.borderWidth, dashType: tile.style.dashed ? 'dash' : 'solid' },
    // Die Ränder einer Textform stehen links, rechts, unten, oben (anders als in der Typbeschreibung der Bibliothek).
    margin: [TILE_MARGIN.x, TILE_MARGIN.x, TILE_MARGIN.y, TILE_MARGIN.y],
    align: 'center',
    valign: 'middle',
    fit: 'none',
    objectName,
  })
}

/** Legende der Kachelarten unten auf der Folie; sie bricht bei Bedarf in weitere Zeilen um. */
function addLegend(context: Context, slide: PptxGenJS.Slide, entries: readonly LegendEntry[]): void {
  if (entries.length === 0) return
  const { font, widthFactor, palette, geometry: geo } = context.style
  const size = 8
  const swatch = 0.26
  const right = geo.left + geo.width
  let x = geo.left
  let y = geo.legendY
  addText(slide, 'Legende:', {
    x,
    y,
    w: 0.65,
    h: LEGEND_ROW,
    fontFace: font,
    fontSize: size,
    bold: true,
    color: palette.muted,
    margin: 0,
    valign: 'middle',
    objectName: 'Legende',
  })
  x += 0.7
  for (const entry of entries) {
    const labelWidth = textWidth(entry.label, size, false, widthFactor) + 0.1
    const width = swatch + 0.06 + labelWidth + 0.2
    if (x + width > right && x > geo.left + 0.7) {
      x = geo.left
      y += LEGEND_ROW
    }
    slide.addShape('rect', {
      x,
      y: y + 0.025,
      w: swatch,
      h: LEGEND_ROW - 0.05,
      fill: { color: entry.style.fill },
      line: { color: entry.style.border, width: Math.min(entry.style.borderWidth, 1.5), dashType: entry.style.dashed ? 'dash' : 'solid' },
      objectName: 'Legende',
    })
    addText(slide, entry.label, {
      x: x + swatch + 0.06,
      y,
      w: labelWidth,
      h: LEGEND_ROW,
      fontFace: font,
      fontSize: size,
      color: palette.text,
      margin: 0,
      valign: 'middle',
      objectName: 'Legende',
    })
    x += width
  }
}

function drawOrgSlide(context: Context, deck: OrgDeck, layout: OrgLayoutSlide): void {
  const { palette } = context.style
  const slide = addSlide(context, { title: orgTitle(deck, layout), subtitle: orgPath(layout, context.style), side: context.subject })
  // Zuerst die Linien, damit die Kacheln darüber liegen.
  for (const line of layout.lines) {
    slide.addShape('line', {
      x: Math.min(line.x1, line.x2),
      y: Math.min(line.y1, line.y2),
      w: Math.abs(line.x2 - line.x1),
      h: Math.abs(line.y2 - line.y1),
      line: { color: palette.connector, width: 1 },
      objectName: 'Verbindung',
    })
  }
  const kinds = new Set<TileKind>()
  for (const box of layout.boxes) {
    const parent = deck.parentOf.get(box.node.id)
    const department = deck.departments.get(box.node.id) ?? ''
    // Die Abteilung steht an der obersten Kachel und dort, wo sie wechselt; darunter wäre sie nur Wiederholung.
    const showDepartment = box.level === 0 || parent === undefined || parent === null || department !== (deck.departments.get(parent) ?? '')
    const tile = buildTile({
      node: box.node,
      mode: deck.mode,
      findings: deck.findings.get(box.node.id),
      obsConflict: deck.obsNodes.has(box.node.id),
      department: showDepartment ? department : '',
      width: box.width,
      height: box.height,
      style: context.style,
      ...(box.detailSlide === undefined ? {} : { detailSlide: deck.first + box.detailSlide }),
    })
    kinds.add(tile.kind)
    addTile(context, slide, box, tile, `Stelle ${cleanText(box.node.id)}`)
  }
  addLegend(context, slide, legendEntries(kinds, palette))
}

function drawEmptyOrg(context: Context, name: string, message: string): void {
  const { font, palette, geometry: geo } = context.style
  const slide = addSlide(context, { title: name, side: context.subject })
  addText(slide, message, {
    x: geo.left,
    y: geo.contentTop + 1.45,
    w: geo.width,
    h: 1.2,
    fontFace: font,
    fontSize: 16,
    italic: true,
    color: palette.muted,
    align: 'center',
    valign: 'middle',
    objectName: 'Hinweis',
  })
}

// ---------------------------------------------------------------------------------------------------------------------
// Tabellen (Management Summary, TOM-Bilanz)
// ---------------------------------------------------------------------------------------------------------------------

const CELL_PAD_X = 0.08
const CELL_PAD_Y = 0.03

interface Column {
  width: number
  align: 'left' | 'right'
}

interface Cell {
  text: string
  bold?: boolean
  color?: string
  fill?: string
}

interface FittedRow {
  cells: Cell[]
  /** Höhe der Zeile in Zoll */
  height: number
}

/** Text einer Zelle: bleibt er innerhalb der erlaubten Zeilen, unverändert, sonst gekürzt. */
function fitCell(text: string, width: number, size: number, bold: boolean, maxLines: number, widthFactor: number): { text: string; lines: number } {
  const cleaned = cleanText(text)
  const wrapped = wrapText(cleaned, width, size, bold, widthFactor)
  if (wrapped.length <= maxLines) return { text: cleaned, lines: Math.max(1, wrapped.length) }
  return { text: fitLines(cleaned, width, size, bold, maxLines, widthFactor).join(' '), lines: maxLines }
}

/** Kürzt die Zellen einer Zeile auf `maxLines` Zeilen und berechnet die Zeilenhöhe, damit PowerPoint sie nicht vergrößert. */
function fitRow(cells: readonly Cell[], columns: readonly Column[], size: number, maxLines: number, widthFactor: number): FittedRow {
  let lines = 1
  const fitted = cells.map((cell, index) => {
    const result = fitCell(cell.text, columns[index].width - 2 * CELL_PAD_X, size, cell.bold === true, maxLines, widthFactor)
    lines = Math.max(lines, result.lines)
    return { ...cell, text: result.text }
  })
  return { cells: fitted, height: (lines * size * LINE_FACTOR) / 72 + 2 * CELL_PAD_Y }
}

/** Verteilt Zeilen der Höhe nach auf Seiten (Indizes), ohne eine Seite zu überschreiten. */
function paginate(heights: readonly number[], available: number): number[][] {
  const pages: number[][] = []
  let current: number[] = []
  let used = 0
  heights.forEach((height, index) => {
    if (current.length > 0 && used + height > available) {
      pages.push(current)
      current = []
      used = 0
    }
    current.push(index)
    used += height
  })
  if (current.length > 0) pages.push(current)
  return pages
}

interface TablePage {
  rows: FittedRow[]
  /** Index der ersten Zeile in der ganzen Tabelle (für die Streifen) */
  start: number
}

interface PlannedTable {
  columns: Column[]
  size: number
  header: FittedRow
  pages: TablePage[]
}

function planTable(
  columns: Column[],
  size: number,
  maxLines: number,
  header: readonly Cell[],
  rows: readonly (readonly Cell[])[],
  available: number,
  widthFactor: number,
): PlannedTable {
  const fittedHeader = fitRow(header, columns, size, 2, widthFactor)
  const fitted = rows.map((row) => fitRow(row, columns, size, maxLines, widthFactor))
  const pages = paginate(
    fitted.map((row) => row.height),
    available - fittedHeader.height,
  ).map((indexes) => ({ rows: indexes.map((index) => fitted[index]), start: indexes[0] }))
  return { columns, size, header: fittedHeader, pages }
}

function addTablePage(context: Context, slide: PptxGenJS.Slide, table: PlannedTable, page: TablePage, y: number): number {
  const { font, palette, geometry: geo } = context.style
  const toRow = (row: FittedRow, striped: boolean, header: boolean): PptxGenJS.TableRow =>
    row.cells.map((cell, index) => ({
      text: cell.text,
      options: {
        fontFace: font,
        lang: LANGUAGE,
        fontSize: table.size,
        bold: header || cell.bold === true,
        color: header ? 'FFFFFF' : (cell.color ?? palette.text),
        align: table.columns[index].align,
        valign: 'middle',
        ...(header ? { fill: { color: palette.primary } } : cell.fill ? { fill: { color: cell.fill } } : striped ? { fill: { color: palette.stripe } } : {}),
      },
    }))
  const rows = [
    toRow(table.header, false, true),
    ...page.rows.map((row, index) => toRow(row, (page.start + index) % 2 === 1, false)),
  ]
  const heights = [table.header.height, ...page.rows.map((row) => row.height)]
  const total = heights.reduce((sum, height) => sum + height, 0)
  slide.addTable(rows, {
    x: geo.left,
    y,
    w: geo.width,
    h: total,
    colW: table.columns.map((column) => column.width),
    rowH: heights,
    border: { type: 'solid', pt: 0.75, color: palette.tableBorder },
    // Zellränder in Zoll, oben, rechts, unten, links
    margin: [CELL_PAD_Y, CELL_PAD_X, CELL_PAD_Y, CELL_PAD_X],
    objectName: 'Tabelle',
  })
  return total
}

interface Notice {
  title: string
  text: string
  /** Höhe des Kastens in Zoll */
  height: number
  fill: string
  border: string
  color: string
}

const NOTICE_SIZE = 10

function makeNotice(style: PptxStyle, title: string, detail: string, colors: Pick<Notice, 'fill' | 'border' | 'color'>): Notice {
  const fitted = fitCell(detail, style.geometry.width - 0.4, NOTICE_SIZE, false, 4, style.widthFactor)
  const height = 0.14 + (11 * LINE_FACTOR) / 72 + (fitted.lines * NOTICE_SIZE * LINE_FACTOR) / 72 + 0.14
  return { title: cleanText(title), text: fitted.text, height, ...colors }
}

function addNotice(context: Context, slide: PptxGenJS.Slide, notice: Notice, y: number): void {
  const { font, palette, geometry: geo } = context.style
  addText(
    slide,
    [
      { text: notice.title, options: { fontFace: font, fontSize: 11, bold: true, color: notice.color, breakLine: true } },
      { text: notice.text, options: { fontFace: font, fontSize: NOTICE_SIZE, color: palette.text } },
    ],
    {
      shape: 'rect',
      x: geo.left,
      y,
      w: geo.width,
      h: notice.height,
      fill: { color: notice.fill },
      line: { color: notice.border, width: 2 },
      margin: [9, 9, 5, 5],
      align: 'left',
      valign: 'middle',
      fit: 'none',
      objectName: 'Hinweis',
    },
  )
}

// Management Summary -------------------------------------------------------------------------------------------------

/** Rundet auf 0,01 Zoll, damit Abstände zur Oberkante des Inhalts keine Rechenreste tragen. */
const inches = (value: number) => Math.round(value * 100) / 100

function summaryColumns(geo: PageGeometry): Column[] {
  return [
    { width: 5.4, align: 'left' },
    { width: geo.width - 5.4, align: 'left' },
  ]
}

interface SummaryPlan {
  table: PlannedTable
  /** Warnkasten zu Konflikten mit der Regelungsabrede (OBS) unter der letzten Seite der Tabelle */
  obs: Notice | null
}

/** Oberkante der Tabelle der Summary: unter der Überschrift „Management Summary“. */
const summaryTableTop = (geo: PageGeometry) => inches(geo.contentTop + 0.5)
/** Oberkante der Tabelle auf den TOM-Folien: Dort steht keine Überschrift über der Tabelle. */
const tomTableTop = (geo: PageGeometry) => inches(geo.contentTop + 0.15)

/** Die Kennzahlen verweisen auf Abschnitte der Beschlussvorlage; auf der Folie steht dazu, wo sie zu finden sind. */
const SECTION_REFERENCE = /siehe Abschnitt (\d+)/g

function planSummary(doc: MeetingDocument, style: PptxStyle): SummaryPlan {
  const geo = style.geometry
  const obs =
    doc.obsConflicts.length === 0
      ? null
      : makeNotice(
          style,
          `${OBS_NOTICE_TITLE}: ${doc.obsConflicts.length} Konflikt${doc.obsConflicts.length === 1 ? '' : 'e'} mit der Regelungsabrede (OBS)`,
          OBS_NOTICE_TEXT,
          { fill: 'FEE2E2', border: 'B91C1C', color: '7F1D1D' },
        )
  const reserve = obs ? obs.height + 0.15 : 0
  const table = planTable(
    summaryColumns(geo),
    10,
    3,
    [{ text: 'Prüfpunkt' }, { text: 'Ergebnis' }],
    doc.summary.map((row) => [
      { text: row.label, bold: true },
      { text: row.value.replace(SECTION_REFERENCE, 'siehe Beschlussvorlage, Abschnitt $1') },
    ]),
    geo.contentBottom - summaryTableTop(geo) - reserve,
    style.widthFactor,
  )
  return { table, obs }
}

/** Zeile unter dem Titel der ersten Folie: Fachbereich, Sitzung, TOP, Übergangsmandat. */
function metaLine(meta: MeetingMeta): string {
  const agenda = agendaLabel(meta)
  return [
    meta.division && `Fachbereich: ${meta.division}`,
    ISO_DATE.test(meta.meetingDate) && `Sitzung: ${formatDate(meta.meetingDate)}`,
    agenda,
    meta.transitionMandate && TRANSITION_MANDATE_LABEL,
  ]
    .filter(Boolean)
    .join(' · ')
}

function drawSummary(context: Context, doc: MeetingDocument, plan: SummaryPlan): void {
  const { font, palette, geometry: geo } = context.style
  plan.table.pages.forEach((page, index) => {
    const last = index === plan.table.pages.length - 1
    const slide = addSlide(context, {
      title: doc.subject,
      subtitle: [index === 0 ? 'Management Summary' : 'Management Summary (Fortsetzung)', index === 0 ? metaLine(doc.meta) : '']
        .filter(Boolean)
        .join(' · '),
    })
    addText(slide, 'Management Summary', {
      x: geo.left,
      y: inches(geo.contentTop + 0.03),
      w: geo.width,
      h: 0.38,
      fontFace: font,
      fontSize: 14,
      bold: true,
      color: palette.primary,
      margin: 0,
      valign: 'middle',
      objectName: 'Überschrift',
    })
    const top = summaryTableTop(geo)
    const used = addTablePage(context, slide, plan.table, page, top)
    if (last && plan.obs) addNotice(context, slide, plan.obs, top + used + 0.15)
  })
}

// TOM- und FTE-Bilanz ------------------------------------------------------------------------------------------------

/** Spaltenbreiten der TOM-Tabelle; die letzte (Begründung) nimmt den Rest der Breite. */
const tomColumnWidths = (geo: PageGeometry) => [3.1, 1.2, 1.35, 1.35, 1.15, 0.95, geo.width - 9.1]

interface TomPlan {
  table: PlannedTable
  notice: Notice | null
}

function planTom(doc: MeetingDocument, style: PptxStyle): TomPlan | null {
  const tom = doc.tom
  if (!tom) return null
  const geo = style.geometry
  const columns: Column[] = tomColumnWidths(geo).map((width, index) => ({
    width,
    align: index >= 1 && index <= 5 ? 'right' : 'left',
  }))
  const cells = (row: TomRow, extra: Partial<Cell> = {}): Cell[] =>
    [row.name, row.istFte, row.keepFte, row.transferFte, row.cutFte, row.newFte, row.rationale].map((text) => ({ text, ...extra }))
  const alertText = [tom.alert?.detail ?? '', tom.unbalanced.length > 0 ? `Nicht bilanziert: ${tom.unbalanced.join(', ')}.` : '']
    .filter(Boolean)
    .join(' ')
  const notice =
    tom.alert || tom.unbalanced.length > 0
      ? makeNotice(style, tom.alert?.title ?? 'Hinweis zur Bilanz', alertText, { fill: 'FFFBEB', border: 'D97706', color: '78350F' })
      : null
  const table = planTable(
    columns,
    9,
    4,
    TOM_COLUMNS.map((text) => ({ text })),
    [...tom.rows.map((row) => cells(row)), cells(tom.total, { bold: true, fill: style.palette.total })],
    geo.contentBottom - tomTableTop(geo) - (notice ? notice.height + 0.15 : 0),
    style.widthFactor,
  )
  return { table, notice }
}

function drawTom(context: Context, plan: TomPlan): void {
  const top = tomTableTop(context.style.geometry)
  plan.table.pages.forEach((page, index) => {
    const last = index === plan.table.pages.length - 1
    const slide = addSlide(context, {
      title: 'TOM- und FTE-Bilanz',
      subtitle: `Makro-Übersicht der Funktionsblöcke in FTE (§§ 111, 112 BetrVG, § 613a BGB)${index === 0 ? '' : ' · Fortsetzung'}`,
      side: context.subject,
    })
    const used = addTablePage(context, slide, plan.table, page, top)
    if (last && plan.notice) addNotice(context, slide, plan.notice, top + used + 0.15)
  })
}

// Mitarbeiter-Pool ---------------------------------------------------------------------------------------------------

/** Höchstens so viele Zeilen von Kacheln je Spalte; auf einer niedrigeren Fläche weniger. */
const POOL_ROWS = 5
const POOL_COLUMNS = 2
const POOL_GAP = 0.2
const POOL_TILE_GAP = 0.12
const POOL_TILE_HEIGHT = 0.84
const POOL_TILE_ROW_GAP = 0.08

const POOL_PANELS = [
  {
    title: POOL1_TITLE,
    color: 'B45309',
    description:
      'Zählt voll beim Personalabbau (§ 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG). ' +
      'Auch Personen, die dem Übergang widersprochen haben (§ 613a Abs. 6 BGB).',
  },
  {
    title: POOL2_TITLE,
    color: '4338CA',
    description:
      'Kein Personalabbau: Der Übergang ist zur Dokumentation für den Interessenausgleich vorgesehen. Ein Widerspruch ' +
      '(§ 613a Abs. 6 BGB) verschiebt die Person in Pool 1.',
  },
] as const

function isPoolFinding(finding: DiffFinding): finding is PoolFinding {
  return finding.kind === 'VERBLEIB_POOL'
}

function drawPool(context: Context, pool1: readonly PoolFinding[], pool2: readonly PoolFinding[], diff: DiffResult): void {
  const { font, widthFactor, palette, geometry: geo } = context.style
  const panelWidth = (geo.width - POOL_GAP) / 2
  const tileWidth = (panelWidth - POOL_TILE_GAP) / POOL_COLUMNS
  const top = inches(geo.contentTop + 0.05)
  const tilesTop = inches(geo.contentTop + 0.9)
  // So viele Zeilen von Kacheln, wie bis zur Unterkante des Inhalts passen (im Standardentwurf fünf).
  const rows = Math.max(1, Math.min(POOL_ROWS, Math.floor((geo.contentBottom - tilesTop + POOL_TILE_ROW_GAP) / (POOL_TILE_HEIGHT + POOL_TILE_ROW_GAP))))
  const perPage = rows * POOL_COLUMNS
  const pages = Math.max(1, Math.ceil(pool1.length / perPage), Math.ceil(pool2.length / perPage))
  for (let page = 0; page < pages; page++) {
    const slide = addSlide(context, {
      title: 'Mitarbeiter-Pool im SOLL',
      subtitle: `Pool 1: ${pool1.length} · Pool 2: ${pool2.length} Personen${pages > 1 ? ` · Seite ${page + 1}/${pages}` : ''}`,
      side: context.subject,
    })
    for (const [panelIndex, people] of [pool1, pool2].entries()) {
      const panel = POOL_PANELS[panelIndex]
      const x = geo.left + panelIndex * (panelWidth + POOL_GAP)
      addText(slide, `${panel.title} (${people.length})`, {
        shape: 'rect',
        x,
        y: top,
        w: panelWidth,
        h: 0.36,
        fill: { color: panel.color },
        fontFace: font,
        fontSize: 11,
        bold: true,
        color: 'FFFFFF',
        margin: [8, 8, 2, 2],
        valign: 'middle',
        fit: 'none',
        objectName: `Pool ${panelIndex + 1}`,
      })
      addText(slide, fitCell(panel.description, panelWidth - 0.1, 8.5, false, 2, widthFactor).text, {
        x,
        y: top + 0.4,
        w: panelWidth,
        h: 0.4,
        fontFace: font,
        fontSize: 8.5,
        color: palette.muted,
        margin: 0,
        valign: 'top',
        objectName: `Pool ${panelIndex + 1} Erläuterung`,
      })
      const shown = people.slice(page * perPage, (page + 1) * perPage)
      if (shown.length === 0) {
        addText(slide, 'Keine Personen', {
          x,
          y: tilesTop,
          w: panelWidth,
          h: 0.4,
          fontFace: font,
          fontSize: 11,
          italic: true,
          color: palette.muted,
          margin: 0,
          valign: 'middle',
          objectName: `Pool ${panelIndex + 1} leer`,
        })
      }
      for (const [index, finding] of shown.entries()) {
        const rect: Rect = {
          x: x + (index % POOL_COLUMNS) * (tileWidth + POOL_TILE_GAP),
          y: tilesTop + Math.floor(index / POOL_COLUMNS) * (POOL_TILE_HEIGHT + POOL_TILE_ROW_GAP),
          width: tileWidth,
          height: POOL_TILE_HEIGHT,
        }
        const tile = buildPoolTile({ finding, fte: diff.pool[finding.poolIndex]?.fte, width: rect.width, height: rect.height, style: context.style })
        addTile(context, slide, rect, tile, `Person ${page * perPage + index + 1} Pool ${panelIndex + 1}`)
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------

function parentIndex(tree: OrgTree): Map<string, string | null> {
  const result = new Map<string, string | null>()
  const walk = (nodes: OrgTree, parent: string | null) => {
    for (const node of nodes) {
      result.set(node.id, parent)
      walk(node.children, node.id)
    }
  }
  walk(tree, null)
  return result
}

/** Gibt dem Browser Gelegenheit zu zeichnen, damit die Oberfläche bei großen Organisationen nicht einfriert. */
const yieldToBrowser = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/** Erzeugt die PowerPoint-Datei als Blob. */
export async function createOrgPowerPoint(options: PowerPointOptions): Promise<Blob> {
  const { ist, soll, diff, meta, scope } = options
  const createdAt = options.createdAt ?? todayIso()
  const doc = buildMeetingDocument(ist, soll, diff, { meta, createdAt, tom: options.tom })

  const pres = new PptxGenJS()
  pres.layout = 'LAYOUT_WIDE'
  pres.title = `${doc.subject} – Organigramm`
  pres.subject = 'Organigramm IST/SOLL'
  pres.author = 'BR-OrgBoard'
  pres.company = ''
  const style = resolveStyle(options.design)
  pres.theme = { headFontFace: style.font, bodyFontFace: style.font }
  const context: Context = {
    pres,
    subject: doc.subject,
    footer: [options.versionLabel?.trim() || 'BR-OrgBoard', `Stand ${formatDate(createdAt)}`].join(' · '),
    style,
  }

  const withIst = scope !== 'soll'
  const withSoll = scope !== 'ist'
  const summary = scope === 'both' ? planSummary(doc, style) : null
  const tom = scope === 'both' ? planTom(doc, style) : null
  const layoutOptions = { area: style.geometry.chart, tileHeight: style.geometry.tileHeight }
  const istSlides = withIst ? layoutOrgSlides(ist, layoutOptions) : []
  const sollSlides = withSoll ? layoutOrgSlides(soll, layoutOptions) : []
  const poolFindings = withSoll ? diff.findings.filter(isPoolFinding) : []

  // Verweise auf Detail-Folien brauchen die Nummer der ersten Folie des Organigramms in der fertigen Datei.
  const istFirst = 1 + (summary?.table.pages.length ?? 0) + (tom?.table.pages.length ?? 0)
  const sollFirst = istFirst + (withIst ? Math.max(1, istSlides.length) : 0)

  if (summary) drawSummary(context, doc, summary)
  if (tom) drawTom(context, tom)

  const deck = (name: string, mode: 'ist' | 'soll', first: number, tree: OrgTree): OrgDeck => ({
    name,
    mode,
    first,
    departments: effectiveDepartments(tree),
    findings: mode === 'soll' ? groupFindingsByNode(diff.findings) : new Map(),
    obsNodes: mode === 'soll' ? new Set(doc.obsConflicts.flatMap((conflict) => conflict.nodeIds)) : new Set(),
    parentOf: parentIndex(tree),
  })

  if (withIst) {
    if (istSlides.length === 0) {
      drawEmptyOrg(
        context,
        'IST-Organigramm',
        meta.transitionMandate
          ? 'Kein IST erfasst (Übergangsmandat, § 21a BetrVG): Beim neuen Arbeitgeber liegt noch kein IST-Zustand vor.'
          : 'Im IST sind keine Stellen erfasst.',
      )
    }
    const istDeck = deck('IST-Organigramm', 'ist', istFirst, ist)
    for (const layout of istSlides) {
      drawOrgSlide(context, istDeck, layout)
      await yieldToBrowser()
    }
  }
  if (withSoll) {
    if (sollSlides.length === 0) drawEmptyOrg(context, 'SOLL-Organigramm', 'Im SOLL sind keine Stellen erfasst.')
    const sollDeck = deck('SOLL-Organigramm', 'soll', sollFirst, soll)
    for (const layout of sollSlides) {
      drawOrgSlide(context, sollDeck, layout)
      await yieldToBrowser()
    }
    if (poolFindings.length > 0) {
      drawPool(
        context,
        poolFindings.filter((finding) => finding.transfer !== true),
        poolFindings.filter((finding) => finding.transfer === true),
        diff,
      )
    }
  }

  const output = await pres.write({ outputType: 'blob', compression: true })
  if (!(output instanceof Blob)) throw new Error('Die PowerPoint-Datei konnte nicht erzeugt werden.')
  // Die Bibliothek liefert den Typ „application/zip“; mit dem Typ der Präsentation ordnen Browser die Datei richtig zu.
  return new Blob([output], { type: PPTX_MIME_TYPE })
}

/** Lädt das Organigramm als BR-OrgChart_<Titel>_<Datum>.pptx herunter und gibt den Dateinamen zurück. */
export async function downloadOrgPowerPoint(options: PowerPointOptions): Promise<string> {
  const fileName = orgChartFileName(options.meta, options.scope, options.createdAt)
  downloadBlob(fileName, await createOrgPowerPoint(options))
  return fileName
}
