import { describe, expect, it } from 'vitest'
import type { OrgTree } from '../types.ts'
import { analyzeGovernance, analyzeObsConflicts, type GovernanceRule, type ObsRule } from './governance.ts'
import { parseQuickInput } from './quickInput.ts'
import { addNode, moveNode, removeNode, updateNode, type NodeAttributes } from './treeEdit.ts'

function tree(text: string): OrgTree {
  const result = parseQuickInput(text)
  expect(result.issues).toEqual([])
  return result.tree
}

const POSITION: NodeAttributes = {
  name: 'Person',
  title: 'Sachbearbeiter',
  grade: 9,
  location: 'FRA',
  department: '',
  isInternal: true,
}

const hintsOf = (ist: OrgTree, soll: OrgTree, rule: GovernanceRule) =>
  analyzeGovernance(ist, soll).filter((hint) => hint.rule === rule)

/** Hängt `amount` Stellen unter die Führungskraft P001; `from` verschiebt die Nummerierung. */
function withReports(base: OrgTree, amount: number, attributes: Partial<NodeAttributes> = {}, from = 0): OrgTree {
  let result = base
  for (let index = 0; index < amount; index++) {
    result = addNode(result, 'P001', `S${from + index}`, { ...POSITION, ...attributes })
  }
  return result
}

const ROOT = tree('P001; Anna; Bereichsleitung; FRA; 14; PWM')

describe('analyzeGovernance', () => {
  it('meldet nichts, wenn SOLL dem IST entspricht', () => {
    const ist = withReports(ROOT, 12)
    expect(analyzeGovernance(ist, structuredClone(ist))).toEqual([])
  })

  describe('Ziff. 5.2.1 Führungsebenen', () => {
    const IST = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Abteilungsleitung; FRA; 13
    P003; Carla; Gruppenleitung; FRA; 12
      P004; David; Referent; FRA; 10
`)

    it('meldet die vierte Führungsebene unter dem Vorstand mit Fundstelle', () => {
      expect(hintsOf(IST, addNode(IST, 'P004', 'P005', POSITION), 'FUEHRUNGSEBENEN')).toMatchObject([
        {
          nodeIds: ['P004'],
          brRelevant: true,
          title: 'P004 David (Referent): 4. Führungsebene',
          source: 'Bankinterne Kompetenzordnung, Ziff. 5.2.1 „Führungsebenen“',
        },
      ])
    })

    it('meldet bei einer zu tiefen Linie nur die oberste Stelle und zählt Teamleitungen nicht mit', () => {
      const chain = addNode(addNode(IST, 'P004', 'P005', POSITION), 'P005', 'P006', POSITION)
      expect(hintsOf(IST, chain, 'FUEHRUNGSEBENEN').map((hint) => hint.nodeIds)).toEqual([['P004']])

      const team = updateNode(IST, 'P004', { title: 'Teamleitung' })
      expect(hintsOf(team, addNode(team, 'P004', 'P005', POSITION), 'FUEHRUNGSEBENEN')).toEqual([])
    })

    it('meldet nur, was die Reorganisation herbeiführt oder vertieft', () => {
      const deep = addNode(IST, 'P004', 'P005', POSITION)
      expect(hintsOf(deep, updateNode(deep, 'P005', { grade: 10 }), 'FUEHRUNGSEBENEN')).toEqual([])
      expect(hintsOf(deep, addNode(deep, 'P005', 'P006', POSITION), 'FUEHRUNGSEBENEN').map((hint) => hint.nodeIds)).toEqual([
        ['P005'],
      ])
    })
  })

  describe('Ziff. 5.2.3 Regel-Leitungsspanne', () => {
    it('meldet Spannen über 15 mit Fundstelle, die Grenze selbst nicht', () => {
      expect(hintsOf(withReports(ROOT, 10), withReports(ROOT, 15), 'LEITUNGSSPANNE')).toEqual([])
      expect(hintsOf(withReports(ROOT, 10), withReports(ROOT, 16), 'LEITUNGSSPANNE')).toMatchObject([
        {
          nodeIds: ['P001'],
          title: 'P001 Anna (Bereichsleitung): 16 Unterstellte (bisher 10)',
          source: 'Bankinterne Kompetenzordnung, Ziff. 5.2.3 „Regel-Leitungsspanne“',
        },
      ])
    })

    it('meldet Spannen unter 5, wenn sie durch die Reorganisation kleiner werden oder neu entstehen', () => {
      expect(hintsOf(withReports(ROOT, 7), withReports(ROOT, 3), 'LEITUNGSSPANNE')).toHaveLength(1)
      expect(hintsOf(withReports(ROOT, 3), withReports(ROOT, 4), 'LEITUNGSSPANNE')).toEqual([])

      const ist = withReports(ROOT, 8)
      const newManager = addNode(ist, 'P001', 'M1', { ...POSITION, title: 'Gruppenleitung' })
      const soll = addNode(addNode(newManager, 'M1', 'M2', POSITION), 'M1', 'M3', POSITION)
      expect(hintsOf(ist, soll, 'LEITUNGSSPANNE')).toMatchObject([{ nodeIds: ['M1'] }])
    })

    it('lässt bestehende Abweichungen, die sich nicht verschlechtern, und externe Stellen außen vor', () => {
      expect(hintsOf(withReports(ROOT, 18), withReports(ROOT, 17), 'LEITUNGSSPANNE')).toEqual([])
      expect(hintsOf(withReports(ROOT, 10), withReports(withReports(ROOT, 10), 8, { isInternal: false }, 100), 'LEITUNGSSPANNE')).toEqual([])
    })
  })

  describe('Ziff. 5.2.4 Berichtswesen', () => {
    const IST = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Abteilungsleitung; FRA; 12
    P003; Carla; Sachbearbeiterin; FRA; 9
  P004; David; Referent; FRA; 12
`)

    it('meldet eine Führungsstelle, die an eine Führungsstelle gleicher Stufe berichtet', () => {
      expect(hintsOf(IST, updateNode(IST, 'P001', { grade: 12 }), 'BERICHTSLINIE')).toMatchObject([
        {
          nodeIds: ['P002'],
          brRelevant: true,
          title: 'P002 Bernd (Abteilungsleitung) berichtet an P001 Anna (Bereichsleitung)',
          source: 'Bankinterne Kompetenzordnung, Ziff. 5.2.4 „Berichtswesen“',
        },
      ])
      // Eine Führungsstelle unter einer Referentenstelle gleicher Stufe: die Referentenstelle erhält Unterstellte.
      expect(hintsOf(IST, moveNode(IST, 'P002', 'P004'), 'BERICHTSLINIE').map((hint) => hint.nodeIds)).toEqual([['P002']])
    })

    it('lässt Fachstellen, unbekannte Grades und bestehende Berichtslinien außen vor', () => {
      // P004 hat dieselbe Stufe wie die Führungskraft, ist aber Fachstruktur ohne Unterstellte.
      const equalGrade = updateNode(IST, 'P001', { grade: 12 })
      expect(hintsOf(IST, equalGrade, 'BERICHTSLINIE').map((hint) => hint.nodeIds)).toEqual([['P002']])
      expect(hintsOf(IST, updateNode(equalGrade, 'P002', { grade: null }), 'BERICHTSLINIE')).toEqual([])
      expect(hintsOf(equalGrade, updateNode(equalGrade, 'P003', { grade: 10 }), 'BERICHTSLINIE')).toEqual([])
    })
  })

  describe('Ziff. 5.1 Organisationsänderungen', () => {
    const IST = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Head of Ordering; FRA; 12; Ordering
    P003; Carla; Sachbearbeiterin; FRA; 9
  P004; David; Referent; FRA; 10
  P005; Greta; Head of Client Services; PAR; 12; Client Services
`)

    it('meldet eine Mehrung der Planstellen netto und nur für interne Stellen', () => {
      const soll = addNode(IST, 'P002', 'P007', POSITION)
      expect(hintsOf(IST, soll, 'PLANSTELLEN')).toMatchObject([
        {
          nodeIds: ['P007'],
          title: 'Planstellen: 5 → 6 (+1)',
          source: 'Bankinterne Kompetenzordnung, Ziff. 5.1 „Einrichtung und Veränderung von Organisationseinheiten“: Mehrung von Stellen',
        },
      ])
      expect(hintsOf(IST, addNode(IST, 'P002', 'P007', { ...POSITION, isInternal: false }), 'PLANSTELLEN')).toEqual([])
      expect(hintsOf(IST, removeNode(addNode(IST, 'P002', 'P007', POSITION), 'P004'), 'PLANSTELLEN')).toEqual([])
    })

    it('ordnet Hinweise zu Stellen außerhalb der BR-Zuständigkeit nicht dem Betriebsrat zu', () => {
      const [hint] = hintsOf(IST, addNode(IST, 'P005', 'P007', { ...POSITION, location: 'PAR' }), 'PLANSTELLEN')
      expect(hint.brRelevant).toBe(false)
    })

    it('verweist bei neuen oder geänderten Stellen auf das Grading-Committee, nicht bei Personalwechseln', () => {
      let soll = addNode(IST, 'P002', 'P007', POSITION)
      soll = updateNode(soll, 'P003', { grade: 10 })
      soll = updateNode(soll, 'P004', { title: 'Senior Referent' })
      const [hint] = hintsOf(IST, soll, 'GRADING_COMMITTEE')
      // Reihenfolge des Organigramms: P007 steht unter P002 und damit vor P004
      expect(hint.nodeIds).toEqual(['P003', 'P007', 'P004'])
      expect(hint.title).toBe('Grading-Committee: 3 Stellen mit neuer oder geänderter Einwertung')
      expect(hint.text).toContain('P003 (G9 → G10), P007 (neue Stelle), P004 (Funktion geändert)')
      expect(hint.source).toContain('Änderung und Einwertung von AT-Stellen')

      expect(hintsOf(IST, updateNode(IST, 'P003', { name: 'Emil' }), 'GRADING_COMMITTEE')).toEqual([])
    })

    it('verweist bei Änderungen der Aufbauorganisation auf MaRisk AT 8.2, nicht bei reiner Umgruppierung', () => {
      const [hint] = hintsOf(IST, moveNode(IST, 'P004', 'P002'), 'MARISK')
      expect(hint).toMatchObject({ nodeIds: ['P004'], brRelevant: true })
      expect(hint.text).toContain('Compliance, Finance (Risiko-Controlling), Credit Risk Management und Audit')
      expect(hint.source).toBe('Bankinterne Kompetenzordnung, Ziff. 5.1 „Einrichtung und Veränderung von Organisationseinheiten“: MaRisk AT 8.2')

      expect(hintsOf(IST, removeNode(IST, 'P003'), 'MARISK').map((entry) => entry.nodeIds)).toEqual([['P003']])
      expect(hintsOf(IST, updateNode(IST, 'P003', { grade: 10 }), 'MARISK')).toEqual([])
    })
  })
})

describe('analyzeObsConflicts: Konzern-Regelungsabrede (Bank SE / Service-Gesellschaft OBS)', () => {
  const AGREEMENT = 'Konzern-Regelungsabrede (Matrix- und Weisungsverbot)'
  const BANK = tree(`
P001; Anna Beispiel; Bereichsleitung; FRA; 14; PWM
  P002; Bernd Muster; Abteilungsleitung; DUS; 12
    P003; Carla Test; Sachbearbeiterin; HAM; 9
`)
  const OBS_POSITION: NodeAttributes = {
    name: 'Gregor Exempel',
    title: 'Referent Regulatorik',
    grade: 10,
    location: 'SBR',
    department: '',
    isInternal: true,
  }
  const conflictsOf = (soll: OrgTree, rule: ObsRule) =>
    analyzeObsConflicts(soll).filter((conflict) => conflict.rule === rule)

  it('meldet nichts, solange keine Stelle in Saarbrücken im Organigramm steht', () => {
    expect(analyzeObsConflicts(BANK)).toEqual([])
    expect(analyzeObsConflicts([])).toEqual([])
  })

  describe('Prüffall A: Eingliederung in das Organigramm der Bank SE', () => {
    it('meldet eine Stelle in Saarbrücken mit Alarmtext und Fundstelle Ziff. 1 b)', () => {
      const soll = addNode(BANK, 'P002', 'P007', OBS_POSITION)
      expect(conflictsOf(soll, 'OBS_EINGLIEDERUNG')).toEqual([
        {
          rule: 'OBS_EINGLIEDERUNG',
          nodeIds: ['P007'],
          brRelevant: true,
          title: 'P007 Gregor Exempel: Eingliederung in das Organigramm der Bank SE',
          text:
            '🚨 Unzulässige gesellschaftsübergreifende Eingliederung: Stelle P007 Gregor Exempel aus Saarbrücken (OBS) ' +
            'darf nicht im Organigramm der Bank SE abgebildet werden ' +
            '[Ziff. 1 b) Konzern-Regelungsabrede (Matrix- und Weisungsverbot)].',
          source: `${AGREEMENT}, Ziff. 1 b)`,
        },
      ])
    })

    it('meldet jede Stelle einzeln, auch vakante und solche mit Klarnamen, und stets für den Betriebsrat', () => {
      const soll = tree(`
P001; Anna Beispiel; Bereichsleitung; Saarbrücken; 14
  P002; vakant; Referent; saarbruecken; 10
  P003; Carla Test; Sachbearbeiterin; FRA; 9
`)
      const conflicts = conflictsOf(soll, 'OBS_EINGLIEDERUNG')
      expect(conflicts.map((conflict) => conflict.nodeIds)).toEqual([['P001'], ['P002']])
      expect(conflicts.every((conflict) => conflict.brRelevant)).toBe(true)
      expect(conflicts[0].text).toContain('Stelle P001 Anna Beispiel aus Saarbrücken (OBS)')
      expect(conflicts[1].text).toContain('Stelle P002 (vakant) aus Saarbrücken (OBS)')
    })

    it('meldet auch eine Stelle, die schon im IST in Saarbrücken stand, denn geprüft wird der SOLL-Baum', () => {
      const ist = addNode(BANK, 'P002', 'P007', OBS_POSITION)
      const soll = updateNode(ist, 'P007', { grade: 11 })
      expect(conflictsOf(soll, 'OBS_EINGLIEDERUNG')).toHaveLength(1)
    })
  })

  describe('Prüffall B: Weisungs- und Berichtslinie', () => {
    it('meldet eine Berichtslinie von der Bank zur OBS mit Alarmtext und Fundstelle Ziff. 1 a)', () => {
      const soll = addNode(BANK, 'P002', 'P007', OBS_POSITION)
      expect(conflictsOf(soll, 'OBS_WEISUNGSLINIE')).toEqual([
        {
          rule: 'OBS_WEISUNGSLINIE',
          nodeIds: ['P002', 'P007'],
          brRelevant: true,
          title: 'Berichtslinie P002 → P007',
          text:
            '🚨 Verstoß gegen Weisungsverbot / Matrixverbot: Berichtslinie zwischen P002 (DUS) und P007 (SBR) unzulässig. ' +
            'Es existiert keine Matrixorganisation; fachliche und disziplinarische Weisungen sind gesellschaftsfremd ' +
            'unzulässig [Ziff. 1 a) Konzern-Regelungsabrede (Matrix- und Weisungsverbot)].',
          source: `${AGREEMENT}, Ziff. 1 a)`,
        },
      ])
    })

    it('meldet auch die umgekehrte Richtung, jeweils mit der Führungskraft zuerst', () => {
      const soll = tree(`
P001; Anna Beispiel; Bereichsleitung; FRA; 14
  P002; Gregor Exempel; Abteilungsleitung; SBR; 12
    P003; Carla Test; Sachbearbeiterin; HAM; 9
`)
      const texts = conflictsOf(soll, 'OBS_WEISUNGSLINIE').map((conflict) => conflict.text)
      expect(texts).toHaveLength(2)
      expect(texts[0]).toContain('Berichtslinie zwischen P001 (FRA) und P002 (SBR) unzulässig')
      expect(texts[1]).toContain('Berichtslinie zwischen P002 (SBR) und P003 (HAM) unzulässig')
    })

    it('meldet keine Linie innerhalb der OBS und keine zu extern geführten Stellen ohne Standort', () => {
      const soll = tree(`
P001; Gregor Exempel; Bereichsleitung; SBR; 14
  P002; Hanna Test; Referentin; SBR; 10
  P003; Karl Extern; Berater; EXT
`)
      expect(conflictsOf(soll, 'OBS_WEISUNGSLINIE')).toEqual([])
      // Die Stellen selbst bleiben ein Konflikt nach Prüffall A.
      expect(conflictsOf(soll, 'OBS_EINGLIEDERUNG').map((conflict) => conflict.nodeIds)).toEqual([['P001'], ['P002']])
    })

    it('meldet jede Linie einzeln und nennt zuerst die Eingliederungen, dann die Weisungslinien', () => {
      let soll = addNode(BANK, 'P002', 'P007', OBS_POSITION)
      soll = addNode(soll, 'P002', 'P008', { ...OBS_POSITION, name: 'Hanna Test' })
      expect(analyzeObsConflicts(soll).map((conflict) => `${conflict.rule}:${conflict.nodeIds.join('>')}`)).toEqual([
        'OBS_EINGLIEDERUNG:P007',
        'OBS_EINGLIEDERUNG:P008',
        'OBS_WEISUNGSLINIE:P002>P007',
        'OBS_WEISUNGSLINIE:P002>P008',
      ])
    })
  })

  it('lässt Stellen in Saarbrücken bei den Hinweisen zur Kompetenzordnung außerhalb der BR-Zuständigkeit', () => {
    const soll = addNode(BANK, 'P002', 'P007', OBS_POSITION)
    const [planstellen] = hintsOf(BANK, soll, 'PLANSTELLEN')
    expect(planstellen).toMatchObject({ nodeIds: ['P007'], brRelevant: false })
  })
})
