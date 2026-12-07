import type { DiffFinding, EmployeeNode, FindingKind, PoolFinding } from '../types.ts'
import { formatFte, formatPercent } from './fte.ts'
import { TILE_PRIORITY, shortGrade } from './findingText.ts'
import { occupancyOf, occupantName } from './occupancy.ts'
import { TILE_HEIGHT } from './orgLayout.ts'
import { OBJECTION_LABEL, TRANSFER_CONSENT_LABELS, transferConsentOf } from './pool.ts'
import { DEFAULT_PALETTE, DEFAULT_STYLE, type NeutralKind, type PptxPalette, type PptxStyle } from './pptxStyle.ts'
import { cleanText, fitLines, truncateText } from './textMetrics.ts'

/**
 * Inhalt und Farben der Kacheln auf den Folien, unabhängig von PowerPoint: Eine Kachel ist ein Rechteck mit Text, den
 * `pptxExport.ts` in eine Form schreibt. Der Text ist vorab gekürzt (siehe `textMetrics.ts`), damit er in die Kachel passt.
 *
 * Farben im SOLL wie in der Oberfläche: Gelb = Versetzung (§ 99), Grün gestrichelt = Vakanz (§ 93), Lila bzw. Rosé =
 * Höher- bzw. Rückgruppierung, Rot dick = Konflikt mit der Regelungsabrede (OBS), Grau gestrichelt = außerhalb der
 * BR-Zuständigkeit. Das IST ist neutral blaugrau. Die neutralen Farben und die Schrift stammen aus dem Stil des Exports
 * (`pptxStyle.ts`, mit Design-Profil aus der Vorlage); die Farben mit fachlicher Bedeutung sind fest.
 */

/** Innenabstand des Textes in der Kachel in Punkt. */
export const TILE_MARGIN = { x: 4.5, y: 2.5 } as const

/** Zeilenhöhe in Vielfachen des Schriftgrads (einfacher Zeilenabstand von Calibri). */
export const LINE_FACTOR = 1.22

/** Höhe in Punkt, die der Text einer Kachel von ihrem Innenraum frei lässt. */
const BODY_RESERVE = 3

/** Eine Zeile Text in einer Kachel; Schriftgrade in Punkt. */
export interface TileLine {
  text: string
  size: number
  bold: boolean
  italic: boolean
  color: string
  /** Die Zeile verweist auf diese Folie (1-basiert) */
  link?: number
}

export interface TileStyle {
  fill: string
  border: string
  /** Rahmenstärke in Punkt */
  borderWidth: number
  dashed: boolean
}

/** Art einer Kachel: bestimmt Farbe und Legendeneintrag. */
export type TileKind =
  | 'plain'
  | 'plainIst'
  | 'notBr'
  | 'vacant'
  | 'outside'
  | 'obs'
  | 'pool1'
  | 'pool1Objection'
  | 'pool2'
  | Exclude<FindingKind, 'VERBLEIB_POOL'>

export interface Tile {
  kind: TileKind
  style: TileStyle
  lines: TileLine[]
}

interface KindStyle extends TileStyle {
  /** Textfarbe des Status-Badges */
  text: string
  /** Eintrag der Legende; ohne Eintrag erscheint die Art nicht in der Legende */
  legend?: string
}

/** Rahmen und Legende der neutralen Arten; ihre Farben kommen aus der Palette des Stils (`PptxPalette.kinds`). */
const NEUTRAL_SHAPES: Readonly<Record<NeutralKind, Pick<KindStyle, 'borderWidth' | 'dashed' | 'legend'>>> = {
  plain: { borderWidth: 1, dashed: false },
  plainIst: { borderWidth: 1, dashed: false },
  notBr: { borderWidth: 1, dashed: false, legend: 'Stelle außerhalb BR-Zuständigkeit' },
  vacant: { borderWidth: 1.25, dashed: true, legend: 'Vakante Stelle' },
  outside: { borderWidth: 1.25, dashed: true, legend: 'Änderung außerhalb BR-Zuständigkeit' },
}

/** Die Arten mit fachlicher Bedeutung: Ihre Farben ändern sich mit keinem Design. */
const SIGNAL_STYLES: Readonly<Record<Exclude<TileKind, NeutralKind>, KindStyle>> = {
  obs: { fill: 'FEE2E2', border: 'B91C1C', borderWidth: 3, dashed: false, text: '7F1D1D', legend: 'OBS-Konflikt (Regelungsabrede)' },
  pool1: { fill: 'FFFBEB', border: 'D97706', borderWidth: 1.5, dashed: false, text: '78350F' },
  pool1Objection: { fill: 'FFF7ED', border: 'C2410C', borderWidth: 2, dashed: false, text: '9A3412' },
  pool2: { fill: 'EEF2FF', border: '4F46E5', borderWidth: 1.5, dashed: false, text: '3730A3' },
  NEUE_STELLE_93: { fill: 'F0FDF4', border: '16A34A', borderWidth: 1.75, dashed: true, text: '14532D', legend: 'Vakanz / neue Stelle (§ 93)' },
  ZUGANG_99: { fill: 'DCFCE7', border: '16A34A', borderWidth: 1.75, dashed: false, text: '14532D', legend: 'Zugang / Einstellung (§ 99)' },
  VERSETZUNG_99: { fill: 'FEF9C3', border: 'CA8A04', borderWidth: 1.75, dashed: false, text: '713F12', legend: 'Versetzung (§ 99)' },
  HOEHERGRUPPIERUNG: { fill: 'F3E8FF', border: '9333EA', borderWidth: 1.75, dashed: false, text: '581C87', legend: 'Höhergruppierung (§ 99)' },
  RUECKGRUPPIERUNG: { fill: 'FFE4E6', border: 'E11D48', borderWidth: 1.75, dashed: false, text: '881337', legend: 'Rückgruppierung (§ 99)' },
  EINGRUPPIERUNG: { fill: 'EDE9FE', border: '7C3AED', borderWidth: 1.75, dashed: false, text: '4C1D95', legend: 'Ein-/Umgruppierung (§ 99)' },
  FREMDPERSONAL_92: { fill: 'CCFBF1', border: '0D9488', borderWidth: 1.75, dashed: false, text: '134E4A', legend: 'Fremdpersonal (§ 92)' },
  WEGFALL: { fill: 'FEF2F2', border: 'EF4444', borderWidth: 1.75, dashed: false, text: '7F1D1D', legend: 'Bisherige Besetzung entfällt' },
  STELLENAENDERUNG: { fill: 'E0F2FE', border: '0284C7', borderWidth: 1.75, dashed: false, text: '0C4A6E', legend: 'Stelle geändert' },
  FUEHRUNGSSPANNE: { fill: 'FFEDD5', border: 'EA580C', borderWidth: 1.75, dashed: false, text: '7C2D12', legend: 'Kritische Führungsspanne' },
}

const isNeutral = (kind: TileKind): kind is NeutralKind => kind in NEUTRAL_SHAPES

function kindStyle(kind: TileKind, palette: PptxPalette): KindStyle {
  return isNeutral(kind) ? { ...NEUTRAL_SHAPES[kind], ...palette.kinds[kind] } : SIGNAL_STYLES[kind]
}

function isStatusKind(kind: FindingKind): kind is Exclude<FindingKind, 'VERBLEIB_POOL'> {
  return kind !== 'VERBLEIB_POOL'
}

/** Reihenfolge der Legende: zuerst die Alarme, dann die Befunde nach Rang, zuletzt die grauen Arten. */
const LEGEND_ORDER: readonly TileKind[] = ['obs', ...TILE_PRIORITY.filter(isStatusKind), 'outside', 'vacant', 'notBr']

export interface LegendEntry {
  kind: TileKind
  label: string
  style: TileStyle
}

/** Legende zu den Arten, die auf der Folie vorkommen (in fester Reihenfolge); Arten ohne Legendeneintrag fehlen. */
export function legendEntries(kinds: Iterable<TileKind>, palette: PptxPalette = DEFAULT_PALETTE): LegendEntry[] {
  const present = new Set(kinds)
  return LEGEND_ORDER.filter((kind) => present.has(kind) && kindStyle(kind, palette).legend !== undefined).map((kind) => ({
    kind,
    label: kindStyle(kind, palette).legend ?? '',
    style: styleOf(kind, palette),
  }))
}

export function styleOf(kind: TileKind, palette: PptxPalette = DEFAULT_PALETTE): TileStyle {
  const { fill, border, borderWidth, dashed } = kindStyle(kind, palette)
  return { fill, border, borderWidth, dashed }
}

const VACANCY_BADGES = {
  NEU: 'Neue Stelle § 93',
  FREI_GEWORDEN: 'Stelle wird frei § 93',
  GEAENDERT: 'Vakanz geändert § 93',
} as const

/** Kurztext zum Prüfpunkt für das Badge in der Kachel. */
export function badgeLabel(finding: DiffFinding): string {
  switch (finding.kind) {
    case 'VERSETZUNG_99':
      return 'Versetzung § 99'
    case 'HOEHERGRUPPIERUNG':
      return `Höhergruppierung ${shortGrade(finding.oldGrade)}→${shortGrade(finding.newGrade)}`
    case 'RUECKGRUPPIERUNG':
      return `Rückgruppierung ${shortGrade(finding.oldGrade)}→${shortGrade(finding.newGrade)}`
    case 'EINGRUPPIERUNG':
      return `Eingruppierung ${shortGrade(finding.oldGrade)}→${shortGrade(finding.newGrade)}`
    case 'NEUE_STELLE_93':
      if (finding.origin !== 'TEILVAKANZ') return VACANCY_BADGES[finding.origin]
      return finding.openFte === undefined ? 'Teilvakanz § 93' : `Teilvakanz ${percent(finding.openFte)} § 93`
    case 'ZUGANG_99':
      return 'Zugang § 99'
    case 'FUEHRUNGSSPANNE':
      return `Führungsspanne ${finding.directReports}`
    case 'WEGFALL':
      return 'Besetzung entfällt'
    case 'FREMDPERSONAL_92':
      return 'Fremdpersonal § 92'
    case 'STELLENAENDERUNG':
      return 'Stelle geändert'
    case 'VERBLEIB_POOL':
      return 'Mitarbeiter-Pool'
  }
}

/** Rang eines Prüfpunkts für Farbe und Badge; Befunde außerhalb der Rangliste stehen hinten. */
function rankOf(kind: FindingKind): number {
  const index = TILE_PRIORITY.indexOf(kind)
  return index === -1 ? TILE_PRIORITY.length : index
}

/** Art und Badge-Text einer Stelle des SOLL aus ihren Prüfpunkten. */
function sollStatus(
  node: EmployeeNode,
  findings: readonly DiffFinding[],
  obsConflict: boolean,
  vacant: boolean,
): { kind: TileKind; badge: string[] } {
  const ranked = (list: readonly DiffFinding[]) =>
    [...list].filter((finding) => isStatusKind(finding.kind)).sort((a, b) => rankOf(a.kind) - rankOf(b.kind))
  const relevant = ranked(findings.filter((finding) => finding.brRelevant))
  const labels = [...new Set(relevant.map(badgeLabel))]
  if (obsConflict) return { kind: 'obs', badge: ['OBS-Konflikt', ...labels] }
  const dominant = relevant[0]
  if (dominant && isStatusKind(dominant.kind)) return { kind: dominant.kind, badge: labels }
  if (findings.length > 0) {
    const all = [...new Set(ranked(findings).map(badgeLabel))]
    return { kind: 'outside', badge: [`außerhalb BR: ${all.join(' · ')}`] }
  }
  if (vacant) return { kind: 'vacant', badge: [] }
  return { kind: node.isBrRelevant ? 'plain' : 'notBr', badge: [] }
}

/** Schriftgrade (Punkt) je nach Breite der Kachel: schmale Kacheln bekommen etwas kleinere Schrift, nie unter 7,5 pt. */
function fontSizes(width: number): { head: number; body: number; small: number } {
  if (width >= 1.95) return { head: 9, body: 8, small: 7.5 }
  if (width >= 1.75) return { head: 8.5, body: 8, small: 7.5 }
  return { head: 8, body: 7.5, small: 7.5 }
}

function heightOf(lines: readonly TileLine[]): number {
  return lines.reduce((sum, line) => sum + line.size * LINE_FACTOR, 0)
}

/** Platz für Text in einer Kachel der Höhe `height` (Zoll), in Punkt; ein Rest bleibt frei, damit der Text nie am Rand klebt. */
function bodyHeight(height: number): number {
  return height * 72 - 2 * TILE_MARGIN.y - BODY_RESERVE
}

/** Breite des Textes in einer Kachel der Breite `width` (Zoll). */
function innerWidth(width: number): number {
  return width - (2 * TILE_MARGIN.x) / 72
}

/** Merkmale einer Stelle in eckigen Klammern: [FRA] [INT] [G9] [0,6 FTE]. */
function metaText(node: EmployeeNode, fte: number | null): string {
  return [
    node.location ? `[${node.location}]` : '',
    `[${node.isInternal ? 'INT' : 'EXT'}]`,
    node.grade === null ? '' : `[G${node.grade}]`,
    fte === null ? '' : `[${formatFte(fte)} FTE]`,
  ]
    .filter(Boolean)
    .join(' ')
}

export interface TileInput {
  node: EmployeeNode
  /** Ein Organigramm des IST bleibt neutral; im SOLL färben die Prüfpunkte die Kachel. */
  mode: 'ist' | 'soll'
  /** Prüfpunkte der Stelle (nur im SOLL) */
  findings?: readonly DiffFinding[]
  /** Die Stelle ist an einem Konflikt mit der Regelungsabrede (OBS) beteiligt */
  obsConflict?: boolean
  /** Wirksame Abteilung der Stelle; leer, wenn die Kachel sie nicht nennen soll */
  department?: string
  /** Breite und Höhe der Kachel in Zoll */
  width: number
  height?: number
  /** Folie (1-basiert), auf der die Unterstellten der Stelle stehen; die Kachel verweist darauf */
  detailSlide?: number
  /** Farben und Schriftbreite; Standard: der Standardentwurf */
  style?: PptxStyle
}

/** Anteil als Prozent mit geschütztem Leerzeichen („60 %“), damit er nicht am Zeilenende vom Prozentzeichen getrennt wird. */
const percent = (value: number) => formatPercent(value).replace(' ', '\u00A0')

/** Besetzung einer Stelle in der Kachel: Kopfzeile mit der Person, ggf. eine Zeile mit den Anteilen. */
function occupationLines(node: EmployeeNode): { head: string; vacant: boolean; shares: string } {
  const occupancy = occupancyOf(node)
  if (occupancy.headcount === 0) return { head: `${node.id} · Vakant`, vacant: true, shares: '' }
  if (occupancy.headcount > 1) {
    const shares = occupancy.occupants.map((person) => `${occupantName(person)} (${percent(person.fte)})`).join(' / ')
    return {
      head: `${node.id} · Geteilte Stelle`,
      vacant: false,
      shares: occupancy.partiallyVacant ? `${shares} · frei ${percent(occupancy.remainingFte)}` : shares,
    }
  }
  return {
    head: `${node.id} · ${occupantName(occupancy.occupants[0])}`,
    vacant: false,
    shares: occupancy.partiallyVacant ? `${percent(occupancy.occupiedFte)} besetzt · ${percent(occupancy.remainingFte)} frei` : '',
  }
}

/** Zeigt die Kachel den Arbeitszeitanteil? Nur, wenn er von einer vollen Stelle abweicht. */
function fteTag(node: EmployeeNode): number | null {
  const { headcount, occupiedFte, capacity } = occupancyOf(node)
  const shown = headcount === 1 ? occupiedFte : capacity
  return shown === 1 ? null : shown
}

/** Baut die Kachel einer Stelle: Badge, Person, Bezeichnung, Merkmale; zu viel Text fällt von hinten nach vorn weg. */
export function buildTile(input: TileInput): Tile {
  const { node, mode, width } = input
  const height = input.height ?? TILE_HEIGHT
  const { palette, widthFactor } = input.style ?? DEFAULT_STYLE
  const colors = palette.tile
  const size = fontSizes(width)
  const textWidth = innerWidth(width)
  const occupation = occupationLines(node)
  const { kind, badge } =
    mode === 'soll'
      ? sollStatus(node, input.findings ?? [], input.obsConflict === true, occupation.vacant)
      : { kind: occupation.vacant ? ('vacant' as const) : node.isBrRelevant ? ('plainIst' as const) : ('notBr' as const), badge: [] }
  const style = kindStyle(kind, palette)

  const line = (text: string, lineSize: number, bold: boolean, color: string, italic = false): TileLine => ({
    text,
    size: lineSize,
    bold,
    italic,
    color,
  })
  const single = (text: string, lineSize: number, bold: boolean, color: string, italic = false): TileLine[] => {
    const clean = cleanText(text)
    return clean === '' ? [] : [line(truncateText(clean, textWidth, lineSize, bold, widthFactor), lineSize, bold, color, italic)]
  }

  // Die Abteilung steht nicht noch einmal, wenn die Bezeichnung sie schon nennt („Head of Client Services“ in „Client Services“).
  const department = input.department?.trim() ?? ''
  const title = [
    node.title.trim(),
    node.title.toLowerCase().includes(department.toLowerCase()) ? '' : department,
  ]
    .filter(Boolean)
    .join(' · ')
  // Zu viel Text: erst die Bezeichnung auf eine Zeile, dann die Merkmale, dann die Bezeichnung ganz, zuletzt der Anteil auf eine Zeile.
  const variants = [
    { titleLines: 2, shareLines: 2, meta: true },
    { titleLines: 1, shareLines: 2, meta: true },
    { titleLines: 1, shareLines: 2, meta: false },
    { titleLines: 0, shareLines: 2, meta: false },
    { titleLines: 0, shareLines: 1, meta: false },
  ]
  let lines: TileLine[] = []
  for (const variant of variants) {
    const wrapped = (text: string, maxLines: number) =>
      maxLines === 0
        ? []
        : fitLines(cleanText(text), textWidth, size.body, false, maxLines, widthFactor).map((part) => line(part, size.body, false, colors.medium))
    lines = [
      ...single(badge.join(' · '), size.small, true, style.text),
      ...single(occupation.head, size.head, true, occupation.vacant ? colors.muted : colors.dark, occupation.vacant),
      ...wrapped(occupation.shares, variant.shareLines),
      ...wrapped(title, variant.titleLines),
      ...(variant.meta ? single(metaText(node, fteTag(node)), size.small, false, colors.muted) : []),
      ...(input.detailSlide === undefined
        ? []
        : [{ ...line(`→ Detail: Folie ${input.detailSlide}`, size.small, true, colors.link), link: input.detailSlide }]),
    ]
    if (heightOf(lines) <= bodyHeight(height)) break
  }
  return { kind, style: styleOf(kind, palette), lines }
}

export interface PoolTileInput {
  finding: PoolFinding
  /** Stellenanteil der bisherigen Stelle in FTE; fehlt er, gilt eine volle Stelle */
  fte?: number
  width: number
  height: number
  /** Farben und Schriftbreite; Standard: der Standardentwurf */
  style?: PptxStyle
}

/** Baut die Kachel einer Person im Mitarbeiter-Pool: Pool 1 (Verbleib ungeklärt) bernsteinfarben, Pool 2 (Übergang) indigo. */
export function buildPoolTile({ finding, fte, width, height, style: look = DEFAULT_STYLE }: PoolTileInput): Tile {
  const { palette, widthFactor } = look
  const colors = palette.tile
  const size = fontSizes(width)
  const textWidth = innerWidth(width)
  const transfer = finding.transfer === true
  const objection = !transfer && finding.objected613a === true
  const kind: TileKind = !finding.brRelevant ? 'outside' : transfer ? 'pool2' : objection ? 'pool1Objection' : 'pool1'
  const style = kindStyle(kind, palette)

  const status = transfer
    ? [TRANSFER_CONSENT_LABELS[transferConsentOf(finding)], finding.suggestedTargetId ? `Zielstelle ${finding.suggestedTargetId}` : '']
        .filter(Boolean)
        .join(' · ')
    : objection
      ? OBJECTION_LABEL
      : 'Verbleib ungeklärt'
  const former = [finding.nodeId, finding.oldTitle || 'ohne Bezeichnung'].filter(Boolean).join(' ')
  const meta = [
    finding.oldLocation ? `[${finding.oldLocation}]` : '',
    `[${finding.isInternal ? 'INT' : 'EXT'}]`,
    finding.oldGrade === null ? '' : `[G${finding.oldGrade}]`,
    fte === undefined || fte === 1 ? '' : `[${formatFte(fte)} FTE]`,
  ]
    .filter(Boolean)
    .join(' ')

  const line = (text: string, lineSize: number, bold: boolean, color: string, italic = false): TileLine[] => {
    const clean = cleanText(text)
    return clean === '' ? [] : [{ text: truncateText(clean, textWidth, lineSize, bold, widthFactor), size: lineSize, bold, italic, color }]
  }
  // Zu viel Text: der Hinweis fällt zuerst weg, dann die Merkmale.
  const variants = [
    { note: true, meta: true },
    { note: false, meta: true },
    { note: false, meta: false },
  ]
  let lines: TileLine[] = []
  for (const variant of variants) {
    lines = [
      ...line(finding.personName, size.head, true, colors.dark),
      ...line(`bisher ${former}`, size.body, false, colors.medium),
      ...(variant.meta ? line(meta, size.small, false, colors.muted) : []),
      ...line(status, size.small, true, style.text),
      ...(variant.note ? line(finding.note ?? '', size.small, false, colors.muted, true) : []),
    ]
    if (heightOf(lines) <= bodyHeight(height)) break
  }
  return { kind, style: styleOf(kind, palette), lines }
}
