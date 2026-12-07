import { describe, expect, it } from 'vitest'
import { LOCALES } from '../i18n/locale.ts'
import { DICTIONARIES, renderAll } from '../i18n/testDictionaries.ts'
import { cleanText, fitLines, fitsWidth, fontFamilyOf, resolveFont, textWidth, truncateText, wrapText } from './textMetrics.ts'

describe('textWidth', () => {
  it('summiert die Zeichenbreiten von Calibri (Tausendstel des Schriftgrads)', () => {
    // H 623 + e 498 + l 229 + l 229 + o 527 = 2106
    expect(textWidth('Hello', 10)).toBeCloseTo((2.106 * 10) / 72, 6)
  })

  it('wächst mit dem Schriftgrad und ist in Fett breiter', () => {
    expect(textWidth('Sachbearbeiter', 12)).toBeCloseTo(textWidth('Sachbearbeiter', 6) * 2, 6)
    expect(textWidth('Sachbearbeiter', 9, true)).toBeGreaterThan(textWidth('Sachbearbeiter', 9))
  })

  it('kennt Umlaute, das Paragraphenzeichen und den Pfeil', () => {
    for (const text of ['äöüÄÖÜß', '§', '→', '…', '60\u00A0%']) {
      const width = textWidth(text, 10)
      expect(width).toBeGreaterThan(0)
      // Ein unbekanntes Zeichen bekäme die Ersatzbreite 0,54 em: Alle diese Zeichen sind tabelliert und schmaler als m und w.
      expect(width / (text.length * 10 / 72)).toBeLessThan(1.2)
    }
    expect(textWidth('§', 10)).toBeCloseTo((0.498 * 10) / 72, 6)
  })

  it('misst französische Buchstaben wie ihren Grundbuchstaben; „œ“ und „Œ“ sind eigene, breitere Zeichen', () => {
    const accented = [
      ...'éèêëàâçîïôùûÿ'.split('').map((letter, index) => [letter, 'eeeeaaciiouuy'[index]]),
      ...'ÉÈÊËÀÂÇÎÏÔÙÛŸ'.split('').map((letter, index) => [letter, 'EEEEAACIIOUUY'[index]]),
    ]
    for (const [letter, base] of accented) {
      expect(textWidth(letter, 10), letter).toBe(textWidth(base, 10))
      expect(textWidth(letter, 10, true), letter).toBe(textWidth(base, 10, true))
    }
    expect(textWidth('œ', 10)).toBeGreaterThan(textWidth('o', 10))
    expect(textWidth('Œ', 10)).toBeGreaterThan(textWidth('O', 10))
  })

  it('hat für jedes Zeichen der Folientexte aller Sprachen eine gemessene Breite statt der Ersatzbreite', () => {
    const fallback = (0.54 * 10) / 72
    const slides = DICTIONARIES.find(([, group]) => group === 'pptx')![2]
    const characters = new Set(LOCALES.flatMap((locale) => [...renderAll(slides, locale).values()].flatMap(({ text }) => [...text])))
    expect(characters.size).toBeGreaterThan(60)
    const unmeasured = [...characters].filter((character) => Math.abs(textWidth(character, 10) - fallback) < 1e-9)
    expect(unmeasured).toEqual([])
  })
})

describe('truncateText', () => {
  it('lässt einen Text, der passt, unverändert', () => {
    expect(truncateText('ZV02 Sabine', 3, 9)).toBe('ZV02 Sabine')
  })

  it('kürzt zu langen Text mit „…“ so, dass er in die Breite passt', () => {
    const text = 'Sachbearbeiterin Inlands- & SEPA-Zahlungsverkehr'
    const cut = truncateText(text, 1.2, 8)
    expect(cut.endsWith('…')).toBe(true)
    expect(text.startsWith(cut.slice(0, -1).trimEnd())).toBe(true)
    expect(fitsWidth(cut, 1.2, 8)).toBe(true)
    // Es wird nicht mehr gekürzt als nötig: ein Zeichen mehr passte nicht mehr.
    const longer = `${text.slice(0, cut.length)}…`
    expect(fitsWidth(longer, 1.2, 8)).toBe(false)
  })

  it('liefert bei fast keiner Breite höchstens „…“', () => {
    expect(truncateText('Sabine Schulz', 0.05, 9)).toBe('')
    expect(truncateText('Sabine Schulz', 0.2, 9).length).toBeLessThanOrEqual(2)
  })
})

describe('wrapText', () => {
  it('bricht an Leerzeichen um, jede Zeile passt', () => {
    const lines = wrapText('Sachbearbeiter Inlands- und SEPA-Zahlungsverkehr der Gruppe', 1.4, 8)
    expect(lines.length).toBeGreaterThan(1)
    for (const line of lines) expect(fitsWidth(line, 1.4, 8)).toBe(true)
    expect(lines.join(' ')).toBe('Sachbearbeiter Inlands- und SEPA-Zahlungsverkehr der Gruppe')
  })

  it('trennt ein geschütztes Leerzeichen nicht', () => {
    const lines = wrapText('Laura Hoffmann (60\u00A0%) / Jonas Richter (40\u00A0%)', 1.5, 8)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join(' ')).toContain('(60\u00A0%)')
    expect(lines.join(' ')).toContain('(40\u00A0%)')
    expect(lines.every((line) => !/^%\)/.test(line))).toBe(true)
  })

  it('zerlegt ein Wort, das allein nicht in eine Zeile passt', () => {
    const word = 'Donaudampfschifffahrtsgesellschaftskapitän'
    const lines = wrapText(word, 0.6, 8)
    expect(lines.length).toBeGreaterThan(1)
    for (const line of lines) expect(fitsWidth(line, 0.6, 8)).toBe(true)
    expect(lines.join('')).toBe(word)
  })

  it('liefert für leeren Text keine Zeile', () => {
    expect(wrapText('  ', 2, 9)).toEqual([])
  })
})

describe('fitLines', () => {
  it('lässt Text innerhalb der erlaubten Zeilen unverändert', () => {
    expect(fitLines('Kurzer Text', 2, 9, false, 2)).toEqual(['Kurzer Text'])
  })

  it('kürzt die letzte erlaubte Zeile mit „…“', () => {
    const text = 'Spezialist Kredit- & Darlehensabwicklung im Zahlungsverkehr der Bank mit Sitz in Frankfurt am Main'
    const lines = fitLines(text, 1.4, 8, false, 2)
    expect(lines).toHaveLength(2)
    expect(lines[1].endsWith('…')).toBe(true)
    for (const line of lines) expect(fitsWidth(line, 1.4, 8)).toBe(true)
  })
})

describe('cleanText', () => {
  it('ersetzt Steuerzeichen durch Leerraum und fasst Leerraum zusammen', () => {
    expect(cleanText('Leiter\u0000 Reporting\n\tTeam\u0085')).toBe('Leiter Reporting Team')
  })

  it('behält das geschützte Leerzeichen', () => {
    expect(cleanText(' 60\u00A0% ')).toBe('60\u00A0%')
  })
})

describe('Breitenfaktor einer anderen Schrift', () => {
  const text = 'Sachbearbeiter Inlands- & SEPA-Zahlungsverkehr'

  it('macht den Text im Verhältnis des Faktors breiter, in Normal wie in Fett', () => {
    expect(textWidth(text, 9, false, 1.1)).toBeCloseTo(textWidth(text, 9) * 1.1, 9)
    expect(textWidth(text, 9, true, 1.1)).toBeCloseTo(textWidth(text, 9, true) * 1.1, 9)
  })

  it('kürzt und bricht mit der breiteren Schrift früher, und das Ergebnis passt dann auch in der breiteren Schrift', () => {
    const narrow = truncateText(text, 1.6, 8)
    const wide = truncateText(text, 1.6, 8, false, 1.1)
    expect(wide.length).toBeLessThan(narrow.length)
    expect(fitsWidth(wide, 1.6, 8, false, 1.1)).toBe(true)
    expect(fitsWidth(narrow, 1.6, 8, false, 1.1)).toBe(false)

    const wrapped = wrapText(text, 1.4, 8, false, 1.1)
    for (const line of wrapped) expect(fitsWidth(line, 1.4, 8, false, 1.1)).toBe(true)
    expect(wrapped.length).toBeGreaterThanOrEqual(wrapText(text, 1.4, 8).length)

    const lines = fitLines('Spezialist Kredit- & Darlehensabwicklung im Zahlungsverkehr der Bank mit Sitz in Frankfurt', 1.4, 8, false, 2, 1.1)
    for (const line of lines) expect(fitsWidth(line, 1.4, 8, false, 1.1)).toBe(true)
  })

  it('ändert ohne Faktor nichts', () => {
    expect(textWidth(text, 9)).toBe(textWidth(text, 9, false, 1))
    expect(truncateText(text, 1.6, 8)).toBe(truncateText(text, 1.6, 8, false, 1))
  })
})

describe('fontFamilyOf und resolveFont', () => {
  it('streicht Strichstärke und Stil aus dem Namen der Familie', () => {
    expect(fontFamilyOf('Lato Heavy')).toBe('Lato')
    expect(fontFamilyOf('Lato-Light')).toBe('Lato')
    expect(fontFamilyOf('Calibri Light')).toBe('Calibri')
    expect(fontFamilyOf('Sample Sans Bold Italic')).toBe('Sample Sans')
    // Ein Name, der nur aus einem solchen Wort besteht, bleibt erhalten.
    expect(fontFamilyOf('Black')).toBe('Black')
  })

  it('nimmt Lato mit dem gemessenen Breitenfaktor 1,10, auch als Heavy, Light oder Regular', () => {
    for (const name of ['Lato', 'Lato Light', 'Lato Heavy', 'lato regular']) {
      expect(resolveFont(name)).toEqual({ fontFace: 'Lato', widthFactor: 1.1, substituted: false })
    }
  })

  it('nimmt Calibri samt Varianten ohne Änderung', () => {
    expect(resolveFont('Calibri Light')).toEqual({ fontFace: 'Calibri', widthFactor: 1, substituted: false })
  })

  it('ersetzt jede Schrift ohne hinterlegte Maße durch Calibri und meldet das', () => {
    expect(resolveFont('Sample Serif')).toEqual({ fontFace: 'Calibri', widthFactor: 1, substituted: true })
    expect(resolveFont('Lato Condensed')).toMatchObject({ fontFace: 'Calibri', substituted: true })
  })

  it('nimmt ohne Angabe Calibri, ohne es als Ersatz zu melden', () => {
    expect(resolveFont('')).toEqual({ fontFace: 'Calibri', widthFactor: 1, substituted: false })
    expect(resolveFont(undefined)).toEqual({ fontFace: 'Calibri', widthFactor: 1, substituted: false })
  })
})
