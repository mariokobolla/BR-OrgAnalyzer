import type { EmployeeNode, OrgTree } from '../types.ts'
import { displayName, isObsLocation, isVacant, normalizeLocation } from './betrvg.ts'
import { flattenTree, indexTree } from './tree.ts'

/**
 * Prüfung der Konzern-Regelungsabrede zwischen der Bank SE und der Service-Gesellschaft (OBS): Eine Stelle der OBS im
 * Organigramm der Bank SE und jede Berichtslinie zwischen OBS und Bank ist ein Konflikt (`analyzeObsConflicts`). Die
 * Konflikte sind Alarme und werden in Oberfläche und Beschlussvorlage gesondert hervorgehoben, blockieren aber nichts.
 * Auch dafür gilt: keine Klarnamen der Gesellschaften und kein voller Vertragstitel, nur die Bezeichnungen und Ziffern
 * unten. Die Prüfung gegen die bankinterne Kompetenzordnung steht in governanceCheck.ts.
 */

/** Konflikte mit der Konzern-Regelungsabrede (Bank SE / Service-Gesellschaft OBS), siehe `analyzeObsConflicts`. */
export type ObsRule = 'OBS_EINGLIEDERUNG' | 'OBS_WEISUNGSLINIE'

export interface ObsConflict {
  rule: ObsRule
  /** Betroffene Stellen: bei einer Eingliederung die Stelle, bei einer Berichtslinie Führungskraft und Unterstellte */
  nodeIds: string[]
  /** OBS-Konflikte betreffen den Betriebsrat stets, auch wenn die OBS-Stelle selbst außerhalb seiner Zuständigkeit liegt */
  brRelevant: boolean
  title: string
  text: string
  /** Fundstelle in der Regelungsabrede */
  source: string
}

/** Kurzbezeichnung der Regelungsabrede in Fundstellen und Alarmtexten (bewusst ohne Klarnamen und vollen Titel). */
const OBS_AGREEMENT = 'Konzern-Regelungsabrede (Matrix- und Weisungsverbot)'

/** Fundstellen der Regeln in der Konzern-Regelungsabrede. */
export const OBS_SOURCES: Readonly<Record<ObsRule, string>> = {
  OBS_EINGLIEDERUNG: `${OBS_AGREEMENT}, Ziff. 1 b)`,
  OBS_WEISUNGSLINIE: `${OBS_AGREEMENT}, Ziff. 1 a)`,
}

/** Bezeichnung des Konflikts in Zusammenfassung, Live-Erkennung und Beschlussvorlage. */
export const OBS_CONFLICT_LABEL = 'Regelungsabrede-Konflikt (OBS Saarbrücken)'

/** Titel und Text des Warnkastens, den Oberfläche und Beschlussvorlage bei einem OBS-Konflikt zeigen. */
export const OBS_NOTICE_TITLE = 'Rechtlicher Sonderprüfhinweis'
export const OBS_NOTICE_TEXT =
  `Konflikt mit der ${OBS_AGREEMENT} zwischen Bank SE und Service-Gesellschaft (OBS, Saarbrücken). Das Gremium muss ` +
  'die Trennung der Gesellschaften und das Matrixverbot gem. Ziff. 1 der Vereinbarung einfordern.'

/** Standort für extern geführte Stellen ohne nähere Angabe; solche Stellen zählen nicht als Stelle der Bank. */
const EXTERNAL_LOCATION = 'EXT'

/** „P007 Gregor Exempel“ bzw. „P009 (vakant)“: Stelle in den Alarmtexten. */
function positionName(node: EmployeeNode): string {
  return isVacant(node) ? `${node.id} (vakant)` : `${node.id} ${displayName(node)}`
}

/** Stelle der Bank im Sinne der Regelungsabrede: weder bei der OBS noch an einem nicht näher bestimmten externen Standort. */
function isBankPosition(node: EmployeeNode): boolean {
  const location = normalizeLocation(node.location)
  return location !== '' && !isObsLocation(location) && location !== EXTERNAL_LOCATION
}

/**
 * Prüft den SOLL-Zustand gegen die Konzern-Regelungsabrede zwischen der Bank SE und der Service-Gesellschaft (OBS).
 * Anders als die Kompetenzordnung gilt sie unabhängig von Änderungen und von der BR-Zuständigkeit: Jede Stelle am
 * OBS-Standort (Saarbrücken) im Organigramm der Bank SE und jede Berichtslinie zwischen OBS und Bank ist ein Konflikt.
 * Die Konflikte betreffen den Betriebsrat stets (`brRelevant`), auch wenn die OBS-Stelle selbst außerhalb seiner
 * Zuständigkeit liegt.
 *
 * - Ziff. 1 b): Stelle der OBS im Organigramm der Bank SE (`OBS_EINGLIEDERUNG`, eine Meldung je Stelle)
 * - Ziff. 1 a): Berichtslinie zwischen einer Stelle der Bank und einer OBS-Stelle in beide Richtungen
 *   (`OBS_WEISUNGSLINIE`, eine Meldung je Linie, Führungskraft zuerst)
 */
export function analyzeObsConflicts(newTree: OrgTree): ObsConflict[] {
  const nodes = flattenTree(newTree)
  const byId = indexTree(newTree)
  const conflicts: ObsConflict[] = []

  for (const node of nodes) {
    if (!isObsLocation(node.location)) continue
    conflicts.push({
      rule: 'OBS_EINGLIEDERUNG',
      nodeIds: [node.id],
      brRelevant: true,
      title: `${positionName(node)}: Eingliederung in das Organigramm der Bank SE`,
      text:
        '🚨 Unzulässige gesellschaftsübergreifende Eingliederung: Stelle ' +
        `${positionName(node)} aus Saarbrücken (OBS) darf nicht im Organigramm der Bank SE abgebildet werden ` +
        `[Ziff. 1 b) ${OBS_AGREEMENT}].`,
      source: OBS_SOURCES.OBS_EINGLIEDERUNG,
    })
  }

  for (const node of nodes) {
    const manager = node.managerId === null ? undefined : byId.get(node.managerId)
    if (!manager) continue
    const crossing =
      (isObsLocation(manager.location) && isBankPosition(node)) || (isBankPosition(manager) && isObsLocation(node.location))
    if (!crossing) continue
    conflicts.push({
      rule: 'OBS_WEISUNGSLINIE',
      nodeIds: [manager.id, node.id],
      brRelevant: true,
      title: `Berichtslinie ${manager.id} → ${node.id}`,
      text:
        '🚨 Verstoß gegen Weisungsverbot / Matrixverbot: Berichtslinie zwischen ' +
        `${manager.id} (${normalizeLocation(manager.location)}) und ${node.id} (${normalizeLocation(node.location)}) ` +
        'unzulässig. Es existiert keine Matrixorganisation; fachliche und disziplinarische Weisungen sind ' +
        `gesellschaftsfremd unzulässig [Ziff. 1 a) ${OBS_AGREEMENT}].`,
      source: OBS_SOURCES.OBS_WEISUNGSLINIE,
    })
  }

  return conflicts
}
