// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { Departure, MeetingMeta, PoolPerson, RestructuringScenario, TomCapability, UnitTags } from '../types.ts'
import type { DecisionMap } from './decisions.ts'
import { IST, META, buildSoll } from './testScenario.ts'
import { flattenTree } from './tree.ts'
import { addNode, buildTree, updateNode, type NodeRecord } from './treeEdit.ts'
import {
  XML_BASE_FORMAT_VERSION,
  XML_FORMAT_VERSION,
  exportToXml,
  importFromXml,
  xmlFileName,
  xmlFormatVersionFor,
  type XmlBoardState,
} from './xmlSerialization.ts'

const TOM: TomCapability[] = [
  {
    id: 'CAP01',
    name: 'Inlands- & SEPA-Zahlungsverkehr',
    department: 'Ordering',
    location: 'FRA',
    targetGrade: 9,
    istFte: 4,
    sollKeepFte: 3,
    sollTransferFte: 0,
    sollCutFte: 1,
    sollNewFte: 0.5,
    sourceNodeIds: ['P003', 'P004'],
    rationale: 'Volumenrückgang nach Verkauf\nzweite Zeile mit <Sonderzeichen> & „Anführungszeichen“',
  },
  {
    id: 'CAP02',
    name: 'Neuer Block',
    department: '',
    location: 'DUS',
    targetGrade: null,
    istFte: 0,
    sollKeepFte: 0,
    sollTransferFte: 0,
    sollCutFte: 0,
    sollNewFte: 2.25,
    sourceNodeIds: [],
    rationale: '',
  },
]

const POOL: PoolPerson[] = [
  {
    oldNodeId: 'P003',
    name: 'Carla Ärger',
    personnelNumber: '0001234',
    oldTitle: 'Sachbearbeiterin',
    oldGrade: 9,
    oldLocation: 'FRA',
    oldDepartment: 'Ordering',
    isInternal: true,
    fte: 0.5,
    note: 'Netto-Abbau lt. SOLL-TOM: „Inland & SEPA“',
    transfer: true,
  },
  { oldNodeId: '', name: '', personnelNumber: 'x123456', oldTitle: '', oldGrade: null, oldLocation: 'PAR', oldDepartment: '', isInternal: false },
]

function state(): XmlBoardState {
  const soll = updateNode(updateNode(buildSoll(), 'P004', { fte: 0.6, structureRole: 'fachstruktur' }), 'P001', {
    personnelNumber: 'b10003',
  })
  return { meta: META, ist: IST, soll, sollPool: POOL, tom: TOM }
}

const CREATED = '2026-12-06'

describe('XML-Speicherung: exportToXml und importFromXml', () => {
  it('stellt Sitzungsdaten, IST, SOLL, Pool und TOM unverändert wieder her', () => {
    const original = state()
    const imported = importFromXml(exportToXml(original, { createdAt: CREATED }))

    expect(imported.meta).toEqual(original.meta)
    expect(imported.ist).toEqual(original.ist)
    expect(imported.soll).toEqual(original.soll)
    expect(imported.sollPool).toEqual(original.sollPool)
    expect(imported.tom).toEqual(original.tom)
    expect(flattenTree(imported.soll).find((node) => node.id === 'P004')).toMatchObject({
      fte: 0.6,
      structureRole: 'fachstruktur',
    })
  })

  it('schreibt ein lesbares Dokument mit Kopf, Wurzelelement und den fünf Abschnitten', () => {
    const xml = exportToXml(state(), { createdAt: CREATED })

    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<brOrgBoard formatVersion="2" createdAt="2026-12-06">\n')).toBe(true)
    expect(XML_FORMAT_VERSION).toBe(3)
    expect(XML_BASE_FORMAT_VERSION).toBe(2)
    expect(xml.endsWith('</brOrgBoard>\n')).toBe(true)
    const order = ['<meta>', '<istOrg>', '<tom>', '<sollOrg>', '<sollPool>'].map((tag) => xml.indexOf(tag))
    expect(order.every((position) => position > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)

    // Eingerückt und geschachtelt: Die Unterstellung steht in der Verschachtelung, nicht in einem Attribut.
    expect(xml).toContain('\n    <node id="P001" name="Anna" title="Bereichsleitung" grade="14" location="FRA" department="PWM" isInternal="true">\n      <node id="P002"')
    expect(xml).toContain('<titel>Reorganisation PWM</titel>')
    expect(xml).toContain('<sitzungsdatum>2026-12-09</sitzungsdatum>')
  })

  it('schreibt optionale Angaben nur, wenn sie gesetzt sind', () => {
    const plain = exportToXml({ meta: META, ist: IST, soll: IST, sollPool: [], tom: [] }, { createdAt: CREATED })
    expect(plain).not.toMatch(/personnelNumber|structureRole|isExecutive|fte=|manager|<source|<rationale|<poolPerson|<capability/)
    expect(plain).toMatch(/<tom\s*\/>/)
    expect(plain).toMatch(/<sollPool\s*\/>/)

    const detailed = exportToXml(state(), { createdAt: CREATED })
    expect(detailed).toContain('personnelNumber="b10003"')
    expect(detailed).toContain('personnelNumber="0001234"')
    expect(detailed).toContain('fte="0.6" structureRole="fachstruktur"')
    expect(detailed.match(/transfer="true"/g)).toHaveLength(1)
  })

  it('maskiert Sonderzeichen über die DOM-Schnittstellen und übersteht Umlaute, Anführungszeichen und Emoji', () => {
    const tricky: MeetingMeta = { title: 'Müller & Söhne <Süd> "Test" \'x\' 😀', division: '<![CDATA[x]]>', meetingDate: '', agendaItem: 'a]]>b' }
    const ist = addNode(IST, 'P001', 'P010', {
      name: 'Ärztin & <Dr.> "Eva" Öztürk',
      title: "Referent's <b>fett</b> & so",
      grade: 10,
      location: 'FRA',
      department: 'Recht & Compliance',
      isInternal: true,
    })
    const xml = exportToXml({ meta: tricky, ist, soll: ist, sollPool: [], tom: TOM }, { createdAt: CREATED })

    expect(xml).toContain('Müller &amp; Söhne &lt;Süd&gt; "Test" \'x\' 😀')
    expect(xml).toContain('name="Ärztin &amp; &lt;Dr.&gt; &quot;Eva&quot; Öztürk"')
    expect(xml).not.toContain('<b>fett</b>')
    const imported = importFromXml(xml)
    expect(imported.meta).toEqual(tricky)
    expect(imported.ist).toEqual(ist)
    expect(imported.tom).toEqual(TOM)
  })

  it('verwirft Zeichen, die XML nicht kennt, statt eine ungültige Datei zu schreiben', () => {
    const ist = addNode(IST, 'P001', 'P010', {
      name: 'Anna\u0001 Test\u000B',
      title: 'Titel\uFFFE',
      grade: null,
      location: 'FRA',
      department: '',
      isInternal: true,
    })
    const imported = importFromXml(exportToXml({ meta: META, ist, soll: ist, sollPool: [], tom: [] }))
    expect(flattenTree(imported.ist).find((node) => node.id === 'P010')).toMatchObject({ name: 'Anna Test', title: 'Titel' })
  })

  it('ersetzt Zeilenumbrüche in Attributen durch Leerzeichen, erhält sie aber in der Begründung', () => {
    const ist = addNode(IST, 'P001', 'P010', {
      name: 'Anna',
      title: 'Zeile 1\nZeile 2',
      grade: null,
      location: 'FRA',
      department: '',
      isInternal: true,
    })
    const imported = importFromXml(exportToXml({ meta: META, ist, soll: ist, sollPool: [], tom: TOM }))
    expect(flattenTree(imported.ist).find((node) => node.id === 'P010')?.title).toBe('Zeile 1 Zeile 2')
    expect(imported.tom[0].rationale).toBe(TOM[0].rationale)
  })

  it('stellt eine leere Organisation wieder her', () => {
    const imported = importFromXml(exportToXml({ meta: { ...META, meetingDate: '' }, ist: [], soll: [], sollPool: [], tom: [] }))
    expect(imported).toEqual({ meta: { ...META, meetingDate: '' }, ist: [], soll: [], sollPool: [], tom: [] })
  })

  it('öffnet ältere und handgeschriebene Dateien ohne tom, sollPool und meta mit leeren Angaben', () => {
    const imported = importFromXml(
      '<brOrgBoard><istOrg><node id="A" name="Anna" location="Frankfurt"><node id="B" location="FRA"/></node></istOrg><sollOrg/></brOrgBoard>',
    )
    expect(imported.tom).toEqual([])
    expect(imported.sollPool).toEqual([])
    expect(imported.soll).toEqual([])
    expect(imported.meta).toEqual({ title: '', division: '', meetingDate: '', agendaItem: '' })
    // Ohne Attribute gelten Standardwerte; der Standort wird wie überall normalisiert, die Unterstellung folgt der Schachtelung.
    expect(imported.ist[0]).toMatchObject({ id: 'A', location: 'FRA', isInternal: true, grade: null, isBrRelevant: true })
    expect(imported.ist[0].children[0]).toMatchObject({ id: 'B', managerId: 'A', name: '' })
    expect(importFromXml('<?xml version="1.0"?><brOrgBoard formatVersion="1"><istOrg/><sollOrg/></brOrgBoard>').ist).toEqual([])
    expect(importFromXml('\uFEFF<brOrgBoard><istOrg/><sollOrg/></brOrgBoard>').ist).toEqual([])
  })

  it('liest ein ungültiges Sitzungsdatum als leer und ignoriert unbekannte Elemente', () => {
    const imported = importFromXml(
      '<brOrgBoard><meta><titel> Titel </titel><sitzungsdatum>morgen</sitzungsdatum></meta><zukunft x="1"/><istOrg/><sollOrg/></brOrgBoard>',
    )
    expect(imported.meta).toEqual({ title: 'Titel', division: '', meetingDate: '', agendaItem: '' })
  })
})

describe('XML-Speicherung: Fehlerfälle', () => {
  const file = (body: string, root = 'brOrgBoard') => `<${root}>${body}</${root}>`
  const ORG = '<istOrg/><sollOrg/>'

  it('weist leere, kaputte und fremde Dateien mit deutscher Meldung ab', () => {
    expect(() => importFromXml('')).toThrow('Die XML-Datei ist leer.')
    expect(() => importFromXml('   \n ')).toThrow('Die XML-Datei ist leer.')
    expect(() => importFromXml('<brOrgBoard><istOrg></brOrgBoard>')).toThrow('Die Datei ist kein gültiges XML')
    expect(() => importFromXml('kein xml')).toThrow('Die Datei ist kein gültiges XML')
    expect(() => importFromXml(file(ORG, 'andere'))).toThrow('Das Wurzelelement muss „brOrgBoard“ heißen (gefunden: „andere“)')
    expect(() => importFromXml('---\nist: []\n---')).toThrow('kein gültiges XML')
  })

  it('lehnt DOCTYPE und Entitäten ab', () => {
    const bomb = '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "aaaa">]><brOrgBoard><istOrg/><sollOrg/></brOrgBoard>'
    expect(() => importFromXml(bomb)).toThrow('DOCTYPE- oder ENTITY-Deklaration')
    expect(() => importFromXml('<!doctype html><brOrgBoard/>')).toThrow('DOCTYPE')
  })

  it('lehnt unbekannte Formatversionen ab', () => {
    for (const version of ['4', '0', 'zwei', '2.5', '']) {
      expect(() => importFromXml(`<brOrgBoard formatVersion="${version}"><istOrg/><sollOrg/></brOrgBoard>`), version).toThrow(
        `Das Dateiformat „${version}“ wird nicht unterstützt (unterstützt: 1 bis 3)`,
      )
    }
  })

  it('verlangt die Abschnitte IST und SOLL', () => {
    expect(() => importFromXml(file('<sollOrg/>'))).toThrow('In der XML-Datei fehlt der Abschnitt „istOrg“.')
    expect(() => importFromXml(file('<istOrg/>'))).toThrow('In der XML-Datei fehlt der Abschnitt „sollOrg“.')
  })

  it('weist ungültige Werte mit Abschnitt und Stelle ab', () => {
    const org = (attributes: string) => file(`<istOrg><node id="A" location="FRA"/><node id="B" ${attributes}/></istOrg><sollOrg/>`)
    expect(() => importFromXml(org('grade="hoch"'))).toThrow('Abschnitt „istOrg“, Stelle 2: „grade“ muss eine ganze Zahl oder leer sein.')
    expect(() => importFromXml(org('isInternal="vielleicht"'))).toThrow('Stelle 2: „isInternal“ muss true oder false sein.')
    expect(() => importFromXml(org('structureRole="chef"'))).toThrow('Stelle 2: „structureRole“ muss leer oder eine der Rollen')
    for (const fte of ['1.5', '0', '0,5', 'halb', '-1']) {
      expect(() => importFromXml(org(`fte="${fte}"`)), fte).toThrow('Stelle 2: „fte“ muss eine Zahl von 0,1 bis 1,0 sein.')
    }
    expect(() => importFromXml(file('<istOrg><node location="FRA"/></istOrg><sollOrg/>'))).toThrow('Stelle 1: Das Attribut „id“ fehlt.')
    expect(importFromXml(org('fte="1"')).ist[1]).not.toHaveProperty('fte')
    expect(importFromXml(org('structureRole="Teamleiter" fte="0.5"')).ist[1]).toMatchObject({ structureRole: 'teamleitung', fte: 0.5 })
    expect(() => importFromXml(org('isExecutive="ja"'))).toThrow('Stelle 2: „isExecutive“ muss true oder false sein.')
    expect(importFromXml(org('isExecutive="false"')).ist[1]).not.toHaveProperty('isExecutive')
  })

  it('speichert die Kennzeichnung als Stelle leitender Angestellter und stellt sie wieder her', () => {
    const soll = updateNode(buildSoll(), 'P002', { isExecutive: true })
    const xml = exportToXml({ meta: META, ist: IST, soll, sollPool: [], tom: [] }, { createdAt: CREATED })

    expect(xml).toContain('<node id="P002" name="Bernd" title="Head of Ordering" grade="12" location="FRA" department="Ordering" isInternal="true" isExecutive="true">')
    expect(xml.match(/isExecutive=/g)).toHaveLength(1)
    const imported = importFromXml(xml)
    expect(imported.soll).toEqual(soll)
    expect(imported.ist).toEqual(IST)
  })

  it('meldet doppelte Kennungen und Personalnummern wie die übrigen Importe', () => {
    expect(() => importFromXml(file('<istOrg><node id="A"/><node id="A"/></istOrg><sollOrg/>'))).toThrow('ID „A“ ist doppelt vergeben.')
    expect(() =>
      importFromXml(file('<istOrg><node id="A" name="x" personnelNumber="b1"/><node id="B" name="y" personnelNumber="B1"/></istOrg><sollOrg/>')),
    ).toThrow('Personalnummer „B1“ ist doppelt vergeben')
  })

  it('prüft Personen im Pool und Funktionsblöcke des TOM', () => {
    const pool = (attributes: string) => file(`${ORG}<sollPool><poolPerson id="A" name="Anna"/><poolPerson ${attributes}/></sollPool>`)
    expect(() => importFromXml(pool('id="B"'))).toThrow('Abschnitt „sollPool“, Person 2: Name oder Personalnummer fehlt.')
    expect(() => importFromXml(pool('name="vakant"'))).toThrow('Person 2: Name oder Personalnummer fehlt.')
    expect(() => importFromXml(pool('name="B" fte="2"'))).toThrow('Person 2: „fte“ muss eine Zahl von 0,1 bis 1,0 sein.')
    expect(() => importFromXml(pool('name="B" transfer="ja"'))).toThrow('Person 2: „transfer“ muss true oder false sein.')
    expect(importFromXml(pool('name="B"')).sollPool[1]).toEqual({
      oldNodeId: '',
      name: 'B',
      oldTitle: '',
      oldGrade: null,
      oldLocation: '',
      oldDepartment: '',
      isInternal: true,
    })

    const tom = (items: string) => file(`${ORG}<tom>${items}</tom>`)
    expect(() => importFromXml(tom('<capability name="x"/>'))).toThrow('Abschnitt „tom“, Funktionsblock 1: Das Attribut „id“ fehlt.')
    expect(() => importFromXml(tom('<capability id="C"/><capability id="C"/>'))).toThrow('Funktionsblock 2: Kennung „C“ ist doppelt vergeben.')
    expect(() => importFromXml(tom('<capability id="C" istFte="viel"/>'))).toThrow('„istFte“ muss eine Zahl von 0 bis 1000000 sein')
    expect(() => importFromXml(tom('<capability id="C" sollCutFte="-1"/>'))).toThrow('„sollCutFte“ muss eine Zahl')
    expect(() => importFromXml(tom('<capability id="C" targetGrade="x"/>'))).toThrow('„targetGrade“ muss eine ganze Zahl oder leer sein.')
    expect(importFromXml(tom('<capability id="C" sollNewFte="0.1" istFte="2.456"><source id="A"/><source/></capability>')).tom).toEqual([
      {
        id: 'C',
        name: '',
        department: '',
        location: '',
        targetGrade: null,
        istFte: 2.46,
        sollKeepFte: 0,
        sollTransferFte: 0,
        sollCutFte: 0,
        sollNewFte: 0.1,
        sourceNodeIds: ['A'],
        rationale: '',
      },
    ])
  })
})

describe('XML-Speicherung: Umfang (scope) eines Teilstands', () => {
  const PARTIAL = { type: 'partial', rootId: 'P002', anchorParentId: 'P001', department: 'Ordering' } as const
  const withScope = (scope: XmlBoardState['scope']) => ({ meta: META, ist: IST, soll: IST, sollPool: [], tom: [], scope })

  it('schreibt scope nach den Sitzungsdaten und stellt ihn unverändert wieder her', () => {
    const xml = exportToXml(withScope(PARTIAL), { createdAt: CREATED })

    expect(xml).toContain('<scope type="partial" rootId="P002" anchorParentId="P001" department="Ordering"/>')
    expect(xml.indexOf('<meta>')).toBeLessThan(xml.indexOf('<scope'))
    expect(xml.indexOf('<scope')).toBeLessThan(xml.indexOf('<istOrg>'))
    expect(importFromXml(xml).scope).toEqual(PARTIAL)
  })

  it('lässt fehlende Angaben weg: Eine Wurzel der obersten Ebene hat keinen Anker', () => {
    const xml = exportToXml(withScope({ type: 'partial', rootId: 'P001' }), { createdAt: CREATED })
    expect(xml).toContain('<scope type="partial" rootId="P001"/>')
    expect(importFromXml(xml).scope).toEqual({ type: 'partial', rootId: 'P001' })
  })

  it('kennt ohne scope nur den Gesamtstand: Ältere Dateien und Gesamtstände bleiben unverändert', () => {
    const full = exportToXml({ meta: META, ist: IST, soll: IST, sollPool: [], tom: [] }, { createdAt: CREATED })
    expect(full).not.toContain('scope')
    const imported = importFromXml(full)
    expect(imported).not.toHaveProperty('scope')
    expect(imported).toEqual({ meta: META, ist: IST, soll: IST, sollPool: [], tom: [] })
    expect(importFromXml(exportToXml(state(), { createdAt: CREATED }))).not.toHaveProperty('scope')

    // Ausdrücklich „full“ (auch ohne type) gilt als Gesamtstand.
    const file = (scope: string) => `<brOrgBoard>${scope}<istOrg/><sollOrg/></brOrgBoard>`
    expect(importFromXml(file('<scope type="full"/>')).scope).toEqual({ type: 'full' })
    expect(importFromXml(file('<scope/>')).scope).toEqual({ type: 'full' })
  })

  it('weist ungültige Angaben mit deutscher Meldung ab', () => {
    const file = (scope: string) => `<brOrgBoard>${scope}<istOrg/><sollOrg/></brOrgBoard>`
    expect(() => importFromXml(file('<scope type="teil"/>'))).toThrow('„type“ muss full, partial oder carveout sein.')
    expect(() => importFromXml(file('<scope type="partial"/>'))).toThrow('Bei type="partial" fehlt das Attribut „rootId“.')
  })
})

describe('XML-Speicherung: mehrere Besetzungen je Stelle (n:1)', () => {
  const LAURA = { name: 'Laura Hoffmann', personnelNumber: 'b20004', fte: 0.6, isInternal: true }
  const JONAS = { name: 'Jonas Richter', personnelNumber: 'b20011', fte: 0.4, isInternal: false }
  const shared = () =>
    updateNode(updateNode(buildSoll(), 'P004', { occupants: [LAURA, JONAS] }), 'P003', { fte: 0.6, positionCapacity: 1 })
  const roundTrip = (soll = shared()) =>
    importFromXml(exportToXml({ meta: META, ist: IST, soll, sollPool: [], tom: [] }, { createdAt: CREATED }))

  it('schreibt jede Besetzung als occupant unter die Stelle und stellt sie unverändert wieder her', () => {
    const soll = shared()
    const xml = exportToXml({ meta: META, ist: IST, soll, sollPool: [], tom: [] }, { createdAt: CREATED })

    expect(xml).toContain('<occupant personnelNumber="b20004" name="Laura Hoffmann" fte="0.6" isInternal="true"/>')
    expect(xml).toContain('<occupant personnelNumber="b20011" name="Jonas Richter" fte="0.4" isInternal="false"/>')
    const imported = roundTrip(soll)
    expect(imported.soll).toEqual(soll)
    expect(flattenTree(imported.soll).find((node) => node.id === 'P004')?.occupants).toEqual([LAURA, JONAS])
    // Die Kapazität einer 60-%-Kraft auf einer 1,0-Stelle bleibt erhalten.
    expect(flattenTree(imported.soll).find((node) => node.id === 'P003')).toMatchObject({ fte: 0.6, positionCapacity: 1 })
    expect(xml).toContain('positionCapacity="1"')
  })

  it('behält ohne mehrere Besetzungen das kompakte Format und schreibt weder occupant noch positionCapacity', () => {
    const plain = exportToXml({ meta: META, ist: IST, soll: IST, sollPool: [], tom: [] }, { createdAt: CREATED })
    expect(plain).not.toMatch(/occupant|positionCapacity/)
    const single = updateNode(IST, 'P003', { occupants: [{ ...LAURA, fte: 1 }] })
    expect(exportToXml({ meta: META, ist: IST, soll: single, sollPool: [], tom: [] })).not.toContain('occupant')
  })

  it('liest ältere Dateien ohne occupant und handgeschriebene Besetzungen nachsichtig', () => {
    const read = (inner: string) =>
      importFromXml(`<brOrgBoard><istOrg><node id="A" name="Anna" location="FRA">${inner}</node></istOrg><sollOrg/></brOrgBoard>`).ist[0]

    expect(read('')).not.toHaveProperty('occupants')
    expect(read('<occupant name="Anna"/><occupant name="Berta" personnelNumber=" b2 " fte="0.5" isInternal="false"/>').occupants).toEqual([
      { name: 'Anna', fte: 1, isInternal: true },
      { name: 'Berta', personnelNumber: 'b2', fte: 0.5, isInternal: false },
    ])
    // Genau eine Besetzung steht danach wieder kompakt am Knoten.
    expect(read('<occupant name="Anna" fte="0.5"/>')).toMatchObject({ name: 'Anna', fte: 0.5 })
    expect(read('<occupant name="Anna" fte="0.5"/>')).not.toHaveProperty('occupants')
    // Unterstellte Stellen bleiben neben den Besetzungen an der Stelle.
    const withChild = importFromXml(
      '<brOrgBoard><istOrg><node id="A" location="FRA"><occupant name="X"/><occupant name="Y"/><node id="B" location="FRA"/></node></istOrg><sollOrg/></brOrgBoard>',
    ).ist[0]
    expect(withChild.children.map((child) => child.id)).toEqual(['B'])
  })

  it('weist fehlerhafte Besetzungen und Kapazitäten mit Abschnitt und Stelle ab', () => {
    const org = (inner: string, attributes = '') =>
      `<brOrgBoard><istOrg><node id="A" location="FRA" ${attributes}>${inner}</node></istOrg><sollOrg/></brOrgBoard>`

    expect(() => importFromXml(org('<occupant fte="0.5"/>'))).toThrow('Abschnitt „istOrg“, Stelle 1, Besetzung 1: Name oder Personalnummer fehlt.')
    expect(() => importFromXml(org('<occupant name="vakant"/>'))).toThrow('Besetzung 1: Name oder Personalnummer fehlt.')
    expect(() => importFromXml(org('<occupant name="X"/><occupant name="Y" fte="1.2"/>'))).toThrow(
      'Besetzung 2: „fte“ muss eine Zahl von 0,1 bis 1,0 sein.',
    )
    expect(() => importFromXml(org('<occupant name="X" isInternal="eventuell"/>'))).toThrow('Besetzung 1: „isInternal“ muss true oder false sein.')
    expect(() => importFromXml(org('', 'positionCapacity="2"'))).toThrow('Stelle 1: „positionCapacity“ muss eine Zahl von 0,1 bis 1,0 sein.')
    expect(() => importFromXml(org('<occupant name="X" personnelNumber="b1"/><occupant name="Y" personnelNumber="B1"/>'))).toThrow(
      'steht mehrfach auf derselben Stelle',
    )
    expect(importFromXml(org('', 'positionCapacity="1" fte="0.6" name="X"')).ist[0]).toMatchObject({ fte: 0.6, positionCapacity: 1 })
  })
})

describe('XML-Speicherung: zwei Pools, Besetzungsvorschläge, Übergangsmandat und Übergangs-Export', () => {
  const FILE = (inner: string) => `<brOrgBoard><istOrg/><sollOrg/>${inner}</brOrgBoard>`
  const pool = (attributes: string) =>
    importFromXml(FILE(`<sollPool><poolPerson name="B" ${attributes}/></sollPool>`)).sollPool[0]
  const plain = (extra: Partial<XmlBoardState>): XmlBoardState => ({ meta: META, ist: IST, soll: IST, sollPool: [], tom: [], ...extra })
  const BASE: PoolPerson = { oldNodeId: 'P003', name: 'Carla', oldTitle: 'Sachbearbeiterin', oldGrade: 9, oldLocation: 'FRA', oldDepartment: '', isInternal: true }

  it('speichert Stand der Unterrichtung, Zielstelle (Pool 2) und Widerspruch (Pool 1) und stellt sie unverändert wieder her', () => {
    const people: PoolPerson[] = [
      { ...BASE, transfer: true, transferConsent: 'consented', suggestedTargetId: 'N-P003' },
      { ...BASE, name: 'David', transfer: true, transferConsent: 'no_objection' },
      { ...BASE, name: 'Emil', objected613a: true },
      { ...BASE, name: 'Fritz' },
    ]
    const xml = exportToXml(plain({ sollPool: people }), { createdAt: CREATED })

    expect(xml).toContain('transfer="true" transferConsent="consented" suggestedTargetId="N-P003"')
    expect(xml).toContain('transfer="true" transferConsent="no_objection"')
    expect(xml).toContain('<poolPerson id="P003" name="Emil" oldTitle="Sachbearbeiterin" oldGrade="9" oldLocation="FRA" isInternal="true" objected613a="true"/>')
    expect(importFromXml(xml).sollPool).toEqual(people)
  })

  it('schreibt „offen“ als Standard nicht und lässt ältere Pools mit transfer unverändert', () => {
    const open: PoolPerson = { ...BASE, transfer: true, transferConsent: 'pending' }
    const xml = exportToXml(plain({ sollPool: [open] }), { createdAt: CREATED })

    expect(xml).toContain('transfer="true"')
    expect(xml).not.toMatch(/transferConsent|objected613a|suggestedTargetId/)
    expect(importFromXml(xml).sollPool).toEqual([{ ...BASE, transfer: true }])
    // Der bisherige Pool aus dem Test oben bleibt Byte für Byte bei seinen Attributen.
    expect(exportToXml(state(), { createdAt: CREATED })).not.toMatch(/transferConsent|objected613a|suggestedTargetId/)
  })

  it('liest Angaben zu Pool 1 und Pool 2 nachsichtig und weist ungültige mit Abschnitt und Person ab', () => {
    // Zustimmung und Zielstelle gehören nur zu Pool 2, ein Widerspruch nur zu Pool 1.
    expect(pool('transferConsent="consented" suggestedTargetId="P9"')).not.toHaveProperty('transferConsent')
    expect(pool('transferConsent="consented" suggestedTargetId="P9"')).not.toHaveProperty('suggestedTargetId')
    expect(pool('transfer="true" objected613a="true"')).not.toHaveProperty('objected613a')
    expect(pool('objected613a="true"')).toMatchObject({ objected613a: true })
    expect(pool('transfer="true" transferConsent="pending"')).not.toHaveProperty('transferConsent')
    expect(pool('transfer="true" transferConsent="consented"')).toMatchObject({ transfer: true, transferConsent: 'consented' })

    expect(() => pool('transfer="true" transferConsent="vielleicht"')).toThrow(
      'Abschnitt „sollPool“, Person 1: „transferConsent“ muss pending, no_objection, consented oder leer sein.',
    )
    expect(() => pool('objected613a="ja"')).toThrow('Person 1: „objected613a“ muss true oder false sein.')
  })

  it('speichert den Zugang der Unterrichtung (§ 613a Abs. 5 BGB) in Pool 2 und überliest ein ungültiges Datum', () => {
    const informed: PoolPerson = { ...BASE, transfer: true, transferNoticeDate: '2026-12-17' }
    const xml = exportToXml(plain({ sollPool: [informed] }), { createdAt: CREATED })

    expect(xml).toContain('transfer="true" transferNoticeDate="2026-12-17"')
    expect(importFromXml(xml).sollPool).toEqual([informed])
    // Der Zugang gehört zu Pool 2; ein ungültiges Datum bricht das Lesen nicht ab.
    expect(pool('transferNoticeDate="2026-12-17"')).not.toHaveProperty('transferNoticeDate')
    expect(pool('transfer="true" transferNoticeDate="17.12.2026"')).toEqual(pool('transfer="true"'))
    expect(exportToXml(plain({ sollPool: [{ ...BASE, transferNoticeDate: '2026-12-17' }] }), { createdAt: CREATED })).not.toContain(
      'transferNoticeDate',
    )
  })

  it('schreibt Besetzungsvorschläge als suggestedOccupant unter die Stelle und stellt sie unverändert wieder her', () => {
    const FIONA = { name: 'Fiona Neu', personnelNumber: 'b30001', fte: 0.6, isInternal: true }
    const GERD = { name: 'Gerd Extern', fte: 1, isInternal: false }
    const soll = updateNode(buildSoll(), 'P007', { suggestedOccupants: [FIONA, GERD] })
    const xml = exportToXml(plain({ soll }), { createdAt: CREATED })

    expect(xml).toContain('<suggestedOccupant personnelNumber="b30001" name="Fiona Neu" fte="0.6" isInternal="true"/>')
    expect(xml).toContain('<suggestedOccupant name="Gerd Extern" fte="1" isInternal="false"/>')
    const imported = importFromXml(xml)
    expect(imported.soll).toEqual(soll)
    expect(flattenTree(imported.soll).find((node) => node.id === 'P007')?.suggestedOccupants).toEqual([FIONA, GERD])
    // Eine Vakanz mit Vorschlag bleibt vakant.
    expect(flattenTree(imported.soll).find((node) => node.id === 'P007')).toMatchObject({ name: '' })
  })

  it('schreibt ohne Besetzungsvorschlag kein suggestedOccupant und liest fehlerhafte mit Stelle ab', () => {
    expect(exportToXml(state(), { createdAt: CREATED })).not.toContain('suggestedOccupant')
    const read = (inner: string) =>
      importFromXml(`<brOrgBoard><istOrg/><sollOrg><node id="A" location="FRA">${inner}</node></sollOrg></brOrgBoard>`).soll[0]

    expect(read('')).not.toHaveProperty('suggestedOccupants')
    expect(read('<suggestedOccupant name="Anna"/><suggestedOccupant name="Berta" fte="0.5" isInternal="false"/>').suggestedOccupants).toEqual([
      { name: 'Anna', fte: 1, isInternal: true },
      { name: 'Berta', fte: 0.5, isInternal: false },
    ])
    expect(() => read('<suggestedOccupant fte="0.5"/>')).toThrow('Abschnitt „sollOrg“, Stelle 1, Besetzungsvorschlag 1: Name oder Personalnummer fehlt.')
    expect(() => read('<suggestedOccupant name="X" fte="3"/>')).toThrow('Besetzungsvorschlag 1: „fte“ muss eine Zahl von 0,1 bis 1,0 sein.')
  })

  it('schreibt das Übergangsmandat (§ 21a BetrVG) nur, wenn es gesetzt ist', () => {
    const xml = exportToXml(plain({ meta: { ...META, transitionMandate: true } }), { createdAt: CREATED })

    expect(xml).toContain('<uebergangsmandat>true</uebergangsmandat>')
    expect(importFromXml(xml).meta).toEqual({ ...META, transitionMandate: true })
    expect(exportToXml(plain({}), { createdAt: CREATED })).not.toContain('uebergangsmandat')
    expect(importFromXml(exportToXml(plain({}), { createdAt: CREATED })).meta).not.toHaveProperty('transitionMandate')

    const meta = (value: string) =>
      importFromXml(`<brOrgBoard><meta><uebergangsmandat>${value}</uebergangsmandat></meta><istOrg/><sollOrg/></brOrgBoard>`).meta
    expect(meta('1').transitionMandate).toBe(true)
    expect(meta('false')).not.toHaveProperty('transitionMandate')
    expect(meta('')).not.toHaveProperty('transitionMandate')
  })

  it('schreibt Eingang und Vollständigkeit der Unterrichtung (§ 99 Abs. 3 BetrVG) nur, wenn sie gesetzt sind', () => {
    const received = { ...META, hearingReceivedDate: '2026-12-07' }
    const xml = exportToXml(plain({ meta: received }), { createdAt: CREATED })
    expect(xml).toContain('<eingangUnterrichtung>2026-12-07</eingangUnterrichtung>')
    expect(xml).not.toContain('unterrichtungVollstaendig')
    expect(importFromXml(xml).meta).toEqual(received)

    const incomplete = { ...received, hearingComplete: false }
    const open = exportToXml(plain({ meta: incomplete }), { createdAt: CREATED })
    expect(open).toContain('<unterrichtungVollstaendig>false</unterrichtungVollstaendig>')
    expect(importFromXml(open).meta).toEqual(incomplete)

    const unchanged = exportToXml(plain({}), { createdAt: CREATED })
    expect(unchanged).not.toMatch(/eingangUnterrichtung|unterrichtungVollstaendig/)
    expect(importFromXml(unchanged).meta).toEqual(META)

    const read = (inner: string) => importFromXml(`<brOrgBoard><meta>${inner}</meta><istOrg/><sollOrg/></brOrgBoard>`).meta
    expect(read('<eingangUnterrichtung>2026-02-30</eingangUnterrichtung>')).not.toHaveProperty('hearingReceivedDate')
    expect(read('<eingangUnterrichtung>07.12.2026</eingangUnterrichtung>')).not.toHaveProperty('hearingReceivedDate')
    expect(read('<unterrichtungVollstaendig>0</unterrichtungVollstaendig>').hearingComplete).toBe(false)
    expect(read('<unterrichtungVollstaendig>true</unterrichtungVollstaendig>')).not.toHaveProperty('hearingComplete')
  })

  it('kennzeichnet den Übergangs-Export für einen neuen Arbeitgeber mit scope type="carveout" samt Erzeugungsangaben', () => {
    const CARVE_OUT = { type: 'carveout', occupancyMode: 'vacantWithSuggestion', poolScope: 'allPools', includeCutPositions: true } as const
    const xml = exportToXml(plain({ ist: [], scope: CARVE_OUT }), { createdAt: CREATED })

    expect(xml).toContain('<scope type="carveout" occupancyMode="vacantWithSuggestion" poolScope="allPools" includeCutPositions="true"/>')
    expect(xml).toMatch(/<istOrg\s*\/>/)
    const imported = importFromXml(xml)
    expect(imported.scope).toEqual(CARVE_OUT)
    expect(imported.ist).toEqual([])

    // Ohne Erzeugungsangaben genügt der Typ; includeCutPositions steht nur, wenn es gesetzt ist.
    const minimal = exportToXml(plain({ scope: { type: 'carveout' } }), { createdAt: CREATED })
    expect(minimal).toContain('<scope type="carveout"/>')
    expect(importFromXml(minimal).scope).toEqual({ type: 'carveout' })
    expect(exportToXml(plain({ scope: { type: 'carveout', includeCutPositions: false } }))).not.toContain('includeCutPositions')
  })

  it('weist ungültige Erzeugungsangaben des Übergangs-Exports mit deutscher Meldung ab', () => {
    const scope = (attributes: string) => importFromXml(`<brOrgBoard><scope type="carveout" ${attributes}/><istOrg/><sollOrg/></brOrgBoard>`)

    expect(() => scope('occupancyMode="besetzt"')).toThrow(
      'Abschnitt „scope“: „occupancyMode“ muss assigned, vacantWithSuggestion, vacantClean oder leer sein.',
    )
    expect(() => scope('poolScope="alle"')).toThrow('„poolScope“ muss transferPool, allPools, none oder leer sein.')
    expect(() => scope('includeCutPositions="vielleicht"')).toThrow('Abschnitt „scope“: „includeCutPositions“ muss true oder false sein.')
    expect(scope('occupancyMode="assigned" poolScope="none" includeCutPositions="0"').scope).toEqual({
      type: 'carveout',
      occupancyMode: 'assigned',
      poolScope: 'none',
    })
  })
})

describe('XML-Speicherung: Beschlüsse des Betriebsrats zu den § 99-Maßnahmen', () => {
  const plain = (decisions?: DecisionMap): XmlBoardState => ({
    meta: META,
    ist: IST,
    soll: IST,
    sollPool: [],
    tom: [],
    ...(decisions ? { decisions } : {}),
  })
  const DECISIONS: DecisionMap = {
    'HOEHERGRUPPIERUNG|P003|carla': { status: 'approved', note: 'nach Prüfung\nder Unterlagen' },
    'VERSETZUNG_99|P004|david': { status: 'rejected', reasonNos: [3, 5], note: 'Gründe "Nr. 3" & <5>' },
    'ZUGANG_99|P007|n.n.': { status: 'postponed', extensionUntil: '2026-12-18' },
  }

  it('schreibt und liest die Beschlüsse vollständig, auch Anmerkungen mit Sonderzeichen und Zeilenumbruch', () => {
    const xml = exportToXml(plain(DECISIONS), { createdAt: CREATED })

    expect(xml).toContain('<decision key="VERSETZUNG_99|P004|david" status="rejected" reasons="3,5">')
    expect(xml).toContain('<decision key="ZUGANG_99|P007|n.n." status="postponed" extensionUntil="2026-12-18"/>')
    expect(xml.indexOf('<sollPool')).toBeLessThan(xml.indexOf('<decisions>'))
    expect(importFromXml(xml).decisions).toEqual(DECISIONS)
  })

  it('schreibt ohne gefasste Beschlüsse kein decisions-Element: ältere und unveränderte Dateien bleiben gleich', () => {
    const unchanged = exportToXml(plain(), { createdAt: CREATED })
    expect(unchanged).not.toContain('decision')
    expect(exportToXml(plain({}), { createdAt: CREATED })).toBe(unchanged)
    expect(exportToXml(plain({ K1: { status: 'open' } }), { createdAt: CREATED })).toBe(unchanged)
    expect(importFromXml(unchanged)).not.toHaveProperty('decisions')
    expect(importFromXml('<brOrgBoard formatVersion="2"><istOrg/><sollOrg/><decisions/></brOrgBoard>')).not.toHaveProperty('decisions')
  })

  it('weist fehlerhafte Beschlüsse mit Abschnitt und Nummer ab', () => {
    const read = (inner: string) =>
      importFromXml(`<brOrgBoard><istOrg/><sollOrg/><decisions>${inner}</decisions></brOrgBoard>`).decisions

    expect(read('<decision key="K1" status="approved"/>')).toEqual({ K1: { status: 'approved' } })
    expect(() => read('<decision status="approved"/>')).toThrow('Abschnitt „decisions“, Beschluss 1: „key“ fehlt.')
    expect(() => read('<decision key="K1" status="open"/>')).toThrow('Beschluss 1: „status“ muss approved, rejected oder postponed sein.')
    expect(() => read('<decision key="K1" status="rejected" reasons="3,9"/>')).toThrow(
      'Verweigerungsgründe müssen Nummern von 1 bis 6 sein.',
    )
    expect(() => read('<decision key="K1" status="postponed" extensionUntil="morgen"/>')).toThrow('„frist“ muss ein Datum')
    expect(() => read('<decision key="K1" status="approved"/><decision key="K1" status="postponed"/>')).toThrow(
      'Beschluss 2: Schlüssel „K1“ ist doppelt vergeben.',
    )
  })
})

describe('XML-Speicherung: Version 3 (Restrukturierungs-Cockpit)', () => {
  const TSA_BLOCK: TomCapability = {
    id: 'CAP10',
    name: 'IT-Betrieb Zahlungsverkehr',
    department: 'IT/Infrastruktur',
    location: 'FRA',
    targetGrade: 10,
    istFte: 8,
    sollKeepFte: 3,
    sollTransferFte: 2,
    sollCutFte: 0.5,
    sollNewFte: 1,
    tsaFte: 2.5,
    tsaDurationMonths: 24,
    operationalDemandFte: 4,
    sourceNodeIds: ['P003', 'P004'],
    rationale: 'Betrieb für die Käufer-Niederlassung\nbis zur Migration',
  }
  // Ein erfasster Mindestbedarf von 0 ist ein gültiger Wert und bleibt erhalten.
  const DEMAND_ZERO: TomCapability = { ...TOM[1], operationalDemandFte: 0 }
  const SCENARIOS: RestructuringScenario[] = [
    {
      id: 'mgmt_proposal',
      name: 'Management-Plan',
      description: 'Ausgangsplan der Bank SE',
      author: 'management',
      createdAt: '2026-12-01',
      parameters: { tsaMonths: 36, targetTransferRatio: 0.4 },
      tom: [TSA_BLOCK, TOM[0]],
    },
    {
      id: 'br_alternative',
      name: 'BR-Gegenentwurf "kurzes TSA"',
      description: 'Zeile 1\nZeile 2 mit <Sonderzeichen> & Umlauten: äöü',
      author: 'works_council',
      createdAt: '2026-12-05',
      parameters: { tsaMonths: 24, targetTransferRatio: 0.333333 },
      tom: [{ ...TSA_BLOCK, tsaFte: 1, tsaDurationMonths: 12, sollTransferFte: 3.5 }, DEMAND_ZERO],
    },
  ]
  const UNIT_TAGS: UnitTags = { P002: { perimeter: 'carveout', stage: 2 }, P004: { stage: 4 }, P005: { perimeter: 'hybrid' } }
  const DEPARTURES: Departure[] = [
    { oldNodeId: 'P003', name: 'Carla Ärger', personnelNumber: '0001234', fte: 0.5, reason: 'partial_retirement', note: 'Altersteilzeit ab 03/2027\n(Blockmodell)' },
    { oldNodeId: '', name: '', personnelNumber: 'x123456', reason: 'termination_agreement' },
    { oldNodeId: 'P006', name: 'Hugo', reason: 'retirement' },
  ]
  const BUYER_RECORDS: NodeRecord[] = [
    { id: 'K001', name: '', title: 'Leitung Operations', grade: 13, location: 'FRA', department: 'Operations', isInternal: true, managerId: null },
    {
      id: 'K002',
      name: '',
      title: 'Sachbearbeiter/in Zahlungsverkehr',
      grade: 9,
      location: 'FRA',
      department: '',
      isInternal: true,
      managerId: 'K001',
      suggestedOccupants: [{ name: 'Carla Ärger', personnelNumber: '0001234', fte: 0.5, isInternal: true }],
    },
  ]
  const BUYER = {
    name: 'Käufer-Niederlassung',
    meta: { title: 'Musterfall: Käufer-Niederlassung', division: 'Operations', meetingDate: '2026-12-10', agendaItem: '4.2', transitionMandate: true },
    ist: [],
    soll: buildTree(BUYER_RECORDS).tree,
    sollPool: [{ ...POOL[0], transferConsent: 'consented' as const }],
    tom: [{ ...DEMAND_ZERO, id: 'CAP90' }],
    decisions: { 'ZUGANG_99|K002|carla ärger': { status: 'approved', note: 'Eingruppierung geprüft' } } satisfies DecisionMap,
  } satisfies NonNullable<XmlBoardState['buyer']>

  /** Ein Stand, der jede Angabe der Version 3 nutzt. */
  function v3State(): XmlBoardState {
    return {
      ...state(),
      meta: { ...META, transferDate: '2027-01-01', electionCommitteeAppointed: true, mandateExtended: true },
      tom: [TSA_BLOCK, DEMAND_ZERO, TOM[0]],
      decisions: { 'VERSETZUNG_99|P004|david': { status: 'rejected', reasonNos: [3] } },
      unitTags: UNIT_TAGS,
      scenarios: SCENARIOS,
      activeScenarioId: 'br_alternative',
      departures: DEPARTURES,
      buyer: BUYER,
    }
  }

  it('schreibt einen Stand ohne Angaben der Version 3 byteweise wie bisher (Version 2)', () => {
    const ist = buildTree([{ id: 'A1', name: 'Anna', title: 'Leitung', grade: 14, location: 'FRA', department: 'PWM', isInternal: true, managerId: null }]).tree
    const xml = exportToXml(
      {
        meta: { title: 'Reorganisation PWM', division: 'COO', meetingDate: '2026-12-09', agendaItem: '4.1', transitionMandate: true },
        ist,
        soll: ist,
        sollPool: [{ oldNodeId: 'A1', name: 'Anna', oldTitle: 'Leitung', oldGrade: 14, oldLocation: 'FRA', oldDepartment: 'PWM', isInternal: true, transfer: true }],
        tom: [{ id: 'CAP01', name: 'Zahlungsverkehr', department: 'PWM', location: 'FRA', targetGrade: 10, istFte: 4, sollKeepFte: 3, sollTransferFte: 0, sollCutFte: 1, sollNewFte: 0.5, sourceNodeIds: ['A1'], rationale: 'Volumenrückgang' }],
        decisions: { 'VERSETZUNG_99|A1|anna': { status: 'approved', note: 'ok' } },
      },
      { createdAt: '2026-12-06' },
    )

    // Diese Datei hat die Fassung vor Version 3 in genau dieser Form geschrieben.
    expect(xml).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<brOrgBoard formatVersion="2" createdAt="2026-12-06">',
        '  <meta>',
        '    <titel>Reorganisation PWM</titel>',
        '    <fachbereich>COO</fachbereich>',
        '    <sitzungsdatum>2026-12-09</sitzungsdatum>',
        '    <top>4.1</top>',
        '    <uebergangsmandat>true</uebergangsmandat>',
        '  </meta>',
        '  <istOrg>',
        '    <node id="A1" name="Anna" title="Leitung" grade="14" location="FRA" department="PWM" isInternal="true"/>',
        '  </istOrg>',
        '  <tom>',
        '    <capability id="CAP01" name="Zahlungsverkehr" department="PWM" location="FRA" targetGrade="10" istFte="4" sollKeepFte="3" sollTransferFte="0" sollCutFte="1" sollNewFte="0.5">',
        '      <source id="A1"/>',
        '      <rationale>Volumenrückgang</rationale>',
        '    </capability>',
        '  </tom>',
        '  <sollOrg>',
        '    <node id="A1" name="Anna" title="Leitung" grade="14" location="FRA" department="PWM" isInternal="true"/>',
        '  </sollOrg>',
        '  <sollPool>',
        '    <poolPerson id="A1" name="Anna" oldTitle="Leitung" oldGrade="14" oldLocation="FRA" oldDepartment="PWM" isInternal="true" transfer="true"/>',
        '  </sollPool>',
        '  <decisions>',
        '    <decision key="VERSETZUNG_99|A1|anna" status="approved">',
        '      <note>ok</note>',
        '    </decision>',
        '  </decisions>',
        '</brOrgBoard>',
        '',
      ].join('\n'),
    )
  })

  it('schreibt Version 3 nur mit Angaben, die sie kennt; sonst bleibt die Datei Version 2 und byteweise wie bisher', () => {
    const plain = state()
    const base = exportToXml(plain, { createdAt: CREATED })
    expect(base).toContain('<brOrgBoard formatVersion="2" ')
    expect(xmlFormatVersionFor(plain)).toBe(2)

    // Leere und wirkungslose Angaben ändern nichts: Es entsteht dieselbe Datei.
    const inert: XmlBoardState = {
      ...plain,
      meta: { ...META, electionCommitteeAppointed: false, mandateExtended: false, transferDate: 'bald' },
      tom: TOM.map((capability) => ({ ...capability, tsaFte: 0, tsaDurationMonths: 0 })),
      unitTags: { P002: {} },
      scenarios: [],
      activeScenarioId: 'mgmt_proposal',
      departures: [],
    }
    expect(xmlFormatVersionFor(inert)).toBe(2)
    expect(exportToXml(inert, { createdAt: CREATED })).toBe(base)

    const features: [string, Partial<XmlBoardState>][] = [
      ['TSA-FTE', { tom: [{ ...TOM[0], tsaFte: 1 }] }],
      ['Laufzeit des TSA', { tom: [{ ...TOM[0], tsaDurationMonths: 12 }] }],
      ['Mindestbedarf 0', { tom: [{ ...TOM[0], operationalDemandFte: 0 }] }],
      ['Szenarien', { scenarios: SCENARIOS }],
      ['Perimeter', { unitTags: UNIT_TAGS }],
      ['Ausscheiden', { departures: DEPARTURES }],
      ['Käufer-Niederlassung', { buyer: BUYER }],
      ['Stichtag', { meta: { ...META, transferDate: '2027-01-01' } }],
      ['Wahlvorstand bestellt', { meta: { ...META, electionCommitteeAppointed: true } }],
      ['Übergangsmandat verlängert', { meta: { ...META, mandateExtended: true } }],
    ]
    for (const [name, patch] of features) {
      const changed = { ...plain, ...patch }
      expect(xmlFormatVersionFor(changed), name).toBe(3)
      expect(exportToXml(changed, { createdAt: CREATED }), name).toContain('<brOrgBoard formatVersion="3" ')
    }
  })

  it('stellt einen Stand mit allen Angaben der Version 3 unverändert wieder her', () => {
    const original = v3State()
    const xml = exportToXml(original, { createdAt: CREATED })
    const imported = importFromXml(xml)

    expect(imported).toEqual(original)
    // Erneut geschrieben entsteht dieselbe Datei.
    expect(exportToXml(imported, { createdAt: CREATED })).toBe(xml)
    // Die Käufer-Niederlassung hat eigene Sitzungsdaten, Pool, TOM und Beschlüsse; sie überschreiben die des Gesamtstands nicht.
    expect(imported.meta.title).toBe(META.title)
    expect(imported.buyer?.meta.title).toBe('Musterfall: Käufer-Niederlassung')
    expect(imported.buyer?.decisions).toEqual(BUYER.decisions)
    expect(imported.decisions).toEqual(original.decisions)
    expect(imported.scenarios?.[1].tom[0]).toMatchObject({ tsaFte: 1, tsaDurationMonths: 12 })
  })

  it('schreibt die neuen Elemente mit den vereinbarten Namen in fester Reihenfolge hinter die bisherigen Abschnitte', () => {
    const xml = exportToXml(v3State(), { createdAt: CREATED })

    expect(xml).toContain('<brOrgBoard formatVersion="3" createdAt="2026-12-06">')
    expect(xml).toContain('<top>4.1</top>\n    <stichtag>2027-01-01</stichtag>\n    <wahlvorstandBestellt>true</wahlvorstandBestellt>\n    <uebergangsmandatVerlaengert>true</uebergangsmandatVerlaengert>\n')
    expect(xml).toContain('sollNewFte="1" tsaFte="2.5" tsaDurationMonths="24" operationalDemandFte="4">')
    expect(xml).toContain('<capability id="CAP02" name="Neuer Block" location="DUS" istFte="0" sollKeepFte="0" sollTransferFte="0" sollCutFte="0" sollNewFte="2.25" operationalDemandFte="0"/>')
    expect(xml).toContain(
      '<perimeter>\n    <unit id="P002" status="carveout" stage="2"/>\n    <unit id="P004" stage="4"/>\n    <unit id="P005" status="hybrid"/>\n  </perimeter>',
    )
    expect(xml).toContain('<scenarios active="br_alternative">')
    expect(xml).toContain('<scenario id="mgmt_proposal" name="Management-Plan" author="management" createdAt="2026-12-01" tsaMonths="36" targetTransferRatio="0.4">')
    expect(xml).toContain('name="BR-Gegenentwurf &quot;kurzes TSA&quot;" author="works_council" createdAt="2026-12-05" tsaMonths="24" targetTransferRatio="0.333333">')
    expect(xml).toContain('<description>Zeile 1\nZeile 2 mit &lt;Sonderzeichen&gt; &amp; Umlauten: äöü</description>')
    expect(xml).toContain('<departure oldNodeId="P003" name="Carla Ärger" personnelNumber="0001234" fte="0.5" reason="partial_retirement">')
    expect(xml).toContain('<note>Altersteilzeit ab 03/2027\n(Blockmodell)</note>')
    expect(xml).toContain('<departure personnelNumber="x123456" reason="termination_agreement"/>')
    expect(xml).toContain('<entity id="BUYER" name="Käufer-Niederlassung" role="acquirer">')

    const order = ['<sollPool>', '<decisions>', '<perimeter>', '<scenarios ', '<departures>', '<entity '].map((tag) => xml.indexOf(tag))
    expect(order.every((position) => position > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    // Die Käufer-Niederlassung trägt dieselben Abschnitte wie das Wurzelelement, in derselben Reihenfolge.
    const entity = xml.slice(xml.indexOf('<entity '))
    const inner = ['<meta>', '<istOrg', '<tom>', '<sollOrg>', '<sollPool>', '<decisions>'].map((tag) => entity.indexOf(tag))
    expect(inner.every((position) => position > 0)).toBe(true)
    expect([...inner].sort((a, b) => a - b)).toEqual(inner)
  })

  it('öffnet Dateien der Version 1 und 2 ohne die neuen Angaben: Sie fehlen im Ergebnis, es gibt keine leeren Platzhalter', () => {
    for (const version of ['1', '2']) {
      const imported = importFromXml(exportToXml(state(), { createdAt: CREATED }).replace('formatVersion="2"', `formatVersion="${version}"`))
      expect(Object.keys(imported).sort(), version).toEqual(['ist', 'meta', 'soll', 'sollPool', 'tom'])
      expect(Object.keys(imported.meta).sort()).toEqual(['agendaItem', 'division', 'meetingDate', 'title'])
      for (const capability of imported.tom) {
        expect(Object.keys(capability).filter((key) => /tsa|operational/i.test(key))).toEqual([])
      }
    }
    // Ein TSA von 0 und leere Abschnitte gelten wie fehlende Angaben.
    const empty = importFromXml(
      '<brOrgBoard formatVersion="3"><istOrg/><sollOrg/><tom><capability id="C" tsaFte="0"/></tom><perimeter/><scenarios/><departures/></brOrgBoard>',
    )
    expect(Object.keys(empty).sort()).toEqual(['ist', 'meta', 'soll', 'sollPool', 'tom'])
    expect(empty.tom[0]).not.toHaveProperty('tsaFte')
  })

  it('schreibt nur lesbare Werte: Ungültiges wird zum Standard bzw. begrenzt, damit sich die Datei wieder öffnen lässt', () => {
    const odd: RestructuringScenario = {
      ...SCENARIOS[0],
      createdAt: 'gestern',
      parameters: { tsaMonths: 0, targetTransferRatio: 1.7 },
    }
    const xml = exportToXml({ ...state(), scenarios: [odd, { ...SCENARIOS[1], parameters: { tsaMonths: 2.5, targetTransferRatio: Number.NaN } }], activeScenarioId: 'unbekannt' })

    expect(xml).not.toContain('active=')
    expect(xml).not.toContain('gestern')
    const [first, second] = importFromXml(xml).scenarios ?? []
    expect(first).toMatchObject({ createdAt: '', parameters: { tsaMonths: 36, targetTransferRatio: 1 } })
    expect(second.parameters).toEqual({ tsaMonths: 36, targetTransferRatio: 0 })
  })

  it('weist ungültige Angaben zu TSA, Laufzeit und Mindestbedarf der Funktionsblöcke mit Abschnitt und Block ab', () => {
    const FILE = (inner: string) => `<brOrgBoard formatVersion="3"><istOrg/><sollOrg/>${inner}</brOrgBoard>`
    const block = (attributes: string) => importFromXml(FILE(`<tom><capability id="C" ${attributes}/></tom>`)).tom[0]

    expect(block('tsaFte="2.456" tsaDurationMonths="24" operationalDemandFte="3"')).toMatchObject({
      tsaFte: 2.46,
      tsaDurationMonths: 24,
      operationalDemandFte: 3,
    })
    expect(block('operationalDemandFte="0"')).toMatchObject({ operationalDemandFte: 0 })
    expect(block('tsaFte="0"')).not.toHaveProperty('tsaFte')
    expect(() => block('tsaFte="viel"')).toThrow('Abschnitt „tom“, Funktionsblock 1: „tsaFte“ muss eine Zahl von 0 bis 1000000 sein')
    expect(() => block('operationalDemandFte="-1"')).toThrow('„operationalDemandFte“ muss eine Zahl von 0 bis 1000000 sein')
    for (const months of ['0', '2.5', 'x', '1201', '-3']) {
      expect(() => block(`tsaDurationMonths="${months}"`), months).toThrow(
        '„tsaDurationMonths“ muss eine ganze Zahl von 1 bis 1200 sein (Monate).',
      )
    }
  })

  it('liest Stichtag und Vermerke zum Übergangsmandat nachsichtig wie die übrigen Angaben der Sitzungsdaten', () => {
    const meta = (inner: string) => importFromXml(`<brOrgBoard><meta>${inner}</meta><istOrg/><sollOrg/></brOrgBoard>`).meta

    expect(meta('<stichtag>2027-01-31</stichtag><wahlvorstandBestellt>1</wahlvorstandBestellt><uebergangsmandatVerlaengert>true</uebergangsmandatVerlaengert>')).toEqual({
      title: '',
      division: '',
      meetingDate: '',
      agendaItem: '',
      transferDate: '2027-01-31',
      electionCommitteeAppointed: true,
      mandateExtended: true,
    })
    for (const date of ['2027-02-30', '31.01.2027', 'morgen', '']) {
      expect(meta(`<stichtag>${date}</stichtag>`), date).not.toHaveProperty('transferDate')
    }
    expect(meta('<wahlvorstandBestellt>false</wahlvorstandBestellt><uebergangsmandatVerlaengert>0</uebergangsmandatVerlaengert>')).toEqual({
      title: '',
      division: '',
      meetingDate: '',
      agendaItem: '',
    })
  })

  it('prüft den Abschnitt perimeter: Kennungen, Triage und Reifegrad; Einträge ohne Angabe entfallen', () => {
    const FILE = (inner: string) => `<brOrgBoard><istOrg/><sollOrg/><perimeter>${inner}</perimeter></brOrgBoard>`
    const units = (inner: string) => importFromXml(FILE(inner)).unitTags

    expect(units('<unit id="A" status="hybrid" stage="3"/><unit id="B" stage="1"/><unit id="C" status="retained"/>')).toEqual({
      A: { perimeter: 'hybrid', stage: 3 },
      B: { stage: 1 },
      C: { perimeter: 'retained' },
    })
    expect(units('<unit id="A"/>')).toBeUndefined()
    expect(units('')).toBeUndefined()
    expect(() => units('<unit status="hybrid"/>')).toThrow('Abschnitt „perimeter“, Einheit 1: Das Attribut „id“ fehlt.')
    expect(() => units('<unit id="A" status="hybrid"/><unit id="A" stage="2"/>')).toThrow('Einheit 2: Kennung „A“ ist doppelt vergeben.')
    expect(() => units('<unit id="A" status="teils"/>')).toThrow('Einheit 1: „status“ muss retained, carveout, hybrid oder leer sein.')
    for (const stage of ['0', '5', '2.5', 'zwei']) {
      expect(() => units(`<unit id="A" stage="${stage}"/>`), stage).toThrow('„stage“ muss 1, 2, 3, 4 oder leer sein.')
    }

    // Eine Kennung wie „__proto__“ wird eine gewöhnliche Eigenschaft und verändert nicht den Prototyp.
    const tags = units('<unit id="__proto__" stage="2"/>')!
    expect(Object.keys(tags)).toEqual(['__proto__'])
    expect(Object.getPrototypeOf(tags)).toBe(Object.prototype)
  })

  it('prüft den Abschnitt scenarios: Kennungen, Urheber, Datum, Laufzeit und Quote sowie das aktive Szenario', () => {
    const FILE = (inner: string) => `<brOrgBoard><istOrg/><sollOrg/>${inner}</brOrgBoard>`
    const OK = 'id="S1" name="Plan" author="management" tsaMonths="36" targetTransferRatio="0.5"'
    const scenario = (attributes: string, inner = '') => `<scenario ${attributes}>${inner}</scenario>`
    const read = (...scenarios: string[]) => importFromXml(FILE(`<scenarios>${scenarios.join('')}</scenarios>`))

    expect(read(scenario(OK)).scenarios).toEqual([
      { id: 'S1', name: 'Plan', description: '', author: 'management', tom: [], parameters: { tsaMonths: 36, targetTransferRatio: 0.5 }, createdAt: '' },
    ])
    expect(read(scenario(OK)).activeScenarioId).toBeUndefined()
    expect(read(scenario(OK.replace('0.5', '1e-7'))).scenarios?.[0].parameters.targetTransferRatio).toBe(1e-7)
    expect(importFromXml(FILE('<scenarios/>'))).not.toHaveProperty('scenarios')

    expect(() => read(scenario('name="x"'))).toThrow('Abschnitt „scenarios“, Szenario 1: Das Attribut „id“ fehlt.')
    expect(() => read(scenario(OK), scenario(OK))).toThrow('Abschnitt „scenarios“, Szenario 2: Kennung „S1“ ist doppelt vergeben.')
    expect(() => read(scenario(OK.replace('management', 'chef')))).toThrow('Szenario 1: „author“ muss management oder works_council sein.')
    expect(() => read(scenario(OK.replace('author="management" ', '')))).toThrow('„author“ muss management oder works_council sein.')
    expect(() => read(scenario(`${OK} createdAt="2026-02-30"`))).toThrow('„createdAt“ muss ein Datum im Format JJJJ-MM-TT sein.')
    expect(read(scenario(`${OK} createdAt="2026-12-05"`)).scenarios?.[0].createdAt).toBe('2026-12-05')
    for (const ratio of ['1.5', '-0.1', 'viel', '']) {
      expect(() => read(scenario(OK.replace('0.5', ratio))), ratio).toThrow('„targetTransferRatio“ muss eine Zahl von 0 bis 1 sein.')
    }
    for (const months of ['0', '2.5', 'x', '']) {
      expect(() => read(scenario(OK.replace('36', months))), months).toThrow('„tsaMonths“ muss eine ganze Zahl von 1 bis 1200 sein (Monate).')
    }
    expect(() => importFromXml(FILE(`<scenarios active="X">${scenario(OK)}</scenarios>`))).toThrow(
      'Abschnitt „scenarios“: „active“ verweist auf das unbekannte Szenario „X“.',
    )
    expect(importFromXml(FILE(`<scenarios active="S1">${scenario(OK)}</scenarios>`)).activeScenarioId).toBe('S1')
    // Fehler im TOM eines Szenarios nennen das Szenario und den Funktionsblock.
    expect(() => read(scenario(OK, '<tom><capability id="C"/><capability id="C"/></tom>'))).toThrow(
      'Abschnitt „scenarios“, Szenario 1, Funktionsblock 2: Kennung „C“ ist doppelt vergeben.',
    )
    expect(() => read(scenario(OK, '<tom><capability id="C" tsaDurationMonths="0"/></tom>'))).toThrow('Szenario 1, Funktionsblock 1: „tsaDurationMonths“')
    // Dieselbe Kennung darf in verschiedenen Szenarien vorkommen: Jedes Szenario hat sein eigenes TOM.
    expect(read(scenario(OK, '<tom><capability id="C"/></tom>'), scenario(OK.replace('S1', 'S2'), '<tom><capability id="C"/></tom>')).scenarios).toHaveLength(2)
  })

  it('prüft den Abschnitt departures: Person, Grund und Stellenanteil', () => {
    const FILE = (inner: string) => `<brOrgBoard><istOrg/><sollOrg/><departures>${inner}</departures></brOrgBoard>`
    const read = (attributes: string, inner = '') => importFromXml(FILE(`<departure ${attributes}>${inner}</departure>`)).departures

    expect(read('name="Anna" reason="resignation"')).toEqual([{ oldNodeId: '', name: 'Anna', reason: 'resignation' }])
    expect(read('oldNodeId="P3" personnelNumber="b1" fte="1" reason="other"', '<note> Sonstiges </note>')).toEqual([
      { oldNodeId: 'P3', name: '', personnelNumber: 'b1', reason: 'other', note: 'Sonstiges' },
    ])
    expect(read('name="Berta" fte="0.6" reason="retirement"')?.[0].fte).toBe(0.6)
    expect(importFromXml(FILE(''))).not.toHaveProperty('departures')

    expect(() => read('reason="retirement"')).toThrow('Abschnitt „departures“, Person 1: Name oder Personalnummer fehlt.')
    expect(() => read('name="vakant" reason="retirement"')).toThrow('Person 1: Name oder Personalnummer fehlt.')
    expect(() => read('name="A" reason="rente"')).toThrow(
      'Person 1: „reason“ muss retirement, partial_retirement, termination_agreement, resignation, other sein.',
    )
    expect(() => read('name="A"')).toThrow('„reason“ muss retirement')
    expect(() => read('name="A" reason="other" fte="2"')).toThrow('Person 1: „fte“ muss eine Zahl von 0,1 bis 1,0 sein.')
  })

  it('prüft den Abschnitt entity: höchstens eine Käufer-Niederlassung mit denselben Abschnitten und Meldungen wie die Datei', () => {
    const FILE = (inner: string) => `<brOrgBoard><istOrg/><sollOrg/>${inner}</brOrgBoard>`
    const BOARD = '<meta><titel>Käufer</titel></meta><istOrg/><tom/><sollOrg/><sollPool/>'
    const entity = (attributes: string, inner: string) => importFromXml(FILE(`<entity ${attributes}>${inner}</entity>`))

    const imported = entity('', BOARD)
    expect(imported.buyer).toEqual({ meta: { title: 'Käufer', division: '', meetingDate: '', agendaItem: '' }, ist: [], soll: [], sollPool: [], tom: [] })
    expect(imported.meta.title).toBe('')
    expect(entity('id="BUYER" name="Käufer-Niederlassung" role="acquirer"', BOARD).buyer?.name).toBe('Käufer-Niederlassung')

    expect(() => importFromXml(FILE(`<entity>${BOARD}</entity><entity>${BOARD}</entity>`))).toThrow('höchstens eine Käufer-Niederlassung')
    expect(() => entity('id="SELLER"', BOARD)).toThrow('Abschnitt „entity“: „id“ muss BUYER oder leer sein.')
    expect(() => entity('role="seller"', BOARD)).toThrow('Abschnitt „entity“: „role“ muss acquirer oder leer sein.')
    expect(() => entity('', '<istOrg/>')).toThrow('In der XML-Datei fehlt der Abschnitt „entity/sollOrg“.')
    expect(() => entity('', '<sollOrg/>')).toThrow('In der XML-Datei fehlt der Abschnitt „entity/istOrg“.')
    expect(() => entity('', '<istOrg><node location="FRA"/></istOrg><sollOrg/>')).toThrow('Abschnitt „entity/istOrg“, Stelle 1: Das Attribut „id“ fehlt.')
    expect(() => entity('', '<istOrg/><sollOrg/><sollPool><poolPerson id="A"/></sollPool>')).toThrow(
      'Abschnitt „entity/sollPool“, Person 1: Name oder Personalnummer fehlt.',
    )
    expect(() => entity('', '<istOrg/><sollOrg/><tom><capability name="x"/></tom>')).toThrow(
      'Abschnitt „entity/tom“, Funktionsblock 1: Das Attribut „id“ fehlt.',
    )
    expect(() => entity('', '<istOrg/><sollOrg/><decisions><decision status="approved"/></decisions>')).toThrow(
      'Abschnitt „entity/decisions“, Beschluss 1: „key“ fehlt.',
    )
  })

  it('schreibt die Käufer-Niederlassung auch ohne Namen, Beschlüsse und Stellen und stellt sie wieder her', () => {
    const minimal = { meta: { title: 'Käufer', division: '', meetingDate: '', agendaItem: '' }, ist: [], soll: [], sollPool: [], tom: [] }
    const xml = exportToXml({ ...state(), buyer: minimal }, { createdAt: CREATED })

    expect(xml).toContain('<entity id="BUYER" role="acquirer">')
    expect(xml.slice(xml.indexOf('<entity '))).not.toContain('<decisions')
    expect(importFromXml(xml).buyer).toEqual(minimal)
  })
})

describe('xmlFileName', () => {
  it('bildet BR-OrgBoard_<Titel>_<Datum>.xml mit Sitzungsdatum, sonst Erstellungsdatum', () => {
    expect(xmlFileName({ ...META, title: 'Reorg Geschäftsfeld Süd/West' }, '2026-12-05')).toBe(
      'BR-OrgBoard_Reorg-Geschaeftsfeld-Sued-West_2026-12-09.xml',
    )
    expect(xmlFileName({ ...META, title: '', meetingDate: '' }, '2026-12-05')).toBe('BR-OrgBoard_Reorganisation_2026-12-05.xml')
  })
})
