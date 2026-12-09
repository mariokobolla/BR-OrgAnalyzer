import type { Locale } from '../i18n/locale.ts'
import type { BilateralInput, EntityData, MeetingMeta, OrgTree, TomCapability, UnitTags } from '../types.ts'
import { analyzeDiff, isValidIsoDate, isVacant } from './betrvg.ts'
import { createBoard, editTom, editUnitTags, type Board, type BoardExtras } from './board.ts'
import { extractCarveOutState, type CarveOutOptions, type CarveOutSummary } from './carveOut.ts'
import { assembleCockpitData, type CockpitDocumentData, type CockpitRole } from './cockpitDocument.ts'
import type { CsvOptions, PositionTsa, TomCsvOptions } from './csvExport.ts'
import type { DecisionMap } from './decisions.ts'
import {
  buildPostingMonitor,
  buildUpOverview,
  calculateMandateTracker,
  checkEntitlements,
  type BuildUp,
  type EntitlementFinding,
  type MandateTracker,
  type PostingMonitor,
} from './mandate.ts'
import { EMPTY_META, listConsentCases } from './meetingDocument.ts'
import {
  effectiveTags,
  pruneUnitTags,
  seedTomFromPerimeter,
  setUnitTags,
  type UnitTagPatch,
} from './perimeter.ts'
import { calculateBilateralReconciliation, type BilateralReconciliation } from './reconciliation.ts'
import {
  activeScenario,
  compareScenarios,
  scenarioDisplayName,
  scenarioInputs,
  type ScenarioComparison,
} from './scenarios.ts'
import { DEFAULT_TSA_MONTHS, tsaFteOf, tsaMonthsOf } from './tsa.ts'
import { flattenTree } from './tree.ts'
import type { XmlBoardState, XmlEntityState, XmlScope } from './xmlSerialization.ts'

/**
 * Projektebene der Anwendung: Sie hält zwei Boards, die Bank SE (abgebende Gesellschaft, Alt-AG) und – sobald sie aus dem Plan
 * der Bank SE abgeleitet oder aus einer Datei geladen ist – die Käufer-Niederlassung. Diese Datei enthält den reinen Teil davon,
 * damit er sich ohne Oberfläche prüfen lässt: den Zustand je Gesellschaft (Boards, Sitzungsdaten, Stand beim Sichern), die
 * Ableitung der Käufer-Niederlassung, die Datenstände für XML und CSV, die Eingaben und Auswertungen des Restrukturierungs-Cockpits
 * und die Änderungen am Perimeter und am Stichtag, die über die Gesellschaften hinweg an der Bank SE hängen. `App.tsx` ruft sie nur auf.
 */

/** Die beiden Gesellschaften des Projekts. */
export type Entity = 'bank' | 'buyer'

export const ENTITIES: readonly Entity[] = ['bank', 'buyer']

/** Ein Wert je Gesellschaft. */
export type PerEntity<T> = Readonly<Record<Entity, T>>

/** Bezeichnung der Käufer-Niederlassung in den Dateien und im Titel ihrer Sitzungsdaten (die Dateien bleiben deutsch). */
export const BUYER_NAME = 'Käufer-Niederlassung'

/** Ein Board mit seinen Sitzungsdaten. */
export interface EntityBoard {
  board: Board
  meta: MeetingMeta
}

/** Stand einer Gesellschaft beim letzten Sichern; `board` ist `null`, solange es nichts zu sichern gibt. */
export interface SavedEntity {
  board: Board | null
  meta: MeetingMeta
}

export const NO_BOARDS: PerEntity<Board | null> = { bank: null, buyer: null }
export const NO_METAS: PerEntity<MeetingMeta> = { bank: EMPTY_META, buyer: EMPTY_META }
export const NO_SAVED: PerEntity<SavedEntity> = {
  bank: { board: null, meta: EMPTY_META },
  buyer: { board: null, meta: EMPTY_META },
}

// ---------------------------------------------------------------------------------------------------------------------
// Zustand je Gesellschaft

/**
 * Ändert den Wert einer Gesellschaft: `update` ist der neue Wert oder eine Funktion vom bisherigen Wert (wie bei `setState`).
 * Ohne Änderung kommt dasselbe Objekt zurück, damit React nichts neu zeichnet.
 */
export function updateEntity<T>(
  values: PerEntity<T>,
  entity: Entity,
  update: T | ((current: T) => T),
): PerEntity<T> {
  const current = values[entity]
  const next = typeof update === 'function' ? (update as (current: T) => T)(current) : update
  return next === current ? values : { ...values, [entity]: next }
}

/** Die Gesellschaft hat Änderungen, die noch nicht gesichert sind (Board oder Sitzungsdaten sind nicht der gesicherte Stand). */
export function isEntityDirty(
  entity: Entity,
  boards: PerEntity<Board | null>,
  metas: PerEntity<MeetingMeta>,
  saved: PerEntity<SavedEntity>,
): boolean {
  return boards[entity] !== saved[entity].board || metas[entity] !== saved[entity].meta
}

/**
 * Das Projekt hat ungesicherte Änderungen: In einer der beiden Gesellschaften, auch in einer neu angelegten oder geladenen
 * Käufer-Niederlassung. Ohne geöffnete Bank SE gibt es nichts zu sichern.
 */
export function isProjectDirty(
  boards: PerEntity<Board | null>,
  metas: PerEntity<MeetingMeta>,
  saved: PerEntity<SavedEntity>,
): boolean {
  return boards.bank !== null && ENTITIES.some((entity) => isEntityDirty(entity, boards, metas, saved))
}

/** Hält den jetzigen Stand der genannten Gesellschaften als gesichert fest; die übrigen bleiben, wie sie waren. */
export function markSaved(
  saved: PerEntity<SavedEntity>,
  boards: PerEntity<Board | null>,
  metas: PerEntity<MeetingMeta>,
  entities: readonly Entity[],
): PerEntity<SavedEntity> {
  const next = { ...saved }
  for (const entity of entities) next[entity] = { board: boards[entity], meta: metas[entity] }
  return next
}

// ---------------------------------------------------------------------------------------------------------------------
// Datenstände für Dateien und Ableitungen

/** Datenstand einer Gesellschaft in der Form der Dateien und Dialoge; `scope` nur bei einem geöffneten Teilstand. */
export function entityState(board: Board, meta: MeetingMeta, scope?: XmlScope | null): XmlBoardState {
  return {
    meta,
    ist: board.ist,
    soll: board.soll,
    sollPool: board.sollPool,
    tom: board.tom,
    ...(board.decisions ? { decisions: board.decisions } : {}),
    ...(scope ? { scope } : {}),
  }
}

/** Board und Sitzungsdaten zu einem gelesenen Datenstand (die Käufer-Niederlassung einer Datei bzw. eine Käufer-Datei). */
export function entityFromState(
  state: Pick<XmlEntityState, 'meta' | 'ist' | 'soll' | 'sollPool' | 'tom' | 'decisions'>,
): EntityBoard {
  return { board: createBoard(state.ist, state.soll, state.sollPool, state.tom, state.decisions), meta: state.meta }
}

/**
 * Das Board nach einem Datenstand der Bank SE mit den Angaben des Cockpits (Szenarien, Einheiten-Angaben, Ausscheiden); sie
 * stehen nur im Board, wenn die Datei sie enthält (siehe `createBoard`).
 */
export function boardExtrasOf(state: Pick<XmlBoardState, 'scenarios' | 'activeScenarioId' | 'unitTags' | 'departures'>): BoardExtras {
  return {
    scenarios: state.scenarios,
    activeScenarioId: state.activeScenarioId,
    unitTags: state.unitTags,
    departures: state.departures,
  }
}

/**
 * Datenstand für „XML speichern“: das ganze Projekt. Die Bank SE trägt Szenarien, Einheiten-Angaben (ohne die zu Einheiten,
 * die es nicht mehr gibt) und Ausscheiden, die Käufer-Niederlassung steht als eigener Abschnitt; was es nicht gibt, steht nicht
 * in der Datei. `null` ohne geöffnete Bank SE.
 */
export function projectXmlState(
  boards: PerEntity<Board | null>,
  metas: PerEntity<MeetingMeta>,
  scope?: XmlScope | null,
): XmlBoardState | null {
  const { bank, buyer } = boards
  if (bank === null) return null
  const unitTags = pruneUnitTags(bank.unitTags ?? {}, bank.ist)
  return {
    ...entityState(bank, metas.bank, scope),
    ...(Object.keys(unitTags).length > 0 ? { unitTags } : {}),
    ...(bank.scenarios ? { scenarios: bank.scenarios } : {}),
    ...(bank.scenarios && bank.activeScenarioId ? { activeScenarioId: bank.activeScenarioId } : {}),
    ...(bank.departures ? { departures: bank.departures } : {}),
    ...(buyer ? { buyer: { name: BUYER_NAME, ...entityState(buyer, metas.buyer) } } : {}),
  }
}

/**
 * Datenstand für „Käufer-XML exportieren“: die Käufer-Niederlassung als eigene Datei im Format des Übergangs-Exports, die sich
 * als eigenes Projekt öffnen und mit „Käufer-XML laden“ wieder einlesen lässt.
 */
export function buyerXmlState(board: Board, meta: MeetingMeta): XmlBoardState {
  return {
    ...entityState(board, meta),
    scope: { type: 'carveout', occupancyMode: 'vacantWithSuggestion', poolScope: 'transferPool' },
  }
}

/**
 * Sitzungsdaten der Käufer-Niederlassung aus denen der Bank SE: Titel mit dem Zusatz „ – Käufer-Niederlassung“, Fachbereich,
 * Sitzungsdatum und TOP wie dort und – wie beim Übergangs-Export – der Vermerk zum Übergangsmandat (§ 21a BetrVG, mit
 * `transitionMandate: false` nicht). Die Frist nach § 99 Abs. 3 BetrVG gehört zum Verfahren bei der Bank SE, und Stichtag,
 * Wahlvorstand und Verlängerung des Übergangsmandats stehen nur dort (Projektangaben der Bank SE).
 */
export function buyerMeta(bankMeta: MeetingMeta, transitionMandate = true): MeetingMeta {
  return {
    title: `${bankMeta.title.trim() || 'Reorganisation'} – ${BUYER_NAME}`,
    division: bankMeta.division,
    meetingDate: bankMeta.meetingDate,
    agendaItem: bankMeta.agendaItem,
    ...(transitionMandate ? { transitionMandate: true } : {}),
  }
}

/** Die aus dem Plan der Bank SE abgeleitete Käufer-Niederlassung mit den Kennzahlen für die Meldung. */
export interface DerivedBuyer extends EntityBoard {
  /** Hinweise der Ableitung in der Sprache `locale` (z. B. nicht übernommene Personen) */
  notes: string[]
  summary: CarveOutSummary
  counts: {
    positions: number
    /** Stellen ohne Besetzung (bei „vakant mit Besetzungsvorschlag“ alle) */
    vacancies: number
    /** Besetzungsvorschläge nach § 613a BGB */
    proposals: number
    poolPersons: number
    capabilities: number
  }
}

/**
 * Leitet die Käufer-Niederlassung aus dem Datenstand der Bank SE ab (`extractCarveOutState`, siehe carveOut.ts): leeres IST,
 * übergehende Stellen im SOLL, Pool 2 und Ziel-TOM nach `options`. Der Datenstand der Bank SE bleibt unverändert. Wirft einen
 * Error, wenn die übertragenen Stellen widersprüchlich sind.
 */
export function deriveBuyer(bank: XmlBoardState, options: CarveOutOptions, locale: Locale = 'de'): DerivedBuyer {
  const { state, notes, summary } = extractCarveOutState(bank, options, locale)
  const positions = flattenTree(state.soll)
  return {
    board: createBoard(state.ist, state.soll, state.sollPool, state.tom, state.decisions),
    meta: buyerMeta(bank.meta, options.transitionMandate !== false),
    notes,
    summary,
    counts: {
      positions: positions.length,
      vacancies: positions.filter(isVacant).length,
      proposals: positions.reduce((sum, node) => sum + (node.suggestedOccupants?.length ?? 0), 0),
      poolPersons: state.sollPool.length,
      capabilities: state.tom.length,
    },
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Restrukturierungs-Cockpit: Eingabe und Auswertungen (nur bei Bedarf, nicht bei jeder Darstellung)

const entityData = (board: Board): EntityData => ({
  ist: board.ist,
  soll: board.soll,
  sollPool: board.sollPool,
  tom: board.tom,
})

/**
 * Eingabe der bilateralen Auswertung (utils/reconciliation.ts): die Bank SE, die Käufer-Niederlassung (sofern angelegt), das
 * Ausscheiden und die Parameter des aktiven Szenarios der Bank SE. `null` ohne geöffnete Bank SE.
 */
export function bilateralInputOf(boards: PerEntity<Board | null>): BilateralInput | null {
  const { bank, buyer } = boards
  if (bank === null) return null
  const parameters = activeScenario(bank)?.parameters
  return {
    bank: entityData(bank),
    buyer: buyer === null ? null : entityData(buyer),
    ...(bank.departures ? { departures: bank.departures } : {}),
    ...(parameters ? { parameters } : {}),
  }
}

/**
 * Stand der Beschlüsse des Betriebsrats zu den Einzelmaßnahmen nach § 99 BetrVG bei der Käufer-Niederlassung (Ersteingruppierung
 * und Einstellung der Personen, die dort eine Stelle besetzen).
 */
export interface BuyerConsent {
  /** Alle zustimmungspflichtigen Einzelmaßnahmen im Zuständigkeitsbereich des Betriebsrats, wie `listConsentCases` sie liefert */
  cases: number
  /** Fälle ohne Beschluss */
  open: number
  approved: number
  rejected: number
  postponed: number
  /** Besetzungsvorschläge (§ 613a BGB) an Stellen des SOLL, die noch nicht übernommen sind: Erst „Vorschlag übernehmen“ macht daraus einen § 99-Fall */
  proposals: number
}

/** Der Datenstand einer Gesellschaft, soweit die Beschlüsse zu den § 99-Fällen davon abhängen. */
type ConsentSource = Pick<Board, 'ist' | 'soll' | 'sollPool'> & { decisions?: DecisionMap }

/** Ergebnis je Datenstand: Boards sind unveränderlich, ein Wechsel der Sprache oder eine Änderung an der Bank SE rechnet die Fälle nicht neu. */
const consentCache = new WeakMap<ConsentSource, BuyerConsent>()

/**
 * Zählt die § 99-Fälle der Gesellschaft (`analyzeDiff` über ihr IST, SOLL und ihren Pool, dann `listConsentCases` mit ihren
 * Beschlüssen) nach Stand des Beschlusses und die noch nicht übernommenen Besetzungsvorschläge an ihren Stellen. Das Ergebnis
 * gilt für dieses Objekt und ändert sich nur mit einem neuen Datenstand.
 */
export function buyerConsentOf(buyer: ConsentSource): BuyerConsent {
  const cached = consentCache.get(buyer)
  if (cached !== undefined) return cached
  const diff = analyzeDiff(buyer.ist, buyer.soll, buyer.sollPool)
  const cases = listConsentCases(buyer.ist, buyer.soll, diff, buyer.decisions)
  const counts = { open: 0, approved: 0, rejected: 0, postponed: 0 }
  for (const entry of cases) counts[entry.decision?.status ?? 'open'] += 1
  const proposals = flattenTree(buyer.soll).reduce((sum, node) => sum + (node.suggestedOccupants?.length ?? 0), 0)
  const consent: BuyerConsent = { cases: cases.length, ...counts, proposals }
  consentCache.set(buyer, consent)
  return consent
}

/** Auswertungen der Käufer-Niederlassung für das Cockpit: Aufbau Day 1 / Day 100, Ausschreibung (§ 93 BetrVG), Besitzstand und Beschlüsse (§ 99 BetrVG). */
export interface BuyerEvaluation {
  buildUp: BuildUp
  posting: PostingMonitor
  entitlements: readonly EntitlementFinding[]
  consent: BuyerConsent
}

/** Alles, was das Cockpit zeigt; entsteht in einem Durchgang aus den beiden Boards. */
export interface CockpitEvaluation {
  input: BilateralInput
  /** Die drei Bilanzen und der TSA-Lebenszyklus */
  reconciliation: BilateralReconciliation
  /** Fristenwächter des Übergangsmandats; `null` ohne gültigen Stichtag */
  mandate: MandateTracker | null
  /** `null`, solange es die Käufer-Niederlassung nicht gibt */
  buyer: BuyerEvaluation | null
  /** Name des aktiven Szenarios; fehlt, solange es keine Szenarien gibt */
  scenarioName?: string
}

/** Die Angaben der Sitzungsdaten der Bank SE zum Übergangsmandat, die Fristenwächter und TSA-Monatszähler lesen. */
export type MandateFields = Pick<MeetingMeta, 'transferDate' | 'electionCommitteeAppointed' | 'mandateExtended'>

/**
 * Wertet das Projekt für das Cockpit aus: die drei Bilanzen mit dem TSA-Lebenszyklus (Stichtag aus den Sitzungsdaten der Bank
 * SE), den Fristenwächter des Übergangsmandats und – mit Käufer-Niederlassung – Aufbau, Ausschreibung, Besitzstand und die
 * Beschlüsse zu den § 99-Fällen (`buyerConsentOf`). `today` ist das heutige Datum (ISO); die Texte folgen `locale`. Die
 * Berechnung ist aufwendig und gehört nur zum aktiven Reiter. Von den Sitzungsdaten zählen nur die Angaben zum
 * Übergangsmandat (`MandateFields`): Der Aufrufer kann sie getrennt vom Rest halten, damit Eingaben in Titel oder Datum der
 * Sitzung die Auswertung nicht neu anstoßen.
 */
export function evaluateCockpit(
  boards: PerEntity<Board | null>,
  bankMeta: MandateFields,
  today: string,
  locale: Locale = 'de',
): CockpitEvaluation | null {
  const input = bilateralInputOf(boards)
  const { bank, buyer } = boards
  if (input === null || bank === null) return null
  const scenario = activeScenario(bank)
  const reconciliation = calculateBilateralReconciliation(
    input,
    { ...(bankMeta.transferDate ? { transferDate: bankMeta.transferDate } : {}), today },
    locale,
  )
  return {
    input,
    reconciliation,
    mandate: calculateMandateTracker(bankMeta, today, locale),
    buyer:
      buyer === null
        ? null
        : {
            buildUp: buildUpOverview(buyer.soll),
            posting: buildPostingMonitor(buyer.soll),
            entitlements: checkEntitlements(bank.ist, buyer.soll, locale),
            consent: buyerConsentOf(buyer),
          },
    ...(scenario ? { scenarioName: scenarioDisplayName(scenario) } : {}),
  }
}

/**
 * Standard-Laufzeit des TSA in Monaten für Funktionsblöcke ohne eigene Laufzeit: der Parameter des aktiven Szenarios, sonst
 * 36 Monate. Liest nur den Parameter (ohne das TOM des Szenarios anzufassen) und ist deshalb bei jeder Darstellung billig.
 */
export function defaultTsaMonthsOf(board: Pick<Board, 'scenarios' | 'activeScenarioId'>): number {
  const scenario = board.scenarios?.find((candidate) => candidate.id === board.activeScenarioId)
  return scenario?.parameters.tsaMonths ?? DEFAULT_TSA_MONTHS
}

/**
 * Vergleich zweier Szenarien der Bank SE (`compareScenarios`, mit den Köpfen aus deren IST) für Szenario-Leiste und -Vergleich;
 * die Texte folgen `locale`. `null`, wenn eines der beiden Szenarien nicht (mehr) existiert. Das aktive Szenario trägt das TOM
 * des Boards (siehe `scenarioInputs`).
 */
export function compareScenariosOf(
  board: Pick<Board, 'ist' | 'tom' | 'scenarios' | 'activeScenarioId'>,
  aId: string,
  bId: string,
  locale: Locale = 'de',
): ScenarioComparison | null {
  const inputs = scenarioInputs(board)
  const a = inputs.find((input) => input.id === aId)
  const b = inputs.find((input) => input.id === bId)
  return a && b ? compareScenarios(a, b, { ist: board.ist }, locale) : null
}

/**
 * Daten des Abschnitts „Restrukturierungs-Cockpit“ der Beschlussvorlage (`assembleCockpitData`, siehe cockpitDocument.ts) für die
 * Gesellschaft `role`: Beschlussvorlage 1 für die Bank SE, 2 für die Käufer-Niederlassung. Die Datenstände sind in beiden Fällen
 * dieselben (Bank SE als `bank`, Käufer-Niederlassung als `buyer`); Szenarien tragen ihren Urheber. `today` ist das heutige Datum
 * (ISO). `undefined` ohne Bank SE und – für die Rolle `buyer` – ohne Käufer-Niederlassung. Das Dokument ändert sich nicht, solange
 * das Projekt weder TSA, Mindestbedarf, Szenarien, Perimeter noch Stichtag noch eine Käufer-Niederlassung hat.
 */
export function cockpitDocumentData(
  boards: PerEntity<Board | null>,
  bankMeta: MandateFields,
  role: CockpitRole,
  today: string,
): CockpitDocumentData | undefined {
  const input = bilateralInputOf(boards)
  const { bank } = boards
  if (input === null || bank === null || (role === 'buyer' && input.buyer === null)) return undefined
  const authors = new Map((bank.scenarios ?? []).map((scenario) => [scenario.id, scenario.author]))
  return assembleCockpitData({
    role,
    bank: input.bank,
    buyer: input.buyer,
    departures: input.departures,
    parameters: input.parameters,
    scenarios: scenarioInputs(bank).map((scenario) => ({ ...scenario, author: authors.get(scenario.id) })),
    unitTags: bank.unitTags,
    meta: bankMeta,
    today,
  })
}

/** Änderung der Angaben zum Übergangsmandat; ein leerer Wert (`undefined`, leerer Text, `false`) entfernt die Angabe. */
export interface MandatePatch {
  transferDate?: string | undefined
  electionCommitteeAppointed?: boolean | undefined
  mandateExtended?: boolean | undefined
}

/**
 * Wendet die Änderung auf die Sitzungsdaten der Bank SE an: Stichtag (ISO-Datum; ein ungültiger Wert zählt nicht), „Wahlvorstand
 * bestellt“ und „Übergangsmandat verlängert“. Wie beim Kennzeichen „Übergangsmandat“ steht die Angabe nur, wenn sie gesetzt ist.
 * Ohne Änderung kommen dieselben Sitzungsdaten zurück.
 */
export function applyMandatePatch(meta: MeetingMeta, patch: MandatePatch): MeetingMeta {
  const { transferDate, electionCommitteeAppointed, mandateExtended, ...rest } = meta
  let date = transferDate
  let committee = electionCommitteeAppointed
  let extended = mandateExtended
  if ('transferDate' in patch) {
    const value = patch.transferDate
    if (value === undefined || value === '') date = undefined
    else if (isValidIsoDate(value)) date = value
  }
  if ('electionCommitteeAppointed' in patch) committee = patch.electionCommitteeAppointed === true ? true : undefined
  if ('mandateExtended' in patch) extended = patch.mandateExtended === true ? true : undefined
  if (date === transferDate && committee === electionCommitteeAppointed && extended === mandateExtended) return meta
  return {
    ...rest,
    ...(date === undefined ? {} : { transferDate: date }),
    ...(committee === undefined ? {} : { electionCommitteeAppointed: committee }),
    ...(extended === undefined ? {} : { mandateExtended: extended }),
  }
}

/**
 * Setzt Triage und Reifegrad der Einheiten `ids` im Board (ein Schritt für „Rückgängig“). Danach entfallen die Angaben zu
 * Stellen, die keine Einheit des IST sind (siehe `pruneUnitTags`); ohne Änderung bleibt das Board unverändert.
 */
export function tagUnits(board: Board, ids: readonly string[], patch: UnitTagPatch, coalesceKey?: string): Board {
  return editUnitTags(
    board,
    (tags) => {
      const next = setUnitTags(tags, ids, patch)
      return next === tags ? tags : pruneUnitTags(next, board.ist)
    },
    coalesceKey,
  )
}

/** Ergebnis von `seedTomFromTags`: das Board und die Zahl der neu belegten und der nicht übernehmbaren Funktionsblöcke. */
export interface TomSeeding {
  board: Board
  changed: number
  skipped: number
}

/**
 * Belegt das TOM des Boards aus der Triage vor (`seedTomFromPerimeter`, siehe perimeter.ts), ein Schritt für „Rückgängig“.
 * Ändert sich kein Funktionsblock, bleibt das Board unverändert.
 */
export function seedTomFromTags(board: Board): TomSeeding {
  const tags = pruneUnitTags(board.unitTags ?? {}, board.ist)
  const { tom, changedIds, skippedIds } = seedTomFromPerimeter(board.ist, board.tom, tags)
  return {
    board: changedIds.length === 0 ? board : editTom(board, () => tom),
    changed: changedIds.length,
    skipped: skippedIds.length,
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// CSV: Angaben des Cockpits je Stelle

/**
 * TSA je Stelle für die CSV-Datei: jede Quellstelle eines Funktionsblocks mit TSA-Kapazität trägt deren gebundene FTE und die
 * Laufzeit des Blocks (eigene Angabe, sonst `defaultMonths` des Szenarios, sonst 36 Monate). Eine Stelle in mehreren Blöcken
 * trägt die Angabe des ersten.
 */
export function tsaByPosition(
  tom: readonly TomCapability[],
  defaultMonths?: number,
): Map<string, PositionTsa> {
  const result = new Map<string, PositionTsa>()
  for (const capability of tom) {
    const fte = tsaFteOf(capability)
    if (fte <= 0) continue
    const months = tsaMonthsOf(capability, defaultMonths)
    for (const id of capability.sourceNodeIds) if (!result.has(id)) result.set(id, { fte, months })
  }
  return result
}

/**
 * Die Angaben der Einheiten für einen Ausschnitt unter einem Fokus: Die Wurzel des Ausschnitts erhält ihre wirksame Triage und
 * ihren wirksamen Reifegrad auch dann ausdrücklich, wenn sie sie von einer Einheit darüber erbt, die im Ausschnitt fehlt.
 */
function tagsForExcerpt(tags: UnitTags, fullIst: OrgTree, rootId: string): UnitTags {
  const effective = effectiveTags(fullIst, tags).get(rootId)
  if (effective === undefined) return tags
  return {
    ...tags,
    [rootId]: { ...(effective.perimeter === undefined ? {} : { perimeter: effective.perimeter }), stage: effective.stage },
  }
}

/**
 * Angaben des Cockpits für die CSV-Datei „Alle Daten für HR“ (siehe `CsvOptions` in csvExport.ts): Triage und Reifegrad je
 * Einheit und TSA je Stelle. Ohne solche Angaben ist das Ergebnis leer, und die Datei bleibt wie bisher. `focusId` ist die
 * fokussierte Stelle, wenn die Datei nur den Teilbaum enthält.
 */
export function csvCockpitOptions(board: Board, focusId: string | null = null): CsvOptions {
  const tags = board.unitTags ?? {}
  const tsa = tsaByPosition(board.tom, activeScenario(board)?.parameters.tsaMonths)
  const tagged = Object.keys(tags).length > 0
  return {
    ...(tagged ? { unitTags: focusId === null ? tags : tagsForExcerpt(tags, board.ist, focusId) } : {}),
    ...(tsa.size > 0 ? { tsa } : {}),
  }
}

/** Angaben des aktiven Szenarios für die CSV-Datei der TOM-Bilanz (Name und Standard-Laufzeit des TSA); leer ohne Szenarien. */
export function tomCsvOptions(board: Board): TomCsvOptions {
  const scenario = activeScenario(board)
  return scenario
    ? { scenarioName: scenarioDisplayName(scenario), defaultTsaMonths: scenario.parameters.tsaMonths }
    : {}
}
