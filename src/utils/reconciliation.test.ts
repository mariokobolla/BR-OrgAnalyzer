import { describe, expect, it } from 'vitest'
import type { BilateralInput, EmployeeNode, TomCapability } from '../types.ts'
import { calculateBilateralReconciliation, calculateCapacityBalance, calculateFunctionBalance } from './reconciliation.ts'
import { summarizeTom } from './tom.ts'

/** Ein Funktionsblock mit neutralen Angaben; die Planung ändert jeder Test über `change`. */
const block = (id: string, change: Partial<TomCapability> = {}): TomCapability => ({
  id,
  name: `Block ${id}`,
  department: '',
  location: 'FRA',
  targetGrade: null,
  istFte: 4,
  sollKeepFte: 4,
  sollTransferFte: 0,
  sollCutFte: 0,
  sollNewFte: 0,
  sourceNodeIds: [],
  rationale: '',
  ...change,
})

describe('calculateCapacityBalance', () => {
  // IST 18,0 = Verbleib 7,0 + TSA 5,0 + Übergang 5,0 + Abbau 1,0; Aufbau 1,0 kommt in der Bank SE hinzu.
  const BANK = [
    block('CAP01', { name: 'Zahlungsverkehr Inland', istFte: 10, sollKeepFte: 4, tsaFte: 2, sollTransferFte: 3, sollCutFte: 1, sollNewFte: 1 }),
    block('CAP02', { name: 'IT-Betrieb', department: 'IT/Infrastruktur', istFte: 6, sollKeepFte: 1, tsaFte: 3, tsaDurationMonths: 12, sollTransferFte: 2 }),
    block('CAP03', { name: 'Steuerung', istFte: 2, sollKeepFte: 2 }),
  ]
  const buyerWith = (...newFte: number[]) => newFte.map((value, index) => block(`CAP0${index + 1}`, { istFte: 0, sollKeepFte: 0, sollNewFte: value }))

  it('bilanziert Tag 1 und die Zeit nach dem TSA: Verbleib + TSA + Aufbau bzw. Verbleib + Aufbau', () => {
    const balance = calculateCapacityBalance({ bank: BANK })
    expect(balance).toMatchObject({
      istFte: 18,
      bank: { keepFte: 7, tsaFte: 5, newFte: 1, day1Fte: 13, afterTsaFte: 8 },
      buyer: { transferFte: 5, targetFte: null, buildUpFte: 0 },
      cutFte: 1,
      unassignedFte: 0,
      balanced: true,
    })
    expect(balance.bank.day1Fte).toBe(summarizeTom(BANK).sollFte)
  })

  it('weist die Stranded Capacity aus: je Ende der Laufzeit die danach frei werdenden FTE, mit Warnung je Ende', () => {
    const balance = calculateCapacityBalance({ bank: BANK })
    expect(balance.stranded).toEqual({
      fte: 5,
      byEndMonth: [
        { month: 12, fte: 3 },
        { month: 36, fte: 2 },
      ],
    })
    expect(balance.warnings).toEqual([
      'Stranded Capacity: Nach 12 Monaten (Ende des TSA) bleiben 3,0 FTE ohne Folgegeschäft in der Bank SE.',
      'Stranded Capacity: Nach 36 Monaten (Ende des TSA) bleiben 2,0 FTE ohne Folgegeschäft in der Bank SE.',
    ])
  })

  it('nimmt die Standard-Laufzeit des Szenarios für Blöcke ohne eigene Laufzeit', () => {
    const balance = calculateCapacityBalance({ bank: BANK, defaultTsaMonths: 24 })
    expect(balance.stranded.byEndMonth).toEqual([
      { month: 12, fte: 3 },
      { month: 24, fte: 2 },
    ])
    expect(balance.warnings[1]).toContain('Nach 24 Monaten')
  })

  it('kennt ohne TSA keine Stranded Capacity: Tag 1 und nach dem TSA sind gleich, es gibt keine Warnung', () => {
    const balance = calculateCapacityBalance({ bank: [block('A', { istFte: 5, sollKeepFte: 4, sollNewFte: 1, sollCutFte: 1 })] })
    expect(balance).toMatchObject({
      bank: { keepFte: 4, tsaFte: 0, newFte: 1, day1Fte: 5, afterTsaFte: 5 },
      stranded: { fte: 0, byEndMonth: [] },
      balanced: true,
      warnings: [],
    })
  })

  it('meldet nicht zugeordnete und zu viel zugeordnete FTE, die Bilanz ist dann nicht ausgeglichen', () => {
    const open = calculateCapacityBalance({ bank: [BANK[0], BANK[1], { ...BANK[2], sollKeepFte: 1 }] })
    expect(open).toMatchObject({ unassignedFte: 1, balanced: false, istFte: 18, bank: { keepFte: 6 } })
    expect(open.warnings[0]).toBe('1,0 FTE sind noch keinem Ziel zugeordnet (Verbleib, TSA, Übergang oder Abbau).')

    const excess = calculateCapacityBalance({ bank: [BANK[0], BANK[1], { ...BANK[2], sollKeepFte: 3 }] })
    expect(excess).toMatchObject({ unassignedFte: -1, balanced: false })
    expect(excess.warnings[0]).toBe('1,0 FTE sind mehr zugeordnet, als im IST vorhanden sind.')
    // Die Warnung zur Zuordnung steht vor der zur Stranded Capacity.
    expect(excess.warnings).toHaveLength(3)
  })

  it('rechnet mit dem TOM der Käufer-Niederlassung: Zielvolumen und Aufbau über den Übergang hinaus', () => {
    const grown = calculateCapacityBalance({ bank: BANK, buyer: buyerWith(5, 2) })
    expect(grown.buyer).toEqual({ transferFte: 5, targetFte: 7, buildUpFte: 2 })
    expect(grown.warnings.at(-1)).toBe(
      'Käufer-Niederlassung: Das Zielvolumen von 7,0 FTE übersteigt die übergehenden 5,0 FTE um 2,0 FTE Aufbau; ' +
        'für die neuen Planstellen kann die interne Ausschreibung vor externer Besetzung verlangt werden (§ 93 BetrVG).',
    )

    const exact = calculateCapacityBalance({ bank: BANK, buyer: buyerWith(5) })
    expect(exact.buyer).toEqual({ transferFte: 5, targetFte: 5, buildUpFte: 0 })
    expect(exact.warnings).toHaveLength(2)
  })

  it('warnt, wenn das Zielvolumen der Käufer-Niederlassung den Übergang nicht deckt; der Aufbau bleibt 0', () => {
    const short = calculateCapacityBalance({ bank: BANK, buyer: buyerWith(4) })
    expect(short.buyer).toEqual({ transferFte: 5, targetFte: 4, buildUpFte: 0 })
    expect(short.warnings.at(-1)).toBe(
      'Käufer-Niederlassung: Das Zielvolumen von 4,0 FTE deckt die übergehenden 5,0 FTE nicht ab; es fehlen 1,0 FTE an Zielstellen.',
    )
  })

  it('kennt ohne TOM der Käufer-Niederlassung (fehlend, null, leer) kein Zielvolumen und keinen Aufbau', () => {
    for (const buyer of [undefined, null, []]) {
      const balance = calculateCapacityBalance({ bank: BANK, buyer })
      expect(balance.buyer).toEqual({ transferFte: 5, targetFte: null, buildUpFte: 0 })
      expect(balance.warnings).toHaveLength(2)
    }
  })

  it('zählt TSA und Aufbau der Käufer-Niederlassung zum Zielvolumen, summiert über alle Blöcke', () => {
    const buyer = [block('CAP01', { istFte: 0, sollKeepFte: 1, tsaFte: 0.5, sollNewFte: 3.5 }), block('CAP02', { istFte: 0, sollKeepFte: 0, sollNewFte: 1 })]
    expect(calculateCapacityBalance({ bank: BANK, buyer }).buyer.targetFte).toBe(6)
  })

  it('rechnet ohne Gleitkomma-Artefakte und kommt mit einem leeren TOM zurecht', () => {
    const balance = calculateCapacityBalance({ bank: [block('A', { istFte: 0.3, sollKeepFte: 0.1, tsaFte: 0.2 })] })
    expect(balance).toMatchObject({ istFte: 0.3, bank: { keepFte: 0.1, tsaFte: 0.2, day1Fte: 0.3, afterTsaFte: 0.1 }, balanced: true })
    expect(calculateCapacityBalance({ bank: [] })).toEqual({
      istFte: 0,
      bank: { keepFte: 0, tsaFte: 0, newFte: 0, day1Fte: 0, afterTsaFte: 0 },
      buyer: { transferFte: 0, targetFte: null, buildUpFte: 0 },
      cutFte: 0,
      unassignedFte: 0,
      balanced: true,
      stranded: { fte: 0, byEndMonth: [] },
      warnings: [],
    })
  })

  it('schreibt die Warnungen in der Sprache der Oberfläche; ohne Sprache deutsch', () => {
    const input = { bank: [BANK[0], { ...BANK[1], tsaDurationMonths: 1 }, { ...BANK[2], sollKeepFte: 1 }], buyer: buyerWith(5, 2) }
    expect(calculateCapacityBalance(input, 'en').warnings).toEqual([
      '1.0 FTE are not yet assigned to a target (remaining, TSA, transfer or reduction).',
      'Stranded capacity: after 1 month (end of the TSA), 3.0 FTE remain at Bank SE without follow-on business.',
      'Stranded capacity: after 36 months (end of the TSA), 2.0 FTE remain at Bank SE without follow-on business.',
      'Buyer branch: the target volume of 7.0 FTE exceeds the 5.0 FTE transferring by 2.0 FTE of build-up; ' +
        'internal job posting of the new positions before external recruitment can be demanded (§ 93 BetrVG).',
    ])
    expect(calculateCapacityBalance(input, 'fr').warnings).toEqual([
      '1,0 ETP ne sont pas encore affectés à une cible (maintien, TSA, transfert ou réduction).',
      'Capacité résiduelle («\u00A0stranded capacity\u00A0»)\u00A0: après 1 mois (fin du TSA), 3,0 ETP restent chez Bank SE sans activité de suite.',
      'Capacité résiduelle («\u00A0stranded capacity\u00A0»)\u00A0: après 36 mois (fin du TSA), 2,0 ETP restent chez Bank SE sans activité de suite.',
      'Succursale de l’acquéreur\u00A0: le volume cible de 7,0 ETP dépasse de 2,0 ETP de création les 5,0 ETP transférés\u00A0; ' +
        'la publication interne des nouveaux postes avant tout recrutement externe peut être exigée (§ 93 BetrVG).',
    ])
    expect(calculateCapacityBalance(input, 'de')).toEqual(calculateCapacityBalance(input))
    const short = calculateCapacityBalance({ bank: BANK, buyer: buyerWith(4) }, 'en').warnings.at(-1)
    expect(short).toBe('Buyer branch: the target volume of 4.0 FTE does not cover the 5.0 FTE transferring; 1.0 FTE of target positions are missing.')
    expect(calculateCapacityBalance({ bank: BANK, buyer: buyerWith(4) }, 'fr').warnings.at(-1)).toBe(
      'Succursale de l’acquéreur\u00A0: le volume cible de 4,0 ETP ne couvre pas les 5,0 ETP transférés\u00A0; il manque 1,0 ETP de postes cibles.',
    )
    expect(calculateCapacityBalance({ bank: [{ ...BANK[2], sollKeepFte: 3 }] }, 'en').warnings).toEqual([
      '1.0 FTE more are assigned than exist in the current state.',
    ])
  })
})

describe('calculateFunctionBalance', () => {
  const FUNCTIONS = [
    // Tag 1: 2 + 2 + 1 = 5 von 6 (Lücke 1,0); nach dem TSA 3 von 6
    block('CAP01', { name: 'Zahlungsverkehr Inland', istFte: 8, sollKeepFte: 2, tsaFte: 2, sollTransferFte: 1, sollCutFte: 3, operationalDemandFte: 6 }),
    // Tag 1: 1 + 2 + 1 = 4 von 4 (gedeckt); nach dem TSA nur 2 von 4
    block('CAP02', { name: 'IT-Betrieb', istFte: 4, sollKeepFte: 1, tsaFte: 2, sollTransferFte: 1, operationalDemandFte: 4 }),
    // Mindestbedarf 0 ist erfasst; alles darüber ist Überdeckung
    block('CAP03', { name: 'Steuerung', istFte: 2, sollKeepFte: 2, operationalDemandFte: 0 }),
    // ohne erfassten Mindestbedarf keine Aussage
    block('CAP04', { name: 'Ohne Bedarf', istFte: 3, sollKeepFte: 3 }),
  ]

  it('besetzt am Tag 1 mit Verbleib + TSA + Übergang + Aufbau, nach dem TSA mit Verbleib + Übergang + Aufbau', () => {
    const balance = calculateFunctionBalance(FUNCTIONS)
    expect(balance.rows).toEqual([
      { id: 'CAP01', name: 'Zahlungsverkehr Inland', department: '', demandFte: 6, assignedDay1Fte: 5, assignedAfterTsaFte: 3, gapDay1Fte: 1, gapAfterTsaFte: 3 },
      { id: 'CAP02', name: 'IT-Betrieb', department: '', demandFte: 4, assignedDay1Fte: 4, assignedAfterTsaFte: 2, gapDay1Fte: 0, gapAfterTsaFte: 2 },
      { id: 'CAP03', name: 'Steuerung', department: '', demandFte: 0, assignedDay1Fte: 2, assignedAfterTsaFte: 2, gapDay1Fte: -2, gapAfterTsaFte: -2 },
    ])
  })

  it('lässt Blöcke ohne erfassten oder mit ungültigem Mindestbedarf außen vor und zählt die erfassten', () => {
    const balance = calculateFunctionBalance([...FUNCTIONS, block('CAP05', { operationalDemandFte: -1 }), block('CAP06', { operationalDemandFte: Number.NaN })])
    expect(balance.rows.map((row) => row.id)).toEqual(['CAP01', 'CAP02', 'CAP03'])
    expect(balance.recordedCount).toBe(3)
    expect(balance).toMatchObject({ totalDemandFte: 10, totalAssignedDay1Fte: 11, totalGapDay1Fte: 1 })
  })

  it('zählt in der Summe der Lücken nur Unterdeckung; eine Überdeckung gleicht sie nicht aus', () => {
    const balance = calculateFunctionBalance(FUNCTIONS)
    expect(balance.totalGapDay1Fte).toBe(1)
    expect(balance.totalDemandFte - balance.totalAssignedDay1Fte).toBe(-1)
  })

  it('warnt bei Unterdeckung am Tag 1 mit dem vorgeschriebenen Wortlaut (mit Zeichen U+26A0, ohne Variantenselektor)', () => {
    const { gaps } = calculateFunctionBalance(FUNCTIONS)
    expect(gaps.map((gap) => gap.row.id)).toEqual(['CAP01'])
    expect(gaps[0].text).toBe(
      '⚠ Prozessrisiko / Überlastungsgefahr (§ 87 Abs. 1 Nr. 7 BetrVG): In Funktion Zahlungsverkehr Inland fehlen 1,0 FTE zur operativen Mindestabdeckung.',
    )
    expect(gaps[0].text.codePointAt(0)).toBe(0x26a0)
    expect(gaps[0].text).not.toContain('\uFE0F')
  })

  it('warnt vor einer Lücke erst nach dem TSA nur dort, wo die Funktion am Tag 1 gedeckt ist', () => {
    const { gapsAfterTsa } = calculateFunctionBalance(FUNCTIONS)
    // CAP01 hat schon am Tag 1 eine Lücke und steht nur bei den Lücken des Tages 1.
    expect(gapsAfterTsa.map((gap) => gap.row.id)).toEqual(['CAP02'])
    expect(gapsAfterTsa[0].text).toBe(
      '⚠ Prozessrisiko nach TSA-Ende (§ 87 Abs. 1 Nr. 7 BetrVG): In Funktion IT-Betrieb fehlen nach Ablauf des TSA 2,0 FTE zur operativen Mindestabdeckung.',
    )
  })

  it('nennt bei einem Block ohne Namen die Kennung und kürzt nichts bei vollem Mindestbedarf', () => {
    const balance = calculateFunctionBalance([block('CAP07', { name: '  ', sollKeepFte: 1.5, operationalDemandFte: 2 })])
    expect(balance.gaps[0].text).toContain('In Funktion CAP07 fehlen 0,5 FTE')
    expect(calculateFunctionBalance([block('A', { sollKeepFte: 4, operationalDemandFte: 4 })])).toMatchObject({ gaps: [], gapsAfterTsa: [], totalGapDay1Fte: 0 })
  })

  it('rechnet ohne Gleitkomma-Artefakte (0,1 + 0,2 gegen 0,3 FTE Bedarf) und kommt mit leerer Liste zurecht', () => {
    const exact = calculateFunctionBalance([block('A', { istFte: 0.3, sollKeepFte: 0.1, sollNewFte: 0.2, operationalDemandFte: 0.3 })])
    expect(exact.rows[0]).toMatchObject({ assignedDay1Fte: 0.3, gapDay1Fte: 0 })
    expect(exact.gaps).toEqual([])
    expect(calculateFunctionBalance([])).toEqual({
      rows: [],
      gaps: [],
      gapsAfterTsa: [],
      recordedCount: 0,
      totalDemandFte: 0,
      totalAssignedDay1Fte: 0,
      totalGapDay1Fte: 0,
    })
  })

  it('schreibt die Warnungen in der Sprache der Oberfläche; ohne Sprache deutsch', () => {
    expect(calculateFunctionBalance(FUNCTIONS, 'en').gaps[0].text).toBe(
      '⚠ Process risk / risk of overload (§ 87 para. 1 no. 7 BetrVG): 1.0 FTE are missing in function Zahlungsverkehr Inland for minimum operational coverage.',
    )
    expect(calculateFunctionBalance(FUNCTIONS, 'fr').gaps[0].text).toBe(
      '⚠ Risque pour les processus / risque de surcharge (§ 87 al. 1 n° 7 BetrVG)\u00A0: il manque 1,0 ETP dans la fonction Zahlungsverkehr Inland pour la couverture opérationnelle minimale.',
    )
    expect(calculateFunctionBalance(FUNCTIONS, 'en').gapsAfterTsa[0].text).toBe(
      '⚠ Process risk after the end of the TSA (§ 87 para. 1 no. 7 BetrVG): once the TSA has ended, 2.0 FTE are missing in function IT-Betrieb for minimum operational coverage.',
    )
    expect(calculateFunctionBalance(FUNCTIONS, 'fr').gapsAfterTsa[0].text).toBe(
      '⚠ Risque pour les processus après la fin du TSA (§ 87 al. 1 n° 7 BetrVG)\u00A0: à l’expiration du TSA, il manque 2,0 ETP dans la fonction IT-Betrieb pour la couverture opérationnelle minimale.',
    )
    expect(calculateFunctionBalance(FUNCTIONS, 'de')).toEqual(calculateFunctionBalance(FUNCTIONS))
  })
})

describe('calculateBilateralReconciliation', () => {
  const person = (id: string, name: string, personnelNumber: string): EmployeeNode => ({
    id,
    name,
    personnelNumber,
    title: 'Spezialist',
    grade: 9,
    location: 'FRA',
    department: 'Abteilung A',
    isInternal: true,
    isBrRelevant: true,
    managerId: null,
    children: [],
  })

  it('fasst die drei Bilanzen und das TSA zusammen und ordnet die Hinweise: Personen, Kapazität, Funktionen, TSA-Auslauf', () => {
    const ist = [person('P1', 'Alpha Muster', 'b10001'), person('P2', 'Beta Muster', 'b10002')]
    const input: BilateralInput = {
      bank: {
        ist,
        soll: [ist[0]],
        sollPool: [],
        tom: [block('CAP01', { istFte: 2, sollKeepFte: 1, tsaFte: 1, tsaDurationMonths: 24, operationalDemandFte: 3 })],
      },
      parameters: { tsaMonths: 12, targetTransferRatio: 0 },
    }
    const result = calculateBilateralReconciliation(input, { transferDate: '2027-01-01', today: '2027-02-15' })

    // Beta Muster steht weder im SOLL noch im Pool noch unter den Ausgeschiedenen: ein verlorener Kopf.
    expect(result.persons.counts).toMatchObject({ retained: 1, lost: 1 })
    expect(result.persons.balanced).toBe(false)
    expect(result.capacity.bank).toMatchObject({ keepFte: 1, tsaFte: 1, day1Fte: 2, afterTsaFte: 1 })
    expect(result.functions.gaps).toHaveLength(1)
    // Die eigene Laufzeit des Blocks (24 Monate) geht vor der Standard-Laufzeit des Szenarios (12 Monate).
    expect(result.tsa).toMatchObject({ status: 'active', currentMonth: 2, maxMonths: 24, totalFte: 1 })

    expect(result.clean).toBe(false)
    const order = ['Beta Muster', 'Stranded Capacity', 'Prozessrisiko', 'TSA-Auslaufwarnung'].map((fragment) =>
      result.warnings.findIndex((warning) => warning.includes(fragment)),
    )
    expect(order.every((index) => index >= 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  it('ist ohne Auffälligkeit sauber und kommt ohne Zeitangaben und ohne Käufer-Niederlassung aus', () => {
    const ist = [person('P1', 'Alpha Muster', 'b10001')]
    const input: BilateralInput = {
      bank: { ist, soll: ist, sollPool: [], tom: [block('CAP01', { istFte: 1, sollKeepFte: 1 })] },
    }
    const result = calculateBilateralReconciliation(input)
    expect(result.warnings).toEqual([])
    expect(result.clean).toBe(true)
    expect(result.persons.balanced).toBe(true)
    expect(result.tsa.status).toBe('unscheduled')
    expect(result.capacity.buyer.targetFte).toBeNull()
  })

  it('übergibt die Sprache an alle Texte', () => {
    const ist = [person('P1', 'Alpha Muster', 'b10001'), person('P2', 'Beta Muster', 'b10002')]
    const input: BilateralInput = {
      bank: { ist, soll: [ist[0]], sollPool: [], tom: [block('CAP01', { istFte: 2, sollKeepFte: 1, tsaFte: 1, operationalDemandFte: 3 })] },
    }
    const english = calculateBilateralReconciliation(input, {}, 'en')
    expect(english.warnings.some((warning) => warning.includes('Process risk'))).toBe(true)
    expect(english.warnings.some((warning) => warning.includes('Prozessrisiko'))).toBe(false)
  })
})
