import type { Locale } from '../locale.ts'
import type { AreaExemptions } from './types.ts'

/**
 * TomDesigner (zweiter Reiter): Überschrift und Erläuterung, Aktionen, „In SOLL-Organisation & Pool überführen“ samt Meldung,
 * FTE-Bilanz und die Karten je Funktionsblock (IST und SOLL). Die deutsche Fassung entspricht den bisherigen Texten der
 * Komponente Zeichen für Zeichen. Bezeichnung der Modi, Warnhinweis, Stand der Planung, Hinweis zu Betriebsänderung und
 * Sozialplan sowie die Hinweise nach der Überführung kommen aus tom.ts und stehen im Bereich `tomText`, „Rückgängig“ und
 * „Wiederholen“ im Bereich `common`. Mengen und Zahlen kommen schon in der Schreibweise der Sprache an (`formatFteFor`).
 */
export const de = {
  /** Kopf des Reiters: Überschrift und Erläuterung des Target Operating Model */
  header: {
    region: 'TOM-Designer',
    title: 'TOM-Designer (FTE-Planung)',
    intro:
      'Target Operating Model: Das IST-Organigramm wird zu Funktionsblöcken mit ihrem Stellenvolumen in FTE ' +
      'verdichtet. Im SOLL-TOM planen Sie je Funktionsblock, wie viel in der Bank SE verbleibt, im Betriebsübergang ' +
      '(§ 613a BGB) übergeht, wegfällt oder neu aufgebaut wird. Daraus entsteht die SOLL-Organisation samt ' +
      'Mitarbeiter-Pool.',
  },

  /** Schaltflächen über der Überführung */
  actions: {
    derive: {
      label: 'Aus IST-Organisation ableiten (Reverse Engineering)',
      title:
        'Verdichtet das IST-Organigramm nach Abteilung, Standort und Funktion zu Funktionsblöcken (ersetzt das vorhandene TOM)',
    },
    add: { label: 'Funktionsblock hinzufügen', title: 'Legt einen Funktionsblock von Hand an' },
    undoTitle: 'Letzte Änderung an IST, SOLL, Pool oder TOM rückgängig machen (Strg+Z)',
    redoTitle: 'Zuletzt rückgängig gemachte Änderung wiederholen (Strg+Y oder Strg+Umschalt+Z)',
  },

  /** „SOLL-Organisation und Pool aus dem TOM erzeugen“: Erläuterung der Modi (ihre Bezeichnungen stehen in `tomText.modes`) */
  apply: {
    legend: 'SOLL-Organisation und Pool aus dem TOM erzeugen',
    hints: {
      affectedToPool:
        'Unveränderte Teams bleiben besetzt. Nur gekürzte, geteilte oder übergehende Funktionsblöcke werden geleert: Alle ihre ' +
        'Personen kommen neutral in den Pool (keine Vorauswahl, kein Vermerk „Übergang § 613a“), im SOLL entstehen so viele ' +
        'Vakanzen (§ 93), wie das TOM an Verbleib und Aufbau vorsieht. Wer bleibt, steht danach zur fairen Auswahl.',
      preserve:
        'Je Funktionsblock bleiben Personen bis zum Verbleib-Volumen in der Reihenfolge des Organigramms auf ihren Stellen; ' +
        'wessen Stelle auf Übergang oder Abbau fällt, kommt in den Pool. Neue Stellen entstehen als Vakanz.',
      tabulaRasa:
        'Simulation „freiwillige Neubewerbung“ für flächendeckende Bewerbungsverfahren: Es entstehen so viele Vakanzen (§ 93), ' +
        'wie das TOM an Verbleib und Aufbau vorsieht, und alle Personen kommen in den Pool, auch aus unveränderten Blöcken.',
    },
    keepLeaders: 'Führungsstellen bleiben direkt besetzt (nur bei Tabula Rasa)',
    button: {
      label: 'In SOLL-Organisation & Pool überführen',
      title: 'Ersetzt SOLL-Organisation und Mitarbeiter-Pool durch den aus dem TOM abgeleiteten Stand',
    },
  },

  /** Meldung „Ergebnis der Überführung“ nach „In SOLL-Organisation & Pool überführen“ (die Hinweise darin kommen fertig) */
  notice: {
    region: 'Ergebnis der Überführung',
    headline: 'Das SOLL wurde aus dem TOM abgeleitet',
    /** Kurzname des Modus in Klammern hinter der Überschrift */
    modeNames: {
      affectedToPool: 'Betroffene Blöcke neutral im Pool',
      preserve: 'Bestand vorläufig fortgeschrieben',
      tabulaRasa: 'Tabula Rasa',
    },
    /** Steht hinter der Überschrift; `transfer` ist leer oder der Satzteil aus `transfer` */
    summary: (mode: string, positions: number, vacancies: number, persons: number, transfer: string) =>
      `(${mode}): ${positions} ${positions === 1 ? 'Stelle' : 'Stellen'} im SOLL, davon ${vacancies} ` +
      `${vacancies === 1 ? 'Vakanz' : 'Vakanzen'} (§ 93 BetrVG); ${persons} ${persons === 1 ? 'Person' : 'Personen'} ` +
      `im Mitarbeiter-Pool${transfer === '' ? '' : ` ${transfer}`}.`,
    /** Satzteil zu den Personen mit vorgesehenem Übergang (§ 613a BGB) */
    transfer: (count: number) => `(davon ${count} mit vorgesehenem Übergang nach § 613a BGB)`,
    undoHint: '„Rückgängig“ stellt den bisherigen Stand wieder her.',
    /** Nach „Betroffene Blöcke neutral im Pool“: Wer die Vakanzen besetzt, ist noch offen. „Stelle zuweisen“ steht im Pool (`pool`) */
    assignment:
      'Wer auf den Vakanzen bleibt, ist noch offen: Die Zuordnung erfolgt im Organigramm per Drag & Drop oder über ' +
      '„Stelle zuweisen“ im Mitarbeiter-Pool.',
    showOrg: 'Zum Organigramm wechseln',
    dismiss: 'Meldung schließen',
  },

  /** FTE-Bilanz: Chips über allen Funktionsblöcken, Hinweis zu Betriebsänderung und Sozialplan, veraltete Ableitung */
  balance: {
    region: 'FTE-Bilanz',
    chip: (label: string, value: string) => `${label}: ${value}`,
    chips: {
      ist: {
        label: 'IST-FTE',
        title: 'Stellenvolumen aller Funktionsblöcke im IST (Stellen mit Stellenanteil, vakante eingeschlossen)',
      },
      keep: { label: 'Verbleib Bank SE (FTE)', title: 'Stellenvolumen, das in der Bank SE (Alt-AG) verbleibt' },
      transfer: {
        label: 'Übergang § 613a (FTE)',
        title: 'Stellenvolumen, das im Betriebsübergang (§ 613a BGB) an die Käufer-Gesellschaft übergeht',
      },
      cut: { label: 'Netto-Abbau (FTE)', title: 'Stellenvolumen, das netto wegfällt' },
      build: { label: 'Aufbau (FTE)', title: 'Geplanter Aufbau neuer Stellen (Ausschreibung nach § 93 BetrVG prüfen)' },
    },
    istHeads: {
      text: (heads: number) => `IST-Köpfe (Headcount): ${heads}`,
      /** `example`: 2 FTE in der Schreibweise der Sprache */
      title: (example: string) =>
        'Köpfe (Personen) auf den Stellen aller Funktionsblöcke im IST: Das Arbeitsrecht (§ 111 BetrVG, § 17 KSchG) zählt ' +
        `Köpfe, nicht FTE. Auf ${example} FTE können vier Teilzeitkräfte sitzen.`,
    },
    affectedHeads: {
      text: (cut: number, transfer: number) => `Betroffene Köpfe: ${cut} im Abbau · ${transfer} im Übergang`,
      /** Hängt hinter dem Text, wenn von Abbau oder Übergang mehr Köpfe als FTE betroffen sind (Teilzeit) */
      exceeds: ' (mehr Köpfe als FTE)',
      title:
        'Köpfe auf den Stellen, die bei „Bestand vorläufig fortschreiben“ (Listenreihenfolge) auf Abbau oder Übergang fallen: ' +
        'ein rechnerischer Anhaltswert, keine Auswahl von Personen',
    },
    unbalanced: {
      text: (count: number) => `⚡ Unstimmige Summe: ${count} ${count === 1 ? 'Funktionsblock' : 'Funktionsblöcke'}`,
      /** `names`: die Funktionsblöcke, durch Semikolon getrennt */
      title: (names: string) => `Verbleib, Übergang und Abbau entsprechen nicht dem IST-FTE: ${names}`,
    },
    /** Überschrift des Hinweises zu Betriebsänderung und Sozialplan, fett vor der Aussage */
    alertTitle: (title: string) => `${title}:`,
    stale: (count: number) =>
      `Das IST-Organigramm hat sich seit der Ableitung geändert (${count} ` +
      `${count === 1 ? 'Funktionsblock weicht' : 'Funktionsblöcke weichen'} ab). „Aus IST-Organisation ableiten“ erstellt das ` +
      'TOM neu; die bisherige Planung geht dabei verloren (Rückgängig möglich).',
  },

  empty:
    'Noch kein TOM. Mit „Aus IST-Organisation ableiten“ entstehen die Funktionsblöcke aus dem Organigramm; alternativ ' +
    'lässt sich ein Funktionsblock von Hand anlegen.',

  /** Überschriften der beiden Spalten (am Handy über jeder Karte) */
  columns: {
    ist: { title: 'IST-TOM', note: 'Referenz, schreibgeschützt' },
    soll: { title: 'SOLL-TOM', note: 'Planung in FTE' },
  },

  /** „ohne …“, wenn ein Feld des Funktionsblocks leer ist */
  none: {
    name: 'ohne Bezeichnung',
    department: 'ohne Abteilung',
    location: 'ohne Standort',
    grade: 'ohne Grade',
  },

  /** Karte „IST“ eines Funktionsblocks (Referenz) */
  ist: {
    label: (name: string) => `IST: ${name}`,
    fteUnit: 'FTE',
    headsCount: (heads: number) => `${heads} ${heads === 1 ? 'Kopf' : 'Köpfe'}`,
    headsTitle: 'IST-Köpfe (Headcount): Personen auf den Stellen dieses Funktionsblocks; jede Teilzeitkraft zählt voll',
    handMade: 'Von Hand angelegt: keine Stellen im IST.',
    /** `ids`: die Kennungen der Stellen, gekürzt */
    sources: (count: number, ids: string) => `${count} ${count === 1 ? 'Stelle' : 'Stellen'}: ${ids}`,
    stale: 'IST seit der Ableitung geändert',
  },

  /** Karte „SOLL“ eines Funktionsblocks: Eingaben der Planung */
  soll: {
    label: (name: string) => `SOLL: ${name}`,
    nameAria: (id: string) => `Name des Funktionsblocks ${id}`,
    namePlaceholder: 'Funktionsblock / Aufgabe',
    removeAria: (name: string) => `Funktionsblock ${name} entfernen`,
    removeTitle: 'Funktionsblock entfernen (Rückgängig möglich)',
    department: 'Abteilung',
    location: 'Standort',
    grade: { label: 'Grade neuer Stellen', none: '– ohne –' },
    amounts: {
      keep: 'Verbleib Bank SE',
      transfer: 'Übergang § 613a',
      cut: 'Wegfall / Abbau',
      build: 'Neuaufbau',
    },
    affected: {
      text: (cut: number, transfer: number) =>
        `Betroffen: ${cut} ${cut === 1 ? 'Kopf' : 'Köpfe'} im Abbau · ${transfer} im Übergang`,
      exceeds: ' – mehr Köpfe als FTE (Teilzeit)',
      title:
        'Köpfe auf den Stellen, die bei „Bestand vorläufig fortschreiben“ (Listenreihenfolge) auf Abbau oder Übergang fallen: ' +
        'ein rechnerischer Anhaltswert, keine Auswahl von Personen; das Arbeitsrecht zählt Köpfe, nicht FTE',
    },
    rationale: { label: 'Begründung / Anmerkung', placeholder: 'z. B. Volumenrückgang nach dem Verkauf' },
    balanceTitle: (ist: string, keep: string, transfer: string, cut: string) =>
      `IST ${ist} FTE = Verbleib ${keep} + Übergang ${transfer} + Abbau ${cut}`,
  },
}

export const en: typeof de = {
  header: {
    region: 'TOM designer',
    title: 'TOM designer (FTE planning)',
    intro:
      'Target Operating Model: the current org chart is condensed into functional blocks with their position volume in FTE. ' +
      'In the target TOM you plan, for each functional block, how much remains at Bank SE, passes over in the transfer of ' +
      'undertaking (§ 613a BGB), is removed or is newly built up. The target organisation together with the employee pool ' +
      'is derived from this.',
  },

  actions: {
    derive: {
      label: 'Derive from current organisation (reverse engineering)',
      title:
        'Condenses the current org chart by department, location and function into functional blocks (replaces the existing TOM)',
    },
    add: { label: 'Add functional block', title: 'Creates a functional block by hand' },
    undoTitle: 'Undo the last change to the current state, target state, pool or TOM (Ctrl+Z)',
    redoTitle: 'Redo the change that was undone last (Ctrl+Y or Ctrl+Shift+Z)',
  },

  apply: {
    legend: 'Generate the target organisation and pool from the TOM',
    hints: {
      affectedToPool:
        'Unchanged teams stay staffed. Only reduced, split or transferring functional blocks are emptied: all of their people ' +
        'go into the pool neutrally (no pre-selection, no “Transfer § 613a” note), and the target state receives as many ' +
        'vacancies (§ 93) as the TOM provides for in remaining volume and build-up. Who stays is then up for a fair selection.',
      preserve:
        'In each functional block, people stay on their positions up to the remaining volume, in org chart order; anyone ' +
        'whose position falls under transfer or reduction goes into the pool. New positions are created as vacancies.',
      tabulaRasa:
        'Simulation of “voluntary re-application” for organisation-wide application procedures: as many vacancies (§ 93) are ' +
        'created as the TOM provides for in remaining volume and build-up, and everyone goes into the pool, including people ' +
        'from unchanged blocks.',
    },
    keepLeaders: 'Management positions stay filled directly (tabula rasa only)',
    button: {
      label: 'Transfer to target organisation & pool',
      title: 'Replaces the target organisation and the employee pool with the state derived from the TOM',
    },
  },

  notice: {
    region: 'Result of the transfer',
    headline: 'The target state was derived from the TOM',
    modeNames: {
      affectedToPool: 'Affected blocks neutrally in the pool',
      preserve: 'Existing staff carried forward provisionally',
      tabulaRasa: 'Tabula rasa',
    },
    summary: (mode: string, positions: number, vacancies: number, persons: number, transfer: string) =>
      `(${mode}): ${positions} ${positions === 1 ? 'position' : 'positions'} in the target state, of which ${vacancies} ` +
      `${vacancies === 1 ? 'vacancy' : 'vacancies'} (§ 93 BetrVG); ${persons} ${persons === 1 ? 'person' : 'persons'} ` +
      `in the employee pool${transfer === '' ? '' : ` ${transfer}`}.`,
    transfer: (count: number) => `(${count} of them with planned transfer under § 613a BGB)`,
    undoHint: '“Undo” restores the previous state.',
    assignment:
      'Who fills the vacancies is still open: assign people in the org chart by drag & drop or via “Assign position” in ' +
      'the employee pool.',
    showOrg: 'Switch to the org chart',
    dismiss: 'Close message',
  },

  balance: {
    region: 'FTE balance',
    chip: (label: string, value: string) => `${label}: ${value}`,
    chips: {
      ist: {
        label: 'Current FTE',
        title: 'Position volume of all functional blocks in the current state (positions with their share, vacant ones included)',
      },
      keep: { label: 'Remaining at Bank SE (FTE)', title: 'Position volume that remains at Bank SE (former employer)' },
      transfer: {
        label: 'Transfer § 613a (FTE)',
        title: 'Position volume that passes to the acquiring company in the transfer of undertaking (§ 613a BGB)',
      },
      cut: { label: 'Net reduction (FTE)', title: 'Position volume that is removed on a net basis' },
      build: { label: 'Build-up (FTE)', title: 'Planned build-up of new positions (check posting under § 93 BetrVG)' },
    },
    istHeads: {
      text: (heads: number) => `Current heads (headcount): ${heads}`,
      title: (example: string) =>
        'Heads (people) on the positions of all functional blocks in the current state: labour law (§ 111 BetrVG, § 17 KSchG) ' +
        `counts heads, not FTE. Four part-time employees can occupy ${example} FTE.`,
    },
    affectedHeads: {
      text: (cut: number, transfer: number) => `Affected heads: ${cut} in reduction · ${transfer} in transfer`,
      exceeds: ' (more heads than FTE)',
      title:
        'Heads on the positions that fall under reduction or transfer with “Carry the existing staff forward provisionally” ' +
        '(list order): a calculated guideline, not a selection of people',
    },
    unbalanced: {
      text: (count: number) => `⚡ Sum mismatch: ${count} ${count === 1 ? 'functional block' : 'functional blocks'}`,
      title: (names: string) => `Remaining, transfer and reduction do not match the current FTE: ${names}`,
    },
    alertTitle: (title: string) => `${title}:`,
    stale: (count: number) =>
      `The current org chart has changed since the derivation (${count} functional ` +
      `${count === 1 ? 'block differs' : 'blocks differ'}). “Derive from current organisation” recreates the TOM; the ` +
      'previous planning is lost in the process (Undo possible).',
  },

  empty:
    'No TOM yet. “Derive from current organisation” creates the functional blocks from the org chart; alternatively, a ' +
    'functional block can be created by hand.',

  columns: {
    ist: { title: 'Current TOM', note: 'Reference, read-only' },
    soll: { title: 'Target TOM', note: 'Planning in FTE' },
  },

  none: {
    name: 'unnamed',
    department: 'no department',
    location: 'no location',
    grade: 'no grade',
  },

  ist: {
    label: (name: string) => `Current: ${name}`,
    fteUnit: 'FTE',
    headsCount: (heads: number) => `${heads} ${heads === 1 ? 'head' : 'heads'}`,
    headsTitle:
      'Current heads (headcount): people on the positions of this functional block; every part-time employee counts in full',
    handMade: 'Created by hand: no positions in the current state.',
    sources: (count: number, ids: string) => `${count} ${count === 1 ? 'position' : 'positions'}: ${ids}`,
    stale: 'Current state changed since the derivation',
  },

  soll: {
    label: (name: string) => `Target: ${name}`,
    nameAria: (id: string) => `Name of functional block ${id}`,
    namePlaceholder: 'Functional block / task',
    removeAria: (name: string) => `Remove functional block ${name}`,
    removeTitle: 'Remove functional block (Undo possible)',
    department: 'Department',
    location: 'Location',
    grade: { label: 'Grade of new positions', none: '– none –' },
    amounts: {
      keep: 'Remaining at Bank SE',
      transfer: 'Transfer § 613a',
      cut: 'Removal / reduction',
      build: 'New build-up',
    },
    affected: {
      text: (cut: number, transfer: number) =>
        `Affected: ${cut} ${cut === 1 ? 'head' : 'heads'} in reduction · ${transfer} in transfer`,
      exceeds: ' – more heads than FTE (part-time)',
      title:
        'Heads on the positions that fall under reduction or transfer with “Carry the existing staff forward provisionally” ' +
        '(list order): a calculated guideline, not a selection of people; labour law counts heads, not FTE',
    },
    rationale: { label: 'Rationale / comment', placeholder: 'e.g. volume decline after the sale' },
    balanceTitle: (ist: string, keep: string, transfer: string, cut: string) =>
      `Current ${ist} FTE = remaining ${keep} + transfer ${transfer} + reduction ${cut}`,
  },
}

export const fr: typeof de = {
  header: {
    region: 'Concepteur TOM',
    title: 'Concepteur TOM (planification en ETP)',
    intro:
      'Target Operating Model\u00A0: l’organigramme actuel est condensé en blocs fonctionnels avec leur volume de postes en ' +
      'ETP. Dans le TOM cible, vous planifiez pour chaque bloc fonctionnel ce qui reste chez Bank SE, ce qui est transféré ' +
      'lors du transfert d’entreprise (§ 613a BGB), ce qui est supprimé ou ce qui est créé. L’organisation cible, avec le ' +
      'pool de collaborateurs, en découle.',
  },

  actions: {
    derive: {
      label: 'Dériver de l’organisation actuelle (rétro-ingénierie)',
      title:
        'Condense l’organigramme actuel par département, site et fonction en blocs fonctionnels (remplace le TOM existant)',
    },
    add: { label: 'Ajouter un bloc fonctionnel', title: 'Crée un bloc fonctionnel manuellement' },
    undoTitle:
      'Défaire la dernière modification de la situation actuelle, de la situation cible, du pool ou du TOM (Ctrl+Z)',
    redoTitle: 'Rétablir la dernière modification défaite (Ctrl+Y ou Ctrl+Maj+Z)',
  },

  apply: {
    legend: 'Générer l’organisation cible et le pool à partir du TOM',
    hints: {
      affectedToPool:
        'Les équipes inchangées restent pourvues. Seuls les blocs fonctionnels réduits, scindés ou transférés sont vidés\u00A0: ' +
        'toutes leurs personnes passent de façon neutre dans le pool (aucune présélection, aucune mention ' +
        '«\u00A0Transfert § 613a\u00A0»), et la situation cible reçoit autant de postes vacants (§ 93) que le TOM en prévoit ' +
        'en maintien et en création. Le choix des personnes qui restent relève ensuite d’une sélection équitable.',
      preserve:
        'Dans chaque bloc fonctionnel, les personnes restent sur leurs postes jusqu’à concurrence du volume maintenu, dans ' +
        'l’ordre de l’organigramme\u00A0; celles dont le poste est transféré ou supprimé passent dans le pool. Les nouveaux ' +
        'postes sont créés comme postes vacants.',
      tabulaRasa:
        'Simulation d’une «\u00A0nouvelle candidature volontaire\u00A0» pour des procédures de candidature généralisées\u00A0: ' +
        'il est créé autant de postes vacants (§ 93) que le TOM en prévoit en maintien et en création, et toutes les ' +
        'personnes passent dans le pool, y compris celles des blocs inchangés.',
    },
    keepLeaders: 'Les postes d’encadrement restent directement pourvus (uniquement avec la tabula rasa)',
    button: {
      label: 'Transférer vers l’organisation cible et le pool',
      title: 'Remplace l’organisation cible et le pool de collaborateurs par l’état dérivé du TOM',
    },
  },

  notice: {
    region: 'Résultat du transfert',
    headline: 'La situation cible a été dérivée du TOM',
    modeNames: {
      affectedToPool: 'Blocs concernés placés de façon neutre dans le pool',
      preserve: 'Effectif existant reconduit provisoirement',
      tabulaRasa: 'Tabula rasa',
    },
    summary: (mode: string, positions: number, vacancies: number, persons: number, transfer: string) =>
      `(${mode})\u00A0: ${positions} ${positions < 2 ? 'poste' : 'postes'} dans la situation cible, dont ${vacancies} ` +
      `${vacancies < 2 ? 'poste vacant' : 'postes vacants'} (§ 93 BetrVG)\u00A0; ${persons} ` +
      `${persons < 2 ? 'personne' : 'personnes'} dans le pool de collaborateurs${transfer === '' ? '' : ` ${transfer}`}.`,
    transfer: (count: number) => `(dont ${count} avec transfert prévu selon le § 613a BGB)`,
    undoHint: '«\u00A0Défaire\u00A0» rétablit l’état précédent.',
    assignment:
      'Qui occupera les postes vacants reste à décider\u00A0: l’affectation se fait dans l’organigramme par glisser-déposer ' +
      'ou via «\u00A0Affecter un poste\u00A0» dans le pool de collaborateurs.',
    showOrg: 'Passer à l’organigramme',
    dismiss: 'Fermer le message',
  },

  balance: {
    region: 'Bilan en ETP',
    chip: (label: string, value: string) => `${label}\u00A0: ${value}`,
    chips: {
      ist: {
        label: 'ETP actuels',
        title:
          'Volume de postes de tous les blocs fonctionnels dans la situation actuelle (postes avec leur quote-part, postes vacants compris)',
      },
      keep: { label: 'Maintien chez Bank SE (ETP)', title: 'Volume de postes qui reste chez Bank SE (ancien employeur)' },
      transfer: {
        label: 'Transfert § 613a (ETP)',
        title: 'Volume de postes qui passe à la société acquéreuse lors du transfert d’entreprise (§ 613a BGB)',
      },
      cut: { label: 'Réduction nette (ETP)', title: 'Volume de postes supprimé en net' },
      build: {
        label: 'Création (ETP)',
        title: 'Création prévue de nouveaux postes (vérifier la publication selon le § 93 BetrVG)',
      },
    },
    istHeads: {
      text: (heads: number) => `Têtes actuelles (effectif)\u00A0: ${heads}`,
      title: (example: string) =>
        'Têtes (personnes) sur les postes de tous les blocs fonctionnels dans la situation actuelle\u00A0: le droit du ' +
        `travail (§ 111 BetrVG, § 17 KSchG) compte les têtes, pas les ETP. Quatre personnes à temps partiel peuvent occuper ${example} ETP.`,
    },
    affectedHeads: {
      text: (cut: number, transfer: number) => `Têtes concernées\u00A0: ${cut} en réduction · ${transfer} en transfert`,
      exceeds: ' (davantage de têtes que d’ETP)',
      title:
        'Têtes sur les postes qui tombent en réduction ou en transfert avec «\u00A0Reconduire provisoirement l’effectif ' +
        'existant\u00A0» (ordre de la liste)\u00A0: une valeur indicative calculée, pas une sélection de personnes',
    },
    unbalanced: {
      text: (count: number) =>
        `⚡ Somme incohérente\u00A0: ${count} ${count < 2 ? 'bloc fonctionnel' : 'blocs fonctionnels'}`,
      title: (names: string) =>
        `Le maintien, le transfert et la réduction ne correspondent pas aux ETP actuels\u00A0: ${names}`,
    },
    alertTitle: (title: string) => `${title}\u00A0:`,
    stale: (count: number) =>
      `L’organigramme actuel a changé depuis la dérivation (${count} ` +
      `${count < 2 ? 'bloc fonctionnel diffère' : 'blocs fonctionnels diffèrent'}). «\u00A0Dériver de l’organisation ` +
      'actuelle\u00A0» recrée le TOM\u00A0; la planification existante est perdue (possibilité de défaire).',
  },

  empty:
    'Pas encore de TOM. «\u00A0Dériver de l’organisation actuelle\u00A0» crée les blocs fonctionnels à partir de ' +
    'l’organigramme\u00A0; vous pouvez aussi créer un bloc fonctionnel manuellement.',

  columns: {
    ist: { title: 'TOM actuel', note: 'Référence, lecture seule' },
    soll: { title: 'TOM cible', note: 'Planification en ETP' },
  },

  none: {
    name: 'sans désignation',
    department: 'sans département',
    location: 'sans site',
    grade: 'sans grade',
  },

  ist: {
    label: (name: string) => `Actuel\u00A0: ${name}`,
    fteUnit: 'ETP',
    headsCount: (heads: number) => `${heads} ${heads < 2 ? 'tête' : 'têtes'}`,
    headsTitle:
      'Têtes actuelles (effectif)\u00A0: personnes sur les postes de ce bloc fonctionnel\u00A0; chaque personne à temps partiel compte pour une tête entière',
    handMade: 'Créé manuellement\u00A0: aucun poste dans la situation actuelle.',
    sources: (count: number, ids: string) => `${count} ${count < 2 ? 'poste' : 'postes'}\u00A0: ${ids}`,
    stale: 'Situation actuelle modifiée depuis la dérivation',
  },

  soll: {
    label: (name: string) => `Cible\u00A0: ${name}`,
    nameAria: (id: string) => `Nom du bloc fonctionnel ${id}`,
    namePlaceholder: 'Bloc fonctionnel / tâche',
    removeAria: (name: string) => `Retirer le bloc fonctionnel ${name}`,
    removeTitle: 'Retirer le bloc fonctionnel (possibilité de défaire)',
    department: 'Département',
    location: 'Site',
    grade: { label: 'Grade des nouveaux postes', none: '– aucun –' },
    amounts: {
      keep: 'Maintien chez Bank SE',
      transfer: 'Transfert § 613a',
      cut: 'Suppression / réduction',
      build: 'Création de postes',
    },
    affected: {
      text: (cut: number, transfer: number) =>
        `Concernées\u00A0: ${cut} ${cut < 2 ? 'tête' : 'têtes'} en réduction · ${transfer} en transfert`,
      exceeds: ' – davantage de têtes que d’ETP (temps partiel)',
      title:
        'Têtes sur les postes qui tombent en réduction ou en transfert avec «\u00A0Reconduire provisoirement l’effectif ' +
        'existant\u00A0» (ordre de la liste)\u00A0: une valeur indicative calculée, pas une sélection de personnes\u00A0; le ' +
        'droit du travail compte les têtes, pas les ETP',
    },
    rationale: { label: 'Justification / remarque', placeholder: 'p. ex. baisse du volume après la vente' },
    balanceTitle: (ist: string, keep: string, transfer: string, cut: string) =>
      `Actuel ${ist} ETP = maintien ${keep} + transfert ${transfer} + réduction ${cut}`,
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = {
  // „FTE“ und die Vorlagen „Bezeichnung: Wert“ und „Überschrift:“ lauten im Englischen wie im Deutschen
  sameAsGerman: { en: ['balance.chip', 'balance.alertTitle', 'ist.fteUnit'], fr: [] },
  placeholders: [],
  samples: {},
}
