import { describe, expect, it } from 'vitest'
import type { EmployeeNode, FindingKind, OrgTree, PoolPerson } from '../types.ts'
import { analyzeDiff } from './betrvg.ts'
import {
  describeFinding,
  describeOccupation,
  describePoolAssignment,
  describeRelease,
  formerPositionLabel,
  nodeLabelWithNumber,
  personLabel,
  poolFindingLabel,
  poolPersonLabel,
} from './findingText.ts'
import { assignPoolPerson, releasePerson } from './pool.ts'
import { parseQuickInput } from './quickInput.ts'
import { flattenTree, indexTree } from './tree.ts'
import { addNode, fillVacancy, removeNode, updateNode } from './treeEdit.ts'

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

describe('describeFinding: Zugang, Fremdpersonal und Verbleibsanfrage', () => {
  const STAFF = parseQuickInput(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Head of Ordering; FRA; 12; Ordering
  P003; Carla; Sachbearbeiterin; FRA; 9
  P004; Karl Extern; Berater; FRA; ; ; EXT
`).tree
  const NEW_EXTERNAL = {
    name: 'Lena Extern',
    title: 'Beraterin',
    grade: null,
    location: 'FRA',
    department: '',
    isInternal: false,
  }

  function textOf(soll: OrgTree, kind: FindingKind, nodeId: string) {
    const finding = analyzeDiff(STAFF, soll).findings.find(
      (candidate) => candidate.kind === kind && candidate.nodeId === nodeId,
    )!
    return describeFinding(finding, indexTree(STAFF), indexTree(soll))
  }

  const NEW_INTERNAL = {
    name: 'Lena Neu',
    title: 'Referentin',
    grade: 9,
    location: 'FRA',
    department: '',
    isInternal: true,
  }

  it('nennt bei einer Einstellung die Eingruppierung als Teil der Maßnahme und die Ausschreibung', () => {
    const soll = addNode(STAFF, 'P002', 'P012', NEW_INTERNAL)
    const text = textOf(soll, 'ZUGANG_99', 'P012')

    expect(text).toMatchObject({
      measure: 'Einstellung / Zugang',
      badge: '§ 99 Einstellung/Eingruppierung: neue Stelle besetzt',
      reason: 'Neue Stelle mit Besetzung',
      before: 'nicht vorhanden',
      after: 'besetzt mit Lena Neu (Grade 9)',
    })
    expect(text.assessment).toContain('Einstellung')
    expect(text.assessment).toContain('Versetzung (§ 95 Abs. 3 BetrVG)')
    expect(text.assessment).toContain('Arbeitsplatz und die Eingruppierung mitteilen (§ 99 Abs. 1 BetrVG)')
    expect(text.assessment).toContain('Die Eingruppierung (Grade 9) ist Teil der Maßnahme')
    expect(text.assessment).toContain('Vergleich mit gleichwertigen Stellen')
    expect(text.assessment).toContain('intern ausgeschrieben wurde (§ 93 BetrVG)')
    expect(text.assessment).toContain('§ 99 Abs. 2 Nr. 5 BetrVG')
    expect(text.assessment).not.toContain('Fremdpersonal')
  })

  it('fragt ohne erfasste Eingruppierung nach der vorgesehenen Einstufung', () => {
    const soll = addNode(STAFF, 'P002', 'P012', { ...NEW_INTERNAL, grade: null })
    const text = textOf(soll, 'ZUGANG_99', 'P012')

    expect(text.after).toBe('besetzt mit Lena Neu (ohne Eingruppierung)')
    expect(text.assessment).toContain('keine Eingruppierung erfasst (z. B. AT-Stelle)')
    expect(text.assessment).not.toContain('Teil der Maßnahme')
  })

  it('unterscheidet die Neubesetzung einer Stelle und behandelt externe Personen als Eingliederung', () => {
    const replaced = textOf(updateNode(STAFF, 'P003', { name: 'Lena Neu' }), 'ZUGANG_99', 'P003')
    expect(replaced).toMatchObject({
      badge: '§ 99 Einstellung/Eingruppierung: neu besetzt',
      reason: 'Stelle neu besetzt (bisher Carla)',
      before: 'besetzt mit Carla',
      after: 'besetzt mit Lena Neu (Grade 9)',
    })

    const external = textOf(addNode(STAFF, 'P002', 'P012', NEW_EXTERNAL), 'ZUGANG_99', 'P012')
    expect(external.badge).toBe('§ 99 Einstellung: neue Stelle besetzt')
    expect(external.after).toBe('besetzt mit Lena Extern')
    expect(external.assessment).toContain('Eingliederung einer externen Person')
    expect(external.assessment).toContain('§ 14 Abs. 3 AÜG')
    expect(external.assessment).toContain('Prüfhinweis Fremdpersonal (§ 92, § 80 Abs. 2 BetrVG)')
    expect(external.assessment).toContain('§ 93 BetrVG')
    expect(external.assessment).not.toContain('Eingruppierung')
  })

  it('beschreibt Fremdpersonal mit § 92 und § 80 Abs. 2 BetrVG und weist auf die Vertragsgrundlage hin', () => {
    const text = textOf(addNode(STAFF, 'P002', 'P012', NEW_EXTERNAL), 'FREMDPERSONAL_92', 'P012')
    expect(text).toMatchObject({
      measure: 'Fremdpersonal',
      reason: 'Neue Stelle mit externer Besetzung',
      before: 'nicht vorhanden',
      after: 'extern besetzt mit Lena Extern',
    })
    expect(text.badge).toContain('§ 92 / § 80 Abs. 2')
    expect(text.assessment).toContain('§ 80 Abs. 2 BetrVG')
    expect(text.assessment).toContain('§ 92 BetrVG')
    expect(text.assessment).toContain('§ 14 Abs. 3 AÜG')
    expect(text.assessment).not.toContain('§ 92a')
  })

  it('nennt beim Ersatz von Eigenpersonal die bisherige Besetzung und die Beschäftigungssicherung', () => {
    const soll = updateNode(STAFF, 'P003', { name: 'Lena Extern', isInternal: false })
    const text = textOf(soll, 'FREMDPERSONAL_92', 'P003')
    expect(text).toMatchObject({
      reason: 'Eigenpersonal (Carla) wird durch externe Besetzung ersetzt',
      before: 'intern besetzt mit Carla',
      after: 'extern besetzt mit Lena Extern',
    })
    expect(text.assessment).toContain('§ 92a BetrVG')

    const status = textOf(updateNode(STAFF, 'P003', { isInternal: false }), 'FREMDPERSONAL_92', 'P003')
    expect(status).toMatchObject({
      reason: 'Bisher interne Person wird im SOLL extern geführt',
      before: 'intern geführt',
      after: 'extern geführt',
    })
    expect(status.badge).toContain('Wird extern geführt')
  })

  it('stellt den Wegfall von Eigenpersonal als Verbleibsanfrage dar, den von Externen nicht', () => {
    const removed = textOf(removeNode(STAFF, 'P003'), 'WEGFALL', 'P003')
    expect(removed.badge).toBe('Entfällt im SOLL – Verbleibsanfrage')
    expect(removed.assessment).toContain('Verbleibsanfrage')
    expect(removed.assessment).toContain('§ 99 BetrVG')
    expect(removed.assessment).toContain('§ 102 BetrVG')
    expect(removed.assessment).toContain('§§ 111 ff. BetrVG')

    const vacated = textOf(updateNode(STAFF, 'P003', { name: '' }), 'WEGFALL', 'P003')
    expect(vacated.badge).toBe('Bisherige Besetzung entfällt: Carla – Verbleibsanfrage')

    const external = textOf(removeNode(STAFF, 'P004'), 'WEGFALL', 'P004')
    expect(external.badge).toBe('Entfällt im SOLL')
    expect(external.assessment).toContain('§ 80 Abs. 2 BetrVG')
    expect(external.assessment).not.toContain('Verbleibsanfrage')
  })
})

describe('Mitarbeiter-Pool: Befundtexte und Rückmeldungen', () => {
  const state = releasePerson({ soll: IST, sollPool: [] }, 'P005', 'VACATE', IST)
  const findings = analyzeDiff(IST, state.soll, state.sollPool).findings
  const textOf = (kind: FindingKind) =>
    describeFinding(findings.find((finding) => finding.kind === kind)!, indexTree(IST), indexTree(state.soll))

  it('beschreibt die Person im Pool als offene Verbleibsanfrage mit § 102 Abs. 3 Nr. 3 BetrVG und § 111 BetrVG', () => {
    const pooled = textOf('VERBLEIB_POOL')

    expect(pooled).toMatchObject({
      measure: 'Mitarbeiter-Pool',
      badge: 'Im Pool – Verbleib ungeklärt',
      reason: 'Person ohne Planstelle / Verbleib ungeklärt',
      before: 'bisher P005 Sachbearbeiter, Grade 9, FRA',
      after: 'ohne Planstelle, Verbleib ungeklärt',
    })
    expect(pooled.assessment).toContain('§ 102 Abs. 3 Nr. 3 BetrVG')
    expect(pooled.assessment).toContain('§ 1 Abs. 2 KSchG')
    expect(pooled.assessment).toContain('§§ 111 ff. BetrVG')

    const external = describeFinding(
      analyzeDiff(IST, IST, [{ ...state.sollPool[0], isInternal: false }]).findings[0],
      indexTree(IST),
      indexTree(IST),
    )
    expect(external.assessment).toContain('Externe Person ohne Planstelle')
    expect(external.assessment).not.toContain('§ 111')
  })

  it('verweist beim Wegfall der bisherigen Besetzung auf den Pool, statt eine zweite Verbleibsanfrage zu stellen', () => {
    const departure = textOf('WEGFALL')
    expect(departure.badge).toBe('Bisherige Besetzung im Pool: Emil Probe')
    expect(departure.reason).toBe('Bisherige Besetzung im SOLL nicht mehr auf der Stelle, sondern im Mitarbeiter-Pool')
    expect(departure.assessment).toContain('Mitarbeiter-Pool')
    expect(departure.assessment).not.toContain('Verbleibsanfrage:')

    expect(textOf('NEUE_STELLE_93').reason).toBe('Bisherige Besetzung (Emil Probe) wechselt in den Mitarbeiter-Pool')

    const dissolved = releasePerson({ soll: IST, sollPool: [] }, 'P005', 'DISSOLVE', IST)
    const removed = analyzeDiff(IST, dissolved.soll, dissolved.sollPool).findings.find(
      (finding) => finding.kind === 'WEGFALL',
    )!
    expect(describeFinding(removed, indexTree(IST), indexTree(dissolved.soll))).toMatchObject({
      measure: 'Stelle entfällt',
      badge: 'Entfällt im SOLL – Person im Pool',
      after: 'nicht mehr vorhanden',
    })
  })

  it('beschriftet Personen im Pool mit Personalnummer und bisheriger Stelle', () => {
    const [person] = state.sollPool
    expect(poolPersonLabel(person)).toBe('Emil Probe [b10003]')
    expect(poolPersonLabel({ name: '', personnelNumber: 'x123456' })).toBe('x123456')
    expect(poolPersonLabel({ name: 'Bernd' })).toBe('Bernd')
    expect(formerPositionLabel(person)).toBe('P005 Sachbearbeiter, Grade 9, FRA')
    expect(formerPositionLabel({ oldNodeId: '', oldTitle: '', oldGrade: null, oldLocation: '' })).toBe(
      'ohne Bezeichnung, ohne Eingruppierung, ohne Standort',
    )

    const labelled = analyzeDiff(IST, state.soll, state.sollPool).findings.find(
      (finding) => finding.kind === 'VERBLEIB_POOL',
    )!
    expect(labelled.kind === 'VERBLEIB_POOL' && poolFindingLabel(labelled)).toBe('Emil Probe [b10003]')
    const unnamed: PoolPerson = { ...person, name: '', personnelNumber: 'x123456' }
    const [anonymous] = analyzeDiff(IST, IST, [unnamed]).findings
    expect(anonymous.kind === 'VERBLEIB_POOL' && poolFindingLabel(anonymous)).toBe('x123456')
  })

  it('meldet nach dem Besetzen aus dem Pool Maßnahme und verbleibende Personen im Pool', () => {
    const assigned = assignPoolPerson(state, 0, 'P012')
    const target = node(assigned.soll, 'P012')
    const describe = (remaining: number) =>
      describePoolAssignment({
        target,
        findings: analyzeDiff(IST, assigned.soll, assigned.sollPool).findings,
        remaining,
      })

    expect(describe(0)).toBe(
      'P012 mit Emil Probe [b10003] aus dem Pool besetzt (§ 99 Versetzung, Höhergruppierung G9 → G11 erkannt). ' +
        'Der Mitarbeiter-Pool ist jetzt leer.',
    )
    expect(describe(1)).toContain('Im Mitarbeiter-Pool liegt noch 1 Person.')
    expect(describe(3)).toContain('Im Mitarbeiter-Pool liegen noch 3 Personen.')
  })

  it('meldet nach dem Entfernen einer besetzten Stelle, was mit Stelle und Person geschieht', () => {
    expect(describeRelease('VACATE', 'P005', 'Emil Probe [b10003]')).toBe(
      'P005 ist jetzt vakant (Ausschreibung § 93 prüfen). Emil Probe [b10003] liegt im Mitarbeiter-Pool (ohne Stelle, Verbleib ungeklärt).',
    )
    expect(describeRelease('DISSOLVE', 'P005', 'Emil Probe [b10003]')).toBe(
      'P005 entfällt. Emil Probe [b10003] liegt im Mitarbeiter-Pool (ohne Stelle, Verbleib ungeklärt).',
    )
    expect(describeRelease('REMOVE', 'P005', 'Emil Probe [b10003]')).toBe(
      'P005 und Emil Probe [b10003] sind entfernt (kein Pool). Im Vergleich gilt das als Wegfall.',
    )
  })
})
