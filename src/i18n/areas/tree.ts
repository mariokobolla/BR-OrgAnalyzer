import type { Locale } from '../locale.ts'
import type { AreaExemptions } from './types.ts'

/**
 * TreeToolbar (Suche, Filter, Fokus-Pfad) und OrgTreeView (Kacheln, Hinweise, Aktionen). Die deutsche Fassung muss den
 * bisherigen Texten Zeichen für Zeichen entsprechen. Die Beschriftungen der Filtermodi stehen auch als `TREE_FILTER_MODES`
 * in treeFilter.ts (bleiben deutsch); die Oberfläche liest sie je Kennung aus `toolbar.modes`.
 */
export const de = {
  /** TreeToolbar: Leiste über den beiden Bäumen */
  toolbar: {
    region: 'Suche, Filter und Navigation',
    search: {
      placeholder: 'Suchen: Name, Personalnummer, Stellen-ID, Jobtitel oder Abteilung',
      label: 'Stellen suchen',
      title: 'Mehrere Wörter müssen alle vorkommen; Groß-/Kleinschreibung und Umlaute spielen keine Rolle. Tastenkürzel: Strg+F',
    },
    modeGroup: 'Filtermodus',
    /** Beschriftung und Erläuterung der Filtermodi je Kennung (`TreeFilterMode`) */
    modes: {
      all: { label: 'Alle', hint: 'Alle Stellen; nur die Suche schränkt ein' },
      changes: {
        label: 'Nur Änderungen (§ 99 / § 93 / Wegfall / Zugang)',
        hint: 'Stellen mit einem Prüfpunkt an der Kachel, z. B. Versetzung, neue Stelle, Wegfall oder Zugang',
      },
      brOnly: { label: 'Nur BR-Zuständig', hint: 'Stellen an Standorten in der Zuständigkeit des Betriebsrats' },
      conflicts: {
        label: 'Nur Governance-/OBS-Konflikte',
        hint: 'Stellen mit Befund zur Kompetenzordnung (Buch-Symbol) oder zur Regelungsabrede (OBS)',
      },
    },
    expandAll: { label: 'Alles aufklappen', title: 'Alle Äste in IST und SOLL aufklappen' },
    collapseAll: { label: 'Alles zuklappen', title: 'Alle Äste in IST und SOLL zuklappen' },
    expandChanges: {
      label: 'Nur geänderte Äste aufklappen',
      title: 'Klappt nur die Äste auf, unter denen etwas geändert ist (§ 99, § 93, Wegfall, Zugang …); alles andere wird zugeklappt',
      titleNoChanges: 'Es gibt noch keine geplanten Änderungen',
    },
    /** Tooltip der gesperrten Schaltflächen, solange gefiltert wird */
    whileFiltering: 'Beim Filtern stehen alle Treffer aufgeklappt.',
    applying: 'Filter wird angewandt …',
    matches: {
      label: 'Treffer:',
      /**
       * Treffer je Baum; `_positions` (Stellen im SOLL) bestimmt nur die Mehrzahl im Englischen und Französischen. Im
       * Deutschen steht „Stellen“ wie bisher auch bei einer einzigen Stelle.
       */
      count: (istShown: string, istTotal: string, sollShown: string, sollTotal: string, _positions: number) =>
        `IST ${istShown} von ${istTotal} · SOLL ${sollShown} von ${sollTotal} Stellen`,
      context: 'Führungskräfte über Treffern bleiben gedimmt sichtbar',
    },
    reset: { label: 'Filter zurücksetzen', title: 'Suche und Filter zurücksetzen' },
    focus: {
      region: 'Fokus-Pfad',
      label: 'Fokus:',
      root: 'Gesamtbank',
      rootTitle: 'Fokus aufheben: gesamte Organisation',
      clear: 'Fokus aufheben',
    },
  },

  /** OrgTreeView: Kopf der Kachel */
  tile: {
    vacant: 'Vakant',
    shared: (headcount: number) => `Geteilte Stelle (${headcount} Personen)`,
    noTitle: 'ohne Bezeichnung',
    personnelNumber: (number: string) => `Personalnummer ${number}`,
    fteTitle: 'Stellenanteil in FTE (1,0 = Vollzeit)',
    fte: (fte: string) => `[${fte} FTE]`,
    capacityTitle: 'Kapazität der Planstelle in FTE (höchstens 1,0); mehrere Personen können sich die Stelle teilen',
    capacity: (fte: string) => `[Kapazität ${fte} FTE]`,
    /** Tooltip des Standort-Kürzels; `location` ist der Name des Standorts (oder das Kürzel, wenn er unbekannt ist) */
    withinBr: (location: string) => `${location} – BR-Zuständigkeit gegeben`,
    outsideBr: (location: string) => `${location} – außerhalb der BR-Zuständigkeit`,
    internal: { tag: 'INT', title: 'Intern' },
    external: { tag: 'EXT', title: 'Extern' },
    /** Stelle für leitende Angestellte (§ 5 Abs. 3 BetrVG) */
    executive: { tag: 'LA', title: 'Leitende Angestellte (§ 5 Abs. 3 BetrVG): Mitteilung nach § 105 BetrVG statt § 99 BetrVG' },
    grade: { label: (id: string) => `Grade von ${id}`, title: 'Grade', none: 'G –' },
  },

  /** OrgTreeView: Auf- und Zuklappen, Filter */
  branch: {
    show: (id: string) => `Unterstellte Stellen von ${id} einblenden`,
    hide: (id: string) => `Unterstellte Stellen von ${id} ausblenden`,
    whileFiltering: 'Beim Filtern stehen alle Treffer aufgeklappt',
    /** Im Deutschen steht „Stellen“ wie bisher auch bei einer einzigen Stelle */
    hidden: (count: number) => `${count} unterstellte Stellen ausgeblendet`,
    context: 'Führungskraft eines Treffers',
    hiddenByFilter: (count: number) => `${count} ${count === 1 ? 'Stelle' : 'Stellen'} durch Filter ausgeblendet`,
  },

  /** OrgTreeView: Besetzung der Stelle (mehrere Personen, Teilvakanz, Überbelegung) */
  occupants: {
    list: (id: string) => `Besetzung von ${id}`,
    dragTitle: 'Person per Drag & Drop auf eine Stelle mit freier Kapazität oder in den Pool ziehen',
    /** Arbeitszeitanteil der Person: „60 % (0,6 FTE)“ */
    share: (percent: string, fte: string) => `${percent} (${fte} FTE)`,
    release: {
      label: (name: string, id: string) => `${name} von Stelle ${id} lösen`,
      title: 'Person von der Stelle lösen (Pool oder Austritt); die andere Besetzung bleibt',
    },
    partVacancy: (percent: string, fte: string) => `[Teilvakanz: ${percent} / ${fte} FTE offen]`,
    overbooked: (occupied: string, occupiedFte: string, capacity: string) =>
      `Überbelegung: ${occupied} (${occupiedFte} FTE) bei einer Kapazität von ${capacity} – Ziff. 6 Kompetenzordnung`,
  },

  /** OrgTreeView: Besetzungsvorschläge (§ 613a-Zuordnung) */
  suggestions: {
    list: (id: string) => `Besetzungsvorschläge für ${id}`,
    title: 'Besetzungsvorschlag (§ 613a BGB): Die Stelle bleibt vakant, bis der Vorschlag übernommen wird',
    label: 'Vorschlag (§ 613a):',
    external: 'extern',
    accept: {
      label: 'Vorschlag übernehmen',
      aria: (name: string, id: string) => `Vorschlag ${name} für Stelle ${id} übernehmen`,
      title: 'Die vorgeschlagene Person auf diese Stelle setzen; sie verschwindet aus Pool 1 bzw. Pool 2',
      /** Gesperrt, weil die Person dem Übergang widersprochen hat (Stand bei der Bank SE) */
      blocked:
        'Widerspruch erfasst (§ 613a Abs. 6 BGB): Die Person bleibt bei der Bank SE und kann diese Stelle nicht besetzen',
    },
  },

  /** OrgTreeView: Hinweise beim Ziehen und über dem Baum */
  drop: {
    fill: 'Loslassen: Stelle besetzen oder unterstellen',
    person: 'Loslassen: Person auf diese Stelle setzen',
    fromPool: 'Loslassen: Person aus dem Pool auf diese Stelle setzen',
    topLevel: 'Hier ablegen: oberste Ebene (ohne Führungskraft)',
  },
  hints: { move: 'Kacheln per Drag & Drop umhängen.', viewOnly: 'Nur zur Ansicht.' },
  /** Der gezeigte Baum ist leer: noch keine Stellen bzw. keine Treffer; „Neue Stelle“ nennt die Schaltfläche über dem Baum (Bereich `app`) */
  empty: { none: 'Noch keine Stellen. Mit „Neue Stelle“ beginnen.', noMatch: 'Keine Stelle erfüllt Suche und Filter.' },

  /** OrgTreeView: Prüfpunkte (Texte liefert `describeFinding`) und Befunde zur Kompetenzordnung (Buch-Symbol) */
  findings: { outsideBr: (measure: string) => `${measure} (außerhalb BR-Zuständigkeit)` },
  governance: {
    label: (count: number, details: string) => `Bank-Governance, ${count} ${count === 1 ? 'Hinweis' : 'Hinweise'}: ${details}`,
    title: (details: string) => `Bank-Governance (nicht blockierend)\n${details}`,
  },

  /** OrgTreeView: Schaltflächen an der Stelle mit freier Kapazität */
  fill: {
    vacantLabel: (id: string) => `Vakante Stelle ${id} mit vorhandener Person besetzen`,
    partLabel: (id: string) => `Teilvakanz der Stelle ${id} mit vorhandener Person besetzen`,
    vacant: 'Mit vorhandener Person besetzen',
    part: 'Teilvakanz besetzen',
  },

  /** OrgTreeView: Aktionen am Rand der Kachel */
  actions: {
    focus: { label: (id: string) => `Auf Teilbaum von ${id} fokussieren`, title: 'Auf Teilbaum fokussieren' },
    add: { label: (id: string) => `Neue Stelle unter ${id}`, title: 'Neue unterstellte Stelle' },
    edit: { label: (id: string) => `${id} bearbeiten`, title: 'Bearbeiten' },
    remove: { label: (id: string) => `${id} entfernen`, title: 'Stelle entfernen' },
  },
}

export const en: typeof de = {
  toolbar: {
    region: 'Search, filter and navigation',
    search: {
      placeholder: 'Search: name, personnel number, position ID, job title or department',
      label: 'Search positions',
      title: 'All words must appear; case, umlauts and accents do not matter. Keyboard shortcut: Ctrl+F',
    },
    modeGroup: 'Filter mode',
    modes: {
      all: { label: 'All', hint: 'All positions; only the search narrows them down' },
      changes: {
        label: 'Changes only (§ 99 / § 93 / removal / new hire)',
        hint: 'Positions with a review item on the tile, e.g. transfer, new position, removal or new hire',
      },
      brOnly: { label: 'Works council jurisdiction only', hint: 'Positions at locations within the works council’s jurisdiction' },
      conflicts: {
        label: 'Governance / OBS conflicts only',
        hint: 'Positions with a finding on the Competence Regulations (Kompetenzordnung, book icon) or on the group agreement (Regelungsabrede, OBS)',
      },
    },
    expandAll: { label: 'Expand all', title: 'Expand all branches in the current and target state' },
    collapseAll: { label: 'Collapse all', title: 'Collapse all branches in the current and target state' },
    expandChanges: {
      label: 'Expand changed branches only',
      title: 'Expands only the branches with a change below them (§ 99, § 93, removal, new hire …); everything else is collapsed',
      titleNoChanges: 'There are no planned changes yet',
    },
    whileFiltering: 'While filtering, all matches are expanded.',
    applying: 'Applying filter …',
    matches: {
      label: 'Matches:',
      count: (istShown: string, istTotal: string, sollShown: string, sollTotal: string, positions: number) =>
        `current ${istShown} of ${istTotal} · target ${sollShown} of ${sollTotal} ${positions === 1 ? 'position' : 'positions'}`,
      context: 'Managers above matches stay visible, dimmed',
    },
    reset: { label: 'Reset filter', title: 'Reset search and filter' },
    focus: {
      region: 'Focus path',
      label: 'Focus:',
      root: 'Entire organisation',
      rootTitle: 'Clear focus: entire organisation',
      clear: 'Clear focus',
    },
  },

  tile: {
    vacant: 'Vacant',
    shared: (headcount: number) => `Shared position (${headcount} persons)`,
    noTitle: 'no title',
    personnelNumber: (number: string) => `Personnel number ${number}`,
    fteTitle: 'Position share in FTE (1.0 = full-time)',
    fte: (fte: string) => `[${fte} FTE]`,
    capacityTitle: 'Capacity of the position in FTE (at most 1.0); several persons can share the position',
    capacity: (fte: string) => `[Capacity ${fte} FTE]`,
    withinBr: (location: string) => `${location} – within works council (BR) jurisdiction`,
    outsideBr: (location: string) => `${location} – outside works council (BR) jurisdiction`,
    internal: { tag: 'INT', title: 'Internal' },
    external: { tag: 'EXT', title: 'External' },
    executive: {
      tag: 'EXEC',
      title: 'Executive employees (§ 5 para. 3 BetrVG): notification under § 105 BetrVG instead of § 99 BetrVG',
    },
    grade: { label: (id: string) => `Grade of ${id}`, title: 'Grade', none: 'G –' },
  },

  branch: {
    show: (id: string) => `Show subordinate positions of ${id}`,
    hide: (id: string) => `Hide subordinate positions of ${id}`,
    whileFiltering: 'While filtering, all matches are expanded',
    hidden: (count: number) => `${count} subordinate ${count === 1 ? 'position' : 'positions'} hidden`,
    context: 'Manager of a match',
    hiddenByFilter: (count: number) => `${count} ${count === 1 ? 'position' : 'positions'} hidden by filter`,
  },

  occupants: {
    list: (id: string) => `Occupants of ${id}`,
    dragTitle: 'Drag the person onto a position with free capacity or into the pool',
    share: (percent: string, fte: string) => `${percent} (${fte} FTE)`,
    release: {
      label: (name: string, id: string) => `Release ${name} from position ${id}`,
      title: 'Release the person from the position (pool or departure); the other occupant remains',
    },
    partVacancy: (percent: string, fte: string) => `[Part-vacancy: ${percent} / ${fte} FTE open]`,
    overbooked: (occupied: string, occupiedFte: string, capacity: string) =>
      `Over-occupancy: ${occupied} (${occupiedFte} FTE) against a capacity of ${capacity} – No. 6 Competence Regulations (Kompetenzordnung)`,
  },

  suggestions: {
    list: (id: string) => `Staffing proposals for ${id}`,
    title: 'Staffing proposal (§ 613a BGB): the position stays vacant until the proposal is accepted',
    label: 'Proposal (§ 613a):',
    external: 'external',
    accept: {
      label: 'Accept proposal',
      aria: (name: string, id: string) => `Accept proposal ${name} for position ${id}`,
      title: 'Place the proposed person on this position; the person leaves Pool 1 or Pool 2',
      blocked:
        'Objection recorded (§ 613a para. 6 BGB): the person stays with Bank SE and cannot fill this position',
    },
  },

  drop: {
    fill: 'Drop: fill the position or place beneath it',
    person: 'Drop: place the person on this position',
    fromPool: 'Drop: place the person from the pool on this position',
    topLevel: 'Drop here: top level (without manager)',
  },
  hints: { move: 'Drag and drop tiles to move them.', viewOnly: 'View only.' },
  empty: { none: 'No positions yet. Start with “New position”.', noMatch: 'No position matches the search and filter.' },

  findings: { outsideBr: (measure: string) => `${measure} (outside works council jurisdiction)` },
  governance: {
    label: (count: number, details: string) => `Bank governance, ${count} ${count === 1 ? 'note' : 'notes'}: ${details}`,
    title: (details: string) => `Bank governance (non-blocking)\n${details}`,
  },

  fill: {
    vacantLabel: (id: string) => `Fill vacant position ${id} with an existing person`,
    partLabel: (id: string) => `Fill the part-vacancy of position ${id} with an existing person`,
    vacant: 'Fill with existing person',
    part: 'Fill part-vacancy',
  },

  actions: {
    focus: { label: (id: string) => `Focus on the sub-tree of ${id}`, title: 'Focus on sub-tree' },
    add: { label: (id: string) => `New position under ${id}`, title: 'New subordinate position' },
    edit: { label: (id: string) => `Edit ${id}`, title: 'Edit' },
    remove: { label: (id: string) => `Remove ${id}`, title: 'Remove position' },
  },
}

export const fr: typeof de = {
  toolbar: {
    region: 'Recherche, filtre et navigation',
    search: {
      placeholder: 'Rechercher\u00A0: nom, matricule, ID du poste, intitulé de poste ou département',
      label: 'Rechercher des postes',
      title:
        'Tous les mots doivent apparaître\u00A0; la casse, les trémas et les accents sont sans importance. Raccourci clavier\u00A0: Ctrl+F',
    },
    modeGroup: 'Mode de filtrage',
    modes: {
      all: { label: 'Tous', hint: 'Tous les postes\u00A0; seule la recherche restreint l’affichage' },
      changes: {
        label: 'Modifications uniquement (§ 99 / § 93 / suppression / embauche)',
        hint: 'Postes avec un point de contrôle sur la tuile, p. ex. mutation, nouveau poste, suppression ou embauche',
      },
      brOnly: {
        label: 'Compétence du BR uniquement',
        hint: 'Postes situés sur des sites relevant de la compétence du comité d’entreprise',
      },
      conflicts: {
        label: 'Conflits de gouvernance / OBS uniquement',
        hint: 'Postes avec un constat sur le règlement des compétences (Kompetenzordnung, icône de livre) ou sur l’accord de groupe (Regelungsabrede, OBS)',
      },
    },
    expandAll: { label: 'Tout déplier', title: 'Déplier toutes les branches de la situation actuelle et de la situation cible' },
    collapseAll: { label: 'Tout replier', title: 'Replier toutes les branches de la situation actuelle et de la situation cible' },
    expandChanges: {
      label: 'Déplier uniquement les branches modifiées',
      title:
        'Ne déplie que les branches sous lesquelles quelque chose a changé (§ 99, § 93, suppression, embauche …)\u00A0; tout le reste est replié',
      titleNoChanges: 'Aucune modification planifiée pour l’instant',
    },
    whileFiltering: 'Pendant le filtrage, tous les résultats sont dépliés.',
    applying: 'Application du filtre …',
    matches: {
      label: 'Résultats\u00A0:',
      count: (istShown: string, istTotal: string, sollShown: string, sollTotal: string, positions: number) =>
        `actuel ${istShown} sur ${istTotal} · cible ${sollShown} sur ${sollTotal} ${positions < 2 ? 'poste' : 'postes'}`,
      context: 'Les supérieurs hiérarchiques des résultats restent visibles, estompés',
    },
    reset: { label: 'Réinitialiser le filtre', title: 'Réinitialiser la recherche et le filtre' },
    focus: {
      region: 'Chemin du ciblage',
      label: 'Ciblage\u00A0:',
      root: 'Ensemble de l’organisation',
      rootTitle: 'Annuler le ciblage\u00A0: toute l’organisation',
      clear: 'Annuler le ciblage',
    },
  },

  tile: {
    vacant: 'Vacant',
    shared: (headcount: number) => `Poste partagé (${headcount} personnes)`,
    noTitle: 'sans intitulé',
    personnelNumber: (number: string) => `Matricule ${number}`,
    fteTitle: 'Quote-part du poste en ETP (1,0 = temps plein)',
    fte: (fte: string) => `[${fte}\u00A0ETP]`,
    capacityTitle: 'Capacité du poste en ETP (au maximum 1,0)\u00A0; plusieurs personnes peuvent se partager le poste',
    capacity: (fte: string) => `[Capacité ${fte}\u00A0ETP]`,
    withinBr: (location: string) => `${location} – relève de la compétence du comité d’entreprise (BR)`,
    outsideBr: (location: string) => `${location} – hors compétence du comité d’entreprise (BR)`,
    internal: { tag: 'INT', title: 'Interne' },
    external: { tag: 'EXT', title: 'Externe' },
    executive: {
      tag: 'CD',
      title: 'Cadres dirigeants (§ 5 al. 3 BetrVG)\u00A0: information selon le § 105 BetrVG au lieu du § 99 BetrVG',
    },
    grade: { label: (id: string) => `Grade de ${id}`, title: 'Grade', none: 'G –' },
  },

  branch: {
    show: (id: string) => `Afficher les postes subordonnés de ${id}`,
    hide: (id: string) => `Masquer les postes subordonnés de ${id}`,
    whileFiltering: 'Pendant le filtrage, tous les résultats sont dépliés',
    hidden: (count: number) => `${count} ${count < 2 ? 'poste subordonné masqué' : 'postes subordonnés masqués'}`,
    context: 'Supérieur hiérarchique d’un résultat',
    hiddenByFilter: (count: number) => `${count} ${count < 2 ? 'poste masqué' : 'postes masqués'} par le filtre`,
  },

  occupants: {
    list: (id: string) => `Occupants de ${id}`,
    dragTitle: 'Déplacez la personne par glisser-déposer sur un poste à capacité libre ou dans le pool',
    share: (percent: string, fte: string) => `${percent} (${fte}\u00A0ETP)`,
    release: {
      label: (name: string, id: string) => `Détacher ${name} du poste ${id}`,
      title: 'Détacher la personne du poste (pool ou départ)\u00A0; l’autre occupant reste',
    },
    partVacancy: (percent: string, fte: string) => `[Vacance partielle\u00A0: ${percent} / ${fte}\u00A0ETP libre]`,
    overbooked: (occupied: string, occupiedFte: string, capacity: string) =>
      `Sur-occupation\u00A0: ${occupied} (${occupiedFte}\u00A0ETP) pour une capacité de ${capacity} – Point 6 du règlement des compétences (Kompetenzordnung)`,
  },

  suggestions: {
    list: (id: string) => `Propositions d’affectation pour ${id}`,
    title: 'Proposition d’affectation (§ 613a BGB)\u00A0: le poste reste vacant tant que la proposition n’est pas acceptée',
    label: 'Proposition (§ 613a)\u00A0:',
    external: 'externe',
    accept: {
      label: 'Accepter la proposition',
      aria: (name: string, id: string) => `Accepter la proposition ${name} pour le poste ${id}`,
      title: 'Placer la personne proposée sur ce poste\u00A0; elle disparaît du Pool 1 ou du Pool 2',
      blocked:
        'Opposition saisie (§ 613a al. 6 BGB)\u00A0: la personne reste chez Bank SE et ne peut pas occuper ce poste',
    },
  },

  drop: {
    fill: 'Relâcher\u00A0: pourvoir le poste ou placer sous celui-ci',
    person: 'Relâcher\u00A0: placer la personne sur ce poste',
    fromPool: 'Relâcher\u00A0: placer la personne du pool sur ce poste',
    topLevel: 'Déposer ici\u00A0: niveau supérieur (sans supérieur hiérarchique)',
  },
  hints: { move: 'Déplacez les tuiles par glisser-déposer.', viewOnly: 'Lecture seule.' },
  empty: {
    none: 'Aucun poste pour l’instant. Commencez par «\u00A0Nouveau poste\u00A0».',
    noMatch: 'Aucun poste ne correspond à la recherche et au filtre.',
  },

  findings: { outsideBr: (measure: string) => `${measure} (hors compétence du BR)` },
  governance: {
    label: (count: number, details: string) =>
      `Gouvernance bancaire, ${count} ${count < 2 ? 'remarque' : 'remarques'}\u00A0: ${details}`,
    title: (details: string) => `Gouvernance bancaire (non bloquant)\n${details}`,
  },

  fill: {
    vacantLabel: (id: string) => `Pourvoir le poste vacant ${id} avec une personne existante`,
    partLabel: (id: string) => `Pourvoir la vacance partielle du poste ${id} avec une personne existante`,
    vacant: 'Pourvoir avec une personne existante',
    part: 'Pourvoir la vacance partielle',
  },

  actions: {
    focus: { label: (id: string) => `Cibler le sous-arbre de ${id}`, title: 'Cibler le sous-arbre' },
    add: { label: (id: string) => `Nouveau poste sous ${id}`, title: 'Nouveau poste subordonné' },
    edit: { label: (id: string) => `Modifier ${id}`, title: 'Modifier' },
    remove: { label: (id: string) => `Retirer ${id}`, title: 'Retirer le poste' },
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = {
  sameAsGerman: {
    // Kürzel INT/EXT, „Grade“ und „G –“ sowie die Einheit FTE (nur im Englischen) lauten wie im Deutschen
    en: ['tile.fte', 'tile.internal.tag', 'tile.external.tag', 'tile.grade.title', 'tile.grade.none', 'occupants.share'],
    fr: ['tile.internal.tag', 'tile.external.tag', 'tile.grade.title', 'tile.grade.none'],
  },
  placeholders: [],
  // Die Zahl der Stellen bestimmt nur die Mehrzahl und steht nicht im Text
  samples: { 'toolbar.matches.count': { args: ['S1', 'S2', 'S3', 'S4', 12], placeholders: ['S1', 'S2', 'S3', 'S4'] } },
}
