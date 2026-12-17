import { strFromU8, unzipSync } from 'fflate'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { LOCALES, type Locale } from '../i18n/locale.ts'
import { slideTextsFor } from '../i18n/pptx/index.ts'
import { germanOnlyFragments } from '../i18n/testDictionaries.ts'
import { SAMPLE_HYBRID_BANK, SAMPLE_PART_TIME_BANK } from '../sampleData.ts'
import type { MeetingMeta, OrgTree, PoolPerson, TomCapability } from '../types.ts'
import { analyzeDiff } from './betrvg.ts'
import { OBS_NOTICE_TITLE } from './governance.ts'
import { DOWNLOAD_GAP, DownloadFailure } from './multiDownload.ts'
import {
  OBJECTION_LABEL,
  POOL1_TITLE,
  POOL2_TITLE,
  TRANSFER_CONSENT_LABELS,
  objectToTransfer,
  releasePerson,
  type PlanState,
} from './pool.ts'
import { createOrgPowerPoint, downloadOrgPowerPoint, downloadOrgPowerPoints, orgChartFileName, type PowerPointScope } from './pptxExport.ts'
import { DEFAULT_GEOMETRY, contrast, derivePalette } from './pptxStyle.ts'
import { DESIGN_FORMAT, DESIGN_VERSION, type PptxDesignProfile } from './pptxTheme.ts'
import { parseQuickInput } from './quickInput.ts'
import { IST, META, buildSoll } from './testScenario.ts'
import { applyTomToSoll, reverseEngineerTom } from './tom.ts'
import { addNode, removeNode, updateNode } from './treeEdit.ts'
import { extractPartialState } from './xmlMerge.ts'
import type { XmlBoardState } from './xmlSerialization.ts'

const downloads = vi.hoisted(() => [] as { fileName: string; blob: Blob }[])
/** Nummer (ab 0) des Downloads, der fehlschlägt; -1 = keiner */
const failing = vi.hoisted(() => ({ at: -1 }))
vi.mock('./download.ts', () => ({
  downloadBlob: (fileName: string, blob: Blob) => {
    if (failing.at === downloads.length) throw new Error('Speichern verweigert')
    downloads.push({ fileName, blob })
  },
}))
// Die Pause zwischen zwei Downloads soll die Tests nicht aufhalten; sie wird nur festgehalten.
const pauses = vi.hoisted(() => vi.fn((_milliseconds: number) => Promise.resolve()))
vi.mock('./multiDownload.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./multiDownload.ts')>()),
  pause: pauses,
}))

const CREATED = '2026-12-05'
const VERSION = 'BR-OrgBoard v1.2.3 (05.12.2026 10:00)'
/** Foliengröße von LAYOUT_WIDE in EMU (13,333 x 7,5 Zoll) */
const SLIDE_EMU = { width: 12192000, height: 6858000 }

/** Ein Zeichen, das XML 1.0 nicht zulässt (Steuerzeichen außer Tabulator und Zeilenumbruch, U+FFFE, U+FFFF). */
function isInvalidXmlCharacter(character: string): boolean {
  const code = character.codePointAt(0) ?? 0
  return (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) || code === 0xfffe || code === 0xffff
}

const BARE_AMPERSAND = /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/

/**
 * Prüft, dass ein XML-Teil wohlgeformt ist: nur zulässige Zeichen, nur bekannte Entitäten, ausgewogene und gleichnamige Tags,
 * kein „<“ im Text oder in Attributwerten. Das genügt für die Dateien der Bibliothek (keine Kommentare, kein CDATA).
 */
function expectWellFormed(xml: string, label: string) {
  expect([...xml].some(isInvalidXmlCharacter), `${label}: ungültiges Zeichen`).toBe(false)
  const body = xml.replace(/^\s*<\?xml[^>]*\?>/, '')
  const stack: string[] = []
  let position = 0
  for (const match of body.matchAll(/<(\/?)([A-Za-z_][^\s/>]*)([^<>]*?)(\/?)>/g)) {
    const between = body.slice(position, match.index)
    expect(between.includes('<') || BARE_AMPERSAND.test(between), `${label}: Text vor <${match[2]}>`).toBe(false)
    expect(BARE_AMPERSAND.test(match[3]) || (match[3].match(/"/g) ?? []).length % 2 === 1, `${label}: Attribute von <${match[2]}>`).toBe(false)
    if (match[1] === '/') expect(stack.pop(), `${label}: </${match[2]}> ohne Anfang`).toBe(match[2])
    else if (match[4] !== '/') stack.push(match[2])
    position = (match.index ?? 0) + match[0].length
  }
  expect(stack, `${label}: nicht geschlossene Tags`).toEqual([])
  expect(/^\s*$/.test(body.slice(position)), `${label}: Text nach dem letzten Tag`).toBe(true)
}

interface Shape {
  name: string
  x: number
  y: number
  width: number
  height: number
  /** Sichtbarer Text, ein Eintrag je Textlauf */
  text: string[]
  xml: string
}

const unescapeXml = (text: string) =>
  text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

const textsOf = (xml: string) => [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((match) => unescapeXml(match[1]))

/** Zerlegt eine Folie in ihre Formen (Textkästen, Kacheln, Linien). */
function shapesOf(xml: string): Shape[] {
  return xml
    .split('<p:sp>')
    .slice(1)
    .map((chunk) => {
      const off = /<a:off x="(-?\d+)" y="(-?\d+)"\/>/.exec(chunk)
      const ext = /<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(chunk)
      return {
        name: unescapeXml(/<p:cNvPr id="\d+" name="([^"]*)"/.exec(chunk)?.[1] ?? ''),
        x: Number(off?.[1]),
        y: Number(off?.[2]),
        width: Number(ext?.[1]),
        height: Number(ext?.[2]),
        text: textsOf(chunk),
        xml: chunk,
      }
    })
}

/** Tabellen einer Folie: Oberkante und Höhe in EMU (Summe der Zeilenhöhen, wie PowerPoint sie zeichnet). */
function tablesOf(xml: string): { y: number; height: number; frameHeight: number }[] {
  return xml
    .split('<p:graphicFrame>')
    .slice(1)
    .map((chunk) => ({
      y: Number(/<p:xfrm><a:off x="-?\d+" y="(-?\d+)"\/>/.exec(chunk)?.[1]),
      frameHeight: Number(/<p:xfrm><a:off x="-?\d+" y="-?\d+"\/><a:ext cx="\d+" cy="(\d+)"\/>/.exec(chunk)?.[1]),
      height: [...chunk.matchAll(/<a:tr h="(\d+)"/g)].reduce((sum, match) => sum + Number(match[1]), 0),
    }))
}

interface Options {
  pool?: readonly PoolPerson[]
  meta?: MeetingMeta
  scope?: PowerPointScope
  tom?: readonly TomCapability[]
  versionLabel?: string | null
  design?: PptxDesignProfile | null
  locale?: Locale
}

/** Erzeugt die Datei und liefert ihre Folien als XML und als Text. */
async function readPptx(ist: OrgTree, soll: OrgTree, options: Options = {}) {
  const { pool = [], meta = META, scope = 'both', tom, versionLabel = VERSION, design, locale } = options
  const blob = await createOrgPowerPoint({
    ist,
    soll,
    diff: analyzeDiff(ist, soll, pool),
    meta,
    scope,
    tom,
    createdAt: CREATED,
    ...(design === undefined ? {} : { design }),
    ...(locale === undefined ? {} : { locale }),
    ...(versionLabel === null ? {} : { versionLabel }),
  })
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()))
  const numbers = Object.keys(files)
    .map((name) => /^ppt\/slides\/slide(\d+)\.xml$/.exec(name)?.[1])
    .filter((value): value is string => value !== undefined)
    .map(Number)
    .sort((a, b) => a - b)
  const slides = numbers.map((number) => strFromU8(files[`ppt/slides/slide${number}.xml`]))
  return {
    files,
    slides,
    texts: slides.map(textsOf),
    shapes: slides.map(shapesOf),
    /** Index (0-basiert) der Folie mit dem Titel */
    titled: (title: string) => slides.findIndex((_, index) => textsOf(slides[index])[0] === title),
  }
}

type Pptx = Awaited<ReturnType<typeof readPptx>>

/** Mittelgroße Organisation: sechs Abteilungen mit je drei Gruppen, die größte Gruppe mit neun Mitarbeitenden. */
function midOrg(): OrgTree {
  const lines: string[] = []
  let number = 1
  const id = () => `M${String(number++).padStart(3, '0')}`
  lines.push(`${id()}; Dr. Anna Beispiel; Bereichsleitung; FRA; 14; Gesamtbereich`)
  for (const department of ['Zahlungsverkehr', 'Kredit', 'Wertpapiere', 'Marktfolge', 'Compliance', 'Reporting']) {
    lines.push(`  ${id()}; Leitung ${department}; Abteilungsleitung ${department}; FRA; 13; ${department}`)
    for (let group = 1; group <= 3; group++) {
      lines.push(`    ${id()}; Gruppenleitung ${group} ${department}; Gruppenleitung ${group}; FRA; 12; ${department}`)
      for (let member = 1; member <= (group === 1 ? 9 : 3); member++) {
        lines.push(`      ${id()}; Mitarbeitende ${department.slice(0, 3)}${group}${member}; Sachbearbeiter ${department}; FRA; 9`)
      }
    }
  }
  return parseQuickInput(lines.join('\n')).tree
}

/** Kein Formfehler: Alle Formen liegen auf der Folie, und Kacheln überlappen sich nicht. */
function expectCleanGeometry(pptx: Pptx) {
  pptx.shapes.forEach((shapes) => {
    for (const shape of shapes) {
      expect(Number.isFinite(shape.x + shape.y + shape.width + shape.height)).toBe(true)
      expect(shape.x).toBeGreaterThanOrEqual(0)
      expect(shape.y).toBeGreaterThanOrEqual(0)
      expect(shape.x + shape.width).toBeLessThanOrEqual(SLIDE_EMU.width)
      expect(shape.y + shape.height).toBeLessThanOrEqual(SLIDE_EMU.height)
    }
    const tiles = shapes.filter((shape) => /^(Stelle|Person) /.test(shape.name))
    const tolerance = 1000
    for (const [index, a] of tiles.entries()) {
      for (const b of tiles.slice(index + 1)) {
        const overlap =
          a.x < b.x + b.width - tolerance &&
          b.x < a.x + a.width - tolerance &&
          a.y < b.y + b.height - tolerance &&
          b.y < a.y + a.height - tolerance
        expect(overlap, `${a.name} überlappt ${b.name}`).toBe(false)
      }
    }
  })
}

describe('orgChartFileName', () => {
  it('heißt BR-OrgChart_<Titel>_<Sitzungsdatum>.pptx', () => {
    expect(orgChartFileName(META, 'both', CREATED)).toBe('BR-OrgChart_Reorganisation-PWM_2026-12-09.pptx')
  })

  it('nimmt ohne Sitzungsdatum das Erstellungsdatum und ohne Titel „Reorganisation“', () => {
    const meta = { ...META, title: '', meetingDate: '' }
    expect(orgChartFileName(meta, 'both', CREATED)).toBe('BR-OrgChart_Reorganisation_2026-12-05.pptx')
  })

  it('löst Umlaute auf und unterscheidet SOLL und IST im Namen', () => {
    const meta = { ...META, title: 'Neuordnung Zahlungsverkehr Süd', meetingDate: '' }
    expect(orgChartFileName(meta, 'soll', CREATED)).toBe('BR-OrgChart_Neuordnung-Zahlungsverkehr-Sued_SOLL_2026-12-05.pptx')
    expect(orgChartFileName(meta, 'ist', CREATED)).toBe('BR-OrgChart_Neuordnung-Zahlungsverkehr-Sued_IST_2026-12-05.pptx')
  })

  it('hängt mit Sprache das Kürzel hinter das Datum, damit die Fassungen nebeneinander bestehen', () => {
    expect(LOCALES.map((locale) => orgChartFileName(META, 'both', CREATED, locale))).toEqual([
      'BR-OrgChart_Reorganisation-PWM_2026-12-09_DE.pptx',
      'BR-OrgChart_Reorganisation-PWM_2026-12-09_EN.pptx',
      'BR-OrgChart_Reorganisation-PWM_2026-12-09_FR.pptx',
    ])
    expect(orgChartFileName(META, 'soll', CREATED, 'fr')).toBe('BR-OrgChart_Reorganisation-PWM_SOLL_2026-12-09_FR.pptx')
  })
})

describe('createOrgPowerPoint: Aufbau der Datei', () => {
  let both: Pptx
  let sollOnly: Pptx
  let istOnly: Pptx
  const soll = addNode(buildSoll(), 'P002', 'P008', {
    name: 'Gregor Exempel',
    title: 'Referent Regulatorik',
    grade: 10,
    location: 'SBR',
    department: '',
    isInternal: true,
  })

  // Das erste Laden der PowerPoint-Bibliothek kann auf langsamen Rechnern mehrere Sekunden dauern.
  beforeAll(async () => {
    both = await readPptx(IST, soll)
    sollOnly = await readPptx(IST, soll, { scope: 'soll' })
    istOnly = await readPptx(IST, soll, { scope: 'ist' })
  }, 60_000)

  it('liefert bei „IST & SOLL“ Management Summary, IST- und SOLL-Organigramm in dieser Reihenfolge', () => {
    expect(both.slides).toHaveLength(3)
    expect(both.texts[0][0]).toBe('Reorganisation PWM')
    expect(both.texts[0]).toContain('Management Summary')
    expect(both.texts[1][0]).toBe('IST-Organigramm')
    expect(both.texts[2][0]).toBe('SOLL-Organigramm')
  })

  it('zeigt auf der Summary die Kennzahlen der Beschlussvorlage und den Warnkasten zur Regelungsabrede', () => {
    const summary = both.texts[0].join('\n')
    expect(summary).toContain('Zustimmungspflichtige Maßnahmen (§ 99 BetrVG)')
    expect(summary).toContain('Neue oder geänderte Vakanzen (Ausschreibung § 93 BetrVG prüfen)')
    expect(summary).toContain('Fachbereich: COO Private Wealth Management')
    expect(summary).toContain('Sitzung: 09.12.2026')
    expect(summary).toContain(OBS_NOTICE_TITLE)
    // Verweise auf Abschnitte nennen die Beschlussvorlage, die Folie hat solche Abschnitte nicht.
    expect(summary).toContain('3 Hinweise – siehe Beschlussvorlage, Abschnitt 6')
    expect(summary).not.toMatch(/siehe Abschnitt \d/)
  })

  it('schreibt Version, Stand und die Foliennummer in die Fußzeile jeder Folie', () => {
    for (const texts of both.texts) expect(texts).toContain(`${VERSION} · Stand 05.12.2026`)
    for (const xml of both.slides) expect(xml).toContain('type="slidenum"')
  })

  it('beschränkt sich bei „Nur SOLL“ und „Nur IST“ auf das jeweilige Organigramm ohne Summary', () => {
    expect(sollOnly.slides).toHaveLength(1)
    expect(sollOnly.texts[0][0]).toBe('SOLL-Organigramm')
    expect(istOnly.slides).toHaveLength(1)
    expect(istOnly.texts[0][0]).toBe('IST-Organigramm')
    expect(istOnly.texts[0].join(' ')).not.toContain('Versetzung')
  })

  it('beschriftet jede Stelle als Kachel: ID · Name, Bezeichnung, Merkmale', () => {
    const tile = both.shapes[2].find((shape) => shape.name === 'Stelle P003')
    expect(tile?.text).toContain('P003 · Carla')
    expect(tile?.text).toContain('Sachbearbeiterin')
    expect(tile?.text).toContain('[FRA] [INT] [G10]')
  })

  it('markiert das SOLL: Höhergruppierung, Versetzung, Vakanz gestrichelt und OBS-Konflikt', () => {
    const shape = (name: string) => both.shapes[2].find((candidate) => candidate.name === name)
    expect(shape('Stelle P003')?.text[0]).toBe('Höhergruppierung G9→G10')
    expect(shape('Stelle P004')?.text[0]).toBe('Versetzung § 99')
    expect(shape('Stelle P007')?.xml).toContain('<a:prstDash val="dash"/>')
    expect(shape('Stelle P007')?.text[0]).toBe('Neue Stelle § 93')
    expect(shape('Stelle P008')?.text[0]).toMatch(/^OBS-Konflikt/)
    expect(shape('Stelle P006')?.xml).toContain('<a:prstDash val="dash"/>')
    // Das IST bleibt neutral: keine Befunde, keine gestrichelten Kacheln.
    expect(both.shapes[1].some((candidate) => candidate.xml.includes('<a:prstDash val="dash"/>'))).toBe(false)
    expect(both.texts[1].join(' ')).not.toContain('Versetzung § 99')
  })

  it('erklärt die Farben in einer Legende, die nur vorkommende Arten nennt', () => {
    const legend = both.texts[2].join(' | ')
    expect(legend).toContain('Legende:')
    for (const label of ['OBS-Konflikt (Regelungsabrede)', 'Versetzung (§ 99)', 'Höhergruppierung (§ 99)', 'Vakanz / neue Stelle (§ 93)']) {
      expect(legend).toContain(label)
    }
    expect(legend).not.toContain('Rückgruppierung (§ 99)')
  })

  it('zeichnet nur waagerechte und senkrechte Verbindungslinien', () => {
    const lines = both.shapes[2].filter((shape) => shape.name === 'Verbindung')
    expect(lines.length).toBeGreaterThan(3)
    for (const line of lines) expect(line.width === 0 || line.height === 0).toBe(true)
  })

  it('hält die Ränder der Kachel-Texte ein: links und rechts breiter als oben und unten', () => {
    const tile = both.shapes[2].find((shape) => shape.name === 'Stelle P001')
    const insets = /lIns="(\d+)" tIns="(\d+)" rIns="(\d+)" bIns="(\d+)"/.exec(tile?.xml ?? '')
    expect(insets?.slice(1).map(Number)).toEqual([57150, 31750, 57150, 31750])
  })

  it('setzt die Sprache aller Texte auf Deutsch, damit PowerPoint nicht Englisch korrigiert', () => {
    for (const xml of both.slides) {
      // Das Feld der Foliennummer setzt die Bibliothek fest auf Englisch; eine Zahl braucht keine Rechtschreibprüfung.
      const withoutNumber = xml
        .split('<p:sp>')
        .filter((chunk) => !chunk.includes('type="sldNum"'))
        .join('')
      const languages = new Set([...withoutNumber.matchAll(/\blang="([^"]+)"/g)].map((match) => match[1]))
      expect([...languages]).toEqual(['de-DE'])
    }
  })

  it('setzt Titel, Betreff und Autor der Dokumenteigenschaften', () => {
    const core = strFromU8(both.files['docProps/core.xml'])
    expect(core).toContain('<dc:title>Reorganisation PWM – Organigramm</dc:title>')
    expect(core).toContain('<dc:creator>BR-OrgBoard</dc:creator>')
  })

  it('hat gültiges Format, Formen auf der Folie und keine Kacheln übereinander', () => {
    for (const pptx of [both, sollOnly, istOnly]) {
      expectCleanGeometry(pptx)
      for (const xml of pptx.slides) expect(xml).not.toMatch(/NaN|undefined|Infinity/)
    }
    for (const [name, content] of Object.entries(both.files)) {
      if (name.endsWith('.xml') || name.endsWith('.rels')) expectWellFormed(strFromU8(content), name)
    }
  })

  it('erkennt mit dem Prüfer für wohlgeformtes XML auch Fehler', () => {
    expect(() => expectWellFormed('<a><b>x</b></a>', 'gut')).not.toThrow()
    expect(() => expectWellFormed('<a><b>x</a></b>', 'Tags vertauscht')).toThrow()
    expect(() => expectWellFormed('<a>Tom & Jerry</a>', 'loses &')).toThrow()
    expect(() => expectWellFormed('<a>Tom &amp; Jerry</a>', 'Entität')).not.toThrow()
    expect(() => expectWellFormed('<a>x\u0001</a>', 'Steuerzeichen')).toThrow()
    expect(() => expectWellFormed('<a name="x<y">z</a>', 'Attribut')).toThrow()
    expect(() => expectWellFormed('<a><b>', 'offen')).toThrow()
  })

  it('nennt ohne Versionsangabe nur „BR-OrgBoard“ in der Fußzeile', async () => {
    const plain = await readPptx(IST, soll, { scope: 'soll', versionLabel: null })
    expect(plain.texts[0]).toContain('BR-OrgBoard · Stand 05.12.2026')
  })
})

describe('createOrgPowerPoint: Besonderheiten der Daten', () => {
  it('zeigt eine geteilte Stelle (n:1) mit den Anteilen der Personen', async () => {
    const pptx = await readPptx(SAMPLE_PART_TIME_BANK.ist, SAMPLE_PART_TIME_BANK.ist, { scope: 'soll' })
    const tile = pptx.shapes[0].find((shape) => shape.name === 'Stelle ZV04')
    expect(tile?.text[0]).toBe('ZV04 · Geteilte Stelle')
    const shares = (tile?.text ?? []).join(' ')
    expect(shares).toContain('Laura Hoffmann (60\u00A0%)')
    expect(shares).toContain('Jonas Richter (40\u00A0%)')
    expectCleanGeometry(pptx)
  })

  it('zeigt Pool 1 und Pool 2 als eigene Spalten mit Widerspruch und Stand der Unterrichtung', async () => {
    // Carla geht in Pool 2 (Übergang § 613a BGB), David hat widersprochen und liegt in Pool 1.
    let plan: PlanState = { soll: IST, sollPool: [] }
    plan = releasePerson(plan, 'P003', 'VACATE', IST, undefined, true)
    plan = releasePerson(plan, 'P004', 'DISSOLVE', IST, undefined, true)
    plan = objectToTransfer(plan, plan.sollPool.findIndex((person) => person.name === 'David'))
    const pptx = await readPptx(IST, plan.soll, { pool: plan.sollPool, scope: 'soll' })
    const index = pptx.titled('Mitarbeiter-Pool im SOLL')
    expect(index).toBe(pptx.slides.length - 1)
    const text = pptx.texts[index].join(' | ')
    expect(text).toContain(`${POOL1_TITLE} (1)`)
    expect(text).toContain(`${POOL2_TITLE} (1)`)
    const david = pptx.shapes[index].find((shape) => shape.text[0] === 'David')
    const carla = pptx.shapes[index].find((shape) => shape.text[0] === 'Carla')
    expect(david?.text).toContain(OBJECTION_LABEL)
    expect(carla?.text).toContain(TRANSFER_CONSENT_LABELS.pending)
    // Pool 1 links, Pool 2 rechts
    expect(david!.x).toBeLessThan(carla!.x)
    expectCleanGeometry(pptx)
  })

  it('führt den Pool nur beim SOLL, nicht beim reinen IST', async () => {
    let plan: PlanState = { soll: IST, sollPool: [] }
    plan = releasePerson(plan, 'P003', 'VACATE', IST)
    const istOnly = await readPptx(IST, plan.soll, { pool: plan.sollPool, scope: 'ist' })
    expect(istOnly.titled('Mitarbeiter-Pool im SOLL')).toBe(-1)
    const both = await readPptx(IST, plan.soll, { pool: plan.sollPool, scope: 'both' })
    expect(both.titled('Mitarbeiter-Pool im SOLL')).toBeGreaterThan(0)
  })

  it('verteilt viele Personen im Pool auf mehrere Folien, jede Person genau einmal', async () => {
    const people: PoolPerson[] = Array.from({ length: 23 }, (_, index) => ({
      oldNodeId: `X${index}`,
      name: `Person Nummer ${index + 1}`,
      oldTitle: 'Sachbearbeiter',
      oldGrade: 9,
      oldLocation: 'FRA',
      oldDepartment: 'Abteilung',
      isInternal: true,
    }))
    const pptx = await readPptx(IST, IST, { pool: people, scope: 'soll' })
    const poolSlides = pptx.texts.filter((texts) => texts[0] === 'Mitarbeiter-Pool im SOLL')
    expect(poolSlides).toHaveLength(3)
    const names = poolSlides.flatMap((texts) => texts.filter((text) => text.startsWith('Person Nummer')))
    expect(names).toHaveLength(23)
    expect(new Set(names).size).toBe(23)
    expectCleanGeometry(pptx)
  })

  it('fügt bei „IST & SOLL“ mit TOM die TOM-Bilanz nach der Summary ein, nicht beim reinen SOLL', async () => {
    const { ist, tom } = SAMPLE_HYBRID_BANK
    const both = await readPptx(ist, ist, { tom })
    expect(both.titled('TOM- und FTE-Bilanz')).toBe(1)
    const table = both.texts[1].join(' | ')
    expect(table).toContain('Funktionsblock')
    expect(table).toContain('Summe')
    expect(table).toContain('Inlands- & SEPA-Zahlungsverkehr')
    const soll = await readPptx(ist, ist, { tom, scope: 'soll' })
    expect(soll.titled('TOM- und FTE-Bilanz')).toBe(-1)
    expectCleanGeometry(both)
  })

  it('verteilt eine lange TOM-Bilanz auf mehrere Folien: Kopfzeile auf jeder, Summenzeile nur auf der letzten, nichts ragt über die Folie', async () => {
    const tom: TomCapability[] = Array.from({ length: 40 }, (_, index) => ({
      id: `CAP${index + 1}`,
      name: `Funktionsblock Nummer ${index + 1}`,
      department: 'Abteilung',
      location: 'FRA',
      targetGrade: null,
      istFte: 4,
      sollKeepFte: 3,
      sollTransferFte: 0,
      sollCutFte: 1,
      sollNewFte: 0,
      sourceNodeIds: [],
      rationale: index === 0 ? 'Sehr lange Begründung der Planung. '.repeat(40) : 'Kurze Begründung',
    }))
    const pptx = await readPptx(IST, IST, { tom })
    const tomSlides = pptx.texts.map((texts, index) => ({ texts, index })).filter(({ texts }) => texts[0] === 'TOM- und FTE-Bilanz')
    expect(tomSlides.length).toBeGreaterThanOrEqual(2)
    for (const { texts } of tomSlides) expect(texts).toContain('Funktionsblock')
    expect(tomSlides.filter(({ texts }) => texts.includes('Summe'))).toHaveLength(1)
    expect(tomSlides[tomSlides.length - 1].texts).toContain('Summe')
    expect(tomSlides[1].texts.join(' ')).toContain('Fortsetzung')
    const names = tomSlides.flatMap(({ texts }) => texts.filter((text) => /^Funktionsblock Nummer \d+ \(/.test(text)))
    expect(names).toHaveLength(40)
    // Die sehr lange Begründung ist auf vier Zeilen gekürzt.
    const rationale = tomSlides.flatMap(({ texts }) => texts).find((text) => text.startsWith('Sehr lange Begründung'))
    expect(rationale?.endsWith('…')).toBe(true)
    // Tabelle und Hinweiskasten bleiben über der Fußzeile (Unterkante des Inhalts: 6,95 Zoll).
    const limit = 6.95 * 914400 + 1000
    for (const { index } of tomSlides) {
      const [table] = tablesOf(pptx.slides[index])
      expect(table.y + table.height).toBeLessThanOrEqual(limit)
      expect(table.frameHeight).toBeGreaterThan(0.9 * table.height)
      for (const shape of pptx.shapes[index].filter((candidate) => !['Fußzeile'].includes(candidate.name) && !candidate.xml.includes('type="sldNum"'))) {
        expect(shape.y + shape.height).toBeLessThanOrEqual(limit)
      }
    }
    expectCleanGeometry(pptx)
  })

  it('erzeugt für einen Fokus-Ausschnitt nur den Teilbaum; der Titel trägt den Zusatz „Ausschnitt“', async () => {
    const master: XmlBoardState = { meta: META, ist: IST, soll: buildSoll(), sollPool: [], tom: [] }
    const { state } = extractPartialState(master, 'P002')
    const meta = { ...META, title: `${META.title} – Ausschnitt Head of Ordering` }
    const pptx = await readPptx(state.ist, state.soll, { meta, pool: state.sollPool })

    const tiles = pptx.shapes.flat().filter((shape) => shape.name.startsWith('Stelle '))
    expect(new Set(tiles.map((shape) => shape.name))).toEqual(new Set(['Stelle P002', 'Stelle P003', 'Stelle P004', 'Stelle P007']))
    expect(pptx.texts[0][0]).toBe('Reorganisation PWM – Ausschnitt Head of Ordering')
    expect(orgChartFileName(meta, 'both', CREATED)).toBe('BR-OrgChart_Reorganisation-PWM-Ausschnitt-Head-of-Ordering_2026-12-09.pptx')
    expectCleanGeometry(pptx)
  })

  it('zeigt beim Übergangsmandat ohne IST eine Platzhalter-Folie statt eines leeren Organigramms', async () => {
    const meta = { ...META, transitionMandate: true }
    const pptx = await readPptx([], buildSoll(), { meta })
    expect(pptx.texts[0].join(' ')).toContain('Übergangsmandat (§ 21a BetrVG, bis 6 Monate)')
    expect(pptx.texts[1][0]).toBe('IST-Organigramm')
    expect(pptx.texts[1].join(' ')).toContain('Kein IST erfasst (Übergangsmandat, § 21a BetrVG)')
    expect(pptx.texts[2][0]).toBe('SOLL-Organigramm')
    expect(pptx.shapes[2].some((shape) => shape.name === 'Stelle P001')).toBe(true)
  })

  it('läuft auch ganz ohne Stellen fehlerfrei', async () => {
    const pptx = await readPptx([], [])
    expect(pptx.slides).toHaveLength(3)
    expect(pptx.texts[2].join(' ')).toContain('Im SOLL sind keine Stellen erfasst.')
  })

  it('bleibt gültig bei Sonderzeichen, Steuerzeichen und XML-Zeichen in den Daten', async () => {
    const odd = addNode(IST, 'P001', 'A&B<1>', {
      name: 'Ünal "Jo" <Test> & Co\u0000',
      title: 'Leiter\u0001 Reporting\nTeam\t„Süd“',
      grade: 11,
      location: 'FRA',
      department: 'R&D <Labor>',
      isInternal: true,
    })
    const pptx = await readPptx(IST, odd, { scope: 'soll', meta: { ...META, title: 'Titel <mit> "Zeichen" & mehr' } })
    const tile = pptx.shapes[0].find((shape) => shape.name === 'Stelle A&B<1>')
    expect(tile?.text).toContain('A&B<1> · Ünal "Jo" <Test> & Co')
    expect(tile?.text.join(' ')).toContain('Leiter Reporting Team „Süd“')
    for (const [index, xml] of pptx.slides.entries()) expectWellFormed(xml, `Folie ${index + 1}`)
    expect(strFromU8(pptx.files['docProps/core.xml'])).toContain('Titel &lt;mit&gt; &quot;Zeichen&quot; &amp; mehr')
  })
})

describe('createOrgPowerPoint: große Organisation', () => {
  let pptx: Pptx
  const tree = midOrg()

  beforeAll(async () => {
    pptx = await readPptx(tree, tree, { tom: reverseEngineerTom(tree) })
  }, 60_000)

  it('verteilt das Organigramm auf Übersicht und Detail-Folien, die Kacheln überlappen nicht', () => {
    expect(pptx.slides.length).toBeGreaterThan(10)
    expect(pptx.texts.filter((texts) => texts[0] === 'IST-Organigramm – Übersicht')).toHaveLength(1)
    expect(pptx.texts.filter((texts) => texts[0] === 'SOLL-Organigramm – Übersicht')).toHaveLength(1)
    expect(pptx.texts.some((texts) => texts[0] === 'SOLL-Organigramm – Detail')).toBe(true)
    expectCleanGeometry(pptx)
  })

  it('verweist von der Übersicht mit „→ Detail: Folie N“ auf die Folie mit dieser Stelle, mit Link', () => {
    let references = 0
    pptx.shapes.forEach((shapes, slideIndex) => {
      const deck = pptx.texts[slideIndex][0].split(' – ')[0]
      for (const shape of shapes) {
        const reference = shape.text.map((text) => /^→ Detail: Folie (\d+)$/.exec(text)?.[1]).find(Boolean)
        if (!reference) continue
        references++
        const target = Number(reference)
        expect(target).toBeGreaterThan(slideIndex + 1)
        expect(target).toBeLessThanOrEqual(pptx.slides.length)
        // Die Ziel-Folie gehört zum selben Organigramm und zeigt dieselbe Stelle.
        expect(pptx.texts[target - 1][0]).toBe(`${deck} – Detail`)
        expect(pptx.shapes[target - 1].some((candidate) => candidate.name === shape.name)).toBe(true)
        const relationships = strFromU8(pptx.files[`ppt/slides/_rels/slide${slideIndex + 1}.xml.rels`])
        expect(relationships).toContain(`Target="slide${target}.xml"`)
      }
    })
    expect(references).toBeGreaterThanOrEqual(12)
  })

  it('zeigt den Pfad zur Führungskraft in der Kopfzeile einer Detail-Folie', () => {
    const index = pptx.texts.findIndex((texts) => texts[0] === 'SOLL-Organigramm – Detail')
    const path = pptx.shapes[index].find((shape) => shape.name === 'Pfad')
    expect(path?.text[0]).toMatch(/^Gesamte Organisation › M001 Bereichsleitung/)
  })

  it('führt die TOM-Bilanz vor den Organigrammen, ohne dass die Verweise verrutschen', () => {
    const tomSlides = pptx.texts.filter((texts) => texts[0] === 'TOM- und FTE-Bilanz')
    expect(tomSlides.length).toBeGreaterThanOrEqual(1)
    // Summary + TOM-Folien, danach beginnt das IST-Organigramm
    expect(pptx.titled('IST-Organigramm – Übersicht')).toBe(1 + tomSlides.length)
  })
})

describe('createOrgPowerPoint: Design-Profil einer Vorlage', () => {
  // Erfundene Palette und Maße (keine Werte einer echten Vorlage). „Lato Heavy“ wird auf Lato abgebildet.
  const DESIGN: PptxDesignProfile = {
    format: DESIGN_FORMAT,
    version: DESIGN_VERSION,
    slide: { width: 13.33, height: 7.5 },
    fonts: { heading: 'Sample Sans Light', body: 'Lato Heavy' },
    colors: {
      dk1: '000000', lt1: 'FFFFFF', dk2: '1A2B3C', lt2: 'F0F0E8', accent1: '7FB3D5', accent2: '2F6F9F', accent3: 'D9822B',
      accent4: '6B8E23', accent5: '8E44AD', accent6: 'C0392B', hlink: '0563C1', folHlink: '954F72',
    },
    layouts: [{ name: 'Frei', area: { x: 0.55, y: 1.45, width: 12.2, height: 4.6 }, headerRight: 12.2 }],
    layoutIndex: 0,
    source: { masters: 1, layouts: 1 },
  }
  const palette = derivePalette(DESIGN.colors)
  const inch = (value: number) => Math.round(value * 914400)
  const TOLERANCE = 1500
  const AREA = { left: inch(0.55), right: inch(12.75), top: inch(1.45), bottom: inch(6.05) }
  const soll = addNode(buildSoll(), 'P002', 'P008', {
    name: 'Gregor Exempel',
    title: 'Referent Regulatorik',
    grade: 10,
    location: 'SBR',
    department: '',
    isInternal: true,
  })
  let plain: Pptx
  let designed: Pptx

  beforeAll(async () => {
    plain = await readPptx(IST, soll)
    designed = await readPptx(IST, soll, { design: DESIGN })
  }, 60_000)

  it('ändert ohne Profil nichts (null wie keine Angabe)', async () => {
    const without = await readPptx(IST, soll, { design: null })
    expect(without.slides).toEqual(plain.slides)
  })

  it('setzt die Schrift des Designs in jede Folie und ins Theme der Datei; Calibri kommt nicht mehr vor', () => {
    for (const [index, xml] of designed.slides.entries()) {
      expect(xml, `Folie ${index + 1}`).toContain('typeface="Lato"')
      expect(xml, `Folie ${index + 1}`).not.toContain('typeface="Calibri"')
    }
    expect(strFromU8(designed.files['ppt/theme/theme1.xml'])).toContain('typeface="Lato"')
    for (const xml of plain.slides) expect(xml).toContain('typeface="Calibri"')
  })

  it('nimmt Calibri, wenn das Design eine Schrift ohne hinterlegte Maße verlangt', async () => {
    const other = await readPptx(IST, soll, { design: { ...DESIGN, fonts: { heading: 'Sample Serif', body: 'Sample Serif' } } })
    for (const xml of other.slides) expect(xml).toContain('typeface="Calibri"')
  })

  it('färbt Titel, Tabellenkopf, Linien und Text mit den Farben des Designs statt der Standardfarben', () => {
    expect(contrast(palette.primary, 'FFFFFF')).toBeGreaterThanOrEqual(4.5)
    const all = designed.slides.join('\n')
    expect(all).toContain(`<a:srgbClr val="${palette.primary}"/>`)
    expect(all).toContain(`<a:srgbClr val="${palette.rule}"/>`)
    for (const standard of ['1E3A8A', '1F2937', '64748B', 'CBD5E1', 'E2E8F0']) {
      expect(all, `Standardfarbe ${standard}`).not.toContain(`"${standard}"`)
      expect(plain.slides.join('\n'), `Standardfarbe ${standard}`).toContain(`"${standard}"`)
    }
    const title = designed.shapes[0].find((shape) => shape.name === 'Titel')
    expect(title?.xml).toContain(`val="${palette.primary}"`)
  })

  it('behält die Signalfarben der Prüfpunkte, der OBS-Warnung und der Pools', async () => {
    const all = designed.slides.join('\n')
    // Versetzung (gelb), OBS-Konflikt (rot) auf Kachel und Warnkasten.
    for (const color of ['FEF9C3', 'CA8A04', 'FEE2E2', 'B91C1C']) {
      expect(plain.slides.join('\n'), `Standard ${color}`).toContain(`"${color}"`)
      expect(all, `Design ${color}`).toContain(`"${color}"`)
    }
    // Pool 1 bernsteinfarben, Pool 2 indigo
    let plan: PlanState = { soll: IST, sollPool: [] }
    plan = releasePerson(plan, 'P003', 'VACATE', IST, undefined, true)
    plan = releasePerson(plan, 'P004', 'DISSOLVE', IST, undefined, true)
    const pools = await readPptx(IST, plan.soll, { pool: plan.sollPool, scope: 'soll', design: DESIGN })
    const poolSlide = pools.slides[pools.titled('Mitarbeiter-Pool im SOLL')]
    expect(poolSlide).toContain('"B45309"')
    expect(poolSlide).toContain('"4338CA"')
  })

  it('legt Kopfzeile, Organigramm, Legende und Fußzeile in den sicheren Bereich der Vorlage', () => {
    const index = designed.titled('SOLL-Organigramm')
    const shapes = designed.shapes[index]
    const tiles = shapes.filter((shape) => shape.name.startsWith('Stelle '))
    expect(tiles.length).toBeGreaterThan(5)
    for (const tile of tiles) {
      expect(tile.x, tile.name).toBeGreaterThanOrEqual(AREA.left - TOLERANCE)
      expect(tile.x + tile.width, tile.name).toBeLessThanOrEqual(AREA.right + TOLERANCE)
      expect(tile.y, tile.name).toBeGreaterThanOrEqual(AREA.top - TOLERANCE)
      expect(tile.y + tile.height, tile.name).toBeLessThanOrEqual(AREA.bottom + TOLERANCE)
      expect(tile.height).toBeCloseTo(inch(0.68), -3)
    }
    // Kopfzeile: Titel und Pfad über der Trennlinie, die 0,09 Zoll über dem Inhalt liegt; links bündig mit dem Bereich.
    const title = shapes.find((shape) => shape.name === 'Titel')
    const path = shapes.find((shape) => shape.name === 'Pfad')
    const rule = shapes.find((shape) => shape.name === 'Trennlinie')
    expect(title?.x).toBeCloseTo(AREA.left, -3)
    expect(title?.y).toBeCloseTo(inch(0.52), -3)
    expect(path?.y).toBeCloseTo(inch(1.02), -3)
    expect(rule?.y).toBeCloseTo(inch(1.36), -3)
    expect((title?.y ?? 0) + (title?.height ?? 0)).toBeLessThanOrEqual((path?.y ?? 0) + TOLERANCE)
    expect((path?.y ?? 0) + (path?.height ?? 0)).toBeLessThanOrEqual((rule?.y ?? 0) + TOLERANCE)
    // Das Vorhaben rechts in der Kopfzeile endet vor der Grenze, die die Vorlage lässt (12,2 Zoll).
    const side = shapes.find((shape) => shape.name === 'Vorhaben')
    expect((side?.x ?? 0) + (side?.width ?? 0)).toBeLessThanOrEqual(inch(12.2) + TOLERANCE)
    // Legende unter dem sicheren Bereich, Fußzeile ganz unten.
    const legend = shapes.filter((shape) => shape.name === 'Legende')
    expect(legend.length).toBeGreaterThan(0)
    for (const shape of legend) expect(shape.y).toBeGreaterThanOrEqual(AREA.bottom - TOLERANCE)
    const footer = shapes.find((shape) => shape.name === 'Fußzeile')
    expect(footer?.x).toBeCloseTo(AREA.left, -3)
    expect(footer?.y).toBeCloseTo(inch(7.1), -3)
  })

  it('führt die Foliennummer rechtsbündig am rechten Rand des Bereichs', () => {
    const number = designed.shapes[1].find((shape) => shape.xml.includes('type="sldNum"') || shape.xml.includes('slidenum'))
    expect(number).toBeDefined()
    expect((number?.x ?? 0) + (number?.width ?? 0)).toBeCloseTo(AREA.right, -3)
  })

  it('zeigt fünf Ebenen auf einer Folie, im Bereich und ohne Überlappung', async () => {
    const tree = parseQuickInput(
      [
        'L1; Person Eins; Leitung; FRA; 14; Bereich',
        '  L2; Person Zwei; Leitung; FRA; 13; Bereich',
        '    L3; Person Drei; Leitung; FRA; 12; Bereich',
        '      L4; Person Vier; Leitung; FRA; 11; Bereich',
        '        L5; Person Fünf; Sachbearbeitung; FRA; 9; Bereich',
        '        L6; Person Sechs; Sachbearbeitung; FRA; 9; Bereich',
      ].join('\n'),
    ).tree
    const pptx = await readPptx(tree, tree, { scope: 'soll', design: DESIGN })
    expect(pptx.slides).toHaveLength(1)
    const tiles = pptx.shapes[0].filter((shape) => shape.name.startsWith('Stelle '))
    expect(tiles).toHaveLength(6)
    expect(new Set(tiles.map((shape) => shape.y)).size).toBe(5)
    for (const tile of tiles) {
      expect(tile.y).toBeGreaterThanOrEqual(AREA.top - TOLERANCE)
      expect(tile.y + tile.height).toBeLessThanOrEqual(AREA.bottom + TOLERANCE)
    }
    expectCleanGeometry(pptx)
  })

  it('hält Tabellen der Summary und der TOM-Bilanz im sicheren Bereich und verteilt eine lange TOM-Bilanz auf mehr Folien', async () => {
    const tom: TomCapability[] = Array.from({ length: 40 }, (_, index) => ({
      id: `CAP${index + 1}`,
      name: `Funktionsblock Nummer ${index + 1}`,
      department: 'Abteilung',
      location: 'FRA',
      targetGrade: null,
      istFte: 4,
      sollKeepFte: 3,
      sollTransferFte: 0,
      sollCutFte: 1,
      sollNewFte: 0,
      sourceNodeIds: [],
      rationale: 'Kurze Begründung',
    }))
    const standard = await readPptx(IST, IST, { tom })
    const pptx = await readPptx(IST, IST, { tom, design: DESIGN })
    const tomSlides = (p: Pptx) => p.texts.filter((texts) => texts[0] === 'TOM- und FTE-Bilanz').length
    expect(tomSlides(pptx)).toBeGreaterThan(tomSlides(standard))
    pptx.slides.forEach((xml, index) => {
      for (const table of tablesOf(xml)) {
        expect(table.y, `Folie ${index + 1}`).toBeGreaterThanOrEqual(AREA.top - TOLERANCE)
        expect(table.y + table.height, `Folie ${index + 1}`).toBeLessThanOrEqual(AREA.bottom + TOLERANCE)
      }
    })
    expectCleanGeometry(pptx)
  })

  it('zeigt weniger Zeilen von Pool-Kacheln je Folie, weil der Bereich niedriger ist, und verliert keine Person', async () => {
    const people: PoolPerson[] = Array.from({ length: 25 }, (_, index) => ({
      oldNodeId: `X${index}`,
      name: `Person Nummer ${index + 1}`,
      oldTitle: 'Sachbearbeiter',
      oldGrade: 9,
      oldLocation: 'FRA',
      oldDepartment: 'Abteilung',
      isInternal: true,
    }))
    const standard = await readPptx(IST, IST, { pool: people, scope: 'soll' })
    const pptx = await readPptx(IST, IST, { pool: people, scope: 'soll', design: DESIGN })
    const poolSlides = (p: Pptx) => p.texts.filter((texts) => texts[0] === 'Mitarbeiter-Pool im SOLL')
    expect(poolSlides(standard)).toHaveLength(3)
    expect(poolSlides(pptx)).toHaveLength(4)
    const names = poolSlides(pptx).flatMap((texts) => texts.filter((text) => text.startsWith('Person Nummer')))
    expect(new Set(names).size).toBe(25)
    for (const shapes of pptx.shapes) {
      for (const tile of shapes.filter((shape) => shape.name.startsWith('Person '))) {
        expect(tile.y + tile.height).toBeLessThanOrEqual(AREA.bottom + TOLERANCE)
        expect(tile.x).toBeGreaterThanOrEqual(AREA.left - TOLERANCE)
        expect(tile.x + tile.width).toBeLessThanOrEqual(AREA.right + TOLERANCE)
      }
    }
    expectCleanGeometry(pptx)
  })

  it('bleibt bei Profilen ohne geeignetes Layout beim Standardentwurf der Seitenaufteilung, übernimmt aber Schrift und Farben', async () => {
    const pptx = await readPptx(IST, soll, { design: { ...DESIGN, layouts: [], layoutIndex: -1 } })
    const tiles = pptx.shapes[pptx.titled('SOLL-Organigramm')].filter((shape) => shape.name.startsWith('Stelle '))
    expect(tiles[0].height).toBeCloseTo(inch(0.76), -3)
    expect(pptx.slides.join('\n')).toContain('typeface="Lato"')
    expect(pptx.slides.join('\n')).toContain(`val="${palette.primary}"`)
  })
})

describe('downloadOrgPowerPoint', () => {
  it('lädt die Datei unter dem Dateinamen herunter und gibt ihn zurück', async () => {
    const fileName = await downloadOrgPowerPoint({
      ist: IST,
      soll: IST,
      diff: analyzeDiff(IST, IST, []),
      meta: META,
      scope: 'soll',
      createdAt: CREATED,
    })
    expect(fileName).toBe('BR-OrgChart_Reorganisation-PWM_SOLL_2026-12-09.pptx')
    expect(downloads).toHaveLength(1)
    expect(downloads[0].fileName).toBe(fileName)
    expect(downloads[0].blob.size).toBeGreaterThan(10_000)
    expect(downloads[0].blob.type).toBe('application/vnd.openxmlformats-officedocument.presentationml.presentation')
  }, 60_000)
})

// ---------------------------------------------------------------------------------------------------------------------
// Sprachen

/** SOLL mit je einem Fall: Höhergruppierung (P003), Versetzung (P004), neue Stelle (P007), OBS-Konflikt (P008), Änderung außerhalb des BR (P006). */
const obsSoll = () =>
  addNode(buildSoll(), 'P002', 'P008', {
    name: 'Gregor Exempel',
    title: 'Referent Regulatorik',
    grade: 10,
    location: 'SBR',
    department: '',
    isInternal: true,
  })

/** Alle Arten von Prüfpunkten auf einmal: Gruppierungen, Fremdpersonal, Zugang, Wegfall, Führungsspanne und Vakanz. */
function kindsSoll(): OrgTree {
  let soll = updateNode(IST, 'P002', { grade: 11 })
  soll = updateNode(soll, 'P004', { title: 'Referent Strategie' })
  soll = addNode(soll, 'P001', 'P020', { name: 'Eva Extern', title: 'Berater', grade: 10, location: 'FRA', department: '', isInternal: false })
  soll = addNode(soll, 'P001', 'P021', { name: 'Neu Eingestellt', title: 'Analyst', grade: 9, location: 'FRA', department: '', isInternal: true })
  soll = removeNode(soll, 'P003')
  for (let index = 1; index <= 9; index++) {
    soll = addNode(soll, 'P002', `P03${index}`, { name: `Mitarbeit ${index}`, title: 'Sachbearbeiter', grade: 9, location: 'FRA', department: '', isInternal: true })
  }
  return updateNode(soll, 'P005', { name: '' })
}

/** Carla in Pool 2 (Unterrichtung offen), David in Pool 1 mit Widerspruch. */
function poolPlan(): PlanState {
  let plan: PlanState = { soll: IST, sollPool: [] }
  plan = releasePerson(plan, 'P003', 'VACATE', IST, undefined, true)
  plan = releasePerson(plan, 'P004', 'DISSOLVE', IST, undefined, true)
  return objectToTransfer(plan, plan.sollPool.findIndex((person) => person.name === 'David'))
}

/** Sprachen der Texte einer Folie (ohne das Feld der Foliennummer, das die Bibliothek fest auf Englisch setzt). */
function languagesOf(xml: string): string[] {
  const withoutNumber = xml
    .split('<p:sp>')
    .filter((chunk) => !chunk.includes('type="sldNum"'))
    .join('')
  return [...new Set([...withoutNumber.matchAll(/\blang="([^"]+)"/g)].map((match) => match[1]))]
}

/** Namen aller Objekte einer Folie (Formen, Tabellen, Verbindungen) wie in der Auswahlliste von PowerPoint. */
const objectNamesOf = (xml: string) => [...xml.matchAll(/<p:cNvPr id="\d+" name="([^"]*)"/g)].map((match) => unescapeXml(match[1]))

describe('createOrgPowerPoint: Sprachen', () => {
  const soll = obsSoll()
  let plain: Pptx
  const decks = {} as Record<Locale, Pptx>

  beforeAll(async () => {
    plain = await readPptx(IST, soll)
    for (const locale of LOCALES) decks[locale] = await readPptx(IST, soll, { locale })
  }, 60_000)

  it('liefert mit „de“ dieselben Folien wie ohne Sprachangabe', () => {
    expect(decks.de.slides).toEqual(plain.slides)
  })

  it.each([
    [
      'en',
      {
        ist: 'Current org chart',
        soll: 'Target org chart',
        summary: 'Management Summary',
        consent: 'Measures requiring consent (§ 99 BetrVG)',
        meta: ['Business area: COO Private Wealth Management', 'Meeting: 09/12/2026', 'Agenda item 4.1'],
        footer: `${VERSION} · As of 05/12/2026`,
      },
    ],
    [
      'fr',
      {
        ist: 'Organigramme actuel',
        soll: 'Organigramme cible',
        summary: 'Synthèse de direction',
        consent: 'Mesures soumises à accord (§ 99 BetrVG)',
        meta: ['Domaine\u00A0: COO Private Wealth Management', 'Réunion\u00A0: 09/12/2026', 'Point 4.1'],
        footer: `${VERSION} · État au 05/12/2026`,
      },
    ],
  ] as const)('übersetzt Titel, Summary, Organigramme und Fußzeile (%s); der Titel aus den Sitzungsdaten bleibt', (locale, expected) => {
    const deck = decks[locale]
    expect(deck.slides).toHaveLength(3)
    expect(deck.texts[0][0]).toBe('Reorganisation PWM')
    expect(deck.texts[0]).toContain(expected.summary)
    const summary = deck.texts[0].join('\n')
    expect(summary).toContain(expected.consent)
    for (const part of expected.meta) expect(summary).toContain(part)
    expect(deck.texts[1][0]).toBe(expected.ist)
    expect(deck.texts[2][0]).toBe(expected.soll)
    for (const texts of deck.texts) expect(texts).toContain(expected.footer)
  })

  it.each([
    [
      'en',
      'Position',
      { higher: 'Higher grading G9→G10', transfer: 'Transfer § 99', vacancy: 'New position § 93', obs: /^OBS conflict/, legend: 'Legend:' },
      ['OBS conflict (Regelungsabrede)', 'Transfer (§ 99 BetrVG)', 'Higher grading (§ 99 BetrVG)', 'Vacancy / new position (§ 93 BetrVG)'],
      'Lower grading',
    ],
    [
      'fr',
      'Poste',
      { higher: 'Reclass. à la hausse G9→G10', transfer: 'Mutation § 99', vacancy: 'Nouveau poste § 93', obs: /^Conflit OBS/, legend: 'Légende\u00A0:' },
      ['Conflit OBS (Regelungsabrede)', 'Mutation (§ 99 BetrVG)', 'Reclassement à la hausse (§ 99 BetrVG)', 'Poste vacant / nouveau poste (§ 93 BetrVG)'],
      'Reclassement à la baisse',
    ],
  ] as const)('beschriftet Kacheln, Prüfpunkte und Legende in der Sprache (%s), Namen und Bezeichnungen bleiben', (locale, objectName, badges, legendLabels, absent) => {
    const shape = (name: string) => decks[locale].shapes[2].find((candidate) => candidate.name === `${objectName} ${name}`)
    expect(shape('P003')?.text[0]).toBe(badges.higher)
    expect(shape('P004')?.text[0]).toBe(badges.transfer)
    expect(shape('P007')?.text[0]).toBe(badges.vacancy)
    expect(shape('P008')?.text[0]).toMatch(badges.obs)
    // Namen, Bezeichnungen und Merkmale sind Eingaben und bleiben, wie sie sind.
    expect(shape('P003')?.text).toContain('P003 · Carla')
    expect(shape('P003')?.text).toContain('Sachbearbeiterin')
    expect(shape('P003')?.text).toContain('[FRA] [INT] [G10]')
    expect(shape('P007')?.xml).toContain('<a:prstDash val="dash"/>')

    const legend = decks[locale].texts[2].join(' | ')
    expect(legend).toContain(badges.legend)
    for (const label of legendLabels) expect(legend).toContain(label)
    expect(legend).not.toContain(absent)
  })

  it.each([
    ['en', 'en-GB', '<dc:title>Reorganisation PWM – Org chart</dc:title>', '<dc:subject>Org chart current/target</dc:subject>'],
    ['fr', 'fr-FR', '<dc:title>Reorganisation PWM – Organigramme</dc:title>', '<dc:subject>Organigramme actuel/cible</dc:subject>'],
  ] as const)('setzt Sprache und Dokumenteigenschaften der Datei (%s), damit PowerPoint richtig korrigiert', (locale, language, title, subject) => {
    for (const xml of decks[locale].slides) expect(languagesOf(xml)).toEqual([language])
    const core = strFromU8(decks[locale].files['docProps/core.xml'])
    expect(core).toContain(title)
    expect(core).toContain(subject)
  })

  it.each(['en', 'fr'] as const)('hat gültiges Format, Formen auf der Folie und keine Kacheln übereinander (%s)', (locale) => {
    expectCleanGeometry(decks[locale])
    for (const [name, content] of Object.entries(decks[locale].files)) {
      if (name.endsWith('.xml') || name.endsWith('.rels')) expectWellFormed(strFromU8(content), `${locale}: ${name}`)
    }
  })

  it('behält Abmessungen und Aufbau: Die Sprache ändert nur Texte, nicht die Anordnung der Kacheln', () => {
    const geometry = (pptx: Pptx) => pptx.shapes.map((shapes) => shapes.filter((shape) => /^(Stelle|Position|Poste) /.test(shape.name)).map(({ x, y, width, height }) => [x, y, width, height]))
    expect(geometry(decks.en)).toEqual(geometry(decks.de))
    expect(geometry(decks.fr)).toEqual(geometry(decks.de))
  })
})

describe('createOrgPowerPoint: nichts bleibt deutsch', () => {
  interface Scenario {
    name: string
    ist: OrgTree
    soll: OrgTree
    options: Options
  }
  // Titel, Fachbereich und Hinweise der Pool-Personen sind Eingaben der Nutzer (die Hinweise der TOM-Planung stehen deutsch in
  // den Daten); die Szenarien setzen neutrale Werte ein, damit nur die festen Texte der Folien geprüft werden.
  const neutral = (meta: MeetingMeta): MeetingMeta => ({ ...meta, title: 'Alpha', division: 'Beta', agendaItem: '1' })
  const withoutNotes = (pool: readonly PoolPerson[]): PoolPerson[] => pool.map((person) => ({ ...person, note: '' }))
  const partTime = applyTomToSoll(SAMPLE_PART_TIME_BANK.ist, SAMPLE_PART_TIME_BANK.tom, { mode: 'preserve' })
  const hybrid = applyTomToSoll(SAMPLE_HYBRID_BANK.ist, SAMPLE_HYBRID_BANK.tom, { mode: 'preserve' })
  const pooled = poolPlan()
  const large = midOrg()
  // Zusammen berühren die Szenarien jede Folienart und jeden Text des Wörterbuchs.
  const scenarios: Scenario[] = [
    { name: 'alle Arten von Prüfpunkten', ist: IST, soll: kindsSoll(), options: { meta: neutral({ ...META, transitionMandate: true }) } },
    { name: 'Konflikt mit der Regelungsabrede', ist: IST, soll: obsSoll(), options: { meta: neutral(META) } },
    { name: 'Pool 1 mit Widerspruch, Pool 2', ist: IST, soll: pooled.soll, options: { meta: neutral(META), pool: withoutNotes(pooled.sollPool) } },
    {
      name: 'Teilzeit mit TOM und Pool',
      ist: SAMPLE_PART_TIME_BANK.ist,
      soll: partTime.soll,
      options: { meta: neutral(SAMPLE_PART_TIME_BANK.meta), pool: withoutNotes(partTime.sollPool), tom: SAMPLE_PART_TIME_BANK.tom },
    },
    {
      name: 'Teilbetriebsübergang mit TOM',
      ist: SAMPLE_HYBRID_BANK.ist,
      soll: hybrid.soll,
      options: { meta: neutral(SAMPLE_HYBRID_BANK.meta), pool: withoutNotes(hybrid.sollPool), tom: SAMPLE_HYBRID_BANK.tom },
    },
    { name: 'große Organisation mit Detail-Folien und TOM', ist: large, soll: large, options: { meta: neutral(META), tom: reverseEngineerTom(large) } },
    { name: 'Übergangsmandat ohne IST', ist: [], soll: buildSoll(), options: { meta: neutral({ ...META, transitionMandate: true }) } },
    { name: 'ganz ohne Stellen', ist: [], soll: [], options: { meta: neutral(META) } },
  ]
  const visibleText = (pptx: Pptx) => [...pptx.texts.flat(), ...pptx.slides.flatMap(objectNamesOf)].join('\n')

  it.each(['en', 'fr'] as const)('%s: Kein Text und kein Objektname der Folien enthält einen deutschen Textbaustein des Wörterbuchs', async (locale) => {
    const fragments = germanOnlyFragments((language) => slideTextsFor(language), locale)
    expect(fragments.length).toBeGreaterThan(100)
    const found: string[] = []
    for (const { name, ist, soll, options } of scenarios) {
      const visible = visibleText(await readPptx(ist, soll, { ...options, locale }))
      for (const fragment of fragments) if (visible.includes(fragment)) found.push(`${name}: „${fragment}“`)
    }
    expect(found).toEqual([])
  }, 180_000)

  it('der Prüfer erkennt deutschen Text: In der deutschen Datei stehen die Bausteine', async () => {
    const fragments = germanOnlyFragments((language) => slideTextsFor(language), 'en')
    const visible = visibleText(await readPptx(IST, obsSoll(), { locale: 'de', meta: neutral(META) }))
    expect(fragments.filter((fragment) => visible.includes(fragment)).length).toBeGreaterThan(10)
  })
})

describe('createOrgPowerPoint: TOM-Bilanz mit TSA-Kapazität', () => {
  // Zahlungsverkehr-Musterfall mit TSA: Im Inlandsblock (4,0 FTE) bleiben 2,0 FTE, 1,0 FTE sind für das TSA gebunden, 1,0 FTE fällt weg.
  const TSA_TOM = SAMPLE_HYBRID_BANK.tom.map((capability) =>
    capability.name === 'Inlands- & SEPA-Zahlungsverkehr' ? { ...capability, sollKeepFte: 2, tsaFte: 1 } : capability,
  )
  const { ist } = SAMPLE_HYBRID_BANK
  const inch = (value: number) => Math.round(value * 914400)
  /** Spaltenbreiten der ersten Tabelle einer Folie in EMU */
  const columnsOf = (xml: string) => [...xml.matchAll(/<a:gridCol w="(\d+)"/g)].map((match) => Number(match[1]))
  const TITLES = { de: 'TOM- und FTE-Bilanz', en: 'TOM and FTE balance', fr: 'Bilan TOM et ETP' } as const
  const TSA_HEADERS = { de: 'TSA-FTE', en: 'TSA FTE', fr: 'ETP TSA' } as const
  const neutral = { ...SAMPLE_HYBRID_BANK.meta, title: 'Alpha', division: 'Beta', agendaItem: '1' }
  const tomSlides = (pptx: Pptx, locale: Locale) => pptx.texts.map((texts, index) => ({ texts, index })).filter(({ texts }) => texts[0] === TITLES[locale])

  it('zeigt die TSA-Kapazität als eigene Spalte hinter dem Verbleib, mit Summe und Hinweis, und hält Format und Geometrie ein', async () => {
    const pptx = await readPptx(ist, ist, { tom: TSA_TOM })
    const [slide] = tomSlides(pptx, 'de')
    expect(slide.index).toBe(1)
    expectWellFormed(pptx.slides[slide.index], 'TOM-Folie')
    expectCleanGeometry(pptx)

    // Acht Spalten über die ganze Breite des Inhalts; Funktionsblock und Begründung behalten ihre Breite (bis auf 0,2 Zoll)
    const widths = columnsOf(pptx.slides[slide.index])
    expect(widths).toHaveLength(8)
    expect(widths.reduce((sum, width) => sum + width, 0)).toBeCloseTo(inch(DEFAULT_GEOMETRY.width), -2)
    expect(widths[0]).toBeCloseTo(inch(3.1), -2)
    expect(widths[7]).toBeCloseTo(inch(DEFAULT_GEOMETRY.width - 9.3), -2)

    const texts = slide.texts
    const header = texts.indexOf('Funktionsblock')
    expect(texts.slice(header, header + 8)).toEqual(['Funktionsblock', 'IST-FTE', 'Verbleib Bank SE', 'TSA-FTE', 'Übergang § 613a', 'Netto-Abbau', 'Aufbau', 'Begründung'])
    const total = texts.indexOf('Summe')
    expect(texts.slice(total + 1, total + 7)).toEqual(['10,0', '5,0', '1,0', '2,0', '2,0', '0,0'])
    const inland = texts.findIndex((text) => text.startsWith('Inlands- & SEPA-Zahlungsverkehr'))
    expect(texts.slice(inland + 1, inland + 7)).toEqual(['4,0', '2,0', '1,0', '0,0', '1,0', '0,0'])
    // Der Hinweis zählt die TSA-Kapazität zum Verbleib und nennt ihren befristeten Anteil.
    const notice = texts.join(' ')
    expect(notice).toContain('stehen nur 6,0 Verbleib-FTE in Bank SE gegenüber (2,0 Abbau, 2,0 Übergang § 613a)')
    expect(notice).toContain('Von den Verbleib-FTE sind 1,0 FTE nur befristet für das TSA gebunden')
    // Die Management Summary nennt sie als eigenen Teil der TOM-Zeile.
    expect(pptx.texts[0]).toContain('IST 10,0 FTE → Verbleib Bank SE 5,0, TSA-FTE 1,0, Übergang § 613a 2,0, Abbau 2,0 – siehe Beschlussvorlage, Abschnitt 7')
  })

  it('hält die Kopfzeile der Tabelle in jeder Sprache so hoch wie ohne TSA: Die Spaltenüberschriften bleiben einzeilig', async () => {
    const headerHeight = (pptx: Pptx, locale: Locale) => Number(/<a:tr h="(\d+)"/.exec(pptx.slides[tomSlides(pptx, locale)[0].index])?.[1])
    for (const locale of LOCALES) {
      const plain = await readPptx(ist, ist, { tom: SAMPLE_HYBRID_BANK.tom, locale })
      const withTsa = await readPptx(ist, ist, { tom: TSA_TOM, locale })
      expect(headerHeight(withTsa, locale), locale).toBe(headerHeight(plain, locale))
    }
  })

  it('bleibt ohne TSA-Kapazität bei sieben Spalten in den bisherigen Breiten und ohne jeden TSA-Text', async () => {
    for (const locale of LOCALES) {
      const pptx = await readPptx(ist, ist, { tom: SAMPLE_HYBRID_BANK.tom, locale })
      const [slide] = tomSlides(pptx, locale)
      const expected = [3.1, 1.2, 1.35, 1.35, 1.15, 0.95, DEFAULT_GEOMETRY.width - 9.1].map(inch)
      const widths = columnsOf(pptx.slides[slide.index])
      expect(widths).toHaveLength(7)
      widths.forEach((width, index) => expect(Math.abs(width - expected[index]), `${locale}: Spalte ${index + 1}`).toBeLessThanOrEqual(2))
      expect(pptx.texts.flat().filter((text) => text.includes('TSA'))).toEqual([])
    }
  })

  it.each(['en', 'fr'] as const)('beschriftet die Spalte und den Hinweis in der Sprache der Datei (%s) und lässt keinen deutschen Textbaustein stehen', async (locale) => {
    const pptx = await readPptx(ist, ist, { tom: TSA_TOM, locale, meta: neutral })
    const [slide] = tomSlides(pptx, locale)
    expect(columnsOf(pptx.slides[slide.index])).toHaveLength(8)
    const headers = slideTextsFor(locale).tom.columns
    const header = slide.texts.indexOf(headers.block)
    expect(slide.texts.slice(header, header + 8)).toEqual([
      headers.block,
      headers.istFte,
      headers.keep,
      TSA_HEADERS[locale],
      headers.transfer,
      headers.cut,
      headers.build,
      headers.rationale,
    ])
    expect(slide.texts.join(' ')).toContain(locale === 'en' ? 'are tied up only temporarily for the TSA' : 'ne sont mobilisés que temporairement pour le TSA')
    expectCleanGeometry(pptx)

    const fragments = germanOnlyFragments((language) => slideTextsFor(language), locale)
    const visible = [...pptx.texts.flat(), ...pptx.slides.flatMap(objectNamesOf)].join('\n')
    expect(fragments.filter((fragment) => visible.includes(fragment))).toEqual([])
  }, 60_000)

  it('verteilt eine lange TOM-Bilanz mit TSA auf mehrere Folien: acht Spalten und Kopfzeile auf jeder, Summenzeile nur auf der letzten, nichts ragt über die Folie', async () => {
    const tom: TomCapability[] = Array.from({ length: 40 }, (_, index) => ({
      id: `CAP${index + 1}`,
      name: `Funktionsblock Nummer ${index + 1}`,
      department: 'Abteilung',
      location: 'FRA',
      targetGrade: null,
      istFte: 4,
      sollKeepFte: 2,
      ...(index % 2 === 0 ? { tsaFte: 1 } : {}),
      sollTransferFte: 0,
      sollCutFte: index % 2 === 0 ? 1 : 2,
      sollNewFte: 0,
      sourceNodeIds: [],
      rationale: index === 0 ? 'Sehr lange Begründung der Planung. '.repeat(40) : 'Kurze Begründung',
    }))
    const pptx = await readPptx(IST, IST, { tom })
    const slides = tomSlides(pptx, 'de')
    expect(slides.length).toBeGreaterThanOrEqual(2)
    for (const { index, texts } of slides) {
      expect(columnsOf(pptx.slides[index])).toHaveLength(8)
      expect(texts).toContain('TSA-FTE')
      const [table] = tablesOf(pptx.slides[index])
      expect(table.y + table.height).toBeLessThanOrEqual(6.95 * 914400 + 1000)
    }
    expect(slides.filter(({ texts }) => texts.includes('Summe'))).toHaveLength(1)
    expect(slides[slides.length - 1].texts).toContain('Summe')
    expect(slides.flatMap(({ texts }) => texts.filter((text) => /^Funktionsblock Nummer \d+ \(/.test(text)))).toHaveLength(40)
    expectCleanGeometry(pptx)
  })
})

describe('downloadOrgPowerPoints', () => {
  const options = { ist: IST, soll: IST, diff: analyzeDiff(IST, IST, []), meta: META, scope: 'soll' as const, createdAt: CREATED }
  const fileName = (code: string) => `BR-OrgChart_Reorganisation-PWM_SOLL_2026-12-09_${code}.pptx`
  const titleOf = async (blob: Blob) =>
    /<dc:title>([^<]*)<\/dc:title>/.exec(strFromU8(unzipSync(new Uint8Array(await blob.arrayBuffer()))['docProps/core.xml']))?.[1]

  beforeEach(() => {
    downloads.length = 0
    pauses.mockClear()
    failing.at = -1
  })

  it('lädt je gewählter Sprache eine Datei: immer Deutsch, Englisch, Französisch, mit Kürzel im Namen und in der Sprache der Datei', async () => {
    const fileNames = await downloadOrgPowerPoints({ ...options, locales: ['fr', 'de', 'en'] })

    expect(fileNames).toEqual([fileName('DE'), fileName('EN'), fileName('FR')])
    expect(downloads.map((download) => download.fileName)).toEqual(fileNames)
    expect(await Promise.all(downloads.map((download) => titleOf(download.blob)))).toEqual([
      'Reorganisation PWM – Organigramm',
      'Reorganisation PWM – Org chart',
      'Reorganisation PWM – Organigramme',
    ])
    for (const download of downloads) {
      expect(download.blob.type).toBe('application/vnd.openxmlformats-officedocument.presentationml.presentation')
    }
  }, 60_000)

  it('wartet zwischen zwei Dateien, aber nicht vor der ersten und nicht bei nur einer Datei', async () => {
    await downloadOrgPowerPoints({ ...options, locales: ['de', 'en', 'fr'] })
    expect(pauses.mock.calls).toEqual([[DOWNLOAD_GAP], [DOWNLOAD_GAP]])
    pauses.mockClear()

    await downloadOrgPowerPoints({ ...options, locales: ['en'] })
    expect(pauses).not.toHaveBeenCalled()
  }, 60_000)

  it('erzeugt jede Sprache nur einmal und bei leerer Auswahl nichts', async () => {
    expect(await downloadOrgPowerPoints({ ...options, locales: ['en', 'en'] })).toEqual([fileName('EN')])
    expect(await downloadOrgPowerPoints({ ...options, locales: [] })).toEqual([])
    expect(downloads).toHaveLength(1)
  }, 60_000)

  it('bricht bei einem Fehler ab und meldet, welche Dateien schon geladen sind', async () => {
    failing.at = 1
    const error = await downloadOrgPowerPoints({ ...options, locales: ['de', 'en', 'fr'] }).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(DownloadFailure)
    expect((error as DownloadFailure).done).toEqual([fileName('DE')])
    expect((error as DownloadFailure).message).toBe('Speichern verweigert')
    expect(downloads).toHaveLength(1)
  }, 60_000)
})
