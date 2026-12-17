import type { EmployeeNode, OrgTree, PositionOccupant } from '../types.ts'
import { isBrLocation, normalizeLocation } from './betrvg.ts'
import { roundFte } from './fte.ts'
import {
  getNodeOccupants,
  isVacant,
  normalizeOccupancy,
  normalizePersonnelNumber,
  occupancyOf,
  positionCapacityOf,
  sameOccupantPerson,
  setOccupants,
} from './occupancy.ts'
import { isStructureRole } from './structureRole.ts'
import { flattenTree, isInSubtree } from './tree.ts'

/** Flacher Datensatz einer Stelle (Verweis auf die Führungskraft per ID). */
export type NodeRecord = Omit<EmployeeNode, 'children' | 'isBrRelevant'>

/** Bearbeitbare fachliche Attribute einer Stelle. */
export type NodeAttributes = Pick<
  EmployeeNode,
  | 'name'
  | 'personnelNumber'
  | 'title'
  | 'structureRole'
  | 'isExecutive'
  | 'fte'
  | 'positionCapacity'
  | 'occupants'
  | 'suggestedOccupants'
  | 'grade'
  | 'location'
  | 'department'
  | 'isInternal'
>

export interface BuildIssue {
  /** Index des fehlerhaften Datensatzes */
  index: number
  message: string
}

export interface BuildResult {
  /** Leer, wenn `issues` Einträge enthält */
  tree: OrgTree
  issues: BuildIssue[]
}

/** Stellt alle abgeleiteten Felder her (verändert den übergebenen Baum). */
function normalizeTree(tree: OrgTree): OrgTree {
  const walk = (nodes: EmployeeNode[], managerId: string | null, inheritedDepartment: string) => {
    for (const node of nodes) {
      node.managerId = managerId
      // Besetzung der Stelle: Name, Personalnummer, Stellenanteil, Kapazität und Besetzungen (siehe occupancy.ts).
      // „vakant“ oder „N.N.“ im Namensfeld gilt überall als unbesetzte Stelle – auch ohne Personalnummer.
      normalizeOccupancy(node)
      node.title = node.title.trim()
      // Ohne gültige Strukturrolle gilt „automatisch aus dem Titel ableiten“: Das Feld fehlt dann ganz.
      if (!isStructureRole(node.structureRole)) delete node.structureRole
      // Ebenso die Kennzeichnung leitender Angestellter: Sie steht nur, wenn sie zutrifft.
      if (node.isExecutive !== true) delete node.isExecutive
      node.location = normalizeLocation(node.location)
      node.isBrRelevant = isBrLocation(node.location)
      const department = node.department.trim()
      // Entspricht die Abteilung der geerbten, wird sie nicht eigens gespeichert:
      // So folgt die Stelle beim Umhängen der Abteilung der neuen Führungskraft.
      node.department = department === inheritedDepartment ? '' : department
      walk(node.children, node.id, department || inheritedDepartment)
    }
  }
  walk(tree, null, '')
  return tree
}

interface Located {
  siblings: EmployeeNode[]
  index: number
  node: EmployeeNode
}

function locate(tree: OrgTree, id: string): Located | null {
  const search = (siblings: EmployeeNode[]): Located | null => {
    for (let index = 0; index < siblings.length; index++) {
      const node = siblings[index]
      if (node.id === id) return { siblings, index, node }
      const found = search(node.children)
      if (found) return found
    }
    return null
  }
  return search(tree)
}

/**
 * Baut aus flachen Datensätzen den Organisationsbaum. Die Reihenfolge der Datensätze
 * bestimmt die Reihenfolge der Stellen innerhalb einer Ebene.
 */
export function buildTree(records: readonly NodeRecord[]): BuildResult {
  const issues: BuildIssue[] = []
  const indexById = new Map<string, number>()
  const indexByPersonnelNumber = new Map<string, number>()

  records.forEach((record, index) => {
    if (record.id === '') issues.push({ index, message: 'ID fehlt.' })
    else if (indexById.has(record.id)) issues.push({ index, message: `ID „${record.id}“ ist doppelt vergeben.` })
    else indexById.set(record.id, index)

    // Eine Vakanz-Kennzeichnung im Namen verwirft die Personalnummer, sie zählt hier nicht. Bei mehreren Besetzungen
    // zählt die Personalnummer jeder Person; auch innerhalb einer Stelle darf sie nur einmal vorkommen.
    for (const occupant of getNodeOccupants(record)) {
      const personnelNumber = normalizePersonnelNumber(occupant.personnelNumber)
      if (personnelNumber === '') continue
      const first = indexByPersonnelNumber.get(personnelNumber)
      if (first === undefined) indexByPersonnelNumber.set(personnelNumber, index)
      else {
        const label = occupant.personnelNumber?.trim()
        issues.push({
          index,
          message:
            first === index
              ? `Personalnummer „${label}“ steht mehrfach auf derselben Stelle.`
              : `Personalnummer „${label}“ ist doppelt vergeben (auch bei „${records[first].id}“).`,
        })
      }
    }
  })

  records.forEach((record, index) => {
    if (record.managerId === null || record.id === '') return
    if (record.managerId === record.id) {
      issues.push({ index, message: `„${record.id}“ kann nicht die eigene Führungskraft sein.` })
    } else if (!indexById.has(record.managerId)) {
      issues.push({ index, message: `Führungskraft „${record.managerId}“ ist nicht vorhanden.` })
    }
  })

  if (issues.length === 0) {
    const state = new Map<string, 'open' | 'done'>()
    records.forEach((start, index) => {
      const path: string[] = []
      let current: NodeRecord | undefined = start
      while (current && !state.has(current.id)) {
        state.set(current.id, 'open')
        path.push(current.id)
        current = current.managerId === null ? undefined : records[indexById.get(current.managerId)!]
      }
      if (current && state.get(current.id) === 'open') {
        const cycle = [...path.slice(path.indexOf(current.id)), current.id].join(' → ')
        issues.push({ index, message: `Zirkuläre Unterstellung: ${cycle}.` })
      }
      for (const id of path) state.set(id, 'done')
    })
  }

  if (issues.length > 0) return { tree: [], issues }

  const nodes = new Map<string, EmployeeNode>()
  for (const record of records) {
    nodes.set(record.id, { ...record, isBrRelevant: false, children: [] })
  }
  const tree: OrgTree = []
  for (const record of records) {
    const node = nodes.get(record.id)!
    if (record.managerId === null) tree.push(node)
    else nodes.get(record.managerId)!.children.push(node)
  }
  return { tree: normalizeTree(tree), issues: [] }
}

/** Flache Datensätze in Baumreihenfolge – Umkehrung von `buildTree`. */
export function toRecords(tree: OrgTree): NodeRecord[] {
  return flattenTree(tree).map((node) => ({
    id: node.id,
    name: node.name,
    // Nur gesetzte Personalnummern aufnehmen, damit Datensätze ohne sie unverändert bleiben.
    ...(node.personnelNumber ? { personnelNumber: node.personnelNumber } : {}),
    title: node.title,
    // Nur gesetzte Strukturrollen aufnehmen, damit Datensätze ohne sie unverändert bleiben.
    ...(node.structureRole ? { structureRole: node.structureRole } : {}),
    // Ebenso die Kennzeichnung leitender Angestellter (§ 5 Abs. 3 BetrVG).
    ...(node.isExecutive ? { isExecutive: true } : {}),
    // Ebenso der Stellenanteil: Er steht nur bei Teilzeitstellen im Datensatz.
    ...(node.fte !== undefined ? { fte: node.fte } : {}),
    // Kapazität und Besetzungen nur, wenn sie vom Standard abweichen bzw. mehrere Personen die Stelle teilen.
    ...(node.positionCapacity !== undefined ? { positionCapacity: node.positionCapacity } : {}),
    ...(node.occupants ? { occupants: node.occupants.map((occupant) => ({ ...occupant })) } : {}),
    // Besetzungsvorschläge (§ 613a) nur, wenn es welche gibt.
    ...(node.suggestedOccupants ? { suggestedOccupants: node.suggestedOccupants.map((person) => ({ ...person })) } : {}),
    grade: node.grade,
    location: node.location,
    department: node.department,
    isInternal: node.isInternal,
    managerId: node.managerId,
  }))
}

/** Stelle, auf der die Personalnummer geführt wird (ohne `exceptId`); `undefined`, wenn sie frei ist. */
export function findPersonnelNumberOwner(
  tree: OrgTree,
  personnelNumber: string | undefined,
  exceptId?: string,
): EmployeeNode | undefined {
  const wanted = normalizePersonnelNumber(personnelNumber)
  if (wanted === '') return undefined
  return flattenTree(tree).find(
    (node) =>
      node.id !== exceptId &&
      getNodeOccupants(node).some((occupant) => normalizePersonnelNumber(occupant.personnelNumber) === wanted),
  )
}

/**
 * Personalnummern, die die Angaben zu einer Stelle nennen: die der Besetzungen, sonst die der einzelnen Person.
 * `duplicate` ist true, wenn eine davon mehrfach vorkommt.
 */
function personnelNumbersOf(attributes: {
  occupants?: readonly PositionOccupant[]
  personnelNumber?: string
}): { numbers: string[]; duplicate: boolean } {
  const raw =
    attributes.occupants !== undefined
      ? getNodeOccupants({ name: '', occupants: attributes.occupants }).map((occupant) => occupant.personnelNumber)
      : [attributes.personnelNumber]
  const numbers = raw.map(normalizePersonnelNumber).filter((number) => number !== '')
  return { numbers, duplicate: new Set(numbers).size < numbers.length }
}

/** Eine Stelle kann weder sich selbst noch einer ihr unterstellten Stelle zugeordnet werden. */
export function canMoveNode(tree: OrgTree, nodeId: string, newManagerId: string | null): boolean {
  const source = locate(tree, nodeId)
  if (!source || source.node.managerId === newManagerId) return false
  if (newManagerId === null) return true
  return !isInSubtree(source.node, newManagerId) && locate(tree, newManagerId) !== null
}

/** Hängt eine Stelle samt Unterbau unter eine andere Führungskraft (null = oberste Ebene). */
export function moveNode(tree: OrgTree, nodeId: string, newManagerId: string | null): OrgTree {
  if (!canMoveNode(tree, nodeId, newManagerId)) return tree
  const next = structuredClone(tree)
  const source = locate(next, nodeId)!
  source.siblings.splice(source.index, 1)
  const target = newManagerId === null ? next : locate(next, newManagerId)!.node.children
  target.push(source.node)
  return normalizeTree(next)
}

/** Legt eine Stelle an; eine bereits vergebene ID oder Personalnummer lässt den Baum unverändert. */
export function addNode(tree: OrgTree, managerId: string | null, id: string, attributes: NodeAttributes): OrgTree {
  const next = structuredClone(tree)
  const target = managerId === null ? next : locate(next, managerId)?.node.children
  const { numbers, duplicate } = personnelNumbersOf(attributes)
  if (!target || locate(next, id) || duplicate || numbers.some((number) => findPersonnelNumberOwner(next, number))) {
    return tree
  }
  target.push({ ...attributes, id, managerId, isBrRelevant: false, children: [] })
  return normalizeTree(next)
}

/** Entfernt eine Stelle; ihr unterstellte Stellen rücken zur nächsthöheren Führungskraft auf. */
export function removeNode(tree: OrgTree, nodeId: string): OrgTree {
  const next = structuredClone(tree)
  const found = locate(next, nodeId)
  if (!found) return tree
  found.siblings.splice(found.index, 1, ...found.node.children)
  return normalizeTree(next)
}

/** Angaben zur Person am Knoten; ohne `occupants` ersetzen sie die gesamte Besetzung der Stelle. */
const PERSON_FIELDS = ['name', 'personnelNumber', 'isInternal', 'fte'] as const

/**
 * Ändert Attribute einer Stelle; eine bereits an anderer Stelle geführte Personalnummer lässt den Baum unverändert.
 * Enthält `patch` die Besetzungen (`occupants`), sind sie maßgeblich. Ändert `patch` nur Angaben zu einer einzelnen Person
 * (Name, Personalnummer, Status, Stellenanteil), ersetzt diese Person die bisherige Besetzung der Stelle.
 */
export function updateNode(tree: OrgTree, nodeId: string, patch: Partial<NodeAttributes>): OrgTree {
  const next = structuredClone(tree)
  const found = locate(next, nodeId)
  if (!found) return tree
  const { numbers, duplicate } = personnelNumbersOf(patch)
  if (duplicate || numbers.some((number) => findPersonnelNumberOwner(next, number, nodeId))) return tree
  if (!('occupants' in patch) && PERSON_FIELDS.some((field) => field in patch)) delete found.node.occupants
  Object.assign(found.node, patch)
  return normalizeTree(next)
}

/**
 * Setzt die Personen auf einer Stelle; die Kapazität der Stelle bleibt erhalten (siehe `setOccupants`). Eine doppelte
 * oder bereits an anderer Stelle geführte Personalnummer lässt den Baum unverändert.
 */
export function setNodeOccupants(tree: OrgTree, nodeId: string, occupants: readonly PositionOccupant[]): OrgTree {
  const next = structuredClone(tree)
  const found = locate(next, nodeId)
  if (!found) return tree
  const { numbers, duplicate } = personnelNumbersOf({ occupants })
  if (duplicate || numbers.some((number) => findPersonnelNumberOwner(next, number, nodeId))) return tree
  setOccupants(found.node, occupants)
  return normalizeTree(next)
}

/**
 * Streicht die Person aus den Besetzungsvorschlägen aller Stellen des Baums, z. B. nachdem sie eine Stelle erhalten hat.
 * Ohne Vorschlag für die Person bleibt derselbe Baum.
 */
export function clearSuggestionsFor(tree: OrgTree, person: Pick<PositionOccupant, 'name' | 'personnelNumber'>): OrgTree {
  const concerned = (node: EmployeeNode) => node.suggestedOccupants?.some((suggestion) => sameOccupantPerson(suggestion, person))
  if (!flattenTree(tree).some(concerned)) return tree
  const next = structuredClone(tree)
  for (const node of flattenTree(next)) {
    if (node.suggestedOccupants) {
      node.suggestedOccupants = node.suggestedOccupants.filter((suggestion) => !sameOccupantPerson(suggestion, person))
    }
  }
  return normalizeTree(next)
}

/**
 * Entfernt alle Besetzungsvorschläge aus dem Baum: Sie sind Planung des SOLL und gehören nicht in die Ausgangslage (IST).
 * Gibt es keine, kommt derselbe Baum zurück.
 */
export function clearAllSuggestions(tree: OrgTree): OrgTree {
  if (!flattenTree(tree).some((node) => node.suggestedOccupants !== undefined)) return tree
  const next = structuredClone(tree)
  for (const node of flattenTree(next)) delete node.suggestedOccupants
  return next
}

/** Person, die von `source` wechselt: die einzige oder die mit `occupantIndex`; sonst `undefined`. */
function movingOccupant(source: EmployeeNode, occupantIndex?: number): PositionOccupant | undefined {
  const occupants = getNodeOccupants(source)
  if (occupantIndex === undefined) return occupants.length === 1 ? occupants[0] : undefined
  return occupants[occupantIndex]
}

/**
 * Eine besetzte Stelle kann eine andere Stelle mit freier Kapazität besetzen: eine vakante oder eine teilweise besetzte
 * (Teilvakanz). Bei mehreren Personen auf der Stelle wählt `occupantIndex` die Person, die wechselt.
 */
export function canFillVacancy(
  source: EmployeeNode | undefined,
  target: EmployeeNode | undefined,
  occupantIndex?: number,
): boolean {
  return (
    source !== undefined &&
    target !== undefined &&
    source.id !== target.id &&
    movingOccupant(source, occupantIndex) !== undefined &&
    occupancyOf(target).remainingFte > 0
  )
}

export interface FillOptions {
  /** true: Die bisherige Stelle der Person bleibt als Vakanz bestehen (Nachbesetzung); false: sie entfällt */
  backfill: boolean
  /** Welche Person der Quellstelle wechselt (Position unter `getNodeOccupants`); bei nur einer Person nicht nötig */
  occupantIndex?: number
}

/**
 * Besetzt die Stelle `targetId` mit der Person von `sourceId`. Name, Personalnummer und Status intern/extern wechseln
 * auf die Zielstelle; Titel, Strukturrolle, Grade, Abteilung, Standort und Führungskraft der Zielstelle bleiben, denn das
 * ist die ausgeschriebene Stelle. Die bisherige Stelle der Person bleibt als Vakanz bestehen (`backfill`) oder entfällt;
 * ihre Unterstellten rücken dann zur nächsthöheren Führungskraft auf. Teilen sich mehrere Personen die bisherige
 * Stelle, bleibt sie mit den übrigen bestehen.
 *
 * Arbeitszeitanteil der wechselnden Person: Füllte sie ihre bisherige Stelle ganz aus und die Zielstelle ist vakant,
 * übernimmt sie den vollen Anteil der Zielstelle – die Stelle bestimmt den Anteil. Sonst behält sie ihren eigenen
 * Anteil, höchstens die freie Kapazität der Zielstelle; ein Rest bleibt als Teilvakanz offen. Auf einer teilweise
 * besetzten Zielstelle kommt die Person zu den übrigen hinzu.
 *
 * Sind die Voraussetzungen nicht erfüllt (siehe `canFillVacancy`), bleibt der Baum unverändert.
 */
export function fillVacancy(tree: OrgTree, sourceId: string, targetId: string, options: FillOptions): OrgTree {
  const next = structuredClone(tree)
  const source = locate(next, sourceId)?.node
  const target = locate(next, targetId)?.node
  if (!source || !target || !canFillVacancy(source, target, options.occupantIndex)) return tree

  const sourceOccupants = getNodeOccupants(source)
  const index = options.occupantIndex ?? 0
  const person = sourceOccupants[index]
  const free = occupancyOf(target)
  const filledSource = sourceOccupants.length === 1 && person.fte === positionCapacityOf(source)
  const share = free.headcount === 0 && filledSource ? free.remainingFte : roundFte(Math.min(person.fte, free.remainingFte))

  setOccupants(target, [...getNodeOccupants(target), { ...person, fte: share }])
  setOccupants(
    source,
    sourceOccupants.filter((_, position) => position !== index),
  )
  normalizeTree(next)
  return options.backfill || !isVacant(source) ? next : removeNode(next, sourceId)
}

/**
 * Nächste freie ID im Schema der vorhandenen IDs (z. B. P007 → P008). Alle Bäume werden
 * berücksichtigt, damit eine im SOLL entfallene ID nicht für eine neue Stelle wiederverwendet wird.
 */
export function nextNodeId(...trees: OrgTree[]): string {
  const ids = new Set(trees.flatMap((tree) => flattenTree(tree).map((node) => node.id)))
  const schemes = new Map<string, { count: number; max: number; width: number }>()
  for (const id of ids) {
    const match = /^(\D*)(\d+)$/.exec(id)
    if (!match) continue
    const scheme = schemes.get(match[1]) ?? { count: 0, max: 0, width: 0 }
    scheme.count++
    scheme.max = Math.max(scheme.max, Number(match[2]))
    scheme.width = Math.max(scheme.width, match[2].length)
    schemes.set(match[1], scheme)
  }

  let prefix = 'P'
  let best = { count: 0, max: 0, width: 3 }
  for (const [candidate, scheme] of schemes) {
    if (scheme.count > best.count) {
      prefix = candidate
      best = scheme
    }
  }

  let number = best.max
  let id: string
  do {
    number++
    id = prefix + String(number).padStart(best.width, '0')
  } while (ids.has(id))
  return id
}
