// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { OrgTree } from '../types.ts'
import { LOCALES, type Locale } from '../i18n/locale.ts'
import { slideTextsFor } from '../i18n/pptx/index.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import {
  OBS_CONFLICT_LABEL,
  OBS_NOTICE_TEXT,
  OBS_NOTICE_TITLE,
  OBS_SOURCES,
  analyzeObsConflicts,
  obsConflictLabel,
  obsNoticeText,
  obsNoticeTitle,
  obsSources,
} from './governance.ts'
import { addNode, type NodeAttributes } from './treeEdit.ts'

/**
 * Texte zur Regelungsabrede mit der OBS in Englisch und Französisch. Die Daten sind neutral (Namen wie „Alpha“,
 * Bezeichnungen wie „Role A“), damit in den Texten nur das Wörterbuch spricht.
 */

const BASE: NodeAttributes = { name: 'Alpha', title: 'Role A', grade: 8, location: 'FRA', department: '', isInternal: true }
const attributes = (patch: Partial<NodeAttributes>): NodeAttributes => ({ ...BASE, ...patch })

const BANK: OrgTree = addNode(
  addNode([], null, 'P001', attributes({})),
  'P001',
  'P002',
  attributes({ name: 'Beta', title: 'Role B', location: 'DUS' }),
)

/** Eine OBS-Stelle unter der Abteilung der Bank: Eingliederung (Ziff. 1 b) und Weisungslinie (Ziff. 1 a). */
const WITH_OBS = addNode(BANK, 'P002', 'P003', attributes({ name: 'Gamma', title: 'Role C', location: 'SBR' }))

/** OBS-Abteilung mitten in der Bank: Linien in beide Richtungen, dazu eine vakante OBS-Stelle. */
const MIXED = addNode(
  addNode(
    addNode(addNode([], null, 'P001', attributes({})), 'P001', 'P002', attributes({ name: 'Gamma', title: 'Role C', location: 'SBR' })),
    'P002',
    'P003',
    attributes({ name: 'Delta', title: 'Role D', location: 'HAM' }),
  ),
  'P001',
  'P004',
  attributes({ name: '', title: 'Role E', location: 'SBR' }),
)

const AGREEMENT = {
  en: 'Group agreement (Regelungsabrede; matrix and instruction ban)',
  fr: 'Accord de groupe (Regelungsabrede\u00A0; interdiction de matrice et d’instruction)',
}

const EXPECTED = {
  en: {
    integrationTitle: 'P003 Gamma: integration into the Bank SE org chart',
    integrationText:
      '🚨 Impermissible cross-company integration: position P003 Gamma from Saarbrücken (OBS) must not be shown in the Bank SE org chart ' +
      `[no. 1 b) ${AGREEMENT.en}].`,
    lineTitle: 'Reporting line P002 → P003',
    lineText:
      '🚨 Breach of the instruction ban / matrix ban: reporting line between P002 (DUS) and P003 (SBR) is not permitted. ' +
      'There is no matrix organisation; functional and disciplinary instructions across company boundaries are not permitted ' +
      `[no. 1 a) ${AGREEMENT.en}].`,
    integrationSource: `${AGREEMENT.en}, no. 1 b)`,
    lineSource: `${AGREEMENT.en}, no. 1 a)`,
    label: 'Group agreement conflict (Regelungsabrede, OBS Saarbrücken)',
    vacantTitle: 'P004 (vacant): integration into the Bank SE org chart',
  },
  fr: {
    integrationTitle: 'P003 Gamma\u00A0: intégration dans l’organigramme de Bank SE',
    integrationText:
      '🚨 Intégration inter-sociétés inadmissible\u00A0: le poste P003 Gamma de Sarrebruck (OBS) ne doit pas figurer dans l’organigramme de Bank SE ' +
      `[point 1 b) ${AGREEMENT.fr}].`,
    lineTitle: 'Ligne hiérarchique P002 → P003',
    lineText:
      '🚨 Violation de l’interdiction d’instruction / de matrice\u00A0: la ligne hiérarchique entre P002 (DUS) et P003 (SBR) est inadmissible. ' +
      'Il n’existe pas d’organisation matricielle\u00A0; les instructions fonctionnelles et hiérarchiques entre sociétés distinctes ' +
      `sont inadmissibles [point 1 a) ${AGREEMENT.fr}].`,
    integrationSource: `${AGREEMENT.fr}, point 1 b)`,
    lineSource: `${AGREEMENT.fr}, point 1 a)`,
    label: 'Conflit avec l’accord de groupe (Regelungsabrede, OBS Sarrebruck)',
    vacantTitle: 'P004 (vacant)\u00A0: intégration dans l’organigramme de Bank SE',
  },
} as const

describe('analyzeObsConflicts: Alarmtexte in Englisch und Französisch', () => {
  it.each(['en', 'fr'] as const)('meldet Eingliederung und Weisungslinie mit Titel, Text und Fundstelle (%s)', (locale) => {
    const expected = EXPECTED[locale]
    expect(analyzeObsConflicts(WITH_OBS, locale)).toEqual([
      {
        rule: 'OBS_EINGLIEDERUNG',
        nodeIds: ['P003'],
        brRelevant: true,
        title: expected.integrationTitle,
        text: expected.integrationText,
        source: expected.integrationSource,
      },
      {
        rule: 'OBS_WEISUNGSLINIE',
        nodeIds: ['P002', 'P003'],
        brRelevant: true,
        title: expected.lineTitle,
        text: expected.lineText,
        source: expected.lineSource,
      },
    ])
  })

  it.each(['en', 'fr'] as const)('nennt eine vakante OBS-Stelle in der Sprache („vacant“) (%s)', (locale) => {
    const conflicts = analyzeObsConflicts(MIXED, locale)
    expect(conflicts.find((conflict) => conflict.nodeIds[0] === 'P004')?.title).toBe(EXPECTED[locale].vacantTitle)
  })

  it('findet in jeder Sprache dieselben Konflikte, nur Titel, Text und Fundstelle unterscheiden sich', () => {
    const structure = (locale: Locale) => analyzeObsConflicts(MIXED, locale).map(({ rule, nodeIds, brRelevant }) => ({ rule, nodeIds, brRelevant }))
    expect(structure('en')).toEqual(structure('de'))
    expect(structure('fr')).toEqual(structure('de'))
    expect(structure('de').map((conflict) => `${conflict.rule}:${conflict.nodeIds.join('>')}`)).toEqual([
      'OBS_EINGLIEDERUNG:P002',
      'OBS_EINGLIEDERUNG:P004',
      'OBS_WEISUNGSLINIE:P001>P002',
      'OBS_WEISUNGSLINIE:P002>P003',
      'OBS_WEISUNGSLINIE:P001>P004',
    ])
    for (const locale of LOCALES) {
      for (const conflict of analyzeObsConflicts(MIXED, locale)) expect(conflict.source).toBe(obsSources(locale)[conflict.rule])
    }
  })

  it('liefert ohne Sprache oder mit „de“ unverändert die deutschen Texte', () => {
    expect(analyzeObsConflicts(WITH_OBS)).toEqual(analyzeObsConflicts(WITH_OBS, 'de'))
    expect(analyzeObsConflicts(WITH_OBS).map((conflict) => conflict.source)).toEqual([OBS_SOURCES.OBS_EINGLIEDERUNG, OBS_SOURCES.OBS_WEISUNGSLINIE])
    expect(analyzeObsConflicts(WITH_OBS)[0].text).toBe(
      '🚨 Unzulässige gesellschaftsübergreifende Eingliederung: Stelle P003 Gamma aus Saarbrücken (OBS) darf nicht im Organigramm ' +
        'der Bank SE abgebildet werden [Ziff. 1 b) Konzern-Regelungsabrede (Matrix- und Weisungsverbot)].',
    )
  })
})

describe('Bezeichnung und Hinweistext des OBS-Alarms in der Sprache', () => {
  it('liefert mit „de“ (Standard) die unveränderten deutschen Konstanten', () => {
    expect(obsConflictLabel()).toBe(OBS_CONFLICT_LABEL)
    expect(obsNoticeTitle()).toBe(OBS_NOTICE_TITLE)
    expect(obsNoticeText()).toBe(OBS_NOTICE_TEXT)
    expect(obsSources()).toEqual(OBS_SOURCES)
    expect(obsConflictLabel('de')).toBe('Regelungsabrede-Konflikt (OBS Saarbrücken)')
    expect(obsNoticeTitle('de')).toBe('Rechtlicher Sonderprüfhinweis')
  })

  it.each(['en', 'fr'] as const)('nennt Bezeichnung und Fundstellen in der Sprache (%s)', (locale) => {
    expect(obsConflictLabel(locale)).toBe(EXPECTED[locale].label)
    expect(obsSources(locale)).toEqual({
      OBS_EINGLIEDERUNG: EXPECTED[locale].integrationSource,
      OBS_WEISUNGSLINIE: EXPECTED[locale].lineSource,
    })
  })

  it.each(['en', 'fr'] as const)('übernimmt Titel und Text des Warnkastens wörtlich von den Folien (%s)', (locale) => {
    const slides = slideTextsFor(locale)
    expect(obsNoticeTitle(locale)).toBe(slides.obs.title)
    expect(obsNoticeText(locale)).toBe(slides.obs.text)
    expect(obsConflictLabel(locale)).toBe(slides.summary.labels.obs)
  })

  it('enthält in Englisch und Französisch keinen deutschen Text; das deutsche Gegenstück beweist, dass die Prüfung sehen kann', () => {
    const texts = (locale: Locale) => [
      obsConflictLabel(locale),
      obsNoticeTitle(locale),
      obsNoticeText(locale),
      ...Object.values(obsSources(locale)),
      ...analyzeObsConflicts(MIXED, locale).flatMap((conflict) => [conflict.title, conflict.text, conflict.source]),
    ]
    for (const locale of ['en', 'fr'] as const) {
      const container = document.createElement('div')
      container.textContent = texts(locale).join('\n')
      expectNoGerman(container, locale)
    }
    const german = document.createElement('div')
    german.textContent = texts('de').join('\n')
    expect(countGermanFragments(german)).toBeGreaterThan(3)
  })
})
