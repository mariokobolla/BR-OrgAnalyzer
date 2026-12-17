import type { Locale } from '../locale.ts'
import type { AreaExemptions } from './types.ts'

/**
 * Texte von App.tsx und der Druckvorschau (DocumentViewerModal): Startansicht, Sitzungsdaten-Formular, Kästen „IST-Organisation“
 * und „SOLL-Organisation“, Meldungen (Toasts), Rückfragen (`window.confirm`) und Fehlertexte. Der Bereich wird unter `app` in das
 * Wörterbuch eingesetzt, neben `pageTitle` und `subtitle` aus Phase 1 (siehe `de.ts`). Die deutsche Fassung entspricht den
 * bisherigen Texten Zeichen für Zeichen, auch die festen Mehrzahlformen („1 Stellen“); Englisch und Französisch beugen richtig.
 * Gesetzesverweise (§ 99 BetrVG …) bleiben in allen Sprachen deutsch. Texte in Anführungszeichen nennen Schaltflächen anderer
 * Bereiche und gleichen deren Wortlaut (siehe `App.i18n.test.tsx`).
 */
export const de = {
  /** Startansicht, solange keine Organisation geöffnet ist (die Schritte entsprechen der Kurzanleitung im Bereich `help`) */
  start: {
    heading: 'So entsteht die Sitzungsvorlage',
    capture: {
      title: '1. IST erfassen:',
      text: 'Stellen per Schnelleingabe, CSV oder aus Excel einfügen – oder die Organisation leer beginnen und im IST-Baum Kacheln anlegen.',
    },
    plan: {
      title: '2. SOLL nachbauen:',
      text:
        'Kacheln im SOLL-Baum umhängen, Grades ändern, Stellen ergänzen. Versetzungen (§ 99), Höhergruppierungen und neue Stellen ' +
        '(§ 93) werden sofort markiert. Größere Vorhaben wie ein Teilbetriebsübergang lassen sich im Reiter „TOM-Designer“ nach ' +
        'Funktionsblöcken in FTE planen; daraus entsteht das SOLL samt Mitarbeiter-Pool.',
    },
    share: {
      title: '3. Exportieren:',
      text:
        'Die Beschlussvorlage drucken oder als PDF speichern, als Word-Datei herunterladen oder per Outlook weitergeben; das ' +
        'Organigramm gibt es zusätzlich als PowerPoint-Datei. Die Markdown-Datei enthält zusätzlich den vollständigen Datenstand; ' +
        'in der Folgesitzung wird sie geöffnet und der SOLL-Stand zum neuen IST übernommen. Alternativ sichert „XML speichern“ ' +
        'denselben Datenstand samt TOM.',
    },
    privacy: 'Alle Daten bleiben im Browser auf diesem Rechner. Es werden keine Daten an einen Server übertragen.',
  },

  /** Die verborgenen Dateifelder der Kopfzeile (Beschriftung für Screenreader) */
  files: {
    openTemplate: 'Beschlussvorlage (.md) zum Öffnen wählen',
    openXml: 'XML-Datenstand (.xml) zum Öffnen wählen',
    openPartial: 'Teil-XML-Dateien zum Zusammenführen wählen',
    openBuyer: 'Käufer-XML (.xml) zum Laden wählen',
  },

  /** Meldung unter der Kopfzeile */
  notice: { close: 'Meldung schließen' },

  /** Formular „Sitzungsdaten“ über den Bäumen */
  meeting: {
    region: 'Sitzungsdaten',
    title: { label: 'Titel der Reorganisation', placeholder: 'z. B. Reorganisation PWM' },
    division: { label: 'Fachbereich', placeholder: 'z. B. COO Private Wealth Management' },
    date: { label: 'Sitzungsdatum' },
    agenda: { label: 'TOP', placeholder: 'z. B. 4.1 Reorganisation Business Services' },
    /** Die Bezeichnung entspricht `TRANSITION_MANDATE_LABEL` aus der Beschlussvorlage (die dort deutsch bleibt) */
    transitionMandate: {
      label: 'Übergangsmandat (§ 21a BetrVG, bis 6 Monate)',
      hint:
        'Der bisherige Betriebsrat führt die Geschäfte für übergegangene Betriebsteile weiter (höchstens sechs Monate, ' +
        '§ 21a BetrVG). Vermerk in der Beschlussvorlage; typisch beim neuen Arbeitgeber ohne bestehendes IST.',
    },
  },

  /** Leiste „Ausgangslage und Planung“ (die Schaltflächen „Rückgängig“ und „Wiederholen“ stehen im Bereich `common`) */
  actions: {
    region: 'Ausgangslage und Planung',
    istToSoll: {
      label: 'IST nach SOLL übertragen',
      title: 'Verwirft die geplanten Änderungen: Das SOLL wird eine Kopie des IST',
    },
    sollAsIst: {
      label: 'SOLL als neues IST übernehmen',
      title: 'Macht den geplanten Stand zur neuen Ausgangslage, z. B. für die Folgesitzung',
    },
    undoTitle: 'Letzte Änderung an IST oder SOLL rückgängig machen (Strg+Z)',
    redoTitle: 'Zuletzt rückgängig gemachte Änderung wiederholen (Strg+Y oder Strg+Umschalt+Z)',
    followNote: 'IST-Korrekturen werden im SOLL nachgeführt, soweit dort nicht anders geplant.',
  },

  /** Die Kästen „IST-Organisation“ und „SOLL-Organisation“ */
  panel: {
    istHeading: 'IST-Organisation',
    sollHeading: 'SOLL-Organisation',
    positions: (count: number) => `${count} Stellen`,
    positionsFocus: (shown: number, total: number) => `${shown} von ${total} Stellen (Fokus)`,
    newPosition: 'Neue Stelle',
    newInIst: 'Neue Stelle im IST',
    newInSoll: 'Neue Stelle im SOLL',
    newBlockedByFocus: 'Unter einem Fokus nicht verfügbar: Fokus aufheben oder das Plus an einer Kachel nutzen',
    hints: {
      ist: 'Ausgangslage aufbauen oder korrigieren: Kacheln per Drag & Drop umhängen.',
      istFocus: 'Teilbaum im Fokus: Kacheln per Drag & Drop innerhalb des Teilbaums umhängen.',
      soll: 'Kacheln per Drag & Drop umhängen; Personen ohne Stelle kommen in Pool 1 (Verbleib ungeklärt) oder Pool 2 (Übergang § 613a).',
      sollFocus:
        'Teilbaum im Fokus: Kacheln per Drag & Drop innerhalb des Teilbaums umhängen; Personen ohne Stelle kommen in Pool 1 ' +
        '(Verbleib ungeklärt) oder Pool 2 (Übergang § 613a).',
      /** Käufer-Niederlassung im Aufbau: nur der Pool „Übergang ohne Stelle“ */
      sollAcquirer:
        'Kacheln per Drag & Drop umhängen; Personen ohne Stelle bleiben im Übergang (Pool „Übergang ohne Stelle“). Den Stand des ' +
        'Übergangs pflegt die Bank SE.',
      sollFocusAcquirer:
        'Teilbaum im Fokus: Kacheln per Drag & Drop innerhalb des Teilbaums umhängen; Personen ohne Stelle bleiben im Übergang ' +
        '(Pool „Übergang ohne Stelle“).',
    },
    /** Text eines leeren Baums, wenn der Grund nicht „noch keine Stellen“ ist */
    empty: {
      focusNotInIst: 'Die fokussierte Stelle gibt es im IST nicht (neue Stelle im SOLL).',
      noIst:
        'Es gibt noch kein IST (z. B. beim neuen Arbeitgeber nach einem Übergangs-Export): Alle Stellen im SOLL gelten als neu ' +
        '(Ausschreibung § 93, Einstellung § 99 BetrVG).',
      focusNotInSoll: 'Die fokussierte Stelle gibt es im SOLL nicht (Stelle entfällt).',
    },
  },

  /** Zusätze in den Beschriftungen der Auswahllisten der Dialoge; `percent` kommt in der Schreibweise der Sprache an */
  labels: {
    free: (percent: string) => ` – ${percent} frei`,
  },

  /** Meldungen (Toasts) nach einer Aktion; Texte mit Zahlen oder Namen sind Funktionen */
  notices: {
    /** Zusatz nach dem Laden einer großen Organisation; „Alles aufklappen“ ist die Schaltfläche der Leiste (Bereich `tree`) */
    largeTree:
      'Die Organisation ist groß: Die Bäume zeigen zunächst nur die obersten Ebenen. „Alles aufklappen“, Suche, Filter und Fokus ' +
      'führen zu den Einzelheiten.',
    /** Hängt Hinweise an eine Erfolgsmeldung an und macht daraus eine Warnung */
    check: (text: string, details: string) => `${text} Bitte prüfen: ${details}`,
    istLoaded: (positions: number) => `IST-Zustand mit ${positions} Stellen geladen. Der SOLL-Baum startet als Kopie.`,
    emptyCreated:
      'Leere Organisation angelegt. Im IST mit „Neue Stelle“ beginnen; das SOLL folgt dem IST, bis dort geplant wird.',
    /** `applyLabel` ist die Beschriftung der Schaltfläche „In SOLL-Organisation & Pool überführen“ des TOM-Designers (Bereich `tom`) */
    sampleLoaded: (positions: number, persons: number, blocks: number, applyLabel: string) =>
      `Musterfall geladen: ${positions} Stellen mit ${persons} ${persons === 1 ? 'Person' : 'Personen'}, ${blocks} Funktionsblöcke. ` +
      `Das SOLL startet als Kopie des IST; mit „${applyLabel}“ entsteht es aus dem vorbereiteten TOM.`,
    /** Der Musterfall mit TSA kommt fertig geplant; `cockpitLabel` ist die Beschriftung des Reiters „Restrukturierungs-Cockpit“ (Bereich `tabs`) */
    sampleLoadedCockpit: (positions: number, persons: number, blocks: number, cockpitLabel: string) =>
      `Musterfall geladen: ${positions} Stellen mit ${persons} ${persons === 1 ? 'Person' : 'Personen'}, ${blocks} Funktionsblöcke. ` +
      'SOLL mit Pool 1 und Pool 2, TOM mit TSA, Szenario und Stichtag sind vorbereitet; ' +
      `im Reiter „${cockpitLabel}“ lässt sich die Käufer-Niederlassung aus dem Plan der Bank SE anlegen.`,
    openedFile: (fileName: string) => `„${fileName}“ geladen.`,
    /** `rootId` ist leer, wenn die Teil-XML keine Wurzel nennt */
    openedPartial: (fileName: string, rootId: string) =>
      `„${fileName}“ geladen. Es ist ein Teilstand${rootId ? ` (Wurzel ${rootId})` : ''}: Prüfpunkte und ` +
      'Schwellenwerte gelten nur für diesen Ausschnitt. „Teil-XML zusammenführen“ führt ihn in den Gesamtstand zurück.',
    openedCarveOut: (
      fileName: string,
      positions: number,
      vacancies: number,
      proposals: number,
      poolPersons: number,
      blocks: number,
      mandate: boolean,
    ) =>
      `„${fileName}“ geladen: Übergangs-Export für den neuen Arbeitgeber als neues Projekt. Es gibt noch kein IST; im SOLL ` +
      `${positions === 1 ? 'steht 1 übertragene Stelle' : `stehen ${positions} übertragene Stellen`} ` +
      `(${vacancies} vakant${proposals > 0 ? `, ${proposals} ${proposals === 1 ? 'Besetzungsvorschlag' : 'Besetzungsvorschläge'} nach § 613a` : ''}), ` +
      `${poolPersons} in Pool 2, ${blocks} ${blocks === 1 ? 'Funktionsblock' : 'Funktionsblöcke'} im TOM.` +
      `${proposals > 0 ? ' „Vorschlag übernehmen“ besetzt eine Stelle mit der vorgeschlagenen Person.' : ''}` +
      `${mandate ? ' Übergangsmandat (§ 21a BetrVG) ist vermerkt.' : ''}`,
    /** Rückmeldung der Aktionen am IST, wenn sich die Korrektur nicht ins SOLL übernehmen lässt; `message` nennt den Grund (in der Sprache der Oberfläche, siehe `localizeBuildIssue`) */
    istNotFollowed: (message: string) =>
      `Das IST wurde geändert, im SOLL aber nicht nachgeführt: ${message} Bitte das SOLL prüfen.`,

    /** HR-Rücklauf („Als neuen SOLL-Stand laden“) */
    returnSame: 'Der Rücklauf entspricht dem aktuellen SOLL-Stand: Es gab nichts zu ändern.',
    returnNoKnownIds:
      'Keine Stellen-ID des Rücklaufs gibt es im IST: Stammt die Datei aus einem anderen Datenstand? Das SOLL besteht nur aus neuen Stellen.',
    returnPlaced: (placed: number) =>
      `${placed === 1 ? '1 Person' : `${placed} Personen`} aus dem Pool ${placed === 1 ? 'hat' : 'haben'} im neuen SOLL eine Stelle und ` +
      `${placed === 1 ? 'liegt' : 'liegen'} nicht mehr im Pool.`,
    /** `counts` ist leer oder `returnCounts` */
    returnLoaded: (positions: number, vacancies: number, counts: string) =>
      `HR-Rücklauf geladen: ${positions} ${positions === 1 ? 'Stelle' : 'Stellen'} im neuen SOLL ` +
      `(${vacancies} vakant)${counts}` +
      '. Das IST bleibt unverändert; „Rückgängig“ stellt den bisherigen Stand wieder her.',
    returnCounts: (pool1: number, pool2: number, skipped: number) =>
      `, Pool 1: ${pool1}, Pool 2: ${pool2}; ${skipped} Zeilen IST/Entfallen übersprungen`,

    sollEqualsIst: 'Das SOLL entspricht jetzt dem IST-Stand.',
    sollAdopted: 'Der SOLL-Stand ist jetzt das IST. Weitere Änderungen im SOLL werden gegen diesen Stand verglichen.',

    /** TOM */
    deriveNone: 'Das IST enthält keine internen Stellen: Es lässt sich kein Funktionsblock ableiten.',
    derived: (blocks: number, fte: string) =>
      `${blocks} Funktionsblöcke mit ${fte} FTE aus dem IST abgeleitet. ` +
      'Zunächst bleibt alles in der Bank SE; die Planung tragen Sie im SOLL-TOM ein.',

    /** Exporte; `fileName` ist der (deutsche) Dateiname */
    templateSaved: (fileName: string) => `Sitzungsvorlage „${fileName}“ erzeugt (Download-Ordner des Browsers).`,
    templateExcerptSaved: (fileName: string) =>
      `Sitzungsvorlage „${fileName}“ für den Ausschnitt erzeugt (Download-Ordner des Browsers). Das gilt nicht als Sicherung des Gesamtstands.`,
    focusXmlSaved: (fileName: string, positions: number, blocks: number, poolPersons: number) =>
      `Teil-XML „${fileName}“ gesichert (Download-Ordner des Browsers): ${positions} Stellen im SOLL, ` +
      `${blocks} Funktionsblöcke, ${poolPersons} Personen im Pool. Das gilt nicht als Sicherung des ` +
      'Gesamtstands; „Teil-XML zusammenführen“ führt sie in den Gesamtstand zurück.',
    xmlSaved: (fileName: string) =>
      `XML-Datei „${fileName}“ gesichert (Download-Ordner des Browsers). „XML öffnen“ lädt sie wieder.`,
    csvSaved: (fileName: string, rows: number, excerpt: boolean) =>
      `CSV-Datei „${fileName}“ erzeugt (Download-Ordner des Browsers): ${rows} ${rows === 1 ? 'Zeile' : 'Zeilen'}${excerpt ? ' für den Ausschnitt' : ''}. ` +
      'Per Doppelklick im deutschen Excel öffnen. Die Datei enthält personenbezogene Daten (Namen, Personalnummern): bitte vertraulich behandeln.',
    csvTomEmpty: 'Das TOM hat noch keine Funktionsblöcke: Es gibt keine Bilanz zu exportieren.',
    csvTomSaved: (fileName: string, blocks: number) =>
      `TOM-Bilanz „${fileName}“ als CSV erzeugt (Download-Ordner des Browsers): ${blocks} ${blocks === 1 ? 'Funktionsblock' : 'Funktionsblöcke'} und Summenzeile.`,
    carveOutSaved: (
      fileName: string,
      positions: number,
      placed: number,
      assigned: boolean,
      poolPersons: number,
      blocks: number,
    ) =>
      `Übergangs-XML „${fileName}“ gesichert (Download-Ordner des Browsers): ` +
      `${positions} ${positions === 1 ? 'Stelle' : 'Stellen'}, ${placed} ` +
      `${assigned ? 'direkt besetzt' : 'als Besetzungsvorschlag'}, ${poolPersons} in Pool 2, ` +
      `${blocks} ${blocks === 1 ? 'Funktionsblock' : 'Funktionsblöcke'} im Ziel-TOM. ` +
      'Der aktuelle Stand bleibt unverändert; beim neuen Arbeitgeber öffnet die Datei als neues Projekt mit leerem IST.',
    wordSaved: (fileName: string) => `Word-Datei „${fileName}“ erzeugt (Download-Ordner des Browsers).`,
    outlookDraftSaved: (fileName: string) =>
      `Outlook-Entwurf „${fileName}“ erzeugt (Download-Ordner des Browsers). Per Doppelklick in Outlook öffnen, Empfänger ergänzen und senden.`,
    mailCopied: 'In Zwischenablage kopiert! In Outlook mit Strg+V in die Nachricht einfügen.',
    splitSaved: (files: number) =>
      `${files} ${files === 1 ? 'Teil-XML-Datei' : 'Teil-XML-Dateien'} gesichert (Download-Ordner des Browsers). ` +
      'Der Gesamtstand bleibt unverändert; „Teil-XML zusammenführen“ führt die bearbeiteten Teile wieder ein.',

    /**
     * Käufer-Niederlassung (zweites Board des Projekts): Der Zusatz steht hinter den Meldungen zu XML-Dateien, die sie enthalten.
     * „Käufer-XML laden“ nennt die gleichnamige Schaltfläche des Cockpits (Bereich `cockpit`), „XML öffnen“ den Menüeintrag.
     */
    includesBuyer: 'Die Datei enthält auch die Käufer-Niederlassung.',
    buyerCreated: (positions: number, vacancies: number, proposals: number, poolPersons: number, blocks: number) =>
      'Käufer-Niederlassung aus dem Plan der Bank SE angelegt: ' +
      `${positions === 1 ? '1 übertragene Stelle' : `${positions} übertragene Stellen`} im SOLL ` +
      `(${vacancies} vakant${proposals > 0 ? `, ${proposals} ${proposals === 1 ? 'Besetzungsvorschlag' : 'Besetzungsvorschläge'} nach § 613a` : ''}), ` +
      `${poolPersons} in Pool 2, ${blocks} ${blocks === 1 ? 'Funktionsblock' : 'Funktionsblöcke'} im TOM. ` +
      'Das IST der Käufer-Niederlassung ist noch leer; die Bank SE bleibt unverändert.',
    buyerXmlSaved: (fileName: string) =>
      `Käufer-XML „${fileName}“ gesichert (Download-Ordner des Browsers): der Datenstand der Käufer-Niederlassung (IST, SOLL, Pool, TOM, ` +
      'Beschlüsse) als eigene Datei im Format des Übergangs-Exports. „Käufer-XML laden“ liest ihn wieder ein; „XML öffnen“ öffnet ihn als eigenes Projekt.',
    buyerLoaded: (fileName: string, istPositions: number, sollPositions: number, poolPersons: number, blocks: number) =>
      `„${fileName}“ als Käufer-Niederlassung geladen: ${istPositions} ${istPositions === 1 ? 'Stelle' : 'Stellen'} im IST, ` +
      `${sollPositions} ${sollPositions === 1 ? 'Stelle' : 'Stellen'} im SOLL, ${poolPersons} im Pool, ` +
      `${blocks} ${blocks === 1 ? 'Funktionsblock' : 'Funktionsblöcke'} im TOM. Die Bank SE bleibt unverändert.`,
    buyerLoadedIgnored:
      'Die Datei enthält weitere Angaben des Projekts (Käufer-Niederlassung, Szenarien, Perimeter oder Ausscheiden): Übernommen wurde ' +
      'nur ihr Hauptdatenstand. Ein ganzes Projekt lädt „XML öffnen“.',
    postingNone:
      'Es gibt keinen Pflichtfall für eine Ausschreibung: Ohne neu zu besetzende Planstellen entfällt das Aufforderungsschreiben (§ 93 BetrVG).',

    /** „Perimeter in TOM übernehmen“ (Organisationsexplorer): `changed` Funktionsblöcke neu belegt, `skipped` nicht übernehmbar */
    tomSeeded: (changed: number, skipped: number) =>
      `Perimeter ins TOM übernommen: ${changed} ${changed === 1 ? 'Funktionsblock' : 'Funktionsblöcke'} neu belegt (Verbleib, Übergang, Abbau).` +
      `${skipped > 0 ? ` ${skipped} ${skipped === 1 ? 'Funktionsblock ließ' : 'Funktionsblöcke ließen'} sich nicht übernehmen (das IST hat sich geändert oder die TSA-Kapazität übersteigt den Verbleib) und ${skipped === 1 ? 'bleibt' : 'bleiben'} unverändert.` : ''}` +
      ' „Rückgängig“ nimmt die Übernahme in einem Schritt zurück.',
    tomSeedNothing: (skipped: number) =>
      skipped === 0
        ? 'Das TOM bleibt unverändert: Die Triage ergibt keine Änderung an den Funktionsblöcken (oder es ist noch keine Einheit triagiert).'
        : `Nichts übernommen: ${skipped} ${skipped === 1 ? 'Funktionsblock mit Triage ließ' : 'Funktionsblöcke mit Triage ließen'} sich nicht übernehmen ` +
          '(das IST hat sich geändert oder die TSA-Kapazität übersteigt den Verbleib).',
    /** Der Organisationsexplorer will eine Stelle fokussieren, die es im Plan der Bank SE nicht mehr gibt */
    focusNotFound: (id: string) => `Die Stelle ${id} gibt es im Plan der Bank SE nicht mehr: Der Fokus wurde nicht gesetzt.`,

    /** Zusammenführen (die Meldung besteht aus bis zu drei Sätzen, die die Aufrufstelle mit einem Leerzeichen verbindet) */
    mergeNothing: 'Das Zusammenführen hat nichts geändert: Der Stand entspricht schon den Teilständen.',
    merged: (count: number) => `${count} ${count === 1 ? 'Teilstand' : 'Teilstände'} zusammengeführt.`,
    mergedWarnings: (warnings: number) => `${warnings} ${warnings === 1 ? 'Warnung' : 'Warnungen'} bitte prüfen.`,
    mergedUndo: '„Rückgängig“ nimmt das Zusammenführen in einem Schritt zurück.',

    /** PowerPoint-Design (die Meldung zu den Exporten selbst steht in `pptxExport`) */
    designApplied:
      'PowerPoint-Design übernommen: Die nächsten PowerPoint-Exporte verwenden Schrift, Farben und den sicheren Bereich der Vorlage.',
    designRemembered: 'Das bereinigte Profil ist in diesem Browser gemerkt.',
    designNotRemembered: 'Der Browser erlaubt kein Merken; das Design gilt bis zum Neuladen der Seite.',
    designReset: 'PowerPoint-Design zurückgesetzt: Die Exporte verwenden wieder den Standardentwurf.',

    /** Pool und Besetzungen; die übrigen Rückmeldungen erzeugen die Funktionen aus `utils/findingText.ts` */
    poolDismissed: (person: string) =>
      `${person} ist aus dem Pool entfernt und gilt als ausgeschieden (gewöhnlicher Wegfall). „Rückgängig“ stellt den Eintrag wieder her.`,
    /** Käufer-Niederlassung im Aufbau: nur der Pool-Eintrag entfällt, ein Ausscheiden erfasst die Bank SE */
    poolRemoved: (person: string) =>
      `${person} ist aus dem Pool der Käufer-Niederlassung entfernt; ein Ausscheiden erfasst die Bank SE. „Rückgängig“ stellt den Eintrag wieder her.`,
  },

  /** Rückfragen vor Aktionen, die Stand verwerfen (`window.confirm`); Antwort „OK“ führt die Aktion aus */
  confirms: {
    discard: 'Nicht exportierte Änderungen gehen verloren. Fortfahren?',
    replaceReturn: (withPool: boolean) =>
      `Der aktuelle SOLL-Stand${withPool ? ' samt Mitarbeiter-Pool' : ''} wird durch den Rücklauf ersetzt. ` +
      'Das IST bleibt unverändert; „Rückgängig“ stellt den bisherigen Stand wieder her. Fortfahren?',
    copyIstToSoll: (withPool: boolean, withDecisions: boolean) =>
      `Die geplanten Änderungen im SOLL${withPool ? ' einschließlich des Mitarbeiter-Pools' : ''} werden verworfen: Das SOLL entspricht danach wieder dem IST.` +
      `${withDecisions ? ' Die festgehaltenen Beschlüsse zu den § 99-Maßnahmen entfallen damit ebenfalls.' : ''} ` +
      '„Rückgängig“ stellt sie wieder her. Fortfahren?',
    adoptSoll: (unsaved: boolean, withPool: boolean, withTom: boolean, withDecisions: boolean) =>
      `${unsaved ? 'Der aktuelle Stand ist noch nicht als Markdown (.md) oder XML gesichert. ' : ''}` +
      'Der SOLL-Stand wird zur neuen Ausgangslage: Der bisherige IST-Stand wird ersetzt, und die Befunde ' +
      'beginnen von vorn.' +
      `${withPool ? ' Der Mitarbeiter-Pool bleibt bestehen: Wer ohne Planstelle ist, bleibt ein ungeklärter Fall.' : ''}` +
      `${withTom ? ' Das TOM bezieht sich weiter auf den bisherigen IST-Stand und lässt sich neu ableiten.' : ''}` +
      `${withDecisions ? ' Die festgehaltenen Beschlüsse zu den bisherigen § 99-Maßnahmen entfallen.' : ''}` +
      ' „Rückgängig“ stellt den vorherigen Stand wieder her. Fortfahren?',
    deriveTom:
      'Das vorhandene TOM wird durch die Ableitung aus dem IST-Organigramm ersetzt: Die bisherige Planung (Verbleib, ' +
      'Übergang, Abbau, Begründungen) geht verloren. „Rückgängig“ stellt sie wieder her. Fortfahren?',
    applyTom: (withPool: boolean) =>
      `${withPool ? 'Die SOLL-Organisation und der Mitarbeiter-Pool werden' : 'Die SOLL-Organisation wird'} durch den aus dem TOM abgeleiteten Stand ersetzt: Geplante Änderungen im SOLL gehen dabei ` +
      'verloren. „Rückgängig“ stellt den bisherigen Stand wieder her. Fortfahren?',
    /** Eine Käufer-Niederlassung gibt es schon: Neu ableiten bzw. Laden ersetzt sie, ihr eigenes „Rückgängig“ geht mit ihr verloren */
    replaceBuyer:
      'Die vorhandene Käufer-Niederlassung wird ersetzt: Was dort erfasst ist (IST, SOLL, Pool, TOM, Beschlüsse), geht verloren, und ' +
      '„Rückgängig“ stellt es nicht wieder her. Die Bank SE bleibt unverändert. Fortfahren?',
  },

  /**
   * Fehlertexte der Aktionen. Fehler beim Lesen von Dateien und Prüfen von Daten (`Error.message` der Dateileser, des
   * Zusammenführens …) sind deutsch: Das Deutsche zeigt die Meldung unverändert wie bisher, Englisch und Französisch stellen
   * den Satz der Aktion voran und nennen die deutsche Meldung als Original.
   */
  errors: {
    withOriginal: (_lead: string, message: string) => message,
    readFile: 'Die Datei konnte nicht gelesen werden.',
    partialXml: 'Die Teil-XML konnte nicht erzeugt werden.',
    partialXmls: 'Die Teil-XML-Dateien konnten nicht erzeugt werden.',
    carveOutXml: 'Die Übergangs-XML konnte nicht erzeugt werden.',
    buyerCreate: 'Die Käufer-Niederlassung konnte nicht angelegt werden.',
    buyerXml: 'Die Käufer-XML konnte nicht erzeugt werden.',
    applyTom: 'Das SOLL konnte nicht aus dem TOM abgeleitet werden.',
    merge: 'Das Zusammenführen war nicht möglich.',
    xml: 'Die XML-Datei konnte nicht erzeugt werden. Bitte den Stand als Markdown (.md) sichern.',
    csv: 'Die CSV-Datei konnte nicht erzeugt werden.',
    csvTom: 'Die TOM-Bilanz konnte nicht als CSV erzeugt werden.',
    word: 'Die Word-Datei konnte nicht erzeugt werden. Bitte den Stand als Markdown (.md) sichern und die Seite neu laden.',
    fill: 'Die Stelle konnte nicht besetzt werden: Sie hat keine freie Kapazität mehr, oder die Person ist nicht mehr verfügbar.',
    release: 'Die Stelle konnte nicht entfernt werden: Sie ist nicht mehr besetzt.',
    assign:
      'Die Stelle konnte nicht besetzt werden: Sie hat keine freie Kapazität mehr, oder die Personalnummer ist im SOLL schon vergeben.',
    suggestion:
      'Der Vorschlag konnte nicht übernommen werden: Die Stelle hat keine freie Kapazität mehr, oder die Person ' +
      'ist im SOLL schon an anderer Stelle geführt.',
  },

  /** Zwischenablage: Kopieren der Beschlussvorlage als Mail. Die beiden Meldungen gleichen den Fehlern in `utils/outlookExport.ts` (deutsch). */
  clipboard: {
    copied: 'In Zwischenablage kopiert!',
    failed: 'Kopieren war nicht möglich.',
    unsupported:
      'Dieser Browser kann keinen formatierten Text in die Zwischenablage legen. Bitte den Outlook-Entwurf (.eml) verwenden.',
    denied:
      'Der Browser hat den Zugriff auf die Zwischenablage nicht erlaubt. Bitte den Outlook-Entwurf (.eml) verwenden.',
  },

  /** Druckvorschau der Beschlussvorlage (die Vorlage selbst bleibt deutsch; „Schließen“ steht im Bereich `common`) */
  viewer: {
    title: 'Druckvorschau',
    print: 'Drucken / Als PDF speichern',
    copy: 'In Zwischenablage kopieren',
  },
}

export const en: typeof de = {
  start: {
    heading: 'How the resolution template is created',
    capture: {
      title: '1. Record the current state:',
      text: 'Paste positions via quick input, CSV or from Excel – or start with an empty organisation and create tiles in the current tree.',
    },
    plan: {
      title: '2. Rebuild the target state:',
      text:
        'Move tiles in the target tree, change grades and add positions. Transfers (§ 99), higher gradings and new positions ' +
        '(§ 93) are highlighted immediately. Larger projects such as a partial transfer of undertaking can be planned in FTE by ' +
        'functional block in the “TOM designer” tab; the target state, including the employee pool, is derived from that.',
    },
    share: {
      title: '3. Export:',
      text:
        'Print the resolution template or save it as PDF, download it as a Word file or share it via Outlook; the org chart is ' +
        'also available as a PowerPoint file. The Markdown file also contains the complete data set; in the follow-up meeting it ' +
        'is opened and the target state is adopted as the new current state. Alternatively, “Save XML” saves the same data set ' +
        'including the TOM.',
    },
    privacy: 'All data stays in the browser on this computer. No data is transmitted to a server.',
  },

  files: {
    openTemplate: 'Choose a resolution template (.md) to open',
    openXml: 'Choose an XML data set (.xml) to open',
    openPartial: 'Choose partial XML files to merge',
    openBuyer: 'Choose a buyer XML (.xml) to load',
  },

  notice: { close: 'Close message' },

  meeting: {
    region: 'Meeting data',
    title: { label: 'Title of the reorganisation', placeholder: 'e.g. Reorganisation PWM' },
    division: { label: 'Business area', placeholder: 'e.g. COO Private Wealth Management' },
    date: { label: 'Meeting date' },
    agenda: { label: 'Agenda item', placeholder: 'e.g. 4.1 Reorganisation Business Services' },
    transitionMandate: {
      label: 'Transitional mandate (§ 21a BetrVG, up to 6 months)',
      hint:
        'The existing works council (BR) continues to act for the parts of the business that have been transferred (six months at ' +
        'most, § 21a BetrVG). Noted in the resolution template; typical at the new employer without an existing current state.',
    },
  },

  actions: {
    region: 'Current state and planning',
    istToSoll: {
      label: 'Copy current state to target state',
      title: 'Discards the planned changes: the target state becomes a copy of the current state',
    },
    sollAsIst: {
      label: 'Adopt target state as new current state',
      title: 'Makes the planned state the new starting point, e.g. for the follow-up meeting',
    },
    undoTitle: 'Undo the last change to the current or target state (Ctrl+Z)',
    redoTitle: 'Redo the change that was undone last (Ctrl+Y or Ctrl+Shift+Z)',
    followNote: 'Corrections to the current state are carried over to the target state, unless planned differently there.',
  },

  panel: {
    istHeading: 'Current organisation',
    sollHeading: 'Target organisation',
    positions: (count: number) => `${count} ${count === 1 ? 'position' : 'positions'}`,
    positionsFocus: (shown: number, total: number) => `${shown} of ${total} ${total === 1 ? 'position' : 'positions'} (focus)`,
    newPosition: 'New position',
    newInIst: 'New position in the current state',
    newInSoll: 'New position in the target state',
    newBlockedByFocus: 'Not available under a focus: clear the focus or use the plus button on a tile',
    hints: {
      ist: 'Build or correct the current state: drag and drop tiles to move them.',
      istFocus: 'Sub-tree in focus: drag and drop tiles to move them within the sub-tree.',
      soll: 'Drag and drop tiles to move them; persons without a position go to Pool 1 (retention unresolved) or Pool 2 (transfer § 613a).',
      sollFocus:
        'Sub-tree in focus: drag and drop tiles to move them within the sub-tree; persons without a position go to Pool 1 ' +
        '(retention unresolved) or Pool 2 (transfer § 613a).',
      sollAcquirer:
        'Drag and drop tiles to move them; persons without a position remain in transfer (pool “Transfer without position”). ' +
        'Bank SE maintains the transfer status.',
      sollFocusAcquirer:
        'Sub-tree in focus: drag and drop tiles to move them within the sub-tree; persons without a position remain in transfer ' +
        '(pool “Transfer without position”).',
    },
    empty: {
      focusNotInIst: 'The focused position does not exist in the current state (new position in the target state).',
      noIst:
        'There is no current state yet (e.g. at the new employer after a transition export): all positions in the target state ' +
        'count as new (internal posting § 93, hiring § 99 BetrVG).',
      focusNotInSoll: 'The focused position does not exist in the target state (position is removed).',
    },
  },

  labels: {
    free: (percent: string) => ` – ${percent} free`,
  },

  notices: {
    largeTree:
      'The organisation is large: the trees initially show only the top levels. “Expand all”, search, filters and focus lead to ' +
      'the details.',
    check: (text: string, details: string) => `${text} Please check: ${details}`,
    istLoaded: (positions: number) =>
      `Current state loaded with ${positions} ${positions === 1 ? 'position' : 'positions'}. The target tree starts as a copy.`,
    emptyCreated:
      'Empty organisation created. Start in the current state with “New position”; the target state follows the current state ' +
      'until planning begins there.',
    sampleLoaded: (positions: number, persons: number, blocks: number, applyLabel: string) =>
      `Sample case loaded: ${positions} ${positions === 1 ? 'position' : 'positions'} with ${persons} ${persons === 1 ? 'person' : 'persons'}, ` +
      `${blocks} functional ${blocks === 1 ? 'block' : 'blocks'}. The target state starts as a copy of the current state; ` +
      `“${applyLabel}” creates it from the prepared TOM.`,
    sampleLoadedCockpit: (positions: number, persons: number, blocks: number, cockpitLabel: string) =>
      `Sample case loaded: ${positions} ${positions === 1 ? 'position' : 'positions'} with ${persons} ${persons === 1 ? 'person' : 'persons'}, ` +
      `${blocks} functional ${blocks === 1 ? 'block' : 'blocks'}. The target state with Pool 1 and Pool 2, the TOM with TSA, a scenario and ` +
      `the transfer date are prepared; the buyer branch can be created from the plan of Bank SE in the “${cockpitLabel}” tab.`,
    openedFile: (fileName: string) => `“${fileName}” loaded.`,
    openedPartial: (fileName: string, rootId: string) =>
      `“${fileName}” loaded. It is a partial state${rootId ? ` (root ${rootId})` : ''}: review items and thresholds apply only to ` +
      'this excerpt. “Merge partial XML” merges it back into the complete data set.',
    openedCarveOut: (
      fileName: string,
      positions: number,
      vacancies: number,
      proposals: number,
      poolPersons: number,
      blocks: number,
      mandate: boolean,
    ) =>
      `“${fileName}” loaded: transition export for the new employer as a new project. There is no current state yet; the target ` +
      `state contains ${positions === 1 ? '1 transferred position' : `${positions} transferred positions`} ` +
      `(${vacancies} vacant${proposals > 0 ? `, ${proposals} staffing ${proposals === 1 ? 'proposal' : 'proposals'} under § 613a` : ''}), ` +
      `${poolPersons} in Pool 2, ${blocks} functional ${blocks === 1 ? 'block' : 'blocks'} in the TOM.` +
      `${proposals > 0 ? ' “Accept proposal” places a proposed person on a position.' : ''}` +
      `${mandate ? ' The transitional mandate (§ 21a BetrVG) is recorded.' : ''}`,
    istNotFollowed: (message: string) =>
      `The current state was changed but not carried over to the target state: ${message} Please check the target state.`,

    returnSame: 'The HR return matches the existing target state: there was nothing to change.',
    returnNoKnownIds:
      'None of the position IDs in the HR return exist in the current state: does the file come from a different data set? ' +
      'The target state consists only of new positions.',
    returnPlaced: (placed: number) =>
      `${placed === 1 ? '1 person' : `${placed} persons`} from the pool ${placed === 1 ? 'has' : 'have'} a position in the new target state and ` +
      `${placed === 1 ? 'is' : 'are'} no longer in the pool.`,
    returnLoaded: (positions: number, vacancies: number, counts: string) =>
      `HR return loaded: ${positions} ${positions === 1 ? 'position' : 'positions'} in the new target state ` +
      `(${vacancies} vacant)${counts}` +
      '. The current state remains unchanged; “Undo” restores the previous state.',
    returnCounts: (pool1: number, pool2: number, skipped: number) =>
      `, Pool 1: ${pool1}, Pool 2: ${pool2}; ${skipped} ${skipped === 1 ? 'row' : 'rows'} for the current state or removed positions skipped`,

    sollEqualsIst: 'The target state now matches the current state.',
    sollAdopted: 'The target state is now the current state. Further changes in the target state are compared against this state.',

    deriveNone: 'The current state contains no internal positions: no functional block can be derived.',
    derived: (blocks: number, fte: string) =>
      `${blocks} functional ${blocks === 1 ? 'block' : 'blocks'} (${fte} FTE) derived from the current state. ` +
      'At first everything stays at Bank SE; you enter the planning in the target TOM.',

    templateSaved: (fileName: string) => `Resolution template “${fileName}” created (browser download folder).`,
    templateExcerptSaved: (fileName: string) =>
      `Resolution template “${fileName}” created for the excerpt (browser download folder). This does not count as a backup of the complete data set.`,
    focusXmlSaved: (fileName: string, positions: number, blocks: number, poolPersons: number) =>
      `Partial XML “${fileName}” saved (browser download folder): ${positions} ${positions === 1 ? 'position' : 'positions'} in the target state, ` +
      `${blocks} functional ${blocks === 1 ? 'block' : 'blocks'}, ${poolPersons} ${poolPersons === 1 ? 'person' : 'persons'} in the pool. ` +
      'This does not count as a backup of the complete data set; “Merge partial XML” merges it back into the complete data set.',
    xmlSaved: (fileName: string) => `XML file “${fileName}” saved (browser download folder). “Open XML” loads it again.`,
    csvSaved: (fileName: string, rows: number, excerpt: boolean) =>
      `CSV file “${fileName}” created (browser download folder): ${rows} ${rows === 1 ? 'row' : 'rows'}${excerpt ? ' for the excerpt' : ''}. ` +
      'Open it by double-clicking in Excel with German regional settings. The file contains personal data (names, personnel numbers): please treat it as confidential.',
    csvTomEmpty: 'The TOM has no functional blocks yet: there is no balance to export.',
    csvTomSaved: (fileName: string, blocks: number) =>
      `TOM balance “${fileName}” created as CSV (browser download folder): ${blocks} functional ${blocks === 1 ? 'block' : 'blocks'} and a total row.`,
    carveOutSaved: (
      fileName: string,
      positions: number,
      placed: number,
      assigned: boolean,
      poolPersons: number,
      blocks: number,
    ) =>
      `Transition XML “${fileName}” saved (browser download folder): ` +
      `${positions} ${positions === 1 ? 'position' : 'positions'}, ${placed} ` +
      `${assigned ? 'directly staffed' : 'as a staffing proposal'}, ${poolPersons} in Pool 2, ` +
      `${blocks} functional ${blocks === 1 ? 'block' : 'blocks'} in the target TOM. ` +
      'The current data set remains unchanged; at the new employer the file opens as a new project with an empty current state.',
    wordSaved: (fileName: string) => `Word file “${fileName}” created (browser download folder).`,
    outlookDraftSaved: (fileName: string) =>
      `Outlook draft “${fileName}” created (browser download folder). Open it in Outlook by double-clicking, add recipients and send.`,
    mailCopied: 'Copied to the clipboard! Paste it into the message in Outlook with Ctrl+V.',
    splitSaved: (files: number) =>
      `${files} partial XML ${files === 1 ? 'file' : 'files'} saved (browser download folder). ` +
      'The complete data set remains unchanged; “Merge partial XML” brings the edited parts back in.',

    includesBuyer: 'The file also contains the buyer branch.',
    buyerCreated: (positions: number, vacancies: number, proposals: number, poolPersons: number, blocks: number) =>
      'Buyer branch created from the plan of Bank SE: ' +
      `${positions === 1 ? '1 transferred position' : `${positions} transferred positions`} in the target state ` +
      `(${vacancies} vacant${proposals > 0 ? `, ${proposals} staffing ${proposals === 1 ? 'proposal' : 'proposals'} under § 613a` : ''}), ` +
      `${poolPersons} in Pool 2, ${blocks} functional ${blocks === 1 ? 'block' : 'blocks'} in the TOM. ` +
      'The current state of the buyer branch is still empty; Bank SE remains unchanged.',
    buyerXmlSaved: (fileName: string) =>
      `Buyer XML “${fileName}” saved (browser download folder): the data set of the buyer branch (current state, target state, pool, TOM, ` +
      'decisions) as a separate file in the format of the transition export. “Load buyer XML” reads it in again; “Open XML” opens it as a project of its own.',
    buyerLoaded: (fileName: string, istPositions: number, sollPositions: number, poolPersons: number, blocks: number) =>
      `“${fileName}” loaded as the buyer branch: ${istPositions} ${istPositions === 1 ? 'position' : 'positions'} in the current state, ` +
      `${sollPositions} ${sollPositions === 1 ? 'position' : 'positions'} in the target state, ${poolPersons} in the pool, ` +
      `${blocks} functional ${blocks === 1 ? 'block' : 'blocks'} in the TOM. Bank SE remains unchanged.`,
    buyerLoadedIgnored:
      'The file contains further project data (buyer branch, scenarios, perimeter or departures): only its main data set was taken ' +
      'over. “Open XML” loads a complete project.',
    postingNone:
      'There is no mandatory posting case: without newly created positions to fill there is no request letter (§ 93 BetrVG).',

    tomSeeded: (changed: number, skipped: number) =>
      `Perimeter applied to the TOM: ${changed} functional ${changed === 1 ? 'block' : 'blocks'} updated (remaining, transfer, reduction).` +
      `${skipped > 0 ? ` ${skipped} functional ${skipped === 1 ? 'block' : 'blocks'} could not be applied (the current state has changed or the TSA capacity exceeds the remaining volume) and ${skipped === 1 ? 'remains' : 'remain'} unchanged.` : ''}` +
      ' “Undo” reverts the change in a single step.',
    tomSeedNothing: (skipped: number) =>
      skipped === 0
        ? 'The TOM remains unchanged: the triage results in no change to the functional blocks (or no unit has been triaged yet).'
        : `Nothing applied: ${skipped} functional ${skipped === 1 ? 'block' : 'blocks'} with a triage could not be applied ` +
          '(the current state has changed or the TSA capacity exceeds the remaining volume).',
    focusNotFound: (id: string) => `Position ${id} no longer exists in the plan of Bank SE: the focus was not set.`,

    mergeNothing: 'Merging changed nothing: the data set already matches the partial states.',
    merged: (count: number) => `${count} partial ${count === 1 ? 'state' : 'states'} merged.`,
    mergedWarnings: (warnings: number) => `Please check ${warnings} ${warnings === 1 ? 'warning' : 'warnings'}.`,
    mergedUndo: '“Undo” reverts the merge in a single step.',

    designApplied:
      'PowerPoint design applied: the next PowerPoint exports use the template’s font, colours and safe area.',
    designRemembered: 'The cleaned-up profile is remembered in this browser.',
    designNotRemembered: 'The browser does not allow remembering; the design applies until the page is reloaded.',
    designReset: 'PowerPoint design reset: the exports use the default design again.',

    poolDismissed: (person: string) =>
      `${person} has been removed from the pool and counts as having left (ordinary removal). “Undo” restores the entry.`,
    poolRemoved: (person: string) =>
      `${person} has been removed from the buyer branch pool; a departure is recorded at Bank SE. “Undo” restores the entry.`,
  },

  confirms: {
    discard: 'Changes that have not been exported will be lost. Continue?',
    replaceReturn: (withPool: boolean) =>
      `The existing target state${withPool ? ', including the employee pool,' : ''} will be replaced by the HR return. ` +
      'The current state remains unchanged; “Undo” restores the previous state. Continue?',
    copyIstToSoll: (withPool: boolean, withDecisions: boolean) =>
      `The planned changes in the target state${withPool ? ', including the employee pool,' : ''} will be discarded: the target state will then match the current state again.` +
      `${withDecisions ? ' The recorded decisions on the § 99 measures will also be dropped.' : ''} ` +
      '“Undo” restores them. Continue?',
    adoptSoll: (unsaved: boolean, withPool: boolean, withTom: boolean, withDecisions: boolean) =>
      `${unsaved ? 'The data as it stands has not yet been saved as Markdown (.md) or XML. ' : ''}` +
      'The target state becomes the new starting point: the previous current state is replaced and the findings ' +
      'start afresh.' +
      `${withPool ? ' The employee pool remains: anyone without a position stays an unresolved case.' : ''}` +
      `${withTom ? ' The TOM still refers to the previous current state and can be derived again.' : ''}` +
      `${withDecisions ? ' The recorded decisions on the previous § 99 measures are dropped.' : ''}` +
      ' “Undo” restores the previous state. Continue?',
    deriveTom:
      'The existing TOM will be replaced by the derivation from the current org chart: the previous planning (remaining, ' +
      'transfer, reduction, rationales) will be lost. “Undo” restores it. Continue?',
    applyTom: (withPool: boolean) =>
      `${withPool ? 'The target organisation and the employee pool will be' : 'The target organisation will be'} replaced by the state derived from the TOM: planned changes in the target state will be ` +
      'lost. “Undo” restores the previous state. Continue?',
    replaceBuyer:
      'The existing buyer branch will be replaced: everything recorded there (current state, target state, pool, TOM, decisions) will be ' +
      'lost, and “Undo” does not restore it. Bank SE remains unchanged. Continue?',
  },

  errors: {
    withOriginal: (lead: string, message: string) => `${lead} Original message: ${message}`,
    readFile: 'The file could not be read.',
    partialXml: 'The partial XML could not be created.',
    partialXmls: 'The partial XML files could not be created.',
    carveOutXml: 'The transition XML could not be created.',
    buyerCreate: 'The buyer branch could not be created.',
    buyerXml: 'The buyer XML could not be created.',
    applyTom: 'The target state could not be derived from the TOM.',
    merge: 'Merging was not possible.',
    xml: 'The XML file could not be created. Please save the current state as Markdown (.md).',
    csv: 'The CSV file could not be created.',
    csvTom: 'The TOM balance could not be created as CSV.',
    word: 'The Word file could not be created. Please save the current state as Markdown (.md) and reload the page.',
    fill: 'The position could not be filled: it has no free capacity left, or the person is no longer available.',
    release: 'The position could not be removed: it is no longer occupied.',
    assign:
      'The position could not be filled: it has no free capacity left, or the personnel number is already assigned in the target state.',
    suggestion:
      'The proposal could not be accepted: the position has no free capacity left, or the person is already listed ' +
      'elsewhere in the target state.',
  },

  clipboard: {
    copied: 'Copied to the clipboard!',
    failed: 'Copying was not possible.',
    unsupported: 'This browser cannot place formatted text on the clipboard. Please use the Outlook draft (.eml).',
    denied: 'The browser did not allow access to the clipboard. Please use the Outlook draft (.eml).',
  },

  viewer: {
    title: 'Print preview',
    print: 'Print / Save as PDF',
    copy: 'Copy to clipboard',
  },
}

export const fr: typeof de = {
  start: {
    heading: 'Comment le modèle de décision est établi',
    capture: {
      title: '1. Saisir la situation actuelle\u00A0:',
      text: 'Coller les postes par saisie rapide, CSV ou depuis Excel – ou démarrer avec une organisation vide et créer des tuiles dans l’arbre actuel.',
    },
    plan: {
      title: '2. Reconstruire la situation cible\u00A0:',
      text:
        'Déplacer les tuiles dans l’arbre cible, modifier les grades, ajouter des postes. Les mutations (§ 99), les reclassements à la ' +
        'hausse et les nouveaux postes (§ 93) sont signalés immédiatement. Les projets plus importants, comme un transfert partiel ' +
        'd’entreprise, se planifient en ETP par bloc fonctionnel dans l’onglet «\u00A0Concepteur TOM\u00A0»\u00A0; la situation ' +
        'cible, pool de collaborateurs compris, en découle.',
    },
    share: {
      title: '3. Exporter\u00A0:',
      text:
        'Imprimer le modèle de décision ou l’enregistrer en PDF, le télécharger en fichier Word ou le transmettre par Outlook\u00A0; ' +
        'l’organigramme est aussi disponible en fichier PowerPoint. Le fichier Markdown contient en plus le jeu de données ' +
        'complet\u00A0; lors de la réunion suivante, il est ouvert et la situation cible devient la nouvelle situation actuelle. ' +
        'Vous pouvez aussi utiliser «\u00A0Enregistrer en XML\u00A0», qui enregistre le même jeu de données, TOM compris.',
    },
    privacy: 'Toutes les données restent dans le navigateur, sur cet ordinateur. Aucune donnée n’est transmise à un serveur.',
  },

  files: {
    openTemplate: 'Choisir un modèle de décision (.md) à ouvrir',
    openXml: 'Choisir un jeu de données XML (.xml) à ouvrir',
    openPartial: 'Choisir des fichiers XML partiels à fusionner',
    openBuyer: 'Choisir un XML de l’acquéreur (.xml) à charger',
  },

  notice: { close: 'Fermer le message' },

  meeting: {
    region: 'Données de la réunion',
    title: { label: 'Titre de la réorganisation', placeholder: 'p. ex. Réorganisation PWM' },
    division: { label: 'Domaine', placeholder: 'p. ex. COO Private Wealth Management' },
    date: { label: 'Date de la réunion' },
    agenda: { label: 'Point à l’ordre du jour', placeholder: 'p. ex. 4.1 Réorganisation Business Services' },
    transitionMandate: {
      label: 'Mandat transitoire (§ 21a BetrVG, jusqu’à 6 mois)',
      hint:
        'Le comité d’entreprise (BR) en place continue d’exercer son mandat pour les parties d’entreprise transférées (six mois au ' +
        'plus, § 21a BetrVG). Mention dans le modèle de décision\u00A0; typique chez le nouvel employeur sans situation actuelle existante.',
    },
  },

  actions: {
    region: 'Situation actuelle et planification',
    istToSoll: {
      label: 'Copier la situation actuelle dans la situation cible',
      title: 'Abandonne les modifications planifiées\u00A0: la situation cible devient une copie de la situation actuelle',
    },
    sollAsIst: {
      label: 'Adopter la situation cible comme nouvelle situation actuelle',
      title: 'Fait de l’état planifié la nouvelle situation de départ, p. ex. pour la réunion suivante',
    },
    undoTitle: 'Défaire la dernière modification de la situation actuelle ou de la situation cible (Ctrl+Z)',
    redoTitle: 'Rétablir la dernière modification défaite (Ctrl+Y ou Ctrl+Maj+Z)',
    followNote:
      'Les corrections de la situation actuelle sont reportées dans la situation cible, sauf si celle-ci prévoit autre chose.',
  },

  panel: {
    istHeading: 'Organisation actuelle',
    sollHeading: 'Organisation cible',
    positions: (count: number) => `${count} ${count < 2 ? 'poste' : 'postes'}`,
    positionsFocus: (shown: number, total: number) => `${shown} sur ${total} ${total < 2 ? 'poste' : 'postes'} (ciblage)`,
    newPosition: 'Nouveau poste',
    newInIst: 'Nouveau poste dans la situation actuelle',
    newInSoll: 'Nouveau poste dans la situation cible',
    newBlockedByFocus: 'Indisponible pendant un ciblage\u00A0: annulez le ciblage ou utilisez le bouton «\u00A0+\u00A0» d’une tuile',
    hints: {
      ist: 'Construire ou corriger la situation actuelle\u00A0: déplacez les tuiles par glisser-déposer.',
      istFocus: 'Sous-arbre ciblé\u00A0: déplacez les tuiles par glisser-déposer au sein du sous-arbre.',
      soll: 'Déplacez les tuiles par glisser-déposer\u00A0; les personnes sans poste vont dans le Pool 1 (maintien non résolu) ou le Pool 2 (transfert § 613a).',
      sollFocus:
        'Sous-arbre ciblé\u00A0: déplacez les tuiles par glisser-déposer au sein du sous-arbre\u00A0; les personnes sans poste vont ' +
        'dans le Pool 1 (maintien non résolu) ou le Pool 2 (transfert § 613a).',
      sollAcquirer:
        'Déplacez les tuiles par glisser-déposer\u00A0; les personnes sans poste restent en transfert (pool «\u00A0Transfert sans ' +
        'poste\u00A0»). Bank SE gère le statut du transfert.',
      sollFocusAcquirer:
        'Sous-arbre ciblé\u00A0: déplacez les tuiles par glisser-déposer au sein du sous-arbre\u00A0; les personnes sans poste restent ' +
        'en transfert (pool «\u00A0Transfert sans poste\u00A0»).',
    },
    empty: {
      focusNotInIst: 'Le poste ciblé n’existe pas dans la situation actuelle (nouveau poste dans la situation cible).',
      noIst:
        'Il n’y a pas encore de situation actuelle (p. ex. chez le nouvel employeur après un export de transition)\u00A0: tous les ' +
        'postes de la situation cible comptent comme nouveaux (publication interne § 93, embauche § 99 BetrVG).',
      focusNotInSoll: 'Le poste ciblé n’existe pas dans la situation cible (le poste est supprimé).',
    },
  },

  labels: {
    free: (percent: string) => ` – ${percent} libre`,
  },

  notices: {
    largeTree:
      'L’organisation est grande\u00A0: les arbres n’affichent d’abord que les niveaux supérieurs. «\u00A0Tout déplier\u00A0», la ' +
      'recherche, les filtres et le ciblage mènent aux détails.',
    check: (text: string, details: string) => `${text} Veuillez vérifier\u00A0: ${details}`,
    istLoaded: (positions: number) =>
      `Situation actuelle chargée avec ${positions} ${positions < 2 ? 'poste' : 'postes'}. L’arbre cible démarre comme une copie.`,
    emptyCreated:
      'Organisation vide créée. Commencer dans la situation actuelle avec «\u00A0Nouveau poste\u00A0»\u00A0; la situation cible suit ' +
      'la situation actuelle jusqu’à ce que la planification y commence.',
    sampleLoaded: (positions: number, persons: number, blocks: number, applyLabel: string) =>
      `Cas type chargé\u00A0: ${positions} ${positions < 2 ? 'poste' : 'postes'} avec ${persons} ${persons < 2 ? 'personne' : 'personnes'}, ` +
      `${blocks} ${blocks < 2 ? 'bloc fonctionnel' : 'blocs fonctionnels'}. La situation cible démarre comme une copie de la situation actuelle\u00A0; ` +
      `«\u00A0${applyLabel}\u00A0» la crée à partir du TOM préparé.`,
    sampleLoadedCockpit: (positions: number, persons: number, blocks: number, cockpitLabel: string) =>
      `Cas type chargé\u00A0: ${positions} ${positions < 2 ? 'poste' : 'postes'} avec ${persons} ${persons < 2 ? 'personne' : 'personnes'}, ` +
      `${blocks} ${blocks < 2 ? 'bloc fonctionnel' : 'blocs fonctionnels'}. La situation cible avec le Pool 1 et le Pool 2, le TOM avec TSA, ` +
      'un scénario et la date de transfert sont préparés\u00A0; la succursale de l’acquéreur peut être créée à partir du plan de Bank SE ' +
      `dans l’onglet «\u00A0${cockpitLabel}\u00A0».`,
    openedFile: (fileName: string) => `«\u00A0${fileName}\u00A0» chargé.`,
    openedPartial: (fileName: string, rootId: string) =>
      `«\u00A0${fileName}\u00A0» chargé. Il s’agit d’un état partiel${rootId ? ` (racine ${rootId})` : ''}\u00A0: les points de contrôle ` +
      'et les seuils ne valent que pour cet extrait. «\u00A0Fusionner des XML partiels\u00A0» le réintègre dans le jeu de données complet.',
    openedCarveOut: (
      fileName: string,
      positions: number,
      vacancies: number,
      proposals: number,
      poolPersons: number,
      blocks: number,
      mandate: boolean,
    ) =>
      `«\u00A0${fileName}\u00A0» chargé\u00A0: export de transition pour le nouvel employeur, comme nouveau projet. Il n’y a pas encore de ` +
      `situation actuelle\u00A0; la situation cible contient ${positions} ${positions < 2 ? 'poste transféré' : 'postes transférés'} ` +
      `(${vacancies} ${vacancies < 2 ? 'vacant' : 'vacants'}${proposals > 0 ? `, ${proposals} ${proposals < 2 ? 'proposition d’affectation' : 'propositions d’affectation'} selon le § 613a` : ''}), ` +
      `${poolPersons} dans le Pool 2, ${blocks} ${blocks < 2 ? 'bloc fonctionnel' : 'blocs fonctionnels'} dans le TOM.` +
      `${proposals > 0 ? ' «\u00A0Accepter la proposition\u00A0» place une personne proposée sur un poste.' : ''}` +
      `${mandate ? ' Le mandat transitoire (§ 21a BetrVG) est consigné.' : ''}`,
    istNotFollowed: (message: string) =>
      `La situation actuelle a été modifiée, mais n’a pas été reportée dans la situation cible\u00A0: ${message} Veuillez vérifier la situation cible.`,

    returnSame: 'Le retour RH correspond à la situation cible existante\u00A0: il n’y avait rien à modifier.',
    returnNoKnownIds:
      'Aucun identifiant de poste du retour RH n’existe dans la situation actuelle\u00A0: le fichier provient-il d’un autre jeu de ' +
      'données\u00A0? La situation cible ne se compose que de nouveaux postes.',
    returnPlaced: (placed: number) =>
      `${placed} ${placed < 2 ? 'personne du pool a' : 'personnes du pool ont'} un poste dans la nouvelle situation cible et ` +
      `${placed < 2 ? 'ne se trouve' : 'ne se trouvent'} plus dans le pool.`,
    returnLoaded: (positions: number, vacancies: number, counts: string) =>
      `Retour RH chargé\u00A0: ${positions} ${positions < 2 ? 'poste' : 'postes'} dans la nouvelle situation cible ` +
      `(${vacancies} ${vacancies < 2 ? 'vacant' : 'vacants'})${counts}` +
      '. La situation actuelle reste inchangée\u00A0; «\u00A0Défaire\u00A0» rétablit l’état précédent.',
    returnCounts: (pool1: number, pool2: number, skipped: number) =>
      `, Pool 1\u00A0: ${pool1}, Pool 2\u00A0: ${pool2}\u00A0; ${skipped} ${skipped < 2 ? 'ligne' : 'lignes'} de la situation actuelle ou de postes supprimés ${skipped < 2 ? 'ignorée' : 'ignorées'}`,

    sollEqualsIst: 'La situation cible correspond maintenant à la situation actuelle.',
    sollAdopted:
      'La situation cible est maintenant la situation actuelle. Les prochaines modifications de la situation cible seront comparées à cet état.',

    deriveNone: 'La situation actuelle ne contient aucun poste interne\u00A0: aucun bloc fonctionnel ne peut être dérivé.',
    derived: (blocks: number, fte: string) =>
      `${blocks} ${blocks < 2 ? 'bloc fonctionnel' : 'blocs fonctionnels'} (${fte}\u00A0ETP) ${blocks < 2 ? 'dérivé' : 'dérivés'} de la situation actuelle. ` +
      'Au départ, tout reste chez Bank SE\u00A0; vous saisissez la planification dans le TOM cible.',

    templateSaved: (fileName: string) =>
      `Modèle de décision «\u00A0${fileName}\u00A0» créé (dossier de téléchargement du navigateur).`,
    templateExcerptSaved: (fileName: string) =>
      `Modèle de décision «\u00A0${fileName}\u00A0» créé pour l’extrait (dossier de téléchargement du navigateur). Cela ne compte pas comme une sauvegarde du jeu de données complet.`,
    focusXmlSaved: (fileName: string, positions: number, blocks: number, poolPersons: number) =>
      `XML partiel «\u00A0${fileName}\u00A0» enregistré (dossier de téléchargement du navigateur)\u00A0: ${positions} ${positions < 2 ? 'poste' : 'postes'} dans la situation cible, ` +
      `${blocks} ${blocks < 2 ? 'bloc fonctionnel' : 'blocs fonctionnels'}, ${poolPersons} ${poolPersons < 2 ? 'personne' : 'personnes'} dans le pool. ` +
      'Cela ne compte pas comme une sauvegarde du jeu de données complet\u00A0; «\u00A0Fusionner des XML partiels\u00A0» le réintègre dans le jeu de données complet.',
    xmlSaved: (fileName: string) =>
      `Fichier XML «\u00A0${fileName}\u00A0» enregistré (dossier de téléchargement du navigateur). «\u00A0Ouvrir un XML\u00A0» le recharge.`,
    csvSaved: (fileName: string, rows: number, excerpt: boolean) =>
      `Fichier CSV «\u00A0${fileName}\u00A0» créé (dossier de téléchargement du navigateur)\u00A0: ${rows} ${rows < 2 ? 'ligne' : 'lignes'}${excerpt ? ' pour l’extrait' : ''}. ` +
      'L’ouvrir par double-clic dans Excel avec les paramètres régionaux allemands ou français. Le fichier contient des données personnelles (noms, matricules)\u00A0: à traiter de façon confidentielle.',
    csvTomEmpty: 'Le TOM ne contient pas encore de blocs fonctionnels\u00A0: il n’y a pas de bilan à exporter.',
    csvTomSaved: (fileName: string, blocks: number) =>
      `Bilan TOM «\u00A0${fileName}\u00A0» créé en CSV (dossier de téléchargement du navigateur)\u00A0: ${blocks} ${blocks < 2 ? 'bloc fonctionnel' : 'blocs fonctionnels'} et ligne de total.`,
    carveOutSaved: (
      fileName: string,
      positions: number,
      placed: number,
      assigned: boolean,
      poolPersons: number,
      blocks: number,
    ) =>
      `XML de transition «\u00A0${fileName}\u00A0» enregistré (dossier de téléchargement du navigateur)\u00A0: ` +
      `${positions} ${positions < 2 ? 'poste' : 'postes'}, ${placed} ` +
      `${assigned ? 'en affectation directe' : 'en proposition d’affectation'}, ${poolPersons} dans le Pool 2, ` +
      `${blocks} ${blocks < 2 ? 'bloc fonctionnel' : 'blocs fonctionnels'} dans le TOM cible. ` +
      'Le jeu de données actuel reste inchangé\u00A0; chez le nouvel employeur, le fichier s’ouvre comme un nouveau projet avec une situation actuelle vide.',
    wordSaved: (fileName: string) =>
      `Fichier Word «\u00A0${fileName}\u00A0» créé (dossier de téléchargement du navigateur).`,
    outlookDraftSaved: (fileName: string) =>
      `Brouillon Outlook «\u00A0${fileName}\u00A0» créé (dossier de téléchargement du navigateur). L’ouvrir dans Outlook par double-clic, ajouter les destinataires et envoyer.`,
    mailCopied: 'Copié dans le presse-papiers\u00A0! Collez-le dans le message Outlook avec Ctrl+V.',
    splitSaved: (files: number) =>
      `${files} ${files < 2 ? 'fichier XML partiel enregistré' : 'fichiers XML partiels enregistrés'} (dossier de téléchargement du navigateur). ` +
      'Le jeu de données complet reste inchangé\u00A0; «\u00A0Fusionner des XML partiels\u00A0» réintègre les parties modifiées.',

    includesBuyer: 'Le fichier contient aussi la succursale de l’acquéreur.',
    buyerCreated: (positions: number, vacancies: number, proposals: number, poolPersons: number, blocks: number) =>
      'Succursale de l’acquéreur créée à partir du plan de Bank SE\u00A0: ' +
      `${positions} ${positions < 2 ? 'poste transféré' : 'postes transférés'} dans la situation cible ` +
      `(${vacancies} ${vacancies < 2 ? 'vacant' : 'vacants'}${proposals > 0 ? `, ${proposals} ${proposals < 2 ? 'proposition d’affectation' : 'propositions d’affectation'} selon le § 613a` : ''}), ` +
      `${poolPersons} dans le Pool 2, ${blocks} ${blocks < 2 ? 'bloc fonctionnel' : 'blocs fonctionnels'} dans le TOM. ` +
      'La situation actuelle de la succursale de l’acquéreur est encore vide\u00A0; Bank SE reste inchangée.',
    buyerXmlSaved: (fileName: string) =>
      `XML de l’acquéreur «\u00A0${fileName}\u00A0» enregistré (dossier de téléchargement du navigateur)\u00A0: le jeu de données de la succursale ` +
      'de l’acquéreur (situation actuelle, situation cible, pool, TOM, décisions) comme fichier distinct au format de l’export de transition. ' +
      '«\u00A0Charger le XML de l’acquéreur\u00A0» le relit\u00A0; «\u00A0Ouvrir un XML\u00A0» l’ouvre comme projet distinct.',
    buyerLoaded: (fileName: string, istPositions: number, sollPositions: number, poolPersons: number, blocks: number) =>
      `«\u00A0${fileName}\u00A0» chargé comme succursale de l’acquéreur\u00A0: ${istPositions} ${istPositions < 2 ? 'poste' : 'postes'} dans la situation actuelle, ` +
      `${sollPositions} ${sollPositions < 2 ? 'poste' : 'postes'} dans la situation cible, ${poolPersons} dans le pool, ` +
      `${blocks} ${blocks < 2 ? 'bloc fonctionnel' : 'blocs fonctionnels'} dans le TOM. Bank SE reste inchangée.`,
    buyerLoadedIgnored:
      'Le fichier contient d’autres données du projet (succursale de l’acquéreur, scénarios, périmètre ou départs)\u00A0: seul son jeu de ' +
      'données principal a été repris. «\u00A0Ouvrir un XML\u00A0» charge un projet complet.',
    postingNone:
      'Il n’y a aucun cas de publication obligatoire\u00A0: sans postes nouvellement créés à pourvoir, il n’y a pas de courrier de demande (§ 93 BetrVG).',

    tomSeeded: (changed: number, skipped: number) =>
      `Périmètre appliqué au TOM\u00A0: ${changed} ${changed < 2 ? 'bloc fonctionnel mis à jour' : 'blocs fonctionnels mis à jour'} (maintien, transfert, réduction).` +
      `${skipped > 0 ? ` ${skipped} ${skipped < 2 ? 'bloc fonctionnel n’a' : 'blocs fonctionnels n’ont'} pas pu être ${skipped < 2 ? 'appliqué' : 'appliqués'} (la situation actuelle a changé ou la capacité TSA dépasse le maintien) et ${skipped < 2 ? 'reste inchangé' : 'restent inchangés'}.` : ''}` +
      ' «\u00A0Défaire\u00A0» annule l’application en une seule étape.',
    tomSeedNothing: (skipped: number) =>
      skipped === 0
        ? 'Le TOM reste inchangé\u00A0: le triage n’entraîne aucune modification des blocs fonctionnels (ou aucune unité n’a encore fait l’objet d’un triage).'
        : `Rien n’a été appliqué\u00A0: ${skipped} ${skipped < 2 ? 'bloc fonctionnel avec triage n’a' : 'blocs fonctionnels avec triage n’ont'} pas pu être ${skipped < 2 ? 'appliqué' : 'appliqués'} ` +
          '(la situation actuelle a changé ou la capacité TSA dépasse le maintien).',
    focusNotFound: (id: string) => `Le poste ${id} n’existe plus dans le plan de Bank SE\u00A0: le ciblage n’a pas été défini.`,

    mergeNothing: 'La fusion n’a rien modifié\u00A0: le jeu de données correspond déjà aux états partiels.',
    merged: (count: number) => `${count} ${count < 2 ? 'état partiel fusionné' : 'états partiels fusionnés'}.`,
    mergedWarnings: (warnings: number) =>
      `Veuillez vérifier ${warnings} ${warnings < 2 ? 'avertissement' : 'avertissements'}.`,
    mergedUndo: '«\u00A0Défaire\u00A0» annule la fusion en une seule étape.',

    designApplied:
      'Design PowerPoint appliqué\u00A0: les prochains exports PowerPoint utilisent la police, les couleurs et la zone sûre du modèle.',
    designRemembered: 'Le profil épuré est mémorisé dans ce navigateur.',
    designNotRemembered:
      'Le navigateur n’autorise pas la mémorisation\u00A0; le design s’applique jusqu’au rechargement de la page.',
    designReset: 'Design PowerPoint réinitialisé\u00A0: les exports utilisent de nouveau la conception par défaut.',

    poolDismissed: (person: string) =>
      `La personne ${person} est retirée du pool et compte comme ayant quitté l’entreprise (suppression ordinaire). «\u00A0Défaire\u00A0» rétablit l’entrée.`,
    poolRemoved: (person: string) =>
      `La personne ${person} est retirée du pool de la succursale de l’acquéreur\u00A0; un départ est saisi chez Bank SE. «\u00A0Défaire\u00A0» rétablit l’entrée.`,
  },

  confirms: {
    discard: 'Les modifications non exportées seront perdues. Continuer\u00A0?',
    replaceReturn: (withPool: boolean) =>
      `La situation cible existante${withPool ? ', pool de collaborateurs compris,' : ''} sera remplacée par le retour RH. ` +
      'La situation actuelle reste inchangée\u00A0; «\u00A0Défaire\u00A0» rétablit l’état précédent. Continuer\u00A0?',
    copyIstToSoll: (withPool: boolean, withDecisions: boolean) =>
      `Les modifications planifiées dans la situation cible${withPool ? ', pool de collaborateurs compris,' : ''} seront abandonnées\u00A0: la situation cible correspondra de nouveau à la situation actuelle.` +
      `${withDecisions ? ' Les décisions enregistrées sur les mesures § 99 seront également supprimées.' : ''} ` +
      '«\u00A0Défaire\u00A0» les rétablit. Continuer\u00A0?',
    adoptSoll: (unsaved: boolean, withPool: boolean, withTom: boolean, withDecisions: boolean) =>
      `${unsaved ? 'L’état actuel n’est pas encore enregistré en Markdown (.md) ou en XML. ' : ''}` +
      'La situation cible devient la nouvelle situation de départ\u00A0: la situation actuelle précédente est remplacée et les ' +
      'constats repartent de zéro.' +
      `${withPool ? ' Le pool de collaborateurs est conservé\u00A0: toute personne sans poste reste un cas non résolu.' : ''}` +
      `${withTom ? ' Le TOM se rapporte toujours à la situation actuelle précédente et peut être dérivé à nouveau.' : ''}` +
      `${withDecisions ? ' Les décisions enregistrées sur les mesures § 99 précédentes sont supprimées.' : ''}` +
      ' «\u00A0Défaire\u00A0» rétablit l’état précédent. Continuer\u00A0?',
    deriveTom:
      'Le TOM existant sera remplacé par la dérivation à partir de l’organigramme actuel\u00A0: la planification existante (maintien, ' +
      'transfert, réduction, justifications) sera perdue. «\u00A0Défaire\u00A0» la rétablit. Continuer\u00A0?',
    applyTom: (withPool: boolean) =>
      `${withPool ? 'L’organisation cible et le pool de collaborateurs seront remplacés' : 'L’organisation cible sera remplacée'} par l’état dérivé du TOM\u00A0: les modifications planifiées dans la situation cible seront ` +
      'perdues. «\u00A0Défaire\u00A0» rétablit l’état précédent. Continuer\u00A0?',
    replaceBuyer:
      'La succursale de l’acquéreur existante sera remplacée\u00A0: tout ce qui y est saisi (situation actuelle, situation cible, pool, TOM, ' +
      'décisions) sera perdu et «\u00A0Défaire\u00A0» ne le rétablit pas. Bank SE reste inchangée. Continuer\u00A0?',
  },

  errors: {
    withOriginal: (lead: string, message: string) => `${lead} Message d’origine\u00A0: ${message}`,
    readFile: 'Le fichier n’a pas pu être lu.',
    partialXml: 'Le XML partiel n’a pas pu être créé.',
    partialXmls: 'Les fichiers XML partiels n’ont pas pu être créés.',
    carveOutXml: 'Le XML de transition n’a pas pu être créé.',
    buyerCreate: 'La succursale de l’acquéreur n’a pas pu être créée.',
    buyerXml: 'Le XML de l’acquéreur n’a pas pu être créé.',
    applyTom: 'La situation cible n’a pas pu être dérivée du TOM.',
    merge: 'La fusion n’a pas été possible.',
    xml: 'Le fichier XML n’a pas pu être créé. Veuillez enregistrer l’état en Markdown (.md).',
    csv: 'Le fichier CSV n’a pas pu être créé.',
    csvTom: 'Le bilan TOM n’a pas pu être créé en CSV.',
    word: 'Le fichier Word n’a pas pu être créé. Veuillez enregistrer l’état en Markdown (.md) et recharger la page.',
    fill: 'Le poste n’a pas pu être pourvu\u00A0: il n’a plus de capacité libre, ou la personne n’est plus disponible.',
    release: 'Le poste n’a pas pu être retiré\u00A0: il n’est plus occupé.',
    assign:
      'Le poste n’a pas pu être pourvu\u00A0: il n’a plus de capacité libre, ou le matricule est déjà attribué dans la situation cible.',
    suggestion:
      'La proposition n’a pas pu être acceptée\u00A0: le poste n’a plus de capacité libre, ou la personne figure déjà ailleurs ' +
      'dans la situation cible.',
  },

  clipboard: {
    copied: 'Copié dans le presse-papiers\u00A0!',
    failed: 'La copie n’a pas été possible.',
    unsupported:
      'Ce navigateur ne peut pas placer de texte formaté dans le presse-papiers. Veuillez utiliser le brouillon Outlook (.eml).',
    denied: 'Le navigateur n’a pas autorisé l’accès au presse-papiers. Veuillez utiliser le brouillon Outlook (.eml).',
  },

  viewer: {
    title: 'Aperçu avant impression',
    print: 'Imprimer / Enregistrer en PDF',
    copy: 'Copier dans le presse-papiers',
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = {
  sameAsGerman: { en: [], fr: [] },
  placeholders: [],
  // Wahrheitswerte und Zahlen bestimmen hier nur, welche Satzteile und Wortformen erscheinen; die Zahlen im Aufruf sind verschieden,
  // damit der Test jede einzelne im Text findet.
  samples: {
    'notices.openedCarveOut': {
      args: ['S1', 31, 32, 33, 34, 35, true],
      placeholders: ['S1', '31', '32', '33', '34', '35'],
    },
    'notices.csvSaved': { args: ['S1', 31, true], placeholders: ['S1', '31'] },
    'notices.carveOutSaved': { args: ['S1', 31, 32, true, 33, 34], placeholders: ['S1', '31', '32', '33', '34'] },
    'notices.buyerCreated': { args: [31, 32, 33, 34, 35], placeholders: ['31', '32', '33', '34', '35'] },
    'notices.tomSeeded': { args: [31, 32], placeholders: ['31', '32'] },
    'confirms.replaceReturn': { args: [true], placeholders: [] },
    'confirms.copyIstToSoll': { args: [true, true], placeholders: [] },
    'confirms.adoptSoll': { args: [true, true, true, true], placeholders: [] },
    'confirms.applyTom': { args: [true], placeholders: [] },
    // Das Deutsche zeigt nur die Meldung; der einleitende Satz steht nur in den Übersetzungen
    'errors.withOriginal': { args: ['S1', 'S2'], placeholders: ['S2'] },
  },
}
