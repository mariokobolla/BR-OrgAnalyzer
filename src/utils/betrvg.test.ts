import { describe, expect, it } from 'vitest'
import type { DiffFinding, OrgTree } from '../types.ts'
import {
  BR_LOCATIONS,
  analyzeDiff,
  countStaffReduction,
  displayName,
  isBrLocation,
  isKnownLocation,
  isObsLocation,
  isVacant,
  isVacantName,
  normalizeLocation,
  normalizePersonnelNumber,
} from './betrvg.ts'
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
