# BR-OrgBoard

Web-App für den Betriebsrat, die vollständig im Browser läuft: IST- und SOLL-Organisation gegenüberstellen,
mitbestimmungsrelevante Änderungen nach BetrVG sofort erkennen und daraus eine Beschlussvorlage erzeugen –
zum Drucken, als PDF, als Word-Datei, als [PowerPoint-Organigramm](#powerpoint-organigramm-ist-und-soll), als Outlook-Mail oder
als Markdown-Datei. Für größere Vorhaben wie einen
Teilbetriebsübergang plant der zweite Reiter, der [TOM-Designer](#größere-vorhaben-planen-tom-designer-fte), das SOLL
in FTE je Funktionsblock. Eine Planstelle können sich mehrere Teilzeitkräfte teilen
([n:1-Besetzung](#teilzeit-und-job-sharing-mehrere-personen-je-stelle-n1)): Die Prüfungen des Betriebsrats zählen dann
Köpfe, die Planung in FTE das Stellenvolumen. Wer im SOLL ohne Stelle ist, liegt in einem von
[zwei Pools](#stelle-und-person-trennen-mitarbeiter-pool) (Verbleib ungeklärt bzw. Übergang nach § 613a BGB); für den
Betriebsübergang erzeugt der [Übergangs-Export](#übergang-zum-neuen-arbeitgeber-besetzungsvorschläge-und-carve-out-export)
den Datenstand des neuen Arbeitgebers, und [CSV (Excel)](#csv-für-human-resources-excel) bereitet die Daten für Human
Resources auf; die von HR bearbeitete Datei lässt sich als
[Rücklauf](#hr-rücklauf-bearbeitete-csv-als-neuer-soll-stand) wieder einlesen. Das
[Restrukturierungs-Cockpit](#restrukturierungs-cockpit-bilateral-bank-se-und-käufer-niederlassung), der dritte Reiter, bildet den
Teilbetriebsübergang bilateral ab: Bank SE und Käufer-Niederlassung in einem Projekt, drei Bilanzen (Köpfe, Kapazität, Funktionen),
das [TSA](#tsa-im-tom-kapazität-laufzeit-und-lebenszyklus) mit Auslaufwarnung,
[Szenarien](#szenario-manager-management-plan-und-br-gegenentwurf) (Management-Plan und BR-Gegenentwurf), der
[Organisations-Explorer](#organisations-explorer-einheiten-perimeter-triage-und-reifegrad) mit Triage der Einheiten und der
[Fristenwächter des Übergangsmandats](#fristenwächter-des-übergangsmandats) nach § 21a BetrVG. Für die Sitzung gibt es den
[Fristenwächter nach § 99 Abs. 3 BetrVG und die Beschlussfassung je Maßnahme](#fristenwächter-und-beschlussfassung)
direkt in der App; [Menüs, Tastenkürzel, Rückgängig und Wiederholen](#bedienung-menüs-tastenkürzel-rückgängig-und-wiederholen)
fassen die Bedienung zusammen. Die Oberfläche gibt es auf
[Deutsch, Englisch und Französisch](#mehrsprachigkeit-deutsch-englisch-französisch); die PowerPoint-Folien lassen sich in bis zu
drei Sprachen erzeugen, die Beschlussvorlagen für den Betriebsrat bleiben immer deutsch.

## Starten

```bash
npm install
npm run dev
```

Danach <http://localhost:5173> im Browser öffnen. Blockiert PowerShell den Aufruf von `npm`
(Execution Policy), stattdessen `npm.cmd run dev` verwenden.

| Befehl          | Zweck                                         |
| --------------- | --------------------------------------------- |
| `npm run dev`   | Entwicklungsserver (nur auf `localhost`)      |
| `npm test`      | Tests der Regeln, des Parsers und des Exports |
| `npm run lint`  | Statische Prüfung                             |
| `npm run build` | Typprüfung und Produktions-Build nach `dist/` |
| `npm run build:standalone` | Einzelne Offline-Datei nach `dist-standalone/BR-OrgBoard-Offline.html` |
| `npm run version:bump` | Zählt die Version in `src/version.ts` hoch (`-- --dry` zeigt nur die Vorschau) |
| `npm run hooks:install` | Aktiviert den Pre-Commit-Hook der automatischen Versionierung (einmalig je Klon) |

Für einen Start per Doppelklick unter Windows kann `BR-OrgBoard-Start.cmd` im Repository-Root
verwendet werden. Das Skript sucht Node.js ab Version 22.12 (zuerst im `PATH`, dann in
`%ProgramFiles%\nodejs`, `%LOCALAPPDATA%\Programs\nodejs` und in entpackten ZIP-Ordnern unter
`%LOCALAPPDATA%\node-v*`), installiert bei Bedarf die Abhängigkeiten mit `npm ci`, startet den
Dev-Server auf `127.0.0.1` (Port 5173 oder dem nächsten freien) und öffnet den Standardbrowser.
Das Fenster muss geöffnet bleiben, solange gearbeitet wird; Fehlermeldungen bleiben darin lesbar.

Der Standalone-Build in `dist-standalone/` bettet JavaScript und CSS einschließlich dynamischer
Chunks (unter anderem des Word-Exports) in eine HTML-Datei. Diese Datei kann direkt per
`file:///` geöffnet werden. Chromium-basierte Browser unterstützen die dafür verwendeten
Browser-APIs; andere Browser können lokale Datei- oder Download-Beschränkungen haben.

Die Tests der XML-Datei laufen in `jsdom` (Entwicklungsabhängigkeit), weil sie `DOMParser` und `XMLSerializer` des
Browsers brauchen. Die App selbst kommt für XML ohne zusätzliche Bibliothek aus.

## Hosting auf GitHub Pages

Bei jedem Push auf den Branch `main` prüft der Workflow [deploy.yml](./.github/workflows/deploy.yml) zuerst mit
`npm run lint` und `npm test`, baut dann die App und veröffentlicht den Inhalt von `dist/` auf GitHub Pages.
Schlägt Lint oder ein Test fehl, wird nichts veröffentlicht; die zuletzt veröffentlichte Fassung bleibt online.

Einmalig einrichten: im GitHub-Repository unter **Settings → Pages → Build and deployment** als **Source**
den Eintrag **GitHub Actions** wählen. Die App ist danach unter
`https://<benutzername>.github.io/<repository>/` erreichbar.

Die Seite ist öffentlich erreichbar. Im kostenlosen GitHub-Tarif muss auch das Repository öffentlich sein;
Quelltext und Beispieldaten sind dann für alle einsehbar.

## Versionsanzeige und automatische Versionierung

Die App zeigt ihre Version neben dem Titel und unten in der Kurzanleitung, z. B. `v1.0.3 · 07.12.2026 12:15`. Der Knopf daneben
kopiert `BR-OrgBoard v1.0.3 (07.12.2026 12:15)` in die Zwischenablage; das lässt sich in eine Fehlermeldung oder E-Mail einfügen
und benennt eindeutig die Fassung. Funktioniert die Clipboard-API nicht (etwa bei der lokal geöffneten Offline-Datei oder ohne
Berechtigung), kopiert ein verstecktes Textfeld; geht auch das nicht, steht „Kopieren nicht möglich“ da.

Die Angabe liegt in [src/version.ts](./src/version.ts) und steckt damit in jedem Build: auf GitHub Pages, im Entwicklungsserver und in
der Offline-Datei. Der Zeitpunkt ist der des Commits, nicht der des Builds.

Ein Pre-Commit-Hook ([.githooks/pre-commit](./.githooks/pre-commit)) zählt die Patch-Version bei jedem Commit um 1 hoch und nimmt
`src/version.ts` in denselben Commit auf. Git-Hooks gelten nicht automatisch in einem Klon; einmalig aktivieren:

```bash
git config core.hooksPath .githooks   # oder: npm run hooks:install
```

Nicht hochgezählt wird, wenn

- `src/version.ts` von Hand geändert und gestaged ist (z. B. `v2.0.0` für einen größeren Sprung): die Datei bleibt, wie sie ist.
  Ungestagte Änderungen daran lässt der Hook ebenfalls unberührt und weist darauf hin;
- nichts gestaged ist (etwa bei `git commit --amend` ohne neue Änderungen) oder der Commit Pfade nennt (`git commit <pfad>`; dabei
  arbeitet Git mit einem temporären Index, in den die Änderung des Hooks nicht zurückfände);
- `node` nicht im `PATH` liegt (der Hook meldet das und lässt den Commit zu) oder mit `git commit --no-verify` committet wird.

Schlägt das Skript fehl, etwa weil die Zeilen `version:` oder `builtAt:` in `src/version.ts` fehlen, bricht der Commit mit einer
Meldung ab. Der Hook braucht `node` ab Version 20. Als Shell-Skript braucht er das Zeilenende LF; [.gitattributes](./.gitattributes)
erzwingt es auch bei `core.autocrlf=true`. Ein im System oder global gesetzter `core.hooksPath` gilt in diesem Repository nicht mehr,
sobald der lokale gesetzt ist.

`npm run version:bump` zählt ohne Commit hoch, `npm run version:bump -- --dry` zeigt nur die Vorschau.

## Arbeitsablauf

1. **IST erfassen:** Stellen per Schnelleingabe, CSV-Datei oder aus der Zwischenablage (Excel, PeopleSphere-Export)
   einlesen und „Als IST-Zustand laden“ wählen – oder mit „Leere Organisation beginnen“ die Kacheln im IST-Baum selbst
   anlegen, bearbeiten und per Drag & Drop ordnen. Der SOLL-Baum startet als Kopie und folgt dem IST, solange dort
   nichts geplant ist.
2. **IST korrigieren:** Eine spätere Korrektur im IST wird im SOLL nachgeführt, soweit die Angabe dort noch dem alten
   IST entspricht. Geplante Änderungen bleiben erhalten; es entstehen keine Scheinbefunde. „IST nach SOLL übertragen“
   verwirft die Planung und setzt das SOLL wieder auf das IST.
3. **SOLL nachbauen:** Kacheln im SOLL-Baum per Drag & Drop umhängen, Grade über das Auswahlfeld ändern,
   Stellen ergänzen, bearbeiten oder entfernen und vakante Stellen mit einer vorhandenen Person
   [besetzen](#vakante-stelle-mit-einer-vorhandenen-person-besetzen). Wird eine besetzte Stelle entfernt, lässt sich die
   Person im [Mitarbeiter-Pool](#stelle-und-person-trennen-mitarbeiter-pool) parken. Jede Änderung wird sofort markiert.
   „Rückgängig“ (Strg+Z) und „Wiederholen“ (Strg+Y) gelten für IST, SOLL, Pool, TOM und Beschlüsse, ebenso für Szenarien, die
   Triage der Einheiten und das Ausscheiden (je Gesellschaft, siehe [Restrukturierungs-Cockpit](#zwei-gesellschaften-ein-projekt-bank-se-und-käufer-niederlassung)).
4. **Sichern:** Im Menü **Datei / Projekt** lädt „Markdown (.md) sichern“ die Beschlussvorlage samt Datenstand herunter
   (Download-Ordner des Browsers); „XML speichern (.xml)“ sichert denselben Datenstand ohne Vorlagentext als
   [XML-Datei](#aufbau-der-xml-datei), bei einem Projekt mit Käufer-Niederlassung und Cockpit-Angaben das ganze Projekt. Große
   Organisationen lassen sich über die Einträge „Teil-XML: …“ desselben Menüs in
   Teilbäume [zerlegen und wieder zusammenführen](#große-organisationen-1000-stellen-und-mehr-suche-fokus-teil-xml). Für die
   revisionssichere Ablage die Datei in ein eigenes, nicht öffentliches Git-Repository legen und committen – nicht in dieses.
5. **Weitergeben:** Das Menü **Export / Weitergeben** gibt die Vorlage als Word-Datei oder Outlook-Entwurf aus und das
   Organigramm als [PowerPoint-Datei](#powerpoint-organigramm-ist-und-soll), „Druckvorschau / PDF“
   druckt die Vorlage, siehe [Exportformate](#exportformate); die Daten für Human Resources gehen als
   [CSV für Excel](#csv-für-human-resources-excel) hinaus, die bearbeitete Datei kommt als
   [Rücklauf](#hr-rücklauf-bearbeitete-csv-als-neuer-soll-stand) zurück.
6. **Wieder öffnen:** „Vorlage öffnen (.md)“ oder „XML öffnen (.xml)“ (Menü **Datei / Projekt**) stellt IST, SOLL, Pool, TOM,
   Beschlüsse und Sitzungsdaten aus der Datei wieder her; die XML-Datei auch Szenarien, Triage der Einheiten, Ausscheiden und
   die Käufer-Niederlassung, soweit sie darin stehen.
7. **Folgesitzung:** „SOLL als neues IST übernehmen“ macht den beschlossenen Stand zur Ausgangslage. Die Befunde
   beginnen von vorn, und Fälle aus der vorigen Sitzung tauchen nicht erneut auf. Eine Ausnahme ist der
   Mitarbeiter-Pool: Wer ohne Planstelle ist, bleibt ein ungeklärter Fall und im Pool, bis er eine Stelle erhält oder als
   ausgeschieden entfernt wird.
8. **Teilbetriebsübergang bilateral planen:** Bei einem Betriebsübergang mit TSA bündelt das
   [Restrukturierungs-Cockpit](#restrukturierungs-cockpit-bilateral-bank-se-und-käufer-niederlassung) die Bank SE und die
   Käufer-Niederlassung in einem Projekt: Bilanzen, TSA, Szenarien, Triage der Einheiten und die Frist des Übergangsmandats.

### Bedienung: Menüs, Tastenkürzel, Rückgängig und Wiederholen

Die Kopfzeile bündelt die Aktionen in zwei Menüs, einer Druckvorschau und der Hilfe:

| Element                 | Inhalt                                                                                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Datei / Projekt**     | Vorlage öffnen (.md), XML öffnen (.xml), Markdown (.md) sichern, XML speichern (.xml) (das ganze Projekt, auch mit der Käufer-Niederlassung) bzw. „XML speichern: Fokus-Ausschnitt“, „Teil-XML: Fokus-Teilbaum speichern“, „Teil-XML: Nach Bereichen/Abteilungen zerlegen …“, „Teil-XML: Zusammenführen (Merge) …“ und „Übergangs-Export: Gestrichene / Übergangs-Stellen (Neuer AG) …“ |
| **Export / Weitergeben**| Word-Beschlussvorlage (.docx; während der Erzeugung dreht sich ein Symbol am Menü), Outlook-Entwurf (.eml), „Als Mail kopieren (Strg+V)“, „PowerPoint: IST & SOLL (.pptx)“, „PowerPoint: Nur SOLL-Organigramm (.pptx)“, „PowerPoint: Nur IST-Organigramm (.pptx)“ (jeder öffnet den Dialog „PowerPoint-Export“ zur Wahl von Umfang und Sprachen; während der Erzeugung dreht sich ein Symbol am Menü), „PowerPoint-Design aus Vorlage laden …“ (bei aktivem Design „PowerPoint-Design: aktiv (ändern …)“, siehe [PowerPoint im Design Ihrer Vorlage](#powerpoint-im-design-ihrer-vorlage)), „CSV: Alle Daten für HR (.csv)“ und „CSV: TOM-Bilanz (.csv)“ |
| **Druckvorschau / PDF** | Vorschau mit „Drucken / Als PDF speichern“ (blau hervorgehoben)                                                                                                         |
| **?** (Hilfe)           | „Kurzanleitung & Farblegende“: der Ablauf in drei Schritten, die Bedeutung der Farben (Gelb, Grün, Lila, Rot, Blau und weitere Kennzeichnungen), die Tastenkürzel, der Abschnitt „Restrukturierungs-Cockpit & TSA“, ein Hinweis zu PowerPoint im Firmendesign und der Hinweis auf die lokale Verarbeitung; unten steht die Version samt Kopierknopf |
| **DE \| EN \| FR**      | Umschalter für die Sprache der Oberfläche, siehe [Mehrsprachigkeit](#mehrsprachigkeit-deutsch-englisch-französisch) |
| **Version** (neben dem Titel) | Dezentes Etikett wie `v1.0.3 · 07.12.2026 12:15`; der Knopf daneben kopiert `BR-OrgBoard v1.0.3 (07.12.2026 12:15)` in die Zwischenablage, etwa für eine Fehlermeldung. Siehe [Versionsanzeige](#versionsanzeige-und-automatische-versionierung) |

Die Menüs lassen sich mit der Maus und der Tastatur bedienen (Pfeiltasten, Pos1/Ende, Esc schließt und gibt den Fokus zurück).
Einträge, die gerade nicht möglich sind (z. B. „Teil-XML: Fokus-Teilbaum speichern“ ohne Fokus), sind abgeblendet.

**Reiter und Gesellschaft:** Unter der Kopfzeile stehen die Leiste „Gesellschaft“ (Umschalter „Bank SE“ | „Käufer-Niederlassung“ und
Fristen-Chip des Übergangsmandats, siehe [Zwei Gesellschaften, ein Projekt](#zwei-gesellschaften-ein-projekt-bank-se-und-käufer-niederlassung))
und drei Reiter: **Organigramm (IST / SOLL)**, **TOM-Designer (FTE-Planung)** und **Restrukturierungs-Cockpit**. Die Pfeiltasten, Pos1
und Ende wechseln zwischen den Reitern.

**Rückgängig und Wiederholen:** Beide Schaltflächen stehen im Organigramm-Reiter und im TOM-Designer. „Rückgängig“ nimmt die
letzte Änderung an IST, SOLL, Pool, TOM, Szenarien, Triage der Einheiten, Ausscheiden oder an den Beschlüssen der aktiven
Gesellschaft zurück, „Wiederholen“ stellt sie wieder her. Im Restrukturierungs-Cockpit gibt es nur die Tastenkürzel, und sie wirken
dort auf die Bank SE, deren Datenstand die Eingaben des Cockpits ändern. Jede neue Änderung
beendet das Wiederholen (das Verworfene lässt sich dann nicht mehr zurückholen). Zusammengehörige Eingaben (die Ziffern eines
Zahlenfelds, die Anmerkung zu einem Beschluss) bilden einen Schritt.

| Tastenkürzel                 | Wirkung                                                                                         |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| Strg+Z (Mac: Cmd+Z)          | Rückgängig                                                                                      |
| Strg+Y oder Strg+Umschalt+Z  | Wiederholen                                                                                     |
| Strg+F                       | Springt in die Suche über den Bäumen (nur im Organigramm-Reiter, sonst bleibt es die Suche des Browsers) |

In Eingabefeldern (Text, Zahl, Auswahl) und bei geöffnetem Dialog gelten die Kürzel nicht: Dort bleibt Strg+Z das Rückgängig des
Browsers für den eingegebenen Text. Auf einem Kontrollkästchen oder Optionsfeld gelten sie.

### Mehrsprachigkeit: Deutsch, Englisch, Französisch

Der Umschalter **DE | EN | FR** am rechten Rand der Kopfzeile ([LanguageSwitch.tsx](./src/components/LanguageSwitch.tsx)) wechselt
die Sprache der Oberfläche. Voreingestellt ist Deutsch, auch bei englischem oder französischem Browser. Der Browser merkt sich
die Wahl (nur das Kürzel, siehe [Datenschutz](#datenschutz)); Seitensprache (`<html lang>`) und Seitentitel wechseln mit.

- **Übersetzt ist die ganze Oberfläche:** Kopfzeile, Reiter und Menüs, die Sitzungsdaten, Schnelleingabe und Hilfe, Organigramm
  mit Kacheln, Suche, Filter und Fokus, Mitarbeiter-Pool und seine Dialoge, der Bearbeiten-Dialog, die Dialoge zum Besetzen,
  Teil-XML, Zusammenführen und Übergangs-Export, der Dialog „PowerPoint-Export“ und das PowerPoint-Design, Zusammenfassung,
  Governance- und OBS-Hinweise, Fristenwächter und Beschlussfassung, der TOM-Designer mit Szenario-Leiste, das
  Restrukturierungs-Cockpit mit Organisations-Explorer, die Kurzanleitung samt Farblegende,
  die Versionsanzeige, alle Meldungen und Rückfragen sowie der Rahmen der Druckvorschau. Auch die Texte der Prüfpunkte
  (Kachel-Tooltips, Pool, Beschlusskarten, Governance, TOM-Hinweise, Bilanzen und Fristen des Cockpits) erscheinen in der gewählten Sprache. Namen,
  Stellenbezeichnungen, Abteilungen, Begründungen und Hinweise sind Eingaben und bleiben in jeder Sprache, wie sie erfasst sind.
- **Beschlussvorlagen und Dateien bleiben deutsch.** Druckvorschau / PDF, Word, Markdown und Outlook-Entwurf entstehen unabhängig
  von der Sprache der Oberfläche immer auf Deutsch, denn die Gremiensprache nach BetrVG ist Deutsch; ebenso das Aufforderungsschreiben
  zur internen Ausschreibung nach § 93 BetrVG. Ebenso bleiben die
  Dateien deutsch, die HR und der neue Arbeitgeber weiterverarbeiten: XML (Gesamtstand, Teil-XML, Übergangs-Export, Käufer-XML) und die
  CSV-Dateien „Alle Daten für HR“ und „TOM-Bilanz“ mit Spaltennamen und Zustandswerten, ebenso alle Dateinamen. Bei englischer
  oder französischer Oberfläche steht das in den Tooltips der Einträge und in der Druckvorschau.
- **Einlesen in mehreren Sprachen:** Schnelleingabe, Excel-Kopie und HR-Rücklauf erkennen auch englische und französische
  Spaltennamen, Werte, Standorte, Vakanzmarker und Stellenbezeichnungen (siehe
  [Englische und französische Spaltennamen](#englische-und-französische-spaltennamen)), unabhängig von der Sprache der Oberfläche.
- **PowerPoint in bis zu drei Sprachen:** Die drei PowerPoint-Einträge öffnen den Dialog „PowerPoint-Export“ mit vorgewähltem
  Umfang und der Sprache der Oberfläche als vorgewählter Sprache. Je gewählter Sprache entsteht eine eigene Datei
  (`…_DE.pptx`, `…_EN.pptx`, `…_FR.pptx`, immer in dieser Reihenfolge); der Browser lädt sie nacheinander mit kurzer Pause
  und fragt dabei gegebenenfalls, ob er mehrere Dateien speichern darf. Die Sprache der Texte in der Datei (`de-DE`, `en-GB`,
  `fr-FR`) steuert die Rechtschreibprüfung von PowerPoint. Ein geladenes [Design einer Vorlage](#powerpoint-im-design-ihrer-vorlage)
  gilt für alle Dateien.
- **Was in den Folien übersetzt wird:** Überschriften, Beschriftungen, Legende, Badges der Prüfpunkte, Management Summary,
  TOM-Bilanz, Pool-Folien, Fußzeile und die Namen der Objekte in der PowerPoint-Auswahlliste. Zahlen und Datum folgen der Sprache
  (`6,0` bzw. `6.0` FTE, `07.12.2026` bzw. `07/12/2026`); auf Französisch heißt die Einheit ETP. **Gesetzesverweise bleiben
  deutsch** („§ 99 BetrVG“, „§ 613a BGB“), und deutsche Fachbegriffe stehen in Klammern, wo es keine Entsprechung gibt
  („Regelungsabrede“, „Betriebsänderung“). Die von der TOM-Planung erzeugten Hinweise an Personen im Pool sind gespeicherte
  Eingaben und bleiben deutsch, ebenso der Zusatz „Ausschnitt <Bereich>“, den ein Fokus-Ausschnitt an den Titel hängt (er entsteht
  für alle Formate gemeinsam).
- **Grenzen:** Fehlertexte der Dateiformate (zum Beispiel beim Lesen einer fehlerhaften XML- oder Markdown-Datei) entstehen in den
  Lesern auf Deutsch; bei englischer oder französischer Oberfläche steht davor ein Satz in der Sprache, danach die deutsche
  Originalmeldung. Meldungen, die schon auf dem Bildschirm stehen (Hinweise nach einer Aktion, Warnungen beim Einlesen, die
  Hinweise im Ergebnis der Überführung im TOM-Designer), behalten beim Umschalten die Sprache, in der sie entstanden sind. Neue
  Funktionsblöcke im TOM-Designer erhalten den Standardnamen der aktuellen Sprache, danach sind ihre Namen Eingaben; ebenso die
  vorgeschlagenen Namen neuer Szenarien („Management-Plan“, „BR-Gegenentwurf“). Hinweise
  an Personen im Pool, die die TOM-Planung erzeugt, und Begründungen sind gespeicherte Eingaben und bleiben deutsch.
- **Übersetzungen prüfen:** Die englischen und französischen Texte, vor allem die arbeitsrechtlichen Begriffe, sind sinngemäß
  gewählt und auf einheitliche Begriffe und Typografie geprüft, aber weder von Muttersprachlern noch rechtlich. Vor dem
  offiziellen Gebrauch sollten Muttersprachler bzw. die Rechtsabteilung sie lesen.
- **Texte ändern oder eine Sprache ergänzen:** Die Wörterbücher stehen in [src/i18n/](./src/i18n). Die Oberfläche besteht aus
  Bereichen in [src/i18n/areas/](./src/i18n/areas) (`edit.ts`, `pool.ts`, `tree.ts`, `findings.ts`, `governance.ts`, `app.ts` …);
  zum Restrukturierungs-Cockpit gehören `cockpit.ts`, `explorer.ts` und `scenarioUi.ts` (Oberfläche) sowie `balanceText.ts`,
  `personText.ts`, `scenarioText.ts`, `mandateText.ts` und `perimeterText.ts` (Texte der Auswertungen);
  jede Datei enthält Deutsch, Englisch und Französisch nebeneinander, `de.ts`, `en.ts` und `fr.ts` setzen sie zusammen (dazu
  Kopfzeile, Reiter und Menüs). Die Folientexte stehen in [pptx/](./src/i18n/pptx). Englisch und Französisch haben den Typ des
  Deutschen: Fehlt ein Schlüssel, scheitert `tsc -b`. Die Tests prüfen zusätzlich, dass nichts unübersetzt oder unfertig bleibt
  (Ausnahmen stehen im jeweiligen Bereich unter `exemptions`), dass jede Übersetzung die übergebenen Angaben (Namen, Zahlen,
  Datum) nennt, dass das Französische geschützte Leerzeichen vor `:`, `;`, `!`, `?` und `%` setzt, dass das Deutsche den Texten
  der Beschlussvorlage entspricht und dass in den englischen und französischen Oberflächen und Folien kein deutscher Text
  steht ([testDom.ts](./src/i18n/testDom.ts)). Funktionen, die Text erzeugen (Prüfhinweise, Governance, TOM, Bilanzen,
  Fristenwächter, Import-Meldungen),
  nehmen als letzten Parameter die Sprache (`locale = 'de'`); ohne Angabe entsteht der deutsche Text der Beschlussvorlage.

### Fristenwächter und Beschlussfassung

Zu den zustimmungspflichtigen Einzelmaßnahmen (§ 99 BetrVG) gehören die Wochenfrist des Betriebsrats und die Beschlussfassung.
Beides steht in der App, nicht erst nach dem Export in Word.

**Fristenwächter (§ 99 Abs. 3 BetrVG):** In den Sitzungsdaten gibt es die Felder **„Unterrichtung eingegangen am“** und
**„Unterrichtung vollständig“** ([hearing.ts](./src/utils/hearing.ts), `calculateHearingDeadline` in
[betrvg.ts](./src/utils/betrvg.ts)). Die Frist des Betriebsrats für die Verweigerung der Zustimmung beträgt eine Woche
nach der Unterrichtung; verweigert er nicht fristgerecht schriftlich unter Angabe von Gründen, gilt die Zustimmung als erteilt.

- **Berechnung:** Eingang plus sieben Kalendertage (§§ 187, 188 BGB); fällt das Ende auf einen Samstag oder Sonntag, gilt der nächste
  Montag (§ 193 BGB). Am Fristtag selbst läuft die Frist noch („heute letzter Tag“). **Gesetzliche Feiertage kennt die
  Berechnung nicht**; im Zweifel nachrechnen bzw. rechtlich prüfen lassen. Das Badge sagt es dazu.
- **Anzeige:** „Fristablauf § 99 Abs. 3: Mo., 14.12.2026 · noch 7 Tage“, grün bei drei und mehr Tagen, gelb bei ein bis zwei Tagen,
  rot am letzten Tag und nach Ablauf (dann mit dem Hinweis, dass die Zustimmung als erteilt gilt). Ist die Unterrichtung
  **unvollständig** (Haken entfernt), läuft die Frist noch nicht: blau „Frist angehalten: Unterrichtung unvollständig“, dazu der
  Hinweis, fehlende Angaben und Unterlagen schriftlich nachzufordern, und zur Sicherheit das Fristende, das sich bei einem Lauf
  ab Eingang ergäbe.
- **Speicherung:** Markdown `unterrichtung_am` und `unterrichtung_vollstaendig: false`, XML `<eingangUnterrichtung>` und
  `<unterrichtungVollstaendig>false</unterrichtungVollstaendig>` (nur wenn gesetzt; ältere Dateien bleiben unverändert). Die
  Beschlussvorlage nennt Eingang und Fristende im Kopf („Unterrichtung / Frist (§ 99 Abs. 3 BetrVG)“, ohne Datum entfällt die
  Zeile). Die Frist gehört zum Verfahren beim Alt-Arbeitgeber: Der [Übergangs-Export](#übergang-zum-neuen-arbeitgeber-besetzungsvorschläge-und-carve-out-export) übernimmt sie nicht.
- Die Fristberechnung ist eine Hilfe und keine Rechtsberatung.
- Die Frist des Übergangsmandats (§ 21a BetrVG) überwacht ein eigener
  [Fristenwächter im Restrukturierungs-Cockpit](#fristenwächter-des-übergangsmandats).

**Beschlussfassung (§ 99 BetrVG):** Im Organigramm-Reiter steht unter den Befunden die einklappbare Karte **„Beschlussfassung
(§ 99 BetrVG)“** (nur wenn es zustimmungspflichtige Maßnahmen im Zuständigkeitsbereich gibt; [decisions.ts](./src/utils/decisions.ts)).
Je Maßnahme, in der Nummerierung von Abschnitt 2 der Vorlage:

- **Offen**, **Zugestimmt**, **Verweigert** oder **Vertagt / Fristverlängerung**;
- bei *Verweigert* die Gründe nach **§ 99 Abs. 2 Nr. 1 bis 6 BetrVG** (Auswahl mit Wortlaut in Kurzfassung,
  `SECTION_99_REASONS` in [betrvg.ts](./src/utils/betrvg.ts)) und eine Begründung;
- bei *Vertagt* ein Fristdatum (nachgeforderte Unterlagen, Fristverlängerung);
- bei *Zugestimmt* und *Vertagt* eine Anmerkung.

Gesetzte Beschlüsse füllen die Beschlussvorlage vor: In der **Tabelle** ist das Feld angekreuzt (`[x]` in Markdown und Vorschau,
angehaktes Kontrollkästchen in Word), im **Einzelfall** stehen die Zeile „Beschluss des Betriebsrats“, die Verweigerungsgründe mit
Nummer und Wortlaut samt Begründung und das Fristdatum. Offene Maßnahmen behalten die leeren Felder wie bisher, auch die Felder
für die Abstimmung (Ja/Nein/Enthaltung) bleiben zum Ausfüllen. Das gilt für Druckvorschau, Word, Markdown, Outlook-Entwurf
und kopierte Mail.

Der Beschluss gehört zur **Maßnahme und zur betroffenen Person**: Schlüssel ist `Art|Stellen-ID|Person` (z. B.
`VERSETZUNG_99|P004|david`). Besetzt später jemand anderes die Stelle, ist es eine neue Maßnahme ohne Beschluss; ändert sich nur
die Maßnahme selbst (z. B. ein anderer Grade), bleibt der Beschluss stehen und ist zu prüfen. Er ist Teil des Datenstands:

- **Rückgängig / Wiederholen** gelten für Beschlüsse; „IST nach SOLL übertragen“ und „SOLL als neues IST übernehmen“ verwerfen sie
  mit den Maßnahmen (die Rückfrage nennt es; „Rückgängig“ holt sie zurück).
- **Dateien:** Markdown `beschluesse:` (je Beschluss `schluessel`, `status` = `zugestimmt`, `verweigert` oder `vertagt`, `gruende`,
  `frist`, `notiz`) und XML `<decisions><decision key status reasons extensionUntil><note/></decision></decisions>`; Dateien ohne
  Beschlüsse bleiben unverändert und ältere Dateien lassen sich öffnen. Ein Fokus-Ausschnitt enthält nur die Beschlüsse zu seinen
  eigenen Maßnahmen. **Teil-XML und Übergangs-Export tragen keine Beschlüsse**, und das Zusammenführen lässt die Beschlüsse des
  Gesamtstands unberührt.
- Die Karte ersetzt nicht die Beschlussfassung im Gremium; sie hält deren Ergebnis fest.

### Reorganisation in zwei Sitzungen: Ausschreibung (§ 93), dann Besetzung (§ 99)

1. **Sitzung 1:** Im SOLL eine neue Stelle ohne Namen anlegen (Name leer, „vakant“ oder „N.N.“). Sie erscheint in
   Abschnitt 3 der Vorlage (interne Ausschreibung, § 93), nicht als Einstellung. Vorlage als Markdown sichern.
2. **Sitzung 2:** Die Markdown-Datei öffnen und „SOLL als neues IST übernehmen“ wählen. Dann die Stelle besetzen,
   indem Name (und Personalnummer) der Person eingetragen werden:
   - **Externe Person** (im IST nicht vorhanden): Zugang bzw. Einstellung (§ 99), Abschnitt 2.
   - **Person aus dem IST** (Stellenwechsel): Versetzung (§ 99) samt Höher- oder Rückgruppierung, wenn sich der Grade
     ändert. Ihre bisherige Stelle wird, wenn sie im SOLL ohne Besetzung bleibt, zur Nachbesetzung nach § 93.

### Vakante Stelle mit einer vorhandenen Person besetzen

Im SOLL-Baum gibt es zwei Wege, die Person einer besetzten Stelle auf eine Vakanz zu setzen:

- **Drag & Drop:** Eine besetzte Kachel auf die vakante ziehen. Die App fragt nach, statt still zu unterstellen:
  *Stelle besetzen* (empfohlen) oder *Als Führungskraft unterstellen*. Beim Besetzen folgt die Frage, ob die bisherige
  Stelle der Person nachbesetzt wird (*Ja, als vakant markieren*) oder entfällt (ihre Unterstellten rücken dann auf).
- **Ohne Maus:** An jeder vakanten Kachel die Schaltfläche „Mit vorhandener Person besetzen“ wählen, die Person über
  Suche und Liste auswählen (auch per Tastatur oder Touch; ein Doppelklick auf einen Listeneintrag bestätigt ihn sofort)
  und dieselbe Frage zur bisherigen Stelle beantworten.

Beim Besetzen wechseln Name, Personalnummer und Status intern/extern auf die vakante Stelle. Titel, Strukturrolle,
Grade, Abteilung, Standort und Führungskraft der Stelle bleiben, denn das ist die ausgeschriebene Stelle. Die Meldung
nach dem Besetzen nennt, was erkannt wurde, z. B. „P012 mit Emil Probe [b10003] besetzt (§ 99 Versetzung,
Höhergruppierung G9 → G11 erkannt). P005 wird zur Nachbesetzung vakant (Ausschreibung § 93 prüfen).“ Ein Drop auf eine
besetzte Kachel unterstellt weiterhin direkt.

### Stelle und Person trennen: Mitarbeiter-Pool

Stelle und Person sind getrennt: Die ID kennzeichnet die Planstelle, die Person kommt über Namen und Personalnummer
hinzu. Wer im SOLL keine Stelle mehr hat, liegt in einem von **zwei Pools** unter dem SOLL-Baum. Der Bereich erscheint,
sobald Personen in einem Pool liegen oder eine besetzte Kachel gezogen wird.

| Pool                                                  | Bedeutung                                                                                                                                                  | Bei § 111 und § 102 BetrVG |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| **Pool 1: Ohne Stelle / Verbleib ungeklärt (Alt-AG)** | Die Person bleibt beim bisherigen Arbeitgeber, ihr Verbleib ist offen. Auch wer dem Übergang widersprochen hat, liegt hier (Kennzeichen „Widerspruch § 613a Abs. 6“) | zählt voll mit: offene Verbleibsanfrage (§ 111 BetrVG) und Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG) |
| **Pool 2: Übergang zum neuen Arbeitgeber (§ 613a BGB)** | Das Arbeitsverhältnis geht im Betriebsübergang auf den neuen Arbeitgeber über; mit Stand des Übergangs, Zugang der Unterrichtung (Widerspruchsfrist) und geplanter Zielstelle | zählt nicht als Personalabbau der Alt-Bank, sondern als § 613a-Übergang (Dokumentation für den Interessenausgleich) |

Technisch ist es ein Pool: `transfer` an der Person (`PoolPerson`) wählt den Pool (nicht gesetzt oder `false` = Pool 1,
`true` = Pool 2). Ältere Dateien öffnen unverändert; `transfer: true` setzt auch der
[TOM-Designer](#größere-vorhaben-planen-tom-designer-fte) bei „Bestand vorläufig fortschreiben“ für Personen im
Betriebsübergang.

**Besetzte Stelle entfernen:** Der Papierkorb an einer besetzten SOLL-Kachel fragt nach (vakante Kacheln werden wie
bisher direkt entfernt):

- *Nur Person von Stelle lösen (Stelle wird vakant):* Die Kachel bleibt als Vakanz im Baum (Ausschreibung § 93), die
  Person wandert in einen Pool. Dasselbe geschieht, wenn eine besetzte Kachel direkt auf einen Pool gezogen wird.
- *Stelle streichen, Person in den Pool verschieben:* Die Kachel wird gelöscht, ihre Unterstellten rücken auf, die
  Person wandert in einen Pool.
- *Stelle und Person komplett entfernen (z. B. Austritt/Rente):* wie bisheriges Löschen, ohne Pool.

Die Auswahl **„In welchen Pool kommt die Person?“** im Dialog bietet *Pool 1: Ohne Stelle / Verbleib ungeklärt (Alt-AG)*
(Voreinstellung) und *In Pool 2 verschieben (Übergang § 613a BGB)*. Beim direkten Ziehen einer Kachel entscheidet der Pool,
auf den sie abgelegt wird.

**Person im Pool:** Jede Person erscheint als Kachel mit Name, `[Personalnummer]` und bisheriger Stelle (ID,
Bezeichnung, Grade, Standort, Abteilung als Momentaufnahme aus dem IST, sonst aus dem SOLL). Bei Teilzeit steht der
Stellenanteil dabei. Jede Person lässt sich
- per **Drag & Drop** auf eine vakante SOLL-Stelle ziehen (die Vakanzen zeigen sich dabei grün gestrichelt) oder in den
  anderen Pool,
- per **„Stelle zuweisen“** einer Vakanz zuweisen (Liste mit Suche; die bisherige Stelle steht vorn) – auch per Tastatur
  oder Touch,
- aus dem Pool nehmen: **„Als ausgeschieden entfernen“** (Pool 1) bzw. **„Entfernen“** (Pool 2); das ist dann ein
  gewöhnlicher Wegfall. Eine intern geführte Person mit Namen oder Personalnummer erfasst die App dabei zugleich als
  [Reales Ausscheiden](#reales-ausscheiden) (Grund „Sonstiges“), damit die Personenbilanz sie nicht als verlorenen Kopf führt;
  beides ist ein Schritt für „Rückgängig“.

Die Kachel in **Pool 1** bietet außerdem **„In Übergangs-Pool (§ 613a) verschieben“**. Die Kachel in **Pool 2** trägt das
Kennzeichen „Übergang § 613a“ und zeigt den **Stand des Übergangs**, den **Zugang der Unterrichtung** und die **Zielstelle**
beim neuen Arbeitgeber (Auswahl unter den im SOLL entfallenen Stellen des IST; „automatisch“ = die bisherige Stelle). Dazu gibt
es **„Widerspruch eingelegt (§ 613a Abs. 6)“** und **„Zurück in Pool 1“**:

- *Stand des Übergangs:* Das Arbeitsverhältnis geht kraft Gesetzes über, eine Zustimmung der Person braucht es nicht; offen ist
  nur, ob sie widerspricht. Die Auswahl lautet deshalb *Offen – Widerspruch noch möglich* (Voreinstellung), *Kein Widerspruch
  (Frist abgelaufen)* und *Verzicht auf Widerspruch erklärt*. Die Kennungen in den Dateien bleiben (`pending`, `no_objection`,
  `consented`); der HR-Rücklauf erkennt auch die früheren Texte („Unterrichtung / Zustimmung offen“, „Kein Widerspruch“,
  „Zustimmung erteilt“).
- *Unterrichtet am:* Zugang der Unterrichtung nach § 613a Abs. 5 BGB bei der Person (Datumsfeld). Daraus berechnet die Kachel
  die **Widerspruchsfrist** von einem Monat (§ 613a Abs. 6 BGB): Ende am Tag gleicher Zahl im Folgemonat (§ 188 Abs. 2 BGB), fehlt
  er, am Monatsletzten (§ 188 Abs. 3 BGB), am Wochenende am folgenden Montag (§ 193 BGB); Feiertage berücksichtigt sie nicht.
  Solange der Stand offen ist, zählt sie die verbleibenden Tage („Widerspruchsfrist bis Mo., 18.01.2027 (noch 12 Tage)“), meldet
  den letzten Tag und den Ablauf („abgelaufen – Stand prüfen“) farbig. Ohne Datum steht „Unterrichtung nicht erfasst – Frist
  läuft noch nicht“: Die Frist beginnt nur mit einer ordnungsgemäßen Unterrichtung. Mehrere Eingaben in das Datumsfeld derselben
  Person sind ein Schritt für „Rückgängig“.
- *Widerspruch:* Mit einem Klick wechselt die Person nach Pool 1 und trägt dort das Kennzeichen „Widerspruch § 613a Abs. 6“
  (`objected613a`). Das Arbeitsverhältnis geht nicht über, die Person bleibt beim Alt-Arbeitgeber. Verbleibsanfragen
  (§ 111 BetrVG) und der Hinweis zur Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG) sind sofort neu bewertet; die Meldung
  nennt den neuen Stand. Stand, Zugang der Unterrichtung und Zielstelle entfallen. Gibt es eine
  [Käufer-Niederlassung](#zwei-gesellschaften-ein-projekt-bank-se-und-käufer-niederlassung), führt sie die Person danach nicht
  mehr: Eine dort besetzte Stelle wird wieder vakant (Ausschreibung § 93 prüfen), Besetzungsvorschläge und Pool-Eintrag entfallen;
  die Meldung nennt, was bereinigt wurde. „Rückgängig“ nimmt beides in einem Schritt zurück.
- *Zurück in Pool 1* (ohne Widerspruch) nimmt den Übergang aus der Planung; wer von Pool 1 nach Pool 2 verschoben wird,
  verliert einen früheren Widerspruch.

Alle diese Aktionen sind ein Schritt für „Rückgängig“.

Beim Besetzen wechseln Name, Personalnummer und Status auf die Vakanz; Titel, Grade, Abteilung, Standort und
Führungskraft der Stelle bleiben. Trägt jemand den Namen einer Person aus dem Pool von Hand in eine Vakanz ein, verlässt
sie den Pool automatisch. Die Meldung nach dem Besetzen nennt, was erkannt wurde, z. B. „P012 mit Emil Probe [b10003] aus
dem Pool besetzt (§ 99 Versetzung, Höhergruppierung G9 → G11 erkannt). Im Mitarbeiter-Pool liegt noch 1 Person.“

**Auswertung:** Jede Person in **Pool 1** ist eine offene Verbleibsanfrage (`VERBLEIB_POOL`, „Person ohne Planstelle /
Verbleib ungeklärt“, bei Widerspruch mit dem Zusatz „Widerspruch § 613a Abs. 6“) und zählt beim
[Schwellenwert nach § 111 BetrVG](#personalabbau-verbleibsanfragen-und-schwellenwert) mit, aber nur einmal: Der Wegfall
ihrer bisherigen Stelle ist dann keine zweite Verbleibsanfrage. **Pool 2** ist ein Übergang nach § 613a BGB: Er zählt weder
als Personalabbau noch als Kündigungskandidat bei der Alt-Bank und löst keinen Weiterbeschäftigungs-Hinweis aus; die
Live-Erkennung führt beide Pools getrennt (Pool 1, Pool 2). Liegen zugleich Personen in Pool 1 und unbesetzte Stellen im
SOLL, erscheint ein gelber Prüfhinweis: „Weiterbeschäftigung prüfen (§ 102 Abs. 3 Nr. 3 BetrVG / § 1 KSchG): X
Mitarbeitende ohne Planstelle im Pool gegenüber Y unbesetzten Vakanzen im SOLL.“ Gezählt werden Eigenpersonal im
Zuständigkeitsbereich (X) und alle internen Vakanzen, auch außerhalb des Zuständigkeitsbereichs (Y); Externe zählen auf
keiner Seite. Besetzte Stellen mit freiem Stellenanteil
([Teilvakanz](#teilzeit-und-job-sharing-mehrere-personen-je-stelle-n1)) zählen ebenfalls und stehen im Hinweis gesondert
(„… und Z Teilvakanzen (freier Stellenanteil)“).

**Vorlage und Datei:** Abschnitt 5 der Vorlage trennt die Pools in zwei Unterabschnitte. *Pool 1: offene Verbleibsanfragen
(Alt-AG)* hat den gelben Hinweiskasten, je Person Angaben zur bisherigen Stelle und ein Ankreuzfeld „Verbleibsanfrage
gestellt“ (bei Widerspruch mit Hinweis auf § 613a Abs. 6 BGB). *Pool 2: Vorgesehene Übergänge nach § 613a BGB (neuer
Arbeitgeber)* dokumentiert die Übergänge für den Interessenausgleich, mit Stand des Übergangs (sofern nicht offen), Zugang der
Unterrichtung samt Ende der Widerspruchsfrist („unterrichtet am 17.12.2026, Widerspruchsfrist bis 18.01.2027“) und Zielstelle,
ohne Ankreuzfeld. In der Vorlage der Käufer-Niederlassung heißt dieser Abschnitt *Übergang ohne Stelle (§ 613a BGB) – Zuordnung
offen*. Die PowerPoint-Kachel nennt bei offenem Stand mit erfasstem Zugang „Widerspruch möglich bis …“. Personen außerhalb des
Zuständigkeitsbereichs stehen nur zur Information. Die Management Summary zählt beide
Pools in einer Zeile („… davon 1 Person mit vorgesehenem Übergang nach § 613a BGB, 1 Person mit Widerspruch nach § 613a
Abs. 6 BGB“). Die Markdown-Datei speichert den Pool im Frontmatter als `soll_pool`, die XML-Datei als `<poolPerson>` (siehe
[Aufbau der Markdown-Datei](#aufbau-der-markdown-datei) und [Aufbau der XML-Datei](#aufbau-der-xml-datei)).

Der Pool gehört zur Planung: „IST nach SOLL übertragen“ leert ihn, „SOLL als neues IST übernehmen“ behält ihn.
Wird eine Person aus einem übernommenen Pool in der Folgesitzung auf eine Stelle gesetzt, kennt der Vergleich sie im IST
nicht und meldet einen Zugang (§ 99): Einstellung oder Versetzung aus einem nicht erfassten Bereich.

### Übergang zum neuen Arbeitgeber: Besetzungsvorschläge und Carve-out-Export

Bei einem Betriebsübergang (§ 613a BGB) beginnt der neue Arbeitgeber ohne bestehendes IST; der Betriebsrat führt die
Geschäfte für die übergegangenen Betriebsteile höchstens sechs Monate weiter, durch Vereinbarung um bis zu sechs weitere Monate
verlängerbar (**Übergangsmandat, § 21a BetrVG**, siehe [Fristenwächter](#fristenwächter-des-übergangsmandats)). Dafür gibt es
Besetzungsvorschläge an den Stellen und einen eigenen Export. Im
[Restrukturierungs-Cockpit](#zwei-gesellschaften-ein-projekt-bank-se-und-käufer-niederlassung) leiten dieselben Einstellungen die
Käufer-Niederlassung als zweiten Datenstand des Projekts ab.

**Besetzungsvorschläge (`suggestedOccupants`):** Eine vakante oder teilvakante SOLL-Kachel kann Personen *vorschlagen*, ohne
sie zu besetzen: „💡 Vorschlag (§ 613a): Name [Personalnummer] · Anteil %“. Die Stelle bleibt formal vakant (Ausschreibung
§ 93 BetrVG). **„Vorschlag übernehmen“** besetzt sie mit der Person (ihr Anteil, höchstens die freie Kapazität; ein Rest
bleibt Teilvakanz), entfernt sie aus Pool 1 bzw. Pool 2 und streicht ihre übrigen Vorschläge; es ist ein Schritt für
„Rückgängig“. Das geht nicht, wenn die Person im SOLL schon an anderer Stelle geführt wird oder die Stelle keine freie
Kapazität hat. Im Bearbeiten-Dialog des SOLL lassen sich Vorschläge unter „Besetzungsvorschläge (§ 613a-Zuordnung)“
erfassen, ändern und löschen. Wer eine Stelle erhält (auch von Hand), steht dort nicht mehr als Vorschlag. Vorschläge sind
Planung des SOLL: Sie zählen beim Vergleich von IST und SOLL als Änderung und bleiben bei „SOLL als neues IST übernehmen“
im SOLL (das neue IST kennt nur die tatsächliche Besetzung).

**Übergangs-Export:** Das Menü **Datei / Projekt → „Übergangs-Export: Gestrichene / Übergangs-Stellen (Neuer AG) …“** öffnet einen
Dialog mit Vorschau und erzeugt `BR-OrgBoard_Uebergang_<Titel>_<Datum>.xml` (siehe [Aufbau der XML-Datei](#aufbau-der-xml-datei)).
Der aktuelle Stand bleibt unverändert. Der Export ([carveOut.ts](./src/utils/carveOut.ts)) überträgt die im SOLL entfallenen
Stellen des IST (`!sollIds.has(istNode.id)`) samt ihrer inneren Unterstellung; eine Stelle ohne übertragene Führungskraft
steht auf oberster Ebene und behält ihre wirksame Abteilung.

| Einstellung                          | Wirkung                                                                                                                                      |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Besetzung: *Vakant mit Besetzungsvorschlag* (Standard) | Die Stellen gehen als formale Vakanzen über (§ 93-Prüfung beim neuen AG); die bisherigen Personen stehen als Besetzungsvorschlag daran |
| Besetzung: *Direkt besetzt*          | Die Stellen gehen mit den Personen über (§ 613a-Übergang, inklusive Personalnummer und Teilzeitanteil); beim neuen AG sind es Zugänge (§ 99)   |
| Besetzung: *Nur unbesetzte Planstellen* | Reine Planstellen ohne Namen und ohne Vorschlag (für die freie Ausschreibung); kein Pool                                                    |
| Personen: *Pool 2* (Standard), *Pool 1 und Pool 2*, *Keine* | Wessen Namen in Frage kommen; bei *Keine* die bisherigen Inhaber der übertragenen Stellen, soweit sie im SOLL keine Stelle haben      |
| *Auch gestrichene Stellen übernehmen* | Standard aus: Es gehen nur die **übergehenden** Stellen über (mit Person in Pool 2, gewählter Zielstelle oder im Übergangsvolumen eines Funktionsblocks im TOM); an: auch der Netto-Abbau |
| *Ziel-TOM erzeugen*                  | Das Übergangsvolumen (FTE) der Funktionsblöcke steht beim neuen AG als geplanter Aufbau (`istFte: 0`), ersatzweise aus den übertragenen Stellen abgeleitet |
| *Übergangsmandat vermerken*          | Setzt „Übergangsmandat (§ 21a BetrVG, bis 6 Monate)“ in den Sitzungsdaten                                                                     |

Die Zuordnung der Personen wählt niemanden nach der Listenreihenfolge aus, sondern folgt einer festen Reihenfolge:
(1) die gewählte *Zielstelle* in Pool 2, (2) die *bisherige Stelle* der Person, (3) nur dann dieselbe *Abteilung*, wenn es
genau eine Person ohne Stelle und genau eine freie Stelle gibt. Eine Stelle nimmt Personen höchstens bis zu ihrer Kapazität
auf (n:1 bleibt erhalten). Wer keiner Stelle eindeutig zugeordnet ist, liegt im Pool 2 des neuen Arbeitgebers; die Hinweise
im Dialog nennen es. **Personen mit Widerspruch (§ 613a Abs. 6 BGB) bleiben immer beim Alt-Arbeitgeber** und werden nie
übernommen.

**Als Käufer-Niederlassung im Projekt:** Dieselbe Auswahl bietet der Dialog „Käufer-Niederlassung aus dem Plan der Bank SE
ableiten“ (Schaltfläche „Käufer-Niederlassung ableiten“), den das Cockpit öffnet. Er legt statt einer Datei die
Käufer-Niederlassung als zweiten Datenstand im Projekt an; der Titel ihrer Sitzungsdaten erhält den Zusatz „ – Käufer-Niederlassung“.
Siehe [Zwei Gesellschaften, ein Projekt](#zwei-gesellschaften-ein-projekt-bank-se-und-käufer-niederlassung).

**Laden beim neuen Arbeitgeber:** „XML öffnen“ erkennt `<scope type="carveout">` und öffnet die Datei als **neues Projekt**
mit leerem IST, den übertragenen Stellen im SOLL, Pool 2 und Ziel-TOM; die Statusmeldung nennt die Zahlen. Mit leerem IST
sind alle besetzten Stellen Zugänge (§ 99), alle vakanten neue Stellen (§ 93); Pool-Personen zählen dort nicht als
Personalabbau. Das Ankreuzfeld **„Übergangsmandat (§ 21a BetrVG, bis 6 Monate)“** in den Sitzungsdaten setzt einen Vermerk in
der Kopfzeile der Vorlage. Stichtag, „Wahlvorstand bestellt“ und „Übergangsmandat verlängert“ gehen aus den Sitzungsdaten in die
Datei des Menüeintrags mit, die Frist nach § 99 Abs. 3 BetrVG nicht. Eine Carve-out-Datei lässt sich nicht in einen Gesamtstand
zusammenführen (kein Teilstand).

### Teilzeit und Job-Sharing: mehrere Personen je Stelle (n:1)

Eine Planstelle hat eine **Kapazität von höchstens 1,0 FTE** (100 %). Ihre Besetzung ordnet ihr Personen mit dem
jeweiligen Arbeitszeitanteil zu (n:1): Zwei Teilzeitkräfte mit 60 % und 40 % teilen sich eine Stelle, ohne dass dafür
zwei Kacheln nötig sind. Die ID bleibt die der Planstelle, die Personalnummer kennzeichnet die einzelne Person.

**Kachel:** Oben stehen die Planstelle (ID, Titel, Grade, Standort, bei abweichender Kapazität `[Kapazität 0,8 FTE]`) und
darunter je Person eine Zeile „• Name [Personalnummer] · 60 % (0,6 FTE)“. Ist Kapazität frei, steht dort „• [Teilvakanz:
40 % / 0,4 FTE offen]“. Eine Stelle, die über 100 % belegt ist, markiert die Kachel rot als Überbelegung.

**Erfassen:**

- *Bearbeiten-Dialog:* „Mehrere Personen / Teilzeit (Job-Sharing) erfassen“ zeigt je Person Name, Personalnummer, Anteil und
  intern/extern, dazu die Stellenkapazität. Anteile lassen sich in Prozent (10–100 %) oder in FTE (0,1–1,0) eingeben; die
  Auswahl der Einheit rechnet die Eingaben um. Eine Statuszeile nennt die Belegung („2 Personen · belegt 100 % (1,0 FTE)
  von 100 % Kapazität“) und weist auf eine Überbelegung hin, ohne das Übernehmen zu sperren. Sind höchstens eine Person
  erfasst, erscheint „Zurück zur Einzelansicht“ und führt zu den einfachen Feldern zurück (abgeblendet, wenn dabei eine
  Teilvakanz verloren ginge). Kopf und Fuß des Dialogs bleiben beim Scrollen stehen, „Übernehmen“ ist also auch bei
  vielen Besetzungen und Vorschlägen immer erreichbar.
- *Schnelleingabe, Excel, PeopleSphere:* Zeilen mit derselben Stellen-ID, gleichen Stellenangaben und verschiedenen Personen
  (z. B. zwei Zeilen `P003` mit 60 % und 40 %) werden zu **einer** Stelle mit mehreren Besetzungen zusammengefasst, statt
  „ID doppelt vergeben“ zu melden. Die Prozentspalte versteht `0,6`, `60%` und `60,0 %`, siehe
  [Format der Schnelleingabe](#format-der-schnelleingabe).

**Einzelne Personen bewegen:** Jede Person einer geteilten Stelle lässt sich für sich behandeln, die andere bleibt:

- Die Schaltfläche „lösen“ an der Zeile der Person fragt, ob sie in den [Pool](#stelle-und-person-trennen-mitarbeiter-pool)
  kommt oder ganz entfällt (Austritt/Rente). Die Stelle bleibt mit den übrigen Personen besetzt; der freie Anteil ist eine
  Teilvakanz. Der Pool zeigt die Person mit ihrem Anteil (`[60 % · 0,6 FTE]`).
- Eine Person aus dem Pool oder von einer anderen Stelle lässt sich per Drag & Drop, per „Teilvakanz besetzen“ an der Kachel
  oder per „Stelle zuweisen“ im Pool auf eine Stelle mit freier Kapazität setzen (aufstocken, dazusetzen). Die Person
  bringt ihren Arbeitszeitanteil mit, höchstens aber die freie Kapazität der Zielstelle; was frei bleibt, ist
  Teilvakanz. Wer seine bisherige Stelle ganz besetzt hatte, besetzt eine vollständig vakante Stelle ebenfalls ganz.

**Auswertung:** Die Befunde zählen Köpfe, nicht FTE:

- *Je Person:* IST und SOLL werden für jede Person einzeln verglichen. Wird die 60-%-Kraft versetzt und die 40-%-Kraft
  bleibt, löst nur die 60-%-Kraft die Versetzung (§ 99) aus; dasselbe gilt für Höher-/Rückgruppierung, Zugang und Wegfall.
  Die Vorlage führt jede Person als eigene Maßnahme auf.
- *Teilvakanz:* Der freie Anteil gilt als zu besetzende Stelle (§ 93 BetrVG). Der Hinweis nennt auch die Aufstockung
  Teilzeitbeschäftigter (§ 7 und § 9 TzBfG) und zählt beim Prüfhinweis zur Weiterbeschäftigung neben den Vakanzen mit.
- *Arbeitszeitanteil:* Ändert sich bei derselben Person auf derselben Stelle nur der Anteil (z. B. 80 % → 60 %), erscheint
  der Hinweis „Geänderter Arbeitszeitanteil“.
- *Leitungsspanne:* Jede Teilzeitkraft zählt als voller Kopf. Bei Teilzeit nennt die Governance-Meldung zusätzlich die FTE
  („führt 17 Mitarbeitende (14,0 FTE)“).
- *Überbelegung:* Mehr als 1,0 FTE auf einer Stelle meldet die [Bank-Governance-Prüfung](#bank-governance-prüfung-gegen-die-kompetenzordnung)
  als Warnung nach Ziff. 6 der Kompetenzordnung, wenn die Reorganisation sie herbeiführt oder vergrößert.
- *TOM:* Der [TOM-Designer](#größere-vorhaben-planen-tom-designer-fte) zeigt je Funktionsblock IST-FTE und IST-Köpfe und weist
  im Hinweis zu Betriebsänderung und Sozialplan aus, wie viele Köpfe vom Abbau betroffen sind, wenn es wegen Teilzeit mehr
  Köpfe als FTE sind (§ 111 BetrVG, § 17 KSchG).

**Dateien:** Die Markdown-Datei speichert eine Stelle mit mehreren Personen unter `besetzungen` (je Person `name`,
`personalnummer`, `fte`, `intern`), eine abweichende Kapazität als `kapazitaet`. Die XML-Datei schreibt sie als
`<occupant …/>` unter den `<node>` und als Attribut `positionCapacity`. Eine Stelle mit genau einer Person behält das bisherige
kompakte Format; ältere Dateien lassen sich unverändert öffnen.

**Altbestand:** Eine Stelle ohne Besetzungsliste bleibt 1:1, ihre Kapazität ist ihr Stellenanteil: Eine Stelle mit 0,5 FTE ist
voll besetzt und hat keine Teilvakanz. Die Standardkapazität 1,0 gilt nur für Stellen mit ausdrücklicher Besetzung. Eine
einzelne 60-%-Kraft auf einer 1,0-Stelle entsteht daher über den Bearbeiten-Dialog (Mehrpersonen-Modus) oder die Spalte
`Stellenkapazität` der Schnelleingabe.

### Größere Vorhaben planen: TOM-Designer (FTE)

Bei einem Verkauf oder Teilbetriebsübergang geht es zuerst um Stellenvolumen, nicht um einzelne Kacheln. Der zweite
Reiter **TOM-Designer (FTE-Planung)** (Target Operating Model) verdichtet das IST zu **Funktionsblöcken** und plant je
block in FTE; die Zahl am Reiter nennt die Funktionsblöcke. Organigramm und TOM-Designer arbeiten auf demselben Datenstand, und
„Rückgängig“ gilt für beide.

**Stellenanteil (FTE):** Jede Stelle hat optional einen Stellenanteil von 0,1 bis 1,0 (Spalte `FTE` der Schnelleingabe,
Feld „FTE / Stellenanteil“ im Bearbeiten-Dialog). Ohne Angabe gilt 1,0; die Kachel zeigt ihn nur bei Teilzeit
(`[0,5 FTE]`). Summen rechnen in Hundertsteln und sind damit frei von Gleitkomma-Artefakten. Die FTE-Bilanz rechnet mit
der Kapazität der Planstellen (bei [mehreren Personen je Stelle](#teilzeit-und-job-sharing-mehrere-personen-je-stelle-n1)
höchstens 1,0 je Stelle); die Befunde und der Schwellenwert nach § 111 BetrVG zählen Personen und Stellen.

**Köpfe und FTE:** Das Arbeitsrecht (§§ 99, 102, 111 BetrVG, § 17 KSchG) zählt Köpfe, die Planung rechnet in FTE. Auf 2,0 FTE
können vier Teilzeitkräfte sitzen. Der TOM-Designer zeigt deshalb neben dem IST-FTE die **IST-Köpfe (Headcount)**: in der
Leiste über den Blöcken, mit den von Abbau und Übergang betroffenen Köpfen („Betroffene Köpfe: 3 im Abbau · 2 im Übergang“),
und an jedem Block unter dem IST-FTE („4 Köpfe“). Die betroffenen Köpfe folgen der Listenreihenfolge wie bei „Bestand
vorläufig fortschreiben“; sie sind ein Anhaltswert und wählen niemanden aus. Sitzen auf den Stellen im Abbau oder
Übergang wegen Teilzeit mehr Köpfe als FTE, nennt der gelbe Hinweis die Personen („Wegen Teilzeit sind mehr Köpfe als FTE
betroffen: 3 Personen im Abbau (2,0 FTE) …“). Die Beschlussvorlage setzt die Köpfe in die IST-Spalte („4,0 (5 Köpfe)“),
aber nur dort, wo sie vom FTE abweichen; Dateien ohne Teilzeit bleiben unverändert.

**Funktionsblöcke ableiten:** „Aus IST-Organisation ableiten (Reverse Engineering)“ fasst alle internen Stellen, besetzte
wie vakante, nach wirksamer Abteilung, Standort und Funktion zusammen. Die Führungsstellen einer Abteilung (nach
Strukturrolle, sonst wer Unterstellte hat) bilden den Block „Steuerung & Führung <Abteilung>“. Bei den übrigen Stellen
zählt der Funktionskern der Bezeichnung: Geschlechtsformen („/in“, „(m/w/d)“), Stufenwörter („Senior“) und die
Funktionsbezeichnung („Sachbearbeiterin“, „Spezialist“, „Referent“ …) bleiben außer Betracht; aus „Sachbearbeiterin
Inlands- & SEPA-Zahlungsverkehr“ und „Sachbearbeiter Inlands- & SEPA-Zahlungsverkehr“ wird ein Block. Externe zählen
nicht, weil sie in keinem Arbeitsverhältnis zum Arbeitgeber stehen. Zunächst bleibt alles in der Bank SE.
„Funktionsblock hinzufügen“ legt einen Block von Hand an.

**SOLL-TOM planen:** Rechts steht je Funktionsblock die Planung in Schritten von 0,5 FTE: *Verbleib Bank SE*, *Übergang
§ 613a* (Betriebsübergang an die Käufer-Gesellschaft), *Wegfall / Abbau* und *Neuaufbau* (neue Stellen, Ausschreibung nach
§ 93), dazu Abteilung, Standort, Grade neuer Stellen und eine Begründung. Eine zweite Zeile „TSA und Mindestbedarf“ nimmt die
[TSA-Kapazität, die TSA-Laufzeit und den operativen Mindestbedarf](#tsa-im-tom-kapazität-laufzeit-und-lebenszyklus) auf. Links
bleibt das IST des Blocks als Referenz stehen. Ein Badge zeigt, ob die Planung aufgeht: „✓ Ausgeglichen“, „⚠ −2,0 FTE Abbau“,
„⇄ 2,0 FTE Übergang § 613a“ oder „⚡ Unstimmige Summe (1,0 FTE offen)“, wenn Verbleib, TSA, Übergang und Abbau zusammen nicht
dem IST-FTE entsprechen: **IST = Verbleib + TSA + Übergang + Abbau** (ohne TSA entfällt der Summand). Der Neuaufbau gehört
nicht zu dieser Summe; Kapazität für das TSA steht als „· TSA 2,0 FTE“ hinter dem Stand. Über der Überschrift des Reiters steht
die Leiste „Szenarien“ für die [Varianten der Planung](#szenario-manager-management-plan-und-br-gegenentwurf).

**Bilanz und Hinweis:** Die Leiste über den Blöcken zeigt IST-FTE, Verbleib Bank SE, bei TSA-Planung „TSA-Kapazität (FTE)“,
Übergang § 613a, Netto-Abbau und Aufbau, bei erfasstem Mindestbedarf den Stand der
[Funktionsbilanz](#funktionsbilanz-operativer-mindestbedarf-und-prozessrisiko). Sieht das TOM Abbau, Übergang oder weniger
Stellenvolumen in der Bank SE als im IST vor (der Verbleib zählt einschließlich TSA), erscheint der gelbe
Hinweis „Betriebsänderung / Sozialplan prüfen (§§ 111, 112 BetrVG, § 95 Auswahlrichtlinien)“ mit den Zahlen und dem
Satz, dass ein erzwungenes Bewerbungsverfahren keine Sozialauswahl (§ 1 Abs. 3 KSchG) ersetzt; bindet das TOM Kapazität für das
TSA, nennt er auch deren befristeten Anteil am Verbleib (Stranded Capacity). Dieselbe Bilanz steht als
Abschnitt 7 in der Vorlage, sobald ein TOM vorhanden ist, mit TSA-Kapazität um die Spalte „TSA-FTE“ ergänzt (siehe
[Aufbau der Markdown-Datei](#aufbau-der-markdown-datei)).

**In SOLL-Organisation & Pool überführen** erzeugt aus dem IST und dem SOLL-TOM das SOLL samt Mitarbeiter-Pool und ersetzt
den bisherigen Stand (Rückfrage, wenn das SOLL vom IST abweicht; „Rückgängig“ stellt ihn wieder her). Drei Modi:

- *Betroffene Blöcke neutral in den Pool (empfohlen, Voreinstellung):* Die Software wählt niemanden aus. Ein Funktionsblock
  gilt als **verändert**, sobald das TOM Abbau oder Übergang vorsieht oder weniger Volumen in der Bank SE verbleibt, als das
  IST hat (Abbau > 0, Übergang > 0 oder Verbleib + TSA < IST). **Unveränderte Blöcke**, auch bei zusätzlichem Aufbau, behalten alle
  Personen auf ihren Stellen; unbeteiligte Teams werden nicht geleert. Bei einem **veränderten Block** kommen *alle* seine
  Personen neutral in den Pool: ohne Kennzeichen „Übergang § 613a“ und mit dem Hinweis, dass die Zuordnung noch aussteht
  (§ 95 BetrVG, § 1 Abs. 3 KSchG). Im SOLL entstehen so viele Vakanzen (§ 93), wie das TOM an Verbleib und Aufbau vorsieht:
  Stellen des Blocks bleiben als Vakanz stehen, fehlende Plätze entstehen neu unter der Führungskraft der Stellen des
  Blocks. Welche Stellen das sind, richtet sich nur nach der Reihenfolge im Organigramm (besetzte vor vakanten) und betrifft
  Stellen, nicht Personen. Wer auf den Vakanzen bleibt, entscheidet die anschließende Zuordnung im Organigramm per Drag &
  Drop oder über „Stelle zuweisen“ im Mitarbeiter-Pool. Die Meldung nach der Überführung nennt die betroffenen Blöcke.
- *Bestand vorläufig fortschreiben (Listenreihenfolge):* Je Funktionsblock bleiben die besetzten Stellen in der Reihenfolge
  des Baums bis zum Verbleib-Volumen. Die nächsten Stellen entfallen für den Übergang, der Rest für den Abbau; vakante
  Stellen entfallen zuerst. Die Personen der entfallenen Stellen kommen in den Pool, die Übergangsfälle mit dem Kennzeichen
  „Übergang § 613a“ in Pool 2 (die übrigen in Pool 1). Neuaufbau und fehlende Plätze entstehen als Vakanz (§ 93) unter der Führungskraft der Stellen des
  Blocks; Unterstellte entfallener Führungsstellen rücken auf. Die Oberfläche warnt: „Technischer Vorschlag nach
  Listenreihenfolge – ersetzt keine Sozialauswahl / § 613a-Zuordnung!“
- *Komplett Tabula Rasa (alle Nicht-Führungskräfte in Pool):* Für flächendeckende Bewerbungsverfahren. Statt der Personen
  entstehen so viele Vakanzen (§ 93), wie das TOM an Verbleib und Aufbau vorsieht; alle Personen kommen in den Pool, auch
  aus unveränderten Blöcken. Auf Wunsch bleiben die Führungsstellen direkt besetzt (Voreinstellung, nur in diesem Modus
  wählbar). Das Ergebnis zeigt die Lage nach einem freiwilligen Bewerbungsverfahren: wenige Vakanzen, viele Personen im Pool.

Stellen zählen dabei ganz: Bruchteile werden gerundet (genau eine halbe Stelle zählt zum Verbleib), nicht zugeordnetes
Volumen gilt als Abbau, und beides meldet die Überführung als Hinweis. **Nur bei „Bestand vorläufig fortschreiben“
entscheidet die Listenreihenfolge, welche Personen bleiben:** Das ist ein technischer Vorschlag und ersetzt weder die
Auswahlrichtlinien (§ 95 BetrVG) noch die Sozialauswahl (§ 1 Abs. 3 KSchG) noch die Zuordnung nach § 613a BGB. Personen mit
vorgesehenem Übergang (nur in diesem Modus, Pool 2) zählen nicht als Verbleibsanfragen (§ 111) und nicht für den Hinweis zur
Weiterbeschäftigung, weil sie nicht in der Bank SE bleiben sollen. In den beiden anderen
Modi zählt jede Person im Pool als offene Verbleibsanfrage; wer später einem Übergang vorgesehen wird, wird in Pool 2
verschoben, und ein Widerspruch führt sie zurück in Pool 1. Die für das TSA gebundene Kapazität zählt in allen drei Modi wie der
Verbleib: Ihre Personen bleiben auf ihren Stellen, und die Überführung weist je Block darauf hin, dass sie nur bis zum Ende der
TSA-Laufzeit gebunden ist (Stranded Capacity).

Ändert sich das IST nach dem Ableiten, weist der Reiter die betroffenen Funktionsblöcke aus („IST seit der Ableitung
geändert“); erneutes Ableiten ersetzt die Planung nach Rückfrage. Das TOM, auch mit TSA und Mindestbedarf, steht in der Markdown-
und in der XML-Datei.

**Musterfall:** Unter „IST-Zustand laden“ lädt **Beispiel laden** mit der Auswahl „Musterfall: Teilbetriebsübergang
§ 613a (Zahlungsverkehr 10 FTE)“ eine frei erfundene Abteilung mit 10 Stellen und 10,0 FTE samt vorbereitetem TOM:
6,0 FTE bleiben in der Bank SE, 2,0 FTE gehen an die Käufer-Gesellschaft (NewCo), 2,0 FTE entfallen. „Betroffene Blöcke
neutral in den Pool“ lässt `ZV01` (Führung) und `ZV09`/`ZV10` (Auslands-ZV, unverändert) sitzen und legt die 7 Personen von
`ZV02`–`ZV08` (Inlands- und Kreditblock) neutral in den Pool, ohne Kennzeichen „Übergang“; dem stehen 3 Vakanzen gegenüber
(`ZV02`–`ZV04`: Der Inlandsblock behält 3,0 FTE Verbleib, der Kreditblock keinen). „Bestand vorläufig fortschreiben“ ergibt
6 Stellen und 4 Personen im Pool (davon 2 mit Übergang), „Komplett Tabula Rasa“ 5 Vakanzen gegenüber 9 Personen im Pool.

Die Auswahl „Musterfall: Teilzeit & Job-Sharing (Zahlungsverkehr 10 FTE, 12 Köpfe)“ lädt dieselbe Abteilung mit demselben TOM,
aber mit zwei geteilten Stellen: `ZV04` (60 % + 40 %) und `ZV08` (80 % + 20 %). Die 10,0 FTE verteilen sich so auf 12 Köpfe.
Im Standardmodus liegen die 9 Köpfe der beiden betroffenen Blöcke im Pool, gegenüber 3 Vakanzen; bei „Bestand vorläufig
fortschreiben“ wären nach der Listenreihenfolge von den 2,0 FTE Abbau 3 Personen betroffen, von den 2,0 FTE Übergang 2.

Den Musterfall für das Restrukturierungs-Cockpit, mit TSA, Mindestbedarf, Szenarien und Triage der Einheiten, beschreibt
[Musterfall: Teilbetriebsübergang & 36M-TSA](#musterfall-teilbetriebsübergang--36m-tsa).

### Große Organisationen (1.000 Stellen und mehr): Suche, Fokus, Teil-XML

Bei vielen Stellen helfen die Leiste über den Bäumen, der Fokus auf einen Teilbaum und das Zerlegen des Datenstands in
Teil-XML-Dateien, die sich später wieder zusammenführen lassen. Einen Überblick mit FTE und Köpfen je Einheit, kaskadiert über
alle Ebenen, bietet zusätzlich der
[Organisations-Explorer](#organisations-explorer-einheiten-perimeter-triage-und-reifegrad) des Restrukturierungs-Cockpits.

**Erste Anzeige:** Ab 250 Stellen klappen die Bäume beim Laden nur zum Teil auf. Es erscheinen die obersten Ebenen, höchstens
etwa 150 Kacheln je Baum (bei 1.010 Stellen in drei Ebenen die Bereiche und Abteilungen); die Meldung nach dem Laden weist
darauf hin. „Alles aufklappen“ öffnet alles, bei 1.000 Stellen dauert das einen Moment.

**Suche und Filter:** Die Leiste über den Bäumen wirkt auf IST und SOLL zugleich.

- *Live-Suche* nach Name, Personalnummer (bei geteilten Stellen jede Person), Stellen-ID, Stellenbezeichnung und Abteilung.
  Mehrere Wörter müssen alle vorkommen; Groß-/Kleinschreibung, Umlaute („Müller“ findet „Mueller“) und Akzente spielen keine
  Rolle. Das Tippen bleibt flüssig, der Filter folgt im Hintergrund.
- *Filter:* **Alle**; **Nur Änderungen (§ 99 / § 93 / Wegfall / Zugang)** zeigt Stellen, an deren Kachel ein Prüfpunkt hängt (die
  Führungsspanne zählt nicht als Änderung); **Nur BR-Zuständig**; **Nur Governance-/OBS-Konflikte** zeigt Stellen mit Befund zur
  Kompetenzordnung (Buch-Symbol) oder zur Regelungsabrede. Filter und Suche gelten zusammen. Die Befunde gelten für beide Bäume
  nach Stellen-ID, so dass das IST die Gegenstücke der geänderten Stellen des SOLL zeigt.
- *Der Weg zum Treffer bleibt sichtbar:* Führungskräfte über einem Treffer erscheinen gedimmt („Führungskraft eines Treffers“),
  wenn sie selbst nicht zum Filter gehören. Jede Kachel nennt, wie viele Unterstellte der Filter ausblendet. Beim Filtern
  stehen alle Treffer aufgeklappt, Auf- und Zuklappen ruht dann. Die Leiste nennt die Treffer je Baum; „Filter zurücksetzen“
  hebt alles auf.

**Baum-Steuerung:** *Alles aufklappen*, *Alles zuklappen* und *Nur geänderte Äste aufklappen* (alles zu, außer den Ästen, unter
denen sich etwas geändert hat) wirken auf beide Bäume.

**Auf Teilbaum fokussieren:** Jede Kachel mit Unterstellten hat ein Fokus-Symbol. Danach zeigen beide Bäume nur diesen
Teilbaum; darüber steht der Pfad „Gesamtbank › Bereich › Abteilung“, jeder Schritt springt dorthin zurück, „Fokus aufheben“
zeigt wieder alles. Unter dem Fokus entfallen die Ablage „oberste Ebene“ und „Neue Stelle“ im Kopf der Bäume (das Plus an den
Kacheln bleibt). Live-Erkennung, Prüfpunkte, der Schwellenwert nach § 111 BetrVG, Governance und TOM beziehen sich **weiterhin
auf die gesamte Organisation**; ein Hinweis über Live-Erkennung und TOM-Designer nennt den Fokus. Dort stellt man auch ein, was
die Exporte enthalten: *Gesamtstand* (Voreinstellung) oder *Fokus-Ausschnitt*. Im Ausschnitt enthalten Druckvorschau, Word, PowerPoint,
Outlook, Markdown und XML nur den Teilbaum samt zugehörigen Funktionsblöcken und Pool-Personen; die Prüfpunkte und Schwellenwerte
rechnen dann nur über den Teilbaum, und Titel und Dateiname tragen den Zusatz „Ausschnitt“. Das Speichern eines Ausschnitts gilt
nicht als Sicherung des Gesamtstands. Die Auswertungen des Restrukturierungs-Cockpits gelten für den ganzen Datenstand: Ein
Ausschnitt enthält weder ihren Abschnitt der Vorlage noch Szenarien, Triage der Einheiten, Ausscheiden oder die
Käufer-Niederlassung, und bei einem geöffneten Teilstand entfällt der Abschnitt der Vorlage ebenfalls. Hebt man den Fokus auf, gilt
wieder der Gesamtstand.

**Teil-XML:** Das Menü **Datei / Projekt** in der Kopfzeile bietet drei Einträge „Teil-XML: …“:

- *Fokus-Teilbaum speichern* schneidet den fokussierten Teilbaum als `BR-OrgBoard_Teil_<Abteilung>_<Datum>.xml` heraus: IST und
  SOLL des Teilbaums, die zugehörigen Funktionsblöcke (alle ihre IST-Stellen liegen im Teilbaum, ersatzweise nach Abteilung;
  ein Block, der darüber hinausreicht, bleibt im Gesamtstand und wird gemeldet) und die Personen im Pool, deren bisherige
  Stelle im Teilbaum lag. Das Element `<scope>` hält fest, welcher Teilbaum es ist und wo er hängt, siehe
  [Aufbau der XML-Datei](#aufbau-der-xml-datei).
- *Nach Bereichen/Abteilungen zerlegen …* wählt eine Ebene des Organigramms (1 = oberste) und darin die Teilbäume; je gewähltem
  Teilbaum entsteht eine Datei. Der Gesamtstand bleibt unverändert, Stellen oberhalb der gewählten Ebene gehören zu keinem
  Teilstand. Der Browser lädt die Dateien nacheinander herunter und fragt eventuell einmalig, ob das erlaubt ist.
- *Zusammenführen (Merge) …* führt eine oder mehrere Teil-XML-Dateien (gleichzeitig wählbar) in den geöffneten Stand
  zurück. Der Dialog plant zuerst, ohne etwas zu ändern: Er nennt je Datei, was ersetzt, hinzugefügt oder entfernt wird (Stellen
  in SOLL und IST, Funktionsblöcke, Pool), und listet erkannte Konflikte als Fehler (sie sperren „Zusammenführen“), Warnungen
  und Hinweise. Erst „Zusammenführen“ übernimmt; „Rückgängig“ nimmt es in einem einzigen Schritt zurück.

Ein mit „XML öffnen“ geöffneter Teilstand zeigt den Hinweis „Teilstand geöffnet“: Prüfpunkte und Schwellenwerte gelten dann nur
für den Ausschnitt. „XML speichern“ behält den Umfang.

**Regeln beim Zusammenführen:**

- Jeder Teilstand ersetzt genau den Teilbaum seiner Wurzel im SOLL; andere Abteilungen bleiben unberührt. Der Teilbaum behält
  seinen Platz im Gesamtstand (Führungskraft, Reihenfolge); hing er im Teilstand woanders, nennt der Dialog das als Hinweis.
- Das **IST** bleibt, wie es ist; auf Wunsch („Auch das IST der Teilbäume ersetzen“) ersetzt es der Teilstand. Ein neuer
  Teilbaum bringt sein IST immer mit.
- Gibt es die Wurzel im Gesamtstand nicht (neuer Teilbaum), hängt sie unter `anchorParentId`. Fehlt auch diese Führungskraft
  (z. B. gelöscht), hängt der Teilbaum auf oberster Ebene ein (Warnung) oder wird übersprungen (Auswahl im Dialog). Fehlt
  umgekehrt die Wurzel im Teilstand, entfällt der Teilbaum im Gesamtstand (Warnung).
- **Funktionsblöcke und Pool** des Teilbaums ersetzt der Teilstand, die übrigen bleiben. Wer danach auf einer Stelle sitzt,
  verlässt den Pool (Warnung).
- **Fehler** (sperren das Zusammenführen): dieselbe Personalnummer auf mehreren Stellen (zwischen zwei Teilständen oder mit dem
  Rest des Gesamtstands, auch bei geteilten Stellen), sich überschneidende Teilbäume, eine Datei ohne `<scope type="partial">`
  und, nur bei ausgeschalteter Neuvergabe, kollidierende Kennungen.
- **Kollidierende neue Kennungen** sind der Normalfall: Jeder Teilstand zählt neue Stellen- und Funktionsblock-Kennungen für sich
  weiter, so dass zweimal `P011` entsteht. Sie werden standardmäßig automatisch neu vergeben (Hinweis im Dialog; Unterstellungen,
  Pool und TOM-Quellen ziehen mit). Die Stellen im eigenen Teilbaum behalten ihre Kennung.

## Restrukturierungs-Cockpit (bilateral: Bank SE und Käufer-Niederlassung)

Bei einem Teilbetriebsübergang (§ 613a BGB) geht ein Teil der Bank SE (Alt-AG, abgebende Gesellschaft) auf eine neu gegründete
deutsche Niederlassung des Käufers über, die **Käufer-Niederlassung**. Die Bank SE erbringt für sie häufig noch befristet Services
(IT, Backoffice): ein **TSA** (Transitional Service Agreement, Übergangsdienstleistungsvertrag; Standardlaufzeit 36 Monate). Der
Betriebsrat führt die Geschäfte für den übergegangenen Betriebsteil im **Übergangsmandat** (§ 21a BetrVG) weiter, und die
Käufer-Niederlassung besetzt einen Teil ihrer Stellen neu. Das Restrukturierungs-Cockpit, der dritte Reiter neben Organigramm und
TOM-Designer, bildet diese Lage in **einem Projekt** ab: mit zwei Datenständen, drei Bilanzen (Köpfe, Kapazität, Funktionen), dem
Lebenszyklus des TSA, Szenarien, der Triage der Einheiten und der Frist des Übergangsmandats. Den Aufbau des Reiters beschreibt
[Der Reiter „Restrukturierungs-Cockpit“](#der-reiter-restrukturierungs-cockpit).

Alles ist optional: Ohne die neuen Angaben (TSA, Mindestbedarf, Szenarien, Triage, Stichtag, Käufer-Niederlassung) bleiben
Prüfpunkte, Beschlussvorlagen und Dateien unverändert. Felder, Spalten und Abschnitte erscheinen nur, wenn es die Daten dazu gibt,
und ältere Dateien lassen sich weiter öffnen. Die Auswertungen sind Prüfhinweise für die Vorbereitung des Betriebsrats und keine
Rechtsberatung; die Beschlussvorlagen und Dateien bleiben deutsch, die Oberfläche gibt es auch auf Englisch und Französisch.

**Der Ablauf im Überblick:**

1. **Plan der Bank SE erfassen:** IST laden, im [TOM-Designer](#größere-vorhaben-planen-tom-designer-fte) die Funktionsblöcke ableiten
   und je Block Verbleib, [TSA](#tsa-im-tom-kapazität-laufzeit-und-lebenszyklus), Übergang, Abbau und Aufbau planen, dazu den
   operativen Mindestbedarf. Im [Explorer](#organisations-explorer-einheiten-perimeter-triage-und-reifegrad) lassen sich die Einheiten
   triagieren; „In SOLL-Organisation & Pool überführen“ erzeugt das SOLL samt Pools.
2. **Käufer-Niederlassung anlegen:** im Cockpit „Aus dem Plan der Bank SE anlegen …“, siehe
   [Zwei Gesellschaften, ein Projekt](#zwei-gesellschaften-ein-projekt-bank-se-und-käufer-niederlassung).
3. **Stichtag eintragen:** Der Day 1 im Abschnitt „Übergangsmandat“ startet den Monatszähler des TSA und den
   [Fristenwächter](#fristenwächter-des-übergangsmandats).
4. **Bilanzen prüfen:** [Personen](#personenbilanz-köpfe-erhaltungssatz-und-zuordnungsmatrix),
   [Kapazität](#kapazitätsbilanz-fte-day-1-nach-tsa-ende-und-stranded-capacity) und
   [Funktionen](#funktionsbilanz-operativer-mindestbedarf-und-prozessrisiko) zeigen auf den Karten, wo etwas fehlt; verlorene und
   doppelt zugeordnete Köpfe klärt die Zuordnungsmatrix, ein [geordnetes Ausscheiden](#reales-ausscheiden) wird erfasst.
5. **Käufer-Niederlassung begleiten:**
   [Aufbau, Ausschreibung und Besitzstand](#aufbau-ausschreibung-und-besitzstand-bei-der-käufer-niederlassung): Day 1 und Day 100,
   Pflichtfälle der internen Ausschreibung (§ 93 BetrVG) und Besitzstand (§ 613a Abs. 1 BGB).
6. **Szenarien vergleichen:** [Management-Plan und BR-Gegenentwurf](#szenario-manager-management-plan-und-br-gegenentwurf)
   nebeneinander.
7. **Beschließen und weitergeben:** Beschlussvorlage 1 (Bank SE) und 2 (Käufer-Niederlassung) mit ihrem Cockpit-Abschnitt, siehe
   [Exporte und Dateien](#exporte-und-dateien-des-cockpits). Ein vollständiges Beispiel lädt der
   [Musterfall](#musterfall-teilbetriebsübergang--36m-tsa); was das Cockpit nicht leistet, nennen die
   [Grenzen](#grenzen-des-cockpits).

### Zwei Gesellschaften, ein Projekt: Bank SE und Käufer-Niederlassung

Die App hält zwei vollständige Datenstände: die **Bank SE** und die **Käufer-Niederlassung**. Jeder hat sein eigenes IST und SOLL,
seinen eigenen Mitarbeiter-Pool, sein TOM, seine Beschlüsse und sein eigenes Rückgängig. Über den Reitern steht die Leiste
**„Gesellschaft“** mit dem Umschalter **„Bank SE“ | „Käufer-Niederlassung“**. Er gilt für die Reiter Organigramm und TOM-Designer und
für alle Exporte; das Cockpit zeigt beide Gesellschaften. Solange es die Käufer-Niederlassung nicht gibt, ist ihre Option gesperrt,
und „Im Cockpit anlegen“ führt zum Cockpit. Rechts in der Leiste steht der Fristen-Chip des Übergangsmandats (z. B. „§ 21a BetrVG:
noch 142 Tage“ in der Farbe der Ampel); ein Klick öffnet das Cockpit. Mit dem Wechsel der Gesellschaft beginnt die Ansicht neu
(Filter, Fokus, Auf- und Zuklappen); „Rückgängig“, „Wiederholen“ und die Tastenkürzel gelten für die aktive Gesellschaft (im Cockpit
für die Bank SE). Eine Aktion, die beide Gesellschaften ändert (ein Widerspruch nach § 613a Abs. 6 BGB, siehe unten), ist ein
gemeinsamer Schritt: „Rückgängig“ in einer der beiden nimmt sie in beiden zurück, solange die andere Gesellschaft seither nicht
weiter geändert wurde (sonst nur in der aktiven; spätere Änderungen gehen nicht verloren).

Die **Gelenkstelle** ist der Plan der Bank SE: Die Käufer-Niederlassung wird aus ihm abgeleitet und danach eigenständig bearbeitet.
Die Aktionen stehen im Abschnitt „Käufer-Niederlassung: Aufbau, § 93 BetrVG und Besitzstand“ des Cockpits:

- **„Aus dem Plan der Bank SE anlegen …“** öffnet den Dialog „Käufer-Niederlassung aus dem Plan der Bank SE ableiten“ mit den
  Einstellungen des [Übergangs-Exports](#übergang-zum-neuen-arbeitgeber-besetzungsvorschläge-und-carve-out-export) und legt die
  Käufer-Niederlassung als eigenen Datenstand an: leeres IST, die im SOLL der Bank SE entfallenen, übergehenden Stellen als SOLL
  (Standard: als Vakanz mit Besetzungsvorschlag), Pool 2 und Ziel-TOM. Der Titel ihrer Sitzungsdaten erhält den Zusatz
  „ – Käufer-Niederlassung“ und den Vermerk „Übergangsmandat“; die Bank SE bleibt unverändert. Es gibt nur etwas zu übertragen,
  wenn der Plan der Bank SE Stellen enthält, die im SOLL entfallen und übergehen (etwa nach „In SOLL-Organisation & Pool
  überführen“); sonst nennt die Vorschau im Dialog die Gründe.
- Danach ist die Käufer-Niederlassung **frei bearbeitbar** wie jeder Datenstand: Organigramm, Pool, TOM und Beschlüsse. Mit leerem
  IST gelten die Prüfpunkte wie beim
  [Laden beim neuen Arbeitgeber](#übergang-zum-neuen-arbeitgeber-besetzungsvorschläge-und-carve-out-export) (besetzte Stellen sind
  Zugänge nach § 99, Vakanzen neue Stellen nach § 93 BetrVG). Ein Abgleich mit der Bank SE in Echtzeit findet nicht statt (siehe
  [Grenzen](#grenzen-des-cockpits)); die Bilanzen vergleichen aber stets den aktuellen Stand beider Gesellschaften. Den
  **Übergang** führt dabei die Bank SE (siehe [Übergang zwischen den Gesellschaften](#übergang-zwischen-den-gesellschaften-widerspruch-und-pool-der-käufer-niederlassung)).
- **„Aus dem Plan der Bank SE neu ableiten …“** (so heißt die Schaltfläche, sobald es die Käufer-Niederlassung gibt) ersetzt sie nach
  Rückfrage durch einen neuen Auszug: Ihre Eingaben (IST, SOLL, Pool, TOM, Beschlüsse) gehen verloren, und „Rückgängig“ stellt sie
  nicht wieder her.
- **„Käufer-XML exportieren“** sichert die Käufer-Niederlassung als eigene Datei `BR-OrgBoard_Uebergang_<Titel>_<Datum>.xml` im
  Format des Übergangs-Exports; sie lässt sich als eigenes Projekt öffnen und gilt danach als gesichert.
- **„Käufer-XML laden …“** liest eine solche Datei (Käufer-XML oder Übergangs-Export) als Käufer-Niederlassung ein und ersetzt eine
  vorhandene nach Rückfrage. Aus einer Projektdatei übernimmt es nur den Hauptdatenstand und sagt das in der Meldung; ein ganzes
  Projekt lädt „XML öffnen“.
- Das **ganze Projekt** sichert „XML speichern“ in einer Datei: die Bank SE samt Szenarien, Triage und Ausscheiden und die
  Käufer-Niederlassung als eigenen Abschnitt (siehe [Aufbau der XML-Datei](#aufbau-der-xml-datei), Version 3); „XML öffnen“ stellt
  beides wieder her und beginnt mit der Bank SE. Eine neu angelegte oder geladene Käufer-Niederlassung gilt als ungesichert, bis eine
  dieser Dateien sie sichert (der Browser warnt beim Schließen der Seite). Die Markdown-Datei enthält dagegen den Datenstand der
  aktiven Gesellschaft.

**Beschlussvorlage 1 und 2:** Jede Gesellschaft hat ihre eigene Beschlussvorlage mit den Prüfpunkten nach § 99 und § 93 BetrVG, der
Governance-Prüfung usw. *Beschlussvorlage 1* gehört zur Bank SE, *Beschlussvorlage 2* zur Käufer-Niederlassung; das Cockpit zeigt
beide im selben Abschnitt über „Beschlussvorlage 1 ansehen (Bank SE)“ und „Beschlussvorlage 2 ansehen (Käufer-Niederlassung)“ (die
zweite erst, wenn es die Käufer-Niederlassung gibt): Sie öffnen die Druckvorschau der jeweiligen Vorlage, ohne die aktive Gesellschaft
zu wechseln. Druckvorschau, Word, Markdown, Outlook, CSV und PowerPoint gelten sonst immer für die
aktive Gesellschaft; die Dateinamen tragen den Titel ihrer Sitzungsdaten. Jede Vorlage enthält ihren
[eigenen Cockpit-Abschnitt](#exporte-und-dateien-des-cockpits).

### Übergang zwischen den Gesellschaften: Widerspruch und Pool der Käufer-Niederlassung

Das Arbeitsverhältnis geht im Betriebsübergang kraft Gesetzes über (§ 613a Abs. 1 BGB); eine Zustimmung der Person braucht es
nicht. Sie kann innerhalb eines Monats nach Zugang einer ordnungsgemäßen Unterrichtung schriftlich widersprechen (§ 613a Abs. 5, 6
BGB), gegenüber dem bisherigen oder dem neuen Arbeitgeber; dann bleibt ihr Arbeitsverhältnis bei der Bank SE. Die App führt deshalb
den **Stand des Übergangs bei der Bank SE** (Pool 2: Stand, Zugang der Unterrichtung, Widerspruchsfrist; Pool 1: Widerspruch) und
die **Zuordnung zu Stellen bei der Käufer-Niederlassung**:

- **Ein Pool bei der Käufer-Niederlassung im Aufbau:** Solange ihr IST leer ist, hat die Käufer-Niederlassung nur den Pool
  **„Übergang ohne Stelle (§ 613a BGB) – Zuordnung offen“**: Personen, deren Arbeitsverhältnis übergeht und die dort noch keine
  Stelle haben. Pool 1, „In Übergangs-Pool verschieben“, „Zurück in Pool 1“, die Auswahl des Stands und die Zielstelle gibt es dort
  nicht; jede Kachel zeigt den Stand der Bank SE nur an (z. B. „Bank SE: Offen – Widerspruch noch möglich · Widerspruchsfrist bis
  Mo., 18.01.2027 (noch 12 Tage)“). Wer eine besetzte Stelle löst oder auf den Pool zieht, legt die Person in diesen Pool;
  „Entfernen“ nimmt nur den Pool-Eintrag, denn ein Ausscheiden erfasst die Bank SE. Ältere Käufer-Dateien mit Personen in „Pool 1“
  öffnen mit diesen Personen im Übergang. Mit eigenem IST (z. B. nach „SOLL als neues IST übernehmen“) ist die Käufer-Niederlassung
  eine gewöhnliche Organisation mit Pool 1 und Pool 2.
- **Stand an den Besetzungsvorschlägen:** Jeder Besetzungsvorschlag der Käufer-Niederlassung nennt den Stand bei der Bank SE.
  „Vorschlag übernehmen“ und „Stelle zuweisen“ bleiben bei offenem Stand möglich (ab dem Stichtag ist die Person tatsächlich dort
  tätig); die Meldung kennzeichnet die Zuordnung dann als **vorläufig** und nennt die Frist. Liegt die Person bei der Bank SE in
  Pool 1 (Übergang dort noch nicht vorgesehen), weist die Meldung darauf hin.
- **Sperre bei Widerspruch:** Wer bei der Bank SE widersprochen hat, kann bei der Käufer-Niederlassung keine Stelle besetzen:
  „Vorschlag übernehmen“ und „Stelle zuweisen“ sind gesperrt, die Kachel lässt sich nicht auf eine Stelle ziehen.
- **Widerspruch bei der Bank SE** („Widerspruch eingelegt“ in Pool 2): Die Käufer-Niederlassung führt die Person danach nicht mehr
  (Stelle wieder vakant, Vorschläge und Pool-Eintrag entfallen), siehe [Mitarbeiter-Pool](#stelle-und-person-trennen-mitarbeiter-pool).
- **Widerspruch, der bei der Käufer-Niederlassung bekannt wird:** „Widerspruch erfassen“ an der Kachel im Pool oder – beim Lösen
  einer besetzten Stelle – die Wahl „Widerspruch gegen den Übergang (§ 613a Abs. 6 BGB)“ im Dialog (nur für eine einzelne interne
  Person). Der Widerspruch wirkt bei der Bank SE: Dort kommt die Person nach Pool 1 mit Widerspruch (aus Pool 2, in Pool 1
  gekennzeichnet oder mit ihrer Stelle im IST neu aufgenommen; steht sie dort auf einer Stelle des SOLL, bleibt sie dort). Bei der
  Käufer-Niederlassung entfällt sie (Stelle vakant bzw. gestrichen, Vorschläge und Pool-Eintrag). Beides ist ein Schritt für
  „Rückgängig“. Ein in älteren Ständen nur bei der Käufer-Niederlassung erfasster Widerspruch („Widerspruch nur hier erfasst“) lässt
  sich mit „Bei der Bank SE erfassen“ übernehmen; die [Personenbilanz](#personenbilanz-köpfe-erhaltungssatz-und-zuordnungsmatrix)
  weist darauf hin.

Personen erkennt die App wie überall an der Personalnummer, sonst am Namen.

### Der Reiter „Restrukturierungs-Cockpit“

Der Reiter gilt für das ganze Projekt und rechnet nur, solange er aktiv ist. Alle Zahlen beziehen sich auf das aktive Szenario der
Bank SE. Von oben nach unten:

- **Kopf:** der Titel, das aktive Szenario und Statuschips: Bank SE („n Köpfe · x FTE im IST“), Käufer-Niederlassung („n Stellen · x
  FTE im SOLL“ bzw. „noch nicht angelegt“), „Stichtag (Day 1)“ (solange er fehlt, mit dem Knopf „Festlegen“, der zum Feld springt),
  der Fristen-Chip und „Die drei Bilanzen sind ohne Auffälligkeit“ bzw. „n Hinweise in den Bilanzen“. Darunter steht, falls nötig,
  der Dringlichkeitshinweis des Fristenwächters.
- **Die drei Bilanzen** als Karten mit ✓/⚠, den vorgeschriebenen Warnungen und Sprungmarken zu den Einzelheiten:
  [Personenbilanz](#personenbilanz-köpfe-erhaltungssatz-und-zuordnungsmatrix),
  [Kapazitätsbilanz](#kapazitätsbilanz-fte-day-1-nach-tsa-ende-und-stranded-capacity) und
  [Funktionsbilanz](#funktionsbilanz-operativer-mindestbedarf-und-prozessrisiko).
- **Einklappbare Abschnitte** in dieser Reihenfolge, jeder mit einer Kennzahl in der Titelzeile, auch wenn er zugeklappt ist:
  „TSA-Lebenszyklus (Übergangsdienstleistungsvertrag)“, „Organisationsexplorer: Perimeter-Triage und Reifegrad“, „Szenario-Vergleich:
  Management-Plan und BR-Gegenentwurf“, „Zuordnungsmatrix (Bank SE ↔ Käufer-Niederlassung)“, „Reales Ausscheiden (Rente,
  Altersteilzeit, Aufhebungsvertrag)“, „Übergangsmandat (§ 21a BetrVG)“ und „Käufer-Niederlassung: Aufbau, § 93 BetrVG und
  Besitzstand“. Anfangs offen sind TSA, Explorer, Übergangsmandat und Käufer-Niederlassung.

### Personenbilanz (Köpfe): Erhaltungssatz und Zuordnungsmatrix

Arbeitsrechtlich zählen Köpfe, nicht FTE (§ 111 BetrVG, § 17 KSchG). Die Personenbilanz stellt deshalb sicher, dass beim
Teilbetriebsübergang niemand „verloren geht“. Nach dem **Erhaltungssatz** hat jeder interne Kopf des IST der Bank SE genau einen
Zustand:

```text
IST-Köpfe = Verbleib + Übergang + Pool 1 + Pool 2 + Ausscheiden (+ Doppelzuordnung + verloren)
```

Bei einer Stelle mit mehreren Besetzungen ([n:1](#teilzeit-und-job-sharing-mehrere-personen-je-stelle-n1)) zählt jede Person;
Fremdpersonal und Vakanzen zählen nie. Dieselbe Person erkennt die App wie im Vergleich von IST und SOLL: an der Personalnummer,
sonst – wenn eine fehlt – am Namen; zwei verschiedene Personalnummern sind nie dieselbe Person. Die Bilanz gilt als erfüllt
(„Erhaltungssatz erfüllt“), wenn kein Kopf verloren und keiner doppelt zugeordnet ist. Sonst zeigt die Karte „Erhaltungssatz
verletzt: 1 verloren · 0 doppelt zugeordnet“ und nennt bis zu fünf Namen („⚠ Erhaltungssatz verletzt: 1 Kopf des IST ist weder einer
SOLL-Stelle noch einem Pool noch einem Ausscheiden zugeordnet (verlorener Kopf: …). Pool oder Ausscheiden erfassen.“).

| Zustand                                | Bedeutung                                                    | Rechtsgrundlage / BR-Verfahren (letzte Spalte der Matrix) |
| -------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------- |
| **Verbleib Bank SE**                   | Stelle im SOLL der Bank SE                                   | § 99 BetrVG bei Versetzung oder Umgruppierung |
| **Übergang Käufer-Niederlassung**      | Stelle im SOLL der Käufer-Niederlassung                      | Übergang (§ 613a BGB) → § 99 BetrVG Eingruppierung bei der Käufer-Niederlassung, Besitzstand wahren |
| **Pool 1 (Bank SE): Verbleib ungeklärt** | Person ohne Stelle bei der Bank SE                         | Weiterbeschäftigung und Sozialplan prüfen (§§ 102, 111, 112 BetrVG); mit Widerspruch: „Widerspruch (§ 613a Abs. 6 BGB): bleibt bei der Bank SE, Kündigungsschutz, Pool 1“ |
| **Pool 2: Übergang ohne Day-1-Stelle** | Übergang vorgesehen, noch keine Stelle bei der Käufer-Niederlassung | „Stelle zuordnen“, bei vorhandenem Besetzungsvorschlag „Vorschlag übernehmen“ |
| **Reales Ausscheiden**                 | als [Ausscheiden](#reales-ausscheiden) erfasst               | mit dem Grund, z. B. „Rente: geordnetes Ausscheiden“ |
| **Doppelt zugeordnet**                 | Stelle im SOLL beider Gesellschaften                         | Doppelzuordnung: klären, wo die Person arbeitet |
| **Nicht zugeordnet (verloren)**        | kein anderer Zustand trifft zu                               | Keine Zuordnung: Pool oder Ausscheiden erfassen |

**Rangfolge:** Trifft mehr als ein Zustand zu, gilt der erste in dieser Reihenfolge:

1. *Doppelt zugeordnet:* Die Person steht im SOLL der Bank SE *und* im SOLL der Käufer-Niederlassung auf einer Stelle.
2. *Pool 1 mit Widerspruch:* Die Person liegt in Pool 1 der Bank SE mit dem Kennzeichen „Widerspruch § 613a Abs. 6“.
3. *Übergang:* Sie steht auf einer Stelle im SOLL der Käufer-Niederlassung.
4. *Verbleib:* Sie steht auf einer Stelle im SOLL der Bank SE.
5. *Pool 2:* Sie liegt in Pool 2 der Bank SE oder im Pool der Käufer-Niederlassung (dort geht jede Person über).
6. *Pool 1:* Sie liegt in Pool 1 der Bank SE.
7. *Reales Ausscheiden:* Sie ist unter den Ausscheidenden erfasst.
8. *Nicht zugeordnet:* kein Fall trifft zu. Das ist der Fehler, den der Erhaltungssatz aufdecken soll.

**Widerspruch (§ 613a Abs. 6 BGB):** Der Widerspruch ist eine Erklärung der Person und geht veralteten Angaben der
Käufer-Niederlassung vor: Die Person gilt sofort als Pool 1 der Bank SE (die Karte nennt sie unter „davon n mit Widerspruch
(§ 613a Abs. 6 BGB)“), auch wenn die Käufer-Niederlassung sie noch als Stelleninhaber, Besetzungsvorschlag oder Pool-Eintrag führt.
Dann fordert ein Hinweis, die Käufer-Niederlassung zu bereinigen; zwischen den Gesellschaften verschiebt sich niemand. Nur eine
Doppelzuordnung geht dem Widerspruch vor.

**Besetzungsvorschläge sind keine Besetzung:** Wer an einer Stelle der Käufer-Niederlassung nur vorgeschlagen ist, bleibt in Pool 2
(wenn er dort liegt) oder gilt als verloren; die Matrix nennt die Stelle des Vorschlags („Vorschlag: K02“). Erst „Vorschlag
übernehmen“ besetzt die Stelle.

**Zugänge und Hinweise:** Köpfe im SOLL, die im IST der Bank SE nicht stehen (Einstellungen u. Ä.), sind Zugänge und nicht Teil der
Bilanz; die Karte nennt sie gesondert („Zugänge im SOLL (nicht Teil der Bilanz): n bei der Bank SE, m bei der
Käufer-Niederlassung“). Personen aus Pool 2, die bei der Käufer-Niederlassung nirgends vorkommen (weder als Stelle noch als
Besetzungsvorschlag noch im Pool), weist ein Hinweis aus; das ist kein Fehler des Erhaltungssatzes. Steht ein Widerspruch nur im Pool
der Käufer-Niederlassung (ältere Stände), nicht bei der Bank SE, verlangt ein Hinweis, ihn dort zu erfassen („Bei der Bank SE
erfassen“, siehe [Übergang zwischen den Gesellschaften](#übergang-zwischen-den-gesellschaften-widerspruch-und-pool-der-käufer-niederlassung)).

**Zuordnungsmatrix:** Im Abschnitt „Zuordnungsmatrix (Bank SE ↔ Käufer-Niederlassung)“ steht je Kopf eine Zeile mit Person, Stelle
im IST, SOLL Bank SE, SOLL Käufer-Niederlassung, Zustand und Rechtsgrundlage / BR-Verfahren. Bei Pool 2 steht unter dem Zustand der
Stand des Übergangs und, wenn der Zugang der Unterrichtung erfasst ist, die Widerspruchsfrist (bei offenem Stand mit den
verbleibenden Tagen bzw. „abgelaufen – Stand prüfen“). Die Suche („Personen suchen“) findet
Name, Personalnummer, Stelle oder Abteilung; die Chips „Alle“, „Verbleib“, „Übergang“, „Pool 1“, „Pool 2“, „Ausgeschieden“,
„Doppelt“ und „Verloren“ filtern nach Zustand und nennen die Zahl. Die Liste erscheint seitenweise (100 Zeilen, dann „… weitere
anzeigen“). Auf der Karte der Personenbilanz führen „Nicht zugeordnete Köpfe in der Zuordnungsmatrix anzeigen“ und „Doppelt
zugeordnete Köpfe in der Zuordnungsmatrix anzeigen“ zu den Fehlern. Ein verlorener Kopf ist behoben, sobald die Person eine Stelle
erhält, in einen Pool kommt oder als [Ausscheiden](#reales-ausscheiden) erfasst ist.

### Kapazitätsbilanz (FTE): Day 1, nach TSA-Ende und Stranded Capacity

Die Kapazitätsbilanz rechnet in FTE auf der Ebene des TOM, für das aktive Szenario. Je Funktionsblock gilt **IST = Verbleib + TSA +
Übergang + Abbau**; ein geplanter **Aufbau** (neue Stellen, Ausschreibung nach § 93 BetrVG) kommt in der Bank SE obendrauf. Die Karte
„Kapazitätsbilanz (FTE)“ zeigt:

| Zeile                       | Bedeutung                                                                                                         |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| IST Bank SE                 | Summe des IST-Volumens aller Funktionsblöcke                                                                      |
| Verbleib Bank SE            | dauerhaft in der Bank SE bleibende Kapazität                                                                      |
| TSA (befristet gebunden)    | für das TSA zugunsten der Käufer-Niederlassung gebundene Kapazität (nur mit TSA)                                  |
| Übergang § 613a             | an die Käufer-Niederlassung übergehende Kapazität                                                                 |
| Netto-Abbau                 | wegfallende Kapazität                                                                                             |
| Aufbau in der Bank SE (neu) | geplante neue Kapazität                                                                                           |
| **Bank SE am Day 1**        | Verbleib + TSA + Aufbau                                                                                           |
| **Bank SE nach TSA-Ende**   | Verbleib + Aufbau                                                                                                 |
| **Stranded Capacity**       | TSA-Kapazität ohne Folgegeschäft nach dem Ende des TSA, z. B. „nach Monat 36: 3,0 FTE“; enden Laufzeiten in verschiedenen Monaten, steht jedes Ende gesondert |
| Käufer-Niederlassung        | Übergang aus der Bank SE, „Zielvolumen laut TOM“ der Käufer-Niederlassung („kein TOM“, solange sie keines hat) und „Aufbau über den Übergang hinaus“ (Zielvolumen − Übergang, mindestens 0) |

Der Status der Karte lautet „Bilanz ausgeglichen“, „x FTE nicht zugeordnet“ oder „x FTE zu viel zugeordnet“. Die Hinweise nennen
auch die Stranded Capacity („Stranded Capacity: Nach 36 Monaten (Ende des TSA) bleiben 3,0 FTE ohne Folgegeschäft in der Bank SE.“)
und, wenn die Käufer-Niederlassung ein TOM hat, ob deren Zielvolumen die übergehenden FTE übersteigt (Aufbau mit neuen Planstellen,
für die die interne Ausschreibung vor externer Besetzung verlangt werden kann, § 93 BetrVG) oder nicht abdeckt (es fehlen Zielstellen).
Die Stranded Capacity ist ein Planungsrisiko-Indikator und keine rechtliche Schlussfolgerung; die
[TSA-Auslaufwarnung](#tsa-im-tom-kapazität-laufzeit-und-lebenszyklus) verweist auf die frühzeitige Regelung im Sozialplan.

### Funktionsbilanz: operativer Mindestbedarf und Prozessrisiko

Der Betriebsrat kann je Funktionsblock den **Mindestbedarf (FTE)** erfassen: den operativ nötigen Kapazitätsbedarf der Funktion zur
Prozessabsicherung (im TOM-Designer in der Zeile „TSA und Mindestbedarf“; leer = nicht erfasst, 0 ist eine gültige Angabe). Die
Funktionsbilanz vergleicht ihn mit der geplanten Kapazität:

- **Besetzt am Day 1:** Verbleib + TSA + Übergang + Aufbau,
- **Besetzt nach TSA-Ende:** Verbleib + Übergang + Aufbau (die Funktion wird auch von den Personen erbracht, die im
  Betriebsübergang übergehen),
- **Lücke:** Bedarf − Besetzung; über 0 ist eine Unterdeckung.

Blöcke ohne erfassten Mindestbedarf bleiben außen vor. Für jede Unterdeckung am Day 1 erscheint der vorgeschriebene Wortlaut, mit
Verweis auf § 87 Abs. 1 Nr. 7 BetrVG (Gesundheitsschutz):

```text
⚠ Prozessrisiko / Überlastungsgefahr (§ 87 Abs. 1 Nr. 7 BetrVG): In Funktion Kreditabwicklung fehlen 1,5 FTE zur operativen Mindestabdeckung.
```

Ist die Funktion am Day 1 gedeckt und fällt erst nach dem Ende des TSA unter den Mindestbedarf, lautet der Hinweis „⚠ Prozessrisiko
nach TSA-Ende (§ 87 Abs. 1 Nr. 7 BetrVG): In Funktion … fehlen nach Ablauf des TSA … FTE zur operativen Mindestabdeckung.“ Die Karte
„Funktionsbilanz (operativer Mindestbedarf)“ führt die Funktionsblöcke mit erfasstem Mindestbedarf tabellarisch auf (Mindestbedarf,
besetzt und Lücke am Day 1 und nach TSA-Ende). Im TOM-Designer zeigen Chips den Stand („⚠ Mindestbedarf unterschritten: n
Funktionen“, „⚠ Nach TSA-Ende unter Mindestbedarf: n Funktionen“, „✓ Mindestbedarf gedeckt: n Funktionen erfasst“), und jede Karte
nennt ihren eigenen („⚠ Am Day 1 fehlen x FTE zum Mindestbedarf“).

### TSA im TOM: Kapazität, Laufzeit und Lebenszyklus

Das **TSA** (Transitional Service Agreement, Übergangsdienstleistungsvertrag) bindet nach dem Betriebsübergang Personen der Bank SE
befristet für die Käufer-Niederlassung (IT, Backoffice …). Sie bleiben auf ihren Stellen in der Bank SE; nach dem Ende der Laufzeit
entfällt der Bedarf. Das TOM nimmt es je Funktionsblock in der zweiten Zeile **„TSA und Mindestbedarf“** der SOLL-Karte auf:

| Feld                      | Bedeutung                                                                                                                  |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **TSA-Kapazität (FTE)**   | Kapazität in der Bank SE, die befristet für das TSA gebunden ist (Schritte von 0,5 FTE); sie zählt am Day 1 zum Stellenvolumen der Bank SE |
| **TSA-Laufzeit (Monate)** | ganze Monate von 1 bis 120; leer = Standard des Szenarios (Vorgabe 36 Monate, im Feld als Platzhalter sichtbar)             |
| **Mindestbedarf (FTE)**   | operativer Mindestbedarf der Funktion, siehe [Funktionsbilanz](#funktionsbilanz-operativer-mindestbedarf-und-prozessrisiko); leer = nicht erfasst |

Die Bilanz je Block lautet damit **IST = Verbleib + TSA + Übergang + Abbau**; der Aufbau (neue Stellen) steht darüber hinaus. Der
TOM-Designer zeigt die TSA-Kapazität als eigenen Chip zwischen Verbleib und Übergang („TSA-Kapazität (FTE)“; der Tooltip nennt die
längste Laufzeit und den Umfang in FTE-Monaten) und hinter dem Stand des Blocks („· TSA 2,0 FTE“); „⚡ Unstimmige Summe“ rechnet das
TSA mit. Die Standard-Laufzeit ist ein Parameter des [Szenarios](#szenario-manager-management-plan-und-br-gegenentwurf) („Standard-Laufzeit
TSA (Monate)“, Vorgabe 36). Bei „In SOLL-Organisation & Pool überführen“ zählt die TSA-Kapazität wie der Verbleib.

**Lebenszyklus:** Der Abschnitt „TSA-Lebenszyklus (Übergangsdienstleistungsvertrag)“ des Cockpits zeigt, wie sich die Bindung über
die Zeit entwickelt:

- *Monatszähler:* Er beginnt mit dem **Stichtag** (Day 1, siehe [Fristenwächter](#fristenwächter-des-übergangsmandats)). Monat 1 ist
  der erste Kalendermonat danach, am Tag der Wiederkehr des Stichtags beginnt der nächste (Stichtag 01.01.2027: Monat 1 bis zum
  31.01., Monat 2 ab dem 01.02.). Kapazität mit der Laufzeit n ist bis zum Ende von Monat n gebunden und ab Monat n + 1 frei. Ohne
  Stichtag gibt es keinen Zähler; die ganze Kapazität gilt dann als gebunden.
- *Stand:* „Nicht terminiert“ (kein Stichtag oder kein TSA), „Geplant“ (der Stichtag liegt in der Zukunft), „Läuft: Monat 7 von 36“
  und „Beendet“.
- *Kennzahlen:* „Heute gebunden“ („x von y FTE“), „Längste Laufzeit“, „FTE-Monate“ (Summe aus FTE × Monaten, ein Kostenindikator des
  TSA) und „Stranded Capacity“.
- *Phasen:* „Phase 1: TSA läuft“ (Day 1 bis zum Ende der längsten Laufzeit: die gebundenen FTE) und „Phase 2: nach dem TSA“ (ab dem
  Folgemonat: die FTE ohne Folgegeschäft); die aktuelle Phase ist gekennzeichnet.
- *Tabellen:* „Verlauf der gebundenen Kapazität“ (ab Monat 1 und ab jedem Monat nach dem Ende einer Laufzeit: gebunden und frei
  geworden) und die Funktionsblöcke mit TSA (Laufzeit, FTE-Monate, „Frei ab Monat“).

**TSA-Auslaufwarnung:** Mit TSA-Kapazität erscheint der vorgeschriebene Hinweis (im Abschnitt mit dem Knopf „Warnung kopieren“, in
den Hinweisen der Bilanzen und in der Beschlussvorlage):

```text
TSA-Auslaufwarnung: Nach 36 Monaten entfällt der TSA-Bedarf von 3,0 FTE in IT/Infrastruktur. Frühzeitige Qualifizierungs- und Re-Allokationsvereinbarung im Sozialplan (§ 112 BetrVG) verhandeln!
```

Der Bereich ist die Abteilung der Funktionsblöcke mit TSA, ersatzweise der Name des Blocks. Enden Laufzeiten in verschiedenen Monaten,
steht je Ende eine Aussage („… in IT/Infrastruktur; nach 24 Monaten entfällt der TSA-Bedarf von … FTE in …“), der Schlusssatz nur
einmal.

### Szenario-Manager: Management-Plan und BR-Gegenentwurf

Ein **Szenario** ist eine vollständige TOM-Planung (Funktionsblöcke mit Verbleib, TSA, Übergang, Abbau, Aufbau und Mindestbedarf)
samt Parametern, z. B. der **Management-Plan** der Arbeitgeberseite und der **BR-Gegenentwurf** des Betriebsrats. Sie liegen
nebeneinander im selben Projekt; das **aktive Szenario** ist das TOM, das der TOM-Designer bearbeitet und auf das sich alle Zahlen
des Cockpits beziehen. Szenarien betreffen nur das TOM: Die SOLL-Organisation und die Pools gehören nicht dazu. Die Leiste
**„Szenarien“** steht über der Überschrift des TOM-Designers der Bank SE; die Käufer-Niederlassung hat keine Szenarien:

- *Anlegen:* Solange noch kein Szenario angelegt ist, gilt das TOM als Management-Plan („nicht angelegt“). Szenarien entstehen nur
  auf ausdrückliche Handlung; bis dahin bleiben Dateien, wie sie waren. „Szenario anlegen“ (später „Neues Szenario“) fragt nach Name
  und Urheber („Management“ oder „Betriebsrat“; Vorgabe Betriebsrat mit dem Namensvorschlag „BR-Gegenentwurf“, für Management
  „Management-Plan“), kopiert das TOM und die Parameter des aktiven Szenarios und macht die Kopie zum aktiven Szenario. Beim ersten
  Anlegen bleibt das heutige TOM als „Management-Plan“ erhalten. In den Dateien heißen die Kennungen `mgmt_proposal` und
  `br_alternative`, danach `_2`, `_3` …
- *Bearbeiten* (Stift): Name, Beschreibung, Urheber, „Standard-Laufzeit TSA (Monate)“ (1 bis 120; sie gilt für alle Funktionsblöcke
  ohne eigene TSA-Laufzeit) und „Ziel-Übergangsquote (%)“ (Anteil des IST-Volumens, der übergehen soll; 0 = keine Zielquote). Jede
  Eingabe wirkt sofort; aufeinanderfolgende Eingaben in einem Feld sind ein Schritt für „Rückgängig“.
- *Wechseln:* Das TOM des gewählten Szenarios wird das TOM des Datenstands. Die SOLL-Organisation bleibt unverändert und folgt dem
  TOM erst mit „In SOLL-Organisation & Pool überführen“.
- *Löschen:* nach Rückfrage das aktive Szenario samt TOM, nie das letzte; danach wird das erste verbleibende aktiv.
- Anlegen, Wechseln, Bearbeiten und Löschen sind je ein Schritt für „Rückgängig“.

**Vergleichen:** Ab zwei Szenarien öffnet „Vergleichen“ die Ansicht unter der Leiste; dieselbe Ansicht steht im Cockpit im Abschnitt
„Szenario-Vergleich: Management-Plan und BR-Gegenentwurf“. Szenario A (Vorgabe: das aktive) und Szenario B (Vorgabe: das erste andere)
lassen sich wählen und mit „Tauschen“ vertauschen; alle Differenzen sind **B − A**. Verglichen wird das TOM, nicht die
SOLL-Organisation. Die Ansicht zeigt:

- die *Zusammenfassung* in wenigen Sätzen („BR-Gegenentwurf“ weicht von „Management-Plan“ in 3 von 8 Funktionsblöcken ab; abweichende
  Kennzahlen; betroffene Abteilungen),
- die *Kennzahlen der Bank SE* in A, B und Differenz: IST-Volumen, Verbleib Bank SE, TSA-Kapazität, Übergang § 613a BGB, Abbau, Aufbau,
  Stellenvolumen Bank SE am Tag 1 und nach TSA-Ende, Stranded Capacity nach TSA-Ende, TSA-Umfang (FTE-Monate, Kostenindikator),
  Funktionen unter dem Mindestbedarf, fehlende FTE gegenüber dem Mindestbedarf, nicht ausgeglichene Funktionsblöcke, Übergangsquote
  (Übergang / IST), Ziel-Übergangsquote und die Abweichung davon,
- die *Köpfe* im IST, im Abbau und im Übergang (Schätzung: Anhaltswerte nach „Bestand vorläufig fortschreiben“, keine Auswahl von
  Personen),
- die *Funktionsblöcke* Zelle für Zelle (Verbleib, TSA, Übergang, Abbau, Aufbau, Mindestbedarf, TSA-Laufzeit; Unterschiede als
  „A → B“, Blöcke nur in einem Szenario markiert; „Nur Unterschiede zeigen“ blendet gleiche Blöcke aus) und
- die *betroffenen Abteilungen* mit ihren FTE-Differenzen.

Die Beschlussvorlage enthält denselben Vergleich, siehe [Exporte und Dateien](#exporte-und-dateien-des-cockpits).

### Organisations-Explorer: Einheiten, Perimeter-Triage und Reifegrad

Der Abschnitt „Organisationsexplorer: Perimeter-Triage und Reifegrad“ zeigt die Organisation als Baumgitter nach **Einheiten**. Eine
Einheit ist ein Teilbaum; ihre Wurzel ist die Führungsstelle, also eine Stelle mit Unterstellten. Das Gitter zeichnet nur die
sichtbaren Zeilen und bleibt deshalb auch bei 1.000 Stellen und mehr flüssig.

- *Spalten:* „Einheit“ (Einrückung, Auf-/Zuklappen, Stellenbezeichnung und Name), „Eigene FTE“ und „Eigene Köpfe“ (die
  Führungsstelle und ihre unmittelbar unterstellten Einzelstellen, ohne Untereinheiten), „FTE kaskadiert“ und „Köpfe kaskadiert“
  (**Roll-up** des ganzen Teilbaums), „Triage“, „Reifegrad“ und „Aktionen“. Gezählt werden interne Personen: Eine Vakanz zählt als
  Stelle, aber mit 0 Köpfen und 0 FTE, Externe zählen nicht, auf einer n:1-Stelle zählt jede Person als Kopf. „Einzelstellen anzeigen“
  blendet auch die Stellen ohne Unterstellte als eigene Zeilen ein.
- *Teilzeitüberhang:* Übersteigen die Köpfe eines Teilbaums seine FTE, steht ein Warnsymbol an der Zeile („Teilzeitüberhang“): Das
  Arbeitsrecht zählt Köpfe (§ 111 BetrVG, § 17 KSchG).
- *Suche und Aufklappen:* „Einheiten suchen“ findet Name, Personalnummer, Stellen-ID, Jobtitel oder Abteilung; mehrere Wörter müssen
  alle vorkommen, Groß-/Kleinschreibung und Umlaute spielen keine Rolle. Beim Suchen stehen alle Treffer aufgeklappt, die Einheiten
  darüber bleiben gedimmt sichtbar. „Alles aufklappen“ und „Alles zuklappen“ wirken auf alle Einheiten.
- *Seite:* Der Schalter „IST“ | „SOLL“ wählt, welche Organisation das Gitter zeigt. Triage und Reifegrad lassen sich nur im IST der
  Bank SE pflegen; das SOLL ist nur zur Ansicht.
- *Fokus:* Ein Klick auf eine Einheit, „Auf Teilbaum fokussieren“ in der Spalte „Aktionen“ oder Enter bei einer Einheit ohne
  Unterstellte wechselt zur Bank SE, fokussiert den Teilbaum und öffnet den Organigramm-Reiter, siehe
  [Auf Teilbaum fokussieren](#große-organisationen-1000-stellen-und-mehr-suche-fokus-teil-xml).
- *Übersicht:* Chips nennen je Triage „Stellen · FTE · Köpfe“ und die Einheiten mit eigener bzw. ohne Triage sowie die Zahl der
  Einheiten je Reifegrad.

**Perimeter-Triage:** Jede Einheit lässt sich einem der drei Stände zuordnen oder bleibt „Nicht triagiert“. Die Oberfläche markiert
sie mit einem farbigen Punkt, Vorlage und Dateien nennen die Wörter:

| Triage (Wortlaut)                        | Punkt | Bedeutung                                                                      |
| ---------------------------------------- | ----- | ------------------------------------------------------------------------------ |
| `Bank SE (Retained / Out-of-Scope)`      | grün  | Die Einheit verbleibt in der Bank SE                                           |
| `Käufer § 613a (Carve-Out)`              | rot   | Die Einheit geht im Betriebsübergang an die Käufer-Niederlassung über          |
| `Hybride Einheit (Split / Reorg & TSA)`  | gelb  | Die Einheit wird geteilt oder reorganisiert, gegebenenfalls mit TSA            |

Triage und Reifegrad gelten für die ganze Einheit, **bis eine Untereinheit eine eigene Angabe trägt**: Wirksam ist die eigene
Angabe, sonst die der nächsthöheren Einheit mit Angabe (beides erbt getrennt). Geerbte Werte und der Standard stehen abgeblendet;
„Nicht triagiert“ bzw. „Triage entfernen (erbt)“ löscht nur die eigene Angabe.

**Reifegrad (Stage-Gate):** „1. Baseline erfasst“ (Standard, grau), „2. In Bearbeitung / TOM-Entwurf“ (gelb), „3. BR-Ausschuss
geprüft“ (blau) und „4. Beschluss gefasst / Frozen“ (grün). Stufe 4 trägt den Hinweis „Eingefroren“: Änderungen bleiben möglich,
sollten aber mit dem BR-Ausschuss abgestimmt werden.

**Sammelauswahl:** Das Kontrollkästchen je Einheit wählt mehrere aus („Alle sichtbaren auswählen“, Strg+A: unter einer Suche nur die
Treffer; „Auswahl aufheben“, Esc). „Triage setzen“ und „Reifegrad setzen“ (jeweils mit „Unverändert“ und „… entfernen (erbt)“) wirken
mit „Auf Auswahl anwenden“ auf alle ausgewählten Einheiten in einem Schritt für „Rückgängig“.

**Perimeter in das TOM übernehmen:** „Perimeter in TOM übernehmen“ belegt Verbleib und Übergang der Funktionsblöcke aus der Triage
vor (nach Rückfrage, ein Schritt für „Rückgängig“): Stellen von Einheiten „Käufer § 613a (Carve-Out)“ gehen über (nach ihrer
Stellenkapazität), alle übrigen Stellen (auch hybride und nicht triagierte) bleiben in der Bank SE, der Abbau wird 0, und gebundene
TSA-FTE bleiben erhalten und werden vom Verbleib abgezogen. Betroffen sind nur Funktionsblöcke mit mindestens einer Stelle in einer
Einheit „Bank SE (Retained / Out-of-Scope)“ oder „Käufer § 613a (Carve-Out)“; Aufbau, TSA, Mindestbedarf und Begründung bleiben
unberührt. Blöcke, die nicht mehr zum IST passen oder deren TSA den Verbleib übersteigt, bleiben unverändert; die Meldung nennt
ihre Zahl. Die Schaltfläche ist nur in der Ansicht „IST“ möglich und nur, wenn das TOM aus dem IST abgeleitete Funktionsblöcke hat.

**Tastatur:** ↑ und ↓ bewegen die Markierung, Pos1 und Ende springen zur ersten und letzten Zeile, Bild ↑ und Bild ↓ blättern; →
klappt auf (bei aufgeklappter Einheit wechselt es zur ersten Zeile darunter), ← klappt zu (sonst wechselt es zur übergeordneten
Einheit); Enter klappt um (bei einer Einheit ohne Unterstellte fokussiert es sie), die Leertaste wählt aus (in der schreibgeschützten
Ansicht klappt sie um), `*` klappt alle Geschwister auf, Strg+A wählt alle sichtbaren Einheiten aus, Esc hebt die Auswahl auf.

### Fristenwächter des Übergangsmandats

**Die Regel (§ 21a Abs. 1 BetrVG):** Wird ein Betrieb gespalten, bleibt der Betriebsrat für den abgespaltenen Betriebsteil im Amt und
führt dessen Geschäfte weiter; er hat unverzüglich Wahlvorstände zu bestellen. Das Übergangsmandat endet, sobald ein neuer
Betriebsrat gewählt und das Wahlergebnis bekannt gegeben ist, **spätestens sechs Monate nach Wirksamwerden der Spaltung**
(Stichtag). Durch Betriebsvereinbarung oder Tarifvertrag lässt es sich um **weitere sechs Monate verlängern**, insgesamt also auf
**höchstens zwölf Monate**. Die Frist ist eine Höchstfrist, keine Mindestdauer: Mit der Wahl eines neuen Betriebsrats und der
Bekanntgabe des Wahlergebnisses endet das Übergangsmandat früher.

**Eingaben** im Abschnitt „Übergangsmandat (§ 21a BetrVG)“:

- **„Stichtag (Day 1)“:** das Wirksamwerden der Spaltung. Er startet den Monatszähler des [TSA](#tsa-im-tom-kapazität-laufzeit-und-lebenszyklus)
  und die Frist des Übergangsmandats und gilt für das ganze Projekt: Er steht in den Sitzungsdaten der Bank SE (auch wenn man die
  Käufer-Niederlassung bearbeitet), ebenso die beiden Vermerke. Wie alle Sitzungsdaten gehören sie nicht zum Verlauf von „Rückgängig“.
  Ohne gültigen Stichtag gibt es keinen Fristenzähler.
- **„Wahlvorstand bestellt“:** Die Ampel behält ihre Farbe, aber der Dringlichkeitshinweis entfällt zugunsten des neutralen Vermerks
  „Wahlvorstand bestellt“.
- **„Übergangsmandat um sechs Monate verlängert“:** nur durch Betriebsvereinbarung oder Tarifvertrag und vor Fristablauf möglich;
  insgesamt höchstens zwölf Monate.

**Berechnung:** Fristende = Stichtag + 6 Kalendermonate (derselbe Tag des Monats; hat der Zielmonat weniger Tage, der letzte Tag:
31.08.2026 → 28.02.2027), bei Verlängerung + 12. Verbleibende Tage = Fristende − heute; am Fristtag selbst läuft das Mandat noch („endet
heute“). Die Ampel richtet sich nach den verbleibenden Tagen und steht zusätzlich in Worten („Ampel gelb“), damit die Farbe nicht
allein trägt:

| Ampel        | Verbleibende Tage | Hinweis                                                                                    |
| ------------ | ----------------- | ------------------------------------------------------------------------------------------ |
| grün         | mehr als 90       | kein Hinweis                                                                               |
| gelb         | 61 bis 90         | „Dringend: Wahlvorstand bestellen.“ (§ 21a Abs. 1 BetrVG)                                  |
| rot          | höchstens 60      | „Gefahr eines betriebsratslosen Zustands“; ohne Verlängerung mit dem Hinweis, dass sie nur durch Betriebsvereinbarung oder Tarifvertrag und vor Fristablauf möglich ist |
| abgelaufen   | unter 0           | Das Mandat endete; ohne Wahlergebnis eines neu gewählten Betriebsrats besteht bei der Käufer-Niederlassung kein Betriebsrat mehr |

Die Statuszeile lautet z. B. „Übergangsmandat: noch 142 Tage (bis 01.07.2027)“, mit Zusätzen „· verlängert um sechs Monate“ und
„· Wahlvorstand bestellt“; vor dem Stichtag „Übergangsmandat: Stichtag 03.01.2027 in 30 Tagen (Frist bis 03.07.2027)“. Dazu zeigt der
Abschnitt einen Fortschrittsbalken und die Daten (Stichtag, spätestes Ende nach sechs Monaten, spätestes Ende bei Verlängerung,
geltende Frist, verbleibende Tage). Als Chip steht die Frist im Kopf des Cockpits und in der Leiste „Gesellschaft“ („§ 21a BetrVG:
noch 142 Tage“).

**Voraussetzungen als Hinweise:** Ob die Voraussetzungen des § 21a BetrVG vorliegen, berechnet die App nicht. Der Abschnitt führt sie
als Hinweise zum Bestätigen auf („bitte bestätigen; die Fristberechnung prüft sie nicht“): Der abgespaltene Betriebsteil erfüllt
§ 1 Abs. 1 Satz 1 BetrVG (in der Regel mindestens fünf ständige wahlberechtigte Arbeitnehmer, von denen drei wählbar sind), und er wird
nicht in einen Betrieb eingegliedert, in dem bereits ein Betriebsrat besteht. In der Beschlussvorlage stehen sie als Ankreuzfelder.

### Aufbau, Ausschreibung und Besitzstand bei der Käufer-Niederlassung

Sobald es die Käufer-Niederlassung gibt, zeigt der Abschnitt „Käufer-Niederlassung: Aufbau, § 93 BetrVG und Besitzstand“ vier
Auswertungen ihres SOLL und der Personen, die aus der Bank SE kommen: den Aufbau, den Ausschreibungs-Monitor, das Besitzstands-Radar und
den Stand der Beschlüsse nach § 99 BetrVG.

**Aufbau am Day 1 und Day 100:** *Day 1* sind die Stellen mit Stelleninhabern oder Besetzungsvorschlägen aus dem Betriebsübergang
(mit Köpfen und Vorschlägen), *Day 100* die verbleibenden Vakanzen, die über die interne Ausschreibung zu besetzen sind. Eine
teilbesetzte Stelle zählt zu Day 1 und mit ihrem freien Teil zu Day 100; beide Teile ergeben die Gesamtkapazität („Gesamt: n Stellen
mit x FTE im SOLL der Käufer-Niederlassung“).

**Ausschreibungs-Monitor (§ 93 BetrVG):** Der Betriebsrat kann verlangen, dass zu besetzende Arbeitsplätze vor der Besetzung
innerhalb des Betriebs ausgeschrieben werden. Erfasst werden alle Stellen im SOLL der Käufer-Niederlassung mit freier Kapazität
(vakant oder teilvakant). Deckt ein Besetzungsvorschlag aus dem Betriebsübergang (§ 613a BGB) die ganze freie Kapazität, ist die
Stelle „Durch Vorschlag gedeckt“; sonst ist sie ein **Pflichtfall**, bei teilweiser Deckung für den Rest. Die Tabelle nennt Stelle,
Bezeichnung, Abteilung, Grade, Standort, freie und zu besetzende FTE und den Status („Pflichtfall“, „Durch Vorschlag gedeckt“,
„Teilvakanz“, dazu die Vorgeschlagenen). Für die Pflichtfälle gilt der vorgeschriebene Satz (bei einer Stelle „… für 1 neu geschaffene
Planstelle …“):

```text
Aufforderung zur internen Stellenausschreibung gem. § 93 BetrVG für 5 neu geschaffene Planstellen bei der Käufer-Niederlassung vor externer Besetzung.
```

„Aufforderungsschreiben anzeigen“ (nur mit Pflichtfällen) öffnet das Schreiben des Betriebsrats an den Arbeitgeber in der
Druckvorschau („Drucken / Als PDF speichern“, „In Zwischenablage kopieren“). Es ist wie die Beschlussvorlage immer deutsch und
enthält den Satz als Betreff, den Bezug (Titel und Fachbereich der Sitzungsdaten), die Aufforderung nach § 93 BetrVG, den Hinweis, dass
der Betriebsrat einer Einstellung die Zustimmung verweigern kann, wenn eine erforderliche Ausschreibung unterbleibt
(§ 99 Abs. 2 Nr. 5 BetrVG), den Hinweis auf bereits durch Vorschläge gedeckte Stellen, die Tabelle der Planstellen mit offener
Kapazität und als Absender „Der Betriebsrat (Übergangsmandat gem. § 21a BetrVG)“, wenn die Sitzungsdaten der Käufer-Niederlassung das
Übergangsmandat vermerken.

**Besitzstands-Radar (§ 613a Abs. 1 BGB):** Jede Person auf einer Stelle der Käufer-Niederlassung (als Stelleninhaber und als
Besetzungsvorschlag) wird mit ihrer bisherigen Stelle im IST der Bank SE verglichen. Ist die Eingruppierung (Grade) niedriger oder der
Arbeitszeitanteil kleiner, ist das eine **Warnung** mit dem vorgeschriebenen Alarm; weicht nur die Stellenbezeichnung oder der Standort
ab, ist es ein **Hinweis**. Ist die Eingruppierung bei einer der beiden Stellen unbekannt (z. B. AT), gibt es dazu keinen Befund.

```text
⚠ Besitzstandsverletzung gem. § 613a Abs. 1 BGB: Die vorgesehene Eingruppierung bei der Käufer-Niederlassung unterschreitet die bisherigen Arbeitsvertragsbedingungen.
```

Je Befund nennt die Liste Person, bisherige und neue Stelle und die Unterschiede („Eingruppierung G12 → G10 · Arbeitszeitanteil 1,0 →
0,6 FTE“).

**§ 99 BetrVG: Ersteingruppierung und Einstellung:** Wer bei der Käufer-Niederlassung auf einer Stelle sitzt, braucht dort eine
Entscheidung des Betriebsrats nach § 99 BetrVG (Ersteingruppierung unter Wahrung des Besitzstands, § 613a Abs. 1 BGB). Der Block zählt
die Fälle des Datenstands der Käufer-Niederlassung („n Fälle“, „n offen“, „n Beschlüsse gefasst: a zugestimmt, v verweigert, t
vertagt“) und nennt die Besetzungsvorschläge, die noch nicht übernommen sind: Erst „Vorschlag übernehmen“ an der SOLL-Kachel macht
aus einem Vorschlag einen Fall. „Zu den Beschlüssen der Käufer-Niederlassung“ wechselt zur Käufer-Niederlassung und in den Reiter
Organigramm, wo die Beschlüsse gefasst werden.

### Reales Ausscheiden

Wer geordnet ausscheidet (Rente, Altersteilzeit, Aufhebungsvertrag, Eigenkündigung), zählt in der Personenbilanz als Ausscheiden und
nicht als verlorener Kopf. Der Abschnitt „Reales Ausscheiden (Rente, Altersteilzeit, Aufhebungsvertrag)“ erfasst es:

- *Erfassen:* „Person suchen“ (Name, Personalnummer oder Stelle; nur Köpfe des IST der Bank SE), „Grund“ („Rente“, „Altersteilzeit“,
  „Aufhebungsvertrag“, „Eigenkündigung“, „Sonstiges“) und eine „Anmerkung (optional)“ (z. B. das Austrittsdatum); „Erfassen“ legt den
  Eintrag an. Unter „Vorschläge: Köpfe ohne Zuordnung“ stehen zuerst die Köpfe, die die Personenbilanz sonst als verloren führt.
  Jede Person hat einen Eintrag; wer erneut erfasst wird, erhält den neuen Eintrag an der Stelle des alten.
- *Liste:* „Erfasste Ausscheidende“ mit Person, Stelle im IST, Grund und Anmerkung (beides lässt sich ändern) und „Entfernen“. Jede
  Aktion ist ein Schritt für „Rückgängig“.
- *Aus dem Pool:* „Als ausgeschieden entfernen“ (Pool 1) und „Entfernen“ (Pool 2) im
  [Mitarbeiter-Pool](#stelle-und-person-trennen-mitarbeiter-pool) erfassen eine intern geführte Person mit Namen oder Personalnummer
  zugleich mit dem Grund „Sonstiges“; wer schon erfasst ist, behält seinen Grund.

Das Ausscheiden wirkt nur auf die Personenbilanz; die Prüfpunkte nach BetrVG (Verbleibsanfragen, Schwellenwert) ändert es nicht. Die
Gründe und Anmerkungen sind besonders sensible Personaldaten, siehe [Datenschutz](#datenschutz).

### Musterfall: Teilbetriebsübergang & 36M-TSA

Unter „IST-Zustand laden“ lädt **Beispiel laden** mit der Auswahl „Musterfall: Teilbetriebsübergang & 36M-TSA“ eine frei erfundene
Bereichsleitung Operations mit 34 Stellen und 36 Personen (zwei Stellen im Job-Sharing) samt fertigem Planungsstand; das
Restrukturierungs-Cockpit öffnet sich. Die Abteilungen sind Zahlungsverkehr und IT & Infrastruktur (hybrid), Kreditgeschäft (geht
über) und Recht & Compliance (verbleibt).

- **TOM:** IST 34,0 FTE = Verbleib 22,0 + TSA 4,0 + Übergang 7,0 + Abbau 1,0. Das TSA binden IT-Betrieb (2,0 FTE, 36 Monate) und
  IT-Service-Desk (2,0 FTE, 24 Monate); die Auslaufwarnung nennt deshalb zwei Enden. Der Mindestbedarf hat zwei gewollte Lücken:
  Compliance fehlt am Day 1 eine FTE, IT-Betrieb erst nach dem Ende des TSA.
- **SOLL und Pools:** nach „Bestand vorläufig fortschreiben“ aus dem TOM abgeleitet, mit sechs Personen in Pool 2 (beim Stand der
  Unterrichtung und bei der Zielstelle teils gepflegt) und einer Person in Pool 1 mit Widerspruch nach § 613a Abs. 6 BGB. Die
  wegfallende Stelle trifft eine Person im Ruhestand, die als Ausscheiden (Rente) erfasst ist. Der Erhaltungssatz ist damit erfüllt.
- **Cockpit-Angaben:** Triage und Reifegrad einiger Einheiten, ein Szenario („Management-Plan“) und der Stichtag 30 Tage nach dem
  Laden (die Ampel steht auf grün). Die Karten zeigen die gewollten Lücken, die Stranded Capacity und die TSA-Auslaufwarnung.
- **Käufer-Niederlassung:** Sie legt man danach selbst im Cockpit an („Aus dem Plan der Bank SE anlegen …“, Standard-Einstellungen):
  Sie erhält 7 Stellen, alle vakant und 6 davon mit Besetzungsvorschlag. Der Ausschreibungs-Monitor zeigt einen Pflichtfall (und damit
  das Aufforderungsschreiben), der Besitzstands-Radar eine Warnung (Eingruppierung G11 → G9) und einen Hinweis. Für den Vergleich
  legt man mit „Neues Szenario“ den BR-Gegenentwurf an.

Die älteren Musterfälle stehen im [TOM-Designer](#größere-vorhaben-planen-tom-designer-fte); alle Personen sind frei erfunden.

### Exporte und Dateien des Cockpits

**Beschlussvorlage (Druckvorschau, Word, Markdown, Outlook):** Gibt es etwas zu berichten, enthält die Vorlage einen zusätzlichen
Abschnitt; sonst bleibt sie Zeichen für Zeichen wie bisher.

- *Bank SE* (Beschlussvorlage 1): **„Bilanzen & TSA-Restrukturierung (§ 613a BGB, § 21a BetrVG, 36M-TSA)“**. Die Überschrift gilt
  wörtlich; „36M“ steht für die Standardlaufzeit des TSA von 36 Monaten, auch wenn die Laufzeiten abweichen. Die Teile erscheinen nur
  mit Inhalt: Personenbilanz (Köpfe, Erhaltungssatz), Kapazitätsbilanz (FTE, Day 1 und nach TSA-Ende), Funktionsbilanz (operativer
  Mindestbedarf), TSA-Lebenszyklus (Übergangsdienstleistungsvertrag, mit der Auslaufwarnung), Szenario-Vergleich (Differenz = B − A),
  Perimeter-Triage und Reifegrad sowie Übergangsmandat (§ 21a BetrVG) mit den Voraussetzungen als Ankreuzfelder. Die Warnungen
  stehen im vorgeschriebenen Wortlaut.
- *Käufer-Niederlassung* (Beschlussvorlage 2): **„Übergangsmandat und Aufbau der Käufer-Niederlassung (§ 21a BetrVG, § 93 BetrVG,
  § 613a BGB)“** mit Übergangsmandat, Aufbau (Day 1 und Day 100), Ausschreibungs-Monitor mit den Pflichtfällen und dem Besitzstand der
  übergehenden Personen (§ 613a Abs. 1 BGB).
- *Wann:* Bei der Bank SE, wenn das TOM TSA-Kapazität oder erfassten Mindestbedarf enthält, es zwei Szenarien gibt, Triage erfasst ist,
  ein Stichtag gesetzt ist oder es die Käufer-Niederlassung gibt; bei der Käufer-Niederlassung bei einem Stichtag oder Planstellen im
  SOLL. Ein Fokus-Ausschnitt und ein geöffneter Teilstand (Teil-XML) enthalten den Abschnitt nicht.
- *Nummerierung:* Die Abschnitte 1 bis 6 bleiben gleich. Der Cockpit-Abschnitt folgt dem TOM-Abschnitt: mit TOM ist er Abschnitt 8
  (Organisationsstruktur und Notizen rücken auf 9 und 10), ohne TOM Abschnitt 7 (8 und 9). Die Management Summary erhält eine Zeile
  („Restrukturierungs-Cockpit (Bilanzen, TSA, Übergangsmandat)“ bzw. „Übergangsmandat und Aufbau der Käufer-Niederlassung“) mit Verweis
  auf den Abschnitt.
- *Szenario-Vergleich:* A ist das erste Szenario des Managements, B das erste des Betriebsrats; gibt es nicht beide, gelten die
  ersten beiden Szenarien. Er erscheint nur mit mindestens zwei Szenarien.

**TOM-Abschnitt und PowerPoint:** Enthält das TOM TSA-Kapazität, steht in der Tabelle „TOM- und FTE-Bilanz“ hinter „Verbleib Bank SE“
die Spalte „TSA-FTE“; Einleitung, die Liste der nicht ausgeglichenen Blöcke („… Verbleib, TSA-FTE, Übergang und Abbau entsprechen nicht
dem IST-FTE“), der gelbe Hinweis und die Zeile der Management Summary nennen das TSA. Ebenso zeigt die TOM-Folie des
[PowerPoint-Organigramms](#powerpoint-organigramm-ist-und-soll) eine Spalte „TSA-FTE“ (in der Sprache der Folien) und nennt es in der
Zusammenfassung. Ohne TSA bleibt alles, wie es war.

**Wo steht was:** Die Markdown-Datei trägt das TOM des aktiven Szenarios mit TSA und Mindestbedarf sowie Stichtag und Vermerke zum
Übergangsmandat; Szenarien, Triage, Ausscheiden und die Käufer-Niederlassung speichert nur die XML-Datei.

| Angabe                                                  | Markdown (.md)                                              | XML (.xml)                                                                  | CSV                                                                                       |
| ------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| TSA-Kapazität, TSA-Laufzeit, Mindestbedarf je Funktionsblock | `tsa_fte`, `tsa_laufzeit_monate`, `mindestbedarf_fte` im `tom` | `tsaFte`, `tsaDurationMonths`, `operationalDemandFte` am `<capability>` | TOM-Bilanz: „TSA (FTE)“, „TSA-Laufzeit (Monate)“, „Mindestbedarf (FTE)“; Daten: „TSA (FTE/Monate)“ |
| Stichtag, Wahlvorstand bestellt, Mandat verlängert      | `stichtag`, `wahlvorstand_bestellt`, `mandat_verlaengert`   | `<stichtag>`, `<wahlvorstandBestellt>`, `<uebergangsmandatVerlaengert>` in `<meta>` | –                                                                                         |
| Szenarien mit eigenem TOM und Parametern                | – (nur das TOM des aktiven Szenarios)                       | `<scenarios>`                                                               | TOM-Bilanz: „Szenario“ (Name des aktiven Szenarios)                                       |
| Triage und Reifegrad der Einheiten                      | –                                                           | `<perimeter>`                                                               | Daten: „Perimeter“, „Reifegrad“                                                           |
| Reales Ausscheiden                                      | –                                                           | `<departures>`                                                              | –                                                                                         |
| Käufer-Niederlassung                                    | – (die Markdown-Datei gilt der aktiven Gesellschaft)        | `<entity>`                                                                  | –                                                                                         |

**XML (Version 3):** Die Datei trägt `formatVersion="3"` nur, wenn sie Angaben der Version 3 nutzt: einen gültigen Stichtag,
„Wahlvorstand bestellt“ oder „Mandat verlängert“, in einem Funktionsblock TSA-Kapazität, eine eigene Laufzeit oder einen erfassten
Mindestbedarf (auch 0), mindestens ein Szenario, eine Triage oder einen Reifegrad, ein Ausscheiden oder die Käufer-Niederlassung.
Sonst steht `formatVersion="2"`, und die Datei bleibt Zeichen für Zeichen wie bisher. Version 3 lässt sich nur mit einem Programmstand
mit Cockpit öffnen; Dateien der Version 1 und 2 lassen sich weiter öffnen. Der Aufbau steht unter
[Aufbau der XML-Datei](#aufbau-der-xml-datei), die Käufer-Niederlassung als verschachteltes `<entity>` mit denselben Abschnitten wie
das Wurzelelement.

**CSV:** Die Spalten kommen nur mit entsprechenden Angaben dazu, siehe [CSV für Human Resources](#csv-für-human-resources-excel).

### Grenzen des Cockpits

- **Kein Abgleich in Echtzeit zwischen den beiden Datenständen:** Die Käufer-Niederlassung wird aus dem Plan der Bank SE abgeleitet
  und danach bearbeitet. Spätere Änderungen am Plan der Bank SE erreichen sie erst mit „Aus dem Plan der Bank SE neu ableiten …“, und
  das ersetzt ihren Stand. Die Bilanzen und das Besitzstands-Radar vergleichen dagegen immer den aktuellen Stand beider. Ausgenommen
  ist der Widerspruch nach § 613a Abs. 6 BGB: Er wirkt sofort in beiden Gesellschaften (siehe
  [Übergang zwischen den Gesellschaften](#übergang-zwischen-den-gesellschaften-widerspruch-und-pool-der-käufer-niederlassung)), und
  der Stand des Übergangs der Bank SE steht bei der Käufer-Niederlassung zur Ansicht.
- **Widerspruchsfrist ohne Feiertage und ohne Prüfung der Unterrichtung:** Die Frist nach § 613a Abs. 6 BGB rechnet ab dem erfassten
  Zugang der Unterrichtung, verschiebt ein Ende am Wochenende auf den Montag, kennt aber keine Feiertage (§ 193 BGB). Ob die
  Unterrichtung ordnungsgemäß war (sonst läuft die Frist nicht), prüft die App nicht; den Stand pflegt der Betriebsrat von Hand.
- **Grenzen bei der Käufer-Niederlassung:** Die PowerPoint-Folie zum Mitarbeiter-Pool zeigt auch dort zwei Spalten (Pool 1 und
  Pool 2). Eine dort besetzte Stelle meldet die Vorlage 2 weiter als Zugang nach § 99 BetrVG, auch wenn die Person im Übergang
  kommt (zu prüfen bleiben Eingruppierung und Einsatz). Ein Übergangs-Export, der als eigenes Projekt geöffnet wird, ist eine
  Bank SE mit leerem IST und hat beide Pools.
- **Szenarien gelten nur für das TOM:** Funktionsblöcke, TSA, Mindestbedarf und Parameter gehören zu einem Szenario, die
  SOLL-Organisation und die Pools nicht; sie folgen dem TOM nur mit „In SOLL-Organisation & Pool überführen“.
- **Das Markdown trägt nicht alles:** Szenarien, Triage und Reifegrad, Ausscheiden und die Käufer-Niederlassung stehen nur in der
  XML-Datei. Teil-XML (auch der Fokus-Ausschnitt) und Übergangs-Export enthalten sie ebenfalls nicht.
- **Die Voraussetzungen des § 21a BetrVG werden nicht berechnet:** Der Fristenwächter nennt sie als Hinweise zum Bestätigen. Seine
  Rechnung (Kalendermonate ab dem Stichtag, ohne Wochenend- und Feiertagsregeln) ist eine Hilfe und keine Rechtsberatung.
- **Stranded Capacity ist ein Planungsrisiko-Indikator:** Sie zeigt, wie viel TSA-Kapazität nach dem Ende ohne Folgegeschäft bleibt;
  eine rechtliche Schlussfolgerung (etwa zu Kündigungen oder Sozialauswahl) ist damit nicht verbunden. Der Mindestbedarf beruht auf der
  Einschätzung des Betriebsrats, die Funktionsbilanz bewertet sie nicht.
- **Besitzstands-Radar und Personenbilanz sind Vorprüfungen:** Das Radar vergleicht Grade, Arbeitszeitanteil, Stellenbezeichnung und
  Standort, nicht die Arbeitsverträge; ist die Eingruppierung unbekannt (z. B. AT), gibt es dazu keinen Befund. Der Erhaltungssatz zählt nur die
  Köpfe des IST der Bank SE: Zugänge und Fremdpersonal liegen außerhalb.
- **Der Stichtag gilt für das ganze Projekt:** Er und die Vermerke zum Übergangsmandat stehen nur in den Sitzungsdaten der Bank SE.
- **Sprachen:** Die Oberfläche des Cockpits gibt es auf Deutsch, Englisch und Französisch; Beschlussvorlagen, das Schreiben nach
  § 93 BetrVG und alle Dateien bleiben deutsch.
- **Auswertung über das ganze Projekt:** Das Cockpit rechnet immer über den ganzen Datenstand, nie über einen Fokus-Ausschnitt oder
  einen Teilstand; deren Vorlage enthält deshalb keinen Cockpit-Abschnitt.

## Exportformate

Alle Formate entstehen im Browser. Bis auf die XML-, CSV- und PowerPoint-Dateien zeigen sie dieselbe Beschlussvorlage. Sie gelten für
die aktive Gesellschaft (Bank SE bzw. Käufer-Niederlassung, siehe
[Zwei Gesellschaften, ein Projekt](#zwei-gesellschaften-ein-projekt-bank-se-und-käufer-niederlassung)); „XML speichern“ sichert das
ganze Projekt.

| Menü / Eintrag                                              | Ergebnis                                                                                        | Gedacht für                           |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------- |
| Druckvorschau / PDF                                         | Vorschau mit „Drucken / Als PDF speichern“: DIN A4, 2 cm Rand, Schreiblinien für Notizen        | Sitzungsunterlage auf Papier oder PDF |
| Export / Weitergeben → Word-Beschlussvorlage (.docx)        | Word-Datei mit Kopfzeile („Seite X von Y“), Tabellen und anklickbaren Kontrollkästchen          | Beschlussfassung und Protokoll        |
| Export / Weitergeben → Outlook-Entwurf (.eml)               | E-Mail-Entwurf mit Betreff und formatierter Vorlage; ein Doppelklick öffnet ihn im Mailprogramm | Einladung an das Gremium              |
| Export / Weitergeben → Als Mail kopieren (Strg+V)           | Formatierte Vorlage in der Zwischenablage, mit Strg+V in eine geöffnete Nachricht einfügen      | Antwort oder vorhandene Nachricht     |
| Export / Weitergeben → PowerPoint: IST & SOLL / Nur SOLL / Nur IST (.pptx) | Top-Down-Organigramm als bearbeitbare PowerPoint-Formen (16:9), je gewählter Sprache (Deutsch, Englisch, Französisch) eine Datei, auf Wunsch im Design einer Vorlage, siehe [PowerPoint-Organigramm](#powerpoint-organigramm-ist-und-soll) | Präsentation vor dem Gremium, Abstimmung mit HR |
| Export / Weitergeben → CSV: Alle Daten für HR / TOM-Bilanz  | CSV-Dateien, mit Triage, Reifegrad und TSA, wo erfasst, siehe [CSV für Human Resources](#csv-für-human-resources-excel) | Weiterverarbeitung durch HR in Excel  |
| Datei / Projekt → Markdown (.md) sichern                    | Vorlage mit vollständigem Datenstand der aktiven Gesellschaft                                   | Ablage in Git, späteres Bearbeiten    |
| Datei / Projekt → XML speichern (.xml)                      | Gesamter Datenstand (IST, SOLL, Pool, TOM, Beschlüsse) ohne Vorlagentext; mit Cockpit-Angaben das ganze Projekt: Szenarien, Triage, Ausscheiden und die Käufer-Niederlassung (Version 3), siehe [Aufbau der XML-Datei](#aufbau-der-xml-datei) | Sicherung, Austausch zwischen Rechnern |
| Datei / Projekt → Teil-XML: … und Übergangs-Export          | Teilstand eines Teilbaums (Fokus oder je Bereich/Abteilung), Zusammenführen von Teilständen, siehe [Große Organisationen](#große-organisationen-1000-stellen-und-mehr-suche-fokus-teil-xml), und der [Übergangs-Export für den neuen Arbeitgeber](#übergang-zum-neuen-arbeitgeber-besetzungsvorschläge-und-carve-out-export) | Bearbeiten großer Organisationen in Teilen, Betriebsübergang |
| Cockpit → Käufer-XML exportieren / Käufer-XML laden …       | Datenstand der Käufer-Niederlassung als eigene XML-Datei im Format des Übergangs-Exports, siehe [Zwei Gesellschaften, ein Projekt](#zwei-gesellschaften-ein-projekt-bank-se-und-käufer-niederlassung) | Sicherung und Weitergabe der Käufer-Niederlassung |
| Cockpit → Aufforderungsschreiben anzeigen                   | Schreiben des Betriebsrats zur internen Ausschreibung (§ 93 BetrVG) in der Druckvorschau (PDF, Zwischenablage), siehe [Aufbau, Ausschreibung und Besitzstand](#aufbau-ausschreibung-und-besitzstand-bei-der-käufer-niederlassung) | Aufforderung an den Arbeitgeber vor externer Besetzung |

Festgehaltene [Beschlüsse und die Frist nach § 99 Abs. 3 BetrVG](#fristenwächter-und-beschlussfassung) stehen in der Vorlage aller
Formate (Druckvorschau, Word, Markdown, Outlook); ebenso der Cockpit-Abschnitt („Bilanzen & TSA-Restrukturierung …“ bzw.
„Übergangsmandat und Aufbau der Käufer-Niederlassung …“), sobald es etwas zu berichten gibt, siehe
[Exporte und Dateien des Cockpits](#exporte-und-dateien-des-cockpits).

- **Nur die Markdown- und die XML-Datei lassen sich wieder öffnen** (die Käufer-XML auch über „Käufer-XML laden …“). Die anderen
  Formate sind Ausgaben. Solange der aktuelle Stand nicht als Markdown oder XML gesichert ist, warnt der Browser beim Schließen der
  Seite; bei zwei Gesellschaften zählt jede: Die Markdown-Datei sichert die aktive, die XML-Datei das ganze Projekt.
- **PDF:** im Druckdialog als Ziel „Als PDF speichern“ wählen. Der vorgeschlagene Dateiname entspricht dem
  der anderen Exporte.
- **Outlook-Entwurf:** Die Datei ist als ungesendet gekennzeichnet (`X-Unsent: 1`). Das klassische Outlook
  für Windows öffnet solche Dateien als neue, bearbeitbare Nachricht. Zeigt ein anderes Mailprogramm sie nur
  zum Lesen an, stattdessen „Als Mail kopieren“ verwenden.
- **Als Mail kopieren** braucht die Erlaubnis des Browsers, in die Zwischenablage zu schreiben.

### PowerPoint-Organigramm (IST und SOLL)

Das Menü **Export / Weitergeben** erzeugt das Organigramm als PowerPoint-Datei im Format 16:9
([pptxExport.ts](./src/utils/pptxExport.ts)). Die Datei entsteht im Browser; die Bibliothek (`pptxgenjs`) wird wie die der
Word-Datei erst beim ersten Export nachgeladen. Drei Einträge stehen zur Wahl; jeder öffnet den Dialog „PowerPoint-Export“
([PptxExportDialog.tsx](./src/components/PptxExportDialog.tsx)), in dem sich der Umfang noch ändern lässt und die Sprachen der
Folien gewählt werden. Je Sprache entsteht eine eigene Datei, deren Kürzel (`DE`, `EN`, `FR`) hinter dem Datum steht, siehe
[Mehrsprachigkeit](#mehrsprachigkeit-deutsch-englisch-französisch). Unter einem Fokus mit „Fokus-Ausschnitt“ enthalten sie nur den
Teilbaum:

- **PowerPoint: IST & SOLL (.pptx)** → `BR-OrgChart_<Titel>_<Datum>_<DE|EN|FR>.pptx`: Folie 1 mit dem Titel und der Management Summary
  (Kennzahlen der Beschlussvorlage, bei einem Konflikt mit der Regelungsabrede der rote Warnkasten), mit TOM die TOM-Bilanz (bei
  TSA-Kapazität mit der zusätzlichen Spalte „TSA-FTE“), dann
  das IST-Organigramm (neutrales Blaugrau), das SOLL-Organigramm mit den Farbmarkierungen und – wenn Personen im Pool liegen –
  die Pool-Folie(n) mit Pool 1 (Verbleib ungeklärt, auch Widerspruch nach § 613a Abs. 6 BGB) und Pool 2 (Übergang nach § 613a BGB).
- **PowerPoint: Nur SOLL-Organigramm (.pptx)** → `BR-OrgChart_<Titel>_SOLL_<Datum>_<DE|EN|FR>.pptx`: das SOLL mit Pool, ohne Summary.
- **PowerPoint: Nur IST-Organigramm (.pptx)** → `BR-OrgChart_<Titel>_IST_<Datum>_<DE|EN|FR>.pptx`: nur das IST. Ohne IST (z. B. beim
  Übergangsmandat des neuen Arbeitgebers) steht an dieser Stelle eine Hinweisfolie.

**Kacheln:** Jede Stelle ist eine echte PowerPoint-Form mit Text, die sich nachträglich verschieben und beschriften lässt. Sie zeigt
*ID · Name* (bei Vakanz „Vakant“, bei einer geteilten Stelle „Geteilte Stelle“ mit den Anteilen der Personen), die
Stellenbezeichnung (mit der Abteilung, wo diese wechselt) und `[Standort] [INT/EXT] [Grade]`, bei Teilzeit mit `[0,6 FTE]`.
Personalnummern stehen nicht auf den Folien, außer ein Name fehlt. Im SOLL färben die Prüfpunkte die Kachel und stehen als
Kurzbadge darüber, wie in der App: Gelb = Versetzung (§ 99), Lila bzw. Rosé = Höher- bzw. Rückgruppierung, Grün gestrichelt =
Vakanz (§ 93), Rot dick = Konflikt mit der Regelungsabrede (OBS), Grau gestrichelt = Änderung außerhalb der BR-Zuständigkeit. Eine
Legende am Fuß der Folie nennt nur die Farben, die auf ihr vorkommen.

**Anordnung:** [orgLayout.ts](./src/utils/orgLayout.ts) berechnet das Layout ohne PowerPoint:

- Die Führungskraft steht mittig über den Unterstellten, jede Ebene bildet eine Zeile, die Verbindungen sind rechtwinklige Linien.
- Ab sechs Stellen ohne eigene Unterstellte stapeln sich diese zweispaltig an einer senkrechten Linie unter der Führungskraft;
  wird es auch so zu breit, verdichtet das Layout schrittweise (schmalere Kacheln, Listen). Die Schrift bleibt dabei bei mindestens 7,5 pt.
- Passt der Baum nicht auf eine Folie (mehr als 24 Kacheln, zu breit oder zu tief), zeigt die erste Folie die oberen Ebenen als
  „Übersicht“, und die Stellen am unteren Rand verweisen mit „→ Detail: Folie N“ (im Präsentationsmodus anklickbar) auf eine
  Detail-Folie, deren Kopfzeile den Pfad nennt („Gesamte Organisation › Bereich › Abteilung“). Sehr breite Reihen verteilt das
  Layout als „Teil i/n“ auf mehrere Folien. Keine zwei Kacheln einer Folie überlappen sich.
- Texte kürzt der Export vorab mit „…“ auf die Breite der Kachel (Zeichenbreiten von Calibri, bei Lato mit Breitenfaktor, [textMetrics.ts](./src/utils/textMetrics.ts)),
  denn PowerPoint verkleinert Text in Formen erst nach einer Bearbeitung. Die vollständigen Angaben stehen in Word, CSV und XML.

**Grenzen:** Die Verbindungslinien sind einfache Linien, keine an die Kacheln geklebten Verbinder: Wer in PowerPoint eine Kachel
verschiebt, zieht die Linien nach. Im SOLL-Organigramm fehlen entfallene Stellen (sie stehen im IST-Organigramm und im Abschnitt
„Weitere Prüfhinweise“ der Vorlage). Die Datei enthält Namen und Stellen, siehe [Datenschutz](#datenschutz).

### PowerPoint im Design Ihrer Vorlage

Ohne weitere Angaben erzeugt der Export ein neutrales Design (Calibri, Blau). Für die Folien im Design einer eigenen
PowerPoint-Vorlage lädt man diese vorab: **Export / Weitergeben → „PowerPoint-Design aus Vorlage laden …“**
([PptxDesignDialog.tsx](./src/components/PptxDesignDialog.tsx)). Der Dialog liest eine lokale Vorlage (`.potx`, `.potm`, `.pptx`,
`.pptm`) im Browser, zeigt eine neutrale Zusammenfassung (Foliengröße, Schrift, Farben, Layout und sicherer Bereich) und übernimmt sie
für alle folgenden PowerPoint-Exporte, in jeder Sprache. Die drei Export-Einträge sind dieselben; „PowerPoint-Design: aktiv (ändern …)“ im Menü zeigt,
dass ein Design gilt.

- **Gelesen** werden nur die Foliengröße, die Schriften und Farben des Themes, die Namen der Layouts und die Lage der
  Platzhalter und Dekorationen von Master und Layouts ([pptxTheme.ts](./src/utils/pptxTheme.ts)). **Nie gelesen** werden Bilder und
  Medien, Folientexte, Namen und Texte von Formen, die Dokumenteigenschaften (`docProps`), `docMetadata` und `customXml` (dort stehen
  Vertraulichkeitskennzeichnungen). Der kleine ZIP-Leser ([zipRead.ts](./src/utils/zipRead.ts)) holt per `File.slice()` nur das
  Inhaltsverzeichnis und die benötigten Teile: Bei einer großen Vorlage im Netzlaufwerk sind das einige hundert Kilobyte statt der
  ganzen Datei, und das Lesen dauert wenige Sekunden. Das erste Öffnen einer solchen Datei im Netzlaufwerk übernimmt das
  Betriebssystem und kann bei 30 MB über eine Minute dauern; danach genügt das gesicherte Profil (siehe unten). Die Vorlage wird
  weder hochgeladen noch gespeichert noch verändert.
- **Sicherer Bereich:** Aus den Layouts bietet der Dialog nur die an, die mindestens 8 × 3,2 Zoll frei lassen, also ohne Dekoration
  (Logo, Randstreifen, Bilder) sowie ohne Titel-, Fuß- und Textplatzhalter; Inhaltsplatzhalter zählen nicht als Hindernis. Vorgewählt
  ist das Layout mit der größten Fläche. Titel und Kopfzeile liegen über, Legende und Fußzeile (Version, Foliennummer) unter dieser
  Fläche; die Kopfzeile endet vor einem Logo am rechten oberen Rand. Die Zone von Legende und Fußzeile prüft der Reader nicht
  gesondert: Liegt dort Dekoration der Vorlage, kann sie sich mit der Fußzeile überschneiden. Die Kacheln sind höchstens 0,76 Zoll
  hoch; die Höhe richtet sich nach der Fläche, damit fünf Ebenen je Folie lesbar Platz finden. Hat die Vorlage ein anderes Format
  als 16:9, rechnet der Reader die Maße proportional um.
- **Schrift:** Der Export nimmt die Textschrift des Themes, wenn Textbreiten dafür hinterlegt sind: Calibri und Lato (Breite 10 % über
  Calibri, [textMetrics.ts](./src/utils/textMetrics.ts)); Strichstärken wie „Light“ oder „Heavy“ zählen zur Familie. Jede andere Schrift
  ersetzt der Export durch Calibri, damit nichts aus den Kacheln läuft; der Dialog warnt davor.
- **Farben:** Titel, Tabellenkopf und die neutralen Kacheln (IST, SOLL ohne Prüfpunkt, außerhalb der BR-Zuständigkeit, vakante Stellen)
  leitet [pptxStyle.ts](./src/utils/pptxStyle.ts) aus der Farbpalette des Themes ab und achtet dabei auf Kontrast. Der Export schreibt die
  Farben als feste Werte, nicht als Themefarben. Die **Signalfarben** der Prüfpunkte (Gelb § 99, Grün § 93, Lila und Rosé für Grades, Rot
  für die OBS, die Pool-Farben und die Warnkästen) bleiben in jedem Design gleich.
- **Profil sichern, laden, merken:** „Profil sichern (.json)“ speichert nur das bereinigte Profil (Schrift, Farben, Maße, Namen der
  Layouts) als `BR-Design_lokal.json`; dieselbe Datei lässt sich im Dialog wieder laden, auch ohne Zugriff auf die Vorlage. „Im Browser
  merken“ (nur auf ausdrücklichen Wunsch) legt das Profil im lokalen Speicher dieses Browsers ab (`localStorage`, Schlüssel
  `br-orgboard:pptx-design`); „Standardentwurf (Profil zurücksetzen)“ vergisst es wieder. Ohne Haken gilt das Design bis zum Neuladen
  der Seite. `.gitignore` schließt `*.potx`, `*.potm`, `*.thmx` und `BR-Design_*.json` aus.
- **Nicht enthalten:** Folienmaster, Logo, Fußzeile und Vertraulichkeitskennzeichnung der Vorlage sowie eine Titelfolie und die
  Untertitelzeile der Vorlage. Wer sie braucht, übernimmt die Folien in PowerPoint: eine neue Präsentation aus der Firmenvorlage
  beginnen, dann **Start → Neue Folie → „Folien wiederverwenden …“**, die exportierte Datei wählen und „Quellformatierung beibehalten“
  ausgeschaltet lassen. Die Folien nehmen dann Master, Logo und Fußzeile der Vorlage an. Danach über **Start → Layout** das Layout
  zuweisen, das der Dialog als „Layout der Vorlage“ nennt: Nur für dieses Layout ist der freie Bereich berechnet, und das passt
  am besten, wenn beim Export das Design derselben Vorlage geladen war. Die PowerPoint-Funktion selbst ist Standard; der Weg
  wurde mit einer echten Firmenvorlage noch nicht durchgespielt, daher einmal an einer Probefolie prüfen.
- **Grenzen:** Gelesen wird nur der erste Folienmaster. Kennwortgeschützte, beschädigte und sehr große Dateien (ZIP64) lehnt der Leser mit
  einer Meldung ab; `.thmx`-Dateien (nur Farben und Schriften, keine Layouts) liest er nicht.

### CSV für Human Resources (Excel)

Das Menü **Export / Weitergeben** in der Kopfzeile bietet zwei CSV-Dateien ([csvExport.ts](./src/utils/csvExport.ts)):

- **CSV: Alle Daten für HR (.csv)** → `BR-OrgBoard_Daten_<Titel>_<Datum>.csv`: eine Zeile je Besetzung (die Teilzeit-Besetzungen
  einer geteilten Stelle je eine eigene Zeile), je Vakanz bzw. Teilvakanz, je Person in Pool 1 und Pool 2 und je im SOLL
  entfallener Stelle des IST. Die Zeilen einer Stelle ergeben zusammen ihre Kapazität.
- **CSV: TOM-Bilanz (.csv)** → `BR-OrgBoard_TOM_<Titel>_<Datum>.csv`: alle Funktionsblöcke mit IST-FTE, IST-Köpfen,
  Verbleib, Übergang § 613a, Abbau, Aufbau, nicht zugeordneten FTE (IST − Verbleib − TSA − Übergang − Abbau), Quell-Stellen und
  Begründung, dazu eine Summenzeile. Trägt ein Funktionsblock TSA-Kapazität, eine eigene TSA-Laufzeit oder einen Mindestbedarf, oder
  ist ein Szenario benannt, folgen die Spalten `TSA (FTE)`, `TSA-Laufzeit (Monate)` (bei Blöcken mit TSA die eigene oder die
  Standard-Laufzeit des Szenarios, sonst 36), `Mindestbedarf (FTE)` (nur wenn erfasst) und `Szenario` (Name des aktiven Szenarios);
  die Summenzeile addiert TSA und erfassten Mindestbedarf. Sonst bleibt die Datei wie bisher.

Spalten der Datendatei: `Zustand` (`IST` = im SOLL fortgeführte Stelle, `SOLL`, `Pool 1 (Verbleib)`,
`Pool 2 (Übergang § 613a)`, `Entfallen`), `Stellen-ID`, `Personalnummer`, `Name`, `Stellenbezeichnung`, `OHB-Strukturrolle`,
`Grade`, `Standort`, `Abteilung`, `Intern/Extern`, `Stellenkapazität (FTE)`, `Personen-Anteil (FTE)`, `Anteil (%)`,
`Führungskraft-ID`, `Führungskraft-Name`, `Vorgeschlagene Besetzung (§ 613a)` (Vorschlag an der Stelle bzw. „Zielstelle …“ /
„Vorschlag für Stelle …“ bei der Person im Pool), `Status § 613a / Widerspruch`, `BR-Zuständig`, `BetrVG-Befunde` und
`Governance-Hinweise` (in der ersten Zeile der Stelle; Befunde zu einer Person stehen in ihrer Zeile, solche außerhalb der
BR-Zuständigkeit mit dem Zusatz „(außerhalb BR-Zuständigkeit)“). Gibt es Triage der Einheiten oder TSA-Angaben, folgen die Spalten
`Perimeter` (Bezeichnung der wirksamen Triage, z. B. „Käufer § 613a (Carve-Out)“), `Reifegrad` (1 bis 4) und `TSA (FTE/Monate)`
(z. B. `2,0 / 36`: die gebundenen FTE und die Laufzeit des Funktionsblocks, an jeder seiner Quell-Stellen). Zeilen des SOLL tragen die
Werte ihrer Einheit im SOLL; Zeilen des IST und entfallene Stellen die im IST; Personen im Pool die ihrer bisherigen Stelle im IST,
ohne TSA. Ohne diese Angaben bleibt die Datei wie bisher.

**Format für das deutsche Excel:** UTF-8 mit BOM, Semikolon als Trennzeichen, Zeilenende `\r\n`, Felder nach RFC 4180 in
Anführungszeichen (Anführungszeichen verdoppelt), Zeilenumbrüche in Feldern als Leerzeichen, FTE mit Dezimalkomma („0,6“),
der Anteil als ganze Prozentzahl. Textfelder, die Excel als Formel ausführen würde (führendes `=`, `+`, `-`, `@` oder ein
Steuerzeichen), bekommen ein vorangestelltes Hochkomma (Schutz gegen Formel-Injektion); Zahlen bleiben unverändert.
Per Doppelklick öffnet die Datei direkt in Excel. Excel entfernt dabei führende Nullen rein numerischer Personalnummern
(`0001234`); dann die Datei über **Daten → Aus Text/CSV** laden und die Spalte als Text importieren.

Unter einem [Fokus](#große-organisationen-1000-stellen-und-mehr-suche-fokus-teil-xml) gilt die Auswahl *Gesamtstand* bzw.
*Fokus-Ausschnitt* wie bei den übrigen Exporten; im Ausschnitt rechnen Befunde und Pool nur über den Teilbaum. Die Dateien
enthalten Personaldaten, siehe [Datenschutz](#datenschutz).

### HR-Rücklauf: bearbeitete CSV als neuer SOLL-Stand

Human Resources bearbeitet die CSV „Alle Daten für HR“ in Excel (Namen in vakante Zeilen eintragen, Grades ändern, Zeilen
ergänzen) und schickt sie zurück. Die Datei lässt sich als **neuer SOLL-Stand** einlesen, ohne alles von Hand nachzubauen
([quickInput.ts](./src/utils/quickInput.ts), `parseSollReturnInput`):

1. Eine Organisation laden bzw. öffnen (das IST), dann das Feld **„IST-Zustand laden (Schnelleingabe / CSV)“** aufklappen.
2. Die Datei mit „CSV-/Textdatei einlesen“ oder per Einfügen in das Eingabefeld bringen. Excel-Dateien in Windows-1252 erkennt
   die App.
3. **„Als neuen SOLL-Stand laden (HR-Rücklauf)“** wählen. Weicht der aktuelle SOLL vom IST ab, fragt die App vorher nach.

Die Schaltfläche gibt es nur mit geladener Organisation. „Als IST-Zustand laden“ lehnt eine Datei mit Spalte „Zustand“ mit einem
Hinweis ab, statt für jede fortgeführte Stelle (sie steht als IST und als SOLL darin) einen Fehler „ID doppelt vergeben“ zu melden.

**Was gelesen wird:**

- **Spalte „Zustand“** (auch „Stand“; „Status“ nur, wenn die Zellen Zustände nennen):
  - `IST` und `Entfallen`: werden übersprungen. Das IST bleibt, wie es ist.
  - `SOLL`: bildet den neuen SOLL-Baum. Mehrere Zeilen derselben Stelle ergeben eine Stelle mit mehreren Besetzungen (n:1,
    Job-Sharing); eine Zeile `vakant` eine Vakanz; die Zeile `Teilvakanz` ist keine Person, sondern der freie Rest einer Stelle
    (Kapazität aus „Stellenkapazität (FTE)“). Die Spalte „Vorgeschlagene Besetzung (§ 613a)“ einer Vakanz bzw. Teilvakanz
    (`Anna Beispiel [b20001] · 60 % / Berta Muster · 40 %`) wird wieder zum Besetzungsvorschlag an der Stelle.
  - `Pool 1 …` und `Pool 2 …`: bauen den Mitarbeiter-Pool wieder auf, samt Stand des Übergangs („Kein Widerspruch (Frist
    abgelaufen)“, „Verzicht auf Widerspruch erklärt“; die früheren Texte „Kein Widerspruch“ und „Zustimmung erteilt“ gelten
    weiter), Widerspruch nach § 613a Abs. 6 BGB („Widerspruch § 613a Abs. 6“, Pool 1) und Zielstelle („Zielstelle ZV05“,
    Pool 2). Hinweise der Personen aus dem bisherigen Pool bleiben erhalten, ebenso der Zugang der Unterrichtung bei Personen,
    die in Pool 2 bleiben (das CSV hat dafür keine Spalte). Wer im neuen SOLL eine Stelle hat, liegt nicht
    mehr im Pool; die Meldung nennt es.
  - Eine Zeile ohne Zustand gilt als SOLL (Hinweis), ein unbekannter Zustand ist ein Fehler mit Zeilennummer. Fehlt eine Zeile
    `SOLL` ganz, gibt es nichts zu laden.
- **Ohne Spalte „Zustand“** gilt die ganze Eingabe als neuer SOLL-Stand, gelesen wie die Schnelleingabe; der Pool bleibt.
- **Spalten des Exports** werden erkannt (`Stellen-ID`, `Stellenkapazität (FTE)`, `Personen-Anteil (FTE)`, `Führungskraft-ID`,
  `Status § 613a / Widerspruch` …); `Anteil (%)`, `Führungskraft-Name`, `BR-Zuständig`, `BetrVG-Befunde`, `Governance-Hinweise` und die
  Spalten des Cockpits (`Perimeter`, `Reifegrad`, `TSA (FTE/Monate)`) bleiben unbeachtet. Zeilen aus lauter Semikolons (Excel-Reste)
  entfallen, und das Hochkomma des Formelschutzes (`'=…`) wird
  entfernt.
- Die Spalte `OHB-Strukturrolle` nennt auch die aus der Stellenbezeichnung erkannte Rolle: Eine Rolle, die der Titel ohnehin ergibt,
  gilt danach als nicht ausdrücklich gesetzt (sie wird weiter aus dem Titel abgeleitet).

Das Laden ist **ein Schritt für „Rückgängig“**; das IST und die Beschlüsse bleiben unberührt. Die Meldung nennt Stellen, Vakanzen,
Pool 1 und Pool 2 und die übersprungenen Zeilen und warnt, wenn keine Stellen-ID des Rücklaufs im IST vorkommt (andere Datei?).
**Grenzen:** Das CSV enthält nicht alles, was der Datenstand kennt. Beschlüsse, TOM, Sitzungsdaten, Szenarien, Triage der Einheiten,
Ausscheiden und die Käufer-Niederlassung gehören nicht zum Rücklauf und
bleiben unberührt; die Hinweise (`notiz`) der Personen im Pool bleiben nur erhalten, wenn die Person schon im Pool des geöffneten
Stands liegt. Die Kennzeichnung als [Stelle leitender Angestellter](#personalunion-führungswechsel-und-leitende-angestellte) hat
keine Spalte: Sie bleibt je Stellen-ID erhalten (wie im bisherigen SOLL, für dort fehlende Stellen wie im IST); neue Stellen aus dem
Rücklauf sind nicht gekennzeichnet. Wandelt Excel beim Öffnen Personalnummern mit führenden Nullen (`0001234`) in Zahlen um, passen sie nicht mehr zum
IST: Die Datei dann über **Daten → Aus Text/CSV** laden und die Spalte als Text importieren (siehe oben).

## Format der Schnelleingabe

Eine Stelle je Zeile, Spalten getrennt durch Tabulator, Semikolon oder Komma. Tabulatoren (Excel-Kopie per Strg+C)
haben Vorrang, weil Zellen Semikolon und Komma enthalten können:

```text
ID; Name; Titel; Standort; Grade; Abteilung; INT/EXT; Manager-ID; Personalnummer; Strukturrolle; FTE
```

```text
P001; Dr. Anna Beispiel; Bereichsleitung PWM; FRA; 14; COO PWM; ; ; b10001
  P002; Bernd Muster; Head of Ordering; FRA; 12; Ordering
    P003; vakant; Sachbearbeiter/in Ordering; FRA; 9
```

- **Pflicht** ist der Standort; alle übrigen Spalten dürfen leer bleiben. Zeilen ohne ID erhalten fortlaufende IDs
  (`P001`, `P002` …), die vorhandene IDs auslassen.
- **Stelle und Person:** Die ID kennzeichnet die Planstelle, die Personalnummer (z. B. `b10003`) die Person. Sie ist
  optional, muss aber eindeutig sein, und ordnet die Person im Vergleich auch dann zu, wenn sie die Stelle wechselt.
- **Unterstellung:** Einrückung mit Leerzeichen oder die Spalte Manager-ID. Dort steht die ID der Stelle der
  Führungskraft, ihre Personalnummer oder ihr Name („Nachname, Vorname“ oder „Vorname Nachname“, Titel und
  Umlaut-Schreibweise unerheblich). Aufgelöst wird in dieser Reihenfolge; ein Name, der auf mehrere Stellen passt,
  wird mit den Kandidaten gemeldet.
- **Vakante Stelle:** Name und Personalnummer leer oder Name `vakant` / `N.N.` (gilt auch im Bearbeiten-Dialog). Erkannt
  werden auch englische und französische Angaben (`vacant`, `open`, `tbd`, `to be hired`, `poste vacant`, `non pourvu`,
  `à pourvoir`). Eine Personalnummer allein belegt die Stelle (z. B. bei anonymisierten Namen).
- **Strukturrolle:** optional, Spalte `Strukturrolle` (auch `OHB-Strukturrolle` oder `Strukturebene`): `Bereichsleitung`,
  `Abteilungsleitung`, `Gruppenleitung`, `Teamleitung` (auch `Sachgebietsleitung`), `Fachstruktur` oder `Vorstand`, als
  Kennung (`teamleitung`) oder Klartext. Leer oder `automatisch` leitet die Rolle aus der Stellenbezeichnung ab. Eine
  unbekannte Angabe lässt sich laden, löst aber einen Warnhinweis aus und gilt wie leer. Englische und französische
  Spalten- und Rollennamen (`Structural Role`, `Division Head`, `Rôle structurel`, `Chef de groupe` …) gelten ebenfalls;
  die automatische Ableitung erkennt auch englische und französische Stellenbezeichnungen (`Department Head`,
  `Team Lead`, `Chef d’équipe`, `Specialist`, `Spécialiste` …). Sie steuert die
  [Bank-Governance-Prüfung](#bank-governance-prüfung-gegen-die-kompetenzordnung).
- **FTE / Teilzeit:** optional, Spalte `FTE` (auch `Teilzeit`, `Teilzeitquote`, `Beschäftigungsgrad`, `Arbeitszeitanteil`,
  `Prozent`, `Kapazität` oder `Stellenanteil`): der Arbeitszeitanteil der Person von 0,1 bis 1,0, als Dezimalzahl (`0,6`,
  `0.6`) oder in Prozent (`60%`, `60 %`, `60,0 %`). Leer oder `1,0` bzw. `100 %` bedeutet Vollzeit; ein ungültiger Wert wird
  gemeldet und gilt als 1,0. Der Anteil geht in die Bilanz des
  [TOM-Designers](#größere-vorhaben-planen-tom-designer-fte) ein.
- **Mehrere Personen je Stelle (Job-Sharing):** Steht dieselbe Stellen-ID in mehreren Zeilen mit gleichem Titel, Grade,
  Standort, Abteilung, Strukturrolle und Führungskraft, aber verschiedenen Personen (Name oder Personalnummer), entsteht
  **eine** Stelle mit mehreren Besetzungen (n:1), z. B. `P003` mit 60 % und mit 40 %; ein Hinweis nennt die
  zusammengefassten Zeilen. Dieselbe Person doppelt auf einer Stelle oder abweichende Stellenangaben bleiben der Fehler
  „ID doppelt vergeben“. Ergeben die Anteile mehr als die Kapazität der Stelle (z. B. fehlt der Anteil und beide gelten
  als Vollzeit), warnt die Eingabe. Die optionale Spalte `Stellenkapazität` (nur mit Kopfzeile; auch
  `Planstellenkapazität`) nennt die Kapazität der Planstelle, wenn sie vom Standard abweicht, z. B. `60 %` bei Kapazität
  `100 %` für eine Teilvakanz von 40 %. Siehe [Teilzeit und Job-Sharing](#teilzeit-und-job-sharing-mehrere-personen-je-stelle-n1).
- **Abteilung:** nur dort angeben, wo eine Einheit beginnt. Unterstellte Stellen erben sie.
- **INT/EXT:** Standard ist intern; der Standort `EXT` gilt als extern. Externe, die der Betriebsrat sehen soll
  (Fremdpersonal), mit dem Einsatzstandort (z. B. `FRA`) und `EXT` in der Spalte INT/EXT erfassen: Der Standort `EXT`
  begründet keine BR-Zuständigkeit. In der Spalte INT/EXT gelten auch `internal` / `external` und `interne` / `externe`.
- **Standort:** Klarnamen wie `Frankfurt`, `Düsseldorf`, `Hamburg`, `Münster` oder `Saarbrücken` werden zu `FRA`, `DUS`,
  `HAM`, `MUE` und `SBR`; auch englische und französische Schreibweisen wie `Francfort`, `Hambourg`, `Hanovre`, `Brême`
  oder `Sarrebruck` (Akzente und Groß-/Kleinschreibung unerheblich). Unbekannte Standorte lassen sich laden, lösen aber
  einen Warnhinweis aus und begründen keine BR-Zuständigkeit. Stellen in Saarbrücken (`SBR`, Service-Gesellschaft OBS)
  gehören nicht in das Organigramm der Bank SE, siehe
  [Regelungsabrede mit der OBS](#regelungsabrede-mit-der-obs-saarbrücken).
- **Kopfzeile:** Enthält die erste Zeile eine Spalte `ID` oder `Personalnummer` – oder `Name` samt mindestens einer
  weiteren bekannten Spalte –, ist die Spaltenreihenfolge frei (z. B. `Name;Standort;Vorgesetzter`). Erkannt werden
  u. a. `Personalnummer`, `PersNr`, `EmployeeID` und `User` (Personalnummer), `Entgeltgruppe`, `Tarifgruppe` und `EG`
  (Grade) sowie `Disziplinarischer Vorgesetzter`, `Vorgesetzten-ID` und `Reports To` (Führungskraft). Fehlt die
  Spalte `ID`, vergibt die App die Stellen-IDs selbst. Auch die Spaltennamen des CSV-Exports „Alle Daten für HR“ werden
  erkannt (`Stellen-ID`, `Stellenkapazität (FTE)`, `Personen-Anteil (FTE)`, `Führungskraft-ID`); die Spalte `Zustand` dieses
  Exports gehört zum [HR-Rücklauf](#hr-rücklauf-bearbeitete-csv-als-neuer-soll-stand).
- **Excel und PeopleSphere:** Auswertung samt Kopfzeile kopieren (Strg+C) und im Eingabefeld einfügen (Strg+V) oder
  per Button „Aus Zwischenablage einfügen“ übernehmen. Verweigert der Browser den Zugriff auf die Zwischenablage,
  springt der Cursor ins Eingabefeld; dann mit Strg+V einfügen. Passen Spaltenüberschriften nicht, lassen sich weitere
  Bezeichnungen in `HEADER_ALIASES` in [quickInput.ts](./src/utils/quickInput.ts) ergänzen.

### Englische und französische Spaltennamen

Die Kopfzeile darf auch englisch oder französisch sein. Groß-/Kleinschreibung, Akzente, Leerzeichen und Satzzeichen sind
unerheblich (`Département` entspricht `Departement`); die deutschen Namen gelten weiter, die Sprache der Oberfläche spielt
keine Rolle. Eine Auswahl (alle Namen: `HEADER_ALIASES` in [quickInput.ts](./src/utils/quickInput.ts)):

| Spalte           | Englisch                                           | Französisch                                                     |
| ---------------- | -------------------------------------------------- | --------------------------------------------------------------- |
| ID der Stelle    | `Position ID`, `Job ID`                            | `Identifiant`, `ID du poste`                                    |
| Name             | `Employee`, `Full Name`, `Incumbent`               | `Nom`, `Nom complet`, `Titulaire`                               |
| Titel            | `Job Title`, `Position Title`, `Function`          | `Intitulé du poste`, `Poste`, `Fonction`                        |
| Standort         | `Location`, `Office`, `City`                       | `Site`, `Lieu`, `Localisation`                                  |
| Grade            | `Grade`, `Level`, `Pay Grade`                      | `Niveau`, `Échelon`                                             |
| Abteilung        | `Department`, `Division`, `Unit`                   | `Département`, `Service`, `Direction`                           |
| INT/EXT          | `Internal/External`                                | `Interne/Externe`                                               |
| Führungskraft    | `Manager`, `Supervisor`, `Reports To`              | `Responsable`, `Supérieur hiérarchique`, `N+1`                  |
| Personalnummer   | `Employee ID`, `Personnel Number`, `Staff Number`  | `Matricule`, `Numéro de personnel`                              |
| Strukturrolle    | `Structural Role`, `Structure Level`               | `Rôle structurel`                                               |
| FTE / Teilzeit   | `FTE`, `Part-time`, `Working Time`, `Workload`     | `ETP`, `Temps partiel`, `Quotité`, `Taux d’activité`            |
| Stellenkapazität | `Position Capacity`, `Position FTE`                | `Capacité du poste`, `ETP du poste`                             |

Dazu kommen Werte: INT/EXT als `internal` / `external` bzw. `interne` / `externe` (auch `oui`/`non`, `vrai`/`faux`), Grade
als `Level 12` oder `Niveau 12`, Zustände des [HR-Rücklaufs](#hr-rücklauf-bearbeitete-csv-als-neuer-soll-stand) als
`current` / `target` / `removed` bzw. `actuel` / `cible` / `supprimé`. Ein Name wie `Level` in einer Datei ohne `Grade`
wird jetzt als Grade gelesen; steht dort Text statt einer Zahl, meldet die Schnelleingabe einen Fehler. Die vom
Programm erzeugten CSV-Dateien bleiben deutsch.

## Was erkannt wird

Stellen werden über ihre ID zugeordnet, Personen über die Personalnummer, ersatzweise über den Namen (ohne
Beachtung von Groß-/Kleinschreibung und Leerzeichen), zuletzt über die Stelle. Gleicher Name mit anderer
Personalnummer gilt als andere Person; ein Name, der mehrfach vorkommt, wird zuerst über die Stelle zugeordnet, danach über
die übrigen Stellen derselben Person (Personalunion, siehe
[unten](#personalunion-führungswechsel-und-leitende-angestellte)). Die
Zuständigkeit des Betriebsrats Frankfurt ergibt sich aus dem Standort. Laut Wahlausschreiben 2026 sind das `FRA`, `DUS`,
`HAM`, `ESS`, `HAN`, `MUE`, `BRE` und `ROT`; maßgeblich ist der alte oder der neue Standort. Saarbrücken (`SBR`) gehört
nicht dazu.

| Prüfpunkt                       | Auslöser                                                           | Vorlage     |
| ------------------------------- | ------------------------------------------------------------------ | ----------- |
| Versetzung (§ 99 BetrVG)        | Wechsel von Führungskraft (andere Stelle **und** andere Person), Abteilung oder Standort; Wechsel der Person auf eine andere Stelle (bei geteilten Stellen je Person); zusätzliche Stelle in Personalunion (keine Einstellung) | Abschnitt 2 |
| Höher- / Rückgruppierung (§ 99) | Grade im SOLL höher bzw. niedriger als im IST (bei Stellenwechsel: als auf der bisherigen Stelle) | Abschnitt 2 |
| Ein-/Umgruppierung offen (§ 99) | Wechsel in eine Leitungsfunktion (auf eine Leitungsstelle, in Personalunion oder durch Unterstellte auf der eigenen Stelle), ohne dass Grades erfasst sind: eigene Zeile, die vorgesehene Eingruppierung ist zu erfragen | Abschnitt 2 |
| Einstellung / Zugang (§ 99)     | Person ist im IST nirgends geführt. Die Vorlage nennt Einstellung und vorgesehene Eingruppierung (Grade) und weist auf die Ausschreibung (§ 93) hin; externe Personen gelten als Eingliederung (§ 14 Abs. 3 AÜG) | Abschnitt 2 |
| Neue oder geänderte Vakanz (§ 93) | Vakante Stelle neu, frei geworden oder verändert; Teilvakanz (freier Stellenanteil auf einer besetzten Stelle, mit Hinweis auf § 9 TzBfG). Unverändert fortbestehende Vakanzen und Stellen leitender Angestellter zählen nicht; neu besetzte Stellen stehen bei den Einzelmaßnahmen | Abschnitt 3 |
| Kritische Führungsspanne        | Mehr als 8 direkte Mitarbeitende (Köpfe; jede Teilzeitkraft zählt voll) | Abschnitt 4 |
| Wegfall, geänderte Stelle       | Stelle oder Besetzung entfällt; Ende einer Personalunion; Stellenbezeichnung oder Status neu; Arbeitszeitanteil einer Person geändert; neue Person auf der Stelle der Führungskraft („Neue Führungsperson“, für sich keine Versetzung) | Abschnitt 5 |
| Fremdpersonal (§ 92, § 80 Abs. 2 BetrVG) | Extern besetzte Stelle kommt neu hinzu, ersetzt Eigenpersonal oder andere Externe, oder eine interne Person wird extern geführt; vakante und bleibende Externe nicht | Abschnitt 5 |
| Verbleibsanfrage (§ 111 BetrVG) | Wegfall von Stelle oder Besetzung mit Eigenpersonal, das nicht auf einer anderen Stelle weitergeführt wird – auch nicht auf einer, die es schon innehatte (Personalunion); nicht bei leitenden Angestellten | Abschnitt 5, mit Ankreuzfeld |
| Leitende Angestellte (§ 105 BetrVG) | Maßnahme auf einer als Stelle leitender Angestellter gekennzeichneten Stelle: Mitteilung statt Zustimmung nach § 99, keine Ausschreibung (§ 93), keine Verbleibsanfrage | Abschnitt 5, eigener Unterabschnitt |
| Mitarbeiter-Pool (Verbleib ungeklärt) | Pool 1: Eigenpersonal ohne Planstelle im SOLL (auch nach Widerspruch gegen den Übergang): offene Verbleibsanfrage, zählt beim Schwellenwert mit, siehe [Mitarbeiter-Pool](#stelle-und-person-trennen-mitarbeiter-pool) | Abschnitt 5, mit Ankreuzfeld |
| Mitarbeiter-Pool (Übergang § 613a BGB) | Pool 2: Übergang zum neuen Arbeitgeber; kein Personalabbau und keine Verbleibsanfrage, Dokumentation für den Interessenausgleich | Abschnitt 5, ohne Ankreuzfeld |
| Weiterbeschäftigung prüfen (§ 102 Abs. 3 Nr. 3 BetrVG / § 1 KSchG) | Personen in Pool 1 und unbesetzte interne Stellen oder Teilvakanzen im SOLL zugleich (ohne Stellen leitender Angestellter) | Abschnitt 5, gelber Kasten |
| Bank-Governance (Warnung/Hinweis) | Abgleich mit der bankinternen Kompetenzordnung, siehe unten     | Abschnitt 6 |
| Regelungsabrede-Konflikt (OBS Saarbrücken) | Stelle in Saarbrücken im SOLL-Organigramm oder Berichtslinie zwischen OBS und Bank, siehe unten | Abschnitt 1, roter Warnkasten |
| TOM- und FTE-Bilanz (§§ 111, 112 BetrVG, § 613a BGB) | Das TOM sieht Abbau, Übergang oder weniger Stellenvolumen in der Bank SE vor (der Verbleib zählt einschließlich TSA-Kapazität), siehe [TOM-Designer](#größere-vorhaben-planen-tom-designer-fte) | Abschnitt 7 (nur mit TOM), gelber Kasten |
| Personenbilanz (Erhaltungssatz, § 111 BetrVG, § 613a BGB) | Kopf des IST der Bank SE ohne Stelle, Pool oder Ausscheiden (verloren) oder auf Stellen beider Gesellschaften (doppelt), siehe [Personenbilanz](#personenbilanz-köpfe-erhaltungssatz-und-zuordnungsmatrix) | Abschnitt 7 bzw. 8 (Cockpit, nur mit Cockpit-Angaben), Warnkasten |
| Kapazitäts- und Funktionsbilanz, TSA (§ 87 Abs. 1 Nr. 7, § 112 BetrVG) | Nicht zugeordnete FTE, Stranded Capacity nach dem Ende des TSA, Funktion unter dem operativen Mindestbedarf (Day 1 bzw. nach TSA-Ende), siehe [Kapazitätsbilanz](#kapazitätsbilanz-fte-day-1-nach-tsa-ende-und-stranded-capacity) und [Funktionsbilanz](#funktionsbilanz-operativer-mindestbedarf-und-prozessrisiko) | Abschnitt 7 bzw. 8 (Cockpit), Warnkasten |
| Besitzstand und Ausschreibung bei der Käufer-Niederlassung (§ 613a Abs. 1 BGB, § 93 BetrVG) | Eingruppierung oder Arbeitszeitanteil unterschritten; neu geschaffene Planstellen ohne Besetzungsvorschlag, siehe [Aufbau, Ausschreibung und Besitzstand](#aufbau-ausschreibung-und-besitzstand-bei-der-käufer-niederlassung) | Abschnitt 7 bzw. 8 der Beschlussvorlage 2 (Käufer-Niederlassung), Warnkasten |
| Übergangsmandat (§ 21a BetrVG) | Frist von höchstens sechs Monaten ab dem Stichtag, durch Vereinbarung um sechs Monate verlängerbar; Ampel, siehe [Fristenwächter](#fristenwächter-des-übergangsmandats) | Abschnitt 7 bzw. 8 (Cockpit) |

Änderungen außerhalb der BR-Zuständigkeit erscheinen grau gestrichelt und in der Vorlage nur zur Information.

Die Ergebnisse sind Prüfhinweise aus einem Strukturvergleich. Ob im Einzelfall tatsächlich eine Versetzung
im Sinne des § 95 Abs. 3 BetrVG vorliegt, muss der Betriebsrat rechtlich würdigen.

### Personalunion, Führungswechsel und leitende Angestellte

**Personalunion:** Hat eine Person mehrere Stellen inne, steht ihr Name an jeder dieser Stellen; die Personalnummer nur an
einer, denn eine Personalnummer darf nur einmal vergeben sein (der Bearbeiten-Dialog weist darauf hin). Übernimmt eine
Person des IST im SOLL eine weitere Stelle und bleibt auf ihrer bisherigen, ist das keine Einstellung, sondern die
Übertragung zusätzlicher Aufgaben: die App meldet eine Versetzung mit dem Grund „Personalunion mit …“ (§ 95 Abs. 3 BetrVG,
wenn sich das Gesamtbild der Tätigkeit wesentlich ändert). Gibt sie eine von mehreren Stellen ab und bleibt auf einer
anderen, meldet die App „Personalunion endet – Person bleibt auf …“: keine Verbleibsanfrage und keine Zählung beim
Personalabbau. Weil die Personalunion am Namen erkannt wird, nennt die Bewertung den Vorbehalt, dass es auch eine andere
Person gleichen Namens sein kann (dann Einstellung bzw. Verbleibsanfrage); eine andere Personalnummer schließt das aus. Wer
im [Mitarbeiter-Pool](#stelle-und-person-trennen-mitarbeiter-pool) liegt, hat keine Stelle mehr: Die Zuordnung zum Pool geht vor.

**Führungswechsel nach Person:** Ein Führungswechsel als Grund einer Versetzung setzt eine andere Stelle der Führungskraft
**und** eine andere Person voraus. Zieht die Planung zwischen Team und Führungskraft eine neue Ebene ein, die dieselbe Person
in Personalunion führt, bleibt es für das Team bei derselben Führungsperson (kein Führungswechsel); bei geteilter Leitung
genügt eine Person, die vorher und nachher führt. Bleibt die Stelle der Führungskraft, aber eine andere Person übernimmt sie,
ist das für sich keine Versetzung: Die App meldet beim Team den Prüfhinweis „Neue Führungsperson“ (Abschnitt 5) bzw. nennt
sie im Gesamtbild einer Versetzung, die aus einem anderen Grund vorliegt. Wird die Stelle der Führungskraft nur vakant,
meldet das die Vakanz selbst.

**Ein-/Umgruppierung beim Wechsel in eine Leitung:** Führt die neue Stelle (unterstellte Stellen oder Strukturrolle
Bereichs-, Abteilungs-, Gruppen- oder Team-/Sachgebietsleitung), aber keine bisherige Stelle der Person, und sind keine Grades
erfasst, steht neben der Versetzung eine eigene Zeile „Ein-/Umgruppierung offen“ in Abschnitt 2: Die Umgruppierung ist eine
eigene zustimmungspflichtige Maßnahme (§ 99 Abs. 1 BetrVG), die Unterrichtung ist insoweit unvollständig. Das gilt auch in
Personalunion und wenn die Person auf ihrer Stelle erstmals Unterstellte erhält. Fehlen nur für einen Stellenwechsel die
Grades, nennt die Bewertung der Versetzung den Hinweis, die Ein- oder Umgruppierung zu erfragen.

**Leitende Angestellte (§ 5 Abs. 3 BetrVG):** Der Bearbeiten-Dialog kennzeichnet eine Stelle mit „Stelle für leitende
Angestellte (§ 5 Abs. 3 BetrVG)“; im Baum, im Organigramm der Vorlage und auf den Folien steht dann `LA`. Maßnahmen auf
dieser Stelle – Einstellung, Versetzung, Umgruppierung, Wegfall – bedürfen nicht der Zustimmung nach § 99 BetrVG, sondern
sind dem Betriebsrat rechtzeitig mitzuteilen (§ 105 BetrVG): Sie stehen in Abschnitt 5 unter „Leitende Angestellte –
Mitteilung nach § 105 BetrVG“, in der Live-Erkennung als eigener Zähler und weder in der Tabelle nach § 99 noch im
Fristenwächter. Die Vakanz einer solchen Stelle verlangt keine Ausschreibung (§ 93 BetrVG), ihr Wegfall ist keine
Verbleibsanfrage (vor einer Kündigung ist der Sprecherausschuss anzuhören, § 31 Abs. 2 SprAuG), und sie zählt bei der
Weiterbeschäftigung nicht als freier Arbeitsplatz. Maßgeblich ist die Stelle im SOLL: Der Wechsel auf eine Stelle
leitender Angestellter ist eine Mitteilung, der Wechsel aus ihr heraus eine Maßnahme nach § 99. Ob der Status vorliegt,
richtet sich nach Arbeitsvertrag und tatsächlicher Stellung (§ 5 Abs. 3 Satz 2 BetrVG), nicht nach der Bezeichnung: Im
Zweifel die Stelle nicht kennzeichnen, dann bleibt es bei § 99. Gespeichert wird die Kennzeichnung in der XML-Datei
(`isExecutive="true"`) und in der Markdown-Datei (`leitend: true`).

### Personalabbau: Verbleibsanfragen und Schwellenwert

Jeder Wegfall mit Eigenpersonal ohne neue Stelle gilt als Verbleibsanfrage – außer beim Ende einer Personalunion (die Person
bleibt auf ihrer anderen Stelle) und bei leitenden Angestellten: Der Arbeitgeber soll mitteilen, wo die
Person künftig beschäftigt wird (Versetzung, § 99 BetrVG; Kündigung, § 102 BetrVG). Ebenso zählt jede Person in Pool 1 des
[Mitarbeiter-Pools](#stelle-und-person-trennen-mitarbeiter-pool), und zwar nur einmal, auch nach einem Widerspruch gegen den
Übergang (§ 613a Abs. 6 BGB); Pool 2 (Übergang zum neuen Arbeitgeber) zählt nicht. Die Vorlage bietet dafür ein
Ankreuzfeld „Verbleibsanfrage gestellt“. Die Verbleibsanfragen im Zuständigkeitsbereich werden gezählt und mit
`STAFF_REDUCTION_THRESHOLD` verglichen (Live-Erkennung und Management Summary). Beim Erreichen weist die App auf eine
mögliche Betriebsänderung hin (§§ 111 ff. BetrVG). Der Standardwert 30 ist ein **Orientierungswert**: Die
Rechtsprechung legt die Zahlen aus § 17 Abs. 1 KSchG zugrunde, die von der Betriebsgröße abhängen (u. a. mehr als 5
bei 21 bis 59, 10 % oder mehr als 25 bei 60 bis 499, mindestens 30 ab 500 Arbeitnehmern, bei mehr als 600 zusätzlich
5 %). Der Wert ist an die tatsächliche Betriebsgröße anzupassen und rechtlich zu prüfen. Externe zählen nicht mit.

### Bank-Governance: Prüfung gegen die Kompetenzordnung

Der SOLL-Stand und die geplanten Änderungen werden mit Regeln der bankinternen Kompetenzordnung abgeglichen
([governanceCheck.ts](./src/utils/governanceCheck.ts)). Die Befunde sind **nicht blockierend**: Sie sperren weder
Bearbeiten und Drag & Drop noch Exporte. Sie erscheinen als Badge „Bank-Governance: N Hinweise“ in der Live-Erkennung,
als ausklappbares Feld darunter, als blaues Buch-Symbol mit Tooltip an den betroffenen Kacheln des SOLL und als
Abschnitt 6 der Vorlage („Prüfung interne Bank-Governance“) – jeweils mit der Fundstelle in eckigen Klammern. Die
Vorlage dient als Vorprüfung, um den Arbeitgeber auf mögliche bankinterne Verfahrensfehler hinzuweisen. Eine **Warnung**
weist auf eine mögliche Abweichung von einer Regel hin, ein **Hinweis** auf eine Genehmigungs- oder Beteiligungspflicht.
Leitungsspanne, Führungsebenen und Berichtslinien meldet die App nur, wenn die Reorganisation die Abweichung
herbeiführt oder verschlechtert; was schon im IST bestand, bleibt außen vor.

| Regel (Gewicht)                                 | Fundstelle                      | Auslöser                                                                                  |
| ----------------------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------- |
| Kritische Leitungsspanne (Warnung)              | Ziff. 5.2.3                     | Mehr als 15 interne Mitarbeitende (Köpfe: jede Teilzeitkraft zählt voll; vakante Stellen eingeschlossen) |
| Leitungsspanne erhöht (Warnung)                 | Ziff. 5.2.3                     | Mehr als 10 in Zentral- oder Stabsbereichen                                               |
| Geringe Leitungsspanne (Hinweis)                | Ziff. 5.2.3                     | Weniger als 5, außer in Spezialisten- und Stabseinheiten                                  |
| Zu viele Führungsebenen (Warnung)               | Ziff. 5.2.1                     | Mehr als drei Führungsebenen unter dem Vorstand (Bereichs-, Abteilungs-, Gruppenleitung)  |
| Team-/Sachgebietsleitung führt Stellen (Warnung) | Ziff. 5.2.1 und 5.2.5          | Eine Team- oder Sachgebietsleitung hat unterstellte interne Stellen (ein Befund je Führungskraft) |
| Berichtslinie gleicher Führungsstufe (Warnung)  | Ziff. 5.2.4                     | Bereichs- an Bereichsleitung, Abteilungs- an Abteilungsleitung oder Gruppen- an Gruppenleitung |
| Fachstruktur führt Stellen (Warnung)            | Ziff. 5.2.4                     | Eine Stelle der Fachstruktur (Spezialist, Experte) hat unterstellte interne Stellen (ein Befund je Stelle) |
| Falsche Hierarchiereihenfolge (Warnung)         | Ziff. 5.2.1                     | Eine höhere Führungsebene ist einer niedrigeren unterstellt, z. B. Abteilungsleitung unter Gruppenleitung |
| Unpassende Hierarchiestufe (Warnung)            | Ziff. 5.2.1                     | Eine Rolle überspringt eine Ebene: Abteilungs-, Gruppen- oder Teamleitung unmittelbar unter dem Vorstand, Gruppen- oder Teamleitung unmittelbar unter einer Bereichsleitung |
| Stellenkapazität überschritten (Warnung)        | Ziff. 6                         | Die Besetzungen einer Stelle ergeben mehr als ihre Kapazität (höchstens 1,0 FTE), z. B. 80 % + 60 % = 1,4 FTE; nur, wenn die Reorganisation das herbeiführt oder vergrößert |
| Grading-Committee (Hinweis)                     | Ziff. 5.1 Abs. 10, BV Grading   | Neue AT-Stelle oder geänderter Grade einer AT-Stelle (ab Grade 9 oder an der Bezeichnung) |
| Planstellenmehrung (Hinweis)                    | Ziff. 5.1 Abs. 3                | Mehr interne Stellen im SOLL als im IST (netto)                                           |
| MaRisk AT 8.2 (Hinweis)                         | Ziff. 5.1 Abs. 5                | Mehr als 5 betroffene Stellen (neu, entfallen oder mit anderer Führungskraft)             |

**Strukturrolle:** Führungsebenen und Berichtslinien richten sich nach der Strukturrolle der Stelle: Vorstand,
Bereichsleitung (Ebene 1), Abteilungsleitung (Ebene 2), Gruppenleitung (Ebene 3), Team-/Sachgebietsleitung oder
Fachstruktur. Sie steht im Bearbeiten-Dialog im Feld „OHB-Strukturrolle“ (Standard: „Automatisch aus Titel ableiten“),
in der Schnelleingabe und CSV-Datei in der optionalen Spalte `Strukturrolle` und in der Markdown-Datei im optionalen
Feld `strukturrolle`. Ohne Angabe erkennt [structureRole.ts](./src/utils/structureRole.ts) die Rolle an der
Stellenbezeichnung („Bereichsleit…“, „Abteilungsleit…“, „Gruppenleit…“, „Teamleit…“, „Sachgebietsleit…“, auch „Leiter
Abteilung Kredit“ oder „Team Lead“; Spezialisten und Experten als Fachstruktur). Eine ausdrücklich gesetzte Rolle geht
der Bezeichnung vor und bleibt an der Stelle, auch wenn eine andere Person sie besetzt. Mit bekannter Rolle ist die
Ebene an die Rolle gebunden: Eine Abteilungsleitung an der Spitze eines Ausschnitts liegt auf Ebene 2, nicht auf Ebene 1.

Team-/Sachgebietsleitung, Fachstruktur und Vorstand führen nicht disziplinarisch: Für sie gilt die Regel-Leitungsspanne
nicht, und sie bilden keine Führungsebene. Hat eine solche Stelle unterstellte interne Stellen, meldet die App das je
Stelle als eigene Warnung („Team-/Sachgebietsleitung führt Stellen“ bzw. „Fachstruktur führt Stellen“); Externe zählen
nicht mit.

**Rolle und Ebene der Führungskraft:** Die Rolle muss zur Ebene passen, unter der die Stelle steht. Unmittelbar unter dem
Vorstand stehen Bereichsleitungen, unter einer Bereichsleitung Abteilungsleitungen, unter einer Abteilungsleitung Gruppen-
und Teamleitungen. Eine Rolle, die eine Ebene überspringt, löst die Warnung „Unpassende Hierarchiestufe“ mit der
erwarteten Ebene aus. Fachstruktur (Stäbe, Referenten, Fachexperten) und Stellen ohne erkannte Rolle dürfen unter jeder
Führungskraft stehen, ohne dass eine Ebenenwarnung entsteht (Ausnahme nach Ziff. 5.2.3 und 5.2.4). Geprüft wird nur, wenn
die Rollen beider Stellen bekannt sind. Beim Umhängen ändert sich die Rolle nie von selbst: Ein Fehler der Reorganisation
oder eine Funktionsänderung (§ 99 BetrVG) bleibt als Warnung an der Kachel, im ausklappbaren Governance-Feld und in
Abschnitt 6 sichtbar. Entsteht beim Umhängen oder Bearbeiten im SOLL eine solche Abweichung (unpassende Hierarchiestufe,
gleiche Führungsstufe oder umgekehrte Reihenfolge), blendet die App zusätzlich die Meldung ein, die Rolle im Dialog
anzupassen oder die Abweichung als Governance-Verstoß zu prüfen. Sie bleibt stehen, bis sie geschlossen wird, und sperrt
nichts.

Ist die Rolle unbekannt (z. B. „Head of Ordering“), bleibt es bei Näherungen, die sich in
[governanceCheck.ts](./src/utils/governanceCheck.ts) anpassen lassen: Die oberste Ebene des Organigramms gilt als
Bereichsleitung (Stellen mit „Team“ oder „Sachgebiet“ in der Bezeichnung zählen nicht als Ebene), die Stufe ergibt sich
aus dem Grade, Führungsstruktur aus unterstellten Stellen. Zentral- und Stabsbereiche (`STAFF_UNIT`), Spezialisten- und
Stabseinheiten (`SPECIALIST_UNIT`) werden an Stellenbezeichnung und Abteilung erkannt, AT-Stellen am Grade
(`AT_MIN_GRADE`) oder an der Bezeichnung.

### Regelungsabrede mit der OBS (Saarbrücken)

Die Konzern-Regelungsabrede (Matrix- und Weisungsverbot) trennt die Bank SE und die Service-Gesellschaft (OBS,
Standort Saarbrücken). Die App prüft den SOLL-Baum darauf – anders als bei der Kompetenzordnung unabhängig davon, ob
die Reorganisation etwas ändert, und unabhängig von der BR-Zuständigkeit der Stelle:

| Prüffall                                   | Auslöser                                                                       | Fundstelle |
| ------------------------------------------ | ------------------------------------------------------------------------------ | ---------- |
| A: Unzulässige Eingliederung               | Eine Stelle mit Standort `SBR` steht im Organigramm der Bank SE (eine Meldung je Stelle) | Ziff. 1 b) |
| B: Unzulässige Weisungs- und Berichtslinie | Eine Berichtslinie verbindet eine Stelle der Bank mit einer Stelle in `SBR`, in beide Richtungen | Ziff. 1 a) |

Ein Konflikt erscheint als roter Alarm „Regelungsabrede-Konflikt (OBS Saarbrücken)“ unter der Live-Erkennung, als roter
Zähler in der Live-Erkennung und als Warnkasten „Rechtlicher Sonderprüfhinweis“ in der Management Summary von
Druckvorschau, PDF, Word, Markdown und E-Mail. Die Alarme blockieren nichts. Extern geführte Stellen ohne Standort
(`EXT`) zählen nicht als Stelle der Bank. Den Standort der OBS legt `OBS_LOCATION` in
[betrvg.ts](./src/utils/betrvg.ts) fest, die Prüfung steht in `analyzeObsConflicts` in
[governance.ts](./src/utils/governance.ts).

## Aufbau der Markdown-Datei

- **YAML-Frontmatter:** Sitzungsdaten, Kennzahlen, die Liste der Prüfpunkte (`stellen_diff`) sowie der
  vollständige IST- und SOLL-Stand mit einer Zeile je Stelle. Dadurch bleibt der Verlauf in Git gut lesbar.
  Die Personalnummer steht als optionales Feld `personalnummer` in der Zeile der Stelle und fehlt, wenn keine
  gepflegt ist; ebenso die Strukturrolle als optionales Feld `strukturrolle` (z. B. `gruppenleitung`), die Kennzeichnung als
  Stelle leitender Angestellter als `leitend: true` und der
  Stellenanteil als `fte` (nur bei Teilzeit). Mehrere Personen auf einer Stelle
  ([n:1](#teilzeit-und-job-sharing-mehrere-personen-je-stelle-n1)) stehen unter `besetzungen` (je Person `name`,
  `personalnummer`, `fte`, `intern`), eine von der Person abweichende Stellenkapazität steht als `kapazitaet`; bei genau
  einer Person bleibt das kompakte Format. Der
  [Mitarbeiter-Pool](#stelle-und-person-trennen-mitarbeiter-pool) steht im optionalen Abschnitt `soll_pool` mit einer
  Zeile je Person (`stelle` = bisherige Stelle, `name`, `personalnummer`, `titel`, `grade`, `standort`, `abteilung`,
  `intern`, bei Bedarf `fte`, `notiz` und `uebergang: true`; `uebergang: true` kennzeichnet Pool 2). Pool 2 kennt dazu
  `uebergang_status` (`kein_widerspruch` oder `zugestimmt` = Verzicht auf Widerspruch; „offen“ ist der Standard und fehlt),
  `unterrichtet_am` (Zugang der Unterrichtung nach § 613a Abs. 5 BGB, `JJJJ-MM-TT`; ein ungültiges Datum wird überlesen) und
  `zielstelle`, Pool 1
  kennt `widerspruch_613a: true` (Widerspruch nach § 613a Abs. 6 BGB); ohne Personen im Pool fehlt der Abschnitt.
  [Besetzungsvorschläge](#übergang-zum-neuen-arbeitgeber-besetzungsvorschläge-und-carve-out-export) stehen als `vorschlag`
  (Liste wie `besetzungen`) in der Zeile der Stelle; ein vermerktes Übergangsmandat (§ 21a BetrVG) als `uebergangsmandat: true`
  im Kopf des Frontmatters. Die Frist nach § 99 Abs. 3 BetrVG steht dort als `unterrichtung_am` (Eingang der Unterrichtung)
  und `unterrichtung_vollstaendig: false` (nur bei unvollständiger Unterrichtung), die
  [Beschlüsse zu den § 99-Maßnahmen](#fristenwächter-und-beschlussfassung) als Abschnitt `beschluesse` mit einer Zeile je Beschluss
  (`schluessel`, `status`, `gruende`, `frist`, `notiz`); ohne sie fehlen die Felder. Das TOM des
  [TOM-Designers](#größere-vorhaben-planen-tom-designer-fte) steht im optionalen Abschnitt `tom` mit einer Zeile je
  Funktionsblock (`id`, `name`, `abteilung`, `standort`, `grade`, `ist_fte`, `verbleib_fte`, `uebergang_fte`,
  `abbau_fte`, `aufbau_fte`, `stellen`, `begruendung`; dazu optional `tsa_fte` (TSA-Kapazität), `tsa_laufzeit_monate` (eigene
  TSA-Laufzeit) und `mindestbedarf_fte`, die fehlen, solange sie nicht erfasst sind); ohne Funktionsblöcke fehlt er. Bei Szenarien
  steht das TOM des aktiven Szenarios darin. Den Stichtag des Betriebsübergangs und die Vermerke zum Übergangsmandat tragen
  `stichtag` (`JJJJ-MM-TT`), `wahlvorstand_bestellt: true` und `mandat_verlaengert: true` im Kopf des Frontmatters, nur wenn sie
  gesetzt sind. **Nur die [XML-Datei](#aufbau-der-xml-datei) speichert** die Szenarien, Triage und Reifegrad der Einheiten, das
  Ausscheiden und die Käufer-Niederlassung; der Cockpit-Abschnitt der Vorlage ist eine Auswertung und steht nur im Text, nicht im
  Frontmatter. Ältere Dateien ohne diese Felder
  lassen sich unverändert öffnen, Dateien ohne `soll_pool` mit leerem Pool, Dateien ohne `tom` mit leerem TOM.
- **Beschlussvorlage:** Management Summary (bei einem Konflikt mit der Konzern-Regelungsabrede mit rotem Warnkasten),
  Tabelle der zustimmungspflichtigen Maßnahmen mit Feldern für die Beschlussfassung, Prüfung der internen
  Ausschreibung, Führungsspannen, weitere Hinweise (mit Verbleibsanfragen, den Mitteilungen nach § 105 BetrVG für leitende
  Angestellte und den beiden Pools: Pool 1 und Pool 2), die Prüfung der
  Bank-Governance (Abschnitt 6), der SOLL-Baum (bei geteilten Stellen mit den Anteilen, z. B. „Laura Hoffmann 60 % / Jonas
  Richter 40 %“, und mit der Teilvakanz)
  als Textgrafik und ein Abschnitt für Sitzungsnotizen. Enthält der Datenstand ein TOM, folgt auf Abschnitt 6 als
  Abschnitt 7 die TOM- und FTE-Bilanz (Tabelle mit Summenzeile, bei TSA-Kapazität mit der Spalte „TSA-FTE“, gelber Hinweis zu
  Betriebsänderung und Sozialplan). Gibt es zum Restrukturierungs-Cockpit etwas zu berichten, folgt der Cockpit-Abschnitt
  („Bilanzen & TSA-Restrukturierung (§ 613a BGB, § 21a BetrVG, 36M-TSA)“ bzw. bei der Käufer-Niederlassung „Übergangsmandat und
  Aufbau der Käufer-Niederlassung …“), mit TOM als Abschnitt 8, ohne TOM als Abschnitt 7. Der SOLL-Baum und die Notizen rücken
  dann nach hinten: mit TOM allein sind sie Abschnitt 8 und 9, mit Cockpit-Abschnitt allein ebenso, mit beiden Abschnitt 9 und 10.
  Die Verweise auf die Abschnitte 1 bis 6 bleiben gleich, siehe
  [Exporte und Dateien des Cockpits](#exporte-und-dateien-des-cockpits).

## Aufbau der XML-Datei

„XML speichern (.xml)“ sichert den gesamten Datenstand ohne Vorlagentext in einer lesbaren Datei
`BR-OrgBoard_<Titel>_<Datum>.xml`, bei einem Projekt mit Käufer-Niederlassung beide Gesellschaften samt Szenarien, Triage und
Ausscheiden; „XML öffnen (.xml)“ stellt ihn wieder her. Die Datei entsteht und wird gelesen mit den
Schnittstellen des Browsers (`DOMParser`, `XMLSerializer`), Sonderzeichen und Umlaute maskiert das DOM. Aufbau, verkürzt
und mit Attributnamen statt Werten:

```xml
<brOrgBoard formatVersion="2|3" createdAt="2026-03-02">   <!-- 3 nur mit Angaben der Version 3 (siehe unten), sonst 2 -->
  <meta> <titel/> <fachbereich/> <sitzungsdatum/> <top/> <uebergangsmandat>true</uebergangsmandat>
         <eingangUnterrichtung>2026-12-07</eingangUnterrichtung> <unterrichtungVollstaendig>false</unterrichtungVollstaendig>
         <stichtag>2027-01-01</stichtag> <wahlvorstandBestellt>true</wahlvorstandBestellt>
         <uebergangsmandatVerlaengert>true</uebergangsmandatVerlaengert> </meta>
  <scope type="partial|carveout" rootId anchorParentId department occupancyMode poolScope includeCutPositions/>   <!-- nur in Teil-XML bzw. Übergangs-Export -->
  <istOrg>  <node id personnelNumber name title grade location department isInternal fte positionCapacity structureRole isExecutive> … </node> </istOrg>
  <tom>     <capability id name department location targetGrade istFte sollKeepFte sollTransferFte sollCutFte sollNewFte
                        tsaFte tsaDurationMonths operationalDemandFte>
              <source id/> … <rationale>Text</rationale> </capability> </tom>
  <sollOrg> <node …> <suggestedOccupant name personnelNumber fte isInternal/> … </node> </sollOrg>
  <sollPool> <poolPerson id personnelNumber name oldTitle oldGrade oldLocation oldDepartment isInternal fte note
                         transfer transferConsent transferNoticeDate objected613a suggestedTargetId/> </sollPool>
  <decisions> <decision key status reasons extensionUntil> <note>Text</note> </decision> </decisions>   <!-- nur mit Beschlüssen -->
  <perimeter> <unit id status stage/> … </perimeter>                                    <!-- Version 3: Triage und Reifegrad -->
  <scenarios active>                                                                    <!-- Version 3: Szenarien -->
    <scenario id name author createdAt tsaMonths targetTransferRatio> <description>Text</description> <tom> … </tom> </scenario> …
  </scenarios>
  <departures> <departure oldNodeId name personnelNumber fte reason> <note>Text</note> </departure> </departures>   <!-- Version 3 -->
  <entity id="BUYER" name="Käufer-Niederlassung" role="acquirer">                      <!-- Version 3: Käufer-Niederlassung -->
    <meta/> <istOrg/> <tom/> <sollOrg/> <sollPool/> <decisions/> </entity>
</brOrgBoard>
```

- Untergeordnete Stellen stehen als `<node>` in ihrer Führungskraft. Optionale Angaben (Personalnummer, Stellenanteil,
  Strukturrolle, Stelle leitender Angestellter, Notiz, Übergang, Stand des Übergangs, Zugang der Unterrichtung, Widerspruch,
  Zielstelle, Übergangsmandat, Eingang der Unterrichtung, Stichtag, TSA, Mindestbedarf) fehlen, wenn sie nicht gesetzt sind.
- **Leitende Angestellte:** `isExecutive="true"` am `<node>` kennzeichnet eine Stelle leitender Angestellter (§ 5 Abs. 3
  BetrVG), siehe [Personalunion, Führungswechsel und leitende Angestellte](#personalunion-führungswechsel-und-leitende-angestellte);
  ohne Kennzeichnung fehlt das Attribut, andere Werte als `true`/`false` sind ein Fehler. Ältere Stände überlesen es.
- **Frist (§ 99 Abs. 3 BetrVG):** `<eingangUnterrichtung>` (Datum `JJJJ-MM-TT`) und `<unterrichtungVollstaendig>false</unterrichtungVollstaendig>`
  in `<meta>`, nur wenn gesetzt; ein ungültiges Datum wird beim Lesen überlesen.
- **Beschlüsse:** `<decisions>` steht nach `<sollPool>` und nur mit gefassten Beschlüssen. `key` ist die Maßnahme (`Art|Stellen-ID|Person`),
  `status` `approved`, `rejected` oder `postponed` („offen“ steht nicht in der Datei), `reasons` die Verweigerungsgründe nach
  § 99 Abs. 2 Nr. 1 bis 6 (`3,5`), `extensionUntil` das Fristdatum einer Vertagung, `<note>` die Anmerkung. Ein unbekannter `status`,
  ein ungültiger Grund oder Termin und ein doppelter `key` sind Fehler. Teil-XML und Übergangs-Export enthalten kein `<decisions>`.
- **Zwei Pools:** `transfer="true"` kennzeichnet Pool 2 (Übergang § 613a BGB), sonst liegt die Person in Pool 1.
  `transferConsent` (`no_objection` = Frist ohne Widerspruch abgelaufen, `consented` = Verzicht auf Widerspruch; „pending“ ist der
  Standard und wird nicht geschrieben), `transferNoticeDate` (Zugang der Unterrichtung nach § 613a Abs. 5 BGB, `JJJJ-MM-TT`; ein
  ungültiges Datum wird beim Lesen überlesen) und `suggestedTargetId` gehören zu Pool 2, `objected613a="true"` (Widerspruch nach
  § 613a Abs. 6 BGB) zu Pool 1. Beim Lesen werden Angaben, die nicht zum Pool der Person passen, ignoriert; ein ungültiges
  `transferConsent` ist ein Fehler. `transferNoticeDate` ändert die Formatversion nicht: Ältere Stände überlesen es.
- **Besetzungsvorschläge:** `<suggestedOccupant name personnelNumber fte isInternal/>` unter dem `<node>` einer vakanten oder
  teilvakanten Stelle, nur wenn es einen gibt.
- **Übergangsmandat:** `<uebergangsmandat>true</uebergangsmandat>` in `<meta>`, nur wenn vermerkt.
- **Version 2 und 3:** `formatVersion="3"` steht nur, wenn die Datei Angaben der Version 3 nutzt (die folgenden Punkte bis zur
  Käufer-Niederlassung): ein gültiger Stichtag, „Wahlvorstand bestellt“ oder „Mandat verlängert“; in einem Funktionsblock TSA-Kapazität,
  eine eigene TSA-Laufzeit oder ein erfasster Mindestbedarf (auch 0); mindestens ein Szenario, eine Triage oder ein Reifegrad, ein
  Ausscheiden oder die Käufer-Niederlassung. Sonst steht `formatVersion="2"`, und die Datei bleibt Zeichen für Zeichen wie bisher
  (auch lesbar mit älteren Ständen). Die App liest die Versionen 1 bis 3.
- **TSA und Mindestbedarf (Version 3):** Am `<capability>` stehen `tsaFte` (für das TSA gebundene FTE, nur über 0),
  `tsaDurationMonths` (eigene Laufzeit in ganzen Monaten, 1 bis 1200) und `operationalDemandFte` (Mindestbedarf, 0 ist gültig), jeweils
  nur wenn erfasst; ein `tsaFte` von 0 gilt beim Lesen als nicht gesetzt. Die Bilanz je Block lautet IST = Verbleib + TSA + Übergang +
  Abbau.
- **Stichtag und Übergangsmandat (Version 3):** `<stichtag>` (Datum `JJJJ-MM-TT`), `<wahlvorstandBestellt>true</wahlvorstandBestellt>`
  und `<uebergangsmandatVerlaengert>true</uebergangsmandatVerlaengert>` in `<meta>`, nur wenn gesetzt; ein ungültiges Datum wird beim
  Lesen überlesen. Sie stehen in den Sitzungsdaten der Bank SE.
- **Triage und Reifegrad (Version 3):** `<perimeter>` hält je Einheit eine `<unit id status stage/>`: `id` ist die Stellen-ID der
  Führungsstelle, `status` `retained`, `carveout` oder `hybrid`, `stage` 1 bis 4; ein Eintrag ohne beides entfällt, ebenso beim Speichern
  Angaben zu Stellen, die es nicht mehr oder nicht als Führungsstelle gibt.
- **Szenarien (Version 3):** `<scenarios active>` mit je Szenario einem `<scenario id name author createdAt tsaMonths
  targetTransferRatio>`: `author` ist `management` oder `works_council`, `tsaMonths` die Standard-Laufzeit des TSA, `targetTransferRatio`
  die Ziel-Übergangsquote (0 bis 1); darin stehen `<description>` und das `<tom>` des Szenarios. `active` nennt das aktive Szenario; das
  `<tom>` an der Wurzel ist das TOM des Datenstands, also das des aktiven Szenarios.
- **Ausscheiden (Version 3):** `<departures>` mit je einem `<departure oldNodeId name personnelNumber fte reason>` (`reason` =
  `retirement`, `partial_retirement`, `termination_agreement`, `resignation` oder `other`) und optional `<note>`; Name oder
  Personalnummer muss vorhanden sein.
- **Käufer-Niederlassung (Version 3):** Das verschachtelte `<entity id="BUYER" name role="acquirer">` (höchstens eines) hat dieselben
  Abschnitte wie das Wurzelelement. „XML öffnen“ lädt es in die Käufer-Niederlassung. Die „Käufer-XML“ des Cockpits ist dagegen eine
  eigene Datei im Format des Übergangs-Exports (`<scope type="carveout" …>`, ohne `<entity>`), siehe
  [Zwei Gesellschaften, ein Projekt](#zwei-gesellschaften-ein-projekt-bank-se-und-käufer-niederlassung).
- **Mehrere Personen je Stelle (n:1):** Sie stehen als `<occupant name personnelNumber fte isInternal/>` unter dem `<node>`,
  eine abweichende Kapazität der Planstelle als Attribut `positionCapacity`. Bei genau einer Person bleibt es bei den
  Attributen am `<node>`; das `formatVersion` bleibt 2 (solange keine Angaben der Version 3 hinzukommen), ältere Dateien lassen sich
  unverändert öffnen.
- **Teilstand (Teil-XML):** `<scope type="partial" rootId anchorParentId department/>` steht nach `<meta>` und nur in Dateien
  aus „Fokus-Teilbaum speichern“ bzw. „Nach Bereichen/Abteilungen zerlegen“. `rootId` nennt die Wurzel des Teilbaums,
  `anchorParentId` ihre Führungskraft im Gesamtstand (fehlt bei einer Wurzel auf oberster Ebene), `department` die wirksame
  Abteilung. Die Wurzel steht in den Bäumen ganz oben und behält ihre Abteilung ausdrücklich. Ohne `<scope>` (oder mit
  `type="full"`) gilt die Datei als Gesamtstand; ältere Dateien lassen sich unverändert öffnen und das `formatVersion` bleibt 2
  (solange keine Angaben der Version 3 hinzukommen). `type` muss `full`, `partial` oder `carveout` sein, ein Teilstand braucht
  `rootId`. Die herausgeschnittenen Teil-XML-Dateien tragen weder `<scenarios>` noch `<perimeter>`, `<departures>` oder `<entity>`.
- **Übergangs-Export (carveout):** `<scope type="carveout" occupancyMode poolScope includeCutPositions/>` kennzeichnet die
  Datei aus „Gestrichene / Übergangs-Stellen exportieren (Neuer AG)“: `<istOrg/>` ist leer, `<sollOrg>` enthält die übertragenen
  Stellen, `<tom>` das Ziel-TOM (`istFte="0"`), `<meta>` Stichtag und Vermerke zum Übergangsmandat der Bank SE (nicht die Frist nach
  § 99 Abs. 3 BetrVG). `occupancyMode` ist `assigned`, `vacantWithSuggestion` oder `vacantClean`,
  `poolScope` ist `transferPool`, `allPools` oder `none`; beide sind nur Angaben zur Erzeugung. „XML öffnen“ lädt die Datei als
  neues Projekt, siehe [Übergangs-Export](#übergang-zum-neuen-arbeitgeber-besetzungsvorschläge-und-carve-out-export).
- **Prüfung beim Öffnen:** Eine leere oder ungültige Datei, ein falsches Wurzelelement, ein nicht unterstütztes
  `formatVersion` (unterstützt: 1 bis 3), ein fehlender Abschnitt `istOrg` oder `sollOrg`, ungültige Werte (z. B. Grade, Stellenanteil,
  negative FTE, TSA-Laufzeit außerhalb von 1 bis 1200 Monaten), ungültige Angaben der Version 3 (ein unbekannter `author`, `status`,
  `stage` oder `reason`, doppelte Kennungen von Szenarien oder Einheiten, ein `active` ohne zugehöriges Szenario, mehr als eine
  `entity`) und eine `DOCTYPE`- oder `ENTITY`-Deklaration (Schutz vor Entitätsbomben) führen zu einer
  Fehlermeldung; der bisherige Stand bleibt unverändert. Dateien ohne `meta`, `sollPool` oder `tom` lassen sich öffnen,
  die fehlenden Teile sind dann leer.
- Die Datei enthält Personaldaten. `.gitignore` schließt `BR-OrgBoard_*.xml` aus, siehe [Datenschutz](#datenschutz).

## Anpassen

| Was                                        | Wo                                                                      |
| ------------------------------------------ | ----------------------------------------------------------------------- |
| Standorte mit BR-Zuständigkeit (Wahlausschreiben 2026), Klarnamen | `BR_LOCATIONS`, `LOCATION_LABELS` in [betrvg.ts](./src/utils/betrvg.ts) |
| Standort der OBS (Saarbrücken)             | `OBS_LOCATION` in [betrvg.ts](./src/utils/betrvg.ts)                    |
| Weitere Schreibweisen von Standorten       | `LOCATION_SPELLINGS` in [betrvg.ts](./src/utils/betrvg.ts)              |
| Schwelle der Führungsspanne                | `MAX_DIRECT_REPORTS` in [betrvg.ts](./src/utils/betrvg.ts)              |
| Orientierungswert für Personalabbau        | `STAFF_REDUCTION_THRESHOLD` in [betrvg.ts](./src/utils/betrvg.ts)       |
| Erkennungsregeln                           | `analyzeDiff` in [betrvg.ts](./src/utils/betrvg.ts)                     |
| Zuordnung von Personen zwischen IST und SOLL | `matchPersons` in [betrvg.ts](./src/utils/betrvg.ts)                  |
| Mitarbeiter-Pools (Pool 1 / Pool 2): Entfernen, Zuweisen, Widerspruch, Besetzungsvorschlag, Hinweis zur Weiterbeschäftigung | [pool.ts](./src/utils/pool.ts), `checkContinuedEmployment` in [betrvg.ts](./src/utils/betrvg.ts) |
| Übergangs-Export für den neuen Arbeitgeber (Carve-out): Auswahl der Stellen und Personen, Besetzungsvarianten | [carveOut.ts](./src/utils/carveOut.ts) |
| CSV-Export für HR / Excel: Spalten (auch Perimeter, Reifegrad, TSA und Szenario), Format, Schutz gegen Formel-Injektion | [csvExport.ts](./src/utils/csvExport.ts) |
| Kennzeichnungen für vakante Stellen (deutsch, englisch, französisch) | `VACANCY_MARKER`, `FOREIGN_VACANCY_MARKER` in [occupancy.ts](./src/utils/occupancy.ts) |
| Spaltenüberschriften der Schnelleingabe (deutsch, englisch, französisch) | `HEADER_ALIASES` in [quickInput.ts](./src/utils/quickInput.ts)     |
| HR-Rücklauf (CSV „Alle Daten für HR“ als neuer SOLL-Stand) | `parseSollReturnInput` in [quickInput.ts](./src/utils/quickInput.ts), `replaceSoll` in [board.ts](./src/utils/board.ts) |
| Frist nach § 99 Abs. 3 BetrVG (Berechnung, Anzeige, Kopfzeile der Vorlage) | `calculateHearingDeadline` in [betrvg.ts](./src/utils/betrvg.ts), [hearing.ts](./src/utils/hearing.ts) |
| Beschlüsse zu den § 99-Maßnahmen (Schlüssel, Gründe Nr. 1 bis 6, Bereinigung) | [decisions.ts](./src/utils/decisions.ts), `SECTION_99_REASONS` in [betrvg.ts](./src/utils/betrvg.ts) |
| Tastenkürzel (Rückgängig, Wiederholen, Suche)  | [shortcuts.ts](./src/utils/shortcuts.ts)                              |
| Bank-Governance: Regeln, Schwellen, Fundstellen, Erkennungsmuster | [governanceCheck.ts](./src/utils/governanceCheck.ts); Texte in [areas/governance.ts](./src/i18n/areas/governance.ts) |
| Strukturrollen: Bezeichnungen, Erkennung aus dem Titel (auch englische und französische Titel), Führungsebenen | [structureRole.ts](./src/utils/structureRole.ts) |
| Regelungsabrede (OBS): Prüfung, Fundstellen und Texte | [governance.ts](./src/utils/governance.ts)             |
| Zustandswechsel von IST, SOLL, Pool, TOM und Beschlüssen (Rückgängig, Wiederholen, Abgleich von IST-Korrekturen), dazu Szenarien (anlegen, wechseln, ändern, löschen), Triage der Einheiten und Ausscheiden | [board.ts](./src/utils/board.ts) |
| TOM: Funktionsblöcke ableiten, FTE-Bilanz (einschließlich TSA), Überführung ins SOLL | [tom.ts](./src/utils/tom.ts); Texte in [areas/tomText.ts](./src/i18n/areas/tomText.ts) und [areas/tom.ts](./src/i18n/areas/tom.ts) |
| TSA: Standard-Laufzeit (`DEFAULT_TSA_MONTHS`, `MAX_TSA_INPUT_MONTHS`), Lebenszyklus (Monatszähler, Phasen, Verlauf), Auslaufwarnung; gemeinsame Felder der Dateiformate | [tsa.ts](./src/utils/tsa.ts), [tsaFields.ts](./src/utils/tsaFields.ts) |
| Kapazitäts- und Funktionsbilanz, bilaterale Gesamtauswertung | [reconciliation.ts](./src/utils/reconciliation.ts); Texte in [areas/balanceText.ts](./src/i18n/areas/balanceText.ts) |
| Personenbilanz: Erhaltungssatz, Zustände und Rangfolge, Zuordnungsmatrix, Gründe des Ausscheidens | [personBalance.ts](./src/utils/personBalance.ts); Texte in [areas/personText.ts](./src/i18n/areas/personText.ts) |
| Szenarien: Modell, Parameter, Kennzahlen, Vergleich Funktionsblock für Funktionsblock | [scenarios.ts](./src/utils/scenarios.ts); Texte in [areas/scenarioText.ts](./src/i18n/areas/scenarioText.ts), Oberfläche in [ScenarioBar.tsx](./src/components/ScenarioBar.tsx), [ScenarioComparePanel.tsx](./src/components/ScenarioComparePanel.tsx) und [areas/scenarioUi.ts](./src/i18n/areas/scenarioUi.ts) |
| Perimeter-Triage und Reifegrad: Vererbung, Zusammenfassung, „Perimeter in TOM übernehmen“ | [perimeter.ts](./src/utils/perimeter.ts); Texte in [areas/perimeterText.ts](./src/i18n/areas/perimeterText.ts) |
| Organisations-Explorer: Roll-up, Zeilen des Baumgitters, sichtbarer Ausschnitt | [orgExplorer.ts](./src/utils/orgExplorer.ts), [OrgExplorer.tsx](./src/components/OrgExplorer.tsx); Texte in [areas/explorer.ts](./src/i18n/areas/explorer.ts) |
| Übergangsmandat: Fristenwächter und Ampel (`MANDATE_MONTHS`, `MANDATE_YELLOW_DAYS`, `MANDATE_RED_DAYS`), Besitzstands-Radar, Ausschreibungs-Monitor, Aufforderungsschreiben, Day 1 / Day 100 | [mandate.ts](./src/utils/mandate.ts); Texte in [areas/mandateText.ts](./src/i18n/areas/mandateText.ts) |
| Zwei Gesellschaften: Ableitung der Käufer-Niederlassung, Datenstände für XML und CSV, Auswertung des Cockpits, Stichtag | [projectState.ts](./src/utils/projectState.ts) |
| Restrukturierungs-Cockpit: Reiter, Karten, Abschnitte, Umschalter der Gesellschaft | [RestructuringCockpit.tsx](./src/components/RestructuringCockpit.tsx) mit [BalanceCards.tsx](./src/components/BalanceCards.tsx), [TsaPanel.tsx](./src/components/TsaPanel.tsx), [ReconciliationMatrix.tsx](./src/components/ReconciliationMatrix.tsx), [DeparturesPanel.tsx](./src/components/DeparturesPanel.tsx), [MandatePanel.tsx](./src/components/MandatePanel.tsx), [BuyerPanel.tsx](./src/components/BuyerPanel.tsx) und [EntitySwitch.tsx](./src/components/EntitySwitch.tsx); Texte in [areas/cockpit.ts](./src/i18n/areas/cockpit.ts) |
| Stellenanteil (FTE): Rechnen, Eingabe, Anzeige | [fte.ts](./src/utils/fte.ts)                                        |
| Mehrere Personen je Stelle (n:1): Kapazität, Köpfe, Teilvakanz | [occupancy.ts](./src/utils/occupancy.ts)                |
| XML-Datei: Export, Import, Dateiname, Wahl der Version 2 oder 3 (`xmlFormatVersionFor`) | [xmlSerialization.ts](./src/utils/xmlSerialization.ts) |
| Teil-XML: Herausschneiden, Zerlegen nach Ebenen, Zusammenführen, Konfliktprüfung | [xmlMerge.ts](./src/utils/xmlMerge.ts)         |
| Große Organisationen: Suche, Filtermodi, Fokus-Pfad, Auf-/Zuklappen, erste Anzeige (`LARGE_TREE`, `INITIAL_TILES`) | [treeFilter.ts](./src/utils/treeFilter.ts) |
| Beispiele der Oberfläche (PWM, Musterfälle § 613a, Teilzeit und Teilbetriebsübergang & 36M-TSA) | [sampleData.ts](./src/sampleData.ts) |
| Formulierungen der Prüfhinweise (Deutsch, Englisch, Französisch) | [findingText.ts](./src/utils/findingText.ts), Texte in [areas/findings.ts](./src/i18n/areas/findings.ts) |
| Inhalt und Texte der Beschlussvorlage      | [meetingDocument.ts](./src/utils/meetingDocument.ts), gilt für alle Formate |
| Abschnitt „Bilanzen & TSA-Restrukturierung“ der Beschlussvorlage: Bausteine, Überschriften, Anlass | [cockpitDocument.ts](./src/utils/cockpitDocument.ts) |
| Gestaltung der Word-Datei                  | [wordExport.ts](./src/utils/wordExport.ts)                              |
| PowerPoint-Organigramm: Folien, Kopf- und Fußzeile, Summary, Pool-Folien | [pptxExport.ts](./src/utils/pptxExport.ts) |
| PowerPoint-Export: Dialog (Umfang, Sprachen), Dateiname mit Sprachkürzel, mehrere Downloads nacheinander | [PptxExportDialog.tsx](./src/components/PptxExportDialog.tsx), [pptxFileName.ts](./src/utils/pptxFileName.ts), [multiDownload.ts](./src/utils/multiDownload.ts) |
| Sprachen: Wörterbücher der Oberfläche (Deutsch, Englisch, Französisch) je Bereich, Umschalter, Merken der Sprache, Zahlen- und Datumsformat | [src/i18n/](./src/i18n) (`de.ts`, `en.ts`, `fr.ts`, Bereiche in [areas/](./src/i18n/areas), [storage.ts](./src/i18n/storage.ts), [format.ts](./src/i18n/format.ts)), [LanguageSwitch.tsx](./src/components/LanguageSwitch.tsx) |
| PowerPoint-Folientexte in drei Sprachen: Überschriften, Legende, Badges; Management Summary und TOM-Bilanz | [src/i18n/pptx/](./src/i18n/pptx), [pptxContent.ts](./src/utils/pptxContent.ts) |
| PowerPoint: Inhalt, Farben und Legende der Kacheln | [pptxTiles.ts](./src/utils/pptxTiles.ts), Rangfolge `TILE_PRIORITY` in [findingText.ts](./src/utils/findingText.ts) |
| PowerPoint: Anordnung (Zeilen, Stapel, Übersicht und Detail-Folien) | [orgLayout.ts](./src/utils/orgLayout.ts)                |
| PowerPoint: Textbreiten und Kürzen          | [textMetrics.ts](./src/utils/textMetrics.ts), weitere Schriften über `FONT_WIDTH_FACTORS` |
| PowerPoint-Design aus einer Vorlage: Lesen (Schrift, Farben, sicherer Bereich) und Profil-Datei | [pptxTheme.ts](./src/utils/pptxTheme.ts), [zipRead.ts](./src/utils/zipRead.ts) |
| PowerPoint-Design: Farbpalette, Seitenaufteilung, Kachelhöhe, Wahl der Schrift | [pptxStyle.ts](./src/utils/pptxStyle.ts)                                |
| PowerPoint-Design: Dialog und gemerktes Profil | [PptxDesignDialog.tsx](./src/components/PptxDesignDialog.tsx), [pptxDesignStore.ts](./src/utils/pptxDesignStore.ts) |
| Gestaltung von Vorschau und Druck          | `.br-document` in [index.css](./src/index.css)                          |
| Gestaltung der E-Mail                      | `EMAIL_STYLES` in [markdownHtml.ts](./src/utils/markdownHtml.ts)        |
| Aufbau der Markdown-Datei                  | [markdownExport.ts](./src/utils/markdownExport.ts)                      |

## Datenschutz

Die App verarbeitet alle Daten ausschließlich im Browser, lokal gestartet ebenso wie über GitHub Pages.
Vom Server kommen nur die Programmdateien; Organisationsdaten werden weder übertragen noch im Browser
gespeichert. Der Arbeitsstand existiert nur bis zum Schließen der Seite und in exportierten Dateien.
Im Browser gemerkt werden nur zwei Einstellungen ohne Organisationsdaten: die gewählte Sprache der Oberfläche (das Kürzel „de“,
„en“ oder „fr“, Schlüssel `br-orgboard:locale` im `localStorage`) und, nur auf ausdrücklichen Wunsch, das bereinigte
PowerPoint-Design-Profil (siehe unten).
Beim Aufruf über GitHub Pages protokolliert GitHub die IP-Adresse des Aufrufs.

Exportierte Vorlagen und HR-Exporte enthalten Personaldaten, in jedem Format:

- **Nicht in dieses Repository:** Sobald es auf GitHub liegt, wären die Dateien dort einsehbar. `.gitignore`
  schließt deshalb `BR-Vorlage_*` (Markdown, Word, Outlook-Entwurf, PDF), `BR-OrgBoard_*.xml` (XML-Datenstand, auch die
  Käufer-XML), `BR-OrgChart_*.pptx` (PowerPoint-Organigramm) und `*.csv` aus. Umbenannte Dateien erfasst diese Regel nicht.
- **Personalnummern:** Sie sind personenbezogene Kennungen. Die Markdown- und die XML-Datei enthalten sie im Datenstand
  (Frontmatter, auch im Mitarbeiter-Pool `soll_pool` und in Besetzungsvorschlägen, die XML-Datei auch beim Ausscheiden und in der
  Käufer-Niederlassung); die App zeigt sie an den Kacheln und in
  Tooltips an. Die PowerPoint-Folien zeigen den Namen, eine Personalnummer nur, wenn kein Name erfasst ist. Auf Wunsch lassen
  sich Namen weglassen und nur Personalnummern verwenden.
- **Beschlüsse:** Die Beschlüsse zu den § 99-Maßnahmen samt Anmerkungen stehen in der Vorlage und im Datenstand (`beschluesse`
  bzw. `<decisions>`); ihr Schlüssel enthält den Namen der betroffenen Person (klein geschrieben). Anmerkungen daher knapp und
  sachlich halten. Ein Fokus-Ausschnitt trägt nur die Beschlüsse zu seinen eigenen Maßnahmen, Teil-XML und Übergangs-Export keine.
- **Restrukturierungs-Cockpit:** Die XML-Datei des Projekts enthält zusätzlich die Käufer-Niederlassung mit allen Namen und
  Personalnummern, die Szenarien samt TOM, die Triage der Einheiten und das **Ausscheiden** mit Name, Personalnummer, bisheriger
  Stelle, Grund (Rente, Altersteilzeit, Aufhebungsvertrag, Eigenkündigung) und Anmerkung. Grund und Anmerkung sind besonders
  sensible Personaldaten: nur erfassen, was für die Personenbilanz nötig ist, und Anmerkungen (z. B. das Austrittsdatum) knapp und
  sachlich halten. Der Cockpit-Abschnitt der Beschlussvorlage nennt Personen mit Namen (verlorene und doppelt zugeordnete Köpfe, der
  Besitzstand mit Personalnummer); das Aufforderungsschreiben nach § 93 BetrVG nennt nur Stellen, keine Personen. Auch die
  Käufer-XML aus dem Cockpit enthält Namen, Personalnummern und Arbeitszeitanteile. Weitergeben wie die übrigen Dateien: nur auf einer
  datenschutzrechtlichen Grundlage und an berechtigte Stellen.
- **Übergangs-Export und CSV:** Die Datei für den neuen Arbeitgeber (`BR-OrgBoard_Uebergang_*.xml`) und die CSV-Dateien
  enthalten Namen, Personalnummern und Arbeitszeitanteile. Sie nur auf einer datenschutzrechtlichen Grundlage (z. B. dem
  Betriebsübergang nach § 613a BGB bzw. der Beteiligung des Betriebsrats) und an berechtigte Stellen weitergeben; die Variante
  „Nur unbesetzte Planstellen“ enthält keine Namen.
- **PowerPoint:** Die Folien nennen Namen, Stellen, Grades und Teilzeitanteile, auch der Personen im Pool; die Dateieigenschaften
  enthalten nur den Titel des Vorhabens. Wie bei Word vor dem Weitergeben prüfen, wer die Datei sehen darf.
- **PowerPoint-Vorlagen und Design-Profil:** Eine Firmenvorlage ist vertraulich. Die App liest sie nur lokal und nur die Foliengröße,
  die Schriften und Farben des Themes, Layout-Namen und die Lage von Platzhaltern (nie Bilder, Folientexte, Dokumenteigenschaften,
  `docMetadata` und `customXml`), verändert und speichert sie nicht und überträgt nichts. Das daraus abgeleitete Profil
  (`BR-Design_lokal.json`, auf Wunsch im lokalen Speicher des Browsers) enthält Schriftnamen, Farbwerte, Maße und Layout-Namen der
  Vorlage: Es gehört, wie die Vorlage, nicht in dieses Repository (`.gitignore`: `*.potx`, `*.potm`, `*.thmx`, `BR-Design_*.json`).
  Auf einem fremden oder gemeinsam genutzten Rechner „Im Browser merken“ nicht setzen bzw. „Standardentwurf (Profil zurücksetzen)“
  wählen.
- **Ablage:** nur dort speichern, wo Personaldaten liegen dürfen. Liegt der Zielordner in einem Cloud-Sync
  (z. B. OneDrive), werden die Dateien dorthin übertragen.
- **E-Mail:** Outlook-Entwurf und kopierte Mail enthalten die vollständige Vorlage mit Namen. Nur an
  Empfänger senden, die diese Daten sehen dürfen. Die Zwischenablage behält den Inhalt, bis etwas anderes
  kopiert wird.
- **Andere Geräte:** Wer die gehostete App auf einem anderen Rechner nutzt, verarbeitet die Daten in dessen
  Browser und speichert Exporte in dessen Download-Ordner.
- **Interne Regelwerke:** Die Bank-Governance-Prüfung gibt Regeln der bankinternen Kompetenzordnung in kurzen
  Paraphrasen wieder (gesammelt in [governanceCheck.ts](./src/utils/governanceCheck.ts), die Erläuterungen der
  Strukturrollen in [structureRole.ts](./src/utils/structureRole.ts)). Als Fundstelle stehen nur
  Ziffer und Absatz; Klarname der Bank, Dokumentnummer, Version, Stand und Seitenzahlen des internen Dokuments gehören
  nicht in dieses Repository. Auch die Paraphrasen bleiben interne Inhalte: Vor einer Veröffentlichung klären, ob sie
  öffentlich sein dürfen, andernfalls die Datei entfernen oder allgemein halten.
- **Konzern-Regelungsabrede und Wahlausschreiben:** Die Prüfung der Konzern-Regelungsabrede (Texte in
  [governance.ts](./src/utils/governance.ts), Warnkasten in [meetingDocument.ts](./src/utils/meetingDocument.ts))
  verzichtet auf Klarnamen der Gesellschaften und auf den vollen Vertragstitel. Sie nennt nur „Bank SE“,
  „Service-Gesellschaft (OBS)“, die Kurzbezeichnung der Regelungsabrede und die Ziffern 1 a) und 1 b). Die
  Standortliste in [betrvg.ts](./src/utils/betrvg.ts) folgt dem Wahlausschreiben 2026. Auch diese Angaben können
  intern sein: Vor einer Veröffentlichung klären, ob sie in ein öffentliches Repository und auf die öffentliche Seite
  gehören, und keine weiteren Inhalte des Vertrags übernehmen.
