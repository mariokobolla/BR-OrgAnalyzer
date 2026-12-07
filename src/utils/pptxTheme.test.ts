// @vitest-environment jsdom
import { strToU8, zipSync, type Zippable } from 'fflate'
import { describe, expect, it } from 'vitest'
import {
  DESIGN_FORMAT,
  DESIGN_VERSION,
  DesignProfileError,
  THEME_COLOR_ROLES,
  designErrorMessage,
  largestFreeRect,
  parseDesignProfile,
  readTemplateProfile,
  rotatedBounds,
  serializeDesignProfile,
  withLayout,
  type PptxDesignProfile,
} from './pptxTheme.ts'
import { ZipReadError } from './zipRead.ts'

// ---------------------------------------------------------------------------------------------------------------------
// Synthetische Vorlagen: erfundene Maße, Farben und Schriften. Nichts davon stammt aus einer echten Vorlage.
// ---------------------------------------------------------------------------------------------------------------------

const EMU = 914400
const emu = (inches: number) => Math.round(inches * EMU)
const NS =
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships'
const REL_TYPE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const xml = (body: string) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${body}`

interface Box {
  x: number
  y: number
  w: number
  h: number
  /** Drehung in Grad */
  rot?: number
}

const xfrm = ({ x, y, w, h, rot }: Box) =>
  `<a:xfrm${rot ? ` rot="${Math.round(rot * 60000)}"` : ''}><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm>`

/** Ein Platzhalter; ohne `box` erbt er seine Lage vom Master. */
const placeholder = (type: string, idx: number | null, box?: Box) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Platzhalter"/><p:cNvSpPr/><p:nvPr><p:ph type="${type}"${idx === null ? '' : ` idx="${idx}"`}/></p:nvPr></p:nvSpPr>` +
  `<p:spPr>${box ? xfrm(box) : ''}</p:spPr><p:txBody><a:bodyPr/><a:p><a:r><a:t>GEHEIMER TEXT IM PLATZHALTER</a:t></a:r></a:p></p:txBody></p:sp>`

/** Eine Dekorationsform (Textfeld ohne Platzhalter). */
const decoration = (box: Box, hidden = false) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Deko"${hidden ? ' hidden="1"' : ''}/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(box)}</p:spPr></p:sp>`

const picture = (box: Box) =>
  `<p:pic><p:nvPicPr><p:cNvPr id="4" name="Bild"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId9"/></p:blipFill><p:spPr>${xfrm(box)}</p:spPr></p:pic>`

interface GroupBox {
  off: [number, number]
  ext: [number, number]
  chOff: [number, number]
  chExt: [number, number]
  rot?: number
}

const group = ({ off, ext, chOff, chExt, rot }: GroupBox, children: string) =>
  `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="5" name="Gruppe"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm${rot ? ` rot="${Math.round(rot * 60000)}"` : ''}>` +
  `<a:off x="${emu(off[0])}" y="${emu(off[1])}"/><a:ext cx="${emu(ext[0])}" cy="${emu(ext[1])}"/>` +
  `<a:chOff x="${emu(chOff[0])}" y="${emu(chOff[1])}"/><a:chExt cx="${emu(chExt[0])}" cy="${emu(chExt[1])}"/></a:xfrm></p:grpSpPr>${children}</p:grpSp>`

interface LayoutSpec {
  name: string
  shapes: string
  showMasterSp?: boolean
  ownBackground?: boolean
}

interface TemplateSpec {
  slide?: { width: number; height: number }
  masterShapes?: string
  layouts?: LayoutSpec[]
  theme?: string
  /** Fehler einbauen */
  omit?: 'presentation' | 'master' | 'theme'
  presentationXml?: string
  presentationRels?: string
  masterXml?: string
  masterRels?: string
  layoutXml?: (spec: LayoutSpec, index: number) => string
}

const DEFAULT_THEME = xml(
  `<a:theme ${NS} name="Erfundenes Design"><a:themeElements><a:clrScheme name="Erfunden">` +
    '<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>' +
    '<a:dk2><a:srgbClr val="1a2b3c"/></a:dk2><a:lt2><a:srgbClr val="F0F0E8"/></a:lt2>' +
    '<a:accent1><a:srgbClr val="7FB3D5"/></a:accent1><a:accent2><a:srgbClr val="2F6F9F"/></a:accent2><a:accent3><a:srgbClr val="D9822B"/></a:accent3>' +
    '<a:accent4><a:srgbClr val="6B8E23"/></a:accent4><a:accent5><a:srgbClr val="8E44AD"/></a:accent5><a:accent6><a:srgbClr val="C0392B"/></a:accent6>' +
    '<a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme>' +
    '<a:fontScheme name="Erfunden"><a:majorFont><a:latin typeface="Sample Sans Light"/></a:majorFont>' +
    '<a:minorFont><a:latin typeface="Sample Sans"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>',
)

/** Der Master: Titel, Textfläche, Fußzeile, dazu ein Logo oben rechts und ein um 270° gedrehtes Textfeld am rechten Rand. */
const MASTER_SHAPES =
  placeholder('title', null, { x: 0.6, y: 0.4, w: 12.1, h: 0.8 }) +
  placeholder('body', 1, { x: 0.6, y: 1.6, w: 12.1, h: 4.6 }) +
  placeholder('ftr', null, { x: 4.5, y: 6.3, w: 4.3, h: 0.3 }) +
  placeholder('sldNum', null, { x: 10.5, y: 6.95, w: 2.2, h: 0.35 }) +
  picture({ x: 12.3, y: 0.2, w: 0.5, h: 0.5 }) +
  // Ungedreht läge das Feld waagerecht über x 10,9 bis 13,9; gedreht ist es ein senkrechter Streifen bei x 12,3 bis 12,5.
  decoration({ x: 10.9, y: 3.9, w: 3, h: 0.2, rot: 270 })

const TITLE = placeholder('title', null)
const SUBTITLE_LINE = placeholder('body', 13, { x: 0.6, y: 1.15, w: 12.1, h: 0.5 })
const FOOTER = placeholder('ftr', null)

const LAYOUTS: LayoutSpec[] = [
  { name: 'Frei', shapes: TITLE + SUBTITLE_LINE + FOOTER },
  { name: 'Ohne Master', shapes: TITLE, showMasterSp: false },
  { name: 'Ohne Fußzeile', shapes: TITLE },
  { name: 'Mit Gruppe', shapes: TITLE + group({ off: [9.4, 1.4], ext: [3, 4.8], chOff: [0, 0], chExt: [1, 1] }, picture({ x: 0, y: 0, w: 1, h: 1 })) },
  { name: 'Bild links', shapes: TITLE + picture({ x: 0, y: 1.3, w: 4, h: 5 }) },
  { name: 'Vollbild', shapes: picture({ x: 0, y: 0, w: 13.333, h: 7.5 }) },
  { name: 'Eigener Hintergrund', shapes: TITLE, ownBackground: true },
  { name: 'Zu schmal', shapes: TITLE + decoration({ x: 3, y: 1.3, w: 7, h: 5.2 }) },
]

function layoutXml(spec: LayoutSpec): string {
  return xml(
    `<p:sldLayout ${NS}${spec.showMasterSp === false ? ' showMasterSp="0"' : ''}><p:cSld name="${spec.name}">` +
      `${spec.ownBackground ? '<p:bg><p:bgPr><a:solidFill><a:srgbClr val="000000"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>' : ''}` +
      `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${spec.shapes}</p:spTree></p:cSld></p:sldLayout>`,
  )
}

const rels = (items: [string, string, string][]) =>
  xml(`<Relationships xmlns="${REL_NS}">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL_TYPE}/${type}" Target="${target}"/>`).join('')}</Relationships>`)

const SECRET_TEXT = 'GEHEIMER FOLIENTEXT'
const SECRET_PROPS = 'GEHEIME DOKUMENTEIGENSCHAFT'
const SECRET_LABEL = 'GEHEIMES VERTRAULICHKEITSLABEL'
const SECRET_CUSTOM = 'GEHEIMES CUSTOM-XML'

interface BuiltTemplate {
  bytes: Uint8Array
  /** Markierungen der Teile, die der Reader nie lesen darf */
  secrets: Uint8Array[]
}

function buildTemplate(spec: TemplateSpec = {}): BuiltTemplate {
  const slide = spec.slide ?? { width: 13.333, height: 7.5 }
  const layouts = spec.layouts ?? LAYOUTS
  const stored = (text: string): [Uint8Array, { level: 0 }] => [strToU8(text), { level: 0 }]
  const media = new Uint8Array(40_000).map((_, index) => (index * 53 + 7) % 251)
  const parts: Zippable = {
    '[Content_Types].xml': strToU8(xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>')),
    '_rels/.rels': strToU8(rels([['rId1', 'officeDocument', 'ppt/presentation.xml']])),
    'ppt/slides/slide1.xml': stored(xml(`<p:sld ${NS}><a:t>${SECRET_TEXT}</a:t></p:sld>`)),
    'ppt/media/image1.png': [media, { level: 0 }],
    'ppt/slideMasters/slideMaster1.xml': strToU8(
      spec.masterXml ??
        xml(
          `<p:sldMaster ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>` +
            `${spec.masterShapes ?? MASTER_SHAPES}</p:spTree></p:cSld><p:sldLayoutIdLst>` +
            `${layouts.map((_, index) => `<p:sldLayoutId id="${2147483649 + index}" r:id="rId${index + 1}"/>`).join('')}</p:sldLayoutIdLst></p:sldMaster>`,
        ),
    ),
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': strToU8(
      spec.masterRels ??
        rels([...layouts.map((_, index): [string, string, string] => [`rId${index + 1}`, 'slideLayout', `../slideLayouts/slideLayout${index + 1}.xml`]), ['rId99', 'theme', '../theme/theme1.xml']]),
    ),
    'docProps/core.xml': stored(xml(`<cp:coreProperties>${SECRET_PROPS}</cp:coreProperties>`)),
    'docProps/custom.xml': stored(xml(`<Properties>${SECRET_LABEL}</Properties>`)),
    'docMetadata/LabelInfo.xml': stored(xml(`<clbl:labelList>${SECRET_LABEL} 2</clbl:labelList>`)),
    'customXml/item1.xml': stored(xml(`<root>${SECRET_CUSTOM}</root>`)),
  }
  if (spec.omit !== 'presentation') {
    parts['ppt/presentation.xml'] = strToU8(
      spec.presentationXml ??
        xml(
          `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
            `<p:sldSz cx="${emu(slide.width)}" cy="${emu(slide.height)}"/></p:presentation>`,
        ),
    )
    parts['ppt/_rels/presentation.xml.rels'] = strToU8(spec.presentationRels ?? rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml']]))
  }
  if (spec.omit === 'master') {
    delete parts['ppt/slideMasters/slideMaster1.xml']
    delete parts['ppt/slideMasters/_rels/slideMaster1.xml.rels']
  }
  if (spec.omit !== 'theme') parts['ppt/theme/theme1.xml'] = strToU8(spec.theme ?? DEFAULT_THEME)
  layouts.forEach((layout, index) => {
    parts[`ppt/slideLayouts/slideLayout${index + 1}.xml`] = strToU8(spec.layoutXml ? spec.layoutXml(layout, index) : layoutXml(layout))
  })
  return {
    bytes: zipSync(parts),
    secrets: [SECRET_TEXT, SECRET_PROPS, SECRET_LABEL, SECRET_CUSTOM].map((text) => strToU8(text)),
  }
}

const blobOf = (bytes: Uint8Array) => new Blob([bytes as BlobPart])

async function profileOf(spec: TemplateSpec = {}): Promise<PptxDesignProfile> {
  return readTemplateProfile(blobOf(buildTemplate(spec).bytes))
}

function layoutNamed(profile: PptxDesignProfile, name: string) {
  const layout = profile.layouts.find((candidate) => candidate.name === name)
  if (!layout) throw new Error(`Layout „${name}“ fehlt: ${profile.layouts.map((candidate) => candidate.name).join(', ')}`)
  return layout
}

const right = (layout: { area: { x: number; width: number } }) => layout.area.x + layout.area.width
const bottom = (layout: { area: { y: number; height: number } }) => layout.area.y + layout.area.height

// ---------------------------------------------------------------------------------------------------------------------

describe('readTemplateProfile: Foliengröße, Schriften und Farben', () => {
  it('liest die Foliengröße, die Schriften und alle zwölf Farben des Themes', async () => {
    const profile = await profileOf()
    expect(profile.format).toBe(DESIGN_FORMAT)
    expect(profile.version).toBe(DESIGN_VERSION)
    expect(profile.slide).toEqual({ width: 13.33, height: 7.5 })
    expect(profile.fonts).toEqual({ heading: 'Sample Sans Light', body: 'Sample Sans' })
    expect(Object.keys(profile.colors)).toEqual([...THEME_COLOR_ROLES])
    // Systemfarben liefern ihren letzten Wert, Hex-Codes werden groß geschrieben.
    expect(profile.colors).toMatchObject({ dk1: '000000', lt1: 'FFFFFF', dk2: '1A2B3C', lt2: 'F0F0E8', accent1: '7FB3D5', folHlink: '954F72' })
    expect(profile.source).toEqual({ masters: 1, layouts: LAYOUTS.length })
  })

  it('nimmt für eine Farbe ohne Zahlenwert die Office-Standardfarbe und für fehlende Schriften Calibri', async () => {
    const theme = xml(
      `<a:theme ${NS}><a:themeElements><a:clrScheme name="x"><a:dk1><a:sysClr val="windowText"/></a:dk1>` +
        '<a:lt1><a:prstClr val="white"/></a:lt1><a:dk2><a:schemeClr val="tx1"/></a:dk2></a:clrScheme><a:fontScheme name="x"/></a:themeElements></a:theme>',
    )
    const profile = await profileOf({ theme })
    expect(profile.colors.dk1).toBe('000000')
    expect(profile.colors.lt1).toBe('FFFFFF')
    expect(profile.colors.dk2).toBe('44546A')
    expect(profile.colors.accent1).toBe('4472C4')
    expect(profile.fonts).toEqual({ heading: 'Calibri', body: 'Calibri' })
  })

  it('bereinigt Schriftnamen von Zeichen, die nicht in einen Namen gehören', async () => {
    const theme = DEFAULT_THEME.replace('Sample Sans Light', 'Sample &lt;Sans&gt; &quot;Light&quot;;').replace('"Sample Sans"', '"  Sample\u202e Sans  "')
    const profile = await profileOf({ theme })
    expect(profile.fonts.heading).toBe('Sample Sans Light')
    expect(profile.fonts.body).toBe('Sample Sans')
  })

  it('rechnet eine Vorlage mit anderem Format proportional auf die Exportfolie um und vermerkt ihr Format', async () => {
    // 4:3 mit 10 x 7,5 Zoll: Der Titel beginnt bei 0,45 Zoll; auf 13,333 Zoll Breite sind das 0,6.
    const master =
      placeholder('title', null, { x: 0.45, y: 0.3, w: 9.1, h: 0.6 }) + placeholder('ftr', null, { x: 3, y: 7, w: 4, h: 0.3 })
    const profile = await profileOf({ slide: { width: 10, height: 7.5 }, masterShapes: master, layouts: [{ name: 'Frei', shapes: TITLE }] })
    expect(profile.slide).toEqual({ width: 10, height: 7.5 })
    const layout = layoutNamed(profile, 'Frei')
    expect(layout.area.x).toBeCloseTo(0.6, 1)
    expect(right(layout)).toBeCloseTo(13.333 - 0.6, 1)
  })
})

describe('readTemplateProfile: freie Fläche der Layouts', () => {
  it('bietet nur Layouts mit genug freier Fläche an: ohne Vollbild-Bild, ohne eigenen Hintergrund, ohne zu schmale Fläche', async () => {
    const profile = await profileOf()
    expect(profile.layouts.map((layout) => layout.name).sort()).toEqual(['Bild links', 'Frei', 'Mit Gruppe', 'Ohne Fußzeile', 'Ohne Master'])
    expect(profile.source.layouts).toBe(LAYOUTS.length)
  })

  it('führt das Layout mit der größten freien Fläche zuerst und wählt es vor', async () => {
    const profile = await profileOf()
    const areas = profile.layouts.map((layout) => layout.area.width * layout.area.height)
    expect(areas).toEqual([...areas].sort((a, b) => b - a))
    expect(profile.layoutIndex).toBe(0)
    expect(profile.layouts[0].name).toBe('Ohne Master')
  })

  it('setzt Oberkante und Seitenrand nach dem Titel und lässt die Untertitelzeile unter dem Titel frei', async () => {
    const frei = layoutNamed(await profileOf(), 'Frei')
    // Der Titel endet bei 0,4 + 0,8 = 1,2 Zoll (plus 0,08 Abstand); die Zeile 1,15 bis 1,65 darunter stört nicht.
    expect(frei.area.y).toBeCloseTo(1.28, 2)
    expect(frei.area.x).toBeCloseTo(0.6, 2)
  })

  it('rechnet die Drehung eines Textfelds ein: Das um 270° gedrehte Feld am Rand ist ein senkrechter Streifen', async () => {
    const frei = layoutNamed(await profileOf(), 'Frei')
    // Gedreht belegt es x 12,3 bis 12,5 (+ 0,08 Abstand): Die Fläche endet bei 12,22. Ungedreht (waagerecht über x 10,9 bis
    // 13,9) bliebe links davon kaum Platz neben dem Feld.
    expect(right(frei)).toBeCloseTo(12.22, 2)
    expect(frei.area.width).toBeGreaterThan(11)
  })

  it('erbt die Lage von Platzhaltern vom Master', async () => {
    const profile = await profileOf()
    // „Frei“ hat die Fußzeile ohne eigene Lage: Sie erbt y 6,3 vom Master und begrenzt die Fläche unten. „Ohne Fußzeile“ nicht.
    expect(bottom(layoutNamed(profile, 'Frei'))).toBeCloseTo(6.22, 2)
    expect(bottom(layoutNamed(profile, 'Ohne Fußzeile'))).toBeCloseTo(6.5, 2)
  })

  it('zeigt bei showMasterSp="0" die Formen des Masters nicht: Streifen und Logo bleiben dann außen vor', async () => {
    const profile = await profileOf()
    const ohneMaster = layoutNamed(profile, 'Ohne Master')
    const ohneFussnote = layoutNamed(profile, 'Ohne Fußzeile')
    expect(right(ohneMaster)).toBeCloseTo(13.333 - 0.6, 1)
    expect(right(ohneFussnote)).toBeCloseTo(12.22, 2)
    expect(ohneMaster.area.width).toBeGreaterThan(ohneFussnote.area.width)
    // Auch das Logo oben rechts: nur mit Master-Formen begrenzt es die Kopfzeile.
    expect(ohneMaster.headerRight).toBeCloseTo(13.333 - 0.6, 1)
    expect(ohneFussnote.headerRight).toBeCloseTo(12.22, 2)
  })

  it('wendet die Verschiebung und Skalierung einer Gruppe auf ihre Formen an', async () => {
    const gruppe = layoutNamed(await profileOf(), 'Mit Gruppe')
    // Das Bild der Gruppe belegt nach Skalierung (3 x 4,8) x 9,4 bis 12,4: Links davon bleibt 0,6 bis 9,32.
    expect(right(gruppe)).toBeCloseTo(9.32, 2)
    expect(gruppe.area.x).toBeCloseTo(0.6, 2)
  })

  it('lässt bei einem Bild am linken Rand die rechte Seite als Fläche', async () => {
    const bild = layoutNamed(await profileOf(), 'Bild links')
    expect(bild.area.x).toBeCloseTo(4.08, 2)
    expect(right(bild)).toBeCloseTo(12.22, 2)
  })

  it('beschränkt die Kopfzeile auf die Breite links vom Logo oben rechts', async () => {
    const frei = layoutNamed(await profileOf(), 'Frei')
    // Das Logo steht bei x 12,3 und liegt im Band der Kopfzeile.
    expect(frei.headerRight).toBeCloseTo(12.22, 2)
  })

  it('übergeht versteckte Formen', async () => {
    const hidden = MASTER_SHAPES + decoration({ x: 5, y: 1.4, w: 3, h: 4 }, true)
    const profile = await profileOf({ masterShapes: hidden, layouts: [{ name: 'Frei', shapes: TITLE }] })
    expect(profile.layouts).toHaveLength(1)
    expect(profile.layouts[0].area.width).toBeGreaterThan(11)
  })

  it('behandelt eine gedrehte Gruppe als eine Fläche (ihr umschließendes Rechteck)', async () => {
    const rotated = group({ off: [5, 1.4], ext: [3, 4.8], chOff: [0, 0], chExt: [1, 1], rot: 90 }, picture({ x: 0, y: 0, w: 1, h: 1 }))
    const profile = await profileOf({ masterShapes: placeholder('title', null, { x: 0.6, y: 0.4, w: 12.1, h: 0.8 }), layouts: [{ name: 'Gedreht', shapes: TITLE + rotated }] })
    // Gedreht um 90°: statt 3 x 4,8 belegt die Gruppe 4,8 x 3 Zoll um denselben Mittelpunkt (6,5 / 3,8): x 4,1 bis 8,9.
    // Links bleiben 3,4 und rechts 3,8 Zoll: für ein Organigramm zu schmal.
    expect(profile.layouts).toHaveLength(0)
  })

  it('liefert ohne geeignetes Layout eine leere Liste und layoutIndex -1', async () => {
    const profile = await profileOf({ layouts: [{ name: 'Vollbild', shapes: picture({ x: 0, y: 0, w: 13.333, h: 7.5 }) }] })
    expect(profile.layouts).toEqual([])
    expect(profile.layoutIndex).toBe(-1)
    expect(profile.fonts.body).toBe('Sample Sans')
  })

  it('bietet ein leeres Layout ohne jeden Platzhalter mit der Standardfläche an', async () => {
    const profile = await profileOf({ masterShapes: '', layouts: [{ name: 'Leer', shapes: '' }] })
    expect(profile.layouts).toHaveLength(1)
    expect(profile.layouts[0].area).toEqual({ x: 0.4, y: 1.15, width: 12.53, height: 5.35 })
  })

  it('ordnet gleich große Flächen nach der Reihenfolge der Vorlage', async () => {
    const profile = await profileOf({ layouts: [{ name: 'Zweites', shapes: TITLE }, { name: 'Erstes', shapes: TITLE }] })
    expect(profile.layouts.map((layout) => layout.name)).toEqual(['Zweites', 'Erstes'])
  })

  it('bereinigt Layout-Namen von Zeichen, die nicht in einen Namen gehören, und kürzt sie', async () => {
    const long = 'N'.repeat(300)
    const profile = await profileOf({ layouts: [{ name: `Frei\u202e\u200b\t ${long}`, shapes: TITLE }] })
    expect(profile.layouts[0].name.startsWith('Frei ')).toBe(true)
    expect(profile.layouts[0].name).not.toMatch(/[\u202e\u200b\t]/)
    expect(profile.layouts[0].name.length).toBeLessThanOrEqual(120)
  })
})

describe('readTemplateProfile: was gelesen wird', () => {
  it('liest nie Folientexte, Medien, Dokumenteigenschaften, Vertraulichkeits-Metadaten oder customXml', async () => {
    const { bytes, secrets } = buildTemplate()
    const reads: [number, number][] = []
    const blob = new Blob([bytes as BlobPart])
    const spy = {
      size: blob.size,
      slice(start?: number, end?: number) {
        reads.push([start ?? 0, end ?? blob.size])
        return blob.slice(start, end)
      },
    } as unknown as Blob
    const profile = await readTemplateProfile(spy)
    expect(profile.layouts.length).toBeGreaterThan(0)

    const positions = secrets.map((secret) => {
      for (let start = 0; start <= bytes.length - secret.length; start++) {
        if (secret.every((byte, offset) => bytes[start + offset] === byte)) return start
      }
      return -1
    })
    expect(positions.every((position) => position > 0)).toBe(true)
    for (const position of positions) expect(reads.some(([start, end]) => position >= start && position < end), `Byte ${position} gelesen`).toBe(false)
    // Auch das Bild der Vorlage wurde nicht gelesen.
    const imageStart = bytes.findIndex((_, index) => bytes[index] === 7 && bytes[index + 1] === 60 && bytes[index + 2] === 113)
    if (imageStart > 0) expect(reads.some(([start, end]) => imageStart >= start && imageStart < end)).toBe(false)
  })

  it('enthält im Profil weder Texte der Vorlage noch Namen außer denen der Layouts', async () => {
    const json = serializeDesignProfile(await profileOf())
    for (const secret of [SECRET_TEXT, SECRET_PROPS, SECRET_LABEL, SECRET_CUSTOM, 'GEHEIMER TEXT IM PLATZHALTER', 'Erfundenes Design']) {
      expect(json).not.toContain(secret)
    }
    expect(Object.keys(JSON.parse(json)).sort()).toEqual(['colors', 'fonts', 'format', 'layoutIndex', 'layouts', 'slide', 'source', 'version'])
  })
})

describe('readTemplateProfile: Fehler', () => {
  it('weist eine Datei ab, die kein ZIP-Archiv ist, mit der Meldung des ZIP-Readers', async () => {
    await expect(readTemplateProfile(blobOf(strToU8('Das ist keine Vorlage, sondern nur ein Satz Text, lang genug.')))).rejects.toThrow(ZipReadError)
  })

  it('meldet fehlende Teile in Worten', async () => {
    await expect(profileOf({ omit: 'presentation' })).rejects.toThrow(/presentation\.xml\) fehlt/)
    await expect(profileOf({ omit: 'master' })).rejects.toThrow(/Folienmaster fehlt/)
    await expect(profileOf({ omit: 'theme' })).rejects.toThrow(/Theme\) fehlt|das Theme fehlt/)
  })

  it('meldet ein Master ohne Theme-Beziehung', async () => {
    await expect(profileOf({ masterRels: rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']]) })).rejects.toThrow(/kein Theme/)
  })

  it('findet den Master über die Beziehungen, auch wenn die Präsentation keine Master-Liste führt', async () => {
    const presentationXml = xml(`<p:presentation ${NS}><p:sldSz cx="12192000" cy="6858000"/></p:presentation>`)
    expect((await profileOf({ presentationXml })).layouts.length).toBeGreaterThan(0)
  })

  it('meldet eine Präsentation ganz ohne Master', async () => {
    const presentationXml = xml(`<p:presentation ${NS}><p:sldSz cx="12192000" cy="6858000"/></p:presentation>`)
    await expect(profileOf({ presentationXml, presentationRels: rels([]) })).rejects.toThrow(/keinen Folienmaster/)
  })

  it('weist eine unbrauchbare Foliengröße ab', async () => {
    await expect(profileOf({ presentationXml: xml(`<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="1" r:id="rId1"/></p:sldMasterIdLst></p:presentation>`) })).rejects.toThrow(/Foliengröße/)
    await expect(profileOf({ slide: { width: 0.2, height: 7.5 } })).rejects.toThrow(/Foliengröße/)
  })

  it('weist XML mit DOCTYPE oder Entitäten und kaputtes XML ab', async () => {
    const bomb = xml('<!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;">]><p:sldMaster/>')
    await expect(profileOf({ masterXml: bomb })).rejects.toThrow(/unzulässiges XML/)
    await expect(profileOf({ masterXml: '<p:sldMaster><kaputt>' })).rejects.toThrow(/beschädigt/)
  })

  it('weist ein Theme ohne Farbschema ab', async () => {
    await expect(profileOf({ theme: xml(`<a:theme ${NS}><a:themeElements/></a:theme>`) })).rejects.toThrow(/Farbschema/)
  })

  it('weist ein Layout mit unzulässigem XML ab', async () => {
    await expect(profileOf({ layoutXml: () => xml('<!DOCTYPE x [<!ENTITY y "z">]><p:sldLayout/>') })).rejects.toThrow(DesignProfileError)
  })

  it('weist eine Vorlage mit unplausibel vielen Formen ab', async () => {
    const many = Array.from({ length: 5100 }, () => decoration({ x: 0, y: 0, w: 0.1, h: 0.1 })).join('')
    await expect(profileOf({ layouts: [{ name: 'Viel', shapes: many }] })).rejects.toThrow(/zu komplex/)
    // Das Parsen von 5.100 Formen dauert allein etwa eine Sekunde; bei voller Auslastung (alle Testdateien parallel) deutlich länger.
  }, 30_000)

  it('gibt Meldungen für Anwender aus, auch bei einem unbekannten Fehler', () => {
    expect(designErrorMessage(new DesignProfileError('eigene Meldung'))).toBe('eigene Meldung')
    expect(designErrorMessage(new ZipReadError('ZIP-Meldung'))).toBe('ZIP-Meldung')
    expect(designErrorMessage(new TypeError('intern'))).toBe('Die Datei konnte nicht gelesen werden.')
  })
})

describe('largestFreeRect und rotatedBounds', () => {
  const bounds = { x: 0, y: 0, width: 10, height: 6 }

  it('liefert ohne Hindernisse die ganze Fläche und ignoriert Hindernisse außerhalb', () => {
    expect(largestFreeRect(bounds, [])).toEqual(bounds)
    expect(largestFreeRect(bounds, [{ x: 20, y: 20, width: 1, height: 1 }])).toEqual(bounds)
  })

  it('wählt bei einem Hindernis in der Mitte die größere Seite', () => {
    // Ein senkrechter Streifen bei x 6 bis 7: links 6 x 6 = 36, rechts 3 x 6 = 18.
    expect(largestFreeRect(bounds, [{ x: 6, y: 0, width: 1, height: 6 }])).toEqual({ x: 0, y: 0, width: 6, height: 6 })
    // Ein Hindernis oben links lässt unten die ganze Breite (10 x 4) oder rechts daneben (7 x 6): 40 gegen 42.
    expect(largestFreeRect(bounds, [{ x: 0, y: 0, width: 3, height: 2 }])).toEqual({ x: 3, y: 0, width: 7, height: 6 })
  })

  it('findet die freie Fläche zwischen mehreren Hindernissen', () => {
    const obstacles = [
      { x: 0, y: 0, width: 10, height: 1 },
      { x: 0, y: 5, width: 10, height: 1 },
      { x: 4, y: 1, width: 1, height: 4 },
    ]
    // Links vom Hindernis in der Mitte: 4 x 4 = 16; rechts davon 5 x 4 = 20.
    expect(largestFreeRect(bounds, obstacles)).toEqual({ x: 5, y: 1, width: 5, height: 4 })
  })

  it('liefert null, wenn die Hindernisse alles bedecken', () => {
    expect(largestFreeRect(bounds, [{ x: -1, y: -1, width: 12, height: 8 }])).toBeNull()
  })

  it('bevorzugt bei gleicher Fläche die breitere', () => {
    // Ein Kreuz aus zwei Streifen lässt vier gleich große Flächen von 4 x 2: nicht eindeutig; die Wahl ist stabil.
    const result = largestFreeRect({ x: 0, y: 0, width: 9, height: 4 }, [{ x: 4, y: 0, width: 1, height: 4 }])
    expect(result).toEqual({ x: 0, y: 0, width: 4, height: 4 })
  })

  it('rotatedBounds tauscht bei 90° und 270° Breite und Höhe um den Mittelpunkt, bei 0° und 180° nicht', () => {
    const box = { x: 10, y: 4, width: 3, height: 0.2 }
    const turned = rotatedBounds(box, 270)
    expect(turned.width).toBeCloseTo(0.2, 9)
    expect(turned.height).toBeCloseTo(3, 9)
    expect(turned.x + turned.width / 2).toBeCloseTo(11.5, 9)
    expect(turned.y + turned.height / 2).toBeCloseTo(4.1, 9)
    expect(rotatedBounds(box, 0)).toEqual(box)
    expect(rotatedBounds(box, 180).width).toBeCloseTo(3, 9)
    expect(rotatedBounds(box, -90).width).toBeCloseTo(0.2, 9)
    // Bei 45° wächst das umschließende Rechteck.
    expect(rotatedBounds(box, 45).width).toBeGreaterThan(2.2)
  })
})

describe('Profil als Datei: serializeDesignProfile und parseDesignProfile', () => {
  it('gibt ein gelesenes Profil unverändert wieder zurück', async () => {
    const profile = await profileOf()
    const text = serializeDesignProfile(profile)
    expect(text.endsWith('\n')).toBe(true)
    expect(parseDesignProfile(JSON.parse(text))).toEqual(profile)
  })

  async function valid() {
    return JSON.parse(serializeDesignProfile(await profileOf())) as Record<string, any>
  }

  it('weist Fremdes und Unfertiges ab', async () => {
    for (const value of [null, 'text', 5, [], {}]) expect(() => parseDesignProfile(value)).toThrow(DesignProfileError)
    const wrongFormat = { ...(await valid()), format: 'anderes-format' }
    expect(() => parseDesignProfile(wrongFormat)).toThrow(/kein Design-Profil/)
    const wrongVersion = { ...(await valid()), version: 2 }
    expect(() => parseDesignProfile(wrongVersion)).toThrow(/Version/)
  })

  it('weist Farben ab, die keine Hex-Codes sind, und fehlende Rollen', async () => {
    const bad = await valid()
    bad.colors.accent1 = 'rot'
    expect(() => parseDesignProfile(bad)).toThrow(/accent1/)
    const missing = await valid()
    delete missing.colors.dk2
    expect(() => parseDesignProfile(missing)).toThrow(/dk2/)
  })

  it('weist Maße außerhalb der Folie und unplausible Zahlen ab', async () => {
    const outside = await valid()
    outside.layouts[0].area.width = 99
    expect(() => parseDesignProfile(outside)).toThrow(/zulässigen Bereich|ragt über/)
    const negative = await valid()
    negative.layouts[0].area.x = -1
    expect(() => parseDesignProfile(negative)).toThrow(DesignProfileError)
    const infinite = await valid()
    infinite.slide.width = null
    expect(() => parseDesignProfile(infinite)).toThrow(DesignProfileError)
    const overhang = await valid()
    overhang.layouts[0].area.x = 6
    overhang.layouts[0].area.width = 8
    expect(() => parseDesignProfile(overhang)).toThrow(/ragt über die Folie/)
  })

  it('weist ein gewähltes Layout ab, das nicht zur Liste passt', async () => {
    const tooHigh = await valid()
    tooHigh.layoutIndex = 99
    expect(() => parseDesignProfile(tooHigh)).toThrow(DesignProfileError)
    const noneButListed = await valid()
    noneButListed.layoutIndex = -1
    expect(() => parseDesignProfile(noneButListed)).toThrow(/passt nicht/)
    const empty = await valid()
    empty.layouts = []
    empty.layoutIndex = 0
    expect(() => parseDesignProfile(empty)).toThrow(/gewählte Layout/)
    empty.layoutIndex = -1
    expect(parseDesignProfile(empty).layouts).toEqual([])
  })

  it('verwirft unbekannte Felder und bereinigt Namen', async () => {
    const dirty = await valid()
    dirty.zusatz = '<script>'
    dirty.layouts[0].name = 'Frei\u0000\u202e'
    dirty.layouts[0].geheim = 'x'
    dirty.fonts.body = 'Sample <b>Sans</b>'
    const clean = parseDesignProfile(dirty)
    expect(JSON.stringify(clean)).not.toMatch(/zusatz|geheim|script/)
    expect(clean.layouts[0].name).toBe('Frei')
    expect(clean.fonts.body).toBe('Sample bSansb')
  })

  it('weist ein zu langes Layout-Verzeichnis ab', async () => {
    const many = await valid()
    many.layouts = Array.from({ length: 501 }, () => many.layouts[0])
    expect(() => parseDesignProfile(many)).toThrow(/zu zahlreich/)
  })

  it('wählt mit withLayout ein anderes Layout und ignoriert ungültige Indizes', async () => {
    const profile = await profileOf()
    expect(withLayout(profile, 2).layoutIndex).toBe(2)
    expect(withLayout(profile, 99)).toBe(profile)
    expect(withLayout(profile, -1)).toBe(profile)
    expect(withLayout(profile, 1.5)).toBe(profile)
    expect(profile.layoutIndex).toBe(0)
  })
})
