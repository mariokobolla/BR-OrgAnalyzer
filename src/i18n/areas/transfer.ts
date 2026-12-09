import type { Locale } from '../locale.ts'
import type { AreaExemptions } from './types.ts'

/**
 * CarveOutDialog, MergeDialog, SplitDialog und PptxDesignDialog sowie die Meldungen aus carveOut.ts und xmlMerge.ts, die diese
 * Dialoge anzeigen.
 *
 * Die deutschen Texte sind die bisherigen Wortlaute Zeichen für Zeichen: Tests, Beschlussvorlagen und der Vergleich mit dem
 * Stand vor der Übersetzung hängen daran. Gesetzesverweise bleiben deutsch („§ 613a BGB“); Pluralformen und Satzbau regelt jede
 * Sprache selbst, deshalb sind Texte mit Zahlen Funktionen. Dateinamen, Namen und eingegebene Inhalte werden nie übersetzt.
 *
 * Aufbau: `carveOut`, `split`, `merge` und `design` sind die Dialoge; `carveOutNotes` und `mergeMessages` sind die Meldungen der
 * Hilfsfunktionen (`utils/carveOut.ts`, `utils/xmlMerge.ts`), die je nach Sprache (`locale`) in den Dialogen und in der Meldung
 * nach dem Export erscheinen. `design.errors` enthält die Fehlermeldungen des Vorlagen-Lesers (`utils/zipRead.ts`,
 * `utils/pptxTheme.ts`): Die Fehler tragen nur eine Kennung samt Angaben, ihre deutsche Meldung entsteht aus diesen Texten.
 */
export const de = {
  /** CarveOutDialog: „Gestrichene / Übergangs-Stellen exportieren (Neuer AG)“ */
  carveOut: {
    title: 'Gestrichene / Übergangs-Stellen exportieren (Neuer AG)',
    intro:
      'Erzeugt einen eigenen Datenstand für den neuen Arbeitgeber (Betriebsübergang § 613a BGB, Übergangsmandat § 21a BetrVG): ' +
      'Es gibt dort noch kein IST; das SOLL besteht aus den im SOLL entfallenen Stellen des IST, die übergehen, mit ihrer ' +
      'Unterstellung. Der aktuelle Stand bleibt unverändert.',
    occupancyLegend: 'Besetzung der übertragenen Stellen',
    /** Bezeichnung und Erläuterung je Variante; dieselben Wortlaute wie `CARVE_OUT_OCCUPANCY_MODES` in utils/carveOut.ts */
    occupancy: {
      vacantWithSuggestion: {
        label: 'Vakant mit Besetzungsvorschlag (Standard für das Übergangsmandat)',
        hint:
          'Die Stellen gehen als formale Vakanzen über (Ausschreibung § 93 BetrVG prüfen). Die bisherigen Personen stehen ' +
          'als Besetzungsvorschlag (§ 613a-Zuordnung) daran und lassen sich mit „Vorschlag übernehmen“ besetzen.',
      },
      assigned: {
        label: 'Direkt besetzt (§ 613a-Übergang)',
        hint:
          'Die Stellen gehen mit den Personen über, einschließlich Personalnummer und Teilzeitanteil. Beim neuen ' +
          'Arbeitgeber erscheinen sie als Einstellungen/Zugänge (§ 99 BetrVG).',
      },
      vacantClean: {
        label: 'Nur unbesetzte Planstellen (ohne Namen, für freie Ausschreibung)',
        hint: 'Die Stellen gehen ohne Namen und ohne Vorschlag über; Personen werden nicht übernommen.',
      },
    },
    scopeLegend: 'Welche Personen kommen in Frage?',
    /** Bezeichnung und Erläuterung je Auswahl; dieselben Wortlaute wie `CARVE_OUT_POOL_SCOPES` in utils/carveOut.ts */
    scope: {
      transferPool: {
        label: 'Pool 2 (Übergang § 613a BGB)',
        hint: 'Nur Personen, für die der Übergang vorgesehen ist (Standard).',
      },
      allPools: {
        label: 'Pool 1 und Pool 2',
        hint: 'Auch Personen ohne Stelle in Pool 1 stehen zur Auswahl; wer widersprochen hat, bleibt beim Alt-Arbeitgeber.',
      },
      none: {
        label: 'Keine Pool-Personen (bisherige Stelleninhaber)',
        hint: 'Statt der Pools gelten die bisherigen Inhaber der übertragenen Stellen im IST, soweit sie im SOLL keine Stelle haben.',
      },
    },
    scopeNote:
      'Personen mit Widerspruch (§ 613a Abs. 6 BGB) bleiben immer beim Alt-Arbeitgeber. Wer keiner Stelle eindeutig ' +
      'zugeordnet werden kann, liegt im Pool 2 des neuen Arbeitgebers.',
    includeCut: {
      label: 'Auch gestrichene Stellen (Netto-Abbau) übernehmen',
      hint:
        'Ohne Haken gehen nur die übergehenden Stellen über: Stellen mit einer Person in Pool 2, mit gewählter ' +
        'Zielstelle oder im Übergangsvolumen eines Funktionsblocks.',
    },
    includeTom: {
      label: 'Ziel-TOM erzeugen',
      hint:
        'Das Übergangsvolumen (FTE) der Funktionsblöcke steht beim neuen Arbeitgeber als geplanter Aufbau; das IST ' +
        'ist 0.',
    },
    /** Der Wortlaut vor „vermerken“ ist `TRANSITION_MANDATE_LABEL` aus der Beschlussvorlage */
    transitionMandate: {
      label: 'Übergangsmandat (§ 21a BetrVG, bis 6 Monate) vermerken',
      hint: 'Der Vermerk steht in den Sitzungsdaten und in der Beschlussvorlage.',
    },
    preview: {
      label: 'Vorschau des Übergangs-Exports',
      heading: 'Vorschau',
      /** Wenn der Export aus einem anderen Grund als einem Fehler mit Meldung nicht vorbereitet werden konnte */
      failed: 'Der Export konnte nicht vorbereitet werden.',
      /** Die Teile der Zusammenfassung folgen aufeinander; das Satzende („.“) setzt der Dialog */
      transferred: (positions: number, fte: string) =>
        `${positions} ${positions === 1 ? 'Stelle' : 'Stellen'} (${fte} FTE) werden übertragen`,
      placedAssigned: (positions: number, persons: number) =>
        `, davon ${positions} ${positions === 1 ? 'Stelle' : 'Stellen'} direkt besetzt (${persons} ${persons === 1 ? 'Person' : 'Personen'})`,
      placedSuggested: (positions: number, persons: number) =>
        `, davon ${positions} ${positions === 1 ? 'Stelle' : 'Stellen'} mit Besetzungsvorschlag (${persons} ${persons === 1 ? 'Person' : 'Personen'})`,
      poolPersons: (persons: number) => `; ${persons} ${persons === 1 ? 'Person' : 'Personen'} ohne Stelle im Pool 2`,
      targetTom: (blocks: number) => `; Ziel-TOM mit ${blocks} ${blocks === 1 ? 'Funktionsblock' : 'Funktionsblöcken'}`,
      /** Der Dateiname ist ein Name und bleibt deutsch (`carveOutFileName`) */
      fileLine: (fileName: string) => `Dateiname: ${fileName} · Beim Öffnen entsteht ein neues Projekt mit leerem IST.`,
    },
    nothingToTransfer: 'Es gibt nichts zu übertragen: siehe Hinweise in der Vorschau',
    save: 'Übergangs-XML speichern',
    /**
     * Anlass „Käufer-Niederlassung ableiten“ (Cockpit): derselbe Dialog legt statt einer Datei die Käufer-Niederlassung als
     * zweiten Datenstand im Projekt an. Überschrift, Erläuterung, Hinweis unter der Vorschau und Bestätigung ersetzen die des Exports.
     */
    buyer: {
      title: 'Käufer-Niederlassung aus dem Plan der Bank SE ableiten',
      intro:
        'Leitet die Käufer-Niederlassung als eigenen Datenstand aus dem Plan der Bank SE ab (Betriebsübergang § 613a BGB, ' +
        'Übergangsmandat § 21a BetrVG): Es gibt dort noch kein IST; das SOLL besteht aus den im SOLL der Bank SE entfallenen ' +
        'Stellen des IST, die übergehen, mit ihrer Unterstellung. Die Bank SE bleibt unverändert; die Käufer-Niederlassung ' +
        'lässt sich danach frei bearbeiten.',
      previewLabel: 'Vorschau der Käufer-Niederlassung',
      note: 'Die Käufer-Niederlassung entsteht als zweiter Datenstand im Projekt; eine vorhandene wird nach Rückfrage ersetzt.',
      save: 'Käufer-Niederlassung ableiten',
    },
  },

  /** SplitDialog: „Nach Bereichen/Abteilungen zerlegen“ */
  split: {
    title: 'Nach Bereichen/Abteilungen zerlegen',
    nothingToSplit:
      'Es gibt keine Stelle mit Unterstellten: Es lässt sich nichts zerlegen. Einen einzelnen Teilbaum speichert ' +
      '„Fokus-Teilbaum speichern“.',
    intro:
      'Je gewähltem Teilbaum entsteht eine Teil-XML-Datei mit IST, SOLL, den zugehörigen Funktionsblöcken und den ' +
      'Personen im Pool. Der Gesamtstand bleibt unverändert; die Teile lassen sich später mit „Teil-XML ' +
      'zusammenführen“ wieder einfügen.',
    levelLabel: 'Ebene im Organigramm',
    levelOption: (level: number, size: number) => `Ebene ${level} – ${size} ${size === 1 ? 'Teilbaum' : 'Teilbäume'}`,
    topLevelOption: (level: number, size: number) =>
      `Ebene ${level} (oberste Ebene) – ${size} ${size === 1 ? 'Teilbaum' : 'Teilbäume'}`,
    levelHint: 'Stellen oberhalb der gewählten Ebene gehören zu keinem Teilstand und bleiben im Gesamtstand.',
    subtrees: (selected: number, total: number) => `Teilbäume (${selected} von ${total} gewählt)`,
    selectAll: 'Alle wählen',
    selectNone: 'Keinen wählen',
    /** Einzelheiten eines Teilbaums: Das Deutsche nennt die Einheit immer in der Mehrzahl (auch bei einer Stelle). */
    positionsInTarget: (target: number, current: number) =>
      `${target} Stellen im SOLL${target === current ? '' : ` (IST: ${current})`}`,
    blocks: (count: number) => `${count} Funktionsblöcke`,
    inPool: (count: number) => `${count} im Pool`,
    fileHint:
      'Der Dateiname lautet „BR-OrgBoard_Teil_<Abteilung>_<Datum>.xml“. Der Browser lädt mehrere Dateien nacheinander ' +
      'herunter und fragt eventuell einmalig, ob das erlaubt ist.',
    save: (count: number) => (count === 1 ? '1 Teil-XML speichern' : `${count} Teil-XML speichern`),
  },

  /** MergeDialog: „Teil-XML zusammenführen (Merge)“ */
  merge: {
    title: 'Teil-XML zusammenführen (Merge)',
    intro:
      'Jeder Teilstand ersetzt den Teilbaum seiner Wurzel im aktuellen Stand; andere Abteilungen bleiben unberührt. ' +
      'Übernommen wird erst mit „Zusammenführen“; „Rückgängig“ nimmt es in einem Schritt zurück.',
    files: (used: number, readable: number) => `Dateien (${used} von ${readable} lesbaren gewählt)`,
    options: {
      legend: 'Optionen',
      updateIst: {
        label: 'Auch das IST der Teilbäume ersetzen',
        hint:
          'Standard: Nur das SOLL (die Planung) wird ersetzt, das IST bleibt. Ein neuer Teilbaum bringt sein IST immer ' +
          'mit.',
      },
      renumber: {
        label: 'Kollidierende neue Stellen-Kennungen automatisch neu vergeben',
        hint:
          'Teilstände zählen neue Kennungen oft unabhängig voneinander weiter, so dass dieselbe Kennung zweimal ' +
          'entsteht. Ohne diese Option gilt das als Fehler.',
      },
      missingAnchor: {
        label: 'Fehlende Führungskraft im aktuellen Stand',
        question: 'Fehlt die Führungskraft eines neuen Teilbaums im aktuellen Stand (z. B. gelöscht):',
        root: 'Teilbaum auf oberster Ebene einhängen (mit Warnung)',
        skip: 'Teilbaum überspringen',
      },
    },
    /** Die Zustandsmeldung beginnt mit einem fett gesetzten Satzanfang (`…Lead`) und einer Fortsetzung */
    status: {
      noFile: 'Es ist keine Datei gewählt.',
      readyLead: 'Bereit zum Zusammenführen:',
      ready: (partials: number, positions: string) =>
        `${partials} ${partials === 1 ? 'Teilstand' : 'Teilstände'}. SOLL: ${positions}.`,
      blockedLead: 'Das Zusammenführen ist nicht möglich:',
      blocked: (errors: number) =>
        `${errors} Fehler, siehe unten. Die Dateien oder Optionen anpassen, bis kein Fehler mehr bleibt.`,
      nothingLead: 'Es gibt nichts zu übernehmen:',
      nothing: 'Alle gewählten Teilstände werden übersprungen.',
    },
    /** Überschriften der Meldungsgruppen (die Anzahl steht dahinter) */
    groups: {
      error: 'Fehler: So lässt sich nicht zusammenführen',
      warning: 'Warnungen',
      info: 'Hinweise',
    },
    /** Was mit einem Teilstand geschieht (`MergeItem`) */
    item: {
      replace: (label: string) => `Ersetzt den Teilbaum ${label}`,
      replaceUnder: (label: string, parentId: string) => `Ersetzt den Teilbaum ${label} (unter ${parentId})`,
      addTop: (label: string) => `Hängt den neuen Teilbaum ${label} auf oberster Ebene ein`,
      addUnder: (label: string, parentId: string) => `Hängt den neuen Teilbaum ${label} unter ${parentId} ein`,
      remove: (label: string) => `Entfernt den Teilbaum ${label}`,
      skipped: 'Wird nicht übernommen',
      positions: (replaced: number, changed: number, added: number, removed: number) =>
        `${replaced} Stellen übernommen (davon ${changed} geändert), ${added} neu, ${removed} entfallen`,
      targetAndCurrent: (target: string, current: string) => `SOLL: ${target} · IST: ${current}`,
      currentUnchanged: 'bleibt unverändert',
      blocksAndPool: (replaced: number, added: number, removed: number, poolAdded: number, poolRemoved: number) =>
        `Funktionsblöcke: ${replaced} ersetzt, ${added} neu, ${removed} entfallen · Pool: ${poolAdded} hinzu, ${poolRemoved} entfallen`,
      renumbered: (pairs: string) => `Neu vergebene Stellen-Kennungen: ${pairs}`,
    },
    submit: 'Zusammenführen',
  },

  /** PptxDesignDialog: „PowerPoint-Design aus Vorlage“ samt den Fehlermeldungen des Vorlagen-Lesers (`errors`) */
  design: {
    title: 'PowerPoint-Design aus Vorlage',
    intro:
      'Liest eine lokale PowerPoint-Vorlage und übernimmt Schrift, Farben und den sicheren Bereich für das Organigramm in die ' +
      'PowerPoint-Exporte. Logo, Master und Texte der Vorlage kommen nicht in die Datei; die Signalfarben der Prüfpunkte ' +
      '(§ 99, § 93, OBS) bleiben in jedem Design gleich.',
    privacy:
      'Die Vorlage wird nur auf diesem Rechner im Browser gelesen, nicht hochgeladen und nicht gespeichert. Gelesen werden ' +
      'ausschließlich Foliengröße, Schriften, Farben und die Lage der Platzhalter – keine Bilder, keine Texte, keine ' +
      'Dokumenteigenschaften und keine Vertraulichkeitskennzeichnungen.',
    choose: 'Vorlage oder Profil wählen …',
    chooseLabel: 'PowerPoint-Vorlage (.potx, .pptx) oder Design-Profil (.json) wählen',
    chooseHint:
      'Vorlage: .potx, .potm, .pptx, .pptm · Profil: .json (zuvor mit „Profil sichern“ gespeichert; lädt sofort, die Vorlage muss ' +
      'dafür nicht erreichbar sein)',
    reading:
      'Vorlage wird gelesen … Liegt die Datei im Netzlaufwerk, kann das erste Öffnen durch das Betriebssystem über eine Minute ' +
      'dauern; das Lesen selbst braucht nur wenige Sekunden.',
    tooLarge: 'Die Datei ist zu groß für ein Design-Profil.',
    notJson: 'Die Datei ist kein gültiges Design-Profil (kein lesbares JSON).',
    standardDesign: 'Zurzeit gilt der Standardentwurf (Calibri, Blau). Wählen Sie eine Vorlage, um ihr Design zu übernehmen.',
    summary: {
      detected: 'Erkanntes Design',
      active: 'Aktives Design',
      neutral: '(neutrale Zusammenfassung)',
      slideSize: 'Foliengröße',
      font: 'Schrift',
      colors: 'Farben',
      safeArea: 'Sicherer Bereich',
    },
    /** Maße in Zoll; die Zahlen sind schon in der Schreibweise der Sprache formatiert */
    slideSize: (width: string, height: string) => `${width} × ${height} Zoll`,
    slideSizeDiffers: (width: string, height: string) =>
      `Das Format weicht vom Export (${width} × ${height} Zoll) ab: Die Maße werden proportional umgerechnet.`,
    headingFont: (font: string) => `(Überschrift: ${font})`,
    exportFont: 'Im Export:',
    widthAllowance: '(Textbreite 10 % über Calibri berücksichtigt)',
    fontSubstituted:
      'Für diese Schrift sind keine Textbreiten hinterlegt; der Export nimmt Calibri, damit nichts aus den Kacheln läuft.',
    paletteLabel: 'Farbpalette des Designs',
    primaryLabel: 'Hauptfarbe',
    primary: 'Hauptfarbe für Titel und Tabellenkopf:',
    /** Farben des Designs (Rollen des Farbschemas der Vorlage) in der Reihenfolge der Anzeige */
    colorNames: {
      dk1: 'Dunkel 1',
      dk2: 'Dunkel 2',
      lt2: 'Hell 2',
      accent1: 'Akzent 1',
      accent2: 'Akzent 2',
      accent3: 'Akzent 3',
      accent4: 'Akzent 4',
      accent5: 'Akzent 5',
      accent6: 'Akzent 6',
    },
    noLayout: (width: string, height: string) =>
      `Die Vorlage bietet kein Layout mit genug freier Fläche (mindestens ${width} × ${height} Zoll ohne Dekoration). ` +
      'Schrift und Farben werden übernommen; die Seitenaufteilung bleibt wie bisher.',
    layoutLabel: 'Layout der Vorlage (nur Layouts ohne Dekoration im Inhaltsbereich)',
    layoutOption: (name: string, width: string, height: string) => `${name} – ${width} × ${height} Zoll`,
    /** Die Kachelhöhe liegt immer unter einem Zoll (0,6 bis 0,76): Im Französischen steht dann „pouce“ im Singular. */
    layoutDetail: (left: string, top: string, width: string, height: string, tile: string, levels: number) =>
      `Fläche: links ${left}, oben ${top}, ${width} × ${height} Zoll · Kacheln ${tile} Zoll hoch, ` +
      `${levels} ${levels === 1 ? 'Ebene' : 'Ebenen'} je Folie · Fläche und Kopfzeile sind frei von Dekoration und rechtem ` +
      'Randstreifen der Vorlage; Legende und Fußzeile stehen darunter am unteren Folienrand (diese Zone prüft die App nicht ' +
      'gesondert).',
    masters: (count: number) => `Die Vorlage enthält ${count} Folienmaster; gelesen wurde der erste.`,
    remember: {
      label: 'Im Browser merken',
      hint:
        'Speichert nur dieses bereinigte Profil (Schrift, Farben, Maße, Layout-Namen) in diesem Browser, nie die Vorlage. Ohne ' +
        'Haken gilt das Design bis zum Neuladen der Seite.',
    },
    reset: 'Standardentwurf (Profil zurücksetzen)',
    saveProfile: 'Profil sichern (.json)',
    saveProfileTitle: (fileName: string) => `Speichert das bereinigte Profil als ${fileName}`,
    apply: 'Design übernehmen',
    /**
     * Fehlermeldungen des Vorlagen-Lesers. Die Schlüssel von `zip`, `template` und `profile` sind die Kennungen (`code`) der
     * Fehler in `utils/zipRead.ts` und `utils/pptxTheme.ts`; die Parameter der Funktionen sind die Angaben (`params`) der
     * Fehler. Die deutsche Meldung (`error.message`) wird aus diesen Texten gebildet, jede andere Sprache liest sie hier.
     */
    errors: {
      /** Fehler ohne Kennung (eine unerwartete Ausnahme) */
      unknown: 'Die Datei konnte nicht gelesen werden.',
      /** Das ZIP-Archiv der Datei lässt sich nicht lesen (`ZipReadError`) */
      zip: {
        unreadable: 'Die Datei lässt sich nicht lesen (Zugriff verweigert oder Datei verschwunden).',
        noStream:
          'Dieser Browser kann die Datei nicht entpacken (DecompressionStream fehlt). Bitte einen aktuellen Browser verwenden.',
        partLarger: 'Ein Teil der Datei ist größer als angegeben: Die Datei ist beschädigt oder manipuliert.',
        broken: 'Die Datei ist beschädigt: Das ZIP-Archiv lässt sich nicht lesen.',
        notZip: 'Die Datei ist kein ZIP-Archiv und damit keine PowerPoint-Datei (.potx, .pptx).',
        zip64: 'Die Datei ist zu groß (ZIP64) und wird nicht unterstützt.',
        tooManyParts: 'Die Datei enthält unplausibel viele Teile und wird nicht gelesen.',
        directoryTooLarge: 'Das Inhaltsverzeichnis der Datei ist unplausibel groß.',
        encrypted: 'Die Datei ist verschlüsselt (Kennwortschutz) und lässt sich nicht lesen.',
        /** Kennung des Komprimierungsverfahrens im ZIP-Archiv */
        compression: (method: number) => `Die Datei verwendet ein nicht unterstütztes Komprimierungsverfahren (${method}).`,
        /** Name des Teils im ZIP-Archiv */
        partTooLarge: (name: string) => `Ein Teil der Datei ist unplausibel groß (${name}).`,
        tooMuchData: 'Die Datei enthält zu viele Daten für diese Auswertung.',
      },
      /**
       * Die PowerPoint-Vorlage ist nicht brauchbar (`DesignProfileError`). Bei `forbiddenXml`, `damaged` und `partMissing`
       * ist `part` die Bezeichnung aus `parts` bzw. `missingParts` (mit Artikel); die Sätze stehen so, dass jede
       * Bezeichnung passt (Objekt bzw. Ortsangabe, kein Verb, das sich nach ihr richten müsste).
       */
      template: {
        forbiddenXml: (part: string) => `Die Vorlage ist nicht lesbar: ${part} enthält unzulässiges XML.`,
        damaged: (part: string) => `Die Vorlage ist beschädigt: ${part} lässt sich nicht lesen.`,
        partMissing: (part: string) => `Die Datei ist keine brauchbare PowerPoint-Vorlage: ${part} fehlt.`,
        tooComplex: 'Die Vorlage ist zu komplex (zu viele Formen in einem Master oder Layout).',
        noColorScheme: 'Die Vorlage enthält kein Farbschema (Theme).',
        noSlideSize: 'Die Vorlage nennt keine brauchbare Foliengröße.',
        noMaster: 'Die Vorlage enthält keinen Folienmaster.',
        masterWithoutTheme: 'Der Folienmaster der Vorlage hat kein Theme.',
        /** Teile der Vorlage, deren XML unzulässig oder beschädigt ist */
        parts: {
          relationshipsFile: 'eine Beziehungsdatei',
          packageRelationships: 'die Beziehungen des Pakets',
          presentation: 'die Präsentation',
          master: 'der Folienmaster',
          theme: 'das Theme',
          layout: 'ein Layout',
        },
        /** Teile, die in der Datei fehlen */
        missingParts: {
          presentation: 'die Präsentation (presentation.xml)',
          master: 'der Folienmaster',
          theme: 'das Theme',
        },
      },
      /** Ein gespeichertes Design-Profil ist ungültig (`parseDesignProfile`); `layout` zählt die Layouts der Datei ab 1 */
      profile: {
        notProfile: 'Das Design-Profil ist ungültig: es ist kein Design-Profil von BR-OrgBoard.',
        version: 'Das Design-Profil ist ungültig: die Version des Profils wird nicht unterstützt.',
        profileMissing: 'Das Design-Profil ist ungültig: das Profil fehlt.',
        slideMissing: 'Das Design-Profil ist ungültig: die Foliengröße fehlt.',
        slideRange: 'Das Design-Profil ist ungültig: die Foliengröße liegt außerhalb des zulässigen Bereichs.',
        fontsMissing: 'Das Design-Profil ist ungültig: die Schriften fehlt.',
        colorsMissing: 'Das Design-Profil ist ungültig: die Farben fehlt.',
        /** Rolle der Farbe im Farbschema („accent1“, „dk2“ …) */
        colorNotHex: (role: string) => `Das Design-Profil ist ungültig: die Farbe ${role} ist kein Hex-Code.`,
        layoutsInvalid: 'Das Design-Profil ist ungültig: die Layouts fehlen oder sind zu zahlreich.',
        layoutMissing: (layout: number) => `Das Design-Profil ist ungültig: Layout ${layout} fehlt.`,
        areaMissing: (layout: number) => `Das Design-Profil ist ungültig: die Fläche von Layout ${layout} fehlt.`,
        areaXRange: (layout: number) =>
          `Das Design-Profil ist ungültig: die Fläche von Layout ${layout} (x) liegt außerhalb des zulässigen Bereichs.`,
        areaYRange: (layout: number) =>
          `Das Design-Profil ist ungültig: die Fläche von Layout ${layout} (y) liegt außerhalb des zulässigen Bereichs.`,
        areaWidthRange: (layout: number) =>
          `Das Design-Profil ist ungültig: die Fläche von Layout ${layout} (Breite) liegt außerhalb des zulässigen Bereichs.`,
        areaHeightRange: (layout: number) =>
          `Das Design-Profil ist ungültig: die Fläche von Layout ${layout} (Höhe) liegt außerhalb des zulässigen Bereichs.`,
        areaBeyondSlide: (layout: number) => `Das Design-Profil ist ungültig: die Fläche von Layout ${layout} ragt über die Folie.`,
        headerRange: (layout: number) =>
          `Das Design-Profil ist ungültig: die Kopfzeile von Layout ${layout} liegt außerhalb des zulässigen Bereichs.`,
        selectedRange: 'Das Design-Profil ist ungültig: das gewählte Layout liegt außerhalb des zulässigen Bereichs.',
        selectedMismatch: 'Das Design-Profil ist ungültig: das gewählte Layout passt nicht zur Liste.',
        sourceMissing: 'Das Design-Profil ist ungültig: die Angaben zur Vorlage fehlt.',
        mastersRange: 'Das Design-Profil ist ungültig: die Zahl der Master liegt außerhalb des zulässigen Bereichs.',
        layoutCountRange: 'Das Design-Profil ist ungültig: die Zahl der Layouts liegt außerhalb des zulässigen Bereichs.',
      },
    },
  },

  /** Hinweise des Übergangs-Exports (`extractCarveOutState` in utils/carveOut.ts) */
  carveOutNotes: {
    nothingRemoved:
      'Im SOLL ist keine Stelle des IST entfallen: Es gibt nichts zu übertragen. Im TOM-Designer „In SOLL-Organisation & ' +
      'Pool überführen“ ausführen oder Stellen im SOLL streichen.',
    notAssigned: (removed: number) =>
      `Keine der ${removed} ${removed === 1 ? 'Stelle' : 'Stellen'}, die im SOLL entfallen, ist dem Übergang zugeordnet (Person in Pool 2, ` +
      'Zielstelle oder Übergangsvolumen im TOM). Personen in Pool 2 verschieben oder „Auch gestrichene Stellen ' +
      'übernehmen“ wählen.',
    objectors: (count: number) =>
      count === 1
        ? '1 Person mit Widerspruch (§ 613a Abs. 6 BGB) wird nicht übernommen: Die Person bleibt beim Alt-Arbeitgeber (Pool 1).'
        : `${count} Personen mit Widerspruch (§ 613a Abs. 6 BGB) werden nicht übernommen: ` +
          'Sie bleiben beim Alt-Arbeitgeber (Pool 1).',
    withoutNames: (count: number) =>
      `Ohne Namen exportiert: ${count} ${count === 1 ? 'Person' : 'Personen'} aus der Alt-Organisation bleiben unberücksichtigt.`,
    capped: (names: string) => `Der Anteil von ${names} ist auf die Kapazität der Stelle begrenzt.`,
    lostTargets: (count: number) =>
      `Die Zielstelle von ${count} ${count === 1 ? 'Person' : 'Personen'} in Pool 2 ist keine übertragene Stelle (sie besteht im SOLL ` +
      'fort oder wurde nicht übernommen): Die Zuordnung steht aus.',
    unassigned: (count: number) =>
      `${count} ${count === 1 ? 'Person' : 'Personen'} konnte${count === 1 ? '' : 'n'} keiner Stelle eindeutig zugeordnet werden ` +
      'und liegt im Pool 2 des neuen Arbeitgebers; die Zuordnung steht aus.',
    noTom: 'Es ist kein Ziel-TOM entstanden: Weder Übergangsvolumen im TOM noch übertragene Stellen.',
    /** Die Volumen sind schon als Stellenanteil (FTE) formatiert */
    volumeDiffers: (planned: string, positions: string) =>
      `Das Übergangsvolumen im TOM (${planned} FTE) weicht vom Volumen der übertragenen Stellen ` +
      `(${positions} FTE) ab: Das TOM und die Stellen bitte abgleichen.`,
  },

  /** Meldungen des Zerlegens und Zusammenführens (`utils/xmlMerge.ts`) */
  mergeMessages: {
    /** Bezeichnung eines Teil-XML ohne Dateinamen: „Teil-XML 1“, „Teil-XML 2“ … */
    partialLabel: (index: number) => `Teil-XML ${index}`,
    /** Herkunft einer Stelle, die nicht aus einem Teilstand stammt (Gesamtstand) */
    master: 'Master',
    /** Ersatz für eine fehlende Bezeichnung der Wurzel eines Teilstands bzw. einer Stelle in der Liste der Teilbäume */
    subtree: 'Teilbaum',
    position: 'Stelle',
    /** Die beiden Bäume in den Meldungen */
    treeNames: { soll: 'SOLL', ist: 'IST' },
    /** Hinweise beim Herausschneiden eines Teilstands */
    partialNotes: {
      notInSoll: (rootId: string) =>
        `Die Stelle „${rootId}“ gibt es im SOLL nicht (nur im IST): Der SOLL-Teil des Teilstands ist leer.`,
      notInIst: (rootId: string) =>
        `Die Stelle „${rootId}“ gibt es im IST nicht (neue Stelle im SOLL): Der IST-Teil des Teilstands ist leer.`,
      capabilityBeyond: (name: string, id: string) =>
        `Der Funktionsblock „${name}“ (${id}) reicht über den Ausschnitt hinaus und bleibt im Gesamtstand.`,
    },
    /** Konflikte beim Zusammenführen (`MergeConflict.message`); `label` ist der Dateiname bzw. „Teil-XML n“ */
    conflicts: {
      carveOutFile: (label: string) =>
        `${label} ist ein Übergangs-Export für einen neuen Arbeitgeber (scope „carveout“), kein Teilstand dieses ` +
        'Gesamtstands: Er hat kein IST und andere Stellen. „XML öffnen“ lädt ihn als eigenes Projekt.',
      notPartial: (label: string) =>
        `${label} ist kein Teilstand (die Angabe „scope“ fehlt oder gilt für den Gesamtstand). Gesamtstände lädt ` +
        '„XML öffnen“; zum Zusammenführen taugen nur Dateien aus „Teil-XML exportieren“ bzw. „Nach Bereichen zerlegen“.',
      idsClash: (label: string, ids: string) =>
        `${label}: Die Stellen-Kennungen ${ids} sind im Master schon für andere Stellen vergeben. ` +
        'Mit „Kollidierende Kennungen neu vergeben“ werden sie automatisch ersetzt.',
      idsReassigned: (label: string, count: number, examples: string) =>
        `${label}: ${count} neue ${count === 1 ? 'Stellen-Kennung war' : 'Stellen-Kennungen waren'} im Master schon ` +
        `vergeben und ${count === 1 ? 'wurde' : 'wurden'} neu vergeben (${examples}).`,
      overlap: (left: string, leftRoot: string, right: string, rightRoot: string) =>
        `${left} (${leftRoot}) und ${right} (${rightRoot}) überschneiden sich: Ein Teilbaum ` +
        'liegt im anderen. Bitte nur einen von beiden übernehmen.',
      empty: (label: string, rootId: string) =>
        `${label} enthält keine Stellen, und den Teilbaum „${rootId}“ gibt es im Master nicht: Es gibt nichts zu übernehmen.`,
      /** Wo die Wurzel hängt: `placeTop` oder `placeUnder` */
      anchorDiffers: (label: string, rootId: string, masterPlace: string, partialPlace: string) =>
        `${label}: Im Master hängt „${rootId}“ ${masterPlace}, im ` +
        `Teilstand ${partialPlace}. Der Master behält seine Führungskraft.`,
      placeTop: 'auf oberster Ebene',
      placeUnder: (id: string) => `unter „${id}“`,
      subtreeRemoved: (label: string, rootId: string) =>
        `${label} enthält die Wurzel „${rootId}“ im SOLL nicht mehr: Der Teilbaum entfällt im Master.`,
      /** `tree` ist der Name des Baums (`treeNames`); die Meldung „fehlender Anker“ besteht aus zwei Sätzen (Stand und Folge) */
      anchorMissing: (label: string, anchor: string, tree: string) =>
        `${label}: Die Führungskraft „${anchor}“ gibt es im ${tree} des Masters nicht (mehr).`,
      anchorMissingSkipped: (rootId: string, tree: string) => `Der Teilbaum „${rootId}“ wird im ${tree} übersprungen.`,
      anchorMissingAtTop: (rootId: string) => `Der Teilbaum „${rootId}“ hängt stattdessen auf oberster Ebene.`,
      repeatedIds: (tree: string, ids: string) =>
        `Im ${tree} kommen Stellen-Kennungen mehrfach vor: ${ids}. Die Teilbäume überschneiden sich oder enthalten dieselben Stellen.`,
      personnelNumberTwice: (number: string, tree: string, places: string) =>
        `Personalnummer „${number}“ ist im ${tree} mehrfach besetzt: ${places}.`,
      capabilityIdClash: (label: string, id: string) =>
        `${label}: Die Funktionsblock-Kennung „${id}“ ist im Master schon vergeben.`,
      /** Das Deutsche nennt bei Funktionsblöcken immer die Mehrzahl („1 Funktionsblock-Kennungen“) */
      capabilityIdsReassigned: (label: string, count: number, examples: string) =>
        `${label}: ${count} Funktionsblock-Kennungen waren im Master schon vergeben und wurden neu vergeben (${examples}).`,
      /** `count` bestimmt nur die Wortform (Einzahl / Mehrzahl) */
      poolDuplicate: (label: string, names: string, count: number) =>
        `${label}: ${names} ${count === 1 ? 'liegt' : 'liegen'} schon im Pool und wird nicht doppelt aufgenommen.`,
      structure: (tree: string, issue: string) => `Das zusammengeführte ${tree} ist nicht stimmig: ${issue}`,
      structureMore: (count: number) => `(+${count} weitere)`,
      /** `count` bestimmt nur die Wortform (Einzahl / Mehrzahl) */
      poolAndPosition: (names: string, count: number) =>
        `${names} ${count === 1 ? 'liegt' : 'liegen'} im Pool und ${count === 1 ? 'ist' : 'sind'} im Ergebnis zugleich auf einer Stelle besetzt: ` +
        `${count === 1 ? 'Der Pool-Eintrag entfällt' : 'Die Pool-Einträge entfallen'}.`,
    },
  },
}

export const en: typeof de = {
  carveOut: {
    title: 'Export removed / transferred positions (new employer)',
    intro:
      'Creates a separate data set for the new employer (transfer of undertaking, § 613a BGB; transitional mandate, § 21a BetrVG): ' +
      'it has no current state yet; the target state consists of the positions of the current state that are removed in the target ' +
      'state and that transfer, with their reporting lines. The current data set remains unchanged.',
    occupancyLegend: 'Staffing of the transferred positions',
    occupancy: {
      vacantWithSuggestion: {
        label: 'Vacant with staffing proposal (default for the transitional mandate)',
        hint:
          'The positions transfer as formal vacancies (check the internal posting, § 93 BetrVG). The previous position holders are ' +
          'attached as a staffing proposal (§ 613a assignment) and can be placed using “Accept proposal”.',
      },
      assigned: {
        label: 'Directly staffed (§ 613a transfer)',
        hint:
          'The positions transfer together with the persons, including personnel number and part-time share. At the new ' +
          'employer they appear as hirings/arrivals (§ 99 BetrVG).',
      },
      vacantClean: {
        label: 'Unfilled positions only (without names, for open advertisement)',
        hint: 'The positions transfer without names and without a proposal; persons are not taken over.',
      },
    },
    scopeLegend: 'Which persons are eligible?',
    scope: {
      transferPool: {
        label: 'Pool 2 (transfer § 613a BGB)',
        hint: 'Only persons for whom the transfer is planned (default).',
      },
      allPools: {
        label: 'Pool 1 and Pool 2',
        hint: 'Persons without a position in Pool 1 are also available for selection; anyone who has objected stays with the former employer.',
      },
      none: {
        label: 'No pool persons (previous position holders)',
        hint: 'Instead of the pools, the previous holders of the transferred positions in the current state apply, as long as they have no position in the target state.',
      },
    },
    scopeNote:
      'Persons with an objection (§ 613a para. 6 BGB) always stay with the former employer. Anyone who cannot be assigned ' +
      'unambiguously to a position is placed in Pool 2 of the new employer.',
    includeCut: {
      label: 'Also take over removed positions (net reduction)',
      hint:
        'Without a tick, only the positions that actually transfer are taken over: positions with a person in Pool 2, with a ' +
        'chosen target position or within the transfer volume of a functional block.',
    },
    includeTom: {
      label: 'Create target TOM',
      hint:
        'The transfer volume (FTE) of the functional blocks appears at the new employer as planned build-up; the current ' +
        'state is 0.',
    },
    transitionMandate: {
      label: 'Record the transitional mandate (§ 21a BetrVG, up to 6 months)',
      hint: 'The note appears in the meeting data and in the resolution template.',
    },
    preview: {
      label: 'Preview of the transition export',
      heading: 'Preview',
      failed: 'The export could not be prepared.',
      transferred: (positions: number, fte: string) =>
        `${positions} ${positions === 1 ? 'position' : 'positions'} (${fte} FTE) will be transferred`,
      placedAssigned: (positions: number, persons: number) =>
        `, of which ${positions} ${positions === 1 ? 'position' : 'positions'} directly staffed (${persons} ${persons === 1 ? 'person' : 'persons'})`,
      placedSuggested: (positions: number, persons: number) =>
        `, of which ${positions} ${positions === 1 ? 'position' : 'positions'} with a staffing proposal (${persons} ${persons === 1 ? 'person' : 'persons'})`,
      poolPersons: (persons: number) => `; ${persons} ${persons === 1 ? 'person' : 'persons'} without a position in Pool 2`,
      targetTom: (blocks: number) => `; target TOM with ${blocks} functional ${blocks === 1 ? 'block' : 'blocks'}`,
      fileLine: (fileName: string) => `File name: ${fileName} · Opening it creates a new project with an empty current state.`,
    },
    nothingToTransfer: 'There is nothing to transfer: see the notes in the preview',
    save: 'Save transition XML',
    buyer: {
      title: 'Derive the buyer branch from the plan of Bank SE',
      intro:
        'Derives the buyer branch as a separate data set from the plan of Bank SE (transfer of undertaking, § 613a BGB; ' +
        'transitional mandate, § 21a BetrVG): it has no current state yet; the target state consists of the positions of the ' +
        'current state that are removed in the target state of Bank SE and that transfer, with their reporting lines. Bank SE ' +
        'remains unchanged; the buyer branch can then be edited freely.',
      previewLabel: 'Preview of the buyer branch',
      note: 'The buyer branch is created as a second data set in the project; an existing one is replaced after confirmation.',
      save: 'Derive buyer branch',
    },
  },

  split: {
    title: 'Split by divisions/departments',
    nothingToSplit:
      'There is no position with subordinates: there is nothing to split. A single sub-tree is saved with “Save focus ' +
      'sub-tree”.',
    intro:
      'One partial XML file is created for each selected sub-tree, containing the current state, the target state, the related ' +
      'functional blocks and the persons in the pool. The complete state remains unchanged; the parts can later be merged back ' +
      'using “Merge partial XML”.',
    levelLabel: 'Level in the org chart',
    levelOption: (level: number, size: number) => `Level ${level} – ${size} ${size === 1 ? 'sub-tree' : 'sub-trees'}`,
    topLevelOption: (level: number, size: number) =>
      `Level ${level} (top level) – ${size} ${size === 1 ? 'sub-tree' : 'sub-trees'}`,
    levelHint: 'Positions above the selected level belong to no partial state and stay in the complete state.',
    subtrees: (selected: number, total: number) => `Sub-trees (${selected} of ${total} selected)`,
    selectAll: 'Select all',
    selectNone: 'Select none',
    positionsInTarget: (target: number, current: number) =>
      `${target} ${target === 1 ? 'position' : 'positions'} in the target state${target === current ? '' : ` (current: ${current})`}`,
    blocks: (count: number) => `${count} functional ${count === 1 ? 'block' : 'blocks'}`,
    inPool: (count: number) => `${count} in the pool`,
    fileHint:
      'The file name is “BR-OrgBoard_Teil_<department>_<date>.xml”. The browser downloads several files one after another and ' +
      'may ask once whether that is allowed.',
    save: (count: number) => (count === 1 ? 'Save 1 partial XML file' : `Save ${count} partial XML files`),
  },

  merge: {
    title: 'Merge partial XML',
    intro:
      'Each partial state replaces the sub-tree of its root in the current data set; other departments remain untouched. ' +
      'Nothing is applied until you choose “Merge”; “Undo” reverts it in a single step.',
    files: (used: number, readable: number) =>
      `Files (${used} of ${readable} readable ${readable === 1 ? 'file' : 'files'} selected)`,
    options: {
      legend: 'Options',
      updateIst: {
        label: 'Also replace the current state of the sub-trees',
        hint:
          'Default: only the target state (the planning) is replaced, the current state stays. A new sub-tree always brings its ' +
          'current state with it.',
      },
      renumber: {
        label: 'Automatically reassign colliding new position IDs',
        hint:
          'Partial states often keep counting new IDs independently of each other, so that the same ID arises twice. Without ' +
          'this option, that counts as an error.',
      },
      missingAnchor: {
        label: 'Missing manager in the current data set',
        question: 'If the manager of a new sub-tree is missing in the current data set (e.g. deleted):',
        root: 'Attach the sub-tree at the top level (with warning)',
        skip: 'Skip the sub-tree',
      },
    },
    status: {
      noFile: 'No file is selected.',
      readyLead: 'Ready to merge:',
      ready: (partials: number, positions: string) =>
        `${partials} partial ${partials === 1 ? 'state' : 'states'}. Target: ${positions}.`,
      blockedLead: 'Merging is not possible:',
      blocked: (errors: number) =>
        `${errors} ${errors === 1 ? 'error' : 'errors'}, see below. Adjust the files or options until no error remains.`,
      nothingLead: 'There is nothing to apply:',
      nothing: 'All selected partial states are skipped.',
    },
    groups: {
      error: 'Errors: merging is not possible this way',
      warning: 'Warnings',
      info: 'Notes',
    },
    item: {
      replace: (label: string) => `Replaces sub-tree ${label}`,
      replaceUnder: (label: string, parentId: string) => `Replaces sub-tree ${label} (under ${parentId})`,
      addTop: (label: string) => `Attaches the new sub-tree ${label} at the top level`,
      addUnder: (label: string, parentId: string) => `Attaches the new sub-tree ${label} under ${parentId}`,
      remove: (label: string) => `Removes sub-tree ${label}`,
      skipped: 'Will not be applied',
      positions: (replaced: number, changed: number, added: number, removed: number) =>
        `${replaced} ${replaced === 1 ? 'position' : 'positions'} carried over (${changed} of them changed), ${added} new, ${removed} removed`,
      targetAndCurrent: (target: string, current: string) => `Target: ${target} · Current: ${current}`,
      currentUnchanged: 'stays unchanged',
      blocksAndPool: (replaced: number, added: number, removed: number, poolAdded: number, poolRemoved: number) =>
        `Functional blocks: ${replaced} replaced, ${added} new, ${removed} removed · Pool: ${poolAdded} added, ${poolRemoved} removed`,
      renumbered: (pairs: string) => `Newly assigned position IDs: ${pairs}`,
    },
    submit: 'Merge',
  },

  design: {
    title: 'PowerPoint design from template',
    intro:
      'Reads a local PowerPoint template and applies its font, colours and the safe area for the org chart to the PowerPoint ' +
      'exports. The template’s logo, master and texts do not end up in the file; the signal colours of the review items ' +
      '(§ 99, § 93, OBS) stay the same in every design.',
    privacy:
      'The template is read only on this computer in the browser, not uploaded and not stored. Only the slide size, fonts, ' +
      'colours and the position of the placeholders are read – no images, no texts, no document properties and no ' +
      'confidentiality labels.',
    choose: 'Choose template or profile …',
    chooseLabel: 'Choose PowerPoint template (.potx, .pptx) or design profile (.json)',
    chooseHint:
      'Template: .potx, .potm, .pptx, .pptm · Profile: .json (previously saved with “Save profile”; loads immediately, the ' +
      'template does not need to be reachable)',
    reading:
      'Reading template … If the file is on a network drive, the first opening by the operating system can take more than a ' +
      'minute; the reading itself takes only a few seconds.',
    tooLarge: 'The file is too large for a design profile.',
    notJson: 'The file is not a valid design profile (not readable JSON).',
    standardDesign: 'The default design (Calibri, blue) currently applies. Choose a template to adopt its design.',
    summary: {
      detected: 'Detected design',
      active: 'Active design',
      neutral: '(neutral summary)',
      slideSize: 'Slide size',
      font: 'Font',
      colors: 'Colours',
      safeArea: 'Safe area',
    },
    slideSize: (width: string, height: string) => `${width} × ${height} inches`,
    slideSizeDiffers: (width: string, height: string) =>
      `The format differs from the export (${width} × ${height} inches): the dimensions are scaled proportionally.`,
    headingFont: (font: string) => `(heading: ${font})`,
    exportFont: 'In the export:',
    widthAllowance: '(text width 10% above Calibri taken into account)',
    fontSubstituted:
      'No text widths are stored for this font; the export uses Calibri so that nothing overflows the tiles.',
    paletteLabel: 'Colour palette of the design',
    primaryLabel: 'Main colour',
    primary: 'Main colour for title and table header:',
    colorNames: {
      dk1: 'Dark 1',
      dk2: 'Dark 2',
      lt2: 'Light 2',
      accent1: 'Accent 1',
      accent2: 'Accent 2',
      accent3: 'Accent 3',
      accent4: 'Accent 4',
      accent5: 'Accent 5',
      accent6: 'Accent 6',
    },
    noLayout: (width: string, height: string) =>
      `The template offers no layout with enough free space (at least ${width} × ${height} inches without decoration). ` +
      'Font and colours are adopted; the page layout stays as before.',
    layoutLabel: 'Template layout (only layouts without decoration in the content area)',
    layoutOption: (name: string, width: string, height: string) => `${name} – ${width} × ${height} inches`,
    layoutDetail: (left: string, top: string, width: string, height: string, tile: string, levels: number) =>
      `Area: left ${left}, top ${top}, ${width} × ${height} inches · tiles ${tile} inches high, ` +
      `${levels} ${levels === 1 ? 'level' : 'levels'} per slide · the area and header are free of decoration and of the ` +
      'template’s right-hand edge strip; legend and footer sit below it at the bottom edge of the slide (the app does not ' +
      'check this zone separately).',
    masters: (count: number) => `The template contains ${count} slide masters; the first one was read.`,
    remember: {
      label: 'Remember in this browser',
      hint:
        'Stores only this cleaned-up profile (font, colours, dimensions, layout names) in this browser, never the template. ' +
        'Without a tick, the design applies until the page is reloaded.',
    },
    reset: 'Default design (reset profile)',
    saveProfile: 'Save profile (.json)',
    saveProfileTitle: (fileName: string) => `Saves the cleaned-up profile as ${fileName}`,
    apply: 'Apply design',
    errors: {
      unknown: 'The file could not be read.',
      zip: {
        unreadable: 'The file cannot be read (access denied or file no longer available).',
        noStream: 'This browser cannot unpack the file (DecompressionStream is missing). Please use a current browser.',
        partLarger: 'A part of the file is larger than stated: the file is damaged or has been tampered with.',
        broken: 'The file is damaged: the ZIP archive cannot be read.',
        notZip: 'The file is not a ZIP archive and therefore not a PowerPoint file (.potx, .pptx).',
        zip64: 'The file is too large (ZIP64 archives are not supported).',
        tooManyParts: 'The file contains an implausibly large number of parts and is not read.',
        directoryTooLarge: 'The table of contents of the file is implausibly large.',
        encrypted: 'The file is encrypted (password-protected) and cannot be read.',
        compression: (method: number) => `The file uses an unsupported compression method (${method}).`,
        partTooLarge: (name: string) => `A part of the file is implausibly large (${name}).`,
        tooMuchData: 'The file contains too much data for this analysis.',
      },
      template: {
        forbiddenXml: (part: string) => `The template cannot be read: disallowed XML in ${part}.`,
        damaged: (part: string) => `The template is damaged: ${part} cannot be read.`,
        partMissing: (part: string) => `The file is not a usable PowerPoint template: ${part} is missing.`,
        tooComplex: 'The template is too complex (too many shapes in a master or layout).',
        noColorScheme: 'The template contains no colour scheme (theme).',
        noSlideSize: 'The template does not give a usable slide size.',
        noMaster: 'The template contains no slide master.',
        masterWithoutTheme: 'The slide master of the template has no theme.',
        parts: {
          relationshipsFile: 'a relationships file',
          packageRelationships: 'the package relationships',
          presentation: 'the presentation',
          master: 'the slide master',
          theme: 'the theme',
          layout: 'a layout',
        },
        missingParts: {
          presentation: 'the presentation (presentation.xml)',
          master: 'the slide master',
          theme: 'the theme',
        },
      },
      profile: {
        notProfile: 'The design profile is invalid: it is not a BR-OrgBoard design profile.',
        version: 'The design profile is invalid: the profile version is not supported.',
        profileMissing: 'The design profile is invalid: the profile is missing.',
        slideMissing: 'The design profile is invalid: the slide size is missing.',
        slideRange: 'The design profile is invalid: the slide size is outside the permitted range.',
        fontsMissing: 'The design profile is invalid: the fonts are missing.',
        colorsMissing: 'The design profile is invalid: the colours are missing.',
        colorNotHex: (role: string) => `The design profile is invalid: the colour ${role} is not a hex code.`,
        layoutsInvalid: 'The design profile is invalid: the layouts are missing or there are too many.',
        layoutMissing: (layout: number) => `The design profile is invalid: layout ${layout} is missing.`,
        areaMissing: (layout: number) => `The design profile is invalid: the area of layout ${layout} is missing.`,
        areaXRange: (layout: number) =>
          `The design profile is invalid: the area of layout ${layout} (x) is outside the permitted range.`,
        areaYRange: (layout: number) =>
          `The design profile is invalid: the area of layout ${layout} (y) is outside the permitted range.`,
        areaWidthRange: (layout: number) =>
          `The design profile is invalid: the area of layout ${layout} (width) is outside the permitted range.`,
        areaHeightRange: (layout: number) =>
          `The design profile is invalid: the area of layout ${layout} (height) is outside the permitted range.`,
        areaBeyondSlide: (layout: number) => `The design profile is invalid: the area of layout ${layout} extends beyond the slide.`,
        headerRange: (layout: number) =>
          `The design profile is invalid: the header of layout ${layout} is outside the permitted range.`,
        selectedRange: 'The design profile is invalid: the selected layout is outside the permitted range.',
        selectedMismatch: 'The design profile is invalid: the selected layout does not match the list.',
        sourceMissing: 'The design profile is invalid: the details of the template are missing.',
        mastersRange: 'The design profile is invalid: the number of masters is outside the permitted range.',
        layoutCountRange: 'The design profile is invalid: the number of layouts is outside the permitted range.',
      },
    },
  },

  carveOutNotes: {
    nothingRemoved:
      'No position of the current state has been removed in the target state: there is nothing to transfer. Run “Transfer to ' +
      'target organisation & pool” in the TOM designer or remove positions in the target state.',
    notAssigned: (removed: number) =>
      (removed === 1
        ? 'The position removed in the target state is not assigned to the transfer '
        : `None of the ${removed} positions removed in the target state is assigned to the transfer `) +
      '(person in Pool 2, target position or transfer volume in the TOM). Move persons to Pool 2 or choose “Also take over ' +
      'removed positions”.',
    objectors: (count: number) =>
      count === 1
        ? '1 person with an objection (§ 613a para. 6 BGB) is not taken over: the person stays with the former employer (Pool 1).'
        : `${count} persons with an objection (§ 613a para. 6 BGB) are not taken over: they stay with the former employer (Pool 1).`,
    withoutNames: (count: number) =>
      `Exported without names: ${count} ${count === 1 ? 'person' : 'persons'} from the former organisation ${count === 1 ? 'is' : 'are'} not taken into account.`,
    capped: (names: string) => `The share of ${names} is limited to the capacity of the position.`,
    lostTargets: (count: number) =>
      `The target position of ${count} ${count === 1 ? 'person' : 'persons'} in Pool 2 is not a transferred position (it ` +
      'continues to exist in the target state or was not taken over): the assignment is still pending.',
    unassigned: (count: number) =>
      `${count} ${count === 1 ? 'person' : 'persons'} could not be assigned unambiguously to a position and ` +
      `${count === 1 ? 'is' : 'are'} in Pool 2 of the new employer; the assignment is still pending.`,
    noTom: 'No target TOM was created: neither transfer volume in the TOM nor transferred positions.',
    volumeDiffers: (planned: string, positions: string) =>
      `The transfer volume in the TOM (${planned} FTE) differs from the volume of the transferred positions ` +
      `(${positions} FTE): please reconcile the TOM and the positions.`,
  },

  mergeMessages: {
    partialLabel: (index: number) => `Partial XML ${index}`,
    master: 'master',
    subtree: 'Sub-tree',
    position: 'Position',
    treeNames: { soll: 'target state', ist: 'current state' },
    partialNotes: {
      notInSoll: (rootId: string) =>
        `Position “${rootId}” does not exist in the target state (only in the current state): the target part of the partial state is empty.`,
      notInIst: (rootId: string) =>
        `Position “${rootId}” does not exist in the current state (new position in the target state): the current part of the partial state is empty.`,
      capabilityBeyond: (name: string, id: string) =>
        `The functional block “${name}” (${id}) extends beyond the excerpt and stays in the complete state.`,
    },
    conflicts: {
      carveOutFile: (label: string) =>
        `${label} is a transition export for a new employer (scope “carveout”), not a partial state of this complete state: ` +
        'it has no current state and different positions. “Open XML” loads it as a separate project.',
      notPartial: (label: string) =>
        `${label} is not a partial state (the “scope” entry is missing or applies to the complete state). Complete states are ` +
        'loaded with “Open XML”; only files from “Save focus sub-tree” or “Split by divisions/departments” can be merged.',
      idsClash: (label: string, ids: string) =>
        `${label}: The position IDs ${ids} are already assigned to other positions in the master. ` +
        'The option “Automatically reassign colliding new position IDs” replaces them.',
      idsReassigned: (label: string, count: number, examples: string) =>
        `${label}: ${count} new position ${count === 1 ? 'ID was' : 'IDs were'} already assigned in the master and ` +
        `${count === 1 ? 'was' : 'were'} reassigned (${examples}).`,
      overlap: (left: string, leftRoot: string, right: string, rightRoot: string) =>
        `${left} (${leftRoot}) and ${right} (${rightRoot}) overlap: one sub-tree lies within the other. ` +
        'Please apply only one of the two.',
      empty: (label: string, rootId: string) =>
        `${label} contains no positions, and sub-tree “${rootId}” does not exist in the master: there is nothing to apply.`,
      anchorDiffers: (label: string, rootId: string, masterPlace: string, partialPlace: string) =>
        `${label}: In the master, “${rootId}” is placed ${masterPlace}, in the ` +
        `partial state ${partialPlace}. The master keeps its manager.`,
      placeTop: 'at the top level',
      placeUnder: (id: string) => `under “${id}”`,
      subtreeRemoved: (label: string, rootId: string) =>
        `${label} no longer contains the root “${rootId}” in the target state: the sub-tree is removed from the master.`,
      anchorMissing: (label: string, anchor: string, tree: string) =>
        `${label}: The manager “${anchor}” does not (or no longer) exist in the ${tree} of the master.`,
      anchorMissingSkipped: (rootId: string, tree: string) => `Sub-tree “${rootId}” is skipped in the ${tree}.`,
      anchorMissingAtTop: (rootId: string) => `Sub-tree “${rootId}” is placed at the top level instead.`,
      repeatedIds: (tree: string, ids: string) =>
        `Position IDs occur more than once in the ${tree}: ${ids}. The sub-trees overlap or contain the same positions.`,
      personnelNumberTwice: (number: string, tree: string, places: string) =>
        `Personnel number “${number}” is occupied more than once in the ${tree}: ${places}.`,
      capabilityIdClash: (label: string, id: string) =>
        `${label}: The functional block ID “${id}” is already assigned in the master.`,
      capabilityIdsReassigned: (label: string, count: number, examples: string) =>
        `${label}: ${count} functional block ${count === 1 ? 'ID was' : 'IDs were'} already assigned in the master and ` +
        `${count === 1 ? 'was' : 'were'} reassigned (${examples}).`,
      poolDuplicate: (label: string, names: string, count: number) =>
        `${label}: ${names} ${count === 1 ? 'is' : 'are'} already in the pool and ${count === 1 ? 'is' : 'are'} not added twice.`,
      structure: (tree: string, issue: string) => `The merged ${tree} is not consistent: ${issue}`,
      structureMore: (count: number) => `(+${count} more)`,
      poolAndPosition: (names: string, count: number) =>
        `${names} ${count === 1 ? 'is' : 'are'} in the pool and ${count === 1 ? 'is' : 'are'} also assigned to a position in the result: ` +
        `${count === 1 ? 'the pool entry is removed' : 'the pool entries are removed'}.`,
    },
  },
}

export const fr: typeof de = {
  carveOut: {
    title: 'Exporter les postes supprimés / transférés (nouvel employeur)',
    intro:
      'Crée un jeu de données distinct pour le nouvel employeur (transfert d’entreprise, § 613a BGB\u00A0; mandat transitoire, § 21a BetrVG)\u00A0: ' +
      'il n’y a pas encore de situation actuelle\u00A0; la situation cible se compose des postes de la situation actuelle qui sont ' +
      'supprimés dans la situation cible et qui sont transférés, avec leur rattachement hiérarchique. Le jeu de données actuel ' +
      'reste inchangé.',
    occupancyLegend: 'Affectation des postes transférés',
    occupancy: {
      vacantWithSuggestion: {
        label: 'Vacant avec proposition d’affectation (par défaut pour le mandat transitoire)',
        hint:
          'Les postes sont transférés comme vacances formelles (vérifier la publication interne, § 93 BetrVG). Les personnes ' +
          'précédemment affectées y figurent comme proposition d’affectation (affectation selon le § 613a) et peuvent être ' +
          'placées avec «\u00A0Accepter la proposition\u00A0».',
      },
      assigned: {
        label: 'Occupé directement (transfert selon le § 613a)',
        hint:
          'Les postes sont transférés avec les personnes, y compris le matricule et la quotité de temps partiel. Chez le ' +
          'nouvel employeur, ils apparaissent comme embauches/arrivées (§ 99 BetrVG).',
      },
      vacantClean: {
        label: 'Postes non pourvus uniquement (sans noms, pour une publication libre)',
        hint: 'Les postes sont transférés sans noms et sans proposition\u00A0; les personnes ne sont pas reprises.',
      },
    },
    scopeLegend: 'Quelles personnes sont concernées\u00A0?',
    scope: {
      transferPool: {
        label: 'Pool 2 (transfert § 613a BGB)',
        hint: 'Uniquement les personnes pour lesquelles le transfert est prévu (par défaut).',
      },
      allPools: {
        label: 'Pool 1 et Pool 2',
        hint: 'Les personnes sans poste du Pool 1 peuvent aussi être choisies\u00A0; celles qui ont fait opposition restent chez l’ancien employeur.',
      },
      none: {
        label: 'Aucune personne du pool (anciens titulaires des postes)',
        hint: 'À la place des pools, ce sont les anciens titulaires des postes transférés dans la situation actuelle qui comptent, pour autant qu’ils n’aient pas de poste dans la situation cible.',
      },
    },
    scopeNote:
      'Les personnes ayant fait opposition (§ 613a al. 6 BGB) restent toujours chez l’ancien employeur. Toute personne qui ne ' +
      'peut pas être affectée de façon univoque à un poste se trouve dans le Pool 2 du nouvel employeur.',
    includeCut: {
      label: 'Reprendre aussi les postes supprimés (réduction nette)',
      hint:
        'Sans coche, seuls les postes réellement transférés sont repris\u00A0: postes avec une personne dans le Pool 2, avec ' +
        'un poste cible choisi ou dans le volume de transfert d’un bloc fonctionnel.',
    },
    includeTom: {
      label: 'Créer le TOM cible',
      hint:
        'Le volume de transfert (ETP) des blocs fonctionnels figure chez le nouvel employeur comme création prévue\u00A0; la ' +
        'situation actuelle est de 0.',
    },
    transitionMandate: {
      label: 'Consigner le mandat transitoire (§ 21a BetrVG, jusqu’à 6 mois)',
      hint: 'La mention figure dans les données de la réunion et dans le modèle de décision.',
    },
    preview: {
      label: 'Aperçu de l’export de transition',
      heading: 'Aperçu',
      failed: 'L’export n’a pas pu être préparé.',
      transferred: (positions: number, fte: string) =>
        `${positions} ${positions < 2 ? 'poste' : 'postes'} (${fte} ETP) ${positions < 2 ? 'sera transféré' : 'seront transférés'}`,
      placedAssigned: (positions: number, persons: number) =>
        `, dont ${positions} ${positions < 2 ? 'poste occupé' : 'postes occupés'} directement (${persons} ${persons < 2 ? 'personne' : 'personnes'})`,
      placedSuggested: (positions: number, persons: number) =>
        `, dont ${positions} ${positions < 2 ? 'poste' : 'postes'} avec proposition d’affectation (${persons} ${persons < 2 ? 'personne' : 'personnes'})`,
      poolPersons: (persons: number) => `\u00A0; ${persons} ${persons < 2 ? 'personne' : 'personnes'} sans poste dans le Pool 2`,
      targetTom: (blocks: number) => `\u00A0; TOM cible avec ${blocks} ${blocks < 2 ? 'bloc fonctionnel' : 'blocs fonctionnels'}`,
      fileLine: (fileName: string) =>
        `Nom du fichier\u00A0: ${fileName} · À l’ouverture, un nouveau projet est créé avec une situation actuelle vide.`,
    },
    nothingToTransfer: 'Il n’y a rien à transférer\u00A0: voir les remarques dans l’aperçu',
    save: 'Enregistrer le XML de transition',
    buyer: {
      title: 'Dériver la succursale de l’acquéreur à partir du plan de Bank SE',
      intro:
        'Dérive la succursale de l’acquéreur comme jeu de données distinct à partir du plan de Bank SE (transfert d’entreprise, ' +
        '§ 613a BGB\u00A0; mandat transitoire, § 21a BetrVG)\u00A0: il n’y a pas encore de situation actuelle\u00A0; la situation ' +
        'cible se compose des postes de la situation actuelle qui sont supprimés dans la situation cible de Bank SE et qui sont ' +
        'transférés, avec leur rattachement hiérarchique. Bank SE reste inchangée\u00A0; la succursale de l’acquéreur peut ' +
        'ensuite être modifiée librement.',
      previewLabel: 'Aperçu de la succursale de l’acquéreur',
      note: 'La succursale de l’acquéreur est créée comme second jeu de données du projet\u00A0; une succursale existante est remplacée après confirmation.',
      save: 'Dériver la succursale',
    },
  },

  split: {
    title: 'Découper par divisions/départements',
    nothingToSplit:
      'Aucun poste n’a de subordonnés\u00A0: il n’y a rien à découper. Un sous-arbre isolé s’enregistre avec ' +
      '«\u00A0Enregistrer le sous-arbre ciblé\u00A0».',
    intro:
      'Pour chaque sous-arbre choisi, un fichier XML partiel est créé avec la situation actuelle, la situation cible, les blocs ' +
      'fonctionnels associés et les personnes du pool. L’état complet reste inchangé\u00A0; les parties pourront être réintégrées ' +
      'plus tard avec «\u00A0Fusionner des XML partiels\u00A0».',
    levelLabel: 'Niveau dans l’organigramme',
    levelOption: (level: number, size: number) => `Niveau ${level} – ${size} ${size < 2 ? 'sous-arbre' : 'sous-arbres'}`,
    topLevelOption: (level: number, size: number) =>
      `Niveau ${level} (niveau le plus élevé) – ${size} ${size < 2 ? 'sous-arbre' : 'sous-arbres'}`,
    levelHint: 'Les postes situés au-dessus du niveau choisi n’appartiennent à aucun état partiel et restent dans l’état complet.',
    subtrees: (selected: number, total: number) => `Sous-arbres (${selected} sur ${total} sélectionnés)`,
    selectAll: 'Tout sélectionner',
    selectNone: 'Ne rien sélectionner',
    positionsInTarget: (target: number, current: number) =>
      `${target} ${target < 2 ? 'poste' : 'postes'} dans la situation cible${target === current ? '' : ` (actuelle\u00A0: ${current})`}`,
    blocks: (count: number) => `${count} ${count < 2 ? 'bloc fonctionnel' : 'blocs fonctionnels'}`,
    inPool: (count: number) => `${count} dans le pool`,
    fileHint:
      'Le nom du fichier est «\u00A0BR-OrgBoard_Teil_<département>_<date>.xml\u00A0». Le navigateur télécharge plusieurs fichiers ' +
      'l’un après l’autre et demande éventuellement une seule fois si c’est autorisé.',
    save: (count: number) => `Enregistrer ${count} XML partiel${count < 2 ? '' : 's'}`,
  },

  merge: {
    title: 'Fusionner des XML partiels',
    intro:
      'Chaque état partiel remplace le sous-arbre de sa racine dans le jeu de données actuel\u00A0; les autres départements ne ' +
      'sont pas touchés. Rien n’est appliqué avant «\u00A0Fusionner\u00A0»\u00A0; «\u00A0Défaire\u00A0» l’annule en une seule étape.',
    files: (used: number, readable: number) =>
      `Fichiers (${used} sur ${readable} ${readable < 2 ? 'fichier lisible sélectionné' : 'fichiers lisibles sélectionnés'})`,
    options: {
      legend: 'Options',
      updateIst: {
        label: 'Remplacer aussi la situation actuelle des sous-arbres',
        hint:
          'Par défaut\u00A0: seule la situation cible (la planification) est remplacée, la situation actuelle reste. Un nouveau ' +
          'sous-arbre apporte toujours sa situation actuelle.',
      },
      renumber: {
        label: 'Réattribuer automatiquement les nouveaux identifiants de poste en conflit',
        hint:
          'Les états partiels continuent souvent de compter leurs nouveaux identifiants indépendamment les uns des autres, de ' +
          'sorte que le même identifiant apparaît deux fois. Sans cette option, cela compte comme une erreur.',
      },
      missingAnchor: {
        label: 'Supérieur hiérarchique manquant dans le jeu de données actuel',
        question:
          'Si le supérieur hiérarchique d’un nouveau sous-arbre manque dans le jeu de données actuel (p. ex. supprimé)\u00A0:',
        root: 'Rattacher le sous-arbre au niveau le plus élevé (avec avertissement)',
        skip: 'Ignorer le sous-arbre',
      },
    },
    status: {
      noFile: 'Aucun fichier n’est sélectionné.',
      readyLead: 'Prêt à fusionner\u00A0:',
      ready: (partials: number, positions: string) =>
        `${partials} ${partials < 2 ? 'état partiel' : 'états partiels'}. Cible\u00A0: ${positions}.`,
      blockedLead: 'La fusion est impossible\u00A0:',
      blocked: (errors: number) =>
        `${errors} ${errors < 2 ? 'erreur' : 'erreurs'}, voir ci-dessous. Ajustez les fichiers ou les options jusqu’à ce qu’il ne reste plus d’erreur.`,
      nothingLead: 'Il n’y a rien à appliquer\u00A0:',
      nothing: 'Tous les états partiels sélectionnés sont ignorés.',
    },
    groups: {
      error: 'Erreurs\u00A0: fusion impossible en l’état',
      warning: 'Avertissements',
      info: 'Remarques',
    },
    item: {
      replace: (label: string) => `Remplace le sous-arbre ${label}`,
      replaceUnder: (label: string, parentId: string) => `Remplace le sous-arbre ${label} (sous ${parentId})`,
      addTop: (label: string) => `Rattache le nouveau sous-arbre ${label} au niveau le plus élevé`,
      addUnder: (label: string, parentId: string) => `Rattache le nouveau sous-arbre ${label} sous ${parentId}`,
      remove: (label: string) => `Supprime le sous-arbre ${label}`,
      skipped: 'N’est pas appliqué',
      positions: (replaced: number, changed: number, added: number, removed: number) =>
        `${replaced} ${replaced < 2 ? 'poste repris' : 'postes repris'} (dont ${changed} ${changed < 2 ? 'modifié' : 'modifiés'}), ` +
        `${added} ${added < 2 ? 'nouveau' : 'nouveaux'}, ${removed} ${removed < 2 ? 'supprimé' : 'supprimés'}`,
      targetAndCurrent: (target: string, current: string) => `Cible\u00A0: ${target} · Actuel\u00A0: ${current}`,
      currentUnchanged: 'reste inchangé',
      blocksAndPool: (replaced: number, added: number, removed: number, poolAdded: number, poolRemoved: number) =>
        `Blocs fonctionnels\u00A0: ${replaced} ${replaced < 2 ? 'remplacé' : 'remplacés'}, ${added} ${added < 2 ? 'nouveau' : 'nouveaux'}, ` +
        `${removed} ${removed < 2 ? 'supprimé' : 'supprimés'} · Pool\u00A0: ${poolAdded} ${poolAdded < 2 ? 'ajouté' : 'ajoutés'}, ` +
        `${poolRemoved} ${poolRemoved < 2 ? 'supprimé' : 'supprimés'}`,
      renumbered: (pairs: string) => `Identifiants de poste réattribués\u00A0: ${pairs}`,
    },
    submit: 'Fusionner',
  },

  design: {
    title: 'Design PowerPoint à partir d’un modèle',
    intro:
      'Lit un modèle PowerPoint local et reprend la police, les couleurs et la zone sûre de l’organigramme dans les exports ' +
      'PowerPoint. Le logo, le masque et les textes du modèle ne sont pas repris dans le fichier\u00A0; les couleurs de ' +
      'signalisation des points de contrôle (§ 99, § 93, OBS) restent identiques dans chaque design.',
    privacy:
      'Le modèle est lu uniquement sur cet ordinateur, dans le navigateur\u00A0; il n’est ni téléversé ni enregistré. Seuls sont ' +
      'lus la taille des diapositives, les polices, les couleurs et la position des espaces réservés – ni images, ni textes, ni ' +
      'propriétés du document, ni étiquettes de confidentialité.',
    choose: 'Choisir un modèle ou un profil …',
    chooseLabel: 'Choisir un modèle PowerPoint (.potx, .pptx) ou un profil de design (.json)',
    chooseHint:
      'Modèle\u00A0: .potx, .potm, .pptx, .pptm · Profil\u00A0: .json (enregistré au préalable avec «\u00A0Enregistrer le profil\u00A0»\u00A0; ' +
      'se charge immédiatement, le modèle n’a pas besoin d’être accessible)',
    reading:
      'Lecture du modèle … Si le fichier se trouve sur un lecteur réseau, la première ouverture par le système d’exploitation ' +
      'peut durer plus d’une minute\u00A0; la lecture elle-même ne prend que quelques secondes.',
    tooLarge: 'Le fichier est trop volumineux pour un profil de design.',
    notJson: 'Le fichier n’est pas un profil de design valide (JSON illisible).',
    standardDesign:
      'La conception par défaut (Calibri, bleu) s’applique actuellement. Choisissez un modèle pour en reprendre le design.',
    summary: {
      detected: 'Design détecté',
      active: 'Design actif',
      neutral: '(résumé neutre)',
      slideSize: 'Taille des diapositives',
      font: 'Police',
      colors: 'Couleurs',
      safeArea: 'Zone sûre',
    },
    slideSize: (width: string, height: string) => `${width} × ${height} pouces`,
    slideSizeDiffers: (width: string, height: string) =>
      `Le format diffère de l’export (${width} × ${height} pouces)\u00A0: les dimensions sont converties proportionnellement.`,
    headingFont: (font: string) => `(titres\u00A0: ${font})`,
    exportFont: 'Dans l’export\u00A0:',
    widthAllowance: '(largeur de texte de 10\u00A0% supérieure à Calibri prise en compte)',
    fontSubstituted:
      'Aucune largeur de texte n’est enregistrée pour cette police\u00A0; l’export utilise Calibri afin que rien ne déborde des tuiles.',
    paletteLabel: 'Palette de couleurs du design',
    primaryLabel: 'Couleur principale',
    primary: 'Couleur principale pour le titre et l’en-tête de tableau\u00A0:',
    colorNames: {
      dk1: 'Sombre 1',
      dk2: 'Sombre 2',
      lt2: 'Clair 2',
      accent1: 'Accent 1',
      accent2: 'Accent 2',
      accent3: 'Accent 3',
      accent4: 'Accent 4',
      accent5: 'Accent 5',
      accent6: 'Accent 6',
    },
    noLayout: (width: string, height: string) =>
      `Le modèle n’offre aucune disposition avec assez d’espace libre (au moins ${width} × ${height} pouces sans décoration). ` +
      'La police et les couleurs sont reprises\u00A0; la répartition de la page reste inchangée.',
    layoutLabel: 'Disposition du modèle (uniquement les dispositions sans décoration dans la zone de contenu)',
    layoutOption: (name: string, width: string, height: string) => `${name} – ${width} × ${height} pouces`,
    layoutDetail: (left: string, top: string, width: string, height: string, tile: string, levels: number) =>
      `Zone\u00A0: à gauche ${left}, en haut ${top}, ${width} × ${height} pouces · tuiles de ${tile} pouce de haut, ` +
      `${levels} ${levels < 2 ? 'niveau' : 'niveaux'} par diapositive · la zone et l’en-tête sont exempts de décoration et de ` +
      'la bande de marge droite du modèle\u00A0; la légende et le pied de page se trouvent en dessous, au bord inférieur de la ' +
      'diapositive (l’application ne contrôle pas cette zone séparément).',
    masters: (count: number) => `Le modèle contient ${count} masques de diapositives\u00A0; le premier a été lu.`,
    remember: {
      label: 'Mémoriser dans le navigateur',
      hint:
        'Enregistre uniquement ce profil épuré (police, couleurs, dimensions, noms des dispositions) dans ce navigateur, ' +
        'jamais le modèle. Sans coche, le design reste valable jusqu’au rechargement de la page.',
    },
    reset: 'Conception par défaut (réinitialiser le profil)',
    saveProfile: 'Enregistrer le profil (.json)',
    saveProfileTitle: (fileName: string) => `Enregistre le profil épuré sous ${fileName}`,
    apply: 'Appliquer le design',
    errors: {
      unknown: 'Le fichier n’a pas pu être lu.',
      zip: {
        unreadable: 'Impossible de lire le fichier (accès refusé ou fichier disparu).',
        noStream:
          'Ce navigateur ne peut pas décompresser le fichier (DecompressionStream est absent). Veuillez utiliser un navigateur récent.',
        partLarger: 'Une partie du fichier dépasse la taille déclarée\u00A0: le fichier est endommagé ou a été manipulé.',
        broken: 'Le fichier est endommagé\u00A0: l’archive ZIP est illisible.',
        notZip: 'Le fichier n’est pas une archive ZIP et n’est donc pas un fichier PowerPoint (.potx, .pptx).',
        zip64: 'Le fichier est trop volumineux (les archives ZIP64 ne sont pas prises en charge).',
        tooManyParts: 'Le fichier contient un nombre invraisemblable de parties et n’est pas lu.',
        directoryTooLarge: 'La table des matières du fichier est d’une taille invraisemblable.',
        encrypted: 'Le fichier est chiffré (protégé par mot de passe) et ne peut pas être lu.',
        compression: (method: number) => `Le fichier utilise une méthode de compression non prise en charge (${method}).`,
        partTooLarge: (name: string) => `Une partie du fichier est d’une taille invraisemblable (${name}).`,
        tooMuchData: 'Le fichier contient trop de données pour cette analyse.',
      },
      template: {
        forbiddenXml: (part: string) => `Le modèle est illisible\u00A0: XML non autorisé dans ${part}.`,
        damaged: (part: string) => `Le modèle est endommagé\u00A0: impossible de lire ${part}.`,
        partMissing: (part: string) => `Le fichier n’est pas un modèle PowerPoint utilisable\u00A0: il manque ${part}.`,
        tooComplex: 'Le modèle est trop complexe (trop de formes dans un masque ou une disposition).',
        noColorScheme: 'Le modèle ne contient aucun jeu de couleurs (thème).',
        noSlideSize: 'Le modèle n’indique pas de taille de diapositive utilisable.',
        noMaster: 'Le modèle ne contient aucun masque de diapositives.',
        masterWithoutTheme: 'Le masque de diapositives du modèle n’a pas de thème.',
        parts: {
          relationshipsFile: 'un fichier de relations',
          packageRelationships: 'les relations du paquet',
          presentation: 'la présentation',
          master: 'le masque de diapositives',
          theme: 'le thème',
          layout: 'une disposition',
        },
        missingParts: {
          presentation: 'la présentation (presentation.xml)',
          master: 'le masque de diapositives',
          theme: 'le thème',
        },
      },
      profile: {
        notProfile: 'Le profil de design n’est pas valide\u00A0: ce n’est pas un profil de design de BR-OrgBoard.',
        version: 'Le profil de design n’est pas valide\u00A0: la version du profil n’est pas prise en charge.',
        profileMissing: 'Le profil de design n’est pas valide\u00A0: le profil est absent.',
        slideMissing: 'Le profil de design n’est pas valide\u00A0: la taille des diapositives est absente.',
        slideRange: 'Le profil de design n’est pas valide\u00A0: la taille des diapositives est hors de la plage autorisée.',
        fontsMissing: 'Le profil de design n’est pas valide\u00A0: les polices sont absentes.',
        colorsMissing: 'Le profil de design n’est pas valide\u00A0: les couleurs sont absentes.',
        colorNotHex: (role: string) =>
          `Le profil de design n’est pas valide\u00A0: la couleur ${role} n’est pas un code hexadécimal.`,
        layoutsInvalid: 'Le profil de design n’est pas valide\u00A0: les dispositions sont absentes ou trop nombreuses.',
        layoutMissing: (layout: number) => `Le profil de design n’est pas valide\u00A0: la disposition ${layout} est absente.`,
        areaMissing: (layout: number) =>
          `Le profil de design n’est pas valide\u00A0: la zone de la disposition ${layout} est absente.`,
        areaXRange: (layout: number) =>
          `Le profil de design n’est pas valide\u00A0: la zone de la disposition ${layout} (x) est hors de la plage autorisée.`,
        areaYRange: (layout: number) =>
          `Le profil de design n’est pas valide\u00A0: la zone de la disposition ${layout} (y) est hors de la plage autorisée.`,
        areaWidthRange: (layout: number) =>
          `Le profil de design n’est pas valide\u00A0: la zone de la disposition ${layout} (largeur) est hors de la plage autorisée.`,
        areaHeightRange: (layout: number) =>
          `Le profil de design n’est pas valide\u00A0: la zone de la disposition ${layout} (hauteur) est hors de la plage autorisée.`,
        areaBeyondSlide: (layout: number) =>
          `Le profil de design n’est pas valide\u00A0: la zone de la disposition ${layout} dépasse les limites de la diapositive.`,
        headerRange: (layout: number) =>
          `Le profil de design n’est pas valide\u00A0: l’en-tête de la disposition ${layout} est hors de la plage autorisée.`,
        selectedRange: 'Le profil de design n’est pas valide\u00A0: la disposition choisie est hors de la plage autorisée.',
        selectedMismatch: 'Le profil de design n’est pas valide\u00A0: la disposition choisie ne correspond pas à la liste.',
        sourceMissing: 'Le profil de design n’est pas valide\u00A0: les informations sur le modèle sont absentes.',
        mastersRange:
          'Le profil de design n’est pas valide\u00A0: le nombre de masques de diapositives est hors de la plage autorisée.',
        layoutCountRange: 'Le profil de design n’est pas valide\u00A0: le nombre de dispositions est hors de la plage autorisée.',
      },
    },
  },

  carveOutNotes: {
    nothingRemoved:
      'Aucun poste de la situation actuelle n’a été supprimé dans la situation cible\u00A0: il n’y a rien à transférer. ' +
      'Exécutez «\u00A0Transférer vers l’organisation cible et le pool\u00A0» dans le concepteur TOM ou supprimez des postes dans ' +
      'la situation cible.',
    notAssigned: (removed: number) =>
      (removed === 1
        ? 'Le poste supprimé dans la situation cible n’est pas affecté au transfert '
        : `Aucun des ${removed} postes supprimés dans la situation cible n’est affecté au transfert `) +
      '(personne dans le Pool 2, poste cible ou volume de transfert dans le TOM). Déplacez des personnes dans le Pool 2 ou ' +
      'choisissez «\u00A0Reprendre aussi les postes supprimés\u00A0».',
    objectors: (count: number) =>
      count < 2
        ? `${count} personne ayant fait opposition (§ 613a al. 6 BGB) n’est pas reprise\u00A0: elle reste chez l’ancien employeur (Pool 1).`
        : `${count} personnes ayant fait opposition (§ 613a al. 6 BGB) ne sont pas reprises\u00A0: elles restent chez l’ancien employeur (Pool 1).`,
    withoutNames: (count: number) =>
      `Exporté sans noms\u00A0: ${count} ${count < 2 ? 'personne de l’ancienne organisation n’est pas prise' : 'personnes de l’ancienne organisation ne sont pas prises'} en compte.`,
    capped: (names: string) => `La quote-part de ${names} est limitée à la capacité du poste.`,
    lostTargets: (count: number) =>
      `Le poste cible de ${count} ${count < 2 ? 'personne' : 'personnes'} du Pool 2 n’est pas un poste transféré (il subsiste ` +
      'dans la situation cible ou n’a pas été repris)\u00A0: l’affectation reste à faire.',
    unassigned: (count: number) =>
      `${count} ${count < 2 ? 'personne n’a' : 'personnes n’ont'} pas pu être ${count < 2 ? 'affectée' : 'affectées'} de ` +
      `façon univoque à un poste et ${count < 2 ? 'se trouve' : 'se trouvent'} dans le Pool 2 du nouvel employeur\u00A0; ` +
      'l’affectation reste à faire.',
    noTom: 'Aucun TOM cible n’a été créé\u00A0: ni volume de transfert dans le TOM, ni postes transférés.',
    volumeDiffers: (planned: string, positions: string) =>
      `Le volume de transfert dans le TOM (${planned} ETP) diffère du volume des postes transférés ` +
      `(${positions} ETP)\u00A0: veuillez rapprocher le TOM et les postes.`,
  },

  mergeMessages: {
    partialLabel: (index: number) => `XML partiel ${index}`,
    master: 'master',
    subtree: 'Sous-arbre',
    position: 'Poste',
    treeNames: { soll: 'situation cible', ist: 'situation actuelle' },
    partialNotes: {
      notInSoll: (rootId: string) =>
        `Le poste «\u00A0${rootId}\u00A0» n’existe pas dans la situation cible (uniquement dans la situation actuelle)\u00A0: la partie cible de l’état partiel est vide.`,
      notInIst: (rootId: string) =>
        `Le poste «\u00A0${rootId}\u00A0» n’existe pas dans la situation actuelle (nouveau poste dans la situation cible)\u00A0: la partie actuelle de l’état partiel est vide.`,
      capabilityBeyond: (name: string, id: string) =>
        `Le bloc fonctionnel «\u00A0${name}\u00A0» (${id}) dépasse l’extrait et reste dans l’état complet.`,
    },
    conflicts: {
      carveOutFile: (label: string) =>
        `${label} est un export de transition pour un nouvel employeur (scope «\u00A0carveout\u00A0»), et non un état partiel de ` +
        'cet état complet\u00A0: il n’a pas de situation actuelle et comporte d’autres postes. «\u00A0Ouvrir un XML\u00A0» le ' +
        'charge comme projet distinct.',
      notPartial: (label: string) =>
        `${label} n’est pas un état partiel (l’indication «\u00A0scope\u00A0» est absente ou concerne l’état complet). Les états ` +
        'complets se chargent avec «\u00A0Ouvrir un XML\u00A0»\u00A0; seuls les fichiers issus de «\u00A0Enregistrer le sous-arbre ' +
        'ciblé\u00A0» ou de «\u00A0Découper par divisions/départements\u00A0» peuvent être fusionnés.',
      idsClash: (label: string, ids: string) =>
        `${label}\u00A0: les identifiants de poste ${ids} sont déjà attribués à d’autres postes dans le master. ` +
        'L’option «\u00A0Réattribuer automatiquement les nouveaux identifiants de poste en conflit\u00A0» les remplace.',
      idsReassigned: (label: string, count: number, examples: string) =>
        `${label}\u00A0: ${count} ${count < 2 ? 'nouvel identifiant de poste était déjà attribué' : 'nouveaux identifiants de poste étaient déjà attribués'} ` +
        `dans le master et ${count < 2 ? 'a été réattribué' : 'ont été réattribués'} (${examples}).`,
      overlap: (left: string, leftRoot: string, right: string, rightRoot: string) =>
        `${left} (${leftRoot}) et ${right} (${rightRoot}) se chevauchent\u00A0: l’un des sous-arbres se trouve dans l’autre. ` +
        'Veuillez n’appliquer que l’un des deux.',
      empty: (label: string, rootId: string) =>
        `${label} ne contient aucun poste, et le sous-arbre «\u00A0${rootId}\u00A0» n’existe pas dans le master\u00A0: il n’y a rien à appliquer.`,
      anchorDiffers: (label: string, rootId: string, masterPlace: string, partialPlace: string) =>
        `${label}\u00A0: dans le master, «\u00A0${rootId}\u00A0» est placé ${masterPlace}, dans l’état ` +
        `partiel ${partialPlace}. Le master conserve son supérieur hiérarchique.`,
      placeTop: 'au niveau le plus élevé',
      placeUnder: (id: string) => `sous «\u00A0${id}\u00A0»`,
      subtreeRemoved: (label: string, rootId: string) =>
        `${label} ne contient plus la racine «\u00A0${rootId}\u00A0» dans la situation cible\u00A0: le sous-arbre est supprimé du master.`,
      anchorMissing: (label: string, anchor: string, tree: string) =>
        `${label}\u00A0: le supérieur hiérarchique «\u00A0${anchor}\u00A0» n’existe pas (ou plus) dans la ${tree} du master.`,
      anchorMissingSkipped: (rootId: string, tree: string) =>
        `Le sous-arbre «\u00A0${rootId}\u00A0» est ignoré dans la ${tree}.`,
      anchorMissingAtTop: (rootId: string) =>
        `À la place, le sous-arbre «\u00A0${rootId}\u00A0» est placé au niveau le plus élevé.`,
      repeatedIds: (tree: string, ids: string) =>
        `Des identifiants de poste apparaissent plusieurs fois dans la ${tree}\u00A0: ${ids}. Les sous-arbres se chevauchent ou contiennent les mêmes postes.`,
      personnelNumberTwice: (number: string, tree: string, places: string) =>
        `Le matricule «\u00A0${number}\u00A0» est occupé plusieurs fois dans la ${tree}\u00A0: ${places}.`,
      capabilityIdClash: (label: string, id: string) =>
        `${label}\u00A0: l’identifiant de bloc fonctionnel «\u00A0${id}\u00A0» est déjà attribué dans le master.`,
      capabilityIdsReassigned: (label: string, count: number, examples: string) =>
        `${label}\u00A0: ${count} ${count < 2 ? 'identifiant de bloc fonctionnel était déjà attribué' : 'identifiants de bloc fonctionnel étaient déjà attribués'} ` +
        `dans le master et ${count < 2 ? 'a été réattribué' : 'ont été réattribués'} (${examples}).`,
      poolDuplicate: (label: string, names: string, count: number) =>
        `${label}\u00A0: ${names} ${count < 2 ? 'figure' : 'figurent'} déjà dans le pool\u00A0; ` +
        `${count < 2 ? 'l’entrée n’est pas ajoutée' : 'les entrées ne sont pas ajoutées'} en double.`,
      structure: (tree: string, issue: string) => `La ${tree} fusionnée n’est pas cohérente\u00A0: ${issue}`,
      structureMore: (count: number) => `(+${count} autres)`,
      poolAndPosition: (names: string, count: number) =>
        `${names} ${count < 2 ? 'figure' : 'figurent'} dans le pool et ${count < 2 ? 'occupe' : 'occupent'} en même temps un poste dans le résultat\u00A0: ` +
        `${count < 2 ? 'l’entrée du pool est supprimée' : 'les entrées du pool sont supprimées'}.`,
    },
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

export const exemptions: AreaExemptions = {
  sameAsGerman: { en: [], fr: [] },
  placeholders: [],
  // Bei diesen Funktionen bestimmt die Zahl nur die Wortform und steht nicht im Text.
  samples: {
    'mergeMessages.conflicts.poolDuplicate': { args: ['S1', 'S2', 2], placeholders: ['S1', 'S2'] },
    'mergeMessages.conflicts.poolAndPosition': { args: ['S1', 2], placeholders: ['S1'] },
  },
}
