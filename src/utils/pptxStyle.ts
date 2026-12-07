import { CHART_AREA, TILE_HEIGHT, type OrgLayoutArea } from './orgLayout.ts'
import { HEADER_GAP, HEADER_HEIGHT, MIN_AREA, type PptxDesignProfile, type ThemeColorRole } from './pptxTheme.ts'
import { DEFAULT_FONT, resolveFont } from './textMetrics.ts'

/**
 * Wie der PowerPoint-Export aussieht: Schrift, neutrale Farben und Seitenaufteilung. Ohne Design-Profil gilt der
 * Standardentwurf (Calibri, Blau, feste Maße); mit einem Profil (siehe `pptxTheme.ts`) übernimmt der Export Schrift und
 * Farben des Designs und legt Kopfzeile, Organigramm, Legende und Fußzeile in den sicheren Bereich der Vorlage.
 *
 * Die fachlichen Signalfarben (Gelb § 99, Grün § 93, Lila und Rosé für Gruppierungen, Rot für OBS, die Farben der Pools) und die
 * Warnkästen stammen nie aus dem Profil: Sie müssen in jeder Vorlage dieselbe Bedeutung behalten.
 */

// ---------------------------------------------------------------------------------------------------------------------
// Farben
// ---------------------------------------------------------------------------------------------------------------------

type Rgb = readonly [number, number, number]

const WHITE = 'FFFFFF'
const BLACK = '000000'

export function parseHex(hex: string): Rgb {
  const value = Number.parseInt(hex, 16)
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]
}

export function toHex([red, green, blue]: Rgb): string {
  return [red, green, blue]
    .map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
}

/** Mischt `from` mit `to`; `share` ist der Anteil von `to` (0 bis 1). */
export function mix(from: string, to: string, share: number): string {
  const a = parseHex(from)
  const b = parseHex(to)
  const channel = (index: 0 | 1 | 2) => a[index] + (b[index] - a[index]) * share
  return toHex([channel(0), channel(1), channel(2)])
}

/** Relative Helligkeit nach WCAG (0 = schwarz, 1 = weiß). */
export function luminance(hex: string): number {
  const [red, green, blue] = parseHex(hex).map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/** Kontrastverhältnis zweier Farben nach WCAG (1 bis 21); ab 4,5 gilt Text als gut lesbar. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/** Dunkelt `color` ab, bis es auf `background` den Kontrast `minimum` erreicht. */
function withContrast(color: string, background: string, minimum: number): string {
  let result = color
  for (let step = 0; step < 10 && contrast(result, background) < minimum; step++) result = mix(result, BLACK, 0.12)
  return result
}

export interface KindColors {
  fill: string
  border: string
  text: string
}

/** Die neutralen Kachelarten; die Arten mit fachlicher Bedeutung (Befunde, OBS, Pools) haben feste Farben. */
export type NeutralKind = 'plain' | 'plainIst' | 'notBr' | 'vacant' | 'outside'

export interface PptxPalette {
  /** Titel, Überschriften und Kopf der Tabellen */
  primary: string
  /** Text in Tabellen, Legende und Hinweiskästen */
  text: string
  muted: string
  /** Trennlinie der Kopfzeile */
  rule: string
  connector: string
  tableBorder: string
  stripe: string
  total: string
  tile: { dark: string; medium: string; muted: string; link: string }
  kinds: Readonly<Record<NeutralKind, KindColors>>
}

/** Der Standardentwurf: blaugrau auf Weiß. */
export const DEFAULT_PALETTE: PptxPalette = {
  primary: '1E3A8A',
  text: '1F2937',
  muted: '64748B',
  rule: 'CBD5E1',
  connector: '64748B',
  tableBorder: 'E2E8F0',
  stripe: 'F8FAFC',
  total: 'E8EDF7',
  tile: { dark: '0F172A', medium: '334155', muted: '64748B', link: '1D4ED8' },
  kinds: {
    plain: { fill: 'FFFFFF', border: '94A3B8', text: '334155' },
    plainIst: { fill: 'EEF3FA', border: '8FA3C0', text: '334155' },
    notBr: { fill: 'F1F5F9', border: 'CBD5E1', text: '64748B' },
    vacant: { fill: 'FFFFFF', border: '94A3B8', text: '334155' },
    outside: { fill: 'F8FAFC', border: '94A3B8', text: '475569' },
  },
}

/** Mindestkontrast von Text und Beschriftungen auf Weiß. */
const TEXT_CONTRAST = 4.5

/** Textfarbe: das dunkle Design-Grau, sofern es sich klar vom Weiß abhebt, sonst das Schwarz des Designs. */
function pickText(colors: Readonly<Record<ThemeColorRole, string>>): string {
  return withContrast(contrast(colors.dk2, WHITE) >= 7 ? colors.dk2 : colors.dk1, WHITE, 7)
}

/** Hauptfarbe für Titel und Tabellenkopf: der erste Akzent, auf dem weiße Schrift gut lesbar ist; sonst das dunkle Design-Grau. */
function pickPrimary(colors: Readonly<Record<ThemeColorRole, string>>, text: string): string {
  const accents = [colors.accent1, colors.accent2, colors.accent3, colors.accent4, colors.accent5, colors.accent6]
  return accents.find((accent) => contrast(accent, WHITE) >= TEXT_CONTRAST) ?? text
}

/** Leitet die neutralen Farben des Exports aus der Palette des Designs ab. */
export function derivePalette(colors: Readonly<Record<ThemeColorRole, string>>): PptxPalette {
  const text = pickText(colors)
  const primary = pickPrimary(colors, text)
  const muted = withContrast(mix(text, WHITE, 0.4), WHITE, TEXT_CONTRAST)
  const medium = mix(text, WHITE, 0.15)
  const lineGray = mix(text, WHITE, 0.55)
  return {
    primary,
    text,
    muted,
    rule: mix(text, WHITE, 0.8),
    connector: muted,
    tableBorder: mix(text, WHITE, 0.88),
    stripe: mix(colors.lt2, WHITE, 0.5),
    total: mix(primary, WHITE, 0.88),
    tile: { dark: mix(text, BLACK, 0.25), medium, muted, link: primary },
    kinds: {
      plain: { fill: WHITE, border: lineGray, text: medium },
      plainIst: { fill: mix(primary, WHITE, 0.92), border: mix(primary, WHITE, 0.55), text: medium },
      notBr: { fill: mix(text, WHITE, 0.95), border: mix(text, WHITE, 0.8), text: muted },
      vacant: { fill: WHITE, border: lineGray, text: medium },
      outside: { fill: mix(text, WHITE, 0.97), border: lineGray, text: mix(text, WHITE, 0.25) },
    },
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Seitenaufteilung
// ---------------------------------------------------------------------------------------------------------------------

/** Maße der Folien in Zoll (Exportfolie 13,333 x 7,5). */
export interface PageGeometry {
  /** Linker Rand und Breite des Inhalts: Kopfzeile, Trennlinie, Tabellen, Fußzeile */
  left: number
  width: number
  /** Rechte Grenze von Titel und Vorhaben in der Kopfzeile */
  headerRight: number
  /** Kopfzeile: Titel, Pfad und Trennlinie */
  titleY: number
  subtitleY: number
  ruleY: number
  /** Oberkante des Inhalts unter der Trennlinie */
  contentTop: number
  /** Unterkante des Inhalts auf Folien ohne Legende */
  contentBottom: number
  /** Zeichenfläche des Organigramms und Höhe der Kacheln darin */
  chart: OrgLayoutArea
  tileHeight: number
  legendY: number
  footerY: number
  /** Breite des Textfelds mit Version und Stand */
  footerWidth: number
}

export const DEFAULT_GEOMETRY: PageGeometry = {
  left: CHART_AREA.x,
  width: CHART_AREA.width,
  headerRight: CHART_AREA.x + CHART_AREA.width,
  titleY: 0.22,
  subtitleY: 0.72,
  ruleY: 1.06,
  contentTop: CHART_AREA.y,
  contentBottom: 6.95,
  chart: CHART_AREA,
  tileHeight: TILE_HEIGHT,
  legendY: 6.56,
  footerY: 7.1,
  footerWidth: 9,
}

/** Ebenen, für die der Export genug Höhe lassen will (siehe `orgLayout.ts`), und der Abstand zwischen zwei Ebenen dabei. */
const WANTED_LEVELS = 5
const IDEAL_LEVEL_GAP = 0.3
/** Kacheln werden nicht niedriger, damit ihr Text lesbar bleibt, und nicht höher als im Standardentwurf. */
const MIN_TILE_HEIGHT = 0.6

/** Kachelhöhe, bei der fünf Ebenen mit dem üblichen Abstand in die Höhe passen (auf 0,01 Zoll abgerundet). */
function tileHeightFor(areaHeight: number): number {
  const fitted = Math.floor(((areaHeight - (WANTED_LEVELS - 1) * IDEAL_LEVEL_GAP) / WANTED_LEVELS) * 100 + 1e-6) / 100
  return Math.min(TILE_HEIGHT, Math.max(MIN_TILE_HEIGHT, fitted))
}

/** Abstand der Legende zur Zeichenfläche. */
const LEGEND_GAP = 0.06

/** Seitenaufteilung für das Profil; ohne Profil oder ohne geeignetes Layout der Standardentwurf. */
export function pageGeometry(profile?: PptxDesignProfile | null): PageGeometry {
  const layout = profile && profile.layoutIndex >= 0 ? profile.layouts[profile.layoutIndex] : undefined
  if (!layout) return DEFAULT_GEOMETRY
  // Über der Standardfläche braucht die Kopfzeile Platz: Beginnt der sichere Bereich höher, rückt seine Oberkante nach unten.
  const top = Math.max(layout.area.y, CHART_AREA.y)
  const area: OrgLayoutArea = {
    x: layout.area.x,
    y: top,
    width: layout.area.width,
    height: layout.area.y + layout.area.height - top,
  }
  if (area.width < MIN_AREA.width || area.height < MIN_AREA.height) return DEFAULT_GEOMETRY

  const ruleY = area.y - HEADER_GAP
  const left = area.x
  return {
    left,
    width: area.width,
    headerRight: Math.min(left + area.width, Math.max(left + 6, layout.headerRight)),
    titleY: ruleY - HEADER_HEIGHT,
    subtitleY: ruleY - HEADER_HEIGHT + 0.5,
    ruleY,
    contentTop: area.y,
    contentBottom: area.y + area.height,
    chart: area,
    tileHeight: tileHeightFor(area.height),
    legendY: area.y + area.height + LEGEND_GAP,
    footerY: DEFAULT_GEOMETRY.footerY,
    footerWidth: Math.min(DEFAULT_GEOMETRY.footerWidth, area.width - 1.2),
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Zusammen
// ---------------------------------------------------------------------------------------------------------------------

export interface PptxStyle {
  /** Schrift aller Texte */
  font: string
  /** Breite der Schrift im Verhältnis zu Calibri, für das Kürzen und Umbrechen */
  widthFactor: number
  /** Die Schrift des Designs ist durch Calibri ersetzt, weil für sie keine Textbreiten vorliegen */
  fontSubstituted: boolean
  palette: PptxPalette
  geometry: PageGeometry
}

export const DEFAULT_STYLE: PptxStyle = {
  font: DEFAULT_FONT,
  widthFactor: 1,
  fontSubstituted: false,
  palette: DEFAULT_PALETTE,
  geometry: DEFAULT_GEOMETRY,
}

/** Der Stil des Exports; ohne Profil der Standardentwurf. */
export function resolveStyle(profile?: PptxDesignProfile | null): PptxStyle {
  if (!profile) return DEFAULT_STYLE
  const font = resolveFont(profile.fonts.body)
  return {
    font: font.fontFace,
    widthFactor: font.widthFactor,
    fontSubstituted: font.substituted,
    palette: derivePalette(profile.colors),
    geometry: pageGeometry(profile),
  }
}
