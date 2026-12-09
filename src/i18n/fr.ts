import type { Messages } from './de.ts'
import { AREAS } from './areas/index.ts'

/**
 * Französisches Wörterbuch der Oberfläche. Typografie: vor „:“, „;“ und innerhalb von « » steht ein geschütztes Leerzeichen
 * (\u00A0), damit Satzzeichen nie allein am Zeilenanfang stehen. Die Tests prüfen das.
 */
export const fr: Messages = {
  app: {
    pageTitle: 'BR-OrgBoard – Analyse de réorganisation',
    subtitle: 'Analyse de réorganisation pour le comité d’entreprise (Betriebsrat) · fonctionne localement dans le navigateur',
    ...AREAS.app.fr,
  },

  language: {
    groupLabel: 'Langue de l’interface',
    groupTitle:
      'Langue de l’interface et préréglage pour les diapositives PowerPoint. Les modèles de décision destinés au comité d’entreprise restent toujours en allemand.',
  },

  document: {
    germanOnlyNote: 'Toujours généré en allemand.',
    germanOnlyBanner:
      'Les modèles de décision officiels du comité d’entreprise (BR) sont toujours générés en allemand (langue des procédures prévues par la BetrVG), quelle que soit la langue de l’interface.',
  },

  tabs: {
    groupLabel: 'Vue',
    org: 'Organigramme (actuel / cible)',
    tom: 'Concepteur TOM (planification en ETP)',
    cockpit: 'Cockpit de restructuration',
    capabilitiesSuffix: ' blocs fonctionnels',
  },

  menu: {
    file: {
      label: 'Fichier / Projet',
      title: 'Ouvrir, enregistrer, XML partiel pour les grandes organisations et export de transition pour le nouvel employeur',
      openMarkdown: {
        label: 'Ouvrir un modèle (.md)',
        title: 'Ouvre un modèle de décision enregistré avec «\u00A0Enregistrer en Markdown (.md)\u00A0», données comprises',
      },
      openXml: {
        label: 'Ouvrir un XML (.xml)',
        title: 'Ouvre un jeu de données enregistré avec «\u00A0Enregistrer en XML\u00A0», TOM compris',
      },
      saveMarkdown: {
        label: 'Enregistrer en Markdown (.md)',
        title:
          'Enregistre le modèle de décision avec le jeu de données complet (actuel, cible, pool, TOM)\u00A0; «\u00A0Ouvrir un modèle\u00A0» le recharge',
      },
      saveXml: {
        label: 'Enregistrer en XML (.xml)',
        title:
          'Enregistre localement le jeu de données complet (actuel, cible, pool et TOM) dans un fichier XML. «\u00A0Ouvrir un XML\u00A0» le recharge.',
      },
      saveXmlFocus: {
        label: 'Enregistrer en XML\u00A0: extrait ciblé (.xml)',
        title:
          'Enregistre l’extrait ciblé (sous-arbre avec blocs fonctionnels et personnes du pool associés) en XML partiel. ' +
          'Ce n’est pas une sauvegarde du jeu de données complet\u00A0; avec l’état complet sélectionné au-dessus des arbres, cette entrée enregistre tout.',
      },
      focusXml: {
        label: 'XML partiel\u00A0: enregistrer le sous-arbre ciblé',
        title: 'Enregistre le sous-arbre ciblé avec les blocs fonctionnels et les personnes du pool associés en XML partiel',
        titleNeedsFocus: 'Cibler d’abord un sous-arbre via le menu d’actions d’une tuile',
      },
      splitXml: { label: 'XML partiel\u00A0: découper par divisions/départements …' },
      mergeXml: { label: 'XML partiel\u00A0: fusionner …' },
      carveOut: {
        label: 'Export de transition\u00A0: postes supprimés / transférés (nouvel employeur) …',
        title:
          'Crée un jeu de données distinct pour le nouvel employeur (§ 613a BGB, mandat transitoire § 21a BetrVG)\u00A0: ' +
          'situation actuelle vide, postes transférés dans la situation cible avec propositions d’affectation',
      },
    },
    export: {
      label: 'Export / Partage',
      title:
        'Partager le modèle de décision en fichier Word, l’organigramme en PowerPoint, par Outlook ou en CSV pour les Ressources humaines (Excel)',
      word: { label: 'Modèle de décision Word (.docx)', title: 'Télécharger le modèle de décision en fichier Word' },
      outlook: { label: 'Brouillon Outlook (.eml)' },
      copyMail: { label: 'Copier comme e-mail (Ctrl+V)' },
      pptxBoth: {
        label: 'PowerPoint\u00A0: actuel & cible (.pptx)',
        title:
          'Synthèse de direction, organigrammes actuel et cible (de haut en bas, 16:9) avec codes couleur BetrVG et pool de ' +
          'collaborateurs dans un fichier PowerPoint modifiable\u00A0; avec un TOM, aussi le bilan TOM',
      },
      pptxSoll: {
        label: 'PowerPoint\u00A0: organigramme cible uniquement (.pptx)',
        title: 'Uniquement l’organigramme cible avec codes couleur BetrVG et le pool de collaborateurs',
      },
      pptxIst: { label: 'PowerPoint\u00A0: organigramme actuel uniquement (.pptx)', title: 'Uniquement l’organigramme actuel' },
      pptxLanguagesHint: 'Vous choisissez les langues des diapositives (allemand, anglais, français) à l’étape suivante.',
      design: {
        label: 'Charger le design PowerPoint depuis un modèle …',
        labelActive: 'Design PowerPoint\u00A0: actif (modifier …)',
        title:
          'Lit un modèle PowerPoint local (.potx, .pptx) dans le navigateur et applique sa police, ses couleurs et sa zone sûre aux ' +
          'exports PowerPoint\u00A0; le logo, le masque et les textes du modèle sont exclus',
        titleActive:
          'Les exports PowerPoint utilisent le design d’un modèle lu localement\u00A0: le modifier ou revenir à la conception par défaut',
      },
      csvData: {
        label: 'CSV\u00A0: toutes les données pour les RH (.csv)',
        title:
          'Données pour les Ressources humaines\u00A0: UTF-8 avec BOM, point-virgule et virgule décimale – s’ouvre directement dans Excel avec les paramètres régionaux allemands ou français',
      },
      csvTom: { label: 'CSV\u00A0: bilan TOM (.csv)', titleUnavailable: 'Le TOM ne contient pas encore de blocs fonctionnels' },
    },
    print: { label: 'Aperçu / PDF', title: 'Afficher, imprimer ou enregistrer le modèle de décision en PDF' },
    help: { label: 'Aide\u00A0: guide rapide et légende des couleurs', title: 'Aide\u00A0: guide rapide, légende des couleurs et raccourcis clavier' },
  },

  pptxExport: {
    title: 'Export PowerPoint',
    intro:
      'L’organigramme est créé sous forme de fichier PowerPoint modifiable (16:9). Un fichier distinct est créé pour chaque langue choisie.',
    scopeLegend: 'Contenu',
    scope: {
      both: 'Actuel & cible (avec synthèse de direction)',
      soll: 'Organigramme cible uniquement',
      ist: 'Organigramme actuel uniquement',
    },
    languagesLegend: 'Langues des diapositives',
    languagesHint:
      'Les titres, libellés, légendes et points de contrôle sont traduits. Les noms, intitulés de poste et textes personnels restent ' +
      'inchangés\u00A0; les références légales restent en allemand (p. ex. «\u00A0§ 99 BetrVG\u00A0»).',
    atLeastOne: 'Veuillez choisir au moins une langue.',
    fileNames: (names: string) => `Noms des fichiers\u00A0: ${names}`,
    multipleDownloads: (count: number) =>
      `Le navigateur télécharge ${count} fichiers l’un après l’autre et peut demander s’il est autorisé à enregistrer plusieurs fichiers.`,
    designActive: 'Le design PowerPoint du modèle choisi s’applique à tous les fichiers.',
    cancel: 'Annuler',
    create: (count: number) => (count === 1 ? 'Créer le fichier' : `Créer ${count} fichiers`),
    success: (fileNames: readonly string[], withDesign: boolean) => {
      const design = withDesign ? ' dans le design du modèle choisi' : ''
      return fileNames.length === 1
        ? `Fichier PowerPoint «\u00A0${fileNames[0]}\u00A0» créé (dossier de téléchargement du navigateur)${design}.`
        : `${fileNames.length} fichiers PowerPoint créés dans le dossier de téléchargement du navigateur\u00A0: ${fileNames.join(', ')}${design}.`
    },
    error: 'Le fichier PowerPoint n’a pas pu être créé. Veuillez enregistrer l’état en Markdown (.md) et recharger la page.',
    errorPartial: (done: number, total: number) =>
      `${done} fichiers PowerPoint sur ${total} ont été créés, puis une erreur s’est produite. Veuillez enregistrer l’état en Markdown (.md) et recharger la page.`,
  },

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

  structureRoles: {
    vorstand: 'Directoire',
    bereichsleitung: 'Direction de division',
    abteilungsleitung: 'Direction de département',
    gruppenleitung: 'Direction de groupe',
    teamleitung: 'Responsable d’équipe / de domaine',
    fachstruktur: 'Filière d’expertise',
  },

  balanceText: AREAS.balanceText.fr,
  cockpit: AREAS.cockpit.fr,
  common: AREAS.common.fr,
  edit: AREAS.edit.fr,
  explorer: AREAS.explorer.fr,
  findings: AREAS.findings.fr,
  governance: AREAS.governance.fr,
  hearing: AREAS.hearing.fr,
  help: AREAS.help.fr,
  mandateText: AREAS.mandateText.fr,
  perimeterText: AREAS.perimeterText.fr,
  personText: AREAS.personText.fr,
  pool: AREAS.pool.fr,
  quickInput: AREAS.quickInput.fr,
  scenarioText: AREAS.scenarioText.fr,
  scenarioUi: AREAS.scenarioUi.fr,
  summary: AREAS.summary.fr,
  tom: AREAS.tom.fr,
  tomText: AREAS.tomText.fr,
  transfer: AREAS.transfer.fr,
  tree: AREAS.tree.fr,
}
