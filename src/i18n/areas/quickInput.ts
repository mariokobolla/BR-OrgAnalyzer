import type { Locale } from '../locale.ts'
import { NO_EXEMPTIONS, type AreaExemptions } from './types.ts'

/**
 * QuickInputPanel (Schnelleingabe, Beispiele, Hilfetexte) und die Meldungen der Schnelleingabe aus quickInput.ts. Die deutsche
 * Fassung der Meldungen muss den bisherigen Texten Zeichen für Zeichen entsprechen.
 */

/** Hinweis hinter der Beschreibung der beiden Musterfälle, die sofort geladen werden. */
const DE_LOADED_NOW = ' Wird sofort geladen: IST, SOLL-Kopie, Sitzungsdaten und das vorbereitete TOM.'

/** Hinweis hinter der Beschreibung des Musterfalls „Teilbetriebsübergang & 36M-TSA“, der fertig geplant geladen wird. */
const DE_TSA_LOADED_NOW =
  ' Wird sofort geladen: IST, SOLL mit Pool 1 und Pool 2, TOM mit TSA, Szenario und Stichtag; das Restrukturierungs-Cockpit öffnet sich.'

export const de = {
  /** Spalten der Schnelleingabe in der Standardreihenfolge (auch `QUICK_INPUT_FORMAT` in quickInput.ts) */
  format: 'ID; Name; Titel; Standort; Grade; Abteilung; INT/EXT; Manager-ID; Personalnummer; Strukturrolle; FTE',

  /** Meldungen von `parseQuickInput`, `parseSollReturnInput` und `summarizeWarnings` */
  messages: {
    noData: 'Keine Daten eingegeben.',
    onlyHeader: 'Die Eingabe enthält nur eine Kopfzeile.',
    stateColumn:
      'Die Eingabe hat eine Spalte „Zustand“ (CSV „Alle Daten für HR“): Jede fortgeführte Stelle steht darin zweimal, als IST ' +
      'und als SOLL. Als IST-Zustand lässt sich nur eine Datei ohne diese Spalte laden. Eine von HR zurückgegebene Datei lädt ' +
      '„Als neuen SOLL-Stand laden (HR-Rücklauf)“, sobald eine Organisation geladen ist.',
    locationMissing: 'Standort fehlt.',
    gradeInvalid: (value: string) => `Grade „${value}“ ist keine Zahl.`,
    typeInvalid: (value: string) => `„${value}“ ist weder INT noch EXT.`,
    unknownLocation: (label: string, where: string) =>
      `Standort „${label}“ ${where} ist unbekannt und begründet keine BR-Zuständigkeit.`,
    unknownRole: (label: string, where: string) =>
      `Strukturrolle „${label}“ ${where} ist unbekannt und wird aus der Stellenbezeichnung abgeleitet.`,
    invalidFte: (label: string, where: string, min: string, max: string) =>
      `FTE „${label}“ ${where} ist ungültig (zulässig: ${min} bis ${max}, z. B. „0,5“ oder „50 %“) und wird als 1,0 gewertet.`,
    invalidCapacity: (label: string, where: string, min: string, max: string) =>
      `Stellenkapazität „${label}“ ${where} ist ungültig (zulässig: ${min} bis ${max}) und wird ignoriert.`,
    sharedEntry: (id: string, lines: string) => `${id} (Zeilen ${lines})`,
    shared: (list: string) =>
      'Zeilen mit derselben Stellen-ID und gleichen Stellenangaben, aber verschiedenen Personen wurden zu einer Stelle ' +
      `mit mehreren Besetzungen (n:1) zusammengefasst: ${list}.`,
    /** Bei mehr als fünf Stellen; der doppelte Punkt am Ende entspricht dem bisherigen Wortlaut. */
    sharedMore: (list: string) =>
      'Zeilen mit derselben Stellen-ID und gleichen Stellenangaben, aber verschiedenen Personen wurden zu einer Stelle ' +
      `mit mehreren Besetzungen (n:1) zusammengefasst: ${list} u. a..`,
    overCapacity: (id: string, lines: string, occupied: string, capacity: string) =>
      `Stelle „${id}“ (Zeilen ${lines}): Die Besetzungen ergeben zusammen ${occupied} FTE ` +
      `und überschreiten die Kapazität von ${capacity} FTE. Bitte die Spalte FTE bzw. den ` +
      'Arbeitszeitanteil prüfen.',
    managerAmbiguous: (reference: string, matches: string) =>
      `Führungskraft „${reference}“ ist nicht eindeutig (${matches}). Bitte Stellen-ID oder Personalnummer angeben.`,
    proposalUnreadable: (part: string) =>
      `Besetzungsvorschlag „${part}“ ist nicht lesbar und wird ignoriert (Form: Name [Personalnummer] · 60 %).`,
    stateUnknown: (label: string, where: string) =>
      `Zustand „${label}“ ${where} ist unbekannt (erlaubt: IST, SOLL, Entfallen, Pool 1 oder Pool 2).`,
    stateMissing: (where: string) => `Der Zustand fehlt ${where}; die Zeilen gelten als SOLL.`,
    noSoll: 'Die Eingabe enthält keine Zeile mit dem Zustand „SOLL“: Es gibt keinen neuen SOLL-Stand zu laden.',
    poolDuplicate: (name: string) => `${name} steht mehrfach im Pool; die erste Zeile gilt.`,
    poolPersonMissing: 'Person im Pool: Name oder Personalnummer fehlt.',
    /** Letzter Satz der zusammengefassten Warnungen (`summarizeWarnings`) */
    moreNotes: (rest: number) => `… und ${rest} weitere Hinweise.`,

    /** Ortsangabe in den Hinweisen: „in Zeile 5“, „in den Zeilen 5, 7“ (die Präposition gehört dazu, sie ist je Sprache anders) */
    where: {
      one: (line: number) => `in Zeile ${line}`,
      several: (lines: string) => `in den Zeilen ${lines}`,
      severalMore: (lines: string) => `in den Zeilen ${lines} u. a.`,
    },

    /**
     * Fehler beim Aufbau des Baums (`buildTree` in treeEdit.ts). Dessen Meldungen sind deutsch; für Englisch und Französisch
     * erkennt quickInput.ts sie an ihrer Form. Die deutschen Texte hier entsprechen ihnen Zeichen für Zeichen.
     */
    build: {
      idMissing: 'ID fehlt.',
      duplicateId: (id: string) => `ID „${id}“ ist doppelt vergeben.`,
      personnelNumberTwice: (number: string) => `Personalnummer „${number}“ steht mehrfach auf derselben Stelle.`,
      personnelNumberDuplicate: (number: string, id: string) => `Personalnummer „${number}“ ist doppelt vergeben (auch bei „${id}“).`,
      ownManager: (id: string) => `„${id}“ kann nicht die eigene Führungskraft sein.`,
      managerMissing: (id: string) => `Führungskraft „${id}“ ist nicht vorhanden.`,
      circular: (cycle: string) => `Zirkuläre Unterstellung: ${cycle}.`,
    },
  },

  /** QuickInputPanel */
  panel: {
    title: 'IST-Zustand laden (Schnelleingabe / CSV)',
    formatIntro: 'Eine Stelle je Zeile:',
    help:
      'Einrückung mit Leerzeichen bedeutet Unterstellung. Alternativ nennt die Spalte Manager-ID (auch ' +
      '„Vorgesetzter“ oder „Reports To“) Stellen-ID, Personalnummer oder Namen der Führungskraft. Ein leerer Name ' +
      'oder „vakant“ kennzeichnet eine unbesetzte Stelle. Standorte dürfen als Klarname stehen („Frankfurt“ wird ' +
      'zu FRA). Mit Kopfzeile (Spalte „ID“, „Personalnummer“ oder „Name“ samt weiteren Spalten) ist die ' +
      'Spaltenreihenfolge frei; fehlende IDs werden fortlaufend vergeben (P001, P002 …). Die optionale Spalte ' +
      '„Strukturrolle“ (Bereichs-, Abteilungs-, Gruppen-, Team-/Sachgebietsleitung, Fachstruktur oder Vorstand) ' +
      'steuert die Governance-Prüfung; ohne Angabe wird sie aus der Stellenbezeichnung abgeleitet. Die optionale ' +
      'Spalte „FTE“ (auch „Teilzeitquote“, „Beschäftigungsgrad“, „Arbeitszeitanteil“, „Prozent“, „Kapazität“ oder ' +
      '„Stellenanteil“, z. B. 0,6 oder 60 %) nennt den Arbeitszeitanteil der Person von 0,1 bis 1,0; ohne Angabe ' +
      'gilt 1,0. Mehrere Zeilen mit derselben Stellen-ID und gleichen Stellenangaben, aber verschiedenen Personen ' +
      '(Job-Sharing, z. B. 60 % + 40 %) werden zu einer Stelle mit mehreren Besetzungen zusammengefasst; die ' +
      'Kapazität einer Stelle beträgt höchstens 1,0 FTE. Eine abweichende Planstellenkapazität nennt die ' +
      'optionale Spalte „Stellenkapazität“. Zeilen aus Excel lassen ' +
      'sich samt Kopfzeile einfügen – mit Strg+V oder über den Button „Aus Zwischenablage einfügen“.',
    returnTitle: 'HR-Rücklauf:',
    returnHelp:
      'Die von HR in Excel bearbeitete Datei „CSV: Alle Daten für HR“ (Spalte „Zustand“) ' +
      'einlesen oder einfügen und „Als neuen SOLL-Stand laden (HR-Rücklauf)“ wählen. Die Zeilen IST und Entfallen werden ' +
      'übersprungen, die Zeilen SOLL bilden den neuen SOLL-Stand, die Zeilen Pool 1 und Pool 2 den Mitarbeiter-Pool; das ' +
      'IST bleibt unverändert, „Rückgängig“ stellt den bisherigen Stand wieder her. Personalnummern mit führenden Nullen ' +
      'dürfen Excel nicht in Zahlen umwandeln (Spalte als Text formatieren).',
    inputLabel: 'Schnelleingabe der Stellen',
    /** Beispiel im leeren Eingabefeld: Zeile der Führungskraft und die eingerückte Zeile darunter */
    placeholderRoot: 'P001; Anna Beispiel; Bereichsleitung; FRA; 14; PWM',
    placeholderChild: 'P002; Bernd Muster; Teamleitung; FRA; 12',
    /** Beginnt eine Meldung mit Zeilennummer, samt Doppelpunkt und Leerzeichen */
    line: (line: number) => `Zeile ${line}: `,
    load: 'Als IST-Zustand laden',
    loadReturn: 'Als neuen SOLL-Stand laden (HR-Rücklauf)',
    loadReturnTitle:
      'Für die von HR bearbeitete Datei „CSV: Alle Daten für HR“: Ersetzt das SOLL (und den Mitarbeiter-Pool), das IST bleibt unverändert.',
    paste: 'Aus Zwischenablage einfügen',
    startEmpty: 'Leere Organisation beginnen',
    readFile: 'CSV-/Textdatei einlesen',
    example: 'Beispiel',
    loadExample: 'Beispiel laden',
    clipboardBlocked:
      'Der Browser gibt die Zwischenablage nicht frei. Das Eingabefeld ist aktiv: bitte mit Strg+V einfügen.',
    clipboardEmpty:
      'Die Zwischenablage enthält keinen Text. In Excel die Zellen markieren, mit Strg+C kopieren und erneut versuchen.',
    confirmReplace: 'Die vorhandene Eingabe wird durch die Zwischenablage ersetzt. Fortfahren?',
    pasted: (lines: number) => `${lines === 1 ? '1 Zeile' : `${lines} Zeilen`} aus der Zwischenablage eingefügt.`,
  },

  /** Beispiele der Auswahl (Kennungen wie `SampleId` in sampleData.ts) */
  samples: {
    pwm: {
      label: 'PWM-Organisation (Schnelleingabe)',
      description:
        'Elf frei erfundene Stellen einer Beispiel-Organisation. Sie werden in das Eingabefeld eingefügt; „Als IST-Zustand laden“ übernimmt sie.',
    },
    hybridBank: {
      label: 'Musterfall: Teilbetriebsübergang § 613a (Zahlungsverkehr 10 FTE)',
      description:
        'Klassische Bank mit 1.000 Mitarbeitenden: Das Kreditgeschäft (200 MA) geht im Betriebsübergang (§ 613a BGB) an die ' +
        'Käufer-Gesellschaft über, rund 45 weitere MA arbeiten in hybriden Abteilungen (Zahlungsverkehr, IT, Legal, ' +
        'Marketing). Ausgearbeitet ist die Abteilung Zahlungsverkehr mit 10 Stellen (10,0 FTE): 6,0 FTE verbleiben in der ' +
        'Bank SE, 2,0 FTE gehen über, 2,0 FTE fallen weg. Alle Personen sind frei erfunden.' +
        DE_LOADED_NOW,
    },
    partTimeBank: {
      label: 'Musterfall: Teilzeit & Job-Sharing (Zahlungsverkehr 10 FTE, 12 Köpfe)',
      description:
        'Wie der Zahlungsverkehr-Musterfall, aber mit Teilzeit: Auf zwei Stellen teilen sich je zwei Personen die Stelle ' +
        '(ZV04: 60 % + 40 %, ZV08: 80 % + 20 %, Kapazität je 1,0 FTE). Zehn Stellen und 10,0 FTE, aber zwölf Köpfe: Geplant ' +
        'wird in FTE, das Arbeitsrecht (§ 111 BetrVG, § 17 KSchG) zählt Köpfe. Bei 2,0 FTE Abbau sind drei Personen betroffen. ' +
        'Alle Personen sind frei erfunden.' +
        DE_LOADED_NOW,
    },
    /** Beschreibung wie `SAMPLE_TSA_BANK.description` in sampleData.ts (ein Test vergleicht beide) */
    tsaBank: {
      label: 'Musterfall: Teilbetriebsübergang & 36M-TSA',
      description:
        'Teilbetriebsübergang (§ 613a BGB) mit 36-monatigem TSA: Die Bank SE gibt das Kreditgeschäft (6 Stellen) und eine Stelle ' +
        'im IT-Betrieb an die Käufer-Niederlassung ab; IT-Betrieb und Service-Desk erbringen danach befristet Services für sie ' +
        '(TSA: 4,0 FTE, 36 bzw. 24 Monate). Das sind 34 Stellen mit 36 Personen (zwei Stellen im Job-Sharing). Das TOM nennt den ' +
        'Mindestbedarf (eine Lücke am Tag 1, eine weitere erst nach dem TSA-Ende), das SOLL samt Pool 1 und Pool 2 ist abgeleitet ' +
        '(ein Widerspruch), ein Ausscheiden (Rente), die Triage einiger Einheiten und ein Szenario sind erfasst; der Stichtag ' +
        'liegt 30 Tage nach dem Laden. Im Restrukturierungs-Cockpit lässt sich danach die Käufer-Niederlassung aus dem Plan der ' +
        'Bank SE anlegen. Alle Personen sind frei erfunden.' +
        DE_TSA_LOADED_NOW,
    },
  },
}

export const en: typeof de = {
  format: 'ID; Name; Title; Location; Grade; Department; INT/EXT; Manager ID; Personnel number; Structure role; FTE',

  messages: {
    noData: 'No data entered.',
    onlyHeader: 'The input contains only a header row.',
    stateColumn:
      'The input has a “Zustand” (state) column (CSV “all data for HR”): every continued position appears in it twice, as current ' +
      'and as target. Only a file without this column can be loaded as the current state. A file returned by HR is loaded with ' +
      '“Load as new target state (HR return)” once an organisation is loaded.',
    locationMissing: 'Location missing.',
    gradeInvalid: (value: string) => `Grade “${value}” is not a number.`,
    typeInvalid: (value: string) => `“${value}” is neither INT nor EXT.`,
    unknownLocation: (label: string, where: string) =>
      `Location “${label}” ${where} is unknown and does not establish works council (BR) jurisdiction.`,
    unknownRole: (label: string, where: string) =>
      `Structure role “${label}” ${where} is unknown and is derived from the position title.`,
    invalidFte: (label: string, where: string, min: string, max: string) =>
      `FTE “${label}” ${where} is invalid (permitted: ${min} to ${max}, e.g. “0.5” or “50%”) and is counted as 1.0.`,
    invalidCapacity: (label: string, where: string, min: string, max: string) =>
      `Position capacity “${label}” ${where} is invalid (permitted: ${min} to ${max}) and is ignored.`,
    sharedEntry: (id: string, lines: string) => `${id} (lines ${lines})`,
    shared: (list: string) =>
      'Lines with the same position ID and identical position details but different persons were merged into one position ' +
      `with several occupants (n:1): ${list}.`,
    sharedMore: (list: string) =>
      'Lines with the same position ID and identical position details but different persons were merged into one position ' +
      `with several occupants (n:1): ${list} etc.`,
    overCapacity: (id: string, lines: string, occupied: string, capacity: string) =>
      `Position “${id}” (lines ${lines}): the occupants add up to ${occupied} FTE and exceed the capacity of ${capacity} FTE. ` +
      'Please check the FTE column or the working-time share.',
    managerAmbiguous: (reference: string, matches: string) =>
      `Manager “${reference}” is ambiguous (${matches}). Please enter the position ID or personnel number.`,
    proposalUnreadable: (part: string) =>
      `Staffing proposal “${part}” is not readable and is ignored (format: name [personnel number] · 60%).`,
    stateUnknown: (label: string, where: string) =>
      `State “${label}” ${where} is unknown (permitted: IST/current, SOLL/target, Entfallen/removed, Pool 1 or Pool 2).`,
    stateMissing: (where: string) => `The state is missing ${where}; the lines are treated as target (SOLL).`,
    noSoll: 'The input contains no line with the state “SOLL” (target): there is no new target state to load.',
    poolDuplicate: (name: string) => `${name} appears more than once in the pool; the first line applies.`,
    poolPersonMissing: 'Person in the pool: name or personnel number missing.',
    moreNotes: (rest: number) => `… and ${rest} more ${rest === 1 ? 'note' : 'notes'}.`,

    where: {
      one: (line: number) => `in line ${line}`,
      several: (lines: string) => `in lines ${lines}`,
      severalMore: (lines: string) => `in lines ${lines} etc.`,
    },

    build: {
      idMissing: 'ID missing.',
      duplicateId: (id: string) => `ID “${id}” is used more than once.`,
      personnelNumberTwice: (number: string) => `Personnel number “${number}” appears more than once on the same position.`,
      personnelNumberDuplicate: (number: string, id: string) =>
        `Personnel number “${number}” is used more than once (also on “${id}”).`,
      ownManager: (id: string) => `“${id}” cannot be its own manager.`,
      managerMissing: (id: string) => `Manager “${id}” does not exist.`,
      circular: (cycle: string) => `Circular reporting line: ${cycle}.`,
    },
  },

  panel: {
    title: 'Load current state (quick input / CSV)',
    formatIntro: 'One position per line:',
    help:
      'Indentation with spaces means reporting line. Alternatively, the Manager ID column (also “Manager”, “Reports To” or ' +
      '“Supervisor”) names the position ID, personnel number or name of the manager. An empty name or “vacant” marks an ' +
      'unfilled position. Locations may be given as plain names (“Frankfurt” becomes FRA). With a header row (a column “ID”, ' +
      '“Employee ID” or “Name” together with further columns) the column order is free. Column names may be German, English ' +
      'or French, e.g. “Employee ID” / “Matricule”, “Job Title” / “Poste”, “Department” / “Département”, “Location” / “Site”, ' +
      '“Manager” / “Responsable”, “Part-time” / “Temps partiel”, “Grade” / “Level” / “Échelon”; missing IDs are assigned ' +
      'consecutively (P001, P002 …). The optional “Structure role” column (division head, department head, group head, ' +
      'team/section lead, specialist track or Management Board) controls the governance check; without an entry it is derived ' +
      'from the position title. The optional “FTE” column (also “Part-time”, “Capacity”, “Working time”, “Percentage” or ' +
      '“Share”, e.g. 0.6 or 60%) gives the person’s working-time share from 0.1 to 1.0; without an entry 1.0 applies. Several ' +
      'lines with the same position ID and identical position details but different persons (job sharing, e.g. 60% + 40%) are ' +
      'merged into one position with several occupants; the capacity of a position is at most 1.0 FTE. A deviating position ' +
      'capacity can be given in the optional “Position capacity” column. Lines from Excel can be pasted together with the ' +
      'header row – with Ctrl+V or via the “Paste from clipboard” button.',
    returnTitle: 'HR return:',
    returnHelp:
      'Read in or paste the file “CSV: all data for HR” edited by HR in Excel (column “Zustand”) and choose “Load as new target ' +
      'state (HR return)”. The lines “IST” and “Entfallen” are skipped, the lines “SOLL” form the new target state, the lines ' +
      '“Pool 1” and “Pool 2” form the employee pool; the current state remains unchanged, “Undo” restores the previous state. ' +
      'Excel must not convert personnel numbers with leading zeros into numbers (format the column as text).',
    inputLabel: 'Quick input of positions',
    placeholderRoot: 'P001; Anna Example; Division Head; FRA; 14; PWM',
    placeholderChild: 'P002; Bernd Sample; Team Lead; FRA; 12',
    line: (line: number) => `Line ${line}: `,
    load: 'Load as current state',
    loadReturn: 'Load as new target state (HR return)',
    loadReturnTitle:
      'For the file “CSV: all data for HR” edited by HR: replaces the target state (and the employee pool); the current state remains unchanged.',
    paste: 'Paste from clipboard',
    startEmpty: 'Start an empty organisation',
    readFile: 'Read CSV / text file',
    example: 'Example',
    loadExample: 'Load example',
    clipboardBlocked:
      'The browser does not allow access to the clipboard. The input field is active: please paste with Ctrl+V.',
    clipboardEmpty:
      'The clipboard contains no text. Select the cells in Excel, copy them with Ctrl+C and try again.',
    confirmReplace: 'The existing input will be replaced by the clipboard content. Continue?',
    pasted: (lines: number) => `${lines === 1 ? '1 line' : `${lines} lines`} pasted from the clipboard.`,
  },

  samples: {
    pwm: {
      label: 'PWM organisation (quick input)',
      description:
        'Eleven fictitious positions of a sample organisation. They are inserted into the input field; “Load as current state” takes them over.',
    },
    hybridBank: {
      label: 'Sample case: partial transfer of undertaking § 613a (payments, 10 FTE)',
      description:
        'Traditional bank with 1,000 employees: the lending business (200 employees) passes to the acquiring company in a transfer ' +
        'of undertaking (§ 613a BGB), and about 45 further employees work in hybrid departments (payments, IT, legal, ' +
        'marketing). The payments department is worked out in detail, with 10 positions (10.0 FTE): 6.0 FTE remain at Bank SE, ' +
        '2.0 FTE transfer, 2.0 FTE are removed. All persons are fictitious.' +
        ' Loaded immediately: current state, target-state copy, meeting data and the prepared TOM.',
    },
    partTimeBank: {
      label: 'Sample case: part-time & job sharing (payments, 10 FTE, 12 heads)',
      description:
        'Like the payments sample case, but with part-time work: on two positions two persons share the position (ZV04: 60% + ' +
        '40%, ZV08: 80% + 20%, capacity 1.0 FTE each). Ten positions and 10.0 FTE, but twelve heads: planning is done in FTE, ' +
        'whereas labour law (§ 111 BetrVG, § 17 KSchG) counts heads. With a 2.0 FTE reduction, three persons are affected. ' +
        'All persons are fictitious.' +
        ' Loaded immediately: current state, target-state copy, meeting data and the prepared TOM.',
    },
    tsaBank: {
      label: 'Sample case: partial transfer of undertaking & 36M TSA',
      description:
        'Partial transfer of undertaking (§ 613a BGB) with a 36-month TSA: Bank SE hands the lending business (6 positions) and ' +
        'one IT operations position over to the buyer branch; IT operations and the service desk then provide time-limited ' +
        'services for it (TSA: 4.0 FTE, 36 and 24 months). In total there are 34 positions with 36 persons (two positions with job ' +
        'sharing). The TOM states the minimum demand (one gap on Day 1, another only after the TSA ends), the target state ' +
        'including Pool 1 and Pool 2 is derived (one objection), a departure (retirement), the triage of some units and a ' +
        'scenario are recorded; the transfer date is 30 days after loading. In the restructuring cockpit the buyer branch can ' +
        'then be created from the plan of Bank SE. All persons are fictitious.' +
        ' Loaded immediately: current state, target state with Pool 1 and Pool 2, TOM with TSA, scenario and transfer date; the restructuring cockpit opens.',
    },
  },
}

export const fr: typeof de = {
  format: 'ID; Nom; Titre; Site; Grade; Service; INT/EXT; ID du responsable; Matricule; Rôle structurel; ETP',

  messages: {
    noData: 'Aucune donnée saisie.',
    onlyHeader: 'La saisie ne contient qu’une ligne d’en-tête.',
    stateColumn:
      'La saisie comporte une colonne «\u00A0Zustand\u00A0» (état) (CSV «\u00A0toutes les données pour les RH\u00A0»)\u00A0: chaque ' +
      'poste maintenu y figure deux fois, comme situation actuelle et comme situation cible. Seul un fichier sans cette colonne ' +
      'peut être chargé comme situation actuelle. Un fichier retourné par les RH se charge avec «\u00A0Charger comme nouvelle ' +
      'situation cible (retour RH)\u00A0» dès qu’une organisation est chargée.',
    locationMissing: 'Site manquant.',
    gradeInvalid: (value: string) => `Le grade «\u00A0${value}\u00A0» n’est pas un nombre.`,
    typeInvalid: (value: string) => `«\u00A0${value}\u00A0» n’est ni INT ni EXT.`,
    unknownLocation: (label: string, where: string) =>
      `Le site «\u00A0${label}\u00A0» ${where} est inconnu et ne relève pas de la compétence du comité d’entreprise (BR).`,
    unknownRole: (label: string, where: string) =>
      `Le rôle structurel «\u00A0${label}\u00A0» ${where} est inconnu et est déduit de l’intitulé du poste.`,
    invalidFte: (label: string, where: string, min: string, max: string) =>
      `La valeur ETP «\u00A0${label}\u00A0» ${where} n’est pas valide (valeurs admises\u00A0: ${min} à ${max}, p. ex. ` +
      '«\u00A00,5\u00A0» ou «\u00A050\u00A0%\u00A0») et est comptée comme 1,0.',
    invalidCapacity: (label: string, where: string, min: string, max: string) =>
      `La capacité du poste «\u00A0${label}\u00A0» ${where} n’est pas valide (valeurs admises\u00A0: ${min} à ${max}) et est ignorée.`,
    sharedEntry: (id: string, lines: string) => `${id} (lignes ${lines})`,
    shared: (list: string) =>
      'Les lignes ayant le même ID de poste et les mêmes caractéristiques de poste, mais des personnes différentes, ont été ' +
      `regroupées en un seul poste à plusieurs occupants (n:1)\u00A0: ${list}.`,
    sharedMore: (list: string) =>
      'Les lignes ayant le même ID de poste et les mêmes caractéristiques de poste, mais des personnes différentes, ont été ' +
      `regroupées en un seul poste à plusieurs occupants (n:1)\u00A0: ${list} etc.`,
    overCapacity: (id: string, lines: string, occupied: string, capacity: string) =>
      `Poste «\u00A0${id}\u00A0» (lignes ${lines})\u00A0: les occupants totalisent ${occupied} ETP et dépassent la capacité de ` +
      `${capacity} ETP. Veuillez vérifier la colonne ETP ou la quotité de travail.`,
    managerAmbiguous: (reference: string, matches: string) =>
      `Le supérieur hiérarchique «\u00A0${reference}\u00A0» n’est pas univoque (${matches}). Veuillez indiquer l’ID du poste ou le matricule.`,
    proposalUnreadable: (part: string) =>
      `La proposition d’affectation «\u00A0${part}\u00A0» est illisible et est ignorée (format\u00A0: nom [matricule] · 60\u00A0%).`,
    stateUnknown: (label: string, where: string) =>
      `L’état «\u00A0${label}\u00A0» ${where} est inconnu (valeurs admises\u00A0: IST/actuel, SOLL/cible, Entfallen/supprimé, Pool 1 ou Pool 2).`,
    stateMissing: (where: string) => `L’état manque ${where}\u00A0; les lignes sont traitées comme cible (SOLL).`,
    noSoll:
      'La saisie ne contient aucune ligne à l’état «\u00A0SOLL\u00A0» (cible)\u00A0: il n’y a pas de nouvelle situation cible à charger.',
    poolDuplicate: (name: string) => `${name} figure plusieurs fois dans le pool\u00A0; la première ligne prévaut.`,
    poolPersonMissing: 'Personne dans le pool\u00A0: nom ou matricule manquant.',
    moreNotes: (rest: number) => `… et ${rest} ${rest < 2 ? 'autre remarque' : 'autres remarques'}.`,

    where: {
      one: (line: number) => `à la ligne ${line}`,
      several: (lines: string) => `aux lignes ${lines}`,
      severalMore: (lines: string) => `aux lignes ${lines} etc.`,
    },

    build: {
      idMissing: 'ID manquant.',
      duplicateId: (id: string) => `L’ID «\u00A0${id}\u00A0» est attribué plusieurs fois.`,
      personnelNumberTwice: (number: string) => `Le matricule «\u00A0${number}\u00A0» figure plusieurs fois sur le même poste.`,
      personnelNumberDuplicate: (number: string, id: string) =>
        `Le matricule «\u00A0${number}\u00A0» est attribué plusieurs fois (aussi pour «\u00A0${id}\u00A0»).`,
      ownManager: (id: string) => `«\u00A0${id}\u00A0» ne peut pas être son propre supérieur hiérarchique.`,
      managerMissing: (id: string) => `Le supérieur hiérarchique «\u00A0${id}\u00A0» n’existe pas.`,
      circular: (cycle: string) => `Rattachement hiérarchique circulaire\u00A0: ${cycle}.`,
    },
  },

  panel: {
    title: 'Charger la situation actuelle (saisie rapide / CSV)',
    formatIntro: 'Un poste par ligne\u00A0:',
    help:
      'L’indentation par des espaces signifie un rattachement hiérarchique. Sinon, la colonne ID du responsable (aussi ' +
      '«\u00A0Responsable\u00A0», «\u00A0N+1\u00A0» ou «\u00A0Supérieur hiérarchique\u00A0») indique l’ID du poste, le matricule ou ' +
      'le nom du supérieur hiérarchique. Un nom vide ou «\u00A0vacant\u00A0» désigne un poste non pourvu. Les sites peuvent être saisis en ' +
      'toutes lettres («\u00A0Francfort\u00A0» devient FRA). Avec une ligne d’en-tête (une colonne «\u00A0ID\u00A0», ' +
      '«\u00A0Matricule\u00A0» ou «\u00A0Nom\u00A0» accompagnée d’autres colonnes), l’ordre des colonnes est libre. Les noms de ' +
      'colonnes peuvent être en allemand, en anglais ou en français, p. ex. «\u00A0Matricule\u00A0» / «\u00A0Employee ID\u00A0», ' +
      '«\u00A0Poste\u00A0» / «\u00A0Job Title\u00A0», «\u00A0Département\u00A0» / «\u00A0Department\u00A0», «\u00A0Site\u00A0» / ' +
      '«\u00A0Location\u00A0», «\u00A0Responsable\u00A0» / «\u00A0Manager\u00A0», «\u00A0Temps partiel\u00A0» / ' +
      '«\u00A0Part-time\u00A0», «\u00A0Niveau\u00A0» / «\u00A0Level\u00A0» / «\u00A0Échelon\u00A0»\u00A0; les ID manquants sont ' +
      'attribués dans l’ordre (P001, P002 …). La colonne facultative «\u00A0Rôle structurel\u00A0» (direction de division, de ' +
      'département, de groupe, responsable d’équipe / de domaine, filière d’expertise ou directoire) pilote le contrôle de ' +
      'gouvernance\u00A0; sans indication, il est déduit de l’intitulé du poste. La colonne facultative «\u00A0ETP\u00A0» (aussi ' +
      '«\u00A0Temps partiel\u00A0», «\u00A0Quotité\u00A0», «\u00A0Taux d’activité\u00A0», «\u00A0Capacité\u00A0» ou ' +
      '«\u00A0Pourcentage\u00A0», p. ex. 0,6 ou 60\u00A0%) indique la quotité de travail de la personne, de 0,1 à 1,0\u00A0; sans ' +
      'indication, 1,0 s’applique. Plusieurs lignes ayant le même ID de poste et les mêmes caractéristiques de poste, mais des ' +
      'personnes différentes (partage de poste, p. ex. 60\u00A0% + 40\u00A0%), sont regroupées en un seul poste à plusieurs ' +
      'occupants\u00A0; la capacité d’un poste est de 1,0 ETP au maximum. Une capacité de poste différente se renseigne dans la ' +
      'colonne facultative «\u00A0Capacité du poste\u00A0». Les lignes provenant d’Excel peuvent être collées avec leur ligne ' +
      'd’en-tête – avec Ctrl+V ou via le bouton «\u00A0Coller depuis le presse-papiers\u00A0».',
    returnTitle: 'Retour RH\u00A0:',
    returnHelp:
      'Lisez ou collez le fichier «\u00A0CSV\u00A0: toutes les données pour les RH\u00A0» modifié par les RH dans Excel (colonne ' +
      '«\u00A0Zustand\u00A0») et choisissez «\u00A0Charger comme nouvelle situation cible (retour RH)\u00A0». Les lignes ' +
      '«\u00A0IST\u00A0» et «\u00A0Entfallen\u00A0» sont ignorées, les lignes «\u00A0SOLL\u00A0» forment la nouvelle situation ' +
      'cible, les lignes «\u00A0Pool 1\u00A0» et «\u00A0Pool 2\u00A0» le pool de collaborateurs\u00A0; la situation actuelle reste ' +
      'inchangée, «\u00A0Défaire\u00A0» rétablit l’état précédent. Excel ne doit pas convertir en nombres les matricules ' +
      'comportant des zéros initiaux (formater la colonne en texte).',
    inputLabel: 'Saisie rapide des postes',
    placeholderRoot: 'P001; Anna Exemple; Directrice de division; FRA; 14; PWM',
    placeholderChild: 'P002; Bernd Modèle; Chef d’équipe; FRA; 12',
    line: (line: number) => `Ligne ${line}\u00A0: `,
    load: 'Charger comme situation actuelle',
    loadReturn: 'Charger comme nouvelle situation cible (retour RH)',
    loadReturnTitle:
      'Pour le fichier «\u00A0CSV\u00A0: toutes les données pour les RH\u00A0» modifié par les RH\u00A0: remplace la situation cible (et le pool de collaborateurs), la situation actuelle reste inchangée.',
    paste: 'Coller depuis le presse-papiers',
    startEmpty: 'Commencer avec une organisation vide',
    readFile: 'Lire un fichier CSV / texte',
    example: 'Exemple',
    loadExample: 'Charger l’exemple',
    clipboardBlocked:
      'Le navigateur ne donne pas accès au presse-papiers. Le champ de saisie est actif\u00A0: veuillez coller avec Ctrl+V.',
    clipboardEmpty:
      'Le presse-papiers ne contient pas de texte. Dans Excel, sélectionnez les cellules, copiez-les avec Ctrl+C et réessayez.',
    confirmReplace: 'La saisie existante sera remplacée par le contenu du presse-papiers. Continuer\u00A0?',
    pasted: (lines: number) => `${lines} ${lines < 2 ? 'ligne collée' : 'lignes collées'} depuis le presse-papiers.`,
  },

  samples: {
    pwm: {
      label: 'Organisation PWM (saisie rapide)',
      description:
        'Onze postes fictifs d’une organisation exemple. Ils sont insérés dans le champ de saisie\u00A0; «\u00A0Charger comme situation actuelle\u00A0» les reprend.',
    },
    hybridBank: {
      label: 'Cas type\u00A0: transfert partiel d’entreprise § 613a (paiements, 10 ETP)',
      description:
        'Banque classique de 1\u00A0000 collaborateurs\u00A0: l’activité de crédit (200 collaborateurs) passe à la société ' +
        'acquéreuse dans le cadre d’un transfert d’entreprise (§ 613a BGB), et environ 45 autres collaborateurs travaillent dans ' +
        'des départements hybrides (paiements, informatique, juridique, marketing). Le département des paiements est détaillé ' +
        'avec 10 postes (10,0 ETP)\u00A0: 6,0 ETP restent chez Bank SE, 2,0 ETP sont transférés, 2,0 ETP sont supprimés. ' +
        'Toutes les personnes sont fictives.' +
        ' Chargé immédiatement\u00A0: situation actuelle, copie de la situation cible, données de la réunion et TOM préparé.',
    },
    partTimeBank: {
      label: 'Cas type\u00A0: temps partiel & partage de poste (paiements, 10 ETP, 12 têtes)',
      description:
        'Comme le cas type des paiements, mais avec du temps partiel\u00A0: sur deux postes, deux personnes se partagent le poste ' +
        '(ZV04\u00A0: 60\u00A0% + 40\u00A0%, ZV08\u00A0: 80\u00A0% + 20\u00A0%, capacité de 1,0 ETP chacun). Dix postes et 10,0 ETP, ' +
        'mais douze têtes\u00A0: la planification se fait en ETP, alors que le droit du travail (§ 111 BetrVG, § 17 KSchG) compte ' +
        'les têtes. Avec une réduction de 2,0 ETP, trois personnes sont concernées. Toutes les personnes sont fictives.' +
        ' Chargé immédiatement\u00A0: situation actuelle, copie de la situation cible, données de la réunion et TOM préparé.',
    },
    tsaBank: {
      label: 'Cas type\u00A0: transfert partiel d’entreprise & TSA de 36 mois',
      description:
        'Transfert partiel d’entreprise (§ 613a BGB) avec un TSA de 36 mois\u00A0: Bank SE cède l’activité de crédit (6 postes) et ' +
        'un poste de l’exploitation informatique à la succursale de l’acquéreur\u00A0; l’exploitation informatique et le service ' +
        'desk fournissent ensuite à celle-ci des services temporaires (TSA\u00A0: 4,0 ETP, 36 et 24 mois). Au total, 34 postes ' +
        'avec 36 personnes (deux postes en partage de poste). Le TOM indique le besoin minimal (une lacune au Jour 1, une autre ' +
        'seulement après la fin du TSA), la situation cible avec le Pool 1 et le Pool 2 est dérivée (une opposition), un départ ' +
        '(retraite), le triage de certaines unités et un scénario sont saisis\u00A0; la date de transfert se situe 30 jours après ' +
        'le chargement. Dans le cockpit de restructuration, la succursale de l’acquéreur peut ensuite être créée à partir du ' +
        'plan de Bank SE. Toutes les personnes sont fictives.' +
        ' Chargé immédiatement\u00A0: situation actuelle, situation cible avec le Pool 1 et le Pool 2, TOM avec TSA, scénario et date de transfert\u00A0; le cockpit de restructuration s’ouvre.',
    },
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = NO_EXEMPTIONS
