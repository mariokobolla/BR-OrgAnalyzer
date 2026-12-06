/**
 * Stellenanteil in FTE (Full-Time Equivalent): Die Kapazität einer Stelle beträgt höchstens 1,0 FTE; ohne Angabe gilt
 * 1,0 (Vollzeit). Alle Rechnungen laufen über Hundertstel, damit keine Gleitkomma-Artefakte entstehen
 * (0,1 + 0,2 ergibt hier 0,3 und nicht 0,30000000000000004).
 */

export const FTE_MIN = 0.1
export const FTE_MAX = 1

/** Rundet auf zwei Nachkommastellen. */
export function roundFte(value: number): number {
  return Math.round(value * 100) / 100
}

/** Summe ohne Gleitkomma-Artefakte. */
export function sumFte(values: Iterable<number>): number {
  let hundredths = 0
  for (const value of values) hundredths += Math.round(value * 100)
  return hundredths / 100
}

/** Ein zulässiger Stellenanteil einer Stelle: 0,1 bis 1,0. */
export function isValidFte(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= FTE_MIN - 1e-9 && value <= FTE_MAX + 1e-9
}

/**
 * Gespeicherte Form: nur ein gültiger, von 1,0 abweichender Stellenanteil, auf zwei Nachkommastellen gerundet. Alles
 * andere (Vollzeit, fehlend, ungültig) ergibt `undefined` und gilt als 1,0. So bleiben Datensätze ohne Teilzeitstellen
 * unverändert und mit älteren Ständen vergleichbar.
 */
export function normalizeFte(value: unknown): number | undefined {
  if (!isValidFte(value)) return undefined
  const rounded = roundFte(value)
  return rounded === FTE_MAX ? undefined : rounded
}

/** Stellenanteil einer Stelle bzw. Person; ohne Angabe 1,0. */
export function fteOf(item: { fte?: number }): number {
  return item.fte ?? FTE_MAX
}

/**
 * Liest einen Stellenanteil aus Text: „0,5“, „0.5“ oder „50 %“.
 * @returns `null` ohne Angabe (= Vollzeit), `undefined` bei ungültiger Angabe, auch außerhalb von 0,1 bis 1,0
 */
export function parseFteText(text: string): number | null | undefined {
  const raw = text.trim()
  if (raw === '') return null
  const percent = /^(\d+(?:[.,]\d+)?)\s*%$/.exec(raw)
  const plain = /^\d+(?:[.,]\d+)?$/.test(raw)
  const value = percent ? Number(percent[1].replace(',', '.')) / 100 : plain ? Number(raw.replace(',', '.')) : NaN
  return isValidFte(value) ? roundFte(value) : undefined
}

/** Deutsche Schreibweise mit mindestens einer Nachkommastelle: 6 → „6,0“, 0.5 → „0,5“, 2.25 → „2,25“. */
export function formatFte(value: number): string {
  const text = roundFte(value).toFixed(2)
  return (text.endsWith('0') ? text.slice(0, -1) : text).replace('.', ',')
}

/** Arbeitszeitanteil als Prozent: 0.6 → „60 %“, 0.25 → „25 %“. */
export function formatPercent(value: number): string {
  return `${Math.round(value * 100)} %`
}

/** Einheit, in der ein Anteil im Dialog eingegeben wird: Prozent (10–100) oder FTE (0,1–1,0). */
export type ShareUnit = 'percent' | 'fte'

/**
 * Liest einen Anteil in der gewählten Einheit: „60“ oder „60 %“ in Prozent, „0,6“ in FTE. `undefined`, wenn die Angabe
 * leer, keine Zahl oder außerhalb von 0,1 bis 1,0 FTE (10 bis 100 %) ist.
 */
export function parseShareInput(text: string, unit: ShareUnit): number | undefined {
  const raw = text.trim().replace(/\s*%$/, '')
  if (!/^\d+(?:[.,]\d+)?$/.test(raw)) return undefined
  const number = Number(raw.replace(',', '.'))
  const value = unit === 'percent' ? number / 100 : number
  return isValidFte(value) ? roundFte(value) : undefined
}

/** Anteil als Eingabetext in der gewählten Einheit: 0.6 → „60“ (Prozent) bzw. „0.6“ (FTE). */
export function formatShareInput(fte: number, unit: ShareUnit): string {
  return unit === 'percent' ? String(Math.round(fte * 100)) : String(roundFte(fte))
}
