import { describe, expect, it } from 'vitest'
import { SAMPLE_HYBRID_BANK, SAMPLE_PART_TIME_BANK } from '../sampleData.ts'
import type { MeetingMeta, OrgTree, PoolPerson, TomCapability } from '../types.ts'
import { analyzeDiff } from './betrvg.ts'
import { agendaLabel, buildMeetingDocument, type LabeledValue, type MeetingDocument } from './meetingDocument.ts'
import { agendaLabelFor, metaLine, subjectFor, summaryRows, tomAlertFor, tomSection } from './pptxContent.ts'
import { IST, META, buildSoll } from './testScenario.ts'
import { applyTomToSoll, tomAlert } from './tom.ts'
import { addNode, updateNode } from './treeEdit.ts'

function documentFor(
  ist: OrgTree,
  soll: OrgTree,
  { pool = [], tom, meta = META }: { pool?: readonly PoolPerson[]; tom?: readonly TomCapability[]; meta?: MeetingMeta } = {},
): MeetingDocument {
  return buildMeetingDocument(ist, soll, analyzeDiff(ist, soll, pool), { meta, createdAt: '2026-12-05', tom })
}

const withObs = addNode(buildSoll(), 'P002', 'P008', {
  name: 'Gregor Exempel',
  title: 'Referent Regulatorik',
  grade: 10,
  location: 'SBR',
  department: '',
  isInternal: true,
})
const partTimePlan = applyTomToSoll(SAMPLE_PART_TIME_BANK.ist, SAMPLE_PART_TIME_BANK.tom, { mode: 'preserve' })
const hybridPlan = applyTomToSoll(SAMPLE_HYBRID_BANK.ist, SAMPLE_HYBRID_BANK.tom, { mode: 'preserve' })

const plain = documentFor(IST, buildSoll())
const obs = documentFor(IST, withObs)
// David (P004) ist leitender Angestellter: Seine Versetzung ist eine Mitteilung nach § 105 BetrVG.
const executive = documentFor(updateNode(IST, 'P004', { isExecutive: true }), updateNode(buildSoll(), 'P004', { isExecutive: true }))
const partTime = documentFor(SAMPLE_PART_TIME_BANK.ist, partTimePlan.soll, {
  pool: partTimePlan.sollPool,
  tom: SAMPLE_PART_TIME_BANK.tom,
  meta: SAMPLE_PART_TIME_BANK.meta,
})
const hybrid = documentFor(SAMPLE_HYBRID_BANK.ist, hybridPlan.soll, {
  pool: hybridPlan.sollPool,
  tom: SAMPLE_HYBRID_BANK.tom,
  meta: SAMPLE_HYBRID_BANK.meta,
})

const SCENARIOS = [
  ['ohne TOM, mit Maßnahmen nach § 99 und § 93', plain],
  ['mit Konflikt zur Regelungsabrede (OBS)', obs],
  ['mit einer Mitteilung nach § 105 BetrVG (leitende Angestellte)', executive],
  ['Teilzeit-Bank mit Pool 1, Pool 2 und TOM in Köpfen', partTime],
  ['Bank mit Teilbetriebsübergang und TOM', hybrid],
] as const

const rowPairs = (rows: LabeledValue[]) => rows.map(({ label, value }) => [label, value])

describe('pptxContent: Deutsch ergibt dieselben Angaben wie die Beschlussvorlage', () => {
  it.each(SCENARIOS)('Management Summary: %s', (_name, doc) => {
    // Die Folie hat keine Abschnitte, deshalb verweist sie auf die Abschnitte der Beschlussvorlage.
    const legacy = doc.summary.map(({ label, value }) => ({ label, value: value.replace(/siehe Abschnitt (\d+)/g, 'siehe Beschlussvorlage, Abschnitt $1') }))
    expect(summaryRows(doc, 'de')).toEqual(legacy)
  })

  it.each(SCENARIOS)('TOM-Bilanz und Hinweis: %s', (_name, doc) => {
    const section = tomSection(doc, 'de')
    if (doc.tom === null) return expect(section).toBeNull()
    expect(section).toEqual({ rows: doc.tom.rows, total: doc.tom.total, alert: doc.tom.alert, unbalanced: doc.tom.unbalanced })
  })

  it.each(SCENARIOS)('Hinweis zu Betriebsänderung und Sozialplan: %s', (_name, doc) => {
    if (doc.tom === null) return
    const expected = tomAlert(doc.tom.summary)
    expect(tomAlertFor(doc.tom.summary, 'de')).toEqual(expected && { title: expected.title, detail: expected.detail })
  })

  it('Tagesordnungspunkt und Titel', () => {
    for (const agendaItem of ['4.1', ' 4.1 ', 'TOP 4.1', 'top 3', '', '5  b']) {
      const meta = { ...META, agendaItem }
      expect(agendaLabelFor(meta, 'de')).toBe(agendaLabel(meta))
    }
    expect(subjectFor(META, 'de')).toBe('Reorganisation PWM')
    expect(subjectFor({ ...META, title: '' }, 'de')).toBe('Reorganisation')
  })
})

describe('pptxContent: Englisch und Französisch', () => {
  it('übersetzt die Management Summary vollständig und lässt Zahlen und Standortkürzel stehen (Englisch)', () => {
    expect(rowPairs(summaryRows(plain, 'en'))).toEqual([
      ['Scope', '7 positions in the target state (current: 6)'],
      ['Works council jurisdiction', '5 positions at the locations FRA, DUS, HAM, ESS, HAN, MUE, BRE, ROT'],
      ['Measures requiring consent (§ 99 BetrVG)', '2 cases (1 transfer, 1 higher grading)'],
      ['New or changed vacancies (check internal posting, § 93 BetrVG)', '1'],
      ['Critical spans of control (more than 8 direct reports)', 'none'],
      ['Further review items (removals, changed positions, external staff)', 'none'],
      ['Staff reduction: retention enquiries (guideline value § 111 BetrVG)', 'none'],
      ['Internal bank governance check (competence rules, non-blocking)', '3 notes – see resolution template, section 6'],
      ['Group agreement conflict (Regelungsabrede, OBS Saarbrücken)', 'none'],
      ['Changes outside works council jurisdiction (for information only)', '1'],
    ])
  })

  it('führt Maßnahmen für leitende Angestellte als eigene Zeile statt bei den Maßnahmen nach § 99 (Englisch und Französisch)', () => {
    const en = new Map(rowPairs(summaryRows(executive, 'en')) as [string, string][])
    expect(en.get('Measures requiring consent (§ 99 BetrVG)')).toBe('1 case (1 higher grading)')
    expect(en.get('Executive employees – notification under § 105 BetrVG')).toBe('1 measure – see resolution template, section 5')

    const fr = new Map(rowPairs(summaryRows(executive, 'fr')) as [string, string][])
    expect(fr.get('Cadres dirigeants – information selon le § 105 BetrVG')).toBe('1 mesure – voir le modèle de décision, section 5')
    expect(rowPairs(summaryRows(plain, 'en')).map(([label]) => label)).not.toContain(
      'Executive employees – notification under § 105 BetrVG',
    )
  })

  it('schreibt Zahlen französisch mit Komma und übersetzt Pool, Verbleibsanfragen und TOM-Zeile (Französisch)', () => {
    const rows = new Map(rowPairs(summaryRows(partTime, 'fr')) as [string, string][])
    expect(rows.get('Pool de collaborateurs (sans poste / maintien non résolu)')).toBe(
      '5 personnes sans poste, maintien non résolu (dont 2 personnes avec transfert prévu selon le § 613a BGB) – voir le modèle de décision, section 5',
    )
    expect(rows.get('Réduction d’effectifs\u00A0: demandes de maintien (valeur indicative § 111 BetrVG)')).toBe(
      '3 demandes de maintien sur 30 – Valeur indicative non atteinte',
    )
    expect(rows.get('Bilan TOM et ETP (vue macro)')).toBe(
      'Actuel 10,0 ETP (12 têtes) → Maintien chez Bank SE 6,0, Transfert § 613a 2,0, Réduction 2,0 – voir le modèle de décision, section 7',
    )
  })

  it('schreibt die TOM-Bilanz mit der Dezimalschreibweise der Sprache und zählt Köpfe', () => {
    const english = tomSection(partTime, 'en')
    expect(english?.total).toEqual({ name: 'Total', istFte: '10.0 (12 heads)', keepFte: '6.0', transferFte: '2.0', cutFte: '2.0', newFte: '0.0', rationale: '' })
    expect(english?.rows[1].istFte).toBe('4.0 (5 heads)')
    const french = tomSection(partTime, 'fr')
    expect(french?.total.istFte).toBe('10,0 (12 têtes)')
    expect(french?.rows[0]).toMatchObject({ istFte: '1,0', keepFte: '1,0', transferFte: '0,0' })
    // Namen und Begründungen sind Eingaben der Nutzer und bleiben, wie sie sind.
    expect(french?.rows[0].name).toBe('Steuerung & Führung Zahlungsverkehr (Zahlungsverkehr, FRA)')
    expect(french?.rows[0].rationale).toBe('Die Gruppenleitung bleibt bestehen.')
  })

  it('nennt im Hinweis zu Betriebsänderung und Sozialplan die betroffenen Köpfe', () => {
    const { summary } = partTime.tom!
    expect(tomAlertFor(summary, 'en')?.detail).toContain('3 persons in reduction (2.0 FTE) and 2 persons in transfer (2.0 FTE)')
    expect(tomAlertFor(summary, 'fr')?.detail).toContain('3 personnes en réduction (2,0 ETP) et 2 personnes en transfert (2,0 ETP)')
    expect(tomAlertFor(summary, 'en')?.title).toBe('Operational change (Betriebsänderung) / social plan to be reviewed (§§ 111, 112 BetrVG, § 95 selection guidelines)')
  })

  it('gibt ohne Anlass keinen Hinweis', () => {
    expect(tomAlertFor({ ...partTime.tom!.summary, socialPlanAlert: false }, 'en')).toBeNull()
  })

  it('baut die Zeile unter dem Titel in der Sprache und mit dem Datum der Sprache', () => {
    expect(metaLine(META, 'de')).toBe('Fachbereich: COO Private Wealth Management · Sitzung: 09.12.2026 · TOP 4.1')
    expect(metaLine(META, 'en')).toBe('Business area: COO Private Wealth Management · Meeting: 09/12/2026 · Agenda item 4.1')
    expect(metaLine(META, 'fr')).toBe('Domaine\u00A0: COO Private Wealth Management · Réunion\u00A0: 09/12/2026 · Point 4.1')
    expect(metaLine({ ...META, transitionMandate: true }, 'en')).toContain('Transitional mandate (§ 21a BetrVG, up to 6 months)')
    expect(metaLine({ ...META, division: '', meetingDate: '', agendaItem: '' }, 'fr')).toBe('')
  })

  it('setzt den Vorsatz zum Tagesordnungspunkt nur, wenn die Angabe nicht schon so beginnt', () => {
    const label = (agendaItem: string, locale: 'de' | 'en' | 'fr') => agendaLabelFor({ ...META, agendaItem }, locale)
    expect([label('4.1', 'en'), label('Item 4.1', 'en'), label('TOP 4.1', 'en'), label('agenda 2', 'en')]).toEqual(['Agenda item 4.1', 'Item 4.1', 'TOP 4.1', 'agenda 2'])
    expect([label('4.1', 'fr'), label('Point 4', 'fr'), label('TOP 4.1', 'fr'), label('', 'fr')]).toEqual(['Point 4.1', 'Point 4', 'TOP 4.1', ''])
    expect(label('4.1', 'de')).toBe('TOP 4.1')
  })

  it('nennt einen Titel ohne Eingabe in der Sprache der Datei', () => {
    expect([subjectFor({ ...META, title: '' }, 'en'), subjectFor({ ...META, title: '' }, 'fr')]).toEqual(['Reorganisation', 'Réorganisation'])
    expect(subjectFor(META, 'fr')).toBe('Reorganisation PWM')
  })

  it('führt die Zeile zum Konflikt mit der Regelungsabrede mit der Zahl der Konflikte', () => {
    const row = (locale: 'de' | 'en' | 'fr') => new Map(rowPairs(summaryRows(obs, locale)) as [string, string][])
    const conflicts = obs.obsConflicts.length
    expect(conflicts).toBeGreaterThan(1)
    expect(row('de').get('Regelungsabrede-Konflikt (OBS Saarbrücken)')).toBe(`${conflicts} – siehe Sonderprüfhinweis`)
    expect(row('en').get('Group agreement conflict (Regelungsabrede, OBS Saarbrücken)')).toBe(`${conflicts} – see special review notice`)
    expect(row('fr').get('Conflit avec l’accord de groupe (Regelungsabrede, OBS Sarrebruck)')).toBe(`${conflicts} – voir le point d’attention juridique`)
  })
})

describe('pptxContent: TOM mit TSA-Kapazität', () => {
  // Zahlungsverkehr-Musterfall mit TSA: Im Inlandsblock (4,0 FTE) bleiben 2,0 FTE, 1,0 FTE sind für das TSA gebunden, 1,0 FTE fällt weg.
  const withTsaPlan = (change: Partial<TomCapability> = {}) =>
    SAMPLE_HYBRID_BANK.tom.map((capability) =>
      capability.name === 'Inlands- & SEPA-Zahlungsverkehr' ? { ...capability, sollKeepFte: 2, tsaFte: 1, ...change } : capability,
    )
  const documentWith = (tom: readonly TomCapability[]) => {
    const plan = applyTomToSoll(SAMPLE_HYBRID_BANK.ist, tom, { mode: 'preserve' })
    return documentFor(SAMPLE_HYBRID_BANK.ist, plan.soll, { pool: plan.sollPool, tom, meta: SAMPLE_HYBRID_BANK.meta })
  }
  const withTsa = documentWith(withTsaPlan())
  const tomLabel = { de: 'TOM- und FTE-Bilanz (Makro-Übersicht)', en: 'TOM and FTE balance (macro overview)', fr: 'Bilan TOM et ETP (vue macro)' } as const
  const tomLine = (doc: MeetingDocument, locale: 'de' | 'en' | 'fr') => rowPairs(summaryRows(doc, locale)).find(([label]) => label === tomLabel[locale])?.[1]
  const amount = (text: string | undefined) => Number((text ?? '').replace(',', '.'))

  it.each([
    ['de', 'IST 10,0 FTE → Verbleib Bank SE 5,0, TSA-FTE 1,0, Übergang § 613a 2,0, Abbau 2,0 – siehe Beschlussvorlage, Abschnitt 7'],
    ['en', 'Current 10.0 FTE → Remaining at Bank SE 5.0, TSA FTE 1.0, Transfer § 613a 2.0, Reduction 2.0 – see resolution template, section 7'],
    ['fr', 'Actuel 10,0 ETP → Maintien chez Bank SE 5,0, ETP TSA 1,0, Transfert § 613a 2,0, Réduction 2,0 – voir le modèle de décision, section 7'],
  ] as const)('nennt in der Zeile der Management Summary die TSA-Kapazität als eigenen Teil, sodass die Zahlen aufgehen (%s)', (locale, line) => {
    expect(tomLine(withTsa, locale)).toBe(line)
  })

  it('führt die TSA-Kapazität in jeder Zeile und in der Summe: IST = Verbleib + TSA + Übergang + Abbau', () => {
    const section = tomSection(withTsa, 'de')!
    expect(section.rows.map((row) => [row.keepFte, row.tsaFte, row.transferFte, row.cutFte])).toEqual([
      ['1,0', '0,0', '0,0', '0,0'],
      ['2,0', '1,0', '0,0', '1,0'],
      ['0,0', '0,0', '2,0', '1,0'],
      ['2,0', '0,0', '0,0', '0,0'],
    ])
    expect(section.total).toEqual({ name: 'Summe', istFte: '10,0', keepFte: '5,0', tsaFte: '1,0', transferFte: '2,0', cutFte: '2,0', newFte: '0,0', rationale: '' })
    for (const row of [...section.rows, section.total]) {
      expect(amount(row.keepFte) + amount(row.tsaFte) + amount(row.transferFte) + amount(row.cutFte), row.name).toBeCloseTo(amount(row.istFte), 6)
    }
    expect(section.unbalanced).toEqual([])
  })

  it('schreibt Zeilen und Summe mit der Dezimalschreibweise der Sprache (Englisch, Französisch)', () => {
    expect(tomSection(withTsa, 'en')?.total).toEqual({ name: 'Total', istFte: '10.0', keepFte: '5.0', tsaFte: '1.0', transferFte: '2.0', cutFte: '2.0', newFte: '0.0', rationale: '' })
    expect(tomSection(withTsa, 'fr')?.rows[1]).toMatchObject({ keepFte: '2,0', tsaFte: '1,0', cutFte: '1,0' })
  })

  it('zählt im Hinweis zu Betriebsänderung und Sozialplan die TSA-Kapazität zum Verbleib und nennt ihren befristeten Anteil', () => {
    const { summary } = withTsa.tom!
    // Deutsch wie der Hinweis der Beschlussvorlage
    const expected = tomAlert(summary)
    expect(tomAlertFor(summary, 'de')).toEqual(expected && { title: expected.title, detail: expected.detail })
    expect(tomAlertFor(summary, 'de')?.detail).toBe(
      'Den 10,0 IST-FTE stehen nur 6,0 Verbleib-FTE in Bank SE gegenüber (2,0 Abbau, 2,0 Übergang § 613a). ' +
        'Ein erzwungenes Bewerbungsverfahren ersetzt keine Sozialauswahl (§ 1 Abs. 3 KSchG). ' +
        'Von den Verbleib-FTE sind 1,0 FTE nur befristet für das TSA gebunden; danach entfällt der Bedarf (Stranded Capacity).',
    )
    expect(tomAlertFor(summary, 'en')?.detail).toBe(
      'The 10.0 current FTE are matched by only 6.0 remaining FTE at Bank SE (2.0 reduction, 2.0 transfer § 613a). ' +
        'A forced application procedure does not replace social selection (§ 1 para. 3 KSchG). ' +
        'Of the remaining FTE, 1.0 FTE are tied up only temporarily for the TSA; once it has ended, the demand ceases (stranded capacity).',
    )
    expect(tomAlertFor(summary, 'fr')?.detail).toBe(
      'Aux 10,0 ETP actuels ne correspondent que 6,0 ETP maintenus chez Bank SE (2,0 réduction, 2,0 transfert § 613a). ' +
        'Une procédure de candidature imposée ne remplace pas la sélection sociale (§ 1 al. 3 KSchG). ' +
        'Sur les ETP maintenus, 1,0 ETP ne sont mobilisés que temporairement pour le TSA\u00A0; à son terme, le besoin disparaît ' +
        '(capacité résiduelle, «\u00A0stranded capacity\u00A0»).',
    )
  })

  it('meldet einen Block, dessen Verbleib, TSA, Übergang und Abbau nicht dem IST entsprechen, als nicht bilanziert', () => {
    const section = tomSection(documentWith(withTsaPlan({ sollKeepFte: 3 })), 'de')!
    // 3,0 + 1,0 + 0,0 + 1,0 = 5,0 von 4,0 FTE
    expect(section.unbalanced).toEqual(['Inlands- & SEPA-Zahlungsverkehr'])
    expect(section.alert?.detail).toContain('Mehr zugeordnet als im IST vorhanden: 1,0 FTE.')
  })

  it('lässt ohne TSA-Kapazität alle TSA-Angaben weg, auch bei einer ausdrücklichen Angabe von 0', () => {
    const zero = documentWith(SAMPLE_HYBRID_BANK.tom.map((capability) => ({ ...capability, tsaFte: 0 })))
    for (const doc of [hybrid, partTime, zero]) {
      for (const locale of ['de', 'en', 'fr'] as const) {
        const section = tomSection(doc, locale)!
        expect([...section.rows, section.total].some((row) => 'tsaFte' in row)).toBe(false)
        expect(section.alert?.detail ?? '').not.toContain('TSA')
        expect(tomLine(doc, locale) ?? '').not.toContain('TSA')
      }
    }
    expect(tomLine(hybrid, 'de')).toBe('IST 10,0 FTE → Verbleib Bank SE 6,0, Übergang § 613a 2,0, Abbau 2,0 – siehe Beschlussvorlage, Abschnitt 7')
    expect(tomSection(zero, 'en')).toEqual(tomSection(hybrid, 'en'))
  })
})
