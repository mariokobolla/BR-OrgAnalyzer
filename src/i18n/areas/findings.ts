import type { Locale } from '../locale.ts'
import type { AreaExemptions } from './types.ts'

/** Direkte Mitarbeitende mit Zahl, je Sprache gebeugt: Deutsch ohne Singular, Französisch mit Singular schon bei Null. */
const reportsDe = (count: number) => `${count} direkte Mitarbeitende`
const reportsEn = (count: number) => `${count} ${count === 1 ? 'direct report' : 'direct reports'}`
const reportsFr = (count: number) => `${count} ${count < 2 ? 'subordonné direct' : 'subordonnés directs'}`

/**
 * Texte der Prüfpunkte aus findingText.ts: Maßnahmen, Badges, Begründungen, rechtliche Einordnung, Rückmeldungen nach
 * Aktionen und die Beschriftungen von Stellen, Standorten und Grades. Die deutsche Fassung muss den bisherigen Texten
 * Zeichen für Zeichen entsprechen (die Beschlussvorlage nutzt sie).
 */
export const de = {
  /** Beschriftungen von Stellen, Personen, Standorten und Grades (Hilfsfunktionen am Anfang von findingText.ts) */
  labels: {
    /** „P009 (vakant)“ */
    vacant: 'vakant',
    /** Vakante Stelle ohne Bezeichnung: „P009 Stelle (vakant)“ */
    position: 'Stelle',
    /** „P005 ohne Bezeichnung, Grade 9, FRA“ */
    untitled: 'ohne Bezeichnung',
    noLocation: 'ohne Standort',
    noManager: 'keine (oberste Ebene)',
    /** Abteilung oder Standort ohne Eintrag */
    notSpecified: 'ohne Angabe',
    ungraded: 'ohne Eingruppierung',
    grade: (grade: number) => `Grade ${grade}`,
    /** Kurzform ohne Grade: „Höhergruppierung ohne → G11“ */
    shortUngraded: 'ohne',
    shortGrade: (grade: number) => `G${grade}`,
    /** Klarnamen der Standorte nach Kürzel, siehe `LOCATION_LABELS` in betrvg.ts */
    locations: {
      FRA: 'Frankfurt am Main',
      DUS: 'Düsseldorf',
      HAM: 'Hamburg',
      ESS: 'Essen',
      HAN: 'Hannover',
      MUE: 'Münster',
      BRE: 'Bremen',
      ROT: 'Rottweil',
      SBR: 'Saarbrücken',
      PAR: 'Paris',
      TUN: 'Tunis',
      EXT: 'Extern',
    },
  },

  /** Zustände, die in mehreren Befunden vorkommen */
  states: {
    absent: 'nicht vorhanden',
    vacant: 'vakant',
    gone: 'nicht mehr vorhanden',
    leftPosition: 'nicht mehr auf dieser Stelle',
    unknown: 'unbekannt',
    filledBy: (person: string) => `besetzt mit ${person}`,
    filledInternally: (person: string) => `intern besetzt mit ${person}`,
    filledExternally: (person: string) => `extern besetzt mit ${person}`,
  },

  /** Trenner zwischen mehreren Angaben zum bisherigen bzw. geplanten Zustand */
  stateSeparator: '; ',

  /** Betrifft der Befund eine Person unter mehreren auf der Stelle (n:1), steht sie vor Badge und Begründung. */
  withPerson: (person: string, text: string) => `${person}: ${text}`,

  /** Anteil als Prozent und FTE: „40 % (0,4 FTE)“ */
  share: (percent: string, fte: string) => `${percent} (${fte} FTE)`,

  /** Besetzung einer Stelle in Worten: „Laura Hoffmann: 60 % von 100 % besetzt, 40 % offen“ */
  occupation: {
    filled: (name: string, occupied: string, capacity: string) => `${name}: ${occupied} von ${capacity} besetzt`,
    filledOpen: (name: string, occupied: string, capacity: string, open: string) =>
      `${name}: ${occupied} von ${capacity} besetzt, ${open} offen`,
  },

  /** VERSETZUNG_99 */
  transfer: {
    measure: 'Versetzung',
    badge: (reasons: string) => `§ 99 Versetzung: ${reasons}`,
    positionChange: {
      badge: (from: string) => `Stellenwechsel von ${from}`,
      /** Bisherige Stelle unbekannt: „Stellenwechsel von anderer Stelle“ */
      otherPosition: 'anderer Stelle',
      reason: (from: string) => `Wechsel auf eine andere Stelle (bisher ${from})`,
      position: (label: string) => `Stelle: ${label}`,
    },
    managerChange: {
      badge: (managerId: string) => `neue Führungskraft ${managerId}`,
      badgeNone: 'künftig ohne Führungskraft',
      reason: 'Disziplinarischer Führungswechsel',
      manager: (label: string) => `Führungskraft: ${label}`,
    },
    departmentChange: {
      badge: (department: string) => `Abteilung ${department}`,
      reason: (from: string, to: string) => `Wechsel der Abteilung/Einheit (${from} → ${to})`,
      department: (name: string) => `Abteilung: ${name}`,
    },
    locationChange: {
      badge: (location: string) => `Standort ${location}`,
      reason: (from: string, to: string) => `Standortwechsel (${from} → ${to})`,
      location: (label: string) => `Standort: ${label}`,
    },
    /** Grund PERSONALUNION: Die Person übernimmt die Stelle zusätzlich und bleibt auf ihrer bisherigen. */
    personalUnion: {
      badge: (position: string) => `Personalunion mit ${position}`,
      reason: (position: string) => `Zusätzliche Stelle in Personalunion (weiterhin auf ${position})`,
      position: (label: string) => `Stelle: ${label}`,
      positions: (main: string, extra: string) => `Stellen: ${main} und zusätzlich ${extra}`,
      byName:
        'Ohne Personalnummer anhand des Namens erkannt: prüfen, ob es dieselbe Person ist; sonst liegt eine Einstellung vor ' +
        '(§ 99 BetrVG).',
      assessment:
        'Die Person bleibt auf ihrer bisherigen Stelle und übernimmt diese Stelle zusätzlich (Personalunion) – das ist keine ' +
        'Einstellung. Die Übertragung zusätzlicher Aufgaben ist eine Versetzung i. S. d. § 95 Abs. 3 BetrVG, wenn sich dadurch ' +
        'das Gesamtbild der Tätigkeit wesentlich ändert (etwa durch zusätzliche Leitungsverantwortung) und sie voraussichtlich ' +
        'länger als einen Monat dauert oder mit einer erheblichen Änderung der Arbeitsumstände verbunden ist; dann ' +
        'zustimmungspflichtig nach § 99 BetrVG. Dauer der Personalunion und interne Ausschreibung der Stelle erfragen ' +
        '(§ 93 BetrVG, § 99 Abs. 2 Nr. 5 BetrVG).',
    },
    /** Dieselbe Stelle der Führungskraft mit einer anderen Person, neben einem Anlass für eine Versetzung */
    leaderChange: {
      badge: 'neue Führungsperson',
      reason: 'Neue Person auf der Stelle der Führungskraft',
    },
    /** Stellenwechsel bzw. Personalunion ohne erfasste Grades */
    gradingUnknown:
      'Für die bisherige und die neue Stelle ist keine Eingruppierung erfasst: mitteilen lassen, ob mit dem Wechsel eine Ein- ' +
      'oder Umgruppierung verbunden ist; sie ist eine eigene zustimmungspflichtige Maßnahme (§ 99 Abs. 1 BetrVG).',
    /** Wie `gradingUnknown`, beim Wechsel in eine Leitungsfunktion */
    gradingLeadership:
      'Wechsel in eine Leitungsfunktion ohne erfasste Eingruppierung: Eine Umgruppierung – auch in den außertariflichen ' +
      'Bereich – liegt nahe und ist eine eigene zustimmungspflichtige Maßnahme (§ 99 Abs. 1 BetrVG, siehe ' +
      '„Ein-/Umgruppierung offen“).',
    positionAssessment:
      'Wechsel der Person auf eine andere Stelle: Indiz für eine Versetzung i. S. d. § 95 Abs. 3 BetrVG, ' +
      'zustimmungspflichtig nach § 99 BetrVG. Bei einer neu geschaffenen oder bisher unbesetzten Stelle ' +
      'zusätzlich prüfen, ob sie intern ausgeschrieben wurde (§ 93 BetrVG, § 99 Abs. 2 Nr. 5 BetrVG).',
    assessment:
      'Indiz für eine Versetzung i. S. d. § 95 Abs. 3 BetrVG: Zuweisung eines anderen Arbeitsbereichs für ' +
      'voraussichtlich mehr als einen Monat oder mit erheblich geänderten Arbeitsumständen. ' +
      'In diesem Fall zustimmungspflichtig nach § 99 BetrVG.',
  },

  /** HOEHERGRUPPIERUNG, RUECKGRUPPIERUNG, EINGRUPPIERUNG */
  regrade: {
    measures: {
      HOEHERGRUPPIERUNG: 'Höhergruppierung',
      RUECKGRUPPIERUNG: 'Rückgruppierung',
      EINGRUPPIERUNG: 'Ein-/Umgruppierung',
    },
    /** Bezeichnung der Maßnahme im Badge, z. B. „Höhergruppierung: G9 → G11“ */
    badgeLabels: {
      HOEHERGRUPPIERUNG: 'Höhergruppierung',
      RUECKGRUPPIERUNG: 'Rückgruppierung',
      EINGRUPPIERUNG: 'Eingruppierung geändert',
    },
    badge: (label: string, from: string, to: string) => `${label}: ${from} → ${to}`,
    assessmentDirected:
      'Umgruppierung i. S. d. § 99 Abs. 1 BetrVG. ' +
      'Zu prüfen ist die zutreffende Einreihung in die geltende Vergütungsordnung (Mitbeurteilungsrecht des Betriebsrats).',
    assessmentUndirected:
      'Ein- bzw. Umgruppierung i. S. d. § 99 Abs. 1 BetrVG. ' +
      'Zu prüfen ist die zutreffende Einreihung in die geltende Vergütungsordnung (Mitbeurteilungsrecht des Betriebsrats).',
    /** EINGRUPPIERUNG ohne Grades beim Wechsel in eine Leitungsfunktion */
    pending: {
      badge: 'Ein-/Umgruppierung offen: Wechsel in eine Leitung',
      reason: 'Wechsel in eine Leitungsfunktion; keine Eingruppierung erfasst',
      after: 'Eingruppierung nicht erfasst (vorgesehene Eingruppierung erfragen)',
      assessment:
        'Mit dem Wechsel in eine Leitungsfunktion ist die Eingruppierung neu zu beurteilen; eine Umgruppierung – auch in den ' +
        'außertariflichen Bereich – ist eine eigene zustimmungspflichtige Maßnahme (§ 99 Abs. 1 BetrVG, Mitbeurteilungsrecht ' +
        'des Betriebsrats). Die vorgesehene Eingruppierung bzw. Einstufung mitteilen lassen; bis dahin ist die Unterrichtung ' +
        'insoweit unvollständig.',
    },
  },

  /** NEUE_STELLE_93 */
  vacancy: {
    new: {
      measure: 'Neue Stelle (unbesetzt)',
      badge: 'Neue Stelle – Ausschreibung § 93 prüfen',
      reason: 'Neu geschaffene Stelle ohne Besetzung',
    },
    partVacancy: {
      measure: 'Teilvakanz (freier Stellenanteil)',
      badge: (share: string) => `Teilvakanz ${share} – Ausschreibung § 93 / Aufstockung § 9 TzBfG prüfen`,
      reason: (share: string) => `Freier Stellenanteil von ${share} auf der weiterhin besetzten Stelle`,
      reasonDeparted: (share: string, previous: string) =>
        `Freier Stellenanteil von ${share} auf der weiterhin besetzten Stelle (frei geworden durch den Weggang von ${previous})`,
      partlyFilled: 'teilweise besetzt',
      assessment:
        'Zu besetzender Stellenanteil: Der Betriebsrat kann die interne Ausschreibung verlangen (§ 93 BetrVG), auch als ' +
        'Teilzeitarbeitsplatz (§ 7 Abs. 1 TzBfG). Teilzeitbeschäftigte, die ihre Arbeitszeit verlängern wollen, sind bei gleicher ' +
        'Eignung bevorzugt zu berücksichtigen (§ 9 TzBfG) und über entsprechende freie Arbeitsplätze zu informieren (§ 7 Abs. 2 ' +
        'TzBfG). Unterbleibt eine erforderliche Ausschreibung, kann der Betriebsrat die Zustimmung zur Besetzung verweigern ' +
        '(§ 99 Abs. 2 Nr. 5 BetrVG).',
    },
    freed: {
      measure: 'Stelle wird frei',
      badge: 'Wird vakant – Ausschreibung § 93 prüfen',
      reasonMoved: (previous: string, position: string) => `Bisherige Besetzung (${previous}) wechselt auf ${position}`,
      reasonPool: (previous: string) => `Bisherige Besetzung (${previous}) wechselt in den Mitarbeiter-Pool`,
      reasonEnds: (previous: string) => `Bisherige Besetzung (${previous}) entfällt`,
      reasonRemains: (previous: string, position: string) =>
        `Bisherige Besetzung (${previous}) bleibt auf ${position}; die Personalunion endet`,
    },
    changed: {
      measure: 'Vakante Stelle geändert',
      badge: 'Vakanz geändert – Ausschreibung § 93 prüfen',
      reason: 'Unbesetzte Stelle mit geänderter Zuordnung oder Ausstattung',
      after: 'vakant (geändert)',
    },
    /** Neue, freigewordene und geänderte Vakanz */
    assessment:
      'Zu besetzender Arbeitsplatz: Der Betriebsrat kann die interne Ausschreibung verlangen (§ 93 BetrVG). ' +
      'Unterbleibt eine erforderliche Ausschreibung, kann er die Zustimmung zur Besetzung verweigern (§ 99 Abs. 2 Nr. 5 BetrVG).',
  },

  /** FUEHRUNGSSPANNE */
  span: {
    measure: 'Kritische Führungsspanne',
    badge: (directReports: number) => `Führungsspanne: ${reportsDe(directReports)}`,
    reason: (max: number) => `Mehr als ${reportsDe(max)}`,
    reports: reportsDe,
    positionAbsent: 'Stelle nicht vorhanden',
    assessment: (max: number) =>
      `Die Führungsspanne überschreitet ${reportsDe(max)}. Auswirkungen auf Führung und ` +
      'Arbeitsbelastung mit dem Arbeitgeber erörtern (Unterrichtungs- und Beratungsrechte, §§ 90, 92 BetrVG).',
  },

  /** ZUGANG_99 */
  arrival: {
    measure: 'Einstellung / Zugang',
    badgeGrading: (state: string) => `§ 99 Einstellung/Eingruppierung: ${state}`,
    badgeExternal: (state: string) => `§ 99 Einstellung: ${state}`,
    stateNewPosition: 'neue Stelle besetzt',
    stateAdditional: 'zusätzlich besetzt',
    stateNewlyFilled: 'neu besetzt',
    reasonNewPosition: 'Neue Stelle mit Besetzung',
    reasonShared: (shared: string) => `Person kommt zur teilbesetzten Stelle hinzu (weiter dort: ${shared})`,
    reasonReplaced: (previous: string) => `Stelle neu besetzt (bisher ${previous})`,
    reasonVacant: 'Bisher vakante Stelle wird besetzt',
    /** Anhang zum Zustand danach, wenn andere Personen auf der Stelle bleiben: „…, weiter Laura Hoffmann“ */
    stays: (shared: string) => `, weiter ${shared}`,
    notice:
      'Die Person ist im IST nicht auf dieser Stelle geführt: Einstellung – oder, wenn sie aus einem anderen, nicht erfassten ' +
      'Bereich des Unternehmens kommt, Versetzung (§ 95 Abs. 3 BetrVG). Beides ist zustimmungspflichtig nach § 99 BetrVG. ' +
      'Der Arbeitgeber muss den Betriebsrat vorab unterrichten, die Bewerbungsunterlagen vorlegen sowie den vorgesehenen ' +
      'Arbeitsplatz und die Eingruppierung mitteilen (§ 99 Abs. 1 BetrVG).',
    externalNotice:
      'Eingliederung einer externen Person, die im IST nicht auf dieser Stelle geführt ist: Auch ohne Arbeitsvertrag mit dem ' +
      'Unternehmen kann das eine Einstellung i. S. d. § 99 Abs. 1 BetrVG sein (bei Arbeitnehmerüberlassung § 14 Abs. 3 AÜG). ' +
      'Vertragsgrundlage klären und den Prüfhinweis Fremdpersonal (§ 92, § 80 Abs. 2 BetrVG) beachten.',
    /** Bei einer Einstellung gehört die Eingruppierung zur Maßnahme: Der Betriebsrat prüft sie mit (§ 99 Abs. 1 BetrVG). */
    regradingMissing:
      'Für die Stelle ist keine Eingruppierung erfasst (z. B. AT-Stelle): die vorgesehene Eingruppierung bzw. Einstufung ' +
      'mitteilen lassen.',
    regrading: (grade: string) =>
      `Die Eingruppierung (${grade}) ist Teil der Maßnahme: Stellenbeschreibung und Vergleich mit ` +
      'gleichwertigen Stellen heranziehen und die zutreffende Einreihung in die Vergütungsordnung prüfen.',
    posting:
      'Zusätzlich prüfen, ob die Stelle intern ausgeschrieben wurde (§ 93 BetrVG); unterbleibt eine erforderliche ' +
      'Ausschreibung, kann die Zustimmung verweigert werden (§ 99 Abs. 2 Nr. 5 BetrVG).',
  },

  /** FREMDPERSONAL_92 */
  external: {
    measure: 'Fremdpersonal',
    badge: 'Fremdpersonal – § 92 / § 80 Abs. 2 prüfen',
    badgeStatusChange: 'Wird extern geführt – § 92 / § 80 Abs. 2 prüfen',
    reasonNew: 'Neue Stelle mit externer Besetzung',
    reasonVacancyFilled: 'Bisher vakante Stelle wird extern besetzt',
    reasonOwnStaffReplaced: (previous: string) => `Eigenpersonal (${previous}) wird durch externe Besetzung ersetzt`,
    reasonExternalReplaced: (previous: string) => `Wechsel der externen Besetzung (bisher ${previous})`,
    reasonStatusChange: 'Bisher interne Person wird im SOLL extern geführt',
    beforeStatusChange: 'intern geführt',
    afterStatusChange: 'extern geführt',
    assessment:
      'Beschäftigung einer Person ohne Arbeitsverhältnis zum Arbeitgeber: Der Betriebsrat ist darüber zu unterrichten ' +
      'und kann sich die zugrunde liegenden Verträge vorlegen lassen (§ 80 Abs. 2 BetrVG). Auswirkungen auf Personalbedarf ' +
      'und Personalplanung beraten (§ 92 BetrVG). Vertragsgrundlage klären: Bei Arbeitnehmerüberlassung ist der Betriebsrat ' +
      'vor der Übernahme nach § 99 BetrVG zu beteiligen (§ 14 Abs. 3 AÜG); bei Werk- oder Dienstverträgen auf verdeckte ' +
      'Arbeitnehmerüberlassung und Scheinselbstständigkeit achten.',
    /** Anhang zur Einordnung, wenn Eigenpersonal ersetzt wird */
    replacementNote:
      'Wird Eigenpersonal ersetzt, Alternativen zur Vergabe von Arbeit an Dritte vorschlagen (Beschäftigungssicherung, § 92a BetrVG).',
  },

  /** WEGFALL */
  departure: {
    measurePosition: 'Stelle entfällt',
    measureAssignment: 'Besetzung entfällt',
    movedBadge: (position: string) => `Entfällt im SOLL – Person wechselt auf ${position}`,
    movedReason: (position: string) =>
      `Stelle im SOLL nicht mehr vorhanden; bisherige Besetzung wechselt auf ${position}`,
    movedAfter: (position: string) => `nicht mehr vorhanden (Person auf ${position})`,
    movedAssessment:
      'Die Stelle entfällt; die bisherige Besetzung wird im SOLL auf einer anderen Stelle geführt ' +
      '(Versetzung siehe dort). Auswirkungen auf die Personalplanung prüfen (§ 92 BetrVG).',
    removedBadge: 'Entfällt im SOLL',
    removedPoolBadge: 'Entfällt im SOLL – Person im Pool',
    assignmentBadge: (person: string) => `Bisherige Besetzung entfällt: ${person}`,
    assignmentPoolBadge: (person: string) => `Bisherige Besetzung im Pool: ${person}`,
    withInquiry: (badge: string) => `${badge} – Verbleibsanfrage`,
    removedReason: 'Stelle im SOLL nicht mehr vorhanden',
    assignmentReason: 'Bisherige Besetzung im SOLL nicht mehr auf der Stelle',
    removedPoolReason: 'Stelle im SOLL nicht mehr vorhanden; bisherige Besetzung liegt im Mitarbeiter-Pool',
    assignmentPoolReason: 'Bisherige Besetzung im SOLL nicht mehr auf der Stelle, sondern im Mitarbeiter-Pool',
    poolAssessment:
      'Die bisherige Besetzung ist ohne Planstelle im Mitarbeiter-Pool geführt. Die Verbleibsanfrage und die Zählung beim ' +
      'Personalabbau stehen beim Eintrag der Person im Pool.',
    inquiryAssessment:
      'Verbleibsanfrage: Beim Arbeitgeber erfragen, wo die Person künftig beschäftigt wird – Versetzung auf eine freie Stelle ' +
      '(Zustimmung nach § 99 BetrVG), Kündigung (Anhörung nach § 102 BetrVG) oder sonstige Beendigung. Die Person zählt beim ' +
      'Personalabbau mit; wird der Schwellenwert erreicht, eine Betriebsänderung prüfen (§§ 111 ff. BetrVG).',
    externalAssessment:
      'Der Einsatz der externen Person endet. Auswirkungen auf die Personalplanung prüfen (§ 92 BetrVG) und sich über ' +
      'den Fremdpersonaleinsatz unterrichten lassen (§ 80 Abs. 2 BetrVG).',
    vacantAssessment: 'Unbesetzte Stelle entfällt. Auswirkungen auf die Personalplanung prüfen (§ 92 BetrVG).',
    /** Ende einer Personalunion: Die Person gibt eine Stelle ab und bleibt auf einer anderen, die sie schon innehatte. */
    unionEnds: {
      badge: (position: string) => `Personalunion endet – Person bleibt auf ${position}`,
      reason: (position: string) => `Die Person gibt diese Stelle ab und bleibt auf ${position} (Ende der Personalunion)`,
      assessment:
        'Ende einer Personalunion: keine Verbleibsanfrage, die Person bleibt auf ihrer anderen Stelle beschäftigt. Endet eine ' +
        'auf Dauer übertragene Zusatzaufgabe, kann der Entzug von Aufgaben eine Versetzung sein (§ 95 Abs. 3 BetrVG), wenn ' +
        'sich das Gesamtbild der Tätigkeit wesentlich ändert; dann zustimmungspflichtig nach § 99 BetrVG. Eingruppierung und ' +
        'Auswirkungen auf die Personalplanung prüfen (§ 92 BetrVG).',
      byName:
        'Ohne Personalnummer anhand des Namens erkannt: Ist es eine andere Person, liegt eine Verbleibsanfrage vor (§ 102, ' +
        '§ 111 BetrVG).',
    },
  },

  /** STELLENAENDERUNG */
  change: {
    measureShare: 'Geänderter Arbeitszeitanteil',
    measure: 'Geänderte Stelle',
    status: { internal: 'intern', external: 'extern' },
    badgeRole: 'Funktion geändert',
    badgeStatus: (from: string, to: string) => `Status: ${from} → ${to}`,
    badgeWorkingTime: (from: string, to: string) => `Arbeitszeit: ${from} → ${to}`,
    reasonRole: 'Stellenbezeichnung geändert',
    reasonStatus: 'Status intern/extern geändert',
    reasonWorkingTime: 'Arbeitszeitanteil geändert',
    role: (title: string) => `Funktion: ${title}`,
    statusState: (status: string) => `Status: ${status}`,
    workingTime: (share: string) => `Arbeitszeit: ${share}`,
    assessmentRole:
      'Prüfen, ob mit der geänderten Funktion ein anderer Arbeitsbereich zugewiesen wird. Dann liegt eine ' +
      'Versetzung i. S. d. § 95 Abs. 3 BetrVG vor (zustimmungspflichtig nach § 99 BetrVG).',
    assessmentStatus: 'Beim Wechsel zwischen externer und interner Beschäftigung eine Einstellung i. S. d. § 99 BetrVG prüfen.',
    assessmentWorkingTime:
      'Geänderter Arbeitszeitanteil: Eine dauerhafte Änderung von Dauer oder Lage der Arbeitszeit setzt in der Regel das ' +
      'Einverständnis der Person (Änderungsvertrag) oder eine Änderungskündigung voraus (Anhörung nach § 102 BetrVG). Je nach ' +
      'Umfang kann sie als Einstellung oder Versetzung zustimmungspflichtig sein (§ 99 BetrVG); die Lage der Arbeitszeit ' +
      'unterliegt der Mitbestimmung (§ 87 Abs. 1 Nr. 2 BetrVG). Im Einzelfall rechtlich würdigen.',
    /** Dieselbe Stelle der Führungskraft mit einer anderen Person (ohne weiteren Anlass für eine Versetzung) */
    measureLeader: 'Neue Führungsperson',
    badgeLeader: 'Neue Führungsperson',
    reasonLeader: 'Neue Person auf der Stelle der Führungskraft',
    leader: (label: string) => `Führungskraft: ${label}`,
    assessmentLeader:
      'Ein Wechsel nur der Person der Führungskraft ist für sich keine Versetzung i. S. d. § 95 Abs. 3 BetrVG. Prüfen, ob sich ' +
      'damit Aufgaben, Verantwortung oder die Einordnung in die Arbeitsorganisation ändern; dann liegt eine Versetzung vor ' +
      '(zustimmungspflichtig nach § 99 BetrVG).',
  },

  /** VERBLEIB_POOL: Person im Mitarbeiter-Pool */
  pool: {
    measure: 'Mitarbeiter-Pool',
    badgeTransfer: 'Im Pool – Übergang vorgesehen (§ 613a BGB)',
    badgeObjection: 'Im Pool – Widerspruch § 613a Abs. 6',
    badge: 'Im Pool – Verbleib ungeklärt',
    reasonTransfer: 'Person ohne Planstelle, Übergang im Betriebsübergang vorgesehen',
    reasonObjection: 'Person ohne Planstelle / Verbleib ungeklärt (Widerspruch gegen den Übergang, § 613a Abs. 6 BGB)',
    reason: 'Person ohne Planstelle / Verbleib ungeklärt',
    /** Bisherige Stelle der Person: „bisher P005 Sachbearbeiter, Grade 9, FRA“ */
    before: (position: string) => `bisher ${position}`,
    afterTransfer: 'ohne Planstelle, Übergang vorgesehen',
    afterObjection: 'ohne Planstelle, Verbleib ungeklärt (Widerspruch § 613a Abs. 6 BGB)',
    after: 'ohne Planstelle, Verbleib ungeklärt',
    targetPosition: (id: string) => `Zielstelle ${id}`,
    /** Zugang der Unterrichtung und Ende der Widerspruchsfrist in Pool 2 (§ 613a Abs. 5, 6 BGB) */
    noticeDate: (date: string) => `unterrichtet am ${date}`,
    objectionDeadline: (date: string) => `Widerspruchsfrist bis ${date}`,
    /** Stand des Übergangs in Pool 2, siehe `TRANSFER_CONSENT_LABELS` in pool.ts */
    consent: {
      pending: 'Offen – Widerspruch noch möglich',
      no_objection: 'Kein Widerspruch (Frist abgelaufen)',
      consented: 'Verzicht auf Widerspruch erklärt',
    },
    assessment:
      'Person ohne Planstelle, Verbleib ungeklärt: Beim Arbeitgeber erfragen, wo die Person künftig beschäftigt wird – ' +
      'Versetzung auf eine freie Stelle (Zustimmung nach § 99 BetrVG), Kündigung (Anhörung nach § 102 BetrVG; der ' +
      'Betriebsrat kann widersprechen, wenn eine Weiterbeschäftigung auf einem anderen Arbeitsplatz möglich ist, ' +
      '§ 102 Abs. 3 Nr. 3 BetrVG, § 1 Abs. 2 KSchG) oder sonstige Beendigung. Die Person zählt beim Personalabbau mit; ' +
      'wird der Schwellenwert erreicht, eine Betriebsänderung prüfen (§§ 111 ff. BetrVG).',
    externalAssessment:
      'Externe Person ohne Planstelle: Ihr Einsatz endet bzw. ist ungeklärt. Auswirkungen auf die Personalplanung prüfen ' +
      '(§ 92 BetrVG) und sich über den Fremdpersonaleinsatz unterrichten lassen (§ 80 Abs. 2 BetrVG). Externe zählen ' +
      'nicht beim Personalabbau.',
    transferAssessment:
      'Person ohne Planstelle im SOLL, Übergang im Betriebsübergang vorgesehen (§ 613a BGB): Der Arbeitgeber muss die ' +
      'Beschäftigten vor dem Übergang unterrichten (§ 613a Abs. 5 BGB); sie können dem Übergang widersprechen (§ 613a ' +
      'Abs. 6 BGB). Ein Übergang ist kein Personalabbau und zählt nicht als Verbleibsanfrage; ob eine Betriebsänderung ' +
      'vorliegt (Spaltung, § 111 BetrVG), prüfen.',
    objectionAssessment:
      'Die Person hat dem Übergang ihres Arbeitsverhältnisses widersprochen (§ 613a Abs. 6 BGB): Das Arbeitsverhältnis geht ' +
      'nicht über und besteht beim Alt-Arbeitgeber fort.',
  },

  /** Befunde zu leitenden Angestellten (§ 5 Abs. 3 BetrVG): Mitteilung nach § 105 BetrVG statt Zustimmung nach § 99 BetrVG */
  executive: {
    /** Maßnahme mit Kennzeichnung: „Versetzung (leitende Angestellte, § 105 BetrVG)“ */
    measure: (measure: string) => `${measure} (leitende Angestellte, § 105 BetrVG)`,
    badge: (measure: string) => `§ 105 Mitteilung: ${measure}`,
    assessment:
      'Leitende Angestellte (§ 5 Abs. 3 BetrVG): Die Maßnahme bedarf nicht der Zustimmung nach § 99 BetrVG; der Arbeitgeber ' +
      'muss sie dem Betriebsrat rechtzeitig mitteilen (§ 105 BetrVG). Ob der Status vorliegt, richtet sich nach ' +
      'Arbeitsvertrag und tatsächlicher Stellung im Unternehmen (§ 5 Abs. 3 Satz 2 BetrVG), nicht nach der Bezeichnung; ' +
      'liegt er nicht vor, gilt § 99 BetrVG.',
    departureAssessment:
      'Leitende Angestellte (§ 5 Abs. 3 BetrVG) sind keine Arbeitnehmer i. S. d. BetrVG: keine Verbleibsanfrage und keine ' +
      'Zählung beim Personalabbau (§ 111 BetrVG). Eine beabsichtigte personelle Veränderung ist dem Betriebsrat rechtzeitig ' +
      'mitzuteilen (§ 105 BetrVG); vor einer Kündigung ist der Sprecherausschuss anzuhören (§ 31 Abs. 2 SprAuG), nicht der ' +
      'Betriebsrat nach § 102 BetrVG.',
    changeAssessment:
      'Leitende Angestellte (§ 5 Abs. 3 BetrVG): Eine Änderung der Stelle bedarf nicht der Zustimmung nach § 99 BetrVG; eine ' +
      'personelle Veränderung ist dem Betriebsrat rechtzeitig mitzuteilen (§ 105 BetrVG).',
  },

  /** Rückmeldungen nach Aktionen des Nutzers (Meldung am Bildschirmrand) */
  toast: {
    /** Maßnahmen, die ein Besetzen auslöst: „§ 99 Versetzung, Höhergruppierung G9 → G11 erkannt“ */
    measures: {
      VERSETZUNG_99: 'Versetzung',
      ZUGANG_99: 'Einstellung/Zugang',
      HOEHERGRUPPIERUNG: 'Höhergruppierung',
      RUECKGRUPPIERUNG: 'Rückgruppierung',
      EINGRUPPIERUNG: 'Ein-/Umgruppierung',
    },
    found: (measures: string) => `§ 99 ${measures} erkannt`,
    none: 'keine zustimmungspflichtige Maßnahme erkannt',
    /** Nach dem Wechsel einer Teilzeitkraft bleiben die übrigen auf der Stelle, ein Anteil wird frei. */
    partVacancy: (positionId: string, stays: string) =>
      `${positionId} bleibt mit ${stays} besetzt; der frei gewordene Stellenanteil ist eine Teilvakanz ` +
      '(Ausschreibung § 93 / Aufstockung § 9 TzBfG prüfen).',
    positionRemoved: (positionId: string) => `${positionId} entfällt.`,
    occupation: {
      filled: (targetId: string, person: string, measures: string) => `${targetId} mit ${person} besetzt (${measures}).`,
      backfill: (previousId: string) => `${previousId} wird zur Nachbesetzung vakant (Ausschreibung § 93 prüfen).`,
    },
    poolAssignment: {
      filled: (targetId: string, person: string, measures: string) =>
        `${targetId} mit ${person} aus dem Pool besetzt (${measures}).`,
      empty: 'Der Mitarbeiter-Pool ist jetzt leer.',
      remaining: (count: number) =>
        count === 1 ? 'Im Mitarbeiter-Pool liegt noch 1 Person.' : `Im Mitarbeiter-Pool liegen noch ${count} Personen.`,
    },
    release: {
      inPool1: 'im Mitarbeiter-Pool (ohne Stelle, Verbleib ungeklärt)',
      inPool2: 'in Pool 2 (Übergang zum neuen Arbeitgeber, § 613a BGB; kein Personalabbau)',
      /** Käufer-Niederlassung im Aufbau: Es gibt nur den Pool der Personen im Übergang ohne Stelle */
      inAcquirerPool: 'im Pool „Übergang ohne Stelle“ (§ 613a BGB; Zuordnung offen)',
      personLies: (person: string, where: string) => `${person} liegt ${where}.`,
      vacated: (positionId: string) => `${positionId} ist jetzt vakant (Ausschreibung § 93 prüfen).`,
      personRemoved: (person: string) => `${person} ist entfernt (kein Pool).`,
      removed: (positionId: string, person: string) =>
        `${positionId} und ${person} sind entfernt (kein Pool). Im Vergleich gilt das als Wegfall.`,
    },
    poolMove: {
      toPool2: (person: string) =>
        `${person} liegt jetzt in Pool 2 (Übergang zum neuen Arbeitgeber, § 613a BGB): kein Personalabbau, keine Verbleibsanfrage.`,
      toPool1: (person: string) =>
        `${person} liegt jetzt in Pool 1 (ohne Stelle, Verbleib ungeklärt): zählt bei den Verbleibsanfragen (§ 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG) mit.`,
    },
    objection: (person: string, inquiries: number, threshold: number) =>
      `${person} hat dem Übergang widersprochen (§ 613a Abs. 6 BGB) und liegt jetzt in Pool 1 (Verbleib ungeklärt beim ` +
      `Alt-Arbeitgeber). Verbleibsanfragen im Zuständigkeitsbereich: ${inquiries} von ${threshold} ` +
      '(Orientierungswert § 111 BetrVG).',
    suggestion: {
      accepted: (targetId: string, person: string, measures: string) =>
        `${targetId} mit ${person} besetzt (Besetzungsvorschlag § 613a übernommen; ${measures}).`,
      removedFromPool: (person: string, pool: number) => `${person} ist aus Pool ${pool} entfernt.`,
    },
    /**
     * Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB) über beide Gesellschaften: Bereinigung der Käufer-Niederlassung, ein dort
     * bekannt gewordener Widerspruch, die Sperre für Personen mit Widerspruch und der Hinweis auf eine vorläufige Zuordnung
     */
    transfer: {
      /** Was die Käufer-Niederlassung nach einem Widerspruch nicht mehr führt; `parts` aus `vacated`, `proposals` und `pooled` */
      cleanup: (parts: string) => `Käufer-Niederlassung bereinigt: ${parts}.`,
      vacated: (ids: string) => `${ids} wieder vakant (Ausschreibung § 93 prüfen)`,
      proposals: (ids: string) => `Besetzungsvorschlag an ${ids} entfernt`,
      pooled: 'Person aus dem Pool entfernt',
      recorded: (person: string) =>
        `${person} hat dem Übergang widersprochen (§ 613a Abs. 6 BGB): Bei der Bank SE liegt die Person jetzt in Pool 1 ` +
        '(Verbleib ungeklärt, zählt bei den Verbleibsanfragen); die Käufer-Niederlassung führt sie nicht mehr.',
      already: (person: string) =>
        `${person}: Der Widerspruch (§ 613a Abs. 6 BGB) war bei der Bank SE schon erfasst; die Käufer-Niederlassung führt ` +
        'die Person nicht mehr.',
      seated: (person: string) =>
        `${person} hat dem Übergang widersprochen (§ 613a Abs. 6 BGB): Bei der Bank SE steht die Person auf einer Stelle ` +
        'des SOLL und bleibt dort; die Käufer-Niederlassung führt sie nicht mehr.',
      unknown: (person: string) =>
        `${person} hat dem Übergang widersprochen (§ 613a Abs. 6 BGB), ist bei der Bank SE aber nicht zu finden: dort von ` +
        'Hand erfassen. Die Käufer-Niederlassung führt die Person nicht mehr.',
      blocked: (person: string) =>
        `${person} hat dem Übergang widersprochen (§ 613a Abs. 6 BGB) und bleibt bei der Bank SE: keine Stelle bei der ` +
        'Käufer-Niederlassung.',
      /** Zuordnung bei offenem Stand; `status` ist der Text der Frist („Widerspruchsfrist bis …“) */
      provisional: (person: string, status: string) =>
        `Vorläufige Zuordnung von ${person}, solange ein Widerspruch möglich ist (§ 613a Abs. 6 BGB). Stand bei der Bank SE: ${status}.`,
      retention: (person: string) =>
        `Hinweis: Bei der Bank SE liegt ${person} in Pool 1 (Verbleib ungeklärt); der Übergang ist dort noch nicht vorgesehen.`,
    },
  },
}

export const en: typeof de = {
  labels: {
    vacant: 'vacant',
    position: 'Position',
    untitled: 'untitled',
    noLocation: 'no location',
    noManager: 'none (top level)',
    notSpecified: 'not specified',
    ungraded: 'no grading',
    grade: (grade: number) => `Grade ${grade}`,
    shortUngraded: 'none',
    shortGrade: (grade: number) => `G${grade}`,
    locations: {
      FRA: 'Frankfurt am Main',
      DUS: 'Düsseldorf',
      HAM: 'Hamburg',
      ESS: 'Essen',
      HAN: 'Hanover',
      MUE: 'Münster',
      BRE: 'Bremen',
      ROT: 'Rottweil',
      SBR: 'Saarbrücken',
      PAR: 'Paris',
      TUN: 'Tunis',
      EXT: 'External',
    },
  },

  states: {
    absent: 'does not exist',
    vacant: 'vacant',
    gone: 'no longer exists',
    leftPosition: 'no longer in this position',
    unknown: 'unknown',
    filledBy: (person: string) => `filled by ${person}`,
    filledInternally: (person: string) => `filled internally by ${person}`,
    filledExternally: (person: string) => `filled externally by ${person}`,
  },

  stateSeparator: '; ',

  withPerson: (person: string, text: string) => `${person}: ${text}`,

  share: (percent: string, fte: string) => `${percent} (${fte} FTE)`,

  occupation: {
    filled: (name: string, occupied: string, capacity: string) => `${name}: ${occupied} of ${capacity} filled`,
    filledOpen: (name: string, occupied: string, capacity: string, open: string) =>
      `${name}: ${occupied} of ${capacity} filled, ${open} open`,
  },

  transfer: {
    measure: 'Transfer',
    badge: (reasons: string) => `§ 99 Transfer: ${reasons}`,
    positionChange: {
      badge: (from: string) => `Position change from ${from}`,
      otherPosition: 'another position',
      reason: (from: string) => `Change to another position (formerly ${from})`,
      position: (label: string) => `Position: ${label}`,
    },
    managerChange: {
      badge: (managerId: string) => `new line manager ${managerId}`,
      badgeNone: 'no line manager in future',
      reason: 'Change of disciplinary line manager',
      manager: (label: string) => `Line manager: ${label}`,
    },
    departmentChange: {
      badge: (department: string) => `Department ${department}`,
      reason: (from: string, to: string) => `Change of department/unit (${from} → ${to})`,
      department: (name: string) => `Department: ${name}`,
    },
    locationChange: {
      badge: (location: string) => `Location ${location}`,
      reason: (from: string, to: string) => `Change of location (${from} → ${to})`,
      location: (label: string) => `Location: ${label}`,
    },
    personalUnion: {
      badge: (position: string) => `Personal union with ${position}`,
      reason: (position: string) => `Additional position held in personal union (still in ${position})`,
      position: (label: string) => `Position: ${label}`,
      positions: (main: string, extra: string) => `Positions: ${main} and additionally ${extra}`,
      byName:
        'Recognised by name without a personnel number: check whether it is the same person; otherwise it is a hiring ' +
        '(§ 99 BetrVG).',
      assessment:
        'The person keeps their previous position and additionally takes on this position (personal union) – this is not a ' +
        'hiring. Assigning additional tasks is a transfer within the meaning of § 95 para. 3 BetrVG if it substantially ' +
        'changes the overall picture of the work (for example through additional management responsibility) and is expected ' +
        'to last longer than one month or significantly changes the working conditions; in that case, consent is required ' +
        'under § 99 BetrVG. Ask about the duration of the personal union and the internal posting of the position ' +
        '(§ 93 BetrVG, § 99 para. 2 no. 5 BetrVG).',
    },
    leaderChange: {
      badge: 'new person as line manager',
      reason: 'Another person holds the line manager’s position',
    },
    gradingUnknown:
      'No grading is recorded for the previous or the new position: ask whether the change involves a grading or regrading; ' +
      'it is a separate measure subject to consent (§ 99 para. 1 BetrVG).',
    gradingLeadership:
      'Move into a management role without a recorded grading: a regrading – including into the non-tariff range – is likely ' +
      'and is a separate measure subject to consent (§ 99 para. 1 BetrVG, see “Grading/regrading open”).',
    positionAssessment:
      'The person moves to another position: an indication of a transfer within the meaning of § 95 para. 3 BetrVG, ' +
      'subject to consent under § 99 BetrVG. For a newly created or previously unfilled position, ' +
      'also check whether it was posted internally (§ 93 BetrVG, § 99 para. 2 no. 5 BetrVG).',
    assessment:
      'Indication of a transfer within the meaning of § 95 para. 3 BetrVG: assignment of a different area of work for an ' +
      'expected period of more than one month or with significantly changed working conditions. ' +
      'In this case, consent is required under § 99 BetrVG.',
  },

  regrade: {
    measures: {
      HOEHERGRUPPIERUNG: 'Higher grading',
      RUECKGRUPPIERUNG: 'Lower grading',
      EINGRUPPIERUNG: 'Grading / regrading',
    },
    badgeLabels: {
      HOEHERGRUPPIERUNG: 'Higher grading',
      RUECKGRUPPIERUNG: 'Lower grading',
      EINGRUPPIERUNG: 'Grading changed',
    },
    badge: (label: string, from: string, to: string) => `${label}: ${from} → ${to}`,
    assessmentDirected:
      'Regrading within the meaning of § 99 para. 1 BetrVG. ' +
      'The correct placement in the applicable remuneration system must be checked (the works council’s right of co-assessment).',
    assessmentUndirected:
      'Grading or regrading within the meaning of § 99 para. 1 BetrVG. ' +
      'The correct placement in the applicable remuneration system must be checked (the works council’s right of co-assessment).',
    pending: {
      badge: 'Grading/regrading open: move into a management role',
      reason: 'Move into a management role; no grading recorded',
      after: 'grading not recorded (ask for the intended grading)',
      assessment:
        'Moving into a management role requires the grading to be reassessed; a regrading – including into the non-tariff ' +
        'range – is a separate measure subject to consent (§ 99 para. 1 BetrVG, the works council’s right of co-assessment). ' +
        'Ask for the intended grading or classification; until then, the information is incomplete in this respect.',
    },
  },

  vacancy: {
    new: {
      measure: 'New position (unfilled)',
      badge: 'New position – check posting § 93',
      reason: 'Newly created position without an occupant',
    },
    partVacancy: {
      measure: 'Part-vacancy (free share of the position)',
      badge: (share: string) => `Part-vacancy ${share} – check posting § 93 / increase in hours § 9 TzBfG`,
      reason: (share: string) => `Free share of ${share} in the position that remains filled`,
      reasonDeparted: (share: string, previous: string) =>
        `Free share of ${share} in the position that remains filled (freed by the departure of ${previous})`,
      partlyFilled: 'partly filled',
      assessment:
        'Share of the position to be filled: the works council can demand an internal posting (§ 93 BetrVG), also as a ' +
        'part-time position (§ 7 para. 1 TzBfG). Part-time employees who wish to increase their working hours must be given ' +
        'preference if equally suitable (§ 9 TzBfG) and be informed of suitable vacancies (§ 7 para. 2 TzBfG). If a required ' +
        'posting is omitted, the works council can refuse consent to the filling of the position (§ 99 para. 2 no. 5 BetrVG).',
    },
    freed: {
      measure: 'Position becomes vacant',
      badge: 'Becomes vacant – check posting § 93',
      reasonMoved: (previous: string, position: string) => `Previous occupant (${previous}) moves to ${position}`,
      reasonPool: (previous: string) => `Previous occupant (${previous}) moves to the employee pool`,
      reasonEnds: (previous: string) => `Previous assignment (${previous}) ends`,
      reasonRemains: (previous: string, position: string) =>
        `Previous occupant (${previous}) remains in ${position}; the personal union ends`,
    },
    changed: {
      measure: 'Vacant position changed',
      badge: 'Vacancy changed – check posting § 93',
      reason: 'Unfilled position with changed allocation or attributes',
      after: 'vacant (changed)',
    },
    assessment:
      'Position to be filled: the works council can demand an internal posting (§ 93 BetrVG). If a required posting is ' +
      'omitted, it can refuse consent to the filling of the position (§ 99 para. 2 no. 5 BetrVG).',
  },

  span: {
    measure: 'Critical span of control',
    badge: (directReports: number) => `Span of control: ${reportsEn(directReports)}`,
    reason: (max: number) => `More than ${reportsEn(max)}`,
    reports: reportsEn,
    positionAbsent: 'Position does not exist',
    assessment: (max: number) =>
      `The span of control exceeds ${reportsEn(max)}. Discuss the effects on leadership and workload with the employer ` +
      '(information and consultation rights, §§ 90, 92 BetrVG).',
  },

  arrival: {
    measure: 'New hire / arrival',
    badgeGrading: (state: string) => `§ 99 Hiring/grading: ${state}`,
    badgeExternal: (state: string) => `§ 99 Hiring: ${state}`,
    stateNewPosition: 'new position filled',
    stateAdditional: 'additionally filled',
    stateNewlyFilled: 'newly filled',
    reasonNewPosition: 'New position with an occupant',
    reasonShared: (shared: string) => `Person joins the partly filled position (still there: ${shared})`,
    reasonReplaced: (previous: string) => `Position newly filled (formerly ${previous})`,
    reasonVacant: 'Previously vacant position is being filled',
    stays: (shared: string) => `, still there: ${shared}`,
    notice:
      'The person is not recorded in this position in the current state: hiring – or, if the person comes from another ' +
      'area of the company that is not recorded, transfer (§ 95 para. 3 BetrVG). Both are subject to consent under § 99 BetrVG. ' +
      'The employer must inform the works council in advance, submit the application documents and state the intended ' +
      'position and the grading (§ 99 para. 1 BetrVG).',
    externalNotice:
      'Integration of an external person who is not recorded in this position in the current state: even without an ' +
      'employment contract with the company, this can be a hiring within the meaning of § 99 para. 1 BetrVG (for ' +
      'temporary agency work, § 14 para. 3 AÜG). Clarify the contractual basis and observe the review note on external ' +
      'staff (§ 92, § 80 para. 2 BetrVG).',
    regradingMissing:
      'No grading is recorded for the position (e.g. a position outside the collective pay scale (AT)): have the intended ' +
      'grading or classification communicated.',
    regrading: (grade: string) =>
      `The grading (${grade}) is part of the measure: consult the job description and a comparison with equivalent ` +
      'positions and check that the position is correctly placed in the remuneration system.',
    posting:
      'Also check whether the position was posted internally (§ 93 BetrVG); if a required posting is omitted, consent can ' +
      'be refused (§ 99 para. 2 no. 5 BetrVG).',
  },

  external: {
    measure: 'External staff',
    badge: 'External staff – check § 92 / § 80 para. 2',
    badgeStatusChange: 'Recorded as external – check § 92 / § 80 para. 2',
    reasonNew: 'New position with an external occupant',
    reasonVacancyFilled: 'Previously vacant position is filled externally',
    reasonOwnStaffReplaced: (previous: string) => `In-house staff (${previous}) replaced by an external occupant`,
    reasonExternalReplaced: (previous: string) => `Change of external occupant (formerly ${previous})`,
    reasonStatusChange: 'Previously internal person is recorded as external in the target state',
    beforeStatusChange: 'recorded as internal',
    afterStatusChange: 'recorded as external',
    assessment:
      'Engagement of a person who is not in an employment relationship with the employer: the works council must be informed ' +
      'about this and may have the underlying contracts submitted to it (§ 80 para. 2 BetrVG). Discuss the effects on staffing ' +
      'needs and personnel planning (§ 92 BetrVG). Clarify the contractual basis: for temporary agency work, the works council ' +
      'must be involved under § 99 BetrVG before the person is taken on (§ 14 para. 3 AÜG); for contracts for work or services, ' +
      'watch for disguised temporary agency work and false self-employment.',
    replacementNote:
      'If in-house staff are being replaced, propose alternatives to outsourcing work to third parties ' +
      '(employment security, § 92a BetrVG).',
  },

  departure: {
    measurePosition: 'Position removed',
    measureAssignment: 'Assignment ends',
    movedBadge: (position: string) => `Removed in target state – person moves to ${position}`,
    movedReason: (position: string) =>
      `Position no longer exists in the target state; previous occupant moves to ${position}`,
    movedAfter: (position: string) => `no longer exists (person in ${position})`,
    movedAssessment:
      'The position is removed; the previous occupant is recorded in another position in the target state ' +
      '(see the transfer there). Check the effects on personnel planning (§ 92 BetrVG).',
    removedBadge: 'Removed in target state',
    removedPoolBadge: 'Removed in target state – person in pool',
    assignmentBadge: (person: string) => `Previous assignment ends: ${person}`,
    assignmentPoolBadge: (person: string) => `Previous assignment in pool: ${person}`,
    withInquiry: (badge: string) => `${badge} – retention enquiry`,
    removedReason: 'Position no longer exists in the target state',
    assignmentReason: 'Previous occupant no longer in the position in the target state',
    removedPoolReason: 'Position no longer exists in the target state; previous occupant is in the employee pool',
    assignmentPoolReason: 'Previous occupant no longer in the position in the target state but in the employee pool',
    poolAssessment:
      'The previous occupant is listed in the employee pool without a position. The retention enquiry and the count towards ' +
      'staff reduction are shown with the person’s entry in the pool.',
    inquiryAssessment:
      'Retention enquiry: ask the employer where the person will be employed in future – transfer to a vacant position ' +
      '(consent under § 99 BetrVG), dismissal (hearing under § 102 BetrVG) or other termination. The person counts towards ' +
      'the staff reduction; if the threshold is reached, check for an operational change (Betriebsänderung) ' +
      '(§§ 111 et seq. BetrVG).',
    externalAssessment:
      'The external person’s assignment ends. Check the effects on personnel planning (§ 92 BetrVG) and request information ' +
      'on the use of external staff (§ 80 para. 2 BetrVG).',
    vacantAssessment: 'Unfilled position is removed. Check the effects on personnel planning (§ 92 BetrVG).',
    unionEnds: {
      badge: (position: string) => `Personal union ends – person remains in ${position}`,
      reason: (position: string) =>
        `The person gives up this position and remains in ${position} (end of the personal union)`,
      assessment:
        'End of a personal union: no retention enquiry, the person remains employed in their other position. If an additional ' +
        'task assigned on a permanent basis ends, the withdrawal of tasks can be a transfer (§ 95 para. 3 BetrVG) if it ' +
        'substantially changes the overall picture of the work; in that case, consent is required under § 99 BetrVG. Check ' +
        'the grading and the effects on personnel planning (§ 92 BetrVG).',
      byName:
        'Recognised by name without a personnel number: if it is a different person, this is a retention enquiry (§ 102, ' +
        '§ 111 BetrVG).',
    },
  },

  change: {
    measureShare: 'Working-time share changed',
    measure: 'Position changed',
    status: { internal: 'internal', external: 'external' },
    badgeRole: 'Role changed',
    badgeStatus: (from: string, to: string) => `Status: ${from} → ${to}`,
    badgeWorkingTime: (from: string, to: string) => `Working time: ${from} → ${to}`,
    reasonRole: 'Position title changed',
    reasonStatus: 'Internal/external status changed',
    reasonWorkingTime: 'Working-time share changed',
    role: (title: string) => `Role: ${title}`,
    statusState: (status: string) => `Status: ${status}`,
    workingTime: (share: string) => `Working time: ${share}`,
    assessmentRole:
      'Check whether the changed role means that a different area of work is assigned. If so, this is a transfer within the ' +
      'meaning of § 95 para. 3 BetrVG (subject to consent under § 99 BetrVG).',
    assessmentStatus:
      'When changing between external and internal employment, check for a hiring within the meaning of § 99 BetrVG.',
    assessmentWorkingTime:
      'Changed working-time share: a permanent change to the duration or scheduling of working hours generally requires the ' +
      'person’s consent (amending agreement) or a dismissal with an offer of amended terms (Änderungskündigung) (hearing under ' +
      '§ 102 BetrVG). Depending on its extent, it can be subject to consent as a hiring or transfer (§ 99 BetrVG); the ' +
      'scheduling of working hours is subject to co-determination (§ 87 para. 1 no. 2 BetrVG). Assess the legal position ' +
      'case by case.',
    measureLeader: 'New line manager',
    badgeLeader: 'New line manager',
    reasonLeader: 'Another person holds the line manager’s position',
    leader: (label: string) => `Line manager: ${label}`,
    assessmentLeader:
      'A change of the person of the line manager alone is not a transfer within the meaning of § 95 para. 3 BetrVG. Check ' +
      'whether tasks, responsibility or the integration into the work organisation change as a result; if so, it is a ' +
      'transfer (subject to consent under § 99 BetrVG).',
  },

  pool: {
    measure: 'Employee pool',
    badgeTransfer: 'In pool – transfer planned (§ 613a BGB)',
    badgeObjection: 'In pool – objection § 613a para. 6',
    badge: 'In pool – retention unresolved',
    reasonTransfer: 'Person without a position, transfer planned as part of the transfer of undertaking',
    reasonObjection: 'Person without a position / retention unresolved (objection to the transfer, § 613a para. 6 BGB)',
    reason: 'Person without a position / retention unresolved',
    before: (position: string) => `formerly ${position}`,
    afterTransfer: 'without a position, transfer planned',
    afterObjection: 'without a position, retention unresolved (objection § 613a para. 6 BGB)',
    after: 'without a position, retention unresolved',
    targetPosition: (id: string) => `Target position ${id}`,
    noticeDate: (date: string) => `informed on ${date}`,
    objectionDeadline: (date: string) => `objection period until ${date}`,
    consent: {
      pending: 'Open – objection still possible',
      no_objection: 'No objection (period expired)',
      consented: 'Waiver of objection declared',
    },
    assessment:
      'Person without a position, retention unresolved: ask the employer where the person will be employed in future – ' +
      'transfer to a vacant position (consent under § 99 BetrVG), dismissal (hearing under § 102 BetrVG; the works council can ' +
      'object if continued employment in another position is possible, § 102 para. 3 no. 3 BetrVG, § 1 para. 2 KSchG) or other ' +
      'termination. The person counts towards the staff reduction; if the threshold is reached, check for an operational change ' +
      '(Betriebsänderung) (§§ 111 et seq. BetrVG).',
    externalAssessment:
      'External person without a position: the assignment ends or is unresolved. Check the effects on personnel planning ' +
      '(§ 92 BetrVG) and request information on the use of external staff (§ 80 para. 2 BetrVG). External persons do not ' +
      'count towards the staff reduction.',
    transferAssessment:
      'Person without a position in the target state, transfer planned as part of a transfer of undertaking (§ 613a BGB): the ' +
      'employer must inform the employees before the transfer (§ 613a para. 5 BGB); they can object to the transfer (§ 613a ' +
      'para. 6 BGB). A transfer is not a staff reduction and does not count as a retention enquiry; check whether there is an ' +
      'operational change (Betriebsänderung) (split of the establishment, § 111 BetrVG).',
    objectionAssessment:
      'The person has objected to the transfer of their employment relationship (§ 613a para. 6 BGB): the employment ' +
      'relationship does not transfer and continues with the former employer.',
  },

  executive: {
    measure: (measure: string) => `${measure} (executive employee, § 105 BetrVG)`,
    badge: (measure: string) => `§ 105 notification: ${measure}`,
    assessment:
      'Executive employee (§ 5 para. 3 BetrVG): the measure does not require consent under § 99 BetrVG; the employer must ' +
      'notify the works council in good time (§ 105 BetrVG). Whether the status applies depends on the employment contract ' +
      'and the actual position in the company (§ 5 para. 3 sentence 2 BetrVG), not on the job title; if it does not apply, ' +
      '§ 99 BetrVG applies.',
    departureAssessment:
      'Executive employees (§ 5 para. 3 BetrVG) are not employees within the meaning of the BetrVG: no retention enquiry and ' +
      'no count towards the staff reduction (§ 111 BetrVG). An intended personnel change must be notified to the works ' +
      'council in good time (§ 105 BetrVG); before a dismissal, the executive staff committee must be heard (§ 31 para. 2 ' +
      'SprAuG), not the works council under § 102 BetrVG.',
    changeAssessment:
      'Executive employee (§ 5 para. 3 BetrVG): a change to the position does not require consent under § 99 BetrVG; a ' +
      'personnel change must be notified to the works council in good time (§ 105 BetrVG).',
  },

  toast: {
    measures: {
      VERSETZUNG_99: 'transfer',
      ZUGANG_99: 'hiring/arrival',
      HOEHERGRUPPIERUNG: 'higher grading',
      RUECKGRUPPIERUNG: 'lower grading',
      EINGRUPPIERUNG: 'grading/regrading',
    },
    found: (measures: string) => `§ 99 ${measures} detected`,
    none: 'no measure subject to consent detected',
    partVacancy: (positionId: string, stays: string) =>
      `${positionId} remains filled by ${stays}; the share that has become free is a part-vacancy ` +
      '(check posting § 93 / increase in hours § 9 TzBfG).',
    positionRemoved: (positionId: string) => `${positionId} is removed.`,
    occupation: {
      filled: (targetId: string, person: string, measures: string) => `${targetId} filled by ${person} (${measures}).`,
      backfill: (previousId: string) => `${previousId} becomes vacant for backfilling (check posting § 93).`,
    },
    poolAssignment: {
      filled: (targetId: string, person: string, measures: string) =>
        `${targetId} filled from the pool by ${person} (${measures}).`,
      empty: 'The employee pool is now empty.',
      remaining: (count: number) =>
        count === 1 ? '1 person remains in the employee pool.' : `${count} persons remain in the employee pool.`,
    },
    release: {
      inPool1: 'in the employee pool (no position, retention unresolved)',
      inPool2: 'in Pool 2 (transfer to the new employer, § 613a BGB; no staff reduction)',
      inAcquirerPool: 'in the pool “Transfer without position” (§ 613a BGB; assignment open)',
      personLies: (person: string, where: string) => `${person} is ${where}.`,
      vacated: (positionId: string) => `${positionId} is now vacant (check posting § 93).`,
      personRemoved: (person: string) => `${person} is removed (no pool).`,
      removed: (positionId: string, person: string) =>
        `${positionId} and ${person} are removed (no pool). In the comparison this counts as a removal.`,
    },
    poolMove: {
      toPool2: (person: string) =>
        `${person} is now in Pool 2 (transfer to the new employer, § 613a BGB): no staff reduction, no retention enquiry.`,
      toPool1: (person: string) =>
        `${person} is now in Pool 1 (no position, retention unresolved): counts towards the retention enquiries (§ 111 BetrVG) and for continued employment (§ 102 para. 3 no. 3 BetrVG).`,
    },
    objection: (person: string, inquiries: number, threshold: number) =>
      `${person} has objected to the transfer (§ 613a para. 6 BGB) and is now in Pool 1 (retention unresolved with the former ` +
      `employer). Retention enquiries within the works council’s jurisdiction: ${inquiries} of ${threshold} ` +
      '(guideline value § 111 BetrVG).',
    suggestion: {
      accepted: (targetId: string, person: string, measures: string) =>
        `${targetId} filled by ${person} (staffing proposal § 613a accepted; ${measures}).`,
      removedFromPool: (person: string, pool: number) => `${person} has been removed from Pool ${pool}.`,
    },
    transfer: {
      cleanup: (parts: string) => `Buyer branch cleaned up: ${parts}.`,
      vacated: (ids: string) => `${ids} vacant again (check internal posting § 93)`,
      proposals: (ids: string) => `staffing proposal for ${ids} removed`,
      pooled: 'person removed from the pool',
      recorded: (person: string) =>
        `${person} has objected to the transfer (§ 613a para. 6 BGB): at Bank SE the person is now in Pool 1 ` +
        '(retention unresolved, counts towards the retention enquiries); the buyer branch no longer lists them.',
      already: (person: string) =>
        `${person}: the objection (§ 613a para. 6 BGB) had already been recorded at Bank SE; the buyer branch no longer ` +
        'lists the person.',
      seated: (person: string) =>
        `${person} has objected to the transfer (§ 613a para. 6 BGB): at Bank SE the person holds a position in the target ` +
        'state and stays there; the buyer branch no longer lists them.',
      unknown: (person: string) =>
        `${person} has objected to the transfer (§ 613a para. 6 BGB) but cannot be found at Bank SE: record it there ` +
        'manually. The buyer branch no longer lists the person.',
      blocked: (person: string) =>
        `${person} has objected to the transfer (§ 613a para. 6 BGB) and stays with Bank SE: no position at the buyer branch.`,
      provisional: (person: string, status: string) =>
        `Provisional assignment of ${person} as long as an objection is possible (§ 613a para. 6 BGB). Status at Bank SE: ${status}.`,
      retention: (person: string) =>
        `Note: at Bank SE, ${person} is in Pool 1 (retention unresolved); the transfer is not yet planned there.`,
    },
  },
}

export const fr: typeof de = {
  labels: {
    vacant: 'vacant',
    position: 'Poste',
    untitled: 'sans intitulé',
    noLocation: 'sans site',
    noManager: 'aucun (niveau supérieur)',
    notSpecified: 'non renseigné',
    ungraded: 'sans classement',
    grade: (grade: number) => `Grade ${grade}`,
    shortUngraded: 'sans',
    shortGrade: (grade: number) => `G${grade}`,
    locations: {
      FRA: 'Francfort-sur-le-Main',
      DUS: 'Düsseldorf',
      HAM: 'Hambourg',
      ESS: 'Essen',
      HAN: 'Hanovre',
      MUE: 'Münster',
      BRE: 'Brême',
      ROT: 'Rottweil',
      SBR: 'Sarrebruck',
      PAR: 'Paris',
      TUN: 'Tunis',
      EXT: 'Externe',
    },
  },

  states: {
    absent: 'inexistant',
    vacant: 'vacant',
    gone: 'n’existe plus',
    leftPosition: 'plus sur ce poste',
    unknown: 'inconnu',
    filledBy: (person: string) => `occupé par ${person}`,
    filledInternally: (person: string) => `occupé par ${person} (interne)`,
    filledExternally: (person: string) => `occupé par ${person} (externe)`,
  },

  stateSeparator: '\u00A0; ',

  withPerson: (person: string, text: string) => `${person}\u00A0: ${text}`,

  share: (percent: string, fte: string) => `${percent} (${fte}\u00A0ETP)`,

  occupation: {
    filled: (name: string, occupied: string, capacity: string) => `${name}\u00A0: ${occupied} occupés sur ${capacity}`,
    filledOpen: (name: string, occupied: string, capacity: string, open: string) =>
      `${name}\u00A0: ${occupied} occupés sur ${capacity}, ${open} libres`,
  },

  transfer: {
    measure: 'Mutation',
    badge: (reasons: string) => `§ 99 Mutation\u00A0: ${reasons}`,
    positionChange: {
      badge: (from: string) => `Changement de poste depuis ${from}`,
      otherPosition: 'un autre poste',
      reason: (from: string) => `Passage à un autre poste (précédemment ${from})`,
      position: (label: string) => `Poste\u00A0: ${label}`,
    },
    managerChange: {
      badge: (managerId: string) => `nouveau supérieur hiérarchique ${managerId}`,
      badgeNone: 'désormais sans supérieur hiérarchique',
      reason: 'Changement de supérieur hiérarchique (disciplinaire)',
      manager: (label: string) => `Supérieur hiérarchique\u00A0: ${label}`,
    },
    departmentChange: {
      badge: (department: string) => `Département ${department}`,
      reason: (from: string, to: string) => `Changement de département/d’unité (${from} → ${to})`,
      department: (name: string) => `Département\u00A0: ${name}`,
    },
    locationChange: {
      badge: (location: string) => `Site ${location}`,
      reason: (from: string, to: string) => `Changement de site (${from} → ${to})`,
      location: (label: string) => `Site\u00A0: ${label}`,
    },
    personalUnion: {
      badge: (position: string) => `Union personnelle avec ${position}`,
      reason: (position: string) => `Poste supplémentaire en union personnelle (toujours sur ${position})`,
      position: (label: string) => `Poste\u00A0: ${label}`,
      positions: (main: string, extra: string) => `Postes\u00A0: ${main} et en outre ${extra}`,
      byName:
        'Reconnue d’après le nom, sans matricule\u00A0: vérifier s’il s’agit de la même personne\u00A0; sinon, il ' +
        's’agit d’une embauche (§ 99 BetrVG).',
      assessment:
        'La personne conserve son poste et occupe en outre ce poste (union personnelle) – il ne s’agit pas d’une embauche. ' +
        'L’attribution de tâches supplémentaires constitue une mutation au sens du § 95 al. 3 BetrVG si elle modifie ' +
        'sensiblement la physionomie générale de l’activité (par exemple par une responsabilité d’encadrement supplémentaire) ' +
        'et si elle dure probablement plus d’un mois ou s’accompagne d’une modification importante des conditions de ' +
        'travail\u00A0; l’accord est alors requis selon le § 99 BetrVG. Se renseigner sur la durée de l’union personnelle et ' +
        'sur la publication interne du poste (§ 93 BetrVG, § 99 al. 2 n° 5 BetrVG).',
    },
    leaderChange: {
      badge: 'nouvelle personne à la tête',
      reason: 'Une autre personne occupe le poste du supérieur hiérarchique',
    },
    gradingUnknown:
      'Aucun classement n’est saisi pour l’ancien ni pour le nouveau poste\u00A0: demander si le changement entraîne un ' +
      'classement ou un reclassement\u00A0; il s’agit d’une mesure distincte soumise à accord (§ 99 al. 1 BetrVG).',
    gradingLeadership:
      'Passage à une fonction d’encadrement sans classement saisi\u00A0: un reclassement – y compris hors convention ' +
      'collective – est probable et constitue une mesure distincte soumise à accord (§ 99 al. 1 BetrVG, voir le classement ' +
      'en suspens).',
    positionAssessment:
      'Changement de poste de la personne\u00A0: indice d’une mutation au sens du § 95 al. 3 BetrVG, soumise à l’accord ' +
      'selon le § 99 BetrVG. Pour un poste nouvellement créé ou jusqu’ici non pourvu, vérifier en outre s’il a fait ' +
      'l’objet d’une publication interne (§ 93 BetrVG, § 99 al. 2 n° 5 BetrVG).',
    assessment:
      'Indice d’une mutation au sens du § 95 al. 3 BetrVG\u00A0: affectation à un autre domaine d’activité pour une durée ' +
      'prévisible de plus d’un mois ou avec des conditions de travail sensiblement modifiées. ' +
      'Dans ce cas, l’accord est requis selon le § 99 BetrVG.',
  },

  regrade: {
    measures: {
      HOEHERGRUPPIERUNG: 'Reclassement à la hausse',
      RUECKGRUPPIERUNG: 'Reclassement à la baisse',
      EINGRUPPIERUNG: 'Classement / reclassement',
    },
    badgeLabels: {
      HOEHERGRUPPIERUNG: 'Reclassement à la hausse',
      RUECKGRUPPIERUNG: 'Reclassement à la baisse',
      EINGRUPPIERUNG: 'Classement modifié',
    },
    badge: (label: string, from: string, to: string) => `${label}\u00A0: ${from} → ${to}`,
    assessmentDirected:
      'Reclassement au sens du § 99 al. 1 BetrVG. ' +
      'Il convient de vérifier le classement correct dans le système de rémunération applicable ' +
      '(droit de co-appréciation du comité d’entreprise).',
    assessmentUndirected:
      'Classement ou reclassement au sens du § 99 al. 1 BetrVG. ' +
      'Il convient de vérifier le classement correct dans le système de rémunération applicable ' +
      '(droit de co-appréciation du comité d’entreprise).',
    pending: {
      badge: 'Classement en suspens\u00A0: passage à l’encadrement',
      reason: 'Passage à une fonction d’encadrement\u00A0; aucun classement saisi',
      after: 'classement non saisi (demander le classement prévu)',
      assessment:
        'Le passage à une fonction d’encadrement impose de réexaminer le classement\u00A0; un reclassement – y compris hors ' +
        'convention collective – constitue une mesure distincte soumise à accord (§ 99 al. 1 BetrVG, droit de ' +
        'co-appréciation du comité d’entreprise). Demander le classement prévu\u00A0; jusque-là, l’information est ' +
        'incomplète sur ce point.',
    },
  },

  vacancy: {
    new: {
      measure: 'Nouveau poste (non pourvu)',
      badge: 'Nouveau poste – vérifier la publication § 93',
      reason: 'Poste nouvellement créé sans titulaire',
    },
    partVacancy: {
      measure: 'Vacance partielle (quote-part libre)',
      badge: (share: string) =>
        `Vacance partielle ${share} – vérifier la publication § 93 / augmentation du temps de travail § 9 TzBfG`,
      reason: (share: string) => `Quote-part libre de ${share} sur le poste qui reste occupé`,
      reasonDeparted: (share: string, previous: string) =>
        `Quote-part libre de ${share} sur le poste qui reste occupé (libérée par le départ du titulaire précédent\u00A0: ${previous})`,
      partlyFilled: 'partiellement occupé',
      assessment:
        'Quote-part de poste à pourvoir\u00A0: le comité d’entreprise peut exiger la publication interne (§ 93 BetrVG), y ' +
        'compris en tant que poste à temps partiel (§ 7 al. 1 TzBfG). Les salariés à temps partiel qui souhaitent augmenter ' +
        'leur durée de travail doivent être pris en compte en priorité, à aptitude égale (§ 9 TzBfG), et être informés des ' +
        'postes vacants correspondants (§ 7 al. 2 TzBfG). Si une publication requise n’a pas eu lieu, le comité d’entreprise ' +
        'peut refuser son accord à l’occupation du poste (§ 99 al. 2 n° 5 BetrVG).',
    },
    freed: {
      measure: 'Poste libéré',
      badge: 'Devient vacant – vérifier la publication § 93',
      reasonMoved: (previous: string, position: string) => `Le titulaire précédent (${previous}) passe sur ${position}`,
      reasonPool: (previous: string) => `Le titulaire précédent (${previous}) passe dans le pool de collaborateurs`,
      reasonEnds: (previous: string) => `L’affectation précédente (${previous}) est supprimée`,
      reasonRemains: (previous: string, position: string) =>
        `Le titulaire précédent (${previous}) reste sur ${position}\u00A0; l’union personnelle prend fin`,
    },
    changed: {
      measure: 'Poste vacant modifié',
      badge: 'Vacance modifiée – vérifier la publication § 93',
      reason: 'Poste non pourvu avec un rattachement ou des caractéristiques modifiés',
      after: 'vacant (modifié)',
    },
    assessment:
      'Poste à pourvoir\u00A0: le comité d’entreprise peut exiger la publication interne (§ 93 BetrVG). Si une publication ' +
      'requise n’a pas eu lieu, il peut refuser son accord à l’occupation du poste (§ 99 al. 2 n° 5 BetrVG).',
  },

  span: {
    measure: 'Périmètre d’encadrement critique',
    badge: (directReports: number) => `Périmètre d’encadrement\u00A0: ${reportsFr(directReports)}`,
    reason: (max: number) => `Plus de ${reportsFr(max)}`,
    reports: reportsFr,
    positionAbsent: 'Poste inexistant',
    assessment: (max: number) =>
      `Le périmètre d’encadrement dépasse ${reportsFr(max)}. Examiner avec l’employeur les effets sur l’encadrement et la ` +
      'charge de travail (droits d’information et de consultation, §§ 90, 92 BetrVG).',
  },

  arrival: {
    measure: 'Embauche / arrivée',
    badgeGrading: (state: string) => `§ 99 Embauche/classement\u00A0: ${state}`,
    badgeExternal: (state: string) => `§ 99 Embauche\u00A0: ${state}`,
    stateNewPosition: 'nouveau poste pourvu',
    stateAdditional: 'pourvu en complément',
    stateNewlyFilled: 'nouvellement pourvu',
    reasonNewPosition: 'Nouveau poste avec titulaire',
    reasonShared: (shared: string) =>
      `La personne rejoint le poste partiellement occupé (toujours en poste\u00A0: ${shared})`,
    reasonReplaced: (previous: string) => `Poste nouvellement pourvu (précédemment ${previous})`,
    reasonVacant: 'Poste jusqu’ici vacant, désormais pourvu',
    stays: (shared: string) => `, toujours en poste\u00A0: ${shared}`,
    notice:
      'La personne n’est pas inscrite sur ce poste dans la situation actuelle\u00A0: embauche – ou, si elle provient d’un ' +
      'autre domaine de l’entreprise non saisi, mutation (§ 95 al. 3 BetrVG). Les deux sont soumises à l’accord selon le ' +
      '§ 99 BetrVG. L’employeur doit informer le comité d’entreprise au préalable, lui présenter les documents de ' +
      'candidature et lui communiquer le poste prévu ainsi que le classement (§ 99 al. 1 BetrVG).',
    externalNotice:
      'Intégration d’une personne externe qui n’est pas inscrite sur ce poste dans la situation actuelle\u00A0: même sans ' +
      'contrat de travail avec l’entreprise, il peut s’agir d’une embauche au sens du § 99 al. 1 BetrVG (en cas de travail ' +
      'intérimaire, § 14 al. 3 AÜG). Clarifier la base contractuelle et tenir compte du point de contrôle sur le personnel ' +
      'externe (§ 92, § 80 al. 2 BetrVG).',
    regradingMissing:
      'Aucun classement n’est saisi pour le poste (p. ex. poste hors convention collective (AT))\u00A0: demander à ' +
      'connaître le classement (ou la classification) prévu.',
    regrading: (grade: string) =>
      `Le classement (${grade}) fait partie de la mesure\u00A0: s’appuyer sur la description de poste et la comparaison ` +
      'avec des postes équivalents, et vérifier que le poste est correctement classé dans le système de rémunération.',
    posting:
      'Vérifier en outre si le poste a fait l’objet d’une publication interne (§ 93 BetrVG)\u00A0; en l’absence d’une ' +
      'publication requise, l’accord peut être refusé (§ 99 al. 2 n° 5 BetrVG).',
  },

  external: {
    measure: 'Personnel externe',
    badge: 'Personnel externe – vérifier § 92 / § 80 al. 2',
    badgeStatusChange: 'Passage en externe – vérifier § 92 / § 80 al. 2',
    reasonNew: 'Nouveau poste avec une personne externe',
    reasonVacancyFilled: 'Poste jusqu’ici vacant, pourvu par une personne externe',
    reasonOwnStaffReplaced: (previous: string) =>
      `Le personnel interne (${previous}) est remplacé par une personne externe`,
    reasonExternalReplaced: (previous: string) => `Changement de la personne externe (précédemment ${previous})`,
    reasonStatusChange: 'Personne jusqu’ici interne, enregistrée comme externe dans la situation cible',
    beforeStatusChange: 'enregistrée comme interne',
    afterStatusChange: 'enregistrée comme externe',
    assessment:
      'Recours à une personne sans relation de travail avec l’employeur\u00A0: le comité d’entreprise doit en être informé ' +
      'et peut se faire présenter les contrats sous-jacents (§ 80 al. 2 BetrVG). Examiner les effets sur les besoins en ' +
      'personnel et la planification du personnel (§ 92 BetrVG). Clarifier la base contractuelle\u00A0: en cas de travail ' +
      'intérimaire, le comité d’entreprise doit être associé avant l’intégration de la personne, conformément au § 99 BetrVG (§ 14 al. 3 ' +
      'AÜG)\u00A0; pour les contrats d’entreprise ou de prestation de services, être attentif à une mise à disposition de ' +
      'personnel dissimulée et au travail indépendant fictif.',
    replacementNote:
      'Si du personnel interne est remplacé, proposer des alternatives à l’attribution du travail à des tiers ' +
      '(maintien de l’emploi, § 92a BetrVG).',
  },

  departure: {
    measurePosition: 'Poste supprimé',
    measureAssignment: 'Affectation supprimée',
    movedBadge: (position: string) => `Supprimé dans la situation cible – la personne passe sur ${position}`,
    movedReason: (position: string) =>
      `Poste inexistant dans la situation cible\u00A0; le titulaire précédent passe sur ${position}`,
    movedAfter: (position: string) => `n’existe plus (personne sur ${position})`,
    movedAssessment:
      'Le poste est supprimé\u00A0; le titulaire précédent est inscrit sur un autre poste dans la situation cible (voir ' +
      'la mutation correspondante). Examiner les effets sur la planification du personnel (§ 92 BetrVG).',
    removedBadge: 'Supprimé dans la situation cible',
    removedPoolBadge: 'Supprimé dans la situation cible – personne dans le pool',
    assignmentBadge: (person: string) => `Affectation précédente supprimée\u00A0: ${person}`,
    assignmentPoolBadge: (person: string) => `Affectation précédente dans le pool\u00A0: ${person}`,
    withInquiry: (badge: string) => `${badge} – demande de maintien`,
    removedReason: 'Poste inexistant dans la situation cible',
    assignmentReason: 'Le titulaire précédent n’occupe plus le poste dans la situation cible',
    removedPoolReason:
      'Poste inexistant dans la situation cible\u00A0; le titulaire précédent figure dans le pool de collaborateurs',
    assignmentPoolReason:
      'Le titulaire précédent n’occupe plus le poste dans la situation cible mais figure dans le pool de collaborateurs',
    poolAssessment:
      'Le titulaire précédent figure sans poste dans le pool de collaborateurs. La demande de maintien et la prise en ' +
      'compte dans la réduction d’effectifs figurent à l’entrée de la personne dans le pool.',
    inquiryAssessment:
      'Demande de maintien\u00A0: se renseigner auprès de l’employeur sur la future affectation de la personne – mutation ' +
      'sur un poste vacant (accord selon le § 99 BetrVG), licenciement (consultation selon le § 102 BetrVG) ou autre fin ' +
      'de contrat. La personne est comptée dans la réduction d’effectifs\u00A0; si le seuil est atteint, vérifier ' +
      'l’existence d’une modification d’exploitation (Betriebsänderung) (§§ 111 s. BetrVG).',
    externalAssessment:
      'L’affectation de la personne externe prend fin. Examiner les effets sur la planification du personnel (§ 92 ' +
      'BetrVG) et se faire informer sur le recours au personnel externe (§ 80 al. 2 BetrVG).',
    vacantAssessment: 'Le poste non pourvu est supprimé. Examiner les effets sur la planification du personnel (§ 92 BetrVG).',
    unionEnds: {
      badge: (position: string) => `Fin de l’union personnelle – la personne reste sur ${position}`,
      reason: (position: string) => `La personne quitte ce poste et reste sur ${position} (fin de l’union personnelle)`,
      assessment:
        'Fin d’une union personnelle\u00A0: pas de demande de maintien, la personne reste employée sur son autre poste. Si ' +
        'une tâche supplémentaire confiée durablement prend fin, le retrait de tâches peut constituer une mutation (§ 95 ' +
        'al. 3 BetrVG) s’il modifie sensiblement la physionomie générale de l’activité\u00A0; l’accord est alors requis selon ' +
        'le § 99 BetrVG. Examiner le classement et les effets sur la planification du personnel (§ 92 BetrVG).',
      byName:
        'Reconnue d’après le nom, sans matricule\u00A0: s’il s’agit d’une autre personne, il y a demande de ' +
        'maintien (§ 102, § 111 BetrVG).',
    },
  },

  change: {
    measureShare: 'Quote-part de temps de travail modifiée',
    measure: 'Poste modifié',
    status: { internal: 'interne', external: 'externe' },
    badgeRole: 'Fonction modifiée',
    badgeStatus: (from: string, to: string) => `Statut\u00A0: ${from} → ${to}`,
    badgeWorkingTime: (from: string, to: string) => `Temps de travail\u00A0: ${from} → ${to}`,
    reasonRole: 'Intitulé du poste modifié',
    reasonStatus: 'Statut interne/externe modifié',
    reasonWorkingTime: 'Quote-part de temps de travail modifiée',
    role: (title: string) => `Fonction\u00A0: ${title}`,
    statusState: (status: string) => `Statut\u00A0: ${status}`,
    workingTime: (share: string) => `Temps de travail\u00A0: ${share}`,
    assessmentRole:
      'Vérifier si la modification de la fonction entraîne l’affectation à un autre domaine d’activité. Il y a alors ' +
      'mutation au sens du § 95 al. 3 BetrVG (soumise à l’accord selon le § 99 BetrVG).',
    assessmentStatus:
      'En cas de passage entre emploi externe et emploi interne, vérifier l’existence d’une embauche au sens du § 99 BetrVG.',
    assessmentWorkingTime:
      'Quote-part de temps de travail modifiée\u00A0: une modification durable de la durée ou de la répartition du temps de ' +
      'travail suppose en principe l’accord de la personne (avenant au contrat) ou un licenciement avec proposition de ' +
      'nouvelles conditions (Änderungskündigung) (consultation selon le § 102 BetrVG). Selon son ampleur, elle peut être ' +
      'soumise à accord en tant qu’embauche ou mutation (§ 99 BetrVG)\u00A0; la répartition du temps de travail relève de ' +
      'la codétermination (§ 87 al. 1 n° 2 BetrVG). À apprécier juridiquement au cas par cas.',
    measureLeader: 'Nouvelle personne à la tête',
    badgeLeader: 'Nouvelle personne à la tête',
    reasonLeader: 'Une autre personne occupe le poste du supérieur hiérarchique',
    leader: (label: string) => `Supérieur hiérarchique\u00A0: ${label}`,
    assessmentLeader:
      'Le seul changement de la personne du supérieur hiérarchique ne constitue pas une mutation au sens du § 95 al. 3 ' +
      'BetrVG. Vérifier si les tâches, la responsabilité ou l’intégration dans l’organisation du travail changent\u00A0; il ' +
      'y a alors mutation (soumise à l’accord selon le § 99 BetrVG).',
  },

  pool: {
    measure: 'Pool de collaborateurs',
    badgeTransfer: 'Dans le pool – transfert prévu (§ 613a BGB)',
    badgeObjection: 'Dans le pool – opposition § 613a al. 6',
    badge: 'Dans le pool – maintien non résolu',
    reasonTransfer: 'Personne sans poste, transfert prévu dans le cadre du transfert d’entreprise',
    reasonObjection: 'Personne sans poste / maintien non résolu (opposition au transfert, § 613a al. 6 BGB)',
    reason: 'Personne sans poste / maintien non résolu',
    before: (position: string) => `précédemment ${position}`,
    afterTransfer: 'sans poste, transfert prévu',
    afterObjection: 'sans poste, maintien non résolu (opposition § 613a al. 6 BGB)',
    after: 'sans poste, maintien non résolu',
    targetPosition: (id: string) => `Poste cible ${id}`,
    noticeDate: (date: string) => `informé le ${date}`,
    objectionDeadline: (date: string) => `délai d’opposition jusqu’au ${date}`,
    consent: {
      pending: 'Ouvert – opposition encore possible',
      no_objection: 'Pas d’opposition (délai expiré)',
      consented: 'Renonciation à l’opposition déclarée',
    },
    assessment:
      'Personne sans poste, maintien non résolu\u00A0: se renseigner auprès de l’employeur sur la future affectation de la ' +
      'personne – mutation sur un poste vacant (accord selon le § 99 BetrVG), licenciement (consultation selon le § 102 ' +
      'BetrVG\u00A0; le comité d’entreprise peut former opposition si un maintien dans l’emploi sur un autre poste est ' +
      'possible, § 102 al. 3 n° 3 BetrVG, § 1 al. 2 KSchG) ou autre fin de contrat. La personne est comptée dans la ' +
      'réduction d’effectifs\u00A0; si le seuil est atteint, vérifier l’existence d’une modification d’exploitation ' +
      '(Betriebsänderung) (§§ 111 s. BetrVG).',
    externalAssessment:
      'Personne externe sans poste\u00A0: son affectation prend fin ou n’est pas clarifiée. Examiner les effets sur la ' +
      'planification du personnel (§ 92 BetrVG) et se faire informer sur le recours au personnel externe (§ 80 al. 2 ' +
      'BetrVG). Les personnes externes ne sont pas comptées dans la réduction d’effectifs.',
    transferAssessment:
      'Personne sans poste dans la situation cible, transfert prévu dans le cadre d’un transfert d’entreprise (§ 613a ' +
      'BGB)\u00A0: l’employeur doit informer les salariés avant le transfert (§ 613a al. 5 BGB)\u00A0; ils peuvent ' +
      's’opposer au transfert (§ 613a al. 6 BGB). Un transfert n’est pas une réduction d’effectifs et ne compte pas comme ' +
      'demande de maintien\u00A0; vérifier s’il existe une modification d’exploitation (Betriebsänderung) (scission, ' +
      '§ 111 BetrVG).',
    objectionAssessment:
      'La personne a fait opposition au transfert de son contrat de travail (§ 613a al. 6 BGB)\u00A0: le contrat de travail ' +
      'n’est pas transféré et se poursuit chez l’ancien employeur.',
  },

  executive: {
    measure: (measure: string) => `${measure} (cadre dirigeant, § 105 BetrVG)`,
    badge: (measure: string) => `Information § 105\u00A0: ${measure}`,
    assessment:
      'Cadre dirigeant (§ 5 al. 3 BetrVG)\u00A0: la mesure n’est pas soumise à l’accord selon le § 99 BetrVG\u00A0; ' +
      'l’employeur doit en informer le comité d’entreprise en temps utile (§ 105 BetrVG). Le statut dépend du contrat de ' +
      'travail et de la position effective dans l’entreprise (§ 5 al. 3 phrase 2 BetrVG), et non de l’intitulé\u00A0; à ' +
      'défaut, le § 99 BetrVG s’applique.',
    departureAssessment:
      'Les cadres dirigeants (§ 5 al. 3 BetrVG) ne sont pas des salariés au sens du BetrVG\u00A0: pas de demande de maintien ' +
      'et pas de prise en compte dans la réduction d’effectifs (§ 111 BetrVG). Un changement de personnel envisagé doit être ' +
      'communiqué au comité d’entreprise en temps utile (§ 105 BetrVG)\u00A0; avant un licenciement, le comité des cadres ' +
      'dirigeants doit être consulté (§ 31 al. 2 SprAuG), et non le comité d’entreprise selon le § 102 BetrVG.',
    changeAssessment:
      'Cadre dirigeant (§ 5 al. 3 BetrVG)\u00A0: une modification du poste n’est pas soumise à l’accord selon le § 99 ' +
      'BetrVG\u00A0; un changement de personnel doit être communiqué au comité d’entreprise en temps utile (§ 105 BetrVG).',
  },

  toast: {
    measures: {
      VERSETZUNG_99: 'mutation',
      ZUGANG_99: 'embauche/arrivée',
      HOEHERGRUPPIERUNG: 'reclassement à la hausse',
      RUECKGRUPPIERUNG: 'reclassement à la baisse',
      EINGRUPPIERUNG: 'classement/reclassement',
    },
    found: (measures: string) => `mesures détectées\u00A0: § 99 ${measures}`,
    none: 'aucune mesure soumise à accord détectée',
    partVacancy: (positionId: string, stays: string) =>
      `${positionId} reste occupé par ${stays}\u00A0; la quote-part libérée est une vacance partielle ` +
      '(vérifier la publication § 93 / augmentation du temps de travail § 9 TzBfG).',
    positionRemoved: (positionId: string) => `${positionId} est supprimé.`,
    occupation: {
      filled: (targetId: string, person: string, measures: string) => `${targetId} pourvu par ${person} (${measures}).`,
      backfill: (previousId: string) => `${previousId} devient vacant, à repourvoir (vérifier la publication § 93).`,
    },
    poolAssignment: {
      filled: (targetId: string, person: string, measures: string) =>
        `${targetId} pourvu depuis le pool par ${person} (${measures}).`,
      empty: 'Le pool de collaborateurs est maintenant vide.',
      remaining: (count: number) =>
        count < 2
          ? `Il reste ${count} personne dans le pool de collaborateurs.`
          : `Il reste ${count} personnes dans le pool de collaborateurs.`,
    },
    release: {
      inPool1: 'dans le pool de collaborateurs (sans poste, maintien non résolu)',
      inPool2: 'dans le Pool 2 (transfert au nouvel employeur, § 613a BGB\u00A0; pas de réduction d’effectifs)',
      inAcquirerPool: 'dans le pool «\u00A0Transfert sans poste\u00A0» (§ 613a BGB\u00A0; affectation ouverte)',
      personLies: (person: string, where: string) => `${person} se trouve ${where}.`,
      vacated: (positionId: string) => `${positionId} est désormais vacant (vérifier la publication § 93).`,
      personRemoved: (person: string) => `${person} ne figure plus dans la situation cible (pas de pool).`,
      removed: (positionId: string, person: string) =>
        `${positionId} et ${person} ne figurent plus dans la situation cible (pas de pool). Dans la comparaison, cela compte comme une suppression.`,
    },
    poolMove: {
      toPool2: (person: string) =>
        `${person} se trouve désormais dans le Pool 2 (transfert au nouvel employeur, § 613a BGB)\u00A0: pas de réduction d’effectifs, pas de demande de maintien.`,
      toPool1: (person: string) =>
        `${person} se trouve désormais dans le Pool 1 (sans poste, maintien non résolu)\u00A0: la personne est prise en compte dans les demandes de maintien (§ 111 BetrVG) et pour le maintien dans l’emploi (§ 102 al. 3 n° 3 BetrVG).`,
    },
    objection: (person: string, inquiries: number, threshold: number) =>
      `${person} a fait opposition au transfert (§ 613a al. 6 BGB) et se trouve désormais dans le Pool 1 (maintien non ` +
      `résolu chez l’ancien employeur). Demandes de maintien dans le périmètre de compétence du comité d’entreprise\u00A0: ` +
      `${inquiries} sur ${threshold} (valeur indicative § 111 BetrVG).`,
    suggestion: {
      accepted: (targetId: string, person: string, measures: string) =>
        `${targetId} pourvu par ${person} (proposition d’affectation § 613a acceptée\u00A0; ${measures}).`,
      removedFromPool: (person: string, pool: number) => `${person} ne figure plus dans le Pool ${pool}.`,
    },
    transfer: {
      cleanup: (parts: string) => `Succursale de l’acquéreur mise à jour\u00A0: ${parts}.`,
      vacated: (ids: string) => `${ids} de nouveau vacant (vérifier la publication interne § 93)`,
      proposals: (ids: string) => `proposition d’affectation pour ${ids} retirée`,
      pooled: 'personne retirée du pool',
      recorded: (person: string) =>
        `${person} s’est opposé(e) au transfert (§ 613a al. 6 BGB)\u00A0: chez Bank SE, la personne figure désormais dans ` +
        'le Pool 1 (maintien non résolu, comptée dans les demandes de maintien)\u00A0; la succursale de l’acquéreur ne la ' +
        'mentionne plus.',
      already: (person: string) =>
        `${person}\u00A0: l’opposition (§ 613a al. 6 BGB) était déjà saisie chez Bank SE\u00A0; la succursale de l’acquéreur ` +
        'ne mentionne plus la personne.',
      seated: (person: string) =>
        `${person} s’est opposé(e) au transfert (§ 613a al. 6 BGB)\u00A0: chez Bank SE, la personne occupe un poste de la ` +
        'situation cible et y reste\u00A0; la succursale de l’acquéreur ne la mentionne plus.',
      unknown: (person: string) =>
        `${person} s’est opposé(e) au transfert (§ 613a al. 6 BGB), mais est introuvable chez Bank SE\u00A0: l’y saisir ` +
        'manuellement. La succursale de l’acquéreur ne mentionne plus la personne.',
      blocked: (person: string) =>
        `${person} s’est opposé(e) au transfert (§ 613a al. 6 BGB) et reste chez Bank SE\u00A0: aucun poste auprès de la ` +
        'succursale de l’acquéreur.',
      provisional: (person: string, status: string) =>
        `Affectation provisoire de ${person} tant qu’une opposition reste possible (§ 613a al. 6 BGB). Statut chez Bank SE\u00A0: ${status}.`,
      retention: (person: string) =>
        `Remarque\u00A0: chez Bank SE, ${person} figure dans le Pool 1 (maintien non résolu)\u00A0; le transfert n’y est pas encore prévu.`,
    },
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

/** Wortlaute, die in der Übersetzung genauso lauten wie im Deutschen: Grades, Standortnamen, Satzzeichen und Formatvorlagen. */
export const exemptions: AreaExemptions = {
  sameAsGerman: {
    en: [
      'labels.grade',
      'labels.shortGrade',
      'labels.locations.FRA',
      'labels.locations.DUS',
      'labels.locations.HAM',
      'labels.locations.ESS',
      'labels.locations.MUE',
      'labels.locations.BRE',
      'labels.locations.ROT',
      'labels.locations.SBR',
      'labels.locations.PAR',
      'labels.locations.TUN',
      'stateSeparator',
      'withPerson',
      'share',
      'regrade.badge',
      'change.badgeStatus',
      'change.statusState',
    ],
    fr: [
      'labels.grade',
      'labels.shortGrade',
      'labels.locations.DUS',
      'labels.locations.ESS',
      'labels.locations.MUE',
      'labels.locations.ROT',
      'labels.locations.PAR',
      'labels.locations.TUN',
    ],
  },
  placeholders: [],
  samples: {},
}
