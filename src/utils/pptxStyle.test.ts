import { describe, expect, it } from 'vitest'
import type { EmployeeNode } from '../types.ts'
import { CHART_AREA, TILE_HEIGHT, layoutOrgSlides } from './orgLayout.ts'
import {
  DEFAULT_GEOMETRY,
  DEFAULT_PALETTE,
  DEFAULT_STYLE,
  contrast,
  derivePalette,
  luminance,
  mix,
  pageGeometry,
  parseHex,
  resolveStyle,
  toHex,
} from './pptxStyle.ts'
import { DESIGN_FORMAT, DESIGN_VERSION, type PptxDesignProfile, type ThemeColorRole } from './pptxTheme.ts'

/** Erfundene Palette eines Designs; nichts davon stammt aus einer echten Vorlage. */
const COLORS: Record<ThemeColorRole, string> = {
  dk1: '000000',
  lt1: 'FFFFFF',
  dk2: '1A2B3C',
  lt2: 'F0F0E8',
  accent1: '7FB3D5',
  accent2: '2F6F9F',
  accent3: 'D9822B',
  accent4: '6B8E23',
  accent5: '8E44AD',
  accent6: 'C0392B',
  hlink: '0563C1',
  folHlink: '954F72',
}

function profile(overrides: Partial<PptxDesignProfile> = {}): PptxDesignProfile {
  return {
    format: DESIGN_FORMAT,
    version: DESIGN_VERSION,
    slide: { width: 13.33, height: 7.5 },
    fonts: { heading: 'Sample Sans Light', body: 'Sample Sans' },
    colors: COLORS,
    layouts: [{ name: 'Frei', area: { x: 0.55, y: 1.45, width: 12.2, height: 4.6 }, headerRight: 12.2 }],
    layoutIndex: 0,
    source: { masters: 1, layouts: 1 },
    ...overrides,
  }
}

describe('Farbrechnung', () => {
  it('wandelt Hex-Codes in Kanäle und zurück', () => {
    expect(parseHex('1A2B3C')).toEqual([0x1a, 0x2b, 0x3c])
    expect(toHex([0x1a, 0x2b, 0x3c])).toBe('1A2B3C')
    expect(toHex([-5, 300, 127.6])).toBe('00FF80')
  })

  it('mischt Farben anteilig', () => {
    expect(mix('000000', 'FFFFFF', 0.5)).toBe('808080')
    expect(mix('102030', 'FFFFFF', 0)).toBe('102030')
    expect(mix('102030', 'FFFFFF', 1)).toBe('FFFFFF')
  })

  it('misst den Kontrast nach WCAG: Schwarz auf Weiß ist 21, gleiche Farben sind 1', () => {
    expect(luminance('FFFFFF')).toBeCloseTo(1, 6)
    expect(luminance('000000')).toBeCloseTo(0, 6)
    expect(contrast('000000', 'FFFFFF')).toBeCloseTo(21, 5)
    expect(contrast('336699', '336699')).toBeCloseTo(1, 9)
    expect(contrast('FFFFFF', '000000')).toBeCloseTo(contrast('000000', 'FFFFFF'), 9)
  })
})

describe('derivePalette', () => {
  it('wählt als Hauptfarbe den ersten Akzent, auf dem weiße Schrift gut lesbar ist', () => {
    const palette = derivePalette(COLORS)
    // accent1 (hellblau) ist auf Weiß zu schwach, accent2 genügt.
    expect(contrast(COLORS.accent1, 'FFFFFF')).toBeLessThan(4.5)
    expect(palette.primary).toBe(COLORS.accent2)
    expect(contrast(palette.primary, 'FFFFFF')).toBeGreaterThanOrEqual(4.5)
  })

  it('nimmt, wenn kein Akzent genügt, das dunkle Design-Grau', () => {
    const pastel = { ...COLORS, accent1: 'FFE0E0', accent2: 'E0FFE0', accent3: 'E0E0FF', accent4: 'FFFFE0', accent5: 'E0FFFF', accent6: 'FFE0FF' }
    const palette = derivePalette(pastel)
    expect(palette.primary).toBe(palette.text)
    expect(contrast(palette.primary, 'FFFFFF')).toBeGreaterThanOrEqual(7)
  })

  it('macht aus einem zu hellen dunklen Grau ein lesbares: Text hat gegen Weiß mindestens Kontrast 7', () => {
    const palette = derivePalette({ ...COLORS, dk2: 'AAAAAA', dk1: '888888' })
    expect(contrast(palette.text, 'FFFFFF')).toBeGreaterThanOrEqual(7)
  })

  it('hält Text, Beschriftungen und Kachelschrift gut lesbar (Kontrast 4,5 auf Weiß, auf den Kachelfüllungen)', () => {
    const palette = derivePalette(COLORS)
    for (const color of [palette.text, palette.muted, palette.tile.dark, palette.tile.medium, palette.tile.muted]) {
      expect(contrast(color, 'FFFFFF')).toBeGreaterThanOrEqual(4.5)
    }
    for (const kind of Object.values(palette.kinds)) {
      expect(contrast(kind.text, kind.fill), `${kind.text} auf ${kind.fill}`).toBeGreaterThanOrEqual(4.3)
    }
  })

  it('leitet Flächen und Linien aus Hauptfarbe und Text ab: Flächen sehr hell, Linien hell, beide heller als die Hauptfarbe', () => {
    const palette = derivePalette(COLORS)
    for (const fill of [palette.total, palette.stripe, palette.kinds.plainIst.fill, palette.kinds.notBr.fill, palette.kinds.outside.fill]) {
      expect(luminance(fill)).toBeGreaterThan(0.8)
    }
    for (const line of [palette.tableBorder, palette.rule]) {
      expect(luminance(line)).toBeGreaterThan(0.6)
      expect(luminance(line)).toBeGreaterThan(luminance(palette.primary))
    }
    expect(palette.tile.link).toBe(palette.primary)
    expect(palette.connector).toBe(palette.muted)
    expect(palette.kinds.plain.fill).toBe('FFFFFF')
    expect(palette.kinds.vacant.fill).toBe('FFFFFF')
  })

  it('ändert sich mit der Palette und nur mit ihr', () => {
    expect(derivePalette(COLORS)).toEqual(derivePalette({ ...COLORS }))
    expect(derivePalette({ ...COLORS, accent2: '8B1A1A' }).primary).toBe('8B1A1A')
  })

  it('liefert für den Standardentwurf die bisherigen festen Farben', () => {
    expect(DEFAULT_PALETTE.primary).toBe('1E3A8A')
    expect(DEFAULT_PALETTE.text).toBe('1F2937')
    expect(DEFAULT_PALETTE.kinds.plainIst).toEqual({ fill: 'EEF3FA', border: '8FA3C0', text: '334155' })
  })
})

describe('pageGeometry', () => {
  it('ist ohne Profil, ohne gewähltes Layout und bei einer zu kleinen Fläche der Standardentwurf', () => {
    expect(pageGeometry()).toBe(DEFAULT_GEOMETRY)
    expect(pageGeometry(null)).toBe(DEFAULT_GEOMETRY)
    expect(pageGeometry(profile({ layouts: [], layoutIndex: -1 }))).toBe(DEFAULT_GEOMETRY)
    const tiny = profile({ layouts: [{ name: 'Klein', area: { x: 1, y: 1.5, width: 5, height: 2 }, headerRight: 6 }] })
    expect(pageGeometry(tiny)).toBe(DEFAULT_GEOMETRY)
  })

  it('entspricht im Standardentwurf den bisherigen Maßen', () => {
    expect(DEFAULT_GEOMETRY).toMatchObject({
      left: 0.4, titleY: 0.22, subtitleY: 0.72, ruleY: 1.06, contentTop: 1.15, contentBottom: 6.95, legendY: 6.56, footerY: 7.1, tileHeight: 0.76,
    })
    expect(DEFAULT_GEOMETRY.chart).toBe(CHART_AREA)
    expect(DEFAULT_STYLE.geometry).toBe(DEFAULT_GEOMETRY)
  })

  it('legt Kopfzeile, Inhalt, Legende und Fußzeile in den sicheren Bereich', () => {
    const geo = pageGeometry(profile())
    expect(geo.left).toBe(0.55)
    expect(geo.width).toBe(12.2)
    expect(geo.chart).toEqual({ x: 0.55, y: 1.45, width: 12.2, height: 4.6 })
    // Die Kopfzeile endet 0,09 Zoll über dem Inhalt und ist 0,84 Zoll hoch, wie im Standardentwurf (1,06 - 0,22).
    expect(geo.ruleY).toBeCloseTo(1.36, 9)
    expect(geo.titleY).toBeCloseTo(0.52, 9)
    expect(geo.subtitleY).toBeCloseTo(1.02, 9)
    expect(geo.contentTop).toBe(1.45)
    expect(geo.contentBottom).toBeCloseTo(6.05, 9)
    expect(geo.legendY).toBeCloseTo(6.11, 9)
    expect(geo.footerY).toBe(7.1)
    expect(geo.headerRight).toBe(12.2)
  })

  it('wählt die Kachelhöhe so, dass fünf Ebenen mit dem üblichen Abstand hineinpassen, und höchstens die Standardhöhe', () => {
    expect(pageGeometry(profile()).tileHeight).toBe(0.68)
    const roomy = profile({ layouts: [{ name: 'Groß', area: { x: 0.4, y: 1.15, width: 12.5, height: 5.35 }, headerRight: 12.9 }] })
    expect(pageGeometry(roomy).tileHeight).toBe(TILE_HEIGHT)
    const low = profile({ layouts: [{ name: 'Niedrig', area: { x: 0.4, y: 1.5, width: 12.5, height: 3.3 }, headerRight: 12.9 }] })
    expect(pageGeometry(low).tileHeight).toBe(0.6)
  })

  it('zeigt auf der Fläche fünf Ebenen auf einer Folie', () => {
    const geo = pageGeometry(profile())
    const node = (id: string, children: EmployeeNode[] = []): EmployeeNode => ({
      id, name: `Person ${id}`, title: 'Stelle', grade: 10, location: 'FRA', department: '', isInternal: true, isBrRelevant: true, managerId: null, children,
    })
    const tree = [node('A', [node('B', [node('C', [node('D', [node('E1'), node('E2')])])])])]
    const slides = layoutOrgSlides(tree, { area: geo.chart, tileHeight: geo.tileHeight })
    expect(slides).toHaveLength(1)
    expect(slides[0].levels.to).toBe(5)
    for (const box of slides[0].boxes) expect(box.y + box.height).toBeLessThanOrEqual(geo.contentBottom + 1e-6)
  })

  it('rückt die Oberkante nach unten, wenn der sichere Bereich höher beginnt als die Standardfläche (die Kopfzeile braucht Platz)', () => {
    const high = profile({ layouts: [{ name: 'Hoch', area: { x: 0.5, y: 0.9, width: 12.3, height: 5.2 }, headerRight: 12.8 }] })
    const geo = pageGeometry(high)
    expect(geo.chart.y).toBe(1.15)
    expect(geo.chart.y + geo.chart.height).toBeCloseTo(6.1, 9)
    expect(geo.titleY).toBeCloseTo(0.22, 9)
  })

  it('lässt der Kopfzeile mindestens sechs Zoll Breite', () => {
    const narrow = profile({ layouts: [{ name: 'Logo', area: { x: 0.55, y: 1.45, width: 12.2, height: 4.6 }, headerRight: 3 }] })
    expect(pageGeometry(narrow).headerRight).toBe(6.55)
  })

  it('begrenzt die Fußzeile auf die Breite des Bereichs', () => {
    const slim = profile({ layouts: [{ name: 'Schmal', area: { x: 2, y: 1.45, width: 8.5, height: 4.6 }, headerRight: 10.5 }] })
    expect(pageGeometry(slim).footerWidth).toBeCloseTo(7.3, 9)
    expect(pageGeometry(profile()).footerWidth).toBe(9)
  })
})

describe('resolveStyle', () => {
  it('ist ohne Profil der Standardentwurf (dasselbe Objekt)', () => {
    expect(resolveStyle()).toBe(DEFAULT_STYLE)
    expect(resolveStyle(null)).toBe(DEFAULT_STYLE)
    expect(DEFAULT_STYLE).toMatchObject({ font: 'Calibri', widthFactor: 1, fontSubstituted: false })
  })

  it('ersetzt eine Schrift ohne hinterlegte Maße durch Calibri und meldet das', () => {
    expect(resolveStyle(profile())).toMatchObject({ font: 'Calibri', widthFactor: 1, fontSubstituted: true })
  })

  it('nimmt Lato mit seinem Breitenfaktor, auch wenn das Design „Lato Heavy“ oder „Lato Light“ verlangt', () => {
    expect(resolveStyle(profile({ fonts: { heading: 'Lato Light', body: 'Lato Heavy' } }))).toMatchObject({ font: 'Lato', widthFactor: 1.1, fontSubstituted: false })
  })

  it('übernimmt Farben und Seitenaufteilung des Profils', () => {
    const style = resolveStyle(profile({ fonts: { heading: 'Calibri', body: 'Calibri' } }))
    expect(style.palette.primary).toBe(COLORS.accent2)
    expect(style.geometry.chart.x).toBe(0.55)
    expect(style.fontSubstituted).toBe(false)
  })
})
