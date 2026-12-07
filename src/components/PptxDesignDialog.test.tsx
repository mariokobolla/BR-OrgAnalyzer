// @vitest-environment jsdom
import { strToU8, zipSync, type Zippable } from 'fflate'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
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
})
