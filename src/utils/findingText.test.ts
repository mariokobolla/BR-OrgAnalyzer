import { describe, expect, it } from 'vitest'
import type { EmployeeNode, OrgTree } from '../types.ts'
import { analyzeDiff } from './betrvg.ts'
import { describeOccupation, nodeLabelWithNumber, personLabel } from './findingText.ts'
import { parseQuickInput } from './quickInput.ts'
import { flattenTree } from './tree.ts'
import { addNode, fillVacancy } from './treeEdit.ts'

const IST = parseQuickInput(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Head of Ordering; FRA; 12; Ordering
    P012; N.N.; Senior Analyst; FRA; 11
  P005; Emil Probe; Sachbearbeiter; FRA; 9; ; ; ; b10003
  P006; ; Analystin; FRA; 8; ; ; ; x123456
`).tree

const node = (tree: OrgTree, id: string): EmployeeNode => flattenTree(tree).find((candidate) => candidate.id === id)!

describe('personLabel und nodeLabelWithNumber', () => {
  it('zeigen Name mit Personalnummer, ohne Namen nur die Nummer und bei Vakanz keine Person', () => {
    expect(personLabel(node(IST, 'P005'))).toBe('Emil Probe [b10003]')
    expect(personLabel(node(IST, 'P002'))).toBe('Bernd')
    expect(personLabel(node(IST, 'P006'))).toBe('x123456')
    expect(personLabel(node(IST, 'P012'))).toBe('')

    expect(nodeLabelWithNumber(node(IST, 'P005'))).toBe('P005 Emil Probe [b10003] (Sachbearbeiter)')
    expect(nodeLabelWithNumber(node(IST, 'P012'))).toBe('P012 Senior Analyst (vakant)')
  })
})

describe('describeOccupation', () => {
  const occupy = (backfill: boolean, sourceId = 'P005') => {
    const soll = fillVacancy(IST, sourceId, 'P012', { backfill })
    return describeOccupation({
      target: node(soll, 'P012'),
      previousId: sourceId,
      backfill,
      findings: analyzeDiff(IST, soll).findings,
    })
  }

  it('nennt Versetzung und Höhergruppierung sowie die Nachbesetzung der bisherigen Stelle', () => {
    expect(occupy(true)).toBe(
      'P012 mit Emil Probe [b10003] besetzt (§ 99 Versetzung, Höhergruppierung G9 → G11 erkannt). ' +
        'P005 wird zur Nachbesetzung vakant (Ausschreibung § 93 prüfen).',
    )
  })

  it('weist ohne Nachbesetzung auf den Wegfall der bisherigen Stelle hin und erkennt Rückgruppierungen', () => {
    expect(occupy(false)).toContain('P005 entfällt.')
    // Anna (Grade 14) besetzt die Stelle mit Grade 11
    expect(occupy(true, 'P001')).toContain('Versetzung, Rückgruppierung G14 → G11 erkannt')
  })

  it('erkennt eine Person, die im IST nirgends geführt ist, als Zugang', () => {
    const ist = parseQuickInput(
      [
        'P001; Anna; Bereichsleitung; FRA; 14; PWM',
        '  P002; Bernd; Head of Ordering; FRA; 12; Ordering',
        '    P012; N.N.; Senior Analyst; FRA; 11',
      ].join('\n'),
    ).tree
    // Die Person kommt erst im SOLL als neue Stelle P007 dazu und besetzt dann die Vakanz.
    const withNewcomer = addNode(ist, 'P001', 'P007', {
      name: 'Sabine Neuzugang',
      title: 'Referentin',
      grade: 10,
      location: 'FRA',
      department: '',
      isInternal: true,
    })
    const soll = fillVacancy(withNewcomer, 'P007', 'P012', { backfill: true })

    const text = describeOccupation({
      target: node(soll, 'P012'),
      previousId: 'P007',
      backfill: true,
      findings: analyzeDiff(ist, soll).findings,
    })
    expect(text).toContain('P012 mit Sabine Neuzugang besetzt (§ 99 Einstellung/Zugang erkannt)')
  })
})
