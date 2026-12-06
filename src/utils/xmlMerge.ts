import type { EmployeeNode, OrgTree, PoolPerson, TomCapability } from '../types.ts'
import { findPersonPosition } from './betrvg.ts'
import { sameRecord } from './board.ts'
import { ISO_DATE, fileNameSlug, todayIso } from './meetingDocument.ts'
import { getNodeOccupants, normalizePersonnelNumber } from './occupancy.ts'
import { reconcilePool } from './pool.ts'
import { effectiveDepartments, flattenTree, indexTree } from './tree.ts'
import { buildTree, toRecords, type NodeRecord } from './treeEdit.ts'
import { exportToXml, type XmlBoardState } from './xmlSerialization.ts'

/**
 * Zerlegen und Zusammenführen großer Datenstände: Aus einem Gesamtstand lässt sich ein Teilbaum samt zugehörigen
 * Funktionsblöcken und Pool-Personen als Teilstand herausschneiden (`extractPartialState`, `extractPartialXml`, nach
 * Ebenen `listSplitCandidates`). Die Teilstände bearbeiten mehrere Personen unabhängig; `planXmlMerge` prüft, wie sie sich
 * in den Gesamtstand (den Master) zurückführen lassen, `applyXmlMerge` führt sie zusammen.
 *
 * Alles hier arbeitet auf dem Datenstand (`XmlBoardState`), nicht auf XML-Text; nur `extractPartialXml` erzeugt die Datei.
 *
 * Grundsätze:
 * - Ein Teilstand ersetzt genau den Teilbaum seiner Wurzel (`scope.rootId`) im Master. Andere Abteilungen bleiben
 *   unberührt. Hängt die Wurzel im Master an anderer Stelle als im Teilstand, behält der Master seinen Anker.
 * - Ist die Wurzel im Master nicht vorhanden (neuer Teilbaum), hängt sie unter `scope.anchorParentId`; fehlt dieser Anker,
 *   hängt der Teilbaum wahlweise auf oberster Ebene oder wird übersprungen.
 * - Das IST wird nur auf Wunsch ersetzt; ein neuer Teilbaum bringt sein IST immer mit.
 * - Zusammengeführt wird zuerst im Speicher und geprüft: Konflikte (doppelte Personalnummern, kollidierende Kennungen,
 *   fehlende Anker, überlappende Teilbäume) stehen im Plan, bevor der Master angefasst wird.
 */

// ---------------------------------------------------------------------------------------------------------------------
// Teilstand herausschneiden

export interface PartialExtract {
  /** Der Teilstand mit `scope`: Teilbaum in IST und SOLL, zugehörige Funktionsblöcke und Pool-Personen */
  state: XmlBoardState
  /** Hinweise zum Ausschnitt, z. B. Funktionsblöcke, die über ihn hinausreichen */
  notes: string[]
}

export interface PartialXml extends PartialExtract {
  xml: string
  /** z. B. BR-OrgBoard_Teil_Zahlungsverkehr_2026-12-06.xml */
  fileName: string
}

function idsOf(tree: OrgTree): Set<string> {
  return new Set(flattenTree(tree).map((node) => node.id))
}

/** Stellen des Teilbaums unter `rootId` (einschließlich der Wurzel); leer, wenn es sie im Baum nicht gibt. */
function subtreeIds(byId: ReadonlyMap<string, EmployeeNode>, rootId: string): Set<string> {
  const node = byId.get(rootId)
  return new Set(node ? flattenTree([node]).map((entry) => entry.id) : [])
}

function sameDepartment(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}

/**
 * Gehört der Funktionsblock zum Ausschnitt? Ja, wenn alle seine im IST vorhandenen Stellen darin liegen; ohne vorhandene
 * Stellen (von Hand angelegt oder veraltet) entscheidet die Abteilung. Ein Block, dessen Stellen über den Ausschnitt
 * hinausreichen, gehört zu keinem Teilstand und bleibt im Gesamtstand.
 */
function capabilityInRegion(
  capability: TomCapability,
  region: ReadonlySet<string>,
  knownIstIds: ReadonlySet<string>,
  department: string,
): boolean {
  const known = capability.sourceNodeIds.filter((id) => knownIstIds.has(id))
  if (known.length > 0) return known.every((id) => region.has(id))
  return department !== '' && sameDepartment(capability.department, department)
}

/** Gehört die Person im Pool zum Ausschnitt? Ja, wenn ihre bisherige Stelle darin liegt; ohne bekannte Stelle die Abteilung. */
function poolPersonInRegion(
  person: PoolPerson,
  region: ReadonlySet<string>,
  knownIds: ReadonlySet<string>,
  department: string,
): boolean {
  if (person.oldNodeId !== '' && knownIds.has(person.oldNodeId)) return region.has(person.oldNodeId)
  return department !== '' && sameDepartment(person.oldDepartment, department)
}

/**
 * Schneidet den Teilbaum unter `rootId` aus IST und SOLL heraus: samt den zugehörigen Funktionsblöcken (alle ihre Stellen
 * liegen im Ausschnitt, ersatzweise die Abteilung) und den Personen im Mitarbeiter-Pool, deren bisherige Stelle darin liegt.
 * Die Wurzel steht im Teilstand ganz oben, behält aber ihre wirksame Abteilung; der Anker (`scope.anchorParentId`) hält
 * fest, wo sie im Gesamtstand hängt. Gibt es die Stelle nur in einem der Bäume, ist der andere leer.
 * @throws wenn die Stelle weder im IST noch im SOLL vorkommt
 */
export function extractPartialState(state: XmlBoardState, rootId: string): PartialExtract {
  const istById = indexTree(state.ist)
  const sollById = indexTree(state.soll)
  const istRoot = istById.get(rootId)
  const sollRoot = sollById.get(rootId)
  if (!istRoot && !sollRoot) {
    throw new Error(`Die Stelle „${rootId}“ gibt es weder im IST noch im SOLL: Es lässt sich kein Teilstand herausschneiden.`)
  }

  const cut = (root: EmployeeNode | undefined, tree: OrgTree): OrgTree =>
    root ? [{ ...root, managerId: null, department: effectiveDepartments(tree).get(root.id) ?? root.department }] : []
  const ist = cut(istRoot, state.ist)
  const soll = cut(sollRoot, state.soll)
  const istIds = idsOf(ist)
  const region = new Set([...istIds, ...idsOf(soll)])
  const department = (soll[0] ?? ist[0]).department
  const anchor = (sollRoot ?? istRoot)?.managerId ?? null

  const knownIstIds = new Set(istById.keys())
  const knownIds = new Set([...istById.keys(), ...sollById.keys()])
  const tom = state.tom.filter((capability) => capabilityInRegion(capability, istIds, knownIstIds, department))
  const sollPool = state.sollPool.filter((person) => poolPersonInRegion(person, region, knownIds, department))

  const notes: string[] = []
  if (!sollRoot) notes.push(`Die Stelle „${rootId}“ gibt es im SOLL nicht (nur im IST): Der SOLL-Teil des Teilstands ist leer.`)
  if (!istRoot) notes.push(`Die Stelle „${rootId}“ gibt es im IST nicht (neue Stelle im SOLL): Der IST-Teil des Teilstands ist leer.`)
  for (const capability of state.tom) {
    if (tom.includes(capability)) continue
    if (capability.sourceNodeIds.some((id) => istIds.has(id))) {
      notes.push(
        `Der Funktionsblock „${capability.name || capability.id}“ (${capability.id}) reicht über den Ausschnitt hinaus und bleibt im Gesamtstand.`,
      )
    }
  }

  return {
    state: {
      meta: state.meta,
      ist,
      soll,
      sollPool,
      tom,
      scope: {
        type: 'partial',
        rootId,
        ...(anchor === null ? {} : { anchorParentId: anchor }),
        ...(department === '' ? {} : { department }),
      },
    },
    notes,
  }
}

/** Dateiname des Teilstands: BR-OrgBoard_Teil_<Abteilung>_<Sitzungsdatum bzw. Erstellungsdatum>.xml */
export function partialFileName(partial: XmlBoardState, createdAt: string = todayIso()): string {
  const date = ISO_DATE.test(partial.meta.meetingDate) ? partial.meta.meetingDate : createdAt
  const root = flattenTree(partial.soll)[0] ?? flattenTree(partial.ist)[0]
  const label = partial.scope?.department || root?.title || partial.scope?.rootId || ''
  return `BR-OrgBoard_Teil_${fileNameSlug(label) || 'Ausschnitt'}_${date}.xml`
}

/** Schneidet den Teilbaum heraus (siehe `extractPartialState`) und erzeugt die fokussierte Teil-XML samt Dateiname. */
export function extractPartialXml(state: XmlBoardState, rootId: string, options: { createdAt?: string } = {}): PartialXml {
  const createdAt = options.createdAt ?? todayIso()
  const extract = extractPartialState(state, rootId)
  return {
    ...extract,
    xml: exportToXml(extract.state, { createdAt }),
    fileName: partialFileName(extract.state, createdAt),
  }
}

/**
 * Teil-XML für mehrere Wurzeln, z. B. alle Abteilungen einer Ebene. Gleiche Dateinamen (zwei Abteilungen gleichen Namens)
 * erhalten die Kennung der Wurzel, damit keine Datei die andere überschreibt.
 */
export function extractPartialXmls(
  state: XmlBoardState,
  rootIds: readonly string[],
  options: { createdAt?: string } = {},
): PartialXml[] {
  const files = rootIds.map((rootId) => extractPartialXml(state, rootId, options))
  const counts = new Map<string, number>()
  for (const file of files) counts.set(file.fileName, (counts.get(file.fileName) ?? 0) + 1)
  return files.map((file, index) =>
    (counts.get(file.fileName) ?? 0) > 1
      ? { ...file, fileName: file.fileName.replace(/_(\d{4}-\d{2}-\d{2})\.xml$/, `_${fileNameSlug(rootIds[index])}_$1.xml`) }
      : file,
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Zerlegen nach Ebenen

/** Mögliche Wurzel eines Teilstands für „Nach Bereichen/Abteilungen zerlegen“. */
export interface SplitCandidate {
  rootId: string
  /** Stelle mit Bezeichnung, z. B. „ZV01 Gruppenleitung Zahlungsverkehr“ */
  label: string
  /** Wirksame Abteilung der Wurzel */
  department: string
  /** Ebene im Organigramm: 1 = oberste Ebene */
  level: number
  istPositions: number
  sollPositions: number
  /** Zugehörige Funktionsblöcke und Personen im Pool */
  capabilities: number
  poolPersons: number
}

/** Stellen einer Ebene (1 = oberste Ebene) mit Unterstellten: Nur sie ergeben einen sinnvollen Teilbaum. */
function branchesAtLevel(tree: OrgTree, level: number): EmployeeNode[] {
  const found: EmployeeNode[] = []
  const walk = (nodes: readonly EmployeeNode[], depth: number) => {
    for (const node of nodes) {
      if (depth === level) {
        if (node.children.length > 0) found.push(node)
      } else walk(node.children, depth + 1)
    }
  }
  walk(tree, 1)
  return found
}

/** Tiefste Ebene, auf der es Stellen mit Unterstellten gibt (0 bei einem Stand ohne Unterstellungen). */
export function splitLevels(state: XmlBoardState): number {
  let deepest = 0
  const walk = (nodes: readonly EmployeeNode[], depth: number) => {
    for (const node of nodes) {
      if (node.children.length > 0) deepest = Math.max(deepest, depth)
      walk(node.children, depth + 1)
    }
  }
  walk(state.soll, 1)
  walk(state.ist, 1)
  return deepest
}

/** Zahl der möglichen Wurzeln je Ebene (Index 0 = Ebene 1), ohne die Teilstände herauszuschneiden. */
export function splitLevelSizes(state: XmlBoardState): number[] {
  return Array.from({ length: splitLevels(state) }, (_, index) => {
    const level = index + 1
    return new Set([...branchesAtLevel(state.soll, level), ...branchesAtLevel(state.ist, level)].map((node) => node.id)).size
  })
}

/** Die Stellen mit Unterstellten auf einer Ebene als mögliche Wurzeln; IST-Stellen, die es im SOLL nicht mehr gibt, kommen dazu. */
export function listSplitCandidates(state: XmlBoardState, level: number): SplitCandidate[] {
  const seen = new Set<string>()
  const candidates: SplitCandidate[] = []
  for (const node of [...branchesAtLevel(state.soll, level), ...branchesAtLevel(state.ist, level)]) {
    if (seen.has(node.id)) continue
    seen.add(node.id)
    const { state: part } = extractPartialState(state, node.id)
    candidates.push({
      rootId: node.id,
      label: `${node.id} ${node.title.trim() || node.name.trim() || 'Stelle'}`,
      department: part.scope?.department ?? '',
      level,
      istPositions: flattenTree(part.ist).length,
      sollPositions: flattenTree(part.soll).length,
      capabilities: part.tom.length,
      poolPersons: part.sollPool.length,
    })
  }
  return candidates
}

// ---------------------------------------------------------------------------------------------------------------------
// Zusammenführen: Typen

export type MergeConflictKind =
  /** Die Datei ist kein Teilstand (`scope` fehlt, gilt für den Gesamtstand oder ist ein Übergangs-Export `carveout`) */
  | 'KEIN_TEILSTAND'
  /** Der Teilstand enthält keine Stellen, und den Teilbaum gibt es im Master nicht */
  | 'LEER'
  /** Zwei Teilstände betreffen sich überschneidende Teilbäume */
  | 'UEBERLAPP'
  /** Dieselbe Personalnummer steht im Ergebnis auf mehreren Stellen */
  | 'PERSONALNUMMER_DOPPELT'
  /** Eine Stellen-Kennung ist schon vergeben und wird nicht neu vergeben */
  | 'STELLEN_ID_KOLLISION'
  /** Neue Stellen-Kennungen waren schon vergeben und erhielten neue Kennungen */
  | 'STELLEN_ID_NEU_VERGEBEN'
  | 'FUNKTIONSBLOCK_ID_KOLLISION'
  | 'FUNKTIONSBLOCK_ID_NEU_VERGEBEN'
  /** Der Anker eines neuen Teilbaums fehlt im Master */
  | 'ANKER_FEHLT'
  /** Der Teilbaum hängt im Master unter einer anderen Führungskraft als im Teilstand */
  | 'ANKER_ABWEICHEND'
  /** Die Wurzel gibt es im Teilstand nicht mehr: Der Teilbaum entfällt im Master */
  | 'TEILBAUM_ENTFERNT'
  | 'POOL_DOPPELT'
  /** Eine Person im Pool ist im Ergebnis zugleich auf einer Stelle besetzt */
  | 'POOL_UND_STELLE'
  /** Das Ergebnis ist kein gültiger Baum */
  | 'STRUKTUR'

/** `error` verhindert das Zusammenführen, `warning` und `info` sind Hinweise. */
export type MergeConflictSeverity = 'error' | 'warning' | 'info'

export interface MergeConflict {
  kind: MergeConflictKind
  severity: MergeConflictSeverity
  /** Deutsche Meldung für den Dialog */
  message: string
  /** Betroffene Teil-XMLs (Position in der übergebenen Liste) */
  partials: number[]
}

export interface MergeOptions {
  /** Auch das IST des Teilbaums ersetzen (Standard: nein; ein neuer Teilbaum bringt sein IST immer mit) */
  updateIst?: boolean
  /** Fehlt der Anker eines neuen Teilbaums: `root` hängt ihn auf oberster Ebene ein (Standard), `skip` überspringt ihn */
  missingAnchor?: 'root' | 'skip'
  /** Kollidierende neue Stellen- und Funktionsblock-Kennungen automatisch neu vergeben (Standard: ja) */
  renumber?: boolean
  /** Bezeichnungen der Teil-XMLs in den Meldungen, z. B. Dateinamen; sonst „Teil-XML 1“, „Teil-XML 2“ … */
  labels?: readonly string[]
}

/** Stellen eines Teilbaums im Vergleich zum Master. */
export interface PositionChange {
  /** Stellen, die es vorher und nachher gibt */
  replaced: number
  /** Davon mit anderen Angaben */
  changed: number
  added: number
  removed: number
}

export type MergeAction = 'replace' | 'add' | 'remove' | 'skipped'

export interface MergeItem {
  /** Position in der übergebenen Liste */
  index: number
  rootId: string
  /** Wurzel mit Bezeichnung, z. B. „ZV01 Gruppenleitung Zahlungsverkehr“ */
  label: string
  /**
   * `replace` ersetzt den Teilbaum im Master, `add` hängt einen neuen ein, `remove` entfernt ihn (die Wurzel fehlt im
   * Teilstand), `skipped` wird nicht übernommen
   */
  action: MergeAction
  /** Führungskraft der Wurzel im SOLL nach dem Zusammenführen; null = oberste Ebene */
  parentId: string | null
  soll: PositionChange
  /** `null`, wenn das IST nicht übernommen wird */
  ist: PositionChange | null
  capabilities: { replaced: number; added: number; removed: number }
  pool: { added: number; removed: number }
  /** Neu vergebene Stellen-Kennungen (alt → neu) */
  renumbered: [string, string][]
}

export interface MergeResult {
  ist: OrgTree
  soll: OrgTree
  sollPool: PoolPerson[]
  tom: TomCapability[]
}

export interface XmlMergePlan {
  /** Der Master, gegen den geplant wurde */
  master: XmlBoardState
  partials: readonly XmlBoardState[]
  options: Required<Omit<MergeOptions, 'labels'>> & Pick<MergeOptions, 'labels'>
  /** Je Teilstand ein Eintrag, in der Reihenfolge der Liste */
  items: MergeItem[]
  /** Fehler vor Warnungen vor Hinweisen */
  conflicts: MergeConflict[]
  /** Zusammengeführter Stand; fehlt, solange ein Fehler das Zusammenführen verhindert */
  result?: MergeResult
  /** Kein Fehler und mindestens ein Teilstand wird übernommen */
  canApply: boolean
}

// ---------------------------------------------------------------------------------------------------------------------
// Zusammenführen: Hilfen

const EXAMPLE_COUNT = 5

function examples(items: readonly string[]): string {
  const shown = items.slice(0, EXAMPLE_COUNT).join(', ')
  return items.length > EXAMPLE_COUNT ? `${shown} … (+${items.length - EXAMPLE_COUNT})` : shown
}

function intersects(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a]
  for (const value of small) if (large.has(value)) return true
  return false
}

/**
 * Vergibt neue Kennungen im Schema der übergebenen: `P151` → nächste freie Nummer mit demselben Präfix und gleicher
 * Stellenzahl; Kennungen ohne Nummer erhalten ein Suffix („X-2“). Vergeben wird nie etwas aus `taken`.
 */
function createIdAllocator(taken: Iterable<string>): (base: string) => string {
  const used = new Set(taken)
  const maxByPrefix = new Map<string, number>()
  for (const id of used) {
    const match = /^(\D*)(\d+)$/.exec(id)
    if (match) maxByPrefix.set(match[1], Math.max(maxByPrefix.get(match[1]) ?? 0, Number(match[2])))
  }
  return (base) => {
    const match = /^(\D*)(\d+)$/.exec(base)
    let id: string
    if (match) {
      let number = maxByPrefix.get(match[1]) ?? Number(match[2])
      do {
        number++
        id = match[1] + String(number).padStart(match[2].length, '0')
      } while (used.has(id))
      maxByPrefix.set(match[1], number)
    } else {
      let suffix = 2
      do id = `${base}-${suffix++}`
      while (used.has(id))
    }
    used.add(id)
    return id
  }
}

function remapTree(tree: OrgTree, mapping: ReadonlyMap<string, string>): OrgTree {
  if (mapping.size === 0) return tree
  const walk = (node: EmployeeNode, managerId: string | null): EmployeeNode => {
    const id = mapping.get(node.id) ?? node.id
    return { ...node, id, managerId, children: node.children.map((child) => walk(child, id)) }
  }
  return tree.map((root) => walk(root, null))
}

/** Wendet die neuen Kennungen auf Bäume, Pool und Funktionsblöcke des Teilstands an. */
function remapState(partial: XmlBoardState, mapping: ReadonlyMap<string, string>): XmlBoardState {
  if (mapping.size === 0) return partial
  const rename = (id: string) => mapping.get(id) ?? id
  return {
    ...partial,
    ist: remapTree(partial.ist, mapping),
    soll: remapTree(partial.soll, mapping),
    sollPool: partial.sollPool.map((person) => ({ ...person, oldNodeId: rename(person.oldNodeId) })),
    tom: partial.tom.map((capability) => ({ ...capability, sourceNodeIds: capability.sourceNodeIds.map(rename) })),
  }
}

/** Datensätze eines Baums in Baumreihenfolge und woher sie stammen (Position des Teilstands); ohne Eintrag: aus dem Master. */
interface Working {
  records: NodeRecord[]
  origin: Map<string, number>
}

/** Stelle und alle ihr (auch mittelbar) unterstellten Stellen in der Liste der Datensätze. */
function descendantIds(records: readonly NodeRecord[], rootId: string): Set<string> {
  const children = new Map<string, string[]>()
  for (const record of records) {
    if (record.managerId === null) continue
    const list = children.get(record.managerId)
    if (list) list.push(record.id)
    else children.set(record.managerId, [record.id])
  }
  const ids = new Set<string>()
  const pending = [rootId]
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    if (ids.has(id)) continue
    ids.add(id)
    pending.push(...(children.get(id) ?? []))
  }
  return ids
}

/** Datensätze des Teilbaums mit der Führungskraft der Wurzel `parentId`. */
function subtreeRecords(root: EmployeeNode, parentId: string | null): NodeRecord[] {
  return toRecords([root]).map((record, index) => (index === 0 ? { ...record, managerId: parentId } : record))
}

/**
 * Ersetzt den Teilbaum unter `root.id`; die Wurzel behält Platz unter den Geschwistern und Führungskraft des Masters.
 * Gibt deren Führungskraft zurück, `undefined`, wenn es die Wurzel nicht (mehr) gibt.
 */
function replaceSubtree(working: Working, root: EmployeeNode, index: number): string | null | undefined {
  const at = working.records.findIndex((record) => record.id === root.id)
  if (at < 0) return undefined
  const parentId = working.records[at].managerId
  const removed = descendantIds(working.records, root.id)
  const insertAt = working.records.slice(0, at).filter((record) => !removed.has(record.id)).length
  const kept = working.records.filter((record) => !removed.has(record.id))
  const incoming = subtreeRecords(root, parentId)
  kept.splice(insertAt, 0, ...incoming)
  working.records = kept
  for (const id of removed) working.origin.delete(id)
  for (const record of incoming) working.origin.set(record.id, index)
  return parentId
}

function removeSubtree(working: Working, rootId: string): void {
  const removed = descendantIds(working.records, rootId)
  working.records = working.records.filter((record) => !removed.has(record.id))
  for (const id of removed) working.origin.delete(id)
}

function appendSubtree(working: Working, root: EmployeeNode, parentId: string | null, index: number): void {
  const incoming = subtreeRecords(root, parentId)
  working.records.push(...incoming)
  for (const record of incoming) working.origin.set(record.id, index)
}

/**
 * Vergleicht den Teilbaum im Master mit den übernommenen Wurzeln: Wie viele Stellen bleiben, ändern sich, kommen hinzu,
 * entfallen? Führungskraft und wirksame Abteilung der Wurzel stammen aus dem Master und zählen nicht als Änderung.
 */
function comparePositions(masterRoot: EmployeeNode | undefined, masterDepartment: string, incoming: OrgTree): PositionChange {
  const before = new Map((masterRoot ? toRecords([masterRoot]) : []).map((record) => [record.id, record]))
  const after = new Map(incoming.flatMap((root) => toRecords([root])).map((record) => [record.id, record]))
  let replaced = 0
  let changed = 0
  for (const [id, record] of after) {
    const previous = before.get(id)
    if (!previous) continue
    replaced++
    const isRoot = id === masterRoot?.id
    const comparable = isRoot
      ? {
          ...record,
          managerId: previous.managerId,
          department: sameDepartment(record.department, masterDepartment) ? previous.department : record.department,
        }
      : record
    if (!sameRecord(previous, comparable)) changed++
  }
  return {
    replaced,
    changed,
    added: [...after.keys()].filter((id) => !before.has(id)).length,
    removed: [...before.keys()].filter((id) => !after.has(id)).length,
  }
}

/** Ein Teilstand nach der Neuvergabe kollidierender Kennungen, mit seinem Teilbaum im Master. */
interface Prepared {
  index: number
  state: XmlBoardState
  /** Wurzel laut Teilstand (im Master) und ihre Kennung im Ergebnis */
  rootId: string
  mainRoot: string
  anchor: string | null
  department: string
  mapping: Map<string, string>
  /** Stellen des Teilbaums im Master vor dem Zusammenführen */
  regionSoll: Set<string>
  regionIst: Set<string>
  istApplies: boolean
}

/** Was mit einer Wurzel des Teilstands in einem Baum geschieht; `main` ist die Wurzel laut `scope`. */
type TreeOperation =
  | { kind: 'replace'; root: EmployeeNode; index: number; main: true }
  | { kind: 'remove'; rootId: string; index: number; main: true }
  | { kind: 'add'; root: EmployeeNode; index: number; main: boolean; anchor: string | null }

type TreeName = 'soll' | 'ist'

const NO_CHANGE: PositionChange = { replaced: 0, changed: 0, added: 0, removed: 0 }

// ---------------------------------------------------------------------------------------------------------------------
// Zusammenführen: planen

/**
 * Plant das Zusammenführen der Teilstände in den Master, ohne ihn zu verändern: Der Plan nennt je Teilstand, was ersetzt,
 * hinzugefügt oder entfernt wird, alle erkannten Konflikte und – wenn kein Fehler vorliegt – den zusammengeführten Stand.
 *
 * Konflikte:
 * - **Doppelte Personalnummern:** Dieselbe Personalnummer steht im Ergebnis auf mehreren Stellen (z. B. eine Person in
 *   zwei Abteilungen zugleich besetzt) – Fehler.
 * - **Kollidierende Stellen-Kennungen:** Neue Stellen aus verschiedenen Teilständen tragen oft dieselbe nächste Kennung
 *   (jeder Teilstand zählt für sich weiter). Sie werden automatisch neu vergeben (Hinweis); ohne diese Option ist es ein Fehler.
 * - **Fehlender Anker:** Gibt es die Führungskraft eines neuen Teilbaums im Master nicht mehr, hängt er auf oberster Ebene
 *   ein (Warnung) oder wird übersprungen.
 * - **Überlappung:** Liegt die Wurzel eines Teilstands im Teilbaum eines anderen, ist das ein Fehler.
 * - **Pool:** Wer im Ergebnis auf einer Stelle besetzt ist, liegt nicht mehr im Pool (Warnung).
 */
export function planXmlMerge(
  master: XmlBoardState,
  partials: readonly XmlBoardState[],
  options: MergeOptions = {},
): XmlMergePlan {
  const settings = {
    updateIst: options.updateIst ?? false,
    missingAnchor: options.missingAnchor ?? 'root',
    renumber: options.renumber ?? true,
  } as const
  const label = (index: number) => options.labels?.[index] ?? `Teil-XML ${index + 1}`
  const conflicts: MergeConflict[] = []
  const conflict = (kind: MergeConflictKind, severity: MergeConflictSeverity, message: string, indexes: number[] = []) =>
    conflicts.push({ kind, severity, message, partials: indexes })

  const masterById: Record<TreeName, Map<string, EmployeeNode>> = { soll: indexTree(master.soll), ist: indexTree(master.ist) }
  const masterDepartments = { soll: effectiveDepartments(master.soll), ist: effectiveDepartments(master.ist) }
  const masterIds = new Set([...masterById.soll.keys(), ...masterById.ist.keys()])

  // 1. Nur Teilstände lassen sich zusammenführen.
  const valid: number[] = []
  /** Nicht übernommene Teilstände */
  const skipped = new Set<number>()
  partials.forEach((partial, index) => {
    if (partial.scope?.type === 'partial' && partial.scope.rootId) {
      valid.push(index)
      return
    }
    skipped.add(index)
    conflict(
      'KEIN_TEILSTAND',
      'error',
      partial.scope?.type === 'carveout'
        ? `${label(index)} ist ein Übergangs-Export für einen neuen Arbeitgeber (scope „carveout“), kein Teilstand dieses ` +
            'Gesamtstands: Er hat kein IST und andere Stellen. „XML öffnen“ lädt ihn als eigenes Projekt.'
        : `${label(index)} ist kein Teilstand (die Angabe „scope“ fehlt oder gilt für den Gesamtstand). Gesamtstände lädt ` +
            '„XML öffnen“; zum Zusammenführen taugen nur Dateien aus „Teil-XML exportieren“ bzw. „Nach Bereichen zerlegen“.',
      [index],
    )
  })

  // 2. Kollidierende Kennungen neuer Stellen neu vergeben. Stellen im eigenen Teilbaum des Masters sind dieselben Stellen.
  const allocate = createIdAllocator([
    ...masterIds,
    ...valid.flatMap((index) => [...idsOf(partials[index].ist), ...idsOf(partials[index].soll)]),
  ])
  const universe = new Set(masterIds)
  const prepared = new Map<number, Prepared>()
  for (const index of valid) {
    const partial = partials[index]
    const scope = partial.scope!
    const rootId = scope.rootId!
    const regionSoll = subtreeIds(masterById.soll, rootId)
    const regionIst = subtreeIds(masterById.ist, rootId)
    const own = new Set([...regionSoll, ...regionIst])
    const mapping = new Map<string, string>()
    const clashes: string[] = []
    for (const id of new Set([...idsOf(partial.ist), ...idsOf(partial.soll)])) {
      if (own.has(id) || !universe.has(id)) continue
      if (settings.renumber) mapping.set(id, allocate(id))
      else clashes.push(id)
    }
    if (clashes.length > 0) {
      conflict(
        'STELLEN_ID_KOLLISION',
        'error',
        `${label(index)}: Die Stellen-Kennungen ${examples(clashes)} sind im Master schon für andere Stellen vergeben. ` +
          'Mit „Kollidierende Kennungen neu vergeben“ werden sie automatisch ersetzt.',
        [index],
      )
    }
    if (mapping.size > 0) {
      const single = mapping.size === 1
      conflict(
        'STELLEN_ID_NEU_VERGEBEN',
        'info',
        `${label(index)}: ${mapping.size} neue ${single ? 'Stellen-Kennung war' : 'Stellen-Kennungen waren'} im Master schon ` +
          `vergeben und ${single ? 'wurde' : 'wurden'} neu vergeben (${examples([...mapping].map(([from, to]) => `${from} → ${to}`))}).`,
        [index],
      )
    }
    const state = remapState(partial, mapping)
    for (const id of new Set([...idsOf(state.ist), ...idsOf(state.soll)])) universe.add(id)
    prepared.set(index, {
      index,
      state,
      rootId,
      mainRoot: mapping.get(rootId) ?? rootId,
      anchor: scope.anchorParentId ?? null,
      department: scope.department ?? '',
      mapping,
      regionSoll,
      regionIst,
      // Das IST wird nur auf Wunsch ersetzt; ein neuer Teilbaum bringt es immer mit.
      istApplies: settings.updateIst || !masterById.ist.has(rootId),
    })
  }

  // 3. Überlappende Teilbäume lassen sich nicht eindeutig zusammenführen.
  for (let a = 0; a < valid.length; a++) {
    for (let b = a + 1; b < valid.length; b++) {
      const left = prepared.get(valid[a])!
      const right = prepared.get(valid[b])!
      if (
        intersects(left.regionSoll, right.regionSoll) ||
        (left.istApplies && right.istApplies && intersects(left.regionIst, right.regionIst))
      ) {
        conflict(
          'UEBERLAPP',
          'error',
          `${label(left.index)} (${left.rootId}) und ${label(right.index)} (${right.rootId}) überschneiden sich: Ein Teilbaum ` +
            'liegt im anderen. Bitte nur einen von beiden übernehmen.',
          [left.index, right.index],
        )
      }
    }
  }

  // 4. Je Teilstand und Baum: Teilbaum ersetzen, entfernen oder neu einhängen (zuerst im Speicher).
  const operations: Record<TreeName, TreeOperation[]> = { soll: [], ist: [] }
  for (const index of valid) {
    const part = prepared.get(index)!
    const plan = (tree: TreeName) => {
      const incoming = part.state[tree]
      const main = incoming.find((node) => node.id === part.mainRoot)
      const ops = operations[tree]
      if (masterById[tree].has(part.rootId)) {
        ops.push(main ? { kind: 'replace', root: main, index, main: true } : { kind: 'remove', rootId: part.rootId, index, main: true })
      } else if (main) {
        ops.push({ kind: 'add', root: main, index, main: true, anchor: part.anchor })
      }
      // Weitere Wurzeln der obersten Ebene des Teilstands sind neue Stellen unter dem Anker.
      for (const extra of incoming) if (extra !== main) ops.push({ kind: 'add', root: extra, index, main: false, anchor: part.anchor })
    }
    plan('soll')
    if (part.istApplies) plan('ist')
    if (!operations.soll.some((op) => op.index === index) && !operations.ist.some((op) => op.index === index)) {
      skipped.add(index)
      conflict('LEER', 'warning', `${label(index)} enthält keine Stellen, und den Teilbaum „${part.rootId}“ gibt es im Master nicht: Es gibt nichts zu übernehmen.`, [index])
    }
  }

  const working: Record<TreeName, Working> = {
    soll: { records: toRecords(master.soll), origin: new Map() },
    ist: { records: toRecords(master.ist), origin: new Map() },
  }
  const actions: Record<TreeName, Map<number, MergeAction>> = { soll: new Map(), ist: new Map() }
  const parents = new Map<number, string | null>()

  const run = (tree: TreeName) => {
    const target = working[tree]
    const treeLabel = tree === 'soll' ? 'SOLL' : 'IST'
    const ops = operations[tree].filter((op) => !skipped.has(op.index))

    // Ersetzen und Entfernen zuerst, dann die neuen Teilbäume: Ihr Anker kann in einem anderen Teilstand liegen.
    for (const op of ops) {
      if (op.kind === 'replace') {
        const parentId = replaceSubtree(target, op.root, op.index)
        if (parentId === undefined) continue
        actions[tree].set(op.index, 'replace')
        if (tree !== 'soll') continue
        parents.set(op.index, parentId)
        const anchor = prepared.get(op.index)!.anchor
        if (anchor !== parentId) {
          conflict(
            'ANKER_ABWEICHEND',
            'info',
            `${label(op.index)}: Im Master hängt „${op.root.id}“ ${parentId === null ? 'auf oberster Ebene' : `unter „${parentId}“`}, im ` +
              `Teilstand ${anchor === null ? 'auf oberster Ebene' : `unter „${anchor}“`}. Der Master behält seine Führungskraft.`,
            [op.index],
          )
        }
      } else if (op.kind === 'remove') {
        removeSubtree(target, op.rootId)
        actions[tree].set(op.index, 'remove')
        if (tree === 'soll') {
          conflict('TEILBAUM_ENTFERNT', 'warning', `${label(op.index)} enthält die Wurzel „${op.rootId}“ im SOLL nicht mehr: Der Teilbaum entfällt im Master.`, [op.index])
        }
      }
    }

    let pending = ops.filter((op): op is Extract<TreeOperation, { kind: 'add' }> => op.kind === 'add')
    while (pending.length > 0) {
      const deferred: typeof pending = []
      for (const op of pending) {
        if (op.anchor !== null && !target.records.some((record) => record.id === op.anchor)) {
          deferred.push(op)
          continue
        }
        appendSubtree(target, op.root, op.anchor, op.index)
        if (op.main) actions[tree].set(op.index, 'add')
        if (op.main && tree === 'soll') parents.set(op.index, op.anchor)
      }
      if (deferred.length < pending.length) {
        pending = deferred
        continue
      }
      // Ohne Fortschritt: Der Anker fehlt im Master, auch nach den übrigen Teilständen.
      for (const op of deferred) {
        const where = `${label(op.index)}: Die Führungskraft „${op.anchor}“ gibt es im ${treeLabel} des Masters nicht (mehr).`
        if (settings.missingAnchor === 'skip') {
          if (op.main && tree === 'soll') skipped.add(op.index)
          conflict('ANKER_FEHLT', 'warning', `${where} Der Teilbaum „${op.root.id}“ wird im ${treeLabel} übersprungen.`, [op.index])
          continue
        }
        appendSubtree(target, op.root, null, op.index)
        if (op.main) actions[tree].set(op.index, 'add')
        if (op.main && tree === 'soll') parents.set(op.index, null)
        conflict('ANKER_FEHLT', 'warning', `${where} Der Teilbaum „${op.root.id}“ hängt stattdessen auf oberster Ebene.`, [op.index])
      }
      break
    }
  }
  run('soll')
  run('ist')

  // 5. Auswertung je Teilstand.
  const items: MergeItem[] = partials.map((partial, index) => ({
    index,
    rootId: partial.scope?.rootId ?? '',
    label: partial.scope?.rootId ?? '',
    action: 'skipped',
    parentId: null,
    soll: NO_CHANGE,
    ist: null,
    capabilities: { replaced: 0, added: 0, removed: 0 },
    pool: { added: 0, removed: 0 },
    renumbered: [],
  }))
  for (const index of valid) {
    const part = prepared.get(index)!
    const item = items[index]
    const rootNode = flattenTree(part.state.soll)[0] ?? flattenTree(part.state.ist)[0]
    item.rootId = part.mainRoot
    item.label = `${part.mainRoot} ${rootNode?.title.trim() || rootNode?.name.trim() || 'Teilbaum'}`
    item.renumbered = [...part.mapping]
    const compare = (tree: TreeName) =>
      comparePositions(masterById[tree].get(part.rootId), masterDepartments[tree].get(part.rootId) ?? '', part.state[tree])
    item.soll = compare('soll')
    item.ist = part.istApplies ? compare('ist') : null
    item.action = skipped.has(index) ? 'skipped' : (actions.soll.get(index) ?? actions.ist.get(index) ?? 'skipped')
    item.parentId = parents.has(index) ? (parents.get(index) ?? null) : item.action === 'add' ? part.anchor : null
  }

  // 6. Konflikte im Ergebnis: mehrfach vergebene Kennungen und Personalnummern.
  const originLabel = (tree: TreeName, id: string) => {
    const from = working[tree].origin.get(id)
    return from === undefined ? 'Master' : label(from)
  }
  const checkTree = (tree: TreeName) => {
    const target = working[tree]
    const treeLabel = tree === 'soll' ? 'SOLL' : 'IST'
    const seen = new Set<string>()
    const repeated = new Set<string>()
    for (const record of target.records) {
      if (seen.has(record.id)) repeated.add(record.id)
      seen.add(record.id)
    }
    if (repeated.size > 0) {
      const involved = new Set<number>()
      for (const id of repeated) {
        const from = target.origin.get(id)
        if (from !== undefined) involved.add(from)
      }
      conflict(
        'STELLEN_ID_KOLLISION',
        'error',
        `Im ${treeLabel} kommen Stellen-Kennungen mehrfach vor: ${examples([...repeated])}. Die Teilbäume überschneiden sich oder enthalten dieselben Stellen.`,
        [...involved],
      )
    }
    const byNumber = new Map<string, { raw: string; ids: string[]; origins: Set<number> }>()
    for (const record of target.records) {
      for (const occupant of getNodeOccupants(record)) {
        const key = normalizePersonnelNumber(occupant.personnelNumber)
        if (key === '') continue
        const entry = byNumber.get(key) ?? { raw: (occupant.personnelNumber ?? '').trim(), ids: [], origins: new Set<number>() }
        entry.ids.push(record.id)
        const from = target.origin.get(record.id)
        if (from !== undefined) entry.origins.add(from)
        byNumber.set(key, entry)
      }
    }
    for (const entry of byNumber.values()) {
      // Ohne Beteiligung eines Teilstands bestand die Doppelung schon im Master.
      if (entry.ids.length < 2 || entry.origins.size === 0) continue
      conflict(
        'PERSONALNUMMER_DOPPELT',
        'error',
        `Personalnummer „${entry.raw}“ ist im ${treeLabel} mehrfach besetzt: ${entry.ids.map((id) => `${id} (${originLabel(tree, id)})`).join(', ')}.`,
        [...entry.origins],
      )
    }
  }
  checkTree('soll')
  if (operations.ist.length > 0) checkTree('ist')

  // 7. Funktionsblöcke: Die des ersetzten Teilbaums gehören dem Teilstand; neue behalten ihre Kennung oder erhalten eine neue.
  const knownIstIds = new Set(masterById.ist.keys())
  const allocateCapability = createIdAllocator([
    ...master.tom.map((capability) => capability.id),
    ...valid.flatMap((index) => partials[index].tom.map((capability) => capability.id)),
  ])
  let tom: TomCapability[] = [...master.tom]
  for (const index of valid) {
    if (skipped.has(index)) continue
    const part = prepared.get(index)!
    const owned = new Set(
      master.tom
        .filter((capability) => capabilityInRegion(capability, part.regionIst, knownIstIds, part.department))
        .map((capability) => capability.id),
    )
    const renamed: [string, string][] = []
    const incoming = part.state.tom.map((capability) => {
      if (owned.has(capability.id) || !tom.some((existing) => existing.id === capability.id)) return capability
      if (!settings.renumber) {
        conflict('FUNKTIONSBLOCK_ID_KOLLISION', 'error', `${label(index)}: Die Funktionsblock-Kennung „${capability.id}“ ist im Master schon vergeben.`, [index])
        return capability
      }
      const id = allocateCapability(capability.id)
      renamed.push([capability.id, id])
      return { ...capability, id }
    })
    if (renamed.length > 0) {
      conflict(
        'FUNKTIONSBLOCK_ID_NEU_VERGEBEN',
        'info',
        `${label(index)}: ${renamed.length} Funktionsblock-Kennungen waren im Master schon vergeben und wurden neu vergeben (${examples(renamed.map(([from, to]) => `${from} → ${to}`))}).`,
        [index],
      )
    }
    const next: TomCapability[] = []
    const placed = new Set<string>()
    for (const capability of tom) {
      if (!owned.has(capability.id)) {
        next.push(capability)
        continue
      }
      const replacement = incoming.find((entry) => entry.id === capability.id)
      if (replacement) {
        next.push(replacement)
        placed.add(replacement.id)
      }
    }
    for (const capability of incoming) if (!placed.has(capability.id)) next.push(capability)
    items[index].capabilities = {
      replaced: [...owned].filter((id) => incoming.some((entry) => entry.id === id)).length,
      added: incoming.filter((entry) => !owned.has(entry.id)).length,
      removed: [...owned].filter((id) => !incoming.some((entry) => entry.id === id)).length,
    }
    tom = next
  }

  // 8. Pool: Die Personen des ersetzten Teilbaums gehören dem Teilstand.
  let pool: PoolPerson[] = [...master.sollPool]
  const samePoolPerson = (a: PoolPerson, b: PoolPerson) => {
    const left = normalizePersonnelNumber(a.personnelNumber)
    const right = normalizePersonnelNumber(b.personnelNumber)
    if (left !== '' && right !== '') return left === right
    return a.name.trim().toLowerCase() === b.name.trim().toLowerCase() && a.oldNodeId === b.oldNodeId
  }
  const poolName = (person: PoolPerson) => {
    const name = person.name.trim()
    const number = person.personnelNumber?.trim() ?? ''
    return name && number ? `${name} [${number}]` : name || number || person.oldNodeId
  }
  for (const index of valid) {
    if (skipped.has(index)) continue
    const part = prepared.get(index)!
    const region = new Set([...part.regionIst, ...part.regionSoll])
    const owned = master.sollPool.filter((person) => poolPersonInRegion(person, region, masterIds, part.department))
    pool = pool.filter((person) => !owned.includes(person))
    let added = 0
    const duplicates: string[] = []
    for (const person of part.state.sollPool) {
      if (pool.some((existing) => samePoolPerson(existing, person))) {
        duplicates.push(poolName(person))
        continue
      }
      pool.push(person)
      added++
    }
    if (duplicates.length > 0) {
      conflict(
        'POOL_DOPPELT',
        'warning',
        `${label(index)}: ${examples(duplicates)} ${duplicates.length === 1 ? 'liegt' : 'liegen'} schon im Pool und wird nicht doppelt aufgenommen.`,
        [index],
      )
    }
    items[index].pool = { added, removed: owned.length }
  }

  // 9. Ergebnis bauen, soweit kein Fehler vorliegt.
  const hasError = () => conflicts.some((entry) => entry.severity === 'error')
  let result: MergeResult | undefined
  if (!hasError() && valid.some((index) => !skipped.has(index))) {
    const built = {
      soll: operations.soll.length > 0 ? buildTree(working.soll.records) : { tree: master.soll, issues: [] },
      ist: operations.ist.length > 0 ? buildTree(working.ist.records) : { tree: master.ist, issues: [] },
    }
    for (const tree of ['soll', 'ist'] as const) {
      const { issues } = built[tree]
      if (issues.length === 0) continue
      conflict(
        'STRUKTUR',
        'error',
        `Das zusammengeführte ${tree === 'soll' ? 'SOLL' : 'IST'} ist nicht stimmig: ${issues[0].message}${issues.length > 1 ? ` (+${issues.length - 1} weitere)` : ''}`,
      )
    }
    if (!hasError()) {
      // Wer im Ergebnis eine Stelle hat, liegt nicht mehr im Pool.
      const seated = pool.filter((person) => findPersonPosition(built.soll.tree, person) !== undefined)
      if (seated.length > 0) {
        const one = seated.length === 1
        conflict(
          'POOL_UND_STELLE',
          'warning',
          `${examples(seated.map(poolName))} ${one ? 'liegt' : 'liegen'} im Pool und ${one ? 'ist' : 'sind'} im Ergebnis zugleich auf einer Stelle besetzt: ` +
            `${one ? 'Der Pool-Eintrag entfällt' : 'Die Pool-Einträge entfallen'}.`,
          valid.filter((index) => !skipped.has(index)),
        )
      }
      result = {
        ist: built.ist.tree,
        soll: built.soll.tree,
        sollPool: [...reconcilePool(built.soll.tree, pool)],
        tom,
      }
    }
  }

  const rank: Record<MergeConflictSeverity, number> = { error: 0, warning: 1, info: 2 }
  return {
    master,
    partials,
    options: { ...settings, ...(options.labels ? { labels: options.labels } : {}) },
    items,
    conflicts: [...conflicts].sort((a, b) => rank[a.severity] - rank[b.severity]),
    ...(result ? { result } : {}),
    canApply: result !== undefined,
  }
}

/**
 * Führt die Teilstände zusammen: Der Master erhält die Teilbäume, Funktionsblöcke und Pool-Einträge aus dem Plan, alles
 * Übrige bleibt unverändert (auch Sitzungsdaten und Umfang des Masters). Wurde der Plan für einen anderen Master
 * erstellt, wird er für den übergebenen neu berechnet.
 * @throws wenn der Plan Fehler enthält (`canApply` ist false)
 */
export function applyXmlMerge(master: XmlBoardState, plan: XmlMergePlan): XmlBoardState {
  const current = plan.master === master ? plan : planXmlMerge(master, plan.partials, plan.options)
  if (!current.canApply || !current.result) {
    const first = current.conflicts.find((entry) => entry.severity === 'error')
    throw new Error(`Das Zusammenführen ist nicht möglich: ${first?.message ?? 'Es gibt nichts zu übernehmen.'}`)
  }
  return { ...master, ...current.result }
}
