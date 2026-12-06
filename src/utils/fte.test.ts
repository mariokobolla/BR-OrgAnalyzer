import { describe, expect, it } from 'vitest'
import { fteOf, formatFte, isValidFte, normalizeFte, parseFteText, roundFte, sumFte } from './fte.ts'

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
})
