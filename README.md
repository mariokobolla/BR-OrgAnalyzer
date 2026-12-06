# BR-OrgBoard

Web-App für den Betriebsrat, die vollständig im Browser läuft: IST- und SOLL-Organisation gegenüberstellen,
mitbestimmungsrelevante Änderungen nach BetrVG sofort erkennen und daraus eine Beschlussvorlage erzeugen –
zum Drucken, als PDF, als Word-Datei, als Outlook-Mail oder als Markdown-Datei. Für größere Vorhaben wie einen
Teilbetriebsübergang plant der zweite Reiter, der [TOM-Designer](#größere-vorhaben-planen-tom-designer-fte), das SOLL
in FTE je Funktionsblock.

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
   „Rückgängig“ gilt für IST, SOLL und Pool.
4. **Sichern:** „Markdown (.md)“ lädt die Beschlussvorlage samt Datenstand herunter (Download-Ordner des
   Browsers); „XML speichern (.xml)“ sichert denselben Datenstand ohne Vorlagentext als
   [XML-Datei](#aufbau-der-xml-datei). Für die revisionssichere Ablage die Datei in ein eigenes, nicht öffentliches
   Git-Repository legen und committen – nicht in dieses.
5. **Weitergeben:** die Vorlage drucken, als PDF oder Word-Datei ausgeben oder per Outlook verschicken,
   siehe [Exportformate](#exportformate).
6. **Wieder öffnen:** „Vorlage öffnen (.md)“ oder „XML öffnen (.xml)“ stellt IST, SOLL, Pool, TOM und Sitzungsdaten
   aus der Datei wieder her.
7. **Folgesitzung:** „SOLL als neues IST übernehmen“ macht den beschlossenen Stand zur Ausgangslage. Die Befunde
   beginnen von vorn, und Fälle aus der vorigen Sitzung tauchen nicht erneut auf. Eine Ausnahme ist der
   Mitarbeiter-Pool: Wer ohne Planstelle ist, bleibt ein ungeklärter Fall und im Pool, bis er eine Stelle erhält oder als
   ausgeschieden entfernt wird.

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

Beim Besetzen wechseln Name, Personalnummer und Status intern/extern auf die vakante Stelle. Titel, Strukturrolle,
Grade, Abteilung, Standort und Führungskraft der Stelle bleiben, denn das ist die ausgeschriebene Stelle. Die Meldung
nach dem Besetzen nennt, was erkannt wurde, z. B. „P012 mit Emil Probe [b10003] besetzt (§ 99 Versetzung,
Höhergruppierung G9 → G11 erkannt). P005 wird zur Nachbesetzung vakant (Ausschreibung § 93 prüfen).“ Ein Drop auf eine
besetzte Kachel unterstellt weiterhin direkt.

### Stelle und Person trennen: Mitarbeiter-Pool

Stelle und Person sind getrennt: Die ID kennzeichnet die Planstelle, die Person kommt über Namen und Personalnummer
hinzu. Wer im SOLL keine Stelle mehr hat, liegt im **Mitarbeiter-Pool (ohne Stelle / Verbleib ungeklärt)** unter dem
SOLL-Baum. Der Bereich erscheint, sobald Personen im Pool liegen oder eine besetzte Kachel gezogen wird.

**Besetzte Stelle entfernen:** Der Papierkorb an einer besetzten SOLL-Kachel fragt nach (vakante Kacheln werden wie
bisher direkt entfernt):

- *Nur Person von Stelle lösen (Stelle wird vakant):* Die Kachel bleibt als Vakanz im Baum (Ausschreibung § 93), die
  Person wandert in den Pool. Dasselbe geschieht, wenn eine besetzte Kachel direkt auf den Pool gezogen wird.
- *Stelle streichen, Person in den Pool verschieben:* Die Kachel wird gelöscht, ihre Unterstellten rücken auf, die
  Person wandert in den Pool.
- *Stelle und Person komplett entfernen (z. B. Austritt/Rente):* wie bisheriges Löschen, ohne Pool.

**Person im Pool:** Jede Person erscheint als Kachel mit Name, `[Personalnummer]` und bisheriger Stelle (ID,
Bezeichnung, Grade, Standort, Abteilung als Momentaufnahme aus dem IST, sonst aus dem SOLL). Bei Teilzeit steht der
Stellenanteil dabei; Personen mit vorgesehenem Übergang tragen das Kennzeichen „Übergang § 613a“ (siehe
[TOM-Designer](#größere-vorhaben-planen-tom-designer-fte)). Jede Person lässt sich
- per **Drag & Drop** auf eine vakante SOLL-Stelle ziehen (die Vakanzen zeigen sich dabei grün gestrichelt),
- per **„Stelle zuweisen“** einer Vakanz zuweisen (Liste mit Suche; die bisherige Stelle steht vorn) – auch per Tastatur
  oder Touch,
- per **„Als ausgeschieden entfernen“** aus dem Pool nehmen; das ist dann ein gewöhnlicher Wegfall.

Beim Besetzen wechseln Name, Personalnummer und Status auf die Vakanz; Titel, Grade, Abteilung, Standort und
Führungskraft der Stelle bleiben. Trägt jemand den Namen einer Person aus dem Pool von Hand in eine Vakanz ein, verlässt
sie den Pool automatisch. Die Meldung nach dem Besetzen nennt, was erkannt wurde, z. B. „P012 mit Emil Probe [b10003] aus
dem Pool besetzt (§ 99 Versetzung, Höhergruppierung G9 → G11 erkannt). Im Mitarbeiter-Pool liegt noch 1 Person.“

**Auswertung:** Jede Person im Pool ist eine offene Verbleibsanfrage (`VERBLEIB_POOL`, „Person ohne Planstelle /
Verbleib ungeklärt“) und zählt beim [Schwellenwert nach § 111 BetrVG](#personalabbau-verbleibsanfragen-und-schwellenwert)
mit, aber nur einmal: Der Wegfall ihrer bisherigen Stelle ist dann keine zweite Verbleibsanfrage. Liegen zugleich
Personen im Pool und unbesetzte Stellen im SOLL, erscheint ein gelber Prüfhinweis: „Weiterbeschäftigung prüfen
(§ 102 Abs. 3 Nr. 3 BetrVG / § 1 KSchG): X Mitarbeitende ohne Planstelle im Pool gegenüber Y unbesetzten Vakanzen im
SOLL.“ Gezählt werden Eigenpersonal im Zuständigkeitsbereich (X) und alle internen Vakanzen, auch außerhalb des
Zuständigkeitsbereichs (Y); Externe zählen auf keiner Seite.

**Vorlage und Datei:** Abschnitt 5 der Vorlage führt den Pool in einem eigenen Unterabschnitt auf: gelber Hinweiskasten,
je Person Angaben zur bisherigen Stelle und ein Ankreuzfeld „Verbleibsanfrage gestellt“; Personen außerhalb des
Zuständigkeitsbereichs stehen nur zur Information. Die Markdown-Datei speichert den Pool im Frontmatter als `soll_pool`
(siehe [Aufbau der Markdown-Datei](#aufbau-der-markdown-datei)).

Der Pool gehört zur Planung: „IST nach SOLL übertragen“ leert ihn, „SOLL als neues IST übernehmen“ behält ihn.
Wird eine Person aus einem übernommenen Pool in der Folgesitzung auf eine Stelle gesetzt, kennt der Vergleich sie im IST
nicht und meldet einen Zugang (§ 99): Einstellung oder Versetzung aus einem nicht erfassten Bereich.

### Größere Vorhaben planen: TOM-Designer (FTE)

Bei einem Verkauf oder Teilbetriebsübergang geht es zuerst um Stellenvolumen, nicht um einzelne Kacheln. Der zweite
Reiter **TOM-Designer (FTE-Planung)** (Target Operating Model) verdichtet das IST zu **Funktionsblöcken** und plant je
Block in FTE; die Zahl am Reiter nennt die Funktionsblöcke. Beide Reiter arbeiten auf demselben Datenstand, und
„Rückgängig“ gilt für beide.

**Stellenanteil (FTE):** Jede Stelle hat optional einen Stellenanteil von 0,1 bis 1,0 (Spalte `FTE` der Schnelleingabe,
Feld „FTE / Stellenanteil“ im Bearbeiten-Dialog). Ohne Angabe gilt 1,0; die Kachel zeigt ihn nur bei Teilzeit
(`[0,5 FTE]`). Summen rechnen in Hundertsteln und sind damit frei von Gleitkomma-Artefakten. Der Stellenanteil wirkt nur
auf die FTE-Bilanz; die Befunde und der Schwellenwert nach § 111 BetrVG zählen weiter Personen und Stellen.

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
§ 93), dazu Abteilung, Standort, Grade neuer Stellen und eine Begründung. Links bleibt das IST des Blocks als Referenz
stehen. Ein Badge zeigt, ob die Planung aufgeht: „✓ Ausgeglichen“, „⚠ −2,0 FTE Abbau“, „⇄ 2,0 FTE Übergang § 613a“ oder
„⚡ Unstimmige Summe (1,0 FTE offen)“, wenn Verbleib, Übergang und Abbau zusammen nicht dem IST-FTE entsprechen. Der
Neuaufbau gehört nicht zu dieser Summe.

**Bilanz und Hinweis:** Die Leiste über den Blöcken zeigt IST-FTE, Verbleib Bank SE, Übergang § 613a, Netto-Abbau und
Aufbau. Sieht das TOM Abbau, Übergang oder weniger Stellenvolumen in der Bank SE als im IST vor, erscheint der gelbe
Hinweis „Betriebsänderung / Sozialplan prüfen (§§ 111, 112 BetrVG, § 95 Auswahlrichtlinien)“ mit den Zahlen und dem
Satz, dass ein erzwungenes Bewerbungsverfahren keine Sozialauswahl (§ 1 Abs. 3 KSchG) ersetzt. Dieselbe Bilanz steht als
Abschnitt 7 in der Vorlage, sobald ein TOM vorhanden ist (siehe [Aufbau der Markdown-Datei](#aufbau-der-markdown-datei)).

**In SOLL-Organisation & Pool überführen** erzeugt aus dem IST und dem SOLL-TOM das SOLL samt Mitarbeiter-Pool und ersetzt
den bisherigen Stand (Rückfrage, wenn das SOLL vom IST abweicht; „Rückgängig“ stellt ihn wieder her). Zwei Modi:

- *Bestand erhalten:* Je Funktionsblock bleiben die besetzten Stellen in der Reihenfolge des Baums bis zum
  Verbleib-Volumen. Die nächsten Stellen entfallen für den Übergang, der Rest für den Abbau; vakante Stellen entfallen
  zuerst. Die Personen der entfallenen Stellen kommen in den Pool, die Übergangsfälle mit dem Kennzeichen „Übergang
  § 613a“. Neuaufbau und fehlende Plätze entstehen als Vakanz (§ 93) unter der Führungskraft der Stellen des Blocks;
  Unterstellte entfallener Führungsstellen rücken auf.
- *Tabula Rasa / Neubewerbung simulieren:* Statt der Personen entstehen so viele Vakanzen (§ 93), wie das TOM an Verbleib
  und Aufbau vorsieht; alle Betroffenen kommen in den Pool. Auf Wunsch bleiben die Führungsstellen direkt besetzt
  (Voreinstellung). Das Ergebnis zeigt die Lage nach einem freiwilligen Bewerbungsverfahren: wenige Vakanzen, viele
  Personen im Pool.

Stellen zählen dabei ganz: Bruchteile werden gerundet (genau eine halbe Stelle zählt zum Verbleib), nicht zugeordnetes
Volumen gilt als Abbau, und beides meldet die Überführung als Hinweis. **Die Zuordnung der Personen ist eine Rechenregel,
keine Auswahlentscheidung:** Sie ersetzt weder die Auswahlrichtlinien (§ 95 BetrVG) noch die Sozialauswahl
(§ 1 Abs. 3 KSchG). Personen mit vorgesehenem Übergang zählen nicht als Verbleibsanfragen (§ 111) und nicht für den
Hinweis zur Weiterbeschäftigung, weil sie nicht in der Bank SE bleiben sollen; der Pool nennt sie gesondert.

Ändert sich das IST nach dem Ableiten, weist der Reiter die betroffenen Funktionsblöcke aus („IST seit der Ableitung
geändert“); erneutes Ableiten ersetzt die Planung nach Rückfrage. Das TOM steht in der Markdown- und in der XML-Datei.

**Musterfall:** Unter „IST-Zustand laden“ lädt **Beispiel laden** mit der Auswahl „Musterfall: Teilbetriebsübergang
§ 613a (Zahlungsverkehr 10 FTE)“ eine frei erfundene Abteilung mit 10 Stellen und 10,0 FTE samt vorbereitetem TOM:
6,0 FTE bleiben in der Bank SE, 2,0 FTE gehen an die Käufer-Gesellschaft (NewCo), 2,0 FTE entfallen. „Bestand erhalten“
ergibt 6 Stellen und 4 Personen im Pool (davon 2 mit Übergang), „Tabula Rasa“ 5 Vakanzen gegenüber 9 Personen im Pool.

## Exportformate

Alle Formate entstehen im Browser. Bis auf die XML-Datei zeigen sie dieselbe Beschlussvorlage.

| Schaltfläche                | Ergebnis                                                                                        | Gedacht für                           |
| --------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------- |
| Druckvorschau / PDF         | Vorschau mit „Drucken / Als PDF speichern“: DIN A4, 2 cm Rand, Schreiblinien für Notizen        | Sitzungsunterlage auf Papier oder PDF |
| Word (.docx)                | Word-Datei mit Kopfzeile („Seite X von Y“), Tabellen und anklickbaren Kontrollkästchen          | Beschlussfassung und Protokoll        |
| Outlook → Entwurf (.eml)    | E-Mail-Entwurf mit Betreff und formatierter Vorlage; ein Doppelklick öffnet ihn im Mailprogramm | Einladung an das Gremium              |
| Outlook → Als Mail kopieren | Formatierte Vorlage in der Zwischenablage, mit Strg+V in eine geöffnete Nachricht einfügen      | Antwort oder vorhandene Nachricht     |
| Markdown (.md)              | Vorlage mit vollständigem Datenstand                                                            | Ablage in Git, späteres Bearbeiten    |
| XML speichern (.xml)        | Gesamter Datenstand (IST, SOLL, Pool, TOM) ohne Vorlagentext, siehe [Aufbau der XML-Datei](#aufbau-der-xml-datei) | Sicherung, Austausch zwischen Rechnern |

- **Nur die Markdown- und die XML-Datei lassen sich wieder öffnen.** Die anderen Formate sind Ausgaben. Solange der
  aktuelle Stand nicht als Markdown oder XML gesichert ist, warnt der Browser beim Schließen der Seite.
- **PDF:** im Druckdialog als Ziel „Als PDF speichern“ wählen. Der vorgeschlagene Dateiname entspricht dem
  der anderen Exporte.
- **Outlook-Entwurf:** Die Datei ist als ungesendet gekennzeichnet (`X-Unsent: 1`). Das klassische Outlook
  für Windows öffnet solche Dateien als neue, bearbeitbare Nachricht. Zeigt ein anderes Mailprogramm sie nur
  zum Lesen an, stattdessen „Als Mail kopieren“ verwenden.
- **Als Mail kopieren** braucht die Erlaubnis des Browsers, in die Zwischenablage zu schreiben.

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
- **Vakante Stelle:** Name und Personalnummer leer oder Name `vakant` / `N.N.` (gilt auch im Bearbeiten-Dialog).
  Eine Personalnummer allein belegt die Stelle (z. B. bei anonymisierten Namen).
- **Strukturrolle:** optional, Spalte `Strukturrolle` (auch `OHB-Strukturrolle` oder `Strukturebene`): `Bereichsleitung`,
  `Abteilungsleitung`, `Gruppenleitung`, `Teamleitung` (auch `Sachgebietsleitung`), `Fachstruktur` oder `Vorstand`, als
  Kennung (`teamleitung`) oder Klartext. Leer oder `automatisch` leitet die Rolle aus der Stellenbezeichnung ab. Eine
  unbekannte Angabe lässt sich laden, löst aber einen Warnhinweis aus und gilt wie leer. Sie steuert die
  [Bank-Governance-Prüfung](#bank-governance-prüfung-gegen-die-kompetenzordnung).
- **FTE:** optional, Spalte `FTE` (auch `Kapazität`, `Stellenanteil`, `Beschäftigungsgrad`): der Stellenanteil von 0,1 bis
  1,0, z. B. `0,5`, `0.5` oder `50 %`. Leer oder `1,0` bedeutet eine volle Stelle; ein ungültiger Wert wird gemeldet und
  gilt als 1,0. Der Stellenanteil geht in die Bilanz des [TOM-Designers](#größere-vorhaben-planen-tom-designer-fte) ein.
- **Abteilung:** nur dort angeben, wo eine Einheit beginnt. Unterstellte Stellen erben sie.
- **INT/EXT:** Standard ist intern; der Standort `EXT` gilt als extern. Externe, die der Betriebsrat sehen soll
  (Fremdpersonal), mit dem Einsatzstandort (z. B. `FRA`) und `EXT` in der Spalte INT/EXT erfassen: Der Standort `EXT`
  begründet keine BR-Zuständigkeit.
- **Standort:** Klarnamen wie `Frankfurt`, `Düsseldorf`, `Hamburg`, `Münster` oder `Saarbrücken` werden zu `FRA`, `DUS`,
  `HAM`, `MUE` und `SBR`. Unbekannte Standorte lassen sich laden, lösen aber einen Warnhinweis aus und begründen keine
  BR-Zuständigkeit. Stellen in Saarbrücken (`SBR`, Service-Gesellschaft OBS) gehören nicht in das Organigramm der
  Bank SE, siehe [Regelungsabrede mit der OBS](#regelungsabrede-mit-der-obs-saarbrücken).
- **Kopfzeile:** Enthält die erste Zeile eine Spalte `ID` oder `Personalnummer` – oder `Name` samt mindestens einer
  weiteren bekannten Spalte –, ist die Spaltenreihenfolge frei (z. B. `Name;Standort;Vorgesetzter`). Erkannt werden
  u. a. `Personalnummer`, `PersNr`, `EmployeeID` und `User` (Personalnummer), `Entgeltgruppe`, `Tarifgruppe` und `EG`
  (Grade) sowie `Disziplinarischer Vorgesetzter`, `Vorgesetzten-ID` und `Reports To` (Führungskraft). Fehlt die
  Spalte `ID`, vergibt die App die Stellen-IDs selbst.
- **Excel und PeopleSphere:** Auswertung samt Kopfzeile kopieren (Strg+C) und im Eingabefeld einfügen (Strg+V) oder
  per Button „Aus Zwischenablage einfügen“ übernehmen. Verweigert der Browser den Zugriff auf die Zwischenablage,
  springt der Cursor ins Eingabefeld; dann mit Strg+V einfügen. Passen Spaltenüberschriften nicht, lassen sich weitere
  Bezeichnungen in `HEADER_ALIASES` in [quickInput.ts](./src/utils/quickInput.ts) ergänzen.

## Was erkannt wird

Stellen werden über ihre ID zugeordnet, Personen über die Personalnummer, ersatzweise über den Namen (ohne
Beachtung von Groß-/Kleinschreibung und Leerzeichen), zuletzt über die Stelle. Gleicher Name mit anderer
Personalnummer gilt als andere Person; ein Name, der mehrfach vorkommt, wird nur über die Stelle zugeordnet. Die
Zuständigkeit des Betriebsrats Frankfurt ergibt sich aus dem Standort. Laut Wahlausschreiben 2026 sind das `FRA`, `DUS`,
`HAM`, `ESS`, `HAN`, `MUE`, `BRE` und `ROT`; maßgeblich ist der alte oder der neue Standort. Saarbrücken (`SBR`) gehört
nicht dazu.

| Prüfpunkt                       | Auslöser                                                           | Vorlage     |
| ------------------------------- | ------------------------------------------------------------------ | ----------- |
| Versetzung (§ 99 BetrVG)        | Wechsel von Führungskraft, Abteilung oder Standort; Wechsel der Person auf eine andere Stelle | Abschnitt 2 |
| Höher- / Rückgruppierung (§ 99) | Grade im SOLL höher bzw. niedriger als im IST (bei Stellenwechsel: als auf der bisherigen Stelle) | Abschnitt 2 |
| Einstellung / Zugang (§ 99)     | Person ist im IST nirgends geführt. Die Vorlage nennt Einstellung und vorgesehene Eingruppierung (Grade) und weist auf die Ausschreibung (§ 93) hin; externe Personen gelten als Eingliederung (§ 14 Abs. 3 AÜG) | Abschnitt 2 |
| Neue / unbesetzte Stelle (§ 93) | Vakante Stelle neu, frei geworden oder verändert                   | Abschnitt 3 |
| Kritische Führungsspanne        | Mehr als 8 direkte Mitarbeitende                                   | Abschnitt 4 |
| Wegfall, geänderte Stelle       | Stelle oder Besetzung entfällt; Stellenbezeichnung oder Status neu | Abschnitt 5 |
| Fremdpersonal (§ 92, § 80 Abs. 2 BetrVG) | Extern besetzte Stelle kommt neu hinzu, ersetzt Eigenpersonal oder andere Externe, oder eine interne Person wird extern geführt; vakante und bleibende Externe nicht | Abschnitt 5 |
| Verbleibsanfrage (§ 111 BetrVG) | Wegfall von Stelle oder Besetzung mit Eigenpersonal, das nicht auf einer anderen Stelle weitergeführt wird | Abschnitt 5, mit Ankreuzfeld |
| Mitarbeiter-Pool (Verbleib ungeklärt) | Eigenpersonal ohne Planstelle im Pool des SOLL: offene Verbleibsanfrage, zählt beim Schwellenwert mit, siehe [Mitarbeiter-Pool](#stelle-und-person-trennen-mitarbeiter-pool) | Abschnitt 5, mit Ankreuzfeld |
| Weiterbeschäftigung prüfen (§ 102 Abs. 3 Nr. 3 BetrVG / § 1 KSchG) | Personen im Pool und unbesetzte interne Stellen im SOLL zugleich | Abschnitt 5, gelber Kasten |
| Bank-Governance (Warnung/Hinweis) | Abgleich mit der bankinternen Kompetenzordnung, siehe unten     | Abschnitt 6 |
| Regelungsabrede-Konflikt (OBS Saarbrücken) | Stelle in Saarbrücken im SOLL-Organigramm oder Berichtslinie zwischen OBS und Bank, siehe unten | Abschnitt 1, roter Warnkasten |
| TOM- und FTE-Bilanz (§§ 111, 112 BetrVG, § 613a BGB) | Das TOM sieht Abbau, Übergang oder weniger Stellenvolumen in der Bank SE vor, siehe [TOM-Designer](#größere-vorhaben-planen-tom-designer-fte) | Abschnitt 7 (nur mit TOM), gelber Kasten |

Änderungen außerhalb der BR-Zuständigkeit erscheinen grau gestrichelt und in der Vorlage nur zur Information.

Die Ergebnisse sind Prüfhinweise aus einem Strukturvergleich. Ob im Einzelfall tatsächlich eine Versetzung
im Sinne des § 95 Abs. 3 BetrVG vorliegt, muss der Betriebsrat rechtlich würdigen.

### Personalabbau: Verbleibsanfragen und Schwellenwert

Jeder Wegfall mit Eigenpersonal ohne neue Stelle gilt als Verbleibsanfrage: Der Arbeitgeber soll mitteilen, wo die
Person künftig beschäftigt wird (Versetzung, § 99 BetrVG; Kündigung, § 102 BetrVG). Ebenso zählt jede Person im
[Mitarbeiter-Pool](#stelle-und-person-trennen-mitarbeiter-pool), und zwar nur einmal. Die Vorlage bietet dafür ein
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
| Kritische Leitungsspanne (Warnung)              | Ziff. 5.2.3                     | Mehr als 15 interne Mitarbeitende (vakante eingeschlossen)                                |
| Leitungsspanne erhöht (Warnung)                 | Ziff. 5.2.3                     | Mehr als 10 in Zentral- oder Stabsbereichen                                               |
| Geringe Leitungsspanne (Hinweis)                | Ziff. 5.2.3                     | Weniger als 5, außer in Spezialisten- und Stabseinheiten                                  |
| Zu viele Führungsebenen (Warnung)               | Ziff. 5.2.1                     | Mehr als drei Führungsebenen unter dem Vorstand (Bereichs-, Abteilungs-, Gruppenleitung)  |
| Team-/Sachgebietsleitung führt Stellen (Warnung) | Ziff. 5.2.1 und 5.2.5          | Eine Team- oder Sachgebietsleitung hat unterstellte interne Stellen (ein Befund je Führungskraft) |
| Berichtslinie gleicher Führungsstufe (Warnung)  | Ziff. 5.2.4                     | Bereichs- an Bereichsleitung, Abteilungs- an Abteilungsleitung oder Gruppen- an Gruppenleitung |
| Fachstruktur führt Stellen (Warnung)            | Ziff. 5.2.4                     | Eine Stelle der Fachstruktur (Spezialist, Experte) hat unterstellte interne Stellen (ein Befund je Stelle) |
| Falsche Hierarchiereihenfolge (Warnung)         | Ziff. 5.2.1                     | Eine höhere Führungsebene ist einer niedrigeren unterstellt, z. B. Abteilungsleitung unter Gruppenleitung |
| Unpassende Hierarchiestufe (Warnung)            | Ziff. 5.2.1                     | Eine Rolle überspringt eine Ebene: Abteilungs-, Gruppen- oder Teamleitung unmittelbar unter dem Vorstand, Gruppen- oder Teamleitung unmittelbar unter einer Bereichsleitung |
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
  gepflegt ist; ebenso die Strukturrolle als optionales Feld `strukturrolle` (z. B. `gruppenleitung`) und der
  Stellenanteil als `fte` (nur bei Teilzeit). Der
  [Mitarbeiter-Pool](#stelle-und-person-trennen-mitarbeiter-pool) steht im optionalen Abschnitt `soll_pool` mit einer
  Zeile je Person (`stelle` = bisherige Stelle, `name`, `personalnummer`, `titel`, `grade`, `standort`, `abteilung`,
  `intern`, bei Bedarf `fte`, `notiz` und `uebergang: true`); ohne Personen im Pool fehlt der Abschnitt. Das TOM des
  [TOM-Designers](#größere-vorhaben-planen-tom-designer-fte) steht im optionalen Abschnitt `tom` mit einer Zeile je
  Funktionsblock (`id`, `name`, `abteilung`, `standort`, `grade`, `ist_fte`, `verbleib_fte`, `uebergang_fte`,
  `abbau_fte`, `aufbau_fte`, `stellen`, `begruendung`); ohne Funktionsblöcke fehlt er. Ältere Dateien ohne diese Felder
  lassen sich unverändert öffnen, Dateien ohne `soll_pool` mit leerem Pool, Dateien ohne `tom` mit leerem TOM.
- **Beschlussvorlage:** Management Summary (bei einem Konflikt mit der Konzern-Regelungsabrede mit rotem Warnkasten),
  Tabelle der zustimmungspflichtigen Maßnahmen mit Feldern für die Beschlussfassung, Prüfung der internen
  Ausschreibung, Führungsspannen, weitere Hinweise (mit Verbleibsanfragen und dem Mitarbeiter-Pool), die Prüfung der
  Bank-Governance (Abschnitt 6), der SOLL-Baum
  als Textgrafik und ein Abschnitt für Sitzungsnotizen. Enthält der Datenstand ein TOM, folgt auf Abschnitt 6 als
  Abschnitt 7 die TOM- und FTE-Bilanz (Tabelle mit Summenzeile, gelber Hinweis zu Betriebsänderung und Sozialplan); der
  SOLL-Baum und die Notizen sind dann Abschnitt 8 und 9. Die Verweise auf die Abschnitte 1 bis 6 bleiben gleich.

## Aufbau der XML-Datei

„XML speichern (.xml)“ sichert den gesamten Datenstand ohne Vorlagentext in einer lesbaren Datei
`BR-OrgBoard_<Titel>_<Datum>.xml`; „XML öffnen (.xml)“ stellt ihn wieder her. Die Datei entsteht und wird gelesen mit den
Schnittstellen des Browsers (`DOMParser`, `XMLSerializer`), Sonderzeichen und Umlaute maskiert das DOM. Aufbau, verkürzt
und mit Attributnamen statt Werten:

```xml
<brOrgBoard formatVersion="2" createdAt="2026-03-02">
  <meta> <titel/> <fachbereich/> <sitzungsdatum/> <top/> </meta>
  <istOrg>  <node id personnelNumber name title grade location department isInternal fte structureRole> … </node> </istOrg>
  <tom>     <capability id name department location targetGrade istFte sollKeepFte sollTransferFte sollCutFte sollNewFte>
              <source id/> … <rationale>Text</rationale> </capability> </tom>
  <sollOrg> <node …> … </node> </sollOrg>
  <sollPool> <poolPerson id personnelNumber name oldTitle oldGrade oldLocation oldDepartment isInternal fte note transfer/> </sollPool>
</brOrgBoard>
```

- Untergeordnete Stellen stehen als `<node>` in ihrer Führungskraft. Optionale Angaben (Personalnummer, Stellenanteil,
  Strukturrolle, Notiz, Übergang) fehlen, wenn sie nicht gesetzt sind.
- **Prüfung beim Öffnen:** Eine leere oder ungültige Datei, ein falsches Wurzelelement, ein nicht unterstütztes
  `formatVersion`, ein fehlender Abschnitt `istOrg` oder `sollOrg`, ungültige Werte (z. B. Grade, Stellenanteil,
  negative FTE) und eine `DOCTYPE`- oder `ENTITY`-Deklaration (Schutz vor Entitätsbomben) führen zu einer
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
| Mitarbeiter-Pool: Entfernen, Zuweisen, Hinweis zur Weiterbeschäftigung | [pool.ts](./src/utils/pool.ts), `checkContinuedEmployment` in [betrvg.ts](./src/utils/betrvg.ts) |
| Kennzeichnungen für vakante Stellen        | `VACANCY_MARKER` in [betrvg.ts](./src/utils/betrvg.ts)                  |
| Spaltenüberschriften der Schnelleingabe    | `HEADER_ALIASES` in [quickInput.ts](./src/utils/quickInput.ts)          |
| Bank-Governance: Regeln, Schwellen, Fundstellen, Erkennungsmuster | [governanceCheck.ts](./src/utils/governanceCheck.ts) |
| Strukturrollen: Bezeichnungen, Erkennung aus dem Titel, Führungsebenen | [structureRole.ts](./src/utils/structureRole.ts) |
| Regelungsabrede (OBS): Prüfung, Fundstellen und Texte | [governance.ts](./src/utils/governance.ts)             |
| Zustandswechsel von IST, SOLL und Pool (Rückgängig, Abgleich von IST-Korrekturen) | [board.ts](./src/utils/board.ts) |
| TOM: Funktionsblöcke ableiten, FTE-Bilanz, Überführung ins SOLL | [tom.ts](./src/utils/tom.ts)                  |
| Stellenanteil (FTE): Rechnen, Eingabe, Anzeige | [fte.ts](./src/utils/fte.ts)                                        |
| XML-Datei: Export, Import, Dateiname       | [xmlSerialization.ts](./src/utils/xmlSerialization.ts)                  |
| Beispiele der Oberfläche (PWM, Musterfall § 613a) | [sampleData.ts](./src/sampleData.ts)                             |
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
  schließt deshalb `BR-Vorlage_*` (Markdown, Word, Outlook-Entwurf, PDF), `BR-OrgBoard_*.xml` (XML-Datenstand) und `*.csv`
  aus. Umbenannte Dateien erfasst diese Regel nicht.
- **Personalnummern:** Sie sind personenbezogene Kennungen. Die Markdown- und die XML-Datei enthalten sie im Datenstand
  (Frontmatter, auch im Mitarbeiter-Pool `soll_pool`); die App zeigt sie an den Kacheln und in Tooltips an. Auf Wunsch
  lassen sich Namen weglassen und nur Personalnummern verwenden.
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
