import type { Locale } from '../locale.ts'
import type { AreaExemptions } from './types.ts'

/**
 * SummaryBar (Live-Erkennung), GovernancePanel, ScopeNotes (Fokus und Teilstand) und ConsentDecisions (Beschlussfassung zu den
 * § 99-Maßnahmen). Die deutsche Fassung entspricht den bisherigen Texten Zeichen für Zeichen. Gesetzesverweise (§ 99 BetrVG …)
 * bleiben in allen Sprachen deutsch, deutsche Fachbegriffe ohne Entsprechung stehen in Klammern. Im Französischen steht vor einem
 * Doppelpunkt ein geschütztes Leerzeichen (`\u00A0`). Die Texte der Beschlussvorlage (Art und Zustand einer Maßnahme) kommen als
 * Parameter und bleiben deutsch.
 */

/** Warnungen und Hinweise mit Mehrzahl: Die Zähler der Live-Erkennung und des Governance-Felds nennen sie gleich. */
const warningsDe = (count: number) => `${count} ${count === 1 ? 'Warnung' : 'Warnungen'}`
const notesDe = (count: number) => `${count} ${count === 1 ? 'Hinweis' : 'Hinweise'}`
const warningsEn = (count: number) => `${count} ${count === 1 ? 'warning' : 'warnings'}`
const notesEn = (count: number) => `${count} ${count === 1 ? 'note' : 'notes'}`
const warningsFr = (count: number) => `${count} ${count < 2 ? 'avertissement' : 'avertissements'}`
const notesFr = (count: number) => `${count} ${count < 2 ? 'remarque' : 'remarques'}`

export const de = {
  /** Live-Erkennung (SummaryBar): Zähler der Prüfpunkte im Zuständigkeitsbereich des Betriebsrats */
  bar: {
    /** Bezeichnung des Bereichs und Überschrift */
    title: 'Live-Erkennung',
    /** Folgt der Überschrift und beginnt mit einem Trennpunkt */
    headline: (positionsNew: number, positionsOld: number, relevant: number) =>
      `· ${positionsNew} Stellen im SOLL (IST: ${positionsOld}), davon ${relevant} in BR-Zuständigkeit`,
    /** „Bezeichnung: Anzahl“ */
    counter: (label: string, amount: number) => `${label}: ${amount}`,
    /** Bezeichnungen der Zähler nach Kennung; Pool 1 und Pool 2 teilen sich die Befundart `VERBLEIB_POOL` */
    items: {
      VERSETZUNG_99: '§ 99 Versetzungen',
      HOEHERGRUPPIERUNG: 'Höhergruppierungen',
      NEUE_STELLE_93: 'Neue oder geänderte Vakanzen (§ 93)',
      FUEHRUNGSSPANNE: (max: number) => `Führungsspannen über ${max}`,
      RUECKGRUPPIERUNG: 'Rückgruppierungen',
      EINGRUPPIERUNG: 'Sonstige Ein-/Umgruppierungen',
      ZUGANG_99: '§ 99 Zugänge',
      MITTEILUNG_105: '§ 105 Mitteilungen (leitende Angestellte)',
      FREMDPERSONAL_92: 'Fremdpersonal (§ 92)',
      WEGFALL: 'Wegfall',
      POOL1: 'Pool 1 (Verbleib ungeklärt)',
      POOL2: 'Pool 2 (Übergang § 613a)',
      STELLENAENDERUNG: 'Geänderte Stellen',
    },
    /** Statt „Pool 2“ bei der Käufer-Niederlassung im Aufbau: Personen im Übergang ohne Stelle */
    acquirerPool: 'Übergang ohne Stelle (§ 613a)',
    /** Erläuterung des roten Zählers zur Regelungsabrede (OBS) */
    obsTitle:
      'Stellen aus Saarbrücken (OBS) im Organigramm der Bank SE oder Berichtslinien zwischen OBS und Bank: Details im roten Feld unter dieser Zeile.',
    /** Prüfhinweis zur Weiterbeschäftigung: Pool 1 und unbesetzte Stellen im SOLL zugleich */
    continued: {
      chip: (poolPersons: number, vacancies: number) =>
        `Weiterbeschäftigung prüfen: ${poolPersons} in Pool 1 · ${vacancies} ${vacancies === 1 ? 'Vakanz' : 'Vakanzen'}`,
      /** Folgt dem Zähler, wenn es auch Teilvakanzen gibt */
      partial: (partialVacancies: number) => ` · ${partialVacancies} ${partialVacancies === 1 ? 'Teilvakanz' : 'Teilvakanzen'}`,
      /** `text` ist der Hinweis aus `checkContinuedEmployment`, bereits in der Sprache der Oberfläche */
      title: (text: string) => `${text} Details in Pool 1 unter dem SOLL-Baum.`,
    },
    /** Verbleibsanfragen im Vergleich mit dem Orientierungswert für Personalabbau (§ 111 BetrVG) */
    staffReduction: {
      chip: (count: number, threshold: number) => `Personalabbau (§ 111): ${count} von ${threshold}`,
      /** Folgt dem Zähler, sobald der Orientierungswert erreicht ist */
      reached: ' – Betriebsänderung prüfen',
      title: (threshold: number) =>
        'Verbleibsanfragen: Eigenpersonal, dessen Stelle oder Besetzung entfällt, ohne anderweitig weitergeführt zu werden, ' +
        'und Personen in Pool 1 (ohne Planstelle, auch nach Widerspruch gegen den Übergang, § 613a Abs. 6 BGB). ' +
        'Pool 2 (Übergang zum neuen Arbeitgeber, § 613a BGB) zählt nicht. ' +
        `Orientierungswert für Personalabbau als Betriebsänderung (§ 111 BetrVG): ${threshold}.`,
    },
    /** Erläuterung des Zählers zur bankinternen Kompetenzordnung */
    governanceTitle: (warnings: number, notes: number) =>
      'Abgleich des SOLL-Zustands mit der bankinternen Kompetenzordnung (nicht blockierend): ' +
      `${warningsDe(warnings)}, ${notesDe(notes)}. ` +
      'Details im ausklappbaren Feld unter dieser Zeile.',
    /** Änderungen außerhalb der BR-Zuständigkeit, die nur zur Information dienen */
    outside: (count: number) => `zzgl. ${count} außerhalb der BR-Zuständigkeit (grau gestrichelt, nur zur Information)`,
  },

  /** GovernancePanel: roter Alarm zur Regelungsabrede (OBS) und ausklappbares Feld der Bank-Governance */
  governance: {
    /** Überschrift des Felds und Zähler der Live-Erkennung */
    heading: (count: number) => `Bank-Governance: ${notesDe(count)}`,
    warnings: warningsDe,
    nonBlocking: 'nicht blockierend',
    /** Titel des Warnkastens vor seinem Text (der Doppelpunkt gehört dazu) */
    noticeLabel: (title: string) => `${title}:`,
    conflictsLabel: 'Konflikte mit der Regelungsabrede',
  },

  /** FocusNote und PartialNote (ScopeNotes) */
  scope: {
    focus: {
      region: 'Fokus aktiv',
      title: (label: string) => `Fokus auf „${label}“.`,
      /** Der Hinweis über der Live-Erkennung im Organigramm */
      org: 'Die Bäume zeigen nur diesen Teilbaum. Live-Erkennung, Prüfpunkte und der Schwellenwert (§ 111 BetrVG) beziehen sich weiterhin auf die gesamte Organisation.',
      /** Der Hinweis über dem TOM-Designer */
      tom: 'Das TOM und die FTE-Bilanz gelten weiterhin für die gesamte Organisation, nicht nur für den Teilbaum.',
      exportScopeLabel: 'Umfang der Exporte',
      exportsContain: 'Exporte enthalten:',
      full: 'Gesamtstand',
      excerpt: 'Fokus-Ausschnitt',
      clear: 'Fokus aufheben',
      excerptNote:
        'Im Ausschnitt gelten Prüfpunkte und Schwellenwerte nur für den Teilbaum; Titel und Dateiname tragen den Zusatz „Ausschnitt“. ' +
        'Als XML entsteht ein Teilstand, den „Teil-XML zusammenführen“ wieder in den Gesamtstand führt. ' +
        'Das Speichern eines Ausschnitts gilt nicht als Sicherung des Gesamtstands.',
    },
    partial: {
      region: 'Teilstand geöffnet',
      /** `where` nennt Wurzel und Abteilung des Ausschnitts (leer, wenn beides unbekannt) */
      heading: (where: string) => `Teilstand geöffnet${where ? ` (${where})` : ''}.`,
      root: (id: string) => `Wurzel ${id}`,
      text: 'Der Datenstand enthält nur diesen Teilbaum: Prüfpunkte und Schwellenwerte (§ 111 BetrVG) gelten nur für den Ausschnitt, nicht für die gesamte Organisation. „XML speichern“ behält den Umfang; in den Gesamtstand führt ihn „Teil-XML zusammenführen“ zurück.',
    },
  },

  /** ConsentDecisions: Beschlussfassung zu den § 99-Maßnahmen */
  consent: {
    heading: (count: number) => `Beschlussfassung (§ 99 BetrVG): ${count} ${count === 1 ? 'Maßnahme' : 'Maßnahmen'}`,
    allOpen: 'alle offen',
    decided: (decided: number, total: number) => `${decided} von ${total} entschieden`,
    /** Zähler der gefassten Beschlüsse in der Kopfzeile */
    badge: {
      approved: (count: number) => `${count} zugestimmt`,
      rejected: (count: number) => `${count} verweigert`,
      postponed: (count: number) => `${count} vertagt`,
    },
    intro:
      'Festgehaltene Beschlüsse füllen die Beschlussvorlage (Word, Markdown, Outlook) vor. Ein Beschluss gilt für die Maßnahme und die betroffene Person; er ersetzt nicht die Beschlussfassung im Gremium.',
    caseNumber: (number: number) => `Fall ${number}`,
    /** Zeile unter der Maßnahme: Art, bisheriger und geplanter Zustand (Texte der Beschlussvorlage, immer deutsch) */
    measure: (measure: string, before: string, after: string) => `${measure}: ${before} → ${after}`,
    decisionLabel: (number: number, label: string) => `Beschluss zu Fall ${number}: ${label}`,
    /** Auswahl des Beschlusses; Deutsch gleicht `DECISION_STATUS_LABELS` in utils/decisions.ts */
    status: {
      open: 'Offen',
      approved: 'Zugestimmt',
      rejected: 'Verweigert',
      postponed: 'Vertagt / Fristverlängerung',
    },
    reasonsLegend: 'Verweigerungsgründe (§ 99 Abs. 2 BetrVG)',
    reasonNo: (no: number) => `Nr. ${no}:`,
    /**
     * Die sechs Gründe nach § 99 Abs. 2 Nr. 1 bis 6 BetrVG in Kurzfassung, nach Nummer. Deutsch gleicht `SECTION_99_REASONS` in
     * utils/betrvg.ts; Englisch und Französisch sind sinngemäße Kurzfassungen, keine amtliche Übersetzung.
     */
    reasons: {
      1: 'Verstoß gegen Gesetz, Verordnung, Unfallverhütungsvorschrift, Tarifvertrag, Betriebsvereinbarung, gerichtliche Entscheidung oder behördliche Anordnung',
      2: 'Verstoß gegen eine Auswahlrichtlinie nach § 95 BetrVG',
      3: 'Besorgnis, dass andere Beschäftigte gekündigt werden oder sonstige Nachteile erleiden, ohne dass dies betrieblich oder persönlich gerechtfertigt ist',
      4: 'Benachteiligung der betroffenen Person ohne betriebliche oder in der Person liegende Rechtfertigung',
      5: 'Unterbliebene, nach § 93 BetrVG erforderliche interne Stellenausschreibung',
      6: 'Besorgnis einer Störung des Betriebsfriedens durch gesetzwidriges Verhalten oder grobe Verletzung der Grundsätze des § 75 Abs. 1 BetrVG',
    },
    deadline: 'Frist bis (Fristverlängerung / nachgeforderte Unterlagen)',
    noteRejected: 'Begründung (optional)',
    noteOther: 'Anmerkung (optional)',
  },
}

export const en: typeof de = {
  bar: {
    title: 'Live detection',
    headline: (positionsNew: number, positionsOld: number, relevant: number) =>
      `· ${positionsNew} ${positionsNew === 1 ? 'position' : 'positions'} in the target state (current: ${positionsOld}), of which ${relevant} within works council jurisdiction`,
    counter: (label: string, amount: number) => `${label}: ${amount}`,
    items: {
      VERSETZUNG_99: '§ 99 transfers',
      HOEHERGRUPPIERUNG: 'Higher gradings',
      NEUE_STELLE_93: 'New or changed vacancies (§ 93)',
      FUEHRUNGSSPANNE: (max: number) => `Spans of control over ${max}`,
      RUECKGRUPPIERUNG: 'Lower gradings',
      EINGRUPPIERUNG: 'Other gradings / regradings',
      ZUGANG_99: '§ 99 hirings / arrivals',
      MITTEILUNG_105: '§ 105 notifications (executive employees)',
      FREMDPERSONAL_92: 'External staff (§ 92)',
      WEGFALL: 'Removals',
      POOL1: 'Pool 1 (retention unresolved)',
      POOL2: 'Pool 2 (transfer § 613a)',
      STELLENAENDERUNG: 'Changed positions',
    },
    acquirerPool: 'Transfer without position (§ 613a)',
    obsTitle:
      'Positions from Saarbrücken (OBS) in the Bank SE org chart or reporting lines between OBS and the bank: details in the red panel below this line.',
    continued: {
      chip: (poolPersons: number, vacancies: number) =>
        `Check continued employment: ${poolPersons} in Pool 1 · ${vacancies} ${vacancies === 1 ? 'vacancy' : 'vacancies'}`,
      partial: (partialVacancies: number) => ` · ${partialVacancies} ${partialVacancies === 1 ? 'part-vacancy' : 'part-vacancies'}`,
      title: (text: string) => `${text} Details in Pool 1 below the target tree.`,
    },
    staffReduction: {
      chip: (count: number, threshold: number) => `Staff reduction (§ 111): ${count} of ${threshold}`,
      reached: ' – check operational change (Betriebsänderung)',
      title: (threshold: number) =>
        'Retention enquiries: internal staff whose position or assignment ends without being continued elsewhere, ' +
        'and persons in Pool 1 (without a position, also after an objection to the transfer, § 613a para. 6 BGB). ' +
        'Pool 2 (transfer to the new employer, § 613a BGB) does not count. ' +
        `Guideline value for staff reduction constituting an operational change (Betriebsänderung, § 111 BetrVG): ${threshold}.`,
    },
    governanceTitle: (warnings: number, notes: number) =>
      'Comparison of the target state with the bank’s internal Competence Regulations (Kompetenzordnung), non-blocking: ' +
      `${warningsEn(warnings)}, ${notesEn(notes)}. ` +
      'Details in the collapsible panel below this line.',
    outside: (count: number) =>
      `plus ${count} ${count === 1 ? 'review item' : 'review items'} outside works council jurisdiction (grey, dashed, for information only)`,
  },

  governance: {
    heading: (count: number) => `Bank governance: ${notesEn(count)}`,
    warnings: warningsEn,
    nonBlocking: 'non-blocking',
    noticeLabel: (title: string) => `${title}:`,
    conflictsLabel: 'Conflicts with the group agreement (Regelungsabrede)',
  },

  scope: {
    focus: {
      region: 'Focus active',
      title: (label: string) => `Focus on “${label}”.`,
      org: 'The trees show only this sub-tree. Live detection, review items and the threshold (§ 111 BetrVG) still refer to the entire organisation.',
      tom: 'The TOM and the FTE balance still apply to the entire organisation, not just the sub-tree.',
      exportScopeLabel: 'Scope of the exports',
      exportsContain: 'Exports contain:',
      full: 'Complete state',
      excerpt: 'Focus excerpt',
      clear: 'Clear focus',
      excerptNote:
        'In the excerpt, review items and thresholds apply only to the sub-tree; the title and file name carry the suffix “Ausschnitt” (excerpt). ' +
        'As XML, this creates a partial state that “Merge partial XML” returns to the complete state. ' +
        'Saving an excerpt does not count as a backup of the complete state.',
    },
    partial: {
      region: 'Partial state open',
      heading: (where: string) => `Partial state open${where ? ` (${where})` : ''}.`,
      root: (id: string) => `root ${id}`,
      text: 'The data set contains only this sub-tree: review items and thresholds (§ 111 BetrVG) apply only to the excerpt, not to the entire organisation. “Save XML” keeps the scope; “Merge partial XML” returns it to the complete state.',
    },
  },

  consent: {
    heading: (count: number) => `Decisions (§ 99 BetrVG): ${count} ${count === 1 ? 'measure' : 'measures'}`,
    allOpen: 'all open',
    decided: (decided: number, total: number) => `${decided} of ${total} decided`,
    badge: {
      approved: (count: number) => `${count} consented`,
      rejected: (count: number) => `${count} refused`,
      postponed: (count: number) => `${count} deferred`,
    },
    intro:
      'Recorded decisions pre-fill the resolution template (Word, Markdown, Outlook). A decision applies to the measure and the person concerned; it does not replace the resolution of the works council as a body.',
    caseNumber: (number: number) => `Case ${number}`,
    measure: (measure: string, before: string, after: string) => `${measure}: ${before} → ${after}`,
    decisionLabel: (number: number, label: string) => `Decision on case ${number}: ${label}`,
    status: {
      open: 'Open',
      approved: 'Consent given',
      rejected: 'Consent refused',
      postponed: 'Deferred / deadline extension',
    },
    reasonsLegend: 'Reasons for refusal (§ 99 para. 2 BetrVG)',
    reasonNo: (no: number) => `No. ${no}:`,
    reasons: {
      1: 'Breach of a statute, ordinance, accident prevention regulation, collective agreement, works agreement (Betriebsvereinbarung), court decision or official order',
      2: 'Breach of a selection guideline under § 95 BetrVG',
      3: 'Concern that other employees will be dismissed or suffer other disadvantages without this being justified on operational or personal grounds',
      4: 'Disadvantage to the person concerned without justification on operational grounds or grounds relating to the person',
      5: 'Failure to post the position internally as required by § 93 BetrVG',
      6: 'Concern that the peace in the establishment (Betriebsfrieden) will be disturbed by unlawful conduct or a gross breach of the principles of § 75 para. 1 BetrVG',
    },
    deadline: 'Deadline until (extension of deadline / documents requested)',
    noteRejected: 'Justification (optional)',
    noteOther: 'Comment (optional)',
  },
}

export const fr: typeof de = {
  bar: {
    title: 'Détection en direct',
    headline: (positionsNew: number, positionsOld: number, relevant: number) =>
      `· ${positionsNew} ${positionsNew < 2 ? 'poste' : 'postes'} dans la situation cible (actuelle\u00A0: ${positionsOld}), dont ${relevant} relevant de la compétence du BR`,
    counter: (label: string, amount: number) => `${label}\u00A0: ${amount}`,
    items: {
      VERSETZUNG_99: 'Mutations § 99',
      HOEHERGRUPPIERUNG: 'Reclassements à la hausse',
      NEUE_STELLE_93: 'Vacances nouvelles ou modifiées (§ 93)',
      FUEHRUNGSSPANNE: (max: number) => `Périmètres d’encadrement de plus de ${max}`,
      RUECKGRUPPIERUNG: 'Reclassements à la baisse',
      EINGRUPPIERUNG: 'Autres classements / reclassements',
      ZUGANG_99: 'Embauches / arrivées § 99',
      MITTEILUNG_105: 'Informations § 105 (cadres dirigeants)',
      FREMDPERSONAL_92: 'Personnel externe (§ 92)',
      WEGFALL: 'Suppressions',
      POOL1: 'Pool 1 (maintien non résolu)',
      POOL2: 'Pool 2 (transfert § 613a)',
      STELLENAENDERUNG: 'Postes modifiés',
    },
    acquirerPool: 'Transfert sans poste (§ 613a)',
    obsTitle:
      'Postes de Sarrebruck (OBS) dans l’organigramme de Bank SE ou lignes hiérarchiques entre OBS et la banque\u00A0: détails dans l’encadré rouge sous cette ligne.',
    continued: {
      chip: (poolPersons: number, vacancies: number) =>
        `Vérifier le maintien dans l’emploi\u00A0: ${poolPersons} dans le Pool 1 · ${vacancies} ${vacancies < 2 ? 'vacance' : 'vacances'}`,
      partial: (partialVacancies: number) => ` · ${partialVacancies} ${partialVacancies < 2 ? 'vacance partielle' : 'vacances partielles'}`,
      title: (text: string) => `${text} Détails dans le Pool 1 sous l’arbre cible.`,
    },
    staffReduction: {
      chip: (count: number, threshold: number) => `Réduction d’effectifs (§ 111)\u00A0: ${count} sur ${threshold}`,
      reached: ' – vérifier la modification d’exploitation (Betriebsänderung)',
      title: (threshold: number) =>
        'Demandes de maintien\u00A0: personnel interne dont le poste ou l’affectation disparaît sans poursuite sous une autre forme, ' +
        'et personnes du Pool 1 (sans poste, y compris après opposition au transfert, § 613a al. 6 BGB). ' +
        'Le Pool 2 (transfert au nouvel employeur, § 613a BGB) n’est pas compté. ' +
        `Valeur indicative pour une réduction d’effectifs constituant une modification d’exploitation (Betriebsänderung, § 111 BetrVG)\u00A0: ${threshold}.`,
    },
    governanceTitle: (warnings: number, notes: number) =>
      'Comparaison de la situation cible avec le règlement des compétences (Kompetenzordnung) interne de la banque (non bloquante)\u00A0: ' +
      `${warningsFr(warnings)}, ${notesFr(notes)}. ` +
      'Détails dans l’encadré dépliable sous cette ligne.',
    outside: (count: number) =>
      `s’y ajoutent ${count} ${count < 2 ? 'point de contrôle' : 'points de contrôle'} hors compétence du BR (gris, en pointillés, à titre d’information uniquement)`,
  },

  governance: {
    heading: (count: number) => `Gouvernance bancaire\u00A0: ${notesFr(count)}`,
    warnings: warningsFr,
    nonBlocking: 'non bloquant',
    noticeLabel: (title: string) => `${title}\u00A0:`,
    conflictsLabel: 'Conflits avec l’accord de groupe (Regelungsabrede)',
  },

  scope: {
    focus: {
      region: 'Ciblage actif',
      title: (label: string) => `Ciblage sur «\u00A0${label}\u00A0».`,
      org: 'Les arbres n’affichent que ce sous-arbre. La détection en direct, les points de contrôle et le seuil (§ 111 BetrVG) continuent de porter sur l’ensemble de l’organisation.',
      tom: 'Le TOM et le bilan en ETP continuent de s’appliquer à l’ensemble de l’organisation, et pas seulement au sous-arbre.',
      exportScopeLabel: 'Périmètre des exports',
      exportsContain: 'Les exports contiennent\u00A0:',
      full: 'État complet',
      excerpt: 'Extrait ciblé',
      clear: 'Annuler le ciblage',
      excerptNote:
        'Dans l’extrait, les points de contrôle et les seuils ne valent que pour le sous-arbre\u00A0; le titre et le nom du fichier portent le suffixe «\u00A0Ausschnitt\u00A0» (extrait). ' +
        'Au format XML, il en résulte un état partiel que «\u00A0Fusionner des XML partiels\u00A0» ramène à l’état complet. ' +
        'L’enregistrement d’un extrait ne vaut pas sauvegarde de l’état complet.',
    },
    partial: {
      region: 'État partiel ouvert',
      heading: (where: string) => `État partiel ouvert${where ? ` (${where})` : ''}.`,
      root: (id: string) => `racine ${id}`,
      text: 'Le jeu de données ne contient que ce sous-arbre\u00A0: les points de contrôle et les seuils (§ 111 BetrVG) ne valent que pour l’extrait, et non pour l’ensemble de l’organisation. «\u00A0Enregistrer en XML\u00A0» conserve le périmètre\u00A0; «\u00A0Fusionner des XML partiels\u00A0» le ramène à l’état complet.',
    },
  },

  consent: {
    heading: (count: number) => `Décisions (§ 99 BetrVG)\u00A0: ${count} ${count < 2 ? 'mesure' : 'mesures'}`,
    allOpen: 'toutes ouvertes',
    decided: (decided: number, total: number) => `${decided} sur ${total} ${total < 2 ? 'décidée' : 'décidées'}`,
    badge: {
      approved: (count: number) => `${count} ${count < 2 ? 'accord' : 'accords'}`,
      rejected: (count: number) => `${count} refus`,
      postponed: (count: number) => `${count} ${count < 2 ? 'report' : 'reports'}`,
    },
    intro:
      'Les décisions enregistrées préremplissent le modèle de décision (Word, Markdown, Outlook). Une décision vaut pour la mesure et la personne concernée\u00A0; elle ne remplace pas la délibération de l’instance elle-même.',
    caseNumber: (number: number) => `Cas ${number}`,
    measure: (measure: string, before: string, after: string) => `${measure}\u00A0: ${before} → ${after}`,
    decisionLabel: (number: number, label: string) => `Décision sur le cas ${number}\u00A0: ${label}`,
    status: {
      open: 'Ouvert',
      approved: 'Accord donné',
      rejected: 'Accord refusé',
      postponed: 'Reporté / prolongation du délai',
    },
    reasonsLegend: 'Motifs de refus (§ 99 al. 2 BetrVG)',
    reasonNo: (no: number) => `N°\u00A0${no}\u00A0:`,
    reasons: {
      1: 'Violation d’une loi, d’un règlement, d’une prescription de prévention des accidents, d’une convention collective, d’un accord d’entreprise (Betriebsvereinbarung), d’une décision de justice ou d’une injonction administrative',
      2: 'Violation d’une directive de sélection au sens du § 95 BetrVG',
      3: 'Crainte que d’autres salariés soient licenciés ou subissent d’autres préjudices sans que cela soit justifié par des raisons tenant à l’entreprise ou à la personne',
      4: 'Préjudice causé à la personne concernée sans justification tenant à l’entreprise ou à la personne elle-même',
      5: 'Absence de publication interne du poste, pourtant requise par le § 93 BetrVG',
      6: 'Crainte d’un trouble à la paix sociale au sein de l’établissement (Betriebsfrieden) par un comportement contraire à la loi ou une violation grave des principes du § 75 al. 1 BetrVG',
    },
    deadline: 'Délai jusqu’au (prolongation du délai / documents demandés)',
    noteRejected: 'Justification (facultatif)',
    noteOther: 'Commentaire (facultatif)',
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = {
  sameAsGerman: {
    // „Bezeichnung: Anzahl“, „Titel:“ und „Art: vorher → nachher“ lauten englisch wie deutsch (nur Zeichen und Platzhalter)
    en: ['bar.counter', 'governance.noticeLabel', 'consent.measure'],
    fr: [],
  },
  placeholders: [],
  samples: {},
}
