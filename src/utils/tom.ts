import type { EmployeeNode, OrgTree, PoolPerson, PositionOccupant, StructureRole, TomCapability, TomSummary } from '../types.ts'
import { TEXTS } from '../i18n/areas/tomText.ts'
import { formatFteFor } from '../i18n/format.ts'
import type { Locale } from '../i18n/locale.ts'
import { isVacant } from './betrvg.ts'
import { formatFte, normalizeFte, roundFte, sumFte } from './fte.ts'
import { getNodeOccupants, positionCapacityOf } from './occupancy.ts'
import { structureRoleOf } from './structureRole.ts'
import { MAX_TSA_INPUT_MONTHS, tsaFteOf, tsaMonthsOf } from './tsa.ts'
import { effectiveDepartments, flattenTree, indexTree } from './tree.ts'
import { buildTree, nextNodeId, toRecords, type NodeRecord } from './treeEdit.ts'

/**
 * Target Operating Model (TOM): Das Organigramm wird zu Funktionsblöcken (Capabilities) mit ihrem Stellenvolumen in FTE
 * verdichtet. Daran plant man den SOLL-Zustand auf der Makro-Ebene: Wie viele FTE bleiben in der Bank SE, gehen im
 * Betriebsübergang (§ 613a BGB) über oder fallen weg? Daraus lässt sich die SOLL-Organisation samt Mitarbeiter-Pool
 * ableiten (`applyTomToSoll`). Alle Summen laufen über Hundertstel (siehe fte.ts), damit keine Gleitkomma-Artefakte
 * entstehen.
 *
 * Das Stellenvolumen einer Stelle ist ihre Kapazität (höchstens 1,0 FTE, siehe occupancy.ts), nicht die Belegung: Eine
 * Stelle mit einer 60-%-Kraft und 40 % Teilvakanz zählt 1,0. Geplant wird in FTE, das Arbeitsrecht zählt aber Köpfe
 * (§ 111 BetrVG, § 17 KSchG): Auf 2,0 FTE können vier Teilzeitkräfte sitzen. `capabilityHeads` rechnet die Köpfe aus
 * dem IST-Organigramm nach.
 *
 * Externe Stellen zählen nicht zum TOM: Sie stehen in keinem Arbeitsverhältnis zum Arbeitgeber (wie bei den
 * Verbleibsanfragen).
 *
 * TSA (Übergangsdienstleistungsvertrag, siehe tsa.ts): Kapazität, die die Bank SE für die Käufer-Niederlassung befristet
 * bindet (`tsaFte`), bleibt im SOLL wie der Verbleib auf ihren Stellen und zählt am Tag 1 zum Stellenvolumen der Bank SE.
 * Die Bilanz je Funktionsblock lautet daher IST = Verbleib + TSA + Übergang + Abbau; ein Aufbau kommt hinzu. Ohne TSA
 * rechnet alles wie zuvor.
 */

// ---------------------------------------------------------------------------------------------------------------------
// Funktionsblöcke aus dem Organigramm

const SENIORITY_WORDS: ReadonlySet<string> = new Set(['senior', 'junior', 'lead', 'principal', 'associate'])

/** Funktionsbezeichnungen ohne Fachbezug; sie unterscheiden die Funktionsblöcke nicht („Sachbearbeiterin Kredit“). */
const ROLE_WORDS: ReadonlySet<string> = new Set([
  'sachbearbeiter',
  'spezialist',
  'specialist',
  'referent',
  'mitarbeiter',
  'experte',
  'expert',
  'fachexperte',
  'berater',
  'consultant',
  'analyst',
  'assistent',
  'officer',
  'clerk',
])

/** Rollen mit Leitungsfunktion: Sie bilden je Abteilung den Funktionsblock „Steuerung & Führung“. */
const LEAD_ROLES: ReadonlySet<StructureRole> = new Set([
  'vorstand',
  'bereichsleitung',
  'abteilungsleitung',
  'gruppenleitung',
  'teamleitung',
])

/** Führungsstelle: Die Strukturrolle entscheidet (siehe structureRoleOf), ohne erkannte Rolle gilt, wer Unterstellte hat. */
export function isLeadPosition(node: EmployeeNode): boolean {
  const role = structureRoleOf(node)
  return role === undefined ? node.children.length > 0 : LEAD_ROLES.has(role)
}

/** Entfernt Geschlechtskennzeichen: „(m/w/d)“, „/in“, „*in“, „:in“, „(in)“ am Wortende („SEPA/Inland“ bleibt). */
function stripGenderMarks(title: string): string {
  return title
    .replace(/\s*\((?:[mwdfx*:/]|\s)+\)/gi, '')
    .replace(/(\p{L})(?:\/-?in|\*in|:in|_in|\(in\))(?!\p{L})/giu, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Die Funktionsbezeichnung ohne Geschlechtsendung („Sachbearbeiterin“ → „sachbearbeiter“); `null`, wenn es keine ist. */
function roleBase(token: string): string | null {
  const word = token.toLowerCase()
  if (ROLE_WORDS.has(word)) return word
  return word.endsWith('in') && ROLE_WORDS.has(word.slice(0, -2)) ? word.slice(0, -2) : null
}

/** Gruppierungsschlüssel der Stellen ohne verwertbare Bezeichnung: fest, damit die Gruppierung nicht von der Sprache abhängt. */
const UNTITLED_KEY = 'ohne bezeichnung'

/**
 * Funktionskern einer Stellenbezeichnung: ohne Geschlechtskennzeichen, führende Stufenwörter („Senior“) und die
 * Funktionsbezeichnung („Sachbearbeiterin SEPA / Inland“ → „SEPA / Inland“). Stellen mit gleichem Kern gehören in
 * denselben Funktionsblock. `key` vergleicht ohne Groß-/Kleinschreibung und Satzzeichen; `name` ist die Schreibweise der
 * ersten Stelle. Bleibt nichts übrig („Sachbearbeiter“), gilt die Funktionsbezeichnung selbst, ohne jede Bezeichnung der
 * vorgeschlagene Name „Ohne Bezeichnung“ in der Sprache `locale`. Der Schlüssel hängt nie von der Sprache ab.
 */
export function functionCore(title: string, locale: Locale = 'de'): { key: string; name: string } {
  const tokens = stripGenderMarks(title).split(' ').filter(Boolean)
  while (tokens.length > 1 && SENIORITY_WORDS.has(tokens[0].toLowerCase())) tokens.shift()
  const role = tokens.length > 0 ? roleBase(tokens[0]) : null
  const core = (role === null ? tokens : tokens.slice(1)).join(' ')
  const name = core !== '' ? core : role !== null ? role.charAt(0).toUpperCase() + role.slice(1) : null
  if (name === null) return { key: UNTITLED_KEY, name: TEXTS[locale].defaults.untitledBlock }
  return { key: name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), name }
}

/** Häufigster Grade der Stellen; bei Gleichstand der höhere; `null`, wenn keine Stelle einen Grade hat. */
function representativeGrade(nodes: readonly EmployeeNode[]): number | null {
  const counts = new Map<number, number>()
  for (const node of nodes) if (node.grade !== null) counts.set(node.grade, (counts.get(node.grade) ?? 0) + 1)
  let best: number | null = null
  let bestCount = 0
  for (const [grade, count] of counts) {
    if (count > bestCount || (count === bestCount && best !== null && grade > best)) {
      best = grade
      bestCount = count
    }
  }
  return best
}

export function capabilityId(number: number): string {
  return `CAP${String(number).padStart(2, '0')}`
}

/** Nächste freie Kennung im Schema CAP01, CAP02 … */
export function nextCapabilityId(capabilities: readonly TomCapability[]): string {
  const taken = new Set(capabilities.map((capability) => capability.id))
  let number = capabilities.reduce((max, { id }) => Math.max(max, Number(/^CAP(\d+)$/.exec(id)?.[1] ?? 0)), 0)
  let id: string
  do id = capabilityId(++number)
  while (taken.has(id))
  return id
}

/**
 * Ein von Hand angelegter Funktionsblock ohne IST-Stellen; Abteilung und Standort wie der letzte Block, sonst Frankfurt.
 * Die vorgeschlagene Bezeichnung („Neuer Funktionsblock“) steht in der Sprache `locale` der Oberfläche beim Anlegen und
 * ist danach ein Datum des Nutzers; die Kennung hängt nicht von der Sprache ab.
 */
export function newCapability(capabilities: readonly TomCapability[], locale: Locale = 'de'): TomCapability {
  const last = capabilities[capabilities.length - 1]
  return {
    id: nextCapabilityId(capabilities),
    name: TEXTS[locale].defaults.newBlock,
    department: last?.department ?? '',
    location: last?.location ?? 'FRA',
    targetGrade: null,
    istFte: 0,
    sollKeepFte: 0,
    sollTransferFte: 0,
    sollCutFte: 0,
    sollNewFte: 0,
    sourceNodeIds: [],
    rationale: '',
  }
}

/** Angaben eines Funktionsblocks, die im SOLL-TOM von Hand geändert werden; Kennung, IST-FTE und Quellstellen nicht. */
export type TomCapabilityEdit = Partial<
  Pick<
    TomCapability,
    | 'name'
    | 'department'
    | 'location'
    | 'targetGrade'
    | 'sollKeepFte'
    | 'sollTransferFte'
    | 'sollCutFte'
    | 'sollNewFte'
    | 'tsaFte'
    | 'tsaDurationMonths'
    | 'operationalDemandFte'
    | 'rationale'
  >
>

/** Die optionalen Angaben zu TSA und Mindestbedarf: Sie fehlen im Funktionsblock, solange sie nicht erfasst sind. */
type OptionalKey = 'tsaFte' | 'tsaDurationMonths' | 'operationalDemandFte'
const OPTIONAL_KEYS: readonly OptionalKey[] = ['tsaFte', 'tsaDurationMonths', 'operationalDemandFte']

/**
 * Gespeicherte Form einer optionalen Angabe; `undefined` heißt: Die Angabe entfällt und der Schlüssel wird entfernt. TSA-FTE
 * über 0 (auf Hundertstel gerundet), Laufzeit in ganzen Monaten von 1 bis `MAX_TSA_INPUT_MONTHS`, Mindestbedarf ab 0 (0 ist eine
 * gültige Erfassung).
 */
function storedOptional(key: OptionalKey, value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  switch (key) {
    case 'tsaFte':
      return roundFte(value) > 0 ? roundFte(value) : undefined
    case 'tsaDurationMonths':
      return Number.isInteger(value) && value >= 1 && value <= MAX_TSA_INPUT_MONTHS ? value : undefined
    case 'operationalDemandFte':
      return value >= 0 ? Math.abs(roundFte(value)) : undefined
  }
}

/**
 * Ändert die Angaben eines Funktionsblocks. Ändert sich nichts (unbekannte Kennung oder gleiche Werte), bleibt die Liste
 * dieselbe, sodass keine leere Änderung in der Rückgängig-Liste landet. TSA-FTE, TSA-Laufzeit und Mindestbedarf werden
 * normalisiert gespeichert (siehe `storedOptional`); eine ungültige oder geleerte Angabe entfernt den Schlüssel, und „fehlt“ und
 * „geleert“ gelten als gleich.
 */
export function updateCapability(
  capabilities: readonly TomCapability[],
  id: string,
  edit: TomCapabilityEdit,
): readonly TomCapability[] {
  const index = capabilities.findIndex((capability) => capability.id === id)
  if (index < 0) return capabilities
  const current = capabilities[index]
  const stored: TomCapabilityEdit = { ...edit }
  for (const key of OPTIONAL_KEYS) if (key in stored) stored[key] = storedOptional(key, stored[key])
  if (!(Object.keys(stored) as (keyof TomCapabilityEdit)[]).some((key) => stored[key] !== current[key])) return capabilities
  const changed: TomCapability = { ...current, ...stored }
  for (const key of OPTIONAL_KEYS) if (changed[key] === undefined) delete changed[key]
  return capabilities.map((capability, position) => (position === index ? changed : capability))
}

/**
 * Reverse Engineering: verdichtet das Organigramm (IST) zu Funktionsblöcken. Alle internen Stellen, besetzte wie
 * vakante, werden nach wirksamer Abteilung, Standort und Funktion gruppiert: Führungsstellen einer Abteilung bilden den
 * Block „Steuerung & Führung“, die übrigen Stellen mit gleichem Funktionskern je einen Block (siehe `functionCore`). Das
 * Stellenvolumen ist die Summe der FTE (ohne Angabe 1,0). Als SOLL-Planung gilt zunächst „alles bleibt“.
 *
 * `locale` ist die Sprache der Oberfläche beim Ableiten: Nur die vorgeschlagenen Bezeichnungen („Steuerung & Führung …“,
 * „Ohne Bezeichnung“) folgen ihr und sind danach Daten des Nutzers. Blöcke, Kennungen, Stellen und FTE sind in jeder Sprache
 * dieselben; die Bezeichnungen nach Stellentiteln bleiben, wie sie in den Daten stehen.
 */
export function reverseEngineerTom(ist: OrgTree, locale: Locale = 'de'): TomCapability[] {
  const departments = effectiveDepartments(ist)
  const groups = new Map<string, { name: string; department: string; location: string; nodes: EmployeeNode[] }>()
  for (const node of flattenTree(ist)) {
    if (!node.isInternal) continue
    const department = departments.get(node.id) ?? ''
    const lead = isLeadPosition(node)
    const core = lead ? null : functionCore(node.title, locale)
    const key = [department, node.location, core === null ? '\u0001Führung' : core.key].join('\u0000')
    let group = groups.get(key)
    if (!group) {
      const name = core === null ? TEXTS[locale].defaults.leadBlock(department) : core.name
      group = { name, department, location: node.location, nodes: [] }
      groups.set(key, group)
    }
    group.nodes.push(node)
  }

  return [...groups.values()].map((group, index) => {
    const istFte = sumFte(group.nodes.map(positionCapacityOf))
    return {
      id: capabilityId(index + 1),
      name: group.name,
      department: group.department,
      location: group.location,
      targetGrade: representativeGrade(group.nodes),
      istFte,
      sollKeepFte: istFte,
      sollTransferFte: 0,
      sollCutFte: 0,
      sollNewFte: 0,
      sourceNodeIds: group.nodes.map((node) => node.id),
      rationale: '',
    }
  })
}

/**
 * Funktionsblöcke, deren Stellen im IST nicht mehr zum gespeicherten IST-Volumen passen (Stelle entfallen oder anderer
 * Stellenanteil): Das IST wurde nach dem Ableiten verändert, das TOM sollte neu abgeleitet werden. Von Hand angelegte
 * Blöcke ohne IST-Stellen sind nie veraltet.
 */
export function staleCapabilityIds(ist: OrgTree, capabilities: readonly TomCapability[]): string[] {
  const nodes = indexTree(ist)
  return capabilities
    .filter((capability) => {
      if (capability.sourceNodeIds.length === 0) return false
      const found = capability.sourceNodeIds
        .map((id) => nodes.get(id))
        .filter((node): node is EmployeeNode => node !== undefined)
      return found.length < capability.sourceNodeIds.length || sumFte(found.map(positionCapacityOf)) !== capability.istFte
    })
    .map((capability) => capability.id)
}

/** Interne Personen auf einer Stelle (Köpfe): Eigenpersonal, jede Teilzeitkraft voll. */
function internalOccupants(node: EmployeeNode): PositionOccupant[] {
  return getNodeOccupants(node).filter((occupant) => occupant.isInternal)
}

/** Köpfe eines Funktionsblocks, siehe `capabilityHeads`. */
export interface CapabilityHeads {
  /** Interne Personen auf den Stellen des Blocks im IST */
  istHeads: number
  /** Davon Personen auf Stellen, die bei „Bestand vorläufig fortschreiben“ (Listenreihenfolge) auf Abbau fallen */
  cutHeads: number
  /** Davon Personen auf Stellen, die bei „Bestand vorläufig fortschreiben“ auf Übergang (§ 613a BGB) fallen */
  transferHeads: number
  /** Auf den Stellen von Abbau oder Übergang sitzen mehr Köpfe, als ihr Arbeitszeitanteil in FTE ergibt (Teilzeit) */
  headsExceedFte: boolean
}

/**
 * Interne Stellen des Funktionsblocks im IST, die noch keinem früheren Block zugeordnet sind. Sie werden dabei
 * beansprucht, damit eine Stelle nur in einem Block zählt.
 */
function positionsOf(
  capability: TomCapability,
  nodes: ReadonlyMap<string, EmployeeNode>,
  claimed: Set<string>,
): EmployeeNode[] {
  const positions = capability.sourceNodeIds
    .map((id) => nodes.get(id))
    .filter((node): node is EmployeeNode => node !== undefined && node.isInternal && !claimed.has(node.id))
  for (const node of positions) claimed.add(node.id)
  return positions
}

/**
 * Stellenvolumen, das ein Funktionsblock in der Bank SE auf den bestehenden Stellen behält: der dauerhafte Verbleib und die
 * für das TSA gebundene Kapazität (beide bleiben im SOLL auf ihren Stellen). Ohne TSA ist es der Verbleib selbst.
 */
function keepAndTsaFte(capability: TomCapability): number {
  const tsaFte = tsaFteOf(capability)
  return tsaFte > 0 ? sumFte([capability.sollKeepFte, tsaFte]) : capability.sollKeepFte
}

/**
 * IST-Köpfe je Funktionsblock sowie die Köpfe, die bei der Ableitung „Bestand vorläufig fortschreiben“ (`preserve`) von
 * Abbau und Übergang betroffen wären (dieselbe Zuordnung der Stellen nach der Listenreihenfolge wie in `applyTomToSoll`).
 * Das ist ein rechnerischer Anhaltswert, keine Auswahl von Personen. Schlüssel ist die Kennung des Funktionsblocks.
 */
export function capabilityHeads(ist: OrgTree, capabilities: readonly TomCapability[]): Map<string, CapabilityHeads> {
  const nodes = indexTree(ist)
  const claimed = new Set<string>()
  const result = new Map<string, CapabilityHeads>()
  const heads = (list: readonly EmployeeNode[]) => list.reduce((sum, node) => sum + internalOccupants(node).length, 0)
  const fte = (list: readonly EmployeeNode[]) =>
    sumFte(list.flatMap((node) => internalOccupants(node).map((occupant) => occupant.fte)))
  for (const capability of capabilities) {
    const positions = positionsOf(capability, nodes, claimed)
    const { transfer, cut } = allocate(positions, keepAndTsaFte(capability), capability.sollTransferFte)
    result.set(capability.id, {
      istHeads: heads(positions),
      cutHeads: heads(cut),
      transferHeads: heads(transfer),
      headsExceedFte: heads(cut) > fte(cut) || heads(transfer) > fte(transfer),
    })
  }
  return result
}

/**
 * Stellen des IST, die laut SOLL-TOM im Betriebsübergang (§ 613a BGB) übergehen bzw. netto wegfallen: dieselbe Zuordnung
 * der Stellen nach den Mengen Verbleib (einschließlich der TSA-Kapazität), Übergang und Abbau wie bei der Ableitung des SOLL
 * (`applyTomToSoll`: besetzte vor vakanten, dann die Reihenfolge im Organigramm). Das betrifft Stellen, nicht Personen.
 * Schlüssel sind die Stellen-IDs.
 */
export function capabilityPositionSets(
  ist: OrgTree,
  capabilities: readonly TomCapability[],
): { transfer: Set<string>; cut: Set<string> } {
  const nodes = indexTree(ist)
  const claimed = new Set<string>()
  const transferIds = new Set<string>()
  const cutIds = new Set<string>()
  for (const capability of capabilities) {
    const positions = positionsOf(capability, nodes, claimed)
    const { transfer, cut } = allocate(positions, keepAndTsaFte(capability), capability.sollTransferFte)
    for (const node of transfer) transferIds.add(node.id)
    for (const node of cut) cutIds.add(node.id)
  }
  return { transfer: transferIds, cut: cutIds }
}

// ---------------------------------------------------------------------------------------------------------------------
// FTE-Bilanz

/**
 * IST-FTE abzüglich Verbleib, TSA, Übergang und Abbau: 0 = vollständig zugeordnet, > 0 offen, < 0 mehr als vorhanden. Ein
 * Aufbau (`sollNewFte`) ist neue Kapazität und gehört nicht zur Bilanz des IST.
 */
export function capabilityDifference(capability: TomCapability): number {
  return sumFte([
    capability.istFte,
    -capability.sollKeepFte,
    -tsaFteOf(capability),
    -capability.sollTransferFte,
    -capability.sollCutFte,
  ])
}

export type CapabilityStatus = 'balanced' | 'transfer' | 'cut' | 'mismatch'

/**
 * Stand der Planung eines Funktionsblocks für die Anzeige: unstimmige Summe, Abbau, Übergang oder ausgeglichen; die für das
 * TSA gebundene Kapazität und ein geplanter Aufbau stehen dahinter. Der Text steht in der Sprache `locale` der Oberfläche.
 */
export function capabilityBalance(
  capability: TomCapability,
  locale: Locale = 'de',
): { status: CapabilityStatus; label: string } {
  const texts = TEXTS[locale].balance
  const fteText = (value: number) => formatFteFor(value, locale)
  const difference = capabilityDifference(capability)
  const tsaFte = tsaFteOf(capability)
  const withExtras = (label: string) => {
    const withTsa = tsaFte > 0 ? `${label} ${texts.tsa(fteText(tsaFte))}` : label
    return capability.sollNewFte > 0 ? `${withTsa} ${texts.growth(fteText(capability.sollNewFte))}` : withTsa
  }
  if (difference !== 0) {
    const amount = fteText(Math.abs(difference))
    const label = difference > 0 ? texts.mismatchOpen(amount) : texts.mismatchExcess(amount)
    return { status: 'mismatch', label: withExtras(label) }
  }
  if (capability.sollCutFte > 0) {
    return { status: 'cut', label: withExtras(texts.cut(fteText(capability.sollCutFte))) }
  }
  if (capability.sollTransferFte > 0) {
    return { status: 'transfer', label: withExtras(texts.transfer(fteText(capability.sollTransferFte))) }
  }
  return { status: 'balanced', label: withExtras(texts.balanced) }
}

/**
 * FTE-Bilanz über alle Funktionsblöcke, einschließlich des Alarms zu Betriebsänderung und Sozialplan. Mit `heads` (siehe
 * `capabilityHeads`) enthält sie auch die Köpfe, die das Arbeitsrecht zählt. Das Stellenvolumen der Bank SE im SOLL
 * (`sollFte`) umfasst Verbleib, die für das TSA gebundene Kapazität (`tsaFte`, nur gesetzt, wenn es TSA gibt) und den Aufbau.
 */
export function summarizeTom(
  capabilities: readonly TomCapability[],
  heads?: ReadonlyMap<string, CapabilityHeads>,
): TomSummary {
  const total = (pick: (capability: TomCapability) => number) => sumFte(capabilities.map(pick))
  const istFte = total((capability) => capability.istFte)
  const keepFte = total((capability) => capability.sollKeepFte)
  const tsaFte = total(tsaFteOf)
  const transferFte = total((capability) => capability.sollTransferFte)
  const cutFte = total((capability) => capability.sollCutFte)
  const newFte = total((capability) => capability.sollNewFte)
  const sollFte = sumFte([keepFte, tsaFte, newFte])
  const headsOf = (pick: (heads: CapabilityHeads) => number) =>
    capabilities.reduce((sum, capability) => sum + (heads?.get(capability.id) ? pick(heads.get(capability.id)!) : 0), 0)
  return {
    istFte,
    keepFte,
    ...(tsaFte > 0 ? { tsaFte } : {}),
    transferFte,
    cutFte,
    newFte,
    sollFte,
    differenceFte: total(capabilityDifference),
    unbalancedIds: capabilities.filter((capability) => capabilityDifference(capability) !== 0).map(({ id }) => id),
    socialPlanAlert: cutFte > 0 || transferFte > 0 || sollFte < istFte,
    ...(heads
      ? {
          istHeads: headsOf((entry) => entry.istHeads),
          cutHeads: headsOf((entry) => entry.cutHeads),
          transferHeads: headsOf((entry) => entry.transferHeads),
          headsExceedFte: capabilities.some((capability) => heads.get(capability.id)?.headsExceedFte === true),
        }
      : {}),
  }
}

/** Überschrift des Hinweises zu Betriebsänderung und Sozialplan im TOM (Oberfläche und Beschlussvorlage), deutsch. */
export const TOM_ALERT_TITLE = TEXTS.de.alert.title

/**
 * Köpfe statt FTE: Sind von Abbau oder Übergang mehr Köpfe als FTE betroffen (Teilzeit), nennt der Hinweis beides.
 * Leer, solange die Köpfe der FTE entsprechen oder nicht berechnet wurden.
 */
function headsNote(summary: TomSummary, locale: Locale): string {
  const { cutHeads = 0, transferHeads = 0 } = summary
  if (summary.headsExceedFte !== true) return ''
  const texts = TEXTS[locale]
  const parts = [
    cutHeads > 0 ? texts.alert.headsCut(texts.persons(cutHeads), formatFteFor(summary.cutFte, locale)) : '',
    transferHeads > 0
      ? texts.alert.headsTransfer(texts.persons(transferHeads), formatFteFor(summary.transferFte, locale))
      : '',
  ].filter(Boolean)
  return texts.alert.heads(parts.length === 2 ? texts.alert.and(parts[0], parts[1]) : (parts[0] ?? ''))
}

/**
 * Hinweis zu Betriebsänderung und Sozialplan, wenn das TOM Abbau, Übergang oder weniger Stellenvolumen in der Bank SE
 * vorsieht (§§ 111, 112 BetrVG); `null` ohne Anlass. Ein Bewerbungsverfahren ersetzt keine Sozialauswahl. `locale` ist
 * die Sprache der Oberfläche; die Beschlussvorlage ruft den Hinweis ohne Angabe auf und erhält stets Deutsch.
 */
export function tomAlert(
  summary: TomSummary,
  locale: Locale = 'de',
): { title: string; detail: string; text: string } | null {
  if (!summary.socialPlanAlert) return null
  const texts = TEXTS[locale].alert
  const fteText = (value: number) => formatFteFor(value, locale)
  const tsaFte = summary.tsaFte ?? 0
  const open =
    summary.differenceFte === 0
      ? ''
      : summary.differenceFte > 0
        ? texts.unassigned(fteText(summary.differenceFte))
        : texts.overAssigned(fteText(-summary.differenceFte))
  // Der Verbleib in der Bank SE umfasst auch die für das TSA gebundene Kapazität; der Zusatz nennt ihren befristeten Anteil.
  const detail = [
    texts.detail(
      fteText(summary.istFte),
      fteText(sumFte([summary.keepFte, tsaFte])),
      fteText(summary.cutFte),
      fteText(summary.transferFte),
    ),
    tsaFte > 0 ? texts.tsa(fteText(tsaFte)) : '',
    open,
    headsNote(summary, locale),
  ]
    .filter(Boolean)
    .join(' ')
  return { title: texts.title, detail, text: texts.text(texts.title, detail) }
}

/** Der vollständige Hinweis (Überschrift und Aussage); `null` ohne Anlass. */
export function tomAlertText(summary: TomSummary, locale: Locale = 'de'): string | null {
  return tomAlert(summary, locale)?.text ?? null
}

// ---------------------------------------------------------------------------------------------------------------------
// Ableitung: SOLL-TOM → SOLL-Organisation und Mitarbeiter-Pool

/**
 * - `affectedToPool` (Standard): Die Software wählt niemanden aus. Funktionsblöcke ohne Veränderung (und mit reinem
 *   Aufbau) behalten alle Personen auf ihren Stellen. Ein verkleinerter, geteilter oder übergehender Block (siehe
 *   `isCapabilityChanged`) wird geleert: Alle seine Personen kommen neutral in den Pool, ohne Kennzeichen „Übergang“,
 *   und im SOLL entstehen so viele Vakanzen (§ 93 BetrVG), wie das TOM an Verbleib und Aufbau vorsieht. Wer bleibt und
 *   wer geht, ist danach in einer fairen Auswahl zu entscheiden.
 * - `preserve`: Der Bestand wird vorläufig fortgeschrieben. Je Funktionsblock bleiben Personen bis zum Verbleib-Volumen
 *   in der Listenreihenfolge auf ihren Stellen; wessen Stelle auf Übergang oder Abbau fällt oder überzählig ist, kommt
 *   in den Pool. Das ist ein technischer Vorschlag, keine Auswahlentscheidung (siehe `TOM_PRESERVE_WARNING`).
 * - `tabulaRasa`: Simulation „Neubewerbung“ im ganzen Haus. Statt der Personen entstehen so viele Vakanzen (§ 93
 *   BetrVG), wie das TOM Verbleib und Aufbau vorsieht, und alle Personen kommen in den Pool, auch aus unveränderten
 *   Blöcken; Führungsstellen bleiben auf Wunsch direkt besetzt.
 */
export type TomApplyMode = 'affectedToPool' | 'preserve' | 'tabulaRasa'

/** Voreinstellung bei „In SOLL-Organisation & Pool überführen“: Es wird niemand nach der Listenreihenfolge ausgewählt. */
export const DEFAULT_TOM_APPLY_MODE: TomApplyMode = 'affectedToPool'

/** Bezeichnungen der Modi in der Oberfläche (deutsch), in der Reihenfolge der Auswahl; siehe `tomApplyModeLabel`. */
export const TOM_APPLY_MODE_LABELS: Readonly<Record<TomApplyMode, string>> = TEXTS.de.modes

/** Bezeichnung eines Modus in der Sprache der Oberfläche. */
export function tomApplyModeLabel(mode: TomApplyMode, locale: Locale = 'de'): string {
  return TEXTS[locale].modes[mode]
}

/** Warnhinweis zu `preserve`: Die Zuordnung der Personen folgt nur der Reihenfolge im Organigramm (deutsch). */
export const TOM_PRESERVE_WARNING = TEXTS.de.preserveWarning

/** Der Warnhinweis `TOM_PRESERVE_WARNING` in der Sprache der Oberfläche. */
export function tomPreserveWarning(locale: Locale = 'de'): string {
  return TEXTS[locale].preserveWarning
}

/**
 * Verändert die Planung den Funktionsblock? Ja, sobald Abbau oder Übergang vorgesehen sind oder weniger Volumen in der
 * Bank SE verbleibt, als im IST vorhanden ist: Der Block wird verkleinert, geteilt oder geht über. Voller Verbleib lässt
 * die Personen des Blocks unberührt, auch bei zusätzlichem Aufbau (neue Stellen). Die für das TSA gebundene Kapazität zählt
 * zum Verbleib: Ihre Personen bleiben auf ihren Stellen, ein Block aus Verbleib und TSA ohne Übergang und Abbau ist unverändert.
 */
export function isCapabilityChanged(capability: TomCapability): boolean {
  return (
    capability.sollCutFte > 0 ||
    capability.sollTransferFte > 0 ||
    roundFte(keepAndTsaFte(capability)) < roundFte(capability.istFte)
  )
}

export interface TomApplyOptions {
  mode: TomApplyMode
  /** Nur bei `tabulaRasa`: Führungsstellen bleiben besetzt (Standard) statt ebenfalls zur Vakanz zu werden */
  keepLeaders?: boolean
  /**
   * Sprache der Hinweise in `TomApplyResult.notes` (Meldungen der Oberfläche), Standard Deutsch. Texte, die in den Daten
   * gespeichert werden (die Hinweise der Personen im Pool), bleiben in jeder Sprache deutsch.
   */
  locale?: Locale
  /** Standard-Laufzeit des TSA in Monaten für Funktionsblöcke ohne eigene Laufzeit (Parameter des Szenarios); Standard 36. Sie steht nur im Hinweis zum TSA. */
  tsaMonths?: number
}

export interface TomApplyResult {
  soll: OrgTree
  sollPool: PoolPerson[]
  /** Neu angelegte vakante Stellen (§ 93 BetrVG) */
  newVacancyIds: string[]
  /** Bestehende Stellen, die bei `affectedToPool` und `tabulaRasa` zur Vakanz werden; ihre Person liegt im Pool */
  vacatedIds: string[]
  /** Hinweise zur Umsetzung in der Sprache von `TomApplyOptions.locale`, z. B. betroffene Funktionsblöcke, gerundete Stellenzahl oder nicht zugeordnete FTE */
  notes: string[]
}

/** Teilt die Stellen eines Funktionsblocks nach den Mengen Verbleib, Übergang und Rest (Abbau). */
function allocate(
  positions: readonly EmployeeNode[],
  keepFte: number,
  transferFte: number,
): { keep: EmployeeNode[]; transfer: EmployeeNode[]; cut: EmployeeNode[] } {
  // Besetzte Stellen vor vakanten: Beim Abbau entfallen zuerst Vakanzen, bevor eine Person betroffen ist.
  const ordered = [...positions.filter((node) => !isVacant(node)), ...positions.filter((node) => isVacant(node))]
  const keepEnd = Math.round(keepFte * 100)
  const transferEnd = keepEnd + Math.round(transferFte * 100)
  const result = { keep: [] as EmployeeNode[], transfer: [] as EmployeeNode[], cut: [] as EmployeeNode[] }
  let consumed = 0
  for (const node of ordered) {
    const share = Math.round(positionCapacityOf(node) * 100)
    // Eine Stelle zählt ganz oder gar nicht: Sie gehört zu der Menge, in der ihre Mitte liegt; bei genau halber Stelle
    // zur früheren. So wird bei Bruchteilen auf ganze Stellen gerundet statt eine Person zu teilen.
    const middle = consumed + share / 2
    consumed += share
    if (middle <= keepEnd) result.keep.push(node)
    else if (middle <= transferEnd) result.transfer.push(node)
    else result.cut.push(node)
  }
  return result
}

/** Eine Person der Stelle als Person im Pool; ihr Stellenanteil ist ihr Arbeitszeitanteil (nur, wenn er von 1,0 abweicht). */
function poolPerson(
  node: EmployeeNode,
  occupant: PositionOccupant,
  departments: ReadonlyMap<string, string>,
  note: string,
  transfer: boolean,
): PoolPerson {
  return {
    oldNodeId: node.id,
    name: occupant.name.trim(),
    ...(occupant.personnelNumber ? { personnelNumber: occupant.personnelNumber } : {}),
    oldTitle: node.title,
    oldGrade: node.grade,
    oldLocation: node.location,
    oldDepartment: departments.get(node.id) ?? '',
    isInternal: occupant.isInternal,
    ...(occupant.fte !== 1 ? { fte: occupant.fte } : {}),
    note,
    ...(transfer ? { transfer: true } : {}),
  }
}

/** Vergibt fortlaufende Kennungen im Schema der Stellen des IST. */
function idGenerator(ist: OrgTree): () => string {
  const taken = new Set(flattenTree(ist).map((node) => node.id))
  const match = /^(\D*)(\d+)$/.exec(nextNodeId(ist))
  const prefix = match?.[1] ?? 'P'
  const width = match?.[2].length ?? 3
  let number = Number(match?.[2] ?? 1)
  return () => {
    let id: string
    do id = prefix + String(number++).padStart(width, '0')
    while (taken.has(id))
    taken.add(id)
    return id
  }
}

/** Planänderung eines Funktionsblocks in Worten, z. B. „Verbleib 3,0 von 4,0 FTE, Abbau 1,0 FTE“; ein TSA nur, wenn es eins gibt. */
function describePlan(capability: TomCapability): string {
  const tsaFte = tsaFteOf(capability)
  return [
    `Verbleib ${formatFte(capability.sollKeepFte)} von ${formatFte(capability.istFte)} FTE`,
    tsaFte > 0 ? `TSA ${formatFte(tsaFte)} FTE` : '',
    capability.sollTransferFte > 0 ? `Übergang § 613a ${formatFte(capability.sollTransferFte)} FTE` : '',
    capability.sollCutFte > 0 ? `Abbau ${formatFte(capability.sollCutFte)} FTE` : '',
  ]
    .filter(Boolean)
    .join(', ')
}

/**
 * Leitet aus dem SOLL-TOM die SOLL-Organisation und den Mitarbeiter-Pool ab (siehe `TomApplyMode`). Ausgangspunkt ist
 * das IST; Stellen, die zu keinem Funktionsblock gehören (auch externe), bleiben unverändert.
 *
 * Im Standardmodus `affectedToPool` bleiben die Personen unveränderter Funktionsblöcke auf ihren Stellen. In einem
 * veränderten Block (siehe `isCapabilityChanged`) wird niemand ausgewählt: Alle seine Personen kommen neutral in den Pool,
 * und so viele Stellen des Blocks, wie das TOM an Verbleib vorsieht, bleiben als Vakanz stehen. Welche Stellen das sind,
 * richtet sich nur nach der Reihenfolge im Organigramm (besetzte vor vakanten); das betrifft Stellen, nicht Personen.
 *
 * Bei `preserve` und `tabulaRasa` werden die Stellen eines Blocks nach den Mengen Verbleib, Übergang und Abbau
 * zugeordnet: die besetzten zuerst, jeweils in der Reihenfolge des Organigramms. Das ist eine rechnerische Zuordnung und
 * keine Sozialauswahl (§ 1 Abs. 3 KSchG). Eine Stelle zählt ganz: Bei Bruchteilen wird auf ganze Stellen gerundet (bei
 * genau halber Stelle zugunsten des Verbleibs). Fehlt Stellenvolumen für Verbleib und Aufbau, entstehen neue Vakanzen
 * (§ 93 BetrVG) unter der Führungskraft der Stellen des Blocks, sonst unter der obersten Stelle der Abteilung.
 *
 * Personen, deren Stelle entfällt, kommen mit einem Hinweis in den Pool. Nur bei `preserve` ist, wer im
 * Betriebsübergang übergeht, als Übergang gekennzeichnet und zählt nicht als Verbleibsanfrage. Keine Person geht
 * verloren.
 *
 * Die für das TSA gebundene Kapazität (`tsaFte`) zählt bei allen Zuordnungen und Vakanzen wie der Verbleib. Ein Hinweis je
 * Block nennt, dass sie nur bis zum Ende der TSA-Laufzeit gebunden ist (`TomApplyOptions.tsaMonths` ist die Standard-Laufzeit
 * des Szenarios).
 */
export function applyTomToSoll(
  ist: OrgTree,
  capabilities: readonly TomCapability[],
  options: TomApplyOptions,
): TomApplyResult {
  const keepLeaders = options.keepLeaders ?? true
  const locale = options.locale ?? 'de'
  const texts = TEXTS[locale]
  const fteText = (value: number) => formatFteFor(value, locale)
  const records = toRecords(ist)
  const nodes = indexTree(ist)
  const departments = effectiveDepartments(ist)
  const parent = new Map(records.map((record) => [record.id, record.managerId]))

  const removed = new Set<string>()
  const vacated = new Set<string>()
  const sollPool: PoolPerson[] = []
  const notes: string[] = []
  const claimed = new Set<string>()
  const additions: { capability: TomCapability; fte: number }[] = []
  /** Funktionsblöcke, deren Personen bei `affectedToPool` neutral im Pool liegen */
  const affectedNames: string[] = []

  for (const capability of capabilities) {
    // Die Hinweise der Personen im Pool werden in den Daten gespeichert und bleiben in jeder Sprache deutsch; nur die
    // Meldungen in `notes` folgen `options.locale`.
    const label = `Funktionsblock „${capability.name}“`
    const positions = positionsOf(capability, nodes, claimed)
    if (positions.length < capability.sourceNodeIds.length) {
      notes.push(texts.notes.staleSources(capability.name))
    }
    const difference = capabilityDifference(capability)
    if (difference !== 0 && positions.length > 0) {
      notes.push(
        difference > 0
          ? texts.notes.unassigned(capability.name, fteText(difference))
          : texts.notes.overAssigned(capability.name, fteText(-difference)),
      )
    }

    // Standardmodus: Nur ein veränderter Block wird geleert, jeder andere behält seine Personen.
    const neutral = options.mode === 'affectedToPool' && isCapabilityChanged(capability)
    const untouched = options.mode === 'affectedToPool' && !neutral
    // Tabula Rasa gilt nicht für Führungsstellen, wenn sie direkt erhalten bleiben sollen.
    const leaders = positions.length > 0 && positions.every(isLeadPosition)
    const rasa = neutral || (options.mode === 'tabulaRasa' && !(leaders && keepLeaders))
    const { keep, transfer, cut } = untouched
      ? { keep: positions, transfer: [], cut: [] }
      : allocate(positions, keepAndTsaFte(capability), capability.sollTransferFte)
    const pooledInBlock: PoolPerson[] = []
    const pool = (node: EmployeeNode, note: string, isTransfer = false) => {
      for (const occupant of getNodeOccupants(node)) {
        const person = poolPerson(node, occupant, departments, note, isTransfer)
        sollPool.push(person)
        pooledInBlock.push(person)
      }
    }

    if (rasa) {
      // Bei `affectedToPool` kennzeichnet nichts eine Person vorab als Übergang oder Abbau: Alle Personen des Blocks liegen
      // mit demselben Hinweis im Pool.
      const neutralNote =
        `${label} laut SOLL-TOM verändert (${describePlan(capability)}): neutral im Pool, keine Vorauswahl – ` +
        'die Zuordnung steht aus (§ 95 BetrVG, § 1 Abs. 3 KSchG).'
      const vacantNote = neutral
        ? neutralNote
        : `Neubewerbung simuliert (Tabula Rasa), ${label}: Die Stelle wird neu ausgeschrieben (§ 93 BetrVG).`
      const dissolvedNote = neutral
        ? neutralNote
        : `Neubewerbung simuliert (Tabula Rasa), ${label}: Die Stelle entfällt laut SOLL-TOM (Übergang bzw. Abbau).`
      for (const node of keep) {
        pool(node, vacantNote)
        if (!isVacant(node)) vacated.add(node.id)
      }
      for (const node of [...transfer, ...cut]) {
        pool(node, dissolvedNote)
        removed.add(node.id)
      }
      if (neutral && pooledInBlock.length > 0) affectedNames.push(capability.name)
    } else {
      const transferNote = `Übergang an die Käufer-Gesellschaft laut SOLL-TOM (§ 613a BGB), ${label}.`
      const cutNote = `Netto-Abbau laut SOLL-TOM, ${label}: keine Planstelle mehr im SOLL.`
      for (const node of transfer) {
        pool(node, transferNote, true)
        removed.add(node.id)
      }
      for (const node of cut) {
        pool(node, cutNote)
        removed.add(node.id)
      }
    }

    // Geplant wird in FTE, das Arbeitsrecht zählt Köpfe: Landen wegen Teilzeit mehr Köpfe als FTE im Pool, sagt es der Hinweis.
    const pooledInternal = pooledInBlock.filter((person) => person.isInternal)
    const pooledFte = sumFte(pooledInternal.map((person) => person.fte ?? 1))
    if (pooledInternal.length > pooledFte) {
      notes.push(texts.notes.partTime(capability.name, texts.persons(pooledInternal.length), fteText(pooledFte)))
    }

    const seats = sumFte(keep.map(positionCapacityOf))
    const tsaFte = tsaFteOf(capability)
    const keepTsa = keepAndTsaFte(capability)
    const wanted = sumFte([keepTsa, capability.sollNewFte])
    // Ein unveränderter Block rundet nichts: Seine Stellen bleiben alle bestehen.
    if (!untouched && roundFte(seats - keepTsa) > 0) {
      notes.push(
        tsaFte > 0
          ? texts.notes.roundedTsa(capability.name, fteText(seats), fteText(keepTsa))
          : texts.notes.rounded(capability.name, fteText(seats), fteText(capability.sollKeepFte)),
      )
    }
    if (roundFte(wanted - seats) > 0) additions.push({ capability, fte: roundFte(wanted - seats) })
    // Die für das TSA gebundene Kapazität ist nur bis zum Ende der Laufzeit gebunden.
    if (tsaFte > 0) {
      const months = tsaMonthsOf(capability, options.tsaMonths)
      notes.push(texts.notes.tsaBound(capability.name, fteText(tsaFte), String(months)))
    }
  }

  if (options.mode === 'affectedToPool' && capabilities.length > 0) {
    notes.unshift(
      affectedNames.length === 0
        ? texts.notes.noneAffected
        : texts.notes.affected(affectedNames.map((name) => texts.notes.quoted(name)).join(', ')),
    )
  }

  /** Nächsthöhere Stelle, die es im SOLL gibt. */
  const survivor = (id: string | null): string | null => {
    let current = id
    while (current !== null && removed.has(current)) current = parent.get(current) ?? null
    return current
  }
  const next: NodeRecord[] = []
  for (const record of records) {
    if (removed.has(record.id)) continue
    const base = { ...record, managerId: survivor(record.managerId) }
    if (vacated.has(record.id)) {
      base.name = ''
      delete base.personnelNumber
      delete base.occupants
    }
    next.push(base)
  }

  const depthOf = (id: string): number => {
    let depth = 0
    for (let current = parent.get(id) ?? null; current !== null; current = parent.get(current) ?? null) depth++
    return depth
  }
  /** Führungskraft für neue Stellen: die der Stellen des Blocks, sonst die oberste Stelle der Abteilung. */
  const managerFor = (capability: TomCapability): string | null => {
    const anchor = capability.sourceNodeIds.map((id) => nodes.get(id)).find((node) => node !== undefined)
    if (anchor) return survivor(anchor.managerId)
    if (capability.department === '') return null
    let best: { id: string; depth: number } | null = null
    for (const record of next) {
      if (departments.get(record.id) !== capability.department) continue
      const depth = depthOf(record.id)
      if (best === null || depth < best.depth) best = { id: record.id, depth }
    }
    return best?.id ?? null
  }

  const nextId = idGenerator(ist)
  const newVacancyIds: string[] = []
  for (const { capability, fte } of additions) {
    const managerId = managerFor(capability)
    // Volle Stellen, ein Rest unter 1,0 als Teilzeitstelle: So entspricht das Volumen genau dem Plan.
    for (let rest = Math.round(fte * 100); rest > 0; rest -= 100) {
      const share = Math.min(rest, 100) / 100
      const id = nextId()
      const fteShare = normalizeFte(share)
      newVacancyIds.push(id)
      next.push({
        id,
        name: '',
        title: capability.name,
        grade: capability.targetGrade,
        location: capability.location,
        department: capability.department,
        isInternal: true,
        managerId,
        ...(fteShare === undefined ? {} : { fte: fteShare }),
      })
    }
  }

  const { tree, issues } = buildTree(next)
  if (issues.length > 0) {
    throw new Error(`Das SOLL konnte nicht aus dem TOM abgeleitet werden: ${issues.map((issue) => issue.message).join(' ')}`)
  }
  return { soll: tree, sollPool, newVacancyIds, vacatedIds: [...vacated], notes }
}
