import type { Locale } from '../locale.ts'
import type { AreaExemptions } from './types.ts'

/**
 * Szenario-Manager in der Oberfläche (Umschalter im TOM-Designer und Vergleichsansicht, components/ScenarioBar.tsx und
 * ScenarioComparePanel.tsx). Die Bezeichnungen der Kennzahlen, der Urheber und die Vorschlagsnamen („Management-Plan“,
 * „BR-Gegenentwurf“) stehen im Bereich `scenarioText` (utils/scenarios.ts); die Namen der Szenarien sind Daten der Nutzer.
 * Mengen und Zahlen kommen in der Schreibweise der Sprache an (`formatFteFor`, `formatPercentFor`).
 */
export const de = {
  /** Leiste über dem TOM-Designer (`ScenarioBar`): Szenarien wählen, anlegen, bearbeiten, löschen und vergleichen */
  bar: {
    region: 'Szenarien',
    title: 'Szenarien',
    /** `applyLabel`: Aufschrift der Schaltfläche „In SOLL-Organisation & Pool überführen“ */
    intro: (applyLabel: string) =>
      'Varianten der TOM-Planung nebeneinander, z. B. Management-Plan und BR-Gegenentwurf. Das aktive Szenario ist das TOM, ' +
      'das Sie hier bearbeiten. Beim Wechsel bleibt die SOLL-Organisation unverändert; sie folgt dem TOM erst mit ' +
      `„${applyLabel}“.`,
    choose: 'Szenario wählen',
    /** Solange kein Szenario angelegt ist, gilt das TOM als Management-Plan (`name`); gespeichert wird erst mit dem ersten Szenario */
    implicit: {
      tag: 'nicht angelegt',
      hint: (name: string) =>
        `Es ist noch kein Szenario angelegt: Das TOM gilt als „${name}“. Ein Szenario entsteht erst, wenn Sie eines anlegen.`,
    },
    /** Angaben zum aktiven Szenario unter der Auswahl */
    details: {
      tsaMonths: (months: number) => `TSA-Laufzeit: ${months} ${months === 1 ? 'Monat' : 'Monate'}`,
      targetRatio: (ratio: string) => `Ziel-Übergangsquote: ${ratio}`,
      noTargetRatio: 'keine Ziel-Übergangsquote',
      created: (date: string) => `angelegt am ${date}`,
    },
    actions: {
      create: { label: 'Neues Szenario', title: 'Legt eine Kopie des aktiven Szenarios als neues Szenario an' },
      createFirst: {
        label: 'Szenario anlegen',
        title: 'Legt ein Szenario als Kopie des TOM an; das heutige TOM bleibt als Management-Plan erhalten',
      },
      edit: { title: 'Name, Beschreibung, Urheber und Parameter des aktiven Szenarios ändern' },
      remove: {
        label: 'Löschen',
        title: 'Löscht das aktive Szenario samt TOM (nach Rückfrage; Rückgängig möglich)',
        last: 'Das letzte Szenario lässt sich nicht löschen',
      },
      compare: {
        label: 'Vergleichen',
        title: 'Stellt zwei Szenarien gegenüber: Kennzahlen, Funktionsblöcke und betroffene Abteilungen',
        needTwo: 'Zum Vergleichen sind mindestens zwei Szenarien nötig',
      },
    },
    /** Formular „Neues Szenario“ */
    create: {
      legend: 'Neues Szenario',
      name: 'Name',
      author: 'Urheber',
      /** `source`: Name des Szenarios, dessen TOM kopiert wird */
      note: (source: string) => `Das TOM von „${source}“ wird kopiert; das neue Szenario wird aktiv.`,
      /** Noch kein Szenario angelegt: Das heutige TOM bleibt als `current` (Management-Plan) erhalten */
      noteFirst: (current: string) =>
        `Das heutige TOM bleibt als „${current}“ erhalten; das neue Szenario ist eine Kopie davon und wird aktiv.`,
      submit: 'Szenario anlegen',
    },
    /** Formular „Szenario bearbeiten“: Jede Eingabe wirkt sofort; aufeinanderfolgende Eingaben in einem Feld sind ein Schritt für „Rückgängig“ */
    edit: {
      legend: 'Szenario bearbeiten',
      name: 'Name',
      namePlaceholder: 'Name des Szenarios',
      description: 'Beschreibung',
      descriptionPlaceholder: 'z. B. Annahmen und Ziele dieser Planung',
      author: 'Urheber',
      tsaMonths: {
        label: 'Standard-Laufzeit TSA (Monate)',
        /** `max`: längste Laufzeit */
        title: (max: number) => `Laufzeit in ganzen Monaten (1 bis ${max}) für alle Funktionsblöcke ohne eigene TSA-Laufzeit`,
      },
      targetRatio: {
        label: 'Ziel-Übergangsquote (%)',
        title:
          'Anteil des IST-Volumens (FTE), der im Betriebsübergang übergehen soll, von 0 bis 100 Prozent; 0 = keine Zielquote',
      },
    },
    /** Rückfrage vor dem Löschen */
    remove: {
      confirm: (name: string) => `Szenario „${name}“ mit seinem TOM löschen? Mit „Rückgängig“ lässt es sich zurückholen.`,
      submit: 'Szenario löschen',
    },
  },

  /** Vergleich zweier Szenarien (`ScenarioComparePanel`) */
  compare: {
    region: 'Szenario-Vergleich',
    title: 'Szenario-Vergleich',
    intro:
      'Szenario B im Vergleich zu Szenario A: Alle Differenzen sind B − A. Verglichen wird das TOM der Szenarien, nicht die ' +
      'SOLL-Organisation.',
    scenarioA: 'Szenario A',
    scenarioB: 'Szenario B',
    /** Eintrag der Auswahl: Name und Urheber des Szenarios */
    option: (name: string, author: string) => `${name} (${author})`,
    swap: { label: 'Tauschen', title: 'Szenario A und Szenario B vertauschen' },
    needTwo:
      'Zum Vergleichen sind mindestens zwei Szenarien nötig. Legen Sie dazu im TOM-Designer ein weiteres Szenario an.',
    summary: { title: 'Zusammenfassung' },
    kpis: {
      title: 'Kennzahlen der Bank SE (FTE, sofern nicht anders angegeben)',
      caption: 'Kennzahlen der Szenarien A und B mit der Differenz B − A',
      measure: 'Kennzahl',
      delta: 'Differenz (B − A)',
      /** Differenz einer Quote */
      points: (value: number) => `${value} ${value === 1 ? 'Prozentpunkt' : 'Prozentpunkte'}`,
    },
    heads: {
      title: 'Köpfe',
      caption: 'Köpfe im IST, im Abbau und im Übergang je Szenario',
      note:
        'Anhaltswerte nach „Bestand vorläufig fortschreiben“ (Listenreihenfolge), keine Auswahl von Personen. Das Arbeitsrecht ' +
        'zählt Köpfe, nicht FTE (§ 111 BetrVG, § 17 KSchG).',
      exceeds: (name: string) => `In „${name}“ sind von Abbau oder Übergang mehr Köpfe als FTE betroffen (Teilzeit).`,
    },
    cells: {
      title: 'Funktionsblöcke',
      caption: 'Funktionsblöcke der Szenarien A und B mit ihren Angaben',
      note: 'Mengen in FTE, TSA-Laufzeit in Monaten. Geänderte Angaben stehen als A → B, die Differenz in Klammern.',
      onlyChanges: 'Nur Unterschiede zeigen',
      count: (shown: number, total: number) =>
        `${shown} von ${total} ${total === 1 ? 'Funktionsblock' : 'Funktionsblöcken'}`,
      none: 'Keine Unterschiede in den Funktionsblöcken.',
      empty: 'Keine Funktionsblöcke in den beiden Szenarien.',
      /** Ein Funktionsblock, den es nur in einem Szenario gibt */
      onlyIn: (name: string) => `Nur in „${name}“`,
      columns: {
        block: 'Funktionsblock',
        keep: 'Verbleib',
        tsa: 'TSA',
        transfer: 'Übergang',
        cut: 'Abbau',
        build: 'Aufbau',
        demand: 'Mindestbedarf',
        months: 'TSA-Laufzeit',
      },
    },
    departments: {
      title: 'Betroffene Abteilungen',
      none: 'Keine Abteilung betroffen.',
      blocks: (count: number) => `${count} ${count === 1 ? 'Funktionsblock' : 'Funktionsblöcke'}`,
      noDepartment: 'ohne Abteilung',
    },
  },
}

export const en: typeof de = {
  bar: {
    region: 'Scenarios',
    title: 'Scenarios',
    intro: (applyLabel: string) =>
      'Variants of the TOM planning side by side, e.g. management plan and works council counter-proposal. The active ' +
      'scenario is the TOM you edit here. When you switch, the target organisation stays unchanged; it only follows the TOM ' +
      `once you choose “${applyLabel}”.`,
    choose: 'Select scenario',
    implicit: {
      tag: 'not created',
      hint: (name: string) =>
        `No scenario has been created yet: the TOM counts as “${name}”. A scenario only comes into being when you create one.`,
    },
    details: {
      tsaMonths: (months: number) => `TSA term: ${months} ${months === 1 ? 'month' : 'months'}`,
      targetRatio: (ratio: string) => `Target transfer ratio: ${ratio}`,
      noTargetRatio: 'no target transfer ratio',
      created: (date: string) => `created on ${date}`,
    },
    actions: {
      create: { label: 'New scenario', title: 'Creates a copy of the active scenario as a new scenario' },
      createFirst: {
        label: 'Create scenario',
        title: 'Creates a scenario as a copy of the TOM; the current TOM is kept as the management plan',
      },
      edit: { title: 'Change the name, description, author and parameters of the active scenario' },
      remove: {
        label: 'Delete',
        title: 'Deletes the active scenario together with its TOM (after confirmation; Undo possible)',
        last: 'The last scenario cannot be deleted',
      },
      compare: {
        label: 'Compare',
        title: 'Sets two scenarios side by side: key figures, functional blocks and affected departments',
        needTwo: 'At least two scenarios are needed for a comparison',
      },
    },
    create: {
      legend: 'New scenario',
      name: 'Name',
      author: 'Author',
      note: (source: string) => `The TOM of “${source}” is copied; the new scenario becomes active.`,
      noteFirst: (current: string) =>
        `The current TOM is kept as “${current}”; the new scenario is a copy of it and becomes active.`,
      submit: 'Create scenario',
    },
    edit: {
      legend: 'Edit scenario',
      name: 'Name',
      namePlaceholder: 'Name of the scenario',
      description: 'Description',
      descriptionPlaceholder: 'e.g. assumptions and objectives of this plan',
      author: 'Author',
      tsaMonths: {
        label: 'Default TSA term (months)',
        title: (max: number) => `Term in whole months (1 to ${max}) for all functional blocks without their own TSA term`,
      },
      targetRatio: {
        label: 'Target transfer ratio (%)',
        title:
          'Share of the current volume (FTE) that is to pass over in the transfer of undertaking, from 0 to 100 percent; 0 = no target ratio',
      },
    },
    remove: {
      confirm: (name: string) => `Delete scenario “${name}” with its TOM? “Undo” brings it back.`,
      submit: 'Delete scenario',
    },
  },

  compare: {
    region: 'Scenario comparison',
    title: 'Scenario comparison',
    intro:
      'Scenario B compared with scenario A: all differences are B − A. What is compared is the TOM of the scenarios, not the ' +
      'target organisation.',
    scenarioA: 'Scenario A',
    scenarioB: 'Scenario B',
    option: (name: string, author: string) => `${name} (${author})`,
    swap: { label: 'Swap', title: 'Swap scenario A and scenario B' },
    needTwo: 'At least two scenarios are needed for a comparison. Create another scenario in the TOM designer first.',
    summary: { title: 'Summary' },
    kpis: {
      title: 'Key figures of Bank SE (FTE unless stated otherwise)',
      caption: 'Key figures of scenarios A and B with the difference B − A',
      measure: 'Key figure',
      delta: 'Difference (B − A)',
      points: (value: number) => `${value} percentage ${value === 1 ? 'point' : 'points'}`,
    },
    heads: {
      title: 'Heads',
      caption: 'Heads in the current state, in reduction and in transfer per scenario',
      note:
        'Guideline values based on “Carry the existing staff forward provisionally” (list order), not a selection of people. ' +
        'Labour law counts heads, not FTE (§ 111 BetrVG, § 17 KSchG).',
      exceeds: (name: string) => `In “${name}”, reduction or transfer affects more heads than FTE (part-time).`,
    },
    cells: {
      title: 'Functional blocks',
      caption: 'Functional blocks of scenarios A and B with their figures',
      note: 'Amounts in FTE, TSA term in months. Changed figures are shown as A → B, with the difference in brackets.',
      onlyChanges: 'Show differences only',
      count: (shown: number, total: number) => `${shown} of ${total} functional ${total === 1 ? 'block' : 'blocks'}`,
      none: 'No differences in the functional blocks.',
      empty: 'No functional blocks in either scenario.',
      onlyIn: (name: string) => `Only in “${name}”`,
      columns: {
        block: 'Functional block',
        keep: 'Remaining',
        tsa: 'TSA',
        transfer: 'Transfer',
        cut: 'Reduction',
        build: 'Build-up',
        demand: 'Minimum demand',
        months: 'TSA term',
      },
    },
    departments: {
      title: 'Affected departments',
      none: 'No department affected.',
      blocks: (count: number) => `${count} functional ${count === 1 ? 'block' : 'blocks'}`,
      noDepartment: 'no department',
    },
  },
}

export const fr: typeof de = {
  bar: {
    region: 'Scénarios',
    title: 'Scénarios',
    intro: (applyLabel: string) =>
      'Variantes de la planification TOM côte à côte, p. ex. plan de la direction et contre-proposition du comité ' +
      'd’entreprise. Le scénario actif est le TOM que vous modifiez ici. Lors d’un changement, l’organisation cible reste ' +
      `inchangée\u00A0; elle ne suit le TOM que par l’action «\u00A0${applyLabel}\u00A0».`,
    choose: 'Choisir le scénario',
    implicit: {
      tag: 'non créé',
      hint: (name: string) =>
        `Aucun scénario n’a encore été créé\u00A0: le TOM fait office de «\u00A0${name}\u00A0». Un scénario n’est créé que lorsque vous le demandez.`,
    },
    details: {
      tsaMonths: (months: number) => `Durée du TSA\u00A0: ${months} mois`,
      targetRatio: (ratio: string) => `Taux de transfert cible\u00A0: ${ratio}`,
      noTargetRatio: 'aucun taux de transfert cible',
      created: (date: string) => `créé le ${date}`,
    },
    actions: {
      create: { label: 'Nouveau scénario', title: 'Crée une copie du scénario actif comme nouveau scénario' },
      createFirst: {
        label: 'Créer un scénario',
        title: 'Crée un scénario comme copie du TOM\u00A0; le TOM actuel est conservé comme plan de la direction',
      },
      edit: { title: 'Modifier le nom, la description, l’auteur et les paramètres du scénario actif' },
      remove: {
        label: 'Supprimer',
        title: 'Supprime le scénario actif avec son TOM (après confirmation\u00A0; possibilité de défaire)',
        last: 'Le dernier scénario ne peut pas être supprimé',
      },
      compare: {
        label: 'Comparer',
        title: 'Met deux scénarios côte à côte\u00A0: indicateurs, blocs fonctionnels et départements concernés',
        needTwo: 'Il faut au moins deux scénarios pour comparer',
      },
    },
    create: {
      legend: 'Nouveau scénario',
      name: 'Nom',
      author: 'Auteur',
      note: (source: string) => `Le TOM de «\u00A0${source}\u00A0» est copié\u00A0; le nouveau scénario devient actif.`,
      noteFirst: (current: string) =>
        `Le TOM actuel est conservé sous «\u00A0${current}\u00A0»\u00A0; le nouveau scénario en est une copie et devient actif.`,
      submit: 'Créer le scénario',
    },
    edit: {
      legend: 'Modifier le scénario',
      name: 'Nom',
      namePlaceholder: 'Nom du scénario',
      description: 'Description',
      descriptionPlaceholder: 'p. ex. hypothèses et objectifs de cette planification',
      author: 'Auteur',
      tsaMonths: {
        label: 'Durée standard du TSA (mois)',
        title: (max: number) =>
          `Durée en mois entiers (1 à ${max}) pour tous les blocs fonctionnels sans durée de TSA propre`,
      },
      targetRatio: {
        label: 'Taux de transfert cible (%)',
        title:
          'Part du volume actuel (ETP) qui doit être transférée lors du transfert d’entreprise, de 0 à 100 pour cent\u00A0; 0 = aucun taux cible',
      },
    },
    remove: {
      confirm: (name: string) =>
        `Supprimer le scénario «\u00A0${name}\u00A0» avec son TOM\u00A0? «\u00A0Défaire\u00A0» permet de le récupérer.`,
      submit: 'Supprimer le scénario',
    },
  },

  compare: {
    region: 'Comparaison de scénarios',
    title: 'Comparaison de scénarios',
    intro:
      'Scénario B comparé au scénario A\u00A0: tous les écarts sont B − A. Ce qui est comparé, c’est le TOM des scénarios, ' +
      'pas l’organisation cible.',
    scenarioA: 'Scénario A',
    scenarioB: 'Scénario B',
    option: (name: string, author: string) => `${name} (${author})`,
    swap: { label: 'Permuter', title: 'Permuter le scénario A et le scénario B' },
    needTwo:
      'Il faut au moins deux scénarios pour comparer. Créez d’abord un autre scénario dans le concepteur TOM.',
    summary: { title: 'Synthèse' },
    kpis: {
      title: 'Indicateurs de Bank SE (ETP, sauf indication contraire)',
      caption: 'Indicateurs des scénarios A et B avec l’écart B − A',
      measure: 'Indicateur',
      delta: 'Écart (B − A)',
      points: (value: number) => `${value} ${value < 2 ? 'point' : 'points'} de pourcentage`,
    },
    heads: {
      title: 'Têtes',
      caption: 'Têtes dans la situation actuelle, en réduction et en transfert par scénario',
      note:
        'Valeurs indicatives selon «\u00A0Reconduire provisoirement l’effectif existant\u00A0» (ordre de la liste), pas une ' +
        'sélection de personnes. Le droit du travail compte les têtes, pas les ETP (§ 111 BetrVG, § 17 KSchG).',
      exceeds: (name: string) =>
        `Dans «\u00A0${name}\u00A0», la réduction ou le transfert concerne davantage de têtes que d’ETP (temps partiel).`,
    },
    cells: {
      title: 'Blocs fonctionnels',
      caption: 'Blocs fonctionnels des scénarios A et B avec leurs valeurs',
      note:
        'Quantités en ETP, durée du TSA en mois. Les valeurs modifiées apparaissent sous la forme A → B, l’écart entre parenthèses.',
      onlyChanges: 'Afficher uniquement les différences',
      count: (shown: number, total: number) =>
        `${shown} sur ${total} ${total < 2 ? 'bloc fonctionnel' : 'blocs fonctionnels'}`,
      none: 'Aucune différence dans les blocs fonctionnels.',
      empty: 'Aucun bloc fonctionnel dans les deux scénarios.',
      onlyIn: (name: string) => `Uniquement dans «\u00A0${name}\u00A0»`,
      columns: {
        block: 'Bloc fonctionnel',
        keep: 'Maintien',
        tsa: 'TSA',
        transfer: 'Transfert',
        cut: 'Réduction',
        build: 'Création',
        demand: 'Besoin minimal',
        months: 'Durée du TSA',
      },
    },
    departments: {
      title: 'Départements concernés',
      none: 'Aucun département concerné.',
      blocks: (count: number) => `${count} ${count < 2 ? 'bloc fonctionnel' : 'blocs fonctionnels'}`,
      noDepartment: 'sans département',
    },
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = {
  // „Name“ lautet im Englischen wie im Deutschen, „TSA“ ist ein Kürzel und „Name (Urheber)“ eine reine Vorlage
  sameAsGerman: {
    en: ['bar.create.name', 'bar.edit.name', 'compare.cells.columns.tsa', 'compare.option'],
    fr: ['compare.cells.columns.tsa', 'compare.option'],
  },
  placeholders: [],
  samples: {},
}
