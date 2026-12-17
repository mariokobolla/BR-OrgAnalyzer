import type { Locale } from '../locale.ts'
import type { AreaExemptions } from './types.ts'

/**
 * PoolPanel, PoolAssignDialog, ReleasePersonDialog und FillVacancyDialog: der Mitarbeiter-Pool unter dem SOLL-Baum und seine
 * Dialoge. Die deutschen Bezeichnungen unter `names` gleichen den Konstanten in utils/pool.ts Zeichen für Zeichen (die
 * Beschlussvorlage nutzt sie weiter deutsch); die Oberfläche schlägt sie hier nach Kennung nach. Die Einheit „FTE“ heißt
 * französisch „ETP“; Zahlen und Prozentangaben setzen die Komponenten in der Schreibweise der Sprache ein. Gesetzesverweise
 * (§ 613a BGB, § 111 BetrVG …) bleiben in allen Sprachen deutsch. Namen, Stellenbezeichnungen und Notizen der Personen sind
 * Nutzerdaten und werden nicht übersetzt.
 */
export const de = {
  /** Bezeichnungen der Pools und Stände, siehe `POOL1_TITLE`, `POOL2_TITLE`, `ACQUIRER_POOL_TITLE`, `OBJECTION_LABEL` und `TRANSFER_CONSENT_LABELS` */
  names: {
    pool1: 'Pool 1: Ohne Stelle / Verbleib ungeklärt (Alt-AG)',
    pool2: 'Pool 2: Übergang zum neuen Arbeitgeber (§ 613a BGB)',
    acquirerPool: 'Übergang ohne Stelle (§ 613a BGB) – Zuordnung offen',
    objection: 'Widerspruch § 613a Abs. 6',
    consent: {
      pending: 'Offen – Widerspruch noch möglich',
      no_objection: 'Kein Widerspruch (Frist abgelaufen)',
      consented: 'Verzicht auf Widerspruch erklärt',
    },
  },

  /** Texte, die mehrere Dialoge und der Bereich gemeinsam haben */
  shared: {
    person: 'Person:',
    whatToDo: 'Was soll geschehen?',
    noCapacity: 'Im SOLL gibt es keine Stelle mit freier Kapazität.',
    /** Unterstellte Stellen, die bei einer entfallenden Stelle aufrücken: „2 unterstellte Stellen rücken … auf.“ */
    promotion: (reports: number) =>
      `${reports} unterstellte ${reports === 1 ? 'Stelle rückt' : 'Stellen rücken'} zur nächsthöheren Führungskraft auf.`,
  },

  /** Eine Person in Pool 1 oder Pool 2 als Kachel mit ihren Aktionen */
  tile: {
    personnelNumber: (number: string) => `Personalnummer ${number}`,
    fteTitle: 'Arbeitszeitanteil in FTE (1,0 = Vollzeit)',
    /** In eckigen Klammern: „60 % · 0,6 FTE“ */
    share: (percent: string, fte: string) => `${percent} · ${fte} FTE`,
    locationInBr: (place: string) => `${place} – BR-Zuständigkeit gegeben`,
    locationOutsideBr: (place: string) => `${place} – außerhalb der BR-Zuständigkeit`,
    internalTag: 'INT',
    externalTag: 'EXT',
    internalTitle: 'Intern',
    externalTitle: 'Extern: zählt nicht bei Verbleibsanfragen',
    transferTag: 'Übergang § 613a',
    transferTitle: 'Übergang im Betriebsübergang (§ 613a BGB) vorgesehen: kein Personalabbau, zählt nicht als Verbleibsanfrage',
    objectionTitle:
      'Die Person hat dem Übergang widersprochen (§ 613a Abs. 6 BGB) und bleibt beim Alt-Arbeitgeber: Sie zählt bei den Verbleibsanfragen (§ 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG)',
    /** Bisherige Stelle: „bisher P005 Sachbearbeiter, Grade 9, FRA“ */
    former: (position: string) => `bisher ${position}`,
    status: 'Status:',
    consentLabel: (name: string) => `Stand des Übergangs von ${name} (§ 613a BGB)`,
    /** Zugang der Unterrichtung (Pool 2): Beginn der Widerspruchsfrist */
    notice: {
      label: 'Unterrichtet am:',
      ariaLabel: (name: string) => `Zugang der Unterrichtung von ${name} (§ 613a Abs. 5 BGB)`,
      title:
        'Zugang der Unterrichtung über den Übergang (§ 613a Abs. 5 BGB): Mit ihm beginnt die Widerspruchsfrist von einem Monat (§ 613a Abs. 6 BGB).',
    },
    target: {
      label: 'Zielstelle (neuer AG):',
      ariaLabel: (name: string) => `Geplante Zielstelle von ${name} beim neuen Arbeitgeber`,
      automatic: 'automatisch (bisherige Stelle)',
    },
    object: {
      label: 'Widerspruch eingelegt (§ 613a Abs. 6)',
      title:
        'Die Person widerspricht dem Übergang (§ 613a Abs. 6 BGB): Sie wechselt nach Pool 1 und zählt dort bei den Verbleibsanfragen (§ 111 BetrVG) und der Weiterbeschäftigung (§ 102 BetrVG)',
      aria: (name: string) => `Widerspruch von ${name} gegen den Übergang eingelegt (§ 613a Abs. 6 BGB)`,
    },
    moveToTransfer: {
      label: 'In Übergangs-Pool (§ 613a) verschieben',
      title: 'Übergang zum neuen Arbeitgeber (§ 613a BGB) vorsehen: kein Personalabbau, keine Verbleibsanfrage',
      aria: (name: string) => `${name} in den Übergangs-Pool (§ 613a BGB) verschieben`,
    },
    assign: {
      label: 'Stelle zuweisen',
      title: 'Einer vakanten Stelle oder Teilvakanz zuweisen',
      aria: (name: string) => `${name} einer vakanten Stelle zuweisen`,
    },
    back: {
      label: 'Zurück in Pool 1',
      title: 'Übergang nicht mehr vorsehen: Die Person liegt wieder in Pool 1 (Verbleib ungeklärt), ohne Widerspruch',
      aria: (name: string) => `${name} zurück in Pool 1 verschieben`,
    },
    /** Die Schaltfläche in Pool 2 heißt „Entfernen“ (`common.remove`) */
    dismiss: {
      label: 'Als ausgeschieden entfernen',
      title: 'Ohne Stelle aus dem Pool nehmen: gewöhnlicher Wegfall',
      aria: (name: string) => `${name} als ausgeschieden aus dem Pool entfernen`,
      ariaTransfer: (name: string) => `${name} aus Pool 2 entfernen`,
    },
  },

  /** Die beiden Pools als Bereich unter dem Baum */
  panel: {
    persons: (count: number) => `${count} ${count === 1 ? 'Person' : 'Personen'}`,
    description1:
      'Zählt voll bei den Verbleibsanfragen (Orientierungswert § 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG).',
    description2:
      'Kein Personalabbau bei der Alt-Bank, sondern Übergang nach § 613a BGB (Dokumentation für den Interessenausgleich). Ein Widerspruch (§ 613a Abs. 6 BGB) führt die Person nach Pool 1.',
    empty1: 'Noch niemand in Pool 1.',
    empty2: 'Noch niemand in Pool 2. Personen hierher ziehen oder in Pool 1 „In Übergangs-Pool (§ 613a) verschieben“ wählen.',
    footer:
      'Person auf eine vakante SOLL-Stelle oder eine Stelle mit freiem Anteil (Teilvakanz) ziehen oder „Stelle zuweisen“ wählen. Wer als ausgeschieden entfernt wird, gilt im Vergleich als gewöhnlicher Wegfall.',
  },

  /** Widerspruchsfrist (§ 613a Abs. 6 BGB) nach Zugang der Unterrichtung; `date` mit Wochentag */
  deadline: {
    missing: 'Unterrichtung nicht erfasst – Frist läuft noch nicht',
    running: (date: string, days: number) => `Widerspruchsfrist bis ${date} (noch ${days} ${days === 1 ? 'Tag' : 'Tage'})`,
    today: (date: string) => `Widerspruchsfrist endet heute (${date})`,
    overdue: (date: string) => `Widerspruchsfrist abgelaufen am ${date} – Stand prüfen`,
    ended: (date: string) => `Widerspruchsfrist bis ${date}`,
    note:
      'Widerspruchsfrist: ein Monat nach Zugang der Unterrichtung (§ 613a Abs. 6 BGB; Fristende nach §§ 187, 188 BGB, am ' +
      'Wochenende der nächste Montag nach § 193 BGB, Feiertage nicht berücksichtigt). Sie läuft nur nach ordnungsgemäßer ' +
      'Unterrichtung (§ 613a Abs. 5 BGB).',
  },

  /** Stand des Übergangs nach den Angaben der Bank SE (Käufer-Niederlassung: an Besetzungsvorschlägen und im Pool) */
  status: {
    /** Geklärter Stand: „Bank SE: Verzicht auf Widerspruch erklärt“; `consent` ist ein Text aus `names.consent` */
    bank: (consent: string) => `Bank SE: ${consent}`,
    /** Offener Stand mit Frist: „Bank SE: Offen – Widerspruch noch möglich · Widerspruchsfrist bis …“ */
    bankWithDeadline: (consent: string, deadline: string) => `Bank SE: ${consent} · ${deadline}`,
    objected: 'Bank SE: Widerspruch § 613a Abs. 6 – bleibt bei der Bank SE',
    objectedTitle:
      'Die Person hat dem Übergang widersprochen (§ 613a Abs. 6 BGB): Ihr Arbeitsverhältnis bleibt bei der Bank SE, sie kann bei der Käufer-Niederlassung keine Stelle besetzen.',
    retention: 'Bank SE: Pool 1 – Übergang dort noch nicht vorgesehen',
    retentionTitle:
      'Bei der Bank SE liegt die Person in Pool 1 (ohne Stelle, Verbleib ungeklärt): Geht sie über, dort „In Übergangs-Pool (§ 613a) verschieben“ wählen.',
    objectedHere: 'Widerspruch nur hier erfasst – bei der Bank SE erfassen',
    objectedHereTitle:
      'Der Widerspruch (§ 613a Abs. 6 BGB) steht nur bei der Käufer-Niederlassung. Er wirkt bei der Bank SE: „Bei der Bank SE erfassen“ führt die Person dort nach Pool 1 und entfernt sie hier.',
  },

  /** Pool der Käufer-Niederlassung im Aufbau: ein Pool, der Stand des Übergangs nur zur Ansicht (gepflegt bei der Bank SE) */
  acquirer: {
    description:
      'Personen, deren Arbeitsverhältnis nach dem Plan der Bank SE übergeht (§ 613a BGB) und die hier noch keine Stelle haben. Den Stand des Übergangs (Unterrichtung, Widerspruchsfrist, Widerspruch) pflegt die Bank SE; hier steht er nur zur Ansicht.',
    empty: 'Niemand ohne Stelle. Eine besetzte Stelle hierher ziehen löst die Person; sie bleibt im Übergang.',
    footer:
      'Person auf eine vakante Stelle oder eine Stelle mit freiem Anteil ziehen oder „Stelle zuweisen“ wählen. Solange ein Widerspruch noch möglich ist, ist jede Zuordnung vorläufig.',
    object: {
      label: 'Widerspruch erfassen',
      title:
        'Die Person widerspricht dem Übergang (§ 613a Abs. 6 BGB): Bei der Bank SE kommt sie nach Pool 1 (Verbleib ungeklärt), hier entfällt sie.',
      aria: (name: string) => `Widerspruch von ${name} gegen den Übergang erfassen (§ 613a Abs. 6 BGB)`,
    },
    record: {
      label: 'Bei der Bank SE erfassen',
      title:
        'Den hier erfassten Widerspruch (§ 613a Abs. 6 BGB) bei der Bank SE übernehmen: Dort kommt die Person nach Pool 1, hier entfällt sie.',
      aria: (name: string) => `Widerspruch von ${name} bei der Bank SE erfassen`,
    },
    dismiss: {
      title: 'Aus dem Pool der Käufer-Niederlassung nehmen; ein Ausscheiden erfasst die Bank SE, bei der das Arbeitsverhältnis besteht.',
      aria: (name: string) => `${name} aus dem Pool der Käufer-Niederlassung entfernen`,
    },
    blocked: 'Widerspruch erfasst: Die Person bleibt bei der Bank SE und kann hier keine Stelle besetzen.',
  },

  /** Hinweis beim Ziehen: Was geschieht, wenn die Kachel bzw. Person hier abgelegt wird */
  drop: {
    here: (text: string) => `Hier ablegen: ${text}`,
    /** Der Zeiger steht über dem Pool */
    release: (text: string) => `Loslassen: ${text}`,
    pool1: 'Pool 1 (Verbleib ungeklärt)',
    pool2: 'Pool 2 (Übergang § 613a BGB)',
    acquirer: 'den Pool „Übergang ohne Stelle“',
    detachShared: (name: string, id: string, where: string) =>
      `${name} von Stelle ${id} lösen – die andere Besetzung bleibt, der Stellenanteil wird Teilvakanz, die Person kommt in ${where}.`,
    detach: (id: string, where: string) => `Person von Stelle ${id} lösen – die Stelle wird vakant, die Person kommt in ${where}.`,
    movePerson: (name: string, pool: number) => `${name} nach Pool ${pool} verschieben.`,
    moveUnnamed: (pool: number) => `Person nach Pool ${pool} verschieben.`,
  },

  /** Dialog „Stelle zuweisen“: Person aus dem Pool auf eine Stelle mit freier Kapazität setzen */
  assign: {
    heading: 'Stelle zuweisen',
    former: (position: string) => `Bisher: ${position}`,
    searchLabel: 'Stelle suchen (vakant oder mit freiem Anteil)',
    searchPlaceholder: 'ID, Funktion, Standort oder Grade',
    listLabel: 'Vakante Stelle bzw. Teilvakanz',
    count: (shown: number, total: number) => `${shown} von ${total} Stellen mit freier Kapazität`,
    hint: 'Die Person wechselt auf die Stelle und verlässt den Pool. Titel, Grade, Abteilung, Standort und Führungskraft der Stelle bleiben, denn das ist die ausgeschriebene Stelle. Bei einer Teilvakanz kommt die Person zu den übrigen Besetzungen hinzu; sie erhält ihren Arbeitszeitanteil, höchstens den freien Anteil.',
  },

  /** Rückfrage beim Entfernen einer besetzten Stelle im SOLL: Was geschieht mit Stelle und Person? */
  release: {
    headingPosition: 'Besetzte Stelle entfernen',
    headingPerson: 'Person von geteilter Stelle lösen',
    position: 'Stelle:',
    /** Nur die Person(en) lösen: eine einzelne von mehreren (`single`), die Person bzw. alle Personen der Stelle */
    vacate: {
      single: {
        label: 'Nur diese Person von der Stelle lösen (Teilvakanz)',
        hint: (sharedWith: string) =>
          `Die Stelle bleibt mit ${sharedWith} besetzt; der frei gewordene Anteil ist eine Teilvakanz (Ausschreibung § 93 BetrVG, Aufstockung § 9 TzBfG). Die Person kommt in den gewählten Pool.`,
      },
      one: {
        label: 'Nur Person von Stelle lösen (Stelle wird vakant)',
        hint: 'Die Kachel bleibt als vakante Stelle im Baum und wird zur Ausschreibung (§ 93) vorgemerkt. Die Person kommt in den gewählten Pool.',
      },
      many: {
        label: 'Nur Personen von Stelle lösen (Stelle wird vakant)',
        hint: 'Die Kachel bleibt als vakante Stelle im Baum und wird zur Ausschreibung (§ 93) vorgemerkt. Die Personen kommen in den gewählten Pool.',
      },
    },
    /** Stelle streichen; `promotion` ist leer oder der Satz `shared.promotion` */
    dissolve: {
      one: {
        label: 'Stelle streichen, Person in den Pool verschieben',
        hint: (promotion: string) => `Die Kachel wird gelöscht${promotion ? `; ${promotion}` : '.'} Die Person kommt in den gewählten Pool.`,
      },
      many: {
        label: 'Stelle streichen, alle Personen in den Pool verschieben',
        hint: (promotion: string) =>
          `Die Kachel wird gelöscht${promotion ? `; ${promotion}` : '.'} Die Personen kommen in den gewählten Pool.`,
      },
    },
    remove: {
      single: {
        label: 'Diese Person komplett entfernen (z. B. Austritt/Rente)',
        hint: (sharedWith: string) =>
          `Die Person kommt nicht in den Pool; die Stelle bleibt mit ${sharedWith} besetzt, der Anteil ist Teilvakanz. Im Vergleich gilt das als Wegfall.`,
      },
      one: {
        label: 'Stelle und Person komplett entfernen (z. B. Austritt/Rente)',
        hint: (promotion: string) =>
          `Wie bisheriges Löschen: Die Kachel wird gelöscht${promotion ? `; ${promotion}` : '.'} Die Person kommt nicht in den Pool; im Vergleich gilt das als Wegfall.`,
      },
      many: {
        label: 'Stelle und alle Personen komplett entfernen (z. B. Austritt/Rente)',
        hint: (promotion: string) =>
          `Wie bisheriges Löschen: Die Kachel wird gelöscht${promotion ? `; ${promotion}` : '.'} Die Personen kommen nicht in den Pool; im Vergleich gilt das als Wegfall.`,
      },
    },
    poolQuestion: {
      one: 'In welchen Pool kommt die Person?',
      many: 'In welchen Pool kommen die Personen?',
    },
    /** Pool 1 heißt wie `names.pool1` */
    pool1Hint: 'Zählt voll bei den Verbleibsanfragen (§ 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG).',
    pool2: {
      label: 'In Pool 2 verschieben (Übergang § 613a BGB)',
      hint: 'Übergang zum neuen Arbeitgeber: kein Personalabbau und keine Verbleibsanfrage. Ein Widerspruch (§ 613a Abs. 6 BGB) führt die Person später zurück in Pool 1.',
    },
    /** Käufer-Niederlassung im Aufbau: Die Person bleibt im Übergang (Pool „Übergang ohne Stelle“) oder widerspricht */
    acquirer: {
      question: {
        one: 'Was geschieht mit der Person?',
        many: 'Was geschieht mit den Personen?',
      },
      /** Die Wahl heißt wie `names.acquirerPool` */
      stayHint: 'Das Arbeitsverhältnis geht weiter über; die Person lässt sich einer anderen Stelle zuordnen.',
      object: {
        label: 'Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB)',
        hint: 'Die Person bleibt bei der Bank SE: Der Widerspruch wird dort erfasst (Pool 1, Verbleib ungeklärt), hier entfällt sie.',
      },
    },
    externalPerson: 'Die Person ist extern: Externe zählen weder bei Verbleibsanfragen noch beim Personalabbau (§ 111 BetrVG).',
    externalPosition: 'Die Stelle ist extern besetzt: Externe zählen weder bei Verbleibsanfragen noch beim Personalabbau (§ 111 BetrVG).',
  },

  /** Dialog „Vakante Stelle besetzen“ bzw. „Teilvakanz besetzen“: Welche Person übernimmt die Stelle? */
  fill: {
    headingPartial: 'Teilvakanz besetzen',
    headingVacant: 'Vakante Stelle besetzen',
    targetPartial: 'Stelle mit freiem Anteil:',
    targetVacant: 'Vakante Stelle:',
    partialHint:
      'Die Person kommt zu den bisherigen Besetzungen hinzu; sie erhält ihren Arbeitszeitanteil, höchstens den freien Anteil der Stelle.',
    searchLabel: 'Person suchen',
    searchPlaceholder: 'Name, Personalnummer, ID oder Funktion',
    listLabel: 'Person (besetzte Stelle)',
    none: 'Es gibt keine besetzte Stelle, deren Person die Stelle übernehmen könnte.',
    count: (shown: number, total: number) => `${shown} von ${total} Personen`,
    fillOption: {
      label: 'Stelle besetzen (empfohlen)',
      hint: 'Die Person wechselt auf die Stelle. Titel, Grade, Abteilung, Standort und Führungskraft der Stelle bleiben.',
    },
    subordinateOption: {
      label: 'Als Führungskraft unterstellen',
      hint: 'Die Person wird der vakanten Stelle unterstellt; die Vakanz bleibt bestehen.',
      notPossible:
        'Nicht möglich: Die Person ist der Stelle bereits unterstellt oder ihr übergeordnet, oder sie teilt sich ihre Stelle mit anderen.',
    },
    /** Auf der bisherigen Stelle bleiben andere (geteilte Stelle): `stays` nennt sie */
    stays: (id: string, stays: string) =>
      `Die bisherige Stelle ${id} bleibt mit ${stays} besetzt; der frei gewordene Anteil ist eine Teilvakanz (Ausschreibung § 93 BetrVG / Aufstockung § 9 TzBfG prüfen).`,
    backfillQuestion: (id: string) => `Bisherige Stelle ${id} nachbesetzen?`,
    backfillYes: {
      label: 'Ja, als vakant markieren',
      hint: 'Die Stelle bleibt bestehen und wird zur Ausschreibung (§ 93) vorgemerkt.',
    },
    backfillNo: {
      label: 'Nein, Stelle entfällt',
      /** `promotion` ist der Satz `shared.promotion` */
      hintReports: (promotion: string) => `Die Stelle wird entfernt; ${promotion}`,
      hint: 'Die Stelle wird aus dem SOLL entfernt.',
    },
  },
}

export const en: typeof de = {
  names: {
    pool1: 'Pool 1: No position / retention unresolved (former employer)',
    pool2: 'Pool 2: Transfer to the new employer (§ 613a BGB)',
    acquirerPool: 'Transfer without position (§ 613a BGB) – assignment open',
    objection: 'Objection § 613a para. 6',
    consent: {
      pending: 'Open – objection still possible',
      no_objection: 'No objection (period expired)',
      consented: 'Waiver of objection declared',
    },
  },

  shared: {
    person: 'Person:',
    whatToDo: 'What should happen?',
    noCapacity: 'There is no position with free capacity in the target state.',
    promotion: (reports: number) =>
      `${reports} subordinate ${reports === 1 ? 'position moves' : 'positions move'} up to the next higher manager.`,
  },

  tile: {
    personnelNumber: (number: string) => `Personnel number ${number}`,
    fteTitle: 'Working-time share in FTE (1.0 = full-time)',
    share: (percent: string, fte: string) => `${percent} · ${fte} FTE`,
    locationInBr: (place: string) => `${place} – within works council (BR) jurisdiction`,
    locationOutsideBr: (place: string) => `${place} – outside works council (BR) jurisdiction`,
    internalTag: 'INT',
    externalTag: 'EXT',
    internalTitle: 'Internal',
    externalTitle: 'External: does not count towards retention enquiries',
    transferTag: 'Transfer § 613a',
    transferTitle:
      'Transfer planned as part of the transfer of undertaking (§ 613a BGB): no staff reduction, does not count as a retention enquiry',
    objectionTitle:
      'The person has objected to the transfer (§ 613a para. 6 BGB) and remains with the former employer: they count towards the retention enquiries (§ 111 BetrVG) and for continued employment (§ 102 para. 3 no. 3 BetrVG)',
    former: (position: string) => `formerly ${position}`,
    status: 'Status:',
    consentLabel: (name: string) => `Transfer status of ${name} (§ 613a BGB)`,
    notice: {
      label: 'Informed on:',
      ariaLabel: (name: string) => `Date ${name} received the information (§ 613a para. 5 BGB)`,
      title:
        'Date the information about the transfer was received (§ 613a para. 5 BGB): the one-month objection period starts with it (§ 613a para. 6 BGB).',
    },
    target: {
      label: 'Target position (new employer):',
      ariaLabel: (name: string) => `Planned target position of ${name} at the new employer`,
      automatic: 'automatic (previous position)',
    },
    object: {
      label: 'Objection lodged (§ 613a para. 6)',
      title:
        'The person objects to the transfer (§ 613a para. 6 BGB): they move to Pool 1, where they count towards the retention enquiries (§ 111 BetrVG) and continued employment (§ 102 BetrVG)',
      aria: (name: string) => `Objection lodged by ${name} to the transfer (§ 613a para. 6 BGB)`,
    },
    moveToTransfer: {
      label: 'Move to transfer pool (§ 613a)',
      title: 'Plan the transfer to the new employer (§ 613a BGB): no staff reduction, no retention enquiry',
      aria: (name: string) => `Move ${name} to the transfer pool (§ 613a BGB)`,
    },
    assign: {
      label: 'Assign position',
      title: 'Assign to a vacant position or part-vacancy',
      aria: (name: string) => `Assign ${name} to a vacant position`,
    },
    back: {
      label: 'Back to Pool 1',
      title: 'Transfer no longer planned: the person is back in Pool 1 (retention unresolved), without an objection',
      aria: (name: string) => `Move ${name} back to Pool 1`,
    },
    dismiss: {
      label: 'Remove as having left',
      title: 'Take the person out of the pool without a position: ordinary removal',
      aria: (name: string) => `Remove ${name} from the pool as having left`,
      ariaTransfer: (name: string) => `Remove ${name} from Pool 2`,
    },
  },

  panel: {
    persons: (count: number) => `${count} ${count === 1 ? 'person' : 'persons'}`,
    description1:
      'Counts in full towards the retention enquiries (guideline value § 111 BetrVG) and for continued employment (§ 102 para. 3 no. 3 BetrVG).',
    description2:
      'No staff reduction at the former employer, but a transfer under § 613a BGB (documentation for the reconciliation of interests, Interessenausgleich). An objection (§ 613a para. 6 BGB) moves the person to Pool 1.',
    empty1: 'Nobody in Pool 1 yet.',
    empty2: 'Nobody in Pool 2 yet. Drag persons here or choose “Move to transfer pool (§ 613a)” in Pool 1.',
    footer:
      'Drag a person onto a vacant position in the target state or a position with a free share (part-vacancy), or choose “Assign position”. Anyone removed as having left counts as an ordinary removal in the comparison.',
  },

  deadline: {
    missing: 'Information not recorded – the period has not started',
    running: (date: string, days: number) => `Objection period until ${date} (${days} ${days === 1 ? 'day' : 'days'} left)`,
    today: (date: string) => `Objection period ends today (${date})`,
    overdue: (date: string) => `Objection period expired on ${date} – check the status`,
    ended: (date: string) => `Objection period until ${date}`,
    note:
      'Objection period: one month after receipt of the information (§ 613a para. 6 BGB; end of period under §§ 187, 188 BGB, ' +
      'moved to the next Monday at weekends under § 193 BGB, public holidays not considered). It only runs after proper ' +
      'information (§ 613a para. 5 BGB).',
  },

  status: {
    bank: (consent: string) => `Bank SE status: ${consent}`,
    bankWithDeadline: (consent: string, deadline: string) => `Bank SE status: ${consent} · ${deadline}`,
    objected: 'Bank SE status: objection § 613a para. 6 – stays with Bank SE',
    objectedTitle:
      'The person has objected to the transfer (§ 613a para. 6 BGB): their employment stays with Bank SE, they cannot fill a position at the buyer branch.',
    retention: 'Bank SE status: Pool 1 – transfer not yet planned there',
    retentionTitle:
      'At Bank SE the person is in Pool 1 (no position, retention unresolved): if they transfer, choose “Move to transfer pool (§ 613a)” there.',
    objectedHere: 'Objection recorded here only – record it at Bank SE',
    objectedHereTitle:
      'The objection (§ 613a para. 6 BGB) is recorded only at the buyer branch. It takes effect at Bank SE: “Record at Bank SE” moves the person to Pool 1 there and removes them here.',
  },

  acquirer: {
    description:
      'Persons whose employment transfers under the Bank SE plan (§ 613a BGB) and who have no position here yet. Bank SE maintains the transfer status (information, objection period, objection); it is shown here for reference only.',
    empty: 'Nobody without a position. Dragging a filled position here releases the person; they remain in transfer.',
    footer:
      'Drag a person onto a vacant position or a position with a free share, or choose “Assign position”. As long as an objection is still possible, every assignment is provisional.',
    object: {
      label: 'Record objection',
      title:
        'The person objects to the transfer (§ 613a para. 6 BGB): at Bank SE they move to Pool 1 (retention unresolved), here they are removed.',
      aria: (name: string) => `Record the objection of ${name} to the transfer (§ 613a para. 6 BGB)`,
    },
    record: {
      label: 'Record at Bank SE',
      title:
        'Take over the objection recorded here (§ 613a para. 6 BGB) at Bank SE: there the person moves to Pool 1, here they are removed.',
      aria: (name: string) => `Record the objection of ${name} at Bank SE`,
    },
    dismiss: {
      title: 'Remove from the buyer branch pool; a departure is recorded at Bank SE, where the employment exists.',
      aria: (name: string) => `Remove ${name} from the buyer branch pool`,
    },
    blocked: 'Objection recorded: the person stays with Bank SE and cannot fill a position here.',
  },

  drop: {
    here: (text: string) => `Drop here: ${text}`,
    release: (text: string) => `Drop: ${text}`,
    pool1: 'Pool 1 (retention unresolved)',
    pool2: 'Pool 2 (transfer § 613a BGB)',
    acquirer: 'the pool “Transfer without position”',
    detachShared: (name: string, id: string, where: string) =>
      `release ${name} from position ${id} – the other occupant stays, the position’s share becomes a part-vacancy, the person goes to ${where}.`,
    detach: (id: string, where: string) =>
      `release the person from position ${id} – the position becomes vacant, the person goes to ${where}.`,
    movePerson: (name: string, pool: number) => `move ${name} to Pool ${pool}.`,
    moveUnnamed: (pool: number) => `move the person to Pool ${pool}.`,
  },

  assign: {
    heading: 'Assign position',
    former: (position: string) => `Formerly: ${position}`,
    searchLabel: 'Find position (vacant or with a free share)',
    searchPlaceholder: 'ID, function, location or grade',
    listLabel: 'Vacant position or part-vacancy',
    count: (shown: number, total: number) =>
      `${shown} of ${total} ${total === 1 ? 'position' : 'positions'} with free capacity`,
    hint: 'The person moves to the position and leaves the pool. The position’s title, grade, department, location and manager stay, because this is the position that was advertised. For a part-vacancy the person joins the other occupants; they receive their working-time share, at most the free share.',
  },

  release: {
    headingPosition: 'Remove filled position',
    headingPerson: 'Release person from shared position',
    position: 'Position:',
    vacate: {
      single: {
        label: 'Release only this person from the position (part-vacancy)',
        hint: (sharedWith: string) =>
          `The position remains filled by ${sharedWith}; the share that has become free is a part-vacancy (internal posting § 93 BetrVG, increase in working hours § 9 TzBfG). The person goes to the selected pool.`,
      },
      one: {
        label: 'Release only the person from the position (position becomes vacant)',
        hint: 'The tile stays in the tree as a vacant position and is marked for internal posting (§ 93). The person goes to the selected pool.',
      },
      many: {
        label: 'Release only the persons from the position (position becomes vacant)',
        hint: 'The tile stays in the tree as a vacant position and is marked for internal posting (§ 93). The persons go to the selected pool.',
      },
    },
    dissolve: {
      one: {
        label: 'Delete the position, move the person to the pool',
        hint: (promotion: string) => `The tile is deleted${promotion ? `; ${promotion}` : '.'} The person goes to the selected pool.`,
      },
      many: {
        label: 'Delete the position, move all persons to the pool',
        hint: (promotion: string) => `The tile is deleted${promotion ? `; ${promotion}` : '.'} The persons go to the selected pool.`,
      },
    },
    remove: {
      single: {
        label: 'Remove this person completely (e.g. departure/retirement)',
        hint: (sharedWith: string) =>
          `The person does not go to the pool; the position remains filled by ${sharedWith}, the share is a part-vacancy. In the comparison this counts as a removal.`,
      },
      one: {
        label: 'Remove the position and the person completely (e.g. departure/retirement)',
        hint: (promotion: string) =>
          `As with the previous deletion: the tile is deleted${promotion ? `; ${promotion}` : '.'} The person does not go to the pool; in the comparison this counts as a removal.`,
      },
      many: {
        label: 'Remove the position and all persons completely (e.g. departure/retirement)',
        hint: (promotion: string) =>
          `As with the previous deletion: the tile is deleted${promotion ? `; ${promotion}` : '.'} The persons do not go to the pool; in the comparison this counts as a removal.`,
      },
    },
    poolQuestion: {
      one: 'Which pool does the person go to?',
      many: 'Which pool do the persons go to?',
    },
    pool1Hint:
      'Counts in full towards the retention enquiries (§ 111 BetrVG) and for continued employment (§ 102 para. 3 no. 3 BetrVG).',
    pool2: {
      label: 'Move to Pool 2 (transfer § 613a BGB)',
      hint: 'Transfer to the new employer: no staff reduction and no retention enquiry. An objection (§ 613a para. 6 BGB) later returns the person to Pool 1.',
    },
    acquirer: {
      question: {
        one: 'What happens to the person?',
        many: 'What happens to the persons?',
      },
      stayHint: 'The employment still transfers; the person can be assigned to another position.',
      object: {
        label: 'Objection to the transfer (§ 613a para. 6 BGB)',
        hint: 'The person stays with Bank SE: the objection is recorded there (Pool 1, retention unresolved), here the person is removed.',
      },
    },
    externalPerson:
      'The person is external: external persons count neither towards retention enquiries nor towards staff reduction (§ 111 BetrVG).',
    externalPosition:
      'The position is filled externally: external persons count neither towards retention enquiries nor towards staff reduction (§ 111 BetrVG).',
  },

  fill: {
    headingPartial: 'Fill part-vacancy',
    headingVacant: 'Fill vacant position',
    targetPartial: 'Position with a free share:',
    targetVacant: 'Vacant position:',
    partialHint:
      'The person joins the existing occupants; they receive their working-time share, at most the free share of the position.',
    searchLabel: 'Find person',
    searchPlaceholder: 'Name, personnel number, ID or function',
    listLabel: 'Person (filled position)',
    none: 'There is no filled position whose person could take over the position.',
    count: (shown: number, total: number) => `${shown} of ${total} ${total === 1 ? 'person' : 'persons'}`,
    fillOption: {
      label: 'Fill the position (recommended)',
      hint: 'The person moves to the position. The position’s title, grade, department, location and manager stay.',
    },
    subordinateOption: {
      label: 'Place under the vacancy as manager',
      hint: 'The person is placed under the vacant position; the vacancy remains.',
      notPossible:
        'Not possible: the person already reports to the position or is above it, or shares their position with others.',
    },
    stays: (id: string, stays: string) =>
      `The previous position ${id} remains filled by ${stays}; the share that has become free is a part-vacancy (check internal posting § 93 BetrVG / increase in working hours § 9 TzBfG).`,
    backfillQuestion: (id: string) => `Backfill the previous position ${id}?`,
    backfillYes: {
      label: 'Yes, mark as vacant',
      hint: 'The position remains and is marked for internal posting (§ 93).',
    },
    backfillNo: {
      label: 'No, the position is removed',
      hintReports: (promotion: string) => `The position is removed; ${promotion}`,
      hint: 'The position is removed from the target state.',
    },
  },
}

export const fr: typeof de = {
  names: {
    pool1: 'Pool 1\u00A0: Sans poste / maintien non résolu (ancien employeur)',
    pool2: 'Pool 2\u00A0: Transfert au nouvel employeur (§ 613a BGB)',
    acquirerPool: 'Transfert sans poste (§ 613a BGB) – affectation ouverte',
    objection: 'Opposition § 613a al. 6',
    consent: {
      pending: 'Ouvert – opposition encore possible',
      no_objection: 'Pas d’opposition (délai expiré)',
      consented: 'Renonciation à l’opposition déclarée',
    },
  },

  shared: {
    person: 'Personne\u00A0:',
    whatToDo: 'Que doit-il se passer\u00A0?',
    noCapacity: 'Il n’y a aucun poste avec capacité libre dans la situation cible.',
    promotion: (reports: number) =>
      `${reports} ${reports < 2 ? 'poste subordonné est rattaché' : 'postes subordonnés sont rattachés'} au supérieur hiérarchique suivant.`,
  },

  tile: {
    personnelNumber: (number: string) => `Matricule ${number}`,
    fteTitle: 'Quotité de travail en ETP (1,0 = temps plein)',
    share: (percent: string, fte: string) => `${percent} · ${fte} ETP`,
    locationInBr: (place: string) => `${place} – relève de la compétence du comité d’entreprise (BR)`,
    locationOutsideBr: (place: string) => `${place} – hors compétence du comité d’entreprise (BR)`,
    internalTag: 'INT',
    externalTag: 'EXT',
    internalTitle: 'Interne',
    externalTitle: 'Externe\u00A0: ne compte pas dans les demandes de maintien',
    transferTag: 'Transfert § 613a',
    transferTitle:
      'Transfert prévu dans le cadre du transfert d’entreprise (§ 613a BGB)\u00A0: pas de réduction d’effectifs, ne compte pas comme demande de maintien',
    objectionTitle:
      'La personne a fait opposition au transfert (§ 613a al. 6 BGB) et reste chez l’ancien employeur\u00A0: elle compte dans les demandes de maintien (§ 111 BetrVG) et pour le maintien dans l’emploi (§ 102 al. 3 n° 3 BetrVG)',
    former: (position: string) => `précédemment ${position}`,
    status: 'Statut\u00A0:',
    consentLabel: (name: string) => `Statut du transfert de ${name} (§ 613a BGB)`,
    notice: {
      label: 'Informé le\u00A0:',
      ariaLabel: (name: string) => `Réception de l’information par ${name} (§ 613a al. 5 BGB)`,
      title:
        'Réception de l’information sur le transfert (§ 613a al. 5 BGB)\u00A0: le délai d’opposition d’un mois court à partir de cette date (§ 613a al. 6 BGB).',
    },
    target: {
      label: 'Poste cible (nouvel employeur)\u00A0:',
      ariaLabel: (name: string) => `Poste cible prévu pour ${name} chez le nouvel employeur`,
      automatic: 'automatique (poste précédent)',
    },
    object: {
      label: 'Opposition formée (§ 613a al. 6)',
      title:
        'La personne s’oppose au transfert (§ 613a al. 6 BGB)\u00A0: elle passe dans le Pool 1, où elle compte dans les demandes de maintien (§ 111 BetrVG) et pour le maintien dans l’emploi (§ 102 BetrVG)',
      aria: (name: string) => `Opposition formée par ${name} au transfert (§ 613a al. 6 BGB)`,
    },
    moveToTransfer: {
      label: 'Déplacer vers le pool de transfert (§ 613a)',
      title:
        'Prévoir le transfert au nouvel employeur (§ 613a BGB)\u00A0: pas de réduction d’effectifs, pas de demande de maintien',
      aria: (name: string) => `Déplacer ${name} vers le pool de transfert (§ 613a BGB)`,
    },
    assign: {
      label: 'Affecter un poste',
      title: 'Affecter à un poste vacant ou à une vacance partielle',
      aria: (name: string) => `Affecter ${name} à un poste vacant`,
    },
    back: {
      label: 'Retour au Pool 1',
      title: 'Ne plus prévoir le transfert\u00A0: la personne revient dans le Pool 1 (maintien non résolu), sans opposition',
      aria: (name: string) => `Remettre ${name} dans le Pool 1`,
    },
    dismiss: {
      label: 'Retirer (a quitté l’entreprise)',
      title: 'Retirer la personne du pool sans poste\u00A0: suppression ordinaire',
      aria: (name: string) => `Retirer ${name} du pool (a quitté l’entreprise)`,
      ariaTransfer: (name: string) => `Retirer ${name} du Pool 2`,
    },
  },

  panel: {
    persons: (count: number) => `${count} ${count < 2 ? 'personne' : 'personnes'}`,
    description1:
      'Compte intégralement dans les demandes de maintien (valeur indicative § 111 BetrVG) et pour le maintien dans l’emploi (§ 102 al. 3 n° 3 BetrVG).',
    description2:
      'Pas de réduction d’effectifs chez l’ancien employeur, mais un transfert selon le § 613a BGB (documentation pour l’accord d’intérêts, Interessenausgleich). Une opposition (§ 613a al. 6 BGB) fait passer la personne dans le Pool 1.',
    empty1: 'Aucune personne dans le Pool 1 pour l’instant.',
    empty2:
      'Aucune personne dans le Pool 2 pour l’instant. Faites glisser des personnes ici ou choisissez «\u00A0Déplacer vers le pool de transfert (§ 613a)\u00A0» dans le Pool 1.',
    footer:
      'Faites glisser une personne sur un poste vacant de la situation cible ou sur un poste avec quote-part libre (vacance partielle), ou choisissez «\u00A0Affecter un poste\u00A0». Une personne retirée comme ayant quitté l’entreprise est comptée comme une suppression ordinaire dans la comparaison.',
  },

  deadline: {
    missing: 'Information non saisie – le délai ne court pas encore',
    running: (date: string, days: number) =>
      `Délai d’opposition jusqu’au ${date} (encore ${days} ${days < 2 ? 'jour' : 'jours'})`,
    today: (date: string) => `Le délai d’opposition expire aujourd’hui (${date})`,
    overdue: (date: string) => `Délai d’opposition expiré le ${date} – vérifier le statut`,
    ended: (date: string) => `Délai d’opposition jusqu’au ${date}`,
    note:
      'Délai d’opposition\u00A0: un mois après réception de l’information (§ 613a al. 6 BGB\u00A0; fin du délai selon les ' +
      '§§ 187, 188 BGB, reportée au lundi suivant en fin de semaine selon le § 193 BGB, jours fériés non pris en compte). Il ne ' +
      'court qu’après une information régulière (§ 613a al. 5 BGB).',
  },

  status: {
    bank: (consent: string) => `Statut Bank SE\u00A0: ${consent}`,
    bankWithDeadline: (consent: string, deadline: string) => `Statut Bank SE\u00A0: ${consent} · ${deadline}`,
    objected: 'Statut Bank SE\u00A0: opposition § 613a al. 6 – reste chez Bank SE',
    objectedTitle:
      'La personne s’est opposée au transfert (§ 613a al. 6 BGB)\u00A0: son contrat de travail reste chez Bank SE, elle ne peut pas occuper de poste auprès de la succursale de l’acquéreur.',
    retention: 'Statut Bank SE\u00A0: Pool 1 – transfert pas encore prévu',
    retentionTitle:
      'Chez Bank SE, la personne figure dans le Pool 1 (sans poste, maintien non résolu)\u00A0: si elle est transférée, choisir «\u00A0Déplacer vers le pool de transfert (§ 613a)\u00A0» là-bas.',
    objectedHere: 'Opposition saisie ici seulement – la saisir chez Bank SE',
    objectedHereTitle:
      'L’opposition (§ 613a al. 6 BGB) n’est saisie qu’auprès de la succursale de l’acquéreur. Elle produit ses effets chez Bank SE\u00A0: «\u00A0Saisir chez Bank SE\u00A0» place la personne dans le Pool 1 là-bas et la retire ici.',
  },

  acquirer: {
    description:
      'Personnes dont le contrat de travail est transféré selon le plan de Bank SE (§ 613a BGB) et qui n’ont pas encore de poste ici. Bank SE gère le statut du transfert (information, délai d’opposition, opposition)\u00A0; il n’est affiché ici qu’à titre indicatif.',
    empty: 'Aucune personne sans poste. Faire glisser un poste occupé ici détache la personne\u00A0; elle reste en transfert.',
    footer:
      'Faites glisser une personne sur un poste vacant ou un poste avec quote-part libre, ou choisissez «\u00A0Affecter un poste\u00A0». Tant qu’une opposition reste possible, toute affectation est provisoire.',
    object: {
      label: 'Saisir l’opposition',
      title:
        'La personne s’oppose au transfert (§ 613a al. 6 BGB)\u00A0: chez Bank SE, elle passe dans le Pool 1 (maintien non résolu), ici elle est retirée.',
      aria: (name: string) => `Saisir l’opposition de ${name} au transfert (§ 613a al. 6 BGB)`,
    },
    record: {
      label: 'Saisir chez Bank SE',
      title:
        'Reprendre chez Bank SE l’opposition saisie ici (§ 613a al. 6 BGB)\u00A0: la personne passe dans le Pool 1 là-bas et est retirée ici.',
      aria: (name: string) => `Saisir l’opposition de ${name} chez Bank SE`,
    },
    dismiss: {
      title: 'Retirer du pool de la succursale de l’acquéreur\u00A0; un départ est saisi chez Bank SE, où le contrat de travail existe.',
      aria: (name: string) => `Retirer ${name} du pool de la succursale de l’acquéreur`,
    },
    blocked: 'Opposition saisie\u00A0: la personne reste chez Bank SE et ne peut pas occuper de poste ici.',
  },

  drop: {
    here: (text: string) => `Déposer ici\u00A0: ${text}`,
    release: (text: string) => `Relâcher\u00A0: ${text}`,
    pool1: 'le Pool 1 (maintien non résolu)',
    pool2: 'le Pool 2 (transfert § 613a BGB)',
    acquirer: 'le pool «\u00A0Transfert sans poste\u00A0»',
    detachShared: (name: string, id: string, where: string) =>
      `détacher ${name} du poste ${id} – l’autre occupant reste, la quote-part du poste devient une vacance partielle, la personne est placée dans ${where}.`,
    detach: (id: string, where: string) =>
      `détacher la personne du poste ${id} – le poste devient vacant, la personne est placée dans ${where}.`,
    movePerson: (name: string, pool: number) => `déplacer ${name} vers le Pool ${pool}.`,
    moveUnnamed: (pool: number) => `déplacer la personne vers le Pool ${pool}.`,
  },

  assign: {
    heading: 'Affecter un poste',
    former: (position: string) => `Précédemment\u00A0: ${position}`,
    searchLabel: 'Rechercher un poste (vacant ou avec quote-part libre)',
    searchPlaceholder: 'ID, fonction, site ou grade',
    listLabel: 'Poste vacant ou vacance partielle',
    count: (shown: number, total: number) => `${shown} sur ${total} ${total < 2 ? 'poste' : 'postes'} avec capacité libre`,
    hint: 'La personne prend le poste et quitte le pool. L’intitulé, le grade, le département, le site et le supérieur hiérarchique du poste restent inchangés, car il s’agit du poste publié. En cas de vacance partielle, la personne s’ajoute aux autres occupants\u00A0; elle reçoit sa quotité de travail, au plus la quote-part libre.',
  },

  release: {
    headingPosition: 'Supprimer un poste occupé',
    headingPerson: 'Détacher une personne d’un poste partagé',
    position: 'Poste\u00A0:',
    vacate: {
      single: {
        label: 'Détacher uniquement cette personne du poste (vacance partielle)',
        hint: (sharedWith: string) =>
          `Le poste reste occupé par ${sharedWith}\u00A0; la quote-part libérée est une vacance partielle (publication interne § 93 BetrVG, augmentation du temps de travail § 9 TzBfG). La personne est placée dans le pool choisi.`,
      },
      one: {
        label: 'Détacher uniquement la personne du poste (le poste devient vacant)',
        hint: 'La tuile reste dans l’arbre comme poste vacant et est signalée pour publication interne (§ 93). La personne est placée dans le pool choisi.',
      },
      many: {
        label: 'Détacher uniquement les personnes du poste (le poste devient vacant)',
        hint: 'La tuile reste dans l’arbre comme poste vacant et est signalée pour publication interne (§ 93). Les personnes sont placées dans le pool choisi.',
      },
    },
    dissolve: {
      one: {
        label: 'Supprimer le poste, déplacer la personne dans le pool',
        hint: (promotion: string) =>
          `La tuile est supprimée${promotion ? `\u00A0; ${promotion}` : '.'} La personne est placée dans le pool choisi.`,
      },
      many: {
        label: 'Supprimer le poste, déplacer toutes les personnes dans le pool',
        hint: (promotion: string) =>
          `La tuile est supprimée${promotion ? `\u00A0; ${promotion}` : '.'} Les personnes sont placées dans le pool choisi.`,
      },
    },
    remove: {
      single: {
        label: 'Retirer complètement cette personne (p. ex. départ/retraite)',
        hint: (sharedWith: string) =>
          `La personne n’est pas placée dans le pool\u00A0; le poste reste occupé par ${sharedWith}, la quote-part est une vacance partielle. Dans la comparaison, cela compte comme une suppression.`,
      },
      one: {
        label: 'Retirer complètement le poste et la personne (p. ex. départ/retraite)',
        hint: (promotion: string) =>
          `Comme la suppression habituelle\u00A0: la tuile est supprimée${promotion ? `\u00A0; ${promotion}` : '.'} La personne n’est pas placée dans le pool\u00A0; dans la comparaison, cela compte comme une suppression.`,
      },
      many: {
        label: 'Retirer complètement le poste et toutes les personnes (p. ex. départ/retraite)',
        hint: (promotion: string) =>
          `Comme la suppression habituelle\u00A0: la tuile est supprimée${promotion ? `\u00A0; ${promotion}` : '.'} Les personnes ne sont pas placées dans le pool\u00A0; dans la comparaison, cela compte comme une suppression.`,
      },
    },
    poolQuestion: {
      one: 'Dans quel pool la personne est-elle placée\u00A0?',
      many: 'Dans quel pool les personnes sont-elles placées\u00A0?',
    },
    pool1Hint:
      'Compte intégralement dans les demandes de maintien (§ 111 BetrVG) et pour le maintien dans l’emploi (§ 102 al. 3 n° 3 BetrVG).',
    pool2: {
      label: 'Déplacer dans le Pool 2 (transfert § 613a BGB)',
      hint: 'Transfert au nouvel employeur\u00A0: pas de réduction d’effectifs ni de demande de maintien. Une opposition (§ 613a al. 6 BGB) ramène ensuite la personne dans le Pool 1.',
    },
    acquirer: {
      question: {
        one: 'Qu’advient-il de la personne\u00A0?',
        many: 'Qu’advient-il des personnes\u00A0?',
      },
      stayHint: 'Le contrat de travail reste transféré\u00A0; la personne peut être affectée à un autre poste.',
      object: {
        label: 'Opposition au transfert (§ 613a al. 6 BGB)',
        hint: 'La personne reste chez Bank SE\u00A0: l’opposition y est saisie (Pool 1, maintien non résolu), ici la personne est retirée.',
      },
    },
    externalPerson:
      'La personne est externe\u00A0: les personnes externes ne comptent ni dans les demandes de maintien ni dans la réduction d’effectifs (§ 111 BetrVG).',
    externalPosition:
      'Le poste est occupé par du personnel externe\u00A0: les personnes externes ne comptent ni dans les demandes de maintien ni dans la réduction d’effectifs (§ 111 BetrVG).',
  },

  fill: {
    headingPartial: 'Pourvoir la vacance partielle',
    headingVacant: 'Pourvoir le poste vacant',
    targetPartial: 'Poste avec quote-part libre\u00A0:',
    targetVacant: 'Poste vacant\u00A0:',
    partialHint:
      'La personne s’ajoute aux occupants actuels\u00A0; elle reçoit sa quotité de travail, au plus la quote-part libre du poste.',
    searchLabel: 'Rechercher une personne',
    searchPlaceholder: 'Nom, matricule, ID ou fonction',
    listLabel: 'Personne (poste occupé)',
    none: 'Il n’existe aucun poste occupé dont la personne pourrait reprendre le poste.',
    count: (shown: number, total: number) => `${shown} sur ${total} ${total < 2 ? 'personne' : 'personnes'}`,
    fillOption: {
      label: 'Pourvoir le poste (recommandé)',
      hint: 'La personne prend le poste. L’intitulé, le grade, le département, le site et le supérieur hiérarchique du poste restent inchangés.',
    },
    subordinateOption: {
      label: 'Rattacher au poste vacant comme supérieur hiérarchique',
      hint: 'La personne est rattachée au poste vacant\u00A0; la vacance subsiste.',
      notPossible:
        'Impossible\u00A0: la personne est déjà rattachée au poste ou lui est hiérarchiquement supérieure, ou elle partage son poste avec d’autres.',
    },
    stays: (id: string, stays: string) =>
      `Le poste précédent ${id} reste occupé par ${stays}\u00A0; la quote-part libérée est une vacance partielle (vérifier la publication interne § 93 BetrVG / l’augmentation du temps de travail § 9 TzBfG).`,
    backfillQuestion: (id: string) => `Repourvoir le poste précédent ${id}\u00A0?`,
    backfillYes: {
      label: 'Oui, marquer comme vacant',
      hint: 'Le poste est conservé et signalé pour publication interne (§ 93).',
    },
    backfillNo: {
      label: 'Non, le poste est supprimé',
      hintReports: (promotion: string) => `Le poste est supprimé\u00A0; ${promotion}`,
      hint: 'Le poste est supprimé de la situation cible.',
    },
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

/** Wortlaute, die in der Übersetzung genauso lauten wie im Deutschen: Kürzel („INT“, „EXT“), „Status:“, „Person:“ und die Formatvorlage der Anteilsangabe. */
export const exemptions: AreaExemptions = {
  sameAsGerman: {
    en: ['shared.person', 'tile.share', 'tile.internalTag', 'tile.externalTag', 'tile.status'],
    fr: ['tile.internalTag', 'tile.externalTag'],
  },
  placeholders: [],
  samples: {},
}
