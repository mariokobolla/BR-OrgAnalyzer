import type { Locale } from '../locale.ts'
import { NO_EXEMPTIONS, type AreaExemptions } from './types.ts'

/**
 * Texte der Prüfung gegen die Kompetenzordnung (governanceCheck.ts) und der Regelungsabrede mit der OBS (governance.ts).
 * Die deutsche Fassung muss den bisherigen Texten Zeichen für Zeichen entsprechen (die Beschlussvorlage nutzt sie).
 *
 * Fundstellen nennen Ziffer und Absatz; deutsche Fachbegriffe ohne Entsprechung stehen in Klammern („Kompetenzordnung“,
 * „Regelungsabrede“), Gesetzesverweise bleiben deutsch. Die Strukturrollen stehen hier noch einmal, weil die Hilfsfunktionen in
 * `utils/` das Wörterbuch der Oberfläche nicht lesen dürfen (Importzyklus); die Tests halten beide Fassungen gleich.
 */
/** Strukturrollen wie in Phase 1 (`structureRoles`); Deutsch gleicht `STRUCTURE_ROLE_LABELS`. */
const ROLES_DE = {
  vorstand: 'Vorstand',
  bereichsleitung: 'Bereichsleitung',
  abteilungsleitung: 'Abteilungsleitung',
  gruppenleitung: 'Gruppenleitung',
  teamleitung: 'Team-/Sachgebietsleitung',
  fachstruktur: 'Fachstruktur',
}

const ROLES_EN: typeof ROLES_DE = {
  vorstand: 'Management Board',
  bereichsleitung: 'Division Head',
  abteilungsleitung: 'Department Head',
  gruppenleitung: 'Group Head',
  teamleitung: 'Team / Section Lead',
  fachstruktur: 'Specialist track',
}

const ROLES_FR: typeof ROLES_DE = {
  vorstand: 'Directoire',
  bereichsleitung: 'Direction de division',
  abteilungsleitung: 'Direction de département',
  gruppenleitung: 'Direction de groupe',
  teamleitung: 'Responsable d’équipe / de domaine',
  fachstruktur: 'Filière d’expertise',
}

/** Kurzbezeichnung der Kompetenzordnung in den Fundstellen und Befundtexten. */
const REGULATIONS_EN = 'Competence Regulations (Kompetenzordnung)'
const REGULATIONS_FR = 'règlement des compétences (Kompetenzordnung)'

/** Kurzbezeichnung der Konzern-Regelungsabrede in Fundstellen und Alarmtexten (bewusst ohne Klarnamen und vollen Titel). */
const AGREEMENT_DE = 'Konzern-Regelungsabrede (Matrix- und Weisungsverbot)'
const AGREEMENT_EN = 'Group agreement (Regelungsabrede; matrix and instruction ban)'
const AGREEMENT_FR = 'Accord de groupe (Regelungsabrede\u00A0; interdiction de matrice et d’instruction)'

export const de = {
  /** Gewicht eines Befunds, vor dem Text („Warnung: …“) */
  severity: { warning: 'Warnung', info: 'Hinweis' },

  /** Rückmeldung nach dem Umhängen oder Bearbeiten, wenn die Strukturrolle nicht zur neuen Führungsebene passt */
  levelMisfitNotice:
    'Hinweis: Strukturrolle passt nicht zur neuen Führungsebene – ggf. im Dialog anpassen oder als Governance-Verstoß prüfen.',

  /** Bezeichnungen der Strukturrollen für die Befundtexte */
  roles: ROLES_DE,
  /** Für eine Stelle ohne bekannte Strukturrolle */
  unknownRole: 'Stelle',
  /** Kurzform der Teamleitung im Befund zur unpassenden Hierarchiestufe */
  teamLeadShort: 'Teamleitung',
  /** Die Führungskraft, unter der eine Rolle eine Ebene überspringt, mit Artikel („direkt unter einem Vorstand“) */
  fitManager: { vorstand: 'einem Vorstand', bereichsleitung: 'einer Bereichsleitung' },

  /** Fundstellen der Regeln; der Befund hängt sie in eckigen Klammern an seinen Text */
  sources: {
    LEITUNGSSPANNE_KRITISCH: 'Ziff. 5.2.3 Kompetenzordnung',
    LEITUNGSSPANNE_ERHOEHT: 'Ziff. 5.2.3 Kompetenzordnung',
    LEITUNGSSPANNE_GERING: 'Ziff. 5.2.3 Kompetenzordnung',
    FUEHRUNGSEBENEN: 'Ziff. 5.2.1 Kompetenzordnung',
    BERICHTSLINIE_TEAMLEITUNG: 'Ziff. 5.2.1 & 5.2.5 Kompetenzordnung',
    BERICHTSLINIE_GLEICHE_STUFE: 'Ziff. 5.2.4 Kompetenzordnung',
    BERICHTSLINIE_FACHSTRUKTUR: 'Ziff. 5.2.4 Kompetenzordnung',
    BERICHTSLINIE_REIHENFOLGE: 'Ziff. 5.2.1 Kompetenzordnung',
    BERICHTSLINIE_EBENE: 'Ziff. 5.2.1 Kompetenzordnung',
    STELLENKAPAZITAET: 'Ziff. 6 Kompetenzordnung',
    GRADING_COMMITTEE: 'Ziff. 5.1 Abs. 10 Kompetenzordnung & BV Grading',
    PLANSTELLENMEHRUNG: 'Ziff. 5.1 Abs. 3 Kompetenzordnung',
    MARISK: 'Ziff. 5.1 Abs. 5 Kompetenzordnung',
  },

  /** Umfang der Leitungsspanne: nur Köpfe, bzw. Köpfe mit FTE, wenn Teilzeit im Spiel ist */
  staff: {
    heads: (heads: number) => `${heads} Mitarbeiter`,
    headsWithFte: (heads: number, fte: string) => `${heads} Mitarbeitende (${fte} FTE)`,
  },

  /** Befundtexte ohne die Fundstelle in eckigen Klammern */
  rules: {
    spanCritical: (label: string, staff: string, max: number) =>
      `Kritische Leitungsspanne: ${label} führt ${staff} ` +
      `(Zulässige Höchstspanne für ausführende Einheiten beträgt max. ${max})`,
    spanElevated: (label: string, staff: string, regular: number, minimum: number) =>
      `Leitungsspanne erhöht: ${label} führt ${staff} ` +
      `(Regelspanne beträgt ${regular}, in Stäben/Zentralbereichen ${minimum} bis ${regular})`,
    spanLow: (label: string, staff: string, minimum: number) =>
      `Geringe Leitungsspanne: ${label} führt nur ${staff} ` +
      `(Mindestspanne in der Regel ${minimum} Mitarbeiter, außer Spezialisten-/Stabseinheiten)`,
    levels: (label: string, level: number, max: number) =>
      `Zu viele Führungsebenen: Stelle ${label} liegt auf Ebene ${level} unter Vorstand ` +
      `(Maximal ${max} disziplinarisch-fachliche Führungsebenen zulässig)`,
    teamLead: (name: string) =>
      `${ROLES_DE.teamleitung} (${name}) führt Stellen im Organigramm. Laut Kompetenzordnung ` +
      'beschränkt sich Teamleitung auf rein fachliche Koordination ohne disziplinarische Personalverantwortung',
    sameLevel: (name: string, manager: string) =>
      `Unzulässige Berichtslinie gleicher Führungsstufe (${name} -> ${manager})`,
    specialist: (name: string) =>
      `Stelle der Fachstruktur (${name}) darf keine Weisungs-/Berichtslinie nach unten führen`,
    order: (role: string, name: string, managerRole: string, managerName: string) =>
      `Falsche Hierarchiereihenfolge: ${role} (${name}) ist ${managerRole} ` +
      `(${managerName}) unterstellt (Führungsebenen: 1. ${ROLES_DE.bereichsleitung}, 2. ${ROLES_DE.abteilungsleitung}, ` +
      `3. ${ROLES_DE.gruppenleitung})`,
    skippedLevel: (name: string, role: string, manager: string, expected: string) =>
      `Unpassende Hierarchiestufe: ${name} (Rolle: ${role}) kann nicht direkt unter ${manager} ` +
      `geführt werden (erwartete Ebene: ${expected})`,
    capacity: (label: string, fte: string, percent: string, max: string) =>
      `Stellenkapazität überschritten: ${label} ist mit ${fte} FTE ` +
      `(${percent}) belegt. Max. Kapazität beträgt ${max} FTE`,
    grading: (label: string) =>
      `Grading-Committee erforderlich: Bei Änderung/Neuschaffung der AT-Stelle ${label} ` +
      'ist zwingend das Grading-Committee einzubinden',
    increase: (amount: number) =>
      `Planstellenmehrung (+${amount} ${amount === 1 ? 'Stelle' : 'Stellen'}): ` +
      'Erfordert zwingend Genehmigung von Personalvorstand und Fachvorstand',
    marisk:
      'MaRisk AT 8.2 Prüfpflicht: Wesentliche Reorganisation erfordert Analyse der Kontrollintensität unter ' +
      'Einbindung von Compliance, Risikocontrolling, Credit Risk Management und Audit',
  },

  /** Regelungsabrede zwischen Bank SE und Service-Gesellschaft (OBS Saarbrücken) */
  obs: {
    /** Bezeichnung des Konflikts in Zusammenfassung, Live-Erkennung und Beschlussvorlage */
    conflictLabel: 'Regelungsabrede-Konflikt (OBS Saarbrücken)',
    /** Titel und Text des Warnkastens bei einem OBS-Konflikt */
    noticeTitle: 'Rechtlicher Sonderprüfhinweis',
    noticeText:
      `Konflikt mit der ${AGREEMENT_DE} zwischen Bank SE und Service-Gesellschaft (OBS, Saarbrücken). Das Gremium muss ` +
      'die Trennung der Gesellschaften und das Matrixverbot gem. Ziff. 1 der Vereinbarung einfordern.',
    /** Fundstellen der Regeln in der Konzern-Regelungsabrede */
    sources: {
      OBS_EINGLIEDERUNG: `${AGREEMENT_DE}, Ziff. 1 b)`,
      OBS_WEISUNGSLINIE: `${AGREEMENT_DE}, Ziff. 1 a)`,
    },
    integrationTitle: (name: string) => `${name}: Eingliederung in das Organigramm der Bank SE`,
    integrationText: (name: string) =>
      '🚨 Unzulässige gesellschaftsübergreifende Eingliederung: Stelle ' +
      `${name} aus Saarbrücken (OBS) darf nicht im Organigramm der Bank SE abgebildet werden ` +
      `[Ziff. 1 b) ${AGREEMENT_DE}].`,
    lineTitle: (manager: string, node: string) => `Berichtslinie ${manager} → ${node}`,
    lineText: (manager: string, managerLocation: string, node: string, nodeLocation: string) =>
      '🚨 Verstoß gegen Weisungsverbot / Matrixverbot: Berichtslinie zwischen ' +
      `${manager} (${managerLocation}) und ${node} (${nodeLocation}) ` +
      'unzulässig. Es existiert keine Matrixorganisation; fachliche und disziplinarische Weisungen sind ' +
      `gesellschaftsfremd unzulässig [Ziff. 1 a) ${AGREEMENT_DE}].`,
  },
}

export const en: typeof de = {
  severity: { warning: 'Warning', info: 'Note' },

  levelMisfitNotice:
    'Note: the structure role does not match the new management level – adjust it in the dialog if necessary or review it as a governance violation.',

  roles: ROLES_EN,
  unknownRole: 'Position',
  teamLeadShort: 'Team Lead',
  fitManager: { vorstand: 'a Management Board member', bereichsleitung: 'a Division Head' },

  sources: {
    LEITUNGSSPANNE_KRITISCH: `No. 5.2.3 ${REGULATIONS_EN}`,
    LEITUNGSSPANNE_ERHOEHT: `No. 5.2.3 ${REGULATIONS_EN}`,
    LEITUNGSSPANNE_GERING: `No. 5.2.3 ${REGULATIONS_EN}`,
    FUEHRUNGSEBENEN: `No. 5.2.1 ${REGULATIONS_EN}`,
    BERICHTSLINIE_TEAMLEITUNG: `Nos. 5.2.1 & 5.2.5 ${REGULATIONS_EN}`,
    BERICHTSLINIE_GLEICHE_STUFE: `No. 5.2.4 ${REGULATIONS_EN}`,
    BERICHTSLINIE_FACHSTRUKTUR: `No. 5.2.4 ${REGULATIONS_EN}`,
    BERICHTSLINIE_REIHENFOLGE: `No. 5.2.1 ${REGULATIONS_EN}`,
    BERICHTSLINIE_EBENE: `No. 5.2.1 ${REGULATIONS_EN}`,
    STELLENKAPAZITAET: `No. 6 ${REGULATIONS_EN}`,
    GRADING_COMMITTEE: `No. 5.1 para. 10 ${REGULATIONS_EN} & works agreement on grading (BV Grading)`,
    PLANSTELLENMEHRUNG: `No. 5.1 para. 3 ${REGULATIONS_EN}`,
    MARISK: `No. 5.1 para. 5 ${REGULATIONS_EN}`,
  },

  staff: {
    heads: (heads: number) => `${heads} ${heads === 1 ? 'employee' : 'employees'}`,
    headsWithFte: (heads: number, fte: string) => `${heads} ${heads === 1 ? 'employee' : 'employees'} (${fte} FTE)`,
  },

  rules: {
    spanCritical: (label: string, staff: string, max: number) =>
      `Critical span of control: ${label} manages ${staff} ` +
      `(the maximum permitted span for operational units is ${max})`,
    spanElevated: (label: string, staff: string, regular: number, minimum: number) =>
      `Elevated span of control: ${label} manages ${staff} ` +
      `(the standard span is ${regular}; in staff units and central divisions it is ${minimum} to ${regular})`,
    spanLow: (label: string, staff: string, minimum: number) =>
      `Low span of control: ${label} manages only ${staff} ` +
      `(the minimum span is normally ${minimum} employees, except for specialist and staff units)`,
    levels: (label: string, level: number, max: number) =>
      `Too many management levels: position ${label} is at level ${level} below the Management Board ` +
      `(a maximum of ${max} disciplinary and functional management levels is permitted)`,
    teamLead: (name: string) =>
      `${ROLES_EN.teamleitung} (${name}) manages positions in the org chart. According to the ${REGULATIONS_EN}, ` +
      'team leadership is limited to purely functional coordination without disciplinary responsibility for staff',
    sameLevel: (name: string, manager: string) =>
      `Impermissible reporting line at the same management level (${name} -> ${manager})`,
    specialist: (name: string) =>
      `Specialist-track position (${name}) must not have an instruction or reporting line running downwards`,
    order: (role: string, name: string, managerRole: string, managerName: string) =>
      `Wrong hierarchy order: ${role} (${name}) reports to ${managerRole} ` +
      `(${managerName}) (management levels: 1. ${ROLES_EN.bereichsleitung}, 2. ${ROLES_EN.abteilungsleitung}, ` +
      `3. ${ROLES_EN.gruppenleitung})`,
    skippedLevel: (name: string, role: string, manager: string, expected: string) =>
      `Mismatched hierarchy level: ${name} (role: ${role}) cannot be placed directly under ${manager} ` +
      `(expected level: ${expected})`,
    capacity: (label: string, fte: string, percent: string, max: string) =>
      `Position capacity exceeded: ${label} is occupied at ${fte} FTE ` +
      `(${percent}). Maximum capacity is ${max} FTE`,
    grading: (label: string) =>
      `Grading Committee required: when the AT position (outside the collective pay scale) ${label} is changed or newly created, ` +
      'the Grading Committee must be involved',
    increase: (amount: number) =>
      `Increase in authorised positions (+${amount} ${amount === 1 ? 'position' : 'positions'}): ` +
      'requires the approval of both the HR Board member and the responsible Board member',
    marisk:
      'MaRisk AT 8.2 review obligation: a material reorganisation requires an analysis of the control intensity ' +
      'involving Compliance, Risk Controlling, Credit Risk Management and Audit',
  },

  obs: {
    conflictLabel: 'Group agreement conflict (Regelungsabrede, OBS Saarbrücken)',
    // Wortlaut wie auf den Folien (pptx/en.ts, `obs`)
    noticeTitle: 'Special legal review notice',
    noticeText:
      'Conflict with the group agreement (Regelungsabrede; matrix and instruction ban) between Bank SE and the service company ' +
      '(OBS, Saarbrücken). The works council must demand the separation of the companies and compliance with the matrix ban ' +
      'under no. 1 of the agreement.',
    sources: {
      OBS_EINGLIEDERUNG: `${AGREEMENT_EN}, no. 1 b)`,
      OBS_WEISUNGSLINIE: `${AGREEMENT_EN}, no. 1 a)`,
    },
    integrationTitle: (name: string) => `${name}: integration into the Bank SE org chart`,
    integrationText: (name: string) =>
      '🚨 Impermissible cross-company integration: position ' +
      `${name} from Saarbrücken (OBS) must not be shown in the Bank SE org chart ` +
      `[no. 1 b) ${AGREEMENT_EN}].`,
    lineTitle: (manager: string, node: string) => `Reporting line ${manager} → ${node}`,
    lineText: (manager: string, managerLocation: string, node: string, nodeLocation: string) =>
      '🚨 Breach of the instruction ban / matrix ban: reporting line between ' +
      `${manager} (${managerLocation}) and ${node} (${nodeLocation}) ` +
      'is not permitted. There is no matrix organisation; functional and disciplinary instructions across company ' +
      `boundaries are not permitted [no. 1 a) ${AGREEMENT_EN}].`,
  },
}

export const fr: typeof de = {
  severity: { warning: 'Avertissement', info: 'Remarque' },

  levelMisfitNotice:
    'Remarque\u00A0: le rôle structurel ne correspond pas au nouveau niveau de direction – adaptez-le si nécessaire dans la boîte de dialogue ou examinez-le comme un manquement à la gouvernance.',

  roles: ROLES_FR,
  unknownRole: 'Poste',
  teamLeadShort: 'Responsable d’équipe',
  fitManager: { vorstand: 'un membre du Directoire', bereichsleitung: 'une direction de division' },

  sources: {
    LEITUNGSSPANNE_KRITISCH: `Point 5.2.3 du ${REGULATIONS_FR}`,
    LEITUNGSSPANNE_ERHOEHT: `Point 5.2.3 du ${REGULATIONS_FR}`,
    LEITUNGSSPANNE_GERING: `Point 5.2.3 du ${REGULATIONS_FR}`,
    FUEHRUNGSEBENEN: `Point 5.2.1 du ${REGULATIONS_FR}`,
    BERICHTSLINIE_TEAMLEITUNG: `Points 5.2.1 et 5.2.5 du ${REGULATIONS_FR}`,
    BERICHTSLINIE_GLEICHE_STUFE: `Point 5.2.4 du ${REGULATIONS_FR}`,
    BERICHTSLINIE_FACHSTRUKTUR: `Point 5.2.4 du ${REGULATIONS_FR}`,
    BERICHTSLINIE_REIHENFOLGE: `Point 5.2.1 du ${REGULATIONS_FR}`,
    BERICHTSLINIE_EBENE: `Point 5.2.1 du ${REGULATIONS_FR}`,
    STELLENKAPAZITAET: `Point 6 du ${REGULATIONS_FR}`,
    GRADING_COMMITTEE: `Point 5.1 al. 10 du ${REGULATIONS_FR} et accord d’entreprise sur le grading (BV Grading)`,
    PLANSTELLENMEHRUNG: `Point 5.1 al. 3 du ${REGULATIONS_FR}`,
    MARISK: `Point 5.1 al. 5 du ${REGULATIONS_FR}`,
  },

  staff: {
    heads: (heads: number) => `${heads} ${heads < 2 ? 'collaborateur' : 'collaborateurs'}`,
    headsWithFte: (heads: number, fte: string) =>
      `${heads} ${heads < 2 ? 'collaborateur' : 'collaborateurs'} (${fte} ETP)`,
  },

  rules: {
    spanCritical: (label: string, staff: string, max: number) =>
      `Périmètre d’encadrement critique\u00A0: ${label} encadre ${staff} ` +
      `(le périmètre maximal autorisé pour les unités opérationnelles est de ${max})`,
    spanElevated: (label: string, staff: string, regular: number, minimum: number) =>
      `Périmètre d’encadrement élevé\u00A0: ${label} encadre ${staff} ` +
      `(le périmètre standard est de ${regular}\u00A0; dans les états-majors et les divisions centrales, il est de ${minimum} à ${regular})`,
    spanLow: (label: string, staff: string, minimum: number) =>
      `Périmètre d’encadrement faible\u00A0: ${label} n’encadre que ${staff} ` +
      `(le périmètre minimal est en principe de ${minimum} collaborateurs, sauf pour les unités de spécialistes et d’état-major)`,
    levels: (label: string, level: number, max: number) =>
      `Trop de niveaux de direction\u00A0: le poste ${label} se situe au niveau ${level} sous le Directoire ` +
      `(au maximum ${max} niveaux de direction hiérarchiques et fonctionnels sont autorisés)`,
    teamLead: (name: string) =>
      `${ROLES_FR.teamleitung} (${name}) encadre des postes dans l’organigramme. Selon le ${REGULATIONS_FR}, ` +
      'la direction d’équipe se limite à la coordination purement fonctionnelle, sans responsabilité hiérarchique envers le personnel',
    sameLevel: (name: string, manager: string) =>
      `Ligne hiérarchique inadmissible au même niveau de direction (${name} -> ${manager})`,
    specialist: (name: string) =>
      `Un poste de la filière d’expertise (${name}) ne doit comporter aucune ligne d’instruction ni de reporting vers le bas`,
    order: (role: string, name: string, managerRole: string, managerName: string) =>
      `Ordre hiérarchique incorrect\u00A0: le poste ${name} (${role}) relève du poste ` +
      `${managerName} (${managerRole}) (niveaux de direction\u00A0: 1. ${ROLES_FR.bereichsleitung}, ` +
      `2. ${ROLES_FR.abteilungsleitung}, 3. ${ROLES_FR.gruppenleitung})`,
    skippedLevel: (name: string, role: string, manager: string, expected: string) =>
      `Niveau hiérarchique inadapté\u00A0: le poste ${name} (rôle\u00A0: ${role}) ne peut pas être rattaché directement à ${manager} ` +
      `(niveau attendu\u00A0: ${expected})`,
    capacity: (label: string, fte: string, percent: string, max: string) =>
      `Capacité du poste dépassée\u00A0: ${label} est occupé à ${fte} ETP ` +
      `(${percent}). La capacité maximale est de ${max} ETP`,
    grading: (label: string) =>
      `Grading Committee requis\u00A0: en cas de modification ou de création du poste AT (hors convention collective) ${label}, ` +
      'le Grading Committee doit impérativement être associé',
    increase: (amount: number) =>
      `Augmentation des postes budgétés (+${amount} ${amount < 2 ? 'poste' : 'postes'})\u00A0: ` +
      'l’approbation du membre du Directoire chargé des ressources humaines et du membre du Directoire compétent est obligatoire',
    marisk:
      'Obligation d’examen MaRisk AT 8.2\u00A0: une réorganisation substantielle exige une analyse de l’intensité des contrôles ' +
      'avec la participation de la Compliance, du contrôle des risques, du Credit Risk Management et de l’audit interne',
  },

  obs: {
    conflictLabel: 'Conflit avec l’accord de groupe (Regelungsabrede, OBS Sarrebruck)',
    // Wortlaut wie auf den Folien (pptx/fr.ts, `obs`)
    noticeTitle: 'Point d’attention juridique particulier',
    noticeText:
      'Conflit avec l’accord de groupe (Regelungsabrede\u00A0; interdiction de matrice et d’instruction) entre Bank SE et la société ' +
      'de services (OBS, Sarrebruck). L’instance doit exiger la séparation des sociétés et le respect de l’interdiction de matrice ' +
      'conformément au point 1 de l’accord.',
    sources: {
      OBS_EINGLIEDERUNG: `${AGREEMENT_FR}, point 1 b)`,
      OBS_WEISUNGSLINIE: `${AGREEMENT_FR}, point 1 a)`,
    },
    integrationTitle: (name: string) => `${name}\u00A0: intégration dans l’organigramme de Bank SE`,
    integrationText: (name: string) =>
      '🚨 Intégration inter-sociétés inadmissible\u00A0: le poste ' +
      `${name} de Sarrebruck (OBS) ne doit pas figurer dans l’organigramme de Bank SE ` +
      `[point 1 b) ${AGREEMENT_FR}].`,
    lineTitle: (manager: string, node: string) => `Ligne hiérarchique ${manager} → ${node}`,
    lineText: (manager: string, managerLocation: string, node: string, nodeLocation: string) =>
      '🚨 Violation de l’interdiction d’instruction / de matrice\u00A0: la ligne hiérarchique entre ' +
      `${manager} (${managerLocation}) et ${node} (${nodeLocation}) ` +
      'est inadmissible. Il n’existe pas d’organisation matricielle\u00A0; les instructions fonctionnelles et hiérarchiques ' +
      `entre sociétés distinctes sont inadmissibles [point 1 a) ${AGREEMENT_FR}].`,
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = NO_EXEMPTIONS
