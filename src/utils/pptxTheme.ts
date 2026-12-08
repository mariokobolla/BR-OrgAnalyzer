import { TEXTS } from '../i18n/areas/transfer.ts'
import type { Locale } from '../i18n/locale.ts'
import { CHART_AREA, SLIDE_SIZE } from './orgLayout.ts'
import { ZipReadError, openZip, zipErrorText, type ZipArchive } from './zipRead.ts'

/**
 * Design-Profil aus einer lokalen PowerPoint-Vorlage (.potx, .pptx): nur neutrale Werte, die der Export braucht – Foliengröße,
 * die Schriften und die Farbpalette des Designs und je Layout die größte freie Fläche für das Organigramm. Alles geschieht im
 * Browser; die Vorlage wird nicht hochgeladen und nicht gespeichert.
 *
 * Gelesen werden ausschließlich `presentation.xml`, der erste Folienmaster, sein Theme und dessen Layouts, davon nur
 * Koordinaten, Platzhalter-Typen, Layout-Namen, Schriftnamen und Farbcodes. Nie gelesen werden Bilder und andere Medien, Texte
 * in Folien, Master und Layouts, `docProps`, `docMetadata` und `customXml` (dort stehen Dokumenteigenschaften und
 * Vertraulichkeitskennzeichnungen).
 *
 * Alle Maße im Profil gelten für die Exportfolie (`SLIDE_SIZE`, 13,333 x 7,5 Zoll); hat die Vorlage ein anderes Format, rechnet
 * der Reader proportional um und vermerkt das Format der Vorlage in `slide`.
 */

export const DESIGN_FORMAT = 'br-orgboard-design'
export const DESIGN_VERSION = 1

export const THEME_COLOR_ROLES = [
  'dk1',
  'lt1',
  'dk2',
  'lt2',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
  'hlink',
  'folHlink',
] as const
export type ThemeColorRole = (typeof THEME_COLOR_ROLES)[number]

/** Rechteck in Zoll der Exportfolie, von deren linker oberer Ecke aus. */
export interface DesignRect {
  x: number
  y: number
  width: number
  height: number
}

/** Ein Layout der Vorlage, das eine freie Fläche für das Organigramm bietet. */
export interface DesignLayout {
  /** Name des Layouts in der Vorlage; dient nur der Auswahl */
  name: string
  /** Größte freie Fläche ohne Dekoration und Platzhalter (der sichere Inhaltsbereich) */
  area: DesignRect
  /** Bis hierher (x in Zoll) reicht die Kopfzeile; Dekoration der Vorlage rechts oben, etwa ein Logo, bleibt frei */
  headerRight: number
}

export interface PptxDesignProfile {
  format: typeof DESIGN_FORMAT
  version: typeof DESIGN_VERSION
  /** Foliengröße der Vorlage in Zoll (vor der Umrechnung auf die Exportfolie) */
  slide: { width: number; height: number }
  /** Schriften des Designs (Überschrift, Text) */
  fonts: { heading: string; body: string }
  /** Farbpalette des Designs als Hex-Codes ohne „#“ */
  colors: Record<ThemeColorRole, string>
  /** Die geeigneten Layouts, das mit der größten freien Fläche zuerst */
  layouts: DesignLayout[]
  /** Index des gewählten Layouts in `layouts`; -1, wenn die Vorlage kein geeignetes Layout bietet */
  layoutIndex: number
  /** Was die Vorlage enthielt: Zahl der Folienmaster und der Layouts des ersten Masters */
  source: { masters: number; layouts: number }
}

type ErrorTexts = (typeof TEXTS)['de']['design']['errors']
type TemplateTexts = ErrorTexts['template']

/** Ein Teil der Vorlage, dessen XML unzulässig oder beschädigt ist (Schlüssel von `template.parts` im Wörterbuch) */
type XmlPart = keyof TemplateTexts['parts']
/** Ein Teil, der in der Datei fehlt (Schlüssel von `template.missingParts`) */
type MissingPart = keyof TemplateTexts['missingParts']
/** Kennungen der Fehler beim Lesen einer Vorlage (Schlüssel von `template`, ohne die Bezeichnungen der Teile) */
type TemplateErrorCode = Exclude<keyof TemplateTexts, 'parts' | 'missingParts'>
/** Kennungen der Fehler bei einem ungültigen Profil (Schlüssel von `profile`) */
type ProfileErrorCode = keyof ErrorTexts['profile']

/** Kennung einer Fehlermeldung der Vorlage oder des Profils; die Texte stehen im Wörterbuch (Bereich „transfer“, `design.errors`) */
export type DesignErrorCode = TemplateErrorCode | ProfileErrorCode

/** Die Angaben einer Meldung: bei einem Teil der Vorlage dessen Kennung, sonst die Parameter ihres Textes im Wörterbuch */
interface PartParams {
  forbiddenXml: [part: XmlPart]
  damaged: [part: XmlPart]
  partMissing: [part: MissingPart]
}
type TextParams<Entry> = Entry extends (...args: infer P extends (string | number)[]) => string ? P : []
type DesignErrorParams<C extends DesignErrorCode> = C extends keyof PartParams
  ? PartParams[C]
  : C extends TemplateErrorCode
    ? TextParams<TemplateTexts[C]>
    : C extends ProfileErrorCode
      ? TextParams<ErrorTexts['profile'][C]>
      : never

/**
 * Die Vorlage oder das Profil ist nicht brauchbar. Die Meldung (`message`) ist deutsch und für Anwender gedacht; dazu trägt der
 * Fehler eine Kennung (`code`) und die Angaben der Meldung (`params`), aus denen `designErrorMessage` den Text in der Sprache der
 * Oberfläche bildet. Ein Fehler mit frei formuliertem Text hat keine Kennung.
 */
export class DesignProfileError extends Error {
  /** Kennung der Meldung im Wörterbuch; fehlt bei einem Fehler mit frei formuliertem Text */
  readonly code: DesignErrorCode | undefined
  /** Kennung des Teils der Vorlage, Nummer des Layouts (ab 1) oder Rolle der Farbe, je nach Meldung */
  readonly params: readonly (string | number)[]
  constructor(message: string, code?: DesignErrorCode, params: readonly (string | number)[] = []) {
    super(message)
    this.name = 'DesignProfileError'
    this.code = code
    this.params = params
  }
}

/** Der Text zu einer Kennung samt Angaben in der Sprache `locale`. */
export function designErrorText(code: DesignErrorCode, params: readonly (string | number)[], locale: Locale): string {
  const { template, profile } = TEXTS[locale].design.errors
  // Die Bezeichnung eines Teils der Vorlage ist in jeder Sprache eine andere und steht deshalb im Wörterbuch.
  if (code === 'forbiddenXml' || code === 'damaged') return template[code](template.parts[params[0] as XmlPart])
  if (code === 'partMissing') return template.partMissing(template.missingParts[params[0] as MissingPart])
  const entry = (code in profile ? profile[code as ProfileErrorCode] : template[code as TemplateErrorCode]) as
    | string
    | ((...args: (string | number)[]) => string)
  return typeof entry === 'function' ? entry(...params) : entry
}

/** Der Fehler zu einer Kennung; seine Meldung ist der deutsche Text. */
export function designError<C extends DesignErrorCode>(code: C, ...params: DesignErrorParams<C>): DesignProfileError {
  return new DesignProfileError(designErrorText(code, params, 'de'), code, params)
}

/** Dateiname, unter dem der Dialog das Profil anbietet. */
export const DESIGN_FILE_NAME = 'BR-Design_lokal.json'

// ---------------------------------------------------------------------------------------------------------------------
// Maße
// ---------------------------------------------------------------------------------------------------------------------

/** Abstand zu Dekoration und Platzhaltern der Vorlage in Zoll. */
const CLEARANCE = 0.08
/** Seitenrand: der Rand des Titels der Vorlage, aber nie schmaler als der Standardrand und nie breiter als ein Zoll. */
const MIN_SIDE_MARGIN = CHART_AREA.x
const MAX_SIDE_MARGIN = 1
/** Der sichere Bereich liegt nie über der Standardfläche (darüber braucht die Kopfzeile Platz) und nie darunter (Legende, Fußzeile). */
const WINDOW_TOP = CHART_AREA.y
const WINDOW_BOTTOM = CHART_AREA.y + CHART_AREA.height
/** Die Kopfzeile (Titel, Pfad, Trennlinie) ist 0,84 Zoll hoch und endet 0,09 Zoll über dem Inhalt; wie im Standardentwurf. */
export const HEADER_HEIGHT = 0.84
export const HEADER_GAP = 0.09
/** Platzhalter, die im oberen Folienbereich beginnen, gehören zur Kopfzeile. */
const HEADER_BAND_SHARE = 0.3
/** Ein Titel ist mindestens so hoch; niedrigere Platzhalter oben sind Rubriken oder Kennzeichen. */
const MIN_TITLE_HEIGHT = 0.4
/** Eine Untertitelzeile ist höchstens so hoch und mindestens halb so breit wie die Fläche; die Organigramme verzichten auf sie. */
const SUBTITLE_MAX_HEIGHT = 1
/** Ein Textplatzhalter, der mindestens diesen Anteil der Folie füllt, ist ein Inhaltsplatzhalter. */
const CONTENT_SHARE = 0.15
/** Eine Fläche, die kleiner ist, trägt kein Organigramm: Das Layout wird nicht angeboten. */
export const MIN_AREA = { width: 8, height: 3.2 } as const

const EMU_PER_INCH = 914400
/** Kappe gegen riesige Teile einer manipulierten Datei. */
const MAX_SHAPES_PER_PART = 5000
const MAX_LAYOUTS = 500
const READ_CONCURRENCY = 8

/** Standardpalette von Office; sie springt ein, wenn ein Theme eine Farbe nicht als Zahl angibt. */
const FALLBACK_COLORS: Readonly<Record<ThemeColorRole, string>> = {
  dk1: '000000',
  lt1: 'FFFFFF',
  dk2: '44546A',
  lt2: 'E7E6E6',
  accent1: '4472C4',
  accent2: 'ED7D31',
  accent3: 'A5A5A5',
  accent4: 'FFC000',
  accent5: '5B9BD5',
  accent6: '70AD47',
  hlink: '0563C1',
  folHlink: '954F72',
}

const DEFAULT_FONT = 'Calibri'

const round2 = (value: number) => Math.round(value * 100) / 100

// ---------------------------------------------------------------------------------------------------------------------
// XML
// ---------------------------------------------------------------------------------------------------------------------

const NS_RELATIONSHIPS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

function parseXml(text: string, part: XmlPart): Document {
  // Teile einer Präsentation haben nie eine DOCTYPE-Angabe; Entitäten („Billion Laughs“) lässt der Reader gar nicht erst zu.
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw designError('forbiddenXml', part)
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (!doc.documentElement || doc.documentElement.localName === 'parsererror' || doc.getElementsByTagName('parsererror').length > 0) {
    throw designError('damaged', part)
  }
  return doc
}

const children = (element: Element | null | undefined, name: string): Element[] =>
  element ? Array.from(element.children).filter((candidate) => candidate.localName === name) : []

function child(element: Element | null | undefined, ...names: string[]): Element | null {
  let current: Element | null = element ?? null
  for (const name of names) current = children(current, name)[0] ?? null
  return current
}

const descendants = (element: Element, name: string): Element[] => Array.from(element.getElementsByTagNameNS('*', name))

function relationshipId(element: Element): string {
  return element.getAttributeNS(NS_RELATIONSHIPS, 'id') ?? element.getAttribute('r:id') ?? ''
}

function number(element: Element | null, name: string): number {
  const value = Number(element?.getAttribute(name))
  return Number.isFinite(value) ? value : 0
}

interface Relationship {
  type: string
  /** Pfad des Ziels im Archiv; `null` bei einem externen Ziel */
  target: string | null
}

function resolvePart(basePart: string, target: string): string {
  let decoded = target
  try {
    decoded = decodeURIComponent(target)
  } catch {
    // Das Ziel bleibt, wie es steht.
  }
  if (decoded.startsWith('/')) return decoded.slice(1)
  const parts = basePart.split('/').slice(0, -1)
  for (const segment of decoded.split('/')) {
    if (segment === '..') parts.pop()
    else if (segment !== '.' && segment !== '') parts.push(segment)
  }
  return parts.join('/')
}

const relationshipsPartOf = (part: string) => {
  const slash = part.lastIndexOf('/')
  return `${part.slice(0, slash + 1)}_rels/${part.slice(slash + 1)}.rels`
}

async function readRelationships(zip: ZipArchive, part: string): Promise<Map<string, Relationship>> {
  const text = await zip.readText(relationshipsPartOf(part))
  const result = new Map<string, Relationship>()
  if (text === null) return result
  for (const element of descendants(parseXml(text, 'relationshipsFile').documentElement, 'Relationship')) {
    const target = element.getAttribute('Target') ?? ''
    result.set(element.getAttribute('Id') ?? '', {
      type: (element.getAttribute('Type') ?? '').split('/').pop() ?? '',
      target: element.getAttribute('TargetMode') === 'External' || target === '' ? null : resolvePart(part, target),
    })
  }
  return result
}

/** Name oder Schrift aus der Vorlage: ohne Steuerzeichen, kompakt, begrenzt. */
function cleanLabel(text: string | null | undefined, maxLength: number): string {
  return Array.from(text ?? '')
    .filter((character) => (character.codePointAt(0) ?? 0) >= 0x20 && !/[\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(character))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}

const cleanFont = (text: string | null | undefined) =>
  cleanLabel((text ?? '').replace(/[^\p{L}\p{N} .\-_'()&+]/gu, ''), 80)

// ---------------------------------------------------------------------------------------------------------------------
// Formen
// ---------------------------------------------------------------------------------------------------------------------

type ShapeKind = 'sp' | 'pic' | 'cxnSp' | 'graphicFrame' | 'grpSp'
const SHAPE_KINDS: readonly string[] = ['sp', 'pic', 'cxnSp', 'graphicFrame', 'grpSp']
const NON_VISUAL: Readonly<Record<ShapeKind, string>> = {
  sp: 'nvSpPr',
  pic: 'nvPicPr',
  cxnSp: 'nvCxnSpPr',
  graphicFrame: 'nvGraphicFramePr',
  grpSp: 'nvGrpSpPr',
}

interface Placeholder {
  type: string
  idx: string
}

interface Shape {
  kind: ShapeKind
  placeholder: Placeholder | null
  /** Sichtbare Fläche in Zoll der Exportfolie, Drehung eingerechnet; `null`, wenn die Form ihre Lage erbt */
  box: DesignRect | null
}

/** Abbildung von Koordinaten einer Gruppe in die der Folie (EMU): x' = a·x + e, y' = d·y + f. */
interface Transform {
  a: number
  e: number
  d: number
  f: number
}

const IDENTITY: Transform = { a: 1, e: 0, d: 1, f: 0 }

function groupTransform(parent: Transform, xfrm: Element | null): Transform {
  const off = child(xfrm, 'off')
  const ext = child(xfrm, 'ext')
  const chOff = child(xfrm, 'chOff')
  const chExt = child(xfrm, 'chExt')
  if (!off || !ext || !chOff || !chExt) return parent
  const chCx = number(chExt, 'cx')
  const chCy = number(chExt, 'cy')
  const a = chCx > 0 ? number(ext, 'cx') / chCx : 1
  const d = chCy > 0 ? number(ext, 'cy') / chCy : 1
  const e = number(off, 'x') - number(chOff, 'x') * a
  const f = number(off, 'y') - number(chOff, 'y') * d
  return { a: parent.a * a, e: parent.a * e + parent.e, d: parent.d * d, f: parent.d * f + parent.f }
}

/** Umschließendes Rechteck einer um `rotation` (Grad) gedrehten Fläche; bei 90° und 270° tauschen Breite und Höhe. */
export function rotatedBounds(box: DesignRect, rotation: number): DesignRect {
  const turn = ((rotation % 360) + 360) % 360
  if (turn === 0) return box
  const radians = (turn * Math.PI) / 180
  const cos = Math.abs(Math.cos(radians))
  const sin = Math.abs(Math.sin(radians))
  const width = box.width * cos + box.height * sin
  const height = box.width * sin + box.height * cos
  const centerX = box.x + box.width / 2
  const centerY = box.y + box.height / 2
  return { x: centerX - width / 2, y: centerY - height / 2, width, height }
}

interface Scale {
  x: number
  y: number
}

function boxOf(xfrm: Element | null, transform: Transform, scale: Scale): DesignRect | null {
  const off = child(xfrm, 'off')
  const ext = child(xfrm, 'ext')
  if (!xfrm || !off || !ext) return null
  const x = transform.a * number(off, 'x') + transform.e
  const y = transform.d * number(off, 'y') + transform.f
  const width = transform.a * number(ext, 'cx')
  const height = transform.d * number(ext, 'cy')
  const raw = rotatedBounds(
    { x: x / EMU_PER_INCH, y: y / EMU_PER_INCH, width: width / EMU_PER_INCH, height: height / EMU_PER_INCH },
    number(xfrm, 'rot') / 60000,
  )
  return { x: raw.x * scale.x, y: raw.y * scale.y, width: raw.width * scale.x, height: raw.height * scale.y }
}

function xfrmOf(element: Element, kind: ShapeKind): Element | null {
  if (kind === 'graphicFrame') return child(element, 'xfrm')
  if (kind === 'grpSp') return child(element, 'grpSpPr', 'xfrm')
  return child(element, 'spPr', 'xfrm')
}

/** Sammelt die Formen eines Baums (Gruppen aufgelöst, versteckte Formen ausgelassen). Von den Texten einer Form liest sie nichts. */
function collectShapes(container: Element, transform: Transform, scale: Scale, out: Shape[]): void {
  for (const element of Array.from(container.children)) {
    if (out.length > MAX_SHAPES_PER_PART) throw designError('tooComplex')
    if (element.localName === 'AlternateContent') {
      const branch = child(element, 'Choice') ?? child(element, 'Fallback')
      if (branch) collectShapes(branch, transform, scale, out)
      continue
    }
    if (!SHAPE_KINDS.includes(element.localName)) continue
    const kind = element.localName as ShapeKind
    const properties = child(element, NON_VISUAL[kind])
    const hidden = child(properties, 'cNvPr')?.getAttribute('hidden')
    if (hidden === '1' || hidden === 'true') continue
    const ph = child(properties, 'nvPr', 'ph')
    const placeholder = ph ? { type: ph.getAttribute('type') ?? 'obj', idx: ph.getAttribute('idx') ?? '' } : null
    const xfrm = xfrmOf(element, kind)
    if (kind === 'grpSp') {
      if (number(xfrm, 'rot') % 360 !== 0) {
        // Eine gedrehte Gruppe zählt als eine Fläche: ihr umschließendes Rechteck.
        out.push({ kind, placeholder, box: boxOf(xfrm, transform, scale) })
      } else {
        collectShapes(element, groupTransform(transform, xfrm), scale, out)
      }
      continue
    }
    out.push({ kind, placeholder, box: boxOf(xfrm, transform, scale) })
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Freie Fläche
// ---------------------------------------------------------------------------------------------------------------------

const EPSILON = 1e-6

function intersect(a: DesignRect, b: DesignRect): DesignRect | null {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  const right = Math.min(a.x + a.width, b.x + b.width)
  const bottom = Math.min(a.y + a.height, b.y + b.height)
  return right - x > EPSILON && bottom - y > EPSILON ? { x, y, width: right - x, height: bottom - y } : null
}

const inflate = (box: DesignRect, margin: number): DesignRect => ({
  x: box.x - margin,
  y: box.y - margin,
  width: box.width + 2 * margin,
  height: box.height + 2 * margin,
})

/**
 * Größte Fläche innerhalb von `bounds`, auf die keine der Hindernisse reicht (größter leerer Rechteck). Bei gleicher Fläche
 * gewinnt die breitere, dann die obere, dann die linke. `null`, wenn die Hindernisse alles bedecken.
 */
export function largestFreeRect(bounds: DesignRect, obstacles: readonly DesignRect[]): DesignRect | null {
  const blockers = obstacles.map((obstacle) => intersect(obstacle, bounds)).filter((box): box is DesignRect => box !== null)
  const unique = (values: number[]) => [...new Set(values.map((value) => Math.round(value * 1e6) / 1e6))].sort((a, b) => a - b)
  const top = bounds.y
  const bottom = bounds.y + bounds.height
  const right = bounds.x + bounds.width
  const ys = unique([top, bottom, ...blockers.flatMap((box) => [box.y, box.y + box.height])])

  let best: DesignRect | null = null
  const consider = (candidate: DesignRect) => {
    if (candidate.width <= EPSILON || candidate.height <= EPSILON) return
    if (best === null) {
      best = candidate
      return
    }
    const gain = candidate.width * candidate.height - best.width * best.height
    if (gain > EPSILON) best = candidate
    else if (Math.abs(gain) <= EPSILON && candidate.width > best.width + EPSILON) best = candidate
  }

  for (let i = 0; i < ys.length - 1; i++) {
    for (let j = i + 1; j < ys.length; j++) {
      const y1 = ys[i]
      const y2 = ys[j]
      const across = blockers.filter((box) => box.y < y2 - EPSILON && box.y + box.height > y1 + EPSILON).sort((a, b) => a.x - b.x)
      let cursor = bounds.x
      for (const box of across) {
        if (box.x > cursor) consider({ x: cursor, y: y1, width: box.x - cursor, height: y2 - y1 })
        cursor = Math.max(cursor, box.x + box.width)
      }
      if (cursor < right) consider({ x: cursor, y: y1, width: right - cursor, height: y2 - y1 })
    }
  }
  return best
}

// ---------------------------------------------------------------------------------------------------------------------
// Layouts
// ---------------------------------------------------------------------------------------------------------------------

/** Platzhalter, in die Inhalt gehört (Tabelle, Bild, Diagramm …): Sie zählen nicht als belegte Fläche. */
const CONTENT_TYPES: readonly string[] = ['obj', 'tbl', 'chart', 'pic', 'media', 'dgm', 'clipArt']

/** Platzhalter erben ihre Lage vom Master-Platzhalter derselben Art. */
function inheritanceKey(type: string): string {
  if (type === 'title' || type === 'ctrTitle') return 'title'
  if (type === 'dt' || type === 'ftr' || type === 'sldNum' || type === 'hdr') return type
  return 'body'
}

interface Scan {
  name: string
  showMaster: boolean
  ownBackground: boolean
  shapes: Shape[]
}

function scanPart(doc: Document, scale: Scale): Scan {
  const root = doc.documentElement
  const cSld = child(root, 'cSld')
  const shapes: Shape[] = []
  const tree = child(cSld, 'spTree')
  if (tree) collectShapes(tree, IDENTITY, scale, shapes)
  return {
    name: cleanLabel(cSld?.getAttribute('name'), 120),
    showMaster: root.getAttribute('showMasterSp') !== '0' && root.getAttribute('showMasterSp') !== 'false',
    ownBackground: child(cSld, 'bg') !== null,
    shapes,
  }
}

function inheritedBox(shape: Shape, master: readonly Shape[]): DesignRect | null {
  if (shape.box) return shape.box
  if (!shape.placeholder) return null
  const key = inheritanceKey(shape.placeholder.type)
  const candidates = master.filter((candidate) => candidate.placeholder && candidate.box && inheritanceKey(candidate.placeholder.type) === key)
  const exact = shape.placeholder.idx === '' ? undefined : candidates.find((candidate) => candidate.placeholder?.idx === shape.placeholder?.idx)
  return (exact ?? candidates[0])?.box ?? null
}

interface PlaceholderBox {
  type: string
  box: DesignRect
}

interface LayoutAnalysis {
  area: DesignRect
  headerRight: number
}

/**
 * Ermittelt die freie Fläche eines Layouts: Hindernisse sind die Dekoration des Layouts und – sofern es sie zeigt – des
 * Masters sowie die Textplatzhalter (Fußnoten, Quelle, Fußzeile, Foliennummer). Inhaltsplatzhalter und die Untertitelzeile unter
 * dem Titel zählen nicht. Der Titel selbst bestimmt die Oberkante und den Seitenrand.
 */
function analyzeLayout(layout: Scan, master: Scan, slideWidth: number, slideHeight: number): LayoutAnalysis | null {
  if (layout.ownBackground) return null

  const placeholders: PlaceholderBox[] = []
  const decorations: DesignRect[] = []
  for (const shape of layout.shapes) {
    if (shape.placeholder) {
      const box = inheritedBox(shape, master.shapes)
      if (box && box.width > EPSILON && box.height > EPSILON) placeholders.push({ type: shape.placeholder.type, box })
    } else if (shape.box) {
      decorations.push(shape.box)
    }
  }
  if (layout.showMaster) for (const shape of master.shapes) if (!shape.placeholder && shape.box) decorations.push(shape.box)

  const isContent = ({ type, box }: PlaceholderBox) =>
    CONTENT_TYPES.includes(type) || (type === 'body' && box.width * box.height >= CONTENT_SHARE * slideWidth * slideHeight)
  const texts = placeholders.filter((placeholder) => !isContent(placeholder))

  // Kopfzeile: Platzhalter im oberen Folienbereich. Der Titel ist der erste mit Titel-Höhe; Rubriken darüber stören nicht, eine
  // breite, flache Untertitelzeile darunter bleibt frei (die Organigramme haben keine).
  const band = HEADER_BAND_SHARE * slideHeight
  const header = texts.filter(({ box }) => box.y < band).sort((a, b) => a.box.y - b.box.y)
  const titles = header.filter(({ box }) => box.height >= MIN_TITLE_HEIGHT)
  const title = titles.find(({ type }) => type === 'title' || type === 'ctrTitle') ?? titles[0] ?? null
  const margin = title ? Math.min(MAX_SIDE_MARGIN, Math.max(MIN_SIDE_MARGIN, title.box.x)) : MIN_SIDE_MARGIN
  const top = Math.max(WINDOW_TOP, title ? title.box.y + title.box.height + CLEARANCE : 0)
  const bounds: DesignRect = { x: margin, y: top, width: slideWidth - 2 * margin, height: WINDOW_BOTTOM - top }

  const isSubtitleLine = (placeholder: PlaceholderBox) =>
    title !== null &&
    placeholder !== title &&
    header.includes(placeholder) &&
    placeholder.box.y >= title.box.y &&
    placeholder.box.height <= SUBTITLE_MAX_HEIGHT &&
    placeholder.box.width >= bounds.width / 2
  const blockingTexts = texts.filter((placeholder) => !isSubtitleLine(placeholder)).map(({ box }) => box)

  const area = largestFreeRect(bounds, [...decorations, ...blockingTexts].map((box) => inflate(box, CLEARANCE)))
  if (!area || area.width < MIN_AREA.width || area.height < MIN_AREA.height) return null

  // Rechte Grenze der Kopfzeile: Dekoration rechts oben im Band der Kopfzeile (Logo) bleibt frei.
  const ruleY = area.y - HEADER_GAP
  const headerTop = ruleY - HEADER_HEIGHT
  const rightEdge = slideWidth - margin
  let headerRight = rightEdge
  for (const box of decorations) {
    const overlapsBand = box.y < ruleY && box.y + box.height > headerTop
    if (overlapsBand && box.x + box.width / 2 > slideWidth / 2) headerRight = Math.min(headerRight, box.x - CLEARANCE)
  }
  if (headerRight < area.x + 6) headerRight = rightEdge

  return {
    area: { x: round2(area.x), y: round2(area.y), width: round2(area.width), height: round2(area.height) },
    headerRight: round2(headerRight),
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Theme
// ---------------------------------------------------------------------------------------------------------------------

const HEX_COLOR = /^[0-9A-Fa-f]{6}$/
const PRESET_COLORS: Readonly<Record<string, string>> = { black: '000000', white: 'FFFFFF' }

function colorOf(element: Element | null): string | null {
  const color = element ? Array.from(element.children)[0] : undefined
  if (!color) return null
  const value = color.localName === 'sysClr' ? color.getAttribute('lastClr') : color.getAttribute('val')
  if (value && HEX_COLOR.test(value)) return value.toUpperCase()
  return (color.localName === 'prstClr' && value && PRESET_COLORS[value.toLowerCase()]) || null
}

function readTheme(doc: Document): { colors: Record<ThemeColorRole, string>; fonts: { heading: string; body: string } } {
  const scheme = descendants(doc.documentElement, 'clrScheme')[0]
  if (!scheme) throw designError('noColorScheme')
  const colors = { ...FALLBACK_COLORS }
  for (const role of THEME_COLOR_ROLES) colors[role] = colorOf(child(scheme, role)) ?? FALLBACK_COLORS[role]
  const fontScheme = descendants(doc.documentElement, 'fontScheme')[0]
  return {
    colors,
    fonts: {
      heading: cleanFont(child(fontScheme, 'majorFont', 'latin')?.getAttribute('typeface')) || DEFAULT_FONT,
      body: cleanFont(child(fontScheme, 'minorFont', 'latin')?.getAttribute('typeface')) || DEFAULT_FONT,
    },
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Vorlage lesen
// ---------------------------------------------------------------------------------------------------------------------

async function mapLimit<T, R>(items: readonly T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await task(items[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

async function requireText(zip: ZipArchive, part: string, what: MissingPart): Promise<string> {
  const text = await zip.readText(part)
  if (text === null) throw designError('partMissing', what)
  return text
}

/** Der Teil mit der Präsentation: laut Wurzel-Beziehungen, sonst `ppt/presentation.xml`. */
async function findPresentationPart(zip: ZipArchive): Promise<string> {
  const text = await zip.readText('_rels/.rels')
  if (text !== null) {
    for (const element of descendants(parseXml(text, 'packageRelationships').documentElement, 'Relationship')) {
      if (element.getAttribute('Type')?.endsWith('/officeDocument') && element.getAttribute('TargetMode') !== 'External') {
        return resolvePart('_', element.getAttribute('Target') ?? '')
      }
    }
  }
  return 'ppt/presentation.xml'
}

/**
 * Liest ein Design-Profil aus einer PowerPoint-Vorlage oder -Präsentation. Es werden nur die Teile gelesen, die das Profil
 * braucht (siehe Kopf der Datei); bei einer Vorlage im Netzlaufwerk sind das wenige hundert Kilobyte.
 * @throws ZipReadError wenn die Datei kein lesbares ZIP-Archiv ist
 * @throws DesignProfileError wenn sie keine brauchbare Vorlage ist
 */
export async function readTemplateProfile(blob: Blob): Promise<PptxDesignProfile> {
  const zip = await openZip(blob)
  // Jeder Zugriff auf eine Datei im Netzlaufwerk kostet Zeit. Die Teile, die gleich folgen, werden deshalb vorab geholt, in
  // wenigen Zugriffen und ohne je etwas anderes zu lesen (siehe `ZipArchive.prefetch`). Die Namen sind die üblichen von
  // PowerPoint; liegt ein Teil anderswo, kostet das nur einen eigenen Zugriff.
  await zip.prefetch(['_rels/.rels', 'ppt/presentation.xml'])

  const presentationPart = await findPresentationPart(zip)
  const typicalMaster = 'ppt/slideMasters/slideMaster1.xml'
  await zip.prefetch([
    relationshipsPartOf(presentationPart),
    typicalMaster,
    relationshipsPartOf(typicalMaster),
    'ppt/theme/theme1.xml',
    ...[...zip.entries.keys()].filter((name) => /^ppt\/slideLayouts\/[^/]+\.xml$/i.test(name)).slice(0, MAX_LAYOUTS),
  ])

  const presentation = parseXml(await requireText(zip, presentationPart, 'presentation'), 'presentation')
  const size = descendants(presentation.documentElement, 'sldSz')[0]
  const slideWidth = number(size ?? null, 'cx') / EMU_PER_INCH
  const slideHeight = number(size ?? null, 'cy') / EMU_PER_INCH
  if (!(slideWidth >= 1 && slideWidth <= 60 && slideHeight >= 1 && slideHeight <= 60)) throw designError('noSlideSize')
  // Maße der Vorlage auf die Exportfolie umrechnen; ein Unterschied unter einem halben Prozent ist Rundung.
  const ratio = (reference: number, actual: number) => (Math.abs(reference / actual - 1) < 0.005 ? 1 : reference / actual)
  const scale: Scale = { x: ratio(SLIDE_SIZE.width, slideWidth), y: ratio(SLIDE_SIZE.height, slideHeight) }

  const presentationRelations = await readRelationships(zip, presentationPart)
  const masterIds = descendants(presentation.documentElement, 'sldMasterId')
  const masterPart =
    masterIds.map((id) => presentationRelations.get(relationshipId(id))?.target).find((target): target is string => typeof target === 'string') ??
    [...presentationRelations.values()].find((relation) => relation.type === 'slideMaster')?.target ??
    null
  if (!masterPart) throw designError('noMaster')

  const masterDoc = parseXml(await requireText(zip, masterPart, 'master'), 'master')
  const masterRelations = await readRelationships(zip, masterPart)
  const themePart = [...masterRelations.values()].find((relation) => relation.type === 'theme')?.target
  if (!themePart) throw designError('masterWithoutTheme')
  const theme = readTheme(parseXml(await requireText(zip, themePart, 'theme'), 'theme'))

  const master = scanPart(masterDoc, scale)
  const layoutParts = descendants(masterDoc.documentElement, 'sldLayoutId')
    .map((id) => masterRelations.get(relationshipId(id))?.target)
    .filter((target): target is string => typeof target === 'string')
  const analyses = await mapLimit(layoutParts.slice(0, MAX_LAYOUTS), READ_CONCURRENCY, async (part) => {
    const text = await zip.readText(part)
    if (text === null) return null
    const scan = scanPart(parseXml(text, 'layout'), scale)
    const analysis = analyzeLayout(scan, master, SLIDE_SIZE.width, SLIDE_SIZE.height)
    return analysis ? { name: scan.name || 'Layout', ...analysis } : null
  })

  const layouts = analyses
    .filter((layout): layout is DesignLayout => layout !== null)
    .map((layout, index) => ({ layout, index }))
    .sort((a, b) => b.layout.area.width * b.layout.area.height - a.layout.area.width * a.layout.area.height || a.index - b.index)
    .map(({ layout }) => layout)

  return {
    format: DESIGN_FORMAT,
    version: DESIGN_VERSION,
    slide: { width: round2(slideWidth), height: round2(slideHeight) },
    fonts: theme.fonts,
    colors: theme.colors,
    layouts,
    layoutIndex: layouts.length > 0 ? 0 : -1,
    source: { masters: Math.max(1, masterIds.length), layouts: layoutParts.length },
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Profil als Datei
// ---------------------------------------------------------------------------------------------------------------------

/** Das Profil als JSON-Text für „BR-Design_lokal.json“. */
export function serializeDesignProfile(profile: PptxDesignProfile): string {
  return `${JSON.stringify(profile, null, 2)}\n`
}

function fail<C extends ProfileErrorCode>(code: C, ...params: DesignErrorParams<C>): never {
  throw designError(code, ...params)
}

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null

const asNumber = (value: unknown, min: number, max: number): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null

function rectOf(value: unknown, layout: number): DesignRect {
  const source = asRecord(value) ?? fail('areaMissing', layout)
  const limit = { x: SLIDE_SIZE.width + 0.1, y: SLIDE_SIZE.height + 0.1 }
  const x = asNumber(source.x, 0, limit.x) ?? fail('areaXRange', layout)
  const y = asNumber(source.y, 0, limit.y) ?? fail('areaYRange', layout)
  const width = asNumber(source.width, 0.1, limit.x) ?? fail('areaWidthRange', layout)
  const height = asNumber(source.height, 0.1, limit.y) ?? fail('areaHeightRange', layout)
  if (x + width > limit.x || y + height > limit.y) fail('areaBeyondSlide', layout)
  return { x, y, width, height }
}

/**
 * Prüft ein Profil aus einer Datei oder aus dem Speicher des Browsers und gibt eine bereinigte Kopie zurück: nur bekannte
 * Felder, Zahlen im zulässigen Bereich, Farben als Hex-Codes, Namen ohne Steuerzeichen.
 * @throws DesignProfileError bei einem unbrauchbaren Profil
 */
export function parseDesignProfile(input: unknown): PptxDesignProfile {
  const source = asRecord(input) ?? fail('profileMissing')
  if (source.format !== DESIGN_FORMAT) fail('notProfile')
  if (source.version !== DESIGN_VERSION) fail('version')

  const slide = asRecord(source.slide) ?? fail('slideMissing')
  const fonts = asRecord(source.fonts) ?? fail('fontsMissing')
  const colorsSource = asRecord(source.colors) ?? fail('colorsMissing')
  const colors = { ...FALLBACK_COLORS }
  for (const role of THEME_COLOR_ROLES) {
    const value = colorsSource[role]
    if (typeof value !== 'string' || !HEX_COLOR.test(value)) fail('colorNotHex', role)
    colors[role] = (value as string).toUpperCase()
  }

  if (!Array.isArray(source.layouts) || source.layouts.length > MAX_LAYOUTS) fail('layoutsInvalid')
  const layouts: DesignLayout[] = (source.layouts as unknown[]).map((entry, index) => {
    const layoutNumber = index + 1
    const layout = asRecord(entry) ?? fail('layoutMissing', layoutNumber)
    const area = rectOf(layout.area, layoutNumber)
    return {
      name: cleanLabel(typeof layout.name === 'string' ? layout.name : '', 120) || `Layout ${layoutNumber}`,
      area,
      headerRight: asNumber(layout.headerRight, area.x, SLIDE_SIZE.width + 0.1) ?? fail('headerRange', layoutNumber),
    }
  })
  const layoutIndex = asNumber(source.layoutIndex, -1, Math.max(-1, layouts.length - 1)) ?? fail('selectedRange')
  if (!Number.isInteger(layoutIndex) || (layouts.length === 0) !== (layoutIndex === -1)) fail('selectedMismatch')

  const counts = asRecord(source.source) ?? fail('sourceMissing')
  return {
    format: DESIGN_FORMAT,
    version: DESIGN_VERSION,
    slide: { width: asNumber(slide.width, 1, 60) ?? fail('slideRange'), height: asNumber(slide.height, 1, 60) ?? fail('slideRange') },
    fonts: {
      heading: cleanFont(typeof fonts.heading === 'string' ? fonts.heading : '') || DEFAULT_FONT,
      body: cleanFont(typeof fonts.body === 'string' ? fonts.body : '') || DEFAULT_FONT,
    },
    colors,
    layouts,
    layoutIndex,
    source: {
      masters: asNumber(counts.masters, 0, 1000) ?? fail('mastersRange'),
      layouts: asNumber(counts.layouts, 0, 100_000) ?? fail('layoutCountRange'),
    },
  }
}

/** Das Profil mit einem anderen gewählten Layout. */
export function withLayout(profile: PptxDesignProfile, layoutIndex: number): PptxDesignProfile {
  if (!Number.isInteger(layoutIndex) || layoutIndex < 0 || layoutIndex >= profile.layouts.length) return profile
  return { ...profile, layoutIndex }
}

/**
 * Hilfsmittel für die Oberfläche: Fehlermeldung für Anwender aus einem beliebigen Fehler beim Lesen einer Vorlage, in der Sprache
 * `locale`. Deutsch ist die Meldung des Fehlers selbst; die anderen Sprachen bilden den Text aus Kennung und Angaben des Fehlers.
 * Fehler ohne Kennung (frei formulierter Text, unerwartete Ausnahmen) zeigen die allgemeine Meldung.
 */
export function designErrorMessage(error: unknown, locale: Locale = 'de'): string {
  const generic = TEXTS[locale].design.errors.unknown
  if (error instanceof ZipReadError) {
    if (locale === 'de') return error.message
    return error.code === undefined ? generic : zipErrorText(error.code, error.params, locale)
  }
  if (error instanceof DesignProfileError) {
    if (locale === 'de') return error.message
    return error.code === undefined ? generic : designErrorText(error.code, error.params, locale)
  }
  return generic
}
