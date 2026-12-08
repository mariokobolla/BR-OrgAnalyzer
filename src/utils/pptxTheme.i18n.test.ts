// @vitest-environment jsdom
import { strToU8, zipSync, type Zippable } from 'fflate'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TEXTS } from '../i18n/areas/transfer.ts'
import { LOCALES } from '../i18n/locale.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import {
  DESIGN_FORMAT,
  DESIGN_VERSION,
  DesignProfileError,
  designError,
  designErrorMessage,
  parseDesignProfile,
  readTemplateProfile,
  type DesignErrorCode,
  type PptxDesignProfile,
} from './pptxTheme.ts'
import { ZipReadError, openZip, zipError, type ZipErrorCode } from './zipRead.ts'

/**
 * Die Fehlermeldungen des Vorlagen-Lesers in drei Sprachen. Jeder Fehler trägt eine Kennung (`code`) und die Angaben seiner
 * Meldung (`params`); die deutsche Meldung bleibt der bisherige Wortlaut Zeichen für Zeichen, Englisch und Französisch bildet
 * `designErrorMessage` aus Kennung und Angaben. Erfunden sind alle Daten (Maße, Namen, Teile); nichts stammt aus einer Vorlage.
 */

type Params = (string | number)[]
type Case<Code extends string> = readonly [code: Code, params: Params, german: string]

const makeZip = zipError as (code: ZipErrorCode, ...params: Params) => ZipReadError
const makeDesign = designError as (code: DesignErrorCode, ...params: Params) => DesignProfileError

// ---------------------------------------------------------------------------------------------------------------------
// Die bisherigen deutschen Meldungen, aus dem Code des Vorlagen-Lesers vor der Übersetzung abgeschrieben
// ---------------------------------------------------------------------------------------------------------------------

const ZIP_CASES: readonly Case<ZipErrorCode>[] = [
  ['unreadable', [], 'Die Datei lässt sich nicht lesen (Zugriff verweigert oder Datei verschwunden).'],
  ['noStream', [], 'Dieser Browser kann die Datei nicht entpacken (DecompressionStream fehlt). Bitte einen aktuellen Browser verwenden.'],
  ['partLarger', [], 'Ein Teil der Datei ist größer als angegeben: Die Datei ist beschädigt oder manipuliert.'],
  ['broken', [], 'Die Datei ist beschädigt: Das ZIP-Archiv lässt sich nicht lesen.'],
  ['notZip', [], 'Die Datei ist kein ZIP-Archiv und damit keine PowerPoint-Datei (.potx, .pptx).'],
  ['zip64', [], 'Die Datei ist zu groß (ZIP64) und wird nicht unterstützt.'],
  ['tooManyParts', [], 'Die Datei enthält unplausibel viele Teile und wird nicht gelesen.'],
  ['directoryTooLarge', [], 'Das Inhaltsverzeichnis der Datei ist unplausibel groß.'],
  ['encrypted', [], 'Die Datei ist verschlüsselt (Kennwortschutz) und lässt sich nicht lesen.'],
  ['compression', [9], 'Die Datei verwendet ein nicht unterstütztes Komprimierungsverfahren (9).'],
  ['partTooLarge', ['a.xml'], 'Ein Teil der Datei ist unplausibel groß (a.xml).'],
  ['tooMuchData', [], 'Die Datei enthält zu viele Daten für diese Auswertung.'],
]

const DESIGN_CASES: readonly Case<DesignErrorCode>[] = [
  ['forbiddenXml', ['relationshipsFile'], 'Die Vorlage ist nicht lesbar: eine Beziehungsdatei enthält unzulässiges XML.'],
  ['forbiddenXml', ['packageRelationships'], 'Die Vorlage ist nicht lesbar: die Beziehungen des Pakets enthält unzulässiges XML.'],
  ['forbiddenXml', ['presentation'], 'Die Vorlage ist nicht lesbar: die Präsentation enthält unzulässiges XML.'],
  ['forbiddenXml', ['master'], 'Die Vorlage ist nicht lesbar: der Folienmaster enthält unzulässiges XML.'],
  ['forbiddenXml', ['theme'], 'Die Vorlage ist nicht lesbar: das Theme enthält unzulässiges XML.'],
  ['forbiddenXml', ['layout'], 'Die Vorlage ist nicht lesbar: ein Layout enthält unzulässiges XML.'],
  ['damaged', ['relationshipsFile'], 'Die Vorlage ist beschädigt: eine Beziehungsdatei lässt sich nicht lesen.'],
  ['damaged', ['packageRelationships'], 'Die Vorlage ist beschädigt: die Beziehungen des Pakets lässt sich nicht lesen.'],
  ['damaged', ['presentation'], 'Die Vorlage ist beschädigt: die Präsentation lässt sich nicht lesen.'],
  ['damaged', ['master'], 'Die Vorlage ist beschädigt: der Folienmaster lässt sich nicht lesen.'],
  ['damaged', ['theme'], 'Die Vorlage ist beschädigt: das Theme lässt sich nicht lesen.'],
  ['damaged', ['layout'], 'Die Vorlage ist beschädigt: ein Layout lässt sich nicht lesen.'],
  ['partMissing', ['presentation'], 'Die Datei ist keine brauchbare PowerPoint-Vorlage: die Präsentation (presentation.xml) fehlt.'],
  ['partMissing', ['master'], 'Die Datei ist keine brauchbare PowerPoint-Vorlage: der Folienmaster fehlt.'],
  ['partMissing', ['theme'], 'Die Datei ist keine brauchbare PowerPoint-Vorlage: das Theme fehlt.'],
  ['tooComplex', [], 'Die Vorlage ist zu komplex (zu viele Formen in einem Master oder Layout).'],
  ['noColorScheme', [], 'Die Vorlage enthält kein Farbschema (Theme).'],
  ['noSlideSize', [], 'Die Vorlage nennt keine brauchbare Foliengröße.'],
  ['noMaster', [], 'Die Vorlage enthält keinen Folienmaster.'],
  ['masterWithoutTheme', [], 'Der Folienmaster der Vorlage hat kein Theme.'],
  ['notProfile', [], 'Das Design-Profil ist ungültig: es ist kein Design-Profil von BR-OrgBoard.'],
  ['version', [], 'Das Design-Profil ist ungültig: die Version des Profils wird nicht unterstützt.'],
  ['profileMissing', [], 'Das Design-Profil ist ungültig: das Profil fehlt.'],
  ['slideMissing', [], 'Das Design-Profil ist ungültig: die Foliengröße fehlt.'],
  ['slideRange', [], 'Das Design-Profil ist ungültig: die Foliengröße liegt außerhalb des zulässigen Bereichs.'],
  ['fontsMissing', [], 'Das Design-Profil ist ungültig: die Schriften fehlt.'],
  ['colorsMissing', [], 'Das Design-Profil ist ungültig: die Farben fehlt.'],
  ['colorNotHex', ['accent1'], 'Das Design-Profil ist ungültig: die Farbe accent1 ist kein Hex-Code.'],
  ['layoutsInvalid', [], 'Das Design-Profil ist ungültig: die Layouts fehlen oder sind zu zahlreich.'],
  ['layoutMissing', [2], 'Das Design-Profil ist ungültig: Layout 2 fehlt.'],
  ['areaMissing', [3], 'Das Design-Profil ist ungültig: die Fläche von Layout 3 fehlt.'],
  ['areaXRange', [1], 'Das Design-Profil ist ungültig: die Fläche von Layout 1 (x) liegt außerhalb des zulässigen Bereichs.'],
  ['areaYRange', [1], 'Das Design-Profil ist ungültig: die Fläche von Layout 1 (y) liegt außerhalb des zulässigen Bereichs.'],
  ['areaWidthRange', [1], 'Das Design-Profil ist ungültig: die Fläche von Layout 1 (Breite) liegt außerhalb des zulässigen Bereichs.'],
  ['areaHeightRange', [1], 'Das Design-Profil ist ungültig: die Fläche von Layout 1 (Höhe) liegt außerhalb des zulässigen Bereichs.'],
  ['areaBeyondSlide', [1], 'Das Design-Profil ist ungültig: die Fläche von Layout 1 ragt über die Folie.'],
  ['headerRange', [1], 'Das Design-Profil ist ungültig: die Kopfzeile von Layout 1 liegt außerhalb des zulässigen Bereichs.'],
  ['selectedRange', [], 'Das Design-Profil ist ungültig: das gewählte Layout liegt außerhalb des zulässigen Bereichs.'],
  ['selectedMismatch', [], 'Das Design-Profil ist ungültig: das gewählte Layout passt nicht zur Liste.'],
  ['sourceMissing', [], 'Das Design-Profil ist ungültig: die Angaben zur Vorlage fehlt.'],
  ['mastersRange', [], 'Das Design-Profil ist ungültig: die Zahl der Master liegt außerhalb des zulässigen Bereichs.'],
  ['layoutCountRange', [], 'Das Design-Profil ist ungültig: die Zahl der Layouts liegt außerhalb des zulässigen Bereichs.'],
]

const GENERIC_GERMAN = 'Die Datei konnte nicht gelesen werden.'

interface Sample {
  name: string
  kind: 'zip' | 'design'
  code: string
  params: Params
  german: string
  error: ZipReadError | DesignProfileError
}

const SAMPLES: readonly Sample[] = [
  ...ZIP_CASES.map(([code, params, german]): Sample => ({ name: code, kind: 'zip', code, params, german, error: makeZip(code, ...params) })),
  ...DESIGN_CASES.map(
    ([code, params, german]): Sample => ({ name: [code, ...params].join(' '), kind: 'design', code, params, german, error: makeDesign(code, ...params) }),
  ),
]

const germanOf = (cases: readonly Case<string>[], code: string, params: Params) => {
  const found = cases.find(([candidate, candidateParams]) => candidate === code && candidateParams.join('|') === params.join('|'))
  if (!found) throw new Error(`Kein Fall für ${code} (${params.join(', ')})`)
  return found[2]
}

type TemplateTexts = (typeof TEXTS)['de']['design']['errors']['template']
/** Die Bezeichnung eines Teils der Vorlage, wie die Meldung sie in der Sprache nennt */
const partLabel = (locale: 'en' | 'fr', code: string, id: string) => {
  const { parts, missingParts } = TEXTS[locale].design.errors.template
  return code === 'partMissing' ? missingParts[id as keyof TemplateTexts['missingParts']] : parts[id as keyof TemplateTexts['parts']]
}

describe('Fehlermeldungen des Vorlagen-Lesers: Kennungen und Texte', () => {
  it('hat zu jedem Eintrag des Wörterbuchs genau einen Fall, auch zu jedem Teil der Vorlage', () => {
    const { zip, template, profile } = TEXTS.de.design.errors
    expect(ZIP_CASES.map(([code]) => code).sort()).toEqual(Object.keys(zip).sort())
    const designKeys = [...Object.keys(profile), ...Object.keys(template).filter((key) => key !== 'parts' && key !== 'missingParts')]
    expect([...new Set(DESIGN_CASES.map(([code]) => code))].sort()).toEqual(designKeys.sort())
    const partsOf = (code: string) => DESIGN_CASES.filter(([candidate]) => candidate === code).map(([, params]) => params[0])
    expect(partsOf('forbiddenXml').sort()).toEqual(Object.keys(template.parts).sort())
    expect(partsOf('damaged').sort()).toEqual(Object.keys(template.parts).sort())
    expect(partsOf('partMissing').sort()).toEqual(Object.keys(template.missingParts).sort())
    // Zip-Leser und Vorlage teilen keine Kennung: Eine Kennung bestimmt eindeutig, welcher Teil des Wörterbuchs gilt.
    const designCodes: ReadonlySet<string> = new Set(DESIGN_CASES.map(([code]) => code))
    expect(ZIP_CASES.map(([code]) => code).filter((code) => designCodes.has(code))).toEqual([])
    expect(Object.keys(profile).filter((code) => code in template)).toEqual([])
  })

  it.each(SAMPLES)('Deutsch: $name ist die bisherige Meldung Zeichen für Zeichen', ({ kind, code, params, german, error }) => {
    expect(error.message).toBe(german)
    expect(error.name).toBe(kind === 'zip' ? 'ZipReadError' : 'DesignProfileError')
    expect(error).toBeInstanceOf(Error)
    expect(error.code).toBe(code)
    expect(error.params).toEqual(params)
    expect(designErrorMessage(error, 'de')).toBe(german)
    expect(designErrorMessage(error)).toBe(german)
  })

  it('Deutsch: erkennt der Prüfer deutsche Textbausteine (er ist nicht blind)', () => {
    const root = document.createElement('div')
    root.textContent = SAMPLES.map(({ error }) => designErrorMessage(error, 'de')).join('\n')
    expect(countGermanFragments(root)).toBeGreaterThan(30)
  })

  describe.each(['en', 'fr'] as const)('%s', (locale) => {
    const texts = SAMPLES.map(({ error }) => designErrorMessage(error, locale))

    it('hat zu jeder Meldung einen eigenen, vom Deutschen verschiedenen Text', () => {
      expect(texts).toHaveLength(SAMPLES.length)
      texts.forEach((text, index) => {
        expect(text.trim(), SAMPLES[index].name).not.toBe('')
        expect(text, SAMPLES[index].name).not.toBe(SAMPLES[index].german)
      })
      expect(new Set(texts).size).toBe(texts.length)
    })

    it('nennt die Angaben der Meldung (Verfahren, Name, Nummer des Layouts, Rolle der Farbe, Bezeichnung des Teils)', () => {
      SAMPLES.forEach(({ name, code, params }, index) => {
        const isPart = code === 'forbiddenXml' || code === 'damaged' || code === 'partMissing'
        for (const param of params) expect(texts[index], name).toContain(isPart ? partLabel(locale, code, String(param)) : String(param))
      })
    })

    it('enthält keinen deutschen Textbaustein', () => {
      const root = document.createElement('div')
      root.textContent = texts.join('\n')
      expectNoGerman(root, locale)
    })
  })

  it('Englisch und Französisch: Beispiele im Wortlaut, französisch mit geschütztem Leerzeichen vor dem Doppelpunkt', () => {
    expect(designErrorMessage(makeZip('notZip'), 'en')).toBe('The file is not a ZIP archive and therefore not a PowerPoint file (.potx, .pptx).')
    expect(designErrorMessage(makeZip('notZip'), 'fr')).toBe('Le fichier n’est pas une archive ZIP et n’est donc pas un fichier PowerPoint (.potx, .pptx).')
    expect(designErrorMessage(makeZip('compression', 9), 'en')).toBe('The file uses an unsupported compression method (9).')
    expect(designErrorMessage(makeZip('compression', 9), 'fr')).toBe('Le fichier utilise une méthode de compression non prise en charge (9).')
    expect(designErrorMessage(makeZip('broken'), 'fr')).toBe('Le fichier est endommagé\u00A0: l’archive ZIP est illisible.')
    expect(designErrorMessage(makeDesign('partMissing', 'theme'), 'en')).toBe('The file is not a usable PowerPoint template: the theme is missing.')
    expect(designErrorMessage(makeDesign('partMissing', 'theme'), 'fr')).toBe('Le fichier n’est pas un modèle PowerPoint utilisable\u00A0: il manque le thème.')
    expect(designErrorMessage(makeDesign('damaged', 'layout'), 'en')).toBe('The template is damaged: a layout cannot be read.')
    expect(designErrorMessage(makeDesign('forbiddenXml', 'packageRelationships'), 'fr')).toBe(
      'Le modèle est illisible\u00A0: XML non autorisé dans les relations du paquet.',
    )
    expect(designErrorMessage(makeDesign('areaXRange', 2), 'en')).toBe('The design profile is invalid: the area of layout 2 (x) is outside the permitted range.')
    expect(designErrorMessage(makeDesign('areaXRange', 2), 'fr')).toBe(
      'Le profil de design n’est pas valide\u00A0: la zone de la disposition 2 (x) est hors de la plage autorisée.',
    )
  })

  it('zeigt bei Fehlern ohne Kennung die allgemeine Meldung, auf Deutsch den frei formulierten Text', () => {
    const free = new DesignProfileError('frei formuliert')
    const freeZip = new ZipReadError('ZIP frei formuliert')
    expect([free.code, freeZip.code]).toEqual([undefined, undefined])
    expect([free.params, freeZip.params]).toEqual([[], []])
    expect(designErrorMessage(free)).toBe('frei formuliert')
    expect(designErrorMessage(freeZip)).toBe('ZIP frei formuliert')
    for (const other of [new TypeError('intern'), 'Text', null, undefined]) expect(designErrorMessage(other)).toBe(GENERIC_GERMAN)
    for (const error of [free, freeZip, new TypeError('intern'), null]) {
      expect(designErrorMessage(error, 'en')).toBe('The file could not be read.')
      expect(designErrorMessage(error, 'fr')).toBe('Le fichier n’a pas pu être lu.')
    }
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// Echte Fehler: Jede Stelle, die einen Fehler wirft, trägt die richtige Kennung und die richtigen Angaben. Weil die deutsche
// Meldung aus Kennung und Angaben entsteht, würde eine falsche Kennung hier auch den deutschen Wortlaut verändern.
// ---------------------------------------------------------------------------------------------------------------------

interface Trigger {
  name: string
  code: string
  params: Params
  run: () => Promise<unknown>
}

async function failureOf(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run()
  } catch (error) {
    return error
  }
  throw new Error('Der Aufruf ist nicht gescheitert.')
}

const blobOf = (bytes: Uint8Array) => new Blob([bytes as BlobPart])
const zipOf = (files: Record<string, string>): Uint8Array =>
  zipSync(Object.fromEntries(Object.entries(files).map(([name, content]) => [name, [strToU8(content), { level: 6 }]])) as Zippable)

/** Positionen der Einträge im Inhaltsverzeichnis (Signatur PK\x01\x02), in der Reihenfolge der Datei. */
function directoryEntries(bytes: Uint8Array): number[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const positions: number[] = []
  for (let index = 0; index + 4 <= bytes.length; index++) if (view.getUint32(index, true) === 0x02014b50) positions.push(index)
  return positions
}

function endRecordOf(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (let index = bytes.length - 22; index >= 0; index--) if (view.getUint32(index, true) === 0x06054b50) return index
  throw new Error('kein Ende-Eintrag')
}

/** Eine Kopie des Archivs, in der `change` Bytes überschreibt. */
function patched(bytes: Uint8Array, change: (view: DataView, copy: Uint8Array) => void): Uint8Array {
  const copy = bytes.slice()
  change(new DataView(copy.buffer), copy)
  return copy
}

const GOOD = zipOf({ 'a.xml': '<a>Text Text Text Text Text Text</a>', 'b.xml': 'zweiter Teil' })
const BIG = zipOf({ 'a.xml': 'a'.repeat(3000), 'b.xml': 'b'.repeat(3000) })

const ZIP_TRIGGERS: readonly Trigger[] = [
  {
    name: 'eine Datei, die sich nicht lesen lässt',
    code: 'unreadable',
    params: [],
    run: () => openZip({ size: GOOD.length, slice: () => ({ arrayBuffer: () => Promise.reject(new Error('Zugriff verweigert')) }) } as unknown as Blob),
  },
  {
    name: 'ein Browser ohne DecompressionStream',
    code: 'noStream',
    params: [],
    run: async () => {
      vi.stubGlobal('DecompressionStream', undefined)
      return (await openZip(blobOf(GOOD))).read('a.xml')
    },
  },
  {
    name: 'ein Teil mit mehr Daten als angegeben (ZIP-Bombe)',
    code: 'partLarger',
    params: [],
    run: async () => {
      const bomb = zipOf({ 'a.xml': 'x'.repeat(100_000) })
      new DataView(bomb.buffer).setUint32(directoryEntries(bomb)[0] + 24, 50, true)
      return (await openZip(blobOf(bomb))).read('a.xml')
    },
  },
  {
    name: 'ein Inhaltsverzeichnis, das über das Dateiende zeigt',
    code: 'broken',
    params: [],
    run: () => openZip(blobOf(patched(GOOD, (view, copy) => view.setUint32(endRecordOf(copy) + 16, copy.length - 5, true)))),
  },
  { name: 'eine Datei ohne ZIP-Kennung', code: 'notZip', params: [], run: () => openZip(blobOf(new Uint8Array(5))) },
  {
    name: 'ein ZIP64-Archiv',
    code: 'zip64',
    params: [],
    run: () => openZip(blobOf(patched(GOOD, (view, copy) => view.setUint16(endRecordOf(copy) + 10, 0xffff, true)))),
  },
  { name: 'unplausibel viele Teile', code: 'tooManyParts', params: [], run: () => openZip(blobOf(GOOD), { maxEntries: 1 }) },
  { name: 'ein unplausibel großes Inhaltsverzeichnis', code: 'directoryTooLarge', params: [], run: () => openZip(blobOf(GOOD), { maxDirectoryBytes: 10 }) },
  {
    name: 'ein verschlüsselter Teil',
    code: 'encrypted',
    params: [],
    run: async () => (await openZip(blobOf(patched(GOOD, (view, copy) => view.setUint16(directoryEntries(copy)[0] + 8, 1, true))))).read('a.xml'),
  },
  {
    name: 'ein unbekanntes Komprimierungsverfahren',
    code: 'compression',
    params: [9],
    run: async () => (await openZip(blobOf(patched(GOOD, (view, copy) => view.setUint16(directoryEntries(copy)[0] + 10, 9, true))))).read('a.xml'),
  },
  {
    name: 'ein unplausibel großer Teil',
    code: 'partTooLarge',
    params: ['a.xml'],
    run: async () => (await openZip(blobOf(BIG), { maxPartBytes: 1000 })).read('a.xml'),
  },
  {
    name: 'zu viele gelesene Daten',
    code: 'tooMuchData',
    params: [],
    run: async () => {
      const zip = await openZip(blobOf(BIG), { maxTotalBytes: 4000 })
      await zip.read('a.xml')
      return zip.read('b.xml')
    },
  },
]

// Eine kleine synthetische Vorlage: ein Master mit einem Layout und einem Theme.
const NS =
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships'
const REL_TYPE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const xml = (body: string) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${body}`
const rels = (items: [string, string, string][]) =>
  xml(`<Relationships xmlns="${REL_NS}">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL_TYPE}/${type}" Target="${target}"/>`).join('')}</Relationships>`)
const tree = `<p:cSld name="Frei"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>`

const TEMPLATE: Readonly<Record<string, string>> = {
  '_rels/.rels': rels([['rId1', 'officeDocument', 'ppt/presentation.xml']]),
  'ppt/presentation.xml': xml(
    `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>`,
  ),
  'ppt/_rels/presentation.xml.rels': rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml']]),
  'ppt/slideMasters/slideMaster1.xml': xml(
    `<p:sldMaster ${NS}>${tree}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`,
  ),
  'ppt/slideMasters/_rels/slideMaster1.xml.rels': rels([
    ['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'],
    ['rId99', 'theme', '../theme/theme1.xml'],
  ]),
  'ppt/slideLayouts/slideLayout1.xml': xml(`<p:sldLayout ${NS}>${tree}</p:sldLayout>`),
  'ppt/theme/theme1.xml': xml(
    `<a:theme ${NS} name="Erfunden"><a:themeElements><a:clrScheme name="Erfunden"><a:dk1><a:srgbClr val="000000"/></a:dk1></a:clrScheme>` +
      '<a:fontScheme name="Erfunden"><a:majorFont><a:latin typeface="Sample Sans"/></a:majorFont><a:minorFont><a:latin typeface="Sample Sans"/></a:minorFont>' +
      '</a:fontScheme></a:themeElements></a:theme>',
  ),
}

/** Die Vorlage mit Änderungen: ein Text ersetzt den Teil, `null` entfernt ihn. */
function templateBlob(changes: Record<string, string | null> = {}): Blob {
  const files: Record<string, string> = { ...TEMPLATE }
  for (const [name, content] of Object.entries(changes)) {
    if (content === null) delete files[name]
    else files[name] = content
  }
  return blobOf(zipOf(files))
}

const XML_FILES: Readonly<Record<string, string>> = {
  relationshipsFile: 'ppt/_rels/presentation.xml.rels',
  packageRelationships: '_rels/.rels',
  presentation: 'ppt/presentation.xml',
  master: 'ppt/slideMasters/slideMaster1.xml',
  theme: 'ppt/theme/theme1.xml',
  layout: 'ppt/slideLayouts/slideLayout1.xml',
}
const FORBIDDEN_XML = xml('<!DOCTYPE x [<!ENTITY y "z">]><a/>')
const BROKEN_XML = '<a><kaputt>'
const readTemplate = (changes: Record<string, string | null>) => () => readTemplateProfile(templateBlob(changes))

const TEMPLATE_TRIGGERS: readonly Trigger[] = [
  ...Object.entries(XML_FILES).flatMap(([part, file]): Trigger[] => [
    { name: `unzulässiges XML (${part})`, code: 'forbiddenXml', params: [part], run: readTemplate({ [file]: FORBIDDEN_XML }) },
    { name: `beschädigtes XML (${part})`, code: 'damaged', params: [part], run: readTemplate({ [file]: BROKEN_XML }) },
  ]),
  { name: 'ohne Präsentation', code: 'partMissing', params: ['presentation'], run: readTemplate({ 'ppt/presentation.xml': null }) },
  { name: 'ohne Folienmaster', code: 'partMissing', params: ['master'], run: readTemplate({ 'ppt/slideMasters/slideMaster1.xml': null }) },
  { name: 'ohne Theme', code: 'partMissing', params: ['theme'], run: readTemplate({ 'ppt/theme/theme1.xml': null }) },
  {
    name: 'ohne Foliengröße',
    code: 'noSlideSize',
    params: [],
    run: readTemplate({
      'ppt/presentation.xml': xml(`<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="1" r:id="rId1"/></p:sldMasterIdLst></p:presentation>`),
    }),
  },
  { name: 'ohne Verweis auf einen Master', code: 'noMaster', params: [], run: readTemplate({ 'ppt/_rels/presentation.xml.rels': rels([]) }) },
  {
    name: 'ein Master ohne Verweis auf ein Theme',
    code: 'masterWithoutTheme',
    params: [],
    run: readTemplate({ 'ppt/slideMasters/_rels/slideMaster1.xml.rels': rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']]) }),
  },
  {
    name: 'ein Theme ohne Farbschema',
    code: 'noColorScheme',
    params: [],
    run: readTemplate({ 'ppt/theme/theme1.xml': xml(`<a:theme ${NS}><a:themeElements/></a:theme>`) }),
  },
]

// Ein gültiges Profil und seine Abwandlungen, je eine für jede Meldung zu einem ungültigen Profil.
const PROFILE: PptxDesignProfile = {
  format: DESIGN_FORMAT,
  version: DESIGN_VERSION,
  slide: { width: 13.333, height: 7.5 },
  fonts: { heading: 'Sample Serif', body: 'Sample Serif' },
  colors: {
    dk1: '000000',
    lt1: 'FFFFFF',
    dk2: '223344',
    lt2: 'EEEEEE',
    accent1: '3366AA',
    accent2: '2F6F9F',
    accent3: 'D9822B',
    accent4: '6B8E23',
    accent5: '8E44AD',
    accent6: 'C0392B',
    hlink: '0563C1',
    folHlink: '954F72',
  },
  layouts: [{ name: 'Frei', area: { x: 0.6, y: 1.5, width: 12.1, height: 4.7 }, headerRight: 12.2 }],
  layoutIndex: 0,
  source: { masters: 1, layouts: 8 },
}
const LAYOUT = PROFILE.layouts[0]
const withArea = (area: Record<string, number>) => ({ ...PROFILE, layouts: [{ ...LAYOUT, area: { ...LAYOUT.area, ...area } }] })

const PROFILE_TRIGGERS: readonly (readonly [code: DesignErrorCode, params: Params, input: unknown])[] = [
  ['profileMissing', [], null],
  ['notProfile', [], { ...PROFILE, format: 'anders' }],
  ['version', [], { ...PROFILE, version: 2 }],
  ['slideMissing', [], { ...PROFILE, slide: null }],
  ['slideRange', [], { ...PROFILE, slide: { width: 0, height: 7.5 } }],
  ['fontsMissing', [], { ...PROFILE, fonts: [] }],
  ['colorsMissing', [], { ...PROFILE, colors: 'rot' }],
  ['colorNotHex', ['accent1'], { ...PROFILE, colors: { ...PROFILE.colors, accent1: 'rot' } }],
  ['layoutsInvalid', [], { ...PROFILE, layouts: 'viele' }],
  ['layoutMissing', [2], { ...PROFILE, layouts: [LAYOUT, 'zwei'] }],
  ['areaMissing', [3], { ...PROFILE, layouts: [LAYOUT, LAYOUT, { ...LAYOUT, area: null }] }],
  ['areaXRange', [1], withArea({ x: -1 })],
  ['areaYRange', [1], withArea({ y: -1 })],
  ['areaWidthRange', [1], withArea({ width: 0 })],
  ['areaHeightRange', [1], withArea({ height: 0 })],
  ['areaBeyondSlide', [1], withArea({ x: 5, y: 1, width: 12, height: 3 })],
  ['headerRange', [1], { ...PROFILE, layouts: [{ ...LAYOUT, headerRight: 99 }] }],
  ['selectedRange', [], { ...PROFILE, layoutIndex: 5 }],
  ['selectedMismatch', [], { ...PROFILE, layoutIndex: -1 }],
  ['sourceMissing', [], { ...PROFILE, source: null }],
  ['mastersRange', [], { ...PROFILE, source: { masters: -1, layouts: 8 } }],
  ['layoutCountRange', [], { ...PROFILE, source: { masters: 1, layouts: -1 } }],
]

describe('Fehlermeldungen des Vorlagen-Lesers: echte Fehler', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  async function expectFailure({ code, params, run }: Trigger, ErrorClass: typeof ZipReadError | typeof DesignProfileError, cases: readonly Case<string>[]) {
    const error = await failureOf(run)
    expect(error).toBeInstanceOf(ErrorClass)
    const failure = error as ZipReadError | DesignProfileError
    expect(failure.code).toBe(code)
    expect(failure.params).toEqual(params)
    expect(failure.message).toBe(germanOf(cases, code, params))
    expect(designErrorMessage(failure, 'de')).toBe(failure.message)
    const expected = cases === ZIP_CASES ? makeZip(code as ZipErrorCode, ...params) : makeDesign(code as DesignErrorCode, ...params)
    for (const locale of ['en', 'fr'] as const) expect(designErrorMessage(failure, locale)).toBe(designErrorMessage(expected, locale))
    expect(new Set(LOCALES.map((locale) => designErrorMessage(failure, locale))).size).toBe(LOCALES.length)
  }

  it('prüft jeden Fall des Zip-Lesers und der Vorlage (alle Kennungen außer „zu komplex“, das pptxTheme.test.ts prüft)', () => {
    const covered = new Set([...ZIP_TRIGGERS, ...TEMPLATE_TRIGGERS].map(({ code, params }) => `${code} ${params.join('|')}`))
    const expected = [...ZIP_CASES, ...DESIGN_CASES].filter(([code]) => !PROFILE_TRIGGERS.some(([profileCode]) => profileCode === code) && code !== 'tooComplex')
    expect([...covered].sort()).toEqual(expected.map(([code, params]) => `${code} ${params.join('|')}`).sort())
    expect(PROFILE_TRIGGERS.map(([code]) => code).sort()).toEqual(Object.keys(TEXTS.de.design.errors.profile).sort())
  })

  it('liest die unveränderte Vorlage und das unveränderte Profil ohne Fehler', async () => {
    await expect(readTemplateProfile(templateBlob())).resolves.toMatchObject({ format: DESIGN_FORMAT, slide: { width: 13.33, height: 7.5 } })
    expect(parseDesignProfile(PROFILE)).toEqual(PROFILE)
  })

  it.each(ZIP_TRIGGERS)('Zip-Leser: $name', (trigger) => expectFailure(trigger, ZipReadError, ZIP_CASES))

  it.each(TEMPLATE_TRIGGERS)('Vorlage: $name', (trigger) => expectFailure(trigger, DesignProfileError, DESIGN_CASES))

  it.each(PROFILE_TRIGGERS)('Profil: %s', (code, params, input) =>
    expectFailure({ name: code, code, params, run: async () => parseDesignProfile(input) }, DesignProfileError, DESIGN_CASES),
  )
})
