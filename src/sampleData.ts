import type { MeetingMeta, OrgTree, TomCapability } from './types.ts'
import { parseQuickInput } from './utils/quickInput.ts'
import { reverseEngineerTom } from './utils/tom.ts'

/** Frei erfundene Beispieldaten für die Schnelleingabe – keine realen Personen. */
export const SAMPLE_QUICK_INPUT = `P001; Dr. Anna Beispiel; Bereichsleitung PWM; FRA; 14; COO PWM
  P002; Bernd Muster; Head of Ordering; FRA; 12; Ordering
    P003; Carla Test; Sachbearbeiterin Ordering; FRA; 9
    P004; David Modell; Sachbearbeiter Ordering; DUS; 9
  P005; Emil Probe; Sachbearbeiter Client Output; FRA; 9
  P006; Fatima Demo; Referentin Reporting; FRA; 10
  P007; Gregor Exempel; Referent Regulatorik; HAM; 10
  P008; Hanna Vorlage; Head of Client Services; PAR; 12; Client Services
    P009; Ivo Schablone; Analyst Client Services; PAR; 8
    P010; Jana Fall; Analystin Client Services; TUN; 7
    P011; Karl Extern; Berater Prozesse; EXT
`

/** Ein vollständiges Beispielszenario: Organisation, Sitzungsdaten und TOM, das sich mit einem Klick laden lässt. */
export interface SampleScenario {
  /** Name in der Auswahl der Oberfläche */
  label: string
  /** Kontext des Szenarios, in der Oberfläche unter der Auswahl */
  description: string
  meta: MeetingMeta
  /** IST-Organisation; das SOLL startet als Kopie */
  ist: OrgTree
  /** Vorbereitetes TOM mit der Planung des SOLL */
  tom: TomCapability[]
}

/**
 * Zahlungsverkehr (ZV) einer Bank mit 1.000 Mitarbeitenden: zehn Stellen mit zehn Personen, frei erfunden. Die Titel
 * sind so gewählt, dass das Reverse Engineering vier Funktionsblöcke ergibt (Führung, Inland/SEPA, Kredit, Auslands-ZV).
 */
const HYBRID_BANK_INPUT = `ID;Name;Titel;Standort;Grade;Abteilung;INT/EXT;Manager-ID;Personalnummer;Strukturrolle
ZV01;Martin Leiter;Gruppenleitung Zahlungsverkehr;FRA;12;Zahlungsverkehr;INT;;b20001;Gruppenleitung
ZV02;Sabine Schulz;Sachbearbeiterin Inlands- & SEPA-Zahlungsverkehr;FRA;9;;INT;ZV01;b20002;
ZV03;Thomas Becker;Sachbearbeiter Inlands- & SEPA-Zahlungsverkehr;FRA;9;;INT;ZV01;b20003;
ZV04;Laura Hoffmann;Sachbearbeiterin Inlands- & SEPA-Zahlungsverkehr;FRA;9;;INT;ZV01;b20004;
ZV05;Jan Klein;Sachbearbeiter Inlands- & SEPA-Zahlungsverkehr;FRA;8;;INT;ZV01;b20005;
ZV06;Petra Richter;Spezialistin Kredit- & Darlehensabwicklung ZV;FRA;10;;INT;ZV01;b20006;
ZV07;Lukas Wolf;Spezialist Kredit- & Darlehensabwicklung ZV;FRA;10;;INT;ZV01;b20007;
ZV08;Nina Neumann;Sachbearbeiterin Kredit- & Darlehensabwicklung ZV;FRA;9;;INT;ZV01;b20008;
ZV09;Stefan Braun;Spezialist Auslands-ZV & SWIFT;FRA;11;;INT;ZV01;b20009;
ZV10;Julia Hartmann;Spezialistin Auslands-ZV & SWIFT;FRA;10;;INT;ZV01;b20010;
`

/** Planung des SOLL je Funktionsblock: Verbleib in der Bank SE, Übergang an die Käufer-Gesellschaft, Abbau. */
const HYBRID_BANK_PLAN: Readonly<Record<string, { keep: number; transfer: number; cut: number; rationale: string }>> = {
  'Steuerung & Führung Zahlungsverkehr': { keep: 1, transfer: 0, cut: 0, rationale: 'Die Gruppenleitung bleibt bestehen.' },
  'Inlands- & SEPA-Zahlungsverkehr': {
    keep: 3,
    transfer: 0,
    cut: 1,
    rationale: 'Geringeres Transaktionsvolumen nach dem Verkauf des Kreditgeschäfts.',
  },
  'Kredit- & Darlehensabwicklung ZV': {
    keep: 0,
    transfer: 2,
    cut: 1,
    rationale:
      '2,0 FTE gehen im Betriebsübergang (§ 613a BGB) an die Käufer-Gesellschaft (NewCo) über; 1,0 FTE Synergieeffekt.',
  },
  'Auslands-ZV & SWIFT': { keep: 2, transfer: 0, cut: 0, rationale: 'Kernfunktion der verbleibenden Bank.' },
}

function buildHybridBank(): SampleScenario {
  const { tree, issues } = parseQuickInput(HYBRID_BANK_INPUT)
  if (issues.length > 0) {
    throw new Error(`Beispiel Zahlungsverkehr fehlerhaft: ${issues.map((issue) => issue.message).join(' ')}`)
  }
  const tom = reverseEngineerTom(tree).map((capability): TomCapability => {
    const plan = HYBRID_BANK_PLAN[capability.name]
    if (!plan) throw new Error(`Beispiel Zahlungsverkehr: keine Planung für „${capability.name}“.`)
    return {
      ...capability,
      sollKeepFte: plan.keep,
      sollTransferFte: plan.transfer,
      sollCutFte: plan.cut,
      rationale: plan.rationale,
    }
  })
  return {
    label: 'Musterfall: Teilbetriebsübergang § 613a (Zahlungsverkehr 10 FTE)',
    description:
      'Klassische Bank mit 1.000 Mitarbeitenden: Das Kreditgeschäft (200 MA) geht im Betriebsübergang (§ 613a BGB) an die ' +
      'Käufer-Gesellschaft über, rund 45 weitere MA arbeiten in hybriden Abteilungen (Zahlungsverkehr, IT, Legal, ' +
      'Marketing). Ausgearbeitet ist die Abteilung Zahlungsverkehr mit 10 Stellen (10,0 FTE): 6,0 FTE verbleiben in der ' +
      'Bank SE, 2,0 FTE gehen über, 2,0 FTE fallen weg. Alle Personen sind frei erfunden.',
    meta: {
      title: 'Musterfall: Teilbetriebsübergang § 613a (Zahlungsverkehr 10 FTE)',
      division: 'Operations / Zahlungsverkehr',
      meetingDate: '',
      agendaItem: '3.1 Interessenausgleich & TOM',
    },
    ist: tree,
    tom,
  }
}

export const SAMPLE_HYBRID_BANK: SampleScenario = buildHybridBank()

/**
 * Wie der Zahlungsverkehr oben, aber mit Teilzeit im Job-Sharing: Auf ZV04 (60 % + 40 %) und ZV08 (80 % + 20 %) teilen
 * sich je zwei Personen eine Stelle (n:1, Kapazität 1,0 FTE). Zehn Stellen und 10,0 FTE, aber zwölf Köpfe. Die Zeilen
 * mit derselben Stellen-ID führt die Schnelleingabe zu einer Stelle zusammen. Alle Personen sind frei erfunden.
 */
const PART_TIME_BANK_INPUT = `ID;Name;Titel;Standort;Grade;Abteilung;INT/EXT;Manager-ID;Personalnummer;Strukturrolle;Teilzeitquote
ZV01;Martin Leiter;Gruppenleitung Zahlungsverkehr;FRA;12;Zahlungsverkehr;INT;;b20001;Gruppenleitung;
ZV02;Sabine Schulz;Sachbearbeiterin Inlands- & SEPA-Zahlungsverkehr;FRA;9;;INT;ZV01;b20002;;
ZV03;Thomas Becker;Sachbearbeiter Inlands- & SEPA-Zahlungsverkehr;FRA;9;;INT;ZV01;b20003;;
ZV04;Laura Hoffmann;Sachbearbeiter/in Inlands- & SEPA-Zahlungsverkehr;FRA;9;;INT;ZV01;b20004;;60%
ZV04;Jonas Richter;Sachbearbeiter/in Inlands- & SEPA-Zahlungsverkehr;FRA;9;;INT;ZV01;b20011;;40%
ZV05;Jan Klein;Sachbearbeiter Inlands- & SEPA-Zahlungsverkehr;FRA;8;;INT;ZV01;b20005;;
ZV06;Petra Richter;Spezialistin Kredit- & Darlehensabwicklung ZV;FRA;10;;INT;ZV01;b20006;;
ZV07;Lukas Wolf;Spezialist Kredit- & Darlehensabwicklung ZV;FRA;10;;INT;ZV01;b20007;;
ZV08;Nina Neumann;Sachbearbeiter/in Kredit- & Darlehensabwicklung ZV;FRA;9;;INT;ZV01;b20008;;80%
ZV08;Mia Weber;Sachbearbeiter/in Kredit- & Darlehensabwicklung ZV;FRA;9;;INT;ZV01;b20012;;20%
ZV09;Stefan Braun;Spezialist Auslands-ZV & SWIFT;FRA;11;;INT;ZV01;b20009;;
ZV10;Julia Hartmann;Spezialistin Auslands-ZV & SWIFT;FRA;10;;INT;ZV01;b20010;;
`

function buildPartTimeBank(): SampleScenario {
  const { tree, issues } = parseQuickInput(PART_TIME_BANK_INPUT)
  if (issues.length > 0) {
    throw new Error(`Beispiel Teilzeit fehlerhaft: ${issues.map((issue) => issue.message).join(' ')}`)
  }
  const tom = reverseEngineerTom(tree).map((capability): TomCapability => {
    const plan = HYBRID_BANK_PLAN[capability.name]
    if (!plan) throw new Error(`Beispiel Teilzeit: keine Planung für „${capability.name}“.`)
    return {
      ...capability,
      sollKeepFte: plan.keep,
      sollTransferFte: plan.transfer,
      sollCutFte: plan.cut,
      rationale: plan.rationale,
    }
  })
  return {
    label: 'Musterfall: Teilzeit & Job-Sharing (Zahlungsverkehr 10 FTE, 12 Köpfe)',
    description:
      'Wie der Zahlungsverkehr-Musterfall, aber mit Teilzeit: Auf zwei Stellen teilen sich je zwei Personen die Stelle ' +
      '(ZV04: 60 % + 40 %, ZV08: 80 % + 20 %, Kapazität je 1,0 FTE). Zehn Stellen und 10,0 FTE, aber zwölf Köpfe: Geplant ' +
      'wird in FTE, das Arbeitsrecht (§ 111 BetrVG, § 17 KSchG) zählt Köpfe. Bei 2,0 FTE Abbau sind drei Personen betroffen. ' +
      'Alle Personen sind frei erfunden.',
    meta: {
      title: 'Musterfall: Teilzeit & Job-Sharing (Zahlungsverkehr 10 FTE, 12 Köpfe)',
      division: 'Operations / Zahlungsverkehr',
      meetingDate: '',
      agendaItem: '3.1 Interessenausgleich & TOM',
    },
    ist: tree,
    tom,
  }
}

export const SAMPLE_PART_TIME_BANK: SampleScenario = buildPartTimeBank()

/** Kennung eines Beispiels in der Auswahl der Schnelleingabe. */
export type SampleId = 'pwm' | 'hybridBank' | 'partTimeBank'

/**
 * Beispiele der Oberfläche: `pwm` fügt Text in die Schnelleingabe ein, `hybridBank` und `partTimeBank` laden sofort eine
 * vollständige Sitzung samt TOM.
 */
export const SAMPLE_CHOICES: readonly { id: SampleId; label: string; description: string }[] = [
  {
    id: 'pwm',
    label: 'PWM-Organisation (Schnelleingabe)',
    description:
      'Elf frei erfundene Stellen einer Beispiel-Organisation. Sie werden in das Eingabefeld eingefügt; „Als IST-Zustand laden“ übernimmt sie.',
  },
  {
    id: 'hybridBank',
    label: SAMPLE_HYBRID_BANK.label,
    description: `${SAMPLE_HYBRID_BANK.description} Wird sofort geladen: IST, SOLL-Kopie, Sitzungsdaten und das vorbereitete TOM.`,
  },
  {
    id: 'partTimeBank',
    label: SAMPLE_PART_TIME_BANK.label,
    description: `${SAMPLE_PART_TIME_BANK.description} Wird sofort geladen: IST, SOLL-Kopie, Sitzungsdaten und das vorbereitete TOM.`,
  },
]
