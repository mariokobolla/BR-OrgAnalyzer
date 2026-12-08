// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { GovernanceRuleId, OrgTree } from '../types.ts'
import { TEXTS } from '../i18n/areas/governance.ts'
import { LOCALES, type Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import {
  GOVERNANCE_RULES,
  LEVEL_MISFIT_NOTICE,
  SEVERITY_LABELS,
  checkGovernance,
  introducesLevelMisfit,
  levelMisfitNotice,
  severityLabel,
  severityPrefix,
} from './governanceCheck.ts'
import { STRUCTURE_ROLE_LABELS } from './structureRole.ts'
import { addNode, setNodeOccupants, type NodeAttributes } from './treeEdit.ts'

/**
 * Befundtexte der Prüfung gegen die Kompetenzordnung in Englisch und Französisch. Die Daten sind neutral (Namen wie „Alpha“,
 * Bezeichnungen wie „Role A“, Strukturrollen ausdrücklich gesetzt), damit in den Texten nur das Wörterbuch spricht.
 */

const BASE: NodeAttributes = { name: 'Alpha', title: 'Role A', grade: 8, location: 'FRA', department: '', isInternal: true }
const attributes = (patch: Partial<NodeAttributes> = {}): NodeAttributes => ({ ...BASE, ...patch })
const person = (name: string, title: string, patch: Partial<NodeAttributes> = {}) => attributes({ name, title, ...patch })

const ROOT: OrgTree = addNode([], null, 'P001', attributes())

/** Hängt `amount` Stellen (Beta, „Role B“) unter eine Führungskraft; `from` verschiebt die Nummerierung. */
function withReports(base: OrgTree, amount: number, patch: Partial<NodeAttributes> = {}, parent = 'P001', from = 0): OrgTree {
  let result = base
  for (let index = 0; index < amount; index++) result = addNode(result, parent, `S${from + index}`, person('Beta', 'Role B', patch))
  return result
}

/** Bereichsleitung P001 (mit Vorstand V) und je ein Beispiel für jede Rolle; `roles` setzt die Strukturrolle ausdrücklich. */
const BOARD = addNode([], null, 'V01', person('Vera', 'Role V', { structureRole: 'vorstand' }))
const WITH_DIVISION = addNode(BOARD, 'V01', 'P001', person('Alpha', 'Role A', { structureRole: 'bereichsleitung' }))
const WITH_GROUP = addNode(
  addNode(WITH_DIVISION, 'P001', 'P002', person('Beta', 'Role B', { structureRole: 'abteilungsleitung' })),
  'P002',
  'P003',
  person('Gamma', 'Role C', { structureRole: 'gruppenleitung' }),
)

/** Vier Führungsebenen ohne bekannte Strukturrolle: Die vierte wird gemeldet. */
const CHAIN_IST = addNode(
  addNode(addNode(ROOT, 'P001', 'P002', person('Beta', 'Role B')), 'P002', 'P003', person('Gamma', 'Role C')),
  'P003',
  'S9',
  person('Eta', 'Role E'),
)
const CHAIN_SOLL = addNode(addNode(CHAIN_IST, 'P003', 'P004', person('Delta', 'Role D')), 'P004', 'S10', person('Theta', 'Role F'))

const CENTRAL = addNode([], null, 'P001', attributes({ department: 'Central Services' }))
const VACANT_LEAD = addNode([], null, 'P001', attributes({ name: '' }))

const SHARED = setNodeOccupants(withReports(ROOT, 1, {}, 'P001', 0), 'S0', [
  { name: 'Beta', personnelNumber: 'n1', fte: 0.8, isInternal: true },
  { name: 'Gamma', personnelNumber: 'n2', fte: 0.6, isInternal: true },
])

interface Case {
  name: string
  rule: GovernanceRuleId
  ist: OrgTree
  soll: OrgTree
  /** Erwartete Texte der Befunde dieser Regel, in Reihenfolge */
  en: string[]
  fr: string[]
}

const ruleTexts = (ist: OrgTree, soll: OrgTree, rule: GovernanceRuleId, locale: Locale) =>
  checkGovernance(ist, soll, locale)
    .filter((finding) => finding.rule === rule)
    .map((finding) => finding.text)

const CASES: Case[] = [
  {
    name: 'mehr als 15 Mitarbeiter',
    rule: 'LEITUNGSSPANNE_KRITISCH',
    ist: withReports(ROOT, 10),
    soll: withReports(ROOT, 16),
    en: [
      'Critical span of control: P001 Alpha (Role A) manages 16 employees ' +
        '(the maximum permitted span for operational units is 15) [No. 5.2.3 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Périmètre d’encadrement critique\u00A0: P001 Alpha (Role A) encadre 16 collaborateurs ' +
        '(le périmètre maximal autorisé pour les unités opérationnelles est de 15) ' +
        '[Point 5.2.3 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'Teilzeit: Köpfe und FTE',
    rule: 'LEITUNGSSPANNE_KRITISCH',
    ist: withReports(ROOT, 10),
    soll: withReports(withReports(ROOT, 12), 4, { fte: 0.5 }, 'P001', 12),
    en: [
      'Critical span of control: P001 Alpha (Role A) manages 16 employees (14.0 FTE) ' +
        '(the maximum permitted span for operational units is 15) [No. 5.2.3 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Périmètre d’encadrement critique\u00A0: P001 Alpha (Role A) encadre 16 collaborateurs (14,0 ETP) ' +
        '(le périmètre maximal autorisé pour les unités opérationnelles est de 15) ' +
        '[Point 5.2.3 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'Zentralbereich mit mehr als 10 Mitarbeitern',
    rule: 'LEITUNGSSPANNE_ERHOEHT',
    ist: withReports(CENTRAL, 8),
    soll: withReports(CENTRAL, 12),
    en: [
      'Elevated span of control: P001 Alpha (Role A) manages 12 employees ' +
        '(the standard span is 10; in staff units and central divisions it is 5 to 10) ' +
        '[No. 5.2.3 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Périmètre d’encadrement élevé\u00A0: P001 Alpha (Role A) encadre 12 collaborateurs ' +
        '(le périmètre standard est de 10\u00A0; dans les états-majors et les divisions centrales, il est de 5 à 10) ' +
        '[Point 5.2.3 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'weniger als 5 Mitarbeiter (Mehrzahl)',
    rule: 'LEITUNGSSPANNE_GERING',
    ist: withReports(ROOT, 7),
    soll: withReports(ROOT, 3),
    en: [
      'Low span of control: P001 Alpha (Role A) manages only 3 employees ' +
        '(the minimum span is normally 5 employees, except for specialist and staff units) ' +
        '[No. 5.2.3 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Périmètre d’encadrement faible\u00A0: P001 Alpha (Role A) n’encadre que 3 collaborateurs ' +
        '(le périmètre minimal est en principe de 5 collaborateurs, sauf pour les unités de spécialistes et d’état-major) ' +
        '[Point 5.2.3 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'genau ein Mitarbeiter (Einzahl)',
    rule: 'LEITUNGSSPANNE_GERING',
    ist: withReports(ROOT, 7),
    soll: withReports(ROOT, 1),
    en: [
      'Low span of control: P001 Alpha (Role A) manages only 1 employee ' +
        '(the minimum span is normally 5 employees, except for specialist and staff units) ' +
        '[No. 5.2.3 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Périmètre d’encadrement faible\u00A0: P001 Alpha (Role A) n’encadre que 1 collaborateur ' +
        '(le périmètre minimal est en principe de 5 collaborateurs, sauf pour les unités de spécialistes et d’état-major) ' +
        '[Point 5.2.3 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'Teilzeit bei geringer Spanne',
    rule: 'LEITUNGSSPANNE_GERING',
    ist: withReports(ROOT, 7),
    soll: withReports(ROOT, 3, { fte: 0.5 }),
    en: [
      'Low span of control: P001 Alpha (Role A) manages only 3 employees (1.5 FTE) ' +
        '(the minimum span is normally 5 employees, except for specialist and staff units) ' +
        '[No. 5.2.3 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Périmètre d’encadrement faible\u00A0: P001 Alpha (Role A) n’encadre que 3 collaborateurs (1,5 ETP) ' +
        '(le périmètre minimal est en principe de 5 collaborateurs, sauf pour les unités de spécialistes et d’état-major) ' +
        '[Point 5.2.3 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'vakante Führungsstelle: „vacant“ statt „vakant“',
    rule: 'LEITUNGSSPANNE_GERING',
    ist: withReports(VACANT_LEAD, 7),
    soll: withReports(VACANT_LEAD, 3),
    en: [
      'Low span of control: P001 Role A (vacant) manages only 3 employees ' +
        '(the minimum span is normally 5 employees, except for specialist and staff units) ' +
        '[No. 5.2.3 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Périmètre d’encadrement faible\u00A0: P001 Role A (vacant) n’encadre que 3 collaborateurs ' +
        '(le périmètre minimal est en principe de 5 collaborateurs, sauf pour les unités de spécialistes et d’état-major) ' +
        '[Point 5.2.3 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'vierte Führungsebene',
    rule: 'FUEHRUNGSEBENEN',
    ist: CHAIN_IST,
    soll: CHAIN_SOLL,
    en: [
      'Too many management levels: position P004 Delta (Role D) is at level 4 below the Management Board ' +
        '(a maximum of 3 disciplinary and functional management levels is permitted) ' +
        '[No. 5.2.1 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Trop de niveaux de direction\u00A0: le poste P004 Delta (Role D) se situe au niveau 4 sous le Directoire ' +
        '(au maximum 3 niveaux de direction hiérarchiques et fonctionnels sont autorisés) ' +
        '[Point 5.2.1 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'Teamleitung führt Stellen',
    rule: 'BERICHTSLINIE_TEAMLEITUNG',
    ist: addNode(ROOT, 'P001', 'P002', person('Beta', 'Role B', { structureRole: 'teamleitung' })),
    soll: addNode(
      addNode(ROOT, 'P001', 'P002', person('Beta', 'Role B', { structureRole: 'teamleitung' })),
      'P002',
      'P003',
      person('Gamma', 'Role C'),
    ),
    en: [
      'Team / Section Lead (P002 Beta) manages positions in the org chart. ' +
        'According to the Competence Regulations (Kompetenzordnung), team leadership is limited to purely functional ' +
        'coordination without disciplinary responsibility for staff ' +
        '[Nos. 5.2.1 & 5.2.5 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Responsable d’équipe / de domaine (P002 Beta) encadre des postes dans l’organigramme. ' +
        'Selon le règlement des compétences (Kompetenzordnung), la direction d’équipe se limite à la coordination ' +
        'purement fonctionnelle, sans responsabilité hiérarchique envers le personnel ' +
        '[Points 5.2.1 et 5.2.5 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'Berichtslinie gleicher Führungsstufe',
    rule: 'BERICHTSLINIE_GLEICHE_STUFE',
    ist: WITH_GROUP,
    soll: addNode(WITH_GROUP, 'P003', 'P004', person('Delta', 'Role D', { structureRole: 'gruppenleitung' })),
    en: ['Impermissible reporting line at the same management level (P004 Delta -> P003 Gamma) [No. 5.2.4 Competence Regulations (Kompetenzordnung)].'],
    fr: [
      'Ligne hiérarchique inadmissible au même niveau de direction (P004 Delta -> P003 Gamma) ' +
        '[Point 5.2.4 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'Fachstruktur führt Stellen',
    rule: 'BERICHTSLINIE_FACHSTRUKTUR',
    ist: addNode(ROOT, 'P001', 'P002', person('Beta', 'Role B', { structureRole: 'fachstruktur' })),
    soll: addNode(
      addNode(ROOT, 'P001', 'P002', person('Beta', 'Role B', { structureRole: 'fachstruktur' })),
      'P002',
      'P003',
      person('Gamma', 'Role C'),
    ),
    en: [
      'Specialist-track position (P002 Beta) must not have an instruction or reporting line running downwards ' +
        '[No. 5.2.4 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Un poste de la filière d’expertise (P002 Beta) ne doit comporter aucune ligne d’instruction ni de reporting vers le bas ' +
        '[Point 5.2.4 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'falsche Hierarchiereihenfolge',
    rule: 'BERICHTSLINIE_REIHENFOLGE',
    ist: WITH_GROUP,
    soll: addNode(WITH_GROUP, 'P003', 'P004', person('Delta', 'Role D', { structureRole: 'abteilungsleitung' })),
    en: [
      'Wrong hierarchy order: Department Head (P004 Delta) reports to Group Head (P003 Gamma) ' +
        '(management levels: 1. Division Head, 2. Department Head, 3. Group Head) ' +
        '[No. 5.2.1 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Ordre hiérarchique incorrect\u00A0: le poste P004 Delta (Direction de département) relève du poste P003 Gamma ' +
        '(Direction de groupe) (niveaux de direction\u00A0: 1. Direction de division, 2. Direction de département, ' +
        '3. Direction de groupe) [Point 5.2.1 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'übersprungene Ebene unter dem Vorstand und unter der Bereichsleitung',
    rule: 'BERICHTSLINIE_EBENE',
    ist: WITH_DIVISION,
    soll: addNode(
      addNode(WITH_DIVISION, 'V01', 'P005', person('Epsilon', 'Role E', { structureRole: 'abteilungsleitung' })),
      'P001',
      'P006',
      person('', 'Role F', { structureRole: 'teamleitung' }),
    ),
    en: [
      'Mismatched hierarchy level: P006 (vacant) (role: Team Lead) cannot be placed directly under a Division Head ' +
        '(expected level: Department Head) [No. 5.2.1 Competence Regulations (Kompetenzordnung)].',
      'Mismatched hierarchy level: P005 Epsilon (role: Department Head) cannot be placed directly under a Management Board member ' +
        '(expected level: Division Head) [No. 5.2.1 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Niveau hiérarchique inadapté\u00A0: le poste P006 (vacant) (rôle\u00A0: Responsable d’équipe) ne peut pas être rattaché ' +
        'directement à une direction de division (niveau attendu\u00A0: Direction de département) ' +
        '[Point 5.2.1 du règlement des compétences (Kompetenzordnung)].',
      'Niveau hiérarchique inadapté\u00A0: le poste P005 Epsilon (rôle\u00A0: Direction de département) ne peut pas être rattaché ' +
        'directement à un membre du Directoire (niveau attendu\u00A0: Direction de division) ' +
        '[Point 5.2.1 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'Überbelegung einer Stelle (80 % + 60 %)',
    rule: 'STELLENKAPAZITAET',
    ist: withReports(ROOT, 1),
    soll: SHARED,
    en: [
      'Position capacity exceeded: S0 Beta / Gamma (Role B) is occupied at 1.4 FTE (140%). Maximum capacity is 1.0 FTE ' +
        '[No. 6 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Capacité du poste dépassée\u00A0: S0 Beta / Gamma (Role B) est occupé à 1,4 ETP (140\u00A0%). La capacité maximale est de 1,0 ETP ' +
        '[Point 6 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'neue AT-Stelle',
    rule: 'GRADING_COMMITTEE',
    ist: ROOT,
    soll: addNode(ROOT, 'P001', 'P002', person('Beta', 'Role B', { grade: 10 })),
    en: [
      'Grading Committee required: when the AT position (outside the collective pay scale) P002 Beta (Role B) is changed or newly created, ' +
        'the Grading Committee must be involved ' +
        '[No. 5.1 para. 10 Competence Regulations (Kompetenzordnung) & works agreement on grading (BV Grading)].',
    ],
    fr: [
      'Grading Committee requis\u00A0: en cas de modification ou de création du poste AT (hors convention collective) ' +
        'P002 Beta (Role B), le Grading Committee doit impérativement être associé ' +
        '[Point 5.1 al. 10 du règlement des compétences (Kompetenzordnung) et accord d’entreprise sur le grading (BV Grading)].',
    ],
  },
  {
    name: 'eine Planstelle mehr (Einzahl)',
    rule: 'PLANSTELLENMEHRUNG',
    ist: ROOT,
    soll: withReports(ROOT, 1),
    en: [
      'Increase in authorised positions (+1 position): requires the approval of both the HR Board member and the responsible Board member ' +
        '[No. 5.1 para. 3 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Augmentation des postes budgétés (+1 poste)\u00A0: l’approbation du membre du Directoire chargé des ressources humaines ' +
        'et du membre du Directoire compétent est obligatoire [Point 5.1 al. 3 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'sechs Planstellen mehr (Mehrzahl) und wesentliche Reorganisation',
    rule: 'PLANSTELLENMEHRUNG',
    ist: ROOT,
    soll: withReports(ROOT, 6),
    en: [
      'Increase in authorised positions (+6 positions): requires the approval of both the HR Board member and the responsible Board member ' +
        '[No. 5.1 para. 3 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Augmentation des postes budgétés (+6 postes)\u00A0: l’approbation du membre du Directoire chargé des ressources humaines ' +
        'et du membre du Directoire compétent est obligatoire [Point 5.1 al. 3 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
  {
    name: 'mehr als fünf betroffene Stellen',
    rule: 'MARISK',
    ist: ROOT,
    soll: withReports(ROOT, 6),
    en: [
      'MaRisk AT 8.2 review obligation: a material reorganisation requires an analysis of the control intensity involving ' +
        'Compliance, Risk Controlling, Credit Risk Management and Audit [No. 5.1 para. 5 Competence Regulations (Kompetenzordnung)].',
    ],
    fr: [
      'Obligation d’examen MaRisk AT 8.2\u00A0: une réorganisation substantielle exige une analyse de l’intensité des contrôles ' +
        'avec la participation de la Compliance, du contrôle des risques, du Credit Risk Management et de l’audit interne ' +
        '[Point 5.1 al. 5 du règlement des compétences (Kompetenzordnung)].',
    ],
  },
]

describe('checkGovernance: Befundtexte in Englisch und Französisch', () => {
  describe.each(CASES)('$rule: $name', ({ rule, ist, soll, en, fr }) => {
    it('nennt den englischen Text mit der englischen Fundstelle', () => {
      expect(ruleTexts(ist, soll, rule, 'en')).toEqual(en)
    })

    it('nennt den französischen Text mit der französischen Fundstelle und geschützten Leerzeichen', () => {
      expect(ruleTexts(ist, soll, rule, 'fr')).toEqual(fr)
    })

    it('findet in jeder Sprache dieselben Befunde, nur die Texte unterscheiden sich', () => {
      const structure = (locale: Locale) =>
        checkGovernance(ist, soll, locale).map(({ rule: id, severity, nodeIds, brRelevant, source }) => ({
          id,
          severity,
          nodeIds,
          brRelevant,
          source: source.length > 0,
        }))
      expect(structure('en')).toEqual(structure('de'))
      expect(structure('fr')).toEqual(structure('de'))
    })
  })

  it('deckt alle 13 Regeln ab', () => {
    const covered = new Set(CASES.map((entry) => entry.rule))
    expect([...covered].sort()).toEqual(Object.keys(GOVERNANCE_RULES).sort())
    expect(covered.size).toBe(13)
  })

  it('hängt jedem Befund die Fundstelle der Sprache an und führt sie auch im Feld „source“', () => {
    for (const { ist, soll } of CASES) {
      for (const locale of LOCALES) {
        for (const finding of checkGovernance(ist, soll, locale)) {
          expect(finding.source).toBe(TEXTS[locale].sources[finding.rule])
          expect(finding.text.endsWith(` [${finding.source}].`)).toBe(true)
        }
      }
    }
  })

  it('liefert ohne Sprache oder mit „de“ unverändert die deutschen Texte der Beschlussvorlage', () => {
    for (const { ist, soll, rule } of CASES) {
      expect(checkGovernance(ist, soll)).toEqual(checkGovernance(ist, soll, 'de'))
      for (const finding of checkGovernance(ist, soll).filter((entry) => entry.rule === rule)) {
        expect(finding.source).toBe(GOVERNANCE_RULES[rule].source)
        expect(finding.text).toMatch(/\[Ziff\. [^\]]+\]\.$/)
      }
    }
  })

  it('enthält in Englisch und Französisch keinen deutschen Text, nur Nutzerdaten und Fachbegriffe in Klammern', () => {
    for (const locale of ['en', 'fr'] as const) {
      const container = document.createElement('div')
      container.textContent = CASES.flatMap(({ ist, soll }) => checkGovernance(ist, soll, locale).map((finding) => finding.text)).join('\n')
      expect(container.textContent.length).toBeGreaterThan(2000)
      expectNoGerman(container, locale)
    }
  })

  it('beweist mit dem deutschen Gegenstück, dass die Prüfung auf deutsche Textbausteine nicht blind ist', () => {
    const container = document.createElement('div')
    container.textContent = CASES.flatMap(({ ist, soll }) => checkGovernance(ist, soll).map((finding) => finding.text)).join('\n')
    expect(countGermanFragments(container)).toBeGreaterThan(5)
  })
})

describe('Gewicht der Befunde und Rückmeldung zur Strukturrolle', () => {
  it('nennt „Warnung“ und „Hinweis“ in der Sprache, Deutsch gleicht SEVERITY_LABELS', () => {
    expect(severityLabel('warning')).toBe(SEVERITY_LABELS.warning)
    expect(severityLabel('info')).toBe(SEVERITY_LABELS.info)
    expect(LOCALES.map((locale) => severityLabel('warning', locale))).toEqual(['Warnung', 'Warning', 'Avertissement'])
    expect(LOCALES.map((locale) => severityLabel('info', locale))).toEqual(['Hinweis', 'Note', 'Remarque'])
  })

  it('setzt den Doppelpunkt hinter das Gewicht, im Französischen mit geschütztem Leerzeichen davor', () => {
    expect(LOCALES.map((locale) => severityPrefix('warning', locale))).toEqual(['Warnung:', 'Warning:', 'Avertissement\u00A0:'])
    expect(severityPrefix('info')).toBe(`${SEVERITY_LABELS.info}:`)
  })

  it('gibt die Rückmeldung zur unpassenden Strukturrolle in der Sprache aus, Deutsch gleicht LEVEL_MISFIT_NOTICE', () => {
    expect(levelMisfitNotice()).toBe(LEVEL_MISFIT_NOTICE)
    expect(levelMisfitNotice('en')).toBe(
      'Note: the structure role does not match the new management level – adjust it in the dialog if necessary or review it as a governance violation.',
    )
    expect(levelMisfitNotice('fr')).toBe(
      'Remarque\u00A0: le rôle structurel ne correspond pas au nouveau niveau de direction – adaptez-le si nécessaire dans la boîte de dialogue ou examinez-le comme un manquement à la gouvernance.',
    )
  })

  it('lässt die Erkennung unpassender Rollen von der Sprache unberührt', () => {
    const soll = addNode(WITH_DIVISION, 'V01', 'P005', person('Epsilon', 'Role E', { structureRole: 'abteilungsleitung' }))
    expect(introducesLevelMisfit(WITH_DIVISION, WITH_DIVISION, soll)).toBe(true)
    expect(introducesLevelMisfit(WITH_DIVISION, WITH_DIVISION, WITH_DIVISION)).toBe(false)
  })
})

describe('Wörterbuch der Prüfung gegen die Kompetenzordnung', () => {
  it('führt die deutschen Fundstellen und Rollen unverändert', () => {
    for (const rule of Object.keys(GOVERNANCE_RULES) as GovernanceRuleId[]) {
      expect(GOVERNANCE_RULES[rule].source).toBe(TEXTS.de.sources[rule])
    }
    expect(TEXTS.de.roles).toEqual(STRUCTURE_ROLE_LABELS)
  })

  it('führt die Strukturrollen wie das Wörterbuch der Oberfläche (Phase 1)', () => {
    expect(TEXTS.en.roles).toEqual(MESSAGES.en.structureRoles)
    expect(TEXTS.fr.roles).toEqual(MESSAGES.fr.structureRoles)
  })

  it('übersetzt die Fundstellen aller Regeln, ohne Ziffern und Absätze zu verändern', () => {
    const numbers = (text: string) => text.match(/\d+(?:\.\d+)*/g)
    for (const rule of Object.keys(GOVERNANCE_RULES) as GovernanceRuleId[]) {
      expect(numbers(TEXTS.en.sources[rule]), rule).toEqual(numbers(TEXTS.de.sources[rule]))
      expect(numbers(TEXTS.fr.sources[rule]), rule).toEqual(numbers(TEXTS.de.sources[rule]))
    }
  })
})
