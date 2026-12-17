import { describe, expect, it } from 'vitest'
import { SAMPLE_HYBRID_BANK } from '../sampleData.ts'
import { analyzeDiff } from './betrvg.ts'
import { COCKPIT_SUMMARY_LABELS, COCKPIT_TITLES, assembleCockpitData, type CockpitDocumentData } from './cockpitDocument.ts'
import { bankEntity, cockpitInput, plainInput } from './cockpitTestData.ts'
import {
  DOCUMENT_TEXT,
  SECTION_TITLES,
  TOM_COLUMNS,
  TOM_SECTION_TITLE,
  buildMeetingDocument,
  governanceIntroText,
  hasTomTsa,
  sectionTitles,
  tomColumns,
  tomIntroText,
  tomUnbalancedText,
} from './meetingDocument.ts'
import { summaryRows } from './pptxContent.ts'
import { IST, META, buildSoll } from './testScenario.ts'
import { tomAlert } from './tom.ts'

const BANK_COCKPIT = COCKPIT_TITLES.bank
const BUYER_COCKPIT = COCKPIT_TITLES.buyer

describe('sectionTitles', () => {
  it('lässt ohne TOM und Cockpit Nummerierung und Wortlaut wie bisher', () => {
    expect(sectionTitles(false)).toMatchObject({ tree: SECTION_TITLES.tree, notes: SECTION_TITLES.notes })
    expect(sectionTitles(false, false).tree).toBe('7. Organisationsstruktur (SOLL-Zustand)')
    expect(sectionTitles(false, false).notes).toBe('8. Notizen aus der BR-Sitzung')
    expect(sectionTitles(false).tom).toBe(TOM_SECTION_TITLE)
  })

  it.each([
    [false, false, '7', '7', '7. Organisationsstruktur', '8. Notizen'],
    [true, false, '7', '8', '8. Organisationsstruktur', '9. Notizen'],
    [false, true, '7', '7', '8. Organisationsstruktur', '9. Notizen'],
    [true, true, '7', '8', '9. Organisationsstruktur', '10. Notizen'],
  ] as const)(
    'nummeriert dynamisch: TOM %s, Cockpit %s → TOM %s, Cockpit %s, Organigramm „%s“, Notizen „%s“',
    (withTom, withCockpit, tomNumber, cockpitNumber, tree, notes) => {
      const titles = sectionTitles(withTom, withCockpit)

      expect(titles.tom.startsWith(`${tomNumber}. TOM- und FTE-Bilanz`)).toBe(true)
      expect(titles.cockpit).toBe(`${cockpitNumber}. ${BANK_COCKPIT}`)
      expect(titles.tree.startsWith(tree)).toBe(true)
      expect(titles.notes.startsWith(notes)).toBe(true)
      // Die Abschnitte 1 bis 6 bleiben unverändert.
      expect(titles.governance).toBe(SECTION_TITLES.governance)
    },
  )

  it('übernimmt für die Käufer-Niederlassung deren Überschrift und dieselbe Nummer; `true` meint die Bank SE', () => {
    expect(sectionTitles(true, 'buyer').cockpit).toBe(`8. ${BUYER_COCKPIT}`)
    expect(sectionTitles(false, 'buyer').cockpit).toBe(`7. ${BUYER_COCKPIT}`)
    expect(sectionTitles(false, 'buyer').tree).toBe(sectionTitles(false, true).tree)
    expect(sectionTitles(false, 'bank')).toEqual(sectionTitles(false, true))
  })
})

describe('buildMeetingDocument mit Cockpit', () => {
  const bank = bankEntity()
  const diff = analyzeDiff(bank.ist, bank.soll, bank.sollPool)
  const build = (options: Parameters<typeof buildMeetingDocument>[3]) =>
    buildMeetingDocument(bank.ist, bank.soll, diff, { createdAt: '2027-02-09', ...options })

  it('hängt den Abschnitt hinter den TOM-Abschnitt, nummeriert Organigramm und Notizen neu und ergänzt die Management Summary', () => {
    const cockpit = assembleCockpitData(cockpitInput('bank'))
    const document = build({ tom: bank.tom, cockpit })

    expect(document.cockpit?.title).toBe(BANK_COCKPIT)
    expect(document.titles.cockpit).toBe(`8. ${BANK_COCKPIT}`)
    expect(document.titles.tree).toBe('9. Organisationsstruktur (SOLL-Zustand)')
    expect(document.titles.notes).toBe('10. Notizen aus der BR-Sitzung')
    const row = document.summary.find(({ label }) => label === COCKPIT_SUMMARY_LABELS.bank)
    expect(row?.value).toMatch(/^Personenbilanz mit Abweichung \(1 verlorener Kopf\); TSA 3,0 FTE bis Monat 36;.* – siehe Abschnitt 8$/)
    // Die Zeile steht hinter der TOM-Bilanz, vor der Governance.
    const labels = document.summary.map(({ label }) => label)
    expect(labels.indexOf(COCKPIT_SUMMARY_LABELS.bank)).toBe(labels.indexOf('TOM- und FTE-Bilanz (Makro-Übersicht)') + 1)

    // Ohne TOM-Abschnitt folgt der Abschnitt auf Abschnitt 6
    const withoutTom = build({ cockpit })
    expect(withoutTom.tom).toBeNull()
    expect(withoutTom.titles.cockpit).toBe(`7. ${BANK_COCKPIT}`)
    expect(withoutTom.titles.tree).toBe('8. Organisationsstruktur (SOLL-Zustand)')
    expect(withoutTom.summary.find(({ label }) => label === COCKPIT_SUMMARY_LABELS.bank)?.value).toMatch(/ – siehe Abschnitt 7$/)
  })

  it('bildet für die Käufer-Niederlassung deren Abschnitt mit eigener Überschrift und Summary-Zeile', () => {
    const buyer = cockpitInput('buyer').buyer!
    const document = buildMeetingDocument(buyer.ist, buyer.soll, analyzeDiff(buyer.ist, buyer.soll), {
      createdAt: '2027-02-09',
      cockpit: assembleCockpitData(cockpitInput('buyer')),
    })

    expect(document.cockpit?.role).toBe('buyer')
    expect(document.titles.cockpit).toBe(`7. ${BUYER_COCKPIT}`)
    expect(document.summary.some(({ label }) => label === COCKPIT_SUMMARY_LABELS.buyer)).toBe(true)
  })

  it('bleibt ohne Cockpit oder ohne Anlass unverändert: kein Abschnitt, keine Zeile, dieselben Überschriften', () => {
    const without = build({ tom: bank.tom })
    for (const options of [{ tom: bank.tom, cockpit: assembleCockpitData(plainInput('bank')) }, { tom: bank.tom, cockpit: undefined }]) {
      const document = build(options)
      expect(document.cockpit).toBeNull()
      expect(document.titles).toEqual(without.titles)
      expect(document.summary).toEqual(without.summary)
    }
    expect(without.cockpit).toBeNull()
    expect(without.titles.tree).toBe('8. Organisationsstruktur (SOLL-Zustand)')
  })
})

describe('Einleitung von Abschnitt 6 in der Vorlage der Käufer-Niederlassung', () => {
  const NOTE =
    'Hinweis zur Käufer-Niederlassung: Die Prüfung beruht auf der bankinternen Kompetenzordnung der Bank SE und dient hier nur ' +
    'zur Orientierung; für die Käufer-Niederlassung gilt sie nur, soweit der Erwerber dieselben Regeln anwendet.'
  const soll = buildSoll()
  const build = (cockpit?: CockpitDocumentData) =>
    buildMeetingDocument(IST, soll, analyzeDiff(IST, soll), { meta: META, createdAt: '2027-02-09', cockpit })

  it('hängt den Hinweis (Wortlaut wie vorgegeben) an die Einleitung, solange die Cockpit-Daten die Rolle „buyer“ haben', () => {
    expect(DOCUMENT_TEXT.governanceBuyerNote).toBe(NOTE)

    expect(build(assembleCockpitData(cockpitInput('buyer'))).governanceNote).toBe(NOTE)
    // Die Rolle entscheidet, nicht der Inhalt: Auch ohne Anlass für den Cockpit-Abschnitt gehört der Hinweis zur Vorlage 2.
    const noSection = build(assembleCockpitData(plainInput('buyer')))
    expect(noSection.cockpit).toBeNull()
    expect(noSection.governanceNote).toBe(NOTE)
    expect(governanceIntroText(noSection)).toBe(`${DOCUMENT_TEXT.governanceIntro} ${NOTE}`)
  })

  it('lässt die Einleitung für die Bank SE und ohne Cockpit-Daten wie bisher', () => {
    for (const cockpit of [undefined, assembleCockpitData(cockpitInput('bank')), assembleCockpitData(plainInput('bank'))]) {
      const document = build(cockpit)
      expect(document.governanceNote).toBeNull()
      expect(governanceIntroText(document)).toBe(DOCUMENT_TEXT.governanceIntro)
    }
  })

  it('nennt Pool 2 in der Vorlage der Käufer-Niederlassung „Übergang ohne Stelle“: Dort gibt es keinen Pool 1', () => {
    expect(build(assembleCockpitData(plainInput('buyer'))).transferPoolHeading).toEqual({
      title: 'Übergang ohne Stelle (§ 613a BGB) – Zuordnung offen',
      intro: DOCUMENT_TEXT.acquirerPoolIntro,
    })
    expect(DOCUMENT_TEXT.acquirerPoolIntro).toContain('Den Stand des Übergangs und einen Widerspruch führt die Bank SE')
    for (const cockpit of [undefined, assembleCockpitData(plainInput('bank'))]) {
      expect(build(cockpit).transferPoolHeading).toEqual({
        title: DOCUMENT_TEXT.transferPoolTitle,
        intro: DOCUMENT_TEXT.transferPoolIntro,
      })
    }
  })
})

describe('TOM- und FTE-Bilanz mit TSA', () => {
  const bank = bankEntity()
  const withTsa = buildMeetingDocument(bank.ist, bank.soll, analyzeDiff(bank.ist, bank.soll, bank.sollPool), {
    tom: bank.tom,
    createdAt: '2027-02-09',
  })
  const tom = withTsa.tom!

  it('führt die Spalte „TSA-FTE“ hinter dem Verbleib, in allen Zeilen und in der Summenzeile', () => {
    expect(hasTomTsa(tom)).toBe(true)
    expect(tomColumns(tom)).toEqual([
      'Funktionsblock',
      'IST-FTE',
      'Verbleib Bank SE',
      'TSA-FTE',
      'Übergang § 613a',
      'Netto-Abbau',
      'Aufbau',
      'Begründung',
    ])
    expect(tom.rows.map((row) => [row.keepFte, row.tsaFte, row.transferFte])).toEqual([
      ['2,0', '2,0', '1,0'],
      ['1,0', '1,0', '2,0'],
    ])
    expect(tom.total).toMatchObject({ keepFte: '3,0', tsaFte: '3,0', transferFte: '3,0', cutFte: '2,0' })
  })

  it('stimmt mit den Folien überein: Zeile der Management Summary mit „TSA-FTE“ und derselbe Hinweis zu Sozialplan und TSA', () => {
    const line = withTsa.summary.find(({ label }) => label.startsWith('TOM'))!.value
    expect(line).toBe('IST 11,0 FTE → Verbleib Bank SE 3,0, TSA-FTE 3,0, Übergang § 613a 3,0, Abbau 2,0 – siehe Abschnitt 7')
    const slide = summaryRows(withTsa, 'de').find(({ value }) => value.startsWith('IST 11,0 FTE'))!.value
    expect(slide.split(' – ')[0]).toBe(line.split(' – ')[0])

    const alert = tomAlert(tom.summary)!
    expect(tom.alert).toEqual({ title: alert.title, detail: alert.detail })
    expect(tom.alert?.detail).toContain(
      'Von den Verbleib-FTE sind 3,0 FTE nur befristet für das TSA gebunden; danach entfällt der Bedarf (Stranded Capacity).',
    )
  })

  it('nennt in Einleitung und Liste der nicht zugeordneten Funktionsblöcke auch das TSA', () => {
    expect(tomIntroText(tom)).toBe(DOCUMENT_TEXT.tomIntroTsa)
    expect(tomIntroText(tom)).toContain('für das TSA (Übergangsdienstleistungsvertrag) befristet gebunden')
    expect(tomUnbalancedText(tom)).toBe(
      'Nicht vollständig zugeordnet (Verbleib, TSA-FTE, Übergang und Abbau entsprechen nicht dem IST-FTE)',
    )
    const open = bank.tom.map((capability) => (capability.id === 'CAP01' ? { ...capability, sollCutFte: 0 } : capability))
    const unbalanced = buildMeetingDocument(bank.ist, bank.soll, analyzeDiff(bank.ist, bank.soll), { tom: open }).tom!
    expect(unbalanced.unbalanced).toEqual(['IT-Betrieb'])
  })

  it('bleibt ohne TSA-Kapazität wie bisher: sieben Spalten, keine Zeilenangabe, die bisherigen Texte', () => {
    const { ist, tom: capabilities } = SAMPLE_HYBRID_BANK
    const plain = buildMeetingDocument(ist, ist, analyzeDiff(ist, ist), { tom: capabilities, createdAt: '2027-02-09' }).tom!

    expect(hasTomTsa(plain)).toBe(false)
    expect(tomColumns(plain)).toBe(TOM_COLUMNS)
    for (const row of [...plain.rows, plain.total]) expect(row).not.toHaveProperty('tsaFte')
    expect(tomIntroText(plain)).toBe(DOCUMENT_TEXT.tomIntro)
    expect(tomUnbalancedText(plain)).toBe(DOCUMENT_TEXT.tomUnbalanced)
  })
})
