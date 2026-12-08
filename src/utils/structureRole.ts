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
 * Schreibweise ohne Akzente und mit einfachem Apostroph, wie sie die englischen und französischen Muster unten prüfen:
 * „Chef d’équipe“ und „Chef d'equipe“ ergeben dasselbe. Die deutschen Muster prüfen weiter die Bezeichnung selbst.
 */
function foldTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘ʼ´`]/g, "'")
    .replace(/\s+/g, ' ')
}

/** Muster für die Schreibweise ohne Akzente: am Anfang einer Bezeichnung oder hinter einem Nichtbuchstaben, Wortende mit `END`. */
const foreign = (...alternatives: string[]) => new RegExp(`(?:^|[^a-z])(?:${alternatives.join('|')})`, 'i')
const END = '(?![a-z])'

/** Französische Leitungsbezeichnung („Directeur“, „Cheffe“, „Responsable“) und ihre Verbindung zur Einheit („de“, „du“, „de la“, „d’“). */
const FR_HEAD = '(?:directeur|directrice|direction|chef|cheffe|responsable)'
const FR_OF = "(?:\\s+de\\s+la\\s+|\\s+de\\s+l'\\s*|\\s+(?:de|du|des)\\s+|\\s+d'\\s*)"

/**
 * Englische und französische Bezeichnungen der Rollen mit Leitungsfunktion, in derselben Reihenfolge wie
 * `LEADERSHIP_PATTERNS` und erst nach ihnen geprüft: „Division Head“, „Head of Department“, „Chef de groupe“, „Responsable
 * d’équipe“ (auch die Namen aus der französischen Oberfläche wie „Direction de division“). „Group Head of …“ meint meist den
 * Konzern („Group Head of Compliance“) und zählt nicht.
 */
const FOREIGN_LEADERSHIP_PATTERNS: readonly (readonly [StructureRole, RegExp])[] = [
  [
    'bereichsleitung',
    foreign(`division\\s+head${END}`, `head\\s+of\\s+(?:the\\s+)?division${END}`, `${FR_HEAD}${FR_OF}division${END}`),
  ],
  [
    'abteilungsleitung',
    foreign(`department\\s+head${END}`, `head\\s+of\\s+(?:the\\s+)?department${END}`, `${FR_HEAD}${FR_OF}departement${END}`),
  ],
  [
    'gruppenleitung',
    foreign(`group\\s+head${END}(?!\\s+of\\b)`, `head\\s+of\\s+(?:the\\s+)?group${END}`, `${FR_HEAD}${FR_OF}groupe${END}`),
  ],
  [
    'teamleitung',
    foreign(
      `team\\s*lead(?:er)?${END}`,
      `team\\s+head${END}`,
      `head\\s+of\\s+(?:the\\s+)?team${END}`,
      `team\\s*/\\s*section\\s+lead(?:er)?${END}`,
      `${FR_HEAD}${FR_OF}equipe${END}`,
      `responsable${FR_OF}domaine${END}`,
    ),
  ],
]

/** Weitere Bezeichnungen der Fachlaufbahn: „Analyst“ (auch „Analystin“, „Analyste“), „Chargé de mission“, „Chargée d’affaires“. */
const FOREIGN_FACH_PATTERN = foreign(`analyst(?:in(?:nen)?|en|es?)?${END}`, "chargee?\\s+(?:(?:de|du|des)(?![a-z])|d')")
/** Französische Leitungsbegriffe: Mit ihnen ist eine Stelle mit Fachbezug („Responsable des experts“) keine reine Fachstelle. */
const FOREIGN_LEADERSHIP_WORD = foreign(`responsable${END}`, `directeur${END}`, `directrice${END}`, "chef(?:fe)?\\s+(?:(?:de|du|des)(?![a-z])|d')")
const FOREIGN_BOARD_PATTERN = foreign(
  `management\\s+board${END}`,
  `executive\\s+board${END}`,
  `board\\s+member${END}`,
  `directoire${END}`,
)

/** Erkannte Rollen je Bezeichnung: Prüfungen und Anzeige fragen dieselben Titel je Stelle oft ab (große Organisationen). */
const detected = new Map<string, StructureRole | undefined>()
const MAX_CACHED_TITLES = 5000

/**
 * Erkennt die Strukturrolle aus der Stellenbezeichnung; `undefined`, wenn nichts erkannt wird. Dann nutzt die Prüfung
 * ihre Näherung. Bereichs-, Abteilungs-, Gruppen- und Teamleitung haben Vorrang vor Fachstruktur und Vorstand:
 * „Bereichsleiter Vorstandsstab“ ist eine Bereichsleitung. Neben den deutschen Bezeichnungen gelten die englischen und
 * französischen („Division Head“, „Team Leader“, „Chef de département“, „Specialist“, „Analyst“, „Spécialiste“,
 * „Management Board“, „Directoire“); wo beide passen, entscheidet die deutsche.
 */
export function detectStructureRole(title: string): StructureRole | undefined {
  if (detected.has(title)) return detected.get(title)
  const role = detect(title)
  if (detected.size >= MAX_CACHED_TITLES) detected.clear()
  detected.set(title, role)
  return role
}

function detect(title: string): StructureRole | undefined {
  const folded = foldTitle(title)
  for (const [role, rolePattern] of LEADERSHIP_PATTERNS) {
    if (rolePattern.test(title)) return role
  }
  for (const [role, rolePattern] of FOREIGN_LEADERSHIP_PATTERNS) {
    if (rolePattern.test(folded)) return role
  }
  const specialist = FACH_PATTERN.test(title) || FACH_PATTERN.test(folded) || FOREIGN_FACH_PATTERN.test(folded)
  if (specialist && !LEADERSHIP_WORD.test(title) && !FOREIGN_LEADERSHIP_WORD.test(folded)) return 'fachstruktur'
  if (BOARD_PATTERN.test(title) || FOREIGN_BOARD_PATTERN.test(folded)) return 'vorstand'
  return undefined
}

/** Die ausdrücklich gesetzte Strukturrolle, sonst die aus der Stellenbezeichnung erkannte; `undefined` = nicht bekannt. */
export function structureRoleOf(node: Pick<EmployeeNode, 'structureRole' | 'title'>): StructureRole | undefined {
  return node.structureRole ?? detectStructureRole(node.title)
}

/** Angaben, die für „automatisch aus dem Titel ableiten“ stehen (deutsch, englisch und französisch). */
const AUTOMATIC = new Set([
  '',
  '-',
  '–',
  'auto',
  'automatisch',
  'automatisch aus titel ableiten',
  'ohne',
  'automatic',
  'automatique',
  'none',
  'sans',
  'derive automatically from title',
  'déduire automatiquement du titre',
])

/**
 * Liest eine Strukturrolle aus Text (Schnelleingabe, CSV, Frontmatter): die Kennung („gruppenleitung“) oder ein
 * Klartext, den `detectStructureRole` erkennt („Teamleiter“, „Fachexperte“, „Division Head“, „Direction de groupe“ – auch die
 * Bezeichnungen der Oberfläche in Englisch und Französisch).
 * @returns `null` bei „automatisch“ oder ohne Angabe, `undefined`, wenn die Angabe keine Rolle bezeichnet
 */
export function parseStructureRole(raw: string): StructureRole | null | undefined {
  const text = raw.trim()
  if (AUTOMATIC.has(text.toLowerCase())) return null
  const key = text.toLowerCase().replace(/[^a-zäöüß]/g, '')
  return STRUCTURE_ROLES.find((role) => role === key) ?? detectStructureRole(text)
}
