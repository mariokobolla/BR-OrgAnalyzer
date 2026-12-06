import type { EmployeeNode, OrgTree } from '../types.ts'
import { isBrLocation, isVacancyMarker, isVacant, normalizeLocation, normalizePersonnelNumber } from './betrvg.ts'
import { normalizeFte } from './fte.ts'
import { isStructureRole } from './structureRole.ts'
import { flattenTree, isInSubtree } from './tree.ts'

/** Flacher Datensatz einer Stelle (Verweis auf die Führungskraft per ID). */
export type NodeRecord = Omit<EmployeeNode, 'children' | 'isBrRelevant'>

/** Bearbeitbare fachliche Attribute einer Stelle. */
export type NodeAttributes = Pick<
  EmployeeNode,
  'name' | 'personnelNumber' | 'title' | 'structureRole' | 'fte' | 'grade' | 'location' | 'department' | 'isInternal'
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
      node.name = node.name.trim()
      const personnelNumber = (node.personnelNumber ?? '').trim()
      if (isVacancyMarker(node.name)) {
        // „vakant“ oder „N.N.“ im Namensfeld gilt überall als unbesetzte Stelle – auch ohne Personalnummer.
        node.name = ''
        delete node.personnelNumber
      } else if (personnelNumber === '') delete node.personnelNumber
      else node.personnelNumber = personnelNumber
      node.title = node.title.trim()
      // Ohne gültige Strukturrolle gilt „automatisch aus dem Titel ableiten“: Das Feld fehlt dann ganz.
      if (!isStructureRole(node.structureRole)) delete node.structureRole
      // Ebenso der Stellenanteil: Nur ein gültiger, von 1,0 abweichender Wert wird gespeichert.
      const fte = normalizeFte(node.fte)
      if (fte === undefined) delete node.fte
      else node.fte = fte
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

    // Eine Vakanz-Kennzeichnung im Namen verwirft die Personalnummer, sie zählt hier nicht.
    const personnelNumber = isVacancyMarker(record.name) ? '' : normalizePersonnelNumber(record.personnelNumber)
    if (personnelNumber === '') return
    const first = indexByPersonnelNumber.get(personnelNumber)
    if (first === undefined) indexByPersonnelNumber.set(personnelNumber, index)
    else {
      issues.push({
        index,
        message: `Personalnummer „${record.personnelNumber?.trim()}“ ist doppelt vergeben (auch bei „${records[first].id}“).`,
      })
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
    // Ebenso der Stellenanteil: Er steht nur bei Teilzeitstellen im Datensatz.
    ...(node.fte !== undefined ? { fte: node.fte } : {}),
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
      node.id !== exceptId && !isVacancyMarker(node.name) && normalizePersonnelNumber(node.personnelNumber) === wanted,
  )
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
  if (!target || locate(next, id) || findPersonnelNumberOwner(next, attributes.personnelNumber)) return tree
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

/** Ändert Attribute einer Stelle; eine bereits an anderer Stelle geführte Personalnummer lässt den Baum unverändert. */
export function updateNode(tree: OrgTree, nodeId: string, patch: Partial<NodeAttributes>): OrgTree {
  const next = structuredClone(tree)
  const found = locate(next, nodeId)
  if (!found) return tree
  if (findPersonnelNumberOwner(next, patch.personnelNumber, nodeId)) return tree
  Object.assign(found.node, patch)
  return normalizeTree(next)
}

/** Eine besetzte Stelle kann eine andere, vakante Stelle besetzen: Die Person wechselt dorthin. */
export function canFillVacancy(source: EmployeeNode | undefined, target: EmployeeNode | undefined): boolean {
  return (
    source !== undefined && target !== undefined && source.id !== target.id && !isVacant(source) && isVacant(target)
  )
}

export interface FillOptions {
  /** true: Die bisherige Stelle der Person bleibt als Vakanz bestehen (Nachbesetzung); false: sie entfällt */
  backfill: boolean
}

/**
 * Besetzt die vakante Stelle `targetId` mit der Person von `sourceId`. Name, Personalnummer und Status
 * intern/extern wechseln auf die Zielstelle; Titel, Strukturrolle, Grade, Abteilung, Standort und Führungskraft der
 * Zielstelle bleiben, denn das ist die ausgeschriebene Stelle. Die bisherige Stelle der Person bleibt als Vakanz bestehen
 * (`backfill`) oder entfällt; ihre Unterstellten rücken dann zur nächsthöheren Führungskraft auf.
 * Sind die Voraussetzungen nicht erfüllt (siehe `canFillVacancy`), bleibt der Baum unverändert.
 */
export function fillVacancy(tree: OrgTree, sourceId: string, targetId: string, options: FillOptions): OrgTree {
  const next = structuredClone(tree)
  const source = locate(next, sourceId)?.node
  const target = locate(next, targetId)?.node
  if (!source || !target || !canFillVacancy(source, target)) return tree

  target.name = source.name
  target.isInternal = source.isInternal
  if (source.personnelNumber) target.personnelNumber = source.personnelNumber
  else delete target.personnelNumber
  source.name = ''
  delete source.personnelNumber

  normalizeTree(next)
  return options.backfill ? next : removeNode(next, sourceId)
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
