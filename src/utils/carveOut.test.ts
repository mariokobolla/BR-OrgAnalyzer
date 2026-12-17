// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { EmployeeNode, MeetingMeta, OrgTree, PoolPerson } from '../types.ts'
import { SAMPLE_HYBRID_BANK, SAMPLE_PART_TIME_BANK } from '../sampleData.ts'
import { analyzeDiff, checkContinuedEmployment, countStaffReduction, isVacant } from './betrvg.ts'
import {
  CARVE_OUT_OCCUPANCY_MODES,
  DEFAULT_CARVE_OUT_OPTIONS,
  carveOutFileName,
  extractCarveOutState,
  extractCarveOutXml,
  type CarveOutOptions,
} from './carveOut.ts'
import { checkGovernance } from './governanceCheck.ts'
import { buildLargeOrg } from './largeOrg.ts'
import { exportToMeetingMarkdown, importFromMeetingMarkdown } from './markdownExport.ts'
import { buildMeetingDocument } from './meetingDocument.ts'
import { occupancyOf } from './occupancy.ts'
import { moveToTransferPool, objectToTransfer, releasePerson, type PlanState } from './pool.ts'
import { parseQuickInput } from './quickInput.ts'
import { applyTomToSoll, capabilityHeads, staleCapabilityIds, summarizeTom } from './tom.ts'
import { effectiveDepartments, flattenTree } from './tree.ts'
import { buildTree, toRecords } from './treeEdit.ts'
import { createWordBlob } from './wordExport.ts'
import { exportToXml, importFromXml, type XmlBoardState } from './xmlSerialization.ts'

const CREATED = '2026-12-06'
const node = (tree: OrgTree, id: string): EmployeeNode => flattenTree(tree).find((entry) => entry.id === id)!
const ids = (tree: OrgTree) => flattenTree(tree).map((entry) => entry.id)
const options = (patch: Partial<CarveOutOptions> = {}): CarveOutOptions => ({ ...DEFAULT_CARVE_OUT_OPTIONS, ...patch })

/**
 * Alt-Bank: Zahlungsverkehr mit TOM-Plan (Kredit & Darlehen: 2,0 FTE Übergang, 1,0 FTE Abbau). Nach „betroffene Blöcke
 * neutral in den Pool“ liegen alle sieben Personen der veränderten Blöcke in Pool 1; Petra (ZV06) und Lukas (ZV07) sind
 * dann in Pool 2 für den Übergang vorgesehen.
 */
function altBank(transferred: readonly string[] = ['Petra Richter', 'Lukas Wolf']): XmlBoardState {
  const { ist, tom, meta } = SAMPLE_HYBRID_BANK
  const applied = applyTomToSoll(ist, tom, { mode: 'affectedToPool' })
  let plan: PlanState = { soll: applied.soll, sollPool: applied.sollPool }
  for (const name of transferred) {
    plan = moveToTransferPool(plan, plan.sollPool.findIndex((person) => person.name === name))
  }
  return { meta, ist, soll: plan.soll, sollPool: plan.sollPool, tom }
}

const poolIndex = (state: XmlBoardState, name: string) => state.sollPool.findIndex((person) => person.name === name)

describe('extractCarveOutState: Standard (vakant mit Besetzungsvorschlag)', () => {
  const alt = altBank()
  const before = structuredClone(alt)
  const { state, summary, notes } = extractCarveOutState(alt, DEFAULT_CARVE_OUT_OPTIONS)

  it('überträgt die im SOLL entfallenen, übergehenden Stellen in ein Board ohne IST', () => {
    // Im SOLL entfallen ZV05 (Abbau), ZV06, ZV07 (Übergang) und ZV08 (Abbau); übergehen nur ZV06 und ZV07.
    expect(state.ist).toEqual([])
    expect(ids(state.soll)).toEqual(['ZV06', 'ZV07'])
    expect(node(state.soll, 'ZV06')).toMatchObject({ title: 'Spezialistin Kredit- & Darlehensabwicklung ZV', grade: 10, location: 'FRA' })
    expect(alt).toEqual(before)
  })

  it('exportiert die Stellen als formale Vakanzen und hinterlegt Pool-2-Personen als Besetzungsvorschlag', () => {
    expect(flattenTree(state.soll).every(isVacant)).toBe(true)
    expect(node(state.soll, 'ZV06').suggestedOccupants).toEqual([
      { name: 'Petra Richter', personnelNumber: 'b20006', fte: 1, isInternal: true },
    ])
    expect(node(state.soll, 'ZV07').suggestedOccupants).toEqual([
      { name: 'Lukas Wolf', personnelNumber: 'b20007', fte: 1, isInternal: true },
    ])
    // Wer einen Vorschlag hat, liegt nicht zusätzlich im Pool.
    expect(state.sollPool).toEqual([])
  })

  it('kennzeichnet den Umfang (carveout), das Übergangsmandat und erzeugt das Ziel-TOM aus dem Übergangsvolumen', () => {
    expect(state.scope).toEqual({ type: 'carveout', occupancyMode: 'vacantWithSuggestion', poolScope: 'transferPool' })
    expect(state.meta).toMatchObject({ title: SAMPLE_HYBRID_BANK.meta.title, transitionMandate: true })
    expect(state.tom).toHaveLength(1)
    expect(state.tom[0]).toMatchObject({
      id: 'CAP01',
      name: 'Kredit- & Darlehensabwicklung ZV',
      istFte: 0,
      sollKeepFte: 0,
      sollTransferFte: 0,
      sollCutFte: 0,
      sollNewFte: 2,
      sourceNodeIds: [],
    })
    expect(state.tom[0].rationale).toContain('2,0 FTE Übergang (§ 613a BGB)')
    expect(summary).toEqual({
      positions: 2,
      positionFte: 2,
      occupiedPositions: 2,
      placedPersons: 2,
      poolPersons: 0,
      objectors: 0,
      capabilities: 1,
    })
    expect(notes).toEqual([])
  })

  it('lässt das TOM auf Wunsch weg', () => {
    expect(extractCarveOutState(alt, options({ includeTom: false })).state.tom).toEqual([])
  })

  it('lässt das Übergangsmandat auf Wunsch weg und übernimmt es sonst nicht aus dem Alt-Stand', () => {
    const withMandate: XmlBoardState = { ...alt, meta: { ...alt.meta, transitionMandate: true } }
    expect(extractCarveOutState(withMandate, options({ transitionMandate: false })).state.meta).not.toHaveProperty('transitionMandate')
  })

  it('übernimmt die Frist nach § 99 Abs. 3 BetrVG des Alt-Arbeitgebers nicht', () => {
    const withHearing: XmlBoardState = {
      ...alt,
      meta: { ...alt.meta, hearingReceivedDate: '2026-12-07', hearingComplete: false },
    }
    const { meta } = extractCarveOutState(withHearing, options()).state
    expect(meta).not.toHaveProperty('hearingReceivedDate')
    expect(meta).not.toHaveProperty('hearingComplete')
    expect(meta).toMatchObject({ title: alt.meta.title })
  })
})

describe('extractCarveOutState: Besetzungsvarianten', () => {
  const alt = altBank()

  it('assigned: Die Stellen gehen mit den Personen über, samt Personalnummer', () => {
    const { state } = extractCarveOutState(alt, options({ occupancyMode: 'assigned' }))

    expect(node(state.soll, 'ZV06')).toMatchObject({ name: 'Petra Richter', personnelNumber: 'b20006' })
    expect(node(state.soll, 'ZV07')).toMatchObject({ name: 'Lukas Wolf', personnelNumber: 'b20007' })
    expect(flattenTree(state.soll).some((entry) => entry.suggestedOccupants)).toBe(false)
    expect(state.sollPool).toEqual([])
    expect(state.scope).toMatchObject({ occupancyMode: 'assigned' })
  })

  it('vacantClean: reine Planstellen ohne Namen, ohne Vorschlag und ohne Pool', () => {
    const { state, notes } = extractCarveOutState(alt, options({ occupancyMode: 'vacantClean' }))

    expect(ids(state.soll)).toEqual(['ZV06', 'ZV07'])
    for (const position of flattenTree(state.soll)) {
      expect(isVacant(position)).toBe(true)
      expect(position).not.toHaveProperty('suggestedOccupants')
      expect(position).not.toHaveProperty('personnelNumber')
    }
    expect(state.sollPool).toEqual([])
    expect(JSON.stringify(state)).not.toMatch(/Petra|Lukas|b20006|b20007/)
    expect(notes).toEqual(['Ohne Namen exportiert: 2 Personen aus der Alt-Organisation bleiben unberücksichtigt.'])
    expect(CARVE_OUT_OCCUPANCY_MODES.map((mode) => mode.value)).toEqual(['vacantWithSuggestion', 'assigned', 'vacantClean'])
  })
})

describe('extractCarveOutState: Auswahl der Stellen und Personen', () => {
  it('übernimmt mit includeCutPositions auch den Netto-Abbau (ZV05, ZV08)', () => {
    const { state, summary } = extractCarveOutState(altBank(), options({ includeCutPositions: true }))

    expect(ids(state.soll)).toEqual(['ZV05', 'ZV06', 'ZV07', 'ZV08'])
    expect(state.scope).toMatchObject({ includeCutPositions: true })
    expect(summary.positions).toBe(4)
    // Der Netto-Abbau steht im Ziel-TOM als zusätzliches Volumen (2,0 FTE Übergang + 1,0 FTE Abbau).
    expect(state.tom.map((capability) => [capability.name, capability.sollNewFte])).toEqual([
      ['Inlands- & SEPA-Zahlungsverkehr', 1],
      ['Kredit- & Darlehensabwicklung ZV', 3],
    ])
    // Die Personen des Netto-Abbaus liegen in Pool 1 und kommen nur mit „Pool 1 und Pool 2“ in Frage.
    expect(flattenTree(state.soll).filter((entry) => entry.suggestedOccupants).map((entry) => entry.id)).toEqual(['ZV06', 'ZV07'])
  })

  it('allPools: Auch Personen aus Pool 1 stehen zur Auswahl; Personen ohne Stelle liegen im Pool 2 des neuen Arbeitgebers', () => {
    const { state, summary } = extractCarveOutState(altBank(), options({ includeCutPositions: true, poolScope: 'allPools' }))

    expect(node(state.soll, 'ZV05').suggestedOccupants?.map((person) => person.name)).toEqual(['Jan Klein'])
    expect(node(state.soll, 'ZV08').suggestedOccupants?.map((person) => person.name)).toEqual(['Nina Neumann'])
    // Sabine, Thomas und Laura sitzen im Alt-Stand auf Stellen, die dort bestehen bleiben (Vakanzen): keine Zuordnung.
    expect(state.sollPool.map((person) => person.name)).toEqual(['Sabine Schulz', 'Thomas Becker', 'Laura Hoffmann'])
    expect(state.sollPool.every((person) => person.transfer === true)).toBe(true)
    expect(summary).toMatchObject({ positions: 4, placedPersons: 4, poolPersons: 3 })
    expect(state.scope).toMatchObject({ poolScope: 'allPools' })
  })

  it('none: Statt der Pools gelten die bisherigen Inhaber der übertragenen Stellen', () => {
    const { state } = extractCarveOutState(altBank(), options({ poolScope: 'none', occupancyMode: 'assigned' }))

    expect(node(state.soll, 'ZV06')).toMatchObject({ name: 'Petra Richter' })
    expect(node(state.soll, 'ZV07')).toMatchObject({ name: 'Lukas Wolf' })
    expect(state.sollPool).toEqual([])
  })

  it('lässt Personen mit Widerspruch (§ 613a Abs. 6 BGB) beim Alt-Arbeitgeber: auch mit allen Pools', () => {
    const alt = altBank()
    const objected = objectToTransfer({ soll: alt.soll, sollPool: alt.sollPool }, poolIndex(alt, 'Lukas Wolf'))
    const state: XmlBoardState = { ...alt, soll: objected.soll, sollPool: objected.sollPool }

    for (const poolScope of ['transferPool', 'allPools'] as const) {
      const result = extractCarveOutState(state, options({ poolScope }))
      // ZV07 geht als Stelle über (Übergangsvolumen im TOM), aber ohne Lukas.
      expect(ids(result.state.soll)).toEqual(['ZV06', 'ZV07'])
      expect(node(result.state.soll, 'ZV07').suggestedOccupants).toBeUndefined()
      expect(JSON.stringify(result.state)).not.toContain('Lukas')
      expect(result.summary.objectors).toBe(1)
      expect(result.notes).toContain(
        '1 Person mit Widerspruch (§ 613a Abs. 6 BGB) wird nicht übernommen: Die Person bleibt beim Alt-Arbeitgeber (Pool 1).',
      )
    }
  })

  it('ordnet eine gewählte Zielstelle vor der bisherigen Stelle zu; wer keinen Platz mehr findet, liegt im Pool 2', () => {
    const alt = altBank()
    const sabine = poolIndex(alt, 'Sabine Schulz')
    const moved = moveToTransferPool({ soll: alt.soll, sollPool: alt.sollPool }, sabine)
    // Sabine (bisher ZV02, im Alt-Stand Vakanz) ist für ZV07 vorgesehen – dort sitzt sonst Lukas.
    const sollPool = moved.sollPool.map((person) =>
      person.name === 'Sabine Schulz' ? { ...person, suggestedTargetId: 'ZV07' } : person,
    )
    const { state, notes } = extractCarveOutState({ ...alt, soll: moved.soll, sollPool }, options({ occupancyMode: 'assigned' }))

    expect(node(state.soll, 'ZV07')).toMatchObject({ name: 'Sabine Schulz' })
    expect(node(state.soll, 'ZV06')).toMatchObject({ name: 'Petra Richter' })
    expect(state.sollPool.map((person) => person.name)).toEqual(['Lukas Wolf'])
    expect(state.sollPool[0]).toMatchObject({ transfer: true, oldNodeId: 'ZV07' })
    expect(notes.some((note) => note.includes('1 Person konnte keiner Stelle eindeutig zugeordnet werden'))).toBe(true)
  })

  it('ordnet über die Abteilung nur eindeutig zu: genau eine Person und genau eine freie Stelle', () => {
    const alt = altBank(['Petra Richter'])
    const hanna: PoolPerson = {
      oldNodeId: 'X99',
      name: 'Hanna Neu',
      oldTitle: 'Sachbearbeiterin',
      oldGrade: 9,
      oldLocation: 'FRA',
      oldDepartment: 'Zahlungsverkehr',
      isInternal: true,
      transfer: true,
    }
    const state: XmlBoardState = { ...alt, sollPool: [...alt.sollPool, hanna] }

    // Übergehende Stellen: ZV06 (Petra) und ZV07 (Übergangsvolumen im TOM, noch ohne Person) → Hanna passt eindeutig auf ZV07.
    const unique = extractCarveOutState(state, options())
    expect(node(unique.state.soll, 'ZV07').suggestedOccupants?.map((person) => person.name)).toEqual(['Hanna Neu'])
    expect(unique.state.sollPool).toEqual([])

    // Mit den gestrichenen Stellen gibt es mehrere freie Stellen derselben Abteilung: keine Willkür, Hanna bleibt im Pool.
    const ambiguous = extractCarveOutState(state, options({ includeCutPositions: true }))
    expect(flattenTree(ambiguous.state.soll).flatMap((entry) => entry.suggestedOccupants ?? []).map((person) => person.name)).toEqual([
      'Petra Richter',
    ])
    expect(ambiguous.state.sollPool.map((person) => person.name)).toEqual(['Hanna Neu'])
  })

  it('führt Zielstelle, Stand des Übergangs und Zugang der Unterrichtung im Pool 2 des neuen Arbeitgebers fort', () => {
    const alt = altBank(['Petra Richter'])
    const hanna: PoolPerson = {
      oldNodeId: 'X99',
      name: 'Hanna Neu',
      oldTitle: 'Sachbearbeiterin',
      oldGrade: 9,
      oldLocation: 'FRA',
      oldDepartment: 'Marketing',
      isInternal: true,
      transfer: true,
      transferConsent: 'no_objection',
      transferNoticeDate: '2026-12-17',
      suggestedTargetId: 'ZV99',
      note: 'Hinweis der Alt-Organisation',
    }
    const { state, notes } = extractCarveOutState({ ...alt, sollPool: [...alt.sollPool, hanna] }, options())

    expect(state.sollPool).toEqual([
      {
        oldNodeId: 'X99',
        name: 'Hanna Neu',
        oldTitle: 'Sachbearbeiterin',
        oldGrade: 9,
        oldLocation: 'FRA',
        oldDepartment: 'Marketing',
        isInternal: true,
        transfer: true,
        transferConsent: 'no_objection',
        transferNoticeDate: '2026-12-17',
      },
    ])
    expect(notes.some((note) => note.includes('Zielstelle von 1 Person in Pool 2 ist keine übertragene Stelle'))).toBe(true)
  })

  it('weist darauf hin, wenn nichts zu übertragen ist', () => {
    const { ist, tom, meta } = SAMPLE_HYBRID_BANK
    const unchanged = extractCarveOutState({ meta, ist, soll: ist, sollPool: [], tom }, options())
    expect(unchanged.state.soll).toEqual([])
    expect(unchanged.notes[0]).toContain('Im SOLL ist keine Stelle des IST entfallen')

    const alt = altBank([])
    const none = extractCarveOutState({ ...alt, tom: [] }, options())
    expect(none.summary.positions).toBe(0)
    expect(none.notes[0]).toContain('Keine der 4 Stellen, die im SOLL entfallen, ist dem Übergang zugeordnet')
  })
})

describe('extractCarveOutState: Hierarchie und Teilzeit', () => {
  const ORG = parseQuickInput(`ID;Name;Personalnummer;Titel;Standort;Grade;Abteilung;Manager-ID
A1;Chef Alt;a1;Bereichsleitung Operations;FRA;14;Operations;
A2;Lena Lead;a2;Abteilungsleitung Kredit;FRA;12;Kredit;A1
A3;Max Mitte;a3;Gruppenleitung Kredit;FRA;11;;A2
A4;Sara Staff;a4;Sachbearbeiter Kredit;FRA;9;;A3
A5;Sven Staff;a5;Sachbearbeiter Kredit;FRA;9;;A3
A6;Olli Other;a6;Sachbearbeiter Zahlung;FRA;9;;A1
`).tree
  const META: MeetingMeta = { title: 'Kredit / Übergang', division: '', meetingDate: '', agendaItem: '' }

  /** Das Team unter A3 geht über: Zuerst die Mitarbeitenden, dann die Gruppenleitung. */
  function teamTransfer(only: readonly string[]): XmlBoardState {
    let plan: PlanState = { soll: ORG, sollPool: [] }
    for (const id of only) plan = releasePerson(plan, id, 'DISSOLVE', ORG, undefined, true)
    return { meta: META, ist: ORG, soll: plan.soll, sollPool: plan.sollPool, tom: [] }
  }

  it('stellt die Unterstellung zwischen den übertragenen Stellen wieder her und behält die Abteilung', () => {
    const { state } = extractCarveOutState(teamTransfer(['A4', 'A5', 'A3']), options({ occupancyMode: 'assigned' }))

    expect(ids(state.soll)).toEqual(['A3', 'A4', 'A5'])
    // A3 ist die oberste übertragene Stelle (ihre Führungskraft A2 bleibt in der Alt-Organisation).
    expect(node(state.soll, 'A3').managerId).toBeNull()
    expect(state.soll).toHaveLength(1)
    expect(node(state.soll, 'A4').managerId).toBe('A3')
    expect(node(state.soll, 'A5').managerId).toBe('A3')
    const departments = effectiveDepartments(state.soll)
    expect([...departments.values()]).toEqual(['Kredit', 'Kredit', 'Kredit'])
    expect(node(state.soll, 'A4')).toMatchObject({ name: 'Sara Staff', personnelNumber: 'a4' })
    // Ohne TOM im Alt-Stand entsteht das Ziel-TOM aus den übertragenen Stellen: IST 0, Aufbau 3,0 FTE.
    expect(state.tom.map((capability) => [capability.istFte, capability.sollNewFte])).toEqual([
      [0, 1],
      [0, 2],
    ])
  })

  it('hängt Stellen ohne übertragene Führungskraft auf die oberste Ebene', () => {
    const { state } = extractCarveOutState(teamTransfer(['A4', 'A5']), options({ occupancyMode: 'assigned' }))

    expect(state.soll.map((root) => root.id)).toEqual(['A4', 'A5'])
    expect(state.soll.every((root) => root.managerId === null)).toBe(true)
    expect(node(state.soll, 'A4').department).toBe('Kredit')
  })

  it('überträgt Teilzeit (n:1) als Besetzung mit Anteilen; Teilvakanz bleibt erhalten', () => {
    const { ist, tom, meta } = SAMPLE_PART_TIME_BANK
    const applied = applyTomToSoll(ist, tom, { mode: 'affectedToPool' })
    let plan: PlanState = { soll: applied.soll, sollPool: applied.sollPool }
    // ZV08 (80 % + 20 %) entfällt im SOLL; beide Personen sind für den Übergang vorgesehen.
    for (const name of ['Nina Neumann', 'Mia Weber']) {
      plan = moveToTransferPool(plan, plan.sollPool.findIndex((person) => person.name === name))
    }
    const alt: XmlBoardState = { meta, ist, soll: plan.soll, sollPool: plan.sollPool, tom }

    const { state } = extractCarveOutState(alt, options({ occupancyMode: 'assigned' }))
    const shared = node(state.soll, 'ZV08')
    expect(shared.occupants).toEqual([
      { name: 'Nina Neumann', personnelNumber: 'b20008', fte: 0.8, isInternal: true },
      { name: 'Mia Weber', personnelNumber: 'b20012', fte: 0.2, isInternal: true },
    ])
    expect(occupancyOf(shared)).toMatchObject({ capacity: 1, occupiedFte: 1, remainingFte: 0, headcount: 2 })

    const suggested = extractCarveOutState(alt, options())
    expect(node(suggested.state.soll, 'ZV08').suggestedOccupants?.map((person) => [person.name, person.fte])).toEqual([
      ['Nina Neumann', 0.8],
      ['Mia Weber', 0.2],
    ])
    expect(isVacant(node(suggested.state.soll, 'ZV08'))).toBe(true)
  })

  it('begrenzt den Anteil auf die Kapazität der Stelle und nennt es', () => {
    const half = parseQuickInput(`ID;Name;Personalnummer;Titel;Standort;Grade;Manager-ID;Teilzeitquote
B1;Bea Boss;b1;Abteilungsleitung;FRA;12;;
B2;Paul Part;b2;Sachbearbeiter;FRA;9;B1;50%
`).tree
    const person: PoolPerson = {
      oldNodeId: 'B2',
      name: 'Vera Voll',
      oldTitle: 'Sachbearbeiter',
      oldGrade: 9,
      oldLocation: 'FRA',
      oldDepartment: '',
      isInternal: true,
      transfer: true,
    }
    const soll = buildTree(toRecords(half).filter((record) => record.id !== 'B2')).tree
    const { state, notes } = extractCarveOutState(
      { meta: META, ist: half, soll, sollPool: [person], tom: [] },
      options({ occupancyMode: 'assigned' }),
    )

    expect(occupancyOf(node(state.soll, 'B2'))).toMatchObject({ capacity: 0.5, occupiedFte: 0.5 })
    expect(notes).toContain('Der Anteil von Vera Voll ist auf die Kapazität der Stelle begrenzt.')
  })
})

describe('Beim neuen Arbeitgeber: leeres IST', () => {
  const { state } = extractCarveOutState(altBank(), DEFAULT_CARVE_OUT_OPTIONS)
  const assigned = extractCarveOutState(altBank(), options({ occupancyMode: 'assigned' })).state

  it('analyzeDiff: besetzte Stellen sind Zugänge (§ 99), vakante neue Stellen (§ 93); nichts entfällt', () => {
    const vacant = analyzeDiff([], state.soll, state.sollPool)
    expect(vacant.findings.map((finding) => [finding.nodeId, finding.kind, finding.brRelevant])).toEqual([
      ['ZV06', 'NEUE_STELLE_93', true],
      ['ZV07', 'NEUE_STELLE_93', true],
    ])
    expect(vacant.summary).toMatchObject({ positionsOld: 0, positionsNew: 2 })

    const occupied = analyzeDiff([], assigned.soll, assigned.sollPool)
    expect(occupied.findings.map((finding) => [finding.nodeId, finding.kind])).toEqual([
      ['ZV06', 'ZUGANG_99'],
      ['ZV07', 'ZUGANG_99'],
    ])
  })

  it('zählt Personen in Pool 2 beim neuen Arbeitgeber nicht als Personalabbau', () => {
    const { state: withPool } = extractCarveOutState(altBank(), options({ includeCutPositions: true, poolScope: 'allPools' }))
    const diff = analyzeDiff([], withPool.soll, withPool.sollPool)

    expect(withPool.sollPool.length).toBeGreaterThan(0)
    expect(countStaffReduction(diff.findings, [])).toBe(0)
    expect(checkContinuedEmployment(diff.findings, withPool.soll)).toBeNull()
  })

  it('läuft in Governance-Prüfung, TOM-Bilanz und Beschlussvorlage ohne Fehler', () => {
    expect(() => checkGovernance([], state.soll)).not.toThrow()
    const heads = capabilityHeads([], state.tom)
    expect(staleCapabilityIds([], state.tom)).toEqual([])
    expect(summarizeTom(state.tom, heads)).toMatchObject({ istFte: 0, newFte: 2, sollFte: 2, differenceFte: 0, socialPlanAlert: false })

    const diff = analyzeDiff([], state.soll, state.sollPool)
    const document = buildMeetingDocument([], state.soll, diff, { meta: state.meta, createdAt: CREATED, tom: state.tom })
    expect(document.vacancies).toHaveLength(2)
    expect(document.header.find((row) => row.label.startsWith('Übergangsmandat'))).toEqual({
      label: 'Übergangsmandat (§ 21a BetrVG, bis 6 Monate)',
      value: 'Ja',
    })
    expect(document.removed).toEqual([])
  })

  it('läuft in Markdown- und Word-Export; die Markdown-Datei öffnet sich wieder mit leerem IST', async () => {
    const diff = analyzeDiff([], state.soll, state.sollPool)
    const markdown = exportToMeetingMarkdown([], state.soll, diff, { meta: state.meta, createdAt: CREATED, tom: state.tom })

    expect(markdown).toContain('uebergangsmandat: true')
    expect(markdown).toContain('- **Übergangsmandat (§ 21a BetrVG, bis 6 Monate):** Ja')
    expect(markdown).toContain('vorschlag:')
    const imported = importFromMeetingMarkdown(markdown)
    expect(imported.ist).toEqual([])
    expect(imported.soll).toEqual(state.soll)
    expect(imported.tom).toEqual(state.tom)
    expect(imported.meta).toEqual(state.meta)

    const blob = await createWordBlob([], state.soll, diff, state.meta, CREATED, state.tom)
    expect(blob.size).toBeGreaterThan(0)
  })

  it('XML-Roundtrip: scope carveout, Besetzungsvorschläge, Übergangsmandat und Ziel-TOM bleiben erhalten', () => {
    const xml = exportToXml(state, { createdAt: CREATED })

    expect(xml).toContain('<scope type="carveout" occupancyMode="vacantWithSuggestion" poolScope="transferPool"/>')
    expect(xml).toContain('<uebergangsmandat>true</uebergangsmandat>')
    expect(xml).toContain('<suggestedOccupant personnelNumber="b20006" name="Petra Richter" fte="1" isInternal="true"/>')
    expect(importFromXml(xml)).toEqual(state)

    const full = extractCarveOutState(altBank(), options({ includeCutPositions: true, poolScope: 'allPools' })).state
    expect(importFromXml(exportToXml(full))).toEqual(full)
  })
})

describe('extractCarveOutXml', () => {
  it('erzeugt Datei und Dateinamen BR-OrgBoard_Uebergang_<Titel>_<Datum>.xml', () => {
    const result = extractCarveOutXml(altBank(), DEFAULT_CARVE_OUT_OPTIONS, { createdAt: CREATED })

    expect(result.fileName).toBe('BR-OrgBoard_Uebergang_Musterfall-Teilbetriebsuebergang-613a-Zahlungsverkehr-10-FTE_2026-12-06.xml')
    expect(importFromXml(result.xml)).toEqual(result.state)
    expect(result.xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true)
  })

  it('nimmt das Sitzungsdatum, sonst das Erstellungsdatum, und ersatzweise „Reorganisation“', () => {
    const meta = (patch: Partial<MeetingMeta>): MeetingMeta => ({ title: 'Bank/SE: Test', division: '', meetingDate: '', agendaItem: '', ...patch })
    expect(carveOutFileName(meta({ meetingDate: '2026-12-09' }), CREATED)).toBe('BR-OrgBoard_Uebergang_Bank-SE-Test_2026-12-09.xml')
    expect(carveOutFileName(meta({ title: '  ' }), CREATED)).toBe('BR-OrgBoard_Uebergang_Reorganisation_2026-12-06.xml')
  })
})

describe('Großorganisation (1.000+ Stellen)', () => {
  it('schneidet eine Abteilung samt Hierarchie in kurzer Zeit heraus', () => {
    const ist = buildLargeOrg()
    const unit = flattenTree(ist).find((entry) => entry.title === 'Abteilungsleitung' && entry.department === 'Abteilung 03-05')!
    const gone = new Set(flattenTree([unit]).map((entry) => entry.id))
    const soll = buildTree(toRecords(ist).filter((record) => !gone.has(record.id))).tree
    const departments = effectiveDepartments(ist)
    const sollPool: PoolPerson[] = flattenTree([unit]).map((entry) => ({
      oldNodeId: entry.id,
      name: entry.name,
      personnelNumber: entry.personnelNumber,
      oldTitle: entry.title,
      oldGrade: entry.grade,
      oldLocation: entry.location,
      oldDepartment: departments.get(entry.id) ?? '',
      isInternal: true,
      transfer: true,
    }))
    const alt: XmlBoardState = { meta: { title: 'Groß', division: '', meetingDate: '', agendaItem: '' }, ist, soll, sollPool, tom: [] }

    const started = performance.now()
    const { state, summary } = extractCarveOutState(alt, options({ occupancyMode: 'assigned' }))
    const elapsed = performance.now() - started

    expect(flattenTree(ist).length).toBeGreaterThanOrEqual(1000)
    expect(ids(state.soll)).toEqual([...gone])
    expect(state.soll).toHaveLength(1)
    expect(state.soll[0].children).toHaveLength(9)
    expect(summary).toMatchObject({ positions: 10, occupiedPositions: 10, poolPersons: 0 })
    expect(elapsed).toBeLessThan(2000)
  })
})
