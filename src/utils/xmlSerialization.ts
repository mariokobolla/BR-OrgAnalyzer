import type {
  BrDecision,
  CarveOutOccupancyMode,
  CarveOutPoolScope,
  EmployeeNode,
  MeetingMeta,
  OrgTree,
  PoolPerson,
  PositionOccupant,
  TomCapability,
  TransferConsent,
} from '../types.ts'
import { isValidIsoDate, isVacant, normalizeLocation } from './betrvg.ts'
import { readDecision, type DecidedStatus, type DecisionMap } from './decisions.ts'
import { FTE_MAX, FTE_MIN, formatFte, isValidFte, normalizeFte, roundFte } from './fte.ts'
import { EMPTY_META, ISO_DATE, fileNameSlug, todayIso } from './meetingDocument.ts'
import { hasOccupantIdentity } from './occupancy.ts'
import { TRANSFER_CONSENT_VALUES } from './pool.ts'
import { STRUCTURE_ROLES, parseStructureRole } from './structureRole.ts'
import { buildTree, type NodeRecord } from './treeEdit.ts'

/**
 * Lokale Speicherung des gesamten Datenstands als XML: Sitzungsdaten, IST- und SOLL-Organisation, Mitarbeiter-Pool und
 * TOM in einer Datei. Gelesen und geschrieben wird über die eingebauten Browser-Schnittstellen `DOMParser`,
 * `XMLSerializer` und `document.implementation`: Die DOM-Schnittstellen maskieren Sonderzeichen selbst, Inhalte werden
 * nie als Text zusammengesetzt. Es werden keine Daten übertragen.
 *
 * ```xml
 * <brOrgBoard formatVersion="2" createdAt="2026-12-06">
 *   <meta><titel/><fachbereich/><sitzungsdatum/><top/></meta>
 *   <scope type="partial" rootId="P010" anchorParentId="P001" department="Zahlungsverkehr"/>
 *   <istOrg><node id="P001" …><node id="P002" …/></node></istOrg>
 *   <tom><capability id="CAP01" …><source id="P002"/><rationale>…</rationale></capability></tom>
 *   <sollOrg>…</sollOrg>
 *   <sollPool><poolPerson id="P003" …/></sollPool>
 *   <decisions><decision key="VERSETZUNG_99|P003|carla test" status="rejected" reasons="3,5"><note>…</note></decision></decisions>
 * </brOrgBoard>
 * ```
 *
 * `scope` ist optional und kennzeichnet einen Teilstand (siehe xmlMerge.ts): `type="partial"` mit der Wurzel des
 * herausgeschnittenen Teilbaums (`rootId`), ihrer Führungskraft im Gesamtstand (`anchorParentId`, fehlt bei einer Wurzel der
 * obersten Ebene) und ihrer wirksamen Abteilung. Ohne `scope` (und bei `type="full"`) enthält die Datei den Gesamtstand.
 * `type="carveout"` kennzeichnet den Übergangs-Export für einen neuen Arbeitgeber (siehe carveOut.ts): leeres IST, die
 * übertragenen Stellen im SOLL, dazu `occupancyMode`, `poolScope` und `includeCutPositions` als Angaben zur Erzeugung.
 * Ältere Dateien kennen das Element nicht; Programme, die es nicht kennen, überlesen es und öffnen den Teilstand wie
 * einen eigenen Datenstand.
 *
 * Die Unterstellung ergibt sich aus der Schachtelung der `node`-Elemente. Optionale Angaben stehen nur, wenn sie gesetzt
 * sind (Personalnummer, Strukturrolle, Stellenanteil unter 1,0, Stellenkapazität, Hinweis, Übergang, Zustimmung,
 * Widerspruch, Zielstelle, Übergangsmandat, Eingang der Unterrichtung nach § 99 Abs. 3 BetrVG und der Vermerk einer
 * unvollständigen Unterrichtung). Teilen sich mehrere Personen eine Stelle (n:1), stehen sie als
 * `<occupant name="…" fte="0.6" …/>` unter dem `node`; bei einer Person bleibt das kompakte Format. Besetzungsvorschläge
 * (§ 613a-Zuordnung) einer vakanten Stelle stehen als `<suggestedOccupant …/>` unter dem `node`. Ältere Dateien ohne
 * `tom` oder `sollPool` öffnen mit leerem TOM bzw. Pool.
 *
 * `decisions` (optional, nur mit gefassten Beschlüssen) hält die Beschlüsse des Betriebsrats zu den § 99-Maßnahmen (siehe
 * decisions.ts): `status` = approved, rejected oder postponed, `reasons` die Verweigerungsgründe nach § 99 Abs. 2 Nr. 1
 * bis 6, `extensionUntil` das Fristdatum einer Vertagung. Teil- und Übergangs-Exporte tragen keine Beschlüsse.
 */

/** Version des XML-Formats (die Markdown-Vorlage trägt ihre eigene `format_version`). */
export const XML_FORMAT_VERSION = 2

const ROOT = 'brOrgBoard'

/**
 * Umfang einer XML-Datei: der Gesamtstand, ein Teilstand (Teilbaum mit zugehörigen Funktionsblöcken und Pool-Personen),
 * der sich später in den Gesamtstand zurückführen lässt (`planXmlMerge` in xmlMerge.ts), oder ein Übergangs-Export für
 * einen neuen Arbeitgeber (`extractCarveOutState` in carveOut.ts). Ohne Angabe gilt der Gesamtstand.
 */
export interface XmlScope {
  type: 'full' | 'partial' | 'carveout'
  /** Wurzel des Teilbaums; nur bei `partial` */
  rootId?: string
  /** Führungskraft der Wurzel im Gesamtstand (der Anker); fehlt bei einer Wurzel der obersten Ebene */
  anchorParentId?: string
  /** Wirksame Abteilung der Wurzel; ordnet Funktionsblöcke ohne Stellen zu */
  department?: string
  /** Nur bei `carveout`: Besetzung der übertragenen Stellen */
  occupancyMode?: CarveOutOccupancyMode
  /** Nur bei `carveout`: einbezogene Pool-Personen */
  poolScope?: CarveOutPoolScope
  /** Nur bei `carveout`: auch gestrichene (nicht übergehende) Stellen wurden übernommen */
  includeCutPositions?: boolean
}

/** Der gesamte Datenstand einer Sitzung. */
export interface XmlBoardState {
  meta: MeetingMeta
  ist: OrgTree
  soll: OrgTree
  sollPool: readonly PoolPerson[]
  tom: readonly TomCapability[]
  /** Beschlüsse des Betriebsrats zu den § 99-Maßnahmen; fehlt, wenn die Datei keine `decisions` enthält */
  decisions?: DecisionMap
  /** Teilstand: nur gesetzt, wenn die Datei ein `scope`-Element enthält */
  scope?: XmlScope
}

/** Dateiname: BR-OrgBoard_<Titel>_<Sitzungsdatum bzw. Erstellungsdatum>.xml */
export function xmlFileName(meta: MeetingMeta, createdAt: string = todayIso()): string {
  const date = ISO_DATE.test(meta.meetingDate) ? meta.meetingDate : createdAt
  return `BR-OrgBoard_${fileNameSlug(meta.title) || 'Reorganisation'}_${date}.xml`
}

// ---------------------------------------------------------------------------------------------------------------------
// Export

type Attributes = Record<string, string | number | boolean | null | undefined>

/** Entfernt Zeichen, die XML 1.0 nicht kennt (Steuerzeichen außer Tabulator und Zeilenumbruch, einzelne Surrogate). */
function xmlText(value: string): string {
  let result = ''
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0
    const legal =
      code === 0x9 ||
      code === 0xa ||
      code === 0xd ||
      (code >= 0x20 && code <= 0xd7ff) ||
      (code >= 0xe000 && code <= 0xfffd) ||
      (code >= 0x10000 && code <= 0x10ffff)
    if (legal) result += char
  }
  return result
}

/** Einzeiliger Attributwert: Zeilenumbrüche würde ein XML-Leser zu Leerzeichen vereinheitlichen. */
function oneLine(value: string): string {
  return value.replace(/\s*\r?\n\s*/g, ' ')
}

function element(doc: XMLDocument, name: string, attributes: Attributes = {}, text?: string): Element {
  const created = doc.createElement(name)
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined || value === null || value === '') continue
    created.setAttribute(key, oneLine(xmlText(String(value))))
  }
  if (text !== undefined) created.appendChild(doc.createTextNode(xmlText(text)))
  return created
}

function occupantElement(doc: XMLDocument, tag: 'occupant' | 'suggestedOccupant', person: PositionOccupant): Element {
  return element(doc, tag, {
    personnelNumber: person.personnelNumber,
    name: person.name,
    fte: person.fte,
    isInternal: person.isInternal,
  })
}

function nodeElement(doc: XMLDocument, node: EmployeeNode): Element {
  const created = element(doc, 'node', {
    id: node.id,
    personnelNumber: node.personnelNumber,
    name: node.name,
    title: node.title,
    grade: node.grade,
    location: node.location,
    department: node.department,
    isInternal: node.isInternal,
    fte: node.fte,
    positionCapacity: node.positionCapacity,
    structureRole: node.structureRole,
  })
  // Mehrere Personen auf einer Stelle (n:1): je eine Besetzung; bei einer Person bleibt das kompakte Format.
  for (const person of node.occupants ?? []) created.appendChild(occupantElement(doc, 'occupant', person))
  // Besetzungsvorschläge (§ 613a-Zuordnung) stehen nur an Stellen, die einen haben.
  for (const person of node.suggestedOccupants ?? []) created.appendChild(occupantElement(doc, 'suggestedOccupant', person))
  for (const child of node.children) created.appendChild(nodeElement(doc, child))
  return created
}

function orgElement(doc: XMLDocument, name: string, tree: OrgTree): Element {
  const section = element(doc, name)
  for (const node of tree) section.appendChild(nodeElement(doc, node))
  return section
}

function poolElement(doc: XMLDocument, pool: readonly PoolPerson[]): Element {
  const section = element(doc, 'sollPool')
  for (const person of pool) {
    section.appendChild(
      element(doc, 'poolPerson', {
        id: person.oldNodeId,
        personnelNumber: person.personnelNumber,
        name: person.name,
        oldTitle: person.oldTitle,
        oldGrade: person.oldGrade,
        oldLocation: person.oldLocation,
        oldDepartment: person.oldDepartment,
        isInternal: person.isInternal,
        fte: person.fte,
        note: person.note,
        transfer: person.transfer ? true : undefined,
        // „pending“ ist der Standard und steht nicht in der Datei.
        transferConsent: person.transferConsent === 'pending' ? undefined : person.transferConsent,
        objected613a: person.objected613a ? true : undefined,
        suggestedTargetId: person.suggestedTargetId,
      }),
    )
  }
  return section
}

function tomElement(doc: XMLDocument, capabilities: readonly TomCapability[]): Element {
  const section = element(doc, 'tom')
  for (const capability of capabilities) {
    const created = element(doc, 'capability', {
      id: capability.id,
      name: capability.name,
      department: capability.department,
      location: capability.location,
      targetGrade: capability.targetGrade,
      istFte: capability.istFte,
      sollKeepFte: capability.sollKeepFte,
      sollTransferFte: capability.sollTransferFte,
      sollCutFte: capability.sollCutFte,
      sollNewFte: capability.sollNewFte,
    })
    for (const id of capability.sourceNodeIds) created.appendChild(element(doc, 'source', { id }))
    // Die Begründung kann mehrzeilig sein und steht deshalb als Text, nicht als Attribut.
    if (capability.rationale.trim() !== '') created.appendChild(element(doc, 'rationale', {}, capability.rationale))
    section.appendChild(created)
  }
  return section
}

function scopeElement(doc: XMLDocument, scope: XmlScope): Element {
  return element(doc, 'scope', {
    type: scope.type,
    rootId: scope.rootId,
    anchorParentId: scope.anchorParentId,
    department: scope.department,
    occupancyMode: scope.occupancyMode,
    poolScope: scope.poolScope,
    includeCutPositions: scope.includeCutPositions ? true : undefined,
  })
}

/** Beschlüsse des Betriebsrats zu den § 99-Maßnahmen; der Schlüssel stammt aus `decisionKey`, „offen“ steht nicht in der Datei. */
function decisionsElement(doc: XMLDocument, decisions: DecisionMap): Element {
  const section = element(doc, 'decisions')
  const decided = Object.entries(decisions)
    .filter(([, decision]) => decision.status !== 'open')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  for (const [key, decision] of decided) {
    const created = element(doc, 'decision', {
      key,
      status: decision.status,
      reasons: decision.reasonNos && decision.reasonNos.length > 0 ? decision.reasonNos.join(',') : undefined,
      extensionUntil: decision.extensionUntil,
    })
    // Die Anmerkung kann mehrzeilig sein und steht deshalb als Text, nicht als Attribut.
    const note = decision.note?.trim() ?? ''
    if (note !== '') created.appendChild(element(doc, 'note', {}, note))
    section.appendChild(created)
  }
  return section
}

/** Rückt die Elemente ein, damit die Datei lesbar bleibt; Elemente mit Text (z. B. `titel`) bleiben unverändert. */
function indent(doc: XMLDocument, parent: Element, depth: number): void {
  const children = Array.from(parent.children)
  if (children.length === 0) return
  for (const child of children) {
    parent.insertBefore(doc.createTextNode(`\n${'  '.repeat(depth + 1)}`), child)
    indent(doc, child, depth + 1)
  }
  parent.appendChild(doc.createTextNode(`\n${'  '.repeat(depth)}`))
}

/** Erzeugt die XML-Datei zum gesamten Datenstand: Sitzungsdaten, IST, TOM, SOLL und Mitarbeiter-Pool (bei einem Teilstand mit `scope`). */
export function exportToXml(state: XmlBoardState, options: { createdAt?: string } = {}): string {
  const doc = document.implementation.createDocument(null, ROOT, null)
  const root = doc.documentElement
  root.setAttribute('formatVersion', String(XML_FORMAT_VERSION))
  root.setAttribute('createdAt', options.createdAt ?? todayIso())

  const meta = element(doc, 'meta')
  meta.appendChild(element(doc, 'titel', {}, state.meta.title))
  meta.appendChild(element(doc, 'fachbereich', {}, state.meta.division))
  meta.appendChild(element(doc, 'sitzungsdatum', {}, state.meta.meetingDate))
  meta.appendChild(element(doc, 'top', {}, state.meta.agendaItem))
  // Nur beim Übergangsmandat (§ 21a BetrVG): Dateien ohne dieses Element bleiben unverändert.
  if (state.meta.transitionMandate) meta.appendChild(element(doc, 'uebergangsmandat', {}, 'true'))
  // Ebenso die Frist nach § 99 Abs. 3 BetrVG: nur mit Eingang der Unterrichtung bzw. bei unvollständiger Unterrichtung.
  if (state.meta.hearingReceivedDate && isValidIsoDate(state.meta.hearingReceivedDate)) {
    meta.appendChild(element(doc, 'eingangUnterrichtung', {}, state.meta.hearingReceivedDate))
  }
  if (state.meta.hearingComplete === false) meta.appendChild(element(doc, 'unterrichtungVollstaendig', {}, 'false'))

  root.appendChild(meta)
  if (state.scope) root.appendChild(scopeElement(doc, state.scope))
  root.appendChild(orgElement(doc, 'istOrg', state.ist))
  root.appendChild(tomElement(doc, state.tom))
  root.appendChild(orgElement(doc, 'sollOrg', state.soll))
  root.appendChild(poolElement(doc, state.sollPool))
  // Nur mit gefassten Beschlüssen: Dateien ohne Beschlüsse bleiben unverändert.
  if (state.decisions && Object.values(state.decisions).some((decision) => decision.status !== 'open')) {
    root.appendChild(decisionsElement(doc, state.decisions))
  }
  indent(doc, root, 0)

  const body = new XMLSerializer().serializeToString(doc).replace(/^<\?xml[^>]*\?>\s*/, '')
  return `<?xml version="1.0" encoding="UTF-8"?>\n${body}\n`
}

// ---------------------------------------------------------------------------------------------------------------------
// Import

const MAX_FTE_AMOUNT = 1_000_000

function childElements(parent: Element, name: string): Element[] {
  return Array.from(parent.children).filter((child) => child.localName === name)
}

function attribute(item: Element, name: string): string {
  return (item.getAttribute(name) ?? '').trim()
}

function childText(parent: Element, name: string): string {
  return (childElements(parent, name)[0]?.textContent ?? '').trim()
}

function readGrade(value: string, where: string, name: string): number | null {
  if (value === '') return null
  if (!/^\d{1,3}$/.test(value)) throw new Error(`${where}: „${name}“ muss eine ganze Zahl oder leer sein.`)
  return Number(value)
}

function readBoolean(value: string, fallback: boolean, where: string, name: string): boolean {
  if (value === '') return fallback
  if (value === 'true' || value === '1') return true
  if (value === 'false' || value === '0') return false
  throw new Error(`${where}: „${name}“ muss true oder false sein.`)
}

/** Stellenanteil einer Stelle oder Person; Vollzeit und fehlende Angabe ergeben `undefined`. */
function readFte(value: string, where: string): number | undefined {
  if (value === '') return undefined
  const number = /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : Number.NaN
  if (!isValidFte(number)) {
    throw new Error(`${where}: „fte“ muss eine Zahl von ${formatFte(FTE_MIN)} bis ${formatFte(FTE_MAX)} sein.`)
  }
  return normalizeFte(number)
}

/** Ausdrücklicher Anteil von 0,1 bis 1,0, auch 1,0; `fallback` bei fehlender Angabe. */
function readShare(value: string, where: string, name: string, fallback?: number): number | undefined {
  if (value === '') return fallback
  const number = /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : Number.NaN
  if (!isValidFte(number)) {
    throw new Error(`${where}: „${name}“ muss eine Zahl von ${formatFte(FTE_MIN)} bis ${formatFte(FTE_MAX)} sein.`)
  }
  return roundFte(number)
}

/** Besetzungen einer Stelle (n:1) bzw. ihre Besetzungsvorschläge; ältere Dateien kennen sie nicht (`undefined`). */
function readOccupants(
  item: Element,
  where: string,
  tag: 'occupant' | 'suggestedOccupant' = 'occupant',
): PositionOccupant[] | undefined {
  const occupants = childElements(item, tag)
  if (occupants.length === 0) return undefined
  return occupants.map((occupant, index): PositionOccupant => {
    const label = `${where}, ${tag === 'occupant' ? 'Besetzung' : 'Besetzungsvorschlag'} ${index + 1}`
    const name = attribute(occupant, 'name')
    const personnelNumber = attribute(occupant, 'personnelNumber')
    if (!hasOccupantIdentity({ name, personnelNumber })) throw new Error(`${label}: Name oder Personalnummer fehlt.`)
    return {
      name,
      ...(personnelNumber === '' ? {} : { personnelNumber }),
      fte: readShare(attribute(occupant, 'fte'), label, 'fte', FTE_MAX)!,
      isInternal: readBoolean(attribute(occupant, 'isInternal'), true, label, 'isInternal'),
    }
  })
}

/** Stellenvolumen eines Funktionsblocks: 0 oder mehr, auf zwei Nachkommastellen gerundet; fehlende Angabe = 0. */
function readAmount(value: string, where: string, name: string): number {
  if (value === '') return 0
  const number = /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : Number.NaN
  if (!Number.isFinite(number) || number > MAX_FTE_AMOUNT) {
    throw new Error(`${where}: „${name}“ muss eine Zahl von 0 bis ${MAX_FTE_AMOUNT} sein (z. B. 2.5).`)
  }
  return roundFte(number)
}

function readOrg(section: Element | undefined, key: string): OrgTree {
  if (!section) throw new Error(`In der XML-Datei fehlt der Abschnitt „${key}“.`)
  const records: NodeRecord[] = []
  const walk = (parent: Element, managerId: string | null) => {
    for (const item of childElements(parent, 'node')) {
      const where = `Abschnitt „${key}“, Stelle ${records.length + 1}`
      const id = attribute(item, 'id')
      if (id === '') throw new Error(`${where}: Das Attribut „id“ fehlt.`)
      const role = parseStructureRole(attribute(item, 'structureRole'))
      if (role === undefined) {
        throw new Error(`${where}: „structureRole“ muss leer oder eine der Rollen ${STRUCTURE_ROLES.join(', ')} sein.`)
      }
      const fte = readFte(attribute(item, 'fte'), where)
      const positionCapacity = readShare(attribute(item, 'positionCapacity'), where, 'positionCapacity')
      const occupants = readOccupants(item, where)
      const suggestedOccupants = readOccupants(item, where, 'suggestedOccupant')
      const personnelNumber = attribute(item, 'personnelNumber')
      records.push({
        id,
        name: attribute(item, 'name'),
        ...(personnelNumber === '' ? {} : { personnelNumber }),
        title: attribute(item, 'title'),
        ...(role === null ? {} : { structureRole: role }),
        ...(fte === undefined ? {} : { fte }),
        ...(positionCapacity === undefined ? {} : { positionCapacity }),
        ...(occupants === undefined ? {} : { occupants }),
        ...(suggestedOccupants === undefined ? {} : { suggestedOccupants }),
        grade: readGrade(attribute(item, 'grade'), where, 'grade'),
        location: attribute(item, 'location'),
        department: attribute(item, 'department'),
        isInternal: readBoolean(attribute(item, 'isInternal'), true, where, 'isInternal'),
        managerId,
      })
      walk(item, id)
    }
  }
  walk(section, null)

  const { tree, issues } = buildTree(records)
  if (issues.length > 0) {
    const details = issues.map((issue) => `Stelle ${issue.index + 1}: ${issue.message}`).join(' ')
    throw new Error(`Abschnitt „${key}“ ist fehlerhaft. ${details}`)
  }
  return tree
}

function readPool(section: Element | undefined): PoolPerson[] {
  if (!section) return []
  return childElements(section, 'poolPerson').map((item, index): PoolPerson => {
    const where = `Abschnitt „sollPool“, Person ${index + 1}`
    const name = attribute(item, 'name')
    const personnelNumber = attribute(item, 'personnelNumber')
    if (isVacant({ name, personnelNumber })) throw new Error(`${where}: Name oder Personalnummer fehlt.`)
    const fte = readFte(attribute(item, 'fte'), where)
    const note = attribute(item, 'note')
    const transfer = readBoolean(attribute(item, 'transfer'), false, where, 'transfer')
    const consent = attribute(item, 'transferConsent')
    if (consent !== '' && !TRANSFER_CONSENT_VALUES.includes(consent as TransferConsent)) {
      throw new Error(`${where}: „transferConsent“ muss ${TRANSFER_CONSENT_VALUES.join(', ')} oder leer sein.`)
    }
    const objected = readBoolean(attribute(item, 'objected613a'), false, where, 'objected613a')
    const suggestedTargetId = attribute(item, 'suggestedTargetId')
    return {
      oldNodeId: attribute(item, 'id'),
      name,
      ...(personnelNumber === '' ? {} : { personnelNumber }),
      oldTitle: attribute(item, 'oldTitle'),
      oldGrade: readGrade(attribute(item, 'oldGrade'), where, 'oldGrade'),
      oldLocation: normalizeLocation(attribute(item, 'oldLocation')),
      oldDepartment: attribute(item, 'oldDepartment'),
      isInternal: readBoolean(attribute(item, 'isInternal'), true, where, 'isInternal'),
      ...(fte === undefined ? {} : { fte }),
      ...(note === '' ? {} : { note }),
      // Zustimmung und Zielstelle gehören zu Pool 2, ein Widerspruch (§ 613a Abs. 6 BGB) zu Pool 1.
      ...(transfer ? { transfer: true } : {}),
      ...(transfer && consent !== '' && consent !== 'pending' ? { transferConsent: consent as TransferConsent } : {}),
      ...(!transfer && objected ? { objected613a: true } : {}),
      ...(transfer && suggestedTargetId !== '' ? { suggestedTargetId } : {}),
    }
  })
}

function readTom(section: Element | undefined): TomCapability[] {
  if (!section) return []
  const ids = new Set<string>()
  return childElements(section, 'capability').map((item, index): TomCapability => {
    const where = `Abschnitt „tom“, Funktionsblock ${index + 1}`
    const id = attribute(item, 'id')
    if (id === '') throw new Error(`${where}: Das Attribut „id“ fehlt.`)
    if (ids.has(id)) throw new Error(`${where}: Kennung „${id}“ ist doppelt vergeben.`)
    ids.add(id)
    const amount = (name: string) => readAmount(attribute(item, name), where, name)
    return {
      id,
      name: attribute(item, 'name'),
      department: attribute(item, 'department'),
      location: normalizeLocation(attribute(item, 'location')),
      targetGrade: readGrade(attribute(item, 'targetGrade'), where, 'targetGrade'),
      istFte: amount('istFte'),
      sollKeepFte: amount('sollKeepFte'),
      sollTransferFte: amount('sollTransferFte'),
      sollCutFte: amount('sollCutFte'),
      sollNewFte: amount('sollNewFte'),
      sourceNodeIds: childElements(item, 'source')
        .map((source) => attribute(source, 'id'))
        .filter((sourceId) => sourceId !== ''),
      rationale: childText(item, 'rationale'),
    }
  })
}

function readMeta(section: Element | undefined): MeetingMeta {
  if (!section) return { ...EMPTY_META }
  const date = childText(section, 'sitzungsdatum')
  const mandate = childText(section, 'uebergangsmandat')
  const hearingReceived = childText(section, 'eingangUnterrichtung')
  const hearingComplete = childText(section, 'unterrichtungVollstaendig')
  return {
    title: childText(section, 'titel'),
    division: childText(section, 'fachbereich'),
    meetingDate: ISO_DATE.test(date) ? date : '',
    agendaItem: childText(section, 'top'),
    ...(mandate === 'true' || mandate === '1' ? { transitionMandate: true } : {}),
    ...(isValidIsoDate(hearingReceived) ? { hearingReceivedDate: hearingReceived } : {}),
    ...(hearingComplete === 'false' || hearingComplete === '0' ? { hearingComplete: false } : {}),
  }
}

const XML_DECISION_STATUSES: readonly DecidedStatus[] = ['approved', 'rejected', 'postponed']

/** Liest die optionalen Beschlüsse; ältere Dateien ohne `decisions` haben keine (`undefined`). */
function readDecisions(section: Element | undefined): DecisionMap | undefined {
  if (!section) return undefined
  const decisions = new Map<string, BrDecision>()
  childElements(section, 'decision').forEach((item, index) => {
    const where = `Abschnitt „decisions“, Beschluss ${index + 1}`
    const key = attribute(item, 'key')
    if (key === '') throw new Error(`${where}: „key“ fehlt.`)
    if (decisions.has(key)) throw new Error(`${where}: Schlüssel „${key}“ ist doppelt vergeben.`)
    const reasons = attribute(item, 'reasons')
    decisions.set(
      key,
      readDecision(
        {
          status: attribute(item, 'status'),
          reasons: reasons === '' ? [] : reasons.split(','),
          extensionUntil: attribute(item, 'extensionUntil'),
          note: childText(item, 'note'),
        },
        where,
        (word) => XML_DECISION_STATUSES.find((status) => status === word),
        'approved, rejected oder postponed',
      ),
    )
  })
  return decisions.size > 0 ? Object.fromEntries(decisions) : undefined
}

const CARVE_OUT_OCCUPANCY_MODES: readonly CarveOutOccupancyMode[] = ['assigned', 'vacantWithSuggestion', 'vacantClean']
const CARVE_OUT_POOL_SCOPES: readonly CarveOutPoolScope[] = ['transferPool', 'allPools', 'none']

/** Umfang der Datei; ohne `scope` (ältere Dateien) gibt es keine Angabe und der Gesamtstand gilt. */
function readScope(section: Element | undefined): XmlScope | undefined {
  if (!section) return undefined
  const type = attribute(section, 'type') || 'full'
  if (type !== 'full' && type !== 'partial' && type !== 'carveout') {
    throw new Error('Abschnitt „scope“: „type“ muss full, partial oder carveout sein.')
  }
  if (type === 'full') return { type: 'full' }
  if (type === 'carveout') {
    const occupancyMode = attribute(section, 'occupancyMode')
    const poolScope = attribute(section, 'poolScope')
    if (occupancyMode !== '' && !CARVE_OUT_OCCUPANCY_MODES.includes(occupancyMode as CarveOutOccupancyMode)) {
      throw new Error(`Abschnitt „scope“: „occupancyMode“ muss ${CARVE_OUT_OCCUPANCY_MODES.join(', ')} oder leer sein.`)
    }
    if (poolScope !== '' && !CARVE_OUT_POOL_SCOPES.includes(poolScope as CarveOutPoolScope)) {
      throw new Error(`Abschnitt „scope“: „poolScope“ muss ${CARVE_OUT_POOL_SCOPES.join(', ')} oder leer sein.`)
    }
    const includeCutPositions = readBoolean(
      attribute(section, 'includeCutPositions'),
      false,
      'Abschnitt „scope“',
      'includeCutPositions',
    )
    return {
      type: 'carveout',
      ...(occupancyMode === '' ? {} : { occupancyMode: occupancyMode as CarveOutOccupancyMode }),
      ...(poolScope === '' ? {} : { poolScope: poolScope as CarveOutPoolScope }),
      ...(includeCutPositions ? { includeCutPositions: true } : {}),
    }
  }
  const rootId = attribute(section, 'rootId')
  if (rootId === '') throw new Error('Abschnitt „scope“: Bei type="partial" fehlt das Attribut „rootId“.')
  const anchorParentId = attribute(section, 'anchorParentId')
  const department = attribute(section, 'department')
  return {
    type: 'partial',
    rootId,
    ...(anchorParentId === '' ? {} : { anchorParentId }),
    ...(department === '' ? {} : { department }),
  }
}

/** Liest eine mit `exportToXml` erzeugte Datei wieder ein. Wirft einen Error mit deutscher Meldung. */
export function importFromXml(xml: string): XmlBoardState {
  const text = xml.replace(/^\uFEFF/, '')
  if (text.trim() === '') throw new Error('Die XML-Datei ist leer.')
  // Entitäten und externe Definitionen kennt das Format nicht; sie abzulehnen schließt Entitätsbomben aus.
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) {
    throw new Error('Die XML-Datei enthält eine DOCTYPE- oder ENTITY-Deklaration. Das Format erlaubt sie nicht.')
  }

  const doc = new DOMParser().parseFromString(text, 'application/xml')
  const failure = doc.getElementsByTagName('parsererror')[0]
  if (failure) {
    // Die Standardtexte der Browser (Chromium) rahmen die eigentliche Fehlerstelle nur ein.
    const detail = (failure.textContent ?? '')
      .replace(/This page contains the following errors:/i, '')
      .replace(/Below is a rendering of the page up to the first error\./i, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 200)
    throw new Error(`Die Datei ist kein gültiges XML${detail === '' ? '.' : `: ${detail}`}`)
  }

  const root = doc.documentElement
  if (!root || root.localName !== ROOT) {
    throw new Error(
      `Das Wurzelelement muss „${ROOT}“ heißen${root ? ` (gefunden: „${root.localName}“)` : ''}. ` +
        'Bitte eine mit BR-OrgBoard erzeugte XML-Datei wählen.',
    )
  }
  const version = root.getAttribute('formatVersion')
  if (version !== null && (!/^\d+$/.test(version.trim()) || Number(version) < 1 || Number(version) > XML_FORMAT_VERSION)) {
    throw new Error(
      `Das Dateiformat „${version}“ wird nicht unterstützt (unterstützt: 1 bis ${XML_FORMAT_VERSION}). ` +
        'Bitte BR-OrgBoard aktualisieren oder die Datei neu erzeugen.',
    )
  }

  const section = (name: string) => childElements(root, name)[0]
  const scope = readScope(section('scope'))
  const decisions = readDecisions(section('decisions'))
  return {
    meta: readMeta(section('meta')),
    ist: readOrg(section('istOrg'), 'istOrg'),
    soll: readOrg(section('sollOrg'), 'sollOrg'),
    sollPool: readPool(section('sollPool')),
    tom: readTom(section('tom')),
    ...(decisions === undefined ? {} : { decisions }),
    ...(scope ? { scope } : {}),
  }
}
