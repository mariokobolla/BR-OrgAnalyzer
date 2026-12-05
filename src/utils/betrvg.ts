import type {
  DiffFinding,
  DiffResult,
  EmployeeNode,
  FindingKind,
  OrgTree,
  RegradeFinding,
  TransferReason,
} from '../types.ts'
import { effectiveDepartments, flattenTree } from './tree.ts'

/**
 * Standorte, für die der Betriebsrat zuständig ist.
 * Alle anderen Kürzel (z. B. PAR, TUN, EXT) begründen keine Zuständigkeit.
 */
export const BR_LOCATIONS: readonly string[] = ['FRA', 'DUS', 'SBR']

/** Klarnamen bekannter Standorte für Oberfläche und Beschlussvorlage. */
export const LOCATION_LABELS: Readonly<Record<string, string>> = {
  FRA: 'Frankfurt am Main',
  DUS: 'Düsseldorf',
  SBR: 'Saarbrücken',
  PAR: 'Paris',
  TUN: 'Tunis',
  EXT: 'Extern',
}

/** Eine Führungsspanne ist kritisch, wenn sie diese Zahl direkter Mitarbeitender überschreitet. */
export const MAX_DIRECT_REPORTS = 8

/** Maßnahmen, die der Zustimmung des Betriebsrats nach § 99 BetrVG bedürfen. */
export const CONSENT_KINDS: readonly FindingKind[] = [
  'VERSETZUNG_99',
  'HOEHERGRUPPIERUNG',
  'RUECKGRUPPIERUNG',
  'EINGRUPPIERUNG',
  'ZUGANG_99',
]

export function normalizeLocation(location: string): string {
  return location.trim().toUpperCase()
}

export function isBrLocation(location: string): boolean {
  return BR_LOCATIONS.includes(normalizeLocation(location))
}

export function isVacant(node: Pick<EmployeeNode, 'name'>): boolean {
  return node.name.trim() === ''
}

function isSamePerson(a: string, b: string): boolean {
  const normalize = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('de')
  return normalize(a) === normalize(b)
}

function classifyGradeChange(oldGrade: number | null, newGrade: number | null): RegradeFinding['kind'] | null {
  if (oldGrade === newGrade) return null
  if (oldGrade === null || newGrade === null) return 'EINGRUPPIERUNG'
  return newGrade > oldGrade ? 'HOEHERGRUPPIERUNG' : 'RUECKGRUPPIERUNG'
}

/**
 * Vergleicht IST (`oldTree`) und SOLL (`newTree`) und liefert alle Prüfpunkte für den Betriebsrat.
 * Stellen werden über ihre ID zugeordnet.
 *
 * Erkannt werden:
 * - Versetzung (§ 99 BetrVG): Wechsel von Führungskraft, Abteilung oder Standort bei gleicher Person
 * - Höher-/Rückgruppierung (§ 99 BetrVG): Vergleich der Grades
 * - Unbesetzte Stellen (§ 93 BetrVG): neu geschaffen, frei geworden oder als Vakanz verändert
 * - Kritische Führungsspannen: mehr als MAX_DIRECT_REPORTS direkte Mitarbeitende
 * - Zugänge (§ 99 BetrVG), Wegfall von Stellen/Besetzungen und geänderte Stellenbezeichnungen
 *
 * Die Ergebnisse sind Prüfhinweise. Ob im Einzelfall tatsächlich eine Versetzung
 * i. S. d. § 95 Abs. 3 BetrVG vorliegt, muss der Betriebsrat rechtlich würdigen.
 */
export function analyzeDiff(oldTree: OrgTree, newTree: OrgTree): DiffResult {
  const oldNodes = flattenTree(oldTree)
  const newNodes = flattenTree(newTree)
  const oldById = new Map(oldNodes.map((node) => [node.id, node]))
  const newIds = new Set(newNodes.map((node) => node.id))
  const oldDepartments = effectiveDepartments(oldTree)
  const newDepartments = effectiveDepartments(newTree)
  const findings: DiffFinding[] = []

  for (const node of newNodes) {
    const old = oldById.get(node.id)
    const base = { nodeId: node.id, brRelevant: node.isBrRelevant || (old?.isBrRelevant ?? false) }

    if (!old) {
      findings.push(
        isVacant(node)
          ? { ...base, kind: 'NEUE_STELLE_93', origin: 'NEU', previousPersonName: '' }
          : {
              ...base,
              kind: 'ZUGANG_99',
              isNewPosition: true,
              personName: node.name.trim(),
              previousPersonName: '',
            },
      )
    } else {
      const oldDepartment = oldDepartments.get(old.id) ?? ''
      const newDepartment = newDepartments.get(node.id) ?? ''
      const oldLocation = normalizeLocation(old.location)
      const newLocation = normalizeLocation(node.location)
      const reasons: TransferReason[] = []
      if (old.managerId !== node.managerId) reasons.push('MANAGER_WECHSEL')
      if (oldDepartment !== newDepartment) reasons.push('ABTEILUNGS_WECHSEL')
      if (oldLocation !== newLocation) reasons.push('STANDORT_WECHSEL')
      const gradeChange = classifyGradeChange(old.grade, node.grade)
      const titleChanged = old.title.trim() !== node.title.trim()
      const statusChanged = old.isInternal !== node.isInternal
      const previousPersonName = old.name.trim()

      if (isVacant(node)) {
        // Ohne Stelleninhaber/in gibt es keine personelle Einzelmaßnahme, wohl aber eine zu besetzende Stelle.
        if (!isVacant(old)) {
          findings.push({ ...base, kind: 'WEGFALL', positionRemoved: false, personName: previousPersonName })
          findings.push({ ...base, kind: 'NEUE_STELLE_93', origin: 'FREI_GEWORDEN', previousPersonName })
        } else if (reasons.length > 0 || gradeChange || titleChanged || statusChanged) {
          findings.push({ ...base, kind: 'NEUE_STELLE_93', origin: 'GEAENDERT', previousPersonName: '' })
        }
      } else if (isVacant(old) || !isSamePerson(old.name, node.name)) {
        // Neue Person auf der Stelle: Die Besetzung selbst ist die zu prüfende Maßnahme.
        if (!isVacant(old)) {
          findings.push({ ...base, kind: 'WEGFALL', positionRemoved: false, personName: previousPersonName })
        }
        findings.push({
          ...base,
          kind: 'ZUGANG_99',
          isNewPosition: false,
          personName: node.name.trim(),
          previousPersonName,
        })
      } else {
        if (reasons.length > 0) {
          findings.push({
            ...base,
            kind: 'VERSETZUNG_99',
            reasons,
            oldManagerId: old.managerId,
            newManagerId: node.managerId,
            oldDepartment,
            newDepartment,
            oldLocation,
            newLocation,
          })
        }
        if (gradeChange) {
          findings.push({ ...base, kind: gradeChange, oldGrade: old.grade, newGrade: node.grade })
        }
        if (titleChanged || statusChanged) {
          findings.push({
            ...base,
            kind: 'STELLENAENDERUNG',
            oldTitle: old.title.trim(),
            newTitle: node.title.trim(),
            oldIsInternal: old.isInternal,
            newIsInternal: node.isInternal,
          })
        }
      }
    }

    if (node.children.length > MAX_DIRECT_REPORTS) {
      findings.push({
        nodeId: node.id,
        brRelevant: node.isBrRelevant || node.children.some((child) => child.isBrRelevant),
        kind: 'FUEHRUNGSSPANNE',
        directReports: node.children.length,
        previousDirectReports: old ? old.children.length : null,
      })
    }
  }

  for (const old of oldNodes) {
    if (!newIds.has(old.id)) {
      findings.push({
        nodeId: old.id,
        brRelevant: old.isBrRelevant,
        kind: 'WEGFALL',
        positionRemoved: true,
        personName: old.name.trim(),
      })
    }
  }

  return {
    findings,
    summary: {
      positionsOld: oldNodes.length,
      positionsNew: newNodes.length,
      brRelevantOld: oldNodes.filter((node) => node.isBrRelevant).length,
      brRelevantNew: newNodes.filter((node) => node.isBrRelevant).length,
    },
  }
}

export function groupFindingsByNode(findings: readonly DiffFinding[]): Map<string, DiffFinding[]> {
  const result = new Map<string, DiffFinding[]>()
  for (const finding of findings) {
    const list = result.get(finding.nodeId)
    if (list) list.push(finding)
    else result.set(finding.nodeId, [finding])
  }
  return result
}
