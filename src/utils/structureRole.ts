import type { EmployeeNode, StructureRole } from '../types.ts'

/**
 * Strukturrollen nach der bankinternen Kompetenzordnung (Ziff. 5.2.1 bis 5.2.5), in der Reihenfolge der Auswahl im
 * Dialog. Die Rolle einer Stelle steht im Datensatz (`structureRole`) oder wird aus der Stellenbezeichnung erkannt.
 */
export const STRUCTURE_ROLES: readonly StructureRole[] = [
  'vorstand',
  'bereichsleitung',
  'abteilungsleitung',
  'gruppenleitung',
  'teamleitung',
  'fachstruktur',
]

export const STRUCTURE_ROLE_LABELS: Readonly<Record<StructureRole, string>> = {
  vorstand: 'Vorstand',
  bereichsleitung: 'Bereichsleitung',
  abteilungsleitung: 'Abteilungsleitung',
  gruppenleitung: 'Gruppenleitung',
  teamleitung: 'Team-/Sachgebietsleitung',
  fachstruktur: 'Fachstruktur',
}

/** Erläuterung der Rolle für den Dialog, jeweils im Sinne der Prüfregeln in governanceCheck.ts. */
export const STRUCTURE_ROLE_HINTS: Readonly<Record<StructureRole, string>> = {
  vorstand: 'Der Vorstand ist keine Führungsebene unter dem Vorstand.',
  bereichsleitung: '1. disziplinarische Führungsebene unter dem Vorstand.',
  abteilungsleitung: '2. disziplinarische Führungsebene unter dem Vorstand.',
  gruppenleitung: '3. disziplinarische Führungsebene unter dem Vorstand.',
  teamleitung: 'Nur fachliche Koordination, keine disziplinarische Führung: Unterstellte Stellen lösen eine Warnung aus.',
  fachstruktur: 'Fachlaufbahn ohne Weisungsbefugnis: Unterstellte Stellen lösen eine Warnung aus.',
}

/** Bereichs-, Abteilungs- und Gruppenleitung bilden die Führungsebenen 1 bis 3 unter dem Vorstand (Ziff. 5.2.1). */
export const LEADERSHIP_LEVELS: Readonly<Partial<Record<StructureRole, number>>> = {
  bereichsleitung: 1,
  abteilungsleitung: 2,
  gruppenleitung: 3,
}

export function isStructureRole(value: unknown): value is StructureRole {
  return typeof value === 'string' && (STRUCTURE_ROLES as readonly string[]).includes(value)
}

/** Ende eines Wortes: `\b` zählt Umlaute nicht als Buchstaben und passt deshalb nicht. */
const WORD_END = '(?![a-zäöüß])'
/** „Leiter“, „Leiterin“ oder „Leitung“, auch mit „des“ oder „der“, vor dem Namen der Einheit („Leiter Abteilung Kredit“). */
const LEADER_OF = 'leit(?:er|erin|ung)\\s+(?:(?:des|der)\\s+)?'

const pattern = (...alternatives: string[]) => new RegExp(alternatives.join('|'), 'i')

/**
 * Muster der Rollen mit Leitungsfunktion in der Reihenfolge der Prüfung: Die erste passende Rolle gilt. Die Stämme
 * („Bereichsleit“) erfassen Leiter, Leiterin und Leitung samt Zusätzen wie „Bereichsleiter/in“; umgestellte
 * Bezeichnungen („Leiter Abteilung Kredit“) und „Team Lead“ sind eigens aufgeführt. Bewusst nicht erfasst sind
 * mehrdeutige Bezeichnungen wie „Head of Ordering“: Für sie gilt die Näherung aus Unterstellten und Grade.
 */
const LEADERSHIP_PATTERNS: readonly (readonly [StructureRole, RegExp])[] = [
  ['bereichsleitung', pattern('bereichsleit', `${LEADER_OF}(?:zentral)?bereichs?${WORD_END}`)],
  ['abteilungsleitung', pattern('abteilungsleit', `${LEADER_OF}abteilungs?${WORD_END}`)],
  ['gruppenleitung', pattern('gruppenleit', `${LEADER_OF}gruppe${WORD_END}`)],
  [
    'teamleitung',
    pattern('teamleit', 'sachgebietsleit', `team\\s?lead(?:er)?${WORD_END}`, `${LEADER_OF}(?:team|sachgebiets?)${WORD_END}`),
  ],
]

/** Fachlaufbahn: Fachstruktur, Fachexperten, Spezialisten und Experten. */
const FACH_PATTERN = /fachstruktur|fachlaufbahn|fachexpert|fachspezialist|spezialist|specialist|expert/i
/** Mit einem Leitungsbegriff ist eine Stelle mit Fachbezug („Leiter Expertenteam“) keine reine Fachstelle. */
const LEADERSHIP_WORD = /leit|head|lead|manager|führ|chief|direktor|director/i
const BOARD_PATTERN = /vorstand|vorständ/i

/**
 * Erkennt die Strukturrolle aus der Stellenbezeichnung; `undefined`, wenn nichts erkannt wird. Dann nutzt die Prüfung
 * ihre Näherung. Bereichs-, Abteilungs-, Gruppen- und Teamleitung haben Vorrang vor Fachstruktur und Vorstand:
 * „Bereichsleiter Vorstandsstab“ ist eine Bereichsleitung.
 */
export function detectStructureRole(title: string): StructureRole | undefined {
  for (const [role, rolePattern] of LEADERSHIP_PATTERNS) {
    if (rolePattern.test(title)) return role
  }
  if (FACH_PATTERN.test(title) && !LEADERSHIP_WORD.test(title)) return 'fachstruktur'
  if (BOARD_PATTERN.test(title)) return 'vorstand'
  return undefined
}

/** Die ausdrücklich gesetzte Strukturrolle, sonst die aus der Stellenbezeichnung erkannte; `undefined` = nicht bekannt. */
export function structureRoleOf(node: Pick<EmployeeNode, 'structureRole' | 'title'>): StructureRole | undefined {
  return node.structureRole ?? detectStructureRole(node.title)
}

/** Angaben, die für „automatisch aus dem Titel ableiten“ stehen. */
const AUTOMATIC = new Set(['', '-', '–', 'auto', 'automatisch', 'automatisch aus titel ableiten', 'ohne'])

/**
 * Liest eine Strukturrolle aus Text (Schnelleingabe, CSV, Frontmatter): die Kennung („gruppenleitung“) oder ein
 * Klartext, den `detectStructureRole` erkennt („Teamleiter“, „Fachexperte“).
 * @returns `null` bei „automatisch“ oder ohne Angabe, `undefined`, wenn die Angabe keine Rolle bezeichnet
 */
export function parseStructureRole(raw: string): StructureRole | null | undefined {
  const text = raw.trim()
  if (AUTOMATIC.has(text.toLowerCase())) return null
  const key = text.toLowerCase().replace(/[^a-zäöüß]/g, '')
  return STRUCTURE_ROLES.find((role) => role === key) ?? detectStructureRole(text)
}
