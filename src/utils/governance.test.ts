import { describe, expect, it } from 'vitest'
import type { OrgTree } from '../types.ts'
import { analyzeObsConflicts, type ObsRule } from './governance.ts'
import { parseQuickInput } from './quickInput.ts'
import { addNode, updateNode, type NodeAttributes } from './treeEdit.ts'

function tree(text: string): OrgTree {
  const result = parseQuickInput(text)
  expect(result.issues).toEqual([])
  return result.tree
}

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
})
