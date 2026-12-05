import type {
  DiffFinding,
  DiffResult,
  EmployeeNode,
  ExternalStaffFinding,
  FindingKind,
  OrgTree,
  RegradeFinding,
  TransferReason,
} from '../types.ts'
import { effectiveDepartments, flattenTree } from './tree.ts'

/**
 * Standorte, für die der Betriebsrat Frankfurt zuständig ist (Wahlausschreiben 2026).
 * Alle anderen Kürzel (z. B. SBR, PAR, TUN, EXT) begründen keine Zuständigkeit.
 */
export const BR_LOCATIONS: readonly string[] = ['FRA', 'DUS', 'HAM', 'ESS', 'HAN', 'MUE', 'BRE', 'ROT']

/**
 * Standort der Service-Gesellschaft (OBS). Stellen dort gehören nicht in das Organigramm der Bank SE und
 * liegen nicht in der Zuständigkeit des Betriebsrats Frankfurt; siehe `analyzeObsConflicts` in governance.ts.
 */
export const OBS_LOCATION = 'SBR'

/** Klarnamen bekannter Standorte für Oberfläche und Beschlussvorlage. */
export const LOCATION_LABELS: Readonly<Record<string, string>> = {
  FRA: 'Frankfurt am Main',
  DUS: 'Düsseldorf',
  HAM: 'Hamburg',
  ESS: 'Essen',
  HAN: 'Hannover',
  MUE: 'Münster',
  BRE: 'Bremen',
  ROT: 'Rottweil',
  SBR: 'Saarbrücken',
  PAR: 'Paris',
  TUN: 'Tunis',
  EXT: 'Extern',
}

/** Eine Führungsspanne ist kritisch, wenn sie diese Zahl direkter Mitarbeitender überschreitet. */
export const MAX_DIRECT_REPORTS = 8

/**
 * Orientierungswert für Personalabbau als Betriebsänderung (§ 111 Satz 3 Nr. 1 BetrVG): Die Rechtsprechung
 * legt dafür die Zahlen aus § 17 Abs. 1 KSchG zugrunde – in Betrieben mit 21 bis 59 Arbeitnehmern mehr als 5,
 * mit 60 bis 499 Arbeitnehmern 10 % oder mehr als 25, ab 500 Arbeitnehmern mindestens 30 (bei mehr als 600
 * Arbeitnehmern zusätzlich 5 % der Belegschaft). Der Standardwert gilt für einen Betrieb ab 500 Beschäftigten und
 * ist an die tatsächliche Betriebsgröße anzupassen.
 */
export const STAFF_REDUCTION_THRESHOLD = 30

/** Maßnahmen, die der Zustimmung des Betriebsrats nach § 99 BetrVG bedürfen. */
export const CONSENT_KINDS: readonly FindingKind[] = [
  'VERSETZUNG_99',
  'HOEHERGRUPPIERUNG',
  'RUECKGRUPPIERUNG',
  'EINGRUPPIERUNG',
  'ZUGANG_99',
]

/** Vergleichsform eines Standortnamens: klein, Umlaute umschrieben, Satzzeichen als Leerzeichen („Frankfurt a. M.“ → „frankfurt a m“). */
function locationKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Weitere gebräuchliche Schreibweisen je Kürzel; die Klarnamen aus LOCATION_LABELS gelten ohnehin. */
const LOCATION_SPELLINGS: Readonly<Record<string, readonly string[]>> = {
  FRA: ['Frankfurt a. M.', 'Frankfurt Main', 'FFM'],
  DUS: ['Dusseldorf'],
  HAN: ['Hanover'],
  MUE: ['Munster'],
  SBR: ['Saarbrucken'],
  EXT: ['External'],
}

/** Klarname bzw. Schreibweise (in Vergleichsform) → Kürzel; der erste Wortteil eines Klarnamens genügt („Frankfurt“). */
const LOCATION_BY_NAME: ReadonlyMap<string, string> = new Map(
  Object.entries(LOCATION_LABELS).flatMap(([code, label]): [string, string][] => [
    [locationKey(label), code],
    [locationKey(label.split(/\s+/)[0]), code],
    ...(LOCATION_SPELLINGS[code] ?? []).map((spelling): [string, string] => [locationKey(spelling), code]),
  ]),
)

/** Standort in der Form des Kürzels: Klarnamen wie „Frankfurt“ oder „Düsseldorf“ werden zu „FRA“ bzw. „DUS“. */
export function normalizeLocation(location: string): string {
  return LOCATION_BY_NAME.get(locationKey(location)) ?? location.trim().toUpperCase()
}

/** Das Kürzel steht in LOCATION_LABELS. Andere Standorte sind zulässig, begründen aber keine BR-Zuständigkeit. */
export function isKnownLocation(location: string): boolean {
  return Object.hasOwn(LOCATION_LABELS, normalizeLocation(location))
}

/** Standort im Zuständigkeitsbereich des Betriebsrats, siehe BR_LOCATIONS. */
export function isBrLocation(location: string): boolean {
  return BR_LOCATIONS.includes(normalizeLocation(location))
}

/** Standort der Service-Gesellschaft (OBS, Saarbrücken), siehe OBS_LOCATION. */
export function isObsLocation(location: string): boolean {
  return normalizeLocation(location) === OBS_LOCATION
}

/** Kennzeichnungen im Namensfeld, die eine unbesetzte Stelle ausdrücken. */
const VACANCY_MARKER = /^(vakant|vacant|unbesetzt|offen|n\.?\s?n\.?|tbd|-|–)$/i

/** Ausdrückliche Vakanz-Kennzeichnung wie „vakant“ oder „N.N.“ (ein leerer Name zählt nicht dazu). */
export function isVacancyMarker(name: string): boolean {
  return VACANCY_MARKER.test(name.trim())
}

/** Name leer oder ausdrückliche Vakanz-Kennzeichnung. */
export function isVacantName(name: string): boolean {
  return name.trim() === '' || isVacancyMarker(name)
}

/** Personalnummer in der Form, in der sie verglichen wird: ohne Leerraum, ohne Unterscheidung der Schreibweise. */
export function normalizePersonnelNumber(value: string | undefined): string {
  return (value ?? '').trim().toUpperCase()
}

/**
 * Eine Stelle ist vakant, wenn niemand auf ihr geführt wird: Der Name trägt eine Vakanz-Kennzeichnung
 * („vakant“, „N.N.“ …), oder Name und Personalnummer fehlen. Eine Personalnummer allein belegt die Stelle
 * (z. B. bei anonymisierten Namen), ein Name ohne Personalnummer ebenso (Personalnummern sind optional).
 */
export function isVacant(node: Pick<EmployeeNode, 'name' | 'personnelNumber'>): boolean {
  if (isVacancyMarker(node.name)) return true
  return node.name.trim() === '' && normalizePersonnelNumber(node.personnelNumber) === ''
}

/** Name der Person für Oberfläche und Beschlussvorlage; ohne Namen die Personalnummer, bei Vakanz leer. */
export function displayName(node: Pick<EmployeeNode, 'name' | 'personnelNumber'>): string {
  if (isVacant(node)) return ''
  return node.name.trim() || (node.personnelNumber ?? '').trim()
}

function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('de')
}

/** Gruppiert Stellen nach einem Schlüssel; Stellen mit leerem Schlüssel entfallen. */
function groupBy(nodes: readonly EmployeeNode[], key: (node: EmployeeNode) => string): Map<string, EmployeeNode[]> {
  const groups = new Map<string, EmployeeNode[]>()
  for (const node of nodes) {
    const value = key(node)
    if (value === '') continue
    const group = groups.get(value)
    if (group) group.push(node)
    else groups.set(value, [node])
  }
  return groups
}

/** Zwei Personalnummern widersprechen sich nur, wenn beide gepflegt sind und sich unterscheiden. */
function numbersCompatible(a: EmployeeNode, b: EmployeeNode): boolean {
  const left = normalizePersonnelNumber(a.personnelNumber)
  const right = normalizePersonnelNumber(b.personnelNumber)
  return left === '' || right === '' || left === right
}

/**
 * Ordnet die Personen im SOLL den Stellen zu, auf denen sie im IST standen (Schlüssel: Stellen-ID im SOLL).
 * Die Zuordnung erfolgt in dieser Reihenfolge:
 * 1. Personalnummer, sofern sie im IST und im SOLL genau einmal vorkommt;
 * 2. normalisierter Name, sofern er unter den übrigen Personen in beiden Ständen genau einmal vorkommt und sich
 *    die Personalnummern nicht widersprechen (gleicher Name mit anderer Personalnummer ist eine andere Person);
 * 3. Stellen-ID: dieselbe Stelle mit demselben Namen, wenn der Name nicht eindeutig ist.
 * Personen ohne Zuordnung sind Zugänge bzw. – im IST – Abgänge.
 */
function matchPersons(oldNodes: readonly EmployeeNode[], newNodes: readonly EmployeeNode[]): Map<string, EmployeeNode> {
  const pairs = new Map<string, EmployeeNode>()
  const takenOld = new Set<string>()
  const pair = (node: EmployeeNode, old: EmployeeNode) => {
    pairs.set(node.id, old)
    takenOld.add(old.id)
  }
  const number = (node: EmployeeNode) => normalizePersonnelNumber(node.personnelNumber)
  const name = (node: EmployeeNode) => nameKey(node.name)
  const oldPeople = oldNodes.filter((node) => !isVacant(node))
  const newPeople = newNodes.filter((node) => !isVacant(node))

  const oldByNumber = groupBy(oldPeople, number)
  for (const [key, news] of groupBy(newPeople, number)) {
    const olds = oldByNumber.get(key)
    if (news.length === 1 && olds?.length === 1) pair(news[0], olds[0])
  }

  const freeOld = oldPeople.filter((node) => !takenOld.has(node.id))
  const freeNew = newPeople.filter((node) => !pairs.has(node.id))
  const oldByName = groupBy(freeOld, name)
  for (const [key, news] of groupBy(freeNew, name)) {
    const olds = oldByName.get(key)
    if (news.length === 1 && olds?.length === 1 && numbersCompatible(news[0], olds[0])) pair(news[0], olds[0])
  }

  const oldById = new Map(oldNodes.map((node) => [node.id, node]))
  for (const node of freeNew) {
    const old = oldById.get(node.id)
    if (pairs.has(node.id) || !old || takenOld.has(old.id) || isVacant(old)) continue
    if (name(node) !== '' && name(node) === name(old) && numbersCompatible(node, old)) pair(node, old)
  }
  return pairs
}

function classifyGradeChange(oldGrade: number | null, newGrade: number | null): RegradeFinding['kind'] | null {
  if (oldGrade === newGrade) return null
  if (oldGrade === null || newGrade === null) return 'EINGRUPPIERUNG'
  return newGrade > oldGrade ? 'HOEHERGRUPPIERUNG' : 'RUECKGRUPPIERUNG'
}

/** Anlass der Fremdpersonal-Meldung für eine extern besetzte Stelle im SOLL; null, wenn nichts zu melden ist. */
function externalStaffOrigin(
  person: EmployeeNode | undefined,
  position: EmployeeNode | undefined,
  previousOccupant: EmployeeNode | undefined,
): ExternalStaffFinding['origin'] | null {
  // Dieselbe Person: nur der Wechsel von intern zu extern ist neu, bleibende Externe bleiben ohne Meldung.
  if (person) return person.isInternal ? 'STATUSWECHSEL' : null
  if (!position) return 'NEU'
  if (!previousOccupant) return 'VAKANZ_BESETZT'
  return previousOccupant.isInternal ? 'EIGENPERSONAL_ERSETZT' : 'EXTERNE_ERSETZT'
}

/**
 * Vergleicht IST (`oldTree`) und SOLL (`newTree`) und liefert alle Prüfpunkte für den Betriebsrat.
 * Stellen werden über ihre ID zugeordnet, Personen über Personalnummer, ersatzweise Name, zuletzt Stellen-ID
 * (siehe `matchPersons`). Dadurch ist ein Wechsel auf eine andere Stelle eine Versetzung und keine
 * Kombination aus Wegfall und Zugang.
 *
 * Erkannt werden:
 * - Versetzung (§ 99 BetrVG): Wechsel von Führungskraft, Abteilung oder Standort bei gleicher Person
 *   sowie der Wechsel einer Person auf eine andere Stelle (Grund `STELLEN_WECHSEL`)
 * - Höher-/Rückgruppierung (§ 99 BetrVG): Vergleich der Grades, bei Stellenwechsel alte gegen neue Stelle
 * - Unbesetzte Stellen (§ 93 BetrVG): neu geschaffen, frei geworden oder als Vakanz verändert
 * - Kritische Führungsspannen: mehr als MAX_DIRECT_REPORTS direkte Mitarbeitende
 * - Zugänge (§ 99 BetrVG), Wegfall von Stellen/Besetzungen und geänderte Stellenbezeichnungen
 * - Fremdpersonal (§ 92, § 80 Abs. 2 BetrVG): extern besetzte Stellen, die neu hinzukommen, Eigenpersonal ersetzen
 *   oder deren Person bisher intern geführt wurde
 *
 * Die Ergebnisse sind Prüfhinweise. Ob im Einzelfall tatsächlich eine Versetzung
 * i. S. d. § 95 Abs. 3 BetrVG vorliegt, muss der Betriebsrat rechtlich würdigen.
 */
export function analyzeDiff(oldTree: OrgTree, newTree: OrgTree): DiffResult {
  const oldNodes = flattenTree(oldTree)
  const newNodes = flattenTree(newTree)
  const oldById = new Map(oldNodes.map((node) => [node.id, node]))
  const newById = new Map(newNodes.map((node) => [node.id, node]))
  const oldDepartments = effectiveDepartments(oldTree)
  const newDepartments = effectiveDepartments(newTree)
  const findings: DiffFinding[] = []

  // Stelle einer Person im IST je Stelle im SOLL und – umgekehrt – Stelle im SOLL je Stelle im IST
  const previousPosition = matchPersons(oldNodes, newNodes)
  const nextPosition = new Map<string, EmployeeNode>()
  for (const [newId, old] of previousPosition) nextPosition.set(old.id, newById.get(newId)!)

  /** Unterschiede zwischen einer Stelle im IST und einer im SOLL – auch beim Stellenwechsel einer Person. */
  const compare = (old: EmployeeNode, node: EmployeeNode) => {
    const oldDepartment = oldDepartments.get(old.id) ?? ''
    const newDepartment = newDepartments.get(node.id) ?? ''
    const oldLocation = normalizeLocation(old.location)
    const newLocation = normalizeLocation(node.location)
    const reasons: TransferReason[] = []
    if (old.managerId !== node.managerId) reasons.push('MANAGER_WECHSEL')
    if (oldDepartment !== newDepartment) reasons.push('ABTEILUNGS_WECHSEL')
    if (oldLocation !== newLocation) reasons.push('STANDORT_WECHSEL')
    return {
      reasons,
      oldDepartment,
      newDepartment,
      oldLocation,
      newLocation,
      gradeChange: classifyGradeChange(old.grade, node.grade),
      titleChanged: old.title.trim() !== node.title.trim(),
      statusChanged: old.isInternal !== node.isInternal,
    }
  }

  for (const node of newNodes) {
    const position = oldById.get(node.id)
    const person = previousPosition.get(node.id)
    const base = { nodeId: node.id, brRelevant: node.isBrRelevant || (position?.isBrRelevant ?? false) }
    // Bisherige Besetzung der Stelle; ihr Weggang ist nur dann ein Wegfall, wenn sie nicht anderswo weitergeführt wird.
    const previousOccupant = position && !isVacant(position) ? position : undefined
    const occupantMovesOn = previousOccupant ? nextPosition.get(previousOccupant.id) : undefined

    if (isVacant(node)) {
      // Ohne Stelleninhaber/in gibt es keine personelle Einzelmaßnahme, wohl aber eine zu besetzende Stelle.
      if (!position) {
        findings.push({ ...base, kind: 'NEUE_STELLE_93', origin: 'NEU', previousPersonName: '' })
      } else if (previousOccupant) {
        const previousPersonName = displayName(previousOccupant)
        if (!occupantMovesOn) {
          findings.push({ ...base, kind: 'WEGFALL', positionRemoved: false, personName: previousPersonName })
        }
        findings.push({
          ...base,
          kind: 'NEUE_STELLE_93',
          origin: 'FREI_GEWORDEN',
          previousPersonName,
          ...(occupantMovesOn ? { movedToNodeId: occupantMovesOn.id } : {}),
        })
      } else {
        const change = compare(position, node)
        if (change.reasons.length > 0 || change.gradeChange || change.titleChanged || change.statusChanged) {
          findings.push({ ...base, kind: 'NEUE_STELLE_93', origin: 'GEAENDERT', previousPersonName: '' })
        }
      }
    } else if (person && person === position) {
      const change = compare(person, node)
      if (change.reasons.length > 0) {
        findings.push({
          ...base,
          kind: 'VERSETZUNG_99',
          reasons: change.reasons,
          oldManagerId: person.managerId,
          newManagerId: node.managerId,
          oldDepartment: change.oldDepartment,
          newDepartment: change.newDepartment,
          oldLocation: change.oldLocation,
          newLocation: change.newLocation,
        })
      }
      if (change.gradeChange) {
        findings.push({ ...base, kind: change.gradeChange, oldGrade: person.grade, newGrade: node.grade })
      }
      if (change.titleChanged || change.statusChanged) {
        findings.push({
          ...base,
          kind: 'STELLENAENDERUNG',
          oldTitle: person.title.trim(),
          newTitle: node.title.trim(),
          oldIsInternal: person.isInternal,
          newIsInternal: node.isInternal,
        })
      }
    } else {
      // Andere oder neue Person auf der Stelle: Die Besetzung selbst ist die zu prüfende Maßnahme.
      if (previousOccupant && !occupantMovesOn) {
        findings.push({ ...base, kind: 'WEGFALL', positionRemoved: false, personName: displayName(previousOccupant) })
      }
      if (person) {
        // Die Person stand im IST auf einer anderen Stelle: Stellenwechsel statt Wegfall und Zugang.
        const change = compare(person, node)
        const moveBase = { nodeId: node.id, brRelevant: node.isBrRelevant || person.isBrRelevant }
        findings.push({
          ...moveBase,
          kind: 'VERSETZUNG_99',
          reasons: ['STELLEN_WECHSEL', ...change.reasons],
          fromNodeId: person.id,
          oldManagerId: person.managerId,
          newManagerId: node.managerId,
          oldDepartment: change.oldDepartment,
          newDepartment: change.newDepartment,
          oldLocation: change.oldLocation,
          newLocation: change.newLocation,
        })
        if (change.gradeChange) {
          findings.push({ ...moveBase, kind: change.gradeChange, oldGrade: person.grade, newGrade: node.grade })
        }
      } else {
        findings.push({
          ...base,
          kind: 'ZUGANG_99',
          isNewPosition: !position,
          personName: displayName(node),
          previousPersonName: previousOccupant ? displayName(previousOccupant) : '',
        })
      }
    }

    // Fremdpersonal: externe Besetzung, die neu hinzukommt, Eigenpersonal ersetzt oder bisher intern geführt wurde.
    // Vakante externe Stellen und bleibende Externe sind kein Anlass.
    const origin = !isVacant(node) && !node.isInternal ? externalStaffOrigin(person, position, previousOccupant) : null
    if (origin) {
      findings.push({
        nodeId: node.id,
        brRelevant: base.brRelevant || (person?.isBrRelevant ?? false),
        kind: 'FREMDPERSONAL_92',
        origin,
        personName: displayName(node),
        previousPersonName: !person && previousOccupant ? displayName(previousOccupant) : '',
      })
    }

    if (node.children.length > MAX_DIRECT_REPORTS) {
      findings.push({
        nodeId: node.id,
        brRelevant: node.isBrRelevant || node.children.some((child) => child.isBrRelevant),
        kind: 'FUEHRUNGSSPANNE',
        directReports: node.children.length,
        previousDirectReports: position ? position.children.length : null,
      })
    }
  }

  for (const old of oldNodes) {
    if (newById.has(old.id)) continue
    const movesOn = nextPosition.get(old.id)
    findings.push({
      nodeId: old.id,
      brRelevant: old.isBrRelevant,
      kind: 'WEGFALL',
      positionRemoved: true,
      personName: displayName(old),
      ...(movesOn ? { movedToNodeId: movesOn.id } : {}),
    })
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

/**
 * Verbleibsanfrage: Eigenpersonal, dessen Stelle oder Besetzung im SOLL entfällt, ohne dass es auf einer anderen
 * Stelle weitergeführt wird. Bekannte Externe zählen nicht, weil sie nicht in einem Arbeitsverhältnis zum
 * Arbeitgeber stehen.
 * @param oldById Stellen des IST-Zustands; bei „Besetzung entfällt“ steht dort die bisherige Besetzung der Stelle
 */
export function isStaffReduction(finding: DiffFinding, oldById: ReadonlyMap<string, EmployeeNode>): boolean {
  return (
    finding.kind === 'WEGFALL' &&
    finding.personName !== '' &&
    finding.movedToNodeId === undefined &&
    oldById.get(finding.nodeId)?.isInternal !== false
  )
}

/**
 * Zähler der Verbleibsanfragen im Zuständigkeitsbereich des Betriebsrats, zu vergleichen mit dem Orientierungswert
 * `STAFF_REDUCTION_THRESHOLD` für Personalabbau als Betriebsänderung (§ 111 BetrVG).
 */
export function countStaffReduction(findings: readonly DiffFinding[], oldTree: OrgTree): number {
  const oldById = new Map(flattenTree(oldTree).map((node) => [node.id, node]))
  return findings.filter((finding) => finding.brRelevant && isStaffReduction(finding, oldById)).length
}
