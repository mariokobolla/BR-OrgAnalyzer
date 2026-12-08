import type { Locale } from '../locale.ts'

/**
 * Wörterbuch-Bereiche (`areas/`): Jeder Bereich liegt in einer Datei mit allen drei Sprachfassungen nebeneinander, damit
 * Übersetzungen beim Lesen und Pflegen zusammenbleiben. Eine Datei exportiert
 *
 * - `de`: das deutsche Wörterbuch des Bereichs (Vorlage für den Typ),
 * - `en` und `fr`: mit `typeof de` annotiert – fehlt ein Schlüssel, scheitert `tsc -b`,
 * - `TEXTS`: die drei Fassungen zum Nachschlagen nach Sprache (für Hilfsfunktionen außerhalb von React),
 * - `exemptions`: Ausnahmen für die Wörterbuch-Tests (siehe `AreaExemptions`).
 *
 * `de.ts`, `en.ts` und `fr.ts` setzen jeden Bereich unter seinem Namen in das Wörterbuch der Oberfläche ein; Komponenten lesen
 * ihn über `useI18n().t.<bereich>`. Bereiche importieren nichts aus `de.ts`, `en.ts`, `fr.ts` oder `messages.ts` (sonst
 * entstünden Importzyklen), höchstens Typen und kleine Konstanten.
 */

/** Ausnahmen, die nur die Wörterbuch-Tests lesen (`src/i18n/i18n.test.ts`); Pfade sind relativ zum Bereich, z. B. `labels.pool`. */
export interface AreaExemptions {
  /**
   * Einträge, deren englischer bzw. französischer Text bewusst genauso lautet wie der deutsche: Eigennamen, Kürzel und
   * Fachbegriffe wie „TOM“ oder „Pool“. Für Funktionen gilt der Text, den der Test mit Platzhaltern erzeugt.
   */
  sameAsGerman: { en: readonly string[]; fr: readonly string[] }
  /** Funktionen, die nicht jede übergebene Angabe nennen müssen, etwa reine Pluralformen („Zeile“ / „Zeilen“) */
  placeholders: readonly string[]
  /**
   * Aufrufe mit Angaben, die keine Zeichenketten oder Zahlen sind (Felder, Listen, Wahrheitswerte): Der Test ruft die
   * Funktion mit `args` auf und erwartet, dass jeder Text aus `placeholders` im Ergebnis steht.
   */
  samples: Readonly<Record<string, { args: readonly unknown[]; placeholders: readonly string[] }>>
}

/** Keine Ausnahmen (Voreinstellung der Bereiche). */
export const NO_EXEMPTIONS: AreaExemptions = { sameAsGerman: { en: [], fr: [] }, placeholders: [], samples: {} }

/** Die drei Fassungen eines Bereichs, indiziert nach Sprache. */
export type AreaTexts<T> = Readonly<Record<Locale, T>>
