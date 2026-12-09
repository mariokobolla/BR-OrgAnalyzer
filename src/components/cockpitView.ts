import { useState } from 'react'
import type { Messages } from '../i18n/messages.ts'
import type { Departure, DepartureReason, MeetingMeta } from '../types.ts'
import type { MandateTracker, MandateUrgency, PostingCase } from '../utils/mandate.ts'
import type { PersonDisposition, PersonLink } from '../utils/personBalance.ts'
import type { TsaOverview } from '../utils/tsa.ts'

/**
 * Gemeinsame Typen und reine Darstellungshilfen des Restrukturierungs-Cockpits (RestructuringCockpit und seine Bausteine):
 * Farben, Filter und Suche der Zuordnungsmatrix, Anteile für Balken und die Begrenzung langer Listen. Hier steht keine
 * Fachlogik: Alle Zahlen und Texte der Bilanzen kommen fertig aus utils/ (reconciliation, personBalance, tsa, mandate).
 */

/** Gesellschaft, deren Datenstand die Anwendung gerade bearbeitet. */
export type CockpitEntity = 'bank' | 'buyer'

/** Angaben der Sitzungsdaten der Bank SE, die der Fristenwächter liest (dieselben wie `calculateMandateTracker`). */
export type MandateMeta = Pick<MeetingMeta, 'transferDate' | 'electionCommitteeAppointed' | 'mandateExtended'>

/** Änderung dieser Angaben; `transferDate: undefined` löscht den Stichtag. */
export type MandateMetaPatch = Partial<MandateMeta>

/** Filter der Zuordnungsmatrix: alle Köpfe oder ein Zustand. */
export type MatrixFilter = PersonDisposition | 'all'

/** Platzhalter für eine fehlende Angabe in Tabellen. */
export const NONE = '–'

// ---------------------------------------------------------------------------------------------------------------------
// Farben

/** Aussage einer Kennzeichnung; die Farbe allein trägt sie nie (Text und Symbol kommen hinzu). */
export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral'

export const TONE_CLASSES: Readonly<Record<Tone, string>> = {
  ok: 'bg-emerald-50 text-emerald-900 ring-emerald-300',
  warn: 'bg-amber-100 text-amber-950 ring-amber-500',
  bad: 'bg-red-100 text-red-950 ring-red-500',
  info: 'bg-blue-50 text-blue-900 ring-blue-300',
  neutral: 'bg-slate-50 text-slate-700 ring-slate-300',
}

/** Ampel des Fristenwächters: Grün, Gelb, Rot; nach Ablauf der Frist ebenfalls Rot. */
export const URGENCY_TONE: Readonly<Record<MandateUrgency, Tone>> = {
  green: 'ok',
  yellow: 'warn',
  red: 'bad',
  expired: 'bad',
}

/** Farben je Zustand eines Kopfes: Kennzeichnung (`badge`) und Balken (`bar`). Die Fehlerzustände sind kräftig rot. */
export const DISPOSITION_STYLES: Readonly<Record<PersonDisposition, { badge: string; bar: string }>> = {
  retained: { badge: 'bg-emerald-50 text-emerald-900 ring-emerald-300', bar: 'bg-emerald-500' },
  transferred: { badge: 'bg-indigo-50 text-indigo-900 ring-indigo-300', bar: 'bg-indigo-500' },
  pool1: { badge: 'bg-amber-100 text-amber-950 ring-amber-500', bar: 'bg-amber-500' },
  pool2: { badge: 'bg-sky-50 text-sky-900 ring-sky-300', bar: 'bg-sky-500' },
  departed: { badge: 'bg-slate-100 text-slate-800 ring-slate-300', bar: 'bg-slate-400' },
  conflict: { badge: 'bg-red-600 text-white ring-red-800', bar: 'bg-red-600' },
  lost: { badge: 'bg-red-600 text-white ring-red-800', bar: 'bg-red-900' },
}

/** Anteil von `value` an `total` in Prozent für die Breite eines Balkens (0 bis 100, auf zwei Stellen gerundet). */
export function sharePercent(value: number, total: number): number {
  if (!(total > 0) || !(value > 0)) return 0
  return Math.round(Math.min(100, (value / total) * 100) * 100) / 100
}

// ---------------------------------------------------------------------------------------------------------------------
// Fristenwächter

/** Kurzfassung der Lage des Übergangsmandats für Chips; die Texte der Sprache setzt die Komponente ein. */
export type MandateCompact =
  | { kind: 'running'; days: number }
  | { kind: 'endsToday' }
  | { kind: 'expired' }
  | { kind: 'notStarted'; days: number }

export function mandateCompact(tracker: MandateTracker): MandateCompact {
  // Vor dem Stichtag: Stichtag − heute = (Fristende − heute) − (Fristende − Stichtag).
  if (tracker.notStarted) return { kind: 'notStarted', days: tracker.daysLeft - tracker.totalDays }
  if (tracker.daysLeft > 0) return { kind: 'running', days: tracker.daysLeft }
  return tracker.daysLeft === 0 ? { kind: 'endsToday' } : { kind: 'expired' }
}

/** Kurzfassung des Fristenwächters in der Sprache der Oberfläche für Chips, z. B. „§ 21a BetrVG: noch 142 Tage“. */
export function mandateChipText(tracker: MandateTracker, texts: Messages['cockpit']['mandate']['compact']): string {
  const compact = mandateCompact(tracker)
  const status =
    compact.kind === 'running'
      ? texts.running(compact.days)
      : compact.kind === 'notStarted'
        ? texts.notStarted(compact.days)
        : compact.kind === 'endsToday'
          ? texts.endsToday
          : texts.expired
  return texts.chip(status)
}

// ---------------------------------------------------------------------------------------------------------------------
// TSA

/** Anteil der Phase 1 an der Breite des Phasenbalkens; der Rest gehört zur offenen Phase 2. */
export const TSA_PHASE1_SHARE = 75

/**
 * Lage der Marke „heute“ im Phasenbalken in Prozent der Gesamtbreite: in Phase 1 nach dem laufenden Monat, nach dem Ende
 * des TSA in der Mitte der Phase 2; `null` ohne laufenden Monat (kein Stichtag oder Stichtag noch nicht erreicht).
 */
export function tsaMarkerPercent(overview: Pick<TsaOverview, 'currentMonth' | 'maxMonths' | 'status'>): number | null {
  if (overview.currentMonth === undefined || overview.maxMonths <= 0) return null
  if (overview.status === 'ended') return TSA_PHASE1_SHARE + (100 - TSA_PHASE1_SHARE) / 2
  return Math.round(Math.min(1, overview.currentMonth / overview.maxMonths) * TSA_PHASE1_SHARE * 100) / 100
}

// ---------------------------------------------------------------------------------------------------------------------
// Zuordnungsmatrix und Ausscheiden

const haystacks = new WeakMap<PersonLink, string>()

/** Durchsuchbarer Text einer Zeile: Person, Personalnummer, Stellen und Abteilung in Kleinschreibung. */
function haystackOf(link: PersonLink): string {
  let text = haystacks.get(link)
  if (text === undefined) {
    text = [
      link.name,
      link.personnelNumber,
      link.istNodeId,
      link.istTitle,
      link.istDepartment,
      link.bankNodeId,
      link.buyerNodeId,
      link.suggestedBuyerNodeId,
    ]
      .filter((part): part is string => part !== undefined && part !== '')
      .join(' ')
      .toLocaleLowerCase()
    haystacks.set(link, text)
  }
  return text
}

/** Die Suche trifft, wenn jedes durch Leerzeichen getrennte Wort irgendwo in der Zeile steht (Groß-/Kleinschreibung egal). */
export function linkMatches(link: PersonLink, query: string): boolean {
  const words = query.toLocaleLowerCase().split(/\s+/).filter((word) => word !== '')
  if (words.length === 0) return true
  const haystack = haystackOf(link)
  return words.every((word) => haystack.includes(word))
}

/** Die Zeilen des Zustands (`all` = alle), die zur Suche passen; die Reihenfolge bleibt die des Organigramms. */
export function filterLinks(links: readonly PersonLink[], filter: MatrixFilter, query: string): PersonLink[] {
  const searching = query.trim() !== ''
  return links.filter((link) => (filter === 'all' || link.disposition === filter) && (!searching || linkMatches(link, query)))
}

/**
 * Der Eintrag für „Ausscheiden erfassen“ zu einem Kopf der Zuordnungsmatrix. Ein Kopf ohne Namen (die Matrix zeigt dann die
 * Personalnummer) wird ohne Namen erfasst; die Zuordnung zum IST läuft dann über die Personalnummer.
 */
export function departureFromLink(link: PersonLink, reason: DepartureReason, note = ''): Departure {
  const nameless = link.personnelNumber !== undefined && link.name === link.personnelNumber
  const text = note.trim()
  return {
    oldNodeId: link.istNodeId,
    name: nameless ? '' : link.name,
    ...(link.personnelNumber === undefined ? {} : { personnelNumber: link.personnelNumber }),
    fte: link.fte,
    reason,
    ...(text === '' ? {} : { note: text }),
  }
}

/** Köpfe, die sich als ausscheidend erfassen lassen. */
export interface DepartureCandidates {
  /** Die ersten `limit` Treffer */
  items: PersonLink[]
  /** Alle Treffer */
  total: number
  /** Ohne Suchbegriff: die Köpfe ohne Zuordnung (verloren) als Vorschlag */
  suggestions: boolean
}

/**
 * Kandidaten für „Ausscheiden erfassen“: Bei einer Suche alle noch nicht ausgeschiedenen Köpfe, die passen; ohne Suchbegriff
 * die Köpfe ohne Zuordnung, denn für sie fehlt der Zustand (Pool oder Ausscheiden).
 */
export function departureCandidates(links: readonly PersonLink[], query: string, limit: number): DepartureCandidates {
  const suggestions = query.trim() === ''
  const matching = links.filter((link) =>
    suggestions ? link.disposition === 'lost' : link.disposition !== 'departed' && linkMatches(link, query),
  )
  return { items: matching.slice(0, limit), total: matching.length, suggestions }
}

// ---------------------------------------------------------------------------------------------------------------------
// Ausschreibung

/** Pflichtfälle vor den durch Besetzungsvorschläge gedeckten Stellen; innerhalb der Gruppe bleibt die Reihenfolge. */
export function postingOrder(cases: readonly PostingCase[]): PostingCase[] {
  return [...cases.filter((entry) => !entry.covered), ...cases.filter((entry) => entry.covered)]
}

// ---------------------------------------------------------------------------------------------------------------------
// Lange Listen

export interface ShowMore {
  /** So viele Zeilen werden dargestellt (höchstens `total`) */
  limit: number
  more: () => void
  all: () => void
}

/**
 * Begrenzt eine lange Liste: Anfangs `step` Zeilen, „Weitere anzeigen“ erhöht um `step`, „Alle anzeigen“ hebt die Grenze auf.
 * Ändert sich `resetKey` (Filter, Suche), beginnt die Liste wieder bei `step`, damit ein Filterwechsel nicht tausende Zeilen
 * weiter zeichnet.
 */
export function useShowMore(total: number, step: number, resetKey: string): ShowMore {
  const [state, setState] = useState({ key: resetKey, limit: step })
  const requested = state.key === resetKey ? state.limit : step
  return {
    limit: Math.min(requested, total),
    more: () => setState({ key: resetKey, limit: requested + step }),
    all: () => setState({ key: resetKey, limit: Number.MAX_SAFE_INTEGER }),
  }
}
