import { describe, expect, it } from 'vitest'
import type { MeetingMeta, PoolPerson, TomCapability } from '../types.ts'
import { SAMPLE_HYBRID_BANK } from '../sampleData.ts'
import { analyzeDiff, isVacant } from './betrvg.ts'
import {
  acceptSuggestion,
  addScenario,
  createBoard,
  editDecisions,
  editTom,
  recordDeparture,
  releaseSollPerson,
  undoBoard,
  type Board,
} from './board.ts'
import { DEFAULT_CARVE_OUT_OPTIONS, type CarveOutOptions } from './carveOut.ts'
import { withDecision } from './decisions.ts'
import { EMPTY_META, listConsentCases } from './meetingDocument.ts'
import { moveToTransferPool, type PlanState } from './pool.ts'
import {
  BUYER_NAME,
  NO_BOARDS,
  NO_METAS,
  NO_SAVED,
  applyMandatePatch,
  bilateralInputOf,
  boardExtrasOf,
  buyerConsentOf,
  buyerMeta,
  buyerXmlState,
  cockpitDocumentData,
  compareScenariosOf,
  csvCockpitOptions,
  defaultTsaMonthsOf,
  deriveBuyer,
  entityFromState,
  entityState,
  evaluateCockpit,
  isAcquirerBuildUp,
  isEntityDirty,
  isProjectDirty,
  markSaved,
  normalizeAcquirerPool,
  objectAtBank,
  objectFromBuyer,
  projectXmlState,
  redoProject,
  seedTomFromTags,
  tagUnits,
  tomCsvOptions,
  tsaByPosition,
  undoProject,
  updateEntity,
} from './projectState.ts'
import { parseQuickInput } from './quickInput.ts'
import { applyTomToSoll } from './tom.ts'
import { flattenTree } from './tree.ts'
import type { XmlBoardState } from './xmlSerialization.ts'

const TODAY = '2026-12-09'

/** Zwei Einheiten (Zahlungen, Kredit) unter einer Bereichsleitung; frei erfundene Personen. */
const ORG = [
  'U01; Leiter Nord; Bereichsleitung Nord; FRA; 13',
  '  U02; Leiterin Zahlungen; Gruppenleitung Zahlungen; FRA; 12',
  '    U03; Anna Alpha; Sachbearbeiterin Zahlungen; FRA; 9',
  '    U04; Bert Beta; Sachbearbeiter Zahlungen; FRA; 9',
  '  U05; Leiter Kredit; Gruppenleitung Kredit; FRA; 12',
  '    U06; Cora Gamma; Sachbearbeiterin Kredit; FRA; 9',
  '    U07; Dirk Delta; Sachbearbeiter Kredit; FRA; 9',
].join('\n')

const IST = parseQuickInput(ORG).tree

function capability(id: string, name: string, sourceNodeIds: string[], istFte: number, patch: Partial<TomCapability> = {}): TomCapability {
  return {
    id,
    name,
    department: '',
    location: 'FRA',
    targetGrade: null,
    istFte,
    sollKeepFte: istFte,
    sollTransferFte: 0,
    sollCutFte: 0,
    sollNewFte: 0,
    sourceNodeIds,
    rationale: '',
    ...patch,
  }
}

const TOM = [
  capability('CAP01', 'Zahlungen', ['U02', 'U03', 'U04'], 3),
  capability('CAP02', 'Kredit', ['U05', 'U06', 'U07'], 3),
]

const META: MeetingMeta = { title: 'Projekt Nord', division: 'Bereich Nord', meetingDate: '2026-12-15', agendaItem: '4.2 Teilbetrieb' }

const bankBoard = (tom: readonly TomCapability[] = TOM) => createBoard(IST, IST, [], tom)

/** Alt-Bank wie im Übergangs-Export: Kredit-Abwicklung geht über, Petra Richter und Lukas Wolf liegen in Pool 2. */
function altBank(): XmlBoardState {
  const { ist, tom, meta } = SAMPLE_HYBRID_BANK
  const applied = applyTomToSoll(ist, tom, { mode: 'affectedToPool' })
  let plan: PlanState = { soll: applied.soll, sollPool: applied.sollPool }
  for (const name of ['Petra Richter', 'Lukas Wolf']) {
    plan = moveToTransferPool(plan, plan.sollPool.findIndex((person) => person.name === name))
  }
  return { meta, ist, soll: plan.soll, sollPool: plan.sollPool, tom }
}

const options = (patch: Partial<CarveOutOptions> = {}): CarveOutOptions => ({ ...DEFAULT_CARVE_OUT_OPTIONS, ...patch })

describe('Zustand je Gesellschaft', () => {
  it('ändert nur die gewählte Gesellschaft und lässt dasselbe Objekt zurück, wenn sich nichts ändert', () => {
    const values = { bank: 1, buyer: 2 }

    expect(updateEntity(values, 'buyer', 5)).toEqual({ bank: 1, buyer: 5 })
    expect(updateEntity(values, 'bank', (current) => current + 10)).toEqual({ bank: 11, buyer: 2 })
    expect(updateEntity(values, 'bank', 1)).toBe(values)
    expect(updateEntity(values, 'bank', (current) => current)).toBe(values)
  })

  it('wendet eine Funktion auf den Wert der Gesellschaft an, die beim Aufruf gewählt war', () => {
    const board = bankBoard()
    const buyer = createBoard([], [], [], [])
    const boards = { bank: board, buyer }

    const next = updateEntity(boards, 'buyer', (current) => (current ? editTom(current, () => TOM) : current))

    expect(next.bank).toBe(board)
    expect(next.buyer).not.toBe(buyer)
    expect(next.buyer?.tom).toBe(TOM)
  })

  it('kennt ohne geöffnete Organisation nichts zu sichern', () => {
    expect(isProjectDirty(NO_BOARDS, NO_METAS, NO_SAVED)).toBe(false)
  })

  it('gilt nach dem Öffnen als gesichert und mit einer Änderung der Bank SE als ungesichert', () => {
    const board = bankBoard()
    const boards = { bank: board, buyer: null }
    const metas = { bank: META, buyer: EMPTY_META }
    const saved = markSaved(NO_SAVED, boards, metas, ['bank', 'buyer'])

    expect(isProjectDirty(boards, metas, saved)).toBe(false)
    expect(isProjectDirty({ ...boards, bank: editTom(board, () => []) }, metas, saved)).toBe(true)
    expect(isProjectDirty(boards, { ...metas, bank: { ...META, title: 'Anders' } }, saved)).toBe(true)
  })

  it('zählt eine ungesicherte Käufer-Niederlassung mit: auch wenn die Bank SE gesichert ist', () => {
    const board = bankBoard()
    const buyer = createBoard([], IST, [], [])
    const metas = { bank: META, buyer: buyerMeta(META) }
    const saved = markSaved(NO_SAVED, { bank: board, buyer: null }, metas, ['bank'])
    const boards = { bank: board, buyer }

    expect(isEntityDirty('bank', boards, metas, saved)).toBe(false)
    expect(isEntityDirty('buyer', boards, metas, saved)).toBe(true)
    expect(isProjectDirty(boards, metas, saved)).toBe(true)
  })

  it('sichert nur die genannten Gesellschaften: Markdown die aktive, XML beide', () => {
    const board = bankBoard()
    const buyer = createBoard([], IST, [], [])
    const metas = { bank: META, buyer: buyerMeta(META) }
    const boards = { bank: board, buyer }

    const onlyBuyer = markSaved(NO_SAVED, boards, metas, ['buyer'])
    expect(isEntityDirty('buyer', boards, metas, onlyBuyer)).toBe(false)
    expect(isEntityDirty('bank', boards, metas, onlyBuyer)).toBe(true)

    const both = markSaved(onlyBuyer, boards, metas, ['bank', 'buyer'])
    expect(isProjectDirty(boards, metas, both)).toBe(false)
    // Eine Änderung der Käufer-Niederlassung nach dem Sichern macht nur diese ungesichert.
    const edited = { bank: board, buyer: editTom(buyer, () => TOM) }
    expect(isEntityDirty('bank', edited, metas, both)).toBe(false)
    expect(isEntityDirty('buyer', edited, metas, both)).toBe(true)
  })
})

describe('Käufer-Niederlassung aus dem Plan der Bank SE', () => {
  it('leitet ein Board ohne IST ab: übergehende Stellen im SOLL, Ziel-TOM, kein Verlauf, kein Cockpit-Zubehör', () => {
    const bank = altBank()
    const before = structuredClone(bank)

    const { board, counts, summary } = deriveBuyer(bank, options())

    expect(board.ist).toEqual([])
    expect(flattenTree(board.soll).map((node) => node.id)).toEqual(['ZV06', 'ZV07'])
    expect(board.tom).toHaveLength(1)
    expect(board.sollPool).toEqual([])
    expect(board.past).toEqual([])
    expect(board.future).toEqual([])
    for (const key of ['scenarios', 'activeScenarioId', 'unitTags', 'departures', 'decisions']) expect(board).not.toHaveProperty(key)
    expect(counts).toEqual({ positions: 2, vacancies: 2, proposals: 2, poolPersons: 0, capabilities: 1 })
    expect(summary.positions).toBe(2)
    // Die Bank SE bleibt unverändert.
    expect(bank).toEqual(before)
  })

  it('übernimmt die Besetzungsvariante: direkt besetzt ergibt keine Vakanz und keinen Vorschlag', () => {
    const { counts } = deriveBuyer(altBank(), options({ occupancyMode: 'assigned' }))

    expect(counts).toMatchObject({ positions: 2, vacancies: 0, proposals: 0 })
  })

  it('setzt die Sitzungsdaten der Käufer-Niederlassung aus denen der Bank SE ohne Frist, Stichtag und Wahlvorstand', () => {
    const bank: XmlBoardState = {
      ...altBank(),
      meta: {
        ...META,
        transitionMandate: false,
        hearingReceivedDate: '2026-12-07',
        hearingComplete: false,
        transferDate: '2026-12-01',
        electionCommitteeAppointed: true,
        mandateExtended: true,
      },
    }

    const { meta } = deriveBuyer(bank, options())

    expect(meta).toEqual({
      title: `Projekt Nord – ${BUYER_NAME}`,
      division: 'Bereich Nord',
      meetingDate: '2026-12-15',
      agendaItem: '4.2 Teilbetrieb',
      transitionMandate: true,
    })
    expect(deriveBuyer(bank, options({ transitionMandate: false })).meta).not.toHaveProperty('transitionMandate')
  })

  it('nennt ohne Titel der Bank SE „Reorganisation“, damit der Titel nicht mit einem Strich beginnt', () => {
    expect(buyerMeta(EMPTY_META).title).toBe(`Reorganisation – ${BUYER_NAME}`)
    expect(buyerMeta({ ...META, title: '  Projekt Nord  ' }).title).toBe(`Projekt Nord – ${BUYER_NAME}`)
  })

  it('formuliert die Hinweise der Ableitung in der Sprache der Oberfläche, die Daten bleiben gleich', () => {
    // Das SOLL gleicht dem IST: Es entfällt nichts, also nichts zu übertragen.
    const unchanged: XmlBoardState = { meta: META, ist: IST, soll: IST, sollPool: [], tom: [] }

    const german = deriveBuyer(unchanged, options(), 'de')
    const english = deriveBuyer(unchanged, options(), 'en')

    expect(german.notes.length).toBeGreaterThan(0)
    expect(english.notes).toHaveLength(german.notes.length)
    expect(english.notes).not.toEqual(german.notes)
    expect(english.board.soll).toEqual(german.board.soll)
    expect(german.counts).toEqual({ positions: 0, vacancies: 0, proposals: 0, poolPersons: 0, capabilities: 0 })
  })
})

describe('Datenstände für Dateien', () => {
  const metas = { bank: META, buyer: buyerMeta(META) }

  it('schreibt ohne Zubehör des Cockpits genau den Datenstand der Bank SE wie bisher', () => {
    const board = bankBoard()

    const state = projectXmlState({ bank: board, buyer: null }, metas)

    expect(state).toEqual(entityState(board, META))
    for (const key of ['buyer', 'scenarios', 'activeScenarioId', 'unitTags', 'departures', 'scope']) expect(state).not.toHaveProperty(key)
  })

  it('nimmt Szenarien, Einheiten, Ausscheiden und die Käufer-Niederlassung ins Projekt auf', () => {
    let board = bankBoard()
    board = tagUnits(board, ['U05'], { perimeter: 'carveout', stage: 2 })
    board = addScenario(board, { parameters: { tsaMonths: 24 } }, '2026-12-01')
    board = recordDeparture(board, { oldNodeId: 'U03', name: 'Anna Alpha', reason: 'retirement' })
    const buyer = deriveBuyer(altBank(), options()).board

    const state = projectXmlState({ bank: board, buyer }, metas, { type: 'partial', rootId: 'U02' })!

    expect(state.unitTags).toEqual({ U05: { perimeter: 'carveout', stage: 2 } })
    expect(state.scenarios?.map((scenario) => scenario.id)).toEqual(['mgmt_proposal', 'br_alternative'])
    expect(state.activeScenarioId).toBe('br_alternative')
    expect(state.departures).toEqual([{ oldNodeId: 'U03', name: 'Anna Alpha', reason: 'retirement' }])
    expect(state.scope).toEqual({ type: 'partial', rootId: 'U02' })
    expect(state.buyer).toMatchObject({ name: BUYER_NAME, meta: metas.buyer, ist: [], soll: buyer.soll, sollPool: buyer.sollPool, tom: buyer.tom })
  })

  it('schreibt die Käufer-Niederlassung auch ohne Angaben der Bank SE und lässt Angaben zu entfallenen Einheiten weg', () => {
    const board: Board = { ...bankBoard(), unitTags: { U05: { perimeter: 'retained' }, U03: { stage: 3 }, GONE: { perimeter: 'hybrid' } } }
    const buyer = createBoard([], IST, [], [], { A: { status: 'approved' } })

    const state = projectXmlState({ bank: board, buyer }, metas)!

    // U03 ist eine einzelne Stelle und keine Einheit, GONE gibt es nicht.
    expect(state.unitTags).toEqual({ U05: { perimeter: 'retained' } })
    expect(state.buyer?.decisions).toEqual({ A: { status: 'approved' } })
    expect(projectXmlState({ bank: { ...bankBoard(), unitTags: { GONE: { stage: 2 } } }, buyer: null }, metas)).not.toHaveProperty('unitTags')
  })

  it('gibt ohne Bank SE nichts zurück', () => {
    expect(projectXmlState(NO_BOARDS, NO_METAS)).toBeNull()
  })

  it('schreibt die Käufer-Niederlassung als Übergangs-Export: Besetzung als Vorschlag, Pool 2', () => {
    const { board } = deriveBuyer(altBank(), options())

    const state = buyerXmlState(board, metas.buyer)

    expect(state.scope).toEqual({ type: 'carveout', occupancyMode: 'vacantWithSuggestion', poolScope: 'transferPool' })
    expect(state).toMatchObject({ meta: metas.buyer, ist: [], soll: board.soll, sollPool: board.sollPool, tom: board.tom })
    expect(state).not.toHaveProperty('buyer')
  })

  it('liest Board und Sitzungsdaten aus einem Datenstand und die Angaben des Cockpits aus der Datei', () => {
    const board = addScenario(bankBoard(), {}, '2026-12-01')
    const loaded = entityFromState({ ...entityState(board, META), decisions: { A: { status: 'rejected' } } })

    expect(loaded.meta).toBe(META)
    expect(loaded.board).toMatchObject({ ist: IST, soll: IST, tom: board.tom, past: [], future: [], decisions: { A: { status: 'rejected' } } })

    const extras = boardExtrasOf({ scenarios: board.scenarios, activeScenarioId: board.activeScenarioId })
    const reopened = createBoard(IST, IST, [], board.tom, undefined, extras)
    expect(reopened.scenarios).toEqual(board.scenarios)
    expect(reopened.activeScenarioId).toBe(board.activeScenarioId)
    // Ohne Angaben bleibt das Board, wie es war.
    expect(createBoard(IST, IST, [], TOM, undefined, boardExtrasOf({}))).toEqual(createBoard(IST, IST, [], TOM))
  })
})

describe('Übergang zwischen den Gesellschaften: Widerspruch (§ 613a Abs. 6 BGB) und Aufbau der Käufer-Niederlassung', () => {
  /** Bank SE mit Petra Richter und Lukas Wolf in Pool 2; die Käufer-Niederlassung trägt beide als Besetzungsvorschlag. */
  const project = () => {
    const bank = altBank()
    return { bank: createBoard(bank.ist, bank.soll, bank.sollPool, bank.tom), buyer: deriveBuyer(bank, options()).board }
  }
  const PETRA = 'Petra Richter'
  const petraIndex = (board: Board) => board.sollPool.findIndex((person) => person.name === PETRA)
  const proposalsOf = (board: Board) =>
    flattenTree(board.soll).flatMap((node) => (node.suggestedOccupants ?? []).map((person) => `${node.id}:${person.name}`))
  /** Die Käufer-Niederlassung hat Petra Richters Vorschlag übernommen: Sie besetzt dort die Stelle. */
  const accepted = (buyer: Board) => {
    const target = flattenTree(buyer.soll).find((node) => node.suggestedOccupants?.some((person) => person.name === PETRA))!
    const index = target.suggestedOccupants!.findIndex((person) => person.name === PETRA)
    return { board: acceptSuggestion(buyer, target.id, index), nodeId: target.id }
  }

  it('bereinigt bei einem Widerspruch bei der Bank SE die Käufer-Niederlassung; „Rückgängig“ nimmt beides in einem Schritt zurück', () => {
    const boards = project()
    const before = proposalsOf(boards.buyer)
    expect(before.filter((entry) => entry.endsWith(`:${PETRA}`))).toHaveLength(1)

    const result = objectAtBank(boards, petraIndex(boards.bank))!

    expect(result.bank).toBe('recorded')
    expect(result.boards.bank!.sollPool.find((person) => person.name === PETRA)).toMatchObject({ objected613a: true })
    expect(proposalsOf(result.boards.buyer!)).toEqual(before.filter((entry) => !entry.endsWith(`:${PETRA}`)))
    expect(result.buyer).toEqual({
      state: expect.anything(),
      vacated: [],
      proposals: [before.find((entry) => entry.endsWith(`:${PETRA}`))!.split(':')[0]],
      pooled: false,
    })

    // Ein Schritt für beide Gesellschaften, gleich, wo „Rückgängig“ gewählt wird.
    const undone = undoProject(result.boards, 'buyer')
    expect(undone.bank!.sollPool).toBe(boards.bank.sollPool)
    expect(undone.buyer!.soll).toBe(boards.buyer.soll)
    const redone = redoProject(undone, 'bank')
    expect(redone.bank!.sollPool).toBe(result.boards.bank!.sollPool)
    expect(redone.buyer!.soll).toBe(result.boards.buyer!.soll)
  })

  it('macht eine dort schon besetzte Stelle wieder vakant und lässt eine seither geänderte Gesellschaft beim Rückgängig stehen', () => {
    const boards = project()
    const { board: buyer, nodeId } = accepted(boards.buyer)
    const result = objectAtBank({ bank: boards.bank, buyer }, petraIndex(boards.bank))!

    expect(result.buyer).toMatchObject({ vacated: [nodeId], pooled: false })
    expect(isVacant(flattenTree(result.boards.buyer!.soll).find((node) => node.id === nodeId)!)).toBe(true)

    // Die Käufer-Niederlassung wurde danach weiter bearbeitet: „Rückgängig“ bei der Bank SE nimmt nur deren Schritt zurück.
    const later = { ...result.boards, buyer: editTom(result.boards.buyer!, () => TOM) }
    const undone = undoProject(later, 'bank')
    expect(undone.bank!.sollPool).toBe(boards.bank.sollPool)
    expect(undone.buyer).toBe(later.buyer)
    // Ohne Käufer-Niederlassung ändert sich nur die Bank SE.
    expect(objectAtBank({ bank: boards.bank, buyer: null }, petraIndex(boards.bank))?.buyer).toBeNull()
    expect(objectAtBank(boards, -1)).toBeNull()
  })

  it('erfasst einen bei der Käufer-Niederlassung bekannt gewordenen Widerspruch bei der Bank SE: aus dem Pool oder von der Stelle', () => {
    const boards = project()
    const { board: seated, nodeId } = accepted(boards.buyer)

    // Von der Stelle: Sie bleibt vakant, bei der Bank SE liegt die Person in Pool 1 mit Widerspruch.
    const fromPosition = objectFromBuyer({ bank: boards.bank, buyer: seated }, { nodeId, mode: 'VACATE' })!
    expect(fromPosition.bank).toBe('recorded')
    expect(isVacant(flattenTree(fromPosition.boards.buyer!.soll).find((node) => node.id === nodeId)!)).toBe(true)
    expect(fromPosition.boards.buyer!.sollPool).toEqual([])
    expect(fromPosition.boards.bank!.sollPool.find((person) => person.name === PETRA)).toMatchObject({ objected613a: true })
    expect(fromPosition.buyer).toMatchObject({ pooled: false })

    // Aus dem Pool der Käufer-Niederlassung (Person ohne Stelle im Übergang).
    const pooled = releaseSollPerson(seated, nodeId, 'VACATE', undefined, true)
    const fromPool = objectFromBuyer({ bank: boards.bank, buyer: pooled }, { poolIndex: 0 })!
    expect(fromPool.boards.buyer!.sollPool).toEqual([])
    expect(fromPool.buyer).toMatchObject({ pooled: true })
    const undone = undoProject(fromPool.boards, 'buyer')
    expect(undone.bank!.sollPool).toBe(boards.bank.sollPool)
    expect(undone.buyer!.sollPool).toBe(pooled.sollPool)

    // Schon erfasst: Die Bank SE bleibt, die Käufer-Niederlassung wird trotzdem bereinigt.
    const again = objectFromBuyer({ bank: fromPool.boards.bank, buyer: pooled }, { poolIndex: 0 })!
    expect(again.bank).toBe('already')
    expect(again.boards.bank).toBe(fromPool.boards.bank)
    expect(objectFromBuyer({ bank: boards.bank, buyer: null }, { poolIndex: 0 })).toBeNull()
  })

  it('erkennt die Käufer-Niederlassung im Aufbau und führt jede Person ihres Pools als Person im Übergang', () => {
    expect(isAcquirerBuildUp('buyer', { ist: [] })).toBe(true)
    expect(isAcquirerBuildUp('buyer', { ist: IST })).toBe(false)
    expect(isAcquirerBuildUp('bank', { ist: [] })).toBe(false)
    expect(isAcquirerBuildUp('buyer', null)).toBe(false)

    const person: PoolPerson = { oldNodeId: 'U03', name: 'Anna Alpha', oldTitle: 'x', oldGrade: 9, oldLocation: 'FRA', oldDepartment: '', isInternal: true }
    const objected = { ...person, name: 'Bert Beta', objected613a: true }
    const transfer = { ...person, name: 'Cora Gamma', transfer: true }
    expect(normalizeAcquirerPool([person, objected, transfer])).toEqual([{ ...person, transfer: true }, objected, transfer])
    const clean = [objected, transfer]
    expect(normalizeAcquirerPool(clean)).toBe(clean)

    // Ältere Käufer-Dateien: Pool 1 wird beim Laden zum Übergang; mit eigenem IST bleibt der Pool, wie er ist.
    const loaded = entityFromState({ meta: META, ist: [], soll: [], sollPool: [person], tom: [] })
    expect(loaded.board.sollPool).toEqual([{ ...person, transfer: true }])
    expect(entityFromState({ meta: META, ist: IST, soll: IST, sollPool: [person], tom: [] }).board.sollPool).toEqual([person])
  })
})

describe('Eingabe und Auswertung des Cockpits', () => {
  it('gibt ohne Bank SE weder Eingabe noch Auswertung', () => {
    expect(bilateralInputOf(NO_BOARDS)).toBeNull()
    expect(evaluateCockpit(NO_BOARDS, META, TODAY)).toBeNull()
  })

  it('bildet die Eingabe aus beiden Boards, dem Ausscheiden und den Parametern des aktiven Szenarios', () => {
    const plain = bankBoard()
    expect(bilateralInputOf({ bank: plain, buyer: null })).toEqual({
      bank: { ist: IST, soll: IST, sollPool: [], tom: TOM },
      buyer: null,
    })

    let board = addScenario(plain, { parameters: { tsaMonths: 24, targetTransferRatio: 0.4 } }, '2026-12-01')
    board = recordDeparture(board, { oldNodeId: 'U03', name: 'Anna Alpha', reason: 'partial_retirement' })
    const buyer = createBoard([], IST, [], [])

    const input = bilateralInputOf({ bank: board, buyer })!

    expect(input.parameters).toEqual({ tsaMonths: 24, targetTransferRatio: 0.4 })
    expect(input.departures).toHaveLength(1)
    expect(input.buyer).toEqual({ ist: [], soll: IST, sollPool: [], tom: [] })
    expect(input.bank.tom).toBe(board.tom)
  })

  it('wertet Bilanzen und Fristenwächter aus dem Stichtag der Bank SE aus; ohne Käufer-Niederlassung entfällt deren Teil', () => {
    const board = bankBoard()

    const result = evaluateCockpit({ bank: board, buyer: null }, { ...META, transferDate: '2026-12-01' }, TODAY)!

    expect(result.reconciliation.persons.istHeads).toBe(7)
    expect(result.reconciliation.persons.balanced).toBe(true)
    expect(result.mandate).toMatchObject({ transferDate: '2026-12-01', endDate: '2027-06-01', daysLeft: 174, urgency: 'green' })
    expect(result.buyer).toBeNull()
    expect(result).not.toHaveProperty('scenarioName')
    expect(evaluateCockpit({ bank: board, buyer: null }, META, TODAY)!.mandate).toBeNull()
  })

  it('wertet mit Käufer-Niederlassung Aufbau und Ausschreibung aus und nennt das aktive Szenario', () => {
    const { ist, tom, meta } = SAMPLE_HYBRID_BANK
    const bank = createBoard(ist, ist, [], tom)
    const buyer = deriveBuyer({ ...altBank(), meta }, options()).board

    const result = evaluateCockpit({ bank: addScenario(bank, {}, '2026-12-01'), buyer }, meta, TODAY)!

    expect(result.buyer?.buildUp.totalPositions).toBe(2)
    // Beide Stellen tragen einen Besetzungsvorschlag: Sie gelten als gedeckt, nicht als Pflichtfall der Ausschreibung.
    expect(result.buyer?.posting.mandatory).toHaveLength(0)
    expect(result.buyer?.posting.covered).toHaveLength(2)
    expect(result.buyer?.entitlements).toEqual([])
    expect(result.scenarioName).toBe('BR-Gegenentwurf')
    expect(result.input.buyer?.soll).toBe(buyer.soll)
  })
})

describe('Beschlüsse zu den § 99-Fällen der Käufer-Niederlassung', () => {
  const NO_CONSENT = { cases: 0, open: 0, approved: 0, rejected: 0, postponed: 0, proposals: 0 }
  /** Käufer-Niederlassung mit den sieben Personen des Beispiels direkt auf ihren Stellen: Jede ist ein Zugang (§ 99 BetrVG). */
  const seatedBuyer = () => createBoard([], IST, [], [])
  const seatedKeys = () => listConsentCases([], IST, analyzeDiff([], IST, [])).map((entry) => entry.key)
  const decide = (board: Board, key: string, decision: Parameters<typeof withDecision>[2]) =>
    editDecisions(board, (decisions) => withDecision(decisions, key, decision))

  it('zählt jede besetzte Stelle im Zuständigkeitsbereich als offenen Fall, solange kein Beschluss vorliegt', () => {
    expect(buyerConsentOf(seatedBuyer())).toEqual({ ...NO_CONSENT, cases: 7, open: 7 })
  })

  it('zählt die Fälle je Stand des Beschlusses; ein Beschluss zu einem Fall, den es nicht mehr gibt, zählt nicht', () => {
    const [first, second, third] = seatedKeys()
    let board = decide(seatedBuyer(), first, { status: 'approved' })
    board = decide(board, second, { status: 'rejected', reasonNos: [1], note: 'Begründung A' })
    board = decide(board, third, { status: 'postponed', extensionUntil: '2027-01-15' })
    board = decide(board, 'ZUGANG_99|U99|niemand', { status: 'approved' })

    expect(buyerConsentOf(board)).toEqual({ cases: 7, open: 4, approved: 1, rejected: 1, postponed: 1, proposals: 0 })
    // Ein zurückgenommener Beschluss macht den Fall wieder offen.
    expect(buyerConsentOf(decide(board, first, { status: 'open' }))).toMatchObject({ cases: 7, open: 5, approved: 0 })
  })

  it('macht aus einem Besetzungsvorschlag erst mit „Vorschlag übernehmen“ einen § 99-Fall', () => {
    const { board } = deriveBuyer(altBank(), options())

    // Zwei Vorschläge (§ 613a), niemand sitzt: noch kein Fall.
    expect(buyerConsentOf(board)).toEqual({ ...NO_CONSENT, proposals: 2 })

    const [first] = flattenTree(board.soll)
    expect(buyerConsentOf(acceptSuggestion(board, first.id, 0))).toEqual({ ...NO_CONSENT, cases: 1, open: 1, proposals: 1 })
  })

  it('zählt bei direkter Besetzung die übergehenden Personen als Fälle und keine Vorschläge', () => {
    const { board } = deriveBuyer(altBank(), options({ occupancyMode: 'assigned' }))

    expect(buyerConsentOf(board)).toEqual({ ...NO_CONSENT, cases: 2, open: 2 })
  })

  it('zählt jeden Vorschlag einzeln, auch mehrere an einer Stelle', () => {
    const person = (name: string) => ({ name, fte: 1, isInternal: true })
    const [root] = parseQuickInput('K01; ; Leitung; FRA; 11\n  K02; ; Sachbearbeitung; FRA; 9').tree
    const soll = [{ ...root, suggestedOccupants: [person('Person A'), person('Person B')], children: [{ ...root.children[0], suggestedOccupants: [person('Person C')] }] }]

    expect(buyerConsentOf({ ist: [], soll, sollPool: [] })).toEqual({ ...NO_CONSENT, proposals: 3 })
  })

  it('zählt nur Fälle im Zuständigkeitsbereich des Betriebsrats: Besetzungen an anderen Standorten sind keine § 99-Fälle', () => {
    const soll = parseQuickInput('K01; Kai Kappa; Leitung; FRA; 11\n  K02; Lena Lambda; Sachbearbeitung; ZRH; 9').tree

    expect(buyerConsentOf({ ist: [], soll, sollPool: [] })).toEqual({ ...NO_CONSENT, cases: 1, open: 1 })
  })

  it('liefert die Zahlen in der Auswertung des Cockpits, nur mit Käufer-Niederlassung, und rechnet dasselbe Board nicht neu', () => {
    const { ist, tom, meta } = SAMPLE_HYBRID_BANK
    const bank = createBoard(ist, ist, [], tom)
    const buyer = deriveBuyer({ ...altBank(), meta }, options({ occupancyMode: 'assigned' })).board

    const result = evaluateCockpit({ bank, buyer }, meta, TODAY)!

    expect(result.buyer?.consent).toEqual({ ...NO_CONSENT, cases: 2, open: 2 })
    expect(evaluateCockpit({ bank, buyer: null }, meta, TODAY)!.buyer).toBeNull()
    // Eine Änderung an der Bank SE und ein Wechsel der Sprache ändern an den Fällen der Käufer-Niederlassung nichts.
    const again = evaluateCockpit({ bank: tagUnits(bank, ['ZV01'], { perimeter: 'hybrid' }), buyer }, meta, TODAY, 'en')!
    expect(again.buyer?.consent).toBe(result.buyer?.consent)
    // Mit einem Beschluss ist es ein neues Board und damit eine neue Zählung.
    const [key] = listConsentCases([], buyer.soll, analyzeDiff([], buyer.soll, [])).map((entry) => entry.key)
    const decided = evaluateCockpit({ bank, buyer: decide(buyer, key, { status: 'approved' }) }, meta, TODAY)!
    expect(decided.buyer?.consent).toEqual({ ...NO_CONSENT, cases: 2, open: 1, approved: 1 })
  })
})

describe('Änderungen an der Bank SE', () => {
  it('setzt Stichtag, Wahlvorstand und Verlängerung und entfernt sie bei leerem Wert', () => {
    const set = applyMandatePatch(META, { transferDate: '2026-12-01', electionCommitteeAppointed: true, mandateExtended: true })

    expect(set).toEqual({ ...META, transferDate: '2026-12-01', electionCommitteeAppointed: true, mandateExtended: true })
    expect(applyMandatePatch(set, { transferDate: '' })).not.toHaveProperty('transferDate')
    expect(applyMandatePatch(set, { transferDate: undefined })).not.toHaveProperty('transferDate')
    const cleared = applyMandatePatch(set, { electionCommitteeAppointed: false, mandateExtended: undefined })
    expect(cleared).toEqual({ ...META, transferDate: '2026-12-01' })
    expect(Object.keys(applyMandatePatch(cleared, { transferDate: '' }))).toEqual(Object.keys(META))
  })

  it('ignoriert einen ungültigen Stichtag und lässt ohne Änderung dieselben Sitzungsdaten zurück', () => {
    const meta = applyMandatePatch(META, { transferDate: '2026-12-01' })

    expect(applyMandatePatch(meta, { transferDate: '2026-13-40' })).toBe(meta)
    expect(applyMandatePatch(meta, { transferDate: 'morgen' })).toBe(meta)
    expect(applyMandatePatch(meta, { transferDate: '2026-12-01' })).toBe(meta)
    expect(applyMandatePatch(META, {})).toBe(META)
    expect(applyMandatePatch(META, { electionCommitteeAppointed: false })).toBe(META)
  })

  it('setzt Triage und Reifegrad der Einheiten in einem Schritt und verwirft Angaben zu Nicht-Einheiten', () => {
    const board = bankBoard()

    const tagged = tagUnits(board, ['U02', 'U05', 'U03'], { perimeter: 'carveout' })

    // U03 ist eine einzelne Stelle (keine Einheit): Ihre Angabe entfällt sofort.
    expect(tagged.unitTags).toEqual({ U02: { perimeter: 'carveout' }, U05: { perimeter: 'carveout' } })
    // Ein Schritt für „Rückgängig“
    expect(tagged.past).toHaveLength(1)
    expect(undoBoard(tagged).unitTags).toBeUndefined()
    expect(tagUnits(tagged, ['U02'], { perimeter: 'carveout' })).toBe(tagged)
    expect(tagUnits(tagged, ['U02', 'U05'], { perimeter: null }).unitTags).toBeUndefined()
  })

  it('belegt das TOM aus der Triage vor und zählt geänderte und nicht übernehmbare Funktionsblöcke', () => {
    const tom = [...TOM, capability('CAP03', 'Rest', ['U06', 'X99'], 2)]
    const board = tagUnits(bankBoard(tom), ['U05'], { perimeter: 'carveout' })

    const { board: seeded, changed, skipped } = seedTomFromTags(board)

    expect(changed).toBe(1)
    // CAP03 hat Triage, aber eine Quellstelle fehlt im IST.
    expect(skipped).toBe(1)
    expect(seeded.tom.find((entry) => entry.id === 'CAP02')).toMatchObject({ sollKeepFte: 0, sollTransferFte: 3, sollCutFte: 0 })
    expect(seeded.tom.find((entry) => entry.id === 'CAP01')).toBe(tom[0])
    expect(seeded.tom.find((entry) => entry.id === 'CAP03')).toBe(tom[2])
    // Ein Schritt für „Rückgängig“, der nur das TOM zurücknimmt
    expect(seeded.past).toHaveLength(board.past.length + 1)
    expect(undoBoard(seeded).tom).toBe(board.tom)
    expect(undoBoard(seeded).unitTags).toBe(board.unitTags)
  })

  it('lässt das Board unverändert, wenn die Triage nichts im TOM ändert', () => {
    const board = bankBoard()

    expect(seedTomFromTags(board)).toEqual({ board, changed: 0, skipped: 0 })
    const tagged = tagUnits(board, ['U02'], { perimeter: 'retained' })
    expect(seedTomFromTags(tagged)).toEqual({ board: tagged, changed: 0, skipped: 0 })
  })
})

describe('CSV: Angaben des Cockpits', () => {
  it('lässt ohne Triage und TSA alles weg, damit die Datei wie bisher bleibt', () => {
    const board = bankBoard()

    expect(csvCockpitOptions(board)).toEqual({})
    expect(csvCockpitOptions(board, 'U02')).toEqual({})
    expect(tomCsvOptions(board)).toEqual({})
  })

  it('ordnet das TSA jeder Quellstelle des Funktionsblocks zu: eigene Laufzeit, sonst die des Szenarios, sonst 36 Monate', () => {
    const tom = [
      capability('CAP01', 'Zahlungen', ['U02', 'U03'], 3, { sollKeepFte: 1, tsaFte: 2, tsaDurationMonths: 12 }),
      capability('CAP02', 'Kredit', ['U05', 'U06'], 3, { sollKeepFte: 1, tsaFte: 2 }),
      capability('CAP03', 'Ohne', ['U07'], 1),
    ]

    expect([...tsaByPosition(tom)]).toEqual([
      ['U02', { fte: 2, months: 12 }],
      ['U03', { fte: 2, months: 12 }],
      ['U05', { fte: 2, months: 36 }],
      ['U06', { fte: 2, months: 36 }],
    ])
    expect(tsaByPosition(tom, 24).get('U05')).toEqual({ fte: 2, months: 24 })
    expect(csvCockpitOptions(addScenario(bankBoard(tom), { parameters: { tsaMonths: 18 } }, '2026-12-01')).tsa?.get('U06')).toEqual({
      fte: 2,
      months: 18,
    })
  })

  it('gibt Triage und Reifegrad weiter; im Ausschnitt erhält die Wurzel ihre geerbten Werte ausdrücklich', () => {
    const board = tagUnits(bankBoard(), ['U01'], { perimeter: 'carveout', stage: 2 })

    expect(csvCockpitOptions(board).unitTags).toBe(board.unitTags)
    // U02 erbt von U01, das im Ausschnitt „Zahlungen“ fehlt.
    expect(csvCockpitOptions(board, 'U02').unitTags).toEqual({
      U01: { perimeter: 'carveout', stage: 2 },
      U02: { perimeter: 'carveout', stage: 2 },
    })
    expect(board.unitTags).toEqual({ U01: { perimeter: 'carveout', stage: 2 } })
  })

  it('nennt das aktive Szenario und dessen Standard-Laufzeit für die TOM-Bilanz', () => {
    const board = addScenario(bankBoard(), { name: 'Variante Ost', parameters: { tsaMonths: 24 } }, '2026-12-01')

    expect(tomCsvOptions(board)).toEqual({ scenarioName: 'Variante Ost', defaultTsaMonths: 24 })
  })
})

describe('TSA-Standard, Szenario-Vergleich und Beschlussvorlage', () => {
  const TSA_TOM = [
    capability('CAP01', 'Zahlungen', ['U02', 'U03', 'U04'], 3, { sollKeepFte: 1, tsaFte: 2 }),
    capability('CAP02', 'Kredit', ['U05', 'U06', 'U07'], 3, { sollKeepFte: 0, sollTransferFte: 3 }),
  ]

  it('nennt als Standard-Laufzeit des TSA den Parameter des aktiven Szenarios, sonst 36 Monate', () => {
    const plain = bankBoard(TSA_TOM)
    const withScenario = addScenario(plain, { parameters: { tsaMonths: 18 } }, TODAY)

    expect(defaultTsaMonthsOf(plain)).toBe(36)
    expect(defaultTsaMonthsOf(withScenario)).toBe(18)
    expect(defaultTsaMonthsOf({ ...withScenario, activeScenarioId: 'gibt_es_nicht' })).toBe(36)
  })

  it('vergleicht zwei Szenarien der Bank SE mit den Köpfen des IST; fehlt eines, gibt es keinen Vergleich', () => {
    const board = addScenario(bankBoard(TSA_TOM), { parameters: { tsaMonths: 12 } }, TODAY)

    const comparison = compareScenariosOf(board, 'mgmt_proposal', 'br_alternative')!

    expect([comparison.a.name, comparison.b.name]).toEqual(['Management-Plan', 'BR-Gegenentwurf'])
    expect(comparison.parameters).toMatchObject({ changed: true, a: { tsaMonths: 36 }, b: { tsaMonths: 12 } })
    // 2,0 FTE TSA über 36 bzw. 12 Monate
    expect(comparison.kpis.tsaFteMonths).toEqual({ a: 72, b: 24, delta: -48 })
    expect(comparison.heads?.istHeads.a).toBe(6)
    expect(compareScenariosOf(board, 'mgmt_proposal', 'unbekannt')).toBeNull()
    expect(compareScenariosOf(bankBoard(TSA_TOM), 'mgmt_proposal', 'br_alternative')).toBeNull()
  })

  it('liefert für Beschlussvorlage 1 und 2 die Daten desselben Projekts: Bank SE mit Szenarien und Perimeter, Käufer mit Aufbau', () => {
    const bank = tagUnits(addScenario(bankBoard(TSA_TOM), { parameters: { tsaMonths: 24 } }, TODAY), ['U02'], {
      perimeter: 'hybrid',
      stage: 2,
    })
    const boards = { bank, buyer: createBoard([], IST, [], []) }
    const meta = { transferDate: '2027-01-08' }

    const forBank = cockpitDocumentData(boards, meta, 'bank', TODAY)!
    const forBuyer = cockpitDocumentData(boards, meta, 'buyer', TODAY)!

    expect([forBank.role, forBuyer.role]).toEqual(['bank', 'buyer'])
    expect([forBank.hasBuyer, forBuyer.hasBuyer]).toEqual([true, true])
    expect(forBank.mandate).toMatchObject({ transferDate: '2027-01-08', urgency: 'green' })
    expect(forBank.reconciliation.tsa).toMatchObject({ totalFte: 2, status: 'planned' })
    expect(forBank.reconciliation).toEqual(forBuyer.reconciliation)
    expect([forBank.scenarios?.a.id, forBank.scenarios?.b.id]).toEqual(['mgmt_proposal', 'br_alternative'])
    expect(forBank.perimeter).toBeDefined()
    expect(forBank).not.toHaveProperty('buildUp')
    expect(forBuyer.buildUp?.totalPositions).toBe(flattenTree(IST).length)
    expect(forBuyer.posting).toBeDefined()
    expect(forBuyer).not.toHaveProperty('scenarios')
    expect(forBuyer).not.toHaveProperty('perimeter')
  })

  it('lässt für die Käufer-Niederlassung ohne Board und für ein Projekt ohne Bank SE nichts zu; Szenarien und Perimeter sind optional', () => {
    const bank = bankBoard(TSA_TOM)

    expect(cockpitDocumentData({ bank, buyer: null }, {}, 'buyer', TODAY)).toBeUndefined()
    expect(cockpitDocumentData(NO_BOARDS, {}, 'bank', TODAY)).toBeUndefined()
    const plain = cockpitDocumentData({ bank, buyer: null }, {}, 'bank', TODAY)!
    expect(plain.hasBuyer).toBe(false)
    expect(plain.mandate).toBeUndefined()
    expect(plain).not.toHaveProperty('scenarios')
    expect(plain).not.toHaveProperty('perimeter')
  })
})
