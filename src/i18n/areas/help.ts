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
