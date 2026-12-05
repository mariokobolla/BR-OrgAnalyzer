import { describe, expect, it } from 'vitest'
import type { GovernanceRuleId, OrgTree } from '../types.ts'
import { GOVERNANCE_RULES, checkGovernance, countSeverities, groupGovernanceByNode } from './governanceCheck.ts'
import { parseQuickInput } from './quickInput.ts'
import { addNode, moveNode, removeNode, updateNode, type NodeAttributes } from './treeEdit.ts'

function tree(text: string): OrgTree {
  const result = parseQuickInput(text)
  expect(result.issues).toEqual([])
  return result.tree
}

/** Sachbearbeiter unterhalb der AT-Grenze: löst außer der Leitungsspanne der Führungskraft nichts aus. */
const POSITION: NodeAttributes = {
  name: 'Person',
  title: 'Sachbearbeiter',
  grade: 8,
  location: 'FRA',
  department: '',
  isInternal: true,
}

const AT_POSITION: NodeAttributes = {
  name: 'Gregor Exempel',
  title: 'Referent Regulatorik',
  grade: 10,
  location: 'FRA',
  department: '',
  isInternal: true,
}

const findingsOf = (ist: OrgTree, soll: OrgTree, rule: GovernanceRuleId) =>
  checkGovernance(ist, soll).filter((finding) => finding.rule === rule)

/** Hängt `amount` Stellen unter die Führungskraft P001; `from` verschiebt die Nummerierung. */
function withReports(base: OrgTree, amount: number, attributes: Partial<NodeAttributes> = {}, from = 0): OrgTree {
  let result = base
  for (let index = 0; index < amount; index++) {
    result = addNode(result, 'P001', `S${from + index}`, { ...POSITION, ...attributes })
  }
  return result
}

const ROOT = tree('P001; Anna; Bereichsleitung; FRA; 14; PWM')

describe('checkGovernance', () => {
  it('meldet nichts, wenn SOLL dem IST entspricht, auch bei bereits bestehenden Abweichungen', () => {
    expect(checkGovernance([], [])).toEqual([])

    const ist = withReports(
      addNode(
        tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Abteilungsleitung; FRA; 13
    P003; Carla; Gruppenleitung; FRA; 12
      P004; David; Referent; FRA; 10
`),
        'P004',
        'P005',
        POSITION,
      ),
      18,
    )
    expect(checkGovernance(ist, structuredClone(ist))).toEqual([])
  })

  describe('Regel 1: Regel-Leitungsspanne (Ziff. 5.2.3)', () => {
    it('warnt bei mehr als 15 Mitarbeitern mit Fundstelle, die Grenze selbst nicht', () => {
      expect(findingsOf(withReports(ROOT, 10), withReports(ROOT, 15), 'LEITUNGSSPANNE_KRITISCH')).toEqual([])
      expect(findingsOf(withReports(ROOT, 10), withReports(ROOT, 16), 'LEITUNGSSPANNE_KRITISCH')).toEqual([
        {
          rule: 'LEITUNGSSPANNE_KRITISCH',
          severity: 'warning',
          nodeIds: ['P001'],
          brRelevant: true,
          text:
            'Kritische Leitungsspanne: P001 Anna (Bereichsleitung) führt 16 Mitarbeiter ' +
            '(Zulässige Höchstspanne für ausführende Einheiten beträgt max. 15) [Ziff. 5.2.3 Kompetenzordnung].',
          source: 'Ziff. 5.2.3 Kompetenzordnung',
        },
      ])
    })

    it('warnt in Zentral- und Stabsbereichen schon bei mehr als 10 Mitarbeitern, darüber hinaus gilt „kritisch“', () => {
      const central = tree('P001; Anna; Leitung Zentralbereich; FRA; 14; Zentralbereich Personal')
      expect(findingsOf(withReports(central, 8), withReports(central, 10), 'LEITUNGSSPANNE_ERHOEHT')).toEqual([])
      expect(findingsOf(withReports(central, 8), withReports(central, 12), 'LEITUNGSSPANNE_ERHOEHT')).toEqual([
        {
          rule: 'LEITUNGSSPANNE_ERHOEHT',
          severity: 'warning',
          nodeIds: ['P001'],
          brRelevant: true,
          text:
            'Leitungsspanne erhöht: P001 Anna (Leitung Zentralbereich) führt 12 Mitarbeiter ' +
            '(Regelspanne beträgt 10, in Stäben/Zentralbereichen 5 bis 10) [Ziff. 5.2.3 Kompetenzordnung].',
          source: 'Ziff. 5.2.3 Kompetenzordnung',
        },
      ])
      const critical = checkGovernance(withReports(central, 8), withReports(central, 16)).filter((finding) =>
        finding.rule.startsWith('LEITUNGSSPANNE'),
      )
      expect(critical.map((finding) => finding.rule)).toEqual(['LEITUNGSSPANNE_KRITISCH'])

      // Stab am Anfang oder Ende des Wortes zählt, „Stabilität“ nicht; gewöhnliche Einheiten dürfen bis 15 führen.
      const staff = tree('P001; Anna; Stabsstelle Recht; FRA; 14; Recht')
      expect(findingsOf(withReports(staff, 8), withReports(staff, 11), 'LEITUNGSSPANNE_ERHOEHT')).toHaveLength(1)
      const stability = tree('P001; Anna; Bereichsleitung; FRA; 14; Stabilität Risiko')
      expect(findingsOf(withReports(stability, 8), withReports(stability, 12), 'LEITUNGSSPANNE_ERHOEHT')).toEqual([])
      expect(findingsOf(withReports(ROOT, 8), withReports(ROOT, 12), 'LEITUNGSSPANNE_ERHOEHT')).toEqual([])
    })

    it('weist bei weniger als 5 Mitarbeitern als Hinweis aus, wenn die Spanne neu entsteht oder kleiner wird', () => {
      expect(findingsOf(withReports(ROOT, 7), withReports(ROOT, 3), 'LEITUNGSSPANNE_GERING')).toEqual([
        {
          rule: 'LEITUNGSSPANNE_GERING',
          severity: 'info',
          nodeIds: ['P001'],
          brRelevant: true,
          text:
            'Geringe Leitungsspanne: P001 Anna (Bereichsleitung) führt nur 3 Mitarbeiter ' +
            '(Mindestspanne in der Regel 5 Mitarbeiter, außer Spezialisten-/Stabseinheiten) [Ziff. 5.2.3 Kompetenzordnung].',
          source: 'Ziff. 5.2.3 Kompetenzordnung',
        },
      ])
      expect(findingsOf(withReports(ROOT, 3), withReports(ROOT, 4), 'LEITUNGSSPANNE_GERING')).toEqual([])
      expect(findingsOf(withReports(ROOT, 7), withReports(ROOT, 5), 'LEITUNGSSPANNE_GERING')).toEqual([])

      const ist = withReports(ROOT, 8)
      const newManager = addNode(ist, 'P001', 'M1', { ...POSITION, title: 'Gruppenleitung' })
      const soll = addNode(addNode(newManager, 'M1', 'M2', POSITION), 'M1', 'M3', POSITION)
      expect(findingsOf(ist, soll, 'LEITUNGSSPANNE_GERING')).toMatchObject([{ nodeIds: ['M1'] }])
    })

    it('nimmt Stabs- und Spezialisteneinheiten von der Mindestspanne aus, ebenso den Vorstand', () => {
      for (const root of [
        'P001; Anna; Stabsstelle Recht; FRA; 14; Recht',
        'P001; Anna; Bereichsleitung; FRA; 14; Spezialisten Kredit',
        'P001; Anna; Vorstand COO; FRA; 14; COO',
      ]) {
        expect(findingsOf(tree(root), withReports(tree(root), 3), 'LEITUNGSSPANNE_GERING')).toEqual([])
      }
      const board = tree('P001; Anna; Vorstand COO; FRA; 14; COO')
      expect(checkGovernance(board, withReports(board, 18)).filter((finding) => finding.rule.startsWith('LEITUNGSSPANNE'))).toEqual([])
    })

    it('zählt externe Stellen nicht mit und ordnet Führungskräfte außerhalb der BR-Zuständigkeit nicht dem Betriebsrat zu', () => {
      const soll = withReports(withReports(ROOT, 10), 8, { isInternal: false }, 100)
      expect(findingsOf(withReports(ROOT, 10), soll, 'LEITUNGSSPANNE_KRITISCH')).toEqual([])

      const paris = tree('P001; Greta; Head of Client Services; PAR; 14; Client Services')
      expect(findingsOf(paris, withReports(paris, 16), 'LEITUNGSSPANNE_KRITISCH')).toMatchObject([{ brRelevant: false }])
    })
  })

  describe('Regel 2: Maximale Führungsebenen (Ziff. 5.2.1)', () => {
    const IST = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Abteilungsleitung; FRA; 13
    P003; Carla; Gruppenleitung; FRA; 12
      P004; David; Referent; FRA; 10
`)

    it('warnt vor der vierten Führungsebene unter dem Vorstand mit Fundstelle', () => {
      expect(findingsOf(IST, addNode(IST, 'P004', 'P005', POSITION), 'FUEHRUNGSEBENEN')).toEqual([
        {
          rule: 'FUEHRUNGSEBENEN',
          severity: 'warning',
          nodeIds: ['P004'],
          brRelevant: true,
          text:
            'Zu viele Führungsebenen: Stelle P004 David (Referent) liegt auf Ebene 4 unter Vorstand ' +
            '(Maximal 3 disziplinarisch-fachliche Führungsebenen zulässig) [Ziff. 5.2.1 Kompetenzordnung].',
          source: 'Ziff. 5.2.1 Kompetenzordnung',
        },
      ])
    })

    it('meldet bei einer zu tiefen Linie nur die oberste Stelle und zählt Teamleitungen und den Vorstand nicht mit', () => {
      const chain = addNode(addNode(IST, 'P004', 'P005', POSITION), 'P005', 'P006', POSITION)
      expect(findingsOf(IST, chain, 'FUEHRUNGSEBENEN').map((finding) => finding.nodeIds)).toEqual([['P004']])

      const team = updateNode(IST, 'P004', { title: 'Teamleitung' })
      expect(findingsOf(team, addNode(team, 'P004', 'P005', POSITION), 'FUEHRUNGSEBENEN')).toEqual([])

      // Unter dem Vorstand zählen Bereichs-, Abteilungs- und Gruppenleitung: Der Vorstand selbst ist keine Ebene.
      const withBoard = tree(`
P001; Anna; Vorstand COO; FRA; 15; COO
  P002; Bernd; Bereichsleitung; FRA; 14
    P003; Carla; Abteilungsleitung; FRA; 13
      P004; David; Gruppenleitung; FRA; 12
`)
      expect(findingsOf(withBoard, addNode(withBoard, 'P004', 'P005', POSITION), 'FUEHRUNGSEBENEN')).toEqual([])
    })

    it('meldet nur, was die Reorganisation herbeiführt oder vertieft', () => {
      const deep = addNode(IST, 'P004', 'P005', POSITION)
      expect(findingsOf(deep, updateNode(deep, 'P005', { grade: 10 }), 'FUEHRUNGSEBENEN')).toEqual([])
      expect(
        findingsOf(deep, addNode(deep, 'P005', 'P006', POSITION), 'FUEHRUNGSEBENEN').map((finding) => finding.nodeIds),
      ).toEqual([['P005']])
    })
  })

  describe('Regel 3: Unzulässige Berichtslinien (Ziff. 5.2.4 und 5.2.5)', () => {
    const IST = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Abteilungsleitung; FRA; 12
    P003; Carla; Sachbearbeiterin; FRA; 9
  P004; David; Referent; FRA; 12
`)

    it('warnt, wenn Führungsstruktur an Führungsstruktur gleicher Stufe berichtet', () => {
      expect(findingsOf(IST, updateNode(IST, 'P001', { grade: 12 }), 'BERICHTSLINIE_GLEICHE_STUFE')).toEqual([
        {
          rule: 'BERICHTSLINIE_GLEICHE_STUFE',
          severity: 'warning',
          nodeIds: ['P002', 'P001'],
          brRelevant: true,
          text:
            'Unzulässige Berichtslinie: P002 Bernd (Abteilungsleitung) berichtet an P001 Anna (Bereichsleitung) ' +
            'gleicher Stufe (Führungsstruktur berichtet nicht an gleiche Stufe) [Ziff. 5.2.4 Kompetenzordnung].',
          source: 'Ziff. 5.2.4 Kompetenzordnung',
        },
      ])
      // Die Referentenstelle erhält Unterstellte und wird damit zur Führungsstruktur gleicher Stufe.
      expect(
        findingsOf(IST, moveNode(IST, 'P002', 'P004'), 'BERICHTSLINIE_GLEICHE_STUFE').map((finding) => finding.nodeIds),
      ).toEqual([['P002', 'P004']])
    })

    it('lässt Stellen ohne Unterstellte, andere Stufen, unbekannte Grades und bestehende Berichtslinien außen vor', () => {
      // P004 hat dieselbe Stufe wie die Führungskraft, ist aber Fachstruktur ohne Unterstellte.
      const equalGrade = updateNode(IST, 'P001', { grade: 12 })
      expect(findingsOf(IST, equalGrade, 'BERICHTSLINIE_GLEICHE_STUFE').map((finding) => finding.nodeIds)).toEqual([
        ['P002', 'P001'],
      ])
      expect(findingsOf(IST, updateNode(IST, 'P001', { grade: 11 }), 'BERICHTSLINIE_GLEICHE_STUFE')).toEqual([])
      expect(findingsOf(IST, updateNode(equalGrade, 'P002', { grade: null }), 'BERICHTSLINIE_GLEICHE_STUFE')).toEqual([])
      expect(findingsOf(equalGrade, updateNode(equalGrade, 'P003', { grade: 10 }), 'BERICHTSLINIE_GLEICHE_STUFE')).toEqual([])
    })

    const EXPERTS = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Senior Experte Kreditrisiko; FRA; 12
  P003; Carla; Abteilungsleitung; FRA; 12
    P004; David; Sachbearbeiter; FRA; 8
`)

    it('warnt, wenn Führungs- oder Fachstruktur einer Fachstruktur unterstellt wird', () => {
      expect(findingsOf(EXPERTS, moveNode(EXPERTS, 'P004', 'P002'), 'BERICHTSLINIE_FACHSTRUKTUR')).toEqual([
        {
          rule: 'BERICHTSLINIE_FACHSTRUKTUR',
          severity: 'warning',
          nodeIds: ['P004', 'P002'],
          brRelevant: true,
          text:
            'P004 David (Sachbearbeiter) ist der Fachstruktur P002 Bernd (Senior Experte Kreditrisiko) unterstellt ' +
            '(Fachstruktur hat keine Weisungsbefugnis über andere Stellen) [Ziff. 5.2.4 & 5.2.5 Kompetenzordnung].',
          source: 'Ziff. 5.2.4 & 5.2.5 Kompetenzordnung',
        },
      ])
      // Auch eine Führungsstelle mit eigenen Unterstellten darf nicht einer Fachstruktur unterstellt werden.
      expect(
        findingsOf(EXPERTS, moveNode(EXPERTS, 'P003', 'P002'), 'BERICHTSLINIE_FACHSTRUKTUR').map((finding) => finding.nodeIds),
      ).toEqual([['P003', 'P002']])
    })

    it('behandelt Team- und Sachgebietsleitungen als Fachstruktur, denn sie koordinieren nur fachlich', () => {
      for (const title of [
        'Teamleitung Kredit',
        'Teamleiterin Zahlungsverkehr',
        'stellv. Teamleiter',
        'Sachgebietsleitung Revision',
        'Sachgebietsleiter',
      ]) {
        const lead = updateNode(EXPERTS, 'P002', { title })
        expect(findingsOf(lead, moveNode(lead, 'P004', 'P002'), 'BERICHTSLINIE_FACHSTRUKTUR')).toMatchObject([
          { nodeIds: ['P004', 'P002'], severity: 'warning', source: 'Ziff. 5.2.4 & 5.2.5 Kompetenzordnung' },
        ])
      }

      const team = updateNode(EXPERTS, 'P002', { title: 'Teamleitung Kredit' })
      expect(findingsOf(team, moveNode(team, 'P004', 'P002'), 'BERICHTSLINIE_FACHSTRUKTUR')[0].text).toBe(
        'P004 David (Sachbearbeiter) ist der Fachstruktur P002 Bernd (Teamleitung Kredit) unterstellt ' +
          '(Fachstruktur hat keine Weisungsbefugnis über andere Stellen) [Ziff. 5.2.4 & 5.2.5 Kompetenzordnung].',
      )
    })

    it('beurteilt eine Teamleitung nicht als Führungsstruktur gleicher Stufe, sondern als Fachstruktur', () => {
      // P002 hat Unterstellte und denselben Grade wie P001, koordiniert als Teamleitung aber nur fachlich.
      const team = updateNode(updateNode(IST, 'P001', { grade: 12 }), 'P002', { title: 'Teamleitung' })
      expect(findingsOf(IST, team, 'BERICHTSLINIE_GLEICHE_STUFE')).toEqual([])
      expect(findingsOf(IST, team, 'BERICHTSLINIE_FACHSTRUKTUR').map((finding) => finding.nodeIds)).toEqual([
        ['P003', 'P002'],
      ])
    })

    it('erkennt sonstige Leitungsstellen und bestehende Unterstellungen nicht als neue Verstöße', () => {
      for (const title of [
        'Leiter Expertenteam',
        'Abteilungsleitung Experten',
        'Abteilungsleitung, Teamleitung Kredit',
        'Head of Experts',
        'Referent',
      ]) {
        const leader = updateNode(EXPERTS, 'P002', { title })
        expect(findingsOf(leader, moveNode(leader, 'P004', 'P002'), 'BERICHTSLINIE_FACHSTRUKTUR')).toEqual([])
      }
      const existing = moveNode(EXPERTS, 'P004', 'P002')
      expect(findingsOf(existing, updateNode(existing, 'P004', { grade: 7 }), 'BERICHTSLINIE_FACHSTRUKTUR')).toEqual([])
    })
  })

  describe('Regel 4: Grading-Committee bei AT-Stellen (Ziff. 5.1 Abs. 10)', () => {
    const IST = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Head of Ordering; FRA; 12; Ordering
    P003; Carla; Sachbearbeiterin; FRA; 9
    P008; Dora; Sachbearbeiterin; FRA; 8
  P004; David; Referent; FRA; 10
`)

    it('weist bei einer neuen AT-Stelle auf das Grading-Committee hin', () => {
      expect(findingsOf(IST, addNode(IST, 'P002', 'P007', AT_POSITION), 'GRADING_COMMITTEE')).toEqual([
        {
          rule: 'GRADING_COMMITTEE',
          severity: 'info',
          nodeIds: ['P007'],
          brRelevant: true,
          text:
            'Grading-Committee erforderlich: Bei Änderung/Neuschaffung der AT-Stelle P007 Gregor Exempel ' +
            '(Referent Regulatorik) ist zwingend das Grading-Committee einzubinden ' +
            '[Ziff. 5.1 Abs. 10 Kompetenzordnung & BV Grading].',
          source: 'Ziff. 5.1 Abs. 10 Kompetenzordnung & BV Grading',
        },
      ])
      const vacant = findingsOf(IST, addNode(IST, 'P002', 'P007', { ...AT_POSITION, name: '' }), 'GRADING_COMMITTEE')
      expect(vacant[0].text).toContain('der AT-Stelle P007 Referent Regulatorik (vakant) ist zwingend')
    })

    it('weist bei geändertem Grade einer AT-Stelle darauf hin, auch beim Wechsel in oder aus dem AT-Bereich', () => {
      const regraded = (id: string, grade: number) =>
        findingsOf(IST, updateNode(IST, id, { grade }), 'GRADING_COMMITTEE').map((finding) => finding.nodeIds)
      expect(regraded('P003', 10)).toEqual([['P003']]) // 9 → 10
      expect(regraded('P008', 9)).toEqual([['P008']]) // 8 → 9: wird AT-Stelle
      expect(regraded('P003', 8)).toEqual([['P003']]) // 9 → 8: war AT-Stelle
      expect(regraded('P008', 7)).toEqual([]) // 8 → 7: bleibt unterhalb der AT-Grenze
    })

    it('erkennt AT-Stellen auch an der Bezeichnung und lässt Personal-, Funktions- und externe Wechsel außen vor', () => {
      const small = { ...POSITION, grade: 8 }
      expect(findingsOf(IST, addNode(IST, 'P002', 'P007', { ...small, title: 'AT-Referent' }), 'GRADING_COMMITTEE')).toHaveLength(1)
      expect(findingsOf(IST, addNode(IST, 'P002', 'P007', { ...small, title: 'Director Risk' }), 'GRADING_COMMITTEE')).toHaveLength(1)
      expect(findingsOf(IST, addNode(IST, 'P002', 'P007', { ...small, title: 'Chat Support' }), 'GRADING_COMMITTEE')).toEqual([])
      expect(findingsOf(IST, addNode(IST, 'P002', 'P007', small), 'GRADING_COMMITTEE')).toEqual([])
      expect(findingsOf(IST, addNode(IST, 'P002', 'P007', { ...AT_POSITION, isInternal: false }), 'GRADING_COMMITTEE')).toEqual([])
      expect(findingsOf(IST, updateNode(IST, 'P003', { name: 'Emil' }), 'GRADING_COMMITTEE')).toEqual([])
      expect(findingsOf(IST, updateNode(IST, 'P004', { title: 'Senior Referent' }), 'GRADING_COMMITTEE')).toEqual([])
    })
  })

  describe('Regel 5: Planstellenmehrung (Ziff. 5.1 Abs. 3)', () => {
    const IST = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Head of Ordering; FRA; 12; Ordering
    P003; Carla; Sachbearbeiterin; FRA; 9
  P004; David; Referent; FRA; 10
  P005; Greta; Head of Client Services; PAR; 12; Client Services
`)

    it('weist bei netto mehr Planstellen auf die Genehmigung von Personal- und Fachvorstand hin', () => {
      const one = addNode(IST, 'P002', 'P007', POSITION)
      expect(findingsOf(IST, one, 'PLANSTELLENMEHRUNG')).toEqual([
        {
          rule: 'PLANSTELLENMEHRUNG',
          severity: 'info',
          nodeIds: ['P007'],
          brRelevant: true,
          text:
            'Planstellenmehrung (+1 Stelle): Erfordert zwingend Genehmigung von Personalvorstand und Fachvorstand ' +
            '[Ziff. 5.1 Abs. 3 Kompetenzordnung].',
          source: 'Ziff. 5.1 Abs. 3 Kompetenzordnung',
        },
      ])
      const two = addNode(one, 'P002', 'P008', POSITION)
      expect(findingsOf(IST, two, 'PLANSTELLENMEHRUNG')).toMatchObject([
        { nodeIds: ['P007', 'P008'], text: expect.stringContaining('Planstellenmehrung (+2 Stellen):') },
      ])
    })

    it('zählt netto und nur interne Stellen: Verlagerung und Fremdpersonal sind keine Mehrung', () => {
      expect(findingsOf(IST, addNode(IST, 'P002', 'P007', { ...POSITION, isInternal: false }), 'PLANSTELLENMEHRUNG')).toEqual([])
      expect(findingsOf(IST, removeNode(addNode(IST, 'P002', 'P007', POSITION), 'P004'), 'PLANSTELLENMEHRUNG')).toEqual([])
      expect(findingsOf(IST, moveNode(IST, 'P004', 'P002'), 'PLANSTELLENMEHRUNG')).toEqual([])
    })

    it('ordnet Stellen außerhalb der BR-Zuständigkeit nicht dem Betriebsrat zu, auch Saarbrücken nicht', () => {
      const paris = addNode(IST, 'P005', 'P007', { ...POSITION, location: 'PAR' })
      expect(findingsOf(IST, paris, 'PLANSTELLENMEHRUNG')).toMatchObject([{ brRelevant: false }])
      const obs = addNode(IST, 'P002', 'P007', { ...AT_POSITION, location: 'SBR' })
      expect(findingsOf(IST, obs, 'PLANSTELLENMEHRUNG')).toMatchObject([{ nodeIds: ['P007'], brRelevant: false }])
      expect(findingsOf(IST, obs, 'GRADING_COMMITTEE')).toMatchObject([{ nodeIds: ['P007'], brRelevant: false }])
    })
  })

  describe('Regel 6: MaRisk AT 8.2 (Ziff. 5.1 Abs. 5)', () => {
    const IST = withReports(ROOT, 12)

    it('verweist erst bei mehr als 5 betroffenen Stellen auf die Prüfpflicht', () => {
      expect(findingsOf(IST, withReports(IST, 5, {}, 100), 'MARISK')).toEqual([])
      expect(findingsOf(IST, withReports(IST, 6, {}, 100), 'MARISK')).toEqual([
        {
          rule: 'MARISK',
          severity: 'info',
          nodeIds: ['S100', 'S101', 'S102', 'S103', 'S104', 'S105'],
          brRelevant: true,
          text:
            'MaRisk AT 8.2 Prüfpflicht: Wesentliche Reorganisation erfordert Analyse der Kontrollintensität unter ' +
            'Einbindung von Compliance, Risikocontrolling, Credit Risk Management und Audit ' +
            '[Ziff. 5.1 Abs. 5 Kompetenzordnung].',
          source: 'Ziff. 5.1 Abs. 5 Kompetenzordnung',
        },
      ])
    })

    it('zählt neue, entfallende und umgehängte Stellen, nicht aber reine Umgruppierungen', () => {
      let soll = addNode(addNode(IST, 'P001', 'S100', POSITION), 'P001', 'S101', POSITION)
      soll = moveNode(moveNode(soll, 'S0', 'S1'), 'S2', 'S3')
      soll = removeNode(removeNode(soll, 'S4'), 'S5')
      const [finding] = findingsOf(IST, soll, 'MARISK')
      expect([...finding.nodeIds].sort()).toEqual(['S0', 'S100', 'S101', 'S2', 'S4', 'S5'])

      let regraded = IST
      for (let index = 0; index < 8; index++) regraded = updateNode(regraded, `S${index}`, { grade: 7 })
      expect(findingsOf(IST, regraded, 'MARISK')).toEqual([])
    })
  })

  it('nennt die Befunde in der Reihenfolge der Regeln, jeweils mit Gewicht und Fundstelle im Text', () => {
    const IST = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Abteilungsleitung; FRA; 13
    P003; Carla; Gruppenleitung; FRA; 12
      P004; David; Referent; FRA; 10
`)
    let soll = addNode(IST, 'P004', 'P005', AT_POSITION)
    for (let index = 0; index < 16; index++) soll = addNode(soll, 'P002', `S${index}`, POSITION)

    const findings = checkGovernance(IST, soll)
    expect(findings.map((finding) => [finding.rule, finding.nodeIds[0]])).toEqual([
      ['LEITUNGSSPANNE_KRITISCH', 'P002'],
      ['LEITUNGSSPANNE_GERING', 'P004'],
      ['FUEHRUNGSEBENEN', 'P004'],
      ['GRADING_COMMITTEE', 'P005'],
      ['PLANSTELLENMEHRUNG', 'P005'],
      ['MARISK', 'P005'],
    ])
    for (const finding of findings) {
      expect(finding.source).toBe(GOVERNANCE_RULES[finding.rule].source)
      expect(finding.severity).toBe(GOVERNANCE_RULES[finding.rule].severity)
      expect(finding.text.endsWith(` [${finding.source}].`)).toBe(true)
    }
    expect(countSeverities(findings)).toEqual({ warnings: 2, infos: 4 })

    const byNode = groupGovernanceByNode(findings)
    expect(byNode.get('P004')?.map((finding) => finding.rule)).toEqual(['LEITUNGSSPANNE_GERING', 'FUEHRUNGSEBENEN'])
    expect(byNode.has('P001')).toBe(false)
  })
})
