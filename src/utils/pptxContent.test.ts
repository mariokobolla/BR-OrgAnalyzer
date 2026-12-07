import { describe, expect, it } from 'vitest'
import { SAMPLE_HYBRID_BANK, SAMPLE_PART_TIME_BANK } from '../sampleData.ts'
import type { MeetingMeta, OrgTree, PoolPerson, TomCapability } from '../types.ts'
import { analyzeDiff } from './betrvg.ts'
import { agendaLabel, buildMeetingDocument, type LabeledValue, type MeetingDocument } from './meetingDocument.ts'
import { agendaLabelFor, metaLine, subjectFor, summaryRows, tomAlertFor, tomSection } from './pptxContent.ts'
import { IST, META, buildSoll } from './testScenario.ts'
import { applyTomToSoll, tomAlert } from './tom.ts'
import { addNode } from './treeEdit.ts'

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
      ['New / vacant positions (check internal posting, § 93 BetrVG)', '1'],
      ['Critical spans of control (more than 8 direct reports)', 'none'],
      ['Further review items (removals, changed positions, external staff)', 'none'],
      ['Staff reduction: retention enquiries (guideline value § 111 BetrVG)', 'none'],
      ['Internal bank governance check (competence rules, non-blocking)', '3 notes – see resolution template, section 6'],
      ['Group agreement conflict (Regelungsabrede, OBS Saarbrücken)', 'none'],
      ['Changes outside works council jurisdiction (for information only)', '1'],
    ])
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
