/**
 * Standort-Kürzel, z. B. 'FRA'. Unbekannte Kürzel sind zulässig, begründen aber keine BR-Zuständigkeit.
 * 'SBR' (Saarbrücken) ist der Standort der Service-Gesellschaft (OBS), siehe OBS_LOCATION in utils/betrvg.ts.
 */
export type LocationCode = string

/**
 * Strukturrolle einer Stelle nach der bankinternen Kompetenzordnung (Ziff. 5.2.1 bis 5.2.5): Bereichs-, Abteilungs- und
 * Gruppenleitung bilden die disziplinarischen Führungsebenen; Team-/Sachgebietsleitung und Fachstruktur führen nicht.
 */
export type StructureRole =
  | 'vorstand'
  | 'bereichsleitung'
  | 'abteilungsleitung'
  | 'gruppenleitung'
  | 'teamleitung'
  | 'fachstruktur'

/**
 * Eine Person auf einer Planstelle. Mehrere Personen können sich eine Stelle teilen (n:1, z. B. Job-Sharing mit 60 % und
 * 40 %): Die Kapazität einer Stelle beträgt höchstens 1,0 FTE, die Arbeitszeitanteile der Personen füllen sie.
 */
export interface PositionOccupant {
  /** Eindeutige Kennung der Person, siehe EmployeeNode.personnelNumber; optional */
  personnelNumber?: string
  /** Name; leer, wenn nur die Personalnummer bekannt ist */
  name: string
  /** Arbeitszeitanteil der Person in FTE (0,1 bis 1,0) */
  fte: number
  isInternal: boolean
}

/** Eine Stelle im Organigramm (besetzt oder vakant). */
export interface EmployeeNode {
  /** Eindeutige Kennung der Planstelle, z. B. 'P003' – unabhängig von der Person, die sie besetzt */
  id: string
  /**
   * Stelleninhaber/in; leer oder eine Vakanz-Kennzeichnung („vakant“, „N.N.“) = vakante Stelle, siehe isVacant. Bei
   * mehreren Besetzungen (`occupants`) stehen hier alle Namen, getrennt durch „ / “.
   */
  name: string
  /**
   * Eindeutige Kennung der Person (Personalnummer oder Benutzerkennung, z. B. 'b10003'); optional.
   * Ordnet eine Person im Vergleich von IST und SOLL auch dann zu, wenn sie die Stelle wechselt.
   * Fehlt sie, gilt der Name.
   */
  personnelNumber?: string
  /** Stellenbezeichnung / Funktion */
  title: string
  /**
   * Strukturrolle der Planstelle; optional. Fehlt sie, leitet die Prüfung gegen die Kompetenzordnung die Rolle aus der
   * Stellenbezeichnung ab (siehe structureRoleOf in utils/structureRole.ts) und nutzt sonst Näherungen.
   */
  structureRole?: StructureRole
  /**
   * Stelle einer/eines leitenden Angestellten (§ 5 Abs. 3 BetrVG); optional, nur gesetzt, wenn zutreffend. Für Maßnahmen auf
   * dieser Stelle gilt statt der Zustimmung nach § 99 BetrVG die Mitteilung nach § 105 BetrVG; ihre Vakanz begründet keine
   * Ausschreibung nach § 93 BetrVG und der Wegfall keine Verbleibsanfrage. Ob der Status vorliegt, richtet sich nach
   * Arbeitsvertrag und tatsächlicher Stellung (§ 5 Abs. 3 Satz 2 BetrVG), nicht nach der Bezeichnung.
   */
  isExecutive?: boolean
  /**
   * Stellenanteil in FTE (0,1 bis 1,0); optional. Fehlt er, gilt 1,0 (Vollzeit). Nur ein von 1,0 abweichender Wert wird
   * gespeichert, siehe utils/fte.ts. Bei einer einzelnen Besetzung ist er der Arbeitszeitanteil der Person und – ohne
   * `positionCapacity` – zugleich die Kapazität der Stelle; bei einer Vakanz ist er die Kapazität; bei mehreren
   * Besetzungen steht er nicht am Knoten, sondern in `occupants`.
   */
  fte?: number
  /**
   * Kapazität der Planstelle in FTE (0,1 bis 1,0); optional. Sie wird nur gespeichert, wenn sie vom Standard abweicht:
   * Standard ist bei mehreren Besetzungen 1,0, sonst der Stellenanteil `fte` (bzw. 1,0). So behalten ältere Stände mit
   * einer Person je Stelle ihre Bedeutung, und eine einzelne 60-%-Kraft auf einer 1,0-Stelle (Teilvakanz von 0,4 FTE)
   * ist ausdrücklich darstellbar. Siehe utils/occupancy.ts.
   */
  positionCapacity?: number
  /**
   * Besetzungen einer Stelle mit mehreren Personen (n:1); nur gesetzt, wenn mehr als eine Person die Stelle besetzt.
   * Die Person einer einzelnen Besetzung steht in `name`, `personnelNumber`, `fte` und `isInternal`. Maßgeblich für alle
   * Auswertungen ist `getNodeOccupants` in utils/occupancy.ts.
   */
  occupants?: PositionOccupant[]
  /**
   * Besetzungsvorschläge (§ 613a-Zuordnung) für eine vakante oder teilvakante Stelle, z. B. aus dem Übergangs-Export für
   * einen neuen Arbeitgeber (utils/carveOut.ts). Ein Vorschlag besetzt die Stelle nicht und ändert keinen Befund; er
   * lässt sich übernehmen (utils/pool.ts, `acceptSuggestedOccupant`). Nur gesetzt, wenn es Vorschläge gibt; wer die
   * Stelle bereits besetzt, steht nicht mehr darin.
   */
  suggestedOccupants?: PositionOccupant[]
  /** Eingruppierung; null = keine Angabe (z. B. AT) */
  grade: number | null
  location: LocationCode
  /** Eigene Abteilung/Einheit; leer = wird von der Führungskraft geerbt */
  department: string
  isInternal: boolean
  /** Aus dem Standort abgeleitet: Standorte des Betriebsrats Frankfurt, siehe BR_LOCATIONS in utils/betrvg.ts */
  isBrRelevant: boolean
  /** ID der direkten Führungskraft; null = oberste Ebene */
  managerId: string | null
  children: EmployeeNode[]
}

/** Organisation als Liste der Stellen der obersten Ebene. */
export type OrgTree = EmployeeNode[]

/**
 * Stand des Übergangs (§ 613a BGB) für eine Person in Pool 2. Das Arbeitsverhältnis geht kraft Gesetzes über, eine
 * Zustimmung braucht es nicht; offen ist nur, ob die Person widerspricht (§ 613a Abs. 6 BGB):
 * `pending` = offen, ein Widerspruch ist noch möglich (Standard, auch bei fehlender Angabe; auch solange die Unterrichtung
 * nach § 613a Abs. 5 BGB fehlt oder fehlerhaft ist, denn dann läuft die Frist nicht), `no_objection` = die Frist ist ohne
 * Widerspruch abgelaufen, `consented` = die Person hat auf den Widerspruch verzichtet (bzw. dem Übergang zugestimmt). Ein
 * Widerspruch ist kein Stand, sondern verschiebt die Person nach Pool 1 (`objected613a`).
 */
export type TransferConsent = 'pending' | 'no_objection' | 'consented'

/**
 * Person im Mitarbeiter-Pool des SOLL: Sie hat dort keine Planstelle mehr. Der Mitarbeiter-Pool besteht aus zwei
 * getrennten Pools: Pool 1 (`transfer` fehlt): ohne Stelle, Verbleib ungeklärt (Alt-Arbeitgeber), Pool 2
 * (`transfer === true`): Übergang zum neuen Arbeitgeber (§ 613a BGB). Die Angaben zur bisherigen Stelle sind eine
 * Momentaufnahme: Der Pool bleibt aussagekräftig, auch wenn die Stelle im SOLL entfallen ist oder neu besetzt wird.
 */
export interface PoolPerson {
  /** Bisherige Stelle der Person (im IST, sonst im SOLL); leer, wenn unbekannt */
  oldNodeId: string
  /** Name; leer, wenn nur die Personalnummer bekannt ist */
  name: string
  /** Eindeutige Kennung der Person, siehe EmployeeNode.personnelNumber */
  personnelNumber?: string
  oldTitle: string
  oldGrade: number | null
  oldLocation: LocationCode
  /** Wirksame Abteilung der bisherigen Stelle */
  oldDepartment: string
  isInternal: boolean
  /** Stellenanteil der bisherigen Stelle in FTE; fehlt er, gilt 1,0, siehe EmployeeNode.fte */
  fte?: number
  /** Hinweis zum Grund, z. B. aus der TOM-Planung: Abbau, Übergang, Neubewerbung; erscheint im Pool und in der Vorlage */
  note?: string
  /**
   * Die Person geht nach der Planung im Betriebsübergang (§ 613a BGB) an eine andere Gesellschaft über (Pool 2). Sie liegt
   * im Pool, weil sie im SOLL keine Planstelle hat, zählt aber weder als Verbleibsanfrage noch für die
   * Weiterbeschäftigungsprüfung: Ein Übergang ist kein Personalabbau. Fehlt die Angabe, liegt die Person in Pool 1.
   */
  transfer?: boolean
  /** Pool 2: Stand des Übergangs (Widerspruch noch möglich, Frist abgelaufen, Verzicht); fehlt die Angabe, gilt `pending` */
  transferConsent?: TransferConsent
  /**
   * Pool 2: Zugang der Unterrichtung nach § 613a Abs. 5 BGB bei der Person (ISO-Datum JJJJ-MM-TT). Mit ihm beginnt die
   * Widerspruchsfrist von einem Monat (§ 613a Abs. 6 BGB, siehe `calculateObjectionDeadline` in betrvg.ts); fehlt er, ist
   * die Unterrichtung nicht erfasst.
   */
  transferNoticeDate?: string
  /**
   * Die Person hat dem Übergang ihres Arbeitsverhältnisses widersprochen (§ 613a Abs. 6 BGB) und ist deshalb von Pool 2
   * nach Pool 1 gewechselt: Sie bleibt beim Alt-Arbeitgeber, ihr Verbleib ist ungeklärt, und sie zählt bei den
   * Verbleibsanfragen (§ 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG) mit.
   */
  objected613a?: boolean
  /** Pool 2: geplante Zielstelle beim neuen Arbeitgeber (Stellen-ID); Grundlage für den Übergangs-Export (carveOut.ts) */
  suggestedTargetId?: string
}

/**
 * Anlass einer Versetzung. MANAGER_WECHSEL: andere Stelle der Führungskraft mit einer anderen Führungsperson (dieselbe Person
 * in einer neuen Rolle ist kein Führungswechsel). PERSONALUNION: Die Person übernimmt die Stelle zusätzlich und bleibt auf
 * ihrer bisherigen Stelle (`concurrentNodeId`) – keine Einstellung.
 */
export type TransferReason =
  | 'MANAGER_WECHSEL'
  | 'ABTEILUNGS_WECHSEL'
  | 'STANDORT_WECHSEL'
  | 'STELLEN_WECHSEL'
  | 'PERSONALUNION'

interface FindingBase {
  /** ID der betroffenen Stelle */
  nodeId: string
  /** Alter oder neuer Standort liegt in der Zuständigkeit des Betriebsrats */
  brRelevant: boolean
  /**
   * Betrifft eine/n leitende/n Angestellte/n (§ 5 Abs. 3 BetrVG), siehe EmployeeNode.isExecutive: keine Zustimmung nach
   * § 99 BetrVG, sondern Mitteilung nach § 105 BetrVG, und keine Verbleibsanfrage. Nur gesetzt, wenn zutreffend.
   */
  executive?: true
}

/** Indiz für eine Versetzung (§ 95 Abs. 3, § 99 BetrVG) */
export interface TransferFinding extends FindingBase {
  kind: 'VERSETZUNG_99'
  reasons: TransferReason[]
  /** Betroffene Person; nur gesetzt, wenn sich mehrere Personen die Stelle teilen (n:1) */
  personName?: string
  /** Stelle der Person im IST, wenn sie auf eine andere Stelle wechselt (Grund STELLEN_WECHSEL); `nodeId` ist die neue Stelle */
  fromNodeId?: string
  /** Bei PERSONALUNION: Stelle im SOLL, auf der die Person weiterhin steht; `nodeId` ist die zusätzliche Stelle */
  concurrentNodeId?: string
  /** Bei PERSONALUNION ohne Personalnummer: nur anhand des Namens als dieselbe Person erkannt */
  byName?: true
  /**
   * Die Stelle der Führungskraft bleibt, aber eine andere Person führt sie (z. B. Nachbesetzung). Für sich keine Versetzung,
   * nur Teil des Gesamtbilds; nur gesetzt, wenn zutreffend.
   */
  leaderChanged?: true
  /** Bei STELLEN_WECHSEL bzw. PERSONALUNION: Für die bisherige und die neue Stelle ist keine Eingruppierung erfasst */
  gradeUnknown?: true
  /** Bei STELLEN_WECHSEL bzw. PERSONALUNION: Die neue Stelle führt, keine bisherige Stelle der Person hat geführt */
  intoLeadership?: true
  oldManagerId: string | null
  newManagerId: string | null
  oldDepartment: string
  newDepartment: string
  oldLocation: string
  newLocation: string
}

/**
 * Ein-/Umgruppierung (§ 99 BetrVG); EINGRUPPIERUNG = Richtung nicht bestimmbar. Ohne Grades auf beiden Seiten
 * (`oldGrade` und `newGrade` null) ist es die offene Ein-/Umgruppierung beim Wechsel in eine Leitungsfunktion.
 */
export interface RegradeFinding extends FindingBase {
  kind: 'HOEHERGRUPPIERUNG' | 'RUECKGRUPPIERUNG' | 'EINGRUPPIERUNG'
  /** Betroffene Person; nur gesetzt, wenn sich mehrere Personen die Stelle teilen (n:1) */
  personName?: string
  oldGrade: number | null
  newGrade: number | null
  /**
   * Wechsel in eine Leitungsfunktion: Die Stelle im SOLL führt (unterstellte Stellen oder Leitungsrolle), keine Stelle der
   * Person im IST hat geführt – beim Stellenwechsel, bei Personalunion oder auf derselben Stelle
   */
  intoLeadership?: true
}

/** Unbesetzte Stelle oder freie Teilkapazität – interne Ausschreibung prüfen (§ 93 BetrVG) */
export interface VacancyFinding extends FindingBase {
  kind: 'NEUE_STELLE_93'
  /**
   * NEU = neu geschaffen; FREI_GEWORDEN = bisher besetzt; GEAENDERT = schon im IST vakant, aber verändert;
   * TEILVAKANZ = die Stelle bleibt besetzt, aber ein Teil ihrer Kapazität ist neu frei (z. B. 40 % nach dem Weggang einer
   * Teilzeitkraft, auch § 9 TzBfG)
   */
  origin: 'NEU' | 'FREI_GEWORDEN' | 'GEAENDERT' | 'TEILVAKANZ'
  /** Bisherige Besetzung bei FREI_GEWORDEN bzw. die ausgeschiedene Besetzung bei TEILVAKANZ, sonst leer */
  previousPersonName: string
  /** Freie Kapazität in FTE (nur bei TEILVAKANZ) */
  openFte?: number
  /** Stelle im SOLL, auf die die bisherige Besetzung wechselt (nur bei FREI_GEWORDEN) */
  movedToNodeId?: string
  /** Die bisherige Besetzung bleibt im SOLL auf dieser anderen Stelle, die Personalunion endet (nur bei FREI_GEWORDEN) */
  remainsOnNodeId?: string
  /** Die bisherige Besetzung liegt im Mitarbeiter-Pool (nur bei FREI_GEWORDEN), siehe PoolFinding */
  personInPool?: boolean
}

/** Mehr direkte Mitarbeitende als MAX_DIRECT_REPORTS */
export interface SpanFinding extends FindingBase {
  kind: 'FUEHRUNGSSPANNE'
  directReports: number
  /** Direkte Mitarbeitende im IST; null = Stelle im IST nicht vorhanden */
  previousDirectReports: number | null
}

/** Person ist im IST nicht auf dieser Stelle geführt – Einstellung/Versetzung (§ 99 BetrVG) */
export interface ArrivalFinding extends FindingBase {
  kind: 'ZUGANG_99'
  isNewPosition: boolean
  personName: string
  /** Status der Person; nur gesetzt, wenn sich mehrere Personen die Stelle teilen (n:1), sonst gilt der der Stelle */
  personIsInternal?: boolean
  /** Bisherige Besetzung der Stelle; leer = vakant bzw. Stelle neu */
  previousPersonName: string
  /** Personen, die weiter auf der Stelle stehen: Die Person kommt zu einer teilweise besetzten Stelle hinzu (n:1) */
  sharedWith?: string
}

export interface DepartureFinding extends FindingBase {
  kind: 'WEGFALL'
  /** true = Stelle entfällt; false = Stelle bleibt, bisherige Besetzung entfällt */
  positionRemoved: boolean
  /** Bisherige Besetzung; leer = Stelle war vakant */
  personName: string
  /** Status der Person; nur gesetzt, wenn sich mehrere Personen die Stelle teilten (n:1), sonst gilt der der Stelle */
  personIsInternal?: boolean
  /** Stelle im SOLL, auf der die bisherige Besetzung künftig geführt wird (Stelle entfällt, Person wechselt) */
  movedToNodeId?: string
  /**
   * Ende einer Personalunion: Die bisherige Besetzung bleibt im SOLL auf dieser anderen Stelle, die sie schon im IST
   * innehatte. Keine Verbleibsanfrage.
   */
  remainsOnNodeId?: string
  /** Bei `remainsOnNodeId` ohne Personalnummer: nur anhand des Namens als dieselbe Person erkannt */
  byName?: true
  /**
   * Die bisherige Besetzung liegt im Mitarbeiter-Pool: Die Verbleibsanfrage steht dort (PoolFinding) und wird nicht
   * zusätzlich gezählt.
   */
  personInPool?: boolean
}

/**
 * Person im Mitarbeiter-Pool: ohne Planstelle, Verbleib ungeklärt – eine offene Verbleibsanfrage (§ 102 Abs. 3 Nr. 3,
 * §§ 111 ff. BetrVG). `nodeId` ist die bisherige Stelle der Person (leer, wenn unbekannt); der Befund gehört an keine
 * Kachel, sondern in den Pool.
 */
export interface PoolFinding extends FindingBase {
  kind: 'VERBLEIB_POOL'
  /** Position der Person in der Liste des Mitarbeiter-Pools */
  poolIndex: number
  personName: string
  /** Leer, wenn keine Personalnummer gepflegt ist */
  personnelNumber: string
  oldTitle: string
  oldGrade: number | null
  oldLocation: string
  oldDepartment: string
  isInternal: boolean
  /** Nur gesetzt, wenn die Person im Betriebsübergang übergeht (Pool 2): keine Verbleibsanfrage, siehe PoolPerson.transfer */
  transfer?: boolean
  /** Pool 2: Stand des Übergangs, siehe PoolPerson.transferConsent */
  transferConsent?: TransferConsent
  /** Pool 2: Zugang der Unterrichtung nach § 613a Abs. 5 BGB, siehe PoolPerson.transferNoticeDate */
  transferNoticeDate?: string
  /** Pool 1: Die Person hat dem Übergang widersprochen (§ 613a Abs. 6 BGB), siehe PoolPerson.objected613a */
  objected613a?: boolean
  /** Pool 2: geplante Zielstelle beim neuen Arbeitgeber, siehe PoolPerson.suggestedTargetId */
  suggestedTargetId?: string
  /** Nur gesetzt mit Hinweis zum Grund, siehe PoolPerson.note */
  note?: string
}

/** Externe Besetzung kommt hinzu oder ersetzt Eigenpersonal – Unterrichtung (§ 80 Abs. 2 BetrVG), Personalplanung (§ 92 BetrVG) */
export interface ExternalStaffFinding extends FindingBase {
  kind: 'FREMDPERSONAL_92'
  /**
   * NEU = neue Stelle mit externer Besetzung; VAKANZ_BESETZT = bisher vakante Stelle; EIGENPERSONAL_ERSETZT =
   * bisher intern besetzt; EXTERNE_ERSETZT = bisher extern besetzt; STATUSWECHSEL = dieselbe Person war im IST intern
   */
  origin: 'NEU' | 'VAKANZ_BESETZT' | 'EIGENPERSONAL_ERSETZT' | 'EXTERNE_ERSETZT' | 'STATUSWECHSEL'
  /** Externe Person auf der Stelle */
  personName: string
  /** Bisherige Besetzung der Stelle; leer = vakant, Stelle neu oder STATUSWECHSEL */
  previousPersonName: string
}

/**
 * Geänderte Stellenbezeichnung, geänderter Status intern/extern, geänderter Arbeitszeitanteil oder eine neue Person auf der
 * Stelle der Führungskraft – jeweils bei gleicher Person und gleicher Stelle
 */
export interface PositionChangeFinding extends FindingBase {
  kind: 'STELLENAENDERUNG'
  /** Betroffene Person; nur gesetzt, wenn sich mehrere Personen die Stelle teilen (n:1) */
  personName?: string
  oldTitle: string
  newTitle: string
  oldIsInternal: boolean
  newIsInternal: boolean
  /** Arbeitszeitanteil der Person im IST und im SOLL in FTE; nur gesetzt, wenn er sich ändert */
  oldFte?: number
  newFte?: number
  /**
   * Die Stelle der Führungskraft bleibt, aber eine andere Person führt sie (z. B. Nachbesetzung): für sich keine
   * Versetzung (§ 95 Abs. 3 BetrVG); nur gesetzt, wenn zutreffend
   */
  leaderChanged?: true
}

export type DiffFinding =
  | TransferFinding
  | RegradeFinding
  | VacancyFinding
  | SpanFinding
  | ArrivalFinding
  | DepartureFinding
  | ExternalStaffFinding
  | PositionChangeFinding
  | PoolFinding

export type FindingKind = DiffFinding['kind']

/**
 * Besetzung der übertragenen Stellen im Übergangs-Export für einen neuen Arbeitgeber (utils/carveOut.ts):
 * - `assigned`: die Stellen gehen direkt mit den besetzten Personen über (§ 613a BGB)
 * - `vacantWithSuggestion`: formale Vakanzen (§ 93 BetrVG) mit den bisherigen Personen als Besetzungsvorschlag
 * - `vacantClean`: nur unbesetzte Planstellen ohne Namen und ohne Vorschlag (freie Ausschreibung)
 */
export type CarveOutOccupancyMode = 'assigned' | 'vacantWithSuggestion' | 'vacantClean'

/** Welche Pool-Personen der Übergangs-Export einbezieht: Pool 2 (Übergang), beide Pools oder keine. */
export type CarveOutPoolScope = 'transferPool' | 'allPools' | 'none'

export interface DiffResult {
  /** In SOLL-Baumreihenfolge, entfallene Stellen und Personen im Mitarbeiter-Pool am Ende */
  findings: DiffFinding[]
  /** Mitarbeiter-Pool, gegen den verglichen wurde; für den Datenstand der Markdown-Datei */
  pool: readonly PoolPerson[]
  summary: {
    positionsOld: number
    positionsNew: number
    brRelevantOld: number
    brRelevantNew: number
  }
}

/**
 * Gewicht eines Befunds der Prüfung gegen die bankinterne Kompetenzordnung: Eine Warnung weist auf eine Abweichung von
 * einer Regel hin, ein Hinweis auf eine Genehmigungs- oder Beteiligungspflicht. Beides blockiert nichts.
 */
export type GovernanceSeverity = 'warning' | 'info'

/** Prüfregeln gegen die bankinterne Kompetenzordnung, siehe utils/governanceCheck.ts */
export type GovernanceRuleId =
  | 'LEITUNGSSPANNE_KRITISCH'
  | 'LEITUNGSSPANNE_ERHOEHT'
  | 'LEITUNGSSPANNE_GERING'
  | 'FUEHRUNGSEBENEN'
  | 'BERICHTSLINIE_TEAMLEITUNG'
  | 'BERICHTSLINIE_GLEICHE_STUFE'
  | 'BERICHTSLINIE_FACHSTRUKTUR'
  | 'BERICHTSLINIE_REIHENFOLGE'
  | 'BERICHTSLINIE_EBENE'
  | 'STELLENKAPAZITAET'
  | 'GRADING_COMMITTEE'
  | 'PLANSTELLENMEHRUNG'
  | 'MARISK'

/** Befund der Prüfung gegen die bankinterne Kompetenzordnung (nicht blockierend). */
export interface GovernanceFinding {
  rule: GovernanceRuleId
  severity: GovernanceSeverity
  /** Betroffene Stellen: je Stelle bzw. Berichtslinie die beteiligten, bei übergreifenden Hinweisen alle Anlässe */
  nodeIds: string[]
  /** Mindestens eine betroffene Stelle liegt in der Zuständigkeit des Betriebsrats */
  brRelevant: boolean
  /** Vollständige Meldung einschließlich der Fundstelle in eckigen Klammern */
  text: string
  /** Fundstelle in der Kompetenzordnung, z. B. 'Ziff. 5.2.3 Kompetenzordnung' */
  source: string
}

/** Kopfdaten der Beschlussvorlage */
export interface MeetingMeta {
  /** Bezeichnung der Reorganisation, z. B. 'Reorganisation PWM' */
  title: string
  /** Betroffener Fachbereich */
  division: string
  /** ISO-Datum (JJJJ-MM-TT) oder leer */
  meetingDate: string
  /** Tagesordnungspunkt, z. B. '4.1 Reorganisation Business Services' */
  agendaItem: string
  /**
   * Übergangsmandat (§ 21a BetrVG, bis zu 6 Monate): Der Betriebsrat nimmt die Beteiligungsrechte für einen abgespaltenen
   * Betriebsteil wahr, z. B. beim neuen Arbeitgeber ohne bestehendes IST. Optional; fehlt die Angabe, gilt „nein“.
   */
  transitionMandate?: boolean
  /**
   * Eingang der Unterrichtung durch den Arbeitgeber (ISO-Datum JJJJ-MM-TT): Mit der vollständigen Unterrichtung beginnt die
   * Wochenfrist des Betriebsrats nach § 99 Abs. 3 BetrVG. Optional; fehlt die Angabe, gibt es keine Fristüberwachung.
   */
  hearingReceivedDate?: string
  /**
   * `false`: Die Unterrichtung ist unvollständig, die Frist läuft noch nicht (sie beginnt erst mit der vollständigen
   * Unterrichtung). Optional; fehlt die Angabe, gilt die Unterrichtung als vollständig.
   */
  hearingComplete?: boolean
  /**
   * Stichtag des Betriebsübergangs (Day 1, ISO-Datum JJJJ-MM-TT): Beginn der TSA-Laufzeit und der Frist des Übergangsmandats
   * (§ 21a BetrVG: spätestens sechs Monate nach Wirksamwerden). Projektweite Angabe, gepflegt am Stand der Bank SE. Optional;
   * fehlt sie, gibt es keinen Fristenzähler.
   */
  transferDate?: string
  /** Der Wahlvorstand für die Betriebsratswahl bei der Käufer-Niederlassung ist bestellt (§ 21a Abs. 1 BetrVG). Optional; fehlt die Angabe, gilt „nein“. */
  electionCommitteeAppointed?: boolean
  /** Das Übergangsmandat wurde durch Vereinbarung um weitere sechs Monate verlängert (insgesamt höchstens zwölf). Optional; fehlt die Angabe, gilt „nein“. */
  mandateExtended?: boolean
}

/** Stand der Beschlussfassung des Betriebsrats zu einer zustimmungspflichtigen Einzelmaßnahme (§ 99 BetrVG). */
export type BrDecisionStatus = 'open' | 'approved' | 'rejected' | 'postponed'

/**
 * Beschluss des Betriebsrats zu einer zustimmungspflichtigen Einzelmaßnahme (§ 99 BetrVG). Der Schlüssel der Maßnahme steht
 * in `decisions` des Datenstands (siehe utils/decisions.ts); ohne Eintrag ist die Maßnahme offen.
 */
export interface BrDecision {
  status: BrDecisionStatus
  /** Verweigerungsgründe nach § 99 Abs. 2 Nr. 1 bis 6 BetrVG (aufsteigend); gelten bei `rejected` */
  reasonNos?: number[]
  /** Fristverlängerung bzw. nachgeforderte Unterlagen: Frist bis (ISO-Datum JJJJ-MM-TT); gilt bei `postponed` */
  extensionUntil?: string
  /** Begründung bzw. Anmerkung zum Beschluss */
  note?: string
}

/**
 * Funktionsblock (Capability) im Target Operating Model (TOM): eine Aufgabe einer Abteilung an einem Standort mit ihrem
 * Stellenvolumen in FTE. Der IST-Teil ergibt sich aus dem Organigramm (`reverseEngineerTom`), der SOLL-Teil ist die
 * Planung: Wie viele FTE bleiben in der Bank SE, gehen im Betriebsübergang (§ 613a BGB) an die Käufer-Gesellschaft über
 * oder fallen weg, und wie viele kommen neu hinzu? Alle FTE-Werte sind auf zwei Nachkommastellen gerundet.
 */
export interface TomCapability {
  /** Eindeutige Kennung, z. B. 'CAP01' */
  id: string
  /** Funktionsblock bzw. Aufgabe, z. B. 'Inlands- & SEPA-Zahlungsverkehr' */
  name: string
  /** Abteilung des Funktionsblocks; leer = ohne Abteilung */
  department: string
  location: LocationCode
  /** Grade für neu geschaffene Stellen des Funktionsblocks; null = keine Angabe */
  targetGrade: number | null
  /** Stellenvolumen im IST: Summe der Kapazität der zugeordneten Stellen (`sourceNodeIds`), vakante eingeschlossen */
  istFte: number
  /** SOLL: bleibt in der Bank SE (Alt-AG) */
  sollKeepFte: number
  /** SOLL: geht im Betriebsübergang (§ 613a BGB) an die Käufer-Gesellschaft über */
  sollTransferFte: number
  /** SOLL: fällt netto weg (Abbau) */
  sollCutFte: number
  /** SOLL: geplanter Aufbau neuer FTE (neue Stellen, § 93 BetrVG) */
  sollNewFte: number
  /**
   * SOLL: Kapazität in der Bank SE, die für den Übergangsdienstleistungsvertrag (TSA, Transitional Service Agreement) zugunsten
   * der Käufer-Niederlassung zeitlich befristet gebunden ist: Die Personen bleiben in der Bank SE und erbringen den Service.
   * Optional; fehlt die Angabe, gilt 0. Am Tag 1 zählt sie wie der dauerhafte Verbleib zu den Stellen der Bank SE (IST =
   * Verbleib + TSA + Übergang + Abbau, siehe `capabilityDifference` in utils/tom.ts); nach Ablauf des TSA entfällt der Bedarf.
   */
  tsaFte?: number
  /**
   * Laufzeit des TSA in Monaten ab Day 1. Optional; fehlt sie, gilt die Laufzeit des Szenarios (`ScenarioParameters.tsaMonths`),
   * sonst 36 Monate (siehe utils/tsa.ts).
   */
  tsaDurationMonths?: number
  /**
   * Vom Betriebsrat ermittelter Mindest-Kapazitätsbedarf der Funktion in FTE zur Prozessabsicherung (Funktionsbilanz). Optional;
   * fehlt die Angabe, ist der Bedarf nicht erfasst und die Funktionsbilanz trifft keine Aussage.
   */
  operationalDemandFte?: number
  /** Stellen des IST, aus denen der Funktionsblock besteht; leer bei einem von Hand angelegten Funktionsblock */
  sourceNodeIds: string[]
  /** Begründung bzw. Anmerkung zur Planung */
  rationale: string
}

/** FTE-Bilanz des TOM, siehe `summarizeTom` in utils/tom.ts. */
export interface TomSummary {
  /** Summe des IST-Volumens aller Funktionsblöcke */
  istFte: number
  keepFte: number
  transferFte: number
  cutFte: number
  newFte: number
  /** Stellenvolumen der Bank SE im SOLL: Verbleib plus TSA-Kapazität plus Aufbau */
  sollFte: number
  /** IST-FTE ohne Zuordnung (> 0) bzw. mehr zugeordnet als vorhanden (< 0), summiert über alle Funktionsblöcke */
  differenceFte: number
  /** Funktionsblöcke, deren Verbleib, TSA, Übergang und Abbau nicht dem IST-Volumen entsprechen */
  unbalancedIds: string[]
  /** Betriebsänderung bzw. Sozialplan prüfen: Abbau, Übergang oder weniger Stellenvolumen in der Bank SE als im IST */
  socialPlanAlert: boolean
  /**
   * Köpfe (Personen), nicht FTE: Das Arbeitsrecht (§ 111 BetrVG, § 17 KSchG) zählt Köpfe. Nur gesetzt, wenn die Zahlen
   * aus dem IST-Organigramm berechnet wurden (`capabilityHeads`): interne Personen auf den Stellen aller Funktionsblöcke
   */
  istHeads?: number
  /** Köpfe auf Stellen, die bei „Bestand vorläufig fortschreiben“ (Listenreihenfolge) auf Abbau fallen: ein Anhaltswert */
  cutHeads?: number
  /** Köpfe auf Stellen, die bei „Bestand vorläufig fortschreiben“ auf Übergang (§ 613a BGB) fallen: ein Anhaltswert */
  transferHeads?: number
  /** Von Abbau oder Übergang sind mehr Köpfe als FTE betroffen (Teilzeit) */
  headsExceedFte?: boolean
  /** Für das TSA gebundene Kapazität (Summe der `tsaFte`); nur gesetzt, wenn sie größer als 0 ist. Sie zählt zu `sollFte`. */
  tsaFte?: number
}

// ---------------------------------------------------------------------------------------------------------------------
// Restrukturierungs-Cockpit 2.0: bilaterales Modell (Bank SE und Käufer-Niederlassung), Szenarien, TSA, Perimeter

/**
 * Perimeter-Triage einer Organisationseinheit (Teilbaum): `retained` = verbleibt in der Bank SE (Out-of-Scope), `carveout` =
 * geht im Betriebsübergang (§ 613a BGB) an die Käufer-Niederlassung über, `hybrid` = hybride Einheit (Split, Reorganisation
 * und TSA). Eine Einheit ohne Angabe ist noch nicht triagiert.
 */
export type PerimeterStatus = 'retained' | 'carveout' | 'hybrid'

/**
 * Reifegrad (Stage-Gate) einer Einheit: 1 Baseline erfasst, 2 in Bearbeitung / TOM-Entwurf, 3 BR-Ausschuss geprüft,
 * 4 Beschluss gefasst (Frozen). Ohne Angabe gilt 1.
 */
export type StageGate = 1 | 2 | 3 | 4

/** Triage und Reifegrad einer Einheit; Teilbäume erben die Angabe des nächsthöheren Vorfahren mit Angabe. */
export interface UnitTag {
  perimeter?: PerimeterStatus
  stage?: StageGate
}

/** Angaben je Einheit; Schlüssel ist die Stellen-ID der Wurzel der Einheit (Führungsstelle des Teilbaums). */
export type UnitTags = Readonly<Record<string, UnitTag>>

/** Urheber eines Szenarios: die Arbeitgeberseite (Management-Plan) oder der Betriebsrat (Gegenentwurf). */
export type ScenarioAuthor = 'management' | 'works_council'

/** Planungsparameter eines Szenarios. */
export interface ScenarioParameters {
  /** Standard-Laufzeit des TSA in Monaten für Funktionsblöcke ohne eigene Laufzeit (`tsaDurationMonths`); Standard 36 */
  tsaMonths: number
  /** Ziel-Übergangsquote: Anteil des IST-Volumens (FTE), der im Betriebsübergang übergehen soll (0 bis 1) */
  targetTransferRatio: number
}

/**
 * Ein Restrukturierungsszenario: eine vollständige TOM-Planung (Funktionsblöcke mit Verbleib, TSA, Übergang, Abbau, Aufbau und
 * Mindestbedarf) samt Parametern, z. B. der Management-Plan oder der Gegenentwurf des Betriebsrats. Das Board hält mehrere
 * Szenarien parallel; das aktive Szenario ist zugleich das TOM des Boards (siehe utils/scenarios.ts und utils/board.ts).
 */
export interface RestructuringScenario {
  /** Eindeutige Kennung, z. B. 'mgmt_proposal', 'br_alternative', 'tsa_optimized' oder eine erzeugte Kennung */
  id: string
  name: string
  description: string
  author: ScenarioAuthor
  tom: TomCapability[]
  parameters: ScenarioParameters
  /** ISO-Datum (JJJJ-MM-TT) der Anlage */
  createdAt: string
}

/** Grund eines tatsächlichen Ausscheidens (geordneter Austritt, kein Personalabbau durch Kündigung). */
export type DepartureReason = 'retirement' | 'partial_retirement' | 'termination_agreement' | 'resignation' | 'other'

/**
 * Person, die geordnet aus dem Unternehmen ausscheidet (Rente, Altersteilzeit, Aufhebungsvertrag …): Sie ist der vierte
 * Zustand des Erhaltungssatzes der Personenbilanz (utils/personBalance.ts) und damit keine „verlorene“ Person.
 */
export interface Departure {
  /** Bisherige Stelle der Person im IST; leer, wenn unbekannt */
  oldNodeId: string
  /** Name; leer, wenn nur die Personalnummer bekannt ist */
  name: string
  /** Eindeutige Kennung der Person, siehe EmployeeNode.personnelNumber */
  personnelNumber?: string
  /** Stellenanteil der Person in FTE; fehlt er, gilt 1,0 */
  fte?: number
  reason: DepartureReason
  /** Anmerkung, z. B. Austrittsdatum */
  note?: string
}

/** Datenstand einer Gesellschaft (Entity) im bilateralen Modell: IST, SOLL, Mitarbeiter-Pool und TOM. */
export interface EntityData {
  ist: OrgTree
  soll: OrgTree
  sollPool: readonly PoolPerson[]
  tom: readonly TomCapability[]
}

/**
 * Eingabe der bilateralen Auswertung (utils/reconciliation.ts): die Bank SE (Alt-AG, abgebende Gesellschaft), die
 * Käufer-Niederlassung (aufnehmender Arbeitgeber; `null` bzw. fehlend, solange sie noch nicht angelegt ist) und das
 * Ausscheiden. Das TOM der Bank SE ist das des aktiven Szenarios.
 */
export interface BilateralInput {
  bank: EntityData
  buyer?: EntityData | null
  departures?: readonly Departure[]
  /** Parameter des aktiven Szenarios (TSA-Laufzeit, Zielquote); ohne Angabe gelten 36 Monate */
  parameters?: ScenarioParameters
}
