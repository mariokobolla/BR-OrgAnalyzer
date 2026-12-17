import type { StructureRole } from '../../types.ts'
import type { Locale } from '../locale.ts'
import type { AreaExemptions } from './types.ts'

/**
 * Erläuterungen der Strukturrollen im Dialog, jeweils im Sinne der Prüfregeln in governanceCheck.ts. Die deutschen Texte
 * entsprechen `STRUCTURE_ROLE_HINTS` in utils/structureRole.ts; die Annotation stellt sicher, dass keine Rolle fehlt.
 */
const ROLE_HINTS: Record<StructureRole, string> = {
  vorstand: 'Der Vorstand ist keine Führungsebene unter dem Vorstand.',
  bereichsleitung: '1. disziplinarische Führungsebene unter dem Vorstand.',
  abteilungsleitung: '2. disziplinarische Führungsebene unter dem Vorstand.',
  gruppenleitung: '3. disziplinarische Führungsebene unter dem Vorstand.',
  teamleitung: 'Nur fachliche Koordination, keine disziplinarische Führung: Unterstellte Stellen lösen eine Warnung aus.',
  fachstruktur: 'Fachlaufbahn ohne Weisungsbefugnis: Unterstellte Stellen lösen eine Warnung aus.',
}

/**
 * EditDialog: Stellen bearbeiten und anlegen, einschließlich der Hinweise zu den Strukturrollen. Die Einheit „FTE“ heißt
 * französisch „ETP“; Zahlen und Prozentangaben im Text stehen in der Schreibweise der Sprache (Komma oder Punkt). Die Namen der
 * Strukturrollen und Standorte stehen im Wörterbuch der Oberfläche (`structureRoles`, `locations`).
 */
export const de = {
  /** Überschrift des Dialogs; die Anwendung setzt sie aus der Kennung der Stelle und der Seite (IST oder SOLL) zusammen. */
  heading: {
    edit: (id: string, side: string) => `Stelle ${id} bearbeiten · ${side}`,
    create: (id: string, side: string) => `Neue Stelle ${id} · ${side}`,
    side: { ist: 'IST', soll: 'SOLL' },
  },

  /** Felder der Stelle (Einzelansicht und gemeinsame Felder) */
  fields: {
    name: {
      label: 'Name',
      placeholder: 'leer, „vakant“ oder „N.N.“ = vakante Stelle',
    },
    personnelNumber: {
      label: 'Personalnummer',
      placeholder: 'optional, z. B. b10003',
      hint: 'Ordnet die Person im Vergleich eindeutig zu, auch bei einem Stellenwechsel. Name und Personalnummer leer = vakant.',
      taken: (owner: string) =>
        `Diese Personalnummer ist bereits an Stelle ${owner} vergeben. Hat die Person beide Stellen inne (Personalunion), ` +
        'hier nur den Namen eintragen.',
      duplicate: 'Diese Personalnummer steht in einer anderen Zeile derselben Stelle.',
    },
    title: { label: 'Titel / Funktion' },
    manager: { label: 'Führungskraft', none: '– keine (oberste Ebene) –' },
    department: {
      label: 'Abteilung / Einheit',
      inherited: (department: string) => `geerbt: ${department}`,
      none: 'keine Angabe',
      hint: 'Leer lassen, um die Abteilung der Führungskraft zu übernehmen.',
    },
    location: {
      label: 'Standort',
      hint: (codes: string) => `BR-Zuständigkeit: ${codes}`,
    },
    grade: { label: 'Grade', none: '– ohne –' },
    employment: { label: 'Beschäftigung', internal: 'intern', external: 'extern' },
    structureRole: {
      label: 'OHB-Strukturrolle',
      automatic: 'Automatisch aus Titel ableiten',
      /** Auswahltext einer Führungsebene unter dem Vorstand (Ziff. 5.2.1): Name der Rolle und ihre Ebene */
      withLevel: (role: string, level: number) => `${role} (Ebene ${level})`,
      detected: (role: string, hint: string) => `Aus dem Titel erkannt: ${role}. ${hint}`,
      notDetected: 'Im Titel nicht erkannt: Die Prüfung schätzt die Rolle aus Unterstellten und Grade.',
      hints: ROLE_HINTS,
    },
    executive: {
      label: 'Stelle für leitende Angestellte (§ 5 Abs. 3 BetrVG)',
      hint:
        'Maßnahmen sind dem Betriebsrat mitzuteilen (§ 105 BetrVG) statt zustimmungspflichtig nach § 99 BetrVG; keine ' +
        'Ausschreibung nach § 93 BetrVG, keine Verbleibsanfrage. Nur ankreuzen, wenn der Status nach Arbeitsvertrag und ' +
        'tatsächlicher Stellung vorliegt – die Bezeichnung allein genügt nicht.',
    },
    fte: {
      label: 'FTE / Stellenanteil',
      hint: 'Kapazität der Stelle: 1,0 = Vollzeit, höchstens 1,0 (z. B. 0,5 = halbe Stelle).',
      invalid: (min: string, max: string) => `Der Stellenanteil muss zwischen ${min} und ${max} liegen.`,
    },
  },

  /** Mehrere Personen bzw. Teilzeit auf einer Stelle (n:1, Ziff. 6 Kompetenzordnung) */
  shared: {
    legend: 'Besetzung der Planstelle (n:1, Teilzeit / Job-Sharing)',
    hint: 'Die Kapazität einer Stelle beträgt höchstens 1,0 FTE (100 %); mehrere Personen teilen sie sich mit ihrem Arbeitszeitanteil. Eine Überbelegung wird als Governance-Warnung gemeldet, sperrt aber nichts.',
    capacity: (unit: string) => `Stellenkapazität (${unit})`,
    capacityInvalid: (unit: string) => `Die Stellenkapazität muss in ${unit} angegeben werden.`,
    /** Einheit, in der Anteil und Kapazität eingegeben werden: Prozent oder FTE */
    unit: {
      legend: 'Einheit der Eingabe',
      prefix: 'Eingabe in:',
      option: { percent: 'Prozent (10–100 %)', fte: 'FTE (0,1–1,0)' },
      short: { percent: '%', fte: 'FTE' },
      name: { percent: 'Prozent', fte: 'FTE' },
      /** Zulässiger Bereich im Satz „… muss in … angegeben werden“ */
      percentRange: 'Prozent (10 bis 100 %)',
      fteRange: (min: string, max: string) => `FTE (${min} bis ${max})`,
    },
    columns: {
      name: 'Name',
      personnelNumber: 'Personalnummer',
      share: (unit: string) => `Anteil (${unit})`,
      employment: 'Beschäftigung',
    },
    /** Beschriftungen einer Zeile; `position` zählt ab 1 */
    row: {
      name: (position: number) => `Name der Besetzung ${position}`,
      personnelNumber: (position: number) => `Personalnummer der Besetzung ${position}`,
      share: (position: number, unit: string) => `Arbeitszeitanteil der Besetzung ${position} in ${unit}`,
      employment: (position: number) => `Beschäftigung der Besetzung ${position}`,
      remove: (position: number) => `Besetzung ${position} entfernen`,
      removeTitle: 'Besetzung entfernen',
      shareInvalid: (unit: string) => `Der Anteil muss in ${unit} angegeben werden.`,
    },
    add: 'Weitere Person / Teilzeitkraft',
    /** Wechsel von der Eingabe einer Person zu mehreren */
    start: {
      label: 'Mehrere Personen / Teilzeit (Job-Sharing) erfassen',
      title: 'Mehrere Personen mit Teilzeit teilen sich eine Planstelle (Job-Sharing, Kapazität höchstens 1,0 FTE)',
    },
    /** Zurück zur Eingabe einer Person; `blocked` erklärt, warum es nicht geht */
    back: {
      label: 'Zurück zur Einzelansicht',
      title: 'Zurück zur Eingabe einer einzelnen Person bzw. einer Vakanz',
      blocked:
        'Nicht möglich: Die Person nimmt nicht die ganze Stellenkapazität ein (Teilvakanz) oder die Angaben sind ungültig. Anteil und Kapazität angleichen.',
    },
    /** Zeile unter der Liste: Anzahl der Personen, Belegung der Kapazität und je nach Lage ein Zusatz */
    status: {
      persons: (n: number) => `${n} ${n === 1 ? 'Person' : 'Personen'}`,
      occupied: (persons: string, occupied: string, fte: string, capacity: string) =>
        `${persons} · belegt ${occupied} (${fte} FTE) von ${capacity} Kapazität`,
      overbooked: ' – Überbelegung (Ziff. 6 Kompetenzordnung), wird als Warnung gemeldet.',
      partVacancy: (free: string) =>
        ` – Teilvakanz: ${free} frei (Ausschreibung § 93 BetrVG / Aufstockung § 9 TzBfG prüfen).`,
    },
  },

  /** Besetzungsvorschläge (§ 613a-Zuordnung), nur im SOLL */
  suggestions: {
    legend: 'Besetzungsvorschläge (§ 613a-Zuordnung, optional)',
    hint: 'Vorgeschlagene Personen für diese Stelle, z. B. beim Übergang zu einem neuen Arbeitgeber. Die Stelle bleibt formal vakant (Ausschreibung § 93 BetrVG), bis ein Vorschlag mit „Vorschlag übernehmen“ besetzt wird.',
    name: (position: number) => `Name des Besetzungsvorschlags ${position}`,
    personnelNumber: (position: number) => `Personalnummer des Besetzungsvorschlags ${position}`,
    share: (position: number) => `Arbeitszeitanteil des Besetzungsvorschlags ${position} in Prozent`,
    employment: (position: number) => `Beschäftigung des Besetzungsvorschlags ${position}`,
    remove: (position: number) => `Besetzungsvorschlag ${position} entfernen`,
    removeTitle: 'Besetzungsvorschlag entfernen',
    add: 'Besetzungsvorschlag hinzufügen (Anteil in %)',
  },
}

export const en: typeof de = {
  heading: {
    edit: (id: string, side: string) => `Edit position ${id} · ${side}`,
    create: (id: string, side: string) => `New position ${id} · ${side}`,
    side: { ist: 'current', soll: 'target' },
  },

  fields: {
    name: {
      label: 'Name',
      placeholder: 'empty, “vacant” or “N.N.” = vacant position',
    },
    personnelNumber: {
      label: 'Personnel number',
      placeholder: 'optional, e.g. b10003',
      hint: 'Matches the person unambiguously in the current / target comparison, even after a change of position. Name and personnel number empty = vacant.',
      taken: (owner: string) =>
        `This personnel number is already assigned to position ${owner}. If the person holds both positions (personal ` +
        'union), enter only the name here.',
      duplicate: 'This personnel number appears in another row of the same position.',
    },
    title: { label: 'Title / function' },
    manager: { label: 'Manager', none: '– none (top level) –' },
    department: {
      label: 'Department / unit',
      inherited: (department: string) => `inherited: ${department}`,
      none: 'not specified',
      hint: 'Leave empty to inherit the manager’s department.',
    },
    location: {
      label: 'Location',
      hint: (codes: string) => `Works council (BR) jurisdiction: ${codes}`,
    },
    grade: { label: 'Grade', none: '– none –' },
    employment: { label: 'Employment', internal: 'internal', external: 'external' },
    structureRole: {
      label: 'OHB structure role',
      automatic: 'Derive automatically from title',
      withLevel: (role: string, level: number) => `${role} (level ${level})`,
      detected: (role: string, hint: string) => `Recognised from the title: ${role}. ${hint}`,
      notDetected: 'Not recognised from the title: the check estimates the role from direct reports and grade.',
      hints: {
        vorstand: 'The Management Board is not a management level below the Management Board.',
        bereichsleitung: '1st disciplinary management level below the Management Board.',
        abteilungsleitung: '2nd disciplinary management level below the Management Board.',
        gruppenleitung: '3rd disciplinary management level below the Management Board.',
        teamleitung: 'Functional coordination only, no disciplinary leadership: subordinate positions trigger a warning.',
        fachstruktur: 'Specialist track without authority to issue instructions: subordinate positions trigger a warning.',
      },
    },
    executive: {
      label: 'Position for executive employees (§ 5 para. 3 BetrVG)',
      hint:
        'Measures must be notified to the works council (§ 105 BetrVG) instead of requiring consent under § 99 BetrVG; no ' +
        'internal posting under § 93 BetrVG, no retention enquiry. Only tick if the status applies under the employment ' +
        'contract and the actual position – the job title alone is not enough.',
    },
    fte: {
      label: 'FTE / position share',
      hint: 'Capacity of the position: 1.0 = full-time, at most 1.0 (e.g. 0.5 = half a position).',
      invalid: (min: string, max: string) => `The position share must be between ${min} and ${max}.`,
    },
  },

  shared: {
    legend: 'Occupancy of the position (n:1, part-time / job sharing)',
    hint: 'The capacity of a position is at most 1.0 FTE (100%); several persons share it according to their working-time share. Over-occupancy is reported as a governance warning but blocks nothing.',
    capacity: (unit: string) => `Position capacity (${unit})`,
    capacityInvalid: (unit: string) => `The position capacity must be entered in ${unit}.`,
    unit: {
      legend: 'Unit of input',
      prefix: 'Input in:',
      option: { percent: 'Percent (10–100%)', fte: 'FTE (0.1–1.0)' },
      short: { percent: '%', fte: 'FTE' },
      name: { percent: 'percent', fte: 'FTE' },
      percentRange: 'percent (10 to 100%)',
      fteRange: (min: string, max: string) => `FTE (${min} to ${max})`,
    },
    columns: {
      name: 'Name',
      personnelNumber: 'Personnel number',
      share: (unit: string) => `Share (${unit})`,
      employment: 'Employment',
    },
    row: {
      name: (position: number) => `Name of occupant ${position}`,
      personnelNumber: (position: number) => `Personnel number of occupant ${position}`,
      share: (position: number, unit: string) => `Working-time share of occupant ${position} in ${unit}`,
      employment: (position: number) => `Employment of occupant ${position}`,
      remove: (position: number) => `Remove occupant ${position}`,
      removeTitle: 'Remove occupant',
      shareInvalid: (unit: string) => `The share must be entered in ${unit}.`,
    },
    add: 'Another person / part-time employee',
    start: {
      label: 'Enter several persons / part-time (job sharing)',
      title: 'Several part-time persons share one position (job sharing, capacity at most 1.0 FTE)',
    },
    back: {
      label: 'Back to single view',
      title: 'Back to entering a single person or a vacancy',
      blocked:
        'Not possible: the person does not take up the whole position capacity (part-vacancy) or the entries are invalid. Align share and capacity.',
    },
    status: {
      persons: (n: number) => `${n} ${n === 1 ? 'person' : 'persons'}`,
      occupied: (persons: string, occupied: string, fte: string, capacity: string) =>
        `${persons} · occupied ${occupied} (${fte} FTE) of ${capacity} capacity`,
      overbooked: ' – over-occupancy (no. 6 of the Competence Regulations, Kompetenzordnung), reported as a warning.',
      partVacancy: (free: string) =>
        ` – part-vacancy: ${free} free (check internal posting § 93 BetrVG / increase in working hours § 9 TzBfG).`,
    },
  },

  suggestions: {
    legend: 'Staffing proposals (§ 613a assignment, optional)',
    hint: 'Proposed persons for this position, e.g. on transfer to a new employer. The position remains formally vacant (internal posting § 93 BetrVG) until a proposal is accepted via “Accept proposal”.',
    name: (position: number) => `Name of staffing proposal ${position}`,
    personnelNumber: (position: number) => `Personnel number of staffing proposal ${position}`,
    share: (position: number) => `Working-time share of staffing proposal ${position} in percent`,
    employment: (position: number) => `Employment of staffing proposal ${position}`,
    remove: (position: number) => `Remove staffing proposal ${position}`,
    removeTitle: 'Remove staffing proposal',
    add: 'Add staffing proposal (share in %)',
  },
}

export const fr: typeof de = {
  heading: {
    edit: (id: string, side: string) => `Modifier le poste ${id} · ${side}`,
    create: (id: string, side: string) => `Nouveau poste ${id} · ${side}`,
    side: { ist: 'actuel', soll: 'cible' },
  },

  fields: {
    name: {
      label: 'Nom',
      placeholder: 'vide, «\u00A0vacant\u00A0» ou «\u00A0N.N.\u00A0» = poste vacant',
    },
    personnelNumber: {
      label: 'Matricule',
      placeholder: 'facultatif, p. ex. b10003',
      hint: 'Permet de reconnaître la personne de façon univoque dans la comparaison actuel / cible, même en cas de changement de poste. Nom et matricule vides = vacant.',
      taken: (owner: string) =>
        `Ce matricule est déjà attribué au poste ${owner}. Si la personne occupe les deux postes (union personnelle), ` +
        'n’indiquer ici que le nom.',
      duplicate: 'Ce matricule figure sur une autre ligne du même poste.',
    },
    title: { label: 'Intitulé / fonction' },
    manager: { label: 'Supérieur hiérarchique', none: '– aucun (niveau le plus élevé) –' },
    department: {
      label: 'Département / unité',
      inherited: (department: string) => `hérité\u00A0: ${department}`,
      none: 'non renseigné',
      hint: 'Laisser vide pour reprendre le département du supérieur hiérarchique.',
    },
    location: {
      label: 'Site',
      hint: (codes: string) => `Compétence du comité d’entreprise (BR)\u00A0: ${codes}`,
    },
    grade: { label: 'Grade', none: '– aucun –' },
    employment: { label: 'Statut', internal: 'interne', external: 'externe' },
    structureRole: {
      label: 'Rôle structurel OHB',
      automatic: 'Déduire automatiquement de l’intitulé',
      withLevel: (role: string, level: number) => `${role} (niveau ${level})`,
      detected: (role: string, hint: string) => `Reconnu à partir de l’intitulé\u00A0: ${role}. ${hint}`,
      notDetected:
        'Non reconnu à partir de l’intitulé\u00A0: le contrôle estime le rôle d’après les subordonnés directs et le grade.',
      hints: {
        vorstand: 'Le directoire n’est pas un niveau de direction sous le directoire.',
        bereichsleitung: '1er niveau de direction hiérarchique sous le directoire.',
        abteilungsleitung: '2e niveau de direction hiérarchique sous le directoire.',
        gruppenleitung: '3e niveau de direction hiérarchique sous le directoire.',
        teamleitung:
          'Coordination fonctionnelle uniquement, pas d’encadrement hiérarchique\u00A0: les postes subordonnés déclenchent un avertissement.',
        fachstruktur:
          'Filière d’expertise sans pouvoir d’instruction\u00A0: les postes subordonnés déclenchent un avertissement.',
      },
    },
    executive: {
      label: 'Poste de cadre dirigeant (§ 5 al. 3 BetrVG)',
      hint:
        'Les mesures doivent être communiquées au comité d’entreprise (§ 105 BetrVG) au lieu d’être soumises à accord selon ' +
        'le § 99 BetrVG\u00A0; pas de publication interne selon le § 93 BetrVG, pas de demande de maintien. Ne cocher que si ' +
        'le statut résulte du contrat de travail et de la position effective – l’intitulé seul ne suffit pas.',
    },
    fte: {
      label: 'ETP / quote-part du poste',
      hint: 'Capacité du poste\u00A0: 1,0 = temps plein, 1,0 au maximum (p. ex. 0,5 = un demi-poste).',
      invalid: (min: string, max: string) => `La quote-part du poste doit être comprise entre ${min} et ${max}.`,
    },
  },

  shared: {
    legend: 'Occupation du poste (n:1, temps partiel / partage de poste)',
    hint: 'La capacité d’un poste est de 1,0 ETP (100\u00A0%) au maximum\u00A0; plusieurs personnes se la partagent selon leur quotité de travail. Une sur-occupation est signalée comme avertissement de gouvernance, mais ne bloque rien.',
    capacity: (unit: string) => `Capacité du poste (${unit})`,
    capacityInvalid: (unit: string) => `La capacité du poste doit être indiquée en ${unit}.`,
    unit: {
      legend: 'Unité de saisie',
      prefix: 'Saisie en\u00A0:',
      option: { percent: 'Pourcentage (10–100\u00A0%)', fte: 'ETP (0,1–1,0)' },
      short: { percent: '%', fte: 'ETP' },
      name: { percent: 'pourcentage', fte: 'ETP' },
      percentRange: 'pourcentage (10 à 100\u00A0%)',
      fteRange: (min: string, max: string) => `ETP (${min} à ${max})`,
    },
    columns: {
      name: 'Nom',
      personnelNumber: 'Matricule',
      share: (unit: string) => `Quote-part (${unit})`,
      employment: 'Statut',
    },
    row: {
      name: (position: number) => `Nom de l’occupant ${position}`,
      personnelNumber: (position: number) => `Matricule de l’occupant ${position}`,
      share: (position: number, unit: string) => `Quotité de travail de l’occupant ${position} en ${unit}`,
      employment: (position: number) => `Statut de l’occupant ${position}`,
      remove: (position: number) => `Retirer l’occupant ${position}`,
      removeTitle: 'Retirer l’occupant',
      shareInvalid: (unit: string) => `La quote-part doit être indiquée en ${unit}.`,
    },
    add: 'Autre personne / collaborateur à temps partiel',
    start: {
      label: 'Saisir plusieurs personnes / temps partiel (partage de poste)',
      title:
        'Plusieurs personnes à temps partiel se partagent un poste (partage de poste, capacité de 1,0 ETP au maximum)',
    },
    back: {
      label: 'Retour à la vue individuelle',
      title: 'Retour à la saisie d’une seule personne ou d’une vacance',
      blocked:
        'Impossible\u00A0: la personne n’occupe pas toute la capacité du poste (vacance partielle) ou les saisies sont invalides. Alignez la quote-part et la capacité.',
    },
    status: {
      persons: (n: number) => `${n} ${n < 2 ? 'personne' : 'personnes'}`,
      occupied: (persons: string, occupied: string, fte: string, capacity: string) =>
        `${persons} · occupation\u00A0: ${occupied} (${fte} ETP) sur ${capacity} de capacité`,
      overbooked: ' – sur-occupation (point 6 du règlement des compétences, Kompetenzordnung), signalée comme avertissement.',
      partVacancy: (free: string) =>
        ` – vacance partielle\u00A0: ${free} libre (vérifier la publication interne § 93 BetrVG / l’augmentation du temps de travail § 9 TzBfG).`,
    },
  },

  suggestions: {
    legend: 'Propositions d’affectation (affectation selon le § 613a, facultatif)',
    hint: 'Personnes proposées pour ce poste, p. ex. lors du transfert à un nouvel employeur. Le poste reste formellement vacant (publication interne § 93 BetrVG) jusqu’à ce qu’une proposition soit acceptée via «\u00A0Accepter la proposition\u00A0».',
    name: (position: number) => `Nom de la proposition d’affectation ${position}`,
    personnelNumber: (position: number) => `Matricule de la proposition d’affectation ${position}`,
    share: (position: number) => `Quotité de travail de la proposition d’affectation ${position} en pourcentage`,
    employment: (position: number) => `Statut de la proposition d’affectation ${position}`,
    remove: (position: number) => `Retirer la proposition d’affectation ${position}`,
    removeTitle: 'Retirer la proposition d’affectation',
    add: 'Ajouter une proposition d’affectation (quote-part en\u00A0%)',
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = {
  sameAsGerman: {
    // „Name“, „Grade“ und die Einheiten „%“ und „FTE“ lauten englisch wie deutsch
    en: ['fields.name.label', 'fields.grade.label', 'shared.unit.short.percent', 'shared.unit.short.fte', 'shared.unit.name.fte', 'shared.columns.name'],
    fr: ['fields.grade.label', 'shared.unit.short.percent'],
  },
  placeholders: [],
  samples: {},
}
