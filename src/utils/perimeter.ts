import type { EmployeeNode, OrgTree, PerimeterStatus, StageGate, TomCapability, UnitTag, UnitTags } from '../types.ts'
import { TEXTS } from '../i18n/areas/perimeterText.ts'
import type { Locale } from '../i18n/locale.ts'
import { sumFte } from './fte.ts'
import { getNodeOccupants, positionCapacityOf } from './occupancy.ts'
import { tsaFteOf } from './tsa.ts'
import { flattenTree, indexTree } from './tree.ts'

/**
 * Perimeter-Triage und Reifegrad (Stage-Gate) der Organisationseinheiten im Restrukturierungs-Cockpit.
 *
 * Eine Einheit ist ein Teilbaum; ihre Wurzel ist die Führungsstelle (eine Stelle mit Unterstellten, siehe `isUnitRoot`).
 * Triage und Reifegrad stehen je Einheit unter der Stellen-ID der Wurzel (`UnitTags`). Sie gelten für den ganzen Teilbaum,
 * bis eine untergeordnete Einheit eine eigene Angabe trägt: Wirksam ist die eigene Angabe, sonst die des nächsthöheren
 * Vorfahren mit Angabe. Triage und Reifegrad werden getrennt vererbt. Ohne jede Angabe gilt der Reifegrad 1, und die Einheit
 * ist noch nicht triagiert.
 *
 * Alle Funktionen sind rein: Sie verändern weder Bäume noch Angaben. Die FTE-Summen laufen über `sumFte` (Hundertstel).
 */

/** Die drei Stände der Triage in der Reihenfolge der Anzeige (Bank SE, Käufer, hybrid). */
export const PERIMETER_STATUSES: readonly PerimeterStatus[] = ['retained', 'carveout', 'hybrid']

/** Die vier Reifegrade (Stage-Gates) in aufsteigender Reihenfolge. */
export const STAGE_GATES: readonly StageGate[] = [1, 2, 3, 4]

/** Reifegrad einer Einheit ohne Angabe: 1 (Baseline erfasst). */
export const DEFAULT_STAGE: StageGate = 1

/** Bezeichnung der Triage, z. B. „Käufer § 613a (Carve-Out)“; die Einheit ohne Triage nennt `untriagedLabel`. */
export function perimeterLabel(status: PerimeterStatus, locale: Locale = 'de'): string {
  return TEXTS[locale].perimeter[status]
}

/** Bezeichnung des Reifegrads mit Nummer („1. Baseline erfasst“ bis „4. Beschluss gefasst / Frozen“). */
export function stageLabel(stage: StageGate, locale: Locale = 'de'): string {
  return TEXTS[locale].stage[stage]
}

/** Bezeichnung einer Einheit ohne Triage („Nicht triagiert“). */
export function untriagedLabel(locale: Locale = 'de'): string {
  return TEXTS[locale].untriaged
}

/** Führungsstelle einer Einheit: eine Stelle mit Unterstellten. Nur sie trägt Triage und Reifegrad. */
export function isUnitRoot(node: { children: readonly unknown[] }): boolean {
  return node.children.length > 0
}

function isPerimeterStatus(value: unknown): value is PerimeterStatus {
  return PERIMETER_STATUSES.includes(value as PerimeterStatus)
}

function isStageGate(value: unknown): value is StageGate {
  return STAGE_GATES.includes(value as StageGate)
}

/** Eigene Angabe einer Stelle; `undefined`, wenn sie keine hat (auch nie ein Eintrag aus der Prototypkette des Objekts). */
export function ownUnitTag(tags: UnitTags, id: string): UnitTag | undefined {
  return Object.hasOwn(tags, id) ? tags[id] : undefined
}

/**
 * Wirksame Angabe einer Stelle. `perimeter` fehlt, solange weder die Stelle noch ein Vorfahr eine Triage trägt (nicht
 * triagiert). `perimeterFrom` und `stageFrom` nennen die Stellen-ID des Vorfahren, von dem der Wert stammt; fehlen sie, steht
 * der Wert an der Stelle selbst bzw. (beim Reifegrad) es gilt der Standard `DEFAULT_STAGE`.
 */
export interface EffectiveTag {
  perimeter?: PerimeterStatus
  stage: StageGate
  perimeterFrom?: string
  stageFrom?: string
}

/** Wirksame Angabe samt der Stelle, an der sie steht (auch die Stelle selbst); Rechenform von `EffectiveTag`. */
interface Resolved {
  perimeter?: PerimeterStatus
  perimeterSource?: string
  stage: StageGate
  stageSource?: string
}

const UNTAGGED: Resolved = { stage: DEFAULT_STAGE }

/** Ein Schritt der Vererbung: die eigene Angabe der Stelle überlagert die des Vorfahren, getrennt nach Triage und Reifegrad. */
function inherit(parent: Resolved | undefined, own: UnitTag | undefined, id: string): Resolved {
  const inherited = parent ?? UNTAGGED
  const perimeter = isPerimeterStatus(own?.perimeter) ? own.perimeter : undefined
  const stage = isStageGate(own?.stage) ? own.stage : undefined
  if (perimeter === undefined && stage === undefined) return inherited
  return {
    perimeter: perimeter ?? inherited.perimeter,
    perimeterSource: perimeter === undefined ? inherited.perimeterSource : id,
    stage: stage ?? inherited.stage,
    stageSource: stage === undefined ? inherited.stageSource : id,
  }
}

/** Öffentliche Form: ohne leere Felder und ohne Verweis auf die Stelle selbst. */
function toEffective(resolved: Resolved, id: string | undefined): EffectiveTag {
  return {
    ...(resolved.perimeter === undefined ? {} : { perimeter: resolved.perimeter }),
    stage: resolved.stage,
    ...(resolved.perimeterSource === undefined || resolved.perimeterSource === id
      ? {}
      : { perimeterFrom: resolved.perimeterSource }),
    ...(resolved.stageSource === undefined || resolved.stageSource === id ? {} : { stageFrom: resolved.stageSource }),
  }
}

/**
 * Wirksame Triage und wirksamer Reifegrad einer Stelle: die eigene Angabe, sonst die des nächsthöheren Vorfahren mit Angabe
 * (getrennt für Triage und Reifegrad); ohne Angabe ist die Einheit nicht triagiert, und der Reifegrad ist 1.
 * @param path Stellen-IDs von der obersten Ebene bis zur Stelle selbst (einschließlich)
 */
export function effectiveTag(tags: UnitTags, path: readonly string[]): EffectiveTag {
  let resolved: Resolved | undefined
  for (const id of path) resolved = inherit(resolved, ownUnitTag(tags, id), id)
  return toEffective(resolved ?? UNTAGGED, path[path.length - 1])
}

/**
 * Wirksame Angabe jeder Stelle des Baums (Schlüssel: Stellen-ID) in einem Durchlauf; dasselbe Ergebnis wie `effectiveTag`
 * mit dem Pfad der jeweiligen Stelle, aber ohne den Pfad je Stelle neu zu durchlaufen.
 */
export function effectiveTags(tree: OrgTree, tags: UnitTags): Map<string, EffectiveTag> {
  const result = new Map<string, EffectiveTag>()
  const visit = (node: EmployeeNode, parent: Resolved | undefined) => {
    const resolved = inherit(parent, ownUnitTag(tags, node.id), node.id)
    result.set(node.id, toEffective(resolved, node.id))
    for (const child of node.children) visit(child, resolved)
  }
  for (const root of tree) visit(root, undefined)
  return result
}

/** Änderung der Angaben: ein Wert setzt, `null` löscht (die Einheit erbt dann wieder), ein fehlendes Feld lässt den Wert. */
export interface UnitTagPatch {
  perimeter?: PerimeterStatus | null
  stage?: StageGate | null
}

/** Eintrag nach der Änderung; `undefined`, wenn er leer wird. Ungültige Werte im Eintrag oder in der Änderung gelten nicht. */
function patched(current: UnitTag | undefined, patch: UnitTagPatch): UnitTag | undefined {
  let perimeter = isPerimeterStatus(current?.perimeter) ? current.perimeter : undefined
  let stage = isStageGate(current?.stage) ? current.stage : undefined
  if (patch.perimeter === null) perimeter = undefined
  else if (isPerimeterStatus(patch.perimeter)) perimeter = patch.perimeter
  if (patch.stage === null) stage = undefined
  else if (isStageGate(patch.stage)) stage = patch.stage
  if (perimeter === undefined && stage === undefined) return undefined
  return { ...(perimeter === undefined ? {} : { perimeter }), ...(stage === undefined ? {} : { stage }) }
}

/**
 * Setzt oder löscht (`null`) Triage und Reifegrad der Einheiten `ids`; ein fehlendes Feld in `patch` lässt den bisherigen
 * Wert. Ein Eintrag ohne Triage und ohne Reifegrad entfällt. Ohne Änderung kommt dieselbe Abbildung zurück, damit der Aufrufer
 * keinen Schritt für „Rückgängig“ anlegt. Die Funktion prüft nicht, ob die IDs Einheiten sind (siehe `pruneUnitTags`).
 */
export function setUnitTags(tags: UnitTags, ids: readonly string[], patch: UnitTagPatch): UnitTags {
  // Erst beim ersten Unterschied kopieren; über eine Abbildung, damit auch eine ID wie „__proto__“ ein gewöhnlicher Schlüssel bleibt
  let next: Map<string, UnitTag> | undefined
  for (const id of ids) {
    const current = next === undefined ? ownUnitTag(tags, id) : next.get(id)
    const updated = patched(current, patch)
    if (current?.perimeter === updated?.perimeter && current?.stage === updated?.stage) continue
    next ??= new Map(Object.entries(tags))
    if (updated === undefined) next.delete(id)
    else next.set(id, updated)
  }
  return next === undefined ? tags : Object.fromEntries(next)
}

/**
 * Verwirft Angaben, die zu keiner Einheit des Baums gehören: Stellen-IDs, die es nicht (mehr) gibt oder die keine
 * Führungsstelle sind, sowie leere Einträge. Ohne Verworfenes kommt dieselbe Abbildung zurück.
 */
export function pruneUnitTags(tags: UnitTags, tree: OrgTree): UnitTags {
  const units = new Set(flattenTree(tree).filter(isUnitRoot).map((node) => node.id))
  const ids = Object.keys(tags)
  const kept = ids.filter((id) => {
    const tag = ownUnitTag(tags, id)
    return units.has(id) && (isPerimeterStatus(tag?.perimeter) || isStageGate(tag?.stage))
  })
  return kept.length === ids.length ? tags : Object.fromEntries(kept.map((id) => [id, tags[id]]))
}

/**
 * Kennzahlen einer Triage. `positions` zählt alle Stellen (auch Vakanzen und Externe), `heads` die internen Personen auf ihnen
 * (n:1-Stellen: mehrere Köpfe), `fte` ihren Arbeitszeitanteil (Summe der Personen, nicht der Stellenkapazität).
 */
export interface PerimeterSummaryEntry {
  /** Einheiten; bei nicht triagiert alle Führungsstellen ohne wirksame Triage, sonst die mit eigener Triage */
  units: number
  positions: number
  fte: number
  heads: number
}

export interface PerimeterSummary {
  retained: PerimeterSummaryEntry
  carveout: PerimeterSummaryEntry
  hybrid: PerimeterSummaryEntry
  untriaged: PerimeterSummaryEntry
  /** Einheiten (Führungsstellen) je wirksamem Reifegrad */
  stages: Record<StageGate, number>
}

/**
 * Verteilung der Organisation auf die Triage: Jede Stelle zählt genau einmal, unter ihrer wirksamen Triage (nicht
 * triagiert, wenn sie keine hat); die Summe über alle vier Einträge ist die Summe der Organisation (`explorerTotals`).
 * `units` zählt die Führungsstellen, die ihre Triage selbst tragen (eine Einheit zählt einmal, auch mit tausend Stellen);
 * bei „nicht triagiert“ die Führungsstellen ohne wirksame Triage. `stages` zählt alle Führungsstellen nach wirksamem
 * Reifegrad. Ein Durchlauf über den Baum.
 */
export function summarizePerimeter(tree: OrgTree, tags: UnitTags): PerimeterSummary {
  interface Bucket {
    units: number
    positions: number
    heads: number
    fte: number[]
  }
  const newBucket = (): Bucket => ({ units: 0, positions: 0, heads: 0, fte: [] })
  const buckets: Record<PerimeterStatus | 'untriaged', Bucket> = {
    retained: newBucket(),
    carveout: newBucket(),
    hybrid: newBucket(),
    untriaged: newBucket(),
  }
  const stages: Record<StageGate, number> = { 1: 0, 2: 0, 3: 0, 4: 0 }

  const visit = (node: EmployeeNode, parent: Resolved | undefined) => {
    const resolved = inherit(parent, ownUnitTag(tags, node.id), node.id)
    const bucket = buckets[resolved.perimeter ?? 'untriaged']
    const internal = getNodeOccupants(node).filter((occupant) => occupant.isInternal)
    bucket.positions++
    bucket.heads += internal.length
    bucket.fte.push(sumFte(internal.map((occupant) => occupant.fte)))
    if (isUnitRoot(node)) {
      stages[resolved.stage]++
      if (resolved.perimeter === undefined || resolved.perimeterSource === node.id) bucket.units++
    }
    for (const child of node.children) visit(child, resolved)
  }
  for (const root of tree) visit(root, undefined)

  const entry = ({ units, positions, heads, fte }: Bucket): PerimeterSummaryEntry => ({
    units,
    positions,
    fte: sumFte(fte),
    heads,
  })
  return {
    retained: entry(buckets.retained),
    carveout: entry(buckets.carveout),
    hybrid: entry(buckets.hybrid),
    untriaged: entry(buckets.untriaged),
    stages,
  }
}

/** Ergebnis von `seedTomFromPerimeter`. */
export interface TomSeedResult {
  /** Alle Funktionsblöcke in der Reihenfolge der Eingabe; geänderte als Kopie, die übrigen unverändert (dieselben Objekte) */
  tom: TomCapability[]
  /** Funktionsblöcke, deren Verbleib, Übergang oder Abbau sich geändert hat */
  changedIds: string[]
  /** Funktionsblöcke mit Triage, die sich nicht übernehmen ließen (IST verändert oder TSA größer als der Verbleib); unverändert */
  skippedIds: string[]
}

/**
 * Belegt das TOM aus der Triage vor. Je Funktionsblock mit Quellstellen (`sourceNodeIds`) zählt die Stellenkapazität
 * (`positionCapacityOf`) der Stellen nach ihrer wirksamen Triage: Käufer (`carveout`) → `sollTransferFte`, alles andere
 * (Bank SE, hybrid, nicht triagiert) → `sollKeepFte`; `sollCutFte` wird 0. Gebundene TSA-FTE (`tsaFte`) gehören zum
 * Verbleib der Bank SE und werden davon abgezogen, so dass Verbleib + TSA + Übergang + Abbau dem IST-Volumen entsprechen.
 * Aufbau, TSA, Mindestbedarf und Begründung bleiben unberührt.
 *
 * Nur Blöcke mit Triage werden neu belegt: Mindestens eine Quellstelle muss wirksam `retained` oder `carveout` sein. Ein
 * Block, der nur aus hybriden oder nicht triagierten Stellen besteht, behält seine Planung (er „bleibt“, wie er ist), ebenso
 * ein von Hand angelegter Block ohne Quellstellen. Nicht übernehmen lässt sich ein Block (`skippedIds`), dessen Quellstellen im
 * IST fehlen oder nicht mehr zum IST-Volumen des Blocks passen (das TOM neu ableiten) oder dessen TSA größer ist als der
 * Verbleib. Rein: weder Baum noch TOM noch Angaben werden verändert.
 */
export function seedTomFromPerimeter(ist: OrgTree, tom: readonly TomCapability[], tags: UnitTags): TomSeedResult {
  const nodes = indexTree(ist)
  const effective = effectiveTags(ist, tags)
  const changedIds: string[] = []
  const skippedIds: string[] = []

  const seeded = tom.map((capability) => {
    if (capability.sourceNodeIds.length === 0) return capability
    const transfer: number[] = []
    const stay: number[] = []
    let triaged = false
    let complete = true
    for (const id of capability.sourceNodeIds) {
      const node = nodes.get(id)
      if (node === undefined) {
        complete = false
        continue
      }
      const perimeter = effective.get(id)?.perimeter
      if (perimeter === 'carveout') transfer.push(positionCapacityOf(node))
      else stay.push(positionCapacityOf(node))
      if (perimeter === 'retained' || perimeter === 'carveout') triaged = true
    }
    if (!triaged) return capability

    const transferFte = sumFte(transfer)
    const keepFte = sumFte([...stay, -tsaFteOf(capability)])
    if (!complete || sumFte([transferFte, sumFte(stay)]) !== capability.istFte || keepFte < 0) {
      skippedIds.push(capability.id)
      return capability
    }
    if (keepFte === capability.sollKeepFte && transferFte === capability.sollTransferFte && capability.sollCutFte === 0) {
      return capability
    }
    changedIds.push(capability.id)
    return { ...capability, sollKeepFte: keepFte, sollTransferFte: transferFte, sollCutFte: 0 }
  })
  return { tom: seeded, changedIds, skippedIds }
}
