import { describe, expect, it } from 'vitest'
import type { TomCapability } from '../types.ts'
import {
  COCKPIT_TITLES,
  assembleCockpitData,
  buildCockpitSection,
  hasCockpitContent,
  pickScenarioPair,
  type CockpitAssemblyInput,
  type CockpitBlock,
  type CockpitDocumentData,
  type CockpitRole,
  type CockpitSection,
} from './cockpitDocument.ts'
import {
  TODAY,
  TRANSFER_DATE,
  bankEntity,
  bankTom,
  block,
  buyerEntity,
  cockpitInput,
  plainInput,
  scenarioList,
  seat,
} from './cockpitTestData.ts'

type TableBlock = Extract<CockpitBlock, { kind: 'table' }>
type Patch = Partial<CockpitAssemblyInput>

function sectionOf(role: CockpitRole = 'bank', patch: Patch = {}): CockpitSection {
  const section = buildCockpitSection(assembleCockpitData(cockpitInput(role, patch)))
  if (section === null) throw new Error('Der Abschnitt fehlt.')
  return section
}

/** Bausteine eines Teils: von seiner Zwischenüberschrift bis zur nächsten. */
function partOf(section: CockpitSection, title: string): CockpitBlock[] {
  const start = section.blocks.findIndex((entry) => entry.kind === 'heading' && entry.text.startsWith(title))
  expect(start, `Teil „${title}“`).toBeGreaterThanOrEqual(0)
  const rest = section.blocks.slice(start + 1)
  const end = rest.findIndex((entry) => entry.kind === 'heading')
  return end < 0 ? rest : rest.slice(0, end)
}

const tablesOf = (blocks: readonly CockpitBlock[]) => blocks.filter((entry): entry is TableBlock => entry.kind === 'table')
const warningsOf = (blocks: readonly CockpitBlock[]) =>
  blocks.flatMap((entry) => (entry.kind === 'warning' ? entry.items : []))
const factsOf = (blocks: readonly CockpitBlock[]) =>
  Object.fromEntries(blocks.flatMap((entry) => (entry.kind === 'facts' ? entry.items : [])).map(({ label, value }) => [label, value]))
const headings = (section: CockpitSection) =>
  section.blocks.flatMap((entry) => (entry.kind === 'heading' ? [entry.text] : []))
/** Der Block TOM des Musterfalls mit geänderten Angaben (alles Weitere bleibt). */
function bankWith(patch: (capabilities: TomCapability[]) => TomCapability[]) {
  return bankEntity(patch(bankTom()))
}

describe('assembleCockpitData', () => {
  it('rechnet für die Bank SE alle Auswertungen: Bilanzen, TSA, Szenario-Vergleich, Perimeter und Übergangsmandat', () => {
    const data = assembleCockpitData(cockpitInput('bank'))

    expect(data.role).toBe('bank')
    expect(data.hasBuyer).toBe(true)
    expect(data.reconciliation.persons.counts).toMatchObject({
      retained: 4,
      transferred: 3,
      pool1: 1,
      pool2: 1,
      departed: 1,
      lost: 1,
    })
    // Die TSA-Laufzeit ohne eigene Angabe ist die Standard-Laufzeit des aktiven Szenarios.
    expect(data.reconciliation.tsa.rows.map((row) => [row.id, row.months])).toEqual([
      ['CAP01', 24],
      ['CAP02', 36],
    ])
    expect(data.reconciliation.tsa.currentMonth).toBe(2)
    expect(data.reconciliation.functions.gaps.map(({ row }) => row.id)).toEqual(['CAP02'])
    // Management-Plan gegen BR-Gegenentwurf, mit den Köpfen aus dem IST der Bank SE
    expect(data.scenarios?.a.id).toBe('mgmt_proposal')
    expect(data.scenarios?.b.id).toBe('br_alternative')
    expect(data.scenarios?.heads?.cutHeads).toEqual({ a: 2, b: 1, delta: -1 })
    // Die Angabe zu einer Stelle, die es nicht gibt, zählt nicht.
    expect(data.perimeter).toMatchObject({
      carveout: { units: 1, positions: 5 },
      hybrid: { units: 1, positions: 6 },
      retained: { positions: 0 },
      untriaged: { positions: 0 },
      stages: { 1: 0, 2: 1, 3: 1, 4: 0 },
    })
    expect(data.mandate).toMatchObject({ transferDate: TRANSFER_DATE, daysLeft: 142, urgency: 'green' })
    expect(data.preconditions).toHaveLength(2)
    for (const key of ['buildUp', 'posting', 'entitlements']) expect(data).not.toHaveProperty(key)
  })

  it('rechnet für die Käufer-Niederlassung Aufbau, Ausschreibungs-Monitor und Besitzstand aus ihrem SOLL', () => {
    const data = assembleCockpitData(cockpitInput('buyer'))

    expect(data.role).toBe('buyer')
    expect(data.buildUp).toMatchObject({ totalPositions: 5, day1: { positions: 4, heads: 3, proposals: 1 }, day100: { positions: 1 } })
    expect(data.posting?.mandatory.map((entry) => entry.nodeId)).toEqual(['B10'])
    expect(data.posting?.covered.map((entry) => entry.nodeId)).toEqual(['B11'])
    expect(data.entitlements?.map((finding) => [finding.person, finding.severity])).toEqual([
      ['Olaf Muster', 'warning'],
      ['Lea Muster', 'info'],
      ['Paula Muster', 'info'],
    ])
    expect(data.mandate?.daysLeft).toBe(142)
    for (const key of ['scenarios', 'perimeter']) expect(data).not.toHaveProperty(key)
  })

  it('lässt Angaben weg, die es nicht gibt: kein Stichtag, keine Szenarien, kein Perimeter, keine Käufer-Niederlassung', () => {
    const data = assembleCockpitData({ role: 'bank', bank: bankEntity(), today: TODAY })

    expect(data.hasBuyer).toBe(false)
    for (const key of ['mandate', 'scenarios', 'perimeter']) expect(data).not.toHaveProperty(key)
    expect(data.reconciliation.tsa.status).toBe('unscheduled')
    // Ein ungültiger Stichtag gibt keinen Fristenwächter.
    expect(assembleCockpitData(cockpitInput('bank', { meta: { transferDate: '2027-02-30' } }))).not.toHaveProperty('mandate')
  })
})

describe('pickScenarioPair', () => {
  const [management, council] = scenarioList()

  it('wählt das erste Szenario des Managements (A) und das erste des Betriebsrats (B), unabhängig von der Reihenfolge', () => {
    expect(pickScenarioPair([council, management])?.map((scenario) => scenario.id)).toEqual(['mgmt_proposal', 'br_alternative'])
    expect(pickScenarioPair([{ ...management, id: 'mgmt_proposal_2' }, management, council])?.[0].id).toBe('mgmt_proposal_2')
    // Der angegebene Urheber geht der Kennung vor.
    const swapped = [
      { ...management, id: 'x', author: 'works_council' as const },
      { ...council, id: 'y', author: 'management' as const },
    ]
    expect(pickScenarioPair(swapped)?.map((scenario) => scenario.id)).toEqual(['y', 'x'])
  })

  it('nimmt ohne erkennbaren Urheber die ersten beiden Szenarien und braucht mindestens zwei', () => {
    const custom = [management, council].map((scenario, index) => ({ ...scenario, id: `plan_${index}` }))
    expect(pickScenarioPair(custom)?.map((scenario) => scenario.id)).toEqual(['plan_0', 'plan_1'])
    expect(pickScenarioPair([management])).toBeUndefined()
    expect(pickScenarioPair([])).toBeUndefined()
  })
})

describe('Abschnitt nur bei etwas zu berichten', () => {
  const plain = (role: CockpitRole, patch: Patch = {}) => assembleCockpitData({ ...plainInput(role), ...patch })

  it('entfällt bei Daten ohne TSA, Mindestbedarf, Szenarien, Perimeter, Stichtag und Käufer-Niederlassung', () => {
    for (const role of ['bank', 'buyer'] as const) {
      const data = plain(role)
      expect(hasCockpitContent(data)).toBe(false)
      expect(buildCockpitSection(data)).toBeNull()
    }
  })

  it.each<[string, Patch]>([
    ['TSA-Kapazität', { bank: bankWith((tom) => tom.map((entry, index) => (index === 0 ? { ...entry, tsaFte: 1 } : entry))) }],
    ['erfasster Mindestbedarf', { bank: bankWith((tom) => tom.map((entry, index) => (index === 0 ? { ...entry, operationalDemandFte: 3 } : entry))) }],
    ['zwei Szenarien', { scenarios: scenarioList() }],
    ['Perimeter-Angaben', { unitTags: { L01: { perimeter: 'retained' } } }],
    ['ein Stichtag', { meta: { transferDate: TRANSFER_DATE } }],
    ['eine Käufer-Niederlassung', { buyer: buyerEntity() }],
  ])('entsteht für die Bank SE allein wegen: %s', (_, patch) => {
    const data = plain('bank', patch)
    expect(hasCockpitContent(data)).toBe(true)
    expect(buildCockpitSection(data)?.title).toBe(COCKPIT_TITLES.bank)
  })

  it('beachtet bei der Bank SE weder Ausscheiden, noch ein Szenario allein, noch Perimeter-Angaben zu fehlenden Stellen, noch Vermerke ohne Stichtag', () => {
    const [management] = scenarioList()
    const noise: Patch = {
      departures: [{ oldNodeId: 'I06', name: 'Nina Muster', personnelNumber: 'b006', reason: 'retirement' }],
      scenarios: [management],
      unitTags: { X99: { perimeter: 'carveout' } },
      meta: { electionCommitteeAppointed: true, mandateExtended: true },
    }
    expect(buildCockpitSection(plain('bank', noise))).toBeNull()
  })

  it('entsteht für die Käufer-Niederlassung mit Planstellen im SOLL oder mit einem Stichtag, sonst nicht', () => {
    expect(buildCockpitSection(plain('buyer', { buyer: buyerEntity() }))?.title).toBe(COCKPIT_TITLES.buyer)
    const empty = { ...buyerEntity(), soll: [] }
    expect(buildCockpitSection(plain('buyer', { buyer: empty }))).toBeNull()
    // Der Stichtag allein: Der Fristenwächter ist Inhalt (auch ohne Planstellen).
    const mandateOnly = buildCockpitSection(plain('buyer', { buyer: empty, meta: { transferDate: TRANSFER_DATE } }))
    expect(mandateOnly?.blocks.some((entry) => entry.kind === 'heading' && entry.text.startsWith('Übergangsmandat'))).toBe(true)
  })

  it('entfällt auch, wenn es zwar einen Anlass gibt, aber nichts darzustellen ist (leere Bank SE mit angelegter Käufer-Niederlassung)', () => {
    const empty = { ist: [], soll: [], sollPool: [], tom: [] }
    const data = assembleCockpitData({ role: 'bank', bank: empty, buyer: empty, today: TODAY })

    expect(hasCockpitContent(data)).toBe(true)
    expect(buildCockpitSection(data)).toBeNull()
  })

  it('liefert für `hasCockpitContent` dasselbe wie für den Abschnitt, auch wenn die Daten von Hand gebaut sind', () => {
    const data: CockpitDocumentData = {
      role: 'bank',
      reconciliation: assembleCockpitData(plainInput('bank')).reconciliation,
      preconditions: [],
    }
    expect(hasCockpitContent(data)).toBe(false)
    expect(buildCockpitSection({ ...data, hasBuyer: true })?.role).toBe('bank')
  })
})

describe('Abschnitt der Bank SE', () => {
  it('trägt die vorgeschriebene Überschrift und gliedert sich in die Teile Personen-, Kapazitäts- und Funktionsbilanz, TSA, Szenarien, Perimeter, Übergangsmandat', () => {
    const section = sectionOf()

    expect(section.role).toBe('bank')
    expect(section.title).toBe('Bilanzen & TSA-Restrukturierung (§ 613a BGB, § 21a BetrVG, 36M-TSA)')
    expect(headings(section)).toEqual([
      'Personenbilanz (Köpfe, Erhaltungssatz)',
      'Kapazitätsbilanz (FTE, Day 1 und nach TSA-Ende)',
      'Funktionsbilanz (operativer Mindestbedarf, FTE)',
      'TSA-Lebenszyklus (Übergangsdienstleistungsvertrag)',
      'Szenario-Vergleich (Differenz = B − A)',
      'Perimeter-Triage und Reifegrad',
      'Übergangsmandat (§ 21a BetrVG)',
    ])
    expect(section.blocks[0]).toMatchObject({ kind: 'paragraph', style: 'note' })
  })

  it('zeigt die Personenbilanz mit Köpfen und FTE je Zustand, dem verletzten Erhaltungssatz und den verlorenen Köpfen', () => {
    const blocks = partOf(sectionOf(), 'Personenbilanz')

    expect(tablesOf(blocks)[0]).toMatchObject({
      columns: ['Zustand', 'Köpfe', 'FTE'],
      total: true,
      rows: [
        ['Verbleib Bank SE', '4', '4,0'],
        ['Übergang Käufer-Niederlassung', '3', '3,0'],
        ['Pool 1 (Bank SE): Verbleib ungeklärt', '1', '1,0'],
        ['Pool 2: Übergang ohne Day-1-Stelle', '1', '1,0'],
        ['Reales Ausscheiden', '1', '1,0'],
        ['Nicht zugeordnet (verloren)', '1', '1,0'],
        ['IST-Köpfe Bank SE', '11', '11,0'],
      ],
    })
    expect(warningsOf(blocks)).toEqual([
      '⚠ Erhaltungssatz verletzt: 1 Kopf des IST ist weder einer SOLL-Stelle noch einem Pool noch einem Ausscheiden zugeordnet (verlorener Kopf: Rolf Muster). Pool oder Ausscheiden erfassen.',
    ])
    expect(blocks).toContainEqual({ kind: 'bullets', items: ['Rolf Muster (K05, Sachbearbeiter Kredit)'] })
  })

  it('meldet bei erfülltem Erhaltungssatz „erfüllt“ und lässt Zustände ohne Köpfe weg', () => {
    // Alle elf Köpfe der Bank SE bleiben: weder Käufer-Niederlassung noch Pools noch Verlust
    const bank = { ...bankEntity(), soll: bankEntity().ist, sollPool: [] }
    const blocks = partOf(sectionOf('bank', { bank, buyer: null, departures: [] }), 'Personenbilanz')

    expect(tablesOf(blocks)[0].rows.map((row) => row[0])).toEqual(['Verbleib Bank SE', 'Nicht zugeordnet (verloren)', 'IST-Köpfe Bank SE'])
    expect(blocks).toContainEqual({
      kind: 'paragraph',
      text: 'Erhaltungssatz erfüllt: Alle 11 Köpfe des IST sind zugeordnet; es gibt keine verlorenen Köpfe und keine Doppelzuordnungen.',
    })
    expect(warningsOf(blocks)).toEqual([])
  })

  it('zählt bei einer geteilten Stelle (n:1) Köpfe statt Stellen und summiert die Anteile ohne Rundungsfehler', () => {
    const person = (name: string, number: string, fte: number) => ({ name, personnelNumber: number, fte, isInternal: true })
    const shared = seat('S1', 'Anna Muster / Bernd Muster / Cora Muster', undefined, {
      managerId: 'L1',
      title: 'Teilzeit-Sachbearbeitung',
      occupants: [person('Anna Muster', 'n1', 0.1), person('Bernd Muster', 'n2', 0.2), person('Cora Muster', 'n3', 0.3)],
    })
    const ist = [seat('L1', 'Leitung Muster', 'n0', { children: [shared] })]
    const blocks = partOf(sectionOf('bank', { bank: { ist, soll: ist, sollPool: [], tom: [] }, buyer: null, departures: [] }), 'Personenbilanz')

    // 0,1 + 0,2 + 0,3 + 1,0 sind 1,6 FTE (nicht 1,6000000000000001) in vier Köpfen
    expect(tablesOf(blocks)[0].rows).toEqual([
      ['Verbleib Bank SE', '4', '1,6'],
      ['Nicht zugeordnet (verloren)', '0', '0,0'],
      ['IST-Köpfe Bank SE', '4', '1,6'],
    ])
  })

  it('begrenzt die Liste der verlorenen Köpfe und kommt mit sehr vielen Stellen zurecht', () => {
    const people = Array.from({ length: 1200 }, (_, index) => {
      const number = String(index + 1).padStart(4, '0')
      return seat(`P${number}`, `Person ${number}`, `n${number}`, { managerId: 'P0000' })
    })
    const ist = [seat('P0000', 'Person Leitung', 'n0000', { children: people })]
    const bank = { ist, soll: [], sollPool: [], tom: [] }
    const blocks = partOf(sectionOf('bank', { bank, buyer: null, departures: [] }), 'Personenbilanz')

    expect(tablesOf(blocks)[0].rows.at(-1)).toEqual(['IST-Köpfe Bank SE', '1201', '1201,0'])
    const list = blocks.find((entry): entry is Extract<CockpitBlock, { kind: 'bullets' }> => entry.kind === 'bullets')
    expect(list?.items).toHaveLength(21)
    expect(list?.items.at(-1)).toBe('… und 1181 weitere')
  })

  it('stellt die Kapazitätsbilanz für Day 1 und nach TSA-Ende dar, mit der Stranded Capacity je Ende der Laufzeit', () => {
    const blocks = partOf(sectionOf(), 'Kapazitätsbilanz')

    expect(tablesOf(blocks)[0]).toMatchObject({
      columns: ['Bank SE (FTE)', 'Day 1', 'Nach TSA-Ende'],
      rows: [
        ['Verbleib (dauerhaft)', '3,0', '3,0'],
        ['TSA-FTE (befristet gebunden)', '3,0', '0,0'],
        ['Stellenvolumen Bank SE', '6,0', '3,0'],
      ],
    })
    expect(factsOf(blocks)).toEqual({
      'IST-Volumen Bank SE': '11,0 FTE = Verbleib 3,0 + TSA-FTE 3,0 + Übergang § 613a 3,0 + Abbau 2,0',
      'Stranded Capacity nach TSA-Ende': '3,0 FTE ohne Folgegeschäft in der Bank SE (2,0 FTE nach Monat 24; 1,0 FTE nach Monat 36)',
      'Käufer-Niederlassung': 'Übergang 3,0 FTE; Zielvolumen 6,0 FTE, davon Aufbau über den Übergang hinaus 3,0 FTE',
    })
    // Die Aussage zur Stranded Capacity steht in der Tabelle und in der TSA-Auslaufwarnung, nicht noch einmal als Hinweis.
    expect(warningsOf(blocks)).toEqual([
      'Käufer-Niederlassung: Das Zielvolumen von 6,0 FTE übersteigt die übergehenden 3,0 FTE um 3,0 FTE Aufbau; ' +
        'für die neuen Planstellen kann die interne Ausschreibung vor externer Besetzung verlangt werden (§ 93 BetrVG).',
    ])
  })

  it('nennt nicht zugeordnete FTE als Hinweis, auch neben der Stranded Capacity, und lässt ohne TSA die Spalten „nach TSA-Ende“ weg', () => {
    const open = bankWith((tom) => tom.map((entry) => (entry.id === 'CAP01' ? { ...entry, sollCutFte: 0 } : entry)))
    const withTsa = partOf(sectionOf('bank', { bank: open }), 'Kapazitätsbilanz')
    expect(warningsOf(withTsa)).toEqual([
      '1,0 FTE sind noch keinem Ziel zugeordnet (Verbleib, TSA, Übergang oder Abbau).',
      expect.stringMatching(/^Käufer-Niederlassung: Das Zielvolumen von 6,0 FTE übersteigt/),
    ])
    expect(warningsOf(withTsa).join(' ')).not.toContain('Stranded Capacity:')

    const plain = bankEntity(bankTom().map(({ tsaFte: _tsa, tsaDurationMonths: _months, ...rest }) => rest))
    const withoutTsa = partOf(sectionOf('bank', { bank: plain }), 'Kapazitätsbilanz')
    expect(tablesOf(withoutTsa)).toHaveLength(0)
    expect(factsOf(withoutTsa)['Stellenvolumen Bank SE im SOLL']).toBe('3,0 FTE')
    expect(factsOf(withoutTsa)['IST-Volumen Bank SE']).toBe('11,0 FTE = Verbleib 3,0 + Übergang § 613a 3,0 + Abbau 2,0')
    expect(warningsOf(withoutTsa)[0]).toBe('3,0 FTE sind noch keinem Ziel zugeordnet (Verbleib, TSA, Übergang oder Abbau).')
    expect(partOf(sectionOf('bank', { bank: plain }), 'Funktionsbilanz')[1]).toMatchObject({
      columns: ['Funktion', 'Mindestbedarf', 'Besetzung', 'Fehlend'],
    })
  })

  it('führt die Funktionsbilanz mit den vorgeschriebenen Warnungen bei Unterdeckung am Day 1 und nach dem TSA', () => {
    const blocks = partOf(sectionOf(), 'Funktionsbilanz')

    expect(tablesOf(blocks)[0]).toMatchObject({
      columns: ['Funktion', 'Mindestbedarf', 'Besetzung Day 1', 'Fehlend Day 1', 'Besetzung nach TSA-Ende', 'Fehlend nach TSA-Ende'],
      rows: [
        ['IT-Betrieb (IT/Infrastruktur)', '5,0', '5,0', '–', '3,0', '2,0'],
        ['Kreditabwicklung (Kreditgeschäft)', '6,0', '4,0', '2,0', '3,0', '3,0'],
      ],
    })
    expect(warningsOf(blocks)).toEqual([
      '⚠ Prozessrisiko / Überlastungsgefahr (§ 87 Abs. 1 Nr. 7 BetrVG): In Funktion Kreditabwicklung fehlen 2,0 FTE zur operativen Mindestabdeckung.',
      '⚠ Prozessrisiko nach TSA-Ende (§ 87 Abs. 1 Nr. 7 BetrVG): In Funktion IT-Betrieb fehlen nach Ablauf des TSA 2,0 FTE zur operativen Mindestabdeckung.',
    ])

    // Gedeckter Bedarf: keine Warnung, dafür die Aussage, dass alles gedeckt ist
    const covered = bankWith((tom) => tom.map((entry) => ({ ...entry, operationalDemandFte: 1 })))
    const calm = partOf(sectionOf('bank', { bank: covered }), 'Funktionsbilanz')
    expect(warningsOf(calm)).toEqual([])
    expect(calm).toContainEqual({
      kind: 'paragraph',
      text: 'Alle Funktionen mit erfasstem Mindestbedarf sind durch die geplante Kapazität gedeckt.',
    })
  })

  it('führt den TSA-Lebenszyklus mit Tabelle, Stand und der vorgeschriebenen Auslaufwarnung je Ende der Laufzeit', () => {
    const blocks = partOf(sectionOf(), 'TSA-Lebenszyklus')

    expect(tablesOf(blocks)[0]).toMatchObject({
      columns: ['Funktionsblock', 'Bereich', 'TSA-FTE', 'Laufzeit (Monate)', 'FTE-Monate', 'Frei ab Monat'],
      total: true,
      rows: [
        ['IT-Betrieb', 'IT/Infrastruktur', '2,0', '24', '48,0', '25'],
        ['Kreditabwicklung', 'Kreditgeschäft', '1,0', '36', '36,0', '37'],
        ['Summe', '', '3,0', '36', '84,0', ''],
      ],
    })
    expect(factsOf(blocks)).toMatchObject({
      'Gebundene Kapazität': '3,0 FTE in 2 Funktionsblöcken',
      'Längste Laufzeit': '36 Monate',
      'Umfang (Kostenindikator)': '84,0 FTE-Monate',
      Stand: 'Phase 1, Monat 2 von 36: Derzeit sind 3,0 FTE für das TSA gebunden.',
    })
    expect(warningsOf(blocks)).toEqual([
      'TSA-Auslaufwarnung: Nach 24 Monaten entfällt der TSA-Bedarf von 2,0 FTE in IT/Infrastruktur; nach 36 Monaten entfällt der TSA-Bedarf von 1,0 FTE in Kreditgeschäft. ' +
        'Frühzeitige Qualifizierungs- und Re-Allokationsvereinbarung im Sozialplan (§ 112 BetrVG) verhandeln!',
    ])
  })

  it('nennt bei einem einzigen Ende der Laufzeit eine Aussage mit den Bereichen und beschreibt Phasen vor, nach und ohne Stichtag', () => {
    const single = bankWith((tom) => tom.map(({ tsaDurationMonths: _months, ...rest }) => rest))
    expect(warningsOf(partOf(sectionOf('bank', { bank: single }), 'TSA-Lebenszyklus'))).toEqual([
      'TSA-Auslaufwarnung: Nach 36 Monaten entfällt der TSA-Bedarf von 3,0 FTE in IT/Infrastruktur und Kreditgeschäft. ' +
        'Frühzeitige Qualifizierungs- und Re-Allokationsvereinbarung im Sozialplan (§ 112 BetrVG) verhandeln!',
    ])

    const stand = (patch: Patch) => factsOf(partOf(sectionOf('bank', patch), 'TSA-Lebenszyklus')).Stand
    expect(stand({ today: '2026-12-15' })).toBe('Phase 1 beginnt am Stichtag 01.01.2027 (Day 1).')
    expect(stand({ today: '2030-02-01' })).toBe(
      'Phase 2, Monat 38: Das TSA ist abgelaufen; 3,0 FTE sind ohne Folgegeschäft (Stranded Capacity).',
    )
    expect(stand({ meta: {} })).toBe('Kein Stichtag erfasst: Der Monatszähler beginnt mit dem Stichtag des Betriebsübergangs (Day 1).')
  })

  it('vergleicht die Szenarien in Kennzahlen und geänderten Funktionsblöcken, Differenzen B − A mit Vorzeichen', () => {
    const blocks = partOf(sectionOf(), 'Szenario-Vergleich')
    const [kpis, changes] = tablesOf(blocks)

    expect(kpis.columns).toEqual(['Kennzahl', 'A: Management-Plan', 'B: BR-Gegenentwurf', 'Differenz B − A'])
    const rows = Object.fromEntries(kpis.rows.map(([label, ...cells]) => [label, cells]))
    expect(rows['Verbleib Bank SE']).toEqual(['3,0', '4,0', '+1,0'])
    expect(rows.Abbau).toEqual(['2,0', '1,0', '−1,0'])
    expect(rows['Übergangsquote']).toEqual(['27 %', '27 %', '0 Pp.'])
    expect(rows['Ziel-Übergangsquote']).toEqual(['0 %', '30 %', '+30 Pp.'])
    expect(rows['Abweichung von der Ziel-Übergangsquote']).toEqual(['+27 %', '−3 %', '−30 Pp.'])
    expect(rows['Standard-Laufzeit des TSA (Monate)']).toEqual(['36', '24', '−12'])
    expect(rows['Köpfe im Abbau (Schätzung)']).toEqual(['2', '1', '−1'])
    // Kennzahlen ohne Wert in beiden Szenarien (hier: Aufbau) fehlen
    expect(rows['Aufbau']).toBeUndefined()

    expect(changes.columns).toEqual([
      'Funktionsblock (Differenz B − A in FTE)',
      'Verbleib',
      'TSA-FTE',
      'Übergang',
      'Abbau',
      'Aufbau',
      'Weitere Änderungen',
    ])
    expect(changes.rows).toEqual([
      ['IT-Betrieb (IT/Infrastruktur)', '+1,0', '0,0', '0,0', '−1,0', '0,0', 'TSA-Laufzeit 24 → 18 Monate'],
      ['Kreditabwicklung (Kreditgeschäft)', '0,0', '0,0', '0,0', '0,0', '0,0', 'TSA-Laufzeit 36 → 24 Monate'],
    ])
    const bullets = blocks.find((entry) => entry.kind === 'bullets')
    expect(bullets).toMatchObject({ items: expect.arrayContaining(['„BR-Gegenentwurf“ weicht von „Management-Plan“ in 2 von 2 Funktionsblöcken ab.']) })
  })

  it('führt bei übereinstimmenden Szenarien nur die Aussage, bei Blöcken in nur einem Szenario den Vermerk „nur in B“', () => {
    const [management, council] = scenarioList()
    const identical = partOf(sectionOf('bank', { scenarios: [management, { ...management, id: council.id, name: council.name }] }), 'Szenario-Vergleich')
    expect(identical).toEqual([
      {
        kind: 'bullets',
        items: ['Die Szenarien „Management-Plan“ und „BR-Gegenentwurf“ stimmen überein: Funktionsblöcke, Planungsparameter und Kennzahlen sind gleich.'],
      },
    ])

    const extra = block('CAP09', { name: 'Archiv', department: 'Zentrale', istFte: 1, sollKeepFte: 1 })
    const onlyB = partOf(sectionOf('bank', { scenarios: [management, { ...council, tom: [...council.tom, extra] }] }), 'Szenario-Vergleich')
    expect(tablesOf(onlyB)[1].rows.map((row) => row[0])).toContain('Archiv (Zentrale) (nur in B)')
  })

  it('zeigt die Perimeter-Triage mit den vorgeschriebenen Bezeichnungen, der Summe und dem Reifegrad der Einheiten', () => {
    const blocks = partOf(sectionOf(), 'Perimeter-Triage')

    expect(tablesOf(blocks)[0]).toMatchObject({
      columns: ['Perimeter', 'Einheiten', 'Stellen', 'FTE', 'Köpfe'],
      total: true,
      rows: [
        ['Käufer § 613a (Carve-Out)', '1', '5', '5,0', '5'],
        ['Hybride Einheit (Split / Reorg & TSA)', '1', '6', '6,0', '6'],
        ['Summe', '', '11', '11,0', '11'],
      ],
    })
    expect(factsOf(blocks)).toEqual({
      '2. In Bearbeitung / TOM-Entwurf': '1 Einheit',
      '3. BR-Ausschuss geprüft': '1 Einheit',
    })

    // Nicht triagierte Stellen erscheinen als eigene Zeile
    const partly = partOf(sectionOf('bank', { unitTags: { K01: { perimeter: 'retained' } } }), 'Perimeter-Triage')
    expect(tablesOf(partly)[0].rows.map((row) => row[0])).toEqual([
      'Bank SE (Retained / Out-of-Scope)',
      'Nicht triagiert',
      'Summe',
    ])
  })

  it('führt das Übergangsmandat mit Frist, Ampel, Hinweis und den Voraussetzungen zum Ankreuzen', () => {
    const blocks = partOf(sectionOf(), 'Übergangsmandat')

    expect(blocks[0]).toEqual({ kind: 'paragraph', text: 'Übergangsmandat: noch 142 Tage (bis 01.07.2027)', style: 'strong' })
    expect(factsOf(blocks)).toEqual({
      'Stichtag (Day 1)': '01.01.2027',
      Fristende: '01.07.2027 (spätestens sechs Monate nach dem Stichtag)',
      Ampel: 'grün (mehr als 90 Tage)',
      Wahlvorstand: 'noch nicht bestellt',
    })
    expect(warningsOf(blocks)).toEqual([])
    const checks = blocks.find((entry): entry is Extract<CockpitBlock, { kind: 'bullets' }> => entry.kind === 'bullets')
    expect(checks?.checkboxes).toBe(true)
    expect(checks?.items).toHaveLength(2)
    // Die Regel: spätestens sechs Monate, durch Vereinbarung um weitere sechs verlängerbar
    expect(JSON.stringify(blocks)).toContain('spätestens sechs Monate nach Wirksamwerden der Spaltung')
    expect(JSON.stringify(blocks)).not.toContain('mindestens 6 Monate')
  })

  it('warnt bei gelber Ampel, bis der Wahlvorstand bestellt ist, und nennt die Verlängerung', () => {
    // 72 Tage vor Fristende
    const urgent = partOf(sectionOf('bank', { today: '2027-04-20' }), 'Übergangsmandat')
    expect(factsOf(urgent).Ampel).toBe('gelb (61 bis 90 Tage)')
    expect(warningsOf(urgent)[0]).toMatch(/^Dringend: Wahlvorstand bestellen\./)

    const appointed = partOf(
      sectionOf('bank', { today: '2027-04-20', meta: { transferDate: TRANSFER_DATE, electionCommitteeAppointed: true, mandateExtended: true } }),
      'Übergangsmandat',
    )
    expect(warningsOf(appointed)).toEqual([])
    expect(factsOf(appointed)).toMatchObject({
      Wahlvorstand: 'bestellt',
      Fristende: '01.01.2028 (durch Vereinbarung um sechs Monate verlängert, höchstens zwölf Monate)',
    })
  })

  it('fasst die Kernaussagen für die Management Summary in einer Zeile zusammen', () => {
    expect(sectionOf().summary).toEqual({
      label: 'Restrukturierungs-Cockpit (Bilanzen, TSA, Übergangsmandat)',
      value:
        'Personenbilanz mit Abweichung (1 verlorener Kopf); TSA 3,0 FTE bis Monat 36; 1 Funktion unter dem Mindestbedarf; ' +
        'Szenarien weichen in 2 von 2 Funktionsblöcken ab; Perimeter-Triage: 2 Einheiten triagiert; ' +
        'Übergangsmandat: noch 142 Tage (bis 01.07.2027)',
    })
  })
})

describe('Abschnitt der Käufer-Niederlassung', () => {
  it('trägt die vorgeschriebene Überschrift und die Teile Übergangsmandat, Aufbau, Ausschreibung und Besitzstand', () => {
    const section = sectionOf('buyer')

    expect(section.role).toBe('buyer')
    expect(section.title).toBe('Übergangsmandat und Aufbau der Käufer-Niederlassung (§ 21a BetrVG, § 93 BetrVG, § 613a BGB)')
    expect(headings(section)).toEqual([
      'Übergangsmandat (§ 21a BetrVG)',
      'Aufbau der Käufer-Niederlassung (Day 1 und Day 100)',
      'Ausschreibungs-Monitor (§ 93 BetrVG)',
      'Besitzstand der übergehenden Personen (§ 613a Abs. 1 BGB)',
    ])
    expect(section.summary.value).toBe(
      '5 Planstellen (5,0 FTE), Day 1: 4, Day 100: 1; 1 Pflichtfall zur Ausschreibung (§ 93 BetrVG); ' +
        '1 Warnung zum Besitzstand (§ 613a Abs. 1 BGB); Übergangsmandat: noch 142 Tage (bis 01.07.2027)',
    )
  })

  it('zeigt den Aufbau am Day 1 und Day 100', () => {
    const [table] = tablesOf(partOf(sectionOf('buyer'), 'Aufbau'))

    expect(table.rows).toEqual([
      ['Day 1', '4', '4,0', '3 Köpfe auf Stellen, 1 Besetzungsvorschlag'],
      ['Day 100', '1', '1,0', 'über die interne Ausschreibung zu besetzen (§ 93 BetrVG)'],
      ['Gesamt', '5', '5,0', ''],
    ])
  })

  it('fordert mit dem vorgeschriebenen Satz die Ausschreibung der Pflichtfälle, in Einzahl und Mehrzahl', () => {
    const blocks = partOf(sectionOf('buyer'), 'Ausschreibungs-Monitor')

    expect(warningsOf(blocks)).toEqual([
      'Aufforderung zur internen Stellenausschreibung gem. § 93 BetrVG für 1 neu geschaffene Planstelle bei der Käufer-Niederlassung vor externer Besetzung.',
    ])
    expect(tablesOf(blocks)[0].rows).toEqual([['B10', 'Sachbearbeiter Zahlungen', '–', 'G9', 'FRA', '1,0', '']])
    expect(blocks).toContainEqual({
      kind: 'paragraph',
      text: '1 Planstelle ist durch Besetzungsvorschläge aus dem Betriebsübergang (§ 613a BGB) gedeckt und nicht Gegenstand der Aufforderung.',
    })

    const buyer = buyerEntity()
    const more = { ...buyer, soll: [...buyer.soll, seat('B12', '', undefined, { title: 'Sachbearbeiter Zahlungen' })] }
    expect(warningsOf(partOf(sectionOf('buyer', { buyer: more }), 'Ausschreibungs-Monitor'))).toEqual([
      'Aufforderung zur internen Stellenausschreibung gem. § 93 BetrVG für 2 neu geschaffene Planstellen bei der Käufer-Niederlassung vor externer Besetzung.',
    ])
  })

  it('weist ohne Pflichtfälle darauf hin und lässt den Monitor ohne freie Planstellen weg', () => {
    const buyer = buyerEntity()
    const covered = { ...buyer, soll: buyer.soll.filter((node) => node.id !== 'B10') }
    const blocks = partOf(sectionOf('buyer', { buyer: covered }), 'Ausschreibungs-Monitor')
    expect(blocks[0]).toEqual({
      kind: 'paragraph',
      text: 'Keine Pflichtfälle: Alle freien Planstellen sind durch Besetzungsvorschläge gedeckt.',
    })
    expect(tablesOf(blocks)).toHaveLength(0)

    const full = { ...buyer, soll: buyer.soll.filter((node) => node.id !== 'B10' && node.id !== 'B11') }
    expect(headings(sectionOf('buyer', { buyer: full }))).not.toContain('Ausschreibungs-Monitor (§ 93 BetrVG)')
  })

  it('warnt vor Besitzstandsverletzungen mit dem vorgeschriebenen Alarm und listet die Abweichungen je Person', () => {
    const blocks = partOf(sectionOf('buyer'), 'Besitzstand')

    expect(warningsOf(blocks)).toEqual([
      '⚠ Besitzstandsverletzung gem. § 613a Abs. 1 BGB: Die vorgesehene Eingruppierung bei der Käufer-Niederlassung unterschreitet die bisherigen Arbeitsvertragsbedingungen.',
    ])
    expect(blocks).toContainEqual({
      kind: 'paragraph',
      style: 'note',
      text:
        '3 Personen mit Abweichung gegenüber der bisherigen Stelle in der Bank SE: 1 Warnung (Eingruppierung oder Arbeitszeit unterschritten), ' +
        '2 Hinweise (Stellenbezeichnung oder Standort abweichend).',
    })
    expect(tablesOf(blocks)[0].rows).toEqual([
      ['Olaf Muster [b012]', 'K03', 'B03', 'Eingruppierung G9 → G8', 'Warnung'],
      ['Lea Muster [b004]', 'I04', 'B04', 'Standort FRA → DUS', 'Hinweis'],
      ['Paula Muster [b013]', 'K04', 'B11 (Besetzungsvorschlag)', 'Stellenbezeichnung „Sachbearbeiter Kredit“ → „Teamleitung Kredit“', 'Hinweis'],
    ])

    // Nur Hinweise (Standort, Bezeichnung): kein Alarm
    const buyer = buyerEntity()
    const same = { ...buyer, soll: buyer.soll.map((node) => (node.id === 'B03' ? { ...node, grade: 9 } : node)) }
    const calm = partOf(sectionOf('buyer', { buyer: same }), 'Besitzstand')
    expect(warningsOf(calm)).toEqual([])
    expect(calm).toContainEqual({
      kind: 'paragraph',
      style: 'note',
      text: '2 Personen mit Abweichung gegenüber der bisherigen Stelle in der Bank SE: 2 Hinweise (Stellenbezeichnung oder Standort abweichend).',
    })
  })
})
