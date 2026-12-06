import { describe, expect, it } from 'vitest'
import {
  fteOf,
  formatFte,
  formatPercent,
  formatShareInput,
  isValidFte,
  normalizeFte,
  parseFteText,
  parseShareInput,
  roundFte,
  sumFte,
} from './fte.ts'

describe('Stellenanteil (FTE)', () => {
  it('rechnet in Hundertsteln ohne Gleitkomma-Artefakte', () => {
    expect(0.1 + 0.2).not.toBe(0.3)
    expect(sumFte([0.1, 0.2])).toBe(0.3)
    expect(sumFte([0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7])).toBe(7)
    expect(sumFte([])).toBe(0)
    expect(roundFte(2.675 + 0.0000001)).toBe(2.68)
    expect(roundFte(1 / 3)).toBe(0.33)
  })

  it('lässt 0,1 bis 1,0 zu und speichert nur Teilzeit', () => {
    expect([0.1, 0.5, 1].map(isValidFte)).toEqual([true, true, true])
    expect([0, 0.05, 1.01, 2, NaN, Infinity, '0.5', null, undefined].map(isValidFte)).toEqual(Array(9).fill(false))

    expect(normalizeFte(0.5)).toBe(0.5)
    expect(normalizeFte(0.505)).toBe(0.51)
    expect(normalizeFte(1)).toBeUndefined()
    expect(normalizeFte(1.004)).toBeUndefined()
    expect(normalizeFte(0)).toBeUndefined()
    expect(normalizeFte(undefined)).toBeUndefined()
    expect(fteOf({})).toBe(1)
    expect(fteOf({ fte: 0.6 })).toBe(0.6)
  })

  it('liest Dezimalkomma und Punkt sowie Prozent und unterscheidet leer von ungültig', () => {
    expect(parseFteText('0,5')).toBe(0.5)
    expect(parseFteText('0.5')).toBe(0.5)
    expect(parseFteText(' 1 ')).toBe(1)
    expect(parseFteText('50 %')).toBe(0.5)
    expect(parseFteText('37,5%')).toBe(0.38)
    expect(parseFteText('100%')).toBe(1)
    expect(parseFteText('')).toBeNull()
    expect(parseFteText('   ')).toBeNull()
    for (const invalid of ['0,05', '1,5', '100', '-0,5', 'abc', '0,5 FTE', '5%', '150 %', '0,5,5']) {
      expect(parseFteText(invalid), invalid).toBeUndefined()
    }
  })

  it('schreibt deutsch mit mindestens einer Nachkommastelle', () => {
    expect(formatFte(6)).toBe('6,0')
    expect(formatFte(0.5)).toBe('0,5')
    expect(formatFte(2.25)).toBe('2,25')
    expect(formatFte(0.1 + 0.2)).toBe('0,3')
    expect(formatFte(-2)).toBe('-2,0')
    expect(formatFte(0)).toBe('0,0')
    expect(formatFte(1234.5)).toBe('1234,5')
  })

  it('liest Prozentangaben aus HR-Exporten in allen üblichen Schreibweisen und zeigt sie als Prozent', () => {
    for (const [text, fte] of [['20%', 0.2], ['40 %', 0.4], ['60,0 %', 0.6], ['0,6', 0.6], ['80%', 0.8], ['100%', 1]] as const) {
      expect(parseFteText(text), text).toBe(fte)
    }
    expect(formatPercent(0.6)).toBe('60 %')
    expect(formatPercent(0.25)).toBe('25 %')
    expect(formatPercent(1)).toBe('100 %')
    expect(formatPercent(0.1 + 0.2)).toBe('30 %')
  })

  it('liest die Eingabe im Dialog in der gewählten Einheit und gibt sie wieder aus', () => {
    // Prozent: 10 bis 100; ein Dezimalwert wie „0,6“ ist dort kein gültiger Anteil.
    for (const [text, fte] of [['60', 0.6], ['60 %', 0.6], ['62,5', 0.63], ['100', 1], ['10', 0.1]] as const) {
      expect(parseShareInput(text, 'percent'), text).toBe(fte)
    }
    for (const invalid of ['', '0,6', '5', '101', 'viel', '-20']) {
      expect(parseShareInput(invalid, 'percent'), invalid).toBeUndefined()
    }
    // FTE: 0,1 bis 1,0; auch hier wird ein Prozentzeichen toleriert.
    for (const [text, fte] of [['0,6', 0.6], ['0.4', 0.4], ['1', 1], ['0,1', 0.1]] as const) {
      expect(parseShareInput(text, 'fte'), text).toBe(fte)
    }
    for (const invalid of ['', '60', '0,05', '1,2', 'x']) {
      expect(parseShareInput(invalid, 'fte'), invalid).toBeUndefined()
    }
    expect(formatShareInput(0.6, 'percent')).toBe('60')
    expect(formatShareInput(0.6, 'fte')).toBe('0.6')
    expect(formatShareInput(1, 'fte')).toBe('1')
    expect(parseShareInput(formatShareInput(0.35, 'percent'), 'percent')).toBe(0.35)
  })
})
