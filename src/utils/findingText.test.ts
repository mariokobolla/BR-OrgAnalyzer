import { describe, expect, it } from 'vitest'
import type { EmployeeNode, FindingKind, OrgTree, PoolPerson } from '../types.ts'
import { analyzeDiff } from './betrvg.ts'
import {
  describeBuyerCleanup,
  describeBuyerObjection,
  describeFinding,
  describeObjection,
  describeOccupation,
  describePoolAssignment,
  describePoolMove,
  describeRelease,
  describeSuggestionAccepted,
  describeTransferBlocked,
  formerPositionLabel,
  nodeLabelWithNumber,
  personLabel,
  poolFindingLabel,
  poolPersonLabel,
} from './findingText.ts'
import {
  acceptSuggestedOccupant,
  assignPoolPerson,
  objectToTransfer,
  releasePerson,
  setSuggestedTarget,
  setTransferConsent,
  type PlanState,
} from './pool.ts'
import { parseQuickInput } from './quickInput.ts'
import { flattenTree, indexTree } from './tree.ts'
import { addNode, fillVacancy, moveNode, removeNode, updateNode } from './treeEdit.ts'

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

describe('describeFinding: Personalunion, Führungsperson, offene Eingruppierung und leitende Angestellte', () => {
  const ORG = parseQuickInput(`
P001; Anna; Bereichsleitung; FRA; ; PWM
  P002; Bernd; Abteilungsleitung; FRA; ; Ordering
    P003; Carla; Sachbearbeiterin; FRA
`).tree
  const GROUP_LEAD = { name: 'Bernd', title: 'Gruppenleitung', grade: null, location: 'FRA', department: '', isInternal: true }
  const textOf = (ist: OrgTree, soll: OrgTree, kind: FindingKind, nodeId: string) => {
    const finding = analyzeDiff(ist, soll).findings.find((candidate) => candidate.kind === kind && candidate.nodeId === nodeId)!
    return describeFinding(finding, indexTree(ist), indexTree(soll))
  }

  it('beschreibt die zusätzliche Stelle in Personalunion als Indiz für eine Versetzung, nicht als Einstellung', () => {
    const soll = moveNode(addNode(ORG, 'P002', 'P010', GROUP_LEAD), 'P003', 'P010')
    const text = textOf(ORG, soll, 'VERSETZUNG_99', 'P010')

    expect(text).toMatchObject({
      measure: 'Versetzung',
      badge: '§ 99 Versetzung: Personalunion mit P002',
      reason: 'Zusätzliche Stelle in Personalunion (weiterhin auf P002)',
      before: 'Stelle: P002 Bernd (Abteilungsleitung)',
      after: 'Stellen: P002 Bernd (Abteilungsleitung) und zusätzlich P010 Bernd (Gruppenleitung)',
    })
    expect(text.assessment).toContain('das ist keine Einstellung')
    expect(text.assessment).toContain('§ 95 Abs. 3 BetrVG')
    expect(text.assessment).toContain('Ohne Personalnummer anhand des Namens erkannt')
    expect(text.assessment).toContain('keine Eingruppierung erfasst')
  })

  it('beschreibt das Ende einer Personalunion ohne Verbleibsanfrage', () => {
    const ist = addNode(ORG, 'P002', 'P010', GROUP_LEAD)
    const text = textOf(ist, removeNode(ist, 'P010'), 'WEGFALL', 'P010')

    expect(text.badge).toBe('Personalunion endet – Person bleibt auf P002')
    expect(text.reason).toBe('Die Person gibt diese Stelle ab und bleibt auf P002 (Ende der Personalunion)')
    expect(text.assessment).toContain('keine Verbleibsanfrage')
    expect(text.assessment).toContain('Ist es eine andere Person, liegt eine Verbleibsanfrage vor')

    const freed = textOf(ist, updateNode(ist, 'P010', { name: '' }), 'NEUE_STELLE_93', 'P010')
    expect(freed.reason).toBe('Bisherige Besetzung (Bernd) bleibt auf P002; die Personalunion endet')
  })

  it('nennt die neue Führungsperson als Prüfhinweis mit der Person vorher und nachher', () => {
    const text = textOf(ORG, updateNode(ORG, 'P002', { name: 'Dora' }), 'STELLENAENDERUNG', 'P003')

    expect(text).toMatchObject({
      measure: 'Neue Führungsperson',
      badge: 'Neue Führungsperson',
      reason: 'Neue Person auf der Stelle der Führungskraft',
      before: 'Führungskraft: P002 Bernd (Abteilungsleitung)',
      after: 'Führungskraft: P002 Dora (Abteilungsleitung)',
    })
    expect(text.assessment).toContain('für sich keine Versetzung')
  })

  it('führt die offene Ein-/Umgruppierung beim Wechsel in eine Leitung als eigene Maßnahme', () => {
    const soll = addNode(updateNode(ORG, 'P003', { name: '' }), 'P002', 'P010', { ...GROUP_LEAD, name: 'Carla' })
    const withTeam = addNode(soll, 'P010', 'P011', { ...GROUP_LEAD, name: 'Emil', title: 'Sachbearbeiter' })

    expect(textOf(ORG, withTeam, 'EINGRUPPIERUNG', 'P010')).toMatchObject({
      measure: 'Ein-/Umgruppierung',
      badge: 'Ein-/Umgruppierung offen: Wechsel in eine Leitung',
      reason: 'Wechsel in eine Leitungsfunktion; keine Eingruppierung erfasst',
      after: 'Eingruppierung nicht erfasst (vorgesehene Eingruppierung erfragen)',
    })
    expect(textOf(ORG, withTeam, 'VERSETZUNG_99', 'P010').assessment).toContain(
      'Wechsel in eine Leitungsfunktion ohne erfasste Eingruppierung',
    )
  })

  it('kennzeichnet Maßnahmen für leitende Angestellte als Mitteilung nach § 105 statt als Zustimmung nach § 99', () => {
    const ist = updateNode(ORG, 'P002', { isExecutive: true })
    const soll = updateNode(ist, 'P002', { name: 'Dora' })

    const arrival = textOf(ist, soll, 'ZUGANG_99', 'P002')
    expect(arrival.measure).toBe('Einstellung / Zugang (leitende Angestellte, § 105 BetrVG)')
    expect(arrival.badge).toBe('§ 105 Mitteilung: Einstellung / Zugang')
    expect(arrival.assessment).toContain('bedarf nicht der Zustimmung nach § 99 BetrVG')

    const departure = textOf(ist, soll, 'WEGFALL', 'P002')
    expect(departure.badge).not.toContain('Verbleibsanfrage')
    expect(departure.assessment).toContain('Sprecherausschuss')
    expect(departure.assessment).toContain('keine Verbleibsanfrage')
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

  it('stellt einen Hinweis ohne Satzzeichen als eigenen Satz vor die Bewertung', () => {
    const assessmentWith = (note: string) =>
      describeFinding(
        analyzeDiff(IST, state.soll, [{ ...state.sollPool[0], note }]).findings.find(
          (finding) => finding.kind === 'VERBLEIB_POOL',
        )!,
        indexTree(IST),
        indexTree(state.soll),
      ).assessment
    const plain = textOf('VERBLEIB_POOL').assessment

    expect(assessmentWith('Im Zielbild nicht mehr aufgeführt – Verbleib klären')).toBe(
      `Im Zielbild nicht mehr aufgeführt – Verbleib klären. ${plain}`,
    )
    expect(assessmentWith('Abbau laut TOM.')).toBe(`Abbau laut TOM. ${plain}`)
    expect(assessmentWith('Abbau laut „TOM.“')).toBe(`Abbau laut „TOM.“ ${plain}`)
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

describe('Zwei Pools: Befundtexte und Rückmeldungen', () => {
  const pool2 = releasePerson({ soll: IST, sollPool: [] }, 'P005', 'VACATE', IST, undefined, true)
  const textOf = (state: PlanState, kind: FindingKind) =>
    describeFinding(
      analyzeDiff(IST, state.soll, state.sollPool).findings.find((finding) => finding.kind === kind)!,
      indexTree(IST),
      indexTree(state.soll),
    )

  it('beschreibt Pool 2 (Übergang § 613a BGB) mit Stand der Unterrichtung und Zielstelle, ohne Verbleibsanfrage', () => {
    expect(textOf(pool2, 'VERBLEIB_POOL')).toMatchObject({
      badge: 'Im Pool – Übergang vorgesehen (§ 613a BGB)',
      after: 'ohne Planstelle, Übergang vorgesehen',
    })

    const planned = setSuggestedTarget(setTransferConsent(pool2, 0, 'no_objection'), 0, 'P012')
    const text = textOf(planned, 'VERBLEIB_POOL')
    expect(text.after).toContain('Kein Widerspruch')
    expect(text.after).toContain('Zielstelle P012')
    expect(text.assessment).toContain('Ein Übergang ist kein Personalabbau')
  })

  it('beschreibt eine Person mit Widerspruch nach § 613a Abs. 6 BGB in Pool 1 als offene Verbleibsanfrage', () => {
    const objected = objectToTransfer(pool2, 0)
    const text = textOf(objected, 'VERBLEIB_POOL')

    expect(text).toMatchObject({
      measure: 'Mitarbeiter-Pool',
      badge: 'Im Pool – Widerspruch § 613a Abs. 6',
      reason: 'Person ohne Planstelle / Verbleib ungeklärt (Widerspruch gegen den Übergang, § 613a Abs. 6 BGB)',
      after: 'ohne Planstelle, Verbleib ungeklärt (Widerspruch § 613a Abs. 6 BGB)',
    })
    expect(text.assessment).toContain('widersprochen (§ 613a Abs. 6 BGB)')
    expect(text.assessment).toContain('§§ 111 ff. BetrVG')
    // Ohne Widerspruch bleibt der Text von Pool 1 unverändert.
    expect(textOf(releasePerson({ soll: IST, sollPool: [] }, 'P005', 'VACATE', IST), 'VERBLEIB_POOL').badge).toBe('Im Pool – Verbleib ungeklärt')
  })

  it('meldet das Lösen in Pool 2 und das Verschieben zwischen den Pools', () => {
    expect(describeRelease('VACATE', 'P005', 'Emil Probe [b10003]', undefined, true)).toBe(
      'P005 ist jetzt vakant (Ausschreibung § 93 prüfen). Emil Probe [b10003] liegt in Pool 2 (Übergang zum neuen Arbeitgeber, § 613a BGB; kein Personalabbau).',
    )
    expect(describeRelease('DISSOLVE', 'P005', 'Emil Probe', undefined, true)).toBe(
      'P005 entfällt. Emil Probe liegt in Pool 2 (Übergang zum neuen Arbeitgeber, § 613a BGB; kein Personalabbau).',
    )
    expect(describeRelease('VACATE', 'P003', 'Laura', 'Jonas', true)).toContain('Laura liegt in Pool 2')
    expect(describePoolMove('Emil Probe', true)).toBe(
      'Emil Probe liegt jetzt in Pool 2 (Übergang zum neuen Arbeitgeber, § 613a BGB): kein Personalabbau, keine Verbleibsanfrage.',
    )
    expect(describePoolMove('Emil Probe', false)).toContain('liegt jetzt in Pool 1 (ohne Stelle, Verbleib ungeklärt)')
  })

  it('meldet den Widerspruch mit den neu bewerteten Verbleibsanfragen und dem Hinweis zur Weiterbeschäftigung', () => {
    expect(describeObjection('Emil Probe [b10003]', 1, 30)).toBe(
      'Emil Probe [b10003] hat dem Übergang widersprochen (§ 613a Abs. 6 BGB) und liegt jetzt in Pool 1 (Verbleib ungeklärt beim ' +
        'Alt-Arbeitgeber). Verbleibsanfragen im Zuständigkeitsbereich: 1 von 30 (Orientierungswert § 111 BetrVG).',
    )
    expect(describeObjection('Emil', 31, 30, 'Weiterbeschäftigung prüfen: 1 Mitarbeitende.')).toMatch(
      /31 von 30 \(Orientierungswert § 111 BetrVG\)\. Weiterbeschäftigung prüfen: 1 Mitarbeitende\.$/,
    )
  })

  it('meldet nach dem Übernehmen eines Besetzungsvorschlags Maßnahme und Herkunft aus dem Pool', () => {
    const planned: PlanState = {
      soll: updateNode(pool2.soll, 'P012', {
        suggestedOccupants: [{ name: 'Emil Probe', personnelNumber: 'b10003', fte: 1, isInternal: true }],
      }),
      sollPool: pool2.sollPool,
    }
    const accepted = acceptSuggestedOccupant(planned, 'P012', 0)
    const input = {
      target: node(accepted.soll, 'P012'),
      findings: analyzeDiff(IST, accepted.soll, accepted.sollPool).findings,
      person: 'Emil Probe [b10003]',
    }

    expect(describeSuggestionAccepted({ ...input, fromPool: 2 })).toBe(
      'P012 mit Emil Probe [b10003] besetzt (Besetzungsvorschlag § 613a übernommen; § 99 Versetzung, Höhergruppierung G9 → G11 erkannt). ' +
        'Emil Probe [b10003] ist aus Pool 2 entfernt.',
    )
    expect(describeSuggestionAccepted({ ...input, fromPool: 1 })).toMatch(/ist aus Pool 1 entfernt\.$/)
    expect(describeSuggestionAccepted({ ...input, fromPool: null })).toMatch(/erkannt\)\.$/)
  })

  it('meldet einen Widerspruch über beide Gesellschaften: Erfassung bei der Bank SE und Bereinigung der Käufer-Niederlassung', () => {
    const cleanup = { vacated: ['B030'], proposals: ['B031', 'B032'], pooled: true }
    expect(describeBuyerCleanup(cleanup)).toBe(
      'Käufer-Niederlassung bereinigt: B030 wieder vakant (Ausschreibung § 93 prüfen), Besetzungsvorschlag an B031, B032 entfernt, ' +
        'Person aus dem Pool entfernt.',
    )
    expect(describeBuyerCleanup({ vacated: [], proposals: [], pooled: false })).toBe('')
    expect(describeBuyerCleanup(null)).toBe('')

    expect(describeBuyerObjection('Emil Probe [b10003]', 'recorded', { nodeId: 'B030', mode: 'VACATE' }, { vacated: [], proposals: [], pooled: false })).toBe(
      'Emil Probe [b10003] hat dem Übergang widersprochen (§ 613a Abs. 6 BGB): Bei der Bank SE liegt die Person jetzt in Pool 1 ' +
        '(Verbleib ungeklärt, zählt bei den Verbleibsanfragen); die Käufer-Niederlassung führt sie nicht mehr. ' +
        'B030 ist jetzt vakant (Ausschreibung § 93 prüfen).',
    )
    expect(describeBuyerObjection('Emil', 'already', null, { vacated: [], proposals: [], pooled: true })).toBe(
      'Emil: Der Widerspruch (§ 613a Abs. 6 BGB) war bei der Bank SE schon erfasst; die Käufer-Niederlassung führt die Person ' +
        'nicht mehr. Käufer-Niederlassung bereinigt: Person aus dem Pool entfernt.',
    )
    expect(describeBuyerObjection('Emil', 'unknown', { nodeId: 'B030', mode: 'DISSOLVE' }, null)).toMatch(
      /ist bei der Bank SE aber nicht zu finden: dort von Hand erfassen\. .* B030 entfällt\.$/,
    )
    expect(describeTransferBlocked('Emil')).toBe(
      'Emil hat dem Übergang widersprochen (§ 613a Abs. 6 BGB) und bleibt bei der Bank SE: keine Stelle bei der Käufer-Niederlassung.',
    )
    // Käufer-Niederlassung im Aufbau: Es gibt nur den Pool „Übergang ohne Stelle“.
    expect(describeRelease('VACATE', 'B030', 'Emil', undefined, true, 'de', true)).toBe(
      'B030 ist jetzt vakant (Ausschreibung § 93 prüfen). Emil liegt im Pool „Übergang ohne Stelle“ (§ 613a BGB; Zuordnung offen).',
    )
  })

  it('nennt in Pool 2 den Zugang der Unterrichtung und das Ende der Widerspruchsfrist', () => {
    const informed = { ...pool2, sollPool: pool2.sollPool.map((person) => ({ ...person, transferNoticeDate: '2026-11-10' })) }
    const finding = analyzeDiff(IST, informed.soll, informed.sollPool).findings.find((entry) => entry.kind === 'VERBLEIB_POOL')!

    expect(describeFinding(finding, indexTree(IST), indexTree(informed.soll)).after).toBe(
      'ohne Planstelle, Übergang vorgesehen (unterrichtet am 10.11.2026, Widerspruchsfrist bis 10.12.2026)',
    )
  })
})

describe('Befundtexte bei mehreren Besetzungen je Stelle (n:1)', () => {
  const HEADER = 'ID;Name;Personalnummer;Titel;Standort;Grade;Teilzeitquote;Manager-ID'
  const SHARED = parseQuickInput(
    [
      HEADER,
      'P001;Anna;b1;Bereichsleitung;FRA;14;100%;',
      'P002;Bernd;b2;Abteilungsleitung;FRA;12;100%;P001',
      'P003;Laura Hoffmann;b20004;Sachbearbeitung;FRA;9;60%;P002',
      'P003;Jonas Richter;b20011;Sachbearbeitung;FRA;9;40%;P002',
      'P004;Carla;b4;Sachbearbeitung;FRA;9;100%;P002',
    ].join('\n'),
  ).tree
  const describeAll = (soll: OrgTree, pool: PoolPerson[] = []) => {
    const oldById = indexTree(SHARED)
    const newById = indexTree(soll)
    return analyzeDiff(SHARED, soll, pool).findings.map((finding) => ({
      finding,
      text: describeFinding(finding, oldById, newById),
    }))
  }

  it('stellt bei einer Versetzung die betroffene Person voran', () => {
    const [laura, jonas] = describeAll(moveNode(SHARED, 'P003', 'P001'))

    expect(laura.text.badge).toBe('Laura Hoffmann: § 99 Versetzung: neue Führungskraft P001')
    expect(laura.text.reason).toBe('Laura Hoffmann: Disziplinarischer Führungswechsel')
    expect(jonas.text.reason).toBe('Jonas Richter: Disziplinarischer Führungswechsel')
  })

  it('beschreibt eine Teilvakanz mit § 93 BetrVG und § 9 TzBfG', () => {
    const soll = updateNode(SHARED, 'P003', { occupants: [{ name: 'Jonas Richter', personnelNumber: 'b20011', fte: 0.4, isInternal: true }] })
    const { finding, text } = describeAll(soll).find(({ finding }) => finding.kind === 'NEUE_STELLE_93')!

    expect(finding).toMatchObject({ origin: 'TEILVAKANZ', openFte: 0.6 })
    expect(text.measure).toBe('Teilvakanz (freier Stellenanteil)')
    expect(text.badge).toBe('Teilvakanz 60 % (0,6 FTE) – Ausschreibung § 93 / Aufstockung § 9 TzBfG prüfen')
    expect(text.reason).toBe(
      'Freier Stellenanteil von 60 % (0,6 FTE) auf der weiterhin besetzten Stelle (frei geworden durch den Weggang von Laura Hoffmann)',
    )
    expect(text.before).toBe('Laura Hoffmann / Jonas Richter: 100 % von 100 % besetzt')
    expect(text.after).toBe('Jonas Richter: 40 % von 100 % besetzt, 60 % offen')
    for (const norm of ['§ 93 BetrVG', '§ 7 Abs. 1 TzBfG', '§ 9 TzBfG', '§ 7 Abs. 2 TzBfG', '§ 99 Abs. 2 Nr. 5 BetrVG']) {
      expect(text.assessment).toContain(norm)
    }
  })

  it('meldet einen geänderten Arbeitszeitanteil mit Person, alt und neu', () => {
    const soll = updateNode(SHARED, 'P003', {
      occupants: [
        { name: 'Laura Hoffmann', personnelNumber: 'b20004', fte: 0.5, isInternal: true },
        { name: 'Jonas Richter', personnelNumber: 'b20011', fte: 0.4, isInternal: true },
      ],
    })
    const change = describeAll(soll).find(({ finding }) => finding.kind === 'STELLENAENDERUNG')!

    expect(change.text.measure).toBe('Geänderter Arbeitszeitanteil')
    expect(change.text.badge).toBe('Laura Hoffmann: Arbeitszeit: 60 % → 50 %')
    expect(change.text.reason).toBe('Laura Hoffmann: Arbeitszeitanteil geändert')
    expect(change.text.before).toBe('Arbeitszeit: 60 % (0,6 FTE)')
    expect(change.text.after).toBe('Arbeitszeit: 50 % (0,5 FTE)')
    expect(change.text.assessment).toContain('§ 102 BetrVG')
    expect(change.text.assessment).toContain('§ 87 Abs. 1 Nr. 2 BetrVG')
  })

  it('nennt bei einem Zugang auf eine teilbesetzte Stelle, wer dort weiter arbeitet', () => {
    const soll = updateNode(SHARED, 'P003', {
      occupants: [
        { name: 'Laura Hoffmann', personnelNumber: 'b20004', fte: 0.6, isInternal: true },
        { name: 'Nina Neumann', personnelNumber: 'b30001', fte: 0.4, isInternal: true },
      ],
    })
    const { text } = describeAll(soll).find(({ finding }) => finding.kind === 'ZUGANG_99')!

    expect(text.badge).toBe('§ 99 Einstellung/Eingruppierung: zusätzlich besetzt')
    expect(text.reason).toBe('Person kommt zur teilbesetzten Stelle hinzu (weiter dort: Laura Hoffmann)')
    expect(text.before).toBe('besetzt mit Laura Hoffmann / Jonas Richter')
    expect(text.after).toContain('besetzt mit Nina Neumann (Grade 9), weiter Laura Hoffmann')
  })

  it('erklärt nach dem Lösen einer Teilzeitkraft, dass die Stelle bestehen bleibt und ein Anteil frei ist', () => {
    expect(describeRelease('VACATE', 'P003', 'Laura Hoffmann [b20004]', 'Jonas Richter')).toBe(
      'Laura Hoffmann [b20004] liegt im Mitarbeiter-Pool (ohne Stelle, Verbleib ungeklärt). P003 bleibt mit Jonas Richter besetzt; ' +
        'der frei gewordene Stellenanteil ist eine Teilvakanz (Ausschreibung § 93 / Aufstockung § 9 TzBfG prüfen).',
    )
    expect(describeRelease('REMOVE', 'P003', 'Laura Hoffmann', 'Jonas Richter')).toContain('Laura Hoffmann ist entfernt (kein Pool). P003 bleibt mit Jonas Richter besetzt;')
    // Das Auflösen betrifft immer die ganze Stelle.
    expect(describeRelease('DISSOLVE', 'P003', 'Laura Hoffmann', 'Jonas Richter')).toBe(describeRelease('DISSOLVE', 'P003', 'Laura Hoffmann'))
  })

  it('meldet nach dem Wechsel einer Teilzeitkraft die bestehende Stelle und die gewählte Person', () => {
    const soll = fillVacancy(
      addNode(SHARED, 'P002', 'P005', { name: '', title: 'Sachbearbeitung', grade: 9, location: 'FRA', department: '', isInternal: true }),
      'P003',
      'P005',
      { backfill: true, occupantIndex: 1 },
    )
    const findings = analyzeDiff(SHARED, soll).findings
    expect(describeOccupation({ target: node(soll, 'P005'), previousId: 'P003', backfill: true, findings, person: 'Jonas Richter [b20011]', stays: 'Laura Hoffmann' })).toBe(
      'P005 mit Jonas Richter [b20011] besetzt (§ 99 Versetzung erkannt). P003 bleibt mit Laura Hoffmann besetzt; ' +
        'der frei gewordene Stellenanteil ist eine Teilvakanz (Ausschreibung § 93 / Aufstockung § 9 TzBfG prüfen).',
    )
    expect(describePoolAssignment({ target: node(soll, 'P005'), findings, remaining: 0, person: 'Jonas Richter [b20011]' })).toBe(
      'P005 mit Jonas Richter [b20011] aus dem Pool besetzt (§ 99 Versetzung erkannt). Der Mitarbeiter-Pool ist jetzt leer.',
    )
  })
})
