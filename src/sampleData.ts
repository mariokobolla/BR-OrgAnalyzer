import type { Departure, MeetingMeta, OrgTree, PoolPerson, RestructuringScenario, TomCapability, UnitTags } from './types.ts'
import {
  dismissPoolPerson,
  objectToTransfer,
  setSuggestedTarget,
  setTransferConsent,
  type PlanState,
} from './utils/pool.ts'
import { parseQuickInput } from './utils/quickInput.ts'
import { applyTomToSoll, reverseEngineerTom } from './utils/tom.ts'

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

/**
 * Ein vollständiges Beispielszenario: Organisation, Sitzungsdaten und TOM, das sich mit einem Klick laden lässt. Die beiden
 * ersten Musterfälle bestehen nur aus IST, Sitzungsdaten und TOM (das SOLL startet als Kopie des IST). Der Musterfall
 * „Teilbetriebsübergang & 36M-TSA“ bringt zusätzlich den fertigen Planungsstand mit (die optionalen Angaben unten): Er wird
 * wie eine gesicherte XML-Datei geöffnet.
 */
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
  /** Bereits abgeleitetes SOLL; ohne Angabe startet es als Kopie des IST */
  soll?: OrgTree
  /** Mitarbeiter-Pool zum SOLL (Pool 1 und Pool 2) */
  sollPool?: PoolPerson[]
  /** Perimeter-Triage und Reifegrad je Einheit (Schlüssel: Stellen-ID der Führungsstelle) */
  unitTags?: UnitTags
  /** Szenarien der Planung; das aktive trägt das TOM des Musterfalls */
  scenarios?: RestructuringScenario[]
  /** Kennung des aktiven Szenarios */
  activeScenarioId?: string
  /** Geordnet Ausscheidende */
  departures?: Departure[]
  /** Der Stichtag des Betriebsübergangs liegt so viele Tage nach dem Laden (siehe `sampleMeta`); ohne Angabe gibt es keinen */
  transferDays?: number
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

/**
 * Musterfall „Teilbetriebsübergang & 36M-TSA“ (Restrukturierungs-Cockpit): Bereichsleitung Operations mit den Abteilungen
 * Zahlungsverkehr (hybrid, zwei Stellen im Job-Sharing), IT & Infrastruktur (hybrid, mit TSA), Kreditgeschäft (geht über) und
 * Recht & Compliance (verbleibt): 34 Stellen mit 36 Personen, frei erfunden.
 */
const TSA_BANK_INPUT = `ID;Name;Titel;Standort;Grade;Abteilung;INT/EXT;Manager-ID;Personalnummer;Strukturrolle;Teilzeitquote
OP01;Henrik Albrecht;Bereichsleitung Operations;FRA;14;Operations;INT;;b30001;Bereichsleitung;
ZV01;Karin Behrend;Abteilungsleitung Zahlungsverkehr;FRA;13;Zahlungsverkehr;INT;OP01;b30002;Abteilungsleitung;
ZV02;Olaf Conrad;Gruppenleitung Inlands- & SEPA-Zahlungsverkehr;FRA;12;;INT;ZV01;b30003;Gruppenleitung;
ZV03;Sabine Dietz;Sachbearbeiterin Inlands- & SEPA-Zahlungsverkehr;FRA;9;;INT;ZV02;b30004;;
ZV04;Marina Ebert;Sachbearbeiter/in Inlands- & SEPA-Zahlungsverkehr;FRA;9;;INT;ZV02;b30005;;60%
ZV04;Jonas Falk;Sachbearbeiter/in Inlands- & SEPA-Zahlungsverkehr;FRA;9;;INT;ZV02;b30006;;40%
ZV05;Thomas Gerlach;Sachbearbeiter Inlands- & SEPA-Zahlungsverkehr;FRA;9;;INT;ZV02;b30007;;
ZV06;Lena Hartwig;Sachbearbeiter/in Inlands- & SEPA-Zahlungsverkehr;FRA;9;;INT;ZV02;b30008;;80%
ZV06;Mia Imhof;Sachbearbeiter/in Inlands- & SEPA-Zahlungsverkehr;FRA;9;;INT;ZV02;b30009;;20%
ZV07;Uwe Jansen;Sachbearbeiter Inlands- & SEPA-Zahlungsverkehr;FRA;8;;INT;ZV02;b30010;;
ZV08;Stefan Kessler;Spezialist Auslands-ZV & SWIFT;FRA;11;;INT;ZV01;b30011;;
ZV09;Julia Lorenz;Spezialistin Auslands-ZV & SWIFT;FRA;10;;INT;ZV01;b30012;;
IT01;Frank Maurer;Abteilungsleitung IT & Infrastruktur;FRA;13;IT & Infrastruktur;INT;OP01;b30013;Abteilungsleitung;
IT02;Birgit Nolte;Gruppenleitung IT-Betrieb;FRA;12;;INT;IT01;b30014;Gruppenleitung;
IT03;Dieter Overbeck;Spezialist IT-Betrieb;FRA;11;;INT;IT02;b30015;;
IT04;Petra Pfeiffer;Spezialistin IT-Betrieb;FRA;11;;INT;IT02;b30016;;
IT05;Ralf Quast;Spezialist IT-Betrieb;FRA;10;;INT;IT02;b30017;;
IT06;Silke Reuter;Spezialistin IT-Betrieb;FRA;10;;INT;IT02;b30018;;
IT07;Tim Sander;Sachbearbeiter IT-Service-Desk;FRA;8;;INT;IT01;b30019;;
IT08;Uta Thiele;Sachbearbeiterin IT-Service-Desk;FRA;8;;INT;IT01;b30020;;
IT09;Volker Ulrich;Sachbearbeiter IT-Service-Desk;FRA;8;;INT;IT01;b30021;;
IT10;Wiebke Vogt;Spezialistin Anwendungsentwicklung;FRA;11;;INT;IT01;b30022;;
IT11;Xaver Winter;Spezialist Anwendungsentwicklung;FRA;11;;INT;IT01;b30023;;
IT12;Yvonne Zander;Spezialistin IT-Sicherheit;FRA;11;;INT;IT01;b30024;;
KG01;Gerd Ahlers;Abteilungsleitung Kreditgeschäft;FRA;13;Kreditgeschäft;INT;OP01;b30025;Abteilungsleitung;
KG02;Heike Bader;Gruppenleitung Kreditabwicklung;FRA;12;;INT;KG01;b30026;Gruppenleitung;
KG03;Ingo Claus;Sachbearbeiter Kreditabwicklung;FRA;9;;INT;KG02;b30027;;
KG04;Jana Decker;Sachbearbeiterin Kreditabwicklung;FRA;9;;INT;KG02;b30028;;
KG05;Kurt Engel;Spezialist Kreditanalyse;FRA;11;;INT;KG01;b30029;;
KG06;Laura Fuchs;Spezialistin Kreditanalyse;FRA;11;;INT;KG01;b30030;;
RC01;Markus Graf;Abteilungsleitung Recht & Compliance;FRA;13;Recht & Compliance;INT;OP01;b30031;Abteilungsleitung;
RC02;Nora Hagen;Spezialistin Recht;FRA;11;;INT;RC01;b30032;;
RC03;Oliver Isenberg;Spezialist Recht;FRA;11;;INT;RC01;b30033;;
RC04;Paula Jung;Spezialistin Compliance;FRA;11;;INT;RC01;b30034;;
RC05;Quentin Keller;Spezialist Compliance;FRA;11;;INT;RC01;b30035;;
RC06;Rita Lang;Spezialistin Datenschutz;FRA;11;;INT;RC01;b30036;;
`

/** Planung des Musterfalls je Funktionsblock (in FTE); `demand` ist der vom Betriebsrat ermittelte Mindestbedarf. */
interface TsaBankPlan {
  keep: number
  tsa?: number
  tsaMonths?: number
  transfer?: number
  cut?: number
  demand?: number
  rationale: string
}

/**
 * Je Funktionsblock gilt IST = Verbleib + TSA + Übergang + Abbau. Zwei Lücken sind gewollt: Bei „Compliance“ fehlt am Tag 1
 * eine FTE zum Mindestbedarf, im „IT-Betrieb“ entsteht sie erst nach dem Ende des TSA (36 Monate).
 */
const TSA_BANK_PLAN: Readonly<Record<string, TsaBankPlan>> = {
  'Steuerung & Führung Operations': { keep: 1, rationale: 'Die Bereichsleitung bleibt bestehen.' },
  'Steuerung & Führung Zahlungsverkehr': { keep: 2, rationale: 'Die Führung des Zahlungsverkehrs bleibt in der Bank SE.' },
  'Inlands- & SEPA-Zahlungsverkehr': {
    keep: 4,
    cut: 1,
    rationale: 'Eine Stelle entfällt netto; die Person scheidet mit Renteneintritt aus, eine Kündigung ist nicht nötig.',
  },
  'Auslands-ZV & SWIFT': { keep: 2, demand: 2, rationale: 'Kernfunktion der Bank SE; der Mindestbedarf ist gedeckt.' },
  'Steuerung & Führung IT & Infrastruktur': { keep: 2, rationale: 'Die Führung der IT bleibt in der Bank SE.' },
  'IT-Betrieb': {
    keep: 1,
    tsa: 2,
    tsaMonths: 36,
    transfer: 1,
    demand: 3,
    rationale:
      'Der Betrieb der Systeme läuft für die Käufer-Niederlassung im TSA weiter: 2,0 FTE sind 36 Monate gebunden, 1,0 FTE geht ' +
      'über (§ 613a BGB).',
  },
  'IT-Service-Desk': {
    keep: 1,
    tsa: 2,
    tsaMonths: 24,
    demand: 1,
    rationale: 'Der Service-Desk betreut die Käufer-Niederlassung 24 Monate im TSA; danach bleibt 1,0 FTE.',
  },
  Anwendungsentwicklung: { keep: 2, demand: 2, rationale: 'Die Entwicklung verbleibt in der Bank SE.' },
  'IT-Sicherheit': { keep: 1, rationale: 'Die Stelle verbleibt in der Bank SE.' },
  'Steuerung & Führung Kreditgeschäft': {
    keep: 0,
    transfer: 2,
    rationale: 'Die Führung des Kreditgeschäfts geht mit dem Geschäft über (§ 613a BGB).',
  },
  Kreditabwicklung: { keep: 0, transfer: 2, rationale: 'Die Kreditabwicklung geht an die Käufer-Niederlassung über (§ 613a BGB).' },
  Kreditanalyse: { keep: 0, transfer: 2, rationale: 'Die Kreditanalyse geht an die Käufer-Niederlassung über (§ 613a BGB).' },
  'Steuerung & Führung Recht & Compliance': { keep: 1, rationale: 'Die Führung bleibt in der Bank SE.' },
  Recht: { keep: 2, demand: 2, rationale: 'Die Rechtsabteilung verbleibt in der Bank SE.' },
  Compliance: { keep: 2, demand: 3, rationale: 'Die Funktion verbleibt in der Bank SE.' },
  Datenschutz: { keep: 1, demand: 1, rationale: 'Die Stelle verbleibt in der Bank SE.' },
}

/** Triage einiger Einheiten (nicht aller): Die übrigen erben von der Einheit darüber oder sind noch nicht triagiert. */
const TSA_BANK_UNIT_TAGS: UnitTags = {
  ZV01: { perimeter: 'hybrid', stage: 2 },
  IT01: { perimeter: 'hybrid', stage: 2 },
  KG01: { perimeter: 'carveout', stage: 2 },
  RC01: { perimeter: 'retained', stage: 3 },
}

/** Die Person, die dem Übergang widersprochen hat (Pool 1), und die Person, die in Rente geht (Ausscheiden). */
const TSA_BANK_OBJECTOR = 'Jana Decker'
const TSA_BANK_RETIREE = 'Uwe Jansen'

function buildTsaBank(): SampleScenario {
  const { tree, issues } = parseQuickInput(TSA_BANK_INPUT)
  if (issues.length > 0) {
    throw new Error(`Beispiel Teilbetriebsübergang & TSA fehlerhaft: ${issues.map((issue) => issue.message).join(' ')}`)
  }
  const tom = reverseEngineerTom(tree).map((capability): TomCapability => {
    const plan = TSA_BANK_PLAN[capability.name]
    if (!plan) throw new Error(`Beispiel Teilbetriebsübergang & TSA: keine Planung für „${capability.name}“.`)
    return {
      ...capability,
      sollKeepFte: plan.keep,
      sollTransferFte: plan.transfer ?? 0,
      sollCutFte: plan.cut ?? 0,
      ...(plan.tsa === undefined ? {} : { tsaFte: plan.tsa }),
      ...(plan.tsaMonths === undefined ? {} : { tsaDurationMonths: plan.tsaMonths }),
      ...(plan.demand === undefined ? {} : { operationalDemandFte: plan.demand }),
      rationale: plan.rationale,
    }
  })

  // SOLL und Pool aus dem TOM („Bestand vorläufig fortschreiben“): Wer übergeht, liegt in Pool 2, wer wegfällt, in Pool 1.
  const applied = applyTomToSoll(tree, tom, { mode: 'preserve' })
  let plan: PlanState = { soll: applied.soll, sollPool: applied.sollPool }
  const indexOf = (name: string) => plan.sollPool.findIndex((person) => person.name === name)
  // Eine Person widerspricht dem Übergang (§ 613a Abs. 6 BGB) und bleibt in Pool 1.
  plan = objectToTransfer(plan, indexOf(TSA_BANK_OBJECTOR))
  // Stand der Unterrichtung bei drei Personen in Pool 2; die übrigen sind offen.
  plan = setTransferConsent(plan, indexOf('Gerd Ahlers'), 'consented')
  plan = setTransferConsent(plan, indexOf('Heike Bader'), 'consented')
  plan = setTransferConsent(plan, indexOf('Ingo Claus'), 'no_objection')
  // Der Käufer plant zwei Personen auf der Stelle der jeweils anderen (Besitzstand: Kreditanalyse Grade 11 → Sachbearbeitung Grade 9).
  plan = setSuggestedTarget(plan, indexOf('Kurt Engel'), 'KG03')
  plan = setSuggestedTarget(plan, indexOf('Ingo Claus'), 'KG05')
  // Die wegfallende Stelle trifft eine Person im Ruhestand: Sie scheidet geordnet aus und liegt nicht im Pool.
  plan = dismissPoolPerson(plan, indexOf(TSA_BANK_RETIREE))

  const scenario: RestructuringScenario = {
    id: 'mgmt_proposal',
    name: 'Management-Plan',
    description:
      'Planung der Geschäftsleitung: Das Kreditgeschäft geht über, IT-Betrieb und Service-Desk erbringen für die ' +
      'Käufer-Niederlassung ein TSA (36 bzw. 24 Monate).',
    author: 'management',
    tom,
    parameters: { tsaMonths: 24, targetTransferRatio: 0.2 },
    createdAt: '2026-12-01',
  }

  return {
    label: 'Musterfall: Teilbetriebsübergang & 36M-TSA',
    description:
      'Teilbetriebsübergang (§ 613a BGB) mit 36-monatigem TSA: Die Bank SE gibt das Kreditgeschäft (6 Stellen) und eine Stelle ' +
      'im IT-Betrieb an die Käufer-Niederlassung ab; IT-Betrieb und Service-Desk erbringen danach befristet Services für sie ' +
      '(TSA: 4,0 FTE, 36 bzw. 24 Monate). Das sind 34 Stellen mit 36 Personen (zwei Stellen im Job-Sharing). Das TOM nennt den ' +
      'Mindestbedarf (eine Lücke am Tag 1, eine weitere erst nach dem TSA-Ende), das SOLL samt Pool 1 und Pool 2 ist abgeleitet ' +
      '(ein Widerspruch), ein Ausscheiden (Rente), die Triage einiger Einheiten und ein Szenario sind erfasst; der Stichtag ' +
      'liegt 30 Tage nach dem Laden. Im Restrukturierungs-Cockpit lässt sich danach die Käufer-Niederlassung aus dem Plan der ' +
      'Bank SE anlegen. Alle Personen sind frei erfunden.',
    meta: {
      title: 'Musterfall: Teilbetriebsübergang & 36M-TSA',
      division: 'Operations',
      meetingDate: '',
      agendaItem: '3.2 Teilbetriebsübergang, TSA & Übergangsmandat',
    },
    ist: tree,
    tom,
    soll: plan.soll,
    sollPool: [...plan.sollPool],
    unitTags: TSA_BANK_UNIT_TAGS,
    scenarios: [scenario],
    activeScenarioId: scenario.id,
    departures: [
      {
        oldNodeId: 'ZV07',
        name: TSA_BANK_RETIREE,
        personnelNumber: 'b30010',
        reason: 'retirement',
        note: 'Altersrente zum Stichtag; die Stelle entfällt ohne Kündigung.',
      },
    ],
    transferDays: 30,
  }
}

export const SAMPLE_TSA_BANK: SampleScenario = buildTsaBank()

/** Die Tage zu einem ISO-Datum (JJJJ-MM-TT) addiert; negative gehen zurück. */
function addDaysIso(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

/**
 * Sitzungsdaten des Musterfalls zum Zeitpunkt des Ladens: Mit `transferDays` liegt der Stichtag des Betriebsübergangs (Day 1)
 * so viele Tage nach `today` (ISO-Datum); ohne die Angabe bleiben die Sitzungsdaten, wie sie sind.
 */
export function sampleMeta(sample: SampleScenario, today: string): MeetingMeta {
  return sample.transferDays === undefined
    ? sample.meta
    : { ...sample.meta, transferDate: addDaysIso(today, sample.transferDays) }
}

/** Kennung eines Beispiels in der Auswahl der Schnelleingabe. */
export type SampleId = 'pwm' | 'hybridBank' | 'partTimeBank' | 'tsaBank'

/**
 * Beispiele der Oberfläche: `pwm` fügt Text in die Schnelleingabe ein, `hybridBank` und `partTimeBank` laden sofort eine
 * vollständige Sitzung samt TOM, `tsaBank` den fertigen Planungsstand des Restrukturierungs-Cockpits.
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
  {
    id: 'tsaBank',
    label: SAMPLE_TSA_BANK.label,
    description: `${SAMPLE_TSA_BANK.description} Wird sofort geladen: IST, SOLL mit Pool 1 und Pool 2, TOM mit TSA, Szenario und Stichtag; das Restrukturierungs-Cockpit öffnet sich.`,
  },
]
