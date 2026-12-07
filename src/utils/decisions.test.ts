import { describe, expect, it } from 'vitest'
import type { BrDecision } from '../types.ts'
import { analyzeDiff } from './betrvg.ts'
import {
  DECISION_OUTCOMES,
  NO_DECISIONS,
  decisionKey,
  decisionsFor,
  hasDecisions,
  listNumbers,
  normalizeDecision,
  readDecision,
  withDecision,
} from './decisions.ts'
import { listConsentCases } from './meetingDocument.ts'
import { IST, buildSoll } from './testScenario.ts'
import { updateNode } from './treeEdit.ts'

const STATUS_WORDS: Record<string, 'approved' | 'rejected' | 'postponed'> = {
  approved: 'approved',
  rejected: 'rejected',
  postponed: 'postponed',
}
const statusOf = (word: string) => STATUS_WORDS[word]

describe('listConsentCases und decisionKey', () => {
  const soll = buildSoll()
  const cases = listConsentCases(IST, soll, analyzeDiff(IST, soll))

  it('listet die § 99-Maßnahmen im Zuständigkeitsbereich mit eindeutigem Schlüssel aus Maßnahme, Stelle und Person', () => {
    expect(cases.map((item) => item.key)).toEqual([
      'HOEHERGRUPPIERUNG|P003|carla',
      'VERSETZUNG_99|P004|david',
    ])
    expect(new Set(cases.map((item) => item.key)).size).toBe(cases.length)
    expect(cases.map((item) => item.number)).toEqual([1, 2])
  })

  it('ordnet einen Beschluss nur der Maßnahme zu, für die er gefasst wurde (Person gehört zum Schlüssel)', () => {
    const decisions = { [cases[0].key]: { status: 'approved' } satisfies BrDecision }
    const withDecisions = listConsentCases(IST, soll, analyzeDiff(IST, soll), decisions)
    expect(withDecisions[0].decision?.status).toBe('approved')
    expect(withDecisions[1].decision).toBeUndefined()

    // Besetzt jemand anderes die Stelle, ist es eine neue Maßnahme: Der Beschluss gilt nicht mehr.
    const replaced = updateNode(soll, 'P003', { name: 'Dora' })
    const next = listConsentCases(IST, replaced, analyzeDiff(IST, replaced), decisions)
    expect(next.some((item) => item.decision !== undefined)).toBe(false)
  })

  it('lässt Schreibweise (Groß-/Kleinschreibung, Leerzeichen) den Beschluss nicht lösen', () => {
    const renamed = updateNode(soll, 'P003', { name: '  CARLA ' })
    const next = listConsentCases(IST, renamed, analyzeDiff(IST, renamed))
    expect(next[0].key).toBe(cases[0].key)
  })

  it('verwendet den Schlüssel gleich für alle Prüfpunkte derselben Maßnahme', () => {
    const [finding] = analyzeDiff(IST, soll).findings
    expect(decisionKey(finding, undefined)).toMatch(/^[A-Z_0-9]+\|P\d+\|/)
  })
})

describe('normalizeDecision', () => {
  it('lässt „offen“ entfallen', () => {
    expect(normalizeDecision({ status: 'open', note: 'x' })).toBeUndefined()
  })

  it('behält Gründe nur bei Verweigerung: aufsteigend, ohne Doppelte und nur Nummern 1 bis 6', () => {
    expect(normalizeDecision({ status: 'rejected', reasonNos: [5, 3, 3, 0, 7, 1.5] })).toEqual({
      status: 'rejected',
      reasonNos: [3, 5],
    })
    expect(normalizeDecision({ status: 'approved', reasonNos: [3] })).toEqual({ status: 'approved' })
  })

  it('behält das Fristdatum nur bei Vertagung und nur, wenn es ein gültiges Datum ist', () => {
    expect(normalizeDecision({ status: 'postponed', extensionUntil: '2026-12-18' })).toEqual({
      status: 'postponed',
      extensionUntil: '2026-12-18',
    })
    expect(normalizeDecision({ status: 'postponed', extensionUntil: '2026-02-30' })).toEqual({ status: 'postponed' })
    expect(normalizeDecision({ status: 'approved', extensionUntil: '2026-12-18' })).toEqual({ status: 'approved' })
  })

  it('behält die Anmerkung, wie sie eingegeben wurde (auch beim Tippen), und lässt eine leere weg', () => {
    expect(normalizeDecision({ status: 'approved', note: '  ok  ' })).toEqual({ status: 'approved', note: '  ok  ' })
    expect(normalizeDecision({ status: 'approved', note: 'zu ' })).toEqual({ status: 'approved', note: 'zu ' })
    expect(normalizeDecision({ status: 'approved', note: '   ' })).toEqual({ status: 'approved' })
  })
})

describe('withDecision', () => {
  it('setzt, ändert und entfernt einen Beschluss; ohne Änderung bleibt die Abbildung dieselbe', () => {
    const one = withDecision(NO_DECISIONS, 'K1', { status: 'approved' })
    expect(one).toEqual({ K1: { status: 'approved' } })
    expect(withDecision(one, 'K1', { status: 'approved' })).toBe(one)
    expect(withDecision(one, 'K1', { status: 'approved', note: '  ' })).toBe(one)

    const changed = withDecision(one, 'K1', { status: 'rejected', reasonNos: [2] })
    expect(changed).toEqual({ K1: { status: 'rejected', reasonNos: [2] } })

    expect(withDecision(changed, 'K1', { status: 'open' })).toEqual({})
    expect(withDecision(changed, 'K1', undefined)).toEqual({})
    expect(withDecision(NO_DECISIONS, 'K1', { status: 'open' })).toBe(NO_DECISIONS)
  })

  it('verändert die übergebene Abbildung nicht', () => {
    const one = withDecision(NO_DECISIONS, 'K1', { status: 'approved' })
    withDecision(one, 'K2', { status: 'postponed' })
    expect(one).toEqual({ K1: { status: 'approved' } })
    expect(NO_DECISIONS).toEqual({})
  })
})

describe('decisionsFor und hasDecisions', () => {
  it('liefert nur Beschlüsse zu den genannten Maßnahmen', () => {
    const all = { A: { status: 'approved' }, B: { status: 'rejected' } } satisfies Record<string, BrDecision>
    expect(decisionsFor(all, ['B', 'C'])).toEqual({ B: { status: 'rejected' } })
    expect(decisionsFor(undefined, ['A'])).toEqual({})
  })

  it('erkennt, ob es Beschlüsse gibt', () => {
    expect(hasDecisions(undefined)).toBe(false)
    expect(hasDecisions({})).toBe(false)
    expect(hasDecisions({ A: { status: 'approved' } })).toBe(true)
  })
})

describe('listNumbers', () => {
  it('schreibt Nummern deutsch: „3“, „3 und 5“, „1, 3 und 5“', () => {
    expect(listNumbers([3])).toBe('3')
    expect(listNumbers([3, 5])).toBe('3 und 5')
    expect(listNumbers([1, 3, 5])).toBe('1, 3 und 5')
    expect(listNumbers([])).toBe('')
  })
})

describe('readDecision', () => {
  const raw = { status: 'rejected', reasons: ['3', 5], extensionUntil: '', note: ' zu Unrecht ' }

  it('baut einen bereinigten Beschluss aus den Angaben einer Datei', () => {
    expect(readDecision(raw, 'Beschluss 1', statusOf, 'approved, rejected oder postponed')).toEqual({
      status: 'rejected',
      reasonNos: [3, 5],
      note: ' zu Unrecht ',
    })
  })

  it('weist unbekannte Stände, ungültige Gründe und ein ungültiges Fristdatum mit Fundstelle ab', () => {
    const read = (patch: object) => () =>
      readDecision({ ...raw, ...patch }, 'Beschluss 2', statusOf, 'approved, rejected oder postponed')
    expect(read({ status: 'open' })).toThrow('Beschluss 2: „status“ muss approved, rejected oder postponed sein.')
    expect(read({ reasons: ['7'] })).toThrow('Beschluss 2: Verweigerungsgründe müssen Nummern von 1 bis 6 sein.')
    expect(read({ reasons: ['x'] })).toThrow('Verweigerungsgründe')
    expect(read({ extensionUntil: '18.12.2026' })).toThrow('„frist“ muss ein Datum im Format JJJJ-MM-TT sein.')
  })

  it('kennt für jeden gefassten Stand eine Beschlusszeile', () => {
    expect(Object.keys(DECISION_OUTCOMES).sort()).toEqual(['approved', 'postponed', 'rejected'])
  })
})
