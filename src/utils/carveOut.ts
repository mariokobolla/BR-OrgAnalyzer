import type {
  CarveOutOccupancyMode,
  CarveOutPoolScope,
  EmployeeNode,
  MeetingMeta,
  PoolPerson,
  PositionOccupant,
  TomCapability,
} from '../types.ts'
import { findPersonPosition, isSamePerson } from './betrvg.ts'
import { FTE_MIN, formatFte, roundFte, sumFte } from './fte.ts'
import { ISO_DATE, fileNameSlug, todayIso } from './meetingDocument.ts'
import { getNodeOccupants, normalizeOccupancy, positionCapacityOf, setOccupants } from './occupancy.ts'
import { capabilityId, capabilityPositionSets, reverseEngineerTom } from './tom.ts'
import { effectiveDepartments, flattenTree, indexTree } from './tree.ts'
import { buildTree, type NodeRecord } from './treeEdit.ts'
import { exportToXml, type XmlBoardState, type XmlScope } from './xmlSerialization.ts'

/**
 * Übergangs-Export für einen neuen Arbeitgeber (Carve-out, Betriebsübergang § 613a BGB, Übergangsmandat § 21a BetrVG):
 * Aus dem Datenstand der Alt-Organisation entsteht ein eigener Datenstand für den neuen Arbeitgeber. Dort gibt es noch
 * kein IST (`ist` ist leer); das SOLL besteht aus den übertragenen Stellen, die Prüfpunkte (§ 93 Ausschreibung,
 * § 99 Einstellung) ergeben sich damit allein aus dem SOLL.
 *
 * Übertragen werden die im SOLL entfallenen Stellen des IST (`!sollIds.has(id)`), und zwar:
 * - standardmäßig nur die übergehenden: Stellen, denen eine Person in Pool 2 (Übergang § 613a) zugeordnet ist – über ihre
 *   bisherige Stelle, den Stelleninhaber im IST oder die gewählte Zielstelle –, und Stellen, die laut SOLL-TOM im
 *   Übergangsvolumen eines Funktionsblocks liegen (dieselbe Zuordnung der Stellen wie bei der Ableitung des SOLL);
 * - mit `includeCutPositions` alle entfallenen Stellen, auch den Netto-Abbau.
 * Die Unterstellung zwischen den übertragenen Stellen bleibt erhalten; fehlt die Führungskraft, steht die Stelle oben.
 *
 * Wer auf welcher Stelle sitzt, wählt der Export nicht willkürlich aus. Personen kommen nur aus den Pools nach
 * `poolScope` (Pool 2, beide Pools oder keiner – dann die bisherigen Stelleninhaber im IST); Personen mit Widerspruch
 * (§ 613a Abs. 6 BGB) bleiben immer beim Alt-Arbeitgeber. Die Zuordnung folgt einer festen Reihenfolge: gewählte
 * Zielstelle, bisherige Stelle der Person, zuletzt – nur wenn eindeutig – dieselbe Abteilung mit genau einer Person und
 * genau einer freien Stelle. Alles andere bleibt unzugeordnet und liegt im Pool 2 des neuen Arbeitgebers.
 */

/** Einstellungen des Übergangs-Exports. */
export interface CarveOutOptions {
  /** Auch gestrichene Stellen (Netto-Abbau) übernehmen, nicht nur die übergehenden */
  includeCutPositions: boolean
  poolScope: CarveOutPoolScope
  occupancyMode: CarveOutOccupancyMode
  /** Ziel-TOM aus dem Übergangsvolumen bzw. den übertragenen Stellen erzeugen */
  includeTom: boolean
  /** Vermerk „Übergangsmandat (§ 21a BetrVG)“ in den Sitzungsdaten setzen; Standard: ja */
  transitionMandate?: boolean
}

/** Voreinstellung: übergehende Stellen als formale Vakanzen mit den Personen aus Pool 2 als Besetzungsvorschlag. */
export const DEFAULT_CARVE_OUT_OPTIONS: CarveOutOptions = {
  includeCutPositions: false,
  poolScope: 'transferPool',
  occupancyMode: 'vacantWithSuggestion',
  includeTom: true,
  transitionMandate: true,
}

/** Bezeichnung und Erläuterung der Besetzungsvarianten für die Oberfläche, in der Reihenfolge der Auswahl. */
export const CARVE_OUT_OCCUPANCY_MODES: readonly {
  value: CarveOutOccupancyMode
  label: string
  hint: string
}[] = [
  {
    value: 'vacantWithSuggestion',
    label: 'Vakant mit Besetzungsvorschlag (Standard für das Übergangsmandat)',
    hint:
      'Die Stellen gehen als formale Vakanzen über (Ausschreibung § 93 BetrVG prüfen). Die bisherigen Personen stehen ' +
      'als Besetzungsvorschlag (§ 613a-Zuordnung) daran und lassen sich mit „Vorschlag übernehmen“ besetzen.',
  },
  {
    value: 'assigned',
    label: 'Direkt besetzt (§ 613a-Übergang)',
    hint:
      'Die Stellen gehen mit den Personen über, einschließlich Personalnummer und Teilzeitanteil. Beim neuen ' +
      'Arbeitgeber erscheinen sie als Einstellungen/Zugänge (§ 99 BetrVG).',
  },
  {
    value: 'vacantClean',
    label: 'Nur unbesetzte Planstellen (ohne Namen, für freie Ausschreibung)',
    hint: 'Die Stellen gehen ohne Namen und ohne Vorschlag über; Personen werden nicht übernommen.',
  },
]

/** Bezeichnung und Erläuterung der einbezogenen Pool-Personen für die Oberfläche. */
export const CARVE_OUT_POOL_SCOPES: readonly { value: CarveOutPoolScope; label: string; hint: string }[] = [
  {
    value: 'transferPool',
    label: 'Pool 2 (Übergang § 613a BGB)',
    hint: 'Nur Personen, für die der Übergang vorgesehen ist (Standard).',
  },
  {
    value: 'allPools',
    label: 'Pool 1 und Pool 2',
    hint: 'Auch Personen ohne Stelle in Pool 1 stehen zur Auswahl; wer widersprochen hat, bleibt beim Alt-Arbeitgeber.',
  },
  {
    value: 'none',
    label: 'Keine Pool-Personen (bisherige Stelleninhaber)',
    hint: 'Statt der Pools gelten die bisherigen Inhaber der übertragenen Stellen im IST, soweit sie im SOLL keine Stelle haben.',
  },
]

/** Kennzahlen des Übergangs-Exports. */
export interface CarveOutSummary {
  /** Übertragene Stellen */
  positions: number
  /** Kapazität der übertragenen Stellen in FTE */
  positionFte: number
  /** Stellen mit direkter Besetzung (`assigned`) */
  occupiedPositions: number
  /** Besetzungsvorschläge (`vacantWithSuggestion`) bzw. direkt besetzte Personen (`assigned`) */
  placedPersons: number
  /** Personen ohne Stelle: Sie liegen im Pool 2 des neuen Arbeitgebers */
  poolPersons: number
  /** Personen mit Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB), die nicht übernommen werden */
  objectors: number
  /** Funktionsblöcke des Ziel-TOM */
  capabilities: number
}

export interface CarveOutResult {
  /** Datenstand für den neuen Arbeitgeber: leeres IST, übertragene Stellen im SOLL, `scope.type` = `carveout` */
  state: XmlBoardState
  /** Hinweise zur Erzeugung, z. B. nicht übernommene Personen oder abweichendes Stellenvolumen */
  notes: string[]
  summary: CarveOutSummary
}

export interface CarveOutXml extends CarveOutResult {
  xml: string
  /** z. B. BR-OrgBoard_Uebergang_Reorganisation_2026-12-06.xml */
  fileName: string
}

/** Person, die für eine übertragene Stelle in Frage kommt, mit den Angaben der Zuordnung. */
interface Candidate {
  occupant: PositionOccupant
  /** Bisherige Stelle der Person */
  oldNodeId: string
  /** Bisherige Abteilung der Person */
  department: string
  /** Gewählte Zielstelle (nur Pool 2) */
  targetId?: string
  /** Die Person im Pool; fehlt bei einem bisherigen Stelleninhaber */
  pool?: PoolPerson
}

function departmentKey(department: string): string {
  return department.trim().toLowerCase()
}

function persons(count: number): string {
  return `${count} ${count === 1 ? 'Person' : 'Personen'}`
}

function positions(count: number): string {
  return `${count} ${count === 1 ? 'Stelle' : 'Stellen'}`
}

/** Die Person im Pool als Kandidat; Name, Personalnummer, Anteil und Status wie im Pool. */
function poolCandidate(person: PoolPerson): Candidate {
  return {
    occupant: {
      name: person.name,
      ...(person.personnelNumber ? { personnelNumber: person.personnelNumber } : {}),
      fte: person.fte ?? 1,
      isInternal: person.isInternal,
    },
    oldNodeId: person.oldNodeId,
    department: person.oldDepartment,
    ...(person.transfer === true && person.suggestedTargetId ? { targetId: person.suggestedTargetId } : {}),
    pool: person,
  }
}

/**
 * Person im Pool des neuen Arbeitgebers: Sie geht über (Pool 2), ohne Vorauswahl und ohne die Hinweise der
 * Alt-Organisation. Stand der Unterrichtung bleibt; eine Zielstelle bleibt, wenn es sie in den übertragenen Stellen gibt.
 */
function newEmployerPoolPerson(person: PoolPerson, exportedIds: ReadonlySet<string>): PoolPerson {
  return {
    oldNodeId: person.oldNodeId,
    name: person.name,
    ...(person.personnelNumber ? { personnelNumber: person.personnelNumber } : {}),
    oldTitle: person.oldTitle,
    oldGrade: person.oldGrade,
    oldLocation: person.oldLocation,
    oldDepartment: person.oldDepartment,
    isInternal: person.isInternal,
    ...(person.fte !== undefined ? { fte: person.fte } : {}),
    transfer: true,
    ...(person.transfer === true && person.transferConsent && person.transferConsent !== 'pending'
      ? { transferConsent: person.transferConsent }
      : {}),
    ...(person.transfer === true && person.suggestedTargetId && exportedIds.has(person.suggestedTargetId)
      ? { suggestedTargetId: person.suggestedTargetId }
      : {}),
  }
}

/** Funktionsblöcke des neuen Arbeitgebers: IST 0, das übernommene Volumen steht als Aufbau (neue Stellen, § 93 BetrVG). */
function targetCapability(source: Partial<TomCapability>, number: number, newFte: number, rationale: string): TomCapability {
  return {
    id: capabilityId(number),
    name: source.name ?? '',
    department: source.department ?? '',
    location: source.location ?? 'FRA',
    targetGrade: source.targetGrade ?? null,
    istFte: 0,
    sollKeepFte: 0,
    sollTransferFte: 0,
    sollCutFte: 0,
    sollNewFte: newFte,
    sourceNodeIds: [],
    rationale,
  }
}

/** Dateiname des Übergangs-Exports: BR-OrgBoard_Uebergang_<Titel>_<Sitzungsdatum bzw. Erstellungsdatum>.xml */
export function carveOutFileName(meta: MeetingMeta, createdAt: string = todayIso()): string {
  const date = ISO_DATE.test(meta.meetingDate) ? meta.meetingDate : createdAt
  return `BR-OrgBoard_Uebergang_${fileNameSlug(meta.title) || 'Reorganisation'}_${date}.xml`
}

/**
 * Erzeugt den Datenstand für den neuen Arbeitgeber aus dem Datenstand der Alt-Organisation, siehe Kopf der Datei. Der
 * übergebene Stand bleibt unverändert.
 */
export function extractCarveOutState(state: XmlBoardState, options: CarveOutOptions): CarveOutResult {
  const notes: string[] = []
  const istNodes = flattenTree(state.ist)
  const departments = effectiveDepartments(state.ist)
  const sollNodes = flattenTree(state.soll)
  const sollIds = new Set(sollNodes.map((node) => node.id))
  const removed = istNodes.filter((node) => !sollIds.has(node.id))

  // Personen im Pool: Wer widersprochen hat (Pool 1), bleibt beim Alt-Arbeitgeber und wird nie übernommen.
  const objectors = state.sollPool.filter((person) => person.transfer !== true && person.objected613a === true)
  const eligible = state.sollPool.filter((person) => !(person.transfer !== true && person.objected613a === true))
  const transferPersons = eligible.filter((person) => person.transfer === true)

  // Übertragene Stellen: entfallene Stellen des IST, die übergehen (Person in Pool 2 oder Übergangsvolumen im TOM) bzw.
  // – auf Wunsch – alle entfallenen Stellen.
  const tomSets = capabilityPositionSets(state.ist, state.tom)
  const linkedToPerson = (node: EmployeeNode) =>
    transferPersons.some(
      (person) =>
        person.oldNodeId === node.id ||
        person.suggestedTargetId === node.id ||
        getNodeOccupants(node).some((occupant) => isSamePerson(occupant, person)),
    )
  const exported = removed.filter(
    (node) => options.includeCutPositions || linkedToPerson(node) || tomSets.transfer.has(node.id),
  )
  const exportedIds = new Set(exported.map((node) => node.id))

  // Hierarchie: Eine übertragene Stelle hängt unter ihrer nächsten übertragenen Führungskraft, sonst steht sie oben.
  const parentOf = new Map(istNodes.map((node) => [node.id, node.managerId]))
  const exportedManager = (id: string): string | null => {
    let current = parentOf.get(id) ?? null
    while (current !== null && !exportedIds.has(current)) current = parentOf.get(current) ?? null
    return current
  }
  const records: NodeRecord[] = exported.map((node) => ({
    id: node.id,
    name: '',
    title: node.title,
    ...(node.structureRole ? { structureRole: node.structureRole } : {}),
    grade: node.grade,
    location: node.location,
    // Die wirksame Abteilung steht ausdrücklich, denn die Führungskraft kann eine andere sein als im IST.
    department: departments.get(node.id) ?? '',
    isInternal: node.isInternal,
    managerId: exportedManager(node.id),
    positionCapacity: positionCapacityOf(node),
  }))
  const built = buildTree(records)
  if (built.issues.length > 0) {
    throw new Error(`Die übertragenen Stellen sind widersprüchlich: ${built.issues.map((issue) => issue.message).join(' ')}`)
  }
  const tree = built.tree
  const treeById = indexTree(tree)

  // Personen, die für die Stellen in Frage kommen.
  const seatedInSoll = (person: Pick<PositionOccupant, 'name' | 'personnelNumber'>) =>
    sollNodes.some((node) => getNodeOccupants(node).some((occupant) => isSamePerson(occupant, person)))
  let candidates: Candidate[]
  if (options.poolScope === 'none') {
    candidates = exported.flatMap((node) =>
      getNodeOccupants(node)
        .filter((occupant) => !seatedInSoll(occupant) && !objectors.some((person) => isSamePerson(person, occupant)))
        .map(
          (occupant): Candidate => ({ occupant, oldNodeId: node.id, department: departments.get(node.id) ?? '' }),
        ),
    )
  } else {
    candidates = eligible
      .filter((person) => options.poolScope === 'allPools' || person.transfer === true)
      .map(poolCandidate)
  }
  // Dieselbe Person nur einmal.
  candidates = candidates.filter(
    (candidate, index) => candidates.findIndex((other) => isSamePerson(other.occupant, candidate.occupant)) === index,
  )

  // Zuordnung in fester Reihenfolge; jede Zuordnung verbraucht Kapazität der Stelle.
  const remaining = new Map(exported.map((node) => [node.id, positionCapacityOf(node)]))
  const placements = new Map<string, PositionOccupant[]>()
  const placed = new Set<Candidate>()
  const capped: Candidate[] = []
  const place = (candidate: Candidate, positionId: string): void => {
    const free = remaining.get(positionId) ?? 0
    const share = roundFte(Math.min(candidate.occupant.fte, free))
    if (share < FTE_MIN) return
    placements.set(positionId, [...(placements.get(positionId) ?? []), { ...candidate.occupant, fte: share }])
    remaining.set(positionId, roundFte(free - share))
    placed.add(candidate)
    if (share < candidate.occupant.fte) capped.push(candidate)
  }
  if (options.occupancyMode !== 'vacantClean') {
    // 1. gewählte Zielstelle
    for (const candidate of candidates) {
      if (candidate.targetId !== undefined && exportedIds.has(candidate.targetId)) place(candidate, candidate.targetId)
    }
    // 2. bisherige Stelle der Person
    for (const candidate of candidates) {
      if (placed.has(candidate)) continue
      const own = exportedIds.has(candidate.oldNodeId)
        ? candidate.oldNodeId
        : findPersonPosition(state.ist, candidate.occupant, candidate.oldNodeId)?.id
      if (own !== undefined && exportedIds.has(own)) place(candidate, own)
    }
    // 3. dieselbe Abteilung, aber nur eindeutig: genau eine Person ohne Stelle und genau eine Stelle mit freier Kapazität
    const unplaced = candidates.filter((candidate) => !placed.has(candidate))
    for (const key of new Set(unplaced.map((candidate) => departmentKey(candidate.department)).filter(Boolean))) {
      const people = unplaced.filter((candidate) => departmentKey(candidate.department) === key)
      const free = exported.filter(
        (node) => departmentKey(departments.get(node.id) ?? '') === key && (remaining.get(node.id) ?? 0) >= FTE_MIN,
      )
      if (people.length === 1 && free.length === 1) place(people[0], free[0].id)
    }
  }

  // Besetzung der übertragenen Stellen nach der gewählten Variante.
  let occupiedPositions = 0
  let placedPersons = 0
  for (const [positionId, occupants] of placements) {
    const node = treeById.get(positionId)
    if (!node) continue
    occupiedPositions++
    placedPersons += occupants.length
    if (options.occupancyMode === 'assigned') setOccupants(node, occupants)
    else {
      node.suggestedOccupants = occupants
      normalizeOccupancy(node)
    }
  }

  // Personen ohne Stelle liegen im Pool 2 des neuen Arbeitgebers; ohne Namen (vacantClean) gibt es keinen Pool.
  const sollPool =
    options.occupancyMode === 'vacantClean'
      ? []
      : candidates
          .filter((candidate) => !placed.has(candidate) && candidate.pool !== undefined)
          .map((candidate) => newEmployerPoolPerson(candidate.pool!, exportedIds))

  // Ziel-TOM: das Übergangsvolumen der Funktionsblöcke (bzw. mit Netto-Abbau) als Aufbau beim neuen Arbeitgeber,
  // ersatzweise die übertragenen Stellen selbst.
  const positionFte = sumFte(exported.map(positionCapacityOf))
  let tom: TomCapability[] = []
  if (options.includeTom) {
    const volume = (capability: TomCapability) =>
      sumFte([capability.sollTransferFte, options.includeCutPositions ? capability.sollCutFte : 0])
    const planned = state.tom.filter((capability) => volume(capability) > 0)
    if (planned.length > 0) {
      tom = planned.map((capability, index) =>
        targetCapability(
          capability,
          index + 1,
          volume(capability),
          `Übernommen aus „${capability.name || capability.id}“ (${capability.id}) der Alt-Organisation: ` +
            `${formatFte(capability.sollTransferFte)} FTE Übergang (§ 613a BGB)` +
            `${options.includeCutPositions && capability.sollCutFte > 0 ? `, ${formatFte(capability.sollCutFte)} FTE Abbau` : ''}.` +
            `${capability.rationale.trim() === '' ? '' : ` ${capability.rationale.trim()}`}`,
        ),
      )
      const plannedFte = sumFte(tom.map((capability) => capability.sollNewFte))
      if (exported.length > 0 && plannedFte !== positionFte) {
        notes.push(
          `Das Übergangsvolumen im TOM (${formatFte(plannedFte)} FTE) weicht vom Volumen der übertragenen Stellen ` +
            `(${formatFte(positionFte)} FTE) ab: Das TOM und die Stellen bitte abgleichen.`,
        )
      }
    } else if (tree.length > 0) {
      tom = reverseEngineerTom(tree).map((capability, index) =>
        targetCapability(
          capability,
          index + 1,
          capability.istFte,
          'Übergehende Stellen laut Alt-Organisation (aus den übertragenen Stellen abgeleitet).',
        ),
      )
    }
  }

  // Hinweise
  if (exported.length === 0) {
    notes.push(
      removed.length === 0
        ? 'Im SOLL ist keine Stelle des IST entfallen: Es gibt nichts zu übertragen. Im TOM-Designer „In SOLL-Organisation & ' +
            'Pool überführen“ ausführen oder Stellen im SOLL streichen.'
        : `Keine der ${positions(removed.length)}, die im SOLL entfallen, ist dem Übergang zugeordnet (Person in Pool 2, ` +
            'Zielstelle oder Übergangsvolumen im TOM). Personen in Pool 2 verschieben oder „Auch gestrichene Stellen ' +
            'übernehmen“ wählen.',
    )
  }
  if (objectors.length > 0) {
    notes.push(
      objectors.length === 1
        ? '1 Person mit Widerspruch (§ 613a Abs. 6 BGB) wird nicht übernommen: Die Person bleibt beim Alt-Arbeitgeber (Pool 1).'
        : `${objectors.length} Personen mit Widerspruch (§ 613a Abs. 6 BGB) werden nicht übernommen: ` +
            'Sie bleiben beim Alt-Arbeitgeber (Pool 1).',
    )
  }
  if (options.occupancyMode === 'vacantClean' && candidates.length > 0) {
    notes.push(`Ohne Namen exportiert: ${persons(candidates.length)} aus der Alt-Organisation bleiben unberücksichtigt.`)
  }
  if (capped.length > 0) {
    notes.push(
      `Der Anteil von ${capped.map((candidate) => candidate.occupant.name || candidate.occupant.personnelNumber).join(', ')} ` +
        'ist auf die Kapazität der Stelle begrenzt.',
    )
  }
  const lostTargets = transferPersons.filter(
    (person) => person.suggestedTargetId && !exportedIds.has(person.suggestedTargetId),
  )
  if (lostTargets.length > 0) {
    notes.push(
      `Die Zielstelle von ${persons(lostTargets.length)} in Pool 2 ist keine übertragene Stelle (sie besteht im SOLL ` +
        'fort oder wurde nicht übernommen): Die Zuordnung steht aus.',
    )
  }
  if (sollPool.length > 0) {
    notes.push(
      `${persons(sollPool.length)} konnte${sollPool.length === 1 ? '' : 'n'} keiner Stelle eindeutig zugeordnet werden ` +
        'und liegt im Pool 2 des neuen Arbeitgebers; die Zuordnung steht aus.',
    )
  }
  if (options.includeTom && tom.length === 0) {
    notes.push('Es ist kein Ziel-TOM entstanden: Weder Übergangsvolumen im TOM noch übertragene Stellen.')
  }

  const { transitionMandate: _mandate, hearingReceivedDate: _received, hearingComplete: _complete, ...baseMeta } = state.meta
  const scope: XmlScope = {
    type: 'carveout',
    occupancyMode: options.occupancyMode,
    poolScope: options.poolScope,
    ...(options.includeCutPositions ? { includeCutPositions: true } : {}),
  }
  return {
    state: {
      // Die Frist nach § 99 Abs. 3 BetrVG gehört zum Verfahren beim bisherigen Arbeitgeber und geht nicht mit über.
      meta: options.transitionMandate === false ? baseMeta : { ...baseMeta, transitionMandate: true },
      ist: [],
      soll: tree,
      sollPool,
      tom,
      scope,
    },
    notes,
    summary: {
      positions: exported.length,
      positionFte,
      occupiedPositions,
      placedPersons,
      poolPersons: sollPool.length,
      objectors: objectors.length,
      capabilities: tom.length,
    },
  }
}

/** Erzeugt den Datenstand (siehe `extractCarveOutState`) als XML-Datei samt Dateiname. */
export function extractCarveOutXml(
  state: XmlBoardState,
  options: CarveOutOptions,
  extra: { createdAt?: string } = {},
): CarveOutXml {
  const createdAt = extra.createdAt ?? todayIso()
  const result = extractCarveOutState(state, options)
  return {
    ...result,
    xml: exportToXml(result.state, { createdAt }),
    fileName: carveOutFileName(result.state.meta, createdAt),
  }
}
