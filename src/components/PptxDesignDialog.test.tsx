// @vitest-environment jsdom
import { strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { useI18n } from '../i18n/index.ts'
import { LOCALES, type Locale } from '../i18n/locale.ts'
import { MESSAGES, type Messages } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { downloadBlob } from '../utils/download.ts'
import { DESIGN_FILE_NAME, DESIGN_FORMAT, DESIGN_VERSION, parseDesignProfile, serializeDesignProfile, type PptxDesignProfile } from '../utils/pptxTheme.ts'
import { PptxDesignDialog } from './PptxDesignDialog.tsx'

vi.mock('../utils/download.ts', () => ({ downloadBlob: vi.fn() }))

// ---------------------------------------------------------------------------------------------------------------------
// Eine synthetische Mini-Vorlage mit erfundenen Maßen, Farben und Schriften. Nichts davon stammt aus einer echten Vorlage.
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
const rels = (items: [string, string, string][]) =>
  xml(`<Relationships xmlns="${REL_NS}">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL_TYPE}/${type}" Target="${target}"/>`).join('')}</Relationships>`)

const SECRET_TEXT = 'GEHEIMER FOLIENTEXT'
const SECRET_PROPS = 'GEHEIME DOKUMENTEIGENSCHAFT'
const TEMPLATE_FILE_NAME = 'Geheime-Firmenvorlage.potx'

const tree = (shapes: string, name = '') =>
  `<p:cSld${name ? ` name="${name}"` : ''}><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes}</p:spTree></p:cSld>`

/** Der Titel-Platzhalter; ohne Maße erbt er seine Lage vom Master. */
const title = (box = '') =>
  `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Titel"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr>${box}</p:spPr>` +
  `<p:txBody><a:bodyPr/><a:p><a:r><a:t>${SECRET_TEXT}</a:t></a:r></a:p></p:txBody></p:sp>`

const TITLE_BOX = `<a:xfrm><a:off x="${emu(0.6)}" y="${emu(0.4)}"/><a:ext cx="${emu(12.1)}" cy="${emu(0.8)}"/></a:xfrm>`
const STRIPE = `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Streifen"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="${emu(1.3)}"/><a:ext cx="${emu(2)}" cy="${emu(5.2)}"/></a:xfrm></p:spPr></p:sp>`

const THEME = xml(
  `<a:theme ${NS} name="Erfundenes Design"><a:themeElements><a:clrScheme name="Erfunden">` +
    '<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>' +
    '<a:dk2><a:srgbClr val="1a2b3c"/></a:dk2><a:lt2><a:srgbClr val="F0F0E8"/></a:lt2>' +
    '<a:accent1><a:srgbClr val="7FB3D5"/></a:accent1><a:accent2><a:srgbClr val="2F6F9F"/></a:accent2><a:accent3><a:srgbClr val="D9822B"/></a:accent3>' +
    '<a:accent4><a:srgbClr val="6B8E23"/></a:accent4><a:accent5><a:srgbClr val="8E44AD"/></a:accent5><a:accent6><a:srgbClr val="C0392B"/></a:accent6>' +
    '<a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme>' +
    '<a:fontScheme name="Erfunden"><a:majorFont><a:latin typeface="Sample Sans Light"/></a:majorFont>' +
    '<a:minorFont><a:latin typeface="Sample Sans"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>',
)

const layoutXml = (name: string, shapes: string) => xml(`<p:sldLayout ${NS}>${tree(shapes, name)}</p:sldLayout>`)

/** Eine Vorlage mit zwei Layouts: „Frei“ (volle Breite) und „Mit Streifen“ (links ein Streifen, daher schmaler). */
function template({ width = 13.333, height = 7.5 }: { width?: number; height?: number } = {}): File {
  const parts: Zippable = {
    '_rels/.rels': strToU8(rels([['rId1', 'officeDocument', 'ppt/presentation.xml']])),
    'ppt/presentation.xml': strToU8(
      xml(
        `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
          `<p:sldSz cx="${emu(width)}" cy="${emu(height)}"/></p:presentation>`,
      ),
    ),
    'ppt/_rels/presentation.xml.rels': strToU8(rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml']])),
    'ppt/slideMasters/slideMaster1.xml': strToU8(
      xml(
        `<p:sldMaster ${NS}>${tree(title(TITLE_BOX))}<p:sldLayoutIdLst>` +
          '<p:sldLayoutId id="2147483649" r:id="rId1"/><p:sldLayoutId id="2147483650" r:id="rId2"/></p:sldLayoutIdLst></p:sldMaster>',
      ),
    ),
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': strToU8(
      rels([
        ['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'],
        ['rId2', 'slideLayout', '../slideLayouts/slideLayout2.xml'],
        ['rId99', 'theme', '../theme/theme1.xml'],
      ]),
    ),
    'ppt/slideLayouts/slideLayout1.xml': strToU8(layoutXml('Frei', title())),
    'ppt/slideLayouts/slideLayout2.xml': strToU8(layoutXml('Mit Streifen', title() + STRIPE)),
    'ppt/theme/theme1.xml': strToU8(THEME),
    'ppt/slides/slide1.xml': strToU8(xml(`<p:sld ${NS}><a:t>${SECRET_TEXT}</a:t></p:sld>`)),
    'docProps/core.xml': strToU8(xml(`<cp:coreProperties>${SECRET_PROPS}</cp:coreProperties>`)),
  }
  return new File([zipSync(parts) as BlobPart], TEMPLATE_FILE_NAME)
}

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

/** Die Vorlage mit Änderungen an ihren Teilen: ein Text ersetzt den Teil, `null` entfernt ihn (für fehlerhafte Vorlagen). */
async function templateWith(changes: Record<string, string | null>): Promise<File> {
  const parts = unzipSync(new Uint8Array(await template().arrayBuffer()))
  for (const [name, content] of Object.entries(changes)) {
    if (content === null) delete parts[name]
    else parts[name] = strToU8(content)
  }
  return new File([zipSync(parts) as BlobPart], TEMPLATE_FILE_NAME)
}

type DesignTexts = Messages['transfer']['design']

/**
 * Fehlerhafte Dateien samt der Meldung, die der Dialog dazu zeigt: auf Deutsch der bisherige Wortlaut Zeichen für Zeichen, sonst
 * der Text aus dem Wörterbuch (Fehlermeldungen des Vorlagen-Lesers, `design.errors`).
 */
const DEFECTIVE_FILES: readonly (readonly [label: string, make: () => File | Promise<File>, german: string, localised: (t: DesignTexts) => string])[] = [
  [
    'eine Datei, die kein ZIP-Archiv ist',
    () => new File([strToU8('Das ist nur Text und kein ZIP-Archiv, auch wenn die Endung etwas anderes behauptet.')], 'kaputt.potx'),
    'Die Datei ist kein ZIP-Archiv und damit keine PowerPoint-Datei (.potx, .pptx).',
    (t) => t.errors.zip.notZip,
  ],
  [
    'eine Vorlage ohne Theme',
    () => templateWith({ 'ppt/theme/theme1.xml': null }),
    'Die Datei ist keine brauchbare PowerPoint-Vorlage: das Theme fehlt.',
    (t) => t.errors.template.partMissing(t.errors.template.missingParts.theme),
  ],
  [
    'eine Vorlage mit beschädigtem Folienmaster',
    () => templateWith({ 'ppt/slideMasters/slideMaster1.xml': '<p:sldMaster><kaputt>' }),
    'Die Vorlage ist beschädigt: der Folienmaster lässt sich nicht lesen.',
    (t) => t.errors.template.damaged(t.errors.template.parts.master),
  ],
  [
    'ein fremdes JSON',
    () => new File([JSON.stringify({ format: 'etwas-anderes' })], 'profil.json'),
    'Das Design-Profil ist ungültig: es ist kein Design-Profil von BR-OrgBoard.',
    (t) => t.errors.profile.notProfile,
  ],
  [
    'ein Profil mit unzulässiger Fläche von Layout 1',
    () => new File([JSON.stringify({ ...PROFILE, layouts: [{ ...PROFILE.layouts[0], area: { ...PROFILE.layouts[0].area, x: -1 } }] })], 'profil.json'),
    'Das Design-Profil ist ungültig: die Fläche von Layout 1 (x) liegt außerhalb des zulässigen Bereichs.',
    (t) => t.errors.profile.areaXRange(1),
  ],
]

/** Wechselt die Sprache der Oberfläche; der Dialog hat selbst keinen Schalter. */
function LocaleSwitch() {
  const { setLocale } = useI18n()
  return (
    <>
      {LOCALES.map((locale) => (
        <button key={locale} type="button" data-locale={locale} onClick={() => setLocale(locale)}>
          {locale}
        </button>
      ))}
    </>
  )
}

// ---------------------------------------------------------------------------------------------------------------------

describe('PptxDesignDialog: PowerPoint-Design aus Vorlage', () => {
  let container: HTMLDivElement
  let root: Root
  const onApply = vi.fn()
  const onReset = vi.fn()
  const onClose = vi.fn()

  beforeAll(() => {
    // jsdom kennt `<dialog>`, aber weder `showModal()` noch `close()`.
    const dialog = HTMLDialogElement.prototype
    dialog.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '')
    }
    dialog.close = function close(this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    }
  })

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    for (const mock of [onApply, onReset, onClose, vi.mocked(downloadBlob)]) mock.mockClear()
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  const show = (overrides: { profile?: PptxDesignProfile | null; remembered?: boolean } = {}) =>
    act(() =>
      root.render(
        <PptxDesignDialog
          profile={overrides.profile ?? null}
          remembered={overrides.remembered ?? false}
          onApply={onApply}
          onReset={onReset}
          onClose={onClose}
        />,
      ),
    )
  const button = (label: string) => [...container.querySelectorAll<HTMLButtonElement>('button')].find((candidate) => candidate.textContent?.includes(label))!
  const summary = () => container.querySelector('section[aria-label="Erkanntes Design"], section[aria-label="Aktives Design"]')
  const alertText = () => container.querySelector('[role="alert"]')?.textContent
  const text = () => container.textContent ?? ''

  /** Wartet, bis die Oberfläche den Zustand zeigt (das Lesen einer Datei läuft über mehrere Zeitschritte). */
  async function until(condition: () => boolean) {
    for (let attempt = 0; attempt < 300 && !condition(); attempt++) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10))
      })
    }
    if (!condition()) throw new Error(`Zeitüberschreitung; die Oberfläche zeigt: ${text()}`)
  }

  async function choose(file: File) {
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    Object.defineProperty(input, 'files', { configurable: true, value: [file] })
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await until(() => container.querySelector('[role="status"]') === null)
  }

  it('öffnet als Dialog und bietet ohne Design nur den Standardentwurf an', () => {
    show()

    expect(container.querySelector('dialog')?.hasAttribute('open')).toBe(true)
    expect(text()).toContain('Zurzeit gilt der Standardentwurf')
    expect(summary()).toBeNull()
    for (const label of ['Design übernehmen', 'Profil sichern (.json)', 'Standardentwurf (Profil zurücksetzen)']) {
      expect(button(label).disabled, label).toBe(true)
    }
  })

  it('liest eine Vorlage und zeigt nur eine neutrale Zusammenfassung, nie den Dateinamen oder Inhalte', async () => {
    show()

    await choose(template())

    expect(container.querySelector('section[aria-label="Erkanntes Design"]')).not.toBeNull()
    expect(text()).toContain('13,33 × 7,5 Zoll')
    expect(text()).toContain('Sample Sans')
    expect(text()).toContain('Überschrift: Sample Sans Light')
    // Für eine Schrift ohne hinterlegte Textbreiten nimmt der Export Calibri und warnt davor.
    expect(text()).toContain('Im Export: Calibri')
    expect(text()).toContain('keine Textbreiten hinterlegt')
    const swatches = [...container.querySelectorAll('[aria-label="Farbpalette des Designs"] li')].map((item) => item.textContent)
    expect(swatches).toHaveLength(9)
    expect(swatches.join(' ')).toContain('2F6F9F')
    expect(container.querySelector('[aria-label="Hauptfarbe"] li')).not.toBeNull()
    const options = [...container.querySelectorAll('option')].map((option) => option.textContent)
    expect(options).toHaveLength(2)
    expect(options[0]).toMatch(/^Frei – /)
    expect(options[1]).toMatch(/^Mit Streifen – /)
    for (const secret of [TEMPLATE_FILE_NAME, 'Geheime-Firmenvorlage', SECRET_TEXT, SECRET_PROPS]) {
      expect(container.innerHTML).not.toContain(secret)
    }
    expect(button('Design übernehmen').disabled).toBe(false)
    expect(onApply).not.toHaveBeenCalled()
  })

  it('weist auf ein anderes Folienformat der Vorlage hin', async () => {
    show()

    await choose(template({ width: 10, height: 7.5 }))

    expect(text()).toContain('10 × 7,5 Zoll')
    expect(text()).toContain('proportional umgerechnet')
  })

  it('übernimmt das gewählte Layout; „Im Browser merken“ geht mit', async () => {
    show()
    await choose(template())

    const select = container.querySelector('select')!
    act(() => {
      select.value = '1'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    act(() => container.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click())
    act(() => button('Design übernehmen').click())

    expect(onApply).toHaveBeenCalledOnce()
    const [applied, remember] = onApply.mock.calls[0] as [PptxDesignProfile, boolean]
    expect(remember).toBe(true)
    expect(applied.layoutIndex).toBe(1)
    expect(applied.layouts.map((layout) => layout.name)).toEqual(['Frei', 'Mit Streifen'])
    expect(applied.fonts).toEqual({ heading: 'Sample Sans Light', body: 'Sample Sans' })
  })

  it('übernimmt ohne Haken nichts im Browser und startet mit dem gemerkten Zustand', () => {
    show({ profile: PROFILE, remembered: true })
    const checkbox = container.querySelector<HTMLInputElement>('input[type="checkbox"]')!
    expect(checkbox.checked).toBe(true)

    act(() => checkbox.click())
    act(() => button('Design übernehmen').click())

    expect(onApply).toHaveBeenCalledExactlyOnceWith(PROFILE, false)
  })

  it('zeigt bei einer unbrauchbaren Datei eine verständliche Meldung und behält das bisherige Design', async () => {
    show({ profile: PROFILE })

    await choose(new File([strToU8('Das ist nur Text und kein ZIP-Archiv, auch wenn die Endung etwas anderes behauptet.')], 'kaputt.potx'))

    expect(alertText()).toContain('kein ZIP-Archiv')
    expect(summary()?.getAttribute('aria-label')).toBe('Aktives Design')
    act(() => button('Design übernehmen').click())
    expect(onApply).toHaveBeenCalledExactlyOnceWith(PROFILE, false)
  })

  it('lädt ein zuvor gesichertes Profil (.json) unverändert', async () => {
    show()

    await choose(new File([serializeDesignProfile(PROFILE)], DESIGN_FILE_NAME))

    expect(container.querySelector('section[aria-label="Erkanntes Design"]')).not.toBeNull()
    expect(text()).toContain('Sample Serif')
    act(() => button('Design übernehmen').click())
    expect(onApply).toHaveBeenCalledExactlyOnceWith(PROFILE, false)
  })

  it.each([
    ['kein JSON', '{das ist kein json', 'kein lesbares JSON'],
    ['ein fremdes JSON', JSON.stringify({ format: 'etwas-anderes' }), 'kein Design-Profil von BR-OrgBoard'],
    ['eine zu große Datei', ' '.repeat(1_000_001), 'zu groß'],
  ])('weist ein Profil ab: %s', async (_label, content, expected) => {
    show()

    await choose(new File([content], 'profil.json'))

    expect(alertText()).toContain(expected)
    expect(summary()).toBeNull()
    expect(button('Design übernehmen').disabled).toBe(true)
  })

  it('sichert das bereinigte Profil als BR-Design_lokal.json, ohne Inhalte der Vorlage', async () => {
    show()
    await choose(template())

    act(() => button('Profil sichern (.json)').click())

    expect(downloadBlob).toHaveBeenCalledOnce()
    const [fileName, blob] = vi.mocked(downloadBlob).mock.calls[0]
    expect(fileName).toBe(DESIGN_FILE_NAME)
    const saved = await blob.text()
    const profile = parseDesignProfile(JSON.parse(saved))
    expect(profile.fonts.body).toBe('Sample Sans')
    expect(profile.layouts.map((layout) => layout.name)).toEqual(['Frei', 'Mit Streifen'])
    expect(saved).toBe(serializeDesignProfile(profile))
    for (const secret of [TEMPLATE_FILE_NAME, SECRET_TEXT, SECRET_PROPS]) expect(saved).not.toContain(secret)
  })

  it('setzt auf den Standardentwurf zurück und schließt auf „Abbrechen“, ohne etwas zu übernehmen', () => {
    show({ profile: PROFILE, remembered: true })

    act(() => button('Standardentwurf (Profil zurücksetzen)').click())
    expect(onReset).toHaveBeenCalledOnce()

    act(() => button('Abbrechen').click())
    expect(onClose).toHaveBeenCalledOnce()
    expect(container.querySelector('dialog')?.hasAttribute('open')).toBe(false)
    expect(onApply).not.toHaveBeenCalled()
  })

  // -------------------------------------------------------------------------------------------------------------------
  // Deutsch (weitere Texte) sowie Englisch und Französisch. Auch die Fehlermeldungen des Vorlagen-Lesers (utils/pptxTheme.ts,
  // zipRead.ts) erscheinen in der Sprache der Oberfläche; ihre Fälle prüft pptxTheme.i18n.test.ts, hier steht die Anzeige.
  // -------------------------------------------------------------------------------------------------------------------

  const showIn = (locale: Locale, overrides: { profile?: PptxDesignProfile | null; remembered?: boolean } = {}) =>
    act(() =>
      root.render(
        <I18nProvider locale={locale} storage={null}>
          <PptxDesignDialog
            profile={overrides.profile ?? null}
            remembered={overrides.remembered ?? false}
            onApply={onApply}
            onReset={onReset}
            onClose={onClose}
          />
        </I18nProvider>,
      ),
    )
  const sectionTitle = () => container.querySelector('section')?.getAttribute('aria-label')
  const detailLine = () => container.querySelector('section dd:last-of-type span.mt-1')?.textContent
  const hints = () => [...container.querySelectorAll('section dd > span')].map((span) => span.textContent)

  it('Deutsch: nennt die weiteren Texte des Dialogs unverändert', () => {
    showIn('de', { profile: PROFILE, remembered: true })

    expect(container.querySelector('h2')?.textContent).toBe('PowerPoint-Design aus Vorlage')
    expect(text()).toContain(
      'Liest eine lokale PowerPoint-Vorlage und übernimmt Schrift, Farben und den sicheren Bereich für das Organigramm in die PowerPoint-Exporte. Logo, Master und Texte der Vorlage kommen nicht in die Datei; die Signalfarben der Prüfpunkte (§ 99, § 93, OBS) bleiben in jedem Design gleich.',
    )
    expect(text()).toContain(
      'Die Vorlage wird nur auf diesem Rechner im Browser gelesen, nicht hochgeladen und nicht gespeichert. Gelesen werden ausschließlich Foliengröße, Schriften, Farben und die Lage der Platzhalter – keine Bilder, keine Texte, keine Dokumenteigenschaften und keine Vertraulichkeitskennzeichnungen.',
    )
    expect(button('Vorlage oder Profil wählen …')).toBeDefined()
    expect(container.querySelector('input[type="file"]')?.getAttribute('aria-label')).toBe('PowerPoint-Vorlage (.potx, .pptx) oder Design-Profil (.json) wählen')
    expect(text()).toContain(
      'Vorlage: .potx, .potm, .pptx, .pptm · Profil: .json (zuvor mit „Profil sichern“ gespeichert; lädt sofort, die Vorlage muss dafür nicht erreichbar sein)',
    )
    expect(sectionTitle()).toBe('Aktives Design')
    expect(container.querySelector('h3')?.textContent).toBe('Aktives Design(neutrale Zusammenfassung)')
    expect([...container.querySelectorAll('dt')].map((term) => term.textContent)).toEqual(['Foliengröße', 'Schrift', 'Farben', 'Sicherer Bereich'])
    expect([...container.querySelectorAll('[aria-label="Farbpalette des Designs"] li')].map((item) => item.textContent?.replace(/ [0-9A-Fa-f]{6}$/, ''))).toEqual([
      'Dunkel 1',
      'Dunkel 2',
      'Hell 2',
      'Akzent 1',
      'Akzent 2',
      'Akzent 3',
      'Akzent 4',
      'Akzent 5',
      'Akzent 6',
    ])
    expect(container.querySelector('[aria-label="Hauptfarbe"] li')?.textContent).toMatch(/^Hauptfarbe für Titel und Tabellenkopf: [0-9A-Fa-f]{6}$/)
    expect(text()).toContain('Layout der Vorlage (nur Layouts ohne Dekoration im Inhaltsbereich)')
    expect(container.querySelector('option')?.textContent).toBe('Frei – 12,1 × 4,7 Zoll')
    expect(detailLine()).toBe(
      'Fläche: links 0,6, oben 1,5, 12,1 × 4,7 Zoll · Kacheln 0,7 Zoll hoch, 5 Ebenen je Folie · Fläche und Kopfzeile sind frei von Dekoration und rechtem Randstreifen der Vorlage; Legende und Fußzeile stehen darunter am unteren Folienrand (diese Zone prüft die App nicht gesondert).',
    )
    expect(text()).toContain('Im Browser merken')
    expect(text()).toContain(
      'Speichert nur dieses bereinigte Profil (Schrift, Farben, Maße, Layout-Namen) in diesem Browser, nie die Vorlage. Ohne Haken gilt das Design bis zum Neuladen der Seite.',
    )
    expect(button('Profil sichern (.json)').title).toBe(`Speichert das bereinigte Profil als ${DESIGN_FILE_NAME}`)
    expect(countGermanFragments(container)).toBeGreaterThan(5)
  })

  it('Deutsch: warnt bei fehlendem Layout, fremdem Format, mehreren Mastern und einer Schrift mit Textbreiten (Lato)', () => {
    showIn('de', { profile: { ...PROFILE, layouts: [], layoutIndex: -1, slide: { width: 10, height: 7.5 }, source: { masters: 3, layouts: 8 }, fonts: { heading: 'Lato', body: 'Lato' } } })

    expect(text()).toContain(
      'Die Vorlage bietet kein Layout mit genug freier Fläche (mindestens 8 × 3,2 Zoll ohne Dekoration). Schrift und Farben werden übernommen; die Seitenaufteilung bleibt wie bisher.',
    )
    expect(text()).toContain('Das Format weicht vom Export (13,33 × 7,5 Zoll) ab: Die Maße werden proportional umgerechnet.')
    expect(text()).toContain('Die Vorlage enthält 3 Folienmaster; gelesen wurde der erste.')
    expect(text()).toContain('Im Export: Lato (Textbreite 10 % über Calibri berücksichtigt)')
  })

  it('Deutsch: zeigt, dass der Vorlagen-Leser arbeitet', async () => {
    showIn('de')
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    Object.defineProperty(input, 'files', { configurable: true, value: [template()] })
    act(() => {
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      'Vorlage wird gelesen … Liegt die Datei im Netzlaufwerk, kann das erste Öffnen durch das Betriebssystem über eine Minute dauern; das Lesen selbst braucht nur wenige Sekunden.',
    )
    await until(() => container.querySelector('[role="status"]') === null)
  })

  it.each(DEFECTIVE_FILES)('Deutsch: meldet %s mit dem bisherigen Wortlaut und behält das bisherige Design', async (_label, make, german) => {
    showIn('de', { profile: PROFILE })

    await choose(await make())

    expect(alertText()).toBe(german)
    expect(sectionTitle()).toBe('Aktives Design')
    expect(button('Design übernehmen').disabled).toBe(false)
    expect(countGermanFragments(container)).toBeGreaterThan(5)
  })

  it('baut die Meldung des Vorlagen-Lesers bei jedem Zeichnen in der aktuellen Sprache: Ein Sprachwechsel übersetzt sie', async () => {
    act(() =>
      root.render(
        <I18nProvider locale="en" storage={null}>
          <LocaleSwitch />
          <PptxDesignDialog profile={PROFILE} remembered={false} onApply={onApply} onReset={onReset} onClose={onClose} />
        </I18nProvider>,
      ),
    )
    const expected = (locale: Locale) => {
      const { template } = MESSAGES[locale].transfer.design.errors
      return template.partMissing(template.missingParts.theme)
    }

    await choose(await templateWith({ 'ppt/theme/theme1.xml': null }))
    expect(alertText()).toBe(expected('en'))

    for (const locale of ['fr', 'de', 'en'] as const) {
      act(() => container.querySelector<HTMLButtonElement>(`button[data-locale="${locale}"]`)!.click())
      expect(alertText(), locale).toBe(expected(locale))
    }
    expect(new Set(LOCALES.map(expected)).size).toBe(LOCALES.length)
  })

  describe.each([['en'], ['fr']] as const)('%s', (locale) => {
    const t = MESSAGES[locale].transfer.design
    const unit = locale === 'en' ? 'inches' : 'pouces'
    const decimal = (value: string) => (locale === 'en' ? value : value.replace('.', ','))

    it('schreibt den Dialog ohne Design in der Sprache der Oberfläche', () => {
      showIn(locale)

      expect(container.querySelector('dialog')?.hasAttribute('open')).toBe(true)
      expect(container.querySelector('h2')?.textContent).toBe(t.title)
      expectNoGerman(container, locale)
      expect(text()).toContain(t.intro)
      expect(text()).toContain(t.privacy)
      expect(text()).toContain(t.chooseHint)
      expect(text()).toContain(t.standardDesign)
      expect(text()).toContain(t.remember.hint)
      expect(container.querySelector('input[type="file"]')?.getAttribute('aria-label')).toBe(t.chooseLabel)
      expect(button(t.choose)).toBeDefined()
      // Ohne Design gibt es keine Zusammenfassung (die Beschriftung des Abschnitts ist sprachabhängig).
      expect(container.querySelector('section')).toBeNull()
      for (const label of [t.apply, t.saveProfile, t.reset]) expect(button(label).disabled, label).toBe(true)
      expect(button(MESSAGES[locale].common.cancel).disabled).toBe(false)
    })

    it('liest eine Vorlage und zeigt die neutrale Zusammenfassung in der Sprache, Maße im Zoll der Sprache', async () => {
      showIn(locale)

      await choose(template())

      expect(sectionTitle()).toBe(t.summary.detected)
      expect(container.querySelector('h3')?.textContent).toBe(`${t.summary.detected}${t.summary.neutral}`)
      expect([...container.querySelectorAll('dt')].map((term) => term.textContent)).toEqual([t.summary.slideSize, t.summary.font, t.summary.colors, t.summary.safeArea])
      expect(text()).toContain(`${decimal('13.33')} × ${decimal('7.5')} ${unit}`)
      expect(text()).toContain(t.headingFont('Sample Sans Light'))
      expect(text()).toContain(`${t.exportFont} Calibri`)
      expect(text()).toContain(t.fontSubstituted)
      const swatches = [...container.querySelectorAll('[aria-label]')].find((list) => list.getAttribute('aria-label') === t.paletteLabel)!.querySelectorAll('li')
      expect([...swatches].map((item) => item.textContent?.replace(/ [0-9A-Fa-f]{6}$/, ''))).toEqual(Object.values(t.colorNames))
      expect(swatches).toHaveLength(9)
      expect(container.querySelector(`[aria-label="${t.primaryLabel}"] li`)?.textContent).toContain(t.primary)
      expect(text()).toContain(t.layoutLabel)
      // Die Namen der Layouts stammen aus der Vorlage und bleiben unübersetzt.
      const options = [...container.querySelectorAll('option')].map((option) => option.textContent)
      expect(options[0]).toMatch(new RegExp(`^Frei – .+ ${unit}$`))
      expect(options[1]).toMatch(new RegExp(`^Mit Streifen – .+ ${unit}$`))
      expectNoGerman(container, locale, ['Frei', 'Mit Streifen'])
      expect(button(t.apply).disabled).toBe(false)
      // Weder der Dateiname noch Inhalte der Vorlage gelangen auf die Oberfläche.
      for (const secret of [TEMPLATE_FILE_NAME, SECRET_TEXT, SECRET_PROPS]) expect(container.innerHTML).not.toContain(secret)
    })

    it('weist auf ein anderes Folienformat hin', async () => {
      showIn(locale)

      await choose(template({ width: 10, height: 7.5 }))

      expect(text()).toContain(`10 × ${decimal('7.5')} ${unit}`)
      expect(text()).toContain(t.slideSizeDiffers(decimal('13.33'), decimal('7.5')))
      expectNoGerman(container, locale, ['Frei', 'Mit Streifen'])
    })

    it('beschreibt die Fläche des gewählten Layouts mit Maßen, Kachelhöhe und Ebenen', () => {
      showIn(locale, { profile: PROFILE })

      expect(sectionTitle()).toBe(t.summary.active)
      expect(container.querySelector('option')?.textContent).toBe(t.layoutOption('Frei', decimal('12.1'), decimal('4.7')))
      expect(detailLine()).toBe(t.layoutDetail(decimal('0.6'), decimal('1.5'), decimal('12.1'), decimal('4.7'), decimal('0.7'), 5))
      expect(detailLine()).toContain(
        locale === 'en'
          ? 'Area: left 0.6, top 1.5, 12.1 × 4.7 inches · tiles 0.7 inches high, 5 levels per slide ·'
          : 'Zone\u00A0: à gauche 0,6, en haut 1,5, 12,1 × 4,7 pouces · tuiles de 0,7 pouce de haut, 5 niveaux par diapositive ·',
      )
      expectNoGerman(container, locale, ['Frei'])
    })

    it('warnt bei fehlendem Layout, fremdem Format, mehreren Mastern und einer Schrift mit Textbreiten (Lato)', () => {
      showIn(locale, {
        profile: { ...PROFILE, layouts: [], layoutIndex: -1, slide: { width: 10, height: 7.5 }, source: { masters: 3, layouts: 8 }, fonts: { heading: 'Lato', body: 'Lato' } },
      })

      expect(text()).toContain(t.noLayout('8', decimal('3.2')))
      expect(text()).toContain(t.slideSizeDiffers(decimal('13.33'), decimal('7.5')))
      expect(text()).toContain(t.masters(3))
      expect(hints().join('|')).toContain(`${t.exportFont} Lato ${t.widthAllowance}`)
      expect(text()).toContain(locale === 'en' ? '(text width 10% above Calibri taken into account)' : '(largeur de texte de 10\u00A0% supérieure à Calibri prise en compte)')
      expect(container.querySelector('select')).toBeNull()
      expectNoGerman(container, locale)
    })

    it('meldet unbrauchbare Profil-Dateien in der Sprache der Oberfläche', async () => {
      showIn(locale, { profile: PROFILE })

      await choose(new File(['{this is not json'], 'profile.json'))
      expect(alertText()).toBe(t.notJson)
      expect(sectionTitle()).toBe(t.summary.active)
      expectNoGerman(container, locale, ['Frei'])

      await choose(new File([' '.repeat(1_000_001)], 'profile.json'))
      expect(alertText()).toBe(t.tooLarge)
      // Ein Profil, das geladen werden konnte, löscht die Meldung wieder.
      await choose(new File([serializeDesignProfile(PROFILE)], DESIGN_FILE_NAME))
      expect(alertText()).toBeUndefined()
      expect(sectionTitle()).toBe(t.summary.detected)
    })

    it.each(DEFECTIVE_FILES)('meldet %s in der Sprache der Oberfläche und behält das bisherige Design', async (_label, make, german, localised) => {
      showIn(locale, { profile: PROFILE })

      await choose(await make())

      expect(alertText()).toBe(localised(t))
      expect(alertText()).not.toBe(german)
      expectNoGerman(container, locale, ['Frei'])
      expect(sectionTitle()).toBe(t.summary.active)
      expect(button(t.apply).disabled).toBe(false)
    })

    it('nennt die Meldungen des Vorlagen-Lesers im Wortlaut der Sprache und nimmt sie nach einer lesbaren Vorlage zurück', async () => {
      showIn(locale)

      await choose(new File([strToU8('Das ist nur Text und kein ZIP-Archiv, auch wenn die Endung etwas anderes behauptet.')], 'kaputt.potx'))
      expect(alertText()).toBe(
        locale === 'en'
          ? 'The file is not a ZIP archive and therefore not a PowerPoint file (.potx, .pptx).'
          : 'Le fichier n’est pas une archive ZIP et n’est donc pas un fichier PowerPoint (.potx, .pptx).',
      )

      await choose(await templateWith({ 'ppt/theme/theme1.xml': null }))
      expect(alertText()).toBe(
        locale === 'en'
          ? 'The file is not a usable PowerPoint template: the theme is missing.'
          : 'Le fichier n’est pas un modèle PowerPoint utilisable\u00A0: il manque le thème.',
      )
      expectNoGerman(container, locale)

      await choose(template())
      expect(alertText()).toBeUndefined()
      expect(sectionTitle()).toBe(t.summary.detected)
    })

    it('übernimmt das gewählte Layout und „Im Browser merken“, sichert das Profil und setzt zurück', async () => {
      showIn(locale)
      await choose(template())

      const select = container.querySelector('select')!
      act(() => {
        select.value = '1'
        select.dispatchEvent(new Event('change', { bubbles: true }))
      })
      act(() => container.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click())
      act(() => button(t.apply).click())
      expect(onApply).toHaveBeenCalledOnce()
      const [applied, remember] = onApply.mock.calls[0] as [PptxDesignProfile, boolean]
      expect(remember).toBe(true)
      expect(applied.layoutIndex).toBe(1)

      expect(button(t.saveProfile).title).toBe(t.saveProfileTitle(DESIGN_FILE_NAME))
      act(() => button(t.saveProfile).click())
      expect(downloadBlob).toHaveBeenCalledOnce()
      expect(vi.mocked(downloadBlob).mock.calls[0][0]).toBe(DESIGN_FILE_NAME)

      act(() => button(t.reset).click())
      expect(onReset).toHaveBeenCalledOnce()
      act(() => button(MESSAGES[locale].common.cancel).click())
      expect(onClose).toHaveBeenCalledOnce()
      expect(container.querySelector('dialog')?.hasAttribute('open')).toBe(false)
    })
  })
})
