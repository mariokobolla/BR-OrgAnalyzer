import { describe, expect, it } from 'vitest'
import type { OrgTree } from '../types.ts'
import { analyzeDiff, checkContinuedEmployment, countStaffReduction, isVacant } from './betrvg.ts'
import {
  adoptSollAsIst,
  assignFromPool,
  copyIstToSoll,
  createBoard,
  dismissFromPool,
  editIst,
  editSoll,
  mergeBaseline,
  releaseSollPerson,
  sameTree,
  undoBoard,
  type Board,
} from './board.ts'
import { exportToMeetingMarkdown, importFromMeetingMarkdown } from './markdownExport.ts'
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
    expect(sameTree(IST, removeNode(IST, 'P005'))).toBe(false)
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
