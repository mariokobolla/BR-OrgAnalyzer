# BR-OrgBoard

Web-App für den Betriebsrat, die vollständig im Browser läuft: IST- und SOLL-Organisation gegenüberstellen,
mitbestimmungsrelevante Änderungen nach BetrVG sofort erkennen und daraus eine Beschlussvorlage erzeugen –
zum Drucken, als PDF, als Word-Datei, als Outlook-Mail oder als Markdown-Datei.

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

## Hosting auf GitHub Pages

Bei jedem Push auf den Branch `main` baut der Workflow [deploy.yml](./.github/workflows/deploy.yml) die App
und veröffentlicht den Inhalt von `dist/` auf GitHub Pages.

Einmalig einrichten: im GitHub-Repository unter **Settings → Pages → Build and deployment** als **Source**
den Eintrag **GitHub Actions** wählen. Die App ist danach unter
`https://<benutzername>.github.io/<repository>/` erreichbar.

Die Seite ist öffentlich erreichbar. Im kostenlosen GitHub-Tarif muss auch das Repository öffentlich sein;
Quelltext und Beispieldaten sind dann für alle einsehbar.

## Arbeitsablauf

1. **IST erfassen:** Stellen per Schnelleingabe, CSV-Datei oder Excel-Zwischenablage einlesen und „Als IST-Zustand
   laden“ wählen – oder mit „Leere Organisation beginnen“ die Kacheln im IST-Baum selbst anlegen, bearbeiten und per
   Drag & Drop ordnen. Der SOLL-Baum startet als Kopie und folgt dem IST, solange dort nichts geplant ist.
2. **IST korrigieren:** Eine spätere Korrektur im IST wird im SOLL nachgeführt, soweit die Angabe dort noch dem alten
   IST entspricht. Geplante Änderungen bleiben erhalten; es entstehen keine Scheinbefunde. „IST nach SOLL übertragen“
   verwirft die Planung und setzt das SOLL wieder auf das IST.
3. **SOLL nachbauen:** Kacheln im SOLL-Baum per Drag & Drop umhängen, Grade über das Auswahlfeld ändern,
   Stellen ergänzen, bearbeiten oder entfernen und vakante Stellen mit einer vorhandenen Person
   [besetzen](#vakante-stelle-mit-einer-vorhandenen-person-besetzen). Jede Änderung wird sofort markiert.
   „Rückgängig“ gilt für IST und SOLL.
4. **Sichern:** „Markdown (.md)“ lädt die Beschlussvorlage samt Datenstand herunter (Download-Ordner des
   Browsers). Für die revisionssichere Ablage die Datei in ein eigenes, nicht öffentliches Git-Repository
   legen und committen – nicht in dieses.
5. **Weitergeben:** die Vorlage drucken, als PDF oder Word-Datei ausgeben oder per Outlook verschicken,
   siehe [Exportformate](#exportformate).
6. **Wieder öffnen:** „Vorlage öffnen (.md)“ stellt IST, SOLL und Sitzungsdaten aus der Markdown-Datei wieder her.
7. **Folgesitzung:** „SOLL als neues IST übernehmen“ macht den beschlossenen Stand zur Ausgangslage. Die Befunde
   beginnen von vorn, und Fälle aus der vorigen Sitzung tauchen nicht erneut auf.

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
  Suche und Liste auswählen (auch per Tastatur oder Touch) und dieselbe Frage zur bisherigen Stelle beantworten.

Beim Besetzen wechseln Name, Personalnummer und Status intern/extern auf die vakante Stelle. Titel, Grade, Abteilung,
Standort und Führungskraft der Stelle bleiben, denn das ist die ausgeschriebene Stelle. Die Meldung nach dem Besetzen
nennt, was erkannt wurde, z. B. „P012 mit Emil Probe [b10003] besetzt (§ 99 Versetzung, Höhergruppierung G9 → G11
erkannt). P005 wird zur Nachbesetzung vakant (Ausschreibung § 93 prüfen).“ Ein Drop auf eine besetzte Kachel
unterstellt weiterhin direkt.

## Exportformate

Alle Formate zeigen dieselbe Beschlussvorlage und entstehen im Browser.

| Schaltfläche                | Ergebnis                                                                                        | Gedacht für                           |
| --------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------- |
| Druckvorschau / PDF         | Vorschau mit „Drucken / Als PDF speichern“: DIN A4, 2 cm Rand, Schreiblinien für Notizen        | Sitzungsunterlage auf Papier oder PDF |
| Word (.docx)                | Word-Datei mit Kopfzeile („Seite X von Y“), Tabellen und anklickbaren Kontrollkästchen          | Beschlussfassung und Protokoll        |
| Outlook → Entwurf (.eml)    | E-Mail-Entwurf mit Betreff und formatierter Vorlage; ein Doppelklick öffnet ihn im Mailprogramm | Einladung an das Gremium              |
| Outlook → Als Mail kopieren | Formatierte Vorlage in der Zwischenablage, mit Strg+V in eine geöffnete Nachricht einfügen      | Antwort oder vorhandene Nachricht     |
| Markdown (.md)              | Vorlage mit vollständigem Datenstand                                                            | Ablage in Git, späteres Bearbeiten    |

- **Nur die Markdown-Datei lässt sich wieder öffnen.** Die anderen Formate sind Ausgaben. Solange der
  aktuelle Stand nicht als Markdown gesichert ist, warnt der Browser beim Schließen der Seite.
- **PDF:** im Druckdialog als Ziel „Als PDF speichern“ wählen. Der vorgeschlagene Dateiname entspricht dem
  der anderen Exporte.
- **Outlook-Entwurf:** Die Datei ist als ungesendet gekennzeichnet (`X-Unsent: 1`). Das klassische Outlook
  für Windows öffnet solche Dateien als neue, bearbeitbare Nachricht. Zeigt ein anderes Mailprogramm sie nur
  zum Lesen an, stattdessen „Als Mail kopieren“ verwenden.
- **Als Mail kopieren** braucht die Erlaubnis des Browsers, in die Zwischenablage zu schreiben.

## Format der Schnelleingabe

Eine Stelle je Zeile, Spalten getrennt durch Semikolon, Tabulator oder Komma:

```text
ID; Name; Titel; Standort; Grade; Abteilung; INT/EXT; Manager-ID; Personalnummer
```

```text
P001; Dr. Anna Beispiel; Bereichsleitung PWM; FRA; 14; COO PWM; ; ; b10001
  P002; Bernd Muster; Head of Ordering; FRA; 12; Ordering
    P003; vakant; Sachbearbeiter/in Ordering; FRA; 9
```

- **Pflicht** sind ID und Standort; alle übrigen Spalten dürfen leer bleiben.
- **Stelle und Person:** Die ID kennzeichnet die Planstelle, die Personalnummer (z. B. `b10003`) die Person. Sie ist
  optional, muss aber eindeutig sein, und ordnet die Person im Vergleich auch dann zu, wenn sie die Stelle wechselt.
- **Unterstellung:** Einrückung mit Leerzeichen oder die Spalte Manager-ID. Dort steht die ID der Stelle der
  Führungskraft oder – bei Excel-Exporten – ihre Personalnummer.
- **Vakante Stelle:** Name und Personalnummer leer oder Name `vakant` / `N.N.` (gilt auch im Bearbeiten-Dialog).
  Eine Personalnummer allein belegt die Stelle (z. B. bei anonymisierten Namen).
- **Abteilung:** nur dort angeben, wo eine Einheit beginnt. Unterstellte Stellen erben sie.
- **INT/EXT:** Standard ist intern; der Standort `EXT` gilt als extern.
- **Kopfzeile:** Enthält die erste Zeile eine Spalte `ID` oder `Personalnummer`, ist die Spaltenreihenfolge frei
  (z. B. `Name;ID;Standort;Vorgesetzter`). Als Personalnummer erkannt werden u. a. `Personalnummer`, `PersNr`,
  `EmployeeID` und `User`. Fehlt die Spalte `ID`, vergibt die App die Stellen-IDs `P001`, `P002` … selbst.
- **Excel:** Zeilen samt Kopfzeile kopieren (Strg+C) und im Eingabefeld einfügen (Strg+V); Tabulatoren trennen die
  Spalten.

## Was erkannt wird

Stellen werden über ihre ID zugeordnet, Personen über die Personalnummer, ersatzweise über den Namen (ohne
Beachtung von Groß-/Kleinschreibung und Leerzeichen), zuletzt über die Stelle. Gleicher Name mit anderer
Personalnummer gilt als andere Person; ein Name, der mehrfach vorkommt, wird nur über die Stelle zugeordnet. Die
Zuständigkeit des Betriebsrats ergibt sich aus dem Standort (`FRA`, `DUS`, `SBR`); maßgeblich ist der alte oder der
neue Standort.

| Prüfpunkt                       | Auslöser                                                           | Vorlage     |
| ------------------------------- | ------------------------------------------------------------------ | ----------- |
| Versetzung (§ 99 BetrVG)        | Wechsel von Führungskraft, Abteilung oder Standort; Wechsel der Person auf eine andere Stelle | Abschnitt 2 |
| Höher- / Rückgruppierung (§ 99) | Grade im SOLL höher bzw. niedriger als im IST (bei Stellenwechsel: als auf der bisherigen Stelle) | Abschnitt 2 |
| Einstellung / Zugang (§ 99)     | Person ist im IST nirgends geführt                                 | Abschnitt 2 |
| Neue / unbesetzte Stelle (§ 93) | Vakante Stelle neu, frei geworden oder verändert                   | Abschnitt 3 |
| Kritische Führungsspanne        | Mehr als 8 direkte Mitarbeitende                                   | Abschnitt 4 |
| Wegfall, geänderte Stelle       | Stelle oder Besetzung entfällt; Stellenbezeichnung oder Status neu | Abschnitt 5 |

Änderungen außerhalb der BR-Zuständigkeit erscheinen grau gestrichelt und in der Vorlage nur zur Information.

Die Ergebnisse sind Prüfhinweise aus einem Strukturvergleich. Ob im Einzelfall tatsächlich eine Versetzung
im Sinne des § 95 Abs. 3 BetrVG vorliegt, muss der Betriebsrat rechtlich würdigen.

## Aufbau der Markdown-Datei

- **YAML-Frontmatter:** Sitzungsdaten, Kennzahlen, die Liste der Prüfpunkte (`stellen_diff`) sowie der
  vollständige IST- und SOLL-Stand mit einer Zeile je Stelle. Dadurch bleibt der Verlauf in Git gut lesbar.
  Die Personalnummer steht als optionales Feld `personalnummer` in der Zeile der Stelle und fehlt, wenn keine
  gepflegt ist; ältere Dateien ohne dieses Feld lassen sich unverändert öffnen.
- **Beschlussvorlage:** Management Summary, Tabelle der zustimmungspflichtigen Maßnahmen mit Feldern für die
  Beschlussfassung, Prüfung der internen Ausschreibung, Führungsspannen, weitere Hinweise, der SOLL-Baum als
  Textgrafik und ein Abschnitt für Sitzungsnotizen.

## Anpassen

| Was                                        | Wo                                                                      |
| ------------------------------------------ | ----------------------------------------------------------------------- |
| Standorte mit BR-Zuständigkeit, Klarnamen  | `BR_LOCATIONS`, `LOCATION_LABELS` in [betrvg.ts](./src/utils/betrvg.ts) |
| Schwelle der Führungsspanne                | `MAX_DIRECT_REPORTS` in [betrvg.ts](./src/utils/betrvg.ts)              |
| Erkennungsregeln                           | `analyzeDiff` in [betrvg.ts](./src/utils/betrvg.ts)                     |
| Zuordnung von Personen zwischen IST und SOLL | `matchPersons` in [betrvg.ts](./src/utils/betrvg.ts)                  |
| Kennzeichnungen für vakante Stellen        | `VACANCY_MARKER` in [betrvg.ts](./src/utils/betrvg.ts)                  |
| Zustandswechsel von IST und SOLL (Rückgängig, Abgleich von IST-Korrekturen) | [board.ts](./src/utils/board.ts) |
| Formulierungen der Prüfhinweise            | [findingText.ts](./src/utils/findingText.ts)                            |
| Inhalt und Texte der Beschlussvorlage      | [meetingDocument.ts](./src/utils/meetingDocument.ts), gilt für alle Formate |
| Gestaltung der Word-Datei                  | [wordExport.ts](./src/utils/wordExport.ts)                              |
| Gestaltung von Vorschau und Druck          | `.br-document` in [index.css](./src/index.css)                          |
| Gestaltung der E-Mail                      | `EMAIL_STYLES` in [markdownHtml.ts](./src/utils/markdownHtml.ts)        |
| Aufbau der Markdown-Datei                  | [markdownExport.ts](./src/utils/markdownExport.ts)                      |

## Datenschutz

Die App verarbeitet alle Daten ausschließlich im Browser, lokal gestartet ebenso wie über GitHub Pages.
Vom Server kommen nur die Programmdateien; Organisationsdaten werden weder übertragen noch im Browser
gespeichert. Der Arbeitsstand existiert nur bis zum Schließen der Seite und in exportierten Dateien.
Beim Aufruf über GitHub Pages protokolliert GitHub die IP-Adresse des Aufrufs.

Exportierte Vorlagen und HR-Exporte enthalten Personaldaten, in jedem Format:

- **Nicht in dieses Repository:** Sobald es auf GitHub liegt, wären die Dateien dort einsehbar. `.gitignore`
  schließt deshalb `BR-Vorlage_*` (Markdown, Word, Outlook-Entwurf, PDF) und `*.csv` aus. Umbenannte Dateien
  erfasst diese Regel nicht.
- **Personalnummern:** Sie sind personenbezogene Kennungen. Die Markdown-Datei enthält sie im Datenstand
  (Frontmatter); die App zeigt sie an den Kacheln und in Tooltips an. Auf Wunsch lassen sich Namen weglassen und
  nur Personalnummern verwenden.
- **Ablage:** nur dort speichern, wo Personaldaten liegen dürfen. Liegt der Zielordner in einem Cloud-Sync
  (z. B. OneDrive), werden die Dateien dorthin übertragen.
- **E-Mail:** Outlook-Entwurf und kopierte Mail enthalten die vollständige Vorlage mit Namen. Nur an
  Empfänger senden, die diese Daten sehen dürfen. Die Zwischenablage behält den Inhalt, bis etwas anderes
  kopiert wird.
- **Andere Geräte:** Wer die gehostete App auf einem anderen Rechner nutzt, verarbeitet die Daten in dessen
  Browser und speichert Exporte in dessen Download-Ordner.
