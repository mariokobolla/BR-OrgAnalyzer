import type { TomCapability } from '../types.ts'
import { demandOf, tsaFteOf } from './tsa.ts'

/**
 * Die optionalen TSA-Angaben eines Funktionsblocks (`tsaFte`, `tsaDurationMonths`, `operationalDemandFte`) in den
 * Austauschformaten (XML, Markdown, CSV): Sie stehen nur in der Datei, wenn sie erfasst sind, und werden nur gelesen, wenn sie
 * gültig sind. Beides legt diese Datei einheitlich fest.
 */

/**
 * Obergrenze für die Laufzeit des TSA in Monaten beim Speichern und Lesen der Dateien: eine Plausibilitätsgrenze, damit sich
 * mit Datumsangaben rechnen lässt. Sie ist großzügiger als die Eingabegrenze `MAX_TSA_INPUT_MONTHS` (tsa.ts): Eine Datei soll
 * nichts ablehnen, was sich mit dem Programm erfassen lässt.
 */
export const MAX_FILE_TSA_MONTHS = 1200

/** Eigene Laufzeit des TSA eines Funktionsblocks: ganze Monate von 1 bis zur Obergrenze; andere Angaben gelten als nicht gesetzt. */
export function ownTsaMonths(capability: Pick<TomCapability, 'tsaDurationMonths'>): number | undefined {
  const months = capability.tsaDurationMonths
  return typeof months === 'number' && Number.isInteger(months) && months >= 1 && months <= MAX_FILE_TSA_MONTHS ? months : undefined
}

/** Der Funktionsblock trägt eine dieser Angaben: TSA-FTE (über 0), eine eigene Laufzeit oder einen erfassten Mindestbedarf (auch 0). */
export function usesTsaFields(capability: TomCapability): boolean {
  return tsaFteOf(capability) > 0 || ownTsaMonths(capability) !== undefined || demandOf(capability) !== undefined
}
