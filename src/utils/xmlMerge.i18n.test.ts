import { describe, expect, it } from 'vitest'
import type { MeetingMeta, OrgTree } from '../types.ts'
import { TEXTS } from '../i18n/areas/transfer.ts'
import type { Locale } from '../i18n/locale.ts'
import { releasePerson } from './pool.ts'
import { parseQuickInput } from './quickInput.ts'
import { newCapability, reverseEngineerTom } from './tom.ts'
import { addNode, nextNodeId, removeNode, updateNode } from './treeEdit.ts'
import {
  applyXmlMerge,
  extractPartialState,
  listSplitCandidates,
  planXmlMerge,
  type MergeConflict,
  type MergeConflictKind,
  type MergeOptions,
} from './xmlMerge.ts'
import type { XmlBoardState } from './xmlSerialization.ts'

/**
 * Meldungen beim Zerlegen und Zusammenführen in drei Sprachen. Deutsch ist der Standard und lautet Zeichen für Zeichen wie
 * bisher (die Wortlaute sind aus utils/xmlMerge.ts vor der Übersetzung übernommen); die Fassungen stehen im Wörterbuch
 * `transfer` (src/i18n/areas/transfer.ts). Die Art, die Schwere und die betroffenen Teil-XMLs eines Konflikts hängen nicht an der
 * Sprache.
 */

const META: MeetingMeta = { title: 'Reorganisation Operations', division: 'Operations', meetingDate: '', agendaItem: '' }

const ORG_INPUT = `ID;Name;Personalnummer;Titel;Standort;Grade;Abteilung;Manager-ID
P001;Olga Operations;b1;Bereichsleitung Operations;FRA;14;Operations;
P002;Zoe Zahlung;b2;Abteilungsleitung Zahlungsverkehr;FRA;12;Zahlungsverkehr;P001
P003;Sven Sachbearbeiter;b3;Sachbearbeiter Inlandszahlungen;FRA;9;;P002
P004;Tina Test;b4;Sachbearbeiter Inlandszahlungen;FRA;9;;P002
P005;Karl Kredit;b5;Abteilungsleitung Kredit;FRA;12;Kredit;P001
P006;Uwe Unterlagen;b6;Sachbearbeiter Kreditabwicklung;FRA;9;;P005
P007;vakant;;Sachbearbeiter Kreditabwicklung;FRA;9;;P005
P008;Clara Compliance;b8;Abteilungsleitung Compliance;FRA;12;Compliance;P001
P009;Rita Referent;b9;Referent Regulatorik;FRA;10;;P008
P010;Ralf Referent;b10;Referent Regulatorik;FRA;10;;P008
`

const parse = (input: string): OrgTree => parseQuickInput(input).tree
const stateOf = (ist: OrgTree, extra: Partial<XmlBoardState> = {}): XmlBoardState => ({ meta: META, ist, soll: ist, sollPool: [], tom: reverseEngineerTom(ist), ...extra })
const MASTER = stateOf(parse(ORG_INPUT))

/** Teilstand einer Abteilung, an dem „jemand“ arbeitet. */
function edited(master: XmlBoardState, rootId: string, change: (part: XmlBoardState) => Partial<XmlBoardState>): XmlBoardState {
  const part = extractPartialState(master, rootId).state
  return { ...part, ...change(part) }
}

const attributes = { name: '', title: 'Neu', grade: 9, location: 'FRA', department: '', isInternal: true }
const person = (name: string, personnelNumber: string) => ({ name, personnelNumber, title: 'Sachbearbeiter', grade: 9, location: 'FRA', department: '', isInternal: true })

/** Teilstand ohne Gegenstück im Master: ein neuer Teilbaum unter dem Anker `anchor` */
const newSubtree = (rootId: string, anchor: string, withIst = false): XmlBoardState => {
  const tree = parse(`ID;Name;Titel;Standort;Abteilung;Manager-ID\n${rootId};Neue Leitung;Abteilungsleitung Recht;FRA;Recht;\n${rootId}1;Mia Recht;Referent Recht;FRA;;${rootId}\n`)
  return { meta: META, ist: withIst ? tree : [], soll: tree, sollPool: [], tom: [], scope: { type: 'partial', rootId, anchorParentId: anchor, department: 'Recht' } }
}

type Plan = ReturnType<typeof planXmlMerge>

interface Case {
  name: string
  kind: MergeConflictKind
  /** Erste, zweite … Meldung dieser Art (Standard: die erste) */
  nth?: number
  plan: (options: MergeOptions) => Plan
  de: string
  en: string
  fr: string
}

const labelled = (...labels: string[]): MergeOptions => ({ labels })

const capabilityId = MASTER.tom.find((capability) => capability.department === 'Compliance')!.id
const capabilityPart = () =>
  edited(MASTER, 'P005', (cut) => ({ tom: [...cut.tom, { ...newCapability([]), id: capabilityId, name: 'Neuer Block', department: 'Kredit' }] }))
/** Die neue Kennung, die der Funktionsblock bei der Neuvergabe erhält */
const reassignedCapabilityId = applyXmlMerge(MASTER, planXmlMerge(MASTER, [capabilityPart()])).tom.find((capability) => capability.name === 'Neuer Block')!.id

const released = (part: XmlBoardState, ...ids: string[]) => {
  let plan = { soll: part.soll, sollPool: part.sollPool }
  for (const id of ids) plan = releasePerson(plan, id, 'VACATE', part.ist)
  return { soll: plan.soll, sollPool: plan.sollPool }
}

// In den französischen Texten steht vor „:“ und „;“ ein geschütztes Leerzeichen (\u00A0).
const CASES: Case[] = [
  {
    name: 'Übergangs-Export statt Teilstand',
    kind: 'KEIN_TEILSTAND',
    plan: (options) => planXmlMerge(MASTER, [{ ...MASTER, ist: [], scope: { type: 'carveout', occupancyMode: 'assigned' } }], { ...options, ...labelled('uebergang.xml') }),
    de: 'uebergang.xml ist ein Übergangs-Export für einen neuen Arbeitgeber (scope „carveout“), kein Teilstand dieses Gesamtstands: Er hat kein IST und andere Stellen. „XML öffnen“ lädt ihn als eigenes Projekt.',
    en: 'uebergang.xml is a transition export for a new employer (scope “carveout”), not a partial state of this complete state: it has no current state and different positions. “Open XML” loads it as a separate project.',
    fr: 'uebergang.xml est un export de transition pour un nouvel employeur (scope «\u00A0carveout\u00A0»), et non un état partiel de cet état complet\u00A0: il n’a pas de situation actuelle et comporte d’autres postes. «\u00A0Ouvrir un XML\u00A0» le charge comme projet distinct.',
  },
  {
    name: 'Gesamtstand statt Teilstand',
    kind: 'KEIN_TEILSTAND',
    plan: (options) => planXmlMerge(MASTER, [MASTER], { ...options, ...labelled('voll.xml') }),
    de: 'voll.xml ist kein Teilstand (die Angabe „scope“ fehlt oder gilt für den Gesamtstand). Gesamtstände lädt „XML öffnen“; zum Zusammenführen taugen nur Dateien aus „Teil-XML exportieren“ bzw. „Nach Bereichen zerlegen“.',
    en: 'voll.xml is not a partial state (the “scope” entry is missing or applies to the complete state). Complete states are loaded with “Open XML”; only files from “Save focus sub-tree” or “Split by divisions/departments” can be merged.',
    fr: 'voll.xml n’est pas un état partiel (l’indication «\u00A0scope\u00A0» est absente ou concerne l’état complet). Les états complets se chargent avec «\u00A0Ouvrir un XML\u00A0»\u00A0; seuls les fichiers issus de «\u00A0Enregistrer le sous-arbre ciblé\u00A0» ou de «\u00A0Découper par divisions/départements\u00A0» peuvent être fusionnés.',
  },
  {
    name: 'ohne Dateinamen heißt das Teil-XML „Teil-XML 1“',
    kind: 'KEIN_TEILSTAND',
    plan: (options) => planXmlMerge(MASTER, [MASTER], options),
    de: 'Teil-XML 1 ist kein Teilstand (die Angabe „scope“ fehlt oder gilt für den Gesamtstand). Gesamtstände lädt „XML öffnen“; zum Zusammenführen taugen nur Dateien aus „Teil-XML exportieren“ bzw. „Nach Bereichen zerlegen“.',
    en: 'Partial XML 1 is not a partial state (the “scope” entry is missing or applies to the complete state). Complete states are loaded with “Open XML”; only files from “Save focus sub-tree” or “Split by divisions/departments” can be merged.',
    fr: 'XML partiel 1 n’est pas un état partiel (l’indication «\u00A0scope\u00A0» est absente ou concerne l’état complet). Les états complets se chargent avec «\u00A0Ouvrir un XML\u00A0»\u00A0; seuls les fichiers issus de «\u00A0Enregistrer le sous-arbre ciblé\u00A0» ou de «\u00A0Découper par divisions/départements\u00A0» peuvent être fusionnés.',
  },
  {
    name: 'kollidierende Kennung, die nicht neu vergeben wird',
    kind: 'STELLEN_ID_KOLLISION',
    plan: (options) =>
      planXmlMerge(MASTER, [edited(MASTER, 'P005', (part) => ({ soll: addNode(part.soll, 'P005', nextNodeId(part.ist, part.soll), attributes) }))], {
        ...options,
        ...labelled('Kredit.xml'),
        renumber: false,
      }),
    de: 'Kredit.xml: Die Stellen-Kennungen P008 sind im Master schon für andere Stellen vergeben. Mit „Kollidierende Kennungen neu vergeben“ werden sie automatisch ersetzt.',
    en: 'Kredit.xml: The position IDs P008 are already assigned to other positions in the master. The option “Automatically reassign colliding new position IDs” replaces them.',
    fr: 'Kredit.xml\u00A0: les identifiants de poste P008 sont déjà attribués à d’autres postes dans le master. L’option «\u00A0Réattribuer automatiquement les nouveaux identifiants de poste en conflit\u00A0» les remplace.',
  },
  {
    name: 'eine Kennung neu vergeben',
    kind: 'STELLEN_ID_NEU_VERGEBEN',
    plan: (options) =>
      planXmlMerge(MASTER, [edited(MASTER, 'P005', (part) => ({ soll: addNode(part.soll, 'P005', nextNodeId(part.ist, part.soll), attributes) }))], {
        ...options,
        ...labelled('Kredit.xml'),
      }),
    de: 'Kredit.xml: 1 neue Stellen-Kennung war im Master schon vergeben und wurde neu vergeben (P008 → P011).',
    en: 'Kredit.xml: 1 new position ID was already assigned in the master and was reassigned (P008 → P011).',
    fr: 'Kredit.xml\u00A0: 1 nouvel identifiant de poste était déjà attribué dans le master et a été réattribué (P008 → P011).',
  },
  {
    name: 'zwei Kennungen neu vergeben',
    kind: 'STELLEN_ID_NEU_VERGEBEN',
    plan: (options) =>
      planXmlMerge(
        MASTER,
        [edited(MASTER, 'P005', (part) => ({ soll: addNode(addNode(part.soll, 'P005', 'P008', attributes), 'P005', 'P009', attributes) }))],
        { ...options, ...labelled('Kredit.xml') },
      ),
    de: 'Kredit.xml: 2 neue Stellen-Kennungen waren im Master schon vergeben und wurden neu vergeben (P008 → P011, P009 → P012).',
    en: 'Kredit.xml: 2 new position IDs were already assigned in the master and were reassigned (P008 → P011, P009 → P012).',
    fr: 'Kredit.xml\u00A0: 2 nouveaux identifiants de poste étaient déjà attribués dans le master et ont été réattribués (P008 → P011, P009 → P012).',
  },
  {
    name: 'überlappende Teilbäume',
    kind: 'UEBERLAPP',
    plan: (options) =>
      planXmlMerge(MASTER, [extractPartialState(MASTER, 'P001').state, extractPartialState(MASTER, 'P002').state], {
        ...options,
        ...labelled('ganz.xml', 'innen.xml'),
      }),
    de: 'ganz.xml (P001) und innen.xml (P002) überschneiden sich: Ein Teilbaum liegt im anderen. Bitte nur einen von beiden übernehmen.',
    en: 'ganz.xml (P001) and innen.xml (P002) overlap: one sub-tree lies within the other. Please apply only one of the two.',
    fr: 'ganz.xml (P001) et innen.xml (P002) se chevauchent\u00A0: l’un des sous-arbres se trouve dans l’autre. Veuillez n’appliquer que l’un des deux.',
  },
  {
    name: 'leerer Teilstand',
    kind: 'LEER',
    plan: (options) =>
      planXmlMerge(MASTER, [{ meta: META, ist: [], soll: [], sollPool: [], tom: [], scope: { type: 'partial', rootId: 'P077' } }], { ...options, ...labelled('leer.xml') }),
    de: 'leer.xml enthält keine Stellen, und den Teilbaum „P077“ gibt es im Master nicht: Es gibt nichts zu übernehmen.',
    en: 'leer.xml contains no positions, and sub-tree “P077” does not exist in the master: there is nothing to apply.',
    fr: 'leer.xml ne contient aucun poste, et le sous-arbre «\u00A0P077\u00A0» n’existe pas dans le master\u00A0: il n’y a rien à appliquer.',
  },
  {
    name: 'Anker weicht ab: unter einer anderen Führungskraft',
    kind: 'ANKER_ABWEICHEND',
    plan: (options) => planXmlMerge(MASTER, [edited(MASTER, 'P005', (cut) => ({ scope: { ...cut.scope!, anchorParentId: 'P002' } }))], options),
    de: 'Teil-XML 1: Im Master hängt „P005“ unter „P001“, im Teilstand unter „P002“. Der Master behält seine Führungskraft.',
    en: 'Partial XML 1: In the master, “P005” is placed under “P001”, in the partial state under “P002”. The master keeps its manager.',
    fr: 'XML partiel 1\u00A0: dans le master, «\u00A0P005\u00A0» est placé sous «\u00A0P001\u00A0», dans l’état partiel sous «\u00A0P002\u00A0». Le master conserve son supérieur hiérarchique.',
  },
  {
    name: 'Anker weicht ab: im Master oben, im Teilstand unter einer Führungskraft',
    kind: 'ANKER_ABWEICHEND',
    plan: (options) => planXmlMerge(MASTER, [edited(MASTER, 'P001', (cut) => ({ scope: { ...cut.scope!, anchorParentId: 'P002' } }))], options),
    de: 'Teil-XML 1: Im Master hängt „P001“ auf oberster Ebene, im Teilstand unter „P002“. Der Master behält seine Führungskraft.',
    en: 'Partial XML 1: In the master, “P001” is placed at the top level, in the partial state under “P002”. The master keeps its manager.',
    fr: 'XML partiel 1\u00A0: dans le master, «\u00A0P001\u00A0» est placé au niveau le plus élevé, dans l’état partiel sous «\u00A0P002\u00A0». Le master conserve son supérieur hiérarchique.',
  },
  {
    name: 'Anker weicht ab: im Teilstand oben',
    kind: 'ANKER_ABWEICHEND',
    plan: (options) => planXmlMerge(MASTER, [edited(MASTER, 'P005', () => ({ scope: { type: 'partial', rootId: 'P005' } }))], options),
    de: 'Teil-XML 1: Im Master hängt „P005“ unter „P001“, im Teilstand auf oberster Ebene. Der Master behält seine Führungskraft.',
    en: 'Partial XML 1: In the master, “P005” is placed under “P001”, in the partial state at the top level. The master keeps its manager.',
    fr: 'XML partiel 1\u00A0: dans le master, «\u00A0P005\u00A0» est placé sous «\u00A0P001\u00A0», dans l’état partiel au niveau le plus élevé. Le master conserve son supérieur hiérarchique.',
  },
  {
    name: 'Wurzel fehlt im Teilstand',
    kind: 'TEILBAUM_ENTFERNT',
    plan: (options) => planXmlMerge(MASTER, [edited(MASTER, 'P008', () => ({ soll: [] }))], { ...options, ...labelled('weg.xml') }),
    de: 'weg.xml enthält die Wurzel „P008“ im SOLL nicht mehr: Der Teilbaum entfällt im Master.',
    en: 'weg.xml no longer contains the root “P008” in the target state: the sub-tree is removed from the master.',
    fr: 'weg.xml ne contient plus la racine «\u00A0P008\u00A0» dans la situation cible\u00A0: le sous-arbre est supprimé du master.',
  },
  {
    name: 'fehlender Anker: Teilbaum oben einhängen (SOLL)',
    kind: 'ANKER_FEHLT',
    plan: (options) => planXmlMerge(MASTER, [newSubtree('P050', 'P099')], { ...options, ...labelled('Recht.xml') }),
    de: 'Recht.xml: Die Führungskraft „P099“ gibt es im SOLL des Masters nicht (mehr). Der Teilbaum „P050“ hängt stattdessen auf oberster Ebene.',
    en: 'Recht.xml: The manager “P099” does not (or no longer) exist in the target state of the master. Sub-tree “P050” is placed at the top level instead.',
    fr: 'Recht.xml\u00A0: le supérieur hiérarchique «\u00A0P099\u00A0» n’existe pas (ou plus) dans la situation cible du master. À la place, le sous-arbre «\u00A0P050\u00A0» est placé au niveau le plus élevé.',
  },
  {
    name: 'fehlender Anker: Teilbaum überspringen (SOLL)',
    kind: 'ANKER_FEHLT',
    plan: (options) => planXmlMerge(MASTER, [newSubtree('P050', 'P099')], { ...options, ...labelled('Recht.xml'), missingAnchor: 'skip' }),
    de: 'Recht.xml: Die Führungskraft „P099“ gibt es im SOLL des Masters nicht (mehr). Der Teilbaum „P050“ wird im SOLL übersprungen.',
    en: 'Recht.xml: The manager “P099” does not (or no longer) exist in the target state of the master. Sub-tree “P050” is skipped in the target state.',
    fr: 'Recht.xml\u00A0: le supérieur hiérarchique «\u00A0P099\u00A0» n’existe pas (ou plus) dans la situation cible du master. Le sous-arbre «\u00A0P050\u00A0» est ignoré dans la situation cible.',
  },
  {
    name: 'fehlender Anker auch im IST',
    kind: 'ANKER_FEHLT',
    nth: 1,
    plan: (options) => planXmlMerge(MASTER, [newSubtree('P050', 'P099', true)], { ...options, ...labelled('Recht.xml') }),
    de: 'Recht.xml: Die Führungskraft „P099“ gibt es im IST des Masters nicht (mehr). Der Teilbaum „P050“ hängt stattdessen auf oberster Ebene.',
    en: 'Recht.xml: The manager “P099” does not (or no longer) exist in the current state of the master. Sub-tree “P050” is placed at the top level instead.',
    fr: 'Recht.xml\u00A0: le supérieur hiérarchique «\u00A0P099\u00A0» n’existe pas (ou plus) dans la situation actuelle du master. À la place, le sous-arbre «\u00A0P050\u00A0» est placé au niveau le plus élevé.',
  },
  {
    name: 'dieselbe Personalnummer in zwei Teilständen',
    kind: 'PERSONALNUMMER_DOPPELT',
    plan: (options) =>
      planXmlMerge(
        MASTER,
        [edited(MASTER, 'P002', (part) => ({ soll: addNode(part.soll, 'P002', 'P020', person('Uwe Unterlagen', 'b6')) })), edited(MASTER, 'P005', (part) => ({ soll: part.soll }))],
        { ...options, ...labelled('A.xml', 'B.xml') },
      ),
    de: 'Personalnummer „b6“ ist im SOLL mehrfach besetzt: P020 (A.xml), P006 (B.xml).',
    en: 'Personnel number “b6” is occupied more than once in the target state: P020 (A.xml), P006 (B.xml).',
    fr: 'Le matricule «\u00A0b6\u00A0» est occupé plusieurs fois dans la situation cible\u00A0: P020 (A.xml), P006 (B.xml).',
  },
  {
    name: 'Personalnummer, die im Master außerhalb des Teilbaums besetzt ist',
    kind: 'PERSONALNUMMER_DOPPELT',
    plan: (options) => planXmlMerge(MASTER, [edited(MASTER, 'P002', (part) => ({ soll: addNode(part.soll, 'P002', 'P020', person('Doppelt', 'B8')) }))], options),
    de: 'Personalnummer „B8“ ist im SOLL mehrfach besetzt: P020 (Teil-XML 1), P008 (Master).',
    en: 'Personnel number “B8” is occupied more than once in the target state: P020 (Partial XML 1), P008 (master).',
    fr: 'Le matricule «\u00A0B8\u00A0» est occupé plusieurs fois dans la situation cible\u00A0: P020 (XML partiel 1), P008 (master).',
  },
  {
    name: 'Personalnummer doppelt im IST',
    kind: 'PERSONALNUMMER_DOPPELT',
    plan: (options) =>
      planXmlMerge(MASTER, [edited(MASTER, 'P005', (part) => ({ ist: addNode(part.ist, 'P005', 'P060', person('Doppelt', 'b2')) }))], { ...options, updateIst: true, ...labelled('ist.xml') }),
    de: 'Personalnummer „b2“ ist im IST mehrfach besetzt: P002 (Master), P060 (ist.xml).',
    en: 'Personnel number “b2” is occupied more than once in the current state: P002 (master), P060 (ist.xml).',
    fr: 'Le matricule «\u00A0b2\u00A0» est occupé plusieurs fois dans la situation actuelle\u00A0: P002 (master), P060 (ist.xml).',
  },
  {
    name: 'Stellen-Kennungen kommen im Ergebnis mehrfach vor',
    kind: 'STELLEN_ID_KOLLISION',
    nth: 1,
    plan: (options) => planXmlMerge(MASTER, [newSubtree('X1', 'P001'), newSubtree('X1', 'P001')], { ...options, ...labelled('a.xml', 'b.xml'), renumber: false }),
    de: 'Im SOLL kommen Stellen-Kennungen mehrfach vor: X1, X11. Die Teilbäume überschneiden sich oder enthalten dieselben Stellen.',
    en: 'Position IDs occur more than once in the target state: X1, X11. The sub-trees overlap or contain the same positions.',
    fr: 'Des identifiants de poste apparaissent plusieurs fois dans la situation cible\u00A0: X1, X11. Les sous-arbres se chevauchent ou contiennent les mêmes postes.',
  },
  {
    name: 'Funktionsblock-Kennung ist vergeben und wird nicht neu vergeben',
    kind: 'FUNKTIONSBLOCK_ID_KOLLISION',
    plan: (options) => planXmlMerge(MASTER, [capabilityPart()], { ...options, ...labelled('Kredit.xml'), renumber: false }),
    de: `Kredit.xml: Die Funktionsblock-Kennung „${capabilityId}“ ist im Master schon vergeben.`,
    en: `Kredit.xml: The functional block ID “${capabilityId}” is already assigned in the master.`,
    fr: `Kredit.xml\u00A0: l’identifiant de bloc fonctionnel «\u00A0${capabilityId}\u00A0» est déjà attribué dans le master.`,
  },
  {
    name: 'Funktionsblock-Kennung neu vergeben (das Deutsche kennt keine Einzahl)',
    kind: 'FUNKTIONSBLOCK_ID_NEU_VERGEBEN',
    plan: (options) => planXmlMerge(MASTER, [capabilityPart()], { ...options, ...labelled('Kredit.xml') }),
    de: `Kredit.xml: 1 Funktionsblock-Kennungen waren im Master schon vergeben und wurden neu vergeben (${capabilityId} → ${reassignedCapabilityId}).`,
    en: `Kredit.xml: 1 functional block ID was already assigned in the master and was reassigned (${capabilityId} → ${reassignedCapabilityId}).`,
    fr: `Kredit.xml\u00A0: 1 identifiant de bloc fonctionnel était déjà attribué dans le master et a été réattribué (${capabilityId} → ${reassignedCapabilityId}).`,
  },
  {
    name: 'eine Person liegt schon im Pool',
    kind: 'POOL_DOPPELT',
    plan: (options) => {
      const first = edited(MASTER, 'P002', (part) => released(part, 'P004'))
      const second: XmlBoardState = { ...edited(MASTER, 'P005', () => ({})), sollPool: [{ ...first.sollPool[0], oldNodeId: 'P006' }] }
      return planXmlMerge(MASTER, [first, second], options)
    },
    de: 'Teil-XML 2: Tina Test [b4] liegt schon im Pool und wird nicht doppelt aufgenommen.',
    en: 'Partial XML 2: Tina Test [b4] is already in the pool and is not added twice.',
    fr: 'XML partiel 2\u00A0: Tina Test [b4] figure déjà dans le pool\u00A0; l’entrée n’est pas ajoutée en double.',
  },
  {
    name: 'zwei Personen liegen schon im Pool',
    kind: 'POOL_DOPPELT',
    plan: (options) => {
      const first = edited(MASTER, 'P002', (part) => released(part, 'P003', 'P004'))
      const second: XmlBoardState = { ...edited(MASTER, 'P005', () => ({})), sollPool: first.sollPool.map((entry) => ({ ...entry, oldNodeId: 'P006' })) }
      return planXmlMerge(MASTER, [first, second], options)
    },
    de: 'Teil-XML 2: Sven Sachbearbeiter [b3], Tina Test [b4] liegen schon im Pool und wird nicht doppelt aufgenommen.',
    en: 'Partial XML 2: Sven Sachbearbeiter [b3], Tina Test [b4] are already in the pool and are not added twice.',
    fr: 'XML partiel 2\u00A0: Sven Sachbearbeiter [b3], Tina Test [b4] figurent déjà dans le pool\u00A0; les entrées ne sont pas ajoutées en double.',
  },
  {
    name: 'eine Person liegt im Pool und sitzt auf einer Stelle',
    kind: 'POOL_UND_STELLE',
    plan: (options) =>
      planXmlMerge(
        MASTER,
        [edited(MASTER, 'P002', (part) => released(part, 'P003')), edited(MASTER, 'P005', (part) => ({ soll: updateNode(part.soll, 'P007', { name: 'Sven Sachbearbeiter', personnelNumber: 'b3' }) }))],
        options,
      ),
    de: 'Sven Sachbearbeiter [b3] liegt im Pool und ist im Ergebnis zugleich auf einer Stelle besetzt: Der Pool-Eintrag entfällt.',
    en: 'Sven Sachbearbeiter [b3] is in the pool and is also assigned to a position in the result: the pool entry is removed.',
    fr: 'Sven Sachbearbeiter [b3] figure dans le pool et occupe en même temps un poste dans le résultat\u00A0: l’entrée du pool est supprimée.',
  },
  {
    name: 'zwei Personen liegen im Pool und sitzen auf Stellen',
    kind: 'POOL_UND_STELLE',
    plan: (options) =>
      planXmlMerge(
        MASTER,
        [
          edited(MASTER, 'P002', (part) => released(part, 'P003', 'P004')),
          edited(MASTER, 'P005', (part) => ({
            soll: updateNode(updateNode(part.soll, 'P007', { name: 'Sven Sachbearbeiter', personnelNumber: 'b3' }), 'P006', { name: 'Tina Test', personnelNumber: 'b4' }),
          })),
        ],
        options,
      ),
    de: 'Sven Sachbearbeiter [b3], Tina Test [b4] liegen im Pool und sind im Ergebnis zugleich auf einer Stelle besetzt: Die Pool-Einträge entfallen.',
    en: 'Sven Sachbearbeiter [b3], Tina Test [b4] are in the pool and are also assigned to a position in the result: the pool entries are removed.',
    fr: 'Sven Sachbearbeiter [b3], Tina Test [b4] figurent dans le pool et occupent en même temps un poste dans le résultat\u00A0: les entrées du pool sont supprimées.',
  },
]

const messageOf = (conflicts: readonly MergeConflict[], scenario: Case): string => {
  const matching = conflicts.filter((entry) => entry.kind === scenario.kind)
  expect(matching.length, `Konflikte der Art ${scenario.kind}`).toBeGreaterThan(scenario.nth ?? 0)
  return matching[scenario.nth ?? 0].message
}

describe('Zusammenführen: Meldungen in der Sprache der Oberfläche', () => {
  describe.each(CASES)('$name', (scenario) => {
    const conflictsIn = (locale?: Locale) => scenario.plan(locale ? { locale } : {}).conflicts

    it('Deutsch ist der Standard und lautet Zeichen für Zeichen wie bisher', () => {
      expect(messageOf(conflictsIn(), scenario)).toBe(scenario.de)
      expect(messageOf(conflictsIn('de'), scenario)).toBe(scenario.de)
    })

    it('Englisch und Französisch sagen dasselbe in der Sprache der Oberfläche', () => {
      expect(messageOf(conflictsIn('en'), scenario)).toBe(scenario.en)
      expect(messageOf(conflictsIn('fr'), scenario)).toBe(scenario.fr)
    })

    it('Art, Schwere und betroffene Teil-XMLs hängen nicht von der Sprache ab', () => {
      const facts = (conflicts: readonly MergeConflict[]) => conflicts.map(({ kind, severity, partials }) => ({ kind, severity, partials }))
      expect(facts(conflictsIn('en'))).toEqual(facts(conflictsIn()))
      expect(facts(conflictsIn('fr'))).toEqual(facts(conflictsIn()))
    })
  })

  it('übergibt die Sprache dem Plan und lässt Deutsch beim Standard weg', () => {
    expect(planXmlMerge(MASTER, [MASTER]).options).toEqual({ updateIst: false, missingAnchor: 'root', renumber: true })
    expect(planXmlMerge(MASTER, [MASTER], { locale: 'fr', labels: ['x.xml'] }).options).toEqual({
      updateIst: false,
      missingAnchor: 'root',
      renumber: true,
      labels: ['x.xml'],
      locale: 'fr',
    })
  })

  it('rechnet einen Plan für einen anderen Master in derselben Sprache neu (die Ausnahme selbst bleibt deutsch)', () => {
    const part = edited(MASTER, 'P002', (cut) => ({ soll: addNode(cut.soll, 'P002', 'P020', person('Neu', 'zz9')) }))
    const plan = planXmlMerge(MASTER, [part], { locale: 'en' })
    expect(plan.canApply).toBe(true)
    // Im anderen Master sitzt die Personalnummer schon auf einer Stelle: Der neu berechnete Plan hat einen Fehler.
    const other = stateOf(MASTER.ist, { soll: updateNode(MASTER.soll, 'P006', { personnelNumber: 'zz9' }) })
    expect(() => applyXmlMerge(other, plan)).toThrow(
      'Das Zusammenführen ist nicht möglich: Personnel number “zz9” is occupied more than once in the target state: P020 (Partial XML 1), P006 (master).',
    )
  })

  it('beschreibt die Meldung der Strukturprüfung (nicht auslösbar) in jeder Sprache mit dem Namen des Baums', () => {
    const text = (locale: Locale) => TEXTS[locale].mergeMessages
    const sentence = (locale: Locale) => text(locale).conflicts.structure(text(locale).treeNames.soll, 'Problem')
    expect(sentence('de')).toBe('Das zusammengeführte SOLL ist nicht stimmig: Problem')
    expect(sentence('en')).toBe('The merged target state is not consistent: Problem')
    expect(sentence('fr')).toBe('La situation cible fusionnée n’est pas cohérente\u00A0: Problem')
    expect(['de', 'en', 'fr'].map((locale) => text(locale as Locale).conflicts.structureMore(2))).toEqual(['(+2 weitere)', '(+2 more)', '(+2 autres)'])
  })
})

describe('Zusammenführen: Wortlaut der Teilstände in der Liste', () => {
  const untitled = () =>
    edited(MASTER, 'P005', (part) => ({
      soll: updateNode(part.soll, 'P005', { title: '', name: '' }),
      ist: updateNode(part.ist, 'P005', { title: '', name: '' }),
    }))

  it.each([
    [undefined, 'P005 Teilbaum'],
    ['de', 'P005 Teilbaum'],
    ['en', 'P005 Sub-tree'],
    ['fr', 'P005 Sous-arbre'],
  ] as const)('nennt eine Wurzel ohne Bezeichnung und Namen in %s „%s“', (locale, label) => {
    expect(planXmlMerge(MASTER, [untitled()], locale ? { locale } : {}).items[0].label).toBe(label)
  })

  it('übernimmt sonst die Bezeichnung der Wurzel (Eingabe, nie übersetzt)', () => {
    expect(planXmlMerge(MASTER, [edited(MASTER, 'P005', () => ({}))], { locale: 'fr' }).items[0].label).toBe('P005 Abteilungsleitung Kredit')
  })
})

describe('Zerlegen: Hinweise und Bezeichnungen in der Sprache der Oberfläche', () => {
  const sollOnly = (): XmlBoardState => stateOf(MASTER.ist, { soll: addNode(MASTER.soll, 'P002', 'P020', { ...attributes, title: 'Neue Stelle' }) })
  const istOnly = (): XmlBoardState => stateOf(MASTER.ist, { soll: removeNode(removeNode(removeNode(MASTER.soll, 'P005'), 'P006'), 'P007') })
  const spanning = (): XmlBoardState => {
    const block = { ...newCapability([]), id: 'CAP90', name: 'Übergreifend', department: 'Zahlungsverkehr', sourceNodeIds: ['P003', 'P006'] }
    return stateOf(MASTER.ist, { tom: [...MASTER.tom, block] })
  }
  const unnamed = (): XmlBoardState => {
    const block = { ...newCapability([]), id: 'CAP91', name: '', department: 'Zahlungsverkehr', sourceNodeIds: ['P003', 'P006'] }
    return stateOf(MASTER.ist, { tom: [...MASTER.tom, block] })
  }
  const notes = (state: XmlBoardState, rootId: string, locale?: Locale) => extractPartialState(state, rootId, locale).notes

  it('sagt, wenn es die Stelle nur im IST gibt (leerer SOLL-Teil)', () => {
    expect(notes(istOnly(), 'P005')).toEqual(['Die Stelle „P005“ gibt es im SOLL nicht (nur im IST): Der SOLL-Teil des Teilstands ist leer.'])
    expect(notes(istOnly(), 'P005', 'en')).toEqual(['Position “P005” does not exist in the target state (only in the current state): the target part of the partial state is empty.'])
    expect(notes(istOnly(), 'P005', 'fr')).toEqual([
      'Le poste «\u00A0P005\u00A0» n’existe pas dans la situation cible (uniquement dans la situation actuelle)\u00A0: la partie cible de l’état partiel est vide.',
    ])
  })

  it('sagt, wenn es die Stelle nur im SOLL gibt (leerer IST-Teil)', () => {
    expect(notes(sollOnly(), 'P020')).toEqual(['Die Stelle „P020“ gibt es im IST nicht (neue Stelle im SOLL): Der IST-Teil des Teilstands ist leer.'])
    expect(notes(sollOnly(), 'P020', 'en')).toEqual(['Position “P020” does not exist in the current state (new position in the target state): the current part of the partial state is empty.'])
    expect(notes(sollOnly(), 'P020', 'fr')).toEqual([
      'Le poste «\u00A0P020\u00A0» n’existe pas dans la situation actuelle (nouveau poste dans la situation cible)\u00A0: la partie actuelle de l’état partiel est vide.',
    ])
  })

  it('sagt, wenn ein Funktionsblock über den Ausschnitt hinausreicht (mit Namen, sonst mit der Kennung)', () => {
    expect(notes(spanning(), 'P002')).toEqual(['Der Funktionsblock „Übergreifend“ (CAP90) reicht über den Ausschnitt hinaus und bleibt im Gesamtstand.'])
    expect(notes(spanning(), 'P002', 'en')).toEqual(['The functional block “Übergreifend” (CAP90) extends beyond the excerpt and stays in the complete state.'])
    expect(notes(spanning(), 'P002', 'fr')).toEqual(['Le bloc fonctionnel «\u00A0Übergreifend\u00A0» (CAP90) dépasse l’extrait et reste dans l’état complet.'])
    expect(notes(unnamed(), 'P002')).toEqual(['Der Funktionsblock „CAP91“ (CAP91) reicht über den Ausschnitt hinaus und bleibt im Gesamtstand.'])
    expect(notes(unnamed(), 'P002', 'fr')).toEqual(['Le bloc fonctionnel «\u00A0CAP91\u00A0» (CAP91) dépasse l’extrait et reste dans l’état complet.'])
  })

  it('meldet nichts, wenn der Ausschnitt vollständig ist, in keiner Sprache', () => {
    for (const locale of ['de', 'en', 'fr'] as const) expect(notes(MASTER, 'P002', locale)).toEqual([])
  })

  it('wirft bei einer unbekannten Wurzel weiterhin die deutsche Fehlermeldung (Ausnahmen bleiben deutsch)', () => {
    expect(() => extractPartialState(MASTER, 'GIBT-ES-NICHT', 'fr')).toThrow('Die Stelle „GIBT-ES-NICHT“ gibt es weder im IST noch im SOLL')
  })

  describe('Bezeichnung einer Stelle ohne Bezeichnung und Namen', () => {
    const unnamedRoot = (): XmlBoardState => stateOf(updateNode(updateNode(MASTER.ist, 'P002', { title: '', name: '' }), 'P005', { title: '' }))

    it.each([
      [undefined, 'P002 Stelle'],
      ['de', 'P002 Stelle'],
      ['en', 'P002 Position'],
      ['fr', 'P002 Poste'],
    ] as const)('nennt sie in %s „%s“', (locale, label) => {
      expect(listSplitCandidates(unnamedRoot(), 2, locale).find((candidate) => candidate.rootId === 'P002')?.label).toBe(label)
    })

    it('nimmt sonst Bezeichnung oder Namen, die Eingabe bleibt unübersetzt', () => {
      const labels = listSplitCandidates(unnamedRoot(), 2, 'fr').map((candidate) => candidate.label)
      expect(labels).toEqual(['P002 Poste', 'P005 Karl Kredit', 'P008 Abteilungsleitung Compliance'])
    })
  })
})
