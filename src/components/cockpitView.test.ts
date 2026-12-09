import { describe, expect, it } from 'vitest'
import { MESSAGES } from '../i18n/messages.ts'
import { calculateMandateTracker, buildPostingMonitor } from '../utils/mandate.ts'
import type { PersonLink } from '../utils/personBalance.ts'
import {
  departureCandidates,
  departureFromLink,
  filterLinks,
  linkMatches,
  mandateChipText,
  mandateCompact,
  postingOrder,
  sharePercent,
  tsaMarkerPercent,
} from './cockpitView.ts'
import { TODAY, TRANSFER_DATE, cockpitFixture } from './cockpitFixtures.ts'

/** Darstellungshilfen des Cockpits: Anteile, Filter und Suche der Zuordnungsmatrix, Kandidaten für das Ausscheiden, Fristen-Chip. */

const link = (patch: Partial<PersonLink> = {}): PersonLink => ({
  key: 'P001#0',
  name: 'Person A',
  personnelNumber: 'a001',
  fte: 1,
  istNodeId: 'P001',
  istTitle: 'Role A',
  istGrade: 9,
  istDepartment: 'Unit A',
  disposition: 'retained',
  ...patch,
})

describe('sharePercent', () => {
  it('rechnet den Anteil in Prozent und begrenzt ihn auf 0 bis 100', () => {
    expect(sharePercent(1, 4)).toBe(25)
    expect(sharePercent(1, 3)).toBe(33.33)
    expect(sharePercent(5, 4)).toBe(100)
  })

  it('gibt ohne Gesamtmenge oder ohne Wert 0 zurück (keine Division durch null)', () => {
    expect(sharePercent(1, 0)).toBe(0)
    expect(sharePercent(0, 4)).toBe(0)
    expect(sharePercent(-1, 4)).toBe(0)
    expect(sharePercent(Number.NaN, 4)).toBe(0)
  })
})

describe('mandateCompact und mandateChipText', () => {
  const track = (today: string, meta = { transferDate: TRANSFER_DATE }) => calculateMandateTracker(meta, today)!

  it('unterscheidet laufend, letzter Tag, abgelaufen und vor dem Stichtag', () => {
    expect(mandateCompact(track(TODAY))).toEqual({ kind: 'running', days: 142 })
    expect(mandateCompact(track('2027-07-01'))).toEqual({ kind: 'endsToday' })
    expect(mandateCompact(track('2027-07-02'))).toEqual({ kind: 'expired' })
    expect(mandateCompact(track('2026-12-25'))).toEqual({ kind: 'notStarted', days: 7 })
  })

  it('zählt vor dem Stichtag die Tage bis zum Stichtag, nicht bis zum Fristende', () => {
    expect(mandateCompact(track('2026-01-01'))).toEqual({ kind: 'notStarted', days: 365 })
  })

  it('setzt die Kurzfassung in der Sprache der Oberfläche zusammen', () => {
    const de = MESSAGES.de.cockpit.mandate.compact
    const fr = MESSAGES.fr.cockpit.mandate.compact
    expect(mandateChipText(track(TODAY), de)).toBe('§ 21a BetrVG: noch 142 Tage')
    expect(mandateChipText(track('2027-07-01'), de)).toBe('§ 21a BetrVG: endet heute')
    expect(mandateChipText(track('2026-12-31'), de)).toBe('§ 21a BetrVG: Stichtag in 1 Tag')
    expect(mandateChipText(track('2027-07-02'), fr)).toBe('§ 21a BetrVG\u00A0: expiré')
  })
})

describe('tsaMarkerPercent', () => {
  it('setzt die Marke in Phase 1 nach dem laufenden Monat und nach dem Ende in die Mitte der Phase 2', () => {
    expect(tsaMarkerPercent({ currentMonth: 18, maxMonths: 36, status: 'active' })).toBe(37.5)
    expect(tsaMarkerPercent({ currentMonth: 36, maxMonths: 36, status: 'active' })).toBe(75)
    expect(tsaMarkerPercent({ currentMonth: 40, maxMonths: 36, status: 'ended' })).toBe(87.5)
  })

  it('zeigt ohne laufenden Monat oder ohne Laufzeit keine Marke', () => {
    expect(tsaMarkerPercent({ maxMonths: 36, status: 'planned' })).toBeNull()
    expect(tsaMarkerPercent({ currentMonth: 1, maxMonths: 0, status: 'unscheduled' })).toBeNull()
  })
})

describe('Suche und Filter der Zuordnungsmatrix', () => {
  const { reconciliation } = cockpitFixture('de')
  const links = reconciliation.persons.links

  it('findet Namen, Personalnummer, Stelle und Abteilung ohne Rücksicht auf die Schreibweise', () => {
    expect(linkMatches(link(), 'PERSON a')).toBe(true)
    expect(linkMatches(link(), 'a001')).toBe(true)
    expect(linkMatches(link(), 'p001')).toBe(true)
    expect(linkMatches(link(), 'unit a')).toBe(true)
    expect(linkMatches(link({ buyerNodeId: 'B010' }), 'b010')).toBe(true)
    expect(linkMatches(link(), 'Person B')).toBe(false)
    expect(linkMatches(link(), '   ')).toBe(true)
  })

  it('verlangt jedes Wort der Suche und lässt Wörter in beliebiger Reihenfolge zu', () => {
    expect(linkMatches(link(), 'a001 person')).toBe(true)
    expect(linkMatches(link(), 'a001 zzz')).toBe(false)
  })

  it('filtert nach Zustand und Suche und behält die Reihenfolge des Organigramms', () => {
    expect(filterLinks(links, 'all', '')).toHaveLength(links.length)
    expect(filterLinks(links, 'lost', '').map((entry) => entry.name)).toEqual(['Person K'])
    expect(filterLinks(links, 'conflict', '').map((entry) => entry.name)).toEqual(['Person J'])
    expect(filterLinks(links, 'transferred', '').map((entry) => entry.name)).toEqual(['Person C', 'Person D', 'Person M'])
    expect(filterLinks(links, 'all', 'person c').map((entry) => entry.name)).toEqual(['Person C'])
    expect(filterLinks(links, 'retained', 'person c')).toEqual([])
  })
})

describe('departureFromLink', () => {
  it('übernimmt Name, Personalnummer, Stelle und Stellenanteil und setzt den Grund', () => {
    expect(departureFromLink(link({ fte: 0.6 }), 'retirement')).toEqual({
      oldNodeId: 'P001',
      name: 'Person A',
      personnelNumber: 'a001',
      fte: 0.6,
      reason: 'retirement',
    })
  })

  it('erfasst einen Kopf ohne Namen (die Matrix zeigt die Personalnummer) ohne Namen und trägt die gekürzte Anmerkung ein', () => {
    expect(departureFromLink(link({ name: 'a001' }), 'other', '  Note A  ')).toEqual({
      oldNodeId: 'P001',
      name: '',
      personnelNumber: 'a001',
      fte: 1,
      reason: 'other',
      note: 'Note A',
    })
  })

  it('lässt ohne Personalnummer das Feld weg und behält den Namen', () => {
    const { personnelNumber: _, ...withoutNumber } = link()
    expect(departureFromLink(withoutNumber, 'resignation')).not.toHaveProperty('personnelNumber')
  })
})

describe('departureCandidates', () => {
  const { reconciliation } = cockpitFixture('de')
  const links = reconciliation.persons.links

  it('schlägt ohne Suchbegriff die Köpfe ohne Zuordnung vor', () => {
    const result = departureCandidates(links, '  ', 8)
    expect(result.suggestions).toBe(true)
    expect(result.items.map((entry) => entry.name)).toEqual(['Person K'])
    expect(result.total).toBe(1)
  })

  it('sucht mit Suchbegriff in allen Köpfen außer den bereits Ausgeschiedenen', () => {
    // Person I ist bereits ausgeschieden (Personalnummer a009): Sie lässt sich nicht noch einmal erfassen.
    expect(filterLinks(links, 'departed', 'a009')).toHaveLength(1)
    expect(departureCandidates(links, 'a009', 8).total).toBe(0)
    const result = departureCandidates(links, 'unit a', 3)
    expect(result.suggestions).toBe(false)
    expect(result.items).toHaveLength(3)
    // Alle außer dem ausgeschiedenen Kopf (Person I): 12 Treffer, begrenzt auf 3 Zeilen
    expect(result.total).toBe(12)
  })
})

describe('postingOrder', () => {
  it('stellt die Pflichtfälle vor die durch Vorschläge gedeckten Stellen und behält je Gruppe die Reihenfolge', () => {
    const { buyer } = cockpitFixture('de')
    const monitor = buildPostingMonitor(cockpitFixture('de').input.buyer!.soll)
    expect(buyer).not.toBeNull()
    expect(monitor.cases.map((entry) => entry.nodeId)).toEqual(['B011', 'B020', 'B030'])
    expect(postingOrder([...monitor.cases].reverse()).map((entry) => [entry.nodeId, entry.covered])).toEqual([
      ['B020', false],
      ['B011', false],
      ['B030', true],
    ])
  })
})
