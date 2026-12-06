import { describe, expect, it } from 'vitest'
import type { GovernanceRuleId, OrgTree, PositionOccupant } from '../types.ts'
import {
  GOVERNANCE_RULES,
  LEVEL_MISFIT_NOTICE,
  checkGovernance,
  countSeverities,
  groupGovernanceByNode,
  introducesLevelMisfit,
} from './governanceCheck.ts'
import { parseQuickInput } from './quickInput.ts'
import { flattenTree } from './tree.ts'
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

    // Auch bestehende Verstöße gegen die Regeln zu Strukturrollen werden nicht gemeldet, solange nichts geändert wird.
    const legacy = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Gruppenleitung; FRA; 12
    P003; Carla; Gruppenleitung; FRA; 11
    P004; David; Teamleitung; FRA; 10
      P005; Emil; Sachbearbeiter; FRA; 8
    P006; Fiona; Fachexpertin; FRA; 11
      P007; Gina; Sachbearbeiterin; FRA; 8
  P008; Hans; Abteilungsleitung; FRA; 12
    P009; Ida; Bereichsleitung; FRA; 13
`)
    expect(checkGovernance(legacy, structuredClone(legacy))).toEqual([])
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

    it('wendet die Regel-Leitungsspanne nicht auf Team-/Sachgebietsleitung und Fachstruktur an, die nicht führen', () => {
      // Für sie meldet Regel 3 unterstellte Stellen; die Spanne wäre dieselbe Meldung ein zweites Mal.
      for (const title of ['Teamleitung Kredit', 'Senior Experte Kreditrisiko']) {
        const root = tree(`P001; Anna; ${title}; FRA; 14; PWM`)
        expect(findingsOf(root, withReports(root, 3), 'LEITUNGSSPANNE_GERING'), title).toEqual([])
        expect(findingsOf(withReports(root, 10), withReports(root, 18), 'LEITUNGSSPANNE_KRITISCH'), title).toEqual([])
      }
      // Eine ausdrücklich gesetzte Führungsrolle geht dem Titel vor: Dann gilt die Spanne.
      const group = updateNode(tree('P001; Anna; Teamleitung Kredit; FRA; 14; PWM'), 'P001', {
        structureRole: 'gruppenleitung',
      })
      expect(findingsOf(group, withReports(group, 3), 'LEITUNGSSPANNE_GERING')).toHaveLength(1)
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

    it('richtet die Ebene an der Strukturrolle aus statt an der Tiefe im Ausschnitt', () => {
      // Der Ausschnitt beginnt bei einer Abteilungsleitung (Ebene 2): Eine Führungsstelle unter der Gruppenleitung ist Ebene 4.
      const part = tree(`
P001; Anna; Abteilungsleitung; FRA; 13; PWM
  P002; Bernd; Gruppenleitung; FRA; 12
    P003; Carla; Head of Ordering; FRA; 10
`)
      const deeper = addNode(part, 'P003', 'P004', POSITION)
      expect(findingsOf(part, deeper, 'FUEHRUNGSEBENEN')).toMatchObject([
        { nodeIds: ['P003'], text: expect.stringContaining('P003 Carla (Head of Ordering) liegt auf Ebene 4 unter Vorstand') },
      ])

      // Ohne bekannte Rollen zählt weiter die Tiefe ab der obersten Ebene: Dieselbe Linie ist dann erst Ebene 3.
      const unknown = tree(`
P001; Anna; Head of Business; FRA; 13; PWM
  P002; Bernd; Head of Ordering; FRA; 12
    P003; Carla; Head of Reporting; FRA; 10
`)
      expect(findingsOf(unknown, addNode(unknown, 'P003', 'P004', POSITION), 'FUEHRUNGSEBENEN')).toEqual([])
    })
  })

  describe('Regel 3: Berichtslinien nach Strukturrolle (Ziff. 5.2.1, 5.2.4 und 5.2.5)', () => {
    describe('Team-/Sachgebietsleitung führt Stellen (Ziff. 5.2.1 und 5.2.5)', () => {
      const IST = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Abteilungsleitung; FRA; 12
    P003; Carla; Teamleitung Kredit; FRA; 10
    P004; David; Sachbearbeiter; FRA; 8
`)

      it('warnt, wenn einer Teamleitung Stellen unterstellt werden, mit Wortlaut und Fundstelle', () => {
        expect(findingsOf(IST, moveNode(IST, 'P004', 'P003'), 'BERICHTSLINIE_TEAMLEITUNG')).toEqual([
          {
            rule: 'BERICHTSLINIE_TEAMLEITUNG',
            severity: 'warning',
            nodeIds: ['P003'],
            brRelevant: true,
            text:
              'Team-/Sachgebietsleitung (P003 Carla) führt Stellen im Organigramm. Laut Kompetenzordnung beschränkt ' +
              'sich Teamleitung auf rein fachliche Koordination ohne disziplinarische Personalverantwortung ' +
              '[Ziff. 5.2.1 & 5.2.5 Kompetenzordnung].',
            source: 'Ziff. 5.2.1 & 5.2.5 Kompetenzordnung',
          },
        ])
      })

      it('erkennt Team- und Sachgebietsleitungen an der Bezeichnung; die Rolle im Datensatz geht dem Titel vor', () => {
        for (const title of ['Teamleiterin Zahlungsverkehr', 'stellv. Teamleiter', 'Sachgebietsleitung Revision', 'Team Lead Payments']) {
          const lead = updateNode(IST, 'P003', { title })
          expect(findingsOf(lead, moveNode(lead, 'P004', 'P003'), 'BERICHTSLINIE_TEAMLEITUNG'), title).toHaveLength(1)
        }
        const referent = updateNode(IST, 'P003', { title: 'Referent', structureRole: 'teamleitung' })
        expect(findingsOf(referent, moveNode(referent, 'P004', 'P003'), 'BERICHTSLINIE_TEAMLEITUNG')).toHaveLength(1)
        const group = updateNode(IST, 'P003', { structureRole: 'gruppenleitung' })
        expect(findingsOf(group, moveNode(group, 'P004', 'P003'), 'BERICHTSLINIE_TEAMLEITUNG')).toEqual([])
      })

      it('meldet nur, was die Reorganisation herbeiführt oder ausweitet, und zählt Externe nicht mit', () => {
        const led = moveNode(IST, 'P004', 'P003')
        expect(findingsOf(led, structuredClone(led), 'BERICHTSLINIE_TEAMLEITUNG')).toEqual([])
        expect(findingsOf(led, addNode(led, 'P003', 'P005', POSITION), 'BERICHTSLINIE_TEAMLEITUNG')).toHaveLength(1)

        const group = updateNode(led, 'P003', { title: 'Gruppenleitung Kredit' })
        const renamed = updateNode(group, 'P003', { title: 'Teamleitung Kredit' })
        expect(findingsOf(group, renamed, 'BERICHTSLINIE_TEAMLEITUNG')).toHaveLength(1)

        // Ohne Unterstellte oder nur mit Externen gibt es keine disziplinarische Personalverantwortung.
        expect(findingsOf(IST, updateNode(IST, 'P004', { name: 'Neu' }), 'BERICHTSLINIE_TEAMLEITUNG')).toEqual([])
        const external = addNode(IST, 'P003', 'P005', { ...POSITION, isInternal: false })
        expect(findingsOf(IST, external, 'BERICHTSLINIE_TEAMLEITUNG')).toEqual([])
      })
    })

    describe('Berichtslinie gleicher Führungsstufe (Ziff. 5.2.4)', () => {
      const IST = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Abteilungsleitung; FRA; 12
    P003; Carla; Gruppenleitung; FRA; 11
      P004; David; Sachbearbeiter; FRA; 8
  P005; Emil; Abteilungsleitung; FRA; 12
`)
      const sameLevel = (ist: OrgTree, soll: OrgTree) =>
        findingsOf(ist, soll, 'BERICHTSLINIE_GLEICHE_STUFE').map((finding) => finding.nodeIds)

      it('warnt, wenn eine Gruppenleitung an eine Gruppenleitung berichtet, unabhängig vom Grade', () => {
        const soll = addNode(IST, 'P003', 'P006', { ...POSITION, title: 'Gruppenleitung', grade: 9 })
        expect(findingsOf(IST, soll, 'BERICHTSLINIE_GLEICHE_STUFE')).toEqual([
          {
            rule: 'BERICHTSLINIE_GLEICHE_STUFE',
            severity: 'warning',
            nodeIds: ['P006', 'P003'],
            brRelevant: true,
            text:
              'Unzulässige Berichtslinie gleicher Führungsstufe (P006 Person -> P003 Carla) ' +
              '[Ziff. 5.2.4 Kompetenzordnung].',
            source: 'Ziff. 5.2.4 Kompetenzordnung',
          },
        ])
      })

      it('erkennt auch Abteilungsleitung an Abteilungsleitung und Bereichsleitung an Bereichsleitung', () => {
        expect(sameLevel(IST, moveNode(IST, 'P005', 'P002'))).toEqual([['P005', 'P002']])
        const bereich = addNode(IST, 'P001', 'P006', { ...POSITION, title: 'Bereichsleitung', grade: 13 })
        expect(sameLevel(IST, bereich)).toEqual([['P006', 'P001']])
      })

      it('lässt verschiedene Führungsstufen auch bei gleichem Grade außen vor', () => {
        // Bereichs- und Abteilungsleitung mit Grade 12: Die Stufe ergibt sich aus der Rolle, nicht aus dem Grade.
        expect(sameLevel(IST, updateNode(IST, 'P001', { grade: 12 }))).toEqual([])
        expect(sameLevel(IST, updateNode(IST, 'P003', { grade: 12 }))).toEqual([])
      })

      it('nutzt ohne bekannte Rollen die Näherung: Unterstellte und gleicher Grade', () => {
        const heads = tree(`
P001; Anna; Head of Business; FRA; 14; PWM
  P002; Bernd; Head of Ordering; FRA; 12
    P003; Carla; Sachbearbeiterin; FRA; 9
  P004; David; Referent; FRA; 12
`)
        const equalGrade = updateNode(heads, 'P001', { grade: 12 })
        // P004 hat denselben Grade wie die Führungskraft, aber keine Unterstellten.
        expect(sameLevel(heads, equalGrade)).toEqual([['P002', 'P001']])
        expect(sameLevel(heads, updateNode(heads, 'P001', { grade: 11 }))).toEqual([])
        expect(sameLevel(heads, updateNode(equalGrade, 'P002', { grade: null }))).toEqual([])
        expect(sameLevel(equalGrade, updateNode(equalGrade, 'P003', { grade: 10 }))).toEqual([])

        // Ist nur eine Rolle bekannt, gilt dieselbe Näherung.
        const mixed = updateNode(equalGrade, 'P002', { title: 'Abteilungsleitung' })
        expect(sameLevel(updateNode(heads, 'P002', { title: 'Abteilungsleitung' }), mixed)).toEqual([['P002', 'P001']])
      })

      it('überlässt Team-/Sachgebietsleitung, Fachstruktur und Vorstand den übrigen Regeln', () => {
        const heads = tree(`
P001; Anna; Head of Business; FRA; 12; PWM
  P002; Bernd; Head of Ordering; FRA; 12
    P003; Carla; Sachbearbeiterin; FRA; 9
`)
        for (const title of ['Teamleitung', 'Senior Experte', 'Vorstand Ordering']) {
          expect(sameLevel(heads, updateNode(heads, 'P002', { title })), title).toEqual([])
        }
        expect(
          findingsOf(heads, updateNode(heads, 'P002', { title: 'Teamleitung' }), 'BERICHTSLINIE_TEAMLEITUNG').map(
            (finding) => finding.nodeIds,
          ),
        ).toEqual([['P002']])
      })

      it('meldet eine Berichtslinie nicht erneut, die schon im IST gegen die Regel verstieß', () => {
        const existing = addNode(IST, 'P003', 'P006', { ...POSITION, title: 'Gruppenleitung', grade: 9 })
        expect(sameLevel(existing, structuredClone(existing))).toEqual([])
        expect(sameLevel(existing, updateNode(existing, 'P006', { grade: 8 }))).toEqual([])
      })
    })

    describe('Fachstruktur führt Stellen (Ziff. 5.2.4)', () => {
      const EXPERTS = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Senior Experte Kreditrisiko; FRA; 12
  P003; Carla; Abteilungsleitung; FRA; 12
    P004; David; Sachbearbeiter; FRA; 8
`)

      it('warnt, wenn einer Stelle der Fachstruktur Stellen unterstellt werden, mit Wortlaut und Fundstelle', () => {
        expect(findingsOf(EXPERTS, moveNode(EXPERTS, 'P004', 'P002'), 'BERICHTSLINIE_FACHSTRUKTUR')).toEqual([
          {
            rule: 'BERICHTSLINIE_FACHSTRUKTUR',
            severity: 'warning',
            nodeIds: ['P002'],
            brRelevant: true,
            text:
              'Stelle der Fachstruktur (P002 Bernd) darf keine Weisungs-/Berichtslinie nach unten führen ' +
              '[Ziff. 5.2.4 Kompetenzordnung].',
            source: 'Ziff. 5.2.4 Kompetenzordnung',
          },
        ])
      })

      it('meldet je Stelle der Fachstruktur einmal, auch bei Führungsstellen darunter', () => {
        const several = moveNode(moveNode(EXPERTS, 'P004', 'P002'), 'P003', 'P002')
        expect(findingsOf(EXPERTS, several, 'BERICHTSLINIE_FACHSTRUKTUR').map((finding) => finding.nodeIds)).toEqual([
          ['P002'],
        ])
      })

      it('erkennt Fachstruktur an Bezeichnung und Rolle; Leitungsstellen mit Fachbezug zählen nicht dazu', () => {
        for (const title of ['Fachexperte Compliance', 'Spezialist Zahlungsverkehr']) {
          const expert = updateNode(EXPERTS, 'P002', { title })
          expect(findingsOf(expert, moveNode(expert, 'P004', 'P002'), 'BERICHTSLINIE_FACHSTRUKTUR'), title).toHaveLength(1)
        }
        // Die Rolle im Datensatz geht dem Titel „Abteilungsleitung“ vor: P003 ist dann eine Stelle der Fachstruktur mit Unterstellten.
        const explicit = updateNode(EXPERTS, 'P003', { structureRole: 'fachstruktur' })
        expect(findingsOf(EXPERTS, explicit, 'BERICHTSLINIE_FACHSTRUKTUR').map((finding) => finding.nodeIds)).toEqual([
          ['P003'],
        ])

        for (const title of ['Leiter Expertenteam', 'Abteilungsleitung Experten', 'Head of Experts', 'Referent']) {
          const leader = updateNode(EXPERTS, 'P002', { title })
          expect(findingsOf(leader, moveNode(leader, 'P004', 'P002'), 'BERICHTSLINIE_FACHSTRUKTUR'), title).toEqual([])
        }
      })

      it('meldet nur, was die Reorganisation herbeiführt, und zählt Externe nicht mit', () => {
        const existing = moveNode(EXPERTS, 'P004', 'P002')
        expect(findingsOf(existing, updateNode(existing, 'P004', { grade: 7 }), 'BERICHTSLINIE_FACHSTRUKTUR')).toEqual([])
        const external = addNode(EXPERTS, 'P002', 'P005', { ...POSITION, isInternal: false })
        expect(findingsOf(EXPERTS, external, 'BERICHTSLINIE_FACHSTRUKTUR')).toEqual([])
      })
    })

    describe('Falsche Hierarchiereihenfolge (Ziff. 5.2.1)', () => {
      const IST = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Abteilungsleitung; FRA; 12
  P003; Carla; Gruppenleitung; FRA; 11
    P004; David; Sachbearbeiter; FRA; 8
`)
      const order = (ist: OrgTree, soll: OrgTree) =>
        findingsOf(ist, soll, 'BERICHTSLINIE_REIHENFOLGE').map((finding) => finding.nodeIds)

      it('warnt, wenn eine Abteilungsleitung einer Gruppenleitung unterstellt wird, mit Fundstelle Ziff. 5.2.1', () => {
        expect(findingsOf(IST, moveNode(IST, 'P002', 'P003'), 'BERICHTSLINIE_REIHENFOLGE')).toEqual([
          {
            rule: 'BERICHTSLINIE_REIHENFOLGE',
            severity: 'warning',
            nodeIds: ['P002', 'P003'],
            brRelevant: true,
            text:
              'Falsche Hierarchiereihenfolge: Abteilungsleitung (P002 Bernd) ist Gruppenleitung (P003 Carla) ' +
              'unterstellt (Führungsebenen: 1. Bereichsleitung, 2. Abteilungsleitung, 3. Gruppenleitung) ' +
              '[Ziff. 5.2.1 Kompetenzordnung].',
            source: 'Ziff. 5.2.1 Kompetenzordnung',
          },
        ])
        const bereich = addNode(IST, 'P002', 'P005', { ...POSITION, title: 'Bereichsleitung' })
        expect(order(IST, bereich)).toEqual([['P005', 'P002']])
      })

      it('lässt übersprungene Ebenen, unbekannte Rollen und bestehende Berichtslinien außen vor', () => {
        // Die Gruppenleitung P003 berichtet unmittelbar an die Bereichsleitung: Das ist keine umgekehrte Reihenfolge.
        // Die übersprungene Ebene meldet `BERICHTSLINIE_EBENE`.
        expect(order(IST, updateNode(IST, 'P003', { grade: 10 }))).toEqual([])
        const head = addNode(IST, 'P003', 'P005', { ...POSITION, title: 'Head of Ordering' })
        expect(order(IST, head)).toEqual([])

        const existing = moveNode(IST, 'P002', 'P003')
        expect(order(existing, structuredClone(existing))).toEqual([])
        expect(order(existing, updateNode(existing, 'P002', { grade: 11 }))).toEqual([])
      })
    })

    describe('Unpassende Hierarchiestufe (Ziff. 5.2.1)', () => {
      const IST = tree(`
P001; Vera; Vorstand Personal; FRA; 15
  P002; Anna; Bereichsleitung; FRA; 14; PWM
    P003; Bernd; Abteilungsleitung; FRA; 13
      P004; Carla; Gruppenleitung; FRA; 12
        P005; David; Sachbearbeiter; FRA; 8
      P006; Emil; Teamleiter Kredit; FRA; 11
    P007; Fiona; Referent Strategie; FRA; 10
`)
      const PARIS = tree(`
P001; Greta; Bereichsleitung; PAR; 14; Client Services
  P002; Hugo; Abteilungsleitung; PAR; 12
    P003; Ines; Gruppenleitung; PAR; 10
`)
      const misfits = (ist: OrgTree, soll: OrgTree) =>
        findingsOf(ist, soll, 'BERICHTSLINIE_EBENE').map((finding) => finding.nodeIds)
      const roleOf = (soll: OrgTree, id: string) => flattenTree(soll).find((node) => node.id === id)?.structureRole

      it('warnt, wenn eine Teamleitung unmittelbar einer Bereichsleitung unterstellt wird, mit Wortlaut und Fundstelle', () => {
        expect(findingsOf(IST, moveNode(IST, 'P006', 'P002'), 'BERICHTSLINIE_EBENE')).toEqual([
          {
            rule: 'BERICHTSLINIE_EBENE',
            severity: 'warning',
            nodeIds: ['P006', 'P002'],
            brRelevant: true,
            text:
              'Unpassende Hierarchiestufe: P006 Emil (Rolle: Teamleitung) kann nicht direkt unter einer ' +
              'Bereichsleitung geführt werden (erwartete Ebene: Abteilungsleitung) [Ziff. 5.2.1 Kompetenzordnung].',
            source: 'Ziff. 5.2.1 Kompetenzordnung',
          },
        ])
      })

      it('warnt auch bei einer Gruppenleitung unter einer Bereichsleitung, bei einer Vakanz mit ihrer Bezeichnung', () => {
        expect(findingsOf(IST, moveNode(IST, 'P004', 'P002'), 'BERICHTSLINIE_EBENE').map((finding) => finding.text)).toEqual([
          'Unpassende Hierarchiestufe: P004 Carla (Rolle: Gruppenleitung) kann nicht direkt unter einer ' +
            'Bereichsleitung geführt werden (erwartete Ebene: Abteilungsleitung) [Ziff. 5.2.1 Kompetenzordnung].',
        ])

        const vacancy = addNode(IST, 'P002', 'P008', { ...POSITION, name: '', title: 'Gruppenleitung' })
        expect(findingsOf(IST, vacancy, 'BERICHTSLINIE_EBENE').map((finding) => finding.text)).toEqual([
          'Unpassende Hierarchiestufe: P008 (vakant) (Rolle: Gruppenleitung) kann nicht direkt unter einer ' +
            'Bereichsleitung geführt werden (erwartete Ebene: Abteilungsleitung) [Ziff. 5.2.1 Kompetenzordnung].',
        ])
      })

      it('erwartet unter dem Vorstand eine Bereichsleitung und warnt vor Abteilungs-, Gruppen- und Teamleitung', () => {
        const cases = [
          ['P003', 'Abteilungsleitung'],
          ['P004', 'Gruppenleitung'],
          ['P006', 'Teamleitung'],
        ] as const
        for (const [id, role] of cases) {
          const found = findingsOf(IST, moveNode(IST, id, 'P001'), 'BERICHTSLINIE_EBENE')
          expect(
            found.map((finding) => [finding.nodeIds, finding.text.slice(finding.text.indexOf('(Rolle'))]),
            role,
          ).toEqual([
            [
              [id, 'P001'],
              `(Rolle: ${role}) kann nicht direkt unter einem Vorstand geführt werden ` +
                '(erwartete Ebene: Bereichsleitung) [Ziff. 5.2.1 Kompetenzordnung].',
            ],
          ])
        }
      })

      it('lässt zu, was zur Ebene der Führungskraft passt', () => {
        const fitting = [
          ['P001', 'Bereichsleitung'],
          ['P002', 'Abteilungsleitung'],
          ['P003', 'Gruppenleitung'],
          ['P003', 'Teamleiter'],
        ] as const
        for (const [managerId, title] of fitting) {
          const soll = addNode(IST, managerId, 'P008', { ...POSITION, title })
          expect(misfits(IST, soll), `${title} unter ${managerId}`).toEqual([])
        }
      })

      it('lässt reine Fach- und Stabsstellen unter jeder Führungskraft zu, ohne Ebenenwarnung', () => {
        const positions: Partial<NodeAttributes>[] = [
          { title: 'Fachexperte Kredit' },
          { title: 'Stabsstelle Strategie' },
          { title: 'Referent' },
          { title: 'Sachbearbeiter' },
          // Die ausdrücklich gesetzte Rolle geht der Bezeichnung vor.
          { title: 'Gruppenleitung', structureRole: 'fachstruktur' },
        ]
        for (const managerId of ['P001', 'P002', 'P003', 'P004']) {
          for (const attributes of positions) {
            const soll = addNode(IST, managerId, 'P008', { ...POSITION, ...attributes })
            expect(misfits(IST, soll), `${attributes.title} unter ${managerId}`).toEqual([])
          }
        }
      })

      it('meldet nichts, solange die Rolle der Stelle oder der Führungskraft unbekannt ist', () => {
        const heads = tree('P001; Anna; Head of Ordering; FRA; 14; Ordering')
        expect(misfits(heads, addNode(heads, 'P001', 'P002', { ...POSITION, title: 'Gruppenleitung' }))).toEqual([])
        expect(misfits(IST, addNode(IST, 'P002', 'P008', { ...POSITION, title: 'Head of Credit' }))).toEqual([])
      })

      it('richtet sich nach der ausdrücklich gesetzten Strukturrolle und lässt sie beim Umhängen unverändert', () => {
        // Die im Dialog gesetzte Rolle geht der Bezeichnung vor: Aus dem „Referenten“ wird eine Teamleitung.
        expect(misfits(IST, updateNode(IST, 'P007', { structureRole: 'teamleitung' }))).toEqual([['P007', 'P002']])

        const ist = updateNode(IST, 'P004', { structureRole: 'gruppenleitung' })
        const soll = moveNode(ist, 'P004', 'P002')
        expect(roleOf(soll, 'P004')).toBe('gruppenleitung')
        expect(misfits(ist, soll)).toEqual([['P004', 'P002']])
        // Erst die Anpassung der Rolle im Dialog beseitigt den Befund; das Umhängen allein ändert die Rolle nicht.
        expect(misfits(ist, updateNode(soll, 'P004', { structureRole: 'abteilungsleitung' }))).toEqual([])
        expect(roleOf(moveNode(IST, 'P004', 'P002'), 'P004')).toBeUndefined()
      })

      it('meldet nur, was die Reorganisation herbeiführt: bestehende Berichtslinien bleiben außen vor', () => {
        const existing = moveNode(IST, 'P004', 'P002')
        expect(misfits(existing, structuredClone(existing))).toEqual([])
        expect(misfits(existing, updateNode(existing, 'P004', { grade: 11 }))).toEqual([])

        // Neu sind eine andere Berichtslinie, eine andere Bezeichnung und eine andere Rolle der Führungskraft.
        expect(misfits(existing, moveNode(existing, 'P004', 'P001'))).toEqual([['P004', 'P001']])
        expect(misfits(IST, updateNode(IST, 'P007', { title: 'Gruppenleiter Strategie' }))).toEqual([['P007', 'P002']])
        expect(misfits(IST, updateNode(IST, 'P003', { title: 'Bereichsleitung' }))).toEqual([
          ['P004', 'P003'],
          ['P006', 'P003'],
        ])
      })

      it('ordnet Stellen außerhalb der BR-Zuständigkeit nicht dem Betriebsrat zu', () => {
        expect(findingsOf(PARIS, moveNode(PARIS, 'P003', 'P001'), 'BERICHTSLINIE_EBENE')).toMatchObject([
          { brRelevant: false },
        ])
      })

      describe('Hinweis nach dem Umhängen oder Bearbeiten', () => {
        it('nennt den Hinweis im Wortlaut', () => {
          expect(LEVEL_MISFIT_NOTICE).toBe(
            'Hinweis: Strukturrolle passt nicht zur neuen Führungsebene – ggf. im Dialog anpassen oder als ' +
              'Governance-Verstoß prüfen.',
          )
        })

        it('erkennt, wenn die Änderung eine Rolle unter eine unpassende Führungsebene stellt', () => {
          // Überspringt eine Ebene (Gruppenleitung unter Bereichsleitung, Teamleitung unter Vorstand) ...
          expect(introducesLevelMisfit(IST, IST, moveNode(IST, 'P004', 'P002'))).toBe(true)
          expect(introducesLevelMisfit(IST, IST, moveNode(IST, 'P006', 'P001'))).toBe(true)
          // ... gleiche Stufe (Abteilungsleitung unter Abteilungsleitung) und umgekehrte Reihenfolge.
          const sameLevel = addNode(IST, 'P003', 'P008', { ...POSITION, title: 'Abteilungsleitung' })
          expect(introducesLevelMisfit(IST, IST, sameLevel)).toBe(true)
          const reversed = addNode(IST, 'P004', 'P008', { ...POSITION, title: 'Abteilungsleitung' })
          expect(introducesLevelMisfit(IST, IST, reversed)).toBe(true)
          // Auch eine neue Bezeichnung oder Rolle beim Bearbeiten genügt.
          expect(introducesLevelMisfit(IST, IST, updateNode(IST, 'P007', { structureRole: 'gruppenleitung' }))).toBe(true)
        })

        it('schweigt bei Änderungen ohne solche Abweichung', () => {
          expect(introducesLevelMisfit(IST, IST, IST)).toBe(false)
          expect(introducesLevelMisfit(IST, IST, updateNode(IST, 'P004', { grade: 11 }))).toBe(false)
          // Fach- und Stabsstellen passen unter jede Führungskraft.
          expect(introducesLevelMisfit(IST, IST, moveNode(IST, 'P007', 'P001'))).toBe(false)
          expect(introducesLevelMisfit(IST, IST, moveNode(IST, 'P005', 'P002'))).toBe(false)
          // Unterstellte unter einer Team-/Sachgebietsleitung haben ihren eigenen Befund, aber keine unpassende Stufe.
          expect(introducesLevelMisfit(IST, IST, moveNode(IST, 'P005', 'P006'))).toBe(false)
          expect(findingsOf(IST, moveNode(IST, 'P005', 'P006'), 'BERICHTSLINIE_TEAMLEITUNG')).toHaveLength(1)
        })

        it('wiederholt sich nicht für eine Abweichung, die schon bestand, und meldet jede neue', () => {
          const misfit = moveNode(IST, 'P004', 'P002')
          expect(introducesLevelMisfit(IST, misfit, updateNode(misfit, 'P004', { grade: 11 }))).toBe(false)
          expect(introducesLevelMisfit(IST, misfit, moveNode(misfit, 'P004', 'P001'))).toBe(true)
          expect(introducesLevelMisfit(IST, misfit, moveNode(misfit, 'P004', 'P003'))).toBe(false)
        })

        it('gilt nur im Zuständigkeitsbereich des Betriebsrats', () => {
          expect(introducesLevelMisfit(PARIS, PARIS, moveNode(PARIS, 'P003', 'P001'))).toBe(false)
        })
      })
    })

    it('nennt die Befunde zu Berichtslinien in der Reihenfolge Teamleitung, gleiche Stufe, Fachstruktur, Reihenfolge, Stufe', () => {
      const ist = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Abteilungsleitung; FRA; 12
  P003; Carla; Gruppenleitung; FRA; 11
  P004; David; Teamleitung; FRA; 10
  P005; Emil; Fachexperte; FRA; 11
  P006; Fiona; Sachbearbeiterin; FRA; 8
  P007; Gina; Sachbearbeiterin; FRA; 8
`)
      let soll = moveNode(ist, 'P006', 'P004')
      soll = addNode(soll, 'P003', 'P008', { ...POSITION, title: 'Gruppenleitung' })
      soll = moveNode(soll, 'P007', 'P005')
      soll = moveNode(soll, 'P002', 'P003')
      soll = addNode(soll, 'P001', 'P009', { ...POSITION, title: 'Gruppenleitung', grade: 10 })

      const lines = checkGovernance(ist, soll).filter((finding) => finding.rule.startsWith('BERICHTSLINIE'))
      expect(lines.map((finding) => [finding.rule, ...finding.nodeIds])).toEqual([
        ['BERICHTSLINIE_TEAMLEITUNG', 'P004'],
        ['BERICHTSLINIE_GLEICHE_STUFE', 'P008', 'P003'],
        ['BERICHTSLINIE_FACHSTRUKTUR', 'P005'],
        ['BERICHTSLINIE_REIHENFOLGE', 'P002', 'P003'],
        ['BERICHTSLINIE_EBENE', 'P009', 'P001'],
      ])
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

describe('checkGovernance: Teilzeit und mehrere Besetzungen je Stelle (n:1)', () => {
  const HEADER = 'ID;Name;Personalnummer;Titel;Standort;Grade;Teilzeitquote;Manager'
  /** Führungskraft P001 mit `positions` Vollzeit-Stellen S0 … */
  const team = (positions: number) =>
    tree(
      [
        HEADER,
        'P001;Anna;b1;Bereichsleitung;FRA;14;100%;',
        ...Array.from(
          { length: positions },
          (_, index) => `S${index};Person ${index};b1${index};Sachbearbeiter;FRA;8;100%;P001`,
        ),
      ].join('\n'),
    )
  const occupant = (name: string, fte: number, personnelNumber: string): PositionOccupant => ({
    name,
    personnelNumber,
    fte,
    isInternal: true,
  })
  /** Job-Sharing 60 % + 40 % auf der Stelle `id`. */
  const jobSharing = (soll: OrgTree, id: string) =>
    updateNode(soll, id, { occupants: [occupant(`${id} Erste`, 0.6, `${id}a`), occupant(`${id} Zweite`, 0.4, `${id}b`)] })
  const LAURA = occupant('Laura Hoffmann', 0.8, 'b20004')
  const JONAS = occupant('Jonas Richter', 0.6, 'b20011')

  describe('Leitungsspanne zählt Köpfe (Ziff. 5.2.3)', () => {
    it('zählt Teilzeitkräfte einer geteilten Stelle voll und nennt die FTE im Text', () => {
      // Weiterhin 14 Stellen und 14,0 FTE – aber 17 Köpfe, drei Stellen sind im Job-Sharing.
      const ist = team(14)
      const soll = ['S0', 'S1', 'S2'].reduce(jobSharing, ist)

      expect(soll[0].children).toHaveLength(14)
      expect(findingsOf(ist, soll, 'LEITUNGSSPANNE_KRITISCH')).toEqual([
        {
          rule: 'LEITUNGSSPANNE_KRITISCH',
          severity: 'warning',
          nodeIds: ['P001'],
          brRelevant: true,
          text:
            'Kritische Leitungsspanne: P001 Anna (Bereichsleitung) führt 17 Mitarbeitende (14,0 FTE) ' +
            '(Zulässige Höchstspanne für ausführende Einheiten beträgt max. 15) [Ziff. 5.2.3 Kompetenzordnung].',
          source: 'Ziff. 5.2.3 Kompetenzordnung',
        },
      ])
      // Ohne Teilzeit bleiben die Köpfe gleich der Zahl der Stellen und der Text unverändert.
      expect(findingsOf(ist, team(16), 'LEITUNGSSPANNE_KRITISCH')[0].text).toContain('führt 16 Mitarbeiter (Zulässige')
    })

    it('zählt für die geringe Leitungsspanne ebenfalls Köpfe und nennt die FTE', () => {
      const ist = team(8)
      const three = ['S3', 'S4', 'S5', 'S6', 'S7'].reduce(removeNode, ist)
      expect(findingsOf(ist, three, 'LEITUNGSSPANNE_GERING')[0].text).toContain('führt nur 3 Mitarbeiter (Mindestspanne')

      // Zwei der drei Stellen im Job-Sharing: fünf Köpfe erreichen die Mindestspanne.
      expect(findingsOf(ist, jobSharing(jobSharing(three, 'S0'), 'S1'), 'LEITUNGSSPANNE_GERING')).toEqual([])
      // Vier Köpfe liegen darunter; die Aufteilung ist an den 3,0 FTE zu erkennen.
      expect(findingsOf(ist, jobSharing(three, 'S0'), 'LEITUNGSSPANNE_GERING')[0].text).toContain(
        'führt nur 4 Mitarbeitende (3,0 FTE) (Mindestspanne',
      )
    })

    it('zählt eine externe Teilzeitkraft nicht mit', () => {
      const ist = team(14)
      const external = { ...occupant('Ext Person', 0.4, 'x1'), isInternal: false }
      const soll = ['S0', 'S1', 'S2'].reduce(
        (result, id) => updateNode(result, id, { occupants: [occupant(`${id} Erste`, 0.6, `${id}a`), { ...external, personnelNumber: `x${id}` }] }),
        ist,
      )
      expect(findingsOf(ist, soll, 'LEITUNGSSPANNE_KRITISCH')).toEqual([])
    })
  })

  describe('Stellenkapazität (Ziff. 6)', () => {
    it('warnt bei Überbelegung über 1,0 FTE und nennt Belegung und Fundstelle', () => {
      const ist = team(3)
      const soll = updateNode(ist, 'S0', { occupants: [LAURA, JONAS] })

      expect(findingsOf(ist, soll, 'STELLENKAPAZITAET')).toEqual([
        {
          rule: 'STELLENKAPAZITAET',
          severity: 'warning',
          nodeIds: ['S0'],
          brRelevant: true,
          text:
            'Stellenkapazität überschritten: S0 Laura Hoffmann / Jonas Richter (Sachbearbeiter) ist mit 1,4 FTE ' +
            '(140 %) belegt. Max. Kapazität beträgt 1,0 FTE [Ziff. 6 Kompetenzordnung].',
          source: 'Ziff. 6 Kompetenzordnung',
        },
      ])
    })

    it('lässt genau 1,0 FTE zu und meldet eine schon im IST bestehende Überbelegung nicht, erst eine größere', () => {
      const ist = team(3)
      expect(findingsOf(ist, jobSharing(ist, 'S0'), 'STELLENKAPAZITAET')).toEqual([])

      const overbooked = updateNode(ist, 'S0', { occupants: [LAURA, JONAS] })
      expect(findingsOf(overbooked, structuredClone(overbooked), 'STELLENKAPAZITAET')).toEqual([])
      const worse = updateNode(overbooked, 'S0', { occupants: [LAURA, JONAS, occupant('Mia Weber', 0.2, 'b20012')] })
      expect(findingsOf(overbooked, worse, 'STELLENKAPAZITAET')[0].text).toContain('mit 1,6 FTE (160 %) belegt')
    })

    it('misst die Belegung an der Kapazität der Stelle, wenn sie unter 1,0 liegt', () => {
      const ist = team(3)
      const soll = updateNode(ist, 'S1', { fte: 0.8, positionCapacity: 0.5 })
      expect(findingsOf(ist, soll, 'STELLENKAPAZITAET')[0].text).toBe(
        'Stellenkapazität überschritten: S1 Person 1 (Sachbearbeiter) ist mit 0,8 FTE (80 %) belegt. ' +
          'Max. Kapazität beträgt 0,5 FTE [Ziff. 6 Kompetenzordnung].',
      )
      // Eine Teilvakanz (60 % auf einer 1,0-Stelle) ist keine Überbelegung.
      expect(findingsOf(ist, updateNode(ist, 'S1', { fte: 0.6, positionCapacity: 1 }), 'STELLENKAPAZITAET')).toEqual([])
    })

    it('kennzeichnet Überbelegungen außerhalb der BR-Zuständigkeit', () => {
      const ist = team(2)
      const soll = addNode(ist, 'P001', 'S100', { ...POSITION, location: 'PAR', occupants: [LAURA, JONAS] })
      expect(findingsOf(ist, soll, 'STELLENKAPAZITAET')).toMatchObject([{ nodeIds: ['S100'], brRelevant: false }])
    })
  })
})
