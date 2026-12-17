import type { TransferConsent } from '../../types.ts'

/** Stand des Übergangs in Pool 2: Die Annotation stellt sicher, dass keiner fehlt. */
const TRANSFER_CONSENT: Record<TransferConsent, string> = {
  pending: 'Offen – Widerspruch noch möglich',
  no_objection: 'Kein Widerspruch (Frist abgelaufen)',
  consented: 'Verzicht auf Widerspruch erklärt',
}

/**
 * Deutsche Folientexte des PowerPoint-Exports. Sie entsprechen Zeichen für Zeichen den bisherigen Texten von `pptxExport.ts`,
 * `pptxTiles.ts` und der Beschlussvorlage (die Tests prüfen das gegen `meetingDocument.ts`, `pool.ts`, `governance.ts` und
 * `tom.ts`). `en.ts` und `fr.ts` haben den Typ `SlideTexts` und damit genau diese Schlüssel.
 *
 * Gesetzesverweise („§ 99 BetrVG“) bleiben in jeder Sprache deutsch: Sie benennen deutsches Recht. Namen, Stellenbezeichnungen
 * und eigene Texte stehen nicht hier, sie bleiben unübersetzt.
 */
export const de = {
  /** Dateieigenschaften und Fußzeile */
  document: {
    title: (subject: string) => `${subject} – Organigramm`,
    subject: 'Organigramm IST/SOLL',
    /** Titel, wenn die Sitzungsdaten keinen nennen */
    untitled: 'Reorganisation',
    asOf: (date: string) => `Stand ${date}`,
  },

  /** Namen der Formen im Auswahlbereich von PowerPoint */
  objects: {
    title: 'Titel',
    project: 'Vorhaben',
    path: 'Pfad',
    rule: 'Trennlinie',
    footer: 'Fußzeile',
    connector: 'Verbindung',
    legend: 'Legende',
    heading: 'Überschrift',
    notice: 'Hinweis',
    table: 'Tabelle',
    position: (id: string) => `Stelle ${id}`,
    person: (number: number, pool: number) => `Person ${number} Pool ${pool}`,
    pool: (pool: number) => `Pool ${pool}`,
    poolDescription: (pool: number) => `Pool ${pool} Erläuterung`,
    poolEmpty: (pool: number) => `Pool ${pool} leer`,
  },

  /** Organigramm-Folien */
  org: {
    ist: 'IST-Organigramm',
    soll: 'SOLL-Organigramm',
    detail: (name: string) => `${name} – Detail`,
    overview: (name: string) => `${name} – Übersicht`,
    root: 'Gesamte Organisation',
    part: (index: number, count: number) => ` · Teil ${index}/${count}`,
    emptyIstTransition: 'Kein IST erfasst (Übergangsmandat, § 21a BetrVG): Beim neuen Arbeitgeber liegt noch kein IST-Zustand vor.',
    emptyIst: 'Im IST sind keine Stellen erfasst.',
    emptySoll: 'Im SOLL sind keine Stellen erfasst.',
    detailLink: (slide: number) => `→ Detail: Folie ${slide}`,
    detailTooltip: (slide: number) => `Zu Folie ${slide}`,
  },

  /** Legende unten auf der Folie; nur Arten, die auf der Folie vorkommen */
  legend: {
    title: 'Legende:',
    kinds: {
      obs: 'OBS-Konflikt (Regelungsabrede)',
      notBr: 'Stelle außerhalb BR-Zuständigkeit',
      vacant: 'Vakante Stelle',
      outside: 'Änderung außerhalb BR-Zuständigkeit',
      NEUE_STELLE_93: 'Vakanz / neue Stelle (§ 93)',
      ZUGANG_99: 'Zugang / Einstellung (§ 99)',
      VERSETZUNG_99: 'Versetzung (§ 99)',
      HOEHERGRUPPIERUNG: 'Höhergruppierung (§ 99)',
      RUECKGRUPPIERUNG: 'Rückgruppierung (§ 99)',
      EINGRUPPIERUNG: 'Ein-/Umgruppierung (§ 99)',
      FREMDPERSONAL_92: 'Fremdpersonal (§ 92)',
      WEGFALL: 'Bisherige Besetzung entfällt',
      STELLENAENDERUNG: 'Stelle geändert',
      FUEHRUNGSSPANNE: 'Kritische Führungsspanne',
    },
  },

  /** Zeilen in den Kacheln */
  tile: {
    vacant: 'Vakant',
    shared: 'Geteilte Stelle',
    free: (share: string) => `frei ${share}`,
    occupiedFree: (occupied: string, free: string) => `${occupied} besetzt · ${free} frei`,
    fteUnit: 'FTE',
    /** Kürzel für eine Stelle leitender Angestellter (§ 5 Abs. 3 BetrVG) */
    executive: 'LA',
  },

  /** Kurze Badges über der Person in der Kachel (Kurzform der Prüfpunkte) */
  badge: {
    obs: 'OBS-Konflikt',
    transfer: 'Versetzung § 99',
    higher: (from: string, to: string) => `Höhergruppierung ${from}→${to}`,
    lower: (from: string, to: string) => `Rückgruppierung ${from}→${to}`,
    regrade: (from: string, to: string) => `Eingruppierung ${from}→${to}`,
    /** Grade nicht erfasst („Höhergruppierung ohne→G10“) */
    noGrade: 'ohne',
    vacancyNew: 'Neue Stelle § 93',
    vacancyFreed: 'Stelle wird frei § 93',
    vacancyChanged: 'Vakanz geändert § 93',
    partVacancy: 'Teilvakanz § 93',
    partVacancyShare: (share: string) => `Teilvakanz ${share} § 93`,
    arrival: 'Zugang § 99',
    /** Maßnahme auf der Stelle einer/eines leitenden Angestellten: Mitteilung statt Zustimmung */
    executive: 'Mitteilung § 105',
    span: (directReports: number) => `Führungsspanne ${directReports}`,
    removed: 'Besetzung entfällt',
    external: 'Fremdpersonal § 92',
    changed: 'Stelle geändert',
    pool: 'Mitarbeiter-Pool',
    outside: (labels: string) => `außerhalb BR: ${labels}`,
  },

  /** Mitarbeiter-Pool: Folie und Kacheln */
  pool: {
    title: 'Mitarbeiter-Pool im SOLL',
    counts: (pool1: number, pool2: number) => `Pool 1: ${pool1} · Pool 2: ${pool2} Personen`,
    page: (page: number, pages: number) => ` · Seite ${page}/${pages}`,
    title1: 'Pool 1: Ohne Stelle / Verbleib ungeklärt (Alt-AG)',
    title2: 'Pool 2: Übergang zum neuen Arbeitgeber (§ 613a BGB)',
    description1:
      'Zählt voll beim Personalabbau (§ 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG). ' +
      'Auch Personen, die dem Übergang widersprochen haben (§ 613a Abs. 6 BGB).',
    description2:
      'Kein Personalabbau: Der Übergang ist zur Dokumentation für den Interessenausgleich vorgesehen. Ein Widerspruch ' +
      '(§ 613a Abs. 6 BGB) verschiebt die Person in Pool 1.',
    none: 'Keine Personen',
    objection: 'Widerspruch § 613a Abs. 6',
    consent: TRANSFER_CONSENT,
    /** Offener Stand mit erfasstem Zugang der Unterrichtung: Stand und Ende der Widerspruchsfrist (§ 613a Abs. 6 BGB) */
    deadline: (date: string) => `Widerspruch möglich bis ${date}`,
    former: (former: string) => `bisher ${former}`,
    noTitle: 'ohne Bezeichnung',
    targetPosition: (id: string) => `Zielstelle ${id}`,
    retentionOpen: 'Verbleib ungeklärt',
  },

  /** Sitzungsdaten unter dem Titel der ersten Folie */
  meta: {
    division: (value: string) => `Fachbereich: ${value}`,
    meeting: (date: string) => `Sitzung: ${date}`,
    /** Vorsatz vor dem Tagesordnungspunkt („TOP 4.1“) */
    agendaPrefix: 'TOP',
    /** Beginnt die Angabe schon so, bleibt sie unverändert */
    agendaStart: /^top\b/i,
    transitionMandate: 'Übergangsmandat (§ 21a BetrVG, bis 6 Monate)',
  },

  /** Management Summary: Zeilen aus den Kennzahlen der Beschlussvorlage */
  summary: {
    title: 'Management Summary',
    continued: 'Management Summary (Fortsetzung)',
    columnCheck: 'Prüfpunkt',
    columnResult: 'Ergebnis',
    none: 'keine',
    /** Verweis auf einen Abschnitt der (deutschen) Beschlussvorlage */
    seeSection: (section: number) => `siehe Beschlussvorlage, Abschnitt ${section}`,
    labels: {
      scope: 'Umfang',
      jurisdiction: 'Zuständigkeitsbereich des Betriebsrats',
      consent: 'Zustimmungspflichtige Maßnahmen (§ 99 BetrVG)',
      vacancies: 'Neue oder geänderte Vakanzen (Ausschreibung § 93 BetrVG prüfen)',
      spans: (max: number) => `Kritische Führungsspannen (mehr als ${max} direkte Mitarbeitende)`,
      hints: 'Weitere Prüfhinweise (Wegfall, geänderte Stellen, Fremdpersonal)',
      executive: 'Leitende Angestellte – Mitteilung nach § 105 BetrVG',
      pool: 'Mitarbeiter-Pool (ohne Stelle / Verbleib ungeklärt)',
      staffReduction: 'Personalabbau: Verbleibsanfragen (Orientierungswert § 111 BetrVG)',
      tom: 'TOM- und FTE-Bilanz (Makro-Übersicht)',
      governance: 'Prüfung interne Bank-Governance (Kompetenzordnung, nicht blockierend)',
      obs: 'Regelungsabrede-Konflikt (OBS Saarbrücken)',
      outside: 'Änderungen außerhalb der BR-Zuständigkeit (nur zur Information)',
    },
    /** Zahl mit Substantiv in der richtigen Mehrzahl-Form: „1 Stelle“, „3 Stellen“ */
    count: {
      position: (n: number) => `${n} ${n === 1 ? 'Stelle' : 'Stellen'}`,
      case: (n: number) => `${n} ${n === 1 ? 'Fall' : 'Fälle'}`,
      transfer: (n: number) => `${n} ${n === 1 ? 'Versetzung' : 'Versetzungen'}`,
      higher: (n: number) => `${n} ${n === 1 ? 'Höhergruppierung' : 'Höhergruppierungen'}`,
      lower: (n: number) => `${n} ${n === 1 ? 'Rückgruppierung' : 'Rückgruppierungen'}`,
      regrade: (n: number) => `${n} ${n === 1 ? 'sonstige Ein-/Umgruppierung' : 'sonstige Ein-/Umgruppierungen'}`,
      arrival: (n: number) => `${n} ${n === 1 ? 'Einstellung/Zugang' : 'Einstellungen/Zugänge'}`,
      person: (n: number) => `${n} ${n === 1 ? 'Person' : 'Personen'}`,
      vacancy: (n: number) => `${n} ${n === 1 ? 'unbesetzte Vakanz' : 'unbesetzte Vakanzen'}`,
      partVacancy: (n: number) => `${n} ${n === 1 ? 'Teilvakanz' : 'Teilvakanzen'}`,
      inquiry: (n: number) => `${n} ${n === 1 ? 'Verbleibsanfrage' : 'Verbleibsanfragen'}`,
      note: (n: number) => `${n} ${n === 1 ? 'Hinweis' : 'Hinweise'}`,
      warning: (n: number) => `${n} ${n === 1 ? 'Warnung' : 'Warnungen'}`,
      head: (n: number) => `${n} ${n === 1 ? 'Kopf' : 'Köpfe'}`,
      measure: (n: number) => `${n} ${n === 1 ? 'Maßnahme' : 'Maßnahmen'}`,
    },
    scope: (positions: string, positionsBefore: number) => `${positions} im SOLL (IST: ${positionsBefore})`,
    jurisdiction: (positions: string, locations: string) => `${positions} an den Standorten ${locations}`,
    consent: (cases: string, parts: string) => `${cases} (${parts})`,
    executive: (measures: string, seeSection: string) => `${measures} – ${seeSection}`,
    poolTransfers: (persons: string) => `${persons} mit vorgesehenem Übergang nach § 613a BGB`,
    poolObjections: (persons: string) => `${persons} mit Widerspruch nach § 613a Abs. 6 BGB`,
    poolDetail: (parts: string) => ` (davon ${parts})`,
    poolText: (persons: string, detail: string, seeSection: string) =>
      `${persons} ohne Planstelle, Verbleib ungeklärt${detail} – ${seeSection}`,
    poolOpenJoin: ' und ',
    poolContinued: (text: string, open: string) => `${text}; Weiterbeschäftigung prüfen: ${open} im SOLL`,
    staffReduction: (inquiries: string, threshold: number, status: string) => `${inquiries} von ${threshold} – ${status}`,
    staffReductionReached: 'Orientierungswert erreicht: Betriebsänderung prüfen (§§ 111 ff. BetrVG)',
    staffReductionBelow: 'Orientierungswert nicht erreicht',
    governance: (notes: string, warnings: string, seeSection: string) => `${notes}${warnings} – ${seeSection}`,
    governanceWarnings: (warnings: string) => ` (davon ${warnings})`,
    tomKeep: (fte: string) => `Verbleib Bank SE ${fte}`,
    /** Nur, wenn das TOM TSA-Kapazität enthält (siehe `tom.tsaColumn`) */
    tomTsa: (fte: string) => `TSA-FTE ${fte}`,
    tomTransfer: (fte: string) => `Übergang § 613a ${fte}`,
    tomCut: (fte: string) => `Abbau ${fte}`,
    tomBuild: (fte: string) => `Aufbau ${fte}`,
    tomHeads: (heads: string) => ` (${heads})`,
    tom: (istFte: string, heads: string, parts: string, seeSection: string) => `IST ${istFte} FTE${heads} → ${parts} – ${seeSection}`,
    obsConflicts: (n: number) => `${n} – siehe Sonderprüfhinweis`,
  },

  /** TOM- und FTE-Bilanz */
  tom: {
    title: 'TOM- und FTE-Bilanz',
    subtitle: 'Makro-Übersicht der Funktionsblöcke in FTE (§§ 111, 112 BetrVG, § 613a BGB)',
    continued: ' · Fortsetzung',
    columns: {
      block: 'Funktionsblock',
      istFte: 'IST-FTE',
      keep: 'Verbleib Bank SE',
      transfer: 'Übergang § 613a',
      cut: 'Netto-Abbau',
      build: 'Aufbau',
      rationale: 'Begründung',
    },
    total: 'Summe',
    /**
     * Spalte der für das TSA gebundenen Kapazität; sie steht nur in der Tabelle, wenn das TOM TSA-Kapazität enthält. Sie gehört
     * nicht zu `columns`: Diese Spalten entsprechen denen der Beschlussvorlage.
     */
    tsaColumn: 'TSA-FTE',
    noticeTitle: 'Hinweis zur Bilanz',
    unbalanced: (names: string) => `Nicht bilanziert: ${names}.`,
    alertTitle: 'Betriebsänderung / Sozialplan prüfen (§§ 111, 112 BetrVG, § 95 Auswahlrichtlinien)',
    alertDetail: (istFte: string, keepFte: string, cutFte: string, transferFte: string) =>
      `Den ${istFte} IST-FTE stehen nur ${keepFte} Verbleib-FTE in Bank SE gegenüber ` +
      `(${cutFte} Abbau, ${transferFte} Übergang § 613a). ` +
      'Ein erzwungenes Bewerbungsverfahren ersetzt keine Sozialauswahl (§ 1 Abs. 3 KSchG).',
    /** Zusatz zum Hinweis, wenn das TOM TSA-Kapazität enthält: Der Verbleib in `alertDetail` umfasst sie dann */
    alertTsa: (fte: string) =>
      ` Von den Verbleib-FTE sind ${fte} FTE nur befristet für das TSA gebunden; danach entfällt der Bedarf (Stranded Capacity).`,
    alertUnassigned: (fte: string) => ` Noch keinem Ziel zugeordnet: ${fte} FTE.`,
    alertOverAssigned: (fte: string) => ` Mehr zugeordnet als im IST vorhanden: ${fte} FTE.`,
    alertHeads: (parts: string) =>
      ` Wegen Teilzeit sind mehr Köpfe als FTE betroffen: ${parts}. ` +
      'Das Arbeitsrecht zählt Köpfe, nicht FTE (§ 111 BetrVG, § 17 KSchG).',
    headsCut: (persons: string, fte: string) => `${persons} im Abbau (${fte} FTE)`,
    headsTransfer: (persons: string, fte: string) => `${persons} im Übergang (${fte} FTE)`,
    headsJoin: ' und ',
  },

  /** Warnkasten zu Konflikten mit der Konzern-Regelungsabrede (OBS) */
  obs: {
    title: 'Rechtlicher Sonderprüfhinweis',
    heading: (conflicts: number) =>
      `Rechtlicher Sonderprüfhinweis: ${conflicts} Konflikt${conflicts === 1 ? '' : 'e'} mit der Regelungsabrede (OBS)`,
    text:
      'Konflikt mit der Konzern-Regelungsabrede (Matrix- und Weisungsverbot) zwischen Bank SE und Service-Gesellschaft (OBS, ' +
      'Saarbrücken). Das Gremium muss die Trennung der Gesellschaften und das Matrixverbot gem. Ziff. 1 der Vereinbarung einfordern.',
  },
}

/** Typ aller Folientexte: Englisch und Französisch haben genau die Schlüssel des Deutschen. */
export type SlideTexts = typeof de
