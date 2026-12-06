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

/** Eine Stelle im Organigramm (besetzt oder vakant). */
export interface EmployeeNode {
  /** Eindeutige Kennung der Planstelle, z. B. 'P003' – unabhängig von der Person, die sie besetzt */
  id: string
  /** Stelleninhaber/in; leer oder eine Vakanz-Kennzeichnung („vakant“, „N.N.“) = vakante Stelle, siehe isVacant */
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
   * Stellenanteil in FTE (0,1 bis 1,0); optional. Fehlt er, gilt 1,0 (Vollzeit). Nur ein von 1,0 abweichender Wert wird
   * gespeichert, siehe utils/fte.ts. Grundlage der FTE-Bilanz im TOM-Designer.
   */
  fte?: number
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
 * Person im Mitarbeiter-Pool des SOLL: Sie hat dort keine Planstelle mehr, ihr Verbleib ist ungeklärt. Die Angaben zur
 * bisherigen Stelle sind eine Momentaufnahme: Der Pool bleibt aussagekräftig, auch wenn die Stelle im SOLL entfallen ist
 * oder neu besetzt wird.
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
   * Die Person geht nach der Planung im Betriebsübergang (§ 613a BGB) an eine andere Gesellschaft über. Sie liegt im Pool,
   * weil sie im SOLL keine Planstelle hat, zählt aber weder als Verbleibsanfrage noch für die Weiterbeschäftigungsprüfung:
   * Ein Übergang ist kein Personalabbau.
   */
  transfer?: boolean
}

export type TransferReason = 'MANAGER_WECHSEL' | 'ABTEILUNGS_WECHSEL' | 'STANDORT_WECHSEL' | 'STELLEN_WECHSEL'

interface FindingBase {
  /** ID der betroffenen Stelle */
  nodeId: string
  /** Alter oder neuer Standort liegt in der Zuständigkeit des Betriebsrats */
  brRelevant: boolean
}

/** Indiz für eine Versetzung (§ 95 Abs. 3, § 99 BetrVG) */
export interface TransferFinding extends FindingBase {
  kind: 'VERSETZUNG_99'
  reasons: TransferReason[]
  /** Stelle der Person im IST, wenn sie auf eine andere Stelle wechselt (Grund STELLEN_WECHSEL); `nodeId` ist die neue Stelle */
  fromNodeId?: string
  oldManagerId: string | null
  newManagerId: string | null
  oldDepartment: string
  newDepartment: string
  oldLocation: string
  newLocation: string
}

/** Ein-/Umgruppierung (§ 99 BetrVG); EINGRUPPIERUNG = Richtung nicht bestimmbar */
export interface RegradeFinding extends FindingBase {
  kind: 'HOEHERGRUPPIERUNG' | 'RUECKGRUPPIERUNG' | 'EINGRUPPIERUNG'
  oldGrade: number | null
  newGrade: number | null
}

/** Unbesetzte Stelle – interne Ausschreibung prüfen (§ 93 BetrVG) */
export interface VacancyFinding extends FindingBase {
  kind: 'NEUE_STELLE_93'
  /** NEU = neu geschaffen; FREI_GEWORDEN = bisher besetzt; GEAENDERT = schon im IST vakant, aber verändert */
  origin: 'NEU' | 'FREI_GEWORDEN' | 'GEAENDERT'
  /** Bisherige Besetzung bei FREI_GEWORDEN, sonst leer */
  previousPersonName: string
  /** Stelle im SOLL, auf die die bisherige Besetzung wechselt (nur bei FREI_GEWORDEN) */
  movedToNodeId?: string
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
  /** Bisherige Besetzung der Stelle; leer = vakant bzw. Stelle neu */
  previousPersonName: string
}

export interface DepartureFinding extends FindingBase {
  kind: 'WEGFALL'
  /** true = Stelle entfällt; false = Stelle bleibt, bisherige Besetzung entfällt */
  positionRemoved: boolean
  /** Bisherige Besetzung; leer = Stelle war vakant */
  personName: string
  /** Stelle im SOLL, auf der die bisherige Besetzung künftig geführt wird (Stelle entfällt, Person wechselt) */
  movedToNodeId?: string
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
  /** Nur gesetzt, wenn die Person im Betriebsübergang übergeht: keine Verbleibsanfrage, siehe PoolPerson.transfer */
  transfer?: boolean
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

/** Geänderte Stellenbezeichnung oder geänderter Status intern/extern bei gleicher Person */
export interface PositionChangeFinding extends FindingBase {
  kind: 'STELLENAENDERUNG'
  oldTitle: string
  newTitle: string
  oldIsInternal: boolean
  newIsInternal: boolean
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
  /** Stellenvolumen im IST: Summe der FTE der zugeordneten Stellen (`sourceNodeIds`), vakante eingeschlossen */
  istFte: number
  /** SOLL: bleibt in der Bank SE (Alt-AG) */
  sollKeepFte: number
  /** SOLL: geht im Betriebsübergang (§ 613a BGB) an die Käufer-Gesellschaft über */
  sollTransferFte: number
  /** SOLL: fällt netto weg (Abbau) */
  sollCutFte: number
  /** SOLL: geplanter Aufbau neuer FTE (neue Stellen, § 93 BetrVG) */
  sollNewFte: number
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
  /** Stellenvolumen der Bank SE im SOLL: Verbleib plus Aufbau */
  sollFte: number
  /** IST-FTE ohne Zuordnung (> 0) bzw. mehr zugeordnet als vorhanden (< 0), summiert über alle Funktionsblöcke */
  differenceFte: number
  /** Funktionsblöcke, deren Verbleib, Übergang und Abbau nicht dem IST-Volumen entsprechen */
  unbalancedIds: string[]
  /** Betriebsänderung bzw. Sozialplan prüfen: Abbau, Übergang oder weniger Stellenvolumen in der Bank SE als im IST */
  socialPlanAlert: boolean
}
