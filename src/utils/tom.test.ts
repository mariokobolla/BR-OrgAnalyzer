import { describe, expect, it } from 'vitest'
import type { OrgTree, TomCapability } from '../types.ts'
import { SAMPLE_HYBRID_BANK, SAMPLE_PART_TIME_BANK } from '../sampleData.ts'
import { analyzeDiff, checkContinuedEmployment, countStaffReduction } from './betrvg.ts'
import { describeFinding } from './findingText.ts'
import { fteOf, sumFte } from './fte.ts'
import { checkGovernance } from './governanceCheck.ts'
import { getNodeOccupants, positionCapacityOf } from './occupancy.ts'
import { parseQuickInput } from './quickInput.ts'
import { flattenTree, indexTree } from './tree.ts'
import {
  DEFAULT_TOM_APPLY_MODE,
  TOM_APPLY_MODE_LABELS,
  TOM_PRESERVE_WARNING,
  applyTomToSoll,
  capabilityBalance,
  capabilityDifference,
  capabilityHeads,
  capabilityPositionSets,
  functionCore,
  isCapabilityChanged,
  isLeadPosition,
  newCapability,
  nextCapabilityId,
  reverseEngineerTom,
  staleCapabilityIds,
  summarizeTom,
  tomAlertText,
  updateCapability,
  type TomApplyMode,
  type TomCapabilityEdit,
} from './tom.ts'
import { buildTree, toRecords, updateNode } from './treeEdit.ts'

const IST = SAMPLE_HYBRID_BANK.ist
const SAMPLE_TOM = SAMPLE_HYBRID_BANK.tom

const ids = (tree: OrgTree) => flattenTree(tree).map((node) => node.id)
const tree = (text: string): OrgTree => {
  const result = parseQuickInput(text)
  expect(result.issues).toEqual([])
  return result.tree
}
const fteSum = (nodes: OrgTree) => sumFte(flattenTree(nodes).map(fteOf))

describe('functionCore', () => {
  it('ignoriert Geschlechtsformen, Funktionsbezeichnung und Stufenwörter', () => {
    const titles = [
      'Sachbearbeiterin SEPA / Inland',
      'Sachbearbeiter SEPA / Inland',
      'Sachbearbeiter/in SEPA / Inland',
      'Sachbearbeiter/-in SEPA / Inland',
      'Sachbearbeiter*in SEPA / Inland',
      'Sachbearbeiter (m/w/d) SEPA / Inland',
      'Spezialist(in) SEPA / Inland',
      'Senior Referentin SEPA / Inland',
    ]
    for (const title of titles) {
      expect(functionCore(title), title).toEqual({ key: 'sepa inland', name: 'SEPA / Inland' })
    }
  })

  it('lässt Satzzeichen im Fachbezug stehen und trennt verschiedene Funktionen', () => {
    expect(functionCore('Sachbearbeiter SEPA/Inland').name).toBe('SEPA/Inland')
    expect(functionCore('Spezialistin Auslands-ZV & SWIFT')).toEqual({ key: 'auslands zv swift', name: 'Auslands-ZV & SWIFT' })
    expect(functionCore('Kredit').key).not.toBe(functionCore('Kredit-Raten').key)
  })

  it('fällt ohne Fachbezug auf die Funktionsbezeichnung zurück', () => {
    expect(functionCore('Sachbearbeiterin')).toEqual({ key: 'sachbearbeiter', name: 'Sachbearbeiter' })
    expect(functionCore('Senior Analyst')).toEqual({ key: 'analyst', name: 'Analyst' })
    expect(functionCore('')).toEqual({ key: 'ohne bezeichnung', name: 'Ohne Bezeichnung' })
    expect(functionCore('Head of Ordering').name).toBe('Head of Ordering')
  })
})

describe('reverseEngineerTom', () => {
  it('verdichtet den Musterfall Zahlungsverkehr zu vier Funktionsblöcken mit 10,0 FTE', () => {
    const capabilities = reverseEngineerTom(IST)

    expect(
      capabilities.map(({ id, name, department, location, targetGrade, istFte, sourceNodeIds }) => ({
        id,
        name,
        department,
        location,
        targetGrade,
        istFte,
        sourceNodeIds,
      })),
    ).toEqual([
      {
        id: 'CAP01',
        name: 'Steuerung & Führung Zahlungsverkehr',
        department: 'Zahlungsverkehr',
        location: 'FRA',
        targetGrade: 12,
        istFte: 1,
        sourceNodeIds: ['ZV01'],
      },
      {
        id: 'CAP02',
        name: 'Inlands- & SEPA-Zahlungsverkehr',
        department: 'Zahlungsverkehr',
        location: 'FRA',
        targetGrade: 9,
        istFte: 4,
        sourceNodeIds: ['ZV02', 'ZV03', 'ZV04', 'ZV05'],
      },
      {
        id: 'CAP03',
        name: 'Kredit- & Darlehensabwicklung ZV',
        department: 'Zahlungsverkehr',
        location: 'FRA',
        targetGrade: 10,
        istFte: 3,
        sourceNodeIds: ['ZV06', 'ZV07', 'ZV08'],
      },
      {
        id: 'CAP04',
        name: 'Auslands-ZV & SWIFT',
        department: 'Zahlungsverkehr',
        location: 'FRA',
        targetGrade: 11,
        istFte: 2,
        sourceNodeIds: ['ZV09', 'ZV10'],
      },
    ])
    expect(summarizeTom(capabilities).istFte).toBe(10)
  })

  it('beginnt mit „alles bleibt“ und ohne Begründung', () => {
    for (const capability of reverseEngineerTom(IST)) {
      expect(capability).toMatchObject({
        sollKeepFte: capability.istFte,
        sollTransferFte: 0,
        sollCutFte: 0,
        sollNewFte: 0,
        rationale: '',
      })
    }
    expect(tomAlertText(summarizeTom(reverseEngineerTom(IST)))).toBeNull()
  })

  it('stimmt mit dem vorbereiteten SOLL-TOM des Musterfalls bis auf die Planung überein', () => {
    const derived = reverseEngineerTom(IST)
    expect(SAMPLE_TOM.map((capability) => ({ ...capability, sollKeepFte: 0, sollTransferFte: 0, sollCutFte: 0, rationale: '' }))).toEqual(
      derived.map((capability) => ({ ...capability, sollKeepFte: 0, sollTransferFte: 0, sollCutFte: 0, rationale: '' })),
    )
    expect(SAMPLE_TOM.map((c) => [c.istFte, c.sollKeepFte, c.sollTransferFte, c.sollCutFte])).toEqual([
      [1, 1, 0, 0],
      [4, 3, 0, 1],
      [3, 0, 2, 1],
      [2, 2, 0, 0],
    ])
  })

  it('summiert Stellenanteile exakt, auch bei vielen Teilzeitstellen', () => {
    const text = [
      'ID;Name;Titel;Standort;Abteilung;FTE',
      'L1;Leiter;Gruppenleitung;FRA;Ordering;',
      ...Array.from({ length: 10 }, (_, index) => `A${index};Person ${index};Sachbearbeiter Kredit;FRA;;0,1`),
      ...Array.from({ length: 3 }, (_, index) => `B${index};Person ${index + 10};Sachbearbeiterin Kredit;FRA;;0,7`),
    ].join('\n')
    const base = tree(text)

    const capabilities = reverseEngineerTom(base)
    const kredit = capabilities.find((capability) => capability.name === 'Kredit')!
    // 10 × 0,1 + 3 × 0,7 = 3,1: Gleitkomma ergäbe 3,0999999999999996.
    expect(kredit.istFte).toBe(3.1)
    expect(10 * 0.1 + 3 * 0.7).not.toBe(3.1)
    expect(kredit.sourceNodeIds).toHaveLength(13)
    expect(capabilities[0].name).toBe('Steuerung & Führung Ordering')
  })

  it('trennt Abteilungen und Standorte, zählt Vakanzen mit und lässt Externe aus', () => {
    const org = tree(`
ID;Name;Titel;Standort;Abteilung;INT/EXT;Manager-ID
V1;Vera;Abteilungsleitung;FRA;Kredit;INT;
S1;Sven;Sachbearbeiter Zinsen;FRA;;INT;V1
S2;vakant;Sachbearbeiterin Zinsen;FRA;;INT;V1
S3;Sara;Sachbearbeiter Zinsen;DUS;;INT;V1
S4;Karl Extern;Sachbearbeiter Zinsen;FRA;;EXT;V1
W1;Willi;Abteilungsleitung;FRA;Zahlungen;INT;
S5;Sven;Sachbearbeiter Zinsen;FRA;;INT;W1
`)
    const capabilities = reverseEngineerTom(org)
    expect(capabilities.map((c) => [c.name, c.department, c.location, c.istFte, c.sourceNodeIds.join(',')])).toEqual([
      ['Steuerung & Führung Kredit', 'Kredit', 'FRA', 1, 'V1'],
      ['Zinsen', 'Kredit', 'FRA', 2, 'S1,S2'],
      ['Zinsen', 'Kredit', 'DUS', 1, 'S3'],
      ['Steuerung & Führung Zahlungen', 'Zahlungen', 'FRA', 1, 'W1'],
      ['Zinsen', 'Zahlungen', 'FRA', 1, 'S5'],
    ])
  })

  it('erkennt Führungsstellen an der Rolle, sonst an den Unterstellten', () => {
    const org = tree(`
ID;Name;Titel;Standort;Manager-ID;Strukturrolle
A;Anna;Head of Ordering;FRA;;
B;Bernd;Referent Kredit;FRA;A;
C;Carla;Experte Kredit;FRA;A;Fachstruktur
D;Dora;Experte Recht;FRA;C;
E;Emil;Sachbearbeiter Zinsen;FRA;A;Teamleitung
F;Fiona;Teamleiterin Zinsen;FRA;;
`)
    const byId = indexTree(org)
    expect(['A', 'B', 'C', 'D', 'E', 'F'].map((id) => isLeadPosition(byId.get(id)!))).toEqual([true, false, false, false, true, true])
  })
})

describe('FTE-Bilanz', () => {
  it('weist den Musterfall aus: 10,0 IST = 6,0 Verbleib + 2,0 Übergang + 2,0 Abbau', () => {
    expect(summarizeTom(SAMPLE_TOM)).toEqual({
      istFte: 10,
      keepFte: 6,
      transferFte: 2,
      cutFte: 2,
      newFte: 0,
      sollFte: 6,
      differenceFte: 0,
      unbalancedIds: [],
      socialPlanAlert: true,
    })
    expect(tomAlertText(summarizeTom(SAMPLE_TOM))).toBe(
      'Betriebsänderung / Sozialplan prüfen (§§ 111, 112 BetrVG, § 95 Auswahlrichtlinien): Den 10,0 IST-FTE stehen nur ' +
        '6,0 Verbleib-FTE in Bank SE gegenüber (2,0 Abbau, 2,0 Übergang § 613a). Ein erzwungenes Bewerbungsverfahren ' +
        'ersetzt keine Sozialauswahl (§ 1 Abs. 3 KSchG).',
    )
  })

  it('schlägt Alarm bei Abbau, Übergang oder weniger Volumen als im IST, nicht aber bei Aufbau', () => {
    const base = reverseEngineerTom(IST)
    const alert = (change: Partial<TomCapability>) => summarizeTom([{ ...base[1], ...change }]).socialPlanAlert

    expect(alert({})).toBe(false)
    expect(alert({ sollKeepFte: 3, sollCutFte: 1 })).toBe(true)
    expect(alert({ sollKeepFte: 2, sollTransferFte: 2 })).toBe(true)
    expect(alert({ sollNewFte: 2 })).toBe(false)
    // Nicht zugeordnetes Volumen ist weniger Stellenvolumen in der Bank SE als im IST.
    expect(alert({ sollKeepFte: 3 })).toBe(true)
    expect(summarizeTom([])).toMatchObject({ istFte: 0, socialPlanAlert: false, unbalancedIds: [] })
  })

  it('erkennt unstimmige Summen je Funktionsblock und nennt sie im Hinweis', () => {
    const base = reverseEngineerTom(IST)
    const open = { ...base[1], sollKeepFte: 3 }
    const surplus = { ...base[2], sollKeepFte: 4 }
    expect(capabilityDifference(open)).toBe(1)
    expect(capabilityDifference(surplus)).toBe(-1)
    expect(capabilityDifference(base[0])).toBe(0)

    const summary = summarizeTom([base[0], open, surplus])
    expect(summary.unbalancedIds).toEqual(['CAP02', 'CAP03'])
    expect(summary.differenceFte).toBe(0)
    expect(tomAlertText(summarizeTom([open]))).toContain('Noch keinem Ziel zugeordnet: 1,0 FTE.')
    // Mit Abbau gilt der Alarm; die Überzuordnung (3,0 + 1,0 von 3,0 FTE) steht dahinter.
    const overAssigned = { ...base[2], sollKeepFte: 3, sollCutFte: 1 }
    expect(tomAlertText(summarizeTom([base[0], overAssigned]))).toContain('Mehr zugeordnet als im IST vorhanden: 1,0 FTE.')
    // Ohne Abbau, Übergang und Minderung des Volumens gibt es keinen Anlass.
    expect(tomAlertText(summarizeTom([base[0], surplus]))).toBeNull()
  })

  it('beschreibt den Stand eines Funktionsblocks für die Anzeige', () => {
    const [lead, inland, kredit] = SAMPLE_TOM
    expect(capabilityBalance(lead)).toEqual({ status: 'balanced', label: '✓ Ausgeglichen' })
    expect(capabilityBalance(inland)).toEqual({ status: 'cut', label: '⚠ −1,0 FTE Abbau' })
    expect(capabilityBalance({ ...kredit, sollCutFte: 0, sollKeepFte: 1 })).toEqual({
      status: 'transfer',
      label: '⇄ 2,0 FTE Übergang § 613a',
    })
    expect(capabilityBalance({ ...lead, sollNewFte: 0.5 }).label).toBe('✓ Ausgeglichen · +0,5 FTE Aufbau')
    expect(capabilityBalance({ ...inland, sollCutFte: 0 })).toEqual({
      status: 'mismatch',
      label: '⚡ Unstimmige Summe (1,0 FTE offen)',
    })
    expect(capabilityBalance({ ...inland, sollCutFte: 2 }).label).toBe('⚡ Unstimmige Summe (1,0 FTE zu viel)')
  })

  it('vergibt Kennungen und legt neue Funktionsblöcke ohne IST-Stellen an', () => {
    expect(nextCapabilityId([])).toBe('CAP01')
    expect(nextCapabilityId(SAMPLE_TOM)).toBe('CAP05')
    expect(nextCapabilityId([{ ...SAMPLE_TOM[0], id: 'CAP99' }])).toBe('CAP100')
    expect(newCapability([])).toMatchObject({ id: 'CAP01', location: 'FRA', istFte: 0, sourceNodeIds: [], sollNewFte: 0 })
    expect(newCapability(SAMPLE_TOM)).toMatchObject({ id: 'CAP05', department: 'Zahlungsverkehr', location: 'FRA' })
  })

  it('erkennt Funktionsblöcke, deren IST-Stellen sich geändert haben', () => {
    expect(staleCapabilityIds(IST, SAMPLE_TOM)).toEqual([])
    expect(staleCapabilityIds(updateNode(IST, 'ZV03', { fte: 0.5 }), SAMPLE_TOM)).toEqual(['CAP02'])
    expect(staleCapabilityIds(IST.slice(0, 0), SAMPLE_TOM)).toEqual(['CAP01', 'CAP02', 'CAP03', 'CAP04'])
    expect(staleCapabilityIds([], [newCapability([])])).toEqual([])
  })

  it('ändert nur den benannten Funktionsblock und lässt die übrigen unberührt', () => {
    const changed = updateCapability(SAMPLE_TOM, 'CAP02', { sollCutFte: 2, sollKeepFte: 2, rationale: 'Neu' })
    expect(changed).not.toBe(SAMPLE_TOM)
    expect(changed[1]).toMatchObject({ id: 'CAP02', sollCutFte: 2, sollKeepFte: 2, rationale: 'Neu', istFte: 4 })
    expect(changed[0]).toBe(SAMPLE_TOM[0])
    expect(changed[2]).toBe(SAMPLE_TOM[2])
    expect(SAMPLE_TOM[1].sollCutFte).toBe(1)
  })

  it('gibt bei gleichen Werten oder unbekannter Kennung dieselbe Liste zurück (kein leerer Schritt für „Rückgängig“)', () => {
    expect(updateCapability(SAMPLE_TOM, 'CAP02', { sollCutFte: SAMPLE_TOM[1].sollCutFte })).toBe(SAMPLE_TOM)
    expect(updateCapability(SAMPLE_TOM, 'CAP02', {})).toBe(SAMPLE_TOM)
    expect(updateCapability(SAMPLE_TOM, 'CAP99', { sollCutFte: 3 })).toBe(SAMPLE_TOM)
    expect(updateCapability(SAMPLE_TOM, 'CAP02', { targetGrade: null })).not.toBe(SAMPLE_TOM)
  })
})

describe('applyTomToSoll: Bestand erhalten (preserve)', () => {
  const result = applyTomToSoll(IST, SAMPLE_TOM, { mode: 'preserve' })

  it('lässt im Musterfall genau die 6,0 FTE der Bank SE im SOLL und legt 4 Personen in den Pool', () => {
    expect(ids(result.soll)).toEqual(['ZV01', 'ZV02', 'ZV03', 'ZV04', 'ZV09', 'ZV10'])
    expect(fteSum(result.soll)).toBe(6)
    expect(result.soll[0].children.map((node) => node.id)).toEqual(['ZV02', 'ZV03', 'ZV04', 'ZV09', 'ZV10'])
    expect(result.newVacancyIds).toEqual([])
    expect(result.vacatedIds).toEqual([])
    expect(result.notes).toEqual([])
    // Das IST bleibt unberührt.
    expect(ids(IST)).toHaveLength(10)

    expect(result.sollPool.map((person) => [person.oldNodeId, person.name, person.transfer === true])).toEqual([
      ['ZV05', 'Jan Klein', false],
      ['ZV06', 'Petra Richter', true],
      ['ZV07', 'Lukas Wolf', true],
      ['ZV08', 'Nina Neumann', false],
    ])
  })

  it('hält Person, Personalnummer und bisherige Stelle fest und nennt den Grund im Hinweis', () => {
    expect(result.sollPool[0]).toEqual({
      oldNodeId: 'ZV05',
      name: 'Jan Klein',
      personnelNumber: 'b20005',
      oldTitle: 'Sachbearbeiter Inlands- & SEPA-Zahlungsverkehr',
      oldGrade: 8,
      oldLocation: 'FRA',
      oldDepartment: 'Zahlungsverkehr',
      isInternal: true,
      note: 'Netto-Abbau laut SOLL-TOM, Funktionsblock „Inlands- & SEPA-Zahlungsverkehr“: keine Planstelle mehr im SOLL.',
    })
    expect(result.sollPool[1].note).toBe(
      'Übergang an die Käufer-Gesellschaft laut SOLL-TOM (§ 613a BGB), Funktionsblock „Kredit- & Darlehensabwicklung ZV“.',
    )
  })

  it('ergibt einen gültigen Baum, in dem niemand verloren geht', () => {
    expect(buildTree(toRecords(result.soll)).issues).toEqual([])
    const inSoll = flattenTree(result.soll).map((node) => node.personnelNumber)
    const inPool = result.sollPool.map((person) => person.personnelNumber)
    expect([...inSoll, ...inPool].sort()).toEqual(flattenTree(IST).map((node) => node.personnelNumber).sort())
  })

  it('zählt den Übergang nicht als Verbleibsanfrage und prüft die Weiterbeschäftigung nur bei Abbau', () => {
    const { findings } = analyzeDiff(IST, result.soll, result.sollPool)
    expect(findings.filter((finding) => finding.kind === 'VERBLEIB_POOL')).toHaveLength(4)
    // Jan und Nina: Abbau. Petra und Lukas gehen über (§ 613a BGB) und zählen nicht beim Personalabbau (§ 111 BetrVG).
    expect(countStaffReduction(findings, IST)).toBe(2)
    expect(checkContinuedEmployment(findings, result.soll)).toBeNull()

    const transfer = findings.find((finding) => finding.kind === 'VERBLEIB_POOL' && finding.transfer)!
    const text = describeFinding(transfer, indexTree(IST), indexTree(result.soll))
    expect(text.badge).toBe('Im Pool – Übergang vorgesehen (§ 613a BGB)')
    expect(text.assessment).toContain('Übergang an die Käufer-Gesellschaft laut SOLL-TOM')
    expect(text.assessment).toContain('Ein Übergang ist kein Personalabbau')
  })

  it('führt bei Abbau mit freien Stellen zum Prüfhinweis Weiterbeschäftigung', () => {
    // Zwei neue Stellen im Inlandsblock, während Jan im Pool liegt: freie Stellen für die Weiterbeschäftigung prüfen.
    const grown = SAMPLE_TOM.map((capability) => (capability.id === 'CAP02' ? { ...capability, sollNewFte: 2 } : capability))
    const next = applyTomToSoll(IST, grown, { mode: 'preserve' })
    const { findings } = analyzeDiff(IST, next.soll, next.sollPool)
    expect(checkContinuedEmployment(findings, next.soll)?.detail).toBe(
      '2 Mitarbeitende ohne Planstelle im Pool gegenüber 2 unbesetzten Vakanzen im SOLL.',
    )
  })
})

describe('applyTomToSoll: Tabula Rasa (Neubewerbung)', () => {
  it('stellt 5 Vakanzen (§ 93) 9 Personen im Pool gegenüber, Führung bleibt direkt erhalten', () => {
    const result = applyTomToSoll(IST, SAMPLE_TOM, { mode: 'tabulaRasa' })

    expect(ids(result.soll)).toEqual(['ZV01', 'ZV02', 'ZV03', 'ZV04', 'ZV09', 'ZV10'])
    const vacancies = flattenTree(result.soll).filter((node) => node.name === '')
    expect(vacancies.map((node) => node.id)).toEqual(['ZV02', 'ZV03', 'ZV04', 'ZV09', 'ZV10'])
    expect(vacancies.every((node) => node.personnelNumber === undefined)).toBe(true)
    expect(result.vacatedIds).toEqual(['ZV02', 'ZV03', 'ZV04', 'ZV09', 'ZV10'])
    expect(result.newVacancyIds).toEqual([])
    expect(flattenTree(result.soll)[0]).toMatchObject({ id: 'ZV01', name: 'Martin Leiter' })

    expect(result.sollPool.map((person) => person.oldNodeId)).toEqual([
      'ZV02',
      'ZV03',
      'ZV04',
      'ZV05',
      'ZV06',
      'ZV07',
      'ZV08',
      'ZV09',
      'ZV10',
    ])
    // Bei der Neubewerbung geht niemand automatisch über: Alle müssen sich bewerben und zählen.
    expect(result.sollPool.some((person) => person.transfer)).toBe(false)
    expect(result.sollPool[0].note).toBe(
      'Neubewerbung simuliert (Tabula Rasa), Funktionsblock „Inlands- & SEPA-Zahlungsverkehr“: Die Stelle wird neu ausgeschrieben (§ 93 BetrVG).',
    )
    expect(result.sollPool[3].note).toContain('Die Stelle entfällt laut SOLL-TOM (Übergang bzw. Abbau)')

    const { findings } = analyzeDiff(IST, result.soll, result.sollPool)
    expect(checkContinuedEmployment(findings, result.soll)?.detail).toBe(
      '9 Mitarbeitende ohne Planstelle im Pool gegenüber 5 unbesetzten Vakanzen im SOLL.',
    )
    expect(countStaffReduction(findings, IST)).toBe(9)
  })

  it('macht auf Wunsch auch die Führung zur Vakanz: 6 Vakanzen, 10 Personen im Pool', () => {
    const result = applyTomToSoll(IST, SAMPLE_TOM, { mode: 'tabulaRasa', keepLeaders: false })

    expect(flattenTree(result.soll).filter((node) => node.name === '').map((node) => node.id)).toEqual([
      'ZV01',
      'ZV02',
      'ZV03',
      'ZV04',
      'ZV09',
      'ZV10',
    ])
    expect(result.sollPool).toHaveLength(10)
    expect(result.sollPool[0].oldNodeId).toBe('ZV01')
    const { findings } = analyzeDiff(IST, result.soll, result.sollPool)
    expect(checkContinuedEmployment(findings, result.soll)?.detail).toContain('10 Mitarbeitende')
  })

  it('legt nur so viele Vakanzen an, wie das TOM an Verbleib und Aufbau vorsieht', () => {
    const grown = SAMPLE_TOM.map((capability) => (capability.id === 'CAP04' ? { ...capability, sollNewFte: 1 } : capability))
    const result = applyTomToSoll(IST, grown, { mode: 'tabulaRasa' })
    expect(result.newVacancyIds).toEqual(['ZV11'])
    expect(flattenTree(result.soll).filter((node) => node.name === '')).toHaveLength(6)
    expect(result.sollPool).toHaveLength(9)
  })
})

describe('applyTomToSoll: Betroffene Blöcke neutral in den Pool (affectedToPool)', () => {
  const result = applyTomToSoll(IST, SAMPLE_TOM, { mode: 'affectedToPool' })
  const CAP02_NOTE =
    'Funktionsblock „Inlands- & SEPA-Zahlungsverkehr“ laut SOLL-TOM verändert (Verbleib 3,0 von 4,0 FTE, Abbau 1,0 FTE): ' +
    'neutral im Pool, keine Vorauswahl – die Zuordnung steht aus (§ 95 BetrVG, § 1 Abs. 3 KSchG).'

  it('bietet drei Modi mit festen Bezeichnungen; der empfohlene ist die Voreinstellung', () => {
    expect(DEFAULT_TOM_APPLY_MODE).toBe('affectedToPool')
    expect(Object.entries(TOM_APPLY_MODE_LABELS)).toEqual([
      ['affectedToPool', 'Betroffene Blöcke neutral in den Pool (Empfohlen)'],
      ['preserve', 'Bestand vorläufig fortschreiben (Listenreihenfolge)'],
      ['tabulaRasa', 'Komplett Tabula Rasa (alle Nicht-Führungskräfte in Pool)'],
    ])
    expect(TOM_PRESERVE_WARNING).toBe('Technischer Vorschlag nach Listenreihenfolge – ersetzt keine Sozialauswahl / § 613a-Zuordnung!')
  })

  it('lässt Führung und unveränderte Blöcke sitzen und leert nur die veränderten: 3 besetzt, 3 Vakanzen', () => {
    expect(ids(result.soll)).toEqual(['ZV01', 'ZV02', 'ZV03', 'ZV04', 'ZV09', 'ZV10'])
    const nodes = flattenTree(result.soll)
    // ZV01 (Führung) und ZV09/ZV10 (Auslands-ZV) sind unverändert und behalten ihre Personen.
    expect(nodes.filter((node) => node.name !== '').map((node) => [node.id, node.name])).toEqual([
      ['ZV01', 'Martin Leiter'],
      ['ZV09', 'Stefan Braun'],
      ['ZV10', 'Julia Hartmann'],
    ])
    // Verbleib 3,0 im Inlandsblock: drei seiner Stellen bleiben als Vakanz; der Kreditblock hat keinen Verbleib.
    const vacancies = nodes.filter((node) => node.name === '')
    expect(vacancies.map((node) => node.id)).toEqual(['ZV02', 'ZV03', 'ZV04'])
    expect(vacancies.every((node) => node.personnelNumber === undefined)).toBe(true)
    expect(result.vacatedIds).toEqual(['ZV02', 'ZV03', 'ZV04'])
    expect(result.newVacancyIds).toEqual([])
    expect(fteSum(result.soll)).toBe(6)
    // Das IST bleibt unberührt.
    expect(ids(IST)).toHaveLength(10)
  })

  it('legt alle Personen der betroffenen Blöcke neutral in den Pool, ohne jemanden als Übergang zu kennzeichnen', () => {
    expect(result.sollPool.map((person) => [person.oldNodeId, person.name])).toEqual([
      ['ZV02', 'Sabine Schulz'],
      ['ZV03', 'Thomas Becker'],
      ['ZV04', 'Laura Hoffmann'],
      ['ZV05', 'Jan Klein'],
      ['ZV06', 'Petra Richter'],
      ['ZV07', 'Lukas Wolf'],
      ['ZV08', 'Nina Neumann'],
    ])
    // Auch Petra und Lukas (Kreditblock mit 2,0 FTE Übergang) tragen kein Kennzeichen „Übergang § 613a“.
    expect(result.sollPool.some((person) => person.transfer)).toBe(false)
    expect(result.sollPool[3]).toEqual({
      oldNodeId: 'ZV05',
      name: 'Jan Klein',
      personnelNumber: 'b20005',
      oldTitle: 'Sachbearbeiter Inlands- & SEPA-Zahlungsverkehr',
      oldGrade: 8,
      oldLocation: 'FRA',
      oldDepartment: 'Zahlungsverkehr',
      isInternal: true,
      note: CAP02_NOTE,
    })
    expect(result.sollPool.slice(0, 4).every((person) => person.note === CAP02_NOTE)).toBe(true)
    expect(result.sollPool[4].note).toBe(
      'Funktionsblock „Kredit- & Darlehensabwicklung ZV“ laut SOLL-TOM verändert (Verbleib 0,0 von 3,0 FTE, Übergang § 613a 2,0 FTE, Abbau 1,0 FTE): ' +
        'neutral im Pool, keine Vorauswahl – die Zuordnung steht aus (§ 95 BetrVG, § 1 Abs. 3 KSchG).',
    )
  })

  it('nennt in der Meldung die betroffenen Blöcke und ergibt einen gültigen Baum ohne verlorene Personen', () => {
    expect(result.notes).toEqual([
      'Betroffene Funktionsblöcke (alle Personen neutral im Pool, keine Vorauswahl): „Inlands- & SEPA-Zahlungsverkehr“, ' +
        '„Kredit- & Darlehensabwicklung ZV“. Die Vakanzen liegen auf Stellen dieser Blöcke in der Reihenfolge des Organigramms; ' +
        'wer sie besetzt, steht noch aus. In den übrigen Funktionsblöcken bleiben alle Personen auf ihren Stellen.',
    ])
    expect(buildTree(toRecords(result.soll)).issues).toEqual([])
    const inSoll = flattenTree(result.soll).map((node) => node.personnelNumber)
    const inPool = result.sollPool.map((person) => person.personnelNumber)
    expect([...inSoll.filter((number) => number !== undefined), ...inPool].sort()).toEqual(
      flattenTree(IST).map((node) => node.personnelNumber).sort(),
    )
  })

  it('zählt alle sieben als offene Verbleibsanfragen und stellt sie den drei Vakanzen gegenüber', () => {
    const { findings } = analyzeDiff(IST, result.soll, result.sollPool)
    expect(findings.filter((finding) => finding.kind === 'VERBLEIB_POOL')).toHaveLength(7)
    expect(countStaffReduction(findings, IST)).toBe(7)
    expect(checkContinuedEmployment(findings, result.soll)?.detail).toBe(
      '7 Mitarbeitende ohne Planstelle im Pool gegenüber 3 unbesetzten Vakanzen im SOLL.',
    )
    // Wer sitzen bleibt, löst keinen Befund aus.
    expect(findings.filter((finding) => ['ZV01', 'ZV09', 'ZV10'].includes(finding.nodeId))).toEqual([])
  })

  it('wählt niemanden nach der Listenreihenfolge aus, „Bestand vorläufig fortschreiben“ dagegen schon', () => {
    const reversed = SAMPLE_TOM.map((capability) => ({ ...capability, sourceNodeIds: [...capability.sourceNodeIds].reverse() }))
    const inPool = (mode: TomApplyMode, tom: readonly TomCapability[]) =>
      applyTomToSoll(IST, tom, { mode })
        .sollPool.map((person) => person.name)
        .sort()

    expect(inPool('affectedToPool', reversed)).toEqual(inPool('affectedToPool', SAMPLE_TOM))
    expect(inPool('affectedToPool', SAMPLE_TOM)).toHaveLength(7)
    expect(inPool('preserve', reversed)).not.toEqual(inPool('preserve', SAMPLE_TOM))
  })

  it('lässt bei einem unveränderten TOM alles stehen, Tabula Rasa leert dagegen auch unveränderte Blöcke', () => {
    const unchanged = reverseEngineerTom(IST)
    expect(unchanged.some(isCapabilityChanged)).toBe(false)
    const same = applyTomToSoll(IST, unchanged, { mode: 'affectedToPool' })

    expect(same.soll).toEqual(IST)
    expect(same.sollPool).toEqual([])
    expect(same.vacatedIds).toEqual([])
    expect(same.newVacancyIds).toEqual([])
    expect(same.notes).toEqual(['Kein Funktionsblock mit Personen wird verkleinert, geteilt oder übergeben: Alle Personen bleiben auf ihren Stellen.'])
    expect(applyTomToSoll(IST, unchanged, { mode: 'tabulaRasa' }).sollPool).toHaveLength(9)
    expect(applyTomToSoll([], [], { mode: 'affectedToPool' })).toEqual({ soll: [], sollPool: [], newVacancyIds: [], vacatedIds: [], notes: [] })
  })

  it('legt bei geteilten Stellen alle Köpfe der betroffenen Blöcke in den Pool', () => {
    const { ist, tom } = SAMPLE_PART_TIME_BANK
    const shared = applyTomToSoll(ist, tom, { mode: 'affectedToPool' })

    expect(ids(shared.soll)).toEqual(['ZV01', 'ZV02', 'ZV03', 'ZV04', 'ZV09', 'ZV10'])
    expect(shared.sollPool.map((person) => [person.oldNodeId, person.name, person.fte])).toEqual([
      ['ZV02', 'Sabine Schulz', undefined],
      ['ZV03', 'Thomas Becker', undefined],
      ['ZV04', 'Laura Hoffmann', 0.6],
      ['ZV04', 'Jonas Richter', 0.4],
      ['ZV05', 'Jan Klein', undefined],
      ['ZV06', 'Petra Richter', undefined],
      ['ZV07', 'Lukas Wolf', undefined],
      ['ZV08', 'Nina Neumann', 0.8],
      ['ZV08', 'Mia Weber', 0.2],
    ])
    expect(shared.notes.slice(1)).toEqual([
      'Funktionsblock „Inlands- & SEPA-Zahlungsverkehr“: Wegen Teilzeit sind mehr Köpfe als FTE betroffen – 5 Personen (4,0 FTE) kommen in den Pool.',
      'Funktionsblock „Kredit- & Darlehensabwicklung ZV“: Wegen Teilzeit sind mehr Köpfe als FTE betroffen – 4 Personen (3,0 FTE) kommen in den Pool.',
    ])
    const { findings } = analyzeDiff(ist, shared.soll, shared.sollPool)
    expect(checkContinuedEmployment(findings, shared.soll)?.detail).toBe(
      '9 Mitarbeitende ohne Planstelle im Pool gegenüber 3 unbesetzten Vakanzen im SOLL.',
    )
  })
})

describe('applyTomToSoll: Rundung, neue Stellen und Sonderfälle', () => {
  const ORG = tree(`
ID;Name;Titel;Standort;Grade;Abteilung;Manager-ID;Personalnummer;FTE
L1;Lena;Gruppenleitung;FRA;12;Kredit;;p1;
A1;Anton;Sachbearbeiter Zinsen;FRA;9;;L1;p2;
A2;Berta;Sachbearbeiterin Zinsen;FRA;9;;L1;p3;
A3;Cäsar;Sachbearbeiter Zinsen;FRA;9;;L1;p4;
A4;Dora;Sachbearbeiterin Zinsen;FRA;9;;L1;p5;
`)
  const [lead, zinsen] = reverseEngineerTom(ORG)
  const plan = (change: Partial<TomCapability>): TomCapability[] => [lead, { ...zinsen, ...change }]

  it('legt für Aufbau neue Vakanzen unter der Führungskraft an, Reste unter 1,0 als Teilzeitstelle', () => {
    const result = applyTomToSoll(ORG, plan({ sollNewFte: 2.5 }), { mode: 'preserve' })

    // Die Kennungen folgen dem Schema des IST (hier A1 bis A4).
    expect(result.newVacancyIds).toEqual(['A5', 'A6', 'A7'])
    const created = flattenTree(result.soll).filter((node) => result.newVacancyIds.includes(node.id))
    expect(created.map((node) => [node.name, node.title, node.grade, node.location, node.managerId, node.fte])).toEqual([
      ['', 'Zinsen', 9, 'FRA', 'L1', undefined],
      ['', 'Zinsen', 9, 'FRA', 'L1', undefined],
      ['', 'Zinsen', 9, 'FRA', 'L1', 0.5],
    ])
    expect(created.every((node) => node.department === '' && node.isInternal)).toBe(true)
    expect(sumFte(created.map(fteOf))).toBe(2.5)
    expect(result.sollPool).toEqual([])
  })

  it('rundet bei Bruchteilen auf ganze Stellen: Eine Stelle zählt ganz, bei genau halber Stelle zum Verbleib', () => {
    const half = applyTomToSoll(ORG, plan({ sollKeepFte: 3.5, sollCutFte: 0.5 }), { mode: 'preserve' })
    expect(ids(half.soll)).toEqual(['L1', 'A1', 'A2', 'A3', 'A4'])
    expect(half.sollPool).toEqual([])
    expect(half.newVacancyIds).toEqual([])
    expect(half.notes).toEqual(['Funktionsblock „Zinsen“: Auf ganze Stellen gerundet – 4,0 statt 3,5 FTE Verbleib.'])

    const less = applyTomToSoll(ORG, plan({ sollKeepFte: 3.4, sollCutFte: 0.6 }), { mode: 'preserve' })
    // A4 liegt mit seiner Mitte (3,5) über 3,4 und entfällt; die fehlenden 0,4 FTE bleiben als Teilzeit-Vakanz erhalten.
    expect(ids(less.soll)).toEqual(['L1', 'A1', 'A2', 'A3', 'A5'])
    expect(less.sollPool.map((person) => person.oldNodeId)).toEqual(['A4'])
    expect(flattenTree(less.soll).find((node) => node.id === 'A5')).toMatchObject({ name: '', fte: 0.4 })
    expect(fteSum(less.soll)).toBe(4.4)
    expect(less.notes).toEqual([])
  })

  it('rechnet Teilzeitstellen mit ihrem Stellenanteil', () => {
    const part = updateNode(updateNode(ORG, 'A1', { fte: 0.5 }), 'A2', { fte: 0.5 })
    const [partLead, partZinsen] = reverseEngineerTom(part)
    expect(partZinsen.istFte).toBe(3)
    const result = applyTomToSoll(part, [partLead, { ...partZinsen, sollKeepFte: 1, sollCutFte: 2 }], { mode: 'preserve' })
    // Beide halben Stellen (zusammen 1,0) bleiben; die vollen Stellen A3 und A4 entfallen.
    expect(ids(result.soll)).toEqual(['L1', 'A1', 'A2'])
    expect(result.sollPool.map((person) => [person.oldNodeId, person.fte])).toEqual([
      ['A3', undefined],
      ['A4', undefined],
    ])
    expect(fteSum(result.soll)).toBe(2)

    const away = applyTomToSoll(part, [partLead, { ...partZinsen, sollKeepFte: 2, sollCutFte: 1 }], { mode: 'preserve' })
    expect(away.sollPool.map((person) => [person.oldNodeId, person.fte])).toEqual([['A4', undefined]])
    const halfCut = applyTomToSoll(part, [partLead, { ...partZinsen, sollKeepFte: 2.5, sollCutFte: 0.5 }], { mode: 'preserve' })
    // Die Mitte von A4 liegt genau bei 2,5: Die Stelle zählt zum Verbleib.
    expect(halfCut.sollPool).toEqual([])
    expect(halfCut.notes).toEqual(['Funktionsblock „Zinsen“: Auf ganze Stellen gerundet – 3,0 statt 2,5 FTE Verbleib.'])
    const partTime = applyTomToSoll(part, [partLead, { ...partZinsen, sollKeepFte: 0, sollCutFte: 3 }], { mode: 'preserve' })
    expect(partTime.sollPool.find((person) => person.oldNodeId === 'A1')?.fte).toBe(0.5)
  })

  it('lässt zuerst vakante Stellen entfallen, bevor eine Person betroffen ist', () => {
    const withVacancy = tree(`
ID;Name;Titel;Standort;Manager-ID;Personalnummer
L1;Lena;Gruppenleitung;FRA;;p1
A1;vakant;Sachbearbeiter Zinsen;FRA;L1;
A2;Berta;Sachbearbeiterin Zinsen;FRA;L1;p3
A3;Cäsar;Sachbearbeiter Zinsen;FRA;L1;p4
`)
    const [first, second] = reverseEngineerTom(withVacancy)
    const result = applyTomToSoll(withVacancy, [first, { ...second, sollKeepFte: 2, sollCutFte: 1 }], { mode: 'preserve' })
    expect(ids(result.soll)).toEqual(['L1', 'A2', 'A3'])
    expect(result.sollPool).toEqual([])
  })

  it('ordnet nicht zugeordnetes Volumen dem Abbau zu und legt bei zu viel Zuordnung neue Vakanzen an', () => {
    const open = applyTomToSoll(ORG, plan({ sollKeepFte: 2 }), { mode: 'preserve' })
    expect(open.sollPool.map((person) => person.oldNodeId)).toEqual(['A3', 'A4'])
    expect(open.notes).toEqual(['Funktionsblock „Zinsen“: 2,0 FTE sind keinem Ziel zugeordnet und gelten als Abbau.'])

    const surplus = applyTomToSoll(ORG, plan({ sollKeepFte: 5 }), { mode: 'preserve' })
    expect(surplus.newVacancyIds).toEqual(['A5'])
    expect(ids(surplus.soll)).toEqual(['L1', 'A1', 'A2', 'A3', 'A4', 'A5'])
    expect(surplus.notes).toEqual(['Funktionsblock „Zinsen“: 1,0 FTE mehr zugeordnet als im IST vorhanden.'])
  })

  it('lässt unterstellte Stellen aufrücken, wenn eine Führungsstelle entfällt', () => {
    const [leadBlock, others] = reverseEngineerTom(ORG)
    const result = applyTomToSoll(ORG, [{ ...leadBlock, sollKeepFte: 0, sollCutFte: 1 }, others], { mode: 'preserve' })
    expect(ids(result.soll)).toEqual(['A1', 'A2', 'A3', 'A4'])
    expect(result.soll.map((node) => node.managerId)).toEqual([null, null, null, null])
    expect(result.sollPool.map((person) => person.oldNodeId)).toEqual(['L1'])
  })

  it('legt Vakanzen eines Funktionsblocks ohne IST-Stellen unter der obersten Stelle der Abteilung an', () => {
    const handmade: TomCapability = { ...newCapability(reverseEngineerTom(ORG)), name: 'Datenanalyse', department: 'Kredit', sollNewFte: 1 }
    const result = applyTomToSoll(ORG, [handmade], { mode: 'preserve' })
    expect(result.newVacancyIds).toEqual(['A5'])
    expect(flattenTree(result.soll).find((node) => node.id === 'A5')).toMatchObject({
      title: 'Datenanalyse',
      managerId: 'L1',
      location: 'FRA',
      name: '',
    })

    const topLevel = applyTomToSoll(ORG, [{ ...handmade, department: '' }], { mode: 'preserve' })
    expect(flattenTree(topLevel.soll).find((node) => node.id === 'A5')?.managerId).toBeNull()
    const unknown = applyTomToSoll(ORG, [{ ...handmade, department: 'Gibt es nicht' }], { mode: 'preserve' })
    expect(flattenTree(unknown.soll).find((node) => node.id === 'A5')?.managerId).toBeNull()
  })

  it('lässt Stellen außerhalb der Funktionsblöcke und externe Stellen unverändert', () => {
    const mixed = tree(`
ID;Name;Titel;Standort;Manager-ID;INT/EXT
L1;Lena;Gruppenleitung;FRA;;INT
A1;Anton;Sachbearbeiter Zinsen;FRA;L1;INT
X1;Karl Extern;Sachbearbeiter Zinsen;FRA;L1;EXT
B1;Bea;Referent Recht;FRA;L1;INT
`)
    const capabilities = reverseEngineerTom(mixed).filter((capability) => capability.name === 'Zinsen')
    expect(capabilities).toHaveLength(1)
    const result = applyTomToSoll(mixed, [{ ...capabilities[0], sollKeepFte: 0, sollCutFte: 1 }], { mode: 'preserve' })
    expect(ids(result.soll)).toEqual(['L1', 'X1', 'B1'])
    expect(result.sollPool.map((person) => person.oldNodeId)).toEqual(['A1'])
  })

  it('übersteht veraltete Verweise und doppelt zugeordnete Stellen mit Hinweis', () => {
    const stale: TomCapability[] = [
      { ...zinsen, sourceNodeIds: ['A1', 'GIBT-ES-NICHT'], istFte: 2, sollKeepFte: 2 },
      { ...zinsen, id: 'CAP09', sourceNodeIds: ['A1', 'A2'], istFte: 2, sollKeepFte: 0, sollCutFte: 2 },
    ]
    const result = applyTomToSoll(ORG, stale, { mode: 'preserve' })
    expect(result.notes).toEqual([
      'Funktionsblock „Zinsen“: Stellen des IST fehlen oder sind schon zugeordnet. Das TOM ggf. neu ableiten.',
      'Funktionsblock „Zinsen“: Stellen des IST fehlen oder sind schon zugeordnet. Das TOM ggf. neu ableiten.',
    ])
    // A1 gehört zum ersten Block und bleibt; A2 trifft der zweite Block. Der erste Block meldet 1,0 FTE als fehlend (A5).
    expect(ids(result.soll)).toEqual(['L1', 'A1', 'A3', 'A4', 'A5'])
    expect(result.newVacancyIds).toEqual(['A5'])
    expect(result.sollPool.map((person) => person.oldNodeId)).toEqual(['A2'])
  })

  it('affectedToPool: erkennt einen veränderten Funktionsblock an Abbau, Übergang oder weniger Verbleib als im IST', () => {
    expect(isCapabilityChanged(zinsen)).toBe(false)
    // Reiner Aufbau und mehr Verbleib als im IST verändern die vorhandenen Personen nicht.
    expect(isCapabilityChanged({ ...zinsen, sollNewFte: 2 })).toBe(false)
    expect(isCapabilityChanged({ ...zinsen, sollKeepFte: 5 })).toBe(false)
    expect(isCapabilityChanged({ ...zinsen, sollKeepFte: 3, sollCutFte: 1 })).toBe(true)
    expect(isCapabilityChanged({ ...zinsen, sollKeepFte: 4, sollTransferFte: 0.5 })).toBe(true)
    expect(isCapabilityChanged({ ...zinsen, sollKeepFte: 3.5 })).toBe(true)
  })

  it('affectedToPool: lässt bei reinem Aufbau alle Personen sitzen und legt nur Vakanzen an', () => {
    const grown = applyTomToSoll(ORG, plan({ sollNewFte: 2 }), { mode: 'affectedToPool' })

    expect(ids(grown.soll)).toEqual(['L1', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6'])
    expect(grown.newVacancyIds).toEqual(['A5', 'A6'])
    expect(grown.sollPool).toEqual([])
    expect(grown.vacatedIds).toEqual([])
    expect(flattenTree(grown.soll).filter((node) => node.name === '').map((node) => node.id)).toEqual(['A5', 'A6'])
    expect(grown.notes).toEqual(['Kein Funktionsblock mit Personen wird verkleinert, geteilt oder übergeben: Alle Personen bleiben auf ihren Stellen.'])
  })

  it('affectedToPool: behandelt weniger Verbleib als im IST auch ohne eingetragenen Abbau als Veränderung', () => {
    const open = applyTomToSoll(ORG, plan({ sollKeepFte: 2 }), { mode: 'affectedToPool' })

    // Niemand wird ausgewählt: Alle vier liegen im Pool, zwei der Stellen bleiben als Vakanz.
    expect(open.sollPool.map((person) => person.oldNodeId)).toEqual(['A1', 'A2', 'A3', 'A4'])
    expect(ids(open.soll)).toEqual(['L1', 'A1', 'A2'])
    expect(open.vacatedIds).toEqual(['A1', 'A2'])
    expect(open.notes).toContain('Funktionsblock „Zinsen“: 2,0 FTE sind keinem Ziel zugeordnet und gelten als Abbau.')
  })

  it('affectedToPool: legt so viele Vakanzen an, wie Verbleib und Aufbau zusammen vorsehen', () => {
    const result = applyTomToSoll(ORG, plan({ sollKeepFte: 3, sollCutFte: 1, sollNewFte: 1 }), { mode: 'affectedToPool' })

    expect(flattenTree(result.soll).filter((node) => node.name === '').map((node) => node.id)).toEqual(['A1', 'A2', 'A3', 'A5'])
    expect(result.vacatedIds).toEqual(['A1', 'A2', 'A3'])
    expect(result.newVacancyIds).toEqual(['A5'])
    expect(result.sollPool.map((person) => person.oldNodeId)).toEqual(['A1', 'A2', 'A3', 'A4'])
  })

  it('affectedToPool: kennzeichnet auch bei vollständigem Übergang eines Blocks niemanden vorab', () => {
    const result = applyTomToSoll(ORG, plan({ sollKeepFte: 0, sollTransferFte: 4 }), { mode: 'affectedToPool' })

    expect(ids(result.soll)).toEqual(['L1'])
    expect(result.sollPool).toHaveLength(4)
    expect(result.sollPool.some((person) => person.transfer)).toBe(false)
    expect(result.sollPool[0].note).toContain('Verbleib 0,0 von 4,0 FTE, Übergang § 613a 4,0 FTE')
  })

  it('affectedToPool: leert auch einen veränderten Führungsblock; „Führungsstellen direkt besetzt“ gilt nur bei Tabula Rasa', () => {
    const result = applyTomToSoll(ORG, [{ ...lead, sollKeepFte: 0, sollCutFte: 1 }, zinsen], { mode: 'affectedToPool', keepLeaders: true })

    expect(ids(result.soll)).toEqual(['A1', 'A2', 'A3', 'A4'])
    expect(result.sollPool.map((person) => person.oldNodeId)).toEqual(['L1'])
    expect(flattenTree(result.soll).every((node) => node.name !== '')).toBe(true)
  })

  it('kommt mit leerem TOM und leerer Organisation zurecht', () => {
    const unchanged = applyTomToSoll(ORG, [], { mode: 'preserve' })
    expect(unchanged.soll).toEqual(ORG)
    expect(unchanged.sollPool).toEqual([])
    expect(applyTomToSoll([], [], { mode: 'tabulaRasa' })).toEqual({ soll: [], sollPool: [], newVacancyIds: [], vacatedIds: [], notes: [] })
    const fresh = applyTomToSoll([], [{ ...newCapability([]), sollNewFte: 1 }], { mode: 'preserve' })
    expect(fresh.newVacancyIds).toEqual(['P001'])
    expect(ids(fresh.soll)).toEqual(['P001'])
  })

  it('vergibt neue Kennungen im Schema des IST', () => {
    const result = applyTomToSoll(IST, SAMPLE_TOM.map((capability) => ({ ...capability, sollNewFte: capability.id === 'CAP02' ? 2 : 0 })), {
      mode: 'preserve',
    })
    expect(result.newVacancyIds).toEqual(['ZV11', 'ZV12'])
    expect(flattenTree(result.soll).find((node) => node.id === 'ZV11')).toMatchObject({
      title: 'Inlands- & SEPA-Zahlungsverkehr',
      grade: 9,
      managerId: 'ZV01',
      department: '',
    })
  })
})

describe('Beispiel Teilzeit & Job-Sharing', () => {
  const { ist, tom } = SAMPLE_PART_TIME_BANK
  const nodes = flattenTree(ist)

  it('hat zehn Stellen mit 10,0 FTE und zwölf Köpfen; ZV04 und ZV08 sind geteilt', () => {
    expect(nodes).toHaveLength(10)
    expect(sumFte(nodes.map(positionCapacityOf))).toBe(10)
    expect(nodes.reduce((sum, node) => sum + getNodeOccupants(node).length, 0)).toBe(12)
    expect(nodes.find((node) => node.id === 'ZV04')?.occupants?.map((person) => [person.name, person.fte])).toEqual([
      ['Laura Hoffmann', 0.6],
      ['Jonas Richter', 0.4],
    ])
    expect(nodes.find((node) => node.id === 'ZV08')?.occupants?.map((person) => [person.name, person.fte])).toEqual([
      ['Nina Neumann', 0.8],
      ['Mia Weber', 0.2],
    ])
  })

  it('plant wie der Zahlungsverkehr-Musterfall in FTE, nennt aber mehr Köpfe', () => {
    expect(tom.map((capability) => [capability.id, capability.istFte, capability.sollKeepFte, capability.sollTransferFte, capability.sollCutFte])).toEqual(
      SAMPLE_TOM.map((capability) => [capability.id, capability.istFte, capability.sollKeepFte, capability.sollTransferFte, capability.sollCutFte]),
    )
    const summary = summarizeTom(tom, capabilityHeads(ist, tom))
    expect(summary).toMatchObject({ istFte: 10, istHeads: 12, cutFte: 2, cutHeads: 3, headsExceedFte: true })
    expect(tomAlertText(summary)).toContain('3 Personen im Abbau (2,0 FTE)')
    // Die Führungsspanne von ZV01 zählt Köpfe: neun Stellen, aber elf Personen.
    expect(analyzeDiff(ist, ist).findings).toEqual([
      expect.objectContaining({ kind: 'FUEHRUNGSSPANNE', nodeId: 'ZV01', directReports: 11, previousDirectReports: 11 }),
    ])
    expect(checkGovernance(ist, ist)).toEqual([])
  })
})

describe('TOM mit Teilzeit und mehreren Besetzungen je Stelle (Köpfe statt FTE)', () => {
  // Block „Zinsen“: vier Stellen = 4,0 FTE. A3 und A4 sind im Job-Sharing (60 % + 40 %, 80 % + 20 %): 6 Köpfe.
  const ORG = tree(`
ID;Name;Titel;Standort;Grade;Abteilung;Manager-ID;Personalnummer;FTE
L1;Lena;Gruppenleitung;FRA;12;Kredit;;p1;
A1;Anton;Sachbearbeiter Zinsen;FRA;9;;L1;p2;
A2;Berta;Sachbearbeiterin Zinsen;FRA;9;;L1;p3;
A3;Laura Hoffmann;Sachbearbeiter Zinsen;FRA;9;;L1;p4;60%
A3;Jonas Richter;Sachbearbeiter Zinsen;FRA;9;;L1;p5;40%
A4;Nina Neumann;Sachbearbeiter Zinsen;FRA;9;;L1;p6;80%
A4;Mia Weber;Sachbearbeiter Zinsen;FRA;9;;L1;p7;20%
`)
  const capabilities = reverseEngineerTom(ORG)
  const zinsen = capabilities.find((capability) => capability.name === 'Zinsen')!
  const withPlan = (change: Partial<TomCapability>) => capabilities.map((capability) => (capability === zinsen ? { ...zinsen, ...change } : capability))

  it('rechnet das IST-Volumen mit der Kapazität der Stellen, nicht mit der Zahl der Köpfe', () => {
    expect(zinsen).toMatchObject({ istFte: 4, sourceNodeIds: ['A1', 'A2', 'A3', 'A4'] })
    expect(staleCapabilityIds(ORG, capabilities)).toEqual([])
    // Eine 60-%-Kraft auf einer 1,0-Stelle: Die Stelle zählt 1,0, 40 % sind Teilvakanz.
    const partial = updateNode(ORG, 'A1', { fte: 0.6, positionCapacity: 1 })
    expect(reverseEngineerTom(partial).find((capability) => capability.name === 'Zinsen')?.istFte).toBe(4)
    // Ändert sich die Kapazität der Stelle, ist das TOM veraltet.
    expect(staleCapabilityIds(updateNode(ORG, 'A1', { fte: 0.6, positionCapacity: 0.8 }), capabilities)).toEqual([zinsen.id])
  })

  it('zählt je Funktionsblock die Köpfe im IST und die von Abbau und Übergang betroffenen Köpfe', () => {
    const plan = withPlan({ sollKeepFte: 2, sollCutFte: 2 })
    const heads = capabilityHeads(ORG, plan)

    // A3 und A4 entfallen: 2,0 FTE, aber 4 Köpfe.
    expect(heads.get(zinsen.id)).toEqual({ istHeads: 6, cutHeads: 4, transferHeads: 0, headsExceedFte: true })
    expect(heads.get(plan[0].id)).toMatchObject({ istHeads: 1, cutHeads: 0 })

    const keep = capabilityHeads(ORG, withPlan({ sollKeepFte: 4 }))
    expect(keep.get(zinsen.id)).toEqual({ istHeads: 6, cutHeads: 0, transferHeads: 0, headsExceedFte: false })
    const transfer = capabilityHeads(ORG, withPlan({ sollKeepFte: 3, sollTransferFte: 1 }))
    expect(transfer.get(zinsen.id)).toMatchObject({ transferHeads: 2, cutHeads: 0, headsExceedFte: true })
  })

  it('weist im Sozialplan-Hinweis die Köpfe aus, wenn wegen Teilzeit mehr Köpfe als FTE betroffen sind', () => {
    const plan = withPlan({ sollKeepFte: 2, sollCutFte: 2 })
    const summary = summarizeTom(plan, capabilityHeads(ORG, plan))

    expect(summary).toMatchObject({ istFte: 5, istHeads: 7, cutFte: 2, cutHeads: 4, transferHeads: 0, headsExceedFte: true })
    expect(tomAlertText(summary)).toContain(
      'Wegen Teilzeit sind mehr Köpfe als FTE betroffen: 4 Personen im Abbau (2,0 FTE). ' +
        'Das Arbeitsrecht zählt Köpfe, nicht FTE (§ 111 BetrVG, § 17 KSchG).',
    )
    // Ohne berechnete Köpfe oder bei Vollzeit bleibt der Hinweis unverändert.
    expect(tomAlertText(summarizeTom(plan))).not.toContain('Köpfe')
    const fullTime = tree(`
ID;Name;Titel;Standort;Grade;Abteilung;Manager-ID;Personalnummer;FTE
L1;Lena;Gruppenleitung;FRA;12;Kredit;;p1;
A1;Anton;Sachbearbeiter Zinsen;FRA;9;;L1;p2;
A2;Berta;Sachbearbeiter Zinsen;FRA;9;;L1;p3;
`)
    const [fullLead, fullZinsen] = reverseEngineerTom(fullTime)
    const fullPlan = [fullLead, { ...fullZinsen, sollKeepFte: 1, sollCutFte: 1 }]
    const fullSummary = summarizeTom(fullPlan, capabilityHeads(fullTime, fullPlan))
    expect(fullSummary).toMatchObject({ cutHeads: 1, headsExceedFte: false })
    expect(tomAlertText(fullSummary)).not.toContain('Köpfe')
  })

  it('legt jede Person einer entfallenden geteilten Stelle mit ihrem Anteil in den Pool und warnt', () => {
    const result = applyTomToSoll(ORG, withPlan({ sollKeepFte: 2, sollCutFte: 2 }), { mode: 'preserve' })

    expect(ids(result.soll)).toEqual(['L1', 'A1', 'A2'])
    expect(result.sollPool.map((person) => [person.oldNodeId, person.name, person.fte])).toEqual([
      ['A3', 'Laura Hoffmann', 0.6],
      ['A3', 'Jonas Richter', 0.4],
      ['A4', 'Nina Neumann', 0.8],
      ['A4', 'Mia Weber', 0.2],
    ])
    expect(result.notes).toEqual([
      'Funktionsblock „Zinsen“: Wegen Teilzeit sind mehr Köpfe als FTE betroffen – 4 Personen (2,0 FTE) kommen in den Pool.',
    ])
    // Der Vergleich zählt jede Person als Verbleibsanfrage: 4 Köpfe, nicht 2 Stellen.
    const { findings } = analyzeDiff(ORG, result.soll, result.sollPool)
    expect(countStaffReduction(findings, ORG)).toBe(4)
  })

  it('lässt bei Tabula Rasa die geteilte Stelle als Vakanz mit voller Kapazität stehen; beide liegen im Pool', () => {
    const result = applyTomToSoll(ORG, withPlan({ sollKeepFte: 4 }), { mode: 'tabulaRasa' })

    expect(result.vacatedIds).toEqual(['A1', 'A2', 'A3', 'A4'])
    const shared = flattenTree(result.soll).find((node) => node.id === 'A3')!
    expect(shared).toMatchObject({ name: '' })
    expect(shared).not.toHaveProperty('occupants')
    expect(result.sollPool.map((person) => person.name)).toEqual([
      'Anton',
      'Berta',
      'Laura Hoffmann',
      'Jonas Richter',
      'Nina Neumann',
      'Mia Weber',
    ])
    expect(result.notes).toEqual([
      'Funktionsblock „Zinsen“: Wegen Teilzeit sind mehr Köpfe als FTE betroffen – 6 Personen (4,0 FTE) kommen in den Pool.',
    ])
  })
})

describe('TSA im TOM (Übergangsdienstleistungsvertrag)', () => {
  // Block „Abwicklung“: vier Stellen A1 bis A4 = 4,0 FTE neben der Führung L1.
  const ORG = tree(`
ID;Name;Titel;Standort;Grade;Abteilung;Manager-ID;Personalnummer;FTE
L1;Lena;Gruppenleitung;FRA;12;Betrieb;;p1;
A1;Anton;Sachbearbeiter Abwicklung;FRA;9;;L1;p2;
A2;Berta;Sachbearbeiterin Abwicklung;FRA;9;;L1;p3;
A3;Cäsar;Sachbearbeiter Abwicklung;FRA;9;;L1;p4;
A4;Dora;Sachbearbeiterin Abwicklung;FRA;9;;L1;p5;
`)
  const [lead, abwicklung] = reverseEngineerTom(ORG)
  const plan = (change: Partial<TomCapability>): TomCapability[] => [lead, { ...abwicklung, ...change }]
  /** Je 1,0 FTE Verbleib, TSA, Übergang und Abbau: 4,0 FTE im IST */
  const SPLIT = { sollKeepFte: 1, tsaFte: 1, sollTransferFte: 1, sollCutFte: 1 }
  const TSA_NOTE = (fte: string, months: string) =>
    `Funktionsblock „Abwicklung“: ${fte} FTE sind nur für die Dauer des TSA gebunden (bis Monat ${months}); ` +
    'danach droht ungenutzte Kapazität (Stranded Capacity).'

  it('bilanziert je Funktionsblock IST = Verbleib + TSA + Übergang + Abbau', () => {
    expect(capabilityDifference({ ...abwicklung, ...SPLIT })).toBe(0)
    expect(capabilityDifference({ ...abwicklung, sollKeepFte: 2, tsaFte: 1 })).toBe(1)
    expect(capabilityDifference({ ...abwicklung, sollKeepFte: 3, tsaFte: 2 })).toBe(-1)
    expect(capabilityDifference({ ...abwicklung, sollKeepFte: 4 })).toBe(0)
    // Ein Aufbau ist neue Kapazität und nicht Teil des IST.
    expect(capabilityDifference({ ...abwicklung, ...SPLIT, sollNewFte: 2 })).toBe(0)
    // Hundertstel: 0,1 + 0,2 = 0,3
    expect(capabilityDifference({ ...abwicklung, istFte: 0.3, sollKeepFte: 0.1, tsaFte: 0.2 })).toBe(0)
    expect(summarizeTom(plan({ sollKeepFte: 2, tsaFte: 1 })).unbalancedIds).toEqual([abwicklung.id])
    expect(summarizeTom(plan(SPLIT)).unbalancedIds).toEqual([])
  })

  it('ändert bei Verbleib plus TSA gleich dem IST nichts: unverändert, solange nichts übergeht oder wegfällt', () => {
    expect(isCapabilityChanged({ ...abwicklung, sollKeepFte: 2, tsaFte: 2 })).toBe(false)
    expect(isCapabilityChanged({ ...abwicklung, sollKeepFte: 2, tsaFte: 2, sollNewFte: 1 })).toBe(false)
    // Ohne das TSA wäre derselbe Verbleib eine Verkleinerung (wie bisher).
    expect(isCapabilityChanged({ ...abwicklung, sollKeepFte: 2 })).toBe(true)
    expect(isCapabilityChanged({ ...abwicklung, sollKeepFte: 1, tsaFte: 2 })).toBe(true)
    expect(isCapabilityChanged({ ...abwicklung, sollKeepFte: 3, tsaFte: 0.5, sollTransferFte: 0.5 })).toBe(true)
    expect(isCapabilityChanged({ ...abwicklung, sollKeepFte: 3, tsaFte: 0.5, sollCutFte: 0.5 })).toBe(true)
  })

  it('führt in der FTE-Bilanz die TSA-Kapazität aus und rechnet sie zum Stellenvolumen der Bank SE', () => {
    expect(summarizeTom(plan({ sollKeepFte: 1, tsaFte: 1.5, sollTransferFte: 1.5 }))).toEqual({
      istFte: 5,
      keepFte: 2,
      tsaFte: 1.5,
      transferFte: 1.5,
      cutFte: 0,
      newFte: 0,
      sollFte: 3.5,
      differenceFte: 0,
      unbalancedIds: [],
      socialPlanAlert: true,
    })
    // Verbleib und TSA gleich dem IST: kein Anlass für Betriebsänderung oder Sozialplan; weniger Volumen schon.
    expect(summarizeTom(plan({ sollKeepFte: 2, tsaFte: 2 }))).toMatchObject({ sollFte: 5, socialPlanAlert: false })
    expect(summarizeTom(plan({ sollKeepFte: 1, tsaFte: 2 }))).toMatchObject({ sollFte: 4, socialPlanAlert: true })
    expect(summarizeTom(plan({ sollKeepFte: 2, tsaFte: 2, sollNewFte: 1.5 })).sollFte).toBe(6.5)
  })

  it('schreibt ohne TSA keine Angabe `tsaFte` in die Bilanz und in die abgeleiteten Funktionsblöcke', () => {
    expect(summarizeTom(plan({}))).not.toHaveProperty('tsaFte')
    expect(summarizeTom(plan({ tsaFte: 0 }))).not.toHaveProperty('tsaFte')
    expect(summarizeTom(SAMPLE_TOM)).not.toHaveProperty('tsaFte')
    for (const capability of [...reverseEngineerTom(ORG), newCapability([])]) {
      expect(Object.keys(capability).filter((key) => ['tsaFte', 'tsaDurationMonths', 'operationalDemandFte'].includes(key))).toEqual([])
    }
  })

  it('hängt die TSA-Kapazität an den Stand des Funktionsblocks, vor einen Aufbau', () => {
    expect(capabilityBalance({ ...abwicklung, sollKeepFte: 2, tsaFte: 2 })).toEqual({ status: 'balanced', label: '✓ Ausgeglichen · TSA 2,0 FTE' })
    expect(capabilityBalance({ ...abwicklung, sollKeepFte: 2, tsaFte: 2, sollNewFte: 0.5 }).label).toBe(
      '✓ Ausgeglichen · TSA 2,0 FTE · +0,5 FTE Aufbau',
    )
    expect(capabilityBalance({ ...abwicklung, sollKeepFte: 1, tsaFte: 2, sollTransferFte: 1 })).toEqual({
      status: 'transfer',
      label: '⇄ 1,0 FTE Übergang § 613a · TSA 2,0 FTE',
    })
    expect(capabilityBalance({ ...abwicklung, ...SPLIT })).toEqual({ status: 'cut', label: '⚠ −1,0 FTE Abbau · TSA 1,0 FTE' })
    expect(capabilityBalance({ ...abwicklung, sollKeepFte: 2, tsaFte: 1 })).toEqual({
      status: 'mismatch',
      label: '⚡ Unstimmige Summe (1,0 FTE offen) · TSA 1,0 FTE',
    })
    // Ohne TSA unverändert, auch bei `tsaFte: 0`.
    expect(capabilityBalance({ ...abwicklung, tsaFte: 0 }).label).toBe('✓ Ausgeglichen')
  })

  it('rechnet im Sozialplan-Hinweis die TSA-Kapazität zum Verbleib und nennt ihren befristeten Anteil', () => {
    expect(tomAlertText(summarizeTom(plan({ sollKeepFte: 1, tsaFte: 1.5, sollTransferFte: 1.5 })))).toBe(
      'Betriebsänderung / Sozialplan prüfen (§§ 111, 112 BetrVG, § 95 Auswahlrichtlinien): Den 5,0 IST-FTE stehen nur 3,5 Verbleib-FTE ' +
        'in Bank SE gegenüber (0,0 Abbau, 1,5 Übergang § 613a). Ein erzwungenes Bewerbungsverfahren ersetzt keine Sozialauswahl ' +
        '(§ 1 Abs. 3 KSchG). Von den Verbleib-FTE sind 1,5 FTE nur befristet für das TSA gebunden; danach entfällt der Bedarf ' +
        '(Stranded Capacity).',
    )
    // Ohne Anlass bleibt es beim fehlenden Hinweis, auch wenn es TSA gibt.
    expect(tomAlertText(summarizeTom(plan({ sollKeepFte: 2, tsaFte: 2 })))).toBeNull()
  })

  it('ordnet die TSA-Stellen wie den Verbleib zu: Übergang und Abbau folgen erst danach', () => {
    const withTsa = plan(SPLIT)
    const sets = capabilityPositionSets(ORG, withTsa)
    expect([...sets.transfer]).toEqual(['A3'])
    expect([...sets.cut]).toEqual(['A4'])
    // Dieselbe Zuordnung wie 2,0 FTE Verbleib ohne TSA.
    expect(capabilityPositionSets(ORG, plan({ sollKeepFte: 2, sollTransferFte: 1, sollCutFte: 1 }))).toEqual(sets)
    expect(capabilityHeads(ORG, withTsa).get(abwicklung.id)).toEqual({ istHeads: 4, cutHeads: 1, transferHeads: 1, headsExceedFte: false })
  })

  it('lässt bei „Bestand vorläufig fortschreiben“ die TSA-Personen sitzen und nennt den Zeitraum im Hinweis', () => {
    const result = applyTomToSoll(ORG, plan(SPLIT), { mode: 'preserve' })
    expect(ids(result.soll)).toEqual(['L1', 'A1', 'A2'])
    expect(result.sollPool.map((person) => [person.oldNodeId, person.transfer === true])).toEqual([
      ['A3', true],
      ['A4', false],
    ])
    expect(result.newVacancyIds).toEqual([])
    expect(result.notes).toEqual([TSA_NOTE('1,0', '36')])
    // Das Stellenvolumen der Bank SE im SOLL ist Verbleib + TSA.
    expect(fteSum(result.soll)).toBe(summarizeTom(plan(SPLIT)).sollFte)
  })

  it('nimmt für den Hinweis die eigene Laufzeit des Blocks, sonst die des Szenarios, sonst 36 Monate', () => {
    const notes = (change: Partial<TomCapability>, tsaMonths?: number) =>
      applyTomToSoll(ORG, plan({ ...SPLIT, ...change }), { mode: 'preserve', tsaMonths }).notes
    expect(notes({}, 24)).toEqual([TSA_NOTE('1,0', '24')])
    expect(notes({ tsaDurationMonths: 12 }, 24)).toEqual([TSA_NOTE('1,0', '12')])
    expect(notes({}, 0)).toEqual([TSA_NOTE('1,0', '36')])
  })

  it('legt Vakanzen für Verbleib, TSA und Aufbau an und rundet auf ganze Stellen einschließlich TSA', () => {
    const grown = applyTomToSoll(ORG, plan({ ...SPLIT, sollNewFte: 1 }), { mode: 'preserve' })
    // Besetzt sind zwei Stellen (Verbleib und TSA); geplant sind drei: eine neue Vakanz.
    expect(grown.newVacancyIds).toEqual(['A5'])
    expect(fteSum(grown.soll)).toBe(4)

    const rounded = applyTomToSoll(ORG, plan({ sollKeepFte: 1, tsaFte: 1.5, sollTransferFte: 1.5 }), { mode: 'preserve' })
    expect(ids(rounded.soll)).toEqual(['L1', 'A1', 'A2', 'A3'])
    expect(rounded.notes).toEqual([
      'Funktionsblock „Abwicklung“: Auf ganze Stellen gerundet – 3,0 statt 2,5 FTE Verbleib einschließlich TSA.',
      TSA_NOTE('1,5', '36'),
    ])
  })

  it('affectedToPool: Verbleib plus TSA gleich dem IST lässt alle Personen sitzen und meldet nur das TSA', () => {
    const result = applyTomToSoll(ORG, plan({ sollKeepFte: 2, tsaFte: 2 }), { mode: 'affectedToPool' })
    expect(ids(result.soll)).toEqual(['L1', 'A1', 'A2', 'A3', 'A4'])
    expect(flattenTree(result.soll).every((node) => node.name !== '')).toBe(true)
    expect(result.sollPool).toEqual([])
    expect(result.vacatedIds).toEqual([])
    expect(result.notes).toEqual([
      'Kein Funktionsblock mit Personen wird verkleinert, geteilt oder übergeben: Alle Personen bleiben auf ihren Stellen.',
      TSA_NOTE('2,0', '36'),
    ])
  })

  it('affectedToPool: Ein veränderter Block bleibt mit Verbleib und TSA als Vakanz stehen; die Beschreibung nennt das TSA', () => {
    const result = applyTomToSoll(ORG, plan(SPLIT), { mode: 'affectedToPool' })
    expect(result.vacatedIds).toEqual(['A1', 'A2'])
    expect(ids(result.soll)).toEqual(['L1', 'A1', 'A2'])
    expect(result.sollPool.map((person) => person.oldNodeId)).toEqual(['A1', 'A2', 'A3', 'A4'])
    expect(result.sollPool[0].note).toBe(
      'Funktionsblock „Abwicklung“ laut SOLL-TOM verändert (Verbleib 1,0 von 4,0 FTE, TSA 1,0 FTE, Übergang § 613a 1,0 FTE, Abbau 1,0 FTE): ' +
        'neutral im Pool, keine Vorauswahl – die Zuordnung steht aus (§ 95 BetrVG, § 1 Abs. 3 KSchG).',
    )
  })

  it('Tabula Rasa: Verbleib und TSA bleiben als Vakanzen stehen, Übergang und Abbau entfallen', () => {
    const result = applyTomToSoll(ORG, plan(SPLIT), { mode: 'tabulaRasa' })
    expect(result.vacatedIds).toEqual(['A1', 'A2'])
    expect(ids(result.soll)).toEqual(['L1', 'A1', 'A2'])
    expect(result.sollPool.map((person) => person.oldNodeId)).toEqual(['A1', 'A2', 'A3', 'A4'])
  })

  it('ändert für Funktionsblöcke ohne TSA nichts: dieselbe Überführung mit und ohne `tsaFte: 0`', () => {
    for (const mode of ['affectedToPool', 'preserve', 'tabulaRasa'] as const) {
      const base = plan({ sollKeepFte: 2, sollTransferFte: 1, sollCutFte: 1 })
      expect(applyTomToSoll(ORG, plan({ sollKeepFte: 2, sollTransferFte: 1, sollCutFte: 1, tsaFte: 0 }), { mode })).toEqual(
        applyTomToSoll(ORG, base, { mode }),
      )
    }
  })
})

describe('updateCapability: TSA, Laufzeit und Mindestbedarf', () => {
  const [lead, block] = reverseEngineerTom(
    tree(`
ID;Name;Titel;Standort;Grade;Abteilung;Manager-ID;Personalnummer;FTE
L1;Lena;Gruppenleitung;FRA;12;Betrieb;;p1;
A1;Anton;Sachbearbeiter Abwicklung;FRA;9;;L1;p2;
`),
  )
  const base = [lead, block]
  const edit = (capabilities: readonly TomCapability[], change: TomCapabilityEdit) => updateCapability(capabilities, block.id, change)
  const filled = edit(base, { tsaFte: 2, tsaDurationMonths: 24, operationalDemandFte: 3 })
  const KEYS = ['tsaFte', 'tsaDurationMonths', 'operationalDemandFte']
  const keysOf = (capabilities: readonly TomCapability[]) => Object.keys(capabilities[1]).filter((key) => KEYS.includes(key))

  it('speichert die drei Angaben und ändert nur den benannten Funktionsblock', () => {
    expect(filled).not.toBe(base)
    expect(filled[1]).toMatchObject({ tsaFte: 2, tsaDurationMonths: 24, operationalDemandFte: 3 })
    expect(filled[0]).toBe(lead)
    expect(keysOf(base)).toEqual([])
  })

  it('rundet TSA-FTE und Mindestbedarf auf Hundertstel', () => {
    expect(edit(base, { tsaFte: 1.234, operationalDemandFte: 2.678 })[1]).toMatchObject({ tsaFte: 1.23, operationalDemandFte: 2.68 })
    expect(edit(base, { tsaFte: 0.1 + 0.2 })[1].tsaFte).toBe(0.3)
  })

  it('entfernt TSA-FTE bei 0, negativ, NaN, ohne Wert und bei einem Wert, der auf 0 rundet; der Schlüssel fehlt dann', () => {
    for (const tsaFte of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, undefined, 0.004]) {
      const cleared = edit(filled, { tsaFte })
      expect(cleared[1], String(tsaFte)).not.toHaveProperty('tsaFte')
      expect(cleared[1]).toMatchObject({ tsaDurationMonths: 24, operationalDemandFte: 3 })
    }
  })

  it('verlangt als Laufzeit ganze Monate von 1 bis 120, sonst entfällt die Angabe', () => {
    expect([1, 24, 120].map((tsaDurationMonths) => edit(base, { tsaDurationMonths })[1].tsaDurationMonths)).toEqual([1, 24, 120])
    for (const tsaDurationMonths of [0, -12, 1.5, 121, Number.NaN, undefined]) {
      expect(edit(filled, { tsaDurationMonths })[1], String(tsaDurationMonths)).not.toHaveProperty('tsaDurationMonths')
    }
  })

  it('erfasst den Mindestbedarf ab 0 (0 ist eine gültige Erfassung) und entfernt negative und fehlende Angaben', () => {
    expect(edit(base, { operationalDemandFte: 0 })[1]).toHaveProperty('operationalDemandFte', 0)
    expect(Object.is(edit(base, { operationalDemandFte: -0 })[1].operationalDemandFte, 0)).toBe(true)
    for (const operationalDemandFte of [-0.5, Number.NaN, undefined]) {
      expect(edit(filled, { operationalDemandFte })[1], String(operationalDemandFte)).not.toHaveProperty('operationalDemandFte')
    }
  })

  it('lässt „fehlt“ und „geleert“ als gleich gelten: keine leere Änderung für „Rückgängig“', () => {
    expect(edit(base, { tsaFte: undefined })).toBe(base)
    expect(edit(base, { tsaFte: 0, tsaDurationMonths: 0, operationalDemandFte: -1 })).toBe(base)
    expect(edit(base, { tsaFte: Number.NaN, operationalDemandFte: undefined })).toBe(base)
    expect(edit(filled, { tsaFte: 2, tsaDurationMonths: 24, operationalDemandFte: 3 })).toBe(filled)
    // Auf denselben gespeicherten Wert gerundet
    expect(edit(filled, { tsaFte: 2.001 })).toBe(filled)
    expect(edit(filled, { tsaFte: 3 })).not.toBe(filled)
    expect(edit(filled, { tsaDurationMonths: 36 })[1]).toMatchObject({ tsaDurationMonths: 36 })
  })

  it('ändert die übrigen Angaben wie bisher, auch zusammen mit den neuen', () => {
    const changed = edit(base, { sollKeepFte: 0.5, tsaFte: 0.5, rationale: 'TSA-Block' })
    expect(changed[1]).toMatchObject({ sollKeepFte: 0.5, tsaFte: 0.5, rationale: 'TSA-Block', istFte: block.istFte })
    expect(edit(base, { sollKeepFte: block.sollKeepFte })).toBe(base)
    expect(updateCapability(base, 'CAP99', { tsaFte: 1 })).toBe(base)
  })
})
