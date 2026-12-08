import type { EmployeeNode, OrgTree } from '../types.ts'
import { TEXTS } from '../i18n/areas/governance.ts'
import type { Locale } from '../i18n/locale.ts'
import { isObsLocation, normalizeLocation } from './betrvg.ts'
import { positionName } from './findingText.ts'
import { flattenTree, indexTree } from './tree.ts'

/**
 * Prüfung der Konzern-Regelungsabrede zwischen der Bank SE und der Service-Gesellschaft (OBS): Eine Stelle der OBS im
 * Organigramm der Bank SE und jede Berichtslinie zwischen OBS und Bank ist ein Konflikt (`analyzeObsConflicts`). Die
 * Konflikte sind Alarme und werden in Oberfläche und Beschlussvorlage gesondert hervorgehoben, blockieren aber nichts.
 * Auch dafür gilt: keine Klarnamen der Gesellschaften und kein voller Vertragstitel, nur die Bezeichnungen und Ziffern
 * unten. Die Prüfung gegen die bankinterne Kompetenzordnung steht in governanceCheck.ts.
 *
 * Die Texte stehen in `i18n/areas/governance.ts`. Die deutschen Konstanten unten gehören zur Beschlussvorlage und bleiben
 * unverändert; die Oberfläche liest dieselben Texte über die Funktionen `obs…` in ihrer Sprache.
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

const GERMAN = TEXTS.de.obs

/** Fundstellen der Regeln in der Konzern-Regelungsabrede (deutsch, mit Kurzbezeichnung der Abrede). */
export const OBS_SOURCES: Readonly<Record<ObsRule, string>> = GERMAN.sources

/** Bezeichnung des Konflikts in Zusammenfassung, Live-Erkennung und Beschlussvorlage. */
export const OBS_CONFLICT_LABEL = GERMAN.conflictLabel

/** Titel und Text des Warnkastens, den Oberfläche und Beschlussvorlage bei einem OBS-Konflikt zeigen. */
export const OBS_NOTICE_TITLE = GERMAN.noticeTitle
export const OBS_NOTICE_TEXT = GERMAN.noticeText

/** `OBS_SOURCES` in der Sprache der Oberfläche. */
export function obsSources(locale: Locale = 'de'): Readonly<Record<ObsRule, string>> {
  return TEXTS[locale].obs.sources
}

/** `OBS_CONFLICT_LABEL` in der Sprache der Oberfläche. */
export function obsConflictLabel(locale: Locale = 'de'): string {
  return TEXTS[locale].obs.conflictLabel
}

/** `OBS_NOTICE_TITLE` in der Sprache der Oberfläche. */
export function obsNoticeTitle(locale: Locale = 'de'): string {
  return TEXTS[locale].obs.noticeTitle
}

/** `OBS_NOTICE_TEXT` in der Sprache der Oberfläche. */
export function obsNoticeText(locale: Locale = 'de'): string {
  return TEXTS[locale].obs.noticeText
}

/** Standort für extern geführte Stellen ohne nähere Angabe; solche Stellen zählen nicht als Stelle der Bank. */
const EXTERNAL_LOCATION = 'EXT'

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
 *
 * `locale` bestimmt die Sprache von Titel, Alarmtext und Fundstelle (Oberfläche); die Beschlussvorlage ruft die Prüfung
 * ohne Angabe auf und erhält stets Deutsch.
 */
export function analyzeObsConflicts(newTree: OrgTree, locale: Locale = 'de'): ObsConflict[] {
  const nodes = flattenTree(newTree)
  const byId = indexTree(newTree)
  const conflicts: ObsConflict[] = []
  const texts = TEXTS[locale].obs

  for (const node of nodes) {
    if (!isObsLocation(node.location)) continue
    const name = positionName(node, locale)
    conflicts.push({
      rule: 'OBS_EINGLIEDERUNG',
      nodeIds: [node.id],
      brRelevant: true,
      title: texts.integrationTitle(name),
      text: texts.integrationText(name),
      source: texts.sources.OBS_EINGLIEDERUNG,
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
      title: texts.lineTitle(manager.id, node.id),
      text: texts.lineText(manager.id, normalizeLocation(manager.location), node.id, normalizeLocation(node.location)),
      source: texts.sources.OBS_WEISUNGSLINIE,
    })
  }

  return conflicts
}
