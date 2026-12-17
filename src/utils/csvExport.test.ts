// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { DiffFinding, EmployeeNode, GovernanceFinding, MeetingMeta, OrgTree, PoolPerson, TomCapability, UnitTags } from '../types.ts'
import { SAMPLE_HYBRID_BANK, SAMPLE_PART_TIME_BANK } from '../sampleData.ts'
import { analyzeDiff } from './betrvg.ts'
import { DEFAULT_CARVE_OUT_OPTIONS, extractCarveOutState } from './carveOut.ts'
import {
  CSV_COCKPIT_COLUMNS,
  CSV_COLUMNS,
  CSV_STATES,
  TOM_CSV_COLUMNS,
  TOM_CSV_TSA_COLUMNS,
  csvFileName,
  exportOrgToCsv,
  exportTomToCsv,
  type CsvOptions,
} from './csvExport.ts'
import { checkGovernance } from './governanceCheck.ts'
import { buildLargeOrg } from './largeOrg.ts'
import { moveToTransferPool, objectToTransfer, type PlanState } from './pool.ts'
import { parseQuickInput, parseSollReturnInput } from './quickInput.ts'
import { structureRoleOf } from './structureRole.ts'
import { applyTomToSoll, capabilityHeads, summarizeTom } from './tom.ts'
import { flattenTree } from './tree.ts'
import { buildTree, toRecords, updateNode, type NodeRecord } from './treeEdit.ts'
import { extractPartialState } from './xmlMerge.ts'
import type { XmlBoardState } from './xmlSerialization.ts'

/** Liest eine CSV-Datei nach RFC 4180 mit Semikolon als Trennzeichen (ohne BOM) in Zeilen und Felder. */
function parseCsv(csv: string): string[][] {
  const text = csv.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"'
        index++
      } else if (char === '"') quoted = false
      else field += char
    } else if (char === '"') quoted = true
    else if (char === ';') {
      row.push(field)
      field = ''
    } else if (char === '\r' && text[index + 1] === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      index++
    } else field += char
  }
  return rows
}

type Row = Record<(typeof CSV_COLUMNS)[number], string>

/** Datenzeilen als Objekt je Zeile, geordnet nach den Spaltennamen. */
function table(csv: string): Row[] {
  const [header, ...rows] = parseCsv(csv)
  return rows.map((cells) => Object.fromEntries(header.map((name, index) => [name, cells[index]])) as Row)
}

const { ist, tom, meta } = SAMPLE_PART_TIME_BANK

/** Alt-Bank im Planungsstand: Betroffene Blöcke liegen neutral in Pool 1, Petra ist für den Übergang vorgesehen, Nina widerspricht. */
function planned(): PlanState {
  const applied = applyTomToSoll(ist, tom, { mode: 'affectedToPool' })
  let plan: PlanState = { soll: applied.soll, sollPool: applied.sollPool }
  const at = (name: string) => plan.sollPool.findIndex((person) => person.name === name)
  plan = moveToTransferPool(plan, at('Petra Richter'))
  plan = moveToTransferPool(plan, at('Nina Neumann'))
  plan = objectToTransfer(plan, at('Nina Neumann'))
  return {
    ...plan,
    soll: updateNode(plan.soll, 'ZV02', {
      suggestedOccupants: [{ name: 'Sabine Schulz', personnelNumber: 'b20002', fte: 1, isInternal: true }],
    }),
  }
}

function csvOf(plan: PlanState, treeIst: OrgTree = ist, governance?: readonly GovernanceFinding[]): string {
  const diff = analyzeDiff(treeIst, plan.soll, plan.sollPool)
  return exportOrgToCsv(
    { ist: treeIst, soll: plan.soll, sollPool: plan.sollPool },
    diff,
    governance ?? checkGovernance(treeIst, plan.soll),
  )
}

describe('exportOrgToCsv: Format für das deutsche Excel', () => {
  const csv = csvOf(planned())

  it('beginnt mit dem BOM (UTF-8), trennt mit Semikolon und endet jede Zeile mit CRLF', () => {
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv.endsWith('\r\n')).toBe(true)
    expect(csv.replace(/\r\n/g, '').includes('\n')).toBe(false)
    expect(csv.replace(/\r\n/g, '').includes('\r')).toBe(false)
    expect(Array.from(new TextEncoder().encode(csv).slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
  })

  it('hat die vereinbarten Spalten in dieser Reihenfolge und in jeder Zeile gleich viele Felder', () => {
    const rows = parseCsv(csv)
    expect(rows[0]).toEqual([
      'Zustand',
      'Stellen-ID',
      'Personalnummer',
      'Name',
      'Stellenbezeichnung',
      'OHB-Strukturrolle',
      'Grade',
      'Standort',
      'Abteilung',
      'Intern/Extern',
      'Stellenkapazität (FTE)',
      'Personen-Anteil (FTE)',
      'Anteil (%)',
      'Führungskraft-ID',
      'Führungskraft-Name',
      'Vorgeschlagene Besetzung (§ 613a)',
      'Status § 613a / Widerspruch',
      'BR-Zuständig',
      'BetrVG-Befunde',
      'Governance-Hinweise',
    ])
    expect([...CSV_COLUMNS]).toEqual(rows[0])
    expect(rows.every((cells) => cells.length === CSV_COLUMNS.length)).toBe(true)
  })

  it('schreibt FTE mit Dezimalkomma und den Anteil als ganze Prozentzahl', () => {
    const laura = table(csv).find((row) => row.Zustand === 'IST' && row.Name === 'Laura Hoffmann')!
    expect(laura).toMatchObject({
      'Stellenkapazität (FTE)': '1,0',
      'Personen-Anteil (FTE)': '0,6',
      'Anteil (%)': '60',
      'Intern/Extern': 'Intern',
      Grade: '9',
      Standort: 'FRA',
      Abteilung: 'Zahlungsverkehr',
    })
    expect(csv).not.toMatch(/;\d+\.\d+;/)
  })
})

/** Hugo wechselt von G8 nach G10: Der Befund steht in seiner SOLL-Zeile, am Standort `location` (Paris liegt außerhalb der BR-Zuständigkeit). */
function regradeRow(location: string): Row {
  const records: NodeRecord[] = [
    { id: 'A1', name: 'Chef', title: 'Bereichsleitung', grade: 14, location: 'FRA', department: 'Bereich', isInternal: true, managerId: null },
    { id: 'A2', name: 'Hugo', title: 'Analyst', grade: 8, location, department: '', isInternal: true, managerId: 'A1' },
  ]
  const before = buildTree(records).tree
  const after = buildTree(records.map((record) => (record.id === 'A2' ? { ...record, grade: 10 } : record))).tree
  const csv = exportOrgToCsv({ ist: before, soll: after, sollPool: [] }, analyzeDiff(before, after, []), [])
  return table(csv).find((row) => row.Zustand === 'SOLL' && row['Stellen-ID'] === 'A2')!
}

describe('exportOrgToCsv: Zeilen', () => {
  const plan = planned()
  const rows = table(csvOf(plan))
  const of = (state: string) => rows.filter((row) => row.Zustand === state)

  it('trennt IST (im SOLL fortgeführt), SOLL, beide Pools und im SOLL entfallene Stellen', () => {
    expect(CSV_STATES).toEqual({
      ist: 'IST',
      soll: 'SOLL',
      pool1: 'Pool 1 (Verbleib)',
      pool2: 'Pool 2 (Übergang § 613a)',
      removed: 'Entfallen',
    })
    expect(of('IST').map((row) => row['Stellen-ID'])).toEqual(['ZV01', 'ZV02', 'ZV03', 'ZV04', 'ZV04', 'ZV09', 'ZV10'])
    expect(of('SOLL').map((row) => row['Stellen-ID'])).toEqual(['ZV01', 'ZV02', 'ZV03', 'ZV04', 'ZV09', 'ZV10'])
    expect(of('Entfallen').map((row) => row['Stellen-ID'])).toEqual(['ZV05', 'ZV06', 'ZV07', 'ZV08', 'ZV08'])
    // Zustände stehen in dieser Reihenfolge: IST, SOLL, Pool 1, Pool 2, Entfallen.
    const order = [...new Set(rows.map((row) => row.Zustand))]
    expect(order).toEqual(['IST', 'SOLL', 'Pool 1 (Verbleib)', 'Pool 2 (Übergang § 613a)', 'Entfallen'])
  })

  it('führt jede Person in Pool 1 und Pool 2 mit ihrer bisherigen Stelle und trennt beide Pools', () => {
    expect(of('Pool 1 (Verbleib)').map((row) => row.Name)).toEqual([
      'Sabine Schulz',
      'Thomas Becker',
      'Laura Hoffmann',
      'Jonas Richter',
      'Jan Klein',
      'Lukas Wolf',
      'Nina Neumann',
      'Mia Weber',
    ])
    expect(of('Pool 2 (Übergang § 613a)').map((row) => row.Name)).toEqual(['Petra Richter'])
    const petra = of('Pool 2 (Übergang § 613a)')[0]
    expect(petra).toMatchObject({
      'Stellen-ID': 'ZV06',
      Personalnummer: 'b20006',
      Stellenbezeichnung: 'Spezialistin Kredit- & Darlehensabwicklung ZV',
      'Führungskraft-ID': 'ZV01',
      'Führungskraft-Name': 'Martin Leiter',
      'Stellenkapazität (FTE)': '',
      'Personen-Anteil (FTE)': '1,0',
      'BR-Zuständig': 'Ja',
    })
  })

  it('kennzeichnet Status § 613a und Widerspruch (§ 613a Abs. 6 BGB)', () => {
    const status = (name: string) => rows.find((row) => row.Zustand.startsWith('Pool') && row.Name === name)!['Status § 613a / Widerspruch']
    expect(status('Petra Richter')).toBe('Offen – Widerspruch noch möglich')
    expect(status('Nina Neumann')).toBe('Widerspruch § 613a Abs. 6')
    expect(status('Mia Weber')).toBe('Verbleib ungeklärt')

    const consented = {
      ...plan,
      sollPool: plan.sollPool.map((person) =>
        person.name === 'Petra Richter' ? { ...person, transferConsent: 'consented' as const, suggestedTargetId: 'N-ZV06' } : person,
      ),
    }
    const petra = table(csvOf(consented)).find((row) => row.Name === 'Petra Richter' && row.Zustand.startsWith('Pool'))!
    expect(petra['Status § 613a / Widerspruch']).toBe('Verzicht auf Widerspruch erklärt')
    expect(petra['Vorgeschlagene Besetzung (§ 613a)']).toBe('Zielstelle N-ZV06')
  })

  it('trägt Besetzungsvorschläge an der Stelle und – als Verweis – bei der Person im Pool ein', () => {
    const vacancy = of('SOLL').find((row) => row['Stellen-ID'] === 'ZV02')!
    expect(vacancy).toMatchObject({
      Name: 'vakant',
      Personalnummer: '',
      'Stellenkapazität (FTE)': '1,0',
      'Personen-Anteil (FTE)': '1,0',
      'Anteil (%)': '100',
      'Vorgeschlagene Besetzung (§ 613a)': 'Sabine Schulz [b20002] · 100 %',
    })
    expect(of('SOLL').find((row) => row['Stellen-ID'] === 'ZV03')!['Vorgeschlagene Besetzung (§ 613a)']).toBe('')
    const sabine = of('Pool 1 (Verbleib)').find((row) => row.Name === 'Sabine Schulz')!
    expect(sabine['Vorgeschlagene Besetzung (§ 613a)']).toBe('Vorschlag für Stelle ZV02')
  })

  it('führt Teilzeit-Besetzungen einer geteilten Stelle (n:1) als eigene Zeilen; die Anteile ergeben die Kapazität', () => {
    const unchanged = table(csvOf({ soll: ist, sollPool: [] }))
    const shared = unchanged.filter((row) => row.Zustand === 'SOLL' && row['Stellen-ID'] === 'ZV04')

    expect(shared.map((row) => [row.Name, row.Personalnummer, row['Personen-Anteil (FTE)'], row['Anteil (%)']])).toEqual([
      ['Laura Hoffmann', 'b20004', '0,6', '60'],
      ['Jonas Richter', 'b20011', '0,4', '40'],
    ])
    expect(shared.every((row) => row['Stellenkapazität (FTE)'] === '1,0')).toBe(true)
    expect(unchanged.filter((row) => row.Zustand === 'SOLL' && row['Stellen-ID'] === 'ZV08').map((row) => row['Personen-Anteil (FTE)'])).toEqual(['0,8', '0,2'])
    // Ohne Änderung entfällt nichts, und es gibt keinen Pool.
    expect(unchanged.some((row) => row.Zustand === 'Entfallen' || row.Zustand.startsWith('Pool'))).toBe(false)
  })

  it('zeigt eine Teilvakanz mit dem freien Anteil als eigene Zeile', () => {
    const soll = updateNode(ist, 'ZV04', {
      occupants: [{ name: 'Laura Hoffmann', personnelNumber: 'b20004', fte: 0.6, isInternal: true }],
    })
    const part = table(csvOf({ soll, sollPool: [] })).filter((row) => row.Zustand === 'SOLL' && row['Stellen-ID'] === 'ZV04')

    expect(part.map((row) => [row.Name, row['Personen-Anteil (FTE)'], row['Anteil (%)']])).toEqual([
      ['Laura Hoffmann', '0,6', '60'],
      ['Teilvakanz', '0,4', '40'],
    ])
    expect(part[1]['BetrVG-Befunde']).toBe('')
    expect(part[0]['BetrVG-Befunde']).toContain('Teilvakanz')
  })

  it('ordnet Befunde der Person bzw. der Stelle zu und nennt Befunde außerhalb der BR-Zuständigkeit als solche', () => {
    const removed = of('Entfallen')
    // Zwei Personen auf der entfallenen Stelle ZV08: jede Zeile trägt den Befund ihrer Person.
    expect(removed.filter((row) => row['Stellen-ID'] === 'ZV08').map((row) => row['BetrVG-Befunde'])).toEqual([
      'Entfällt im SOLL – Person im Pool',
      'Entfällt im SOLL – Person im Pool',
    ])
    expect(of('SOLL').find((row) => row['Stellen-ID'] === 'ZV04')!['BetrVG-Befunde']).toContain('Wird vakant – Ausschreibung § 93 prüfen')

    const abroad = regradeRow('PAR')
    expect(abroad['BR-Zuständig']).toBe('Nein')
    expect(abroad['BetrVG-Befunde']).toMatch(/\(außerhalb BR-Zuständigkeit\)$/)
    expect(regradeRow('FRA')).toMatchObject({ 'BR-Zuständig': 'Ja', 'BetrVG-Befunde': expect.stringContaining('Höhergruppierung') })
  })

  it('nimmt die Governance-Hinweise (hier: Überbelegung der Stelle) in die erste Zeile der Stelle auf', () => {
    // Thomas verlässt ZV03 und teilt sich ZV02 mit Sabine: 0,8 + 0,6 FTE auf einer Stelle mit der Kapazität 1,0.
    const cleared = updateNode(ist, 'ZV03', { name: '', personnelNumber: undefined })
    const soll = updateNode(cleared, 'ZV02', {
      occupants: [
        { name: 'Sabine Schulz', personnelNumber: 'b20002', fte: 0.8, isInternal: true },
        { name: 'Thomas Becker', personnelNumber: 'b20003', fte: 0.6, isInternal: true },
      ],
    })
    const lines = table(csvOf({ soll, sollPool: [] })).filter((row) => row.Zustand === 'SOLL' && row['Stellen-ID'] === 'ZV02')

    expect(lines).toHaveLength(2)
    expect(lines[0]['Governance-Hinweise']).toContain('Stellenkapazität überschritten')
    expect(lines[0]['Governance-Hinweise']).toMatch(/^(Warnung|Hinweis): /)
    expect(lines[1]['Governance-Hinweise']).toBe('')
  })

  it('kennzeichnet Governance-Hinweise außerhalb der BR-Zuständigkeit wie die Befunde zum Gesetz', () => {
    const governance: GovernanceFinding[] = [
      { rule: 'GRADING_COMMITTEE', severity: 'info', nodeIds: ['ZV01'], brRelevant: true, text: 'Im Bereich: Grading-Committee [Ziff. 5.1]', source: 'Ziff. 5.1' },
      { rule: 'MARISK', severity: 'warning', nodeIds: ['ZV01'], brRelevant: false, text: 'Ausland: MaRisk-Prüfung [Ziff. 7]', source: 'Ziff. 7' },
    ]
    const first = table(csvOf(plan, ist, governance)).find((row) => row.Zustand === 'SOLL' && row['Stellen-ID'] === 'ZV01')!

    expect(first['Governance-Hinweise']).toBe(
      'Hinweis: Im Bereich: Grading-Committee [Ziff. 5.1] | Warnung: Ausland: MaRisk-Prüfung [Ziff. 7] (außerhalb BR-Zuständigkeit)',
    )
  })

  it('lässt die IST-Zeilen auf Wunsch weg; entfallene Stellen stehen immer da', () => {
    const diff = analyzeDiff(ist, plan.soll, plan.sollPool)
    const without = table(
      exportOrgToCsv({ ist, soll: plan.soll, sollPool: plan.sollPool }, diff, checkGovernance(ist, plan.soll), { includeIst: false }),
    )
    expect(without.some((row) => row.Zustand === 'IST')).toBe(false)
    expect(without.filter((row) => row.Zustand === 'Entfallen')).toHaveLength(5)
  })

  it('ändert die übergebenen Daten nicht', () => {
    const before = structuredClone({ ist, soll: plan.soll, sollPool: plan.sollPool })
    csvOf(plan)
    expect({ ist, soll: plan.soll, sollPool: plan.sollPool }).toEqual(before)
  })
})

describe('exportOrgToCsv: Schutz vor Formel-Injektion und Quoting', () => {
  function csvWith(patch: Partial<NodeRecord>, name = '=1+1'): Row {
    const records: NodeRecord[] = [
      {
        id: 'X1',
        name,
        title: 'Referent',
        grade: 9,
        location: 'FRA',
        department: 'Bereich',
        isInternal: true,
        managerId: null,
        ...patch,
      },
    ]
    const tree = buildTree(records).tree
    return table(exportOrgToCsv({ ist: tree, soll: tree, sollPool: [] }, analyzeDiff(tree, tree, []), [])).find(
      (row) => row.Zustand === 'SOLL',
    )!
  }

  it('entschärft Textfelder, die mit =, +, - oder @ beginnen, durch ein vorangestelltes Hochkomma', () => {
    const row = csvWith({ title: '+SUMME(A1)', department: '@Abteilung', personnelNumber: '-5' }, '=HYPERLINK("http://example.test")')
    expect(row.Name).toBe(`'=HYPERLINK("http://example.test")`)
    expect(row.Stellenbezeichnung).toBe("'+SUMME(A1)")
    expect(row.Abteilung).toBe("'@Abteilung")
    expect(row.Personalnummer).toBe("'-5")
    expect(csvWith({ title: '-Neu' }).Stellenbezeichnung).toBe("'-Neu")
    // Alles andere bleibt unverändert, auch ein Gleichheitszeichen mitten im Text.
    expect(csvWith({ title: 'A=B' }, 'Anna').Stellenbezeichnung).toBe('A=B')
  })

  it('setzt Felder mit Semikolon, Anführungszeichen oder Zeilenumbruch in Anführungszeichen (RFC 4180)', () => {
    const csv = exportOrgToCsv(
      { ist: [], soll: buildTree([{ id: 'X1', name: 'Anna "Ace" Beispiel', title: 'Referent; Reporting\nund Planung', grade: 9, location: 'FRA', department: '', isInternal: true, managerId: null }]).tree, sollPool: [] },
      analyzeDiff([], [], []),
      [],
    )
    expect(csv).toContain(';"Anna ""Ace"" Beispiel";"Referent; Reporting und Planung";')
    // Zeilenumbrüche im Feld werden zu Leerzeichen: Jede Zeile bleibt ein Datensatz.
    expect(csv.split('\r\n')).toHaveLength(3)
    const [row] = table(csv)
    expect(row.Name).toBe('Anna "Ace" Beispiel')
    expect(row.Stellenbezeichnung).toBe('Referent; Reporting und Planung')
  })

  it('lässt Zahlen unverändert und schützt nur Text', () => {
    const row = csvWith({ grade: 12 }, 'Anna')
    expect(row.Grade).toBe('12')
    expect(row['Personen-Anteil (FTE)']).toBe('1,0')
    expect(row['Anteil (%)']).toBe('100')
  })
})

describe('exportOrgToCsv: Besonderheiten', () => {
  it('läuft bei einem leeren IST (Übergangs-Export, neuer Arbeitgeber) ohne Fehler: nur SOLL und Pool', () => {
    const plan = planned()
    const alt: XmlBoardState = { meta, ist, soll: plan.soll, sollPool: plan.sollPool, tom }
    const { state } = extractCarveOutState(alt, { ...DEFAULT_CARVE_OUT_OPTIONS, includeCutPositions: true, poolScope: 'allPools' })
    const diff = analyzeDiff([], state.soll, state.sollPool)
    const csv = exportOrgToCsv({ ist: [], soll: state.soll, sollPool: state.sollPool }, diff, checkGovernance([], state.soll))
    const rows = table(csv)

    expect([...new Set(rows.map((row) => row.Zustand))]).toEqual(['SOLL', 'Pool 2 (Übergang § 613a)'])
    expect(rows.filter((row) => row.Zustand === 'SOLL').map((row) => row['Stellen-ID'])).toEqual(['ZV05', 'ZV06', 'ZV07', 'ZV08'])
    // Besetzungsvorschläge stehen an den vakanten Stellen; wer widersprochen hat (Nina, ZV08), bleibt beim Alt-Arbeitgeber.
    const suggestions = Object.fromEntries(
      rows.filter((row) => row.Zustand === 'SOLL').map((row) => [row['Stellen-ID'], row['Vorgeschlagene Besetzung (§ 613a)']]),
    )
    expect(suggestions).toEqual({
      ZV05: 'Jan Klein [b20005] · 100 %',
      ZV06: 'Petra Richter [b20006] · 100 %',
      ZV07: 'Lukas Wolf [b20007] · 100 %',
      ZV08: 'Mia Weber [b20012] · 20 %',
    })
    expect(rows.filter((row) => row.Zustand === 'SOLL').every((row) => row.Name === 'vakant')).toBe(true)
    expect(csv).not.toContain('Nina')
    // Wer keiner Stelle eindeutig zugeordnet ist, liegt in Pool 2 des neuen Arbeitgebers.
    expect(rows.filter((row) => row.Zustand.startsWith('Pool')).map((row) => row.Name)).toEqual([
      'Sabine Schulz',
      'Thomas Becker',
      'Laura Hoffmann',
      'Jonas Richter',
    ])
  })

  it('gibt bei leerem Stand nur die Kopfzeile aus', () => {
    const csv = exportOrgToCsv({ ist: [], soll: [], sollPool: [] }, analyzeDiff([], [], []), [])
    expect(parseCsv(csv)).toHaveLength(1)
    expect(csv.startsWith('\uFEFFZustand;Stellen-ID;')).toBe(true)
  })

  it('gibt unter einem Fokus nur den Ausschnitt aus, wenn der Aufrufer den Teilstand übergibt', () => {
    const org = buildLargeOrg({ areas: 2, departments: 3, staff: 4 })
    const master: XmlBoardState = { meta, ist: org, soll: org, sollPool: [], tom: [] }
    const unitId = flattenTree(org).find((node) => node.department === 'Abteilung 01-02')!.id
    const { state } = extractPartialState(master, unitId)

    const full = table(exportOrgToCsv({ ist: org, soll: org, sollPool: [] }, analyzeDiff(org, org, []), []))
    const excerpt = table(exportOrgToCsv({ ist: state.ist, soll: state.soll, sollPool: state.sollPool }, analyzeDiff(state.ist, state.soll, state.sollPool), []))

    expect(full.filter((row) => row.Zustand === 'SOLL')).toHaveLength(flattenTree(org).length)
    expect(excerpt.filter((row) => row.Zustand === 'SOLL')).toHaveLength(5)
    expect(new Set(excerpt.map((row) => row.Abteilung))).toEqual(new Set(['Abteilung 01-02']))
    // Die Führungskraft der Wurzel liegt außerhalb des Ausschnitts und steht deshalb nicht in der Datei.
    expect(excerpt.find((row) => row['Stellen-ID'] === unitId)!['Führungskraft-ID']).toBe('')
  })

  it('exportiert eine Organisation mit mehr als 1.000 Stellen in kurzer Zeit', () => {
    const org = buildLargeOrg()
    const unit = flattenTree(org).find((node) => node.department === 'Abteilung 03-05')!
    const gone = new Set(flattenTree([unit]).map((node) => node.id))
    const soll = buildTree(toRecords(org).filter((record) => !gone.has(record.id))).tree
    const sollPool: PoolPerson[] = flattenTree([unit]).slice(0, 4).map((node, index) => ({
      oldNodeId: node.id,
      name: node.name,
      personnelNumber: node.personnelNumber,
      oldTitle: node.title,
      oldGrade: node.grade,
      oldLocation: node.location,
      oldDepartment: 'Abteilung 03-05',
      isInternal: true,
      ...(index % 2 === 0 ? { transfer: true } : {}),
    }))
    const diff = analyzeDiff(org, soll, sollPool)
    const governance = checkGovernance(org, soll)

    const started = performance.now()
    const csv = exportOrgToCsv({ ist: org, soll, sollPool }, diff, governance)
    const elapsed = performance.now() - started
    const rows = table(csv)

    expect(flattenTree(org).length).toBeGreaterThanOrEqual(1000)
    expect(rows.filter((row) => row.Zustand === 'IST')).toHaveLength(flattenTree(soll).length)
    expect(rows.filter((row) => row.Zustand === 'SOLL')).toHaveLength(flattenTree(soll).length)
    expect(rows.filter((row) => row.Zustand === 'Entfallen')).toHaveLength(gone.size)
    expect(rows.filter((row) => row.Zustand.startsWith('Pool'))).toHaveLength(4)
    expect(elapsed).toBeLessThan(2000)
  })
})

describe('exportTomToCsv', () => {
  const heads = capabilityHeads(ist, tom)
  const csv = exportTomToCsv(tom, summarizeTom(tom, heads), heads)
  const rows = parseCsv(csv)

  it('hat BOM, Semikolon, CRLF und die vereinbarten Spalten', () => {
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv.endsWith('\r\n')).toBe(true)
    expect(rows[0]).toEqual([
      'ID',
      'Funktionsblock',
      'Abteilung',
      'Standort',
      'IST-FTE',
      'IST-Köpfe',
      'Verbleib Bank SE (FTE)',
      'Übergang § 613a (FTE)',
      'Abbau netto (FTE)',
      'Aufbau (FTE)',
      'Nicht zugeordnet (FTE)',
      'Quell-Stellen',
      'Begründung',
    ])
    expect([...TOM_CSV_COLUMNS]).toEqual(rows[0])
    expect(rows.every((cells) => cells.length === TOM_CSV_COLUMNS.length)).toBe(true)
  })

  it('führt je Funktionsblock FTE mit Dezimalkomma, Köpfe, Quell-Stellen und Begründung', () => {
    expect(rows[3]).toEqual([
      'CAP03',
      'Kredit- & Darlehensabwicklung ZV',
      'Zahlungsverkehr',
      'FRA',
      '3,0',
      '4',
      '0,0',
      '2,0',
      '1,0',
      '0,0',
      '0,0',
      'ZV06, ZV07, ZV08',
      '2,0 FTE gehen im Betriebsübergang (§ 613a BGB) an die Käufer-Gesellschaft (NewCo) über; 1,0 FTE Synergieeffekt.',
    ])
    // Die Begründung enthält ein Semikolon und steht deshalb in Anführungszeichen.
    expect(csv).toContain(';"2,0 FTE gehen im Betriebsübergang (§ 613a BGB) an die Käufer-Gesellschaft (NewCo) über; 1,0 FTE Synergieeffekt."\r\n')
  })

  it('schließt mit einer Summenzeile über alle Funktionsblöcke', () => {
    expect(rows).toHaveLength(tom.length + 2)
    expect(rows[rows.length - 1]).toEqual(['', 'Summe', '', '', '10,0', '12', '6,0', '2,0', '2,0', '0,0', '0,0', '', ''])
  })

  it('weist nicht zugeordnete FTE und Aufbau aus und entschärft Formeln im Namen', () => {
    const odd: TomCapability[] = [
      { ...tom[2], name: '=Kredit', sollKeepFte: 1, sollTransferFte: 0, sollCutFte: 0, sollNewFte: 1.5, rationale: '' },
    ]
    const [, row, total] = parseCsv(exportTomToCsv(odd, summarizeTom(odd)))
    expect(row[1]).toBe("'=Kredit")
    expect(row.slice(4, 11)).toEqual(['3,0', '', '1,0', '0,0', '0,0', '1,5', '2,0'])
    // Ohne Angabe der Köpfe bleiben die Spalten leer.
    expect(total.slice(4, 11)).toEqual(['3,0', '', '1,0', '0,0', '0,0', '1,5', '2,0'])
  })

  it('läuft auch ohne Funktionsblöcke und bei einem Ziel-TOM mit IST 0', () => {
    expect(parseCsv(exportTomToCsv([], summarizeTom([]))).map((cells) => cells[1])).toEqual(['Funktionsblock', 'Summe'])

    const target = extractCarveOutState(
      { meta: SAMPLE_HYBRID_BANK.meta, ist: SAMPLE_HYBRID_BANK.ist, soll: [], sollPool: [], tom: SAMPLE_HYBRID_BANK.tom },
      DEFAULT_CARVE_OUT_OPTIONS,
    ).state.tom
    const [, first] = parseCsv(exportTomToCsv(target, summarizeTom(target)))
    // Ziel-TOM beim neuen Arbeitgeber: IST 0, das Übergangsvolumen steht als Aufbau (2,0 FTE), nichts ist offen.
    expect(first.slice(4, 11)).toEqual(['0,0', '', '0,0', '0,0', '0,0', '2,0', '0,0'])
  })
})

describe('exportTomToCsv: TSA, Mindestbedarf und Szenario', () => {
  const block = (patch: Partial<TomCapability>): TomCapability => ({
    id: 'CAP10',
    name: 'IT-Betrieb',
    department: 'IT/Infrastruktur',
    location: 'FRA',
    targetGrade: null,
    istFte: 6,
    sollKeepFte: 2,
    sollTransferFte: 1.5,
    sollCutFte: 0.5,
    sollNewFte: 0,
    sourceNodeIds: ['ZV05'],
    rationale: '',
    ...patch,
  })
  const ownMonths = block({ tsaFte: 2, tsaDurationMonths: 24, operationalDemandFte: 4 })
  const defaultMonths = block({ id: 'CAP11', name: 'Service Desk', tsaFte: 1.5 })
  const demandOnly = block({ id: 'CAP12', name: 'Recht', operationalDemandFte: 0 })
  const plain = block({ id: 'CAP13', name: 'Reporting' })
  const capabilities = [ownMonths, defaultMonths, demandOnly, plain]
  const csvOf = (blocks: readonly TomCapability[], options?: Parameters<typeof exportTomToCsv>[3]) =>
    exportTomToCsv(blocks, summarizeTom(blocks), undefined, options)
  /** Die Zellen hinter den bisherigen Spalten der TOM-Bilanz, je Zeile. */
  const extra = (csv: string) => parseCsv(csv).map((cells) => cells.slice(TOM_CSV_COLUMNS.length))

  it('hängt TSA, Laufzeit, Mindestbedarf und Szenario hinter die bisherigen Spalten, wenn ein Block TSA oder Mindestbedarf trägt', () => {
    const csv = csvOf(capabilities, { scenarioName: 'BR-Gegenentwurf; kurzes TSA' })
    const rows = parseCsv(csv)

    expect(rows[0]).toEqual([...TOM_CSV_COLUMNS, 'TSA (FTE)', 'TSA-Laufzeit (Monate)', 'Mindestbedarf (FTE)', 'Szenario'])
    expect([...TOM_CSV_TSA_COLUMNS]).toEqual(['TSA (FTE)', 'TSA-Laufzeit (Monate)', 'Mindestbedarf (FTE)', 'Szenario'])
    expect(rows.every((cells) => cells.length === TOM_CSV_COLUMNS.length + 4)).toBe(true)
    // Mindestbedarf: erfasst (auch 0,0) oder leer; die Summenzeile addiert TSA und den erfassten Mindestbedarf.
    expect(extra(csv).slice(1)).toEqual([
      ['2,0', '24', '4,0', 'BR-Gegenentwurf; kurzes TSA'],
      ['1,5', '36', '', 'BR-Gegenentwurf; kurzes TSA'],
      ['0,0', '', '0,0', 'BR-Gegenentwurf; kurzes TSA'],
      ['0,0', '', '', 'BR-Gegenentwurf; kurzes TSA'],
      ['3,5', '', '4,0', ''],
    ])
    // Das Semikolon im Namen des Szenarios steht in Anführungszeichen (RFC 4180).
    expect(csv).toContain(';"BR-Gegenentwurf; kurzes TSA"\r\n')
    // Die bisherigen Spalten bleiben unverändert (FTE mit Dezimalkomma, Verbleib ohne TSA).
    expect(rows[1].slice(0, 4)).toEqual(['CAP10', 'IT-Betrieb', 'IT/Infrastruktur', 'FRA'])
    expect(rows[1].slice(4, 6)).toEqual(['6,0', ''])
    expect(rows[1].slice(6, 10)).toEqual(['2,0', '1,5', '0,5', '0,0'])
  })

  it('nimmt für Blöcke mit TSA ohne eigene Laufzeit die Standard-Laufzeit des Szenarios, sonst 36 Monate', () => {
    const months = (options?: Parameters<typeof exportTomToCsv>[3]) =>
      extra(csvOf(capabilities, options))
        .slice(1, 5)
        .map((cells) => cells[1])

    expect(months()).toEqual(['24', '36', '', ''])
    expect(months({ defaultTsaMonths: 18 })).toEqual(['24', '18', '', ''])
    expect(months({ defaultTsaMonths: 0 })).toEqual(['24', '36', '', ''])
    // Ohne Szenario bleibt dessen Spalte leer, mit TSA stehen die Spalten trotzdem.
    expect(extra(csvOf(capabilities)).slice(1).every((cells) => cells[3] === '')).toBe(true)
  })

  it('führt bei einem benannten Szenario auch ohne TSA und Mindestbedarf alle vier Spalten', () => {
    const csv = csvOf([plain], { scenarioName: ' Management-Plan ' })

    expect(extra(csv)).toEqual([[...TOM_CSV_TSA_COLUMNS], ['0,0', '', '', 'Management-Plan'], ['0,0', '', '', '']])
  })

  it('lässt die Datei ohne TSA, Mindestbedarf und Szenario byteweise unverändert', () => {
    const blocks = [plain, block({ id: 'CAP14', name: 'Controlling' })]
    const base = exportTomToCsv(blocks, summarizeTom(blocks))

    expect(csvOf(blocks, {})).toBe(base)
    expect(csvOf(blocks, { scenarioName: '  ', defaultTsaMonths: 12 })).toBe(base)
    expect(parseCsv(base)[0]).toEqual([...TOM_CSV_COLUMNS])
    expect(base).not.toMatch(/TSA|Mindestbedarf|Szenario/)
    // Ein TSA von 0 und eine ungültige Laufzeit zählen nicht als Angabe.
    expect(csvOf([{ ...blocks[0], tsaFte: 0, tsaDurationMonths: 0 }, blocks[1]])).toBe(base)
  })
})

describe('exportOrgToCsv: Perimeter, Reifegrad und TSA', () => {
  const rec = (id: string, name: string, managerId: string | null, department = ''): NodeRecord => ({
    id,
    name,
    title: managerId === null ? 'Bereichsleitung' : 'Sachbearbeiter/in',
    grade: 9,
    location: 'FRA',
    department,
    isInternal: true,
    managerId,
  })
  const records = [
    rec('A1', 'Chefin Eins', null, 'Betrieb'),
    rec('A2', 'Lena Leitung', 'A1', 'IT'),
    rec('A3', 'Tom Techniker', 'A2'),
    rec('A4', 'Uta Ulm', 'A2'),
    rec('B2', 'Uwe Unit', 'A1', 'Recht'),
    rec('B3', 'Vera Voll', 'B2'),
  ]
  const before = buildTree(records).tree
  const after = buildTree(records.filter((record) => record.id !== 'A4')).tree
  const pool: PoolPerson[] = [
    { oldNodeId: 'A4', name: 'Uta Ulm', oldTitle: 'Sachbearbeiter/in', oldGrade: 9, oldLocation: 'FRA', oldDepartment: 'IT', isInternal: true, transfer: true },
    { oldNodeId: 'X99', name: 'Max Muster', oldTitle: '', oldGrade: null, oldLocation: 'FRA', oldDepartment: '', isInternal: true },
  ]
  // A2 und alles darunter: Carve-out, Reifegrad 2; A4 ist selbst hybrid und erbt nur den Reifegrad; B2 verbleibt in der Bank SE.
  const TAGS: UnitTags = { A2: { perimeter: 'carveout', stage: 2 }, A4: { perimeter: 'hybrid' }, B2: { perimeter: 'retained' } }
  const TSA = new Map([
    ['A3', { fte: 2, months: 36 }],
    ['B3', { fte: 0, months: 12 }],
  ])
  const CARVE_OUT = 'Käufer § 613a (Carve-Out)'
  const HYBRID = 'Hybride Einheit (Split / Reorg & TSA)'
  const RETAINED = 'Bank SE (Retained / Out-of-Scope)'
  const exportCsv = (options?: CsvOptions) =>
    exportOrgToCsv({ ist: before, soll: after, sollPool: pool }, analyzeDiff(before, after, pool), [], options)
  /** Datenzeilen als Objekt je Zeile nach den Spaltennamen der Kopfzeile (auch für Spalten außerhalb von `CSV_COLUMNS`). */
  const byHeader = (csv: string): Record<string, string>[] => {
    const [header, ...rows] = parseCsv(csv)
    return rows.map((cells) => Object.fromEntries(header.map((name, index) => [name, cells[index]])))
  }

  it('führt je Stelle die wirksame Triage, den Reifegrad und das TSA: eigene Angabe, sonst die des nächsten Vorfahren', () => {
    const csv = exportCsv({ unitTags: TAGS, tsa: TSA })
    const rows = parseCsv(csv)

    expect(rows[0]).toEqual([...CSV_COLUMNS, 'Perimeter', 'Reifegrad', 'TSA (FTE/Monate)'])
    expect([...CSV_COCKPIT_COLUMNS]).toEqual(['Perimeter', 'Reifegrad', 'TSA (FTE/Monate)'])
    expect(rows.every((cells) => cells.length === CSV_COLUMNS.length + 3)).toBe(true)

    const tagged = byHeader(csv).map((row) => [row.Zustand, row['Stellen-ID'], row.Perimeter, row.Reifegrad, row['TSA (FTE/Monate)']])
    const continued = [
      ['A1', '', '1', ''],
      ['A2', CARVE_OUT, '2', ''],
      ['A3', CARVE_OUT, '2', '2,0 / 36'],
      ['B2', RETAINED, '1', ''],
      ['B3', RETAINED, '1', ''],
    ]
    expect(tagged).toEqual([
      ...continued.map((cells) => ['IST', ...cells]),
      ...continued.map((cells) => ['SOLL', ...cells]),
      // Pool: Triage und Reifegrad der bisherigen Stelle, ohne TSA; unbekannte Stellen bleiben leer.
      ['Pool 1 (Verbleib)', 'X99', '', '', ''],
      ['Pool 2 (Übergang § 613a)', 'A4', HYBRID, '2', ''],
      ['Entfallen', 'A4', HYBRID, '2', ''],
    ])
  })

  it('lässt die Datei ohne Angaben zu Perimeter und TSA byteweise unverändert', () => {
    const base = exportCsv()

    expect(parseCsv(base)[0]).toEqual([...CSV_COLUMNS])
    expect(exportCsv({})).toBe(base)
    expect(exportCsv({ unitTags: {}, tsa: new Map() })).toBe(base)
    expect(exportCsv({ unitTags: { A2: {} } })).toBe(base)
  })

  it('hängt die Spalten auch an, wenn nur Perimeter oder nur TSA angegeben ist; die andere Angabe bleibt leer', () => {
    const onlyTsa = byHeader(exportCsv({ tsa: TSA }))
    expect(Object.keys(onlyTsa[0]).slice(-3)).toEqual([...CSV_COCKPIT_COLUMNS])
    expect(onlyTsa.every((row) => row.Perimeter === '' && row.Reifegrad === '')).toBe(true)
    expect(onlyTsa.find((row) => row.Zustand === 'SOLL' && row['Stellen-ID'] === 'A3')!['TSA (FTE/Monate)']).toBe('2,0 / 36')

    const onlyTags = byHeader(exportCsv({ unitTags: { B2: { stage: 4 } }, includeIst: false }))
    expect(onlyTags.some((row) => row.Zustand === 'IST')).toBe(false)
    expect(onlyTags.every((row) => row['TSA (FTE/Monate)'] === '')).toBe(true)
    expect(onlyTags.find((row) => row['Stellen-ID'] === 'B3')).toMatchObject({ Perimeter: '', Reifegrad: '4' })
    expect(onlyTags.find((row) => row['Stellen-ID'] === 'A1')).toMatchObject({ Perimeter: '', Reifegrad: '1' })
  })

  it('bleibt als HR-Rücklauf lesbar: Die zusätzlichen Spalten werden überlesen', () => {
    const plain = parseSollReturnInput(exportCsv(), { existingPool: pool })
    const extended = parseSollReturnInput(exportCsv({ unitTags: TAGS, tsa: TSA }), { existingPool: pool })

    expect(extended.issues).toEqual(plain.issues)
    expect(extended.warnings).toEqual(plain.warnings)
    expect(extended.counts).toEqual(plain.counts)
    expect(extended.soll).toEqual(plain.soll)
    expect(extended.pool).toEqual(plain.pool)
    expect(flattenTree(extended.soll).map((node) => node.id)).toEqual(['A1', 'A2', 'A3', 'B2', 'B3'])
  })

  it('berechnet die wirksame Triage einer Organisation mit mehr als 1.000 Stellen in kurzer Zeit', () => {
    const org = buildLargeOrg()
    const unit = flattenTree(org).find((node) => node.department === 'Abteilung 03-05')!
    const diff = analyzeDiff(org, org, [])

    const started = performance.now()
    const csv = exportOrgToCsv({ ist: org, soll: org, sollPool: [] }, diff, [], {
      unitTags: { [unit.id]: { perimeter: 'carveout', stage: 3 } },
    })
    const elapsed = performance.now() - started
    const soll = byHeader(csv).filter((row) => row.Zustand === 'SOLL')

    expect(flattenTree(org).length).toBeGreaterThanOrEqual(1000)
    expect(new Set(soll.filter((row) => row.Perimeter === CARVE_OUT).map((row) => row['Stellen-ID']))).toEqual(
      new Set(flattenTree([unit]).map((node) => node.id)),
    )
    expect(soll.filter((row) => row.Perimeter === '').every((row) => row.Reifegrad === '1')).toBe(true)
    expect(elapsed).toBeLessThan(2000)
  })
})

describe('csvFileName', () => {
  const named = (patch: Partial<MeetingMeta>): MeetingMeta => ({ title: 'Reorganisation PWM', division: '', meetingDate: '', agendaItem: '', ...patch })

  it('lautet BR-OrgBoard_Daten_<Titel>_<Datum>.csv bzw. BR-OrgBoard_TOM_<Titel>_<Datum>.csv', () => {
    expect(csvFileName('daten', named({ meetingDate: '2026-12-09' }), '2026-12-06')).toBe('BR-OrgBoard_Daten_Reorganisation-PWM_2026-12-09.csv')
    expect(csvFileName('tom', named({}), '2026-12-06')).toBe('BR-OrgBoard_TOM_Reorganisation-PWM_2026-12-06.csv')
    expect(csvFileName('daten', named({ title: '  ' }), '2026-12-06')).toBe('BR-OrgBoard_Daten_Reorganisation_2026-12-06.csv')
  })
})

describe('Zeilen je Besetzung', () => {
  it('ergibt bei 10 Stellen mit 12 Köpfen (Job-Sharing auf ZV04 und ZV08) 12 Zeilen', () => {
    const rows = table(csvOf({ soll: ist, sollPool: [] })).filter((row) => row.Zustand === 'IST')
    const positions = new Set(rows.map((row) => row['Stellen-ID']))
    const persons = (node: EmployeeNode) => (node.occupants ? node.occupants.length : 1)

    expect(positions.size).toBe(10)
    expect(rows).toHaveLength(12)
    expect(flattenTree(ist).reduce((sum, node) => sum + persons(node), 0)).toBe(12)
  })
})

describe('HR-Rücklauf: das exportierte CSV als neuer SOLL-Stand', () => {
  const plan = planned()
  const csv = csvOf(plan)
  // Die Hinweise der Personen im Pool stehen nicht im CSV; der bisherige Pool des Boards liefert sie.
  const result = parseSollReturnInput(csv, { existingPool: plan.sollPool })
  const node = (tree: OrgTree, id: string) => flattenTree(tree).find((entry) => entry.id === id)!
  /** Das CSV nennt Pool 1 vor Pool 2: Die Reihenfolge im Pool ist dort eine andere. */
  const byNumber = (pool: readonly PoolPerson[] = []) =>
    [...pool].sort((a, b) => (a.personnelNumber ?? '').localeCompare(b.personnelNumber ?? ''))

  it('liest die Datei ohne Fehler, auch wenn jede fortgeführte Stelle als IST und als SOLL darin steht', () => {
    expect(result.issues).toEqual([])
    expect(result.warnings).toEqual([])
    const rows = table(csv)
    expect(result.counts).toEqual({
      soll: flattenTree(plan.soll).length,
      pool1: rows.filter((row) => row.Zustand === CSV_STATES.pool1).length,
      pool2: rows.filter((row) => row.Zustand === CSV_STATES.pool2).length,
      ist: rows.filter((row) => row.Zustand === CSV_STATES.ist).length,
      removed: rows.filter((row) => row.Zustand === CSV_STATES.removed).length,
    })
    expect(parseQuickInput(csv).issues).toHaveLength(1)
  })

  it('stellt das SOLL einschließlich Job-Sharing (n:1), Vakanzen, Teilvakanz und Besetzungsvorschlag wieder her', () => {
    // Die Spalte „OHB-Strukturrolle“ nennt auch aus dem Titel erkannte Rollen: Eine ausdrückliche Rolle, die der Titel ohnehin
    // ergibt, bleibt danach ungesetzt; wirksam ist dieselbe Rolle.
    const withoutRole = (tree: OrgTree) => toRecords(tree).map(({ structureRole: _role, ...rest }) => rest)
    const roles = (tree: OrgTree) => flattenTree(tree).map((entry) => structureRoleOf(entry))
    expect(flattenTree(result.soll).map((entry) => entry.id)).toEqual(flattenTree(plan.soll).map((entry) => entry.id))
    expect(withoutRole(result.soll)).toEqual(withoutRole(plan.soll))
    expect(roles(result.soll)).toEqual(roles(plan.soll))
    expect(node(result.soll, 'ZV02').suggestedOccupants).toEqual([
      { name: 'Sabine Schulz', personnelNumber: 'b20002', fte: 1, isInternal: true },
    ])
    // Job-Sharing: ZV04 hat zwei Besetzungen (60 % und 40 %), ZV08 zwei mit freier Teilkapazität bzw. Teilvakanz.
    expect(node(result.soll, 'ZV04')).toEqual(node(plan.soll, 'ZV04'))
  })

  it('stellt den Mitarbeiter-Pool mit Pool 1, Pool 2, Stand der Unterrichtung und Widerspruch wieder her', () => {
    expect(result.pool).toHaveLength(plan.sollPool.length)
    expect(byNumber(result.pool)).toEqual(byNumber(plan.sollPool))
    expect(result.pool?.some((person) => person.transfer)).toBe(true)
    expect(result.pool?.some((person) => !person.transfer && person.objected613a)).toBe(true)
  })

  it('führt zu keinem Befund, wenn HR nichts ändert: SOLL und Pool entsprechen dem Stand vor dem Export', () => {
    // Die Position im Pool (poolIndex) ist eine andere, weil das CSV Pool 1 vor Pool 2 nennt.
    const keys = (findings: readonly DiffFinding[]) =>
      findings.map((finding) => JSON.stringify({ ...finding, poolIndex: undefined })).sort()
    const before = analyzeDiff(ist, plan.soll, plan.sollPool).findings
    const after = analyzeDiff(ist, result.soll, result.pool ?? []).findings
    expect(keys(after)).toEqual(keys(before))
  })
})
