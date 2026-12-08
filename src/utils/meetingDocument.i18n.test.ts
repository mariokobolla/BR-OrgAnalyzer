// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ConsentDecisions } from '../components/ConsentDecisions.tsx'
import { I18nContext, type I18nValue } from '../i18n/context.ts'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import type { OrgTree } from '../types.ts'
import { analyzeDiff } from './betrvg.ts'
import type { DecisionMap } from './decisions.ts'
import { buildMeetingDocument, listConsentCases, type ConsentCase } from './meetingDocument.ts'
import { addNode, moveNode, setNodeOccupants, updateNode, type NodeAttributes } from './treeEdit.ts'

/**
 * Fälle der Beschlussfassung (§ 99 BetrVG) in der Sprache der Oberfläche: Name der Stelle und Texte des Prüfpunkts (Maßnahme,
 * Zustand davor und danach). Die Daten sind neutral („Alpha“, „Role A“), damit in den Texten nur das Wörterbuch spricht. Die
 * Beschlussvorlage baut ihre Liste ohne Sprache und bleibt deutsch.
 */

const BASE: NodeAttributes = { name: 'Alpha', title: 'Role A', grade: 9, location: 'FRA', department: 'Dept X', isInternal: true }
const person = (name: string, patch: Partial<NodeAttributes> = {}): NodeAttributes => ({ ...BASE, name, ...patch })

let ist: OrgTree = addNode([], null, 'P001', person('Alpha', { grade: 14 }))
ist = addNode(ist, 'P001', 'P002', person('Beta', { title: 'Role B' }))
ist = addNode(ist, 'P001', 'P003', person('Gamma', { title: 'Role B', grade: 11 }))
ist = addNode(ist, 'P001', 'P004', person('Delta', { title: 'Role C', grade: 10 }))
// Geteilte Stelle ohne Bezeichnung: Zwei Personen teilen sich P005 (n:1)
ist = addNode(ist, 'P001', 'P005', person('Epsilon', { title: '' }))
ist = setNodeOccupants(ist, 'P005', [
  { name: 'Epsilon', personnelNumber: 'n5', fte: 0.6, isInternal: true },
  { name: 'Zeta', personnelNumber: 'n6', fte: 0.4, isInternal: true },
])
const IST: OrgTree = ist

/**
 * Höhergruppierung (P002), Rückgruppierung (P003), Versetzung zu einer anderen Führungskraft an einen anderen Standort (P004),
 * Höhergruppierung der geteilten Stelle (P005, beide Personen) und eine neue Stelle mit Besetzung (P006, Zugang).
 */
let soll = updateNode(IST, 'P002', { grade: 10 })
soll = updateNode(soll, 'P003', { grade: 9 })
soll = moveNode(soll, 'P004', 'P002')
soll = updateNode(soll, 'P004', { location: 'DUS' })
soll = updateNode(soll, 'P005', { grade: 10 })
soll = addNode(soll, 'P002', 'P006', person('Eta', { title: 'Role E' }))
const SOLL: OrgTree = soll

const DIFF = analyzeDiff(IST, SOLL)

/** Die Fälle in der Reihenfolge der Beschlussvorlage (SOLL-Baumreihenfolge) */
const KEYS = [
  'HOEHERGRUPPIERUNG|P002|beta',
  'VERSETZUNG_99|P004|delta',
  'ZUGANG_99|P006|eta',
  'RUECKGRUPPIERUNG|P003|gamma',
  'HOEHERGRUPPIERUNG|P005|epsilon',
  'HOEHERGRUPPIERUNG|P005|zeta',
]

type Fields = [label: string, measure: string, before: string, after: string]
const fieldsOf = (cases: readonly ConsentCase[]): Fields[] => cases.map((item) => [item.label, item.measure, item.before, item.after])

/** Was die Karte je Fall zeigt: Name der Stelle, Maßnahme, Zustand davor und danach */
const EXPECTED: Record<Locale, Fields[]> = {
  de: [
    ['P002 Beta (Role B)', 'Höhergruppierung', 'Grade 9', 'Grade 10'],
    [
      'P004 Delta (Role C)',
      'Versetzung',
      'Führungskraft: P001 Alpha (Role A); Standort: Frankfurt am Main (FRA)',
      'Führungskraft: P002 Beta (Role B); Standort: Düsseldorf (DUS)',
    ],
    ['P006 Eta (Role E)', 'Einstellung / Zugang', 'nicht vorhanden', 'besetzt mit Eta (Grade 9)'],
    ['P003 Gamma (Role B)', 'Rückgruppierung', 'Grade 11', 'Grade 9'],
    ['P005 Epsilon (ohne Bezeichnung)', 'Höhergruppierung', 'Grade 9', 'Grade 10'],
    ['P005 Zeta (ohne Bezeichnung)', 'Höhergruppierung', 'Grade 9', 'Grade 10'],
  ],
  en: [
    ['P002 Beta (Role B)', 'Higher grading', 'Grade 9', 'Grade 10'],
    [
      'P004 Delta (Role C)',
      'Transfer',
      'Line manager: P001 Alpha (Role A); Location: Frankfurt am Main (FRA)',
      'Line manager: P002 Beta (Role B); Location: Düsseldorf (DUS)',
    ],
    ['P006 Eta (Role E)', 'New hire / arrival', 'does not exist', 'filled by Eta (Grade 9)'],
    ['P003 Gamma (Role B)', 'Lower grading', 'Grade 11', 'Grade 9'],
    ['P005 Epsilon (untitled)', 'Higher grading', 'Grade 9', 'Grade 10'],
    ['P005 Zeta (untitled)', 'Higher grading', 'Grade 9', 'Grade 10'],
  ],
  fr: [
    ['P002 Beta (Role B)', 'Reclassement à la hausse', 'Grade 9', 'Grade 10'],
    [
      'P004 Delta (Role C)',
      'Mutation',
      'Supérieur hiérarchique\u00A0: P001 Alpha (Role A)\u00A0; Site\u00A0: Francfort-sur-le-Main (FRA)',
      'Supérieur hiérarchique\u00A0: P002 Beta (Role B)\u00A0; Site\u00A0: Düsseldorf (DUS)',
    ],
    ['P006 Eta (Role E)', 'Embauche / arrivée', 'inexistant', 'occupé par Eta (Grade 9)'],
    ['P003 Gamma (Role B)', 'Reclassement à la baisse', 'Grade 11', 'Grade 9'],
    ['P005 Epsilon (sans intitulé)', 'Reclassement à la hausse', 'Grade 9', 'Grade 10'],
    ['P005 Zeta (sans intitulé)', 'Reclassement à la hausse', 'Grade 9', 'Grade 10'],
  ],
}

/** Beschlüsse zu zwei Fällen: Verweigerung mit Gründen und Zustimmung mit Anmerkung */
const DECISIONS: DecisionMap = {
  [KEYS[0]]: { status: 'rejected', reasonNos: [2, 5], note: 'Reason text' },
  [KEYS[2]]: { status: 'approved', note: 'Comment text' },
}

/** Die Liste der Beschlussvorlage (ohne Sprache) */
const GERMAN = listConsentCases(IST, SOLL, DIFF)

describe('listConsentCases: Texte der Fälle in der Sprache der Oberfläche', () => {
  it('listet die Fälle der Beschlussvorlage mit den deutschen Texten wie bisher', () => {
    expect(GERMAN.map((item) => item.key)).toEqual(KEYS)
    expect(GERMAN.map((item) => item.number)).toEqual([1, 2, 3, 4, 5, 6])
    expect(fieldsOf(GERMAN)).toEqual(EXPECTED.de)
  })

  it('liefert auf Deutsch mit und ohne ausdrückliche Sprache dasselbe, auch mit Beschlüssen', () => {
    expect(listConsentCases(IST, SOLL, DIFF, undefined, 'de')).toEqual(GERMAN)
    expect(listConsentCases(IST, SOLL, DIFF, DECISIONS, 'de')).toEqual(listConsentCases(IST, SOLL, DIFF, DECISIONS))
  })

  it.each(['en', 'fr'] as const)('schreibt Name der Stelle, Maßnahme und Zustände auf %s, auch bei einer geteilten Stelle ohne Bezeichnung', (locale) => {
    expect(fieldsOf(listConsentCases(IST, SOLL, DIFF, undefined, locale))).toEqual(EXPECTED[locale])
  })

  it.each(['en', 'fr'] as const)('behält auf %s Nummern, Schlüssel und die Felder der Beschlussvorlage', (locale) => {
    const cases = listConsentCases(IST, SOLL, DIFF, undefined, locale)

    // Der Schlüssel eines Beschlusses hängt nicht von der Sprache ab: Beschlüsse gelten nach einem Sprachwechsel weiter.
    expect(cases.map((item) => item.key)).toEqual(KEYS)
    expect(cases.map((item) => item.number)).toEqual([1, 2, 3, 4, 5, 6])
    for (const field of ['position', 'location', 'jurisdiction'] as const) {
      expect(cases.map((item) => item[field])).toEqual(GERMAN.map((item) => item[field]))
    }
    expect(cases[1].location).toBe('FRA → DUS')
    expect(cases[0].jurisdiction).toBe('Frankfurt am Main (FRA) – BR-Zuständigkeit gegeben')
  })

  it.each(['en', 'fr'] as const)('lässt den Beschluss auf %s deutsch: Er füllt die Beschlussvorlage', (locale) => {
    const cases = listConsentCases(IST, SOLL, DIFF, DECISIONS, locale)

    expect(cases.map((item) => item.decision)).toEqual(listConsentCases(IST, SOLL, DIFF, DECISIONS).map((item) => item.decision))
    expect(cases[0].decision).toEqual({
      status: 'rejected',
      outcome: 'Zustimmung verweigert',
      refusalLabel: 'Verweigerungsgrund (§ 99 Abs. 2 Nr. 2 und 5 BetrVG)',
      refusal:
        'Nr. 2: Verstoß gegen eine Auswahlrichtlinie nach § 95 BetrVG; Nr. 5: Unterbliebene, nach § 93 BetrVG erforderliche interne Stellenausschreibung – Begründung: Reason text',
      deadline: '',
    })
  })

  it('nimmt Auslöser und Einordnung aus demselben Text wie die Maßnahme: Sie folgen der Sprache', () => {
    const transfer = (locale: Locale) => listConsentCases(IST, SOLL, DIFF, undefined, locale)[1]

    expect(GERMAN[1].reason).toBe('Disziplinarischer Führungswechsel + Standortwechsel (FRA → DUS)')
    expect(transfer('en').reason).toBe('Change of disciplinary line manager + Change of location (FRA → DUS)')
    expect(transfer('fr').reason).toBe('Changement de supérieur hiérarchique (disciplinaire) + Changement de site (FRA → DUS)')
    expect(transfer('en').assessment).not.toBe(GERMAN[1].assessment)
  })

  it('lässt die Beschlussvorlage deutsch, auch nachdem die Liste in einer anderen Sprache gebaut wurde', () => {
    listConsentCases(IST, SOLL, DIFF, DECISIONS, 'en')
    listConsentCases(IST, SOLL, DIFF, DECISIONS, 'fr')

    const document = buildMeetingDocument(IST, SOLL, DIFF, { decisions: DECISIONS })

    expect(document.consent).toEqual(listConsentCases(IST, SOLL, DIFF, DECISIONS))
    expect(fieldsOf(document.consent)).toEqual(EXPECTED.de)
  })
})

describe('ConsentDecisions mit den Fällen in der Sprache', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  /** Die Karte mit den Fällen in der Sprache, aufgeklappt wie bei der Bedienung */
  const show = (cases: readonly ConsentCase[], locale: Locale) => {
    const i18n: I18nValue = { locale, setLocale: () => undefined, t: MESSAGES[locale] }
    act(() => {
      root.render(
        createElement(I18nContext.Provider, { value: i18n }, createElement(ConsentDecisions, { cases, decisions: {}, onDecide: () => undefined })),
      )
    })
    act(() => {
      const details = container.querySelector('details')!
      details.open = true
      details.dispatchEvent(new Event('toggle'))
    })
  }

  const caseLines = () => [...container.querySelectorAll('li p')].map((line) => line.textContent)

  it.each(['en', 'fr'] as const)('zeigt die Fälle auf %s ohne deutschen Text', (locale) => {
    show(listConsentCases(IST, SOLL, DIFF, undefined, locale), locale)

    const text = MESSAGES[locale].summary.consent
    expect(caseLines()).toEqual(
      EXPECTED[locale].flatMap(([label, measure, before, after], index) => [
        `${text.caseNumber(index + 1)} ${label}`,
        text.measure(measure, before, after),
      ]),
    )
    expect([...container.querySelectorAll('select')].map((select) => select.getAttribute('aria-label'))).toEqual(
      EXPECTED[locale].map(([label], index) => text.decisionLabel(index + 1, label)),
    )
    expectNoGerman(container, locale)
  })

  it('findet deutschen Text, wenn die Fälle nicht in der Sprache gebaut sind (Gegenprobe)', () => {
    show(GERMAN, 'en')

    expect(container.textContent).toContain('Höhergruppierung')
    expect(countGermanFragments(container)).toBeGreaterThan(0)
  })

  it('zeigt auf Deutsch dieselben Zeilen wie bisher', () => {
    show(GERMAN, 'de')

    expect(caseLines().slice(0, 2)).toEqual(['Fall 1 P002 Beta (Role B)', 'Höhergruppierung: Grade 9 → Grade 10'])
    expect(countGermanFragments(container)).toBeGreaterThan(0)
  })
})
