import type { Locale } from '../locale.ts'
import type { AreaExemptions } from './types.ts'

/**
 * Hierarchischer Explorer (components/OrgExplorer.tsx): Leiste mit Suche und Seitenschalter IST/SOLL, Kennzahlen je Triage,
 * Spaltenköpfe des Baumgitters (Roll-up von FTE und Köpfen), Triage und Reifegrad je Einheit, Sammelauswahl und „Perimeter in
 * TOM übernehmen“. Die Bezeichnungen der Triage und der Reifegrade selbst stehen in `perimeterText` (utils/perimeter.ts).
 */
export const de = {
  /** Der Bereich als Ganzes: Beschriftung der Region für Screenreader */
  region: 'Organisationsexplorer',

  /** Leiste über dem Baumgitter: Suche, Seitenschalter, Einzelstellen, Auf- und Zuklappen */
  toolbar: {
    search: {
      label: 'Einheiten suchen',
      placeholder: 'Suchen: Name, Personalnummer, Stellen-ID, Jobtitel oder Abteilung',
      title: 'Mehrere Wörter müssen alle vorkommen; Groß-/Kleinschreibung und Umlaute spielen keine Rolle',
    },
    side: {
      group: 'Anzeige',
      ist: { label: 'IST', title: 'Aktuelle Organisation (IST): Triage und Reifegrad lassen sich hier pflegen' },
      soll: {
        label: 'SOLL',
        title: 'Geplante Organisation (SOLL): nur zur Ansicht; Triage und Reifegrad werden im IST gepflegt',
      },
    },
    leaves: {
      label: 'Einzelstellen anzeigen',
      title:
        'Zeigt auch Stellen ohne Unterstellte als eigene Zeilen; sonst fasst die Spalte „Eigene FTE“ sie je Einheit zusammen',
    },
    expandAll: { label: 'Alles aufklappen', title: 'Alle Einheiten aufklappen' },
    collapseAll: { label: 'Alles zuklappen', title: 'Alle Einheiten zuklappen' },
    /** Tooltip der gesperrten Schaltflächen, solange gesucht wird */
    whileSearching: 'Beim Suchen stehen alle Treffer aufgeklappt.',
    matches: (count: number) => `Treffer: ${count} · Einheiten über Treffern bleiben gedimmt sichtbar`,
  },

  /** Kennzahlen je Triage und je Reifegrad über dem Baumgitter (`summarizePerimeter`) */
  summary: {
    label: 'Perimeter-Übersicht',
    total: 'Gesamt',
    /** „Bank SE (Retained / Out-of-Scope): Stellen 340 · FTE 310,5 · Köpfe 352“ */
    chip: (label: string, values: string) => `${label}: ${values}`,
    values: (positions: string, fte: string, heads: string) => `Stellen ${positions} · FTE ${fte} · Köpfe ${heads}`,
    unitsOwn: (units: string) => `Einheiten mit eigener Triage: ${units}`,
    unitsOpen: (units: string) => `Einheiten ohne Triage: ${units}`,
    stagesLabel: 'Einheiten je Reifegrad',
    stage: (label: string, units: string) => `${label}: ${units}`,
  },

  /** „Perimeter in TOM übernehmen“ mit Rückfrage */
  seed: {
    button: {
      label: 'Perimeter in TOM übernehmen',
      title: 'Belegt Verbleib und Übergang der Funktionsblöcke aus der Triage vor; zuvor erscheint eine Rückfrage',
      unavailable: 'Nicht möglich: Das TOM hat noch keinen aus dem IST abgeleiteten Funktionsblock',
      onlyIst: 'Nur in der Ansicht IST möglich: Die Triage gehört zu den Einheiten des IST',
      viewOnly: 'Nur zur Ansicht: Der Explorer ist schreibgeschützt',
    },
    confirm: {
      region: 'Rückfrage: Perimeter in TOM übernehmen',
      title: 'Perimeter in das TOM übernehmen?',
      /** `retained` und `carveout`: die Bezeichnungen der Triage („Bank SE (…)“, „Käufer § 613a (Carve-Out)“) */
      text: (retained: string, carveout: string) =>
        'Verbleib und Übergang der Funktionsblöcke werden aus der Triage neu berechnet: ' +
        `Stellen der Einheiten „${carveout}“ gehen über, alle übrigen Stellen (auch hybride und nicht triagierte) bleiben in der ` +
        'Bank SE, der Abbau wird auf 0 gesetzt. ' +
        `Betroffen sind nur Funktionsblöcke mit mindestens einer Einheit „${retained}“ oder „${carveout}“; ` +
        'Blöcke, die nicht mehr zum IST passen, bleiben unverändert. ' +
        'Aufbau, TSA, Mindestbedarf und Begründung bleiben unberührt. „Rückgängig“ stellt den vorherigen Stand wieder her.',
    },
  },

  /** Sammelauswahl über dem Baumgitter */
  batch: {
    region: 'Sammelauswahl',
    none: 'Keine Einheit ausgewählt',
    count: (count: number) => `${count} ${count === 1 ? 'Einheit' : 'Einheiten'} ausgewählt`,
    selectVisible: {
      label: 'Alle sichtbaren auswählen',
      title: 'Wählt alle angezeigten Einheiten aus, unter einer Suche nur die Treffer und nicht die Einheiten darüber (Strg+A)',
    },
    clear: { label: 'Auswahl aufheben', title: 'Hebt die Auswahl auf (Esc)' },
    perimeter: { label: 'Triage setzen', unchanged: 'Unverändert', remove: 'Triage entfernen (erbt)' },
    stage: { label: 'Reifegrad setzen', unchanged: 'Unverändert', remove: 'Reifegrad entfernen (erbt)' },
    apply: {
      label: 'Auf Auswahl anwenden',
      title:
        'Setzt die gewählte Triage und den gewählten Reifegrad für alle ausgewählten Einheiten; „entfernen“ löscht die eigene Angabe, die Einheit erbt dann wieder',
    },
    applied: (count: number) => `Angewendet auf ${count} ${count === 1 ? 'Einheit' : 'Einheiten'}.`,
  },

  /** Baumgitter: Beschriftung, Spaltenköpfe und Tastaturhinweis */
  grid: {
    label: 'Organisationseinheiten mit Roll-up, Triage und Reifegrad',
    keysEdit:
      'Tastatur: Pfeiltasten bewegen die Markierung, → klappt auf, ← klappt zu, Enter klappt um (ohne Unterstellte: fokussiert), ' +
      'Leertaste wählt aus, * klappt alle Geschwister auf, Strg+A wählt alle sichtbaren aus, Esc hebt die Auswahl auf.',
    keysView:
      'Tastatur: Pfeiltasten bewegen die Markierung, → klappt auf, ← klappt zu, Enter oder Leertaste klappt um ' +
      '(Enter ohne Unterstellte: fokussiert), * klappt alle Geschwister auf.',
    columns: {
      select: 'Auswahl',
      unit: 'Einheit',
      ownFte: 'Eigene FTE',
      ownHeads: 'Eigene Köpfe',
      totalFte: 'FTE kaskadiert',
      totalHeads: 'Köpfe kaskadiert',
      ownFteTitle: 'FTE der Führungsstelle und ihrer unmittelbar unterstellten Einzelstellen, ohne Untereinheiten',
      ownHeadsTitle:
        'Köpfe (interne Personen) der Führungsstelle und ihrer unmittelbar unterstellten Einzelstellen, ohne Untereinheiten; Vakanzen und Externe zählen nicht',
      totalFteTitle: 'Roll-up: FTE des ganzen Teilbaums einschließlich aller Untereinheiten',
      totalHeadsTitle:
        'Roll-up: Köpfe (interne Personen) des ganzen Teilbaums; jede Teilzeitkraft zählt voll, Vakanzen und Externe zählen nicht',
      perimeter: 'Triage',
      stage: 'Reifegrad',
      actions: 'Aktionen',
    },
  },

  /** Zeilen des Baumgitters */
  row: {
    vacant: 'Vakant',
    noTitle: 'ohne Bezeichnung',
    leaf: {
      tag: 'Einzelstelle',
      title: 'Stelle ohne Unterstellte; Triage und Reifegrad stammen von der Einheit darüber',
    },
    toggle: {
      show: (id: string) => `Unterstellte Einheiten von ${id} einblenden`,
      hide: (id: string) => `Unterstellte Einheiten von ${id} ausblenden`,
    },
    select: (id: string) => `Einheit ${id} auswählen`,
    perimeter: (id: string) => `Triage von ${id}`,
    stage: (id: string) => `Reifegrad von ${id}`,
    focus: { label: (id: string) => `Auf Teilbaum von ${id} fokussieren`, title: 'Auf Teilbaum fokussieren' },
    positions: (positions: string) => `Stellen: ${positions}`,
    inherited: (id: string) => `Geerbt von Einheit ${id}`,
    /** `untriaged`: die Bezeichnung „Nicht triagiert“ */
    ownPerimeter: (untriaged: string) =>
      `Eigene Triage dieser Einheit; „${untriaged}“ entfernt sie (die Einheit erbt dann von der übergeordneten Einheit)`,
    defaultStage: 'Noch kein Reifegrad gesetzt: Es gilt der Standard',
    context: 'Einheit über einem Treffer',
    overhang: {
      label: 'Teilzeitüberhang',
      title: (heads: string, fte: string) =>
        `Teilzeitüberhang: Die Köpfe (${heads}) übersteigen die FTE (${fte}). ` +
        'Das Arbeitsrecht (§ 111 BetrVG, § 17 KSchG) zählt Köpfe, nicht FTE.',
    },
    frozen: {
      label: 'Eingefroren',
      title:
        'Reifegrad 4 (Beschluss gefasst / Frozen): Änderungen sind weiter möglich, sollten aber mit dem BR-Ausschuss abgestimmt werden',
    },
  },

  empty: {
    none: 'Keine Einheiten: Die Organisation enthält noch keine Stellen.',
    soll: 'Noch keine SOLL-Organisation.',
    noMatch: 'Keine Einheit erfüllt die Suche.',
  },

  hints: {
    inheritance:
      'Triage und Reifegrad gelten für die ganze Einheit, bis eine Untereinheit eine eigene Angabe trägt. Abgeblendete Werte sind geerbt oder Standard.',
    viewOnly: 'Nur zur Ansicht: Triage und Reifegrad lassen sich hier nicht ändern.',
    sollViewOnly: 'Das SOLL ist nur zur Ansicht: Triage und Reifegrad werden im IST gepflegt.',
  },
}

export const en: typeof de = {
  region: 'Organisation explorer',

  toolbar: {
    search: {
      label: 'Search units',
      placeholder: 'Search: name, personnel number, position ID, job title or department',
      title: 'All words must appear; case and umlauts do not matter',
    },
    side: {
      group: 'View',
      ist: { label: 'Current', title: 'Current organisation: triage and maturity can be maintained here' },
      soll: {
        label: 'Target',
        title: 'Target organisation: view only; triage and maturity are maintained in the current organisation',
      },
    },
    leaves: {
      label: 'Show individual positions',
      title:
        'Also shows positions without subordinates as rows of their own; otherwise the “Own FTE” column summarises them for each unit',
    },
    expandAll: { label: 'Expand all', title: 'Expand all units' },
    collapseAll: { label: 'Collapse all', title: 'Collapse all units' },
    whileSearching: 'While searching, all matches are expanded.',
    matches: (count: number) => `Matches: ${count} · Units above matches stay visible, dimmed`,
  },

  summary: {
    label: 'Perimeter overview',
    total: 'Total',
    chip: (label: string, values: string) => `${label}: ${values}`,
    values: (positions: string, fte: string, heads: string) => `Positions ${positions} · FTE ${fte} · Heads ${heads}`,
    unitsOwn: (units: string) => `Units with their own triage: ${units}`,
    unitsOpen: (units: string) => `Units without triage: ${units}`,
    stagesLabel: 'Units per maturity level',
    stage: (label: string, units: string) => `${label}: ${units}`,
  },

  seed: {
    button: {
      label: 'Apply perimeter to TOM',
      title: 'Pre-fills the remaining and transfer FTE of the functional blocks from the triage; asks for confirmation first',
      unavailable: 'Not possible: the TOM has no functional block derived from the current organisation yet',
      onlyIst: 'Only possible in the “Current” view: triage belongs to the units of the current organisation',
      viewOnly: 'View only: the explorer is read-only',
    },
    confirm: {
      region: 'Confirmation: apply perimeter to TOM',
      title: 'Apply the perimeter to the TOM?',
      text: (retained: string, carveout: string) =>
        'The remaining and transfer FTE of the functional blocks are recalculated from the triage: ' +
        `positions of units “${carveout}” are transferred, all other positions (including hybrid and untriaged ones) remain at ` +
        'Bank SE, and the reduction is set to 0. ' +
        `Only functional blocks with at least one unit “${retained}” or “${carveout}” are affected; ` +
        'blocks that no longer match the current organisation stay unchanged. ' +
        'Build-up, TSA, minimum demand and rationale are left untouched. “Undo” restores the previous state.',
    },
  },

  batch: {
    region: 'Bulk selection',
    none: 'No unit selected',
    count: (count: number) => `${count} ${count === 1 ? 'unit' : 'units'} selected`,
    selectVisible: {
      label: 'Select all visible',
      title: 'Selects all displayed units; during a search only the matches, not the units above them (Ctrl+A)',
    },
    clear: { label: 'Clear selection', title: 'Clears the selection (Esc)' },
    perimeter: { label: 'Set triage', unchanged: 'Unchanged', remove: 'Remove triage (inherit)' },
    stage: { label: 'Set maturity', unchanged: 'Unchanged', remove: 'Remove maturity (inherit)' },
    apply: {
      label: 'Apply to selection',
      title:
        'Sets the chosen triage and maturity for all selected units; “remove” deletes the unit’s own value so that it inherits again',
    },
    applied: (count: number) => `Applied to ${count} ${count === 1 ? 'unit' : 'units'}.`,
  },

  grid: {
    label: 'Organisation units with roll-up, triage and maturity',
    keysEdit:
      'Keyboard: arrow keys move the marker, → expands, ← collapses, Enter toggles (without subordinates: focuses), ' +
      'Space selects, * expands all siblings, Ctrl+A selects all visible, Esc clears the selection.',
    keysView:
      'Keyboard: arrow keys move the marker, → expands, ← collapses, Enter or Space toggles ' +
      '(Enter without subordinates: focuses), * expands all siblings.',
    columns: {
      select: 'Selection',
      unit: 'Unit',
      ownFte: 'Own FTE',
      ownHeads: 'Own heads',
      totalFte: 'Cascaded FTE',
      totalHeads: 'Cascaded heads',
      ownFteTitle: 'FTE of the manager position and its direct individual positions, without sub-units',
      ownHeadsTitle:
        'Heads (internal people) of the manager position and its direct individual positions, without sub-units; vacancies and external staff do not count',
      totalFteTitle: 'Roll-up: FTE of the whole sub-tree including all sub-units',
      totalHeadsTitle:
        'Roll-up: heads (internal people) of the whole sub-tree; every part-timer counts in full, vacancies and external staff do not count',
      perimeter: 'Triage',
      stage: 'Maturity',
      actions: 'Actions',
    },
  },

  row: {
    vacant: 'Vacant',
    noTitle: 'untitled',
    leaf: {
      tag: 'Individual position',
      title: 'Position without subordinates; triage and maturity come from the unit above',
    },
    toggle: {
      show: (id: string) => `Show subordinate units of ${id}`,
      hide: (id: string) => `Hide subordinate units of ${id}`,
    },
    select: (id: string) => `Select unit ${id}`,
    perimeter: (id: string) => `Triage of ${id}`,
    stage: (id: string) => `Maturity of ${id}`,
    focus: { label: (id: string) => `Focus on the sub-tree of ${id}`, title: 'Focus on sub-tree' },
    positions: (positions: string) => `Positions: ${positions}`,
    inherited: (id: string) => `Inherited from unit ${id}`,
    ownPerimeter: (untriaged: string) =>
      `This unit’s own triage; “${untriaged}” removes it (the unit then inherits from the unit above)`,
    defaultStage: 'No maturity set yet: the default applies',
    context: 'Unit above a match',
    overhang: {
      label: 'Part-time overhang',
      title: (heads: string, fte: string) =>
        `Part-time overhang: heads (${heads}) exceed FTE (${fte}). ` +
        'Labour law (§ 111 BetrVG, § 17 KSchG) counts heads, not FTE.',
    },
    frozen: {
      label: 'Frozen',
      title:
        'Maturity 4 (resolution passed / frozen): changes are still possible but should be agreed with the works council committee',
    },
  },

  empty: {
    none: 'No units: the organisation has no positions yet.',
    soll: 'No target organisation yet.',
    noMatch: 'No unit matches the search.',
  },

  hints: {
    inheritance:
      'Triage and maturity apply to the whole unit until a sub-unit carries its own value. Dimmed values are inherited or the default.',
    viewOnly: 'View only: triage and maturity cannot be changed here.',
    sollViewOnly: 'The target organisation is view only: triage and maturity are maintained in the current organisation.',
  },
}

export const fr: typeof de = {
  region: 'Explorateur de l’organisation',

  toolbar: {
    search: {
      label: 'Rechercher des unités',
      placeholder: 'Rechercher\u00A0: nom, matricule, ID du poste, intitulé de poste ou département',
      title: 'Tous les mots doivent apparaître\u00A0; la casse et les trémas sont sans importance',
    },
    side: {
      group: 'Affichage',
      ist: { label: 'Actuelle', title: 'Organisation actuelle\u00A0: le triage et la maturité se gèrent ici' },
      soll: {
        label: 'Cible',
        title:
          'Organisation cible\u00A0: lecture seule\u00A0; le triage et la maturité se gèrent dans l’organisation actuelle',
      },
    },
    leaves: {
      label: 'Afficher les postes individuels',
      title:
        'Affiche aussi les postes sans subordonnés sur des lignes distinctes\u00A0; sinon la colonne «\u00A0ETP propres\u00A0» les regroupe par unité',
    },
    expandAll: { label: 'Tout déplier', title: 'Déplier toutes les unités' },
    collapseAll: { label: 'Tout replier', title: 'Replier toutes les unités' },
    whileSearching: 'Pendant la recherche, tous les résultats sont dépliés.',
    matches: (count: number) => `Résultats\u00A0: ${count} · Les unités au-dessus des résultats restent visibles, estompées`,
  },

  summary: {
    label: 'Aperçu du périmètre',
    total: 'Total',
    chip: (label: string, values: string) => `${label}\u00A0: ${values}`,
    values: (positions: string, fte: string, heads: string) => `Postes ${positions} · ETP ${fte} · Têtes ${heads}`,
    unitsOwn: (units: string) => `Unités avec triage propre\u00A0: ${units}`,
    unitsOpen: (units: string) => `Unités sans triage\u00A0: ${units}`,
    stagesLabel: 'Unités par niveau de maturité',
    stage: (label: string, units: string) => `${label}\u00A0: ${units}`,
  },

  seed: {
    button: {
      label: 'Appliquer le périmètre au TOM',
      title:
        'Préremplit les ETP maintenus et transférés des blocs fonctionnels à partir du triage\u00A0; une confirmation est demandée auparavant',
      unavailable:
        'Impossible\u00A0: le TOM ne contient pas encore de bloc fonctionnel dérivé de l’organisation actuelle',
      onlyIst: 'Possible uniquement dans la vue «\u00A0Actuelle\u00A0»\u00A0: le triage concerne les unités de l’organisation actuelle',
      viewOnly: 'Lecture seule\u00A0: l’explorateur est protégé en écriture',
    },
    confirm: {
      region: 'Confirmation\u00A0: appliquer le périmètre au TOM',
      title: 'Appliquer le périmètre au TOM\u00A0?',
      text: (retained: string, carveout: string) =>
        'Les ETP maintenus et transférés des blocs fonctionnels sont recalculés à partir du triage\u00A0: ' +
        `les postes des unités «\u00A0${carveout}\u00A0» sont transférés, tous les autres postes (y compris ceux des unités hybrides ou ` +
        'sans triage) restent chez Bank SE, et la réduction passe à 0. ' +
        `Seuls les blocs fonctionnels comportant au moins une unité «\u00A0${retained}\u00A0» ou «\u00A0${carveout}\u00A0» ` +
        'sont concernés\u00A0; les blocs qui ne correspondent plus à l’organisation actuelle restent inchangés. ' +
        'La création, le TSA, le besoin minimal et la justification ne sont pas modifiés. ' +
        '«\u00A0Défaire\u00A0» rétablit l’état précédent.',
    },
  },

  batch: {
    region: 'Sélection groupée',
    none: 'Aucune unité sélectionnée',
    count: (count: number) => `${count} ${count < 2 ? 'unité sélectionnée' : 'unités sélectionnées'}`,
    selectVisible: {
      label: 'Sélectionner toutes les unités visibles',
      title:
        'Sélectionne toutes les unités affichées\u00A0; pendant une recherche, uniquement les résultats et non les unités au-dessus (Ctrl+A)',
    },
    clear: { label: 'Annuler la sélection', title: 'Annule la sélection (Échap)' },
    perimeter: { label: 'Définir le triage', unchanged: 'Inchangé', remove: 'Retirer le triage (hérité)' },
    stage: { label: 'Définir la maturité', unchanged: 'Inchangée', remove: 'Retirer la maturité (héritée)' },
    apply: {
      label: 'Appliquer à la sélection',
      title:
        'Définit le triage et la maturité choisis pour toutes les unités sélectionnées\u00A0; «\u00A0retirer\u00A0» supprime la valeur propre, l’unité hérite alors de nouveau',
    },
    applied: (count: number) => `Appliqué à ${count} ${count < 2 ? 'unité' : 'unités'}.`,
  },

  grid: {
    label: 'Unités d’organisation avec cumul, triage et maturité',
    keysEdit:
      'Clavier\u00A0: les flèches déplacent le repère, → déplie, ← replie, Entrée déplie ou replie (sans subordonnés\u00A0: cible le sous-arbre), ' +
      'Espace sélectionne, * déplie tous les éléments de même niveau, Ctrl+A sélectionne toutes les unités visibles, Échap annule la sélection.',
    keysView:
      'Clavier\u00A0: les flèches déplacent le repère, → déplie, ← replie, Entrée ou Espace déplie ou replie ' +
      '(Entrée sans subordonnés\u00A0: cible le sous-arbre), * déplie tous les éléments de même niveau.',
    columns: {
      select: 'Sélection',
      unit: 'Unité',
      ownFte: 'ETP propres',
      ownHeads: 'Têtes propres',
      totalFte: 'ETP cumulés',
      totalHeads: 'Têtes cumulées',
      ownFteTitle: 'ETP du poste d’encadrement et de ses postes individuels directement subordonnés, sans les sous-unités',
      ownHeadsTitle:
        'Têtes (personnes internes) du poste d’encadrement et de ses postes individuels directement subordonnés, sans les sous-unités\u00A0; les postes vacants et le personnel externe ne comptent pas',
      totalFteTitle: 'Cumul en cascade\u00A0: ETP de tout le sous-arbre, sous-unités comprises',
      totalHeadsTitle:
        'Cumul en cascade\u00A0: têtes (personnes internes) de tout le sous-arbre\u00A0; chaque personne à temps partiel compte pour une tête entière, les postes vacants et le personnel externe ne comptent pas',
      perimeter: 'Triage',
      stage: 'Maturité',
      actions: 'Actions',
    },
  },

  row: {
    vacant: 'Vacant',
    noTitle: 'sans intitulé',
    leaf: {
      tag: 'Poste individuel',
      title: 'Poste sans subordonnés\u00A0; le triage et la maturité proviennent de l’unité supérieure',
    },
    toggle: {
      show: (id: string) => `Afficher les unités subordonnées de ${id}`,
      hide: (id: string) => `Masquer les unités subordonnées de ${id}`,
    },
    select: (id: string) => `Sélectionner l’unité ${id}`,
    perimeter: (id: string) => `Triage de ${id}`,
    stage: (id: string) => `Maturité de ${id}`,
    focus: { label: (id: string) => `Cibler le sous-arbre de ${id}`, title: 'Cibler le sous-arbre' },
    positions: (positions: string) => `Postes\u00A0: ${positions}`,
    inherited: (id: string) => `Hérité de l’unité ${id}`,
    ownPerimeter: (untriaged: string) =>
      `Triage propre de cette unité\u00A0; «\u00A0${untriaged}\u00A0» le retire (l’unité hérite alors de l’unité supérieure)`,
    defaultStage: 'Aucune maturité définie\u00A0: la valeur par défaut s’applique',
    context: 'Unité au-dessus d’un résultat',
    overhang: {
      label: 'Surplus de temps partiel',
      title: (heads: string, fte: string) =>
        `Surplus de temps partiel\u00A0: les têtes (${heads}) dépassent les ETP (${fte}). ` +
        'Le droit du travail (§ 111 BetrVG, § 17 KSchG) compte les têtes, pas les ETP.',
    },
    frozen: {
      label: 'Figé',
      title:
        'Maturité 4 (décision prise / figé)\u00A0: les modifications restent possibles mais doivent être concertées avec la commission du comité d’entreprise',
    },
  },

  empty: {
    none: 'Aucune unité\u00A0: l’organisation ne contient pas encore de postes.',
    soll: 'Pas encore d’organisation cible.',
    noMatch: 'Aucune unité ne correspond à la recherche.',
  },

  hints: {
    inheritance:
      'Le triage et la maturité valent pour toute l’unité, jusqu’à ce qu’une sous-unité porte sa propre valeur. Les valeurs estompées sont héritées ou par défaut.',
    viewOnly: 'Lecture seule\u00A0: le triage et la maturité ne peuvent pas être modifiés ici.',
    sollViewOnly:
      'L’organisation cible est en lecture seule\u00A0: le triage et la maturité se gèrent dans l’organisation actuelle.',
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = {
  // Die Vorlage „Bezeichnung: Wert“ und das Wort „Triage“ lauten im Englischen bzw. Französischen wie im Deutschen
  sameAsGerman: {
    en: ['summary.chip', 'summary.stage', 'grid.columns.perimeter'],
    fr: ['grid.columns.perimeter'],
  },
  placeholders: [],
  samples: {},
}
