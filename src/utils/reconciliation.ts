import type { BilateralInput, TomCapability } from '../types.ts'
import { TEXTS } from '../i18n/areas/balanceText.ts'
import { formatFteFor } from '../i18n/format.ts'
import type { Locale } from '../i18n/locale.ts'
import { sumFte } from './fte.ts'
import { calculatePersonBalance, type PersonBalance } from './personBalance.ts'
import { summarizeTom } from './tom.ts'
import { computeTsaOverview, demandOf, tsaEndGroups, tsaFteOf, tsaWarning, type TsaOverview } from './tsa.ts'

/**
 * Bilanzen des Restrukturierungs-Cockpits auf der Ebene des TOM, ohne Personen:
 *
 * - die Kapazitätsbilanz (`calculateCapacityBalance`): Stellenvolumen der Bank SE am Tag 1 und nach dem Ende des TSA,
 *   Übergang an die Käufer-Niederlassung, Abbau und die Kapazität ohne Folgegeschäft nach dem TSA (Stranded Capacity),
 * - die Funktionsbilanz (`calculateFunctionBalance`): Lücken gegenüber dem vom Betriebsrat ermittelten operativen
 *   Mindestbedarf je Funktionsblock,
 * - die bilaterale Gesamtauswertung (`calculateBilateralReconciliation`): beide Bilanzen zusammen mit der Personenbilanz und
 *   dem TSA-Lebenszyklus für das Restrukturierungs-Cockpit.
 *
 * Die Personenbilanz (Köpfe, Erhaltungssatz) rechnet personBalance.ts. Alle FTE-Summen laufen über Hundertstel (fte.ts).
 * Die Texte der Warnungen stehen im Bereich `balanceText` der Wörterbücher; die Beschlussvorlage ruft ohne Sprache auf und
 * erhält stets Deutsch.
 */

// ---------------------------------------------------------------------------------------------------------------------
// Kapazitätsbilanz

export interface CapacityBalance {
  /** Summe des IST-Volumens aller Funktionsblöcke der Bank SE */
  istFte: number
  bank: {
    /** Dauerhaft in der Bank SE verbleibende Kapazität */
    keepFte: number
    /** Für das TSA gebundene Kapazität */
    tsaFte: number
    /** Geplanter Aufbau (neue Kapazität in der Bank SE) */
    newFte: number
    /** Stellenvolumen am Tag 1: Verbleib + TSA + Aufbau */
    day1Fte: number
    /** Stellenvolumen nach dem Ende des TSA: Verbleib + Aufbau */
    afterTsaFte: number
  }
  buyer: {
    /** Im Betriebsübergang (§ 613a BGB) übergehende Kapazität */
    transferFte: number
    /** Zielvolumen laut TOM der Käufer-Niederlassung (`summarizeTom(...).sollFte`); `null`, solange sie kein TOM hat */
    targetFte: number | null
    /** Aufbau bei der Käufer-Niederlassung über den Übergang hinaus: Zielvolumen − Übergang, mindestens 0; 0 ohne TOM */
    buildUpFte: number
  }
  /** Netto wegfallende Kapazität (Abbau) */
  cutFte: number
  /** IST − (Verbleib + TSA + Übergang + Abbau), über alle Funktionsblöcke: 0 = ausgeglichen, > 0 noch nicht zugeordnet, < 0 zu viel zugeordnet */
  unassignedFte: number
  balanced: boolean
  /** Kapazität ohne Folgegeschäft, sobald das TSA ausgelaufen ist: je Ende der Laufzeit (letzter Monat) die danach frei werdenden FTE */
  stranded: { fte: number; byEndMonth: { month: number; fte: number }[] }
  /** Hinweise in der Sprache `locale`: nicht zugeordnete bzw. zu viel zugeordnete FTE, Stranded Capacity, Aufbau oder Fehlbetrag bei der Käufer-Niederlassung */
  warnings: string[]
}

/**
 * Kapazitätsbilanz (FTE) des TOM des aktiven Szenarios. Je Funktionsblock der Bank SE gilt IST = Verbleib + TSA + Übergang +
 * Abbau; der Aufbau ist neue Kapazität in der Bank SE obendrauf. Am Tag 1 hat die Bank SE Verbleib + TSA + Aufbau, nach dem
 * Ende des TSA Verbleib + Aufbau: Die TSA-Kapazität ist dann ohne Folgegeschäft (Stranded Capacity).
 *
 * Hat die Käufer-Niederlassung ein TOM (`buyer`), ist dessen Stellenvolumen das Zielvolumen; der Aufbau ist der Teil über dem
 * Übergang aus der Bank SE. Ohne TOM der Käufer-Niederlassung gibt es kein Zielvolumen und keinen Aufbau.
 * `defaultTsaMonths` ist die Standard-Laufzeit des TSA für Funktionsblöcke ohne eigene Laufzeit (Szenario), sonst 36 Monate.
 */
export function calculateCapacityBalance(
  input: { bank: readonly TomCapability[]; buyer?: readonly TomCapability[] | null; defaultTsaMonths?: number },
  locale: Locale = 'de',
): CapacityBalance {
  const texts = TEXTS[locale]
  const fteText = (value: number) => formatFteFor(value, locale)
  const summary = summarizeTom(input.bank)
  const tsaFte = summary.tsaFte ?? 0
  const overview = computeTsaOverview(input.bank, { defaultMonths: input.defaultTsaMonths })
  const byEndMonth = tsaEndGroups(overview.rows).map(({ month, fte }) => ({ month, fte }))
  const targetFte = input.buyer && input.buyer.length > 0 ? summarizeTom(input.buyer).sollFte : null
  // Zielvolumen minus Übergang: > 0 ist Aufbau bei der Käufer-Niederlassung, < 0 fehlen Zielstellen für den Übergang.
  const surplusFte = targetFte === null ? 0 : sumFte([targetFte, -summary.transferFte])

  const warnings: string[] = []
  if (summary.differenceFte > 0) warnings.push(texts.capacity.unassigned(fteText(summary.differenceFte)))
  if (summary.differenceFte < 0) warnings.push(texts.capacity.overAssigned(fteText(-summary.differenceFte)))
  for (const { month, fte } of byEndMonth) {
    warnings.push(texts.capacity.stranded(texts.tsa.afterMonths(month), fteText(fte)))
  }
  if (targetFte !== null && surplusFte > 0) {
    warnings.push(texts.capacity.buildUp(fteText(targetFte), fteText(summary.transferFte), fteText(surplusFte)))
  }
  if (targetFte !== null && surplusFte < 0) {
    warnings.push(texts.capacity.shortfall(fteText(targetFte), fteText(summary.transferFte), fteText(-surplusFte)))
  }

  return {
    istFte: summary.istFte,
    bank: {
      keepFte: summary.keepFte,
      tsaFte,
      newFte: summary.newFte,
      day1Fte: summary.sollFte,
      afterTsaFte: sumFte([summary.keepFte, summary.newFte]),
    },
    buyer: { transferFte: summary.transferFte, targetFte, buildUpFte: Math.max(0, surplusFte) },
    cutFte: summary.cutFte,
    unassignedFte: summary.differenceFte,
    balanced: summary.differenceFte === 0,
    stranded: { fte: overview.strandedFte, byEndMonth },
    warnings,
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Funktionsbilanz

/** Ein Funktionsblock mit erfasstem Mindestbedarf. Lücken sind Bedarf − Besetzung; negativ = Überdeckung. */
export interface FunctionRow {
  id: string
  name: string
  department: string
  /** Vom Betriebsrat ermittelter operativer Mindestbedarf in FTE */
  demandFte: number
  /** Kapazität am Tag 1: Verbleib + TSA + Übergang + Aufbau */
  assignedDay1Fte: number
  /** Kapazität nach dem Ende des TSA: Verbleib + Übergang + Aufbau */
  assignedAfterTsaFte: number
  gapDay1Fte: number
  gapAfterTsaFte: number
}

export interface FunctionBalance {
  /** Funktionsblöcke mit erfasstem Mindestbedarf, in der Reihenfolge des TOM */
  rows: FunctionRow[]
  /** Funktionen, die am Tag 1 unter dem Mindestbedarf liegen, mit der Warnung (Wortlaut der Beschlussvorlage) */
  gaps: { row: FunctionRow; text: string }[]
  /** Funktionen, die am Tag 1 gedeckt sind und erst nach dem Ende des TSA unter den Mindestbedarf fallen */
  gapsAfterTsa: { row: FunctionRow; text: string }[]
  /** Anzahl der Funktionsblöcke mit erfasstem Mindestbedarf */
  recordedCount: number
  totalDemandFte: number
  totalAssignedDay1Fte: number
  /** Summe der Lücken am Tag 1 (nur die Funktionen mit Unterdeckung) */
  totalGapDay1Fte: number
}

/**
 * Funktionsbilanz: Deckt die geplante Kapazität eines Funktionsblocks den operativen Mindestbedarf (`operationalDemandFte`)?
 * Besetzt ist am Tag 1 Verbleib + TSA + Übergang + Aufbau, nach dem Ende des TSA Verbleib + Übergang + Aufbau: Die Funktion
 * wird auch von den Personen erbracht, die im Betriebsübergang übergehen. Blöcke ohne erfassten Mindestbedarf bleiben außen vor
 * (0 ist ein erfasster Bedarf). Eine Unterdeckung ist ein Prozessrisiko und eine Überlastungsgefahr (§ 87 Abs. 1 Nr. 7 BetrVG).
 */
export function calculateFunctionBalance(capabilities: readonly TomCapability[], locale: Locale = 'de'): FunctionBalance {
  const texts = TEXTS[locale].functions
  const fteText = (value: number) => formatFteFor(value, locale)
  const rows: FunctionRow[] = []
  for (const capability of capabilities) {
    const demandFte = demandOf(capability)
    if (demandFte === undefined) continue
    const assignedAfterTsaFte = sumFte([capability.sollKeepFte, capability.sollTransferFte, capability.sollNewFte])
    const assignedDay1Fte = sumFte([assignedAfterTsaFte, tsaFteOf(capability)])
    rows.push({
      id: capability.id,
      name: capability.name,
      department: capability.department,
      demandFte,
      assignedDay1Fte,
      assignedAfterTsaFte,
      gapDay1Fte: sumFte([demandFte, -assignedDay1Fte]),
      gapAfterTsaFte: sumFte([demandFte, -assignedAfterTsaFte]),
    })
  }
  const label = (row: FunctionRow) => row.name.trim() || row.id
  return {
    rows,
    gaps: rows
      .filter((row) => row.gapDay1Fte > 0)
      .map((row) => ({ row, text: texts.gap(label(row), fteText(row.gapDay1Fte)) })),
    gapsAfterTsa: rows
      .filter((row) => row.gapAfterTsaFte > 0 && row.gapDay1Fte <= 0)
      .map((row) => ({ row, text: texts.gapAfterTsa(label(row), fteText(row.gapAfterTsaFte)) })),
    recordedCount: rows.length,
    totalDemandFte: sumFte(rows.map((row) => row.demandFte)),
    totalAssignedDay1Fte: sumFte(rows.map((row) => row.assignedDay1Fte)),
    totalGapDay1Fte: sumFte(rows.map((row) => Math.max(0, row.gapDay1Fte))),
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Bilaterale Gesamtauswertung

/** Zeitangaben der Gesamtauswertung: Stichtag (Day 1) und heutiges Datum, beide ISO-Datum (JJJJ-MM-TT). */
export interface BilateralOptions {
  /** Stichtag des Betriebsübergangs; ohne Angabe gibt es keinen Monatszähler des TSA */
  transferDate?: string
  /** Heutiges Datum; wird nie intern ermittelt, damit die Auswertung reproduzierbar bleibt */
  today?: string
}

/** Die drei Bilanzen des Restrukturierungs-Cockpits mit dem TSA-Lebenszyklus. */
export interface BilateralReconciliation {
  /** Personenbilanz (Köpfe): Erhaltungssatz, Zuordnungsmatrix */
  persons: PersonBalance
  /** Kapazitätsbilanz (FTE): Day 1, nach TSA-Ende, Stranded Capacity */
  capacity: CapacityBalance
  /** Funktionsbilanz: Lücken gegenüber dem operativen Mindestbedarf */
  functions: FunctionBalance
  /** TSA-Lebenszyklus: gebundene Kapazität, Phasen, Zeitachse */
  tsa: TsaOverview
  /** Alle Hinweise in Anzeigereihenfolge: Personen, Kapazität, Funktionen (Day 1, danach nach TSA-Ende), TSA-Auslaufwarnung */
  warnings: string[]
  /** Keine Auffälligkeit in den drei Bilanzen (`warnings` ist leer) */
  clean: boolean
}

/**
 * Bilaterale Gesamtauswertung für die Bank SE und – sobald sie angelegt ist – die Käufer-Niederlassung: die Personenbilanz
 * (Erhaltungssatz der Köpfe über beide Gesellschaften), die Kapazitätsbilanz und die Funktionsbilanz des TOM der Bank SE
 * (aktives Szenario) sowie der TSA-Lebenszyklus. `input.parameters` gibt die Standard-Laufzeit des TSA des aktiven Szenarios
 * vor. Reine Berechnung ohne Zeitbezug außer den übergebenen Daten; die Texte folgen `locale` (die Beschlussvorlage ruft ohne
 * Sprache auf und erhält Deutsch).
 */
export function calculateBilateralReconciliation(
  input: BilateralInput,
  options: BilateralOptions = {},
  locale: Locale = 'de',
): BilateralReconciliation {
  const defaultMonths = input.parameters?.tsaMonths
  const persons = calculatePersonBalance(input, locale)
  const capacity = calculateCapacityBalance(
    { bank: input.bank.tom, buyer: input.buyer?.tom ?? null, defaultTsaMonths: defaultMonths },
    locale,
  )
  const functions = calculateFunctionBalance(input.bank.tom, locale)
  const tsa = computeTsaOverview(input.bank.tom, {
    defaultMonths,
    ...(options.transferDate === undefined ? {} : { transferDate: options.transferDate }),
    ...(options.today === undefined ? {} : { today: options.today }),
  })
  const expiry = tsaWarning(tsa, locale)
  const warnings = [
    ...persons.warnings,
    ...capacity.warnings,
    ...functions.gaps.map(({ text }) => text),
    ...functions.gapsAfterTsa.map(({ text }) => text),
    ...(expiry === null ? [] : [expiry]),
  ]
  return { persons, capacity, functions, tsa, warnings, clean: warnings.length === 0 }
}
