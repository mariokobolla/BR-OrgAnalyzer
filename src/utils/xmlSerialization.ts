import type {
  BrDecision,
  CarveOutOccupancyMode,
  CarveOutPoolScope,
  Departure,
  DepartureReason,
  EmployeeNode,
  MeetingMeta,
  OrgTree,
  PerimeterStatus,
  PoolPerson,
  PositionOccupant,
  RestructuringScenario,
  ScenarioAuthor,
  StageGate,
  TomCapability,
  TransferConsent,
  UnitTag,
  UnitTags,
} from '../types.ts'
import { isValidIsoDate, isVacant, normalizeLocation } from './betrvg.ts'
import { readDecision, type DecidedStatus, type DecisionMap } from './decisions.ts'
import { FTE_MAX, FTE_MIN, formatFte, isValidFte, normalizeFte, roundFte } from './fte.ts'
import { EMPTY_META, ISO_DATE, fileNameSlug, todayIso } from './meetingDocument.ts'
import { hasOccupantIdentity } from './occupancy.ts'
import { PERIMETER_STATUSES, STAGE_GATES } from './perimeter.ts'
import { TRANSFER_CONSENT_VALUES } from './pool.ts'
import { STRUCTURE_ROLES, parseStructureRole } from './structureRole.ts'
import { buildTree, type NodeRecord } from './treeEdit.ts'
import { DEFAULT_TSA_MONTHS, demandOf, tsaFteOf } from './tsa.ts'
import { MAX_FILE_TSA_MONTHS, ownTsaMonths, usesTsaFields } from './tsaFields.ts'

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
 * sind (Personalnummer, Strukturrolle, Kennzeichnung als Stelle leitender Angestellter `isExecutive`, Stellenanteil unter
 * 1,0, Stellenkapazität, Hinweis, Übergang, Stand des Übergangs, Zugang der Unterrichtung nach § 613a Abs. 5 BGB
 * (`transferNoticeDate`, ein ungültiges Datum wird überlesen), Widerspruch, Zielstelle, Übergangsmandat, Eingang der
 * Unterrichtung nach § 99 Abs. 3 BetrVG und der Vermerk einer
 * unvollständigen Unterrichtung). Teilen sich mehrere Personen eine Stelle (n:1), stehen sie als
 * `<occupant name="…" fte="0.6" …/>` unter dem `node`; bei einer Person bleibt das kompakte Format. Besetzungsvorschläge
 * (§ 613a-Zuordnung) einer vakanten Stelle stehen als `<suggestedOccupant …/>` unter dem `node`. Ältere Dateien ohne
 * `tom` oder `sollPool` öffnen mit leerem TOM bzw. Pool.
 *
 * `decisions` (optional, nur mit gefassten Beschlüssen) hält die Beschlüsse des Betriebsrats zu den § 99-Maßnahmen (siehe
 * decisions.ts): `status` = approved, rejected oder postponed, `reasons` die Verweigerungsgründe nach § 99 Abs. 2 Nr. 1
 * bis 6, `extensionUntil` das Fristdatum einer Vertagung. Teil- und Übergangs-Exporte tragen keine Beschlüsse.
 *
 * Version 3 (Restrukturierungs-Cockpit) ergänzt ausschließlich optionale Angaben, die nur in der Datei stehen, wenn es sie
 * gibt: Eine Datei ohne sie trägt weiter `formatVersion="2"` und bleibt byteweise wie bisher (`xmlFormatVersionFor`). Alle
 * Versionen von 1 bis 3 lassen sich lesen.
 *
 * ```xml
 * <brOrgBoard formatVersion="3" createdAt="2026-12-06">
 *   <meta>… <stichtag/><wahlvorstandBestellt/><uebergangsmandatVerlaengert/></meta>
 *   <tom><capability id="CAP01" … tsaFte="2" tsaDurationMonths="24" operationalDemandFte="3"/></tom>
 *   …
 *   <perimeter><unit id="P010" status="carveout" stage="2"/></perimeter>
 *   <scenarios active="br_alternative">
 *     <scenario id="br_alternative" name="…" author="works_council" createdAt="2026-12-06" tsaMonths="36" targetTransferRatio="0.4">
 *       <description>…</description><tom>…</tom>
 *     </scenario>
 *   </scenarios>
 *   <departures><departure oldNodeId="P003" name="…" personnelNumber="…" fte="0.5" reason="retirement"><note>…</note></departure></departures>
 *   <entity id="BUYER" name="Käufer-Niederlassung" role="acquirer"><meta/><istOrg/><tom/><sollOrg/><sollPool/><decisions/></entity>
 * </brOrgBoard>
 * ```
 *
 * Die Funktionsblöcke tragen optional `tsaFte` (für den Übergangsdienstleistungsvertrag gebundene FTE), `tsaDurationMonths`
 * und `operationalDemandFte` (Mindestbedarf). `meta` kennt zusätzlich den Stichtag des Betriebsübergangs (`stichtag`) und
 * die Vermerke „Wahlvorstand bestellt“ und „Übergangsmandat verlängert“. `perimeter` hält Triage (`status` = retained,
 * carveout oder hybrid) und Reifegrad (`stage` 1 bis 4) je Einheit, `scenarios` die Szenarien (`author` = management oder
 * works_council) mit eigenem TOM, `departures` das geordnete Ausscheiden (`reason` = retirement, partial_retirement,
 * termination_agreement, resignation oder other). `entity` ist die Käufer-Niederlassung als vollständiger zweiter Datenstand
 * (höchstens einer) mit denselben Abschnitten wie das Wurzelelement.
 */

/** Höchste lesbare Version des XML-Formats (die Markdown-Vorlage trägt ihre eigene `format_version`). */
export const XML_FORMAT_VERSION = 3

/** Version einer Datei ohne Angaben der Version 3: Sie wird wie bisher geschrieben. */
export const XML_BASE_FORMAT_VERSION = 2

const ROOT = 'brOrgBoard'

/** Kennung und Rolle des Abschnitts `entity`: die Käufer-Niederlassung als aufnehmender Arbeitgeber. */
const ENTITY_ID = 'BUYER'
const ENTITY_ROLE = 'acquirer'

const SCENARIO_AUTHORS: readonly ScenarioAuthor[] = ['management', 'works_council']
const DEPARTURE_REASONS: readonly DepartureReason[] = [
  'retirement',
  'partial_retirement',
  'termination_agreement',
  'resignation',
  'other',
]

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

/**
 * Datenstand der Käufer-Niederlassung (zweite Gesellschaft des bilateralen Modells) in der Datei: ein vollständiges Board mit
 * eigenen Sitzungsdaten, IST, SOLL, Mitarbeiter-Pool, TOM und Beschlüssen. `name` ist die Bezeichnung der Gesellschaft.
 */
export interface XmlEntityState {
  name?: string
  meta: MeetingMeta
  ist: OrgTree
  soll: OrgTree
  sollPool: readonly PoolPerson[]
  tom: readonly TomCapability[]
  /** Beschlüsse des Betriebsrats bei der Käufer-Niederlassung; fehlt, wenn es keine gibt */
  decisions?: DecisionMap
}

/**
 * Der gesamte Datenstand einer Sitzung. Die Angaben ab `unitTags` gehören zur Version 3 des Formats und fehlen, wenn die
 * Datei sie nicht enthält (ältere Dateien bleiben unverändert).
 */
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
  /** Perimeter-Triage und Reifegrad je Einheit; fehlt, wenn die Datei kein `perimeter` mit Angaben enthält */
  unitTags?: UnitTags
  /** Restrukturierungsszenarien; fehlt, wenn die Datei kein `scenarios` mit Szenarien enthält */
  scenarios?: readonly RestructuringScenario[]
  /** Kennung des aktiven Szenarios (Attribut `active` von `scenarios`) */
  activeScenarioId?: string
  /** Geordnet ausgeschiedene Personen; fehlt, wenn die Datei kein `departures` mit Einträgen enthält */
  departures?: readonly Departure[]
  /** Käufer-Niederlassung (Abschnitt `entity`); fehlt, wenn die Datei keine enthält */
  buyer?: XmlEntityState
}

/** Dateiname: BR-OrgBoard_<Titel>_<Sitzungsdatum bzw. Erstellungsdatum>.xml */
export function xmlFileName(meta: MeetingMeta, createdAt: string = todayIso()): string {
  const date = ISO_DATE.test(meta.meetingDate) ? meta.meetingDate : createdAt
  return `BR-OrgBoard_${fileNameSlug(meta.title) || 'Reorganisation'}_${date}.xml`
}

/** Triage bzw. Reifegrad eines Eintrags, sofern der Wert bekannt ist (nur solche Werte schreibt und liest das Format). */
const perimeterOf = (tag: UnitTag): PerimeterStatus | undefined =>
  tag.perimeter !== undefined && PERIMETER_STATUSES.includes(tag.perimeter) ? tag.perimeter : undefined
const stageOf = (tag: UnitTag): StageGate | undefined =>
  tag.stage !== undefined && STAGE_GATES.includes(tag.stage) ? tag.stage : undefined

/** Einträge von `unitTags`, die etwas aussagen (Triage oder Reifegrad), nach Kennung sortiert; leere Einträge entfallen. */
function unitTagEntries(tags: UnitTags | undefined): [string, UnitTag][] {
  if (!tags) return []
  return Object.entries(tags)
    .filter(([id, tag]) => id !== '' && (perimeterOf(tag) !== undefined || stageOf(tag) !== undefined))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
}

/**
 * Version, mit der `exportToXml` den Datenstand schreibt: 3 nur, wenn er Angaben nutzt, die erst Version 3 kennt (TSA bzw.
 * Mindestbedarf in einem Funktionsblock, Szenarien, Perimeter, Ausscheiden, Käufer-Niederlassung, Stichtag und Vermerke zum
 * Übergangsmandat), sonst 2: Die Datei bleibt dann byteweise wie bisher und lässt sich auch mit älteren Ständen öffnen.
 */
export function xmlFormatVersionFor(state: XmlBoardState): number {
  const { meta } = state
  const usesVersion3 =
    (meta.transferDate !== undefined && isValidIsoDate(meta.transferDate)) ||
    meta.electionCommitteeAppointed === true ||
    meta.mandateExtended === true ||
    state.tom.some(usesTsaFields) ||
    (state.scenarios?.length ?? 0) > 0 ||
    unitTagEntries(state.unitTags).length > 0 ||
    (state.departures?.length ?? 0) > 0 ||
    state.buyer !== undefined
  return usesVersion3 ? XML_FORMAT_VERSION : XML_BASE_FORMAT_VERSION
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
    // Stelle einer/eines leitenden Angestellten (§ 5 Abs. 3 BetrVG): nur, wenn gekennzeichnet.
    isExecutive: node.isExecutive ? true : undefined,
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
        transferNoticeDate: person.transfer && person.transferNoticeDate ? person.transferNoticeDate : undefined,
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
    const tsaFte = tsaFteOf(capability)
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
      // TSA und Mindestbedarf (Version 3) stehen nur, wenn sie erfasst sind: Dateien ohne sie bleiben unverändert.
      tsaFte: tsaFte > 0 ? tsaFte : undefined,
      tsaDurationMonths: ownTsaMonths(capability),
      operationalDemandFte: demandOf(capability),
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

/** Sitzungsdaten; die optionalen Angaben stehen nur, wenn sie gesetzt sind: Dateien ohne sie bleiben unverändert. */
function metaElement(doc: XMLDocument, meta: MeetingMeta): Element {
  const created = element(doc, 'meta')
  created.appendChild(element(doc, 'titel', {}, meta.title))
  created.appendChild(element(doc, 'fachbereich', {}, meta.division))
  created.appendChild(element(doc, 'sitzungsdatum', {}, meta.meetingDate))
  created.appendChild(element(doc, 'top', {}, meta.agendaItem))
  // Nur beim Übergangsmandat (§ 21a BetrVG): Dateien ohne dieses Element bleiben unverändert.
  if (meta.transitionMandate) created.appendChild(element(doc, 'uebergangsmandat', {}, 'true'))
  // Ebenso die Frist nach § 99 Abs. 3 BetrVG: nur mit Eingang der Unterrichtung bzw. bei unvollständiger Unterrichtung.
  if (meta.hearingReceivedDate && isValidIsoDate(meta.hearingReceivedDate)) {
    created.appendChild(element(doc, 'eingangUnterrichtung', {}, meta.hearingReceivedDate))
  }
  if (meta.hearingComplete === false) created.appendChild(element(doc, 'unterrichtungVollstaendig', {}, 'false'))
  // Version 3: Stichtag des Betriebsübergangs und die Vermerke zum Übergangsmandat.
  if (meta.transferDate && isValidIsoDate(meta.transferDate)) {
    created.appendChild(element(doc, 'stichtag', {}, meta.transferDate))
  }
  if (meta.electionCommitteeAppointed) created.appendChild(element(doc, 'wahlvorstandBestellt', {}, 'true'))
  if (meta.mandateExtended) created.appendChild(element(doc, 'uebergangsmandatVerlaengert', {}, 'true'))
  return created
}

/** Die Abschnitte eines Datenstands in fester Reihenfolge; Wurzelelement und Käufer-Niederlassung schreiben sie gleich. */
function appendBoardSections(
  doc: XMLDocument,
  parent: Element,
  board: Pick<XmlBoardState, 'meta' | 'ist' | 'soll' | 'sollPool' | 'tom' | 'decisions'>,
  scope?: XmlScope,
): void {
  parent.appendChild(metaElement(doc, board.meta))
  if (scope) parent.appendChild(scopeElement(doc, scope))
  parent.appendChild(orgElement(doc, 'istOrg', board.ist))
  parent.appendChild(tomElement(doc, board.tom))
  parent.appendChild(orgElement(doc, 'sollOrg', board.soll))
  parent.appendChild(poolElement(doc, board.sollPool))
  // Nur mit gefassten Beschlüssen: Dateien ohne Beschlüsse bleiben unverändert.
  if (board.decisions && Object.values(board.decisions).some((decision) => decision.status !== 'open')) {
    parent.appendChild(decisionsElement(doc, board.decisions))
  }
}

/** Triage und Reifegrad je Einheit; `status` und `stage` stehen nur, wenn sie gesetzt sind. */
function perimeterElement(doc: XMLDocument, entries: readonly (readonly [string, UnitTag])[]): Element {
  const section = element(doc, 'perimeter')
  for (const [id, tag] of entries) {
    section.appendChild(element(doc, 'unit', { id, status: perimeterOf(tag), stage: stageOf(tag) }))
  }
  return section
}

/**
 * Szenarien mit eigenem TOM. Die Datei enthält nur lesbare Werte: Eine ungültige Laufzeit gilt als Standard, eine Quote wird auf
 * 0 bis 1 begrenzt, ein ungültiges Datum und eine unbekannte Kennung des aktiven Szenarios entfallen.
 */
function scenariosElement(
  doc: XMLDocument,
  scenarios: readonly RestructuringScenario[],
  activeScenarioId: string | undefined,
): Element {
  const section = element(doc, 'scenarios', {
    active: scenarios.some((scenario) => scenario.id === activeScenarioId) ? activeScenarioId : undefined,
  })
  for (const scenario of scenarios) {
    const { tsaMonths, targetTransferRatio } = scenario.parameters
    const created = element(doc, 'scenario', {
      id: scenario.id,
      name: scenario.name,
      author: scenario.author,
      createdAt: isValidIsoDate(scenario.createdAt) ? scenario.createdAt : undefined,
      tsaMonths:
        Number.isInteger(tsaMonths) && tsaMonths >= 1 && tsaMonths <= MAX_FILE_TSA_MONTHS ? tsaMonths : DEFAULT_TSA_MONTHS,
      targetTransferRatio: Number.isFinite(targetTransferRatio) ? Math.min(1, Math.max(0, targetTransferRatio)) : 0,
    })
    // Die Beschreibung kann mehrzeilig sein und steht deshalb als Text, nicht als Attribut.
    if (scenario.description.trim() !== '') created.appendChild(element(doc, 'description', {}, scenario.description))
    created.appendChild(tomElement(doc, scenario.tom))
    section.appendChild(created)
  }
  return section
}

/** Geordnetes Ausscheiden (Rente, Altersteilzeit, Aufhebungsvertrag …) je Person. */
function departuresElement(doc: XMLDocument, departures: readonly Departure[]): Element {
  const section = element(doc, 'departures')
  for (const departure of departures) {
    const created = element(doc, 'departure', {
      oldNodeId: departure.oldNodeId,
      name: departure.name,
      personnelNumber: departure.personnelNumber,
      fte: normalizeFte(departure.fte),
      reason: departure.reason,
    })
    // Die Anmerkung kann mehrzeilig sein und steht deshalb als Text, nicht als Attribut.
    const note = departure.note?.trim() ?? ''
    if (note !== '') created.appendChild(element(doc, 'note', {}, note))
    section.appendChild(created)
  }
  return section
}

/** Käufer-Niederlassung als vollständiger zweiter Datenstand: dieselben Abschnitte wie das Wurzelelement. */
function entityElement(doc: XMLDocument, buyer: XmlEntityState): Element {
  const created = element(doc, 'entity', { id: ENTITY_ID, name: buyer.name, role: ENTITY_ROLE })
  appendBoardSections(doc, created, buyer)
  return created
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

/**
 * Erzeugt die XML-Datei zum gesamten Datenstand: Sitzungsdaten, IST, TOM, SOLL und Mitarbeiter-Pool (bei einem Teilstand mit
 * `scope`) und, nur mit entsprechenden Angaben, die Abschnitte der Version 3: Perimeter, Szenarien, Ausscheiden und die
 * Käufer-Niederlassung. Ohne Angaben der Version 3 steht `formatVersion="2"`, und die Datei bleibt byteweise wie bisher
 * (siehe `xmlFormatVersionFor`).
 */
export function exportToXml(state: XmlBoardState, options: { createdAt?: string } = {}): string {
  const doc = document.implementation.createDocument(null, ROOT, null)
  const root = doc.documentElement
  root.setAttribute('formatVersion', String(xmlFormatVersionFor(state)))
  root.setAttribute('createdAt', options.createdAt ?? todayIso())

  appendBoardSections(doc, root, state, state.scope)
  const tags = unitTagEntries(state.unitTags)
  if (tags.length > 0) root.appendChild(perimeterElement(doc, tags))
  if (state.scenarios && state.scenarios.length > 0) {
    root.appendChild(scenariosElement(doc, state.scenarios, state.activeScenarioId))
  }
  if (state.departures && state.departures.length > 0) root.appendChild(departuresElement(doc, state.departures))
  if (state.buyer) root.appendChild(entityElement(doc, state.buyer))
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

/** Stellenvolumen, das nur gilt, wenn es erfasst ist (TSA, Mindestbedarf): fehlend = `undefined`, sonst wie `readAmount`. */
function readOptionalAmount(value: string, where: string, name: string): number | undefined {
  return value === '' ? undefined : readAmount(value, where, name)
}

/** Laufzeit in ganzen Monaten von 1 bis zur Obergrenze. */
function readMonths(value: string, where: string, name: string): number {
  const number = /^\d+$/.test(value) ? Number(value) : Number.NaN
  if (!Number.isInteger(number) || number < 1 || number > MAX_FILE_TSA_MONTHS) {
    throw new Error(`${where}: „${name}“ muss eine ganze Zahl von 1 bis ${MAX_FILE_TSA_MONTHS} sein (Monate).`)
  }
  return number
}

/** Quote von 0 bis 1, auch in der Exponentialschreibweise, die `String` für sehr kleine Zahlen liefert. */
function readRatio(value: string, where: string, name: string): number {
  const number = /^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value) ? Number(value) : Number.NaN
  if (!(number >= 0 && number <= 1)) throw new Error(`${where}: „${name}“ muss eine Zahl von 0 bis 1 sein.`)
  return number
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
      const executive = readBoolean(attribute(item, 'isExecutive'), false, where, 'isExecutive')
      records.push({
        id,
        name: attribute(item, 'name'),
        ...(personnelNumber === '' ? {} : { personnelNumber }),
        title: attribute(item, 'title'),
        ...(role === null ? {} : { structureRole: role }),
        ...(executive ? { isExecutive: true } : {}),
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

function readPool(section: Element | undefined, key = 'sollPool'): PoolPerson[] {
  if (!section) return []
  return childElements(section, 'poolPerson').map((item, index): PoolPerson => {
    const where = `Abschnitt „${key}“, Person ${index + 1}`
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
    // Ein ungültiges Datum wird überlesen (wie der Eingang der Unterrichtung in den Sitzungsdaten).
    const noticeDate = attribute(item, 'transferNoticeDate')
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
      // Stand, Unterrichtung und Zielstelle gehören zu Pool 2, ein Widerspruch (§ 613a Abs. 6 BGB) zu Pool 1.
      ...(transfer ? { transfer: true } : {}),
      ...(transfer && consent !== '' && consent !== 'pending' ? { transferConsent: consent as TransferConsent } : {}),
      ...(transfer && isValidIsoDate(noticeDate) ? { transferNoticeDate: noticeDate } : {}),
      ...(!transfer && objected ? { objected613a: true } : {}),
      ...(transfer && suggestedTargetId !== '' ? { suggestedTargetId } : {}),
    }
  })
}

/**
 * Liest die Funktionsblöcke; `label` ist die Fundstelle des Abschnitts in Fehlermeldungen (bei einem Szenario das Szenario).
 * TSA, Laufzeit und Mindestbedarf stehen nur, wenn die Datei sie nennt; ein TSA von 0 gilt als nicht gesetzt.
 */
function readTom(section: Element | undefined, label = 'Abschnitt „tom“'): TomCapability[] {
  if (!section) return []
  const ids = new Set<string>()
  return childElements(section, 'capability').map((item, index): TomCapability => {
    const where = `${label}, Funktionsblock ${index + 1}`
    const id = attribute(item, 'id')
    if (id === '') throw new Error(`${where}: Das Attribut „id“ fehlt.`)
    if (ids.has(id)) throw new Error(`${where}: Kennung „${id}“ ist doppelt vergeben.`)
    ids.add(id)
    const amount = (name: string) => readAmount(attribute(item, name), where, name)
    const tsaFte = readOptionalAmount(attribute(item, 'tsaFte'), where, 'tsaFte')
    const tsaMonthsText = attribute(item, 'tsaDurationMonths')
    const tsaDurationMonths = tsaMonthsText === '' ? undefined : readMonths(tsaMonthsText, where, 'tsaDurationMonths')
    const operationalDemandFte = readOptionalAmount(attribute(item, 'operationalDemandFte'), where, 'operationalDemandFte')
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
      ...(tsaFte !== undefined && tsaFte > 0 ? { tsaFte } : {}),
      ...(tsaDurationMonths === undefined ? {} : { tsaDurationMonths }),
      ...(operationalDemandFte === undefined ? {} : { operationalDemandFte }),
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
  const transferDate = childText(section, 'stichtag')
  const committee = childText(section, 'wahlvorstandBestellt')
  const extended = childText(section, 'uebergangsmandatVerlaengert')
  return {
    title: childText(section, 'titel'),
    division: childText(section, 'fachbereich'),
    meetingDate: ISO_DATE.test(date) ? date : '',
    agendaItem: childText(section, 'top'),
    ...(mandate === 'true' || mandate === '1' ? { transitionMandate: true } : {}),
    ...(isValidIsoDate(hearingReceived) ? { hearingReceivedDate: hearingReceived } : {}),
    ...(hearingComplete === 'false' || hearingComplete === '0' ? { hearingComplete: false } : {}),
    ...(isValidIsoDate(transferDate) ? { transferDate } : {}),
    ...(committee === 'true' || committee === '1' ? { electionCommitteeAppointed: true } : {}),
    ...(extended === 'true' || extended === '1' ? { mandateExtended: true } : {}),
  }
}

const XML_DECISION_STATUSES: readonly DecidedStatus[] = ['approved', 'rejected', 'postponed']

/** Liest die optionalen Beschlüsse; ältere Dateien ohne `decisions` haben keine (`undefined`). */
function readDecisions(section: Element | undefined, key = 'decisions'): DecisionMap | undefined {
  if (!section) return undefined
  const decisions = new Map<string, BrDecision>()
  childElements(section, 'decision').forEach((item, index) => {
    const where = `Abschnitt „${key}“, Beschluss ${index + 1}`
    const decisionKey = attribute(item, 'key')
    if (decisionKey === '') throw new Error(`${where}: „key“ fehlt.`)
    if (decisions.has(decisionKey)) throw new Error(`${where}: Schlüssel „${decisionKey}“ ist doppelt vergeben.`)
    const reasons = attribute(item, 'reasons')
    decisions.set(
      decisionKey,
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

/** Die Abschnitte eines Datenstands (siehe `appendBoardSections`); `key` benennt bei der Käufer-Niederlassung den Abschnitt. */
function readBoard(container: Element, key = ''): Omit<XmlEntityState, 'name'> {
  const section = (name: string) => childElements(container, name)[0]
  const path = (name: string) => (key === '' ? name : `${key}/${name}`)
  const decisions = readDecisions(section('decisions'), path('decisions'))
  return {
    meta: readMeta(section('meta')),
    ist: readOrg(section('istOrg'), path('istOrg')),
    soll: readOrg(section('sollOrg'), path('sollOrg')),
    sollPool: readPool(section('sollPool'), path('sollPool')),
    tom: readTom(section('tom'), `Abschnitt „${path('tom')}“`),
    ...(decisions === undefined ? {} : { decisions }),
  }
}

/** Liest Triage und Reifegrad je Einheit; Einträge ohne beides entfallen, ohne Angaben gibt es keine (`undefined`). */
function readUnitTags(section: Element | undefined): UnitTags | undefined {
  if (!section) return undefined
  const ids = new Set<string>()
  const tags = new Map<string, UnitTag>()
  childElements(section, 'unit').forEach((item, index) => {
    const where = `Abschnitt „perimeter“, Einheit ${index + 1}`
    const id = attribute(item, 'id')
    if (id === '') throw new Error(`${where}: Das Attribut „id“ fehlt.`)
    if (ids.has(id)) throw new Error(`${where}: Kennung „${id}“ ist doppelt vergeben.`)
    ids.add(id)
    const status = attribute(item, 'status')
    if (status !== '' && !PERIMETER_STATUSES.includes(status as PerimeterStatus)) {
      throw new Error(`${where}: „status“ muss ${PERIMETER_STATUSES.join(', ')} oder leer sein.`)
    }
    const stage = attribute(item, 'stage')
    if (stage !== '' && !STAGE_GATES.some((gate) => String(gate) === stage)) {
      throw new Error(`${where}: „stage“ muss ${STAGE_GATES.join(', ')} oder leer sein.`)
    }
    if (status === '' && stage === '') return
    tags.set(id, {
      ...(status === '' ? {} : { perimeter: status as PerimeterStatus }),
      ...(stage === '' ? {} : { stage: Number(stage) as StageGate }),
    })
  })
  return tags.size > 0 ? Object.fromEntries(tags) : undefined
}

/** Liest die Szenarien samt aktivem Szenario; ohne Szenarien gibt es keine Angabe (`undefined`). */
function readScenarios(
  section: Element | undefined,
): { scenarios: RestructuringScenario[]; activeScenarioId?: string } | undefined {
  if (!section) return undefined
  const ids = new Set<string>()
  const scenarios = childElements(section, 'scenario').map((item, index): RestructuringScenario => {
    const where = `Abschnitt „scenarios“, Szenario ${index + 1}`
    const id = attribute(item, 'id')
    if (id === '') throw new Error(`${where}: Das Attribut „id“ fehlt.`)
    if (ids.has(id)) throw new Error(`${where}: Kennung „${id}“ ist doppelt vergeben.`)
    ids.add(id)
    const author = attribute(item, 'author')
    if (!SCENARIO_AUTHORS.includes(author as ScenarioAuthor)) {
      throw new Error(`${where}: „author“ muss ${SCENARIO_AUTHORS.join(' oder ')} sein.`)
    }
    const createdAt = attribute(item, 'createdAt')
    if (createdAt !== '' && !isValidIsoDate(createdAt)) {
      throw new Error(`${where}: „createdAt“ muss ein Datum im Format JJJJ-MM-TT sein.`)
    }
    return {
      id,
      name: attribute(item, 'name'),
      description: childText(item, 'description'),
      author: author as ScenarioAuthor,
      tom: readTom(childElements(item, 'tom')[0], where),
      parameters: {
        tsaMonths: readMonths(attribute(item, 'tsaMonths'), where, 'tsaMonths'),
        targetTransferRatio: readRatio(attribute(item, 'targetTransferRatio'), where, 'targetTransferRatio'),
      },
      createdAt,
    }
  })
  const active = attribute(section, 'active')
  if (active !== '' && !ids.has(active)) {
    throw new Error(`Abschnitt „scenarios“: „active“ verweist auf das unbekannte Szenario „${active}“.`)
  }
  if (scenarios.length === 0) return undefined
  return { scenarios, ...(active === '' ? {} : { activeScenarioId: active }) }
}

/** Liest das geordnete Ausscheiden; ohne Einträge gibt es keine Angabe (`undefined`). */
function readDepartures(section: Element | undefined): Departure[] | undefined {
  if (!section) return undefined
  const departures = childElements(section, 'departure').map((item, index): Departure => {
    const where = `Abschnitt „departures“, Person ${index + 1}`
    const name = attribute(item, 'name')
    const personnelNumber = attribute(item, 'personnelNumber')
    if (isVacant({ name, personnelNumber })) throw new Error(`${where}: Name oder Personalnummer fehlt.`)
    const reason = attribute(item, 'reason')
    if (!DEPARTURE_REASONS.includes(reason as DepartureReason)) {
      throw new Error(`${where}: „reason“ muss ${DEPARTURE_REASONS.join(', ')} sein.`)
    }
    const fte = readFte(attribute(item, 'fte'), where)
    const note = childText(item, 'note')
    return {
      oldNodeId: attribute(item, 'oldNodeId'),
      name,
      ...(personnelNumber === '' ? {} : { personnelNumber }),
      ...(fte === undefined ? {} : { fte }),
      reason: reason as DepartureReason,
      ...(note === '' ? {} : { note }),
    }
  })
  return departures.length > 0 ? departures : undefined
}

/** Liest die Käufer-Niederlassung; es gibt höchstens eine, ohne `entity` keine Angabe (`undefined`). */
function readBuyer(root: Element): XmlEntityState | undefined {
  const entities = childElements(root, 'entity')
  if (entities.length === 0) return undefined
  if (entities.length > 1) throw new Error('Abschnitt „entity“: Die Datei darf höchstens eine Käufer-Niederlassung enthalten.')
  const [entity] = entities
  const id = attribute(entity, 'id')
  if (id !== '' && id !== ENTITY_ID) throw new Error(`Abschnitt „entity“: „id“ muss ${ENTITY_ID} oder leer sein.`)
  const role = attribute(entity, 'role')
  if (role !== '' && role !== ENTITY_ROLE) throw new Error(`Abschnitt „entity“: „role“ muss ${ENTITY_ROLE} oder leer sein.`)
  const name = attribute(entity, 'name')
  return { ...(name === '' ? {} : { name }), ...readBoard(entity, 'entity') }
}

/**
 * Liest eine mit `exportToXml` erzeugte Datei wieder ein (Version 1 bis 3). Wirft einen Error mit deutscher Meldung.
 * Angaben, die die Datei nicht enthält, fehlen im Ergebnis (keine leeren Listen oder Objekte).
 */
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
  const board = readBoard(root)
  const unitTags = readUnitTags(section('perimeter'))
  const scenarios = readScenarios(section('scenarios'))
  const departures = readDepartures(section('departures'))
  const buyer = readBuyer(root)
  return {
    ...board,
    ...(scope ? { scope } : {}),
    ...(unitTags === undefined ? {} : { unitTags }),
    ...(scenarios === undefined ? {} : scenarios),
    ...(departures === undefined ? {} : { departures }),
    ...(buyer === undefined ? {} : { buyer }),
  }
}
