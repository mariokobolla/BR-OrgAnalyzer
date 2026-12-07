import type { BrDecision, BrDecisionStatus, DiffFinding, EmployeeNode } from '../types.ts'
import { SECTION_99_REASONS, displayName, isValidIsoDate } from './betrvg.ts'
import { findingPerson } from './findingText.ts'

/**
 * Beschlüsse des Betriebsrats zu den zustimmungspflichtigen Einzelmaßnahmen (§ 99 BetrVG), je Maßnahme unter dem
 * Schlüssel aus `decisionKey`. Eine Maßnahme ohne Eintrag ist offen.
 */
export type DecisionMap = Readonly<Record<string, BrDecision>>

export const NO_DECISIONS: DecisionMap = Object.freeze({})

/** Ein gefasster Beschluss: alle Stände außer „offen“. */
export type DecidedStatus = Exclude<BrDecisionStatus, 'open'>

export const DECISION_STATUSES: readonly BrDecisionStatus[] = ['open', 'approved', 'rejected', 'postponed']

/** Bezeichnung des Stands in der Oberfläche. */
export const DECISION_STATUS_LABELS: Readonly<Record<BrDecisionStatus, string>> = {
  open: 'Offen',
  approved: 'Zugestimmt',
  rejected: 'Verweigert',
  postponed: 'Vertagt / Fristverlängerung',
}

/** Beschlusszeile in der Beschlussvorlage. */
export const DECISION_OUTCOMES: Readonly<Record<DecidedStatus, string>> = {
  approved: 'Zustimmung erteilt',
  rejected: 'Zustimmung verweigert',
  postponed: 'Vertagt (Fristverlängerung bzw. Unterlagen nachgefordert)',
}

/**
 * Schlüssel einer zustimmungspflichtigen Einzelmaßnahme: Art der Maßnahme, Stelle und betroffene Person. Die Person
 * gehört dazu, weil eine Zustimmung für eine bestimmte Person gilt: Wird die Stelle anders besetzt, ist es eine neue
 * Maßnahme ohne Beschluss. Name klein geschrieben, damit Groß- und Kleinschreibung den Beschluss nicht lösen.
 * @param node die Stelle im SOLL
 */
export function decisionKey(finding: DiffFinding, node: EmployeeNode | undefined): string {
  const person = findingPerson(finding) || (node ? displayName(node) : '')
  return `${finding.kind}|${finding.nodeId}|${person.replace(/\s+/g, ' ').trim().toLowerCase()}`
}

/** „3“, „3 und 5“, „1, 3 und 5“ */
export function listNumbers(numbers: readonly number[]): string {
  if (numbers.length <= 1) return numbers.join('')
  return `${numbers.slice(0, -1).join(', ')} und ${numbers[numbers.length - 1]}`
}

/** Gründe nach § 99 Abs. 2 BetrVG: aufsteigend, ohne Doppelte, nur die Nummern 1 bis 6. */
function normalizeReasons(reasonNos: readonly number[] | undefined): number[] {
  const valid = new Set(SECTION_99_REASONS.map((reason) => reason.no))
  return [...new Set(reasonNos ?? [])].filter((no) => valid.has(no)).sort((a, b) => a - b)
}

/** Bereinigt einen gefassten Beschluss (alle Stände außer „offen“), siehe `normalizeDecision`. */
function normalizeDecided(decision: BrDecision & { status: DecidedStatus }): BrDecision {
  const reasonNos = decision.status === 'rejected' ? normalizeReasons(decision.reasonNos) : []
  const extensionUntil =
    decision.status === 'postponed' && decision.extensionUntil && isValidIsoDate(decision.extensionUntil)
      ? decision.extensionUntil
      : undefined
  // Die Anmerkung bleibt, wie eingegeben (auch mit Leerzeichen am Ende, während jemand tippt); Ausgaben kürzen sie.
  const note = decision.note ?? ''
  return {
    status: decision.status,
    ...(reasonNos.length > 0 ? { reasonNos } : {}),
    ...(extensionUntil ? { extensionUntil } : {}),
    ...(note.trim() === '' ? {} : { note }),
  }
}

/**
 * Bereinigt einen Beschluss: Gründe gehören nur zur Verweigerung, das Fristdatum nur zur Vertagung, die Anmerkung zu jedem
 * gefassten Beschluss. „Offen“ ergibt `undefined`, denn eine offene Maßnahme hat keinen Eintrag.
 */
export function normalizeDecision(decision: BrDecision): BrDecision | undefined {
  return decision.status === 'open' ? undefined : normalizeDecided({ ...decision, status: decision.status })
}

function sameDecision(a: BrDecision, b: BrDecision): boolean {
  return (
    a.status === b.status &&
    a.extensionUntil === b.extensionUntil &&
    a.note === b.note &&
    (a.reasonNos ?? []).join(',') === (b.reasonNos ?? []).join(',')
  )
}

/**
 * Setzt oder entfernt (`undefined` bzw. „offen“) den Beschluss einer Maßnahme. Ohne Änderung kommt dieselbe Abbildung
 * zurück, damit der Aufrufer keinen Schritt für „Rückgängig“ anlegt.
 */
export function withDecision(decisions: DecisionMap, key: string, decision: BrDecision | undefined): DecisionMap {
  const next = decision === undefined ? undefined : normalizeDecision(decision)
  const previous = decisions[key]
  if (next === undefined) {
    if (previous === undefined) return decisions
    const { [key]: _removed, ...rest } = decisions
    return rest
  }
  return previous !== undefined && sameDecision(previous, next) ? decisions : { ...decisions, [key]: next }
}

/** Nur Beschlüsse für die gegebenen Maßnahmen; die übrigen gehören zu Fällen, die es im Stand nicht (mehr) gibt. */
export function decisionsFor(decisions: DecisionMap | undefined, keys: Iterable<string>): DecisionMap {
  if (decisions === undefined) return NO_DECISIONS
  const result: Record<string, BrDecision> = {}
  for (const key of keys) {
    const decision = decisions[key]
    if (decision !== undefined) result[key] = decision
  }
  return result
}

/** Ob die Abbildung keinen Beschluss enthält. */
export function hasDecisions(decisions: DecisionMap | undefined): boolean {
  return decisions !== undefined && Object.keys(decisions).length > 0
}

/** Beschluss in der Form, wie Dateien ihn nennen (Rohwerte); `readDecision` prüft und baut daraus den Beschluss. */
export interface RawDecision {
  status: string
  reasons: readonly unknown[]
  extensionUntil: string
  note: string
}

/**
 * Baut aus den Angaben einer Datei einen Beschluss und prüft sie streng: Der Stand muss bekannt sein (`statusOf` ordnet die
 * Schreibweise der Datei zu), Gründe sind ganze Zahlen von 1 bis 6, das Fristdatum JJJJ-MM-TT.
 * @param where Fundstelle für Fehlermeldungen, z. B. „Abschnitt „beschluesse“, Eintrag 2“
 * @throws Error mit deutscher Meldung
 */
export function readDecision(
  raw: RawDecision,
  where: string,
  statusOf: (word: string) => DecidedStatus | undefined,
  statusNames: string,
): BrDecision {
  const status = statusOf(raw.status)
  if (status === undefined) throw new Error(`${where}: „status“ muss ${statusNames} sein.`)
  const valid = new Set(SECTION_99_REASONS.map((reason) => reason.no))
  const reasonNos = raw.reasons.map((reason) => (typeof reason === 'number' ? reason : Number(String(reason).trim())))
  if (reasonNos.some((no) => !Number.isInteger(no) || !valid.has(no))) {
    throw new Error(`${where}: Verweigerungsgründe müssen Nummern von 1 bis ${SECTION_99_REASONS.length} sein.`)
  }
  if (raw.extensionUntil !== '' && !isValidIsoDate(raw.extensionUntil)) {
    throw new Error(`${where}: „frist“ muss ein Datum im Format JJJJ-MM-TT sein.`)
  }
  return normalizeDecided({
    status,
    reasonNos,
    extensionUntil: raw.extensionUntil === '' ? undefined : raw.extensionUntil,
    note: raw.note,
  })
}
