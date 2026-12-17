import { describe, expect, it } from 'vitest'
import type { DiffFinding, OrgTree, PoolPerson, PositionOccupant } from '../types.ts'
import {
  BR_LOCATIONS,
  CONTINUED_EMPLOYMENT_TITLE,
  addMonthsIso,
  analyzeDiff,
  checkContinuedEmployment,
  continuedEmploymentTitle,
  countStaffReduction,
  daysBetweenIso,
  displayName,
  findPersonPosition,
  groupFindingsByNode,
  isBrLocation,
  isConsentFinding,
  isKnownLocation,
  isObsLocation,
  isSamePerson,
  isVacant,
  isVacantName,
  normalizeLocation,
  normalizePersonnelNumber,
} from './betrvg.ts'
import { releasePerson, type PlanState, type ReleaseMode } from './pool.ts'
import { parseQuickInput } from './quickInput.ts'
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
  P004; David; Referent; FRA; 10
  P005; Greta; Head of Client Services; PAR; 12; Client Services
    P006; Hugo; Analyst; PAR; 8
`)

const VACANT: NodeAttributes = {
  name: '',
  title: 'Sachbearbeiter/in',
  grade: 9,
  location: 'FRA',
  department: '',
  isInternal: true,
}

function findingsFor(soll: OrgTree, nodeId: string): DiffFinding[] {
  return analyzeDiff(IST, soll).findings.filter((finding) => finding.nodeId === nodeId)
}

describe('isVacant', () => {
  const vacant = (name: string, personnelNumber?: string) => isVacant({ name, personnelNumber })

  it('erkennt leere Namen und Vakanz-Kennzeichnungen', () => {
    for (const name of ['', '  ', 'vakant', 'N.N.', 'n n', 'TBD', 'unbesetzt', '-']) {
      expect(vacant(name)).toBe(true)
      expect(isVacantName(name)).toBe(true)
    }
    expect(isVacantName('Emil Probe')).toBe(false)
  })

  it('lässt Name oder Personalnummer die Stelle belegen; die Kennzeichnung hat Vorrang', () => {
    expect(vacant('Emil Probe')).toBe(false) // Personalnummern sind optional
    expect(vacant('', 'b10003')).toBe(false) // Personalnummer allein belegt die Stelle
    expect(vacant('', '  ')).toBe(true)
    expect(vacant('N.N.', 'b10003')).toBe(true)
  })

  it('zeigt den Namen, ersatzweise die Personalnummer, und bei Vakanz nichts', () => {
    expect(displayName({ name: ' Emil Probe ', personnelNumber: 'b10003' })).toBe('Emil Probe')
    expect(displayName({ name: '', personnelNumber: ' b10003 ' })).toBe('b10003')
    expect(displayName({ name: 'N.N.', personnelNumber: 'b10003' })).toBe('')
  })

  it('vergleicht Personalnummern ohne Leerraum und Groß-/Kleinschreibung', () => {
    expect(normalizePersonnelNumber(' b10003 ')).toBe('B10003')
    expect(normalizePersonnelNumber(undefined)).toBe('')
  })
})

describe('normalizeLocation', () => {
  it('ordnet Klarnamen und Schreibweisen dem Kürzel zu und lässt Kürzel unverändert', () => {
    const cases: [string, string][] = [
      ['Frankfurt', 'FRA'],
      ['Frankfurt am Main', 'FRA'],
      ['Frankfurt a. M.', 'FRA'],
      ['FFM', 'FRA'],
      ['Düsseldorf', 'DUS'],
      ['duesseldorf', 'DUS'],
      ['Hamburg', 'HAM'],
      ['Essen', 'ESS'],
      ['Hannover', 'HAN'],
      ['Hanover', 'HAN'],
      ['Münster', 'MUE'],
      ['Muenster', 'MUE'],
      ['Munster', 'MUE'],
      ['Bremen', 'BRE'],
      ['Rottweil', 'ROT'],
      ['Saarbrücken', 'SBR'],
      ['Saarbruecken', 'SBR'],
      ['Paris', 'PAR'],
      ['Extern', 'EXT'],
      [' fra ', 'FRA'],
      ['SBR', 'SBR'],
      ['ROT', 'ROT'],
    ]
    for (const [input, code] of cases) expect(normalizeLocation(input), input).toBe(code)
  })

  it('belässt unbekannte Standorte in Großbuchstaben und führt sie als unbekannt', () => {
    expect(normalizeLocation('Frankfurt (Oder)')).toBe('FRANKFURT (ODER)')
    expect(isKnownLocation('Berlin')).toBe(false)
    for (const known of ['Düsseldorf', 'Hamburg', 'Rottweil', 'Saarbrücken', 'TUN']) {
      expect(isKnownLocation(known), known).toBe(true)
    }
  })

  it('ordnet englische, französische und weitere Schreibweisen dem Kürzel zu', () => {
    const cases: [string, string][] = [
      ['Francfort', 'FRA'],
      ['Francfort-sur-le-Main', 'FRA'],
      ['francfort sur le main', 'FRA'],
      ['Frankfurt/Main', 'FRA'],
      ['Dusseldorf', 'DUS'],
      ['Hambourg', 'HAM'],
      ['Hanovre', 'HAN'],
      ['Brême', 'BRE'],
      ['BRÊME', 'BRE'],
      ['Breme', 'BRE'],
      ['Sarrebruck', 'SBR'],
      ['Saarbrucken', 'SBR'],
      ['Tunis', 'TUN'],
      ['Tunisie', 'TUN'],
      ['Tunisia', 'TUN'],
      ['External', 'EXT'],
      ['Externe', 'EXT'],
      ['Extern', 'EXT'],
      ['Rottweil', 'ROT'],
      ['Essen', 'ESS'],
      ['Paris', 'PAR'],
      // Umlaut als Buchstabe mit Trema (zerlegt eingegeben, z. B. aus einer macOS-Datei)
      ['Du\u0308sseldorf', 'DUS'],
      ['Mu\u0308nster', 'MUE'],
    ]
    for (const [input, code] of cases) expect(normalizeLocation(input), input).toBe(code)
  })

  it('wertet die neuen Schreibweisen wie die Klarnamen: Zuständigkeit des Betriebsrats, OBS, bekannt', () => {
    for (const place of ['Francfort', 'Hambourg', 'Hanovre', 'Brême', 'Hanover', 'Munster']) {
      expect(isKnownLocation(place), place).toBe(true)
      expect(isBrLocation(place), place).toBe(true)
    }
    expect(isObsLocation('Sarrebruck')).toBe(true)
    expect(isBrLocation('Sarrebruck')).toBe(false)
    for (const place of ['Tunisie', 'Tunisia', 'Externe']) {
      expect(isKnownLocation(place), place).toBe(true)
      expect(isBrLocation(place), place).toBe(false)
    }
    // Ähnliche Namen bleiben unbekannt.
    for (const place of ['Frankfurt (Oder)', 'Hambourgeois', 'Tunisienne', 'Bremerhaven']) expect(isKnownLocation(place), place).toBe(false)
  })
})

describe('BR-Zuständigkeit nach Standort', () => {
  it('umfasst genau die acht Standorte des Wahlausschreibens 2026', () => {
    expect([...BR_LOCATIONS]).toEqual(['FRA', 'DUS', 'HAM', 'ESS', 'HAN', 'MUE', 'BRE', 'ROT'])
    for (const location of ['Frankfurt', 'DUS', 'Hamburg', 'Essen', 'Hannover', 'Münster', 'Bremen', 'Rottweil']) {
      expect(isBrLocation(location), location).toBe(true)
    }
  })

  it('schließt Saarbrücken (OBS) und alle übrigen Standorte aus', () => {
    for (const location of ['SBR', 'Saarbrücken', 'Paris', 'TUN', 'EXT', 'Berlin', '']) {
      expect(isBrLocation(location), location).toBe(false)
    }
  })

  it('erkennt den OBS-Standort unabhängig von der Schreibweise', () => {
    expect(isObsLocation('SBR')).toBe(true)
    expect(isObsLocation(' Saarbrücken ')).toBe(true)
    expect(isObsLocation('Saarbruecken')).toBe(true)
    expect(isObsLocation('FRA')).toBe(false)
    expect(isObsLocation('')).toBe(false)
  })

  it('wertet Änderungen in Saarbrücken im Vergleich als außerhalb der Zuständigkeit', () => {
    const ist = tree(['P001; Anna; Bereichsleitung; FRA; 14', '  P002; Gregor; Referent; Saarbrücken; 10'].join('\n'))
    const soll = updateNode(ist, 'P002', { grade: 11 })
    expect(analyzeDiff(ist, soll).findings).toMatchObject([
      { nodeId: 'P002', kind: 'HOEHERGRUPPIERUNG', brRelevant: false },
    ])
    // Dieselbe Änderung an einem der übrigen Standorte des Betriebsrats ist zuständigkeitsrelevant.
    const hamburg = tree(['P001; Anna; Bereichsleitung; FRA; 14', '  P002; Gregor; Referent; Hamburg; 10'].join('\n'))
    expect(analyzeDiff(hamburg, updateNode(hamburg, 'P002', { grade: 11 })).findings).toMatchObject([
      { nodeId: 'P002', kind: 'HOEHERGRUPPIERUNG', brRelevant: true },
    ])
  })
})

describe('analyzeDiff', () => {
  it('meldet nichts, wenn SOLL dem IST entspricht', () => {
    expect(analyzeDiff(IST, structuredClone(IST)).findings).toEqual([])
  })

  it('erkennt beim Umhängen eine Versetzung mit Führungs- und Abteilungswechsel', () => {
    expect(findingsFor(moveNode(IST, 'P004', 'P002'), 'P004')).toEqual([
      {
        kind: 'VERSETZUNG_99',
        nodeId: 'P004',
        brRelevant: true,
        reasons: ['MANAGER_WECHSEL', 'ABTEILUNGS_WECHSEL'],
        oldManagerId: 'P001',
        newManagerId: 'P002',
        oldDepartment: 'PWM',
        newDepartment: 'Ordering',
        oldLocation: 'FRA',
        newLocation: 'FRA',
      },
    ])
  })

  it('lässt eine Einheit beim Umhängen ihrer Leitung bestehen und meldet deren Team nicht', () => {
    const soll = moveNode(IST, 'P002', 'P005')
    expect(findingsFor(soll, 'P002')).toMatchObject([{ kind: 'VERSETZUNG_99', reasons: ['MANAGER_WECHSEL'] }])
    expect(findingsFor(soll, 'P003')).toEqual([])
  })

  it('meldet die Umbenennung einer Einheit als Abteilungswechsel für alle, die sie erben', () => {
    const soll = updateNode(IST, 'P002', { department: 'Business Services' })
    for (const nodeId of ['P002', 'P003']) {
      expect(findingsFor(soll, nodeId)).toMatchObject([
        { kind: 'VERSETZUNG_99', reasons: ['ABTEILUNGS_WECHSEL'], newDepartment: 'Business Services' },
      ])
    }
  })

  it('leitet die BR-Zuständigkeit aus altem oder neuem Standort ab', () => {
    const leavesJurisdiction = findingsFor(updateNode(IST, 'P004', { location: 'PAR' }), 'P004')
    expect(leavesJurisdiction).toMatchObject([
      { kind: 'VERSETZUNG_99', reasons: ['STANDORT_WECHSEL'], brRelevant: true },
    ])

    const outsideJurisdiction = findingsFor(updateNode(IST, 'P006', { location: 'TUN' }), 'P006')
    expect(outsideJurisdiction).toMatchObject([
      { kind: 'VERSETZUNG_99', reasons: ['STANDORT_WECHSEL'], brRelevant: false },
    ])
  })

  it('unterscheidet Höher-, Rück- und unbestimmte Eingruppierung', () => {
    const kindFor = (grade: number | null) => findingsFor(updateNode(IST, 'P004', { grade }), 'P004')[0]?.kind
    expect(kindFor(11)).toBe('HOEHERGRUPPIERUNG')
    expect(kindFor(9)).toBe('RUECKGRUPPIERUNG')
    expect(kindFor(null)).toBe('EINGRUPPIERUNG')
  })

  it('meldet neue vakante Stellen nach § 93 und neue besetzte Stellen als Zugang', () => {
    const vacant = findingsFor(addNode(IST, 'P002', 'P007', VACANT), 'P007')
    expect(vacant).toMatchObject([{ kind: 'NEUE_STELLE_93', origin: 'NEU', brRelevant: true }])

    const filled = findingsFor(addNode(IST, 'P002', 'P007', { ...VACANT, name: 'Emil' }), 'P007')
    expect(filled).toMatchObject([{ kind: 'ZUGANG_99', isNewPosition: true, personName: 'Emil' }])
  })

  it('meldet eine Führungsspanne erst ab dem neunten direkten Mitarbeitenden', () => {
    let soll = IST
    for (let index = 0; index < 7; index++) soll = addNode(soll, 'P002', `N${index}`, { ...VACANT, name: `Person ${index}` })
    expect(findingsFor(soll, 'P002')).toEqual([])

    soll = addNode(soll, 'P002', 'N7', { ...VACANT, name: 'Person 7' })
    expect(findingsFor(soll, 'P002')).toMatchObject([
      { kind: 'FUEHRUNGSSPANNE', directReports: 9, previousDirectReports: 1 },
    ])
  })

  it('meldet entfallene Stellen und die Folgen für das bisherige Team', () => {
    const soll = removeNode(IST, 'P002')
    expect(findingsFor(soll, 'P002')).toMatchObject([{ kind: 'WEGFALL', positionRemoved: true, personName: 'Bernd' }])
    expect(findingsFor(soll, 'P003')).toMatchObject([
      {
        kind: 'VERSETZUNG_99',
        reasons: ['MANAGER_WECHSEL', 'ABTEILUNGS_WECHSEL'],
        newManagerId: 'P001',
        newDepartment: 'PWM',
      },
    ])
  })

  it('behandelt einen Wechsel der Besetzung als Wegfall und Zugang statt als Versetzung', () => {
    const vacated = updateNode(moveNode(IST, 'P004', 'P002'), 'P004', { name: '' })
    expect(findingsFor(vacated, 'P004').map((finding) => finding.kind)).toEqual(['WEGFALL', 'NEUE_STELLE_93'])

    const replaced = updateNode(moveNode(IST, 'P004', 'P002'), 'P004', { name: 'Emil' })
    expect(findingsFor(replaced, 'P004').map((finding) => finding.kind)).toEqual(['WEGFALL', 'ZUGANG_99'])
  })
})

describe('analyzeDiff: Personen über Stellen hinweg', () => {
  /** Stand nach der Ausschreibung: P012 ist als Planstelle vakant, Emil (G9) sitzt noch auf P005. */
  const STAFFING = `
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Head of Ordering; FRA; 12; Ordering
    P003; Carla; Sachbearbeiterin; FRA; 9
    P012; N.N.; Senior Analyst; FRA; 11
  P004; David; Referent; FRA; 10
  P005; Emil Probe; Sachbearbeiter; FRA; 9
`
  const withNumbers = (base: OrgTree) =>
    ['P003:b3', 'P004:b4', 'P005:b10003'].reduce((current, entry) => {
      const [id, personnelNumber] = entry.split(':')
      return updateNode(current, id, { personnelNumber })
    }, base)
  const vacate = (base: OrgTree, id: string) => updateNode(base, id, { name: '', personnelNumber: undefined })
  const fill = (base: OrgTree, id: string, name: string, personnelNumber?: string) =>
    updateNode(base, id, { name, personnelNumber })
  const kindsFor = (ist: OrgTree, soll: OrgTree, nodeId: string) =>
    analyzeDiff(ist, soll)
      .findings.filter((finding) => finding.nodeId === nodeId)
      .map((finding) => finding.kind)
  const findingsIn = (ist: OrgTree, soll: OrgTree, nodeId: string) =>
    analyzeDiff(ist, soll).findings.filter((finding) => finding.nodeId === nodeId)

  it('wertet den Wechsel einer Personalnummer auf eine andere Stelle als Versetzung mit Höhergruppierung', () => {
    const ist = withNumbers(tree(STAFFING))
    const soll = fill(vacate(ist, 'P005'), 'P012', 'Emil Probe', 'b10003')

    expect(findingsIn(ist, soll, 'P012')).toMatchObject([
      {
        kind: 'VERSETZUNG_99',
        brRelevant: true,
        reasons: ['STELLEN_WECHSEL', 'MANAGER_WECHSEL', 'ABTEILUNGS_WECHSEL'],
        fromNodeId: 'P005',
        oldManagerId: 'P001',
        newManagerId: 'P002',
        oldDepartment: 'PWM',
        newDepartment: 'Ordering',
      },
      { kind: 'HOEHERGRUPPIERUNG', oldGrade: 9, newGrade: 11 },
    ])
    // Die frei gewordene Stelle ist eine Nachbesetzung (§ 93); die Person fällt weder weg noch kommt sie hinzu.
    expect(findingsIn(ist, soll, 'P005')).toMatchObject([
      { kind: 'NEUE_STELLE_93', origin: 'FREI_GEWORDEN', previousPersonName: 'Emil Probe', movedToNodeId: 'P012' },
    ])
    expect(analyzeDiff(ist, soll).findings.map((finding) => finding.kind)).not.toContain('ZUGANG_99')
    expect(analyzeDiff(ist, soll).findings.map((finding) => finding.kind)).not.toContain('WEGFALL')
  })

  it('ordnet ohne Personalnummern über den normalisierten Namen zu', () => {
    const ist = tree(STAFFING)
    const soll = fill(vacate(ist, 'P005'), 'P012', '  emil   PROBE ')

    expect(kindsFor(ist, soll, 'P012')).toEqual(['VERSETZUNG_99', 'HOEHERGRUPPIERUNG'])
    expect(kindsFor(ist, soll, 'P005')).toEqual(['NEUE_STELLE_93'])
  })

  it('wertet einen Wechsel auf eine Stelle mit unbekannter Person weiterhin als Wegfall und Zugang', () => {
    const ist = withNumbers(tree(STAFFING))
    const soll = fill(vacate(ist, 'P005'), 'P012', 'Sabine Neuzugang', 's99')

    expect(findingsIn(ist, soll, 'P012')).toMatchObject([
      { kind: 'ZUGANG_99', isNewPosition: false, personName: 'Sabine Neuzugang', previousPersonName: '' },
    ])
    expect(kindsFor(ist, soll, 'P005')).toEqual(['WEGFALL', 'NEUE_STELLE_93'])
  })

  it('hält gleichnamige Personen mit verschiedener Personalnummer auseinander', () => {
    const ist = updateNode(tree(STAFFING), 'P004', { name: 'Thomas Müller', personnelNumber: 'b1' })
    const soll = updateNode(ist, 'P004', { personnelNumber: 'b2' })
    expect(kindsFor(ist, soll, 'P004')).toEqual(['WEGFALL', 'ZUGANG_99'])
  })

  it('erkennt dieselbe Person an der Personalnummer, auch wenn sich Name oder Personalnummer-Pflege ändern', () => {
    const ist = withNumbers(tree(STAFFING))
    expect(kindsFor(ist, updateNode(ist, 'P004', { name: 'David Müller-Lüdenscheid' }), 'P004')).toEqual([])
    // Personalnummer erst im SOLL gepflegt oder dort wieder entfernt: dieselbe Person über den Namen
    expect(kindsFor(tree(STAFFING), updateNode(tree(STAFFING), 'P004', { personnelNumber: 'b4' }), 'P004')).toEqual([])
    expect(kindsFor(ist, updateNode(ist, 'P004', { personnelNumber: undefined }), 'P004')).toEqual([])
  })

  it('lässt eine Personalnummer ohne Namen die Stelle belegen', () => {
    const ist = updateNode(tree(STAFFING), 'P004', { name: '', personnelNumber: 'b4' })
    expect(kindsFor(ist, structuredClone(ist), 'P004')).toEqual([])
    expect(kindsFor(ist, moveNode(ist, 'P004', 'P002'), 'P004')).toEqual(['VERSETZUNG_99'])
  })

  it('erkennt einen Ringtausch zweier Personen als zwei Versetzungen mit Grade-Vergleich', () => {
    const ist = withNumbers(tree(STAFFING))
    let soll = vacate(vacate(ist, 'P003'), 'P004')
    soll = fill(fill(soll, 'P003', 'David', 'b4'), 'P004', 'Carla', 'b3')

    expect(findingsIn(ist, soll, 'P003')).toMatchObject([
      { kind: 'VERSETZUNG_99', fromNodeId: 'P004' },
      { kind: 'RUECKGRUPPIERUNG', oldGrade: 10, newGrade: 9 },
    ])
    expect(findingsIn(ist, soll, 'P004')).toMatchObject([
      { kind: 'VERSETZUNG_99', fromNodeId: 'P003' },
      { kind: 'HOEHERGRUPPIERUNG', oldGrade: 9, newGrade: 10 },
    ])
    expect(analyzeDiff(ist, soll).findings).toHaveLength(4)
  })

  it('führt eine entfallende Stelle mit wechselnder Person als Stellenwegfall mit Verweis', () => {
    const ist = withNumbers(tree(STAFFING))
    const soll = fill(removeNode(vacate(ist, 'P005'), 'P005'), 'P012', 'Emil Probe', 'b10003')

    expect(findingsIn(ist, soll, 'P005')).toMatchObject([
      { kind: 'WEGFALL', positionRemoved: true, personName: 'Emil Probe', movedToNodeId: 'P012' },
    ])
    expect(kindsFor(ist, soll, 'P012')).toEqual(['VERSETZUNG_99', 'HOEHERGRUPPIERUNG'])
  })

  it('erkennt den Wechsel auf eine neu geschaffene Stelle', () => {
    const ist = withNumbers(tree(STAFFING))
    const soll = addNode(vacate(ist, 'P005'), 'P002', 'P013', {
      name: 'Emil Probe',
      personnelNumber: 'b10003',
      title: 'Referent',
      grade: 10,
      location: 'FRA',
      department: '',
      isInternal: true,
    })
    expect(findingsIn(ist, soll, 'P013')).toMatchObject([
      { kind: 'VERSETZUNG_99', fromNodeId: 'P005' },
      { kind: 'HOEHERGRUPPIERUNG', oldGrade: 9, newGrade: 10 },
    ])
  })

  it('erkennt das Besetzen einer Vakanz über fillVacancy als Versetzung mit Nachbesetzung bzw. Stellenwegfall', () => {
    const ist = withNumbers(tree(STAFFING))

    expect(analyzeDiff(ist, fillVacancy(ist, 'P005', 'P012', { backfill: true })).findings).toMatchObject([
      { nodeId: 'P012', kind: 'VERSETZUNG_99', fromNodeId: 'P005' },
      { nodeId: 'P012', kind: 'HOEHERGRUPPIERUNG', oldGrade: 9, newGrade: 11 },
      { nodeId: 'P005', kind: 'NEUE_STELLE_93', origin: 'FREI_GEWORDEN', movedToNodeId: 'P012' },
    ])
    expect(analyzeDiff(ist, fillVacancy(ist, 'P005', 'P012', { backfill: false })).findings).toMatchObject([
      { nodeId: 'P012', kind: 'VERSETZUNG_99', fromNodeId: 'P005' },
      { nodeId: 'P012', kind: 'HOEHERGRUPPIERUNG', oldGrade: 9, newGrade: 11 },
      { nodeId: 'P005', kind: 'WEGFALL', positionRemoved: true, personName: 'Emil Probe', movedToNodeId: 'P012' },
    ])
  })

  it('fällt bei mehrdeutigen Namen auf die Stellen-ID zurück', () => {
    const ist = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Head of Ordering; FRA; 12; Ordering
    P003; Max Muster; Sachbearbeiter; FRA; 9
  P004; Max Muster; Referent; FRA; 10
`)
    expect(analyzeDiff(ist, moveNode(ist, 'P004', 'P002')).findings).toMatchObject([
      { kind: 'VERSETZUNG_99', nodeId: 'P004', reasons: ['MANAGER_WECHSEL', 'ABTEILUNGS_WECHSEL'] },
    ])
  })
})

describe('analyzeDiff: Personalunion, Führungsperson und Eingruppierung beim Wechsel in eine Leitung', () => {
  /** Ohne Grades und Personalnummern, wie im Organigramm einer Umorganisation oft der Fall */
  const ORG = tree(`
P001; Anna; Bereichsleitung; FRA; ; PWM
  P002; Bernd; Abteilungsleitung Ordering; FRA; ; Ordering
    P003; Carla; Sachbearbeiterin; FRA
    P004; David; Sachbearbeiter; FRA
  P005; Greta; Abteilungsleitung Service; FRA; ; Service
`)
  const GROUP_LEAD: NodeAttributes = { name: '', title: 'Gruppenleitung', grade: null, location: 'FRA', department: '', isInternal: true }
  const findingsIn = (ist: OrgTree, soll: OrgTree, nodeId: string) =>
    analyzeDiff(ist, soll).findings.filter((finding) => finding.nodeId === nodeId)

  it('wertet eine zusätzliche Stelle in Personalunion als Versetzung statt als Einstellung und den Unterbau nicht als Führungswechsel', () => {
    // Bernd übernimmt zusätzlich die neue Gruppenleitung P010; Carla und David hängen darunter und behalten ihre Führungsperson.
    const soll = moveNode(moveNode(addNode(ORG, 'P002', 'P010', { ...GROUP_LEAD, name: 'Bernd' }), 'P003', 'P010'), 'P004', 'P010')

    expect(analyzeDiff(ORG, soll).findings).toEqual([
      {
        kind: 'VERSETZUNG_99',
        nodeId: 'P010',
        brRelevant: true,
        reasons: ['PERSONALUNION'],
        concurrentNodeId: 'P002',
        byName: true,
        gradeUnknown: true,
        oldManagerId: 'P001',
        newManagerId: 'P002',
        oldDepartment: 'Ordering',
        newDepartment: 'Ordering',
        oldLocation: 'FRA',
        newLocation: 'FRA',
      },
    ])
  })

  it('meldet das Ende einer Personalunion als Hinweis ohne Verbleibsanfrage', () => {
    const ist = addNode(ORG, 'P002', 'P010', { ...GROUP_LEAD, name: 'Bernd' })

    const removed = analyzeDiff(ist, removeNode(ist, 'P010')).findings
    expect(removed).toEqual([
      {
        kind: 'WEGFALL',
        nodeId: 'P010',
        brRelevant: true,
        positionRemoved: true,
        personName: 'Bernd',
        remainsOnNodeId: 'P002',
        byName: true,
      },
    ])
    expect(countStaffReduction(removed, ist)).toBe(0)

    const vacated = updateNode(ist, 'P010', { name: '' })
    expect(findingsIn(ist, vacated, 'P010')).toMatchObject([
      { kind: 'WEGFALL', positionRemoved: false, personName: 'Bernd', remainsOnNodeId: 'P002', byName: true },
      { kind: 'NEUE_STELLE_93', origin: 'FREI_GEWORDEN', previousPersonName: 'Bernd', remainsOnNodeId: 'P002' },
    ])
    expect(countStaffReduction(analyzeDiff(ist, vacated).findings, ist)).toBe(0)
  })

  it('erkennt die Personalunion auch, wenn nur die bisherige Stelle die Personalnummer trägt', () => {
    const ist = updateNode(ORG, 'P002', { personnelNumber: 'b2' })

    expect(findingsIn(ist, addNode(ist, 'P002', 'P010', { ...GROUP_LEAD, name: 'Bernd' }), 'P010')).toMatchObject([
      { kind: 'VERSETZUNG_99', reasons: ['PERSONALUNION'], concurrentNodeId: 'P002', byName: true },
    ])
    // Eine andere Person gleichen Namens mit eigener Personalnummer kommt dagegen hinzu.
    const namesake = addNode(ist, 'P002', 'P010', { ...GROUP_LEAD, name: 'Bernd', personnelNumber: 'b9' })
    expect(findingsIn(ist, namesake, 'P010')).toMatchObject([{ kind: 'ZUGANG_99', personName: 'Bernd' }])
  })

  it('meldet eine neue Person auf derselben Stelle der Führungskraft als Prüfhinweis, nicht als Versetzung', () => {
    // Nachbesetzung: Dora übernimmt die Abteilungsleitung von Bernd.
    const soll = updateNode(ORG, 'P002', { name: 'Dora' })

    expect(findingsIn(ORG, soll, 'P003')).toEqual([
      {
        kind: 'STELLENAENDERUNG',
        nodeId: 'P003',
        brRelevant: true,
        oldTitle: 'Sachbearbeiterin',
        newTitle: 'Sachbearbeiterin',
        oldIsInternal: true,
        newIsInternal: true,
        leaderChanged: true,
      },
    ])
    expect(analyzeDiff(ORG, soll).findings.some((finding) => finding.kind === 'VERSETZUNG_99')).toBe(false)

    // Mit einem anderen Anlass gehört die neue Führungsperson zum Gesamtbild der Versetzung.
    const moved = updateNode(soll, 'P003', { department: 'Ordering Support' })
    expect(findingsIn(ORG, moved, 'P003')).toMatchObject([
      { kind: 'VERSETZUNG_99', reasons: ['ABTEILUNGS_WECHSEL'], leaderChanged: true },
    ])
    expect(findingsIn(ORG, moved, 'P003')).toHaveLength(1)

    // Wird die Stelle der Führungskraft nur vakant, führt niemand Neues: kein Hinweis beim Team.
    expect(findingsIn(ORG, updateNode(ORG, 'P002', { name: '' }), 'P003')).toEqual([])
  })

  it('meldet einen Führungswechsel, wenn eine andere Person auf einer anderen Stelle führt', () => {
    expect(findingsIn(ORG, moveNode(ORG, 'P003', 'P005'), 'P003')).toMatchObject([
      { kind: 'VERSETZUNG_99', reasons: ['MANAGER_WECHSEL', 'ABTEILUNGS_WECHSEL'], oldManagerId: 'P002', newManagerId: 'P005' },
    ])
  })

  it('meldet beim Wechsel in eine Leitung ohne erfasste Grades die offene Ein-/Umgruppierung als eigene Maßnahme', () => {
    // Carla wechselt auf die neue Gruppenleitung P010 und führt dort David.
    const soll = moveNode(addNode(updateNode(ORG, 'P003', { name: '' }), 'P002', 'P010', { ...GROUP_LEAD, name: 'Carla' }), 'P004', 'P010')

    expect(findingsIn(ORG, soll, 'P010')).toEqual([
      {
        kind: 'VERSETZUNG_99',
        nodeId: 'P010',
        brRelevant: true,
        reasons: ['STELLEN_WECHSEL'],
        fromNodeId: 'P003',
        gradeUnknown: true,
        intoLeadership: true,
        oldManagerId: 'P002',
        newManagerId: 'P002',
        oldDepartment: 'Ordering',
        newDepartment: 'Ordering',
        oldLocation: 'FRA',
        newLocation: 'FRA',
      },
      { kind: 'EINGRUPPIERUNG', nodeId: 'P010', brRelevant: true, oldGrade: null, newGrade: null, intoLeadership: true },
    ])
    expect(analyzeDiff(ORG, soll).findings.filter(isConsentFinding).map((finding) => finding.kind)).toContain('EINGRUPPIERUNG')

    // Mit erfassten, gleichen Grades bleibt es bei der Versetzung.
    const graded = (tree: OrgTree, id: string) => updateNode(tree, id, { grade: 11 })
    expect(findingsIn(graded(ORG, 'P003'), graded(soll, 'P010'), 'P010').map((finding) => finding.kind)).toEqual(['VERSETZUNG_99'])
  })

  it('meldet die offene Ein-/Umgruppierung auch, wenn die Person auf ihrer Stelle eine Leitung übernimmt', () => {
    const soll = addNode(ORG, 'P003', 'P011', { ...GROUP_LEAD, name: 'Emil', title: 'Sachbearbeiter' })

    expect(findingsIn(ORG, soll, 'P003')).toEqual([
      { kind: 'EINGRUPPIERUNG', nodeId: 'P003', brRelevant: true, oldGrade: null, newGrade: null, intoLeadership: true },
    ])
    // Wer schon führt, übernimmt keine neue Leitung.
    expect(findingsIn(ORG, addNode(ORG, 'P002', 'P011', { ...GROUP_LEAD, name: 'Emil' }), 'P002')).toEqual([])
  })
})

describe('analyzeDiff: leitende Angestellte (§ 5 Abs. 3, § 105 BetrVG)', () => {
  const ORG = updateNode(
    tree(`
P001; Anna; Bereichsleitung; FRA; ; PWM
  P002; Bernd; Abteilungsleitung; FRA; ; Ordering
    P003; Carla; Sachbearbeiterin; FRA
  P004; N.N.; Referent; FRA
`),
    'P002',
    { isExecutive: true },
  )

  it('meldet Maßnahmen als Mitteilung nach § 105 statt als Zustimmungsfall nach § 99', () => {
    // Nachbesetzung der Stelle: Dora folgt auf Bernd.
    const { findings } = analyzeDiff(ORG, updateNode(ORG, 'P002', { name: 'Dora' }))

    expect(findings.filter((finding) => finding.nodeId === 'P002')).toMatchObject([
      { kind: 'WEGFALL', personName: 'Bernd', executive: true },
      { kind: 'ZUGANG_99', personName: 'Dora', executive: true },
    ])
    expect(findings.filter(isConsentFinding)).toEqual([])
    expect(countStaffReduction(findings, ORG)).toBe(0)
  })

  it('verlangt für die Stelle keine Ausschreibung nach § 93 und stellt beim Weggang keine Verbleibsanfrage', () => {
    const { findings } = analyzeDiff(ORG, updateNode(ORG, 'P002', { name: '' }))

    expect(findings).toEqual([
      { kind: 'WEGFALL', nodeId: 'P002', brRelevant: true, executive: true, positionRemoved: false, personName: 'Bernd' },
    ])
    expect(countStaffReduction(findings, ORG)).toBe(0)
  })

  it('wertet den Wechsel auf eine Stelle leitender Angestellter als Mitteilung, den Wechsel aus ihr heraus nach § 99', () => {
    // Carla wechselt auf die Stelle leitender Angestellter, Bernd geht.
    const promoted = analyzeDiff(ORG, updateNode(updateNode(ORG, 'P003', { name: '' }), 'P002', { name: 'Carla' }))
    expect(promoted.findings.filter((finding) => finding.nodeId === 'P002')).toMatchObject([
      { kind: 'WEGFALL', personName: 'Bernd', executive: true },
      { kind: 'VERSETZUNG_99', reasons: ['STELLEN_WECHSEL', 'MANAGER_WECHSEL'], fromNodeId: 'P003', executive: true },
      { kind: 'EINGRUPPIERUNG', intoLeadership: true, executive: true },
    ])
    expect(promoted.findings.filter(isConsentFinding)).toEqual([])

    // Bernd wechselt von der Stelle leitender Angestellter auf die Referentenstelle: Zustimmung nach § 99.
    const fromExecutive = analyzeDiff(ORG, updateNode(updateNode(ORG, 'P002', { name: '' }), 'P004', { name: 'Bernd' }))
    const transfer = fromExecutive.findings.find((finding) => finding.nodeId === 'P004')
    expect(transfer).toMatchObject({ kind: 'VERSETZUNG_99', reasons: ['STELLEN_WECHSEL', 'ABTEILUNGS_WECHSEL'], fromNodeId: 'P002' })
    expect(transfer).not.toHaveProperty('executive')
    expect(fromExecutive.findings.filter(isConsentFinding)).toEqual([transfer])
  })

  it('führt leitende Angestellte im Pool ohne Verbleibsanfrage und ohne Hinweis zur Weiterbeschäftigung', () => {
    const state = releasePerson({ soll: ORG, sollPool: [] }, 'P002', 'VACATE', ORG)
    const { findings } = analyzeDiff(ORG, state.soll, state.sollPool)

    expect(findings.filter((finding) => finding.kind === 'VERBLEIB_POOL')).toMatchObject([{ personName: 'Bernd', executive: true }])
    expect(countStaffReduction(findings, ORG)).toBe(0)
    expect(checkContinuedEmployment(findings, state.soll)).toBeNull()
  })

  it('zählt die vakante Stelle leitender Angestellter nicht als freien Arbeitsplatz für die Weiterbeschäftigung', () => {
    // Carla liegt im Pool; frei sind die Referentenstelle P004 und die Stelle leitender Angestellter P002.
    const state = releasePerson({ soll: updateNode(ORG, 'P002', { name: '' }), sollPool: [] }, 'P003', 'DISSOLVE', ORG)
    const { findings } = analyzeDiff(ORG, state.soll, state.sollPool)

    expect(checkContinuedEmployment(findings, state.soll)).toMatchObject({ poolPersons: 1, vacancies: 1 })
  })
})

describe('analyzeDiff: Fremdpersonal (§ 92, § 80 Abs. 2 BetrVG)', () => {
  const EXTERNAL: NodeAttributes = {
    name: 'Karl Extern',
    title: 'Berater',
    grade: null,
    location: 'FRA',
    department: '',
    isInternal: false,
  }
  const withExternal = addNode(IST, 'P002', 'P012', EXTERNAL)
  const withVacantExternal = addNode(IST, 'P002', 'P012', { ...EXTERNAL, name: '' })
  const between = (ist: OrgTree, soll: OrgTree, nodeId: string) =>
    analyzeDiff(ist, soll).findings.filter((finding) => finding.nodeId === nodeId)
  const kinds = (findings: DiffFinding[]) => findings.map((finding) => finding.kind)

  it('meldet neben dem Zugang eine neue, extern besetzte Stelle', () => {
    expect(findingsFor(withExternal, 'P012')).toMatchObject([
      { kind: 'ZUGANG_99', isNewPosition: true },
      { kind: 'FREMDPERSONAL_92', origin: 'NEU', personName: 'Karl Extern', previousPersonName: '', brRelevant: true },
    ])
  })

  it('meldet vakante externe Stellen und bleibende Externe nicht', () => {
    expect(kinds(findingsFor(withVacantExternal, 'P012'))).toEqual(['NEUE_STELLE_93'])
    expect(analyzeDiff(withExternal, structuredClone(withExternal)).findings).toEqual([])
    // Ein Externer, der die Führungskraft wechselt, ist eine Versetzung, aber kein neues Fremdpersonal.
    expect(kinds(between(withExternal, moveNode(withExternal, 'P012', 'P001'), 'P012'))).toEqual(['VERSETZUNG_99'])
  })

  it('unterscheidet, ob die externe Besetzung eine Vakanz füllt, Eigenpersonal oder andere Externe ersetzt', () => {
    expect(between(withVacantExternal, updateNode(withVacantExternal, 'P012', { name: 'Karl Extern' }), 'P012')).toMatchObject([
      { kind: 'ZUGANG_99' },
      { kind: 'FREMDPERSONAL_92', origin: 'VAKANZ_BESETZT', previousPersonName: '' },
    ])

    const replacesEmployee = updateNode(IST, 'P004', { name: 'Karl Extern', isInternal: false })
    expect(findingsFor(replacesEmployee, 'P004')).toMatchObject([
      { kind: 'WEGFALL', personName: 'David' },
      { kind: 'ZUGANG_99' },
      { kind: 'FREMDPERSONAL_92', origin: 'EIGENPERSONAL_ERSETZT', previousPersonName: 'David' },
    ])

    expect(between(withExternal, updateNode(withExternal, 'P012', { name: 'Lena Extern' }), 'P012')).toMatchObject([
      { kind: 'WEGFALL', personName: 'Karl Extern' },
      { kind: 'ZUGANG_99' },
      { kind: 'FREMDPERSONAL_92', origin: 'EXTERNE_ERSETZT', previousPersonName: 'Karl Extern' },
    ])
  })

  it('meldet den Wechsel einer internen Person zu extern, auch beim Wechsel auf eine andere Stelle', () => {
    expect(findingsFor(updateNode(IST, 'P004', { isInternal: false }), 'P004')).toMatchObject([
      { kind: 'STELLENAENDERUNG', oldIsInternal: true, newIsInternal: false },
      { kind: 'FREMDPERSONAL_92', origin: 'STATUSWECHSEL', personName: 'David', previousPersonName: '' },
    ])

    const moved = updateNode(updateNode(withVacantExternal, 'P004', { name: '' }), 'P012', { name: 'David' })
    expect(between(withVacantExternal, moved, 'P012').find((finding) => finding.kind === 'FREMDPERSONAL_92')).toMatchObject({
      origin: 'STATUSWECHSEL',
      personName: 'David',
    })
  })

  it('leitet die BR-Zuständigkeit aus dem Standort der Stelle ab', () => {
    const abroad = addNode(IST, 'P002', 'P012', { ...EXTERNAL, location: 'EXT' })
    expect(findingsFor(abroad, 'P012')).toMatchObject([
      { kind: 'ZUGANG_99', brRelevant: false },
      { kind: 'FREMDPERSONAL_92', brRelevant: false },
    ])
  })
})

describe('countStaffReduction (Verbleibsanfragen, § 111 BetrVG)', () => {
  const count = (ist: OrgTree, soll: OrgTree) => countStaffReduction(analyzeDiff(ist, soll).findings, ist)

  it('zählt Eigenpersonal im BR-Bereich, dessen Stelle oder Besetzung ohne Weiterverwendung entfällt', () => {
    expect(count(IST, structuredClone(IST))).toBe(0)
    expect(count(IST, removeNode(IST, 'P003'))).toBe(1)
    expect(count(IST, updateNode(IST, 'P004', { name: '' }))).toBe(1)
    expect(count(IST, updateNode(removeNode(IST, 'P003'), 'P004', { name: '' }))).toBe(2)
  })

  it('lässt Weiterverwendete, Vakanzen, Externe und Standorte ohne BR-Zuständigkeit außen vor', () => {
    const ist = tree(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Head of Ordering; FRA; 12; Ordering
  P003; N.N.; Senior Analyst; FRA; 11
  P004; Karl Extern; Berater; FRA; ; ; EXT
  P005; N.N.; Referent; FRA; 10
  P006; Hugo; Analyst; PAR; 8
`)
    // Bernd wechselt auf die Vakanz, seine bisherige Stelle entfällt
    expect(count(ist, fillVacancy(ist, 'P002', 'P003', { backfill: false }))).toBe(0)
    expect(count(ist, removeNode(removeNode(ist, 'P005'), 'P004'))).toBe(0)
    expect(count(ist, removeNode(ist, 'P006'))).toBe(0)
  })
})

describe('isSamePerson und findPersonPosition', () => {
  it('erkennt dieselbe Person an der Personalnummer, sonst am Namen; verschiedene Personalnummern schließen sie aus', () => {
    expect(isSamePerson({ name: 'A', personnelNumber: 'b1' }, { name: 'B', personnelNumber: ' B1' })).toBe(true)
    expect(isSamePerson({ name: 'Carla', personnelNumber: 'b1' }, { name: 'Carla', personnelNumber: 'b2' })).toBe(false)
    expect(isSamePerson({ name: 'Carla' }, { name: ' carla ', personnelNumber: 'b2' })).toBe(true)
    expect(isSamePerson({ name: 'Carla' }, { name: 'Bernd' })).toBe(false)
    expect(isSamePerson({ name: '' }, { name: '' })).toBe(false)
  })

  it('findet die Stelle einer Person; bei mehreren Kandidaten entscheidet die bevorzugte Stelle', () => {
    expect(findPersonPosition(IST, { name: 'carla' })?.id).toBe('P003')
    expect(findPersonPosition(IST, { name: 'Niemand' })).toBeUndefined()

    const twins = tree(`
P001; Anna; Leitung; FRA; 14; PWM
  P002; Maria Müller; Referentin; FRA; 9
  P003; Maria Müller; Analystin; FRA; 9
  P004; N.N.; Analyst; FRA; 9
`)
    expect(findPersonPosition(twins, { name: 'Maria Müller' })).toBeUndefined()
    expect(findPersonPosition(twins, { name: 'Maria Müller' }, 'P003')?.id).toBe('P003')
    expect(findPersonPosition(twins, { name: 'N.N.' })).toBeUndefined()
  })
})

describe('analyzeDiff: Mitarbeiter-Pool (Verbleib ungeklärt)', () => {
  const start: PlanState = { soll: IST, sollPool: [] }
  const release = (id: string, mode: ReleaseMode, from: PlanState = start) => releasePerson(from, id, mode, IST)
  const diffOf = ({ soll, sollPool }: PlanState) => analyzeDiff(IST, soll, sollPool)
  const inquiries = (state: PlanState) => countStaffReduction(diffOf(state).findings, IST)

  const FIONA: PoolPerson = {
    oldNodeId: 'P020',
    name: 'Fiona Alt',
    oldTitle: 'Referentin',
    oldGrade: 10,
    oldLocation: 'FRA',
    oldDepartment: 'PWM',
    isInternal: true,
  }

  it('meldet eine Person ohne Stelle als offene Verbleibsanfrage und führt die bisherige Besetzung nicht zusätzlich', () => {
    const state = release('P003', 'VACATE')
    const result = diffOf(state)

    expect(result.pool).toBe(state.sollPool)
    expect(result.findings.filter((finding) => finding.nodeId === 'P003')).toMatchObject([
      { kind: 'WEGFALL', positionRemoved: false, personName: 'Carla', personInPool: true },
      { kind: 'NEUE_STELLE_93', origin: 'FREI_GEWORDEN', previousPersonName: 'Carla', personInPool: true },
      {
        kind: 'VERBLEIB_POOL',
        brRelevant: true,
        poolIndex: 0,
        personName: 'Carla',
        personnelNumber: '',
        oldTitle: 'Sachbearbeiterin',
        oldGrade: 9,
        oldLocation: 'FRA',
        oldDepartment: 'Ordering',
        isInternal: true,
      },
    ])
    expect(inquiries(state)).toBe(1)
  })

  it('führt bei gestrichener Stelle den Wegfall der Stelle und die Person im Pool, zählt sie aber nur einmal', () => {
    const state = release('P003', 'DISSOLVE')

    expect(diffOf(state).findings.filter((finding) => finding.nodeId === 'P003')).toMatchObject([
      { kind: 'WEGFALL', positionRemoved: true, personName: 'Carla', personInPool: true },
      { kind: 'VERBLEIB_POOL', personName: 'Carla' },
    ])
    expect(inquiries(state)).toBe(1)
  })

  it('zählt wie zuvor: Der Pool macht die Verbleibsanfrage nur ausdrücklich, auch nach dem Entfernen als ausgeschieden', () => {
    const state = release('P003', 'DISSOLVE')
    // Ohne Pool-Eintrag (ausgeschieden) greift die abgeleitete Verbleibsanfrage des Wegfalls.
    const dismissed = analyzeDiff(IST, state.soll)
    expect(dismissed.findings.map((finding) => finding.kind)).toEqual(['WEGFALL'])
    expect(countStaffReduction(dismissed.findings, IST)).toBe(1)
    expect(dismissed.findings[0]).not.toHaveProperty('personInPool')

    // Zwei Personen im Pool: zwei Verbleibsanfragen, keine Doppelzählung über den Wegfall ihrer Stellen.
    expect(inquiries(release('P004', 'VACATE', state))).toBe(2)
  })

  it('führt Personen im Pool auch ohne Stelle im IST, etwa nach der Übernahme des SOLL als neues IST', () => {
    const result = analyzeDiff(IST, structuredClone(IST), [FIONA])

    expect(result.findings).toMatchObject([{ kind: 'VERBLEIB_POOL', nodeId: 'P020', personName: 'Fiona Alt' }])
    expect(countStaffReduction(result.findings, IST)).toBe(1)
  })

  it('zählt Externe und Personen außerhalb der BR-Zuständigkeit nicht als Verbleibsanfrage', () => {
    const external: PoolPerson = { ...FIONA, name: 'Karl Extern', isInternal: false }
    const paris: PoolPerson = { ...FIONA, name: 'Greta Neu', oldLocation: 'PAR' }
    const { findings } = analyzeDiff(IST, structuredClone(IST), [external, paris])

    expect(findings).toMatchObject([
      { kind: 'VERBLEIB_POOL', isInternal: false, brRelevant: true },
      { kind: 'VERBLEIB_POOL', isInternal: true, brRelevant: false },
    ])
    expect(countStaffReduction(findings, IST)).toBe(0)
  })

  it('ordnet die Person im Pool über Personalnummer oder Namen der Person im IST zu', () => {
    const numbered = tree(`
P001; Anna; Leitung; FRA; 14; PWM; ; ; b1
  P002; Carla Schulz; Referentin; FRA; 9; ; ; ; b10003
`)
    const vacated = updateNode(numbered, 'P002', { name: '', personnelNumber: undefined })
    // Name anders geschrieben, aber dieselbe Personalnummer in anderer Schreibweise
    const byNumber: PoolPerson = { ...FIONA, oldNodeId: 'P002', name: 'C. Schulz', personnelNumber: 'B10003' }
    expect(analyzeDiff(numbered, vacated, [byNumber]).findings.find((finding) => finding.kind === 'WEGFALL')).toMatchObject({
      personInPool: true,
    })

    const byName: PoolPerson = { ...FIONA, oldNodeId: 'P002', name: ' carla  schulz ' }
    expect(analyzeDiff(numbered, vacated, [byName]).findings.find((finding) => finding.kind === 'WEGFALL')).toMatchObject({
      personInPool: true,
    })

    // Eine andere Person liegt im Pool: Der Wegfall bleibt eine gewöhnliche Verbleibsanfrage.
    const other: PoolPerson = { ...FIONA, oldNodeId: 'P002', name: 'Carla Schulz', personnelNumber: 'x999' }
    const result = analyzeDiff(numbered, vacated, [other])
    expect(result.findings.find((finding) => finding.kind === 'WEGFALL')).not.toHaveProperty('personInPool')
    expect(countStaffReduction(result.findings, numbered)).toBe(2)
  })

  it('löst gleichnamige Personen ohne Personalnummer über die bisherige Stelle auf', () => {
    const twins = tree(`
P001; Anna; Leitung; FRA; 14; PWM
  P002; Maria Müller; Referentin; FRA; 9
  P003; Maria Müller; Analystin; FRA; 9
`)
    const person: PoolPerson = {
      oldNodeId: 'P003',
      name: 'Maria Müller',
      oldTitle: 'Analystin',
      oldGrade: 9,
      oldLocation: 'FRA',
      oldDepartment: '',
      isInternal: true,
    }
    const { findings } = analyzeDiff(twins, updateNode(twins, 'P003', { name: '' }), [person])

    expect(findings.filter((finding) => finding.kind === 'WEGFALL')).toMatchObject([
      { nodeId: 'P003', personInPool: true },
    ])
  })

  it('führt Pool-Befunde an keiner Stelle des Organigramms', () => {
    const grouped = groupFindingsByNode(diffOf(release('P003', 'VACATE')).findings)

    expect(grouped.get('P003')?.map((finding) => finding.kind)).toEqual(['WEGFALL', 'NEUE_STELLE_93'])
    expect([...grouped.values()].flat().some((finding) => finding.kind === 'VERBLEIB_POOL')).toBe(false)
  })

  it('wertet einen Pool-Eintrag ohne Namen und Personalnummer nicht als Person', () => {
    const empty: PoolPerson = { ...FIONA, name: '' }
    expect(analyzeDiff(IST, structuredClone(IST), [empty]).findings).toEqual([])
  })
})

describe('checkContinuedEmployment (§ 102 Abs. 3 Nr. 3 BetrVG, § 1 KSchG)', () => {
  const release = (id: string, mode: ReleaseMode, soll: OrgTree = IST): PlanState =>
    releasePerson({ soll, sollPool: [] }, id, mode, IST)
  const check = ({ soll, sollPool }: PlanState) => checkContinuedEmployment(analyzeDiff(IST, soll, sollPool).findings, soll)
  const TITLE = 'Weiterbeschäftigung prüfen (§ 102 Abs. 3 Nr. 3 BetrVG / § 1 KSchG)'

  it('meldet nichts ohne Personen im Pool oder ohne unbesetzte Stellen', () => {
    const withVacancy = addNode(IST, 'P002', 'P010', VACANT)
    expect(check({ soll: withVacancy, sollPool: [] })).toBeNull()
    // Die Stelle entfällt: Es gibt keine Vakanz, auf die die Person wechseln könnte.
    expect(check(release('P003', 'DISSOLVE'))).toBeNull()
  })

  it('nennt die Zahl der Mitarbeitenden im Pool und der unbesetzten Vakanzen im SOLL', () => {
    const state = release('P004', 'VACATE', addNode(addNode(IST, 'P002', 'P010', VACANT), 'P002', 'P011', VACANT))
    const hint = check(state)

    expect(hint).toEqual({
      poolPersons: 1,
      vacancies: 3,
      title: TITLE,
      detail: '1 Mitarbeitende ohne Planstelle im Pool gegenüber 3 unbesetzten Vakanzen im SOLL.',
      text: `${TITLE}: 1 Mitarbeitende ohne Planstelle im Pool gegenüber 3 unbesetzten Vakanzen im SOLL.`,
    })
  })

  it('verwendet bei einer einzigen Vakanz die Einzahl und zählt mehrere Personen im Pool', () => {
    const state = release('P004', 'VACATE', release('P003', 'DISSOLVE').soll)
    const both: PlanState = { soll: state.soll, sollPool: [...release('P003', 'DISSOLVE').sollPool, ...state.sollPool] }

    expect(check(both)?.detail).toBe('2 Mitarbeitende ohne Planstelle im Pool gegenüber 1 unbesetzten Vakanz im SOLL.')
  })

  it('zählt Externe und Personen außerhalb der BR-Zuständigkeit nicht, wohl aber Vakanzen außerhalb', () => {
    const outsideVacancy = addNode(IST, 'P002', 'P010', { ...VACANT, location: 'PAR' })
    const internal = release('P003', 'DISSOLVE', outsideVacancy)
    expect(check(internal)?.vacancies).toBe(1)

    const person = internal.sollPool[0]
    expect(check({ ...internal, sollPool: [{ ...person, isInternal: false }] })).toBeNull()
    expect(check({ ...internal, sollPool: [{ ...person, oldLocation: 'PAR' }] })).toBeNull()
  })

  it('zählt externe Vakanzen nicht mit', () => {
    const external = addNode(IST, 'P002', 'P010', { ...VACANT, isInternal: false })
    expect(check(release('P003', 'DISSOLVE', external))).toBeNull()
  })

  describe('in der Sprache der Oberfläche', () => {
    const checkIn = (locale: 'de' | 'en' | 'fr', { soll, sollPool }: PlanState) =>
      checkContinuedEmployment(analyzeDiff(IST, soll, sollPool).findings, soll, locale)
    // Eine Person im Pool (David) und zwei Vakanzen im SOLL: die freigemachte Stelle P004 und die neue P010
    const oneVacancy = release('P004', 'VACATE')
    const twoVacancies = release('P004', 'VACATE', addNode(IST, 'P002', 'P010', VACANT))
    // Dazu eine Teilvakanz: Carla (P003) ist mit 60 % auf einer Stelle mit der Kapazität 1,0 besetzt.
    const withPartial = { ...twoVacancies, soll: updateNode(twoVacancies.soll, 'P003', { fte: 0.6, positionCapacity: 1 }) }

    it('bleibt ohne Angabe deutsch und gleicht den Konstanten', () => {
      expect(checkIn('de', twoVacancies)).toEqual(check(twoVacancies))
      expect(check(twoVacancies)?.title).toBe(CONTINUED_EMPLOYMENT_TITLE)
      expect(continuedEmploymentTitle()).toBe(CONTINUED_EMPLOYMENT_TITLE)
    })

    it('schreibt Überschrift, Zahlen und Einzahl/Mehrzahl auf Englisch', () => {
      const title = 'Check continued employment (§ 102 para. 3 no. 3 BetrVG / § 1 KSchG)'
      expect(continuedEmploymentTitle('en')).toBe(title)
      expect(checkIn('en', oneVacancy)).toEqual({
        poolPersons: 1,
        vacancies: 1,
        title,
        detail: '1 employee without a position in the pool versus 1 unfilled vacancy in the target state.',
        text: `${title}: 1 employee without a position in the pool versus 1 unfilled vacancy in the target state.`,
      })
      expect(checkIn('en', twoVacancies)?.detail).toBe(
        '1 employee without a position in the pool versus 2 unfilled vacancies in the target state.',
      )
      expect(checkIn('en', withPartial)).toMatchObject({
        partialVacancies: 1,
        detail:
          '1 employee without a position in the pool versus 2 unfilled vacancies and 1 part-vacancy (free share of the position) in the target state.',
      })
    })

    it('schreibt sie auf Französisch mit geschütztem Leerzeichen vor dem Doppelpunkt', () => {
      const title = 'Vérifier le maintien dans l’emploi (§ 102 al. 3 n° 3 BetrVG / § 1 KSchG)'
      expect(continuedEmploymentTitle('fr')).toBe(title)
      expect(checkIn('fr', oneVacancy)).toEqual({
        poolPersons: 1,
        vacancies: 1,
        title,
        detail: '1 collaborateur sans poste dans le pool face à 1 vacance non pourvue dans la situation cible.',
        text: `${title}\u00A0: 1 collaborateur sans poste dans le pool face à 1 vacance non pourvue dans la situation cible.`,
      })
      expect(checkIn('fr', twoVacancies)?.detail).toBe(
        '1 collaborateur sans poste dans le pool face à 2 vacances non pourvues dans la situation cible.',
      )
      expect(checkIn('fr', withPartial)?.detail).toBe(
        '1 collaborateur sans poste dans le pool face à 2 vacances non pourvues et 1 vacance partielle (quote-part libre) dans la situation cible.',
      )
    })

    it('meldet in jeder Sprache nichts, wenn eine Seite leer ist', () => {
      for (const locale of ['de', 'en', 'fr'] as const) {
        expect(checkIn(locale, { soll: IST, sollPool: [] })).toBeNull()
        expect(checkIn(locale, release('P003', 'DISSOLVE'))).toBeNull()
      }
    })
  })
})

describe('analyzeDiff: mehrere Personen je Stelle (n:1, Teilzeit)', () => {
  const HEADER = 'ID;Name;Personalnummer;Titel;Standort;Grade;Teilzeitquote;Manager'
  // P003 ist eine Stelle im Job-Sharing: 60 % + 40 %.
  const SHARED = tree(
    [
      HEADER,
      'P001;Anna;b1;Bereichsleitung;FRA;14;100%;',
      'P002;Bernd;b2;Abteilungsleitung;FRA;12;100%;P001',
      'P003;Laura Hoffmann;b20004;Sachbearbeitung;FRA;9;60%;P002',
      'P003;Jonas Richter;b20011;Sachbearbeitung;FRA;9;40%;P002',
      'P004;Carla;b4;Sachbearbeitung;FRA;9;100%;P002',
      'P005;David;b5;Referent;FRA;10;100%;P001',
    ].join('\n'),
  )
  const LAURA: PositionOccupant = { name: 'Laura Hoffmann', personnelNumber: 'b20004', fte: 0.6, isInternal: true }
  const JONAS: PositionOccupant = { name: 'Jonas Richter', personnelNumber: 'b20011', fte: 0.4, isInternal: true }
  const LAURA_IN_POOL: PoolPerson = {
    oldNodeId: 'P003',
    name: 'Laura Hoffmann',
    personnelNumber: 'b20004',
    oldTitle: 'Sachbearbeitung',
    oldGrade: 9,
    oldLocation: 'FRA',
    oldDepartment: '',
    isInternal: true,
    fte: 0.6,
  }
  const diff = (soll: OrgTree, pool: PoolPerson[] = [], ist: OrgTree = SHARED) => analyzeDiff(ist, soll, pool).findings
  const at = (findings: DiffFinding[], nodeId: string) => groupFindingsByNode(findings).get(nodeId) ?? []
  const kinds = (findings: DiffFinding[]) => findings.map((finding) => finding.kind)

  it('meldet bei unveränderter Besetzung nichts, auch nicht für eine schon bestehende Teilvakanz', () => {
    expect(diff(SHARED)).toEqual([])
    const partial = updateNode(SHARED, 'P005', { fte: 0.6, positionCapacity: 1 })
    expect(diff(partial, [], partial)).toEqual([])
  })

  it('löst § 99 nur für die versetzte Teilzeitkraft aus; der frei gewordene Anteil ist eine Teilvakanz', () => {
    // Laura (60 %) wechselt auf die neue Stelle P006, Jonas (40 %) bleibt auf P003.
    const soll = addNode(updateNode(SHARED, 'P003', { occupants: [JONAS] }), 'P005', 'P006', {
      name: 'Laura Hoffmann',
      personnelNumber: 'b20004',
      title: 'Senior Sachbearbeitung',
      grade: 10,
      location: 'FRA',
      department: '',
      isInternal: true,
      fte: 0.6,
    })
    const findings = diff(soll)

    expect(kinds(at(findings, 'P006'))).toEqual(['VERSETZUNG_99', 'HOEHERGRUPPIERUNG'])
    expect(at(findings, 'P006')[0]).toMatchObject({ fromNodeId: 'P003', reasons: ['STELLEN_WECHSEL', 'MANAGER_WECHSEL'] })
    // Auf P003 bleibt Jonas unberührt; nur der frei gewordene Stellenanteil ist zu melden.
    expect(at(findings, 'P003')).toEqual([
      expect.objectContaining({
        kind: 'NEUE_STELLE_93',
        origin: 'TEILVAKANZ',
        openFte: 0.6,
        previousPersonName: 'Laura Hoffmann',
        movedToNodeId: 'P006',
      }),
    ])
  })

  it('meldet eine Aufstockung derselben Person als Hinweis; die ausgeschiedene Teilzeitkraft liegt im Pool', () => {
    const soll = updateNode(SHARED, 'P003', { occupants: [{ ...JONAS, fte: 1 }] })
    const findings = diff(soll, [LAURA_IN_POOL])

    expect(at(findings, 'P003')).toEqual([
      expect.objectContaining({
        kind: 'WEGFALL',
        positionRemoved: false,
        personName: 'Laura Hoffmann',
        personIsInternal: true,
        personInPool: true,
      }),
      expect.objectContaining({ kind: 'STELLENAENDERUNG', personName: 'Jonas Richter', oldFte: 0.4, newFte: 1 }),
    ])
    // Die Aufstockung füllt die Stelle: keine Teilvakanz.
    expect(findings.filter((finding) => finding.kind === 'NEUE_STELLE_93')).toEqual([])
    expect(countStaffReduction(findings, SHARED)).toBe(1)
  })

  it('meldet die Änderung des Arbeitszeitanteils derselben Person auf derselben Stelle', () => {
    // Jonas verringert von 40 % auf 20 %; Laura bleibt unverändert.
    const findings = at(diff(updateNode(SHARED, 'P003', { occupants: [LAURA, { ...JONAS, fte: 0.2 }] })), 'P003')

    expect(kinds(findings)).toEqual(['STELLENAENDERUNG', 'NEUE_STELLE_93'])
    expect(findings[0]).toMatchObject({ personName: 'Jonas Richter', oldFte: 0.4, newFte: 0.2 })
    expect(findings[1]).toMatchObject({ origin: 'TEILVAKANZ', openFte: 0.2, previousPersonName: '' })
  })

  it('meldet die Änderung des Arbeitszeitanteils auch bei einer Person je Stelle, ohne Personennamen', () => {
    const findings = at(diff(updateNode(SHARED, 'P004', { fte: 0.6 })), 'P004')

    expect(findings).toHaveLength(1)
    expect(findings[0]).toMatchObject({ kind: 'STELLENAENDERUNG', oldFte: 1, newFte: 0.6 })
    expect(findings[0]).not.toHaveProperty('personName')
  })

  it('meldet eine zusätzliche Person auf einer teilbesetzten Stelle als Zugang und nennt, wer dort weiter arbeitet', () => {
    const partial = updateNode(SHARED, 'P005', { fte: 0.6, positionCapacity: 1 })
    const soll = updateNode(partial, 'P005', {
      occupants: [
        { name: 'David', personnelNumber: 'b5', fte: 0.6, isInternal: true },
        { name: 'Nina Neumann', personnelNumber: 'b30001', fte: 0.4, isInternal: true },
      ],
    })

    expect(at(diff(soll, [], partial), 'P005')).toEqual([
      expect.objectContaining({
        kind: 'ZUGANG_99',
        personName: 'Nina Neumann',
        personIsInternal: true,
        sharedWith: 'David',
        previousPersonName: '',
      }),
    ])
  })

  it('prüft bei einer gemeinsamen Stelle jede Person für sich, z. B. beim Wechsel der Führungskraft', () => {
    const findings = at(diff(moveNode(SHARED, 'P003', 'P005')), 'P003')

    expect(findings).toEqual([
      expect.objectContaining({ kind: 'VERSETZUNG_99', personName: 'Laura Hoffmann', reasons: ['MANAGER_WECHSEL'] }),
      expect.objectContaining({ kind: 'VERSETZUNG_99', personName: 'Jonas Richter', reasons: ['MANAGER_WECHSEL'] }),
    ])
  })

  it('führt beim Wegfall einer geteilten Stelle jede Person einzeln auf und zählt jeden Kopf', () => {
    const findings = diff(removeNode(SHARED, 'P003'))

    expect(at(findings, 'P003')).toEqual([
      expect.objectContaining({ kind: 'WEGFALL', positionRemoved: true, personName: 'Laura Hoffmann', personIsInternal: true }),
      expect.objectContaining({ kind: 'WEGFALL', positionRemoved: true, personName: 'Jonas Richter', personIsInternal: true }),
    ])
    expect(countStaffReduction(findings, SHARED)).toBe(2)
  })

  it('erkennt eine externe Teilzeitkraft, die eine interne auf der geteilten Stelle ersetzt', () => {
    const soll = updateNode(SHARED, 'P003', {
      occupants: [LAURA, { name: 'Ext Person', personnelNumber: 'x900', fte: 0.4, isInternal: false }],
    })
    const findings = at(diff(soll), 'P003')

    expect(kinds(findings)).toEqual(['WEGFALL', 'ZUGANG_99', 'FREMDPERSONAL_92'])
    expect(findings[1]).toMatchObject({ personName: 'Ext Person', personIsInternal: false, sharedWith: 'Laura Hoffmann' })
    expect(findings[2]).toMatchObject({
      origin: 'EIGENPERSONAL_ERSETZT',
      personName: 'Ext Person',
      previousPersonName: 'Jonas Richter',
    })
    // Die ausscheidende interne Kraft zählt als Verbleibsanfrage, die externe nicht.
    expect(countStaffReduction(diff(soll), SHARED)).toBe(1)
  })

  it('zählt für die Führungsspanne Köpfe: Teilzeitkräfte einer geteilten Stelle zählen jeweils voll', () => {
    const team = tree(
      [
        HEADER,
        'P001;Anna;b1;Bereichsleitung;FRA;14;100%;',
        ...[10, 11, 12, 13, 14].map((n) => `P0${n};Kraft ${n};b${n};Sachbearbeitung;FRA;9;100%;P001`),
        'P015;Laura Hoffmann;b20004;Sachbearbeitung;FRA;9;60%;P001',
        'P015;Jonas Richter;b20011;Sachbearbeitung;FRA;9;40%;P001',
        'P016;Mia Weber;b20012;Sachbearbeitung;FRA;9;80%;P001',
        'P016;Nina Neumann;b20013;Sachbearbeitung;FRA;9;20%;P001',
      ].join('\n'),
    )
    // Sieben Stellen, aber neun Köpfe.
    expect(team[0].children).toHaveLength(7)
    expect(diff(team, [], team)).toEqual([
      expect.objectContaining({ kind: 'FUEHRUNGSSPANNE', nodeId: 'P001', directReports: 9, previousDirectReports: 9 }),
    ])
  })
})

describe('Kalenderrechnung: addMonthsIso und daysBetweenIso', () => {
  it('addiert Monate zum selben Tag des Zielmonats und überschreitet Jahresgrenzen', () => {
    expect(addMonthsIso('2027-01-01', 6)).toBe('2027-07-01')
    expect(addMonthsIso('2026-12-15', 6)).toBe('2027-06-15')
    expect(addMonthsIso('2026-12-15', 12)).toBe('2027-12-15')
    expect(addMonthsIso('2027-03-10', 0)).toBe('2027-03-10')
  })

  it('nimmt in kürzeren Monaten den letzten Tag (31.08. + 6 Monate = 28.02., im Schaltjahr 29.02.)', () => {
    expect(addMonthsIso('2026-08-31', 6)).toBe('2027-02-28')
    expect(addMonthsIso('2027-08-31', 6)).toBe('2028-02-29')
    expect(addMonthsIso('2028-02-29', 12)).toBe('2029-02-28')
    expect(addMonthsIso('2026-12-31', 6)).toBe('2027-06-30')
    // Immer vom Ausgangsdatum aus gerechnet, nicht vom bereits gekürzten Zwischenergebnis
    expect(addMonthsIso('2026-08-31', 12)).toBe('2027-08-31')
  })

  it('rechnet auch rückwärts', () => {
    expect(addMonthsIso('2027-03-31', -1)).toBe('2027-02-28')
    expect(addMonthsIso('2027-01-15', -2)).toBe('2026-11-15')
  })

  it('liefert null bei ungültigem Datum, ungültiger Monatszahl oder einem Ergebnis außerhalb von vier Jahresstellen', () => {
    for (const value of ['2026-02-30', '2026-2-3', 'abc', '']) expect(addMonthsIso(value, 6)).toBeNull()
    expect(addMonthsIso('2027-01-01', 1.5)).toBeNull()
    expect(addMonthsIso('2027-01-01', Number.NaN)).toBeNull()
    expect(addMonthsIso('9999-12-31', 1)).toBeNull()
  })

  it('zählt die Kalendertage zwischen zwei Daten mit Vorzeichen, auch über Schaltjahre', () => {
    expect(daysBetweenIso('2027-02-09', '2027-07-01')).toBe(142)
    expect(daysBetweenIso('2027-07-01', '2027-07-01')).toBe(0)
    expect(daysBetweenIso('2027-07-02', '2027-07-01')).toBe(-1)
    expect(daysBetweenIso('2027-02-28', '2027-03-01')).toBe(1)
    expect(daysBetweenIso('2028-02-28', '2028-03-01')).toBe(2)
    expect(daysBetweenIso('2027-01-01', '2028-01-01')).toBe(365)
    expect(daysBetweenIso('2028-01-01', '2029-01-01')).toBe(366)
  })

  it('liefert null, wenn eines der Daten ungültig ist', () => {
    expect(daysBetweenIso('2027-02-30', '2027-03-01')).toBeNull()
    expect(daysBetweenIso('2027-03-01', 'bald')).toBeNull()
  })
})
