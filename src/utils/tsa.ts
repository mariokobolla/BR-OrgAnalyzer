import type { TomCapability } from '../types.ts'
import { TEXTS } from '../i18n/areas/balanceText.ts'
import { formatFteFor } from '../i18n/format.ts'
import type { Locale } from '../i18n/locale.ts'
import { roundFte, sumFte } from './fte.ts'

/**
 * TSA (Transitional Service Agreement, Übergangsdienstleistungsvertrag): Nach dem Betriebsübergang erbringt die Bank SE
 * für die Käufer-Niederlassung befristet Services (IT, Backoffice …). Die dafür gebundene Kapazität steht je
 * Funktionsblock in `TomCapability.tsaFte`, die Laufzeit in `tsaDurationMonths`.
 *
 * Diese Datei enthält die gemeinsamen Zugriffe auf die optionalen Felder, damit alle Bausteine dieselben Vorgaben
 * verwenden: Ohne Angabe gelten 0 FTE bzw. die Laufzeit des Szenarios, sonst 36 Monate. Dazu kommt der Lebenszyklus des TSA
 * (`computeTsaOverview`): Zähler ab dem Stichtag, Phasen, Verlauf der gebundenen Kapazität und die Auslaufwarnung.
 *
 * Die Datei kennt weder das TOM (utils/tom.ts) noch das Organigramm; sie liest nur die Felder der Funktionsblöcke.
 */

/** Standard-Laufzeit des TSA in Monaten. */
export const DEFAULT_TSA_MONTHS = 36

/** Längste Laufzeit in Monaten, die `updateCapability` (utils/tom.ts) als Angabe eines Funktionsblocks speichert: zehn Jahre. */
export const MAX_TSA_INPUT_MONTHS = 120

/** Für das TSA gebundene Kapazität eines Funktionsblocks in FTE (ohne Angabe 0). */
export function tsaFteOf(capability: Pick<TomCapability, 'tsaFte'>): number {
  const value = capability.tsaFte
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? roundFte(value) : 0
}

/**
 * Laufzeit des TSA eines Funktionsblocks in Monaten: die eigene Angabe, sonst `fallbackMonths` (Laufzeit des Szenarios),
 * sonst 36. Eine ungültige Angabe (kein ganzer Monat ab 1) gilt als fehlend.
 */
export function tsaMonthsOf(
  capability: Pick<TomCapability, 'tsaDurationMonths'>,
  fallbackMonths: number = DEFAULT_TSA_MONTHS,
): number {
  const own = capability.tsaDurationMonths
  if (typeof own === 'number' && Number.isInteger(own) && own >= 1) return own
  return Number.isInteger(fallbackMonths) && fallbackMonths >= 1 ? fallbackMonths : DEFAULT_TSA_MONTHS
}

/** Mindest-Kapazitätsbedarf der Funktion in FTE; `undefined`, solange er nicht erfasst ist (0 ist eine gültige Erfassung). */
export function demandOf(capability: Pick<TomCapability, 'operationalDemandFte'>): number | undefined {
  const value = capability.operationalDemandFte
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? roundFte(value) : undefined
}

// ---------------------------------------------------------------------------------------------------------------------
// Lebenszyklus

/** Ein Funktionsblock mit TSA-Kapazität. */
export interface TsaRow {
  id: string
  name: string
  department: string
  /** Für das TSA gebundene Kapazität in FTE */
  fte: number
  /** Laufzeit in Monaten ab dem Stichtag (eigene Angabe, sonst Standard des Szenarios) */
  months: number
  /** FTE × Monate: Kennzahl für den Umfang des TSA (Kostenindikator) */
  fteMonths: number
  /** Erster Monat, in dem die Kapazität frei ist (Laufzeit + 1) */
  freeFromMonth: number
}

/** Verlauf der gebundenen Kapazität: Stand ab dem genannten Monat bis zum nächsten Punkt. */
export interface TsaTimelinePoint {
  month: number
  /** In diesem Monat noch für das TSA gebundene FTE */
  boundFte: number
  /** Vor diesem Monat bereits frei gewordene FTE (ohne Folgegeschäft) */
  strandedFte: number
}

/**
 * Stand des TSA zum Stichtag: `unscheduled` = kein (gültiger) Stichtag oder gar kein TSA, `planned` = der Stichtag liegt noch
 * in der Zukunft (oder es ist kein heutiges Datum bekannt), `active` = der laufende Monat liegt innerhalb der längsten Laufzeit,
 * `ended` = die längste Laufzeit ist abgelaufen.
 */
export type TsaStatus = 'unscheduled' | 'planned' | 'active' | 'ended'

export interface TsaOverview {
  /** Nur Funktionsblöcke mit TSA-Kapazität, in der Reihenfolge des TOM */
  rows: TsaRow[]
  /** Summe der gebundenen Kapazität in FTE */
  totalFte: number
  /** Summe aus FTE × Monaten: Kostenindikator des TSA */
  fteMonths: number
  /** Längste Laufzeit in Monaten; 0 ohne TSA */
  maxMonths: number
  /**
   * Monat 1 und der Monat nach jedem Ende einer Laufzeit (aufsteigend, je Ende einmal): `boundFte` ist die in diesem Monat
   * noch gebundene, `strandedFte` die davor frei gewordene Kapazität. Leer ohne TSA.
   */
  timeline: TsaTimelinePoint[]
  /** Kapazität ohne Folgegeschäft, sobald das TSA ausgelaufen ist: alle gebundenen FTE */
  strandedFte: number
  /** Laufender Monat seit dem Stichtag (1 = erster Monat); nur bei gültigem Stichtag und heutigem Datum ab dem Stichtag */
  currentMonth?: number
  status: TsaStatus
  /** Phase 1 = Day 1 bis zum Ende der längsten Laufzeit (TSA läuft), Phase 2 = danach; `null` ohne TSA */
  phase: 1 | 2 | null
  /** Heute noch gebundene FTE: alle vor dem Stichtag bzw. ohne Stichtag, danach der noch laufende Teil, nach dem Ende 0 */
  boundNowFte: number
}

interface CalendarDate {
  year: number
  month: number
  day: number
}

/** Ein echtes Kalenderdatum im Format JJJJ-MM-TT; `undefined` bei fehlender oder ungültiger Angabe (z. B. 2027-02-30). */
function parseIsoDate(value: string | undefined): CalendarDate | undefined {
  const match = value === undefined ? null : /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return undefined
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  const valid = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  return valid ? { year, month, day } : undefined
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/**
 * Volle Kalendermonate von `start` bis `end` (`end` nicht vor `start`): Der Monat endet an dem Tag, der durch seine Zahl dem
 * Starttag entspricht; fehlt dieser Tag, gilt der letzte Tag des Monats (31.01. → 28.02.).
 */
function elapsedMonths(start: CalendarDate, end: CalendarDate): number {
  const months = (end.year - start.year) * 12 + (end.month - start.month)
  return end.day < Math.min(start.day, daysInMonth(end.year, end.month)) ? months - 1 : months
}

function isBefore(a: CalendarDate, b: CalendarDate): boolean {
  return a.year !== b.year ? a.year < b.year : a.month !== b.month ? a.month < b.month : a.day < b.day
}

/** Verlauf der gebundenen Kapazität, siehe `TsaTimelinePoint`. */
function timelineOf(rows: readonly TsaRow[], totalFte: number): TsaTimelinePoint[] {
  if (rows.length === 0) return []
  const points: TsaTimelinePoint[] = [{ month: 1, boundFte: totalFte, strandedFte: 0 }]
  for (const end of [...new Set(rows.map((row) => row.months))].sort((a, b) => a - b)) {
    const freed = sumFte(rows.filter((row) => row.months <= end).map((row) => row.fte))
    points.push({ month: end + 1, boundFte: sumFte([totalFte, -freed]), strandedFte: freed })
  }
  return points
}

/**
 * Lebenszyklus des TSA aus den Funktionsblöcken (nur solche mit `tsaFte` > 0). Die Laufzeit eines Blocks ist seine eigene
 * Angabe, sonst `options.defaultMonths` (Parameter des Szenarios), sonst 36 Monate.
 *
 * Der Zähler beginnt am Stichtag `transferDate` (Day 1, ISO-Datum): Monat 1 ist der erste Kalendermonat danach, am Tag der
 * Wiederkehr des Stichtags beginnt der nächste (Stichtag 01.01.2027: Monat 1 bis zum 31.01., Monat 2 ab dem 01.02.). Eine Kapazität
 * mit der Laufzeit n ist bis zum Ende von Monat n gebunden und ab Monat n + 1 frei. `today` ist das heutige Datum (ISO-Datum);
 * ohne gültigen Stichtag oder heutiges Datum gibt es keinen laufenden Monat, und alle Kapazität gilt als gebunden.
 */
export function computeTsaOverview(
  capabilities: readonly TomCapability[],
  options: { defaultMonths?: number; transferDate?: string; today?: string } = {},
): TsaOverview {
  const rows: TsaRow[] = []
  for (const capability of capabilities) {
    const fte = tsaFteOf(capability)
    if (fte === 0) continue
    const months = tsaMonthsOf(capability, options.defaultMonths)
    rows.push({
      id: capability.id,
      name: capability.name,
      department: capability.department,
      fte,
      months,
      fteMonths: roundFte(fte * months),
      freeFromMonth: months + 1,
    })
  }
  const totalFte = sumFte(rows.map((row) => row.fte))
  const maxMonths = rows.reduce((max, row) => Math.max(max, row.months), 0)

  const start = parseIsoDate(options.transferDate)
  const today = parseIsoDate(options.today)
  const currentMonth = start !== undefined && today !== undefined && !isBefore(today, start) ? elapsedMonths(start, today) + 1 : undefined
  const status: TsaStatus =
    rows.length === 0 || start === undefined
      ? 'unscheduled'
      : currentMonth === undefined
        ? 'planned'
        : currentMonth <= maxMonths
          ? 'active'
          : 'ended'

  return {
    rows,
    totalFte,
    fteMonths: sumFte(rows.map((row) => row.fteMonths)),
    maxMonths,
    timeline: timelineOf(rows, totalFte),
    strandedFte: totalFte,
    ...(currentMonth === undefined ? {} : { currentMonth }),
    status,
    phase: rows.length === 0 ? null : status === 'ended' ? 2 : 1,
    boundNowFte:
      currentMonth === undefined ? totalFte : sumFte(rows.filter((row) => row.months >= currentMonth).map((row) => row.fte)),
  }
}

/** Die TSA-Kapazität, die nach demselben Monat endet. */
export interface TsaEndGroup {
  /** Letzter Monat der Laufzeit; ab dem Folgemonat ist die Kapazität frei */
  month: number
  fte: number
  rows: TsaRow[]
}

/** Gruppiert die Zeilen nach dem Ende ihrer Laufzeit, aufsteigend nach dem Monat. */
export function tsaEndGroups(rows: readonly TsaRow[]): TsaEndGroup[] {
  const groups = new Map<number, TsaRow[]>()
  for (const row of rows) {
    const members = groups.get(row.months)
    if (members) members.push(row)
    else groups.set(row.months, [row])
  }
  return [...groups]
    .sort(([a], [b]) => a - b)
    .map(([month, members]) => ({ month, fte: sumFte(members.map((row) => row.fte)), rows: members }))
}

/** Bereiche der Funktionsblöcke: die Abteilung, sonst der Name des Blocks; jeder Eintrag einmal, „A, B und C“. */
function areasOf(rows: readonly TsaRow[], and: string): string {
  const areas = [...new Set(rows.map((row) => row.department.trim() || row.name.trim() || row.id))]
  return areas.length < 2 ? (areas[0] ?? '') : `${areas.slice(0, -1).join(', ')}${and}${areas[areas.length - 1]}`
}

/**
 * Die TSA-Auslaufwarnung: Nach dem Ende der Laufzeit entfällt der TSA-Bedarf, und der Sozialplan (§ 112 BetrVG) sollte
 * rechtzeitig Qualifizierung und Re-Allokation regeln. Enden Laufzeiten in verschiedenen Monaten, steht je Ende eine Aussage.
 * `null` ohne TSA. Beschlussvorlagen rufen sie ohne Sprache auf und erhalten stets Deutsch.
 */
export function tsaWarning(overview: TsaOverview, locale: Locale = 'de'): string | null {
  const groups = tsaEndGroups(overview.rows)
  if (groups.length === 0) return null
  const texts = TEXTS[locale].tsa
  const clauses = groups.map((group, index) =>
    (index === 0 ? texts.clauseFirst : texts.clauseNext)(
      texts.afterMonths(group.month),
      formatFteFor(group.fte, locale),
      areasOf(group.rows, texts.listAnd),
    ),
  )
  return texts.warning(clauses.join(''))
}
