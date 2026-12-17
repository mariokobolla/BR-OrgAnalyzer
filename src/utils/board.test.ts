import { describe, expect, it } from 'vitest'
import type { OrgTree, PoolPerson, RestructuringScenario, TomCapability } from '../types.ts'
import { SAMPLE_HYBRID_BANK } from '../sampleData.ts'
import { analyzeDiff, checkContinuedEmployment, countStaffReduction, isVacant } from './betrvg.ts'
import {
  acceptSuggestion,
  addScenario,
  adoptSollAsIst,
  applyMerge,
  applyTom,
  assignFromPool,
  copyIstToSoll,
  createBoard,
  dismissFromPool,
  editDecisions,
  editIst,
  editSoll,
  editTom,
  editUnitTags,
  ensureScenarios,
  linkLastStep,
  mergeBaseline,
  movePoolPerson,
  objectTransfer,
  recordDeparture,
  redoBoard,
  releaseSollPerson,
  removeDeparture,
  removeScenario,
  replaceSoll,
  sameTree,
  setPoolConsent,
  setPoolNoticeDate,
  setPoolTarget,
  stepLink,
  switchScenario,
  undoBoard,
  updateDeparture,
  updateScenario,
  type Board,
} from './board.ts'
import { NO_DECISIONS, withDecision, type DecisionMap } from './decisions.ts'
import { exportToMeetingMarkdown, importFromMeetingMarkdown } from './markdownExport.ts'
import { setUnitTags } from './perimeter.ts'
import { parseQuickInput } from './quickInput.ts'
import { flattenTree } from './tree.ts'
import { addNode, fillVacancy, moveNode, removeNode, updateNode, type NodeAttributes } from './treeEdit.ts'

function tree(text: string): OrgTree {
  const result = parseQuickInput(text)
  expect(result.issues).toEqual([])
  return result.tree
}

const IST = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Head of Ordering; FRA; 12; Ordering
    P003; Carla; Sachbearbeiterin; FRA; 9
    P004; David; Sachbearbeiter; FRA; 9
  P005; Emil Probe; Referent; FRA; 10
`)

const NEW_POSITION: NodeAttributes = {
  name: '',
  title: 'Senior Analyst PWM',
  grade: 11,
  location: 'FRA',
  department: '',
  isInternal: true,
}

const node = (from: OrgTree, id: string) => flattenTree(from).find((candidate) => candidate.id === id)!
const findings = (board: Board) =>
  analyzeDiff(board.ist, board.soll).findings.map((finding) => `${finding.nodeId}:${finding.kind}`)

describe('editSoll und undoBoard', () => {
  it('merkt sich Stände von IST und SOLL und ändert nichts, wenn das SOLL gleich bleibt', () => {
    const board = createBoard(IST)
    const edited = editSoll(board, (soll) => updateNode(soll, 'P003', { grade: 10 }))
    expect(edited.past).toHaveLength(1)
    expect(edited.ist).toBe(IST)
    expect(editSoll(edited, (soll) => soll)).toBe(edited)
  })

  it('macht Änderungen an IST und SOLL in umgekehrter Reihenfolge rückgängig', () => {
    const board = createBoard(IST)
    const corrected = editIst(board, (ist) => updateNode(ist, 'P003', { grade: 8 })).board
    const planned = editSoll(corrected, (soll) => moveNode(soll, 'P004', 'P005'))

    const once = undoBoard(planned)
    expect(once.soll).toBe(corrected.soll)
    expect(once.ist).toBe(corrected.ist)

    const twice = undoBoard(once)
    expect(twice.ist).toBe(IST)
    expect(twice.soll).toBe(IST)
    expect(twice.past).toEqual([])
    expect(undoBoard(twice)).toBe(twice)
  })
})

describe('editIst', () => {
  it('führt das SOLL mit, solange es dem IST entspricht', () => {
    const board = createBoard(IST)
    const result = editIst(board, (ist) => addNode(ist, 'P002', 'P006', NEW_POSITION))
    expect(result.sync).toBe('followed')
    expect(result.board.soll).toBe(result.board.ist)
    expect(editIst(board, (ist) => ist)).toMatchObject({ sync: 'unchanged', board })
  })

  it('überträgt eine Korrektur ins SOLL, ohne dort geplante Änderungen zu überschreiben', () => {
    const planned = editSoll(createBoard(IST), (soll) => updateNode(soll, 'P003', { grade: 11 }))
    const result = editIst(planned, (ist) => updateNode(updateNode(ist, 'P003', { grade: 10 }), 'P004', { grade: 8 }))

    expect(result.sync).toBe('merged')
    expect(node(result.board.soll, 'P003').grade).toBe(11)
    expect(node(result.board.soll, 'P004').grade).toBe(8)
    // P004 wurde nur im IST berichtigt: kein Scheinbefund. P003 bleibt eine Höhergruppierung, jetzt ab Grade 10.
    expect(findings(result.board)).toEqual(['P003:HOEHERGRUPPIERUNG'])
    expect(analyzeDiff(result.board.ist, result.board.soll).findings[0]).toMatchObject({ oldGrade: 10, newGrade: 11 })
  })

  it('übernimmt eine korrigierte Unterstellung nur dort, wo das SOLL nicht selbst umhängt', () => {
    const planned = editSoll(createBoard(IST), (soll) => moveNode(soll, 'P003', 'P005'))
    const result = editIst(planned, (ist) => moveNode(moveNode(ist, 'P003', 'P001'), 'P004', 'P005'))

    expect(result.sync).toBe('merged')
    expect(node(result.board.soll, 'P003').managerId).toBe('P005')
    expect(node(result.board.soll, 'P004').managerId).toBe('P005')
    expect(findings(result.board)).toEqual(['P003:VERSETZUNG_99'])
  })

  it('überträgt eine korrigierte Strukturrolle ins SOLL und lässt dort geplante Rollen unberührt – ohne Scheinbefund', () => {
    const planned = editSoll(createBoard(IST), (soll) =>
      updateNode(soll, 'P002', { structureRole: 'abteilungsleitung' }),
    )
    const result = editIst(planned, (ist) =>
      updateNode(updateNode(ist, 'P002', { structureRole: 'gruppenleitung' }), 'P003', { structureRole: 'fachstruktur' }),
    )

    expect(result.sync).toBe('merged')
    expect(node(result.board.soll, 'P002').structureRole).toBe('abteilungsleitung')
    expect(node(result.board.soll, 'P003').structureRole).toBe('fachstruktur')
    expect(findings(result.board)).toEqual([])
  })

  it('überträgt einen korrigierten Stellenanteil ins SOLL und lässt dort geplante Anteile unberührt', () => {
    const planned = editSoll(createBoard(IST), (soll) => updateNode(soll, 'P002', { fte: 0.5 }))
    const result = editIst(planned, (ist) => updateNode(updateNode(ist, 'P002', { fte: 0.8 }), 'P003', { fte: 0.6 }))

    expect(result.sync).toBe('merged')
    expect(node(result.board.soll, 'P002').fte).toBe(0.5)
    expect(node(result.board.soll, 'P003').fte).toBe(0.6)
    // Nur der geplante Wechsel 80 % → 50 % ist ein Hinweis; P003 wurde nur im IST berichtigt: kein Scheinbefund.
    expect(findings(result.board)).toEqual(['P002:STELLENAENDERUNG'])
    expect(analyzeDiff(result.board.ist, result.board.soll).findings[0]).toMatchObject({ oldFte: 0.8, newFte: 0.5 })
  })

  it('ergänzt eine neue IST-Stelle im SOLL, notfalls unter der nächsthöheren vorhandenen Führungskraft', () => {
    const planned = editSoll(createBoard(IST), (soll) => removeNode(soll, 'P002'))
    const result = editIst(planned, (ist) => addNode(ist, 'P002', 'P006', NEW_POSITION))

    expect(result.sync).toBe('merged')
    expect(node(result.board.soll, 'P006').managerId).toBe('P001')
    expect(node(result.board.soll, 'P002')).toBeUndefined()
  })

  it('entfernt eine im IST gestrichene Stelle aus dem SOLL und lässt ihr Team aufrücken', () => {
    const planned = editSoll(createBoard(IST), (soll) => updateNode(soll, 'P003', { grade: 11 }))
    const result = editIst(planned, (ist) => removeNode(ist, 'P002'))

    expect(result.sync).toBe('merged')
    expect(flattenTree(result.board.soll).map((candidate) => candidate.id)).toEqual(['P001', 'P003', 'P004', 'P005'])
    expect(node(result.board.soll, 'P003')).toMatchObject({ managerId: 'P001', grade: 11 })
    expect(findings(result.board)).toEqual(['P003:HOEHERGRUPPIERUNG'])
  })

  it('behält eine im IST gestrichene Stelle, wenn das SOLL sie selbst verändert hat', () => {
    const planned = editSoll(createBoard(IST), (soll) => updateNode(soll, 'P002', { grade: 13 }))
    const result = editIst(planned, (ist) => removeNode(ist, 'P002'))
    expect(node(result.board.soll, 'P002').grade).toBe(13)
  })

  it('meldet einen Widerspruch und lässt das SOLL dann unverändert', () => {
    const planned = editSoll(createBoard(IST), (soll) => updateNode(soll, 'P004', { personnelNumber: 'b9' }))
    const result = editIst(planned, (ist) => updateNode(ist, 'P005', { personnelNumber: 'B9' }))

    expect(result.sync).toBe('conflict')
    expect(result.issues[0].message).toContain('doppelt vergeben')
    expect(node(result.board.ist, 'P005').personnelNumber).toBe('B9')
    expect(result.board.soll).toBe(planned.soll)
  })
})

describe('mergeBaseline', () => {
  it('ergibt bei unverändertem SOLL genau den korrigierten IST-Stand', () => {
    const edits: ((ist: OrgTree) => OrgTree)[] = [
      (ist) => updateNode(ist, 'P003', { grade: 10, title: 'Referentin', personnelNumber: 'b3' }),
      (ist) => updateNode(ist, 'P002', { structureRole: 'abteilungsleitung' }),
      (ist) => addNode(ist, 'P002', 'P006', { ...NEW_POSITION, name: 'Fiona', personnelNumber: 'b6' }),
      (ist) => removeNode(ist, 'P002'),
      (ist) => moveNode(ist, 'P003', 'P005'),
      (ist) => addNode(moveNode(ist, 'P004', 'P005'), 'P004', 'P007', NEW_POSITION),
    ]
    for (const edit of edits) {
      const next = edit(IST)
      const merged = mergeBaseline(IST, next, IST)
      expect(merged.issues).toEqual([])
      expect(sameTree(merged.tree, next)).toBe(true)
    }
  })
})

describe('copyIstToSoll und adoptSollAsIst', () => {
  it('verwirft die Planung bzw. macht sie zur neuen Ausgangslage – jeweils rückgängig machbar', () => {
    const planned = editSoll(createBoard(IST), (soll) => updateNode(soll, 'P003', { grade: 11 }))

    const copied = copyIstToSoll(planned)
    expect(copied.soll).toBe(IST)
    expect(undoBoard(copied).soll).toBe(planned.soll)

    const adopted = adoptSollAsIst(planned)
    expect(adopted.ist).toBe(planned.soll)
    expect(findings(adopted)).toEqual([])
    expect(undoBoard(adopted).ist).toBe(IST)

    const unchanged = createBoard(IST)
    expect(copyIstToSoll(unchanged)).toBe(unchanged)
    expect(adoptSollAsIst(unchanged)).toBe(unchanged)
  })
})

describe('sameTree', () => {
  it('vergleicht Stellen, Angaben und Unterstellung, nicht die Reihenfolge innerhalb einer Ebene', () => {
    const reordered = moveNode(moveNode(IST, 'P003', 'P001'), 'P003', 'P002')
    expect(flattenTree(reordered).map((candidate) => candidate.id)).not.toEqual(flattenTree(IST).map((c) => c.id))
    expect(sameTree(IST, reordered)).toBe(true)
    expect(sameTree(IST, updateNode(IST, 'P003', { grade: 10 }))).toBe(false)
    expect(sameTree(IST, updateNode(IST, 'P002', { structureRole: 'gruppenleitung' }))).toBe(false)
    expect(sameTree(IST, updateNode(IST, 'P002', { fte: 0.5 }))).toBe(false)
    expect(sameTree(IST, updateNode(updateNode(IST, 'P002', { fte: 0.5 }), 'P002', { fte: 1 }))).toBe(true)
    expect(sameTree(IST, removeNode(IST, 'P005'))).toBe(false)
  })

  it('unterscheidet Besetzungen und Stellenkapazität (n:1)', () => {
    const shared = updateNode(IST, 'P003', {
      occupants: [
        { name: 'Carla', personnelNumber: 'b3', fte: 0.6, isInternal: true },
        { name: 'Jonas Richter', personnelNumber: 'b11', fte: 0.4, isInternal: true },
      ],
    })
    expect(sameTree(shared, structuredClone(shared))).toBe(true)
    expect(sameTree(IST, shared)).toBe(false)
    const changedShare = updateNode(shared, 'P003', {
      occupants: [
        { name: 'Carla', personnelNumber: 'b3', fte: 0.6, isInternal: true },
        { name: 'Jonas Richter', personnelNumber: 'b11', fte: 0.3, isInternal: true },
      ],
    })
    expect(sameTree(shared, changedShare)).toBe(false)
    expect(sameTree(shared, updateNode(shared, 'P003', { positionCapacity: 0.8 }))).toBe(false)
  })
})

describe('Baseline-Abgleich bei mehreren Besetzungen je Stelle (n:1)', () => {
  const CARLA = { name: 'Carla', personnelNumber: 'b3', fte: 0.6, isInternal: true }
  const JONAS = { name: 'Jonas Richter', personnelNumber: 'b11', fte: 0.4, isInternal: true }

  it('überträgt eine IST-Korrektur der Besetzung ins SOLL, solange das SOLL die Stelle nicht verändert hat', () => {
    const planned = editSoll(createBoard(IST), (soll) => updateNode(soll, 'P004', { grade: 10 }))
    const result = editIst(planned, (ist) => updateNode(ist, 'P003', { occupants: [CARLA, JONAS] }))

    expect(result.sync).toBe('merged')
    expect(node(result.board.soll, 'P003').occupants).toEqual([CARLA, JONAS])
    expect(node(result.board.soll, 'P004').grade).toBe(10)
    // Die Korrektur ist kein Scheinbefund; nur die geplante Höhergruppierung von P004 bleibt.
    expect(findings(result.board)).toEqual(['P004:HOEHERGRUPPIERUNG'])
  })

  it('lässt eine im SOLL geplante Besetzung der Stelle unberührt', () => {
    const base = editIst(createBoard(IST), (ist) => updateNode(ist, 'P003', { occupants: [CARLA, JONAS] })).board
    const planned = editSoll(base, (soll) =>
      updateNode(soll, 'P003', { occupants: [CARLA, { ...JONAS, fte: 0.2 }] }),
    )
    const result = editIst(planned, (ist) =>
      updateNode(ist, 'P003', { occupants: [{ ...CARLA, fte: 0.5 }, JONAS], positionCapacity: 0.9 }),
    )

    expect(result.sync).toBe('merged')
    expect(node(result.board.soll, 'P003').occupants).toEqual([CARLA, { ...JONAS, fte: 0.2 }])
    expect(node(result.board.soll, 'P003')).not.toHaveProperty('positionCapacity')
    // Beide Personen weichen vom korrigierten IST ab (Carla 0,5 → 0,6, Jonas 0,4 → 0,2); 20 % der Stelle sind frei.
    expect(findings(result.board)).toEqual(['P003:STELLENAENDERUNG', 'P003:STELLENAENDERUNG', 'P003:NEUE_STELLE_93'])
  })

  it('übernimmt Korrekturen anderer Angaben der Stelle trotz geplanter Besetzung', () => {
    const base = editIst(createBoard(IST), (ist) => updateNode(ist, 'P003', { occupants: [CARLA, JONAS] })).board
    const planned = editSoll(base, (soll) => updateNode(soll, 'P003', { occupants: [CARLA] }))
    const result = editIst(planned, (ist) => updateNode(ist, 'P003', { grade: 10 }))

    expect(node(result.board.soll, 'P003')).toMatchObject({ name: 'Carla', fte: 0.6, grade: 10 })
  })
})

describe('Zwei-Sitzungen-Ablauf', () => {
  it('trennt Ausschreibung (§ 93) in Sitzung 1 von der Besetzung (§ 99) in Sitzung 2', () => {
    // Sitzung 1: neue Planstelle ohne Besetzung
    const session1 = editSoll(createBoard(IST), (soll) => addNode(soll, 'P002', 'P012', NEW_POSITION))
    expect(findings(session1)).toEqual(['P012:NEUE_STELLE_93'])
    const markdown = exportToMeetingMarkdown(session1.ist, session1.soll, analyzeDiff(session1.ist, session1.soll), {
      createdAt: '2026-01-10',
    })

    // Sitzung 2: Die Datei wird geöffnet, der damalige SOLL-Stand wird zur Ausgangslage.
    const imported = importFromMeetingMarkdown(markdown)
    const baseline = adoptSollAsIst(createBoard(imported.ist, imported.soll))
    expect(findings(baseline)).toEqual([])

    // Fall A: externe Besetzung – nur die Besetzung ist zu beschließen, nichts aus Sitzung 1 wiederholt sich.
    const external = editSoll(baseline, (soll) => updateNode(soll, 'P012', { name: 'Sabine Neuzugang' }))
    expect(findings(external)).toEqual(['P012:ZUGANG_99'])

    // Fall B: interne Besetzung durch Emil Probe (Grade 10 → 11) mit Nachbesetzung seiner alten Stelle
    const internal = editSoll(baseline, (soll) =>
      updateNode(updateNode(soll, 'P005', { name: '' }), 'P012', { name: 'Emil Probe' }),
    )
    expect(findings(internal)).toEqual(['P012:VERSETZUNG_99', 'P012:HOEHERGRUPPIERUNG', 'P005:NEUE_STELLE_93'])

    // Dieselbe Besetzung über die Operation, die auch die Oberfläche (Drag & Drop, Dialog) verwendet
    const viaOperation = editSoll(baseline, (soll) => fillVacancy(soll, 'P005', 'P012', { backfill: true }))
    expect(findings(viaOperation)).toEqual(findings(internal))
  })
})

describe('Mitarbeiter-Pool: Lebenszyklus einer Person ohne Stelle', () => {
  const poolFindings = (board: Board) => analyzeDiff(board.ist, board.soll, board.sollPool).findings
  const inquiries = (board: Board) => countStaffReduction(poolFindings(board), board.ist)
  const hint = (board: Board) => checkContinuedEmployment(poolFindings(board), board.soll)?.text
  const names = (board: Board) => board.sollPool.map((person) => person.name)
  const TITLE = 'Weiterbeschäftigung prüfen (§ 102 Abs. 3 Nr. 3 BetrVG / § 1 KSchG)'

  /** SOLL mit zwei neuen, unbesetzten Stellen P006 und P007 */
  const withVacancies = () =>
    editSoll(createBoard(IST), (soll) => addNode(addNode(soll, 'P002', 'P006', NEW_POSITION), 'P002', 'P007', NEW_POSITION))

  it('räumt eine Stelle, setzt die Person auf eine andere Vakanz und lässt den Rest im Pool', () => {
    // 1. Carla verlässt ihre Stelle (bleibt vakant), David seine (wird gestrichen): beide liegen im Pool.
    let board = releaseSollPerson(withVacancies(), 'P003', 'VACATE')
    board = releaseSollPerson(board, 'P004', 'DISSOLVE')
    expect(names(board)).toEqual(['Carla', 'David'])
    expect(isVacant(node(board.soll, 'P003'))).toBe(true)
    expect(node(board.soll, 'P004')).toBeUndefined()
    expect(inquiries(board)).toBe(2)
    expect(hint(board)).toBe(
      `${TITLE}: 2 Mitarbeitende ohne Planstelle im Pool gegenüber 3 unbesetzten Vakanzen im SOLL.`,
    )

    // 2. Carla besetzt die andere Vakanz P006: Stellenwechsel mit Höhergruppierung, nur David bleibt im Pool.
    const assigned = assignFromPool(board, 0, 'P006')
    expect(node(assigned.soll, 'P006')).toMatchObject({ name: 'Carla', title: 'Senior Analyst PWM', grade: 11 })
    expect(names(assigned)).toEqual(['David'])
    const afterwards = poolFindings(assigned)
    expect(afterwards.filter((finding) => finding.nodeId === 'P006')).toMatchObject([
      { kind: 'VERSETZUNG_99', reasons: ['STELLEN_WECHSEL'], fromNodeId: 'P003' },
      { kind: 'HOEHERGRUPPIERUNG', oldGrade: 9, newGrade: 11 },
    ])
    // Carlas bisherige Stelle ist frei geworden, ihre Besetzung wechselt auf P006 (kein Pool, kein Wegfall).
    expect(afterwards.filter((finding) => finding.nodeId === 'P003')).toMatchObject([
      { kind: 'NEUE_STELLE_93', origin: 'FREI_GEWORDEN', movedToNodeId: 'P006' },
    ])
    expect(inquiries(assigned)).toBe(1)
    expect(hint(assigned)).toBe(`${TITLE}: 1 Mitarbeitende ohne Planstelle im Pool gegenüber 2 unbesetzten Vakanzen im SOLL.`)

    // 3. Der Rest bleibt im Pool: David hat seine Stelle verloren, sein Verbleib ist ungeklärt.
    expect(afterwards.filter((finding) => finding.nodeId === 'P004')).toMatchObject([
      { kind: 'WEGFALL', positionRemoved: true, personName: 'David', personInPool: true },
      { kind: 'VERBLEIB_POOL', personName: 'David', oldTitle: 'Sachbearbeiter', oldGrade: 9 },
    ])

    // 4. Als ausgeschieden entfernt, wird daraus ein gewöhnlicher Wegfall; der Hinweis zur Weiterbeschäftigung entfällt.
    const dismissed = dismissFromPool(assigned, 0)
    expect(dismissed.sollPool).toEqual([])
    expect(poolFindings(dismissed).some((finding) => finding.kind === 'VERBLEIB_POOL')).toBe(false)
    expect(poolFindings(dismissed).filter((finding) => finding.nodeId === 'P004')).toMatchObject([
      { kind: 'WEGFALL', positionRemoved: true, personName: 'David' },
    ])
    expect(poolFindings(dismissed).find((finding) => finding.nodeId === 'P004')).not.toHaveProperty('personInPool')
    expect(inquiries(dismissed)).toBe(1)
    expect(hint(dismissed)).toBeUndefined()
  })

  it('macht jeden Schritt rückgängig, auch den Pool', () => {
    const vacancies = withVacancies()
    const released = releaseSollPerson(vacancies, 'P003', 'VACATE')
    const assigned = assignFromPool(released, 0, 'P006')
    const both = releaseSollPerson(assigned, 'P004', 'DISSOLVE')
    const dismissed = dismissFromPool(both, 0)
    expect(names(dismissed)).toEqual([])

    // Als ausgeschieden entfernt → David liegt wieder im Pool
    const back1 = undoBoard(dismissed)
    expect(names(back1)).toEqual(['David'])
    // David verlässt seine Stelle → die Stelle ist wieder da, der Pool leer (Carla hat P006)
    const back2 = undoBoard(back1)
    expect(names(back2)).toEqual([])
    expect(back2.soll).toBe(assigned.soll)
    // Carla besetzt P006 → Carla liegt wieder im Pool, P006 ist wieder vakant
    const back3 = undoBoard(back2)
    expect(back3.sollPool).toBe(released.sollPool)
    expect(isVacant(node(back3.soll, 'P006'))).toBe(true)
    // Carla verlässt ihre Stelle → alles wie zu Beginn
    const back4 = undoBoard(back3)
    expect(back4.soll).toBe(vacancies.soll)
    expect(back4.sollPool).toBe(vacancies.sollPool)
    expect(isVacant(node(back4.soll, 'P003'))).toBe(false)
  })

  it('führt „Stelle und Person komplett entfernen“ wie das bisherige Löschen, ohne Pool', () => {
    const removed = releaseSollPerson(createBoard(IST), 'P003', 'REMOVE')

    expect(node(removed.soll, 'P003')).toBeUndefined()
    expect(removed.sollPool).toEqual([])
    expect(findings(removed)).toEqual(['P003:WEGFALL'])
    expect(inquiries(removed)).toBe(1)
    expect(removed.soll).toEqual(removeNode(IST, 'P003'))
  })

  it('lässt das Board unverändert, wenn eine Aktion nicht möglich ist', () => {
    const board = withVacancies()
    expect(releaseSollPerson(board, 'P006', 'VACATE')).toBe(board)
    expect(releaseSollPerson(board, 'P999', 'REMOVE')).toBe(board)
    expect(assignFromPool(board, 0, 'P006')).toBe(board)
    expect(dismissFromPool(board, 0)).toBe(board)
  })

  it('verwirft den Pool mit „IST nach SOLL übertragen“ und behält ihn bei „SOLL als neues IST übernehmen“', () => {
    const planned = releaseSollPerson(createBoard(IST), 'P003', 'VACATE')

    const copied = copyIstToSoll(planned)
    expect(copied.soll).toBe(IST)
    expect(copied.sollPool).toEqual([])
    expect(undoBoard(copied).sollPool).toBe(planned.sollPool)

    // Die Person bleibt ein offener Fall, auch wenn der geplante Stand zur Ausgangslage wird.
    const adopted = adoptSollAsIst(planned)
    expect(adopted.sollPool).toBe(planned.sollPool)
    expect(poolFindings(adopted).map((finding) => finding.kind)).toEqual(['VERBLEIB_POOL'])
    // Bei gleichen Bäumen verwirft „IST nach SOLL übertragen“ den übernommenen Pool dennoch.
    expect(copyIstToSoll(adopted).sollPool).toEqual([])
  })

  it('nimmt eine Person aus dem Pool, wenn ihr Name von Hand in die Vakanz eingetragen wird', () => {
    const pooled = releaseSollPerson(createBoard(IST), 'P003', 'VACATE')

    expect(editSoll(pooled, (soll) => updateNode(soll, 'P003', { name: 'Carla' })).sollPool).toEqual([])
    // Andere Änderungen lassen den Pool unberührt.
    expect(editSoll(pooled, (soll) => updateNode(soll, 'P004', { grade: 10 })).sollPool).toBe(pooled.sollPool)
  })

  it('behält den Pool, wenn das IST korrigiert und im SOLL nachgeführt wird', () => {
    const pooled = releaseSollPerson(createBoard(IST), 'P003', 'VACATE')
    const result = editIst(pooled, (ist) => updateNode(ist, 'P005', { grade: 11 }))

    expect(result.sync).toBe('merged')
    expect(result.board.sollPool).toBe(pooled.sollPool)
    expect(node(result.board.soll, 'P005').grade).toBe(11)
  })
})

describe('Zwei Pools im Board: Übergang § 613a, Widerspruch und Besetzungsvorschlag', () => {
  const poolFindings = (board: Board) => analyzeDiff(board.ist, board.soll, board.sollPool).findings
  const inquiries = (board: Board) => countStaffReduction(poolFindings(board), board.ist)
  const hint = (board: Board) => checkContinuedEmployment(poolFindings(board), board.soll)?.text
  /** SOLL mit einer neuen, unbesetzten Stelle P006: Ziel für Besetzungen und Anlass für den Weiterbeschäftigungs-Hinweis */
  const withVacancy = () => editSoll(createBoard(IST), (soll) => addNode(soll, 'P002', 'P006', NEW_POSITION))
  const SUGGESTION = { name: 'Carla', fte: 1, isInternal: true }
  const suggested = (board: Board) =>
    editSoll(board, (soll) => updateNode(soll, 'P006', { suggestedOccupants: [SUGGESTION] }))

  it('legt eine gelöste Person in Pool 2: kein Personalabbau; der Widerspruch bewertet § 111 und § 102 sofort neu', () => {
    const pool2 = releaseSollPerson(withVacancy(), 'P003', 'VACATE', undefined, true)
    expect(pool2.sollPool).toMatchObject([{ name: 'Carla', transfer: true }])
    expect(inquiries(pool2)).toBe(0)
    expect(hint(pool2)).toBeUndefined()

    const objected = objectTransfer(pool2, 0)
    expect(objected.sollPool).toMatchObject([{ name: 'Carla', objected613a: true }])
    expect(objected.sollPool[0]).not.toHaveProperty('transfer')
    expect(objected.past).toHaveLength(pool2.past.length + 1)
    expect(inquiries(objected)).toBe(1)
    expect(hint(objected)).toContain('1 Mitarbeitende ohne Planstelle im Pool gegenüber 2 unbesetzten Vakanzen im SOLL.')

    // „Rückgängig“ stellt Pool 2 wieder her, und die Zähler folgen.
    const undone = undoBoard(objected)
    expect(undone.sollPool).toBe(pool2.sollPool)
    expect(inquiries(undone)).toBe(0)
    expect(hint(undone)).toBeUndefined()
  })

  it('verschiebt zwischen den Pools, setzt Status und Zielstelle: jede Aktion ist ein Schritt für „Rückgängig“', () => {
    const pool1 = releaseSollPerson(withVacancy(), 'P003', 'VACATE')
    const moved = movePoolPerson(pool1, 0, true)
    const consented = setPoolConsent(moved, 0, 'consented')
    const targeted = setPoolTarget(consented, 0, 'P003')

    expect(targeted.sollPool).toMatchObject([{ name: 'Carla', transfer: true, transferConsent: 'consented', suggestedTargetId: 'P003' }])
    expect(targeted.past).toHaveLength(pool1.past.length + 3)
    expect(inquiries(moved)).toBe(0)

    const back = movePoolPerson(targeted, 0, false)
    expect(back.sollPool).toEqual(pool1.sollPool)
    expect(inquiries(back)).toBe(1)

    // Ohne Wirkung bleibt das Board dasselbe, es entsteht kein leerer Schritt.
    expect(movePoolPerson(back, 0, false)).toBe(back)
    expect(setPoolConsent(back, 0, 'consented')).toBe(back)
    expect(setPoolTarget(back, 0, 'P003')).toBe(back)
    expect(objectTransfer(back, 0)).toBe(back)

    expect(undoBoard(undoBoard(undoBoard(targeted))).sollPool).toBe(pool1.sollPool)
  })

  it('übernimmt einen Besetzungsvorschlag in einem Schritt: Die Person verlässt Pool 2 und besetzt die Stelle', () => {
    const planned = suggested(releaseSollPerson(withVacancy(), 'P003', 'VACATE', undefined, true))
    expect(node(planned.soll, 'P006').suggestedOccupants).toEqual([SUGGESTION])
    // Die Stelle bleibt formal vakant (§ 93), bis der Vorschlag übernommen wird.
    expect(isVacant(node(planned.soll, 'P006'))).toBe(true)

    const accepted = acceptSuggestion(planned, 'P006', 0)

    expect(node(accepted.soll, 'P006')).toMatchObject({ name: 'Carla', title: 'Senior Analyst PWM', grade: 11 })
    expect(node(accepted.soll, 'P006')).not.toHaveProperty('suggestedOccupants')
    expect(accepted.sollPool).toEqual([])
    expect(accepted.past).toHaveLength(planned.past.length + 1)
    expect(poolFindings(accepted).filter((finding) => finding.nodeId === 'P006').map((finding) => finding.kind)).toEqual([
      'VERSETZUNG_99',
      'HOEHERGRUPPIERUNG',
    ])

    const undone = undoBoard(accepted)
    expect(undone.soll).toBe(planned.soll)
    expect(undone.sollPool).toBe(planned.sollPool)
    expect(acceptSuggestion(accepted, 'P006', 0)).toBe(accepted)
  })

  it('trägt eine von Hand eingetragene Person aus Pool 2 und aus dem Vorschlag aus', () => {
    const planned = suggested(releaseSollPerson(withVacancy(), 'P003', 'VACATE', undefined, true))
    const typed = editSoll(planned, (soll) => updateNode(soll, 'P006', { name: 'Carla' }))

    expect(typed.sollPool).toEqual([])
    expect(node(typed.soll, 'P006')).not.toHaveProperty('suggestedOccupants')
  })

  it('zählt Besetzungsvorschläge zur Planung des SOLL: Sie gehören nicht in die Ausgangslage und überstehen IST-Korrekturen', () => {
    const base = withVacancy()
    const planned = suggested(base)
    expect(sameTree(planned.soll, base.soll)).toBe(false)

    const corrected = editIst(planned, (ist) => updateNode(ist, 'P005', { grade: 11 }))
    expect(corrected.sync).toBe('merged')
    expect(node(corrected.board.soll, 'P006').suggestedOccupants).toEqual([SUGGESTION])

    const adopted = adoptSollAsIst(planned)
    expect(flattenTree(adopted.ist).some((candidate) => candidate.suggestedOccupants !== undefined)).toBe(false)
    expect(node(adopted.ist, 'P006')).toBeDefined()
    expect(node(adopted.soll, 'P006').suggestedOccupants).toEqual([SUGGESTION])
    // Die Übernahme ist ein Schritt; eine zweite ändert nichts mehr.
    expect(adopted.past).toHaveLength(planned.past.length + 1)
    expect(adoptSollAsIst(adopted)).toBe(adopted)
  })

  it('führt den Zugang der Unterrichtung in Pool 2; aufeinanderfolgende Eingaben für dieselbe Person sind ein Schritt', () => {
    const pool2 = releaseSollPerson(withVacancy(), 'P003', 'VACATE', undefined, true)
    // Ein Datumsfeld meldet beim Tippen gültige Zwischenstufen (Jahr 0202, dann 2026).
    const typed = setPoolNoticeDate(setPoolNoticeDate(pool2, 0, '0202-12-17'), 0, '2026-12-17')

    expect(typed.sollPool).toMatchObject([{ name: 'Carla', transfer: true, transferNoticeDate: '2026-12-17' }])
    expect(typed.past).toHaveLength(pool2.past.length + 1)
    expect(undoBoard(typed).sollPool).toBe(pool2.sollPool)
    expect(setPoolNoticeDate(typed, 0, '2026-12-17')).toBe(typed)

    // Nach einer anderen Änderung beginnt ein neuer Schritt.
    const consented = setPoolConsent(typed, 0, 'consented')
    expect(setPoolNoticeDate(consented, 0, '2026-12-18').past).toHaveLength(consented.past.length + 1)
  })

  it('kennzeichnet einen Schritt als Teil einer Aktion beider Gesellschaften; Rückgängig und Wiederholen tragen die Kennung mit', () => {
    const pool2 = releaseSollPerson(withVacancy(), 'P003', 'VACATE', undefined, true)
    const objected = linkLastStep(objectTransfer(pool2, 0), 'transfer-x')
    expect(stepLink(objected, 'past')).toBe('transfer-x')
    expect(stepLink(pool2, 'past')).toBeUndefined()

    const undone = undoBoard(objected)
    expect(undone.sollPool).toBe(pool2.sollPool)
    expect(undone).not.toHaveProperty('link')
    expect(stepLink(undone, 'future')).toBe('transfer-x')

    const redone = redoBoard(undone)
    expect(redone.sollPool).toBe(objected.sollPool)
    expect(redone).not.toHaveProperty('link')
    expect(stepLink(redone, 'past')).toBe('transfer-x')

    const fresh = createBoard(IST)
    expect(linkLastStep(fresh, 'transfer-x')).toBe(fresh)
  })

  it('nimmt mit `recordDeparture` false nur den Pool-Eintrag, ohne Ausscheiden (Käufer-Niederlassung im Aufbau)', () => {
    const pooled = releaseSollPerson(createBoard(IST), 'P004', 'VACATE', undefined, true)
    const removed = dismissFromPool(pooled, 0, false)

    expect(removed.sollPool).toEqual([])
    expect(removed).not.toHaveProperty('departures')
    expect(removed.past).toHaveLength(pooled.past.length + 1)
  })
})

describe('TOM im Board: FTE-Planung mit Rückgängig', () => {
  const { ist, tom } = SAMPLE_HYBRID_BANK
  const withTom = () => createBoard(ist, ist, [], tom)
  const setCut = (value: number, id = 'CAP02') => (list: readonly TomCapability[]) =>
    list.map((capability) => (capability.id === id ? { ...capability, sollCutFte: value } : capability))

  it('startet mit dem übergebenen TOM und ohne TOM, wenn keines angegeben ist', () => {
    expect(withTom().tom).toBe(tom)
    expect(createBoard(IST).tom).toEqual([])
  })

  it('merkt sich den Stand, ändert nichts ohne Änderung und lässt IST und SOLL unberührt', () => {
    const board = withTom()
    const edited = editTom(board, setCut(2))
    expect(edited.tom[1].sollCutFte).toBe(2)
    expect(edited.past).toHaveLength(1)
    expect(edited.ist).toBe(board.ist)
    expect(edited.soll).toBe(board.soll)
    expect(editTom(edited, (list) => list)).toBe(edited)

    const undone = undoBoard(edited)
    expect(undone.tom).toBe(tom)
    expect(undone.past).toEqual([])
  })

  it('fasst Eingaben in dasselbe Feld zu einem Schritt zusammen, andere Änderungen trennen die Schritte', () => {
    let board = withTom()
    // Jede Ziffer ändert den Wert: 1 → 12 → 1,2 ergibt einen Schritt „Rückgängig“.
    for (const value of [1, 1.5, 1.25]) board = editTom(board, setCut(value), 'CAP02:sollCutFte')
    expect(board.past).toHaveLength(1)
    expect(board.tom[1].sollCutFte).toBe(1.25)
    expect(undoBoard(board).tom).toBe(tom)

    // Ein anderes Feld oder ein anderer Funktionsblock ist ein eigener Schritt.
    const other = editTom(board, setCut(1, 'CAP03'), 'CAP03:sollCutFte')
    expect(other.past).toHaveLength(2)
    expect(editTom(other, setCut(2, 'CAP03'), 'CAP03:sollCutFte').past).toHaveLength(2)

    // Eine dazwischenliegende Änderung am SOLL trennt die Schritte auch bei gleichem Feld.
    const interrupted = editSoll(board, (soll) => updateNode(soll, 'ZV02', { grade: 10 }))
    expect(editTom(interrupted, setCut(0.5), 'CAP02:sollCutFte').past).toHaveLength(3)
    // Ohne Schlüssel gibt es keine Zusammenfassung.
    expect(editTom(editTom(withTom(), setCut(1)), setCut(2)).past).toHaveLength(2)
    // Nach „Rückgängig“ beginnt ein neuer Schritt.
    const afterUndo = editTom(undoBoard(board), setCut(3), 'CAP02:sollCutFte')
    expect(afterUndo.past).toHaveLength(1)
    expect(undoBoard(afterUndo).tom).toBe(tom)
  })

  it('leitet SOLL und Pool aus dem TOM ab, lässt das TOM stehen und macht alles rückgängig', () => {
    const board = withTom()
    const { board: applied, result } = applyTom(board, { mode: 'preserve' })

    expect(flattenTree(applied.soll).map((candidate) => candidate.id)).toEqual(['ZV01', 'ZV02', 'ZV03', 'ZV04', 'ZV09', 'ZV10'])
    expect(applied.sollPool).toHaveLength(4)
    expect(applied.sollPool).toBe(result.sollPool)
    expect(applied.tom).toBe(tom)
    expect(applied.ist).toBe(ist)
    expect(applied.past).toHaveLength(1)

    const undone = undoBoard(applied)
    expect(undone.soll).toBe(ist)
    expect(undone.sollPool).toEqual([])
    expect(undone.tom).toBe(tom)
  })

  it('führt Neubewerbung und Prüfhinweis Weiterbeschäftigung im Board zusammen', () => {
    const { board: applied } = applyTom(withTom(), { mode: 'tabulaRasa' })
    const { findings: diff } = analyzeDiff(applied.ist, applied.soll, applied.sollPool)
    expect(checkContinuedEmployment(diff, applied.soll)?.detail).toBe(
      '9 Mitarbeitende ohne Planstelle im Pool gegenüber 5 unbesetzten Vakanzen im SOLL.',
    )

    // Lebenszyklus: Eine Person aus dem Pool besetzt ihre alte, jetzt vakante Stelle; der Rest bleibt im Pool.
    const index = applied.sollPool.findIndex((person) => person.oldNodeId === 'ZV02')
    const refilled = assignFromPool(applied, index, 'ZV02')
    expect(refilled.sollPool).toHaveLength(8)
    expect(node(refilled.soll, 'ZV02')).toMatchObject({ name: 'Sabine Schulz', personnelNumber: 'b20002' })
    expect(checkContinuedEmployment(analyzeDiff(refilled.ist, refilled.soll, refilled.sollPool).findings, refilled.soll)?.detail).toBe(
      '8 Mitarbeitende ohne Planstelle im Pool gegenüber 4 unbesetzten Vakanzen im SOLL.',
    )
  })

  it('lässt das TOM bei Änderungen an IST und SOLL und bei den Baseline-Aktionen stehen', () => {
    const board = withTom()
    expect(editSoll(board, (soll) => updateNode(soll, 'ZV02', { grade: 10 })).tom).toBe(tom)
    expect(editIst(board, (current) => updateNode(current, 'ZV02', { grade: 8 })).board.tom).toBe(tom)
    const planned = editSoll(board, (soll) => updateNode(soll, 'ZV02', { grade: 10 }))
    expect(adoptSollAsIst(planned).tom).toBe(tom)
    expect(copyIstToSoll(planned).tom).toBe(tom)
    // „Rückgängig“ nach einer Änderung am SOLL bringt auch das TOM auf den damaligen Stand zurück.
    const changed = editSoll(editTom(board, setCut(2)), (soll) => updateNode(soll, 'ZV02', { grade: 10 }))
    expect(undoBoard(undoBoard(changed)).tom).toBe(tom)
  })
})

describe('redoBoard: Wiederholen nach Rückgängig', () => {
  const { ist, tom } = SAMPLE_HYBRID_BANK
  const withTom = () => createBoard(ist, ist, [], tom)
  const grade = (board: Board, value: number, id = 'ZV02') =>
    editSoll(board, (soll) => updateNode(soll, id, { grade: value }))
  const setCut = (value: number) => (list: readonly TomCapability[]) =>
    list.map((capability) => (capability.id === 'CAP02' ? { ...capability, sollCutFte: value } : capability))

  it('hat anfangs nichts zu wiederholen und lässt das Board dann unverändert', () => {
    const board = withTom()
    expect(board.future).toEqual([])
    expect(redoBoard(board)).toBe(board)
  })

  it('stellt rückgängig gemachte Änderungen in der ursprünglichen Reihenfolge wieder her', () => {
    const first = grade(withTom(), 10)
    const second = grade(first, 11)

    const once = undoBoard(second)
    expect(once.soll).toBe(first.soll)
    expect(once.future).toHaveLength(1)
    const twice = undoBoard(once)
    expect(twice.soll).toBe(ist)
    expect(twice.future).toHaveLength(2)

    const redone1 = redoBoard(twice)
    expect(redone1.soll).toBe(first.soll)
    expect(redone1.past).toHaveLength(1)
    expect(redone1.future).toHaveLength(1)
    const redone2 = redoBoard(redone1)
    expect(redone2.soll).toBe(second.soll)
    expect(redone2.past).toHaveLength(2)
    expect(redone2.future).toEqual([])
    expect(redoBoard(redone2)).toBe(redone2)
  })

  it('kehrt mit Rückgängig und Wiederholen genau zum selben Stand von IST, SOLL, Pool und TOM zurück', () => {
    // TOM ändern (nur die Begründung), SOLL ableiten (der Pool entsteht), dann eine Person aus dem Pool einer Stelle zuweisen.
    const edited = editTom(withTom(), (list) =>
      list.map((capability, position) => (position === 0 ? { ...capability, rationale: 'Geändert' } : capability)),
    )
    const { board: applied } = applyTom(edited, { mode: 'tabulaRasa' })
    const index = applied.sollPool.findIndex((person) => person.oldNodeId === 'ZV02')
    expect(index).toBeGreaterThanOrEqual(0)
    const final = assignFromPool(applied, index, 'ZV02')
    expect(final.past).toHaveLength(3)

    let board = final
    for (let step = 0; step < 3; step++) board = undoBoard(board)
    expect(board.tom).toBe(tom)
    expect(board.soll).toBe(ist)
    expect(board.sollPool).toEqual([])
    for (let step = 0; step < 3; step++) board = redoBoard(board)

    expect(board.ist).toBe(final.ist)
    expect(board.soll).toBe(final.soll)
    expect(board.sollPool).toBe(final.sollPool)
    expect(board.tom).toBe(final.tom)
    expect(board.past).toHaveLength(3)
    expect(board.future).toEqual([])
  })

  it('wiederholt ein zusammengefasstes TOM-Feld als einen Schritt; danach beginnt eine neue Eingabe einen neuen Schritt', () => {
    let board = withTom()
    for (const value of [1, 1.5, 1.25]) board = editTom(board, (list) => setCut(value)(list), 'CAP02:sollCutFte')
    expect(board.past).toHaveLength(1)

    const undone = undoBoard(board)
    expect(undone.tom).toBe(tom)
    const redone = redoBoard(undone)
    expect(redone.tom[1].sollCutFte).toBe(1.25)
    expect(redone.past).toHaveLength(1)

    const next = editTom(redone, setCut(2), 'CAP02:sollCutFte')
    expect(next.past).toHaveLength(2)
  })

  describe('jede neue Änderung beendet das Wiederholen', () => {
    // SOLL weicht vom IST ab (ZV02), und eine weitere, rückgängig gemachte Änderung (ZV04) wartet auf „Wiederholen“.
    const waiting = undoBoard(grade(grade(withTom(), 10), 11, 'ZV04'))

    const operations: Record<string, (board: Board) => Board> = {
      editSoll: (board) => grade(board, 10, 'ZV03'),
      editIst: (board) => editIst(board, (current) => updateNode(current, 'ZV03', { grade: 8 })).board,
      editTom: (board) => editTom(board, setCut(3)),
      'editTom mit Zusammenfassung': (board) => editTom(board, setCut(3), 'CAP02:sollCutFte'),
      editDecisions: (board) => editDecisions(board, (decisions) => withDecision(decisions, 'K1', { status: 'approved' })),
      applyTom: (board) => applyTom(board, { mode: 'preserve' }).board,
      copyIstToSoll,
      adoptSollAsIst,
      releaseSollPerson: (board) => releaseSollPerson(board, 'ZV03', 'VACATE'),
      applyMerge: (board) =>
        applyMerge(board, { ist: board.ist, soll: board.soll, sollPool: board.sollPool, tom: setCut(9)(board.tom) }),
    }

    it('hat Voraussetzungen: etwas wartet auf „Wiederholen“, und das SOLL weicht vom IST ab', () => {
      expect(waiting.future).toHaveLength(1)
      expect(sameTree(waiting.ist, waiting.soll)).toBe(false)
    })

    it.each(Object.entries(operations))('%s leert die Liste', (_name, operate) => {
      const next = operate(waiting)
      expect(next).not.toBe(waiting)
      expect(next.future).toEqual([])
      expect(redoBoard(next)).toBe(next)
    })

    it('eine Änderung, die nichts ändert, lässt das Wiederholbare stehen', () => {
      expect(editSoll(waiting, (soll) => soll)).toBe(waiting)
      expect(editTom(waiting, (list) => list)).toBe(waiting)
      expect(editDecisions(waiting, (decisions) => decisions)).toBe(waiting)
      expect(editSoll(waiting, (soll) => soll).future).toHaveLength(1)
    })
  })
})

describe('replaceSoll: neuer SOLL-Stand aus dem HR-Rücklauf', () => {
  const planned = () => editSoll(createBoard(IST), (soll) => updateNode(soll, 'P003', { grade: 10 }))
  const returned = () => updateNode(IST, 'P004', { grade: 11 })
  const poolPerson = (name: string, personnelNumber: string): PoolPerson => ({
    oldNodeId: 'P009',
    name,
    personnelNumber,
    oldTitle: 'Referent',
    oldGrade: 9,
    oldLocation: 'FRA',
    oldDepartment: '',
    isInternal: true,
  })

  it('ersetzt das SOLL in einem Schritt für „Rückgängig“ und lässt das IST unberührt', () => {
    const board = planned()
    const next = replaceSoll(board, returned())

    expect(next.ist).toBe(board.ist)
    expect(next.soll).toEqual(returned())
    expect(findings(next)).toEqual(['P004:HOEHERGRUPPIERUNG'])
    expect(next.past).toHaveLength(board.past.length + 1)

    const undone = undoBoard(next)
    expect(undone.soll).toBe(board.soll)
    expect(redoBoard(undone).soll).toEqual(returned())
  })

  it('ersetzt mit angegebenem Pool auch diesen und nimmt Personen, die im neuen SOLL eine Stelle haben, heraus', () => {
    const board = createBoard(IST, IST, [poolPerson('Alt Bestand', 'b90')])
    const next = replaceSoll(board, returned(), [poolPerson('Emil Probe', 'b10003'), poolPerson('Neu Im Pool', 'b91')])

    // Emil Probe hat im SOLL eine Stelle (P005): Er liegt nicht im Pool.
    expect(next.sollPool.map((person) => person.name)).toEqual(['Neu Im Pool'])
    expect(undoBoard(next).sollPool.map((person) => person.name)).toEqual(['Alt Bestand'])
  })

  it('lässt ohne Angabe den bisherigen Pool stehen', () => {
    const board = createBoard(IST, IST, [poolPerson('Alt Bestand', 'b90')])
    expect(replaceSoll(board, returned()).sollPool).toBe(board.sollPool)
  })

  it('behält die Kennzeichnung als Stelle leitender Angestellter je Stellen-ID, die die CSV nicht kennt', () => {
    // Gekennzeichnet sind im IST P002, P004 und P005; im bisherigen SOLL ist P004 zurückgenommen und P005 entfallen.
    const ist = ['P002', 'P004', 'P005'].reduce((tree, id) => updateNode(tree, id, { isExecutive: true }), IST)
    const board = createBoard(ist, removeNode(updateNode(ist, 'P004', { isExecutive: undefined }), 'P005'))

    // Der Rücklauf (ohne Kennzeichnung) enthält P005 wieder: Maßgeblich ist das SOLL, für P005 das IST.
    const next = replaceSoll(board, returned())
    expect(flattenTree(next.soll).filter((node) => node.isExecutive).map((node) => node.id)).toEqual(['P002', 'P005'])
    expect(flattenTree(returned()).some((node) => node.isExecutive)).toBe(false)

    // Entspricht der Rücklauf dem SOLL bis auf die Kennzeichnung, ändert sich nichts.
    const flagged = createBoard(IST, updateNode(IST, 'P002', { isExecutive: true }))
    expect(replaceSoll(flagged, structuredClone(IST))).toBe(flagged)
  })

  it('ändert nichts, wenn der Rücklauf dem aktuellen Stand entspricht, und beendet sonst das Wiederholen', () => {
    const board = planned()
    expect(replaceSoll(board, structuredClone(board.soll))).toBe(board)

    const waiting = undoBoard(planned())
    expect(waiting.future).toHaveLength(1)
    expect(replaceSoll(waiting, returned()).future).toEqual([])
  })
})

describe('Beschlüsse zu den § 99-Maßnahmen im Board', () => {
  const approve = (key: string) => (decisions: DecisionMap) => withDecision(decisions, key, { status: 'approved' })
  const note = (key: string, text: string) => (decisions: DecisionMap) =>
    withDecision(decisions, key, { status: 'rejected', reasonNos: [3], note: text })

  it('hat anfangs keine Beschlüsse und trägt sie nur, wenn welche vorliegen', () => {
    expect(createBoard(IST)).not.toHaveProperty('decisions')
    expect(createBoard(IST, IST, [], [], {})).not.toHaveProperty('decisions')
    const decisions = { K1: { status: 'approved' } } as const
    expect(createBoard(IST, IST, [], [], decisions).decisions).toBe(decisions)
  })

  it('macht einen Beschluss mit Rückgängig und Wiederholen als einen Schritt rück- bzw. wiederholbar', () => {
    const board = editDecisions(createBoard(IST), approve('K1'))
    expect(board.decisions).toEqual({ K1: { status: 'approved' } })
    expect(board.past).toHaveLength(1)

    const undone = undoBoard(board)
    expect(undone.decisions).toBeUndefined()
    expect(undone.past).toHaveLength(0)
    expect(redoBoard(undone).decisions).toEqual({ K1: { status: 'approved' } })
  })

  it('lässt IST, SOLL, Pool und TOM unberührt und umgekehrt die Beschlüsse bei Änderungen am SOLL stehen', () => {
    const decided = editDecisions(createBoard(IST), approve('K1'))
    expect(decided.soll).toBe(IST)
    expect(decided.ist).toBe(IST)

    const planned = editSoll(decided, (soll) => updateNode(soll, 'P003', { grade: 10 }))
    expect(planned.decisions).toEqual({ K1: { status: 'approved' } })
    // Rückgängig stellt zuerst das SOLL wieder her und lässt den Beschluss stehen.
    expect(undoBoard(planned).decisions).toEqual({ K1: { status: 'approved' } })
    expect(undoBoard(undoBoard(planned)).decisions).toBeUndefined()
  })

  it('fasst die Eingabe einer Anmerkung (gleicher Schlüssel) zu einem Schritt zusammen', () => {
    let board = createBoard(IST)
    for (const text of ['z', 'zu', 'zu s']) board = editDecisions(board, note('K1', text), 'K1:note')
    expect(board.past).toHaveLength(1)
    expect(board.decisions?.K1.note).toBe('zu s')

    expect(undoBoard(board).decisions).toBeUndefined()
    // Eine Eingabe bei einer anderen Maßnahme beginnt einen neuen Schritt.
    const other = editDecisions(board, note('K2', 'x'), 'K2:note')
    expect(other.past).toHaveLength(2)
    // Ebenso nach einer anderen Änderung dazwischen.
    const between = editDecisions(
      editSoll(board, (soll) => updateNode(soll, 'P003', { grade: 10 })),
      note('K1', 'zu so'),
      'K1:note',
    )
    expect(between.past).toHaveLength(3)
  })

  it('entfernt einen Beschluss mit „offen“; der letzte entfernte Beschluss lässt keine leere Abbildung zurück', () => {
    const decided = editDecisions(createBoard(IST), approve('K1'))
    const reopened = editDecisions(decided, (decisions) => withDecision(decisions, 'K1', { status: 'open' }))
    expect(reopened.decisions).toBeUndefined()
    expect(reopened.past).toHaveLength(2)
    expect(editDecisions(createBoard(IST), (decisions) => decisions)).toEqual(createBoard(IST))
    expect(editDecisions(createBoard(IST), () => NO_DECISIONS).past).toHaveLength(0)
  })

  it('verwirft die Beschlüsse mit den geplanten Maßnahmen: „IST nach SOLL übertragen“ und „SOLL als neues IST übernehmen“', () => {
    const planned = editDecisions(
      editSoll(createBoard(IST), (soll) => updateNode(soll, 'P003', { grade: 10 })),
      approve('K1'),
    )

    const copied = copyIstToSoll(planned)
    expect(copied.decisions).toBeUndefined()
    expect(undoBoard(copied).decisions).toEqual({ K1: { status: 'approved' } })

    const adopted = adoptSollAsIst(planned)
    expect(adopted.decisions).toBeUndefined()
    expect(undoBoard(adopted).decisions).toEqual({ K1: { status: 'approved' } })

    // Ohne Änderung am Stand bleiben auch die Beschlüsse.
    const unchanged = editDecisions(createBoard(IST), approve('K1'))
    expect(adoptSollAsIst(unchanged)).toBe(unchanged)
    expect(copyIstToSoll(unchanged)).toBe(unchanged)
  })

  it('kommt beim Zusammenführen von Teil-XML (applyMerge) mit den Beschlüssen des Gesamtstands aus', () => {
    const decided = editDecisions(createBoard(IST), approve('K1'))
    const merged = applyMerge(decided, {
      ist: decided.ist,
      soll: updateNode(decided.soll, 'P003', { grade: 10 }),
      sollPool: decided.sollPool,
      tom: decided.tom,
    })
    expect(merged.decisions).toEqual({ K1: { status: 'approved' } })
  })
})

describe('Szenarien im Board: mehrere TOM-Varianten mit Rückgängig', () => {
  const { ist, tom } = SAMPLE_HYBRID_BANK
  const TODAY = '2026-12-08'
  const withTom = () => createBoard(ist, ist, [], tom)
  const setCut = (value: number, id = 'CAP02') => (list: readonly TomCapability[]) =>
    list.map((capability) => (capability.id === id ? { ...capability, sollCutFte: value } : capability))
  /** Management-Plan (angelegt) und Gegenentwurf (aktiv, Kopie) */
  const withTwo = () => addScenario(withTom(), {}, TODAY)
  const activeOf = (board: Board) => board.scenarios?.find((scenario) => scenario.id === board.activeScenarioId)
  /** Die Regel: Das aktive Szenario hat das TOM des Boards (dieselbe Liste). */
  const consistent = (board: Board) => activeOf(board)?.tom === board.tom
  const named = (id: string, list: readonly TomCapability[]): RestructuringScenario => ({
    id,
    name: id,
    description: '',
    author: 'management',
    tom: [...list],
    parameters: { tsaMonths: 36, targetTransferRatio: 0 },
    createdAt: TODAY,
  })

  it('lässt Boards ohne Szenarien, Einheiten-Angaben und Ausscheiden so, wie sie waren', () => {
    const board = createBoard(IST)
    expect(Object.keys(board).sort()).toEqual(['future', 'ist', 'past', 'soll', 'sollPool', 'tom'])
    expect(createBoard(IST, IST, [], [], undefined, { scenarios: [], unitTags: {}, departures: [] })).toStrictEqual(board)

    const edited = editTom(withTom(), setCut(2))
    for (const key of ['scenarios', 'activeScenarioId', 'unitTags', 'departures']) {
      expect(edited).not.toHaveProperty(key)
      expect(undoBoard(edited)).not.toHaveProperty(key)
    }
  })

  it('legt mit ensureScenarios aus dem TOM den Management-Plan an: ein Schritt, der TOM-Liste geteilt, danach unverändert', () => {
    const board = ensureScenarios(withTom(), TODAY)
    expect(board.scenarios).toEqual([
      {
        id: 'mgmt_proposal',
        name: 'Management-Plan',
        description: '',
        author: 'management',
        tom,
        parameters: { tsaMonths: 36, targetTransferRatio: 0 },
        createdAt: TODAY,
      },
    ])
    expect(board.activeScenarioId).toBe('mgmt_proposal')
    expect(board.tom).toBe(tom)
    expect(consistent(board)).toBe(true)
    expect(board.past).toHaveLength(1)
    expect(ensureScenarios(board, TODAY)).toBe(board)
    expect(ensureScenarios(withTom(), TODAY, 'en').scenarios?.[0].name).toBe('Management plan')

    const undone = undoBoard(board)
    expect(undone).not.toHaveProperty('scenarios')
    expect(undone).not.toHaveProperty('activeScenarioId')
    expect(redoBoard(undone).scenarios).toBe(board.scenarios)
  })

  it('legt mit addScenario eine Kopie des aktiven TOM an, macht sie aktiv und fasst das Anlegen zu einem Schritt zusammen', () => {
    const board = withTwo()
    expect(board.scenarios?.map((scenario) => [scenario.id, scenario.name, scenario.author])).toEqual([
      ['mgmt_proposal', 'Management-Plan', 'management'],
      ['br_alternative', 'BR-Gegenentwurf', 'works_council'],
    ])
    expect(board.activeScenarioId).toBe('br_alternative')
    expect(board.scenarios?.[1]).toMatchObject({ description: '', createdAt: TODAY, parameters: { tsaMonths: 36, targetTransferRatio: 0 } })
    // Anlegen mit dem Management-Plan: ein einziger Schritt, danach ist alles wie zu Beginn.
    expect(board.past).toHaveLength(1)
    expect(undoBoard(board)).not.toHaveProperty('scenarios')
    expect(undoBoard(board).tom).toBe(tom)
    // SOLL und Pool bleiben unberührt
    expect(board.soll).toBe(ist)
    expect(consistent(board)).toBe(true)
    expect(board.scenarios?.[0].tom).toBe(tom)
  })

  it('kopiert das TOM tief: Kopie und Original sind unabhängig, auch bei Änderungen an den Funktionsblöcken selbst', () => {
    const board = withTwo()
    expect(board.tom).toEqual(tom)
    expect(board.tom).not.toBe(tom)
    expect(board.tom[0]).not.toBe(tom[0])
    expect(board.tom[0].sourceNodeIds).not.toBe(tom[0].sourceNodeIds)

    board.tom[0].sourceNodeIds.push('ZV99')
    expect(tom[0].sourceNodeIds).not.toContain('ZV99')

    // Eine Änderung am aktiven TOM lässt das des Management-Plans stehen und führt nur das aktive Szenario mit.
    const edited = editTom(board, setCut(2))
    expect(edited.scenarios?.[0].tom).toBe(tom)
    expect(consistent(edited)).toBe(true)
    expect(edited.scenarios?.[1].tom[1].sollCutFte).toBe(2)
  })

  it('vergibt Kennungen und Namen fortlaufend, übernimmt Angaben und kopiert wahlweise ein anderes Szenario', () => {
    const edited = editTom(withTwo(), setCut(2))

    // Kopie des Management-Plans statt des aktiven Szenarios, mit eigenen Angaben
    const copy = addScenario(
      edited,
      { author: 'management', copyFromId: 'mgmt_proposal', name: '  Optimiert  ', description: 'Nach Ausschreibung', parameters: { tsaMonths: 24, targetTransferRatio: 0.3 } },
      TODAY,
    )
    expect(copy.scenarios?.map((scenario) => scenario.id)).toEqual(['mgmt_proposal', 'br_alternative', 'mgmt_proposal_2'])
    expect(copy.scenarios?.[2]).toMatchObject({
      name: 'Optimiert',
      description: 'Nach Ausschreibung',
      author: 'management',
      parameters: { tsaMonths: 24, targetTransferRatio: 0.3 },
    })
    expect(copy.tom).toEqual(tom)
    expect(copy.past).toHaveLength(edited.past.length + 1)

    // Ohne Namen: der Vorschlag, bei Wiederholung mit Zahl; ohne Angabe die Parameter des kopierten Szenarios, ungültige zählen nicht
    const tuned = updateScenario(copy, 'mgmt_proposal_2', { parameters: { tsaMonths: 18 } })
    const again = addScenario(tuned, { author: 'works_council', parameters: { tsaMonths: 0, targetTransferRatio: 2 } }, TODAY)
    expect(again.scenarios?.at(-1)).toMatchObject({ id: 'br_alternative_2', name: 'BR-Gegenentwurf 2', parameters: { tsaMonths: 18, targetTransferRatio: 0.3 } })
    expect(addScenario(again, { author: 'management' }, TODAY).scenarios?.at(-1)).toMatchObject({ id: 'mgmt_proposal_3', name: 'Management-Plan 2' })

    // Sprache beim Anlegen; unbekannte Kopiervorlage: keine Änderung (auch kein Management-Plan als Nebenwirkung)
    expect(addScenario(withTom(), {}, TODAY, 'fr').scenarios?.map((scenario) => scenario.name)).toEqual(['Plan de la direction', 'Contre-proposition du comité d’entreprise'])
    const plain = withTom()
    expect(addScenario(plain, { copyFromId: 'unbekannt' }, TODAY)).toBe(plain)
    expect(addScenario(edited, { copyFromId: 'unbekannt' }, TODAY)).toBe(edited)
  })

  it('führt das aktive Szenario bei jeder Änderung des TOM mit: editTom (auch zusammengefasst), applyMerge und Rückgängig', () => {
    let board = withTwo()
    board = editTom(board, setCut(2))
    expect(consistent(board)).toBe(true)
    expect(board.scenarios?.[0].tom).toBe(tom)

    for (const value of [1, 1.5, 1.25]) board = editTom(board, setCut(value), 'CAP02:sollCutFte')
    expect(consistent(board)).toBe(true)
    expect(activeOf(board)?.tom[1].sollCutFte).toBe(1.25)
    // Drei Schritte: Anlegen des Gegenentwurfs, die einzelne Änderung und die zusammengefassten Eingaben.
    expect(board.past).toHaveLength(3)

    const merged = applyMerge(board, { ist: board.ist, soll: board.soll, sollPool: board.sollPool, tom: setCut(3)(board.tom) })
    expect(merged.tom[1].sollCutFte).toBe(3)
    expect(consistent(merged)).toBe(true)
    expect(merged.scenarios?.[0].tom).toBe(tom)

    // „Rückgängig“ und „Wiederholen“ stellen jeweils einen stimmigen Stand wieder her.
    const undone = undoBoard(merged)
    expect(undone.tom).toBe(board.tom)
    expect(consistent(undone)).toBe(true)
    expect(consistent(redoBoard(undone))).toBe(true)
    expect(redoBoard(undone).tom[1].sollCutFte).toBe(3)

    // Ableiten des SOLL ändert das TOM nicht: Die Szenarien bleiben, wie sie sind.
    const applied = applyTom(board, { mode: 'preserve' }).board
    expect(applied.scenarios).toBe(board.scenarios)
    expect(applied.tom).toBe(board.tom)
  })

  it('wechselt mit switchScenario das TOM des Boards in einem Schritt; das SOLL bleibt, Rückgängig und Wiederholen kehren zurück', () => {
    const edited = editTom(withTwo(), setCut(2))
    const switched = switchScenario(edited, 'mgmt_proposal')
    expect(switched.activeScenarioId).toBe('mgmt_proposal')
    expect(switched.tom).toBe(tom)
    expect(switched.soll).toBe(edited.soll)
    expect(switched.past).toHaveLength(edited.past.length + 1)
    expect(consistent(switched)).toBe(true)

    const back = undoBoard(switched)
    expect(back.activeScenarioId).toBe('br_alternative')
    expect(back.tom).toBe(edited.tom)
    const forward = redoBoard(back)
    expect(forward.activeScenarioId).toBe('mgmt_proposal')
    expect(forward.tom).toBe(tom)

    // Nach dem Wechsel ändert eine Änderung am TOM nur das nun aktive Szenario.
    const changed = editTom(switched, setCut(1))
    expect(changed.scenarios?.[1].tom).toBe(edited.tom)
    expect(changed.scenarios?.[0].tom).toBe(changed.tom)

    expect(switchScenario(switched, 'mgmt_proposal')).toBe(switched)
    expect(switchScenario(switched, 'unbekannt')).toBe(switched)
    const plain = withTom()
    expect(switchScenario(plain, 'mgmt_proposal')).toBe(plain)
  })

  it('ändert mit updateScenario Name, Beschreibung, Urheber und Parameter und prüft die Parameter', () => {
    const board = withTwo()
    const updated = updateScenario(board, 'br_alternative', {
      name: 'Gegenentwurf V2',
      description: 'Mit längerem TSA',
      author: 'management',
      parameters: { tsaMonths: 24, targetTransferRatio: 0.4 },
    })
    expect(updated.scenarios?.[1]).toMatchObject({
      id: 'br_alternative',
      name: 'Gegenentwurf V2',
      description: 'Mit längerem TSA',
      author: 'management',
      parameters: { tsaMonths: 24, targetTransferRatio: 0.4 },
      createdAt: TODAY,
    })
    expect(updated.tom).toBe(board.tom)
    expect(updated.past).toHaveLength(board.past.length + 1)
    expect(undoBoard(updated).scenarios).toBe(board.scenarios)

    // Ungültige Angaben zählen nicht: ganze Monate von 1 bis 120, Zielquote von 0 bis 1
    for (const parameters of [
      { tsaMonths: 0 },
      { tsaMonths: 121 },
      { tsaMonths: 36.5 },
      { tsaMonths: Number.NaN },
      { tsaMonths: '24' as unknown as number },
      { targetTransferRatio: -0.1 },
      { targetTransferRatio: 1.1 },
      { targetTransferRatio: Number.NaN },
    ]) {
      expect(updateScenario(board, 'br_alternative', { parameters })).toBe(board)
    }
    expect(updateScenario(board, 'br_alternative', { author: 'unbekannt' as unknown as 'management' })).toBe(board)
    // Die Grenzen gelten, und eine gültige Angabe wird auch neben einer ungültigen übernommen.
    expect(updateScenario(board, 'br_alternative', { parameters: { tsaMonths: 1, targetTransferRatio: 0 } })).not.toBe(board)
    expect(updateScenario(board, 'br_alternative', { parameters: { tsaMonths: 120, targetTransferRatio: 1 } }).scenarios?.[1].parameters).toEqual({ tsaMonths: 120, targetTransferRatio: 1 })
    expect(updateScenario(board, 'br_alternative', { name: 'Neu', parameters: { tsaMonths: 0 } }).scenarios?.[1]).toMatchObject({ name: 'Neu', parameters: { tsaMonths: 36 } })

    // Keine Änderung, unbekanntes Szenario
    expect(updateScenario(board, 'br_alternative', {})).toBe(board)
    expect(updateScenario(board, 'br_alternative', { name: 'BR-Gegenentwurf', parameters: { tsaMonths: 36 } })).toBe(board)
    expect(updateScenario(board, 'unbekannt', { name: 'X' })).toBe(board)
    const plain = withTom()
    expect(updateScenario(plain, 'mgmt_proposal', { name: 'X' })).toBe(plain)
  })

  it('fasst die Eingabe eines Namens (gleicher Schlüssel) zu einem Schritt zusammen und lässt Leerzeichen am Rand stehen', () => {
    const board = withTwo()
    let typed = board
    for (const name of ['B', 'BR', 'BR ', 'BR Plan']) typed = updateScenario(typed, 'br_alternative', { name }, 'br_alternative:name')
    expect(typed.scenarios?.[1].name).toBe('BR Plan')
    expect(typed.past).toHaveLength(board.past.length + 1)
    expect(undoBoard(typed).scenarios).toBe(board.scenarios)
    expect(updateScenario(typed, 'br_alternative', { name: 'BR ' }, 'br_alternative:name').scenarios?.[1].name).toBe('BR ')

    // Ein anderes Feld ist ein eigener Schritt.
    expect(updateScenario(typed, 'br_alternative', { description: 'x' }, 'br_alternative:description').past).toHaveLength(typed.past.length + 1)
  })

  it('löscht mit removeScenario nie das letzte; beim Löschen des aktiven wird das erste verbleibende aktiv', () => {
    const only = ensureScenarios(withTom(), TODAY)
    expect(removeScenario(only, 'mgmt_proposal')).toBe(only)
    const plain = withTom()
    expect(removeScenario(plain, 'mgmt_proposal')).toBe(plain)

    const three = addScenario(addScenario(withTom(), {}, TODAY), { author: 'management' }, TODAY)
    expect(three.scenarios?.map((scenario) => scenario.id)).toEqual(['mgmt_proposal', 'br_alternative', 'mgmt_proposal_2'])
    expect(removeScenario(three, 'unbekannt')).toBe(three)

    // Ein nicht aktives Szenario: Das aktive und das TOM bleiben.
    const withoutFirst = removeScenario(three, 'mgmt_proposal')
    expect(withoutFirst.scenarios?.map((scenario) => scenario.id)).toEqual(['br_alternative', 'mgmt_proposal_2'])
    expect(withoutFirst.activeScenarioId).toBe('mgmt_proposal_2')
    expect(withoutFirst.tom).toBe(three.tom)

    // Das aktive: Das erste verbleibende wird aktiv, sein TOM ist das des Boards; das SOLL bleibt.
    const edited = editTom(three, setCut(2))
    const removed = removeScenario(edited, 'mgmt_proposal_2')
    expect(removed.scenarios?.map((scenario) => scenario.id)).toEqual(['mgmt_proposal', 'br_alternative'])
    expect(removed.activeScenarioId).toBe('mgmt_proposal')
    expect(removed.tom).toBe(tom)
    expect(removed.soll).toBe(edited.soll)
    expect(consistent(removed)).toBe(true)

    const restored = undoBoard(removed)
    expect(restored.scenarios).toBe(edited.scenarios)
    expect(restored.activeScenarioId).toBe('mgmt_proposal_2')
    expect(restored.tom).toBe(edited.tom)
  })

  it('gibt beim Ableiten des SOLL die Standard-Laufzeit des aktiven Szenarios an die Hinweise zum TSA weiter', () => {
    const tsaTom = tom.map((capability) => (capability.id === 'CAP02' ? { ...capability, sollKeepFte: 2, tsaFte: 1 } : capability))
    const bound = (board: Board, extra: { tsaMonths?: number } = {}) =>
      applyTom(board, { mode: 'preserve', ...extra }).result.notes.find((note) => note.includes('bis Monat'))

    const plain = createBoard(ist, ist, [], tsaTom)
    expect(bound(plain)).toContain('(bis Monat 36)')

    const scenario = updateScenario(ensureScenarios(plain, TODAY), 'mgmt_proposal', { parameters: { tsaMonths: 24 } })
    expect(bound(scenario)).toContain('(bis Monat 24)')
    // Eine ausdrückliche Angabe geht vor; eine eigene Laufzeit des Funktionsblocks gilt in jedem Fall.
    expect(bound(scenario, { tsaMonths: 18 })).toContain('(bis Monat 18)')
    const own = editTom(scenario, (list) => list.map((capability) => (capability.id === 'CAP02' ? { ...capability, tsaDurationMonths: 12 } : capability)))
    expect(bound(own)).toContain('(bis Monat 12)')
    // Das Board nach dem Ableiten hat dasselbe TOM und dieselben Szenarien.
    const applied = applyTom(scenario, { mode: 'preserve' }).board
    expect(applied.scenarios).toBe(scenario.scenarios)
  })

  it('legt ein Board mit Szenarien stimmig an: Das TOM des Boards gilt, das aktive Szenario wird bestimmt, leere Angaben entfallen', () => {
    const first = named('mgmt_proposal', tom)
    const second = named('br_alternative', tom.map((capability) => ({ ...capability, sollKeepFte: 0 })))
    const create = (extras: Parameters<typeof createBoard>[5]) => createBoard(ist, ist, [], tom, undefined, extras)

    // Bekanntes aktives Szenario: Es übernimmt das TOM des Boards, das andere bleibt dasselbe Objekt.
    const known = create({ scenarios: [first, second], activeScenarioId: 'br_alternative' })
    expect(known.activeScenarioId).toBe('br_alternative')
    expect(known.tom).toBe(tom)
    expect(known.scenarios?.[1].tom).toBe(tom)
    expect(known.scenarios?.[0]).toBe(first)
    expect(second.tom).not.toBe(tom)

    // Fehlt die Angabe oder ist sie unbekannt: das Szenario mit dem TOM des Boards, sonst das erste.
    expect(create({ scenarios: [second, first] }).activeScenarioId).toBe('mgmt_proposal')
    expect(create({ scenarios: [second, first], activeScenarioId: 'unbekannt' }).activeScenarioId).toBe('mgmt_proposal')
    const none = create({ scenarios: [second, { ...first, tom: [] }] })
    expect(none.activeScenarioId).toBe('br_alternative')
    expect(consistent(none)).toBe(true)

    // Einheiten-Angaben und Ausscheiden stehen nur, wenn es welche gibt.
    const tags = { P001: { perimeter: 'carveout' as const } }
    const departure = { oldNodeId: 'P003', name: 'Carla', reason: 'retirement' as const }
    const full = create({ unitTags: tags, departures: [departure] })
    expect(full.unitTags).toBe(tags)
    expect(full.departures).toEqual([departure])
    expect(full).not.toHaveProperty('scenarios')
    expect(create({ activeScenarioId: 'mgmt_proposal' })).not.toHaveProperty('activeScenarioId')
  })
})

describe('Einheiten-Angaben und Ausscheiden im Board', () => {
  const TAGS = (board: Board) => board.unitTags
  const tag = (board: Board, ids: string[], patch: Parameters<typeof setUnitTags>[2], key?: string) =>
    editUnitTags(board, (tags) => setUnitTags(tags, ids, patch), key)
  const poolPerson = (change: Partial<PoolPerson> = {}): PoolPerson => ({
    oldNodeId: 'P009',
    name: 'Gerda Muster',
    personnelNumber: 'b77',
    oldTitle: 'Referent',
    oldGrade: 9,
    oldLocation: 'FRA',
    oldDepartment: '',
    isInternal: true,
    ...change,
  })

  it('merkt Triage und Reifegrad als einen Schritt je Änderung und lässt das Board ohne Änderung stehen', () => {
    const board = createBoard(IST)
    const tagged = tag(board, ['P001'], { perimeter: 'carveout', stage: 2 })
    expect(TAGS(tagged)).toEqual({ P001: { perimeter: 'carveout', stage: 2 } })
    expect(tagged.past).toHaveLength(1)
    expect(tagged.soll).toBe(IST)

    // Gleicher Wert, gleiche Angaben in einer Kopie, leere Eingabe: kein Schritt für „Rückgängig“
    expect(tag(tagged, ['P001'], { perimeter: 'carveout' })).toBe(tagged)
    expect(editUnitTags(tagged, (tags) => ({ ...tags }))).toBe(tagged)
    expect(editUnitTags(board, () => ({}))).toBe(board)
    expect(tag(board, ['P001'], { perimeter: null })).toBe(board)

    const undone = undoBoard(tagged)
    expect(undone).not.toHaveProperty('unitTags')
    expect(TAGS(redoBoard(undone))).toEqual({ P001: { perimeter: 'carveout', stage: 2 } })
  })

  it('entfernt den Schlüssel, wenn die letzte Angabe entfällt, und fasst gleiche Schlüssel zu einem Schritt zusammen', () => {
    const tagged = tag(createBoard(IST), ['P001', 'P002'], { stage: 3 })
    const cleared = tag(tagged, ['P001', 'P002'], { stage: null })
    expect(cleared).not.toHaveProperty('unitTags')
    expect(cleared.past).toHaveLength(2)
    expect(TAGS(undoBoard(cleared))).toBe(TAGS(tagged))

    let typed = createBoard(IST)
    for (const stage of [1, 2, 3] as const) typed = tag(typed, ['P001'], { stage }, 'P001:stage')
    expect(typed.past).toHaveLength(1)
    expect(TAGS(typed)).toEqual({ P001: { stage: 3 } })
  })

  it('bereinigt die Angaben nicht von selbst: Sie überstehen Änderungen an IST und SOLL und gehören zum Rückgängig-Stand', () => {
    const tagged = tag(createBoard(IST), ['P002'], { perimeter: 'hybrid' })
    const withoutUnit = editIst(tagged, (current) => removeNode(current, 'P002')).board
    expect(TAGS(withoutUnit)).toBe(TAGS(tagged))
    expect(TAGS(editSoll(tagged, (soll) => updateNode(soll, 'P003', { grade: 10 })))).toBe(TAGS(tagged))
    expect(TAGS(applyMerge(tagged, { ist: tagged.ist, soll: removeNode(tagged.soll, 'P005'), sollPool: [], tom: [] }))).toBe(TAGS(tagged))
    expect(TAGS(undoBoard(withoutUnit))).toBe(TAGS(tagged))
  })

  const CARLA_RENTE = { oldNodeId: 'P003', name: 'Carla', personnelNumber: 'b3', fte: 0.6, reason: 'retirement' as const }

  it('erfasst Ausscheiden je Person einmal: normalisiert, an gleicher Stelle ersetzt, ohne erkennbare Person oder mit unbekanntem Grund nicht', () => {
    const board = createBoard(IST)
    const recorded = recordDeparture(board, { ...CARLA_RENTE, name: '  Carla  ', personnelNumber: ' b3 ', fte: 1, note: '  zum 31.12.  ' })
    expect(recorded.departures).toEqual([{ oldNodeId: 'P003', name: 'Carla', personnelNumber: 'b3', reason: 'retirement', note: 'zum 31.12.' }])
    expect(recorded.past).toHaveLength(1)
    expect(recorded.soll).toBe(IST)
    expect(recordDeparture(recorded, { oldNodeId: 'P003', name: '  Carla  ', personnelNumber: 'b3', reason: 'retirement', note: 'zum 31.12.' })).toBe(recorded)

    // Dieselbe Person (Personalnummer) erhält den neuen Eintrag an ihrer Stelle; eine andere kommt hinzu.
    const replaced = recordDeparture(recorded, { ...CARLA_RENTE, name: 'Carla Neu', reason: 'termination_agreement' })
    expect(replaced.departures).toEqual([{ oldNodeId: 'P003', name: 'Carla Neu', personnelNumber: 'b3', fte: 0.6, reason: 'termination_agreement' }])
    expect(recordDeparture(replaced, { oldNodeId: 'P004', name: 'David', reason: 'resignation' }).departures).toHaveLength(2)

    expect(recordDeparture(board, { oldNodeId: 'P003', name: '  ', reason: 'retirement' })).toBe(board)
    expect(recordDeparture(board, { ...CARLA_RENTE, reason: 'unbekannt' as unknown as 'other' })).toBe(board)
    // Nur die Personalnummer genügt.
    expect(recordDeparture(board, { oldNodeId: '', name: '', personnelNumber: 'b9', reason: 'other' }).departures).toEqual([{ oldNodeId: '', name: '', personnelNumber: 'b9', reason: 'other' }])

    expect(undoBoard(recorded)).not.toHaveProperty('departures')
  })

  it('ändert Einträge des Ausscheidens, fasst Eingaben zusammen, hält die Person erkennbar und entfernt Einträge', () => {
    const board = recordDeparture(createBoard(IST), CARLA_RENTE)
    const changed = updateDeparture(board, 0, { reason: 'partial_retirement', fte: 0.5, note: 'ab 01.03.' })
    expect(changed.departures).toEqual([{ oldNodeId: 'P003', name: 'Carla', personnelNumber: 'b3', fte: 0.5, reason: 'partial_retirement', note: 'ab 01.03.' }])
    expect(changed.past).toHaveLength(2)

    // Optionale Angaben entfallen mit undefined bzw. leerem Text; Vollzeit ist keine Angabe
    expect(updateDeparture(changed, 0, { fte: undefined, note: '' }).departures).toEqual([{ oldNodeId: 'P003', name: 'Carla', personnelNumber: 'b3', reason: 'partial_retirement' }])
    expect(updateDeparture(changed, 0, { fte: 1 }).departures?.[0]).not.toHaveProperty('fte')

    // Tippen: Eingaben mit demselben Schlüssel sind ein Schritt, Leerzeichen bleiben
    let typed = board
    for (const note of ['a', 'ab', 'ab ']) typed = updateDeparture(typed, 0, { note }, '0:note')
    expect(typed.departures?.[0].note).toBe('ab ')
    expect(typed.past).toHaveLength(2)

    // Ohne Name und Personalnummer wäre die Person nicht mehr erkennbar: Die Änderung gilt insgesamt nicht.
    expect(updateDeparture(board, 0, { name: '', personnelNumber: undefined, note: 'x' })).toBe(board)
    expect(updateDeparture(board, 0, { name: '', note: 'x' }).departures?.[0]).toMatchObject({ name: '', personnelNumber: 'b3', note: 'x' })
    expect(updateDeparture(board, 0, { reason: 'unbekannt' as unknown as 'other' })).toBe(board)
    expect(updateDeparture(board, 0, { reason: 'retirement' })).toBe(board)
    expect(updateDeparture(board, 1, { note: 'x' })).toBe(board)
    expect(updateDeparture(board, -1, { note: 'x' })).toBe(board)
    expect(updateDeparture(createBoard(IST), 0, { note: 'x' }).past).toHaveLength(0)

    const two = recordDeparture(board, { oldNodeId: 'P004', name: 'David', reason: 'resignation' })
    const removed = removeDeparture(two, 0)
    expect(removed.departures).toEqual([{ oldNodeId: 'P004', name: 'David', reason: 'resignation' }])
    expect(removeDeparture(removed, 0)).not.toHaveProperty('departures')
    expect(removeDeparture(removed, 1)).toBe(removed)
    expect(removeDeparture(createBoard(IST), 0).past).toHaveLength(0)
    expect(undoBoard(removeDeparture(removed, 0)).departures).toEqual(removed.departures)
  })

  it('erfasst beim Entfernen aus dem Pool das Ausscheiden: ein Schritt für beides, mit Stelle, Name, Personalnummer und Stellenanteil', () => {
    const base = editIst(createBoard(IST), (ist) =>
      updateNode(ist, 'P003', {
        occupants: [
          { name: 'Carla', personnelNumber: 'b3', fte: 0.6, isInternal: true },
          { name: 'Jonas Richter', personnelNumber: 'b11', fte: 0.4, isInternal: true },
        ],
      }),
    ).board
    const pooled = releaseSollPerson(base, 'P003', 'VACATE', 0)
    expect(pooled.sollPool.map((person) => person.name)).toEqual(['Carla'])

    const dismissed = dismissFromPool(pooled, 0)
    expect(dismissed.sollPool).toEqual([])
    expect(dismissed.departures).toEqual([{ oldNodeId: 'P003', name: 'Carla', personnelNumber: 'b3', fte: 0.6, reason: 'other' }])
    expect(dismissed.past).toHaveLength(pooled.past.length + 1)

    const undone = undoBoard(dismissed)
    expect(undone.sollPool.map((person) => person.name)).toEqual(['Carla'])
    expect(undone).not.toHaveProperty('departures')
    expect(redoBoard(undone).departures).toBe(dismissed.departures)

    // Ohne Namen der Stelle: nur der Name der Person, ohne Personalnummer und Teilzeit
    const simple = dismissFromPool(releaseSollPerson(createBoard(IST), 'P004', 'VACATE'), 0)
    expect(simple.departures).toEqual([{ oldNodeId: 'P004', name: 'David', reason: 'other' }])
  })

  it('erfasst kein Ausscheiden für Pool-Einträge ohne erkennbare Person, für Fremdpersonal und für bereits Erfasste', () => {
    const dismiss = (person: PoolPerson, departures: Parameters<typeof recordDeparture>[1][] = []) => {
      let board = createBoard(IST, IST, [person])
      for (const departure of departures) board = recordDeparture(board, departure)
      return dismissFromPool(board, 0)
    }
    expect(dismiss(poolPerson()).departures).toEqual([{ oldNodeId: 'P009', name: 'Gerda Muster', personnelNumber: 'b77', reason: 'other' }])

    for (const person of [poolPerson({ name: '', personnelNumber: undefined }), poolPerson({ name: '  ', personnelNumber: '' }), poolPerson({ isInternal: false })]) {
      const result = dismiss(person)
      expect(result.sollPool).toEqual([])
      expect(result).not.toHaveProperty('departures')
    }

    // Wer schon erfasst ist, behält seinen Grund (kein zweiter Eintrag).
    const known = dismiss(poolPerson(), [{ oldNodeId: 'P009', name: 'Gerda Muster', personnelNumber: 'b77', reason: 'retirement' }])
    expect(known.departures).toEqual([{ oldNodeId: 'P009', name: 'Gerda Muster', personnelNumber: 'b77', reason: 'retirement' }])

    // Zählt die Personalnummer allein: Name und Personalnummer sind je eine erkennbare Angabe.
    expect(dismiss(poolPerson({ name: '' })).departures).toEqual([{ oldNodeId: 'P009', name: '', personnelNumber: 'b77', reason: 'other' }])
  })
})
