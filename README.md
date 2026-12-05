# BR-OrgBoard

Web-App für den Betriebsrat, die vollständig im Browser läuft: IST- und SOLL-Organisation gegenüberstellen,
mitbestimmungsrelevante Änderungen nach BetrVG sofort erkennen und daraus eine Beschlussvorlage als
Markdown-Datei erzeugen.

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

1. **IST laden:** Stellen per Schnelleingabe erfassen oder eine CSV-Datei einlesen und „Als IST-Zustand laden“
   wählen. Der SOLL-Baum startet als Kopie.
2. **SOLL nachbauen:** Kacheln im SOLL-Baum per Drag & Drop umhängen, Grade über das Auswahlfeld ändern,
   Stellen ergänzen, bearbeiten oder entfernen. Jede Änderung wird sofort markiert.
3. **Exportieren:** „Markdown für Sitzung generieren“ lädt die Beschlussvorlage als `.md`-Datei herunter
   (Download-Ordner des Browsers). Für die revisionssichere Ablage die Datei in ein eigenes, nicht öffentliches
   Git-Repository legen und committen – nicht in dieses.
4. **Wieder öffnen:** „Vorlage öffnen (.md)“ stellt IST, SOLL und Sitzungsdaten aus der Datei wieder her.

## Format der Schnelleingabe

Eine Stelle je Zeile, Spalten getrennt durch Semikolon, Tabulator oder Komma:

```text
ID; Name; Titel; Standort; Grade; Abteilung; INT/EXT; Manager-ID
```

```text
P001; Dr. Anna Beispiel; Bereichsleitung PWM; FRA; 14; COO PWM
  P002; Bernd Muster; Head of Ordering; FRA; 12; Ordering
    P003; vakant; Sachbearbeiter/in Ordering; FRA; 9
```

- **Pflicht** sind ID und Standort; alle übrigen Spalten dürfen leer bleiben.
- **Unterstellung:** Einrückung mit Leerzeichen oder die Spalte Manager-ID.
- **Vakante Stelle:** Name leer oder `vakant` / `N.N.`.
- **Abteilung:** nur dort angeben, wo eine Einheit beginnt. Unterstellte Stellen erben sie.
- **INT/EXT:** Standard ist intern; der Standort `EXT` gilt als extern.
- **Kopfzeile:** Enthält die erste Zeile eine Spalte `ID`, ist die Spaltenreihenfolge frei
  (z. B. `Name;ID;Standort;Vorgesetzter`).

## Was erkannt wird

Stellen werden über ihre ID zugeordnet. Die Zuständigkeit des Betriebsrats ergibt sich aus dem Standort
(`FRA`, `DUS`, `SBR`); maßgeblich ist der alte oder der neue Standort.

| Prüfpunkt                       | Auslöser                                                           | Vorlage     |
| ------------------------------- | ------------------------------------------------------------------ | ----------- |
| Versetzung (§ 99 BetrVG)        | Wechsel von Führungskraft, Abteilung oder Standort                 | Abschnitt 2 |
| Höher- / Rückgruppierung (§ 99) | Grade im SOLL höher bzw. niedriger als im IST                      | Abschnitt 2 |
| Einstellung / Zugang (§ 99)     | Person ist im IST nicht auf der Stelle geführt                     | Abschnitt 2 |
| Neue / unbesetzte Stelle (§ 93) | Vakante Stelle neu, frei geworden oder verändert                   | Abschnitt 3 |
| Kritische Führungsspanne        | Mehr als 8 direkte Mitarbeitende                                   | Abschnitt 4 |
| Wegfall, geänderte Stelle       | Stelle oder Besetzung entfällt; Stellenbezeichnung oder Status neu | Abschnitt 5 |

Änderungen außerhalb der BR-Zuständigkeit erscheinen grau gestrichelt und in der Vorlage nur zur Information.

Die Ergebnisse sind Prüfhinweise aus einem Strukturvergleich. Ob im Einzelfall tatsächlich eine Versetzung
im Sinne des § 95 Abs. 3 BetrVG vorliegt, muss der Betriebsrat rechtlich würdigen.

## Aufbau der exportierten Datei

- **YAML-Frontmatter:** Sitzungsdaten, Kennzahlen, die Liste der Prüfpunkte (`stellen_diff`) sowie der
  vollständige IST- und SOLL-Stand mit einer Zeile je Stelle. Dadurch bleibt der Verlauf in Git gut lesbar.
- **Beschlussvorlage:** Management Summary, Tabelle der zustimmungspflichtigen Maßnahmen mit Feldern für die
  Beschlussfassung, Prüfung der internen Ausschreibung, Führungsspannen, weitere Hinweise, der SOLL-Baum als
  Textgrafik und ein Abschnitt für Sitzungsnotizen.

## Anpassen

| Was                                        | Wo                                                                   |
| ------------------------------------------ | -------------------------------------------------------------------- |
| Standorte mit BR-Zuständigkeit, Klarnamen  | `BR_LOCATIONS`, `LOCATION_LABELS` in [betrvg.ts](./src/utils/betrvg.ts) |
| Schwelle der Führungsspanne                | `MAX_DIRECT_REPORTS` in [betrvg.ts](./src/utils/betrvg.ts)           |
| Erkennungsregeln                           | `analyzeDiff` in [betrvg.ts](./src/utils/betrvg.ts)                  |
| Formulierungen der Prüfhinweise            | [findingText.ts](./src/utils/findingText.ts)                         |
| Aufbau der Beschlussvorlage                | [markdownExport.ts](./src/utils/markdownExport.ts)                   |

## Datenschutz

Die App verarbeitet alle Daten ausschließlich im Browser, lokal gestartet ebenso wie über GitHub Pages.
Vom Server kommen nur die Programmdateien; Organisationsdaten werden weder übertragen noch im Browser
gespeichert. Der Arbeitsstand existiert nur bis zum Schließen der Seite und in exportierten Dateien.
Beim Aufruf über GitHub Pages protokolliert GitHub die IP-Adresse des Aufrufs.

Exportierte Vorlagen und HR-Exporte enthalten Personaldaten:

- **Nicht in dieses Repository:** Sobald es auf GitHub liegt, wären die Dateien dort einsehbar. `.gitignore`
  schließt deshalb `BR-Vorlage_*.md` und `*.csv` aus. Umbenannte Dateien erfasst diese Regel nicht.
- **Ablage:** nur dort speichern, wo Personaldaten liegen dürfen. Liegt der Zielordner in einem Cloud-Sync
  (z. B. OneDrive), werden die Dateien dorthin übertragen.
- **Andere Geräte:** Wer die gehostete App auf einem anderen Rechner nutzt, verarbeitet die Daten in dessen
  Browser und speichert Exporte in dessen Download-Ordner.
