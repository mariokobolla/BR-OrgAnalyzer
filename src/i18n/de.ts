import type { StructureRole } from '../types.ts'
import { AREAS } from './areas/index.ts'

/** Strukturrollen: Die Annotation stellt sicher, dass keine Rolle fehlt (`en.ts` und `fr.ts` nutzen denselben Typ). */
const STRUCTURE_ROLES: Record<StructureRole, string> = {
  vorstand: 'Vorstand',
  bereichsleitung: 'Bereichsleitung',
  abteilungsleitung: 'Abteilungsleitung',
  gruppenleitung: 'Gruppenleitung',
  teamleitung: 'Team-/Sachgebietsleitung',
  fachstruktur: 'Fachstruktur',
}

/**
 * Deutsches Wörterbuch der Oberfläche. Es ist zugleich die Vorlage für `en.ts` und `fr.ts`: Deren Wörterbücher haben den
 * Typ `Messages` und müssen deshalb exakt dieselben Schlüssel haben; fehlt einer, scheitert die Typprüfung (`tsc -b`).
 *
 * Nur feste Texte der Oberfläche stehen hier. Eingegebene Inhalte (Namen, Stellenbezeichnungen, Begründungen) bleiben
 * unübersetzt, und die Beschlussvorlagen für den Betriebsrat bleiben immer Deutsch. Texte mit Zahlen oder Namen sind
 * Funktionen, damit jede Sprache Wortstellung und Mehrzahl selbst regelt. Die Folientexte der PowerPoint-Exporte stehen
 * getrennt in `pptx/`, damit sie nur mit dem PowerPoint-Baustein geladen werden.
 */
export const de = {
  app: {
    pageTitle: 'BR-OrgBoard – Reorganisations-Analyse',
    subtitle: 'Reorganisations-Analyse für den Betriebsrat · läuft lokal im Browser',
    ...AREAS.app.de,
  },

  language: {
    groupLabel: 'Sprache der Oberfläche',
    groupTitle:
      'Sprache der Oberfläche und Voreinstellung für die PowerPoint-Folien. Beschlussvorlagen für den Betriebsrat bleiben immer Deutsch.',
  },

  /** Hinweise zur Sprache der Beschlussvorlagen: Sie erscheinen bei englischer oder französischer Oberfläche. */
  document: {
    germanOnlyNote: 'Wird immer auf Deutsch erzeugt.',
    germanOnlyBanner:
      'Offizielle BR-Beschlussvorlagen werden immer auf Deutsch erzeugt (Gremiensprache nach BetrVG), unabhängig von der Sprache der Oberfläche.',
  },

  tabs: {
    groupLabel: 'Ansicht',
    org: 'Organigramm (IST / SOLL)',
    tom: 'TOM-Designer (FTE-Planung)',
    cockpit: 'Restrukturierungs-Cockpit',
    /** Nur für Screenreader, hinter der Anzahl der Funktionsblöcke am Reiter */
    capabilitiesSuffix: ' Funktionsblöcke',
  },

  menu: {
    file: {
      label: 'Datei / Projekt',
      title: 'Öffnen, Sichern, Teil-XML für große Organisationen und Übergangs-Export für den neuen Arbeitgeber',
      openMarkdown: {
        label: 'Vorlage öffnen (.md)',
        title: 'Öffnet eine mit „Markdown (.md) sichern“ gespeicherte Beschlussvorlage samt Datenstand',
      },
      openXml: {
        label: 'XML öffnen (.xml)',
        title: 'Öffnet einen mit „XML speichern“ gesicherten Datenstand einschließlich TOM',
      },
      saveMarkdown: {
        label: 'Markdown (.md) sichern',
        title: 'Speichert die Beschlussvorlage samt vollständigem Datenstand (IST, SOLL, Pool, TOM); „Vorlage öffnen“ lädt sie wieder',
      },
      saveXml: {
        label: 'XML speichern (.xml)',
        title: 'Sichert den gesamten Datenstand (IST, SOLL, Pool und TOM) lokal als XML-Datei. „XML öffnen“ lädt sie wieder.',
      },
      saveXmlFocus: {
        label: 'XML speichern: Fokus-Ausschnitt (.xml)',
        title:
          'Speichert den Fokus-Ausschnitt (Teilbaum mit zugehörigen Funktionsblöcken und Pool-Personen) als Teil-XML. ' +
          'Das gilt nicht als Sicherung des Gesamtstands; mit „Gesamtstand“ über den Bäumen sichert dieser Eintrag alles.',
      },
      focusXml: {
        label: 'Teil-XML: Fokus-Teilbaum speichern',
        title: 'Speichert den fokussierten Teilbaum mit zugehörigen Funktionsblöcken und Pool-Personen als Teil-XML',
        titleNeedsFocus: 'Zuerst an einer Kachel „Auf Teilbaum fokussieren“ wählen',
      },
      splitXml: { label: 'Teil-XML: Nach Bereichen/Abteilungen zerlegen …' },
      mergeXml: { label: 'Teil-XML: Zusammenführen (Merge) …' },
      carveOut: {
        label: 'Übergangs-Export: Gestrichene / Übergangs-Stellen (Neuer AG) …',
        title:
          'Erzeugt einen eigenen Datenstand für den neuen Arbeitgeber (§ 613a BGB, Übergangsmandat § 21a BetrVG): ' +
          'leeres IST, übertragene Stellen im SOLL mit Besetzungsvorschlägen',
      },
    },
    export: {
      label: 'Export / Weitergeben',
      title: 'Beschlussvorlage als Word-Datei, Organigramm als PowerPoint, per Outlook oder als CSV für Human Resources (Excel) weitergeben',
      word: { label: 'Word-Beschlussvorlage (.docx)', title: 'Beschlussvorlage als Word-Datei herunterladen' },
      outlook: { label: 'Outlook-Entwurf (.eml)' },
      copyMail: { label: 'Als Mail kopieren (Strg+V)' },
      pptxBoth: {
        label: 'PowerPoint: IST & SOLL (.pptx)',
        title:
          'Management Summary, IST- und SOLL-Organigramm (Top-Down, 16:9) mit BetrVG-Farbmarkierungen sowie Mitarbeiter-Pool als ' +
          'bearbeitbare PowerPoint-Datei; mit TOM auch die TOM-Bilanz',
      },
      pptxSoll: {
        label: 'PowerPoint: Nur SOLL-Organigramm (.pptx)',
        title: 'Nur das SOLL-Organigramm mit BetrVG-Farbmarkierungen und dem Mitarbeiter-Pool',
      },
      pptxIst: { label: 'PowerPoint: Nur IST-Organigramm (.pptx)', title: 'Nur das IST-Organigramm' },
      /** Zusatz zu den Hinweisen der PowerPoint-Einträge: Der Eintrag öffnet den Dialog mit der Sprachwahl */
      pptxLanguagesHint: 'Die Sprachen der Folien (Deutsch, Englisch, Französisch) wählen Sie im nächsten Schritt.',
      design: {
        label: 'PowerPoint-Design aus Vorlage laden …',
        labelActive: 'PowerPoint-Design: aktiv (ändern …)',
        title:
          'Liest eine lokale PowerPoint-Vorlage (.potx, .pptx) im Browser und übernimmt Schrift, Farben und den sicheren Bereich für die ' +
          'PowerPoint-Exporte; Logo, Master und Texte der Vorlage bleiben außen vor',
        titleActive: 'Die PowerPoint-Exporte verwenden das Design einer lokal gelesenen Vorlage: ändern oder zum Standardentwurf zurückkehren',
      },
      csvData: {
        label: 'CSV: Alle Daten für HR (.csv)',
        title: 'Daten für Human Resources: UTF-8 mit BOM, Semikolon und Dezimalkomma – öffnet direkt im deutschen Excel',
      },
      csvTom: { label: 'CSV: TOM-Bilanz (.csv)', titleUnavailable: 'Das TOM hat noch keine Funktionsblöcke' },
    },
    print: { label: 'Druckvorschau / PDF', title: 'Beschlussvorlage ansehen, drucken oder als PDF speichern' },
    help: { label: 'Hilfe: Kurzanleitung und Farblegende', title: 'Hilfe: Kurzanleitung, Farblegende und Tastenkürzel' },
  },

  /** Dialog „PowerPoint-Export“: Umfang und Sprachen der Folien wählen */
  pptxExport: {
    title: 'PowerPoint-Export',
    intro: 'Das Organigramm entsteht als bearbeitbare PowerPoint-Datei (16:9). Für jede gewählte Sprache wird eine eigene Datei erzeugt.',
    scopeLegend: 'Inhalt',
    scope: {
      both: 'IST & SOLL (mit Management Summary)',
      soll: 'Nur SOLL-Organigramm',
      ist: 'Nur IST-Organigramm',
    },
    languagesLegend: 'Sprachen der Folien',
    languagesHint:
      'Übersetzt werden Überschriften, Beschriftungen, Legenden und Prüfpunkte. Namen, Stellenbezeichnungen und eigene Texte ' +
      'bleiben unverändert; Gesetzesverweise bleiben deutsch (z. B. „§ 99 BetrVG“).',
    atLeastOne: 'Bitte mindestens eine Sprache wählen.',
    fileNames: (names: string) => `Dateinamen: ${names}`,
    multipleDownloads: (count: number) =>
      `Der Browser lädt ${count} Dateien nacheinander herunter und fragt dabei ggf. nach, ob er mehrere Dateien speichern darf.`,
    designActive: 'Das PowerPoint-Design der gewählten Vorlage gilt für alle Dateien.',
    cancel: 'Abbrechen',
    create: (count: number) => (count === 1 ? 'Datei erzeugen' : `${count} Dateien erzeugen`),
    success: (fileNames: readonly string[], withDesign: boolean) => {
      const design = withDesign ? ' im Design der gewählten Vorlage' : ''
      return fileNames.length === 1
        ? `PowerPoint-Datei „${fileNames[0]}“ erzeugt (Download-Ordner des Browsers)${design}.`
        : `${fileNames.length} PowerPoint-Dateien erzeugt (Download-Ordner des Browsers): ${fileNames.join(', ')}${design}.`
    },
    error:
      'Die PowerPoint-Datei konnte nicht erzeugt werden. Bitte den Stand als Markdown (.md) sichern und die Seite neu laden.',
    errorPartial: (done: number, total: number) =>
      `Von ${total} PowerPoint-Dateien wurden ${done} erzeugt, dann trat ein Fehler auf. Bitte den Stand als Markdown (.md) sichern und die Seite neu laden.`,
  },

  /** Klarnamen der Standorte nach Kürzel (die Kürzel selbst stehen in den Daten und bleiben unverändert) */
  locations: {
    FRA: 'Frankfurt am Main',
    DUS: 'Düsseldorf',
    HAM: 'Hamburg',
    ESS: 'Essen',
    HAN: 'Hannover',
    MUE: 'Münster',
    BRE: 'Bremen',
    ROT: 'Rottweil',
    SBR: 'Saarbrücken',
    PAR: 'Paris',
    TUN: 'Tunis',
    EXT: 'Extern',
  },

  /** Strukturrollen der Stellen, in der Reihenfolge der Auswahl */
  structureRoles: STRUCTURE_ROLES,

  // Bereiche der Phase 2 (siehe areas/types.ts): Jeder liegt in einer eigenen Datei mit allen drei Sprachfassungen.
  balanceText: AREAS.balanceText.de,
  cockpit: AREAS.cockpit.de,
  common: AREAS.common.de,
  edit: AREAS.edit.de,
  explorer: AREAS.explorer.de,
  findings: AREAS.findings.de,
  governance: AREAS.governance.de,
  hearing: AREAS.hearing.de,
  help: AREAS.help.de,
  mandateText: AREAS.mandateText.de,
  perimeterText: AREAS.perimeterText.de,
  personText: AREAS.personText.de,
  pool: AREAS.pool.de,
  quickInput: AREAS.quickInput.de,
  scenarioText: AREAS.scenarioText.de,
  scenarioUi: AREAS.scenarioUi.de,
  summary: AREAS.summary.de,
  tom: AREAS.tom.de,
  tomText: AREAS.tomText.de,
  transfer: AREAS.transfer.de,
  tree: AREAS.tree.de,
}

/** Typ aller Wörterbücher: Englisch und Französisch haben genau die Schlüssel des Deutschen. */
export type Messages = typeof de
