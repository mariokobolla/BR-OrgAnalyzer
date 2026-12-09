import type { Locale } from '../locale.ts'
import type { AreaExemptions } from './types.ts'

/**
 * HelpDialog (Kurzanleitung, Farblegende, Tastenkürzel) und VersionBadge. Die deutsche Fassung entspricht den bisherigen Texten
 * Zeichen für Zeichen. Die Namen der Farben folgen den Kacheln (`FINDING_STYLES`), die Namen von Reitern und Menüeinträgen den
 * Beschriftungen der Oberfläche in der jeweiligen Sprache; Gesetzesverweise bleiben deutsch. Die Tastenbezeichnungen folgen der
 * Beschriftung der Tastatur („Strg“, „Ctrl“; französisch „Maj“ und „Échap“). Im Französischen steht vor einem Doppelpunkt ein
 * geschütztes Leerzeichen (`\u00A0`).
 */
export const de = {
  title: 'Kurzanleitung & Farblegende',
  /** „Titel:“ vor dem Text eines Schritts oder Punkts */
  label: (title: string) => `${title}:`,

  steps: {
    heading: 'In drei Schritten zur Beschlussvorlage',
    record: {
      title: 'IST erfassen',
      text: 'Stellen per Schnelleingabe, CSV oder aus Excel einfügen – oder eine leere Organisation beginnen und im IST-Baum Kacheln anlegen. Personalnummern ordnen Personen eindeutig zu; mehrere Personen auf einer Stelle (Teilzeit, Job-Sharing) erfasst „Stelle bearbeiten“.',
    },
    plan: {
      title: 'SOLL planen',
      text: 'Im SOLL-Baum Kacheln per Drag & Drop umhängen, Grades ändern und Stellen ergänzen; wer keine Stelle mehr hat, kommt in Pool 1 (Verbleib ungeklärt) oder Pool 2 (Übergang § 613a). Größere Vorhaben plant der Reiter „TOM-Designer“ nach Funktionsblöcken in FTE. Die Prüfpunkte erscheinen sofort.',
    },
    share: {
      title: 'Prüfen, beschließen und weitergeben',
      text: 'Bei den zustimmungspflichtigen Maßnahmen die Frist (§ 99 Abs. 3 BetrVG) im Blick behalten und die Beschlüsse erfassen. Dann Druckvorschau / PDF, Word, Outlook oder CSV, das Organigramm als PowerPoint; als Markdown (.md) oder XML sichern, um in der Folgesitzung weiterzuarbeiten.',
    },
  },

  colors: {
    heading: 'Farben im Organigramm',
    /** Die fünf Hauptfarben, nach denen man im Organigramm zuerst schaut */
    main: {
      yellow: { name: 'Gelb', text: 'Versetzung (§ 99 BetrVG): Wechsel von Stelle, Führungskraft, Abteilung oder Standort.' },
      green: {
        name: 'Grün',
        text: 'Neue oder unbesetzte Stelle (Ausschreibung nach § 93 BetrVG prüfen) sowie Zugang bzw. Einstellung (§ 99 BetrVG).',
      },
      purple: {
        name: 'Lila',
        text: 'Höhergruppierung (§ 99 BetrVG). Violett steht für sonstige Ein- und Umgruppierungen, Rosé für eine Rückgruppierung.',
      },
      red: {
        name: 'Rot',
        text: 'Wegfall einer Stelle oder bisherigen Besetzung. Der rote Warnkasten über dem Organigramm meldet einen Konflikt mit der Regelungsabrede (OBS).',
      },
      blue: {
        name: 'Blau',
        text: 'Das blaue Buch-Symbol an einer Kachel ist ein Hinweis der Bank-Governance (Kompetenzordnung); er blockiert nichts.',
      },
    },
    moreToggle: 'Weitere Kennzeichnungen anzeigen',
    /** Weitere Kennzeichnungen */
    more: {
      orange: { name: 'Orange', text: (max: number) => `Führungsspanne über ${max} direkte Mitarbeitende.` },
      teal: { name: 'Petrol', text: 'Fremdpersonal (§ 92 BetrVG): externe Besetzung.' },
      skyBlue: { name: 'Himmelblau', text: 'Stelle geändert: Bezeichnung, intern/extern oder Arbeitszeitanteil.' },
      amber: {
        name: 'Bernstein',
        text: 'Person ohne Stelle in Pool 1: Verbleib ungeklärt, zählt als Verbleibsanfrage (§ 111 BetrVG).',
      },
      indigo: { name: 'Indigo', text: 'Pool 2: Übergang zum neuen Arbeitgeber (§ 613a BGB); kein Personalabbau.' },
      grey: {
        name: 'Grau',
        text: 'Änderung außerhalb der BR-Zuständigkeit (nur zur Information); die Kachel ist gestrichelt.',
      },
    },
  },

  shortcuts: {
    heading: 'Tastenkürzel',
    undo: { keys: 'Strg + Z', action: 'Letzte Änderung rückgängig machen' },
    redo: { keys: 'Strg + Y oder Strg + Umschalt + Z', action: 'Rückgängig gemachte Änderung wiederholen' },
    search: { keys: 'Strg + F', action: 'Suche über den Bäumen (im Reiter „Organigramm“)' },
    close: { keys: 'Esc', action: 'Menü oder Dialog schließen' },
    note: 'In Eingabefeldern und bei geöffnetem Dialog gelten die Kürzel für den Text bzw. gar nicht.',
  },

  /** Abschnitt zum Restrukturierungs-Cockpit; die Namen der Reiter, Schaltflächen und Abschnitte folgen den Beschriftungen der Oberfläche */
  cockpit: {
    heading: 'Restrukturierungs-Cockpit & TSA',
    entities: {
      title: 'Bank SE und Käufer-Niederlassung',
      text: 'Ein Projekt hat zwei Datenstände: die abgebende Bank SE und die aufnehmende Käufer-Niederlassung. Der Umschalter über den Reitern wählt, welche von beiden „Organigramm“ und „TOM-Designer“ zeigen und bearbeiten; das Cockpit zeigt immer beide. Die Käufer-Niederlassung entsteht im Cockpit mit „Aus dem Plan der Bank SE anlegen …“. Das Speichern als XML sichert beide; Markdown, CSV, Word und PowerPoint gelten für die gewählte Gesellschaft.',
    },
    balances: {
      title: 'Drei Bilanzen',
      text: 'Das Cockpit prüft, dass nichts verloren geht: Die Personenbilanz zählt Köpfe (verbleibend, übergegangen, in Pool 1 oder Pool 2, als ausscheidend erfasst), die Kapazitätsbilanz zählt FTE (Verbleib, TSA, Übergang, Abbau), die Funktionsbilanz vergleicht die geplante Kapazität mit dem Mindestbedarf am Day 1 und nach dem Ende des TSA. Auffälligkeiten erscheinen als Hinweis.',
    },
    tsa: {
      title: 'TSA und Mindestbedarf',
      text: 'Im „TOM-Designer“ trägt ein Funktionsblock die TSA-Kapazität (FTE, die die Bank SE nach dem Stichtag befristet für die Käufer-Niederlassung bereitstellt), die TSA-Laufzeit in Monaten (leer = Standard des Szenarios, ohne Szenario 36) und den vom Betriebsrat ermittelten operativen Mindestbedarf (§ 87 Abs. 1 Nr. 7 BetrVG). Es gilt IST = Verbleib + TSA + Übergang + Abbau. Das Cockpit zeigt den Verlauf des TSA und warnt vor Stranded Capacity: Kapazität ohne Folgegeschäft, sobald das TSA ausgelaufen ist.',
    },
    scenarios: {
      title: 'Szenarien',
      text: 'Der Abschnitt „Szenarien“ im „TOM-Designer“ (nur für die Bank SE) hält mehrere TOM-Varianten nebeneinander, etwa den Management-Plan und den BR-Gegenentwurf. Szenarien entstehen nur auf ausdrücklichen Wunsch; der Vergleich stellt Kennzahlen, Funktionsblöcke und betroffene Abteilungen gegenüber und steht auch im Cockpit.',
    },
    explorer: {
      title: 'Organisationsexplorer',
      text: 'Im Cockpit zeigt der Explorer die Einheiten der Bank SE mit FTE und Köpfen, Triage (Bank SE, Käufer § 613a, hybrid) und Reifegrad; beides pflegt man im IST, auch für mehrere Einheiten zugleich. „Perimeter in TOM übernehmen“ belegt Verbleib und Übergang der Funktionsblöcke aus der Triage vor. Tastatur: Pfeiltasten bewegen die Markierung, → klappt auf, ← klappt zu, Enter klappt um (ohne Unterstellte: fokussiert), Leertaste wählt aus, * klappt alle Geschwister auf, Strg+A wählt alle sichtbaren aus, Esc hebt die Auswahl auf.',
    },
    mandate: {
      title: 'Übergangsmandat',
      text: 'Der Fristenwächter zählt ab dem Stichtag (Day 1) die Frist des Übergangsmandats (§ 21a BetrVG) und zeigt sie als Ampel. Das Mandat endet spätestens sechs Monate nach dem Stichtag; durch Betriebsvereinbarung oder Tarifvertrag lässt es sich um bis zu sechs weitere Monate verlängern, insgesamt also auf höchstens zwölf. Stichtag, Wahlvorstand und Verlängerung trägt man im Abschnitt „Übergangsmandat“ ein. Die Voraussetzungen des Übergangsmandats prüft die Fristberechnung nicht; das Cockpit führt sie zur Bestätigung auf.',
    },
    posting: {
      title: 'Ausschreibung (§ 93 BetrVG)',
      text: 'Für Stellen der Käufer-Niederlassung mit freier Kapazität nennt das Cockpit die Pflichtfälle und zeigt das Aufforderungsschreiben des Betriebsrats zur internen Ausschreibung an. Ein Besetzungsvorschlag aus dem Betriebsübergang (§ 613a BGB) deckt die Stelle.',
    },
    documents: {
      title: 'Beschlussvorlage 1 und 2',
      text: 'Beschlussvorlage 1 gehört zur Bank SE, Beschlussvorlage 2 zur Käufer-Niederlassung; beide lassen sich aus dem Cockpit ansehen. Sie enthalten einen Abschnitt mit den Auswertungen des Cockpits, sobald es etwas zu berichten gibt (etwa TSA, Mindestbedarf, Triage oder einen Stichtag); ein Ausschnitt (Fokus, Teil-XML) enthält ihn nicht.',
    },
  },

  powerpoint: {
    heading: 'PowerPoint im Firmendesign',
    design: {
      title: 'Design laden',
      text: '„Export / Weitergeben“ → „PowerPoint-Design aus Vorlage laden …“ liest Schrift, Farben und den freien Bereich einer lokalen Vorlage (.potx, .pptx). Die Vorlage wird nur im Browser gelesen; Logo, Texte und Eigenschaften der Vorlage bleiben unberührt, die Signalfarben der Prüfpunkte in jedem Design gleich.',
    },
    master: {
      title: 'Logo und Master der Vorlage',
      text: 'In PowerPoint eine neue Präsentation aus der Firmenvorlage beginnen, dann Start → Neue Folie → „Folien wiederverwenden …“, die exportierte Datei wählen und „Quellformatierung beibehalten“ ausgeschaltet lassen. Die Folien übernehmen dann Master, Logo und Fußzeile der Vorlage. Danach über Start → Layout das Layout zuweisen, das der Dialog nennt: Nur für dieses ist der freie Bereich berechnet.',
    },
  },

  privacy: {
    /** Steht vor dem Verweis auf die README; danach folgt ein Punkt */
    text: 'Alle Daten bleiben im Browser auf diesem Rechner; es werden keine Daten an einen Server übertragen. Die ausführliche Dokumentation steht in der',
    readme: 'README des Projekts',
  },

  versionLabel: 'Version',

  /** VersionBadge: Versionsangabe mit Kopierknopf */
  version: {
    /** `builtAt` steht schon in der Schreibweise der Sprache (Datum und Uhrzeit) */
    tooltip: (version: string, builtAt: string, note: string) => `${version} vom ${builtAt} Uhr\n${note}`,
    copy: 'Versionsangabe kopieren',
    copied: '✓ Kopiert!',
    failed: 'Kopieren nicht möglich',
  },
}

export const en: typeof de = {
  title: 'Quick guide & colour legend',
  label: (title: string) => `${title}:`,

  steps: {
    heading: 'Three steps to the resolution template',
    record: {
      title: 'Record the current state',
      text: 'Paste positions via quick input, CSV or from Excel – or start with an empty organisation and create tiles in the current tree. Personnel numbers match persons unambiguously; several persons on one position (part-time, job sharing) are recorded with “Edit position”.',
    },
    plan: {
      title: 'Plan the target state',
      text: 'In the target tree, move tiles by drag & drop, change grades and add positions; anyone who no longer has a position goes to Pool 1 (retention unresolved) or Pool 2 (transfer § 613a). Larger projects are planned in the “TOM designer” tab by functional block in FTE. The review items appear immediately.',
    },
    share: {
      title: 'Review, decide and share',
      text: 'For measures requiring consent, keep an eye on the deadline (§ 99 para. 3 BetrVG) and record the decisions. Then share via print preview / PDF, Word, Outlook or CSV, and the org chart as PowerPoint; save as Markdown (.md) or XML to continue working in the next meeting.',
    },
  },

  colors: {
    heading: 'Colours in the org chart',
    main: {
      yellow: { name: 'Yellow', text: 'Transfer (§ 99 BetrVG): change of position, manager, department or location.' },
      green: {
        name: 'Green',
        text: 'New or vacant position (check the internal posting under § 93 BetrVG) and new hire / arrival (§ 99 BetrVG).',
      },
      purple: {
        name: 'Purple',
        text: 'Higher grading (§ 99 BetrVG). Violet stands for other gradings and regradings, rose for a lower grading.',
      },
      red: {
        name: 'Red',
        text: 'Removal of a position or of the previous assignment. The red warning box above the org chart reports a conflict with the group agreement (Regelungsabrede, OBS).',
      },
      blue: {
        name: 'Blue',
        text: 'The blue book icon on a tile is a note from the bank governance (Kompetenzordnung); it blocks nothing.',
      },
    },
    moreToggle: 'Show further colour codes',
    more: {
      orange: { name: 'Orange', text: (max: number) => `Span of control over ${max} direct reports.` },
      teal: { name: 'Teal', text: 'External staff (§ 92 BetrVG): position staffed externally.' },
      skyBlue: { name: 'Sky blue', text: 'Position changed: title, internal/external or working-time share.' },
      amber: {
        name: 'Amber',
        text: 'Person without a position in Pool 1: retention unresolved, counts as a retention enquiry (§ 111 BetrVG).',
      },
      indigo: { name: 'Indigo', text: 'Pool 2: transfer to the new employer (§ 613a BGB); no staff reduction.' },
      grey: {
        name: 'Grey',
        text: 'Change outside works council jurisdiction (for information only); the tile is dashed.',
      },
    },
  },

  shortcuts: {
    heading: 'Keyboard shortcuts',
    undo: { keys: 'Ctrl + Z', action: 'Undo the last change' },
    redo: { keys: 'Ctrl + Y or Ctrl + Shift + Z', action: 'Redo the undone change' },
    search: { keys: 'Ctrl + F', action: 'Search above the trees (in the “Org chart” tab)' },
    close: { keys: 'Esc', action: 'Close menu or dialog' },
    note: 'In input fields and while a dialog is open, the shortcuts apply to the text or not at all.',
  },

  cockpit: {
    heading: 'Restructuring cockpit & TSA',
    entities: {
      title: 'Bank SE and buyer branch',
      text: 'A project has two data sets: the transferring Bank SE and the receiving buyer branch. The switch above the tabs chooses which of the two the “Org chart” and “TOM designer” tabs show and edit; the cockpit always shows both. The buyer branch is created in the cockpit with “Create from the plan of Bank SE …”. Saving as XML saves both; Markdown, CSV, Word and PowerPoint apply to the selected company.',
    },
    balances: {
      title: 'Three balances',
      text: 'The cockpit checks that nothing gets lost: the headcount balance counts heads (remaining, transferred, in Pool 1 or Pool 2, recorded as leaving), the capacity balance counts FTE (remaining, TSA, transfer, reduction), and the function balance compares the planned capacity with the minimum demand on Day 1 and after the end of the TSA. Anything unusual appears as a note.',
    },
    tsa: {
      title: 'TSA and minimum demand',
      text: 'In the “TOM designer”, a functional block carries the TSA capacity (FTE that Bank SE provides for the buyer branch for a limited time after the transfer date), the TSA term in months (empty = scenario default, 36 without a scenario) and the operational minimum demand determined by the works council (§ 87 para. 1 no. 7 BetrVG). The rule is current = remaining + TSA + transfer + reduction. The cockpit shows the course of the TSA and warns of stranded capacity: capacity without follow-on business once the TSA has ended.',
    },
    scenarios: {
      title: 'Scenarios',
            text: 'The “Scenarios” section in the “TOM designer” (Bank SE only) keeps several TOM variants side by side, for example the management plan and the works council counter-proposal. Scenarios are only created on explicit request; the comparison contrasts key figures, functional blocks and affected departments and is also available in the cockpit.',
    },
    explorer: {
      title: 'Organisation explorer',
            text: 'In the cockpit, the explorer shows the units of Bank SE with FTE and heads, triage (Bank SE, buyer § 613a, hybrid) and maturity; both are maintained in the current state, also for several units at once. “Apply perimeter to TOM” pre-fills the remaining and transfer FTE of the functional blocks from the triage. Keyboard: arrow keys move the marker, → expands, ← collapses, Enter toggles (without subordinates: focuses), Space selects, * expands all siblings, Ctrl+A selects all visible, Esc clears the selection.',
    },
    mandate: {
      title: 'Transitional mandate',
      text: 'The deadline watch counts the deadline of the transitional mandate (§ 21a BetrVG) from the transfer date (Day 1) and shows it as a traffic light. The mandate ends at the latest six months after the transfer date; a works agreement or collective agreement can extend it by up to six further months, i.e. to twelve at most. Enter the transfer date, election committee and extension in the “Transitional mandate” section. The deadline calculation does not check the conditions of the transitional mandate; the cockpit lists them for confirmation.',
    },
    posting: {
      title: 'Job posting (§ 93 BetrVG)',
      text: 'For positions of the buyer branch with free capacity, the cockpit lists the mandatory cases and shows the works council’s letter requesting internal posting. A staffing proposal from the transfer of undertaking (§ 613a BGB) covers the position.',
    },
    documents: {
      title: 'Resolution templates 1 and 2',
      text: 'Resolution template 1 belongs to Bank SE, resolution template 2 to the buyer branch; both can be viewed from the cockpit. They contain a section with the cockpit evaluations as soon as there is something to report (for example TSA, minimum demand, triage or a transfer date); an excerpt (focus, partial XML) does not contain it. The templates themselves stay in German.',
    },
  },

  powerpoint: {
    heading: 'PowerPoint in the corporate design',
    design: {
      title: 'Load design',
      text: '“Export / Share” → “Load PowerPoint design from template …” reads the font, colours and safe area of a local template (.potx, .pptx). The template is only read in the browser; the template’s logo, texts and properties are left untouched, and the signal colours of the review items stay the same in every design.',
    },
    master: {
      title: 'Template logo and master',
      text: 'In PowerPoint, start a new presentation from the company template, then Home → New Slide → “Reuse Slides …”, choose the exported file and leave “Keep source formatting” switched off. The slides then take over the template’s master, logo and footer. Afterwards, assign the layout named in the dialog via Home → Layout: the safe area is only calculated for that layout.',
    },
  },

  privacy: {
    text: 'All data stays in the browser on this computer; no data is transmitted to a server. The detailed documentation is in the',
    readme: 'project README',
  },

  versionLabel: 'Version',

  version: {
    tooltip: (version: string, builtAt: string, note: string) => `${version} from ${builtAt}\n${note}`,
    copy: 'Copy version details',
    copied: '✓ Copied!',
    failed: 'Copying not possible',
  },
}

export const fr: typeof de = {
  title: 'Guide rapide & légende des couleurs',
  label: (title: string) => `${title}\u00A0:`,

  steps: {
    heading: 'En trois étapes vers le modèle de décision',
    record: {
      title: 'Saisir la situation actuelle',
      text: 'Coller les postes par saisie rapide, CSV ou depuis Excel – ou démarrer avec une organisation vide et créer des tuiles dans l’arbre actuel. Les matricules associent les personnes sans ambiguïté\u00A0; plusieurs personnes sur un même poste (temps partiel, partage de poste) se saisissent avec «\u00A0Modifier le poste\u00A0».',
    },
    plan: {
      title: 'Planifier la situation cible',
      text: 'Dans l’arbre cible, déplacer les tuiles par glisser-déposer, modifier les grades et ajouter des postes\u00A0; toute personne qui n’a plus de poste passe dans le Pool 1 (maintien non résolu) ou le Pool 2 (transfert § 613a). Les projets plus importants se planifient dans l’onglet «\u00A0Concepteur TOM\u00A0», par blocs fonctionnels en ETP. Les points de contrôle apparaissent immédiatement.',
    },
    share: {
      title: 'Vérifier, décider et partager',
      text: 'Pour les mesures soumises à accord, surveiller le délai (§ 99 al. 3 BetrVG) et enregistrer les décisions. Puis partager via l’aperçu / PDF, Word, Outlook ou CSV, et l’organigramme en PowerPoint\u00A0; enregistrer en Markdown (.md) ou en XML pour poursuivre le travail lors de la réunion suivante.',
    },
  },

  colors: {
    heading: 'Couleurs dans l’organigramme',
    main: {
      yellow: { name: 'Jaune', text: 'Mutation (§ 99 BetrVG)\u00A0: changement de poste, de supérieur hiérarchique, de département ou de site.' },
      green: {
        name: 'Vert',
        text: 'Poste nouveau ou vacant (vérifier la publication interne selon le § 93 BetrVG) ainsi qu’embauche / arrivée (§ 99 BetrVG).',
      },
      purple: {
        name: 'Mauve',
        text: 'Reclassement à la hausse (§ 99 BetrVG). Le violet désigne les autres classements et reclassements, le rose un reclassement à la baisse.',
      },
      red: {
        name: 'Rouge',
        text: 'Suppression d’un poste ou de l’affectation précédente. L’encadré d’avertissement rouge au-dessus de l’organigramme signale un conflit avec l’accord de groupe (Regelungsabrede, OBS).',
      },
      blue: {
        name: 'Bleu',
        text: 'L’icône de livre bleue sur une tuile est une remarque de la gouvernance bancaire (Kompetenzordnung)\u00A0; elle ne bloque rien.',
      },
    },
    moreToggle: 'Afficher d’autres codes couleur',
    more: {
      orange: { name: 'Orange', text: (max: number) => `Périmètre d’encadrement de plus de ${max} subordonnés directs.` },
      teal: { name: 'Bleu pétrole', text: 'Personnel externe (§ 92 BetrVG)\u00A0: poste pourvu par un externe.' },
      skyBlue: { name: 'Bleu ciel', text: 'Poste modifié\u00A0: intitulé, interne/externe ou quotité de travail.' },
      amber: {
        name: 'Ambre',
        text: 'Personne sans poste dans le Pool 1\u00A0: maintien non résolu, compte comme demande de maintien (§ 111 BetrVG).',
      },
      indigo: { name: 'Indigo', text: 'Pool 2\u00A0: transfert au nouvel employeur (§ 613a BGB)\u00A0; pas de réduction d’effectifs.' },
      grey: {
        name: 'Gris',
        text: 'Modification hors compétence du BR (à titre d’information uniquement)\u00A0; la tuile est en pointillés.',
      },
    },
  },

  shortcuts: {
    heading: 'Raccourcis clavier',
    undo: { keys: 'Ctrl + Z', action: 'Défaire la dernière modification' },
    redo: { keys: 'Ctrl + Y ou Ctrl + Maj + Z', action: 'Rétablir la modification défaite' },
    search: { keys: 'Ctrl + F', action: 'Recherche au-dessus des arbres (dans l’onglet «\u00A0Organigramme\u00A0»)' },
    close: { keys: 'Échap', action: 'Fermer le menu ou la boîte de dialogue' },
    note: 'Dans les champs de saisie et lorsqu’une boîte de dialogue est ouverte, les raccourcis s’appliquent au texte, voire pas du tout.',
  },

  cockpit: {
    heading: 'Cockpit de restructuration & TSA',
    entities: {
      title: 'Bank SE et succursale de l’acquéreur',
      text: 'Un projet comporte deux jeux de données\u00A0: Bank SE, qui cède, et la succursale de l’acquéreur, qui reprend. Le sélecteur au-dessus des onglets choisit lequel des deux les onglets «\u00A0Organigramme\u00A0» et «\u00A0Concepteur TOM\u00A0» affichent et modifient\u00A0; le cockpit montre toujours les deux. La succursale de l’acquéreur se crée dans le cockpit avec «\u00A0Créer à partir du plan de Bank SE …\u00A0». L’enregistrement en XML sauvegarde les deux\u00A0; Markdown, CSV, Word et PowerPoint concernent la société choisie.',
    },
    balances: {
      title: 'Trois bilans',
      text: 'Le cockpit vérifie que rien ne se perd\u00A0: le bilan des effectifs compte les têtes (maintenues, transférées, dans le Pool 1 ou le Pool 2, saisies comme partantes), le bilan des capacités compte les ETP (maintien, TSA, transfert, réduction), le bilan des fonctions compare la capacité prévue au besoin minimal au Jour 1 et après la fin du TSA. Toute anomalie apparaît comme remarque.',
    },
    tsa: {
      title: 'TSA et besoin minimal',
      text: 'Dans le «\u00A0Concepteur TOM\u00A0», un bloc fonctionnel porte la capacité TSA (ETP que Bank SE fournit à la succursale de l’acquéreur pour une durée limitée après la date du transfert), la durée du TSA en mois (vide = valeur par défaut du scénario, 36 sans scénario) et le besoin minimal opérationnel déterminé par le comité d’entreprise (§ 87 al. 1 n°\u00A07 BetrVG). La règle est situation actuelle = maintien + TSA + transfert + réduction. Le cockpit montre l’évolution du TSA et avertit de la capacité résiduelle («\u00A0stranded capacity\u00A0»)\u00A0: capacité sans activité de suite une fois le TSA terminé.',
    },
    scenarios: {
      title: 'Scénarios',
            text: 'La section «\u00A0Scénarios\u00A0» du «\u00A0Concepteur TOM\u00A0» (Bank SE uniquement) conserve plusieurs variantes du TOM côte à côte, par exemple le plan de la direction et la contre-proposition du comité d’entreprise. Les scénarios ne sont créés que sur demande expresse\u00A0; la comparaison met en regard indicateurs, blocs fonctionnels et départements concernés, et existe aussi dans le cockpit.',
    },
    explorer: {
      title: 'Explorateur de l’organisation',
            text: 'Dans le cockpit, l’explorateur montre les unités de Bank SE avec ETP et têtes, triage (Bank SE, acquéreur § 613a, hybride) et maturité\u00A0; les deux se gèrent dans la situation actuelle, aussi pour plusieurs unités à la fois. «\u00A0Appliquer le périmètre au TOM\u00A0» préremplit les ETP maintenus et transférés des blocs fonctionnels à partir du triage. Clavier\u00A0: les flèches déplacent le repère, → déplie, ← replie, Entrée déplie ou replie (sans subordonnés\u00A0: cible le sous-arbre), Espace sélectionne, * déplie tous les éléments de même niveau, Ctrl+A sélectionne toutes les unités visibles, Échap annule la sélection.',
    },
    mandate: {
      title: 'Mandat transitoire',
      text: 'La veille des délais compte, à partir de la date du transfert (Jour 1), le délai du mandat transitoire (§ 21a BetrVG) et l’affiche sous forme de feu tricolore. Le mandat prend fin au plus tard six mois après la date du transfert\u00A0; un accord d’entreprise ou une convention collective peut le prolonger de six mois supplémentaires au plus, soit douze mois au maximum. La date du transfert, la commission électorale et la prolongation se saisissent dans la section «\u00A0Mandat transitoire\u00A0». Le calcul du délai ne vérifie pas les conditions du mandat transitoire\u00A0; le cockpit les indique pour confirmation.',
    },
    posting: {
      title: 'Publications de postes (§ 93 BetrVG)',
      text: 'Pour les postes de la succursale de l’acquéreur ayant une capacité libre, le cockpit indique les cas obligatoires et affiche le courrier du comité d’entreprise demandant la publication interne. Une proposition d’affectation issue du transfert d’entreprise (§ 613a BGB) couvre le poste.',
    },
    documents: {
      title: 'Modèles de décision 1 et 2',
      text: 'Le modèle de décision 1 relève de Bank SE, le modèle de décision 2 de la succursale de l’acquéreur\u00A0; tous deux peuvent être consultés depuis le cockpit. Ils contiennent une section avec les évaluations du cockpit dès qu’il y a quelque chose à signaler (par exemple TSA, besoin minimal, triage ou date de transfert)\u00A0; un extrait (ciblage, XML partiel) ne la contient pas. Les modèles eux-mêmes restent en allemand.',
    },
  },

  powerpoint: {
    heading: 'PowerPoint dans le design de l’entreprise',
    design: {
      title: 'Charger le design',
      text: '«\u00A0Export / Partage\u00A0» → «\u00A0Charger le design PowerPoint depuis un modèle …\u00A0» lit la police, les couleurs et la zone sûre d’un modèle local (.potx, .pptx). Le modèle n’est lu que dans le navigateur\u00A0; le logo, les textes et les propriétés du modèle restent intacts, et les couleurs de signalisation des points de contrôle sont les mêmes dans chaque design.',
    },
    master: {
      title: 'Logo et masque du modèle',
      text: 'Dans PowerPoint, créer une nouvelle présentation à partir du modèle d’entreprise, puis Accueil → Nouvelle diapositive → «\u00A0Réutiliser les diapositives …\u00A0», choisir le fichier exporté et laisser «\u00A0Conserver la mise en forme source\u00A0» désactivé. Les diapositives reprennent alors le masque, le logo et le pied de page du modèle. Ensuite, attribuer via Accueil → Disposition la disposition indiquée par la boîte de dialogue\u00A0: la zone sûre n’est calculée que pour celle-ci.',
    },
  },

  privacy: {
    text: 'Toutes les données restent dans le navigateur sur cet ordinateur\u00A0; aucune donnée n’est transmise à un serveur. La documentation détaillée se trouve dans le',
    readme: 'README du projet',
  },

  versionLabel: 'Version',

  version: {
    tooltip: (version: string, builtAt: string, note: string) => `${version} du ${builtAt}\n${note}`,
    copy: 'Copier les informations de version',
    copied: '✓ Copié\u00A0!',
    failed: 'Copie impossible',
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = {
  sameAsGerman: {
    // „Orange“, „Indigo“, „Version“, die Taste „Esc“ und „Titel:“ lauten englisch bzw. französisch wie deutsch
    en: ['label', 'colors.more.orange.name', 'colors.more.indigo.name', 'shortcuts.close.keys', 'versionLabel'],
    fr: ['colors.more.orange.name', 'colors.more.indigo.name', 'versionLabel'],
  },
  placeholders: [],
  samples: {},
}
