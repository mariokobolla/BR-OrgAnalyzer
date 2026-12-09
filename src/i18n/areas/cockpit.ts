import type { Locale } from '../locale.ts'
import type { AreaExemptions } from './types.ts'

/**
 * Restrukturierungs-Cockpit (dritter Reiter): Kopf mit Fristenwächter, die drei Bilanzen als Karten, TSA-Lebenszyklus,
 * Zuordnungsmatrix, Ausscheiden und das Übergangsmandat der Käufer-Niederlassung; dazu der Umschalter der Gesellschaft.
 */
export const de = {
  /** Namen der beiden Gesellschaften (in Sätzen stehen sie ausgeschrieben) */
  entities: {
    bank: 'Bank SE',
    buyer: 'Käufer-Niederlassung',
  },

  /** Kopf des Reiters: Titel, Erläuterung und Stand des Projekts */
  header: {
    title: 'Restrukturierungs-Cockpit',
    intro:
      'Die bilaterale Sicht auf den Teilbetriebsübergang (§ 613a BGB): die drei Bilanzen, das TSA, das Übergangsmandat ' +
      '(§ 21a BetrVG) und der Aufbau der Käufer-Niederlassung. Alle Zahlen gelten für das aktive Szenario.',
    scenario: (name: string) => `Aktives Szenario: ${name}`,
    status: {
      region: 'Stand des Projekts',
      bank: (heads: number, fte: string) => `Bank SE: ${heads} ${heads === 1 ? 'Kopf' : 'Köpfe'} · ${fte} FTE im IST`,
      buyer: (positions: number, fte: string) =>
        `Käufer-Niederlassung: ${positions} ${positions === 1 ? 'Stelle' : 'Stellen'} · ${fte} FTE im SOLL`,
      buyerMissing: 'Käufer-Niederlassung: noch nicht angelegt',
      transferDate: (date: string) => `Stichtag (Day 1): ${date}`,
      transferDateMissing: 'Stichtag (Day 1): nicht gesetzt',
      balancesClean: 'Die drei Bilanzen zeigen keine Auffälligkeiten',
      balancesWarnings: (count: number) => `${count} ${count === 1 ? 'Hinweis' : 'Hinweise'} in den Bilanzen`,
    },
    define: { label: 'Festlegen', title: 'Springt zum Feld „Stichtag“ im Abschnitt „Übergangsmandat“' },
  },

  /** Titel der aufklappbaren Abschnitte */
  sections: {
    tsa: 'TSA-Lebenszyklus (Übergangsdienstleistungsvertrag)',
    explorer: 'Organisationsexplorer: Perimeter-Triage und Reifegrad',
    scenarios: 'Szenario-Vergleich: Management-Plan und BR-Gegenentwurf',
    matrix: 'Zuordnungsmatrix (Bank SE ↔ Käufer-Niederlassung)',
    departures: 'Reales Ausscheiden (Rente, Altersteilzeit, Aufhebungsvertrag)',
    mandate: 'Übergangsmandat (§ 21a BetrVG)',
    buyer: 'Käufer-Niederlassung: Aufbau, § 93 BetrVG und Besitzstand',
  },

  /** Kennzahlen in der Titelzeile der Abschnitte (sichtbar, auch wenn der Abschnitt zugeklappt ist) */
  summary: {
    tsaNone: 'kein TSA erfasst',
    tsaBound: (fte: string) => `${fte} FTE gebunden`,
    matrixHeads: (count: number) => `${count} ${count === 1 ? 'Kopf' : 'Köpfe'}`,
    matrixOpen: (count: number) => `${count} zu klären`,
    departures: (count: number) => `${count} erfasst`,
    mandateNone: 'kein Stichtag',
    buyerMissing: 'nicht angelegt',
    buyerMandatory: (count: number) => `${count} ${count === 1 ? 'Pflichtfall' : 'Pflichtfälle'} (§ 93 BetrVG)`,
    buyerClean: 'keine Pflichtfälle (§ 93 BetrVG)',
    buyerEntitlements: (count: number) => `${count} ${count === 1 ? 'Besitzstandswarnung' : 'Besitzstandswarnungen'}`,
  },

  /** Umschalter der Gesellschaft über den Reitern und der Fristen-Chip */
  entitySwitch: {
    region: 'Gesellschaft und Fristen',
    legend: 'Gesellschaft',
    bankTitle: 'Datenstand der Bank SE (abgebende Gesellschaft, Alt-AG) bearbeiten',
    buyerTitle: 'Datenstand der Käufer-Niederlassung bearbeiten',
    missing: 'Noch keine Käufer-Niederlassung angelegt.',
    create: {
      label: 'Im Cockpit anlegen',
      title: 'Öffnet das Restrukturierungs-Cockpit, in dem sich die Käufer-Niederlassung aus dem Plan der Bank SE anlegen lässt',
    },
    /** `status`: die Statuszeile des Fristenwächters */
    mandateTitle: (status: string) => `${status}. Öffnet das Restrukturierungs-Cockpit.`,
  },

  /** Die drei Bilanzen als Karten */
  balances: {
    region: 'Die drei Bilanzen',
    person: {
      title: 'Personenbilanz (Köpfe)',
      intro:
        'Erhaltungssatz: Jeder Kopf des IST der Bank SE hat genau einen Zustand. Das Arbeitsrecht zählt Köpfe, nicht FTE ' +
        '(§ 111 BetrVG, § 17 KSchG).',
      ok: 'Erhaltungssatz erfüllt',
      violated: (lost: number, conflicts: number) =>
        `Erhaltungssatz verletzt: ${lost} verloren · ${conflicts} doppelt zugeordnet`,
      total: (heads: number, fte: string) => `IST-Köpfe: ${heads} (${fte} FTE)`,
      caption: 'Köpfe und FTE je Zustand',
      columns: { state: 'Zustand', heads: 'Köpfe' },
      objections: (count: number) => `davon ${count} mit Widerspruch (§ 613a Abs. 6 BGB)`,
      arrivals: (bank: number, buyer: number) =>
        `Zugänge im SOLL (nicht Teil der Bilanz): ${bank} bei der Bank SE, ${buyer} bei der Käufer-Niederlassung`,
      empty: 'Im IST der Bank SE gibt es keine internen Köpfe.',
      lost: (count: number) => `Nicht zugeordnete Köpfe (${count})`,
      conflict: (count: number) => `Doppelt zugeordnete Köpfe (${count})`,
      more: (count: number) => `… und ${count} weitere`,
      showLost: 'Nicht zugeordnete Köpfe in der Zuordnungsmatrix anzeigen',
      showConflict: 'Doppelt zugeordnete Köpfe in der Zuordnungsmatrix anzeigen',
    },
    capacity: {
      title: 'Kapazitätsbilanz (FTE)',
      intro:
        'Stellenvolumen im aktiven Szenario: IST = Verbleib + TSA + Übergang + Abbau. Ein geplanter Aufbau kommt in der ' +
        'Bank SE hinzu.',
      ok: 'Bilanz ausgeglichen',
      open: (fte: string) => `${fte} FTE nicht zugeordnet`,
      over: (fte: string) => `${fte} FTE zu viel zugeordnet`,
      empty: 'Noch kein TOM geplant. Im TOM-Designer lassen sich die Funktionsblöcke aus dem IST ableiten.',
      openTom: 'Zum TOM-Designer',
      caption: 'Stellenvolumen der Bank SE und der Käufer-Niederlassung in FTE',
      ist: 'IST Bank SE',
      parts: {
        keep: 'Verbleib Bank SE',
        tsa: 'TSA (befristet gebunden)',
        transfer: 'Übergang § 613a',
        cut: 'Netto-Abbau',
      },
      newFte: 'Aufbau in der Bank SE (neu)',
      day1: { label: 'Bank SE am Day 1', hint: 'Verbleib + TSA + Aufbau' },
      afterTsa: { label: 'Bank SE nach TSA-Ende', hint: 'Verbleib + Aufbau' },
      stranded: {
        label: 'Stranded Capacity',
        hint: 'TSA-Kapazität ohne Folgegeschäft nach dem Ende des TSA',
        afterMonth: (month: number, fte: string) => `nach Monat ${month}: ${fte} FTE`,
      },
      buyer: {
        title: 'Käufer-Niederlassung',
        transfer: 'Übergang aus der Bank SE',
        target: 'Zielvolumen laut TOM',
        noTarget: 'kein TOM',
        buildUp: 'Aufbau über den Übergang hinaus',
      },
    },
    functions: {
      title: 'Funktionsbilanz (operativer Mindestbedarf)',
      intro:
        'Deckt die geplante Kapazität je Funktionsblock den vom Betriebsrat ermittelten Mindestbedarf? Eine Unterdeckung ist ' +
        'ein Prozessrisiko und eine Überlastungsgefahr (§ 87 Abs. 1 Nr. 7 BetrVG).',
      ok: (count: number) => (count === 1 ? 'Die erfasste Funktion ist gedeckt' : `Alle ${count} erfassten Funktionen sind gedeckt`),
      gaps: (count: number, fte: string) =>
        `${count} ${count === 1 ? 'Funktion' : 'Funktionen'} unter dem Mindestbedarf (${fte} FTE Lücke am Day 1)`,
      afterTsa: (count: number) =>
        `${count} ${count === 1 ? 'weitere Funktion fällt' : 'weitere Funktionen fallen'} nach dem TSA-Ende darunter`,
      none: 'Noch kein Mindestbedarf erfasst. Im TOM-Designer lässt sich je Funktionsblock der operative Mindestbedarf (FTE) eintragen.',
      caption: 'Funktionsblöcke mit erfasstem Mindestbedarf',
      columns: {
        name: 'Funktion',
        demand: 'Mindestbedarf',
        day1: 'Besetzt am Day 1',
        gapDay1: 'Lücke am Day 1',
        afterTsa: 'Besetzt nach TSA-Ende',
        gapAfterTsa: 'Lücke nach TSA-Ende',
      },
    },
  },

  /** TSA-Lebenszyklus */
  tsa: {
    intro:
      'Nach dem Betriebsübergang erbringt die Bank SE befristet Dienstleistungen für die Käufer-Niederlassung. Die dafür gebundene ' +
      'Kapazität läuft mit dem TSA aus (Stranded Capacity).',
    status: {
      unscheduled: 'Nicht terminiert',
      planned: 'Geplant',
      ended: 'Beendet',
      active: (month: number, total: number) => `Läuft: Monat ${month} von ${total}`,
    },
    none: 'Kein TSA erfasst. Im TOM-Designer lassen sich je Funktionsblock die TSA-Kapazität (FTE) und die Laufzeit eintragen.',
    noDate: 'Ohne Stichtag gibt es keinen Monatszähler: Der Stichtag wird im Abschnitt „Übergangsmandat“ eingetragen.',
    editInTom: 'Im TOM-Designer bearbeiten',
    kpi: {
      bound: { label: 'Heute gebunden', value: (bound: string, total: string) => `${bound} von ${total} FTE` },
      maxMonths: { label: 'Längste Laufzeit', value: (months: number) => `${months} ${months === 1 ? 'Monat' : 'Monate'}` },
      fteMonths: { label: 'FTE-Monate', hint: 'Summe aus FTE × Monaten: Kostenindikator des TSA' },
      stranded: { label: 'Stranded Capacity', hint: 'Kapazität ohne Folgegeschäft, sobald das TSA ausgelaufen ist' },
    },
    phases: {
      label: 'Phasen des TSA',
      phase1: {
        title: 'Phase 1: TSA läuft',
        detail: (months: number, fte: string) => `Day 1 bis Monat ${months}: ${fte} FTE sind in der Bank SE gebunden`,
      },
      phase2: {
        title: 'Phase 2: nach dem TSA',
        detail: (month: number, fte: string) => `Ab Monat ${month}: ${fte} FTE ohne Folgegeschäft (Stranded Capacity)`,
      },
      current: 'aktuelle Phase',
      progress: (month: number, total: number) => `Monat ${month} von ${total}`,
    },
    timeline: {
      caption: 'Verlauf der gebundenen Kapazität',
      columns: { from: 'Ab Monat', bound: 'Gebunden (FTE)', stranded: 'Frei geworden (FTE)' },
    },
    rows: {
      caption: 'Funktionsblöcke mit TSA',
      columns: {
        name: 'Funktionsblock',
        months: 'Laufzeit (Monate)',
        fteMonths: 'FTE-Monate',
        free: 'Frei ab Monat',
      },
    },
    warning: {
      copy: 'Warnung kopieren',
      copied: 'Kopiert',
      failed: 'Kopieren nicht möglich',
    },
  },

  /** Zuordnungsmatrix der Köpfe */
  matrix: {
    intro:
      'Jeder Kopf des IST der Bank SE mit seinem Zustand, den Stellen im SOLL beider Gesellschaften und der Rechtsgrundlage. ' +
      'Doppelt zugeordnete und nicht zugeordnete Köpfe sind Fehler, die zu klären sind.',
    search: { label: 'Personen suchen', placeholder: 'Name, Personalnummer, Stelle oder Abteilung' },
    filter: {
      legend: 'Nach Zustand filtern',
      all: 'Alle',
      short: {
        retained: 'Verbleib',
        transferred: 'Übergang',
        pool1: 'Pool 1',
        pool2: 'Pool 2',
        departed: 'Ausgeschieden',
        conflict: 'Doppelt',
        lost: 'Verloren',
      },
    },
    chip: (label: string, count: number) => `${label} (${count})`,
    table: {
      region: 'Zuordnung der Köpfe',
      caption: 'Zuordnung der Köpfe des IST der Bank SE',
      columns: {
        person: 'Person',
        ist: 'Stelle im IST',
        bank: 'SOLL Bank SE',
        buyer: 'SOLL Käufer-Niederlassung',
        state: 'Zustand',
        basis: 'Rechtsgrundlage / BR-Verfahren',
      },
    },
    proposal: (id: string) => `Vorschlag: ${id}`,
    result: (count: number, total: number) => `${count} von ${total} ${total === 1 ? 'Kopf' : 'Köpfen'}`,
    empty: 'Keine Person entspricht Filter und Suche.',
    emptyAll: 'Im IST der Bank SE gibt es keine internen Köpfe.',
  },

  /** Reales Ausscheiden */
  departures: {
    intro:
      'Wer geordnet ausscheidet (Rente, Altersteilzeit, Aufhebungsvertrag, Eigenkündigung), zählt in der Personenbilanz als ' +
      'Ausscheiden und nicht als verlorener Kopf.',
    list: {
      caption: 'Erfasste Ausscheidende',
      columns: { person: 'Person', position: 'Stelle im IST', reason: 'Grund', note: 'Anmerkung', remove: 'Entfernen' },
      reasonLabel: (name: string) => `Grund des Ausscheidens von ${name}`,
      noteLabel: (name: string) => `Anmerkung zum Ausscheiden von ${name}`,
      notePlaceholder: 'z. B. Austrittsdatum',
      remove: (name: string) => `Ausscheiden von ${name} entfernen`,
      removeTitle: 'Eintrag entfernen (Rückgängig möglich)',
      empty: 'Noch kein Ausscheiden erfasst.',
      unnamed: 'ohne Namen',
    },
    add: {
      legend: 'Ausscheiden erfassen',
      search: { label: 'Person suchen', placeholder: 'Name, Personalnummer oder Stelle' },
      reason: 'Grund',
      note: { label: 'Anmerkung (optional)', placeholder: 'z. B. Austrittsdatum' },
      suggestions: 'Vorschläge: Köpfe ohne Zuordnung',
      results: (count: number) => `${count} Treffer`,
      none: 'Keine Person gefunden.',
      hint: 'Name, Personalnummer oder Stelle eingeben, um einen Kopf des IST der Bank SE zu suchen.',
      more: (count: number) => `… und ${count} ${count === 1 ? 'weiterer Treffer' : 'weitere Treffer'}: Suche eingrenzen`,
      button: 'Erfassen',
      buttonLabel: (name: string) => `${name} als ausgeschieden erfassen`,
    },
  },

  /** Übergangsmandat (Fristenwächter) */
  mandate: {
    fields: {
      transferDate: {
        label: 'Stichtag (Day 1)',
        hint:
          'Wirksamwerden der Spaltung: Ab dem Stichtag zählen die Monate des TSA und die Frist des Übergangsmandats. ' +
          'Die Angabe gilt für das ganze Projekt.',
      },
      committee: {
        label: 'Wahlvorstand bestellt',
        hint: 'Der Betriebsrat muss unverzüglich Wahlvorstände bestellen (§ 21a Abs. 1 BetrVG). Die Ampel bleibt, nur der Dringlichkeitshinweis entfällt.',
      },
      extended: {
        label: 'Übergangsmandat um sechs Monate verlängert',
        hint: 'Nur durch Betriebsvereinbarung oder Tarifvertrag und vor Fristablauf möglich; insgesamt höchstens zwölf Monate.',
      },
    },
    tracker: {
      region: 'Fristenwächter',
      none: 'Ohne gültigen Stichtag gibt es keinen Fristenzähler. Bitte den Stichtag eintragen.',
      progress: (elapsed: number, total: number) =>
        `${elapsed} von ${total} Tagen der Frist ${elapsed === 1 ? 'ist' : 'sind'} verstrichen`,
      dates: {
        transferDate: 'Stichtag',
        baseEnd: 'Spätestes Ende nach sechs Monaten',
        extendedEnd: 'Spätestes Ende bei Verlängerung (zwölf Monate)',
        end: 'Spätestes Ende (geltende Frist)',
        daysLeft: 'Verbleibende Tage',
      },
    },
    /** Kurzfassung der Statuszeile für Chips; `chip` setzt das Kürzel der Rechtsnorm davor */
    compact: {
      chip: (status: string) => `§ 21a BetrVG: ${status}`,
      running: (days: number) => `noch ${days} ${days === 1 ? 'Tag' : 'Tage'}`,
      endsToday: 'endet heute',
      expired: 'abgelaufen',
      notStarted: (days: number) => `Stichtag in ${days} ${days === 1 ? 'Tag' : 'Tagen'}`,
    },
    /** Ampel in Worten, damit die Farbe nicht allein trägt */
    urgency: { green: 'Ampel grün', yellow: 'Ampel gelb', red: 'Ampel rot', expired: 'Frist abgelaufen' },
    rule: 'Regel',
  },

  /** Käufer-Niederlassung: Datenstand, Aufbau, Ausschreibung (§ 93 BetrVG) und Besitzstand */
  buyer: {
    missing:
      'Die Käufer-Niederlassung ist noch nicht angelegt. Sie entsteht als eigener Datenstand aus dem Plan der Bank SE ' +
      '(übergehende Stellen, Pool 2 und Ziel-TOM) und lässt sich danach frei bearbeiten.',
    actions: {
      region: 'Datenstand der Käufer-Niederlassung',
      create: {
        label: 'Aus dem Plan der Bank SE anlegen …',
        title: 'Öffnet die Optionen des Übergangs-Exports und legt die Käufer-Niederlassung als eigenen Datenstand an',
      },
      refresh: {
        label: 'Aus dem Plan der Bank SE neu ableiten …',
        title: 'Ersetzt den Datenstand der Käufer-Niederlassung durch einen neuen Auszug aus dem Plan der Bank SE (mit Rückfrage)',
      },
      export: { label: 'Käufer-XML exportieren', title: 'Speichert den Datenstand der Käufer-Niederlassung als eigene XML-Datei' },
      load: { label: 'Käufer-XML laden …', title: 'Lädt einen gesicherten Datenstand der Käufer-Niederlassung aus einer XML-Datei' },
    },
    buildUp: {
      title: 'Aufbau am Day 1 und Day 100',
      day1: {
        label: 'Day 1',
        detail: (positions: number, fte: string, heads: number, proposals: number) =>
          `${positions} ${positions === 1 ? 'Stelle' : 'Stellen'} (${fte} FTE) besetzt oder durch Besetzungsvorschlag gedeckt: ` +
          `${heads} ${heads === 1 ? 'Kopf' : 'Köpfe'}, ${proposals} ${proposals === 1 ? 'Vorschlag' : 'Vorschläge'}`,
      },
      day100: {
        label: 'Day 100',
        detail: (positions: number, fte: string) =>
          `${positions} ${positions === 1 ? 'Stelle' : 'Stellen'} (${fte} FTE) offen: über die interne Ausschreibung zu besetzen`,
      },
      total: (positions: number, fte: string) =>
        `Gesamt: ${positions} ${positions === 1 ? 'Stelle' : 'Stellen'} mit ${fte} FTE im SOLL der Käufer-Niederlassung`,
    },
    posting: {
      title: 'Ausschreibungs-Monitor (§ 93 BetrVG)',
      intro:
        'Der Betriebsrat kann verlangen, dass zu besetzende Arbeitsplätze vor der Besetzung innerhalb des Betriebs ausgeschrieben ' +
        'werden. Ein Besetzungsvorschlag aus dem Betriebsübergang (§ 613a BGB) deckt die Stelle.',
      mandatory: (count: number, fte: string) =>
        `${count} ${count === 1 ? 'Pflichtfall' : 'Pflichtfälle'} mit ${fte} FTE zu besetzender Kapazität`,
      covered: (count: number) =>
        `${count} ${count === 1 ? 'Stelle' : 'Stellen'} durch Besetzungsvorschläge aus dem Betriebsübergang gedeckt`,
      none: 'Keine Stelle mit freier Kapazität: kein Pflichtfall.',
      letter: {
        label: 'Aufforderungsschreiben anzeigen',
        title: (note: string) => `Zeigt das Schreiben des Betriebsrats an den Arbeitgeber mit der Aufforderung zur internen Ausschreibung. ${note}`,
        disabled: 'Ohne Pflichtfälle gibt es kein Schreiben.',
      },
      caption: 'Stellen der Käufer-Niederlassung mit freier Kapazität',
      columns: {
        position: 'Stelle',
        title: 'Bezeichnung',
        department: 'Abteilung',
        grade: 'Grade',
        location: 'Standort',
        free: 'Frei (FTE)',
        toFill: 'Zu besetzen (FTE)',
        status: 'Status',
      },
      status: { mandatory: 'Pflichtfall', covered: 'Durch Vorschlag gedeckt', partVacant: 'Teilvakanz' },
      proposals: (names: string) => `Vorschlag: ${names}`,
    },
    entitlements: {
      title: 'Besitzstands-Radar (§ 613a Abs. 1 BGB)',
      intro:
        'Jede Person bei der Käufer-Niederlassung wird mit ihrer bisherigen Stelle verglichen: Eingruppierung und Arbeitszeit ' +
        'dürfen nicht unterschritten werden.',
      none: 'Keine Abweichung gegenüber den bisherigen Arbeitsvertragsbedingungen gefunden.',
      summary: (warnings: number, infos: number) =>
        `${warnings} ${warnings === 1 ? 'Warnung' : 'Warnungen'}, ${infos} ${infos === 1 ? 'Hinweis' : 'Hinweise'}`,
      severity: { warning: 'Warnung', info: 'Hinweis' },
      route: (from: string, to: string) => `${from} → ${to}`,
      viaProposal: 'als Besetzungsvorschlag',
    },
    /** § 99 BetrVG: Ersteingruppierung und Einstellung der Personen, die bei der Käufer-Niederlassung eine Stelle besetzen */
    consent: {
      title: '§ 99 BetrVG: Ersteingruppierung und Einstellung bei der Käufer-Niederlassung',
      intro:
        'Jede Person, die bei der Käufer-Niederlassung eine Stelle besetzt, braucht einen Beschluss des Betriebsrats (§ 99 BetrVG): ' +
        'Ersteingruppierung und Einstellung unter Wahrung des Besitzstands (§ 613a Abs. 1 BGB).',
      region: 'Stand der Beschlüsse zu den § 99-Fällen',
      none: 'Noch kein § 99-Fall',
      cases: (count: number) => `${count} ${count === 1 ? 'Fall' : 'Fälle'}`,
      open: (count: number) => `${count} offen`,
      decided: (decided: number, approved: number, rejected: number, postponed: number) =>
        `${decided} ${decided === 1 ? 'Beschluss' : 'Beschlüsse'} gefasst: ${approved} zugestimmt, ${rejected} verweigert, ${postponed} vertagt`,
      /** „Vorschlag übernehmen“ nennt die Schaltfläche an der SOLL-Kachel (Bereich `tree`) */
      proposals: (count: number) =>
        count === 0
          ? 'Keine Besetzungsvorschläge offen.'
          : `Noch nicht übernommen: ${count} ${count === 1 ? 'Besetzungsvorschlag' : 'Besetzungsvorschläge'}; ` +
            'nach „Vorschlag übernehmen“ beginnt das § 99-Verfahren.',
      show: {
        label: 'Zu den Beschlüssen der Käufer-Niederlassung',
        title: 'Wechselt zur Käufer-Niederlassung und öffnet das Organigramm mit der Beschlussfassung zu den § 99-Maßnahmen',
      },
    },
    documents: {
      legend: 'Beschlussvorlagen',
      intro: 'Beschlussvorlage 1 gehört zur Bank SE, Beschlussvorlage 2 zur Käufer-Niederlassung.',
      bank: 'Beschlussvorlage 1 ansehen (Bank SE)',
      buyer: 'Beschlussvorlage 2 ansehen (Käufer-Niederlassung)',
    },
  },

  /** Bausteine mehrerer Abschnitte */
  common: {
    fte: 'FTE',
    showMore: {
      count: (shown: number, total: number) => `${shown} von ${total} angezeigt`,
      more: (count: number) => `${count} weitere anzeigen`,
      all: (total: number) => `Alle ${total} anzeigen`,
    },
  },
}

export const en: typeof de = {
  entities: {
    bank: 'Bank SE',
    buyer: 'Buyer branch',
  },

  header: {
    title: 'Restructuring cockpit',
    intro:
      'The bilateral view of the partial transfer of undertaking (§ 613a BGB): the three balances, the TSA, the transitional ' +
      'mandate (§ 21a BetrVG) and the build-up of the buyer branch. All figures refer to the active scenario.',
    scenario: (name: string) => `Active scenario: ${name}`,
    status: {
      region: 'Project status',
      bank: (heads: number, fte: string) =>
        `Bank SE: ${heads} ${heads === 1 ? 'head' : 'heads'} · ${fte} FTE in the current state`,
      buyer: (positions: number, fte: string) =>
        `Buyer branch: ${positions} ${positions === 1 ? 'position' : 'positions'} · ${fte} FTE in the target state`,
      buyerMissing: 'Buyer branch: not created yet',
      transferDate: (date: string) => `Transfer date (Day 1): ${date}`,
      transferDateMissing: 'Transfer date (Day 1): not set',
      balancesClean: 'The three balances show no irregularities',
      balancesWarnings: (count: number) => `${count} ${count === 1 ? 'warning' : 'warnings'} in the balances`,
    },
    define: { label: 'Set', title: 'Jumps to the “Transfer date” field in the “Transitional mandate” section' },
  },

  sections: {
    tsa: 'TSA lifecycle (transitional service agreement)',
    explorer: 'Organisation explorer: perimeter triage and maturity',
    scenarios: 'Scenario comparison: management plan and works council counter-proposal',
    matrix: 'Assignment matrix (Bank SE ↔ buyer branch)',
    departures: 'Actual departures (retirement, partial retirement, termination agreement)',
    mandate: 'Transitional mandate (§ 21a BetrVG)',
    buyer: 'Buyer branch: build-up, § 93 BetrVG and acquired rights',
  },

  summary: {
    tsaNone: 'no TSA recorded',
    tsaBound: (fte: string) => `${fte} FTE tied up`,
    matrixHeads: (count: number) => `${count} ${count === 1 ? 'head' : 'heads'}`,
    matrixOpen: (count: number) => `${count} to resolve`,
    departures: (count: number) => `${count} recorded`,
    mandateNone: 'no transfer date',
    buyerMissing: 'not created',
    buyerMandatory: (count: number) => `${count} mandatory ${count === 1 ? 'case' : 'cases'} (§ 93 BetrVG)`,
    buyerClean: 'no mandatory cases (§ 93 BetrVG)',
    buyerEntitlements: (count: number) => `${count} acquired-rights ${count === 1 ? 'warning' : 'warnings'}`,
  },

  entitySwitch: {
    region: 'Company and deadlines',
    legend: 'Company',
    bankTitle: 'Edit the data set of Bank SE (transferring company, former employer)',
    buyerTitle: 'Edit the data set of the buyer branch',
    missing: 'No buyer branch has been created yet.',
    create: {
      label: 'Create in the cockpit',
      title: 'Opens the restructuring cockpit, where the buyer branch can be created from the plan of Bank SE',
    },
    mandateTitle: (status: string) => `${status}. Opens the restructuring cockpit.`,
  },

  balances: {
    region: 'The three balances',
    person: {
      title: 'Headcount balance (heads)',
      intro:
        'Conservation rule: every head of the current state of Bank SE has exactly one status. Labour law counts heads, ' +
        'not FTE (§ 111 BetrVG, § 17 KSchG).',
      ok: 'Conservation rule satisfied',
      violated: (lost: number, conflicts: number) =>
        `Conservation rule violated: ${lost} lost · ${conflicts} double ${conflicts === 1 ? 'assignment' : 'assignments'}`,
      total: (heads: number, fte: string) => `Current heads: ${heads} (${fte} FTE)`,
      caption: 'Heads and FTE by status',
      columns: { state: 'Status', heads: 'Heads' },
      objections: (count: number) => `of which ${count} with an objection (§ 613a para. 6 BGB)`,
      arrivals: (bank: number, buyer: number) =>
        `Arrivals in the target state (not part of the balance): ${bank} at Bank SE, ${buyer} at the buyer branch`,
      empty: 'There are no internal heads in the current state of Bank SE.',
      lost: (count: number) => `Unassigned heads (${count})`,
      conflict: (count: number) => `Heads assigned twice (${count})`,
      more: (count: number) => `… and ${count} more`,
      showLost: 'Show the unassigned heads in the assignment matrix',
      showConflict: 'Show the heads assigned twice in the assignment matrix',
    },
    capacity: {
      title: 'Capacity balance (FTE)',
      intro:
        'Position volume in the active scenario: current = remaining + TSA + transfer + reduction. A planned build-up comes ' +
        'on top at Bank SE.',
      ok: 'Balanced',
      open: (fte: string) => `${fte} FTE not assigned`,
      over: (fte: string) => `${fte} FTE assigned in excess`,
      empty: 'No TOM planned yet. The TOM designer can derive the functional blocks from the current state.',
      openTom: 'Go to the TOM designer',
      caption: 'Position volume of Bank SE and the buyer branch in FTE',
      ist: 'Current state of Bank SE',
      parts: {
        keep: 'Remaining at Bank SE',
        tsa: 'TSA (tied up temporarily)',
        transfer: 'Transfer § 613a',
        cut: 'Net reduction',
      },
      newFte: 'Build-up at Bank SE (new)',
      day1: { label: 'Bank SE on Day 1', hint: 'Remaining + TSA + build-up' },
      afterTsa: { label: 'Bank SE after the TSA ends', hint: 'Remaining + build-up' },
      stranded: {
        label: 'Stranded capacity',
        hint: 'TSA capacity without follow-on business once the TSA has ended',
        afterMonth: (month: number, fte: string) => `after month ${month}: ${fte} FTE`,
      },
      buyer: {
        title: 'Buyer branch',
        transfer: 'Transfer from Bank SE',
        target: 'Target volume per TOM',
        noTarget: 'no TOM',
        buildUp: 'Build-up beyond the transfer',
      },
    },
    functions: {
      title: 'Function balance (operational minimum demand)',
      intro:
        'Does the planned capacity per functional block cover the minimum demand determined by the works council? A shortfall ' +
        'is a process risk and a risk of overload (§ 87 para. 1 no. 7 BetrVG).',
      ok: (count: number) =>
        count === 1 ? 'The recorded function is covered' : `All ${count} recorded functions are covered`,
      gaps: (count: number, fte: string) =>
        `${count} ${count === 1 ? 'function' : 'functions'} below the minimum demand (${fte} FTE gap on Day 1)`,
      afterTsa: (count: number) =>
        `${count} further ${count === 1 ? 'function falls' : 'functions fall'} below it once the TSA has ended`,
      none: 'No minimum demand recorded yet. The TOM designer lets you enter the operational minimum demand (FTE) per functional block.',
      caption: 'Functional blocks with a recorded minimum demand',
      columns: {
        name: 'Function',
        demand: 'Minimum demand',
        day1: 'Staffed on Day 1',
        gapDay1: 'Gap on Day 1',
        afterTsa: 'Staffed after the TSA ends',
        gapAfterTsa: 'Gap after the TSA ends',
      },
    },
  },

  tsa: {
    intro:
      'After the transfer of undertaking, Bank SE provides services for the buyer branch for a limited period. The capacity ' +
      'tied up for this ends with the TSA (stranded capacity).',
    status: {
      unscheduled: 'Not scheduled',
      planned: 'Planned',
      ended: 'Ended',
      active: (month: number, total: number) => `Running: month ${month} of ${total}`,
    },
    none: 'No TSA recorded. The TOM designer lets you enter the TSA capacity (FTE) and the term per functional block.',
    noDate: 'Without a transfer date there is no month counter: the transfer date is set in the “Transitional mandate” section.',
    editInTom: 'Edit in the TOM designer',
    kpi: {
      bound: { label: 'Tied up today', value: (bound: string, total: string) => `${bound} of ${total} FTE` },
      maxMonths: { label: 'Longest term', value: (months: number) => `${months} ${months === 1 ? 'month' : 'months'}` },
      fteMonths: { label: 'FTE months', hint: 'Sum of FTE × months: cost indicator of the TSA' },
      stranded: { label: 'Stranded capacity', hint: 'Capacity without follow-on business once the TSA has ended' },
    },
    phases: {
      label: 'Phases of the TSA',
      phase1: {
        title: 'Phase 1: TSA running',
        detail: (months: number, fte: string) => `Day 1 to month ${months}: ${fte} FTE are tied up at Bank SE`,
      },
      phase2: {
        title: 'Phase 2: after the TSA',
        detail: (month: number, fte: string) => `From month ${month}: ${fte} FTE without follow-on business (stranded capacity)`,
      },
      current: 'current phase',
      progress: (month: number, total: number) => `Month ${month} of ${total}`,
    },
    timeline: {
      caption: 'Course of the tied-up capacity',
      columns: { from: 'From month', bound: 'Tied up (FTE)', stranded: 'Freed up (FTE)' },
    },
    rows: {
      caption: 'Functional blocks with a TSA',
      columns: {
        name: 'Functional block',
        months: 'Term (months)',
        fteMonths: 'FTE months',
        free: 'Free from month',
      },
    },
    warning: {
      copy: 'Copy warning',
      copied: 'Copied',
      failed: 'Copying not possible',
    },
  },

  matrix: {
    intro:
      'Every head of the current state of Bank SE with its status, the positions in the target state of both companies and ' +
      'the legal basis. Heads assigned twice and unassigned heads are errors that need to be resolved.',
    search: { label: 'Search people', placeholder: 'Name, personnel number, position or department' },
    filter: {
      legend: 'Filter by status',
      all: 'All',
      short: {
        retained: 'Remaining',
        transferred: 'Transfer',
        pool1: 'Pool 1',
        pool2: 'Pool 2',
        departed: 'Departed',
        conflict: 'Double-assigned',
        lost: 'Lost',
      },
    },
    chip: (label: string, count: number) => `${label} (${count})`,
    table: {
      region: 'Assignment of the heads',
      caption: 'Assignment of the heads of the current state of Bank SE',
      columns: {
        person: 'Person',
        ist: 'Current position',
        bank: 'Target Bank SE',
        buyer: 'Target buyer branch',
        state: 'Status',
        basis: 'Legal basis / works council procedure',
      },
    },
    proposal: (id: string) => `Proposal: ${id}`,
    result: (count: number, total: number) => `${count} of ${total} ${total === 1 ? 'head' : 'heads'}`,
    empty: 'No person matches the filter and the search.',
    emptyAll: 'There are no internal heads in the current state of Bank SE.',
  },

  departures: {
    intro:
      'Anyone who leaves in an orderly way (retirement, partial retirement, termination agreement, resignation) counts as a ' +
      'departure in the headcount balance and not as a lost head.',
    list: {
      caption: 'Recorded departures',
      columns: { person: 'Person', position: 'Current position', reason: 'Reason', note: 'Comment', remove: 'Remove' },
      reasonLabel: (name: string) => `Reason for the departure of ${name}`,
      noteLabel: (name: string) => `Comment on the departure of ${name}`,
      notePlaceholder: 'e.g. leaving date',
      remove: (name: string) => `Remove the departure of ${name}`,
      removeTitle: 'Remove entry (Undo possible)',
      empty: 'No departure recorded yet.',
      unnamed: 'unnamed',
    },
    add: {
      legend: 'Record a departure',
      search: { label: 'Search a person', placeholder: 'Name, personnel number or position' },
      reason: 'Reason',
      note: { label: 'Comment (optional)', placeholder: 'e.g. leaving date' },
      suggestions: 'Suggestions: heads without an assignment',
      results: (count: number) => `${count} ${count === 1 ? 'match' : 'matches'}`,
      none: 'No person found.',
      hint: 'Enter a name, personnel number or position to search for a head of the current state of Bank SE.',
      more: (count: number) => `… and ${count} more ${count === 1 ? 'match' : 'matches'}: narrow the search`,
      button: 'Record',
      buttonLabel: (name: string) => `Record ${name} as departed`,
    },
  },

  mandate: {
    fields: {
      transferDate: {
        label: 'Transfer date (Day 1)',
        hint:
          'Date on which the split takes effect: the months of the TSA and the deadline of the transitional mandate are ' +
          'counted from this date. The entry applies to the whole project.',
      },
      committee: {
        label: 'Election committee appointed',
        hint: 'The works council must appoint election committees without delay (§ 21a para. 1 BetrVG). The traffic light stays, only the urgency note disappears.',
      },
      extended: {
        label: 'Transitional mandate extended by six months',
        hint: 'Only possible by works agreement or collective agreement and before the deadline expires; twelve months in total at most.',
      },
    },
    tracker: {
      region: 'Deadline watch',
      none: 'Without a valid transfer date there is no deadline counter. Please enter the transfer date.',
      progress: (elapsed: number, total: number) =>
        `${elapsed} of ${total} days of the deadline ${elapsed === 1 ? 'has' : 'have'} elapsed`,
      dates: {
        transferDate: 'Transfer date',
        baseEnd: 'Latest end after six months',
        extendedEnd: 'Latest end if extended (twelve months)',
        end: 'Latest end (applicable deadline)',
        daysLeft: 'Days left',
      },
    },
    compact: {
      chip: (status: string) => `§ 21a BetrVG: ${status}`,
      running: (days: number) => `${days} ${days === 1 ? 'day' : 'days'} left`,
      endsToday: 'ends today',
      expired: 'expired',
      notStarted: (days: number) => `transfer date in ${days} ${days === 1 ? 'day' : 'days'}`,
    },
    urgency: { green: 'Traffic light green', yellow: 'Traffic light yellow', red: 'Traffic light red', expired: 'Deadline expired' },
    rule: 'Rule',
  },

  buyer: {
    missing:
      'The buyer branch has not been created yet. It is created as a separate data set from the plan of Bank SE ' +
      '(transferring positions, Pool 2 and target TOM) and can then be edited freely.',
    actions: {
      region: 'Data set of the buyer branch',
      create: {
        label: 'Create from the plan of Bank SE …',
        title: 'Opens the options of the transition export and creates the buyer branch as a separate data set',
      },
      refresh: {
        label: 'Derive again from the plan of Bank SE …',
        title: 'Replaces the data set of the buyer branch with a new extract from the plan of Bank SE (with confirmation)',
      },
      export: { label: 'Export buyer XML', title: 'Saves the data set of the buyer branch as a separate XML file' },
      load: { label: 'Load buyer XML …', title: 'Loads a saved data set of the buyer branch from an XML file' },
    },
    buildUp: {
      title: 'Build-up on Day 1 and Day 100',
      day1: {
        label: 'Day 1',
        detail: (positions: number, fte: string, heads: number, proposals: number) =>
          `${positions} ${positions === 1 ? 'position' : 'positions'} (${fte} FTE) staffed or covered by a staffing proposal: ` +
          `${heads} ${heads === 1 ? 'head' : 'heads'}, ${proposals} ${proposals === 1 ? 'proposal' : 'proposals'}`,
      },
      day100: {
        label: 'Day 100',
        detail: (positions: number, fte: string) =>
          `${positions} ${positions === 1 ? 'position' : 'positions'} (${fte} FTE) open: to be filled through internal job posting`,
      },
      total: (positions: number, fte: string) =>
        `Total: ${positions} ${positions === 1 ? 'position' : 'positions'} with ${fte} FTE in the target state of the buyer branch`,
    },
    posting: {
      title: 'Job posting monitor (§ 93 BetrVG)',
      intro:
        'The works council can demand that vacancies are advertised within the establishment before they are filled. A ' +
        'staffing proposal from the transfer of undertaking (§ 613a BGB) covers the position.',
      mandatory: (count: number, fte: string) =>
        `${count} mandatory ${count === 1 ? 'case' : 'cases'} with ${fte} FTE of capacity to fill`,
      covered: (count: number) =>
        `${count} ${count === 1 ? 'position' : 'positions'} covered by staffing proposals from the transfer of undertaking`,
      none: 'No position with free capacity: no mandatory case.',
      letter: {
        label: 'Show request letter',
        title: (note: string) =>
          `Shows the works council’s letter to the employer requesting internal job posting. ${note}`,
        disabled: 'Without mandatory cases there is no letter.',
      },
      caption: 'Positions of the buyer branch with free capacity',
      columns: {
        position: 'Position',
        title: 'Title',
        department: 'Department',
        grade: 'Grade',
        location: 'Location',
        free: 'Free (FTE)',
        toFill: 'To fill (FTE)',
        status: 'Status',
      },
      status: { mandatory: 'Mandatory case', covered: 'Covered by a proposal', partVacant: 'Part-vacancy' },
      proposals: (names: string) => `Proposal: ${names}`,
    },
    entitlements: {
      title: 'Acquired rights radar (§ 613a para. 1 BGB)',
      intro:
        'Every person at the buyer branch is compared with their previous position: grading and working time must not be ' +
        'reduced.',
      none: 'No deviation from the previous terms of the employment contract found.',
      summary: (warnings: number, infos: number) =>
        `${warnings} ${warnings === 1 ? 'warning' : 'warnings'}, ${infos} ${infos === 1 ? 'note' : 'notes'}`,
      severity: { warning: 'Warning', info: 'Note' },
      route: (from: string, to: string) => `${from} → ${to}`,
      viaProposal: 'as a staffing proposal',
    },
    consent: {
      title: '§ 99 BetrVG: initial grading and hiring at the buyer branch',
      intro:
        'Every person who fills a position at the buyer branch needs a resolution of the works council (§ 99 BetrVG): initial ' +
        'grading and hiring with the acquired rights preserved (§ 613a para. 1 BGB).',
      region: 'Status of the decisions on the § 99 cases',
      none: 'No § 99 case yet',
      cases: (count: number) => `${count} ${count === 1 ? 'case' : 'cases'}`,
      open: (count: number) => `${count} open`,
      decided: (decided: number, approved: number, rejected: number, postponed: number) =>
        `${decided} ${decided === 1 ? 'decision' : 'decisions'} taken: ${approved} consented, ${rejected} refused, ${postponed} deferred`,
      proposals: (count: number) =>
        count === 0
          ? 'No staffing proposals outstanding.'
          : `Not yet accepted: ${count} staffing ${count === 1 ? 'proposal' : 'proposals'}; ` +
            'the § 99 procedure starts with “Accept proposal”.',
      show: {
        label: 'Go to the decisions of the buyer branch',
        title: 'Switches to the buyer branch and opens the org chart with the decisions on the § 99 measures',
      },
    },
    documents: {
      legend: 'Resolution templates',
      intro: 'Resolution template 1 belongs to Bank SE, resolution template 2 to the buyer branch.',
      bank: 'View resolution template 1 (Bank SE)',
      buyer: 'View resolution template 2 (buyer branch)',
    },
  },

  common: {
    fte: 'FTE',
    showMore: {
      count: (shown: number, total: number) => `${shown} of ${total} shown`,
      more: (count: number) => `Show ${count} more`,
      all: (total: number) => `Show all ${total}`,
    },
  },
}

export const fr: typeof de = {
  entities: {
    bank: 'Bank SE',
    buyer: 'Succursale de l’acquéreur',
  },

  header: {
    title: 'Cockpit de restructuration',
    intro:
      'La vue bilatérale du transfert partiel d’entreprise (§ 613a BGB)\u00A0: les trois bilans, le TSA, le mandat transitoire ' +
      '(§ 21a BetrVG) et la montée en charge de la succursale de l’acquéreur. Tous les chiffres se rapportent au scénario actif.',
    scenario: (name: string) => `Scénario actif\u00A0: ${name}`,
    status: {
      region: 'État du projet',
      bank: (heads: number, fte: string) =>
        `Bank SE\u00A0: ${heads} ${heads < 2 ? 'tête' : 'têtes'} · ${fte} ETP dans la situation actuelle`,
      buyer: (positions: number, fte: string) =>
        `Succursale de l’acquéreur\u00A0: ${positions} ${positions < 2 ? 'poste' : 'postes'} · ${fte} ETP dans la situation cible`,
      buyerMissing: 'Succursale de l’acquéreur\u00A0: pas encore créée',
      transferDate: (date: string) => `Date du transfert (Jour 1)\u00A0: ${date}`,
      transferDateMissing: 'Date du transfert (Jour 1)\u00A0: non définie',
      balancesClean: 'Les trois bilans ne présentent aucune anomalie',
      balancesWarnings: (count: number) =>
        `${count} ${count < 2 ? 'avertissement' : 'avertissements'} dans les bilans`,
    },
    define: {
      label: 'Définir',
      title: 'Accède au champ «\u00A0Date du transfert\u00A0» de la section «\u00A0Mandat transitoire\u00A0»',
    },
  },

  sections: {
    tsa: 'Cycle de vie du TSA (contrat de services transitoires)',
    explorer: 'Explorateur de l’organisation\u00A0: triage du périmètre et maturité',
    scenarios: 'Comparaison de scénarios\u00A0: plan de la direction et contre-proposition du comité d’entreprise',
    matrix: 'Matrice d’affectation (Bank SE ↔ succursale de l’acquéreur)',
    departures: 'Départs effectifs (retraite, retraite progressive, rupture conventionnelle)',
    mandate: 'Mandat transitoire (§ 21a BetrVG)',
    buyer: 'Succursale de l’acquéreur\u00A0: montée en charge, § 93 BetrVG et droits acquis',
  },

  summary: {
    tsaNone: 'aucun TSA saisi',
    tsaBound: (fte: string) => `${fte} ETP mobilisés`,
    matrixHeads: (count: number) => `${count} ${count < 2 ? 'tête' : 'têtes'}`,
    matrixOpen: (count: number) => `${count} à clarifier`,
    departures: (count: number) => `${count} ${count < 2 ? 'saisi' : 'saisis'}`,
    mandateNone: 'pas de date du transfert',
    buyerMissing: 'non créée',
    buyerMandatory: (count: number) =>
      `${count} ${count < 2 ? 'cas obligatoire' : 'cas obligatoires'} (§ 93 BetrVG)`,
    buyerClean: 'aucun cas obligatoire (§ 93 BetrVG)',
    buyerEntitlements: (count: number) =>
      `${count} ${count < 2 ? 'avertissement' : 'avertissements'} sur les droits acquis`,
  },

  entitySwitch: {
    region: 'Société et délais',
    legend: 'Société',
    bankTitle: 'Modifier le jeu de données de Bank SE (société cédante, ancien employeur)',
    buyerTitle: 'Modifier le jeu de données de la succursale de l’acquéreur',
    missing: 'Aucune succursale de l’acquéreur n’a encore été créée.',
    create: {
      label: 'Créer dans le cockpit',
      title:
        'Ouvre le cockpit de restructuration, où la succursale de l’acquéreur peut être créée à partir du plan de Bank SE',
    },
    mandateTitle: (status: string) => `${status}. Ouvre le cockpit de restructuration.`,
  },

  balances: {
    region: 'Les trois bilans',
    person: {
      title: 'Bilan des effectifs (têtes)',
      intro:
        'Règle de conservation\u00A0: chaque tête de la situation actuelle de Bank SE a exactement un statut. Le droit du ' +
        'travail compte les têtes, pas les ETP (§ 111 BetrVG, § 17 KSchG).',
      ok: 'Règle de conservation respectée',
      violated: (lost: number, conflicts: number) =>
        `Règle de conservation violée\u00A0: ${lost} ${lost < 2 ? 'perdue' : 'perdues'} · ${conflicts} en double affectation`,
      total: (heads: number, fte: string) => `Têtes actuelles\u00A0: ${heads} (${fte} ETP)`,
      caption: 'Têtes et ETP par statut',
      columns: { state: 'Statut', heads: 'Têtes' },
      objections: (count: number) => `dont ${count} avec opposition (§ 613a al. 6 BGB)`,
      arrivals: (bank: number, buyer: number) =>
        `Arrivées dans la situation cible (hors bilan)\u00A0: ${bank} chez Bank SE, ${buyer} auprès de la succursale de l’acquéreur`,
      empty: 'La situation actuelle de Bank SE ne compte aucune tête interne.',
      lost: (count: number) => `Têtes non affectées (${count})`,
      conflict: (count: number) => `Têtes affectées deux fois (${count})`,
      more: (count: number) => `… et ${count} ${count < 2 ? 'autre' : 'autres'}`,
      showLost: 'Afficher les têtes non affectées dans la matrice d’affectation',
      showConflict: 'Afficher les têtes affectées deux fois dans la matrice d’affectation',
    },
    capacity: {
      title: 'Bilan des capacités (ETP)',
      intro:
        'Volume de postes dans le scénario actif\u00A0: situation actuelle = maintien + TSA + transfert + réduction. Une ' +
        'création prévue s’ajoute chez Bank SE.',
      ok: 'Bilan équilibré',
      open: (fte: string) => `${fte} ETP non affectés`,
      over: (fte: string) => `${fte} ETP affectés en trop`,
      empty: 'Aucun TOM planifié pour l’instant. Le concepteur TOM peut dériver les blocs fonctionnels de la situation actuelle.',
      openTom: 'Aller au concepteur TOM',
      caption: 'Volume de postes de Bank SE et de la succursale de l’acquéreur en ETP',
      ist: 'Situation actuelle de Bank SE',
      parts: {
        keep: 'Maintien chez Bank SE',
        tsa: 'TSA (mobilisés temporairement)',
        transfer: 'Transfert § 613a',
        cut: 'Réduction nette',
      },
      newFte: 'Création chez Bank SE (nouveaux postes)',
      day1: { label: 'Bank SE au Jour 1', hint: 'Maintien + TSA + création' },
      afterTsa: { label: 'Bank SE après la fin du TSA', hint: 'Maintien + création' },
      stranded: {
        label: 'Capacité résiduelle («\u00A0stranded capacity\u00A0»)',
        hint: 'Capacité du TSA sans activité de suite une fois le TSA terminé',
        afterMonth: (month: number, fte: string) => `après le mois ${month}\u00A0: ${fte} ETP`,
      },
      buyer: {
        title: 'Succursale de l’acquéreur',
        transfer: 'Transfert depuis Bank SE',
        target: 'Volume cible selon le TOM',
        noTarget: 'pas de TOM',
        buildUp: 'Création au-delà du transfert',
      },
    },
    functions: {
      title: 'Bilan des fonctions (besoin minimal opérationnel)',
      intro:
        'La capacité prévue par bloc fonctionnel couvre-t-elle le besoin minimal déterminé par le comité d’entreprise\u00A0? ' +
        'Une couverture insuffisante est un risque pour les processus et un risque de surcharge (§ 87 al. 1 n° 7 BetrVG).',
      ok: (count: number) =>
        count < 2 ? 'La fonction saisie est couverte' : `Les ${count} fonctions saisies sont couvertes`,
      gaps: (count: number, fte: string) =>
        `${count} ${count < 2 ? 'fonction' : 'fonctions'} sous le besoin minimal (${fte} ETP manquants au Jour 1)`,
      afterTsa: (count: number) =>
        `${count} ${count < 2 ? 'autre fonction passe' : 'autres fonctions passent'} en dessous à la fin du TSA`,
      none: 'Aucun besoin minimal saisi pour l’instant. Le concepteur TOM permet de saisir le besoin minimal opérationnel (ETP) par bloc fonctionnel.',
      caption: 'Blocs fonctionnels avec besoin minimal saisi',
      columns: {
        name: 'Fonction',
        demand: 'Besoin minimal',
        day1: 'Pourvu au Jour 1',
        gapDay1: 'Écart au Jour 1',
        afterTsa: 'Pourvu après la fin du TSA',
        gapAfterTsa: 'Écart après la fin du TSA',
      },
    },
  },

  tsa: {
    intro:
      'Après le transfert d’entreprise, Bank SE fournit pour une durée limitée des services à la succursale de l’acquéreur. ' +
      'La capacité mobilisée à cet effet disparaît avec le TSA (capacité résiduelle).',
    status: {
      unscheduled: 'Non planifié',
      planned: 'Prévu',
      ended: 'Terminé',
      active: (month: number, total: number) => `En cours\u00A0: mois ${month} sur ${total}`,
    },
    none: 'Aucun TSA saisi. Le concepteur TOM permet de saisir la capacité du TSA (ETP) et la durée par bloc fonctionnel.',
    noDate:
      'Sans date du transfert, il n’y a pas de compteur de mois\u00A0: la date du transfert se saisit dans la section «\u00A0Mandat transitoire\u00A0».',
    editInTom: 'Modifier dans le concepteur TOM',
    kpi: {
      bound: { label: 'Mobilisés aujourd’hui', value: (bound: string, total: string) => `${bound} sur ${total} ETP` },
      maxMonths: { label: 'Durée la plus longue', value: (months: number) => `${months} mois` },
      fteMonths: { label: 'ETP-mois', hint: 'Somme ETP × mois\u00A0: indicateur de coût du TSA' },
      stranded: { label: 'Capacité résiduelle', hint: 'Capacité sans activité de suite une fois le TSA terminé' },
    },
    phases: {
      label: 'Phases du TSA',
      phase1: {
        title: 'Phase 1\u00A0: TSA en cours',
        detail: (months: number, fte: string) =>
          `Jour 1 jusqu’au mois ${months}\u00A0: ${fte} ETP sont mobilisés chez Bank SE`,
      },
      phase2: {
        title: 'Phase 2\u00A0: après le TSA',
        detail: (month: number, fte: string) =>
          `À partir du mois ${month}\u00A0: ${fte} ETP sans activité de suite (capacité résiduelle)`,
      },
      current: 'phase actuelle',
      progress: (month: number, total: number) => `Mois ${month} sur ${total}`,
    },
    timeline: {
      caption: 'Évolution de la capacité mobilisée',
      columns: { from: 'À partir du mois', bound: 'Mobilisés (ETP)', stranded: 'Libérés (ETP)' },
    },
    rows: {
      caption: 'Blocs fonctionnels avec TSA',
      columns: {
        name: 'Bloc fonctionnel',
        months: 'Durée (mois)',
        fteMonths: 'ETP-mois',
        free: 'Libre à partir du mois',
      },
    },
    warning: {
      copy: 'Copier l’avertissement',
      copied: 'Copié',
      failed: 'Copie impossible',
    },
  },

  matrix: {
    intro:
      'Chaque tête de la situation actuelle de Bank SE avec son statut, les postes dans la situation cible des deux sociétés ' +
      'et la base juridique. Les têtes affectées deux fois et les têtes non affectées sont des erreurs à clarifier.',
    search: { label: 'Rechercher des personnes', placeholder: 'Nom, matricule, poste ou département' },
    filter: {
      legend: 'Filtrer par statut',
      all: 'Toutes',
      short: {
        retained: 'Maintien',
        transferred: 'Transfert',
        pool1: 'Pool 1',
        pool2: 'Pool 2',
        departed: 'Départs',
        conflict: 'Doublons',
        lost: 'Perdues',
      },
    },
    chip: (label: string, count: number) => `${label} (${count})`,
    table: {
      region: 'Affectation des têtes',
      caption: 'Affectation des têtes de la situation actuelle de Bank SE',
      columns: {
        person: 'Personne',
        ist: 'Poste actuel',
        bank: 'Cible Bank SE',
        buyer: 'Cible succursale de l’acquéreur',
        state: 'Statut',
        basis: 'Base juridique / procédure du comité d’entreprise',
      },
    },
    proposal: (id: string) => `Proposition\u00A0: ${id}`,
    result: (count: number, total: number) => `${count} sur ${total} ${total < 2 ? 'tête' : 'têtes'}`,
    empty: 'Aucune personne ne correspond au filtre et à la recherche.',
    emptyAll: 'La situation actuelle de Bank SE ne compte aucune tête interne.',
  },

  departures: {
    intro:
      'Une personne qui part de manière organisée (retraite, retraite progressive, rupture conventionnelle, démission) compte ' +
      'comme départ dans le bilan des effectifs et non comme tête perdue.',
    list: {
      caption: 'Départs saisis',
      columns: { person: 'Personne', position: 'Poste actuel', reason: 'Motif', note: 'Remarque', remove: 'Retirer' },
      reasonLabel: (name: string) => `Motif du départ de ${name}`,
      noteLabel: (name: string) => `Remarque sur le départ de ${name}`,
      notePlaceholder: 'p. ex. date de départ',
      remove: (name: string) => `Retirer le départ de ${name}`,
      removeTitle: 'Retirer l’entrée (possibilité de défaire)',
      empty: 'Aucun départ saisi pour l’instant.',
      unnamed: 'sans nom',
    },
    add: {
      legend: 'Saisir un départ',
      search: { label: 'Rechercher une personne', placeholder: 'Nom, matricule ou poste' },
      reason: 'Motif',
      note: { label: 'Remarque (facultatif)', placeholder: 'p. ex. date de départ' },
      suggestions: 'Suggestions\u00A0: têtes sans affectation',
      results: (count: number) => `${count} ${count < 2 ? 'résultat' : 'résultats'}`,
      none: 'Aucune personne trouvée.',
      hint: 'Saisissez un nom, un matricule ou un poste pour rechercher une tête de la situation actuelle de Bank SE.',
      more: (count: number) => `… et ${count} ${count < 2 ? 'autre résultat' : 'autres résultats'}\u00A0: affiner la recherche`,
      button: 'Saisir',
      buttonLabel: (name: string) => `Saisir le départ de ${name}`,
    },
  },

  mandate: {
    fields: {
      transferDate: {
        label: 'Date du transfert (Jour 1)',
        hint:
          'Date de prise d’effet de la scission\u00A0: les mois du TSA et le délai du mandat transitoire se comptent à ' +
          'partir de cette date. Cette information s’applique à l’ensemble du projet.',
      },
      committee: {
        label: 'Commission électorale désignée',
        hint: 'Le comité d’entreprise doit désigner sans délai des commissions électorales (§ 21a al. 1 BetrVG). Le feu reste, seul l’avis d’urgence disparaît.',
      },
      extended: {
        label: 'Mandat transitoire prolongé de six mois',
        hint: 'Possible uniquement par accord d’entreprise ou convention collective et avant l’expiration du délai\u00A0; durée totale de douze mois au maximum.',
      },
    },
    tracker: {
      region: 'Veille des délais',
      none: 'Sans date du transfert valide, il n’y a pas de compteur de délai. Veuillez saisir la date du transfert.',
      progress: (elapsed: number, total: number) =>
        `${elapsed} ${elapsed < 2 ? 'jour' : 'jours'} sur ${total} du délai ${elapsed < 2 ? 'est écoulé' : 'sont écoulés'}`,
      dates: {
        transferDate: 'Date du transfert',
        baseEnd: 'Fin au plus tard après six mois',
        extendedEnd: 'Fin au plus tard en cas de prolongation (douze mois)',
        end: 'Fin au plus tard (délai applicable)',
        daysLeft: 'Jours restants',
      },
    },
    compact: {
      chip: (status: string) => `§ 21a BetrVG\u00A0: ${status}`,
      running: (days: number) => `encore ${days} ${days < 2 ? 'jour' : 'jours'}`,
      endsToday: 'prend fin aujourd’hui',
      expired: 'expiré',
      notStarted: (days: number) => `date du transfert dans ${days} ${days < 2 ? 'jour' : 'jours'}`,
    },
    urgency: { green: 'Feu vert', yellow: 'Feu orange', red: 'Feu rouge', expired: 'Délai expiré' },
    rule: 'Règle',
  },

  buyer: {
    missing:
      'La succursale de l’acquéreur n’a pas encore été créée. Elle est créée comme jeu de données distinct à partir du plan ' +
      'de Bank SE (postes transférés, Pool 2 et TOM cible) et peut ensuite être modifiée librement.',
    actions: {
      region: 'Jeu de données de la succursale de l’acquéreur',
      create: {
        label: 'Créer à partir du plan de Bank SE …',
        title:
          'Ouvre les options de l’export de transition et crée la succursale de l’acquéreur comme jeu de données distinct',
      },
      refresh: {
        label: 'Dériver à nouveau du plan de Bank SE …',
        title:
          'Remplace le jeu de données de la succursale de l’acquéreur par un nouvel extrait du plan de Bank SE (avec confirmation)',
      },
      export: {
        label: 'Exporter le XML de l’acquéreur',
        title: 'Enregistre le jeu de données de la succursale de l’acquéreur dans un fichier XML distinct',
      },
      load: {
        label: 'Charger le XML de l’acquéreur …',
        title: 'Charge un jeu de données enregistré de la succursale de l’acquéreur depuis un fichier XML',
      },
    },
    buildUp: {
      title: 'Montée en charge au Jour 1 et au Jour 100',
      day1: {
        label: 'Jour 1',
        detail: (positions: number, fte: string, heads: number, proposals: number) =>
          `${positions} ${positions < 2 ? 'poste' : 'postes'} (${fte} ETP) ${positions < 2 ? 'pourvu ou couvert' : 'pourvus ou couverts'} par une proposition d’affectation\u00A0: ` +
          `${heads} ${heads < 2 ? 'tête' : 'têtes'}, ${proposals} ${proposals < 2 ? 'proposition' : 'propositions'}`,
      },
      day100: {
        label: 'Jour 100',
        detail: (positions: number, fte: string) =>
          `${positions} ${positions < 2 ? 'poste' : 'postes'} (${fte} ETP) ${positions < 2 ? 'ouvert' : 'ouverts'}\u00A0: à pourvoir par publication interne`,
      },
      total: (positions: number, fte: string) =>
        `Total\u00A0: ${positions} ${positions < 2 ? 'poste' : 'postes'} avec ${fte} ETP dans la situation cible de la succursale de l’acquéreur`,
    },
    posting: {
      title: 'Suivi des publications (§ 93 BetrVG)',
      intro:
        'Le comité d’entreprise peut exiger que les postes à pourvoir soient publiés au sein de l’établissement avant d’être ' +
        'pourvus. Une proposition d’affectation issue du transfert d’entreprise (§ 613a BGB) couvre le poste.',
      mandatory: (count: number, fte: string) =>
        `${count} ${count < 2 ? 'cas obligatoire' : 'cas obligatoires'} avec ${fte} ETP de capacité à pourvoir`,
      covered: (count: number) =>
        `${count} ${count < 2 ? 'poste couvert' : 'postes couverts'} par des propositions d’affectation issues du transfert d’entreprise`,
      none: 'Aucun poste avec capacité libre\u00A0: aucun cas obligatoire.',
      letter: {
        label: 'Afficher le courrier de demande',
        title: (note: string) =>
          `Affiche le courrier du comité d’entreprise à l’employeur exigeant la publication interne. ${note}`,
        disabled: 'Sans cas obligatoire, il n’y a pas de courrier.',
      },
      caption: 'Postes de la succursale de l’acquéreur avec capacité libre',
      columns: {
        position: 'Poste',
        title: 'Intitulé',
        department: 'Département',
        grade: 'Grade',
        location: 'Site',
        free: 'Libre (ETP)',
        toFill: 'À pourvoir (ETP)',
        status: 'Statut',
      },
      status: { mandatory: 'Cas obligatoire', covered: 'Couvert par une proposition', partVacant: 'Vacance partielle' },
      proposals: (names: string) => `Proposition\u00A0: ${names}`,
    },
    entitlements: {
      title: 'Radar des droits acquis (§ 613a al. 1 BGB)',
      intro:
        'Chaque personne de la succursale de l’acquéreur est comparée à son poste précédent\u00A0: le classement et le ' +
        'temps de travail ne doivent pas être réduits.',
      none: 'Aucun écart par rapport aux conditions actuelles du contrat de travail constaté.',
      summary: (warnings: number, infos: number) =>
        `${warnings} ${warnings < 2 ? 'avertissement' : 'avertissements'}, ${infos} ${infos < 2 ? 'remarque' : 'remarques'}`,
      severity: { warning: 'Avertissement', info: 'Remarque' },
      route: (from: string, to: string) => `${from} → ${to}`,
      viaProposal: 'comme proposition d’affectation',
    },
    consent: {
      title: '§ 99 BetrVG\u00A0: classement initial et embauche à la succursale de l’acquéreur',
      intro:
        'Chaque personne qui occupe un poste à la succursale de l’acquéreur requiert une décision du comité d’entreprise ' +
        '(§ 99 BetrVG)\u00A0: classement initial et embauche dans le respect des droits acquis (§ 613a al. 1 BGB).',
      region: 'État des décisions sur les cas § 99',
      none: 'Aucun cas § 99 pour l’instant',
      cases: (count: number) => `${count} cas`,
      open: (count: number) => `${count} ${count < 2 ? 'ouvert' : 'ouverts'}`,
      decided: (decided: number, approved: number, rejected: number, postponed: number) =>
        `${decided} ${decided < 2 ? 'décision prise' : 'décisions prises'}\u00A0: ` +
        `${approved} ${approved < 2 ? 'accord' : 'accords'}, ${rejected} refus, ${postponed} ${postponed < 2 ? 'report' : 'reports'}`,
      proposals: (count: number) =>
        count === 0
          ? 'Aucune proposition d’affectation en attente.'
          : `Pas encore ${count < 2 ? 'acceptée' : 'acceptées'}\u00A0: ${count} ${count < 2 ? 'proposition d’affectation' : 'propositions d’affectation'}\u00A0; ` +
            'la procédure du § 99 commence avec «\u00A0Accepter la proposition\u00A0».',
      show: {
        label: 'Aller aux décisions de la succursale de l’acquéreur',
        title:
          'Passe à la succursale de l’acquéreur et ouvre l’organigramme avec les décisions sur les mesures du § 99',
      },
    },
    documents: {
      legend: 'Modèles de décision',
      intro: 'Le modèle de décision 1 concerne Bank SE, le modèle de décision 2 la succursale de l’acquéreur.',
      bank: 'Afficher le modèle de décision 1 (Bank SE)',
      buyer: 'Afficher le modèle de décision 2 (succursale de l’acquéreur)',
    },
  },

  common: {
    fte: 'ETP',
    showMore: {
      count: (shown: number, total: number) => `${shown} sur ${total} affichés`,
      more: (count: number) => `Afficher ${count} ${count < 2 ? 'autre' : 'autres'}`,
      all: (total: number) => `Tout afficher (${total})`,
    },
  },
}

export const TEXTS: Readonly<Record<Locale, typeof de>> = { de, en, fr }

/**
 * Wortlaute, die in der Sprache bewusst wie im Deutschen lauten: Eigennamen („Bank SE“), Fachbegriffe („Pool 1“, „Day 1“),
 * Spaltenköpfe wie „Person“ oder „Status“ sowie Vorlagen, die nur Platzhalter und Satzzeichen enthalten.
 */
export const exemptions: AreaExemptions = {
  sameAsGerman: {
    en: [
      'entities.bank',
      'common.fte',
      'matrix.filter.short.pool1',
      'matrix.filter.short.pool2',
      'matrix.chip',
      'matrix.table.columns.person',
      'departures.list.columns.person',
      'mandate.compact.chip',
      'buyer.buildUp.day1.label',
      'buyer.buildUp.day100.label',
      'buyer.posting.columns.grade',
      'buyer.posting.columns.status',
      'buyer.entitlements.route',
    ],
    fr: ['entities.bank', 'matrix.filter.short.pool1', 'matrix.filter.short.pool2', 'matrix.chip', 'buyer.posting.columns.grade', 'buyer.entitlements.route'],
  },
  placeholders: [],
  samples: {},
}
