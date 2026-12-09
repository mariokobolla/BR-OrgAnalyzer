import { describe, expect, it } from 'vitest'
import type { TomCapability } from '../types.ts'
import {
  DEFAULT_TSA_MONTHS,
  computeTsaOverview,
  demandOf,
  tsaEndGroups,
  tsaFteOf,
  tsaMonthsOf,
  tsaWarning,
} from './tsa.ts'

/** Ein Funktionsblock mit neutralen Angaben; die Planung ändert jeder Test über `change`. */
const block = (id: string, change: Partial<TomCapability> = {}): TomCapability => ({
  id,
  name: `Block ${id}`,
  department: '',
  location: 'FRA',
  targetGrade: null,
  istFte: 4,
  sollKeepFte: 2,
  sollTransferFte: 0,
  sollCutFte: 0,
  sollNewFte: 0,
  sourceNodeIds: [],
  rationale: '',
  ...change,
})

const STICHTAG = '2027-01-01'

describe('Zugriffe auf die optionalen Felder', () => {
  it('liest TSA-FTE nur über 0 und gerundet auf Hundertstel', () => {
    expect([undefined, 0, -1, Number.NaN, Number.POSITIVE_INFINITY].map((tsaFte) => tsaFteOf({ tsaFte }))).toEqual([0, 0, 0, 0, 0])
    expect(tsaFteOf({ tsaFte: 0.1 + 0.2 })).toBe(0.3)
    expect(tsaFteOf({ tsaFte: 2.5 })).toBe(2.5)
  })

  it('nimmt als Laufzeit die eigene Angabe, sonst die des Szenarios, sonst 36 Monate; ungültige Angaben fehlen', () => {
    expect(tsaMonthsOf({ tsaDurationMonths: 12 }, 24)).toBe(12)
    expect(tsaMonthsOf({}, 24)).toBe(24)
    expect(tsaMonthsOf({})).toBe(DEFAULT_TSA_MONTHS)
    expect([0, -3, 1.5, Number.NaN].map((tsaDurationMonths) => tsaMonthsOf({ tsaDurationMonths }, 18))).toEqual([18, 18, 18, 18])
    expect(tsaMonthsOf({}, 0)).toBe(36)
    expect(tsaMonthsOf({}, 2.5)).toBe(36)
  })

  it('kennt einen erfassten Mindestbedarf auch bei 0, aber keinen fehlenden oder ungültigen', () => {
    expect(demandOf({ operationalDemandFte: 0 })).toBe(0)
    expect(demandOf({ operationalDemandFte: 1.5 })).toBe(1.5)
    expect([undefined, -0.5, Number.NaN].map((operationalDemandFte) => demandOf({ operationalDemandFte }))).toEqual([
      undefined,
      undefined,
      undefined,
    ])
  })
})

describe('computeTsaOverview: Zeilen, Summen und Verlauf', () => {
  const blocks = [
    block('CAP01', { name: 'IT-Betrieb', department: 'IT/Infrastruktur', tsaFte: 2, tsaDurationMonths: 12 }),
    block('CAP02', { name: 'Ohne TSA' }),
    block('CAP03', { name: 'Archiv', department: 'Backoffice', tsaFte: 1.5, tsaDurationMonths: 24 }),
    block('CAP04', { name: 'Abwicklung', department: 'Backoffice', tsaFte: 3 }),
  ]
  const overview = computeTsaOverview(blocks)

  it('führt nur Funktionsblöcke mit TSA-Kapazität, in der Reihenfolge des TOM, mit Laufzeit und FTE-Monaten', () => {
    expect(overview.rows).toEqual([
      { id: 'CAP01', name: 'IT-Betrieb', department: 'IT/Infrastruktur', fte: 2, months: 12, fteMonths: 24, freeFromMonth: 13 },
      { id: 'CAP03', name: 'Archiv', department: 'Backoffice', fte: 1.5, months: 24, fteMonths: 36, freeFromMonth: 25 },
      { id: 'CAP04', name: 'Abwicklung', department: 'Backoffice', fte: 3, months: 36, fteMonths: 108, freeFromMonth: 37 },
    ])
    expect(overview).toMatchObject({ totalFte: 6.5, fteMonths: 168, maxMonths: 36, strandedFte: 6.5 })
  })

  it('verläuft in Monat 1 und im Monat nach jedem Ende einer Laufzeit: gebundene und frei gewordene Kapazität', () => {
    expect(overview.timeline).toEqual([
      { month: 1, boundFte: 6.5, strandedFte: 0 },
      { month: 13, boundFte: 4.5, strandedFte: 2 },
      { month: 25, boundFte: 3, strandedFte: 3.5 },
      { month: 37, boundFte: 0, strandedFte: 6.5 },
    ])
  })

  it('fasst gleich endende Laufzeiten zu einem Punkt zusammen und gruppiert sie nach dem Monat', () => {
    const same = computeTsaOverview([block('A', { tsaFte: 1 }), block('B', { tsaFte: 2, tsaDurationMonths: 36 }), block('C', { tsaFte: 4, tsaDurationMonths: 6 })])
    expect(same.timeline.map((point) => point.month)).toEqual([1, 7, 37])
    expect(tsaEndGroups(same.rows).map(({ month, fte, rows }) => [month, fte, rows.map((row) => row.id)])).toEqual([
      [6, 4, ['C']],
      [36, 3, ['A', 'B']],
    ])
  })

  it('nimmt die Standard-Laufzeit des Szenarios für Blöcke ohne eigene und 36 Monate ohne beides', () => {
    expect(computeTsaOverview(blocks, { defaultMonths: 24 }).rows.map((row) => row.months)).toEqual([12, 24, 24])
    expect(computeTsaOverview(blocks, { defaultMonths: 0 }).rows.map((row) => row.months)).toEqual([12, 24, 36])
    expect(computeTsaOverview(blocks, { defaultMonths: 24 }).maxMonths).toBe(24)
  })

  it('rechnet ohne Gleitkomma-Artefakte (0,1 + 0,2 FTE)', () => {
    const small = computeTsaOverview([block('A', { tsaFte: 0.1 }), block('B', { tsaFte: 0.2 })])
    expect(small.totalFte).toBe(0.3)
    expect(small.rows.map((row) => row.fteMonths)).toEqual([3.6, 7.2])
    expect(small.fteMonths).toBe(10.8)
    expect(small.timeline).toEqual([
      { month: 1, boundFte: 0.3, strandedFte: 0 },
      { month: 37, boundFte: 0, strandedFte: 0.3 },
    ])
  })

  it('ist ohne TSA leer: keine Phase, kein Verlauf, kein Stand, auch mit Stichtag', () => {
    for (const none of [computeTsaOverview([]), computeTsaOverview([block('A'), block('B', { tsaFte: 0 })], { transferDate: STICHTAG, today: '2027-06-01' })]) {
      expect(none).toMatchObject({
        rows: [],
        totalFte: 0,
        fteMonths: 0,
        maxMonths: 0,
        timeline: [],
        strandedFte: 0,
        status: 'unscheduled',
        phase: null,
        boundNowFte: 0,
      })
    }
  })
})

describe('computeTsaOverview: Monatszähler ab dem Stichtag', () => {
  const blocks = [
    block('CAP01', { tsaFte: 2, tsaDurationMonths: 12 }),
    block('CAP02', { tsaFte: 3 }),
  ]
  const at = (today: string, transferDate = STICHTAG) => computeTsaOverview(blocks, { transferDate, today })
  const month = (today: string, transferDate = STICHTAG) => at(today, transferDate).currentMonth

  it('zählt Monat 1 vom Stichtag bis zum Tag vor der Wiederkehr: 01.01. bis 31.01. = Monat 1, ab 01.02. Monat 2', () => {
    expect(['2027-01-01', '2027-01-15', '2027-01-31'].map((today) => month(today))).toEqual([1, 1, 1])
    expect(['2027-02-01', '2027-02-28'].map((today) => month(today))).toEqual([2, 2])
    expect(month('2027-03-01')).toBe(3)
    expect(month('2027-12-31')).toBe(12)
    expect(month('2028-01-01')).toBe(13)
    expect(month('2029-12-31')).toBe(36)
    expect(month('2030-01-01')).toBe(37)
  })

  it('zählt über den Jahreswechsel und mit Stichtag mitten im Monat nach dem Tag der Wiederkehr', () => {
    expect([month('2027-01-14', '2026-12-15'), month('2027-01-15', '2026-12-15')]).toEqual([1, 2])
    expect([month('2027-02-14', '2027-01-15'), month('2027-02-15', '2027-01-15')]).toEqual([1, 2])
  })

  it('kürzt bei einem Stichtag am Monatsende auf den letzten Tag des kürzeren Monats (31.01. → 28.02.)', () => {
    expect([month('2027-02-27', '2027-01-31'), month('2027-02-28', '2027-01-31')]).toEqual([1, 2])
    expect([month('2027-03-30', '2027-01-31'), month('2027-03-31', '2027-01-31')]).toEqual([2, 3])
    // Schaltjahr: Stichtag 29.02.2028, im Folgejahr gibt es den 29.02. nicht
    expect([month('2029-02-27', '2028-02-29'), month('2029-02-28', '2028-02-29'), month('2029-03-01', '2028-02-29')]).toEqual([12, 13, 13])
  })

  it('kennt vor dem Stichtag noch keinen Monat: geplant, alles gebunden, Phase 1', () => {
    const planned = at('2026-12-31')
    expect(planned).toMatchObject({ status: 'planned', phase: 1, boundNowFte: 5 })
    expect('currentMonth' in planned).toBe(false)
  })

  it('läuft bis zum Ende der längsten Laufzeit (Phase 1) und ist danach beendet (Phase 2, nichts mehr gebunden)', () => {
    expect(at('2027-01-01')).toMatchObject({ status: 'active', phase: 1, currentMonth: 1, boundNowFte: 5 })
    expect(at('2029-12-31')).toMatchObject({ status: 'active', phase: 1, currentMonth: 36, boundNowFte: 3 })
    expect(at('2030-01-01')).toMatchObject({ status: 'ended', phase: 2, currentMonth: 37, boundNowFte: 0 })
  })

  it('gibt eine kürzere Laufzeit ab ihrem Folgemonat frei: Monat 12 noch gebunden, Monat 13 nur noch der Rest', () => {
    expect(at('2027-12-31').boundNowFte).toBe(5)
    expect(at('2028-01-01').boundNowFte).toBe(3)
  })

  it('zählt ohne gültigen Stichtag oder ohne heutiges Datum nicht', () => {
    for (const options of [{}, { today: '2027-06-01' }, { transferDate: '2027-02-30', today: '2027-06-01' }, { transferDate: '1.1.2027', today: '2027-06-01' }]) {
      const result = computeTsaOverview(blocks, options)
      expect(result).toMatchObject({ status: 'unscheduled', phase: 1, boundNowFte: 5 })
      expect('currentMonth' in result).toBe(false)
    }
    for (const today of [undefined, '', '2027-13-01', 'heute']) {
      const result = computeTsaOverview(blocks, { transferDate: STICHTAG, today })
      expect(result).toMatchObject({ status: 'planned', phase: 1, boundNowFte: 5 })
      expect('currentMonth' in result).toBe(false)
    }
  })
})

describe('tsaWarning: TSA-Auslaufwarnung', () => {
  const CLOSING =
    'Frühzeitige Qualifizierungs- und Re-Allokationsvereinbarung im Sozialplan (§ 112 BetrVG) verhandeln!'
  const overview = (...blocks: TomCapability[]) => computeTsaOverview(blocks)

  it('meldet ohne TSA nichts', () => {
    expect(tsaWarning(overview())).toBeNull()
    expect(tsaWarning(overview(block('A', { tsaFte: 0 })), 'en')).toBeNull()
  })

  it('warnt mit dem vorgeschriebenen Wortlaut: Monate, FTE und Bereich', () => {
    const text = tsaWarning(overview(block('A', { tsaFte: 4, department: 'IT/Infrastruktur' })))
    expect(text).toBe(`TSA-Auslaufwarnung: Nach 36 Monaten entfällt der TSA-Bedarf von 4,0 FTE in IT/Infrastruktur. ${CLOSING}`)
  })

  it('nennt die Bereiche der Blöcke, jeden einmal; ohne Abteilung steht der Name des Blocks, bei mehreren „A, B und C“', () => {
    const areas = (...blocks: TomCapability[]) => /FTE in (.*)\. Frühzeitige/.exec(tsaWarning(overview(...blocks)) ?? '')?.[1]
    expect(areas(block('A', { tsaFte: 1, department: 'IT' }), block('B', { tsaFte: 1, department: 'IT' }))).toBe('IT')
    expect(areas(block('A', { tsaFte: 1, name: 'Rechenzentrum Betrieb' }))).toBe('Rechenzentrum Betrieb')
    expect(areas(block('A', { tsaFte: 1, department: 'IT' }), block('B', { tsaFte: 1, name: 'Archiv' }))).toBe('IT und Archiv')
    expect(
      areas(block('A', { tsaFte: 1, department: 'IT' }), block('B', { tsaFte: 1, department: 'Backoffice' }), block('C', { tsaFte: 1, department: 'Recht' })),
    ).toBe('IT, Backoffice und Recht')
    expect(areas(block('A', { tsaFte: 1, name: '', department: '' }))).toBe('A')
  })

  it('nennt bei verschiedenen Enden je Ende eine Aussage, mit dem Schlusssatz nur einmal', () => {
    const text = tsaWarning(
      overview(
        block('A', { tsaFte: 2, tsaDurationMonths: 12, department: 'IT/Infrastruktur' }),
        block('B', { tsaFte: 1.5, department: 'Backoffice' }),
        block('C', { tsaFte: 2.5, department: 'Backoffice' }),
      ),
    )
    expect(text).toBe(
      'TSA-Auslaufwarnung: Nach 12 Monaten entfällt der TSA-Bedarf von 2,0 FTE in IT/Infrastruktur; ' +
        `nach 36 Monaten entfällt der TSA-Bedarf von 4,0 FTE in Backoffice. ${CLOSING}`,
    )
    expect(text?.split(CLOSING)).toHaveLength(2)
  })

  it('ordnet die Aussagen nach dem Ende, nicht nach der Reihenfolge der Blöcke', () => {
    const text = tsaWarning(
      overview(block('A', { tsaFte: 1, tsaDurationMonths: 24, department: 'Recht' }), block('B', { tsaFte: 1, tsaDurationMonths: 6, department: 'IT' })),
    )
    expect(text).toBe(
      'TSA-Auslaufwarnung: Nach 6 Monaten entfällt der TSA-Bedarf von 1,0 FTE in IT; ' +
        `nach 24 Monaten entfällt der TSA-Bedarf von 1,0 FTE in Recht. ${CLOSING}`,
    )
  })

  it('schreibt „Nach 1 Monat“ im Singular und nimmt die Standard-Laufzeit des Szenarios', () => {
    expect(tsaWarning(overview(block('A', { tsaFte: 1, tsaDurationMonths: 1, department: 'IT' })))).toContain('Nach 1 Monat entfällt')
    const fromScenario = computeTsaOverview([block('A', { tsaFte: 1, department: 'IT' })], { defaultMonths: 24 })
    expect(tsaWarning(fromScenario)).toContain('Nach 24 Monaten entfällt')
  })

  it('schreibt Englisch und Französisch mit den Schreibweisen der Sprache, mit deutschen Rechtsverweisen', () => {
    const several = overview(
      block('A', { tsaFte: 2, tsaDurationMonths: 12, department: 'IT' }),
      block('B', { tsaFte: 4, department: 'Backoffice' }),
    )
    expect(tsaWarning(several, 'en')).toBe(
      'TSA expiry warning: After 12 months, the TSA demand of 2.0 FTE in IT ceases; after 36 months, the TSA demand of 4.0 FTE in Backoffice ceases. ' +
        'Negotiate an early qualification and reallocation agreement in the social plan (§ 112 BetrVG)!',
    )
    expect(tsaWarning(several, 'fr')).toBe(
      'Avertissement d’expiration du TSA\u00A0: après 12 mois, le besoin de 2,0 ETP lié au TSA disparaît dans IT\u00A0; après 36 mois, le besoin de 4,0 ETP lié au TSA disparaît dans Backoffice. ' +
        'Négocier suffisamment tôt, dans le plan social (§ 112 BetrVG), un accord de qualification et de réaffectation\u00A0!',
    )
    expect(tsaWarning(overview(block('A', { tsaFte: 1, tsaDurationMonths: 1, department: 'IT' })), 'en')).toContain('After 1 month,')
    expect(tsaWarning(overview(block('A', { tsaFte: 1, department: 'IT' }), block('B', { tsaFte: 1, department: 'Recht' })), 'fr')).toContain('dans IT et Recht')
    expect(tsaWarning(several, 'de')).toBe(tsaWarning(several))
  })
})
