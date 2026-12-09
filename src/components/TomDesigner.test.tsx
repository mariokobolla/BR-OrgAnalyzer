// @vitest-environment jsdom
import { act, useState, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { formatFteFor } from '../i18n/format.ts'
import { LOCALES, type Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import type { OrgTree, TomCapability } from '../types.ts'
import { isVacant } from '../utils/betrvg.ts'
import { calculateFunctionBalance } from '../utils/reconciliation.ts'
import { flattenTree } from '../utils/tree.ts'
import { computeTsaOverview } from '../utils/tsa.ts'
import {
  TOM_APPLY_MODE_LABELS,
  TOM_PRESERVE_WARNING,
  applyTomToSoll,
  capabilityBalance,
  newCapability,
  summarizeTom,
  tomAlert,
  type CapabilityHeads,
  type TomApplyMode,
} from '../utils/tom.ts'
import { addNode, type NodeAttributes } from '../utils/treeEdit.ts'
import { LanguageSwitch } from './LanguageSwitch.tsx'
import { TomDesigner, type TomApplyNotice } from './TomDesigner.tsx'

/**
 * TomDesigner in Deutsch, Englisch und Französisch. Die Daten sind neutral („Block A“, „Unit A“, „Reason A“), damit in der
 * Darstellung nur das Wörterbuch spricht; Namen und Begründungen bleiben als Eingaben der Nutzer in jeder Sprache stehen.
 */

type Props = ComponentProps<typeof TomDesigner>

const BLOCK_A: TomCapability = {
  id: 'CAP01',
  name: 'Block A',
  department: 'Unit A',
  location: 'FRA',
  targetGrade: 9,
  istFte: 4,
  sollKeepFte: 2,
  sollTransferFte: 1,
  sollCutFte: 1,
  sollNewFte: 0.5,
  sourceNodeIds: ['A1', 'A2', 'A3', 'A4'],
  rationale: 'Reason A',
}

/** Von Hand angelegt: ohne Namen, Abteilung, Standort, Grade und Stellen im IST */
const BLOCK_B: TomCapability = {
  id: 'CAP02',
  name: '',
  department: '',
  location: '',
  targetGrade: null,
  istFte: 0,
  sollKeepFte: 0,
  sollTransferFte: 0,
  sollCutFte: 0,
  sollNewFte: 0,
  sourceNodeIds: [],
  rationale: '',
}

/** Unstimmige Summe (2,0 FTE offen), zehn Stellen im IST und ein Grade außerhalb der Auswahl */
const BLOCK_C: TomCapability = {
  id: 'CAP03',
  name: 'Block C',
  department: 'Unit C',
  location: 'DUS',
  targetGrade: 12,
  istFte: 3,
  sollKeepFte: 1,
  sollTransferFte: 0,
  sollCutFte: 0,
  sollNewFte: 0,
  sourceNodeIds: ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10'],
  rationale: '',
}

const TOM = [BLOCK_A, BLOCK_B, BLOCK_C]

const HEADS = new Map<string, CapabilityHeads>([
  ['CAP01', { istHeads: 5, cutHeads: 2, transferHeads: 1, headsExceedFte: true }],
  ['CAP03', { istHeads: 1, cutHeads: 0, transferHeads: 0, headsExceedFte: false }],
])

const SUMMARY = summarizeTom(TOM, HEADS)

// ---------------------------------------------------------------------------------------------------------------------
// Hinweise nach der Überführung: wie die Anwendung sie bildet (`applyTomToSoll` in der Sprache beim Überführen)

const attributes = (name: string, title: string, patch: Partial<NodeAttributes> = {}): NodeAttributes => ({
  name,
  title,
  grade: 9,
  location: 'FRA',
  department: 'Unit A',
  isInternal: true,
  ...patch,
})

/** Gruppenleitung L1 mit den vier Stellen von „Block A“ */
function organisation(): OrgTree {
  let org = addNode([], null, 'L1', attributes('Person 0', 'Role L', { structureRole: 'gruppenleitung', grade: 12 }))
  for (const id of ['A1', 'A2', 'A3', 'A4']) org = addNode(org, 'L1', id, attributes(`Person ${id}`, 'Clerk Alpha'))
  return org
}

const ORG = organisation()
/** Zwei der vier Stellen bleiben, 1,0 FTE sind keinem Ziel zugeordnet: In jedem Modus entsteht ein Hinweis */
const PLAN: TomCapability[] = [{ ...BLOCK_A, sollKeepFte: 2, sollTransferFte: 0, sollCutFte: 1, sollNewFte: 0 }]

/** Meldung mit festen Zahlen und zwei fertigen Hinweisen (die deutschen Texte der Tests stehen für diese Zahlen) */
const APPLIED_PRESERVE: TomApplyNotice = {
  mode: 'preserve',
  positions: 12,
  vacancies: 3,
  poolPersons: 4,
  transferPersons: 2,
  notes: ['Note 1', 'Note 2'],
}

function noticeFor(mode: TomApplyMode, locale: Locale): TomApplyNotice {
  const { soll, sollPool, notes } = applyTomToSoll(ORG, PLAN, { mode, locale })
  const positions = flattenTree(soll)
  return {
    mode,
    positions: positions.length,
    vacancies: positions.filter(isVacant).length,
    poolPersons: sollPool.length,
    transferPersons: sollPool.filter((person) => person.transfer).length,
    notes,
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Deutsch: Alle Texte und Beschriftungen in Dokumentreihenfolge, wie sie vor der Übersetzung im Quelltext standen.
// ---------------------------------------------------------------------------------------------------------------------

const DE_PRESERVE_WARNING = 'Technischer Vorschlag nach Listenreihenfolge – ersetzt keine Sozialauswahl / § 613a-Zuordnung!'

/** Überschrift, Erläuterung, Aktionen und die Auswahl der Modi: bei jedem Stand des Reiters gleich */
const DE_HEADER = [
  'aria-label: TOM-Designer',
  'TOM-Designer (FTE-Planung)',
  'Target Operating Model: Das IST-Organigramm wird zu Funktionsblöcken mit ihrem Stellenvolumen in FTE verdichtet. Im SOLL-TOM planen Sie je Funktionsblock, wie viel in der Bank SE verbleibt, im Betriebsübergang (§ 613a BGB) übergeht, wegfällt oder neu aufgebaut wird. Daraus entsteht die SOLL-Organisation samt Mitarbeiter-Pool.',
  'title: Verdichtet das IST-Organigramm nach Abteilung, Standort und Funktion zu Funktionsblöcken (ersetzt das vorhandene TOM)',
  'Aus IST-Organisation ableiten (Reverse Engineering)',
  'title: Legt einen Funktionsblock von Hand an',
  'Funktionsblock hinzufügen',
  'title: Letzte Änderung an IST, SOLL, Pool oder TOM rückgängig machen (Strg+Z)',
  'Rückgängig',
  'title: Zuletzt rückgängig gemachte Änderung wiederholen (Strg+Y oder Strg+Umschalt+Z)',
  'Wiederholen',
  'SOLL-Organisation und Pool aus dem TOM erzeugen',
  'Betroffene Blöcke neutral in den Pool (Empfohlen)',
  'Unveränderte Teams bleiben besetzt. Nur gekürzte, geteilte oder übergehende Funktionsblöcke werden geleert: Alle ihre Personen kommen neutral in den Pool (keine Vorauswahl, kein Vermerk „Übergang § 613a“), im SOLL entstehen so viele Vakanzen (§ 93), wie das TOM an Verbleib und Aufbau vorsieht. Wer bleibt, steht danach zur fairen Auswahl.',
  'Bestand vorläufig fortschreiben (Listenreihenfolge)',
  'Je Funktionsblock bleiben Personen bis zum Verbleib-Volumen in der Reihenfolge des Organigramms auf ihren Stellen; wessen Stelle auf Übergang oder Abbau fällt, kommt in den Pool. Neue Stellen entstehen als Vakanz.',
  DE_PRESERVE_WARNING,
  'Komplett Tabula Rasa (alle Nicht-Führungskräfte in Pool)',
  'Simulation „freiwillige Neubewerbung“ für flächendeckende Bewerbungsverfahren: Es entstehen so viele Vakanzen (§ 93), wie das TOM an Verbleib und Aufbau vorsieht, und alle Personen kommen in den Pool, auch aus unveränderten Blöcken.',
  'Führungsstellen bleiben direkt besetzt (nur bei Tabula Rasa)',
  'title: Ersetzt SOLL-Organisation und Mitarbeiter-Pool durch den aus dem TOM abgeleiteten Stand',
  'In SOLL-Organisation & Pool überführen',
]

/** Meldung „Ergebnis der Überführung“ im Modus „Bestand vorläufig fortschreiben“ mit zwei Hinweisen */
const DE_NOTICE_PRESERVE = [
  'aria-label: Ergebnis der Überführung',
  ' (Bestand vorläufig fortgeschrieben): 12 Stellen im SOLL, davon 3 Vakanzen (§ 93 BetrVG); 4 Personen im Mitarbeiter-Pool (davon 2 mit vorgesehenem Übergang nach § 613a BGB). „Rückgängig“ stellt den bisherigen Stand wieder her.',
  'Das SOLL wurde aus dem TOM abgeleitet',
  DE_PRESERVE_WARNING,
  'Note 1',
  'Note 2',
  'Zum Organigramm wechseln',
  'aria-label: Meldung schließen',
]

/** Die fünf Chips der FTE-Bilanz mit ihren Tooltips */
const deChips = (ist: string, keep: string, transfer: string, cut: string, build: string) => [
  'title: Stellenvolumen aller Funktionsblöcke im IST (Stellen mit Stellenanteil, vakante eingeschlossen)',
  `IST-FTE: ${ist}`,
  'title: Stellenvolumen, das in der Bank SE (Alt-AG) verbleibt',
  `Verbleib Bank SE (FTE): ${keep}`,
  'title: Stellenvolumen, das im Betriebsübergang (§ 613a BGB) an die Käufer-Gesellschaft übergeht',
  `Übergang § 613a (FTE): ${transfer}`,
  'title: Stellenvolumen, das netto wegfällt',
  `Netto-Abbau (FTE): ${cut}`,
  'title: Geplanter Aufbau neuer Stellen (Ausschreibung nach § 93 BetrVG prüfen)',
  `Aufbau (FTE): ${build}`,
]

const DE_HEADS_BALANCE = [
  'aria-label: FTE-Bilanz',
  ...deChips('7,0', '3,0', '1,0', '1,0', '0,5'),
  'title: Köpfe (Personen) auf den Stellen aller Funktionsblöcke im IST: Das Arbeitsrecht (§ 111 BetrVG, § 17 KSchG) zählt Köpfe, nicht FTE. Auf 2,0 FTE können vier Teilzeitkräfte sitzen.',
  'IST-Köpfe (Headcount): 6',
  'title: Köpfe auf den Stellen, die bei „Bestand vorläufig fortschreiben“ (Listenreihenfolge) auf Abbau oder Übergang fallen: ein rechnerischer Anhaltswert, keine Auswahl von Personen',
  'Betroffene Köpfe: 2 im Abbau · 1 im Übergang (mehr Köpfe als FTE)',
  'title: Verbleib, Übergang und Abbau entsprechen nicht dem IST-FTE: Block C',
  '⚡ Unstimmige Summe: 1 Funktionsblock',
  ' Den 7,0 IST-FTE stehen nur 3,0 Verbleib-FTE in Bank SE gegenüber (1,0 Abbau, 1,0 Übergang § 613a). Ein erzwungenes Bewerbungsverfahren ersetzt keine Sozialauswahl (§ 1 Abs. 3 KSchG). Noch keinem Ziel zugeordnet: 2,0 FTE. Wegen Teilzeit sind mehr Köpfe als FTE betroffen: 2 Personen im Abbau (1,0 FTE) und 1 Person im Übergang (1,0 FTE). Das Arbeitsrecht zählt Köpfe, nicht FTE (§ 111 BetrVG, § 17 KSchG).',
  'Betriebsänderung / Sozialplan prüfen (§§ 111, 112 BetrVG, § 95 Auswahlrichtlinien):',
  'Das IST-Organigramm hat sich seit der Ableitung geändert (1 Funktionsblock weicht ab). „Aus IST-Organisation ableiten“ erstellt das TOM neu; die bisherige Planung geht dabei verloren (Rückgängig möglich).',
]

const DE_COLUMNS = ['IST-TOM ', 'Referenz, schreibgeschützt', 'SOLL-TOM ', 'Planung in FTE']

/** Eingaben der SOLL-Karte von „Abteilung“ bis „Neuaufbau“ */
const deSollFields = (grades: string[]) => [
  'Abteilung',
  'placeholder: ohne Abteilung',
  'Standort',
  'Grade neuer Stellen',
  '– ohne –',
  ...grades,
  'Verbleib Bank SE',
  'Übergang § 613a',
  'Wegfall / Abbau',
  'Neuaufbau',
]

const deSollHead = (label: string, id: string, removeName: string) => [
  `aria-label: SOLL: ${label}`,
  'SOLL-TOM',
  `aria-label: Name des Funktionsblocks ${id}`,
  'placeholder: Funktionsblock / Aufgabe',
  `aria-label: Funktionsblock ${removeName} entfernen`,
  'title: Funktionsblock entfernen (Rückgängig möglich)',
]

const DE_RATIONALE = ['Begründung / Anmerkung', 'placeholder: z. B. Volumenrückgang nach dem Verkauf']
const DE_HEADS_TITLE = 'title: IST-Köpfe (Headcount): Personen auf den Stellen dieses Funktionsblocks; jede Teilzeitkraft zählt voll'

const DE_CARD_A = [
  'aria-label: IST: Block A',
  'IST-TOM',
  'Block A',
  'Unit A · FRA · G9',
  '4,0',
  ' FTE',
  DE_HEADS_TITLE,
  '5 Köpfe',
  '4 Stellen: A1, A2, A3, A4',
  'IST seit der Ableitung geändert',
  ...deSollHead('Block A', 'CAP01', 'Block A'),
  ...deSollFields(['8', '9', '10']),
  'title: Köpfe auf den Stellen, die bei „Bestand vorläufig fortschreiben“ (Listenreihenfolge) auf Abbau oder Übergang fallen: ein rechnerischer Anhaltswert, keine Auswahl von Personen; das Arbeitsrecht zählt Köpfe, nicht FTE',
  'Betroffen: 2 Köpfe im Abbau · 1 im Übergang – mehr Köpfe als FTE (Teilzeit)',
  ...DE_RATIONALE,
  'Reason A',
  'title: IST 4,0 FTE = Verbleib 2,0 + Übergang 1,0 + Abbau 1,0',
  '⚠ −1,0 FTE Abbau · +0,5 FTE Aufbau',
]

const DE_CARD_B = [
  'aria-label: IST: ',
  'IST-TOM',
  'ohne Bezeichnung',
  'ohne Abteilung · ohne Standort · ohne Grade',
  '0,0',
  ' FTE',
  'Von Hand angelegt: keine Stellen im IST.',
  ...deSollHead('', 'CAP02', 'CAP02'),
  ...deSollFields(['8', '9', '10']),
  ...DE_RATIONALE,
  'title: IST 0,0 FTE = Verbleib 0,0 + Übergang 0,0 + Abbau 0,0',
  '✓ Ausgeglichen',
]

const DE_CARD_C = [
  'aria-label: IST: Block C',
  'IST-TOM',
  'Block C',
  'Unit C · DUS · G12',
  '3,0',
  ' FTE',
  DE_HEADS_TITLE,
  '1 Kopf',
  '10 Stellen: C1, C2, C3, C4, C5, C6, C7, C8 … (+2)',
  ...deSollHead('Block C', 'CAP03', 'Block C'),
  ...deSollFields(['8', '9', '10', '12']),
  ...DE_RATIONALE,
  'title: IST 3,0 FTE = Verbleib 1,0 + Übergang 0,0 + Abbau 0,0',
  '⚡ Unstimmige Summe (2,0 FTE offen)',
]

const DE_FULL = [
  ...DE_HEADER,
  ...DE_NOTICE_PRESERVE,
  ...DE_HEADS_BALANCE,
  ...DE_COLUMNS,
  ...DE_CARD_A,
  ...DE_CARD_B,
  ...DE_CARD_C,
]

const DE_EMPTY = [
  ...DE_HEADER,
  'aria-label: FTE-Bilanz',
  ...deChips('0,0', '0,0', '0,0', '0,0', '0,0'),
  'Noch kein TOM. Mit „Aus IST-Organisation ableiten“ entstehen die Funktionsblöcke aus dem Organigramm; alternativ lässt sich ein Funktionsblock von Hand anlegen.',
]

/** Die Meldung nach der Überführung: Zahlen (Stellen, Vakanzen, Personen, davon im Übergang) und die erwartete Sätze je Sprache */
const NOTICE_SENTENCES: Record<Locale, { many: string; one: string; none: string }> = {
  de: {
    many: 'Das SOLL wurde aus dem TOM abgeleitet (Betroffene Blöcke neutral im Pool): 12 Stellen im SOLL, davon 3 Vakanzen (§ 93 BetrVG); 4 Personen im Mitarbeiter-Pool (davon 2 mit vorgesehenem Übergang nach § 613a BGB). „Rückgängig“ stellt den bisherigen Stand wieder her.',
    one: 'Das SOLL wurde aus dem TOM abgeleitet (Tabula Rasa): 1 Stelle im SOLL, davon 1 Vakanz (§ 93 BetrVG); 1 Person im Mitarbeiter-Pool. „Rückgängig“ stellt den bisherigen Stand wieder her.',
    none: 'Das SOLL wurde aus dem TOM abgeleitet (Tabula Rasa): 0 Stellen im SOLL, davon 0 Vakanzen (§ 93 BetrVG); 0 Personen im Mitarbeiter-Pool. „Rückgängig“ stellt den bisherigen Stand wieder her.',
  },
  en: {
    many: 'The target state was derived from the TOM (Affected blocks neutrally in the pool): 12 positions in the target state, of which 3 vacancies (§ 93 BetrVG); 4 persons in the employee pool (2 of them with planned transfer under § 613a BGB). “Undo” restores the previous state.',
    one: 'The target state was derived from the TOM (Tabula rasa): 1 position in the target state, of which 1 vacancy (§ 93 BetrVG); 1 person in the employee pool. “Undo” restores the previous state.',
    none: 'The target state was derived from the TOM (Tabula rasa): 0 positions in the target state, of which 0 vacancies (§ 93 BetrVG); 0 persons in the employee pool. “Undo” restores the previous state.',
  },
  fr: {
    many: 'La situation cible a été dérivée du TOM (Blocs concernés placés de façon neutre dans le pool)\u00A0: 12 postes dans la situation cible, dont 3 postes vacants (§ 93 BetrVG)\u00A0; 4 personnes dans le pool de collaborateurs (dont 2 avec transfert prévu selon le § 613a BGB). «\u00A0Défaire\u00A0» rétablit l’état précédent.',
    one: 'La situation cible a été dérivée du TOM (Tabula rasa)\u00A0: 1 poste dans la situation cible, dont 1 poste vacant (§ 93 BetrVG)\u00A0; 1 personne dans le pool de collaborateurs. «\u00A0Défaire\u00A0» rétablit l’état précédent.',
    none: 'La situation cible a été dérivée du TOM (Tabula rasa)\u00A0: 0 poste dans la situation cible, dont 0 poste vacant (§ 93 BetrVG)\u00A0; 0 personne dans le pool de collaborateurs. «\u00A0Défaire\u00A0» rétablit l’état précédent.',
  },
}

const NOTICE_NUMBERS = {
  many: { mode: 'affectedToPool', positions: 12, vacancies: 3, poolPersons: 4, transferPersons: 2, notes: [] },
  one: { mode: 'tabulaRasa', positions: 1, vacancies: 1, poolPersons: 1, transferPersons: 0, notes: [] },
  none: { mode: 'tabulaRasa', positions: 0, vacancies: 0, poolPersons: 0, transferPersons: 0, notes: [] },
} satisfies Record<string, TomApplyNotice>

// ---------------------------------------------------------------------------------------------------------------------
// Englisch und Französisch: ausgewählte Texte, Tooltips und Beschriftungen im Wortlaut (die übrigen prüft `expectNoGerman`)
// ---------------------------------------------------------------------------------------------------------------------

const CONCRETE = {
  en: {
    header: [
      'aria-label: TOM designer',
      'TOM designer (FTE planning)',
      'title: Condenses the current org chart by department, location and function into functional blocks (replaces the existing TOM)',
      'Derive from current organisation (reverse engineering)',
      'title: Creates a functional block by hand',
      'Add functional block',
      'title: Undo the last change to the current state, target state, pool or TOM (Ctrl+Z)',
      'Undo',
      'title: Redo the change that was undone last (Ctrl+Y or Ctrl+Shift+Z)',
      'Redo',
      'Generate the target organisation and pool from the TOM',
      'Place affected blocks neutrally in the pool (Recommended)',
      'Carry the existing staff forward provisionally (list order)',
      'Apply a complete tabula rasa (all non-managers into the pool)',
      'Management positions stay filled directly (tabula rasa only)',
      'title: Replaces the target organisation and the employee pool with the state derived from the TOM',
      'Transfer to target organisation & pool',
    ],
    intro: 'Target Operating Model: the current org chart is condensed into functional blocks with their position volume in FTE.',
    balanceRegion: 'FTE balance',
    chips: [
      'Current FTE: 7.0',
      'Remaining at Bank SE (FTE): 3.0',
      'Transfer § 613a (FTE): 1.0',
      'Net reduction (FTE): 1.0',
      'Build-up (FTE): 0.5',
      'Current heads (headcount): 6',
      'Affected heads: 2 in reduction · 1 in transfer (more heads than FTE)',
      '⚡ Sum mismatch: 1 functional block',
    ],
    balance: [
      'aria-label: FTE balance',
      'title: Heads (people) on the positions of all functional blocks in the current state: labour law (§ 111 BetrVG, § 17 KSchG) counts heads, not FTE. Four part-time employees can occupy 2.0 FTE.',
      'title: Heads on the positions that fall under reduction or transfer with “Carry the existing staff forward provisionally” (list order): a calculated guideline, not a selection of people',
      'title: Remaining, transfer and reduction do not match the current FTE: Block C',
      'Operational change (Betriebsänderung) / social plan to be reviewed (§§ 111, 112 BetrVG, § 95 selection guidelines):',
      'The current org chart has changed since the derivation (1 functional block differs). “Derive from current organisation” recreates the TOM; the previous planning is lost in the process (Undo possible).',
    ],
    columns: ['Current TOM ', 'Reference, read-only', 'Target TOM ', 'Planning in FTE'],
    cardA: [
      'aria-label: Current: Block A',
      'Unit A · FRA · G9',
      '4.0',
      ' FTE',
      'title: Current heads (headcount): people on the positions of this functional block; every part-time employee counts in full',
      '5 heads',
      '4 positions: A1, A2, A3, A4',
      'Current state changed since the derivation',
      'aria-label: Target: Block A',
      'aria-label: Name of functional block CAP01',
      'placeholder: Functional block / task',
      'aria-label: Remove functional block Block A',
      'title: Remove functional block (Undo possible)',
      'Department',
      'placeholder: no department',
      'Location',
      'Grade of new positions',
      '– none –',
      'Remaining at Bank SE',
      'Transfer § 613a',
      'Removal / reduction',
      'New build-up',
      'Affected: 2 heads in reduction · 1 in transfer – more heads than FTE (part-time)',
      'Rationale / comment',
      'placeholder: e.g. volume decline after the sale',
      'title: Current 4.0 FTE = remaining 2.0 + transfer 1.0 + reduction 1.0',
      '⚠ −1.0 FTE reduction · +0.5 FTE build-up',
    ],
    cardB: [
      'aria-label: Current: ',
      'unnamed',
      'no department · no location · no grade',
      '0.0',
      'Created by hand: no positions in the current state.',
      '✓ Balanced',
    ],
    cardC: ['10 positions: C1, C2, C3, C4, C5, C6, C7, C8 … (+2)', '1 head', '⚡ Sum mismatch (2.0 FTE open)'],
    empty:
      'No TOM yet. “Derive from current organisation” creates the functional blocks from the org chart; alternatively, a functional block can be created by hand.',
    noticeRegion: 'Result of the transfer',
    noticeButtons: ['Switch to the org chart', 'Close message'],
    assignment:
      'Who fills the vacancies is still open: assign people in the org chart by drag & drop or via “Assign position” in the employee pool.',
  },
  fr: {
    header: [
      'aria-label: Concepteur TOM',
      'Concepteur TOM (planification en ETP)',
      'title: Condense l’organigramme actuel par département, site et fonction en blocs fonctionnels (remplace le TOM existant)',
      'Dériver de l’organisation actuelle (rétro-ingénierie)',
      'title: Crée un bloc fonctionnel manuellement',
      'Ajouter un bloc fonctionnel',
      'title: Défaire la dernière modification de la situation actuelle, de la situation cible, du pool ou du TOM (Ctrl+Z)',
      'Défaire',
      'title: Rétablir la dernière modification défaite (Ctrl+Y ou Ctrl+Maj+Z)',
      'Rétablir',
      'Générer l’organisation cible et le pool à partir du TOM',
      'Placer les blocs concernés de façon neutre dans le pool (Recommandé)',
      'Reconduire provisoirement l’effectif existant (ordre de la liste)',
      'Appliquer une tabula rasa complète (tout le personnel hors encadrement dans le pool)',
      'Les postes d’encadrement restent directement pourvus (uniquement avec la tabula rasa)',
      'title: Remplace l’organisation cible et le pool de collaborateurs par l’état dérivé du TOM',
      'Transférer vers l’organisation cible et le pool',
    ],
    intro: 'Target Operating Model\u00A0: l’organigramme actuel est condensé en blocs fonctionnels avec leur volume de postes en ETP.',
    balanceRegion: 'Bilan en ETP',
    chips: [
      'ETP actuels\u00A0: 7,0',
      'Maintien chez Bank SE (ETP)\u00A0: 3,0',
      'Transfert § 613a (ETP)\u00A0: 1,0',
      'Réduction nette (ETP)\u00A0: 1,0',
      'Création (ETP)\u00A0: 0,5',
      'Têtes actuelles (effectif)\u00A0: 6',
      'Têtes concernées\u00A0: 2 en réduction · 1 en transfert (davantage de têtes que d’ETP)',
      '⚡ Somme incohérente\u00A0: 1 bloc fonctionnel',
    ],
    balance: [
      'aria-label: Bilan en ETP',
      'title: Têtes (personnes) sur les postes de tous les blocs fonctionnels dans la situation actuelle\u00A0: le droit du travail (§ 111 BetrVG, § 17 KSchG) compte les têtes, pas les ETP. Quatre personnes à temps partiel peuvent occuper 2,0 ETP.',
      'title: Têtes sur les postes qui tombent en réduction ou en transfert avec «\u00A0Reconduire provisoirement l’effectif existant\u00A0» (ordre de la liste)\u00A0: une valeur indicative calculée, pas une sélection de personnes',
      'title: Le maintien, le transfert et la réduction ne correspondent pas aux ETP actuels\u00A0: Block C',
      'Vérifier la modification d’exploitation (Betriebsänderung) / le plan social (§§ 111, 112 BetrVG, § 95 critères de sélection)\u00A0:',
      'L’organigramme actuel a changé depuis la dérivation (1 bloc fonctionnel diffère). «\u00A0Dériver de l’organisation actuelle\u00A0» recrée le TOM\u00A0; la planification existante est perdue (possibilité de défaire).',
    ],
    columns: ['TOM actuel ', 'Référence, lecture seule', 'TOM cible ', 'Planification en ETP'],
    cardA: [
      'aria-label: Actuel\u00A0: Block A',
      'Unit A · FRA · G9',
      '4,0',
      ' ETP',
      'title: Têtes actuelles (effectif)\u00A0: personnes sur les postes de ce bloc fonctionnel\u00A0; chaque personne à temps partiel compte pour une tête entière',
      '5 têtes',
      '4 postes\u00A0: A1, A2, A3, A4',
      'Situation actuelle modifiée depuis la dérivation',
      'aria-label: Cible\u00A0: Block A',
      'aria-label: Nom du bloc fonctionnel CAP01',
      'placeholder: Bloc fonctionnel / tâche',
      'aria-label: Retirer le bloc fonctionnel Block A',
      'title: Retirer le bloc fonctionnel (possibilité de défaire)',
      'Département',
      'placeholder: sans département',
      'Site',
      'Grade des nouveaux postes',
      '– aucun –',
      'Maintien chez Bank SE',
      'Transfert § 613a',
      'Suppression / réduction',
      'Création de postes',
      'Concernées\u00A0: 2 têtes en réduction · 1 en transfert – davantage de têtes que d’ETP (temps partiel)',
      'Justification / remarque',
      'placeholder: p. ex. baisse du volume après la vente',
      'title: Actuel 4,0 ETP = maintien 2,0 + transfert 1,0 + réduction 1,0',
      '⚠ −1,0 ETP de réduction · +0,5 ETP de création',
    ],
    cardB: [
      'aria-label: Actuel\u00A0: ',
      'sans désignation',
      'sans département · sans site · sans grade',
      '0,0',
      'Créé manuellement\u00A0: aucun poste dans la situation actuelle.',
      '✓ Équilibré',
    ],
    cardC: ['10 postes\u00A0: C1, C2, C3, C4, C5, C6, C7, C8 … (+2)', '1 tête', '⚡ Somme incohérente (2,0 ETP non affectés)'],
    empty:
      'Pas encore de TOM. «\u00A0Dériver de l’organisation actuelle\u00A0» crée les blocs fonctionnels à partir de l’organigramme\u00A0; vous pouvez aussi créer un bloc fonctionnel manuellement.',
    noticeRegion: 'Résultat du transfert',
    noticeButtons: ['Passer à l’organigramme', 'Fermer le message'],
    assignment:
      'Qui occupera les postes vacants reste à décider\u00A0: l’affectation se fait dans l’organigramme par glisser-déposer ou via «\u00A0Affecter un poste\u00A0» dans le pool de collaborateurs.',
  },
} as const

// ---------------------------------------------------------------------------------------------------------------------
// Hilfen

/** Null FTE in der Schreibweise der Sprache: Punkt im Englischen, sonst Komma */
const ZERO_FTE: Record<Locale, string> = { de: '0,0', en: '0.0', fr: '0,0' }

/** Alle Texte und Beschriftungen (aria-label, title, placeholder) in Dokumentreihenfolge; je Element die eigenen Textknoten. */
function strings(root: Element): string[] {
  const found: string[] = []
  for (const element of [root, ...root.querySelectorAll('*')]) {
    for (const name of ['aria-label', 'title', 'placeholder']) {
      const value = element.getAttribute(name)
      if (value) found.push(`${name}: ${value}`)
    }
    const own = [...element.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent)
      .join('')
    if (own.trim() !== '') found.push(own)
  }
  return found
}

/** Gibt einen Wert so ein wie ein Mensch: React liest ihn über das native Setzen und das Ereignis (`input` bzw. `change`). */
function enter(element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) {
  const prototype =
    element instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : element instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype
  act(() => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  })
}

const click = (element: Element | null | undefined) => act(() => (element as HTMLElement).click())

/** Verlässt ein Feld (React meldet „onBlur“ über `focusout`). */
const leave = (element: Element) => act(() => void element.dispatchEvent(new FocusEvent('focusout', { bubbles: true })))

function spies() {
  return {
    onUndo: vi.fn<() => void>(),
    onRedo: vi.fn<() => void>(),
    onDerive: vi.fn<() => void>(),
    onAdd: vi.fn<() => void>(),
    onChange: vi.fn<Props['onChange']>(),
    onRemove: vi.fn<Props['onRemove']>(),
    onApply: vi.fn<Props['onApply']>(),
    onDismissApplied: vi.fn<() => void>(),
    onShowOrg: vi.fn<() => void>(),
  }
}

/** Wie die Anwendung: Der Hinweis zu Betriebsänderung und Sozialplan entsteht in der Sprache der Oberfläche. */
function propsFor(locale: Locale, patch: Partial<Props> = {}): Props {
  return {
    tom: TOM,
    summary: SUMMARY,
    heads: HEADS,
    alert: tomAlert(SUMMARY, locale),
    unbalancedNames: ['Block C'],
    staleIds: new Set(['CAP01']),
    gradeOptions: [8, 9, 10],
    locationOptions: ['FRA', 'DUS'],
    canUndo: true,
    canRedo: false,
    applied: null,
    ...spies(),
    ...patch,
  }
}

/** Ein TOM, das auf „Hinzufügen“ und „Entfernen“ so reagiert wie die Anwendung (der neue Block hat einen neutralen Namen). */
function Host({ locale }: { locale: Locale }) {
  const [tom, setTom] = useState<readonly TomCapability[]>([BLOCK_A])
  return (
    <TomDesigner
      {...propsFor(locale, {
        tom,
        summary: summarizeTom(tom),
        heads: new Map(),
        alert: null,
        unbalancedNames: [],
        staleIds: new Set(),
        onAdd: () => setTom((current) => [...current, { ...newCapability(current), name: 'Block N' }]),
        onRemove: (id) => setTom((current) => current.filter((capability) => capability.id !== id)),
      })}
    />
  )
}

describe('TomDesigner', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    document.documentElement.lang = ''
  })

  /** Ohne Sprache wie ohne Provider (Deutsch) */
  const show = (props: Props, locale?: Locale, withSwitch = false) => {
    const designer = <TomDesigner {...props} />
    act(() =>
      root.render(
        locale === undefined ? (
          designer
        ) : (
          <I18nProvider locale={locale} storage={null}>
            {withSwitch && <LanguageSwitch />}
            {designer}
          </I18nProvider>
        ),
      ),
    )
    return props
  }

  const find = <T extends Element>(selector: string, text: string, scope: ParentNode = container): T | undefined =>
    [...scope.querySelectorAll<T>(selector)].find((element) => element.textContent?.trim() === text)
  const button = (text: string) => {
    const found = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
      (element) => element.textContent?.trim() === text || element.getAttribute('aria-label') === text,
    )
    if (!found) throw new Error(`Keine Schaltfläche „${text}“`)
    return found
  }
  const card = (label: string) => {
    const found = container.querySelector<HTMLElement>(`article[aria-label="${label}"]`)
    if (!found) throw new Error(`Keine Karte „${label}“`)
    return found
  }
  /** Eingabefeld zu einer Beschriftung innerhalb einer Karte */
  const field = <T extends HTMLElement>(scope: HTMLElement, labelText: string) => {
    const label = find<HTMLLabelElement>('label', labelText, scope)
    if (!label) throw new Error(`Kein Feld „${labelText}“`)
    return document.getElementById(label.htmlFor) as T
  }
  const radio = (modeLabel: string) =>
    [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')].find((input) =>
      input.closest('label')?.textContent?.startsWith(modeLabel),
    )!
  const keepLeadersBox = () => container.querySelector<HTMLInputElement>('input[type="checkbox"]')!
  const region = (label: string) => container.querySelector<HTMLElement>(`section[aria-label="${label}"]`)

  describe('Deutsch: Texte wie vor der Übersetzung', () => {
    it('zeigt alle Texte, Beschriftungen und Tooltips wie bisher (ohne Provider und mit Deutsch gleich)', () => {
      show(propsFor('de', { applied: APPLIED_PRESERVE }))

      expect(strings(container)).toEqual(DE_FULL)
      // Der Prüfer ist nicht blind: In der deutschen Darstellung findet er deutsche Textbausteine.
      expect(countGermanFragments(container)).toBeGreaterThan(0)

      show(propsFor('de', { applied: APPLIED_PRESERVE }), 'de')
      expect(strings(container)).toEqual(DE_FULL)
    })

    it('zeigt das leere TOM mit dem bisherigen Hinweis und sperrt „In SOLL-Organisation & Pool überführen“', () => {
      show(propsFor('de', { tom: [], summary: summarizeTom([]), heads: new Map(), alert: null, unbalancedNames: [], staleIds: new Set(), canUndo: false }))

      expect(strings(container)).toEqual(DE_EMPTY)
      expect(button('In SOLL-Organisation & Pool überführen').disabled).toBe(true)
      expect(button('Rückgängig').disabled).toBe(true)
    })

    it.each(Object.entries(NOTICE_NUMBERS))('nennt die Meldung nach der Überführung wie bisher (%s)', (name, applied) => {
      show(propsFor('de', { applied }))

      expect(region('Ergebnis der Überführung')?.querySelector('p')?.textContent).toBe(NOTICE_SENTENCES.de[name as keyof typeof NOTICE_SENTENCES.de])
    })

    it('liest Bezeichnung und Warnhinweis der Modi aus den Konstanten von tom.ts', () => {
      show(propsFor('de'))

      for (const [mode, label] of Object.entries(TOM_APPLY_MODE_LABELS)) {
        expect(radio(label), mode).toBeDefined()
      }
      expect(container.textContent).toContain(TOM_PRESERVE_WARNING)
    })
  })

  describe('Wörterbuch des TOM-Designers: Mehrzahl in jeder Sprache', () => {
    it('beugt Köpfe, Stellen, Funktionsblöcke und die Meldung: Deutsch und Englisch im Singular nur bei 1, Französisch bei 0 und 1', () => {
      const count = (locale: Locale) => {
        const { tom } = MESSAGES[locale]
        return {
          heads: [0, 1, 2].map((n) => tom.ist.headsCount(n)),
          positions: [0, 1, 2].map((n) => tom.ist.sources(n, 'X')),
          blocks: [0, 1, 2].map((n) => tom.balance.unbalanced.text(n)),
          stale: [0, 1, 2].map((n) => tom.balance.stale(n)),
        }
      }

      expect(count('de').heads).toEqual(['0 Köpfe', '1 Kopf', '2 Köpfe'])
      expect(count('en').heads).toEqual(['0 heads', '1 head', '2 heads'])
      expect(count('fr').heads).toEqual(['0 tête', '1 tête', '2 têtes'])
      expect(count('en').positions).toEqual(['0 positions: X', '1 position: X', '2 positions: X'])
      expect(count('fr').positions).toEqual(['0 poste\u00A0: X', '1 poste\u00A0: X', '2 postes\u00A0: X'])
      expect(count('en').blocks.map((text) => text.slice(text.indexOf(':') + 2))).toEqual(['0 functional blocks', '1 functional block', '2 functional blocks'])
      expect(count('fr').blocks.map((text) => text.slice(text.indexOf(':') + 2))).toEqual(['0 bloc fonctionnel', '1 bloc fonctionnel', '2 blocs fonctionnels'])
      expect(count('de').stale.map((text) => /\((\d) (.+?) ab\)/.exec(text)?.slice(1, 3))).toEqual([['0', 'Funktionsblöcke weichen'], ['1', 'Funktionsblock weicht'], ['2', 'Funktionsblöcke weichen']])
      expect(count('en').stale.map((text) => /\((\d) (.+?)\)\./.exec(text)?.slice(1, 3))).toEqual([['0', 'functional blocks differ'], ['1', 'functional block differs'], ['2', 'functional blocks differ']])
      expect(count('fr').stale.map((text) => /\((\d) (.+?)\)\./.exec(text)?.slice(1, 3))).toEqual([['0', 'bloc fonctionnel diffère'], ['1', 'bloc fonctionnel diffère'], ['2', 'blocs fonctionnels diffèrent']])
    })

    it('setzt die Meldung nach der Überführung für jede Sprache und Anzahl zusammen', () => {
      for (const locale of LOCALES) {
        const { notice } = MESSAGES[locale].tom
        const sentence = (n: { positions: number; vacancies: number; poolPersons: number; transferPersons: number; mode: TomApplyMode }) =>
          `${notice.headline} ${notice.summary(notice.modeNames[n.mode], n.positions, n.vacancies, n.poolPersons, n.transferPersons > 0 ? notice.transfer(n.transferPersons) : '')} ${notice.undoHint}`
        expect(sentence(NOTICE_NUMBERS.many), locale).toBe(NOTICE_SENTENCES[locale].many)
        expect(sentence(NOTICE_NUMBERS.one), locale).toBe(NOTICE_SENTENCES[locale].one)
        expect(sentence(NOTICE_NUMBERS.none), locale).toBe(NOTICE_SENTENCES[locale].none)
      }
    })
  })

  describe.each(['en', 'fr'] as const)('%s: übersetzt, ohne deutschen Text', (locale) => {
    const concrete = CONCRETE[locale]
    const withNotice = () => propsFor(locale, { applied: APPLIED_PRESERVE })

    it('zeigt Überschrift, Aktionen, Modi, Meldung und Bilanz in Wortlaut und Schreibweise der Sprache', () => {
      show(withNotice(), locale)
      const texts = strings(container)

      for (const expected of [...concrete.header, ...concrete.balance, ...concrete.columns]) expect(texts).toContain(expected)
      expect(texts.find((text) => text.startsWith('Target Operating Model'))).toContain(concrete.intro)
      expect([...region(concrete.balanceRegion)!.querySelectorAll('li')].map((item) => item.textContent)).toEqual(concrete.chips)
      expect(
        [...region(concrete.noticeRegion)!.querySelectorAll('button')].map((item) => item.textContent || item.getAttribute('aria-label')),
      ).toEqual([...concrete.noticeButtons])
      expectNoGerman(container, locale)
    })

    it('zeigt die Karten eines Funktionsblocks: IST als Referenz, SOLL mit Eingaben, Köpfen und Stand der Planung', () => {
      show(propsFor(locale), locale)
      const texts = strings(container)

      for (const expected of concrete.cardA) expect(texts).toContain(expected)
      for (const expected of concrete.cardB) expect(texts).toContain(expected)
      for (const expected of concrete.cardC) expect(texts).toContain(expected)
      expectNoGerman(container, locale)
    })

    it('zeigt das leere TOM übersetzt', () => {
      show(propsFor(locale, { tom: [], summary: summarizeTom([]), heads: new Map(), alert: null, unbalancedNames: [], staleIds: new Set() }), locale)

      expect(strings(container)).toContain(concrete.empty)
      expectNoGerman(container, locale)
    })

    it.each(['affectedToPool', 'preserve', 'tabulaRasa'] as const)('nennt die Meldung nach der Überführung im Modus „%s“ in der Sprache, die jetzt gilt', (mode) => {
      // Die Hinweise kommen aus `applyTomToSoll` in der Sprache beim Überführen; der Satz darum entsteht beim Darstellen.
      const applied = noticeFor(mode, locale)
      show(propsFor(locale, { applied }), locale)
      const notice = region(concrete.noticeRegion)!

      expect(notice.querySelector('p')?.textContent).toBe(
        `${MESSAGES[locale].tom.notice.headline} ${MESSAGES[locale].tom.notice.summary(
          MESSAGES[locale].tom.notice.modeNames[mode],
          applied.positions,
          applied.vacancies,
          applied.poolPersons,
          applied.transferPersons > 0 ? MESSAGES[locale].tom.notice.transfer(applied.transferPersons) : '',
        )} ${MESSAGES[locale].tom.notice.undoHint}`,
      )
      expect([...notice.querySelectorAll('li')].map((item) => item.textContent)).toEqual(applied.notes)
      expect(applied.notes.length).toBeGreaterThan(0)
      expect(notice.textContent?.includes(concrete.assignment)).toBe(mode === 'affectedToPool')
      expect(notice.textContent?.includes(MESSAGES[locale].tomText.preserveWarning)).toBe(mode === 'preserve')
      expectNoGerman(container, locale)
    })

    it('nennt die Meldung nach der Überführung für Einzahl und Null', () => {
      show(propsFor(locale, { applied: NOTICE_NUMBERS.one }), locale)
      expect(region(concrete.noticeRegion)?.querySelector('p')?.textContent).toBe(NOTICE_SENTENCES[locale].one)

      show(propsFor(locale, { applied: NOTICE_NUMBERS.none }), locale)
      expect(region(concrete.noticeRegion)?.querySelector('p')?.textContent).toBe(NOTICE_SENTENCES[locale].none)
      expectNoGerman(container, locale)
    })

    it('wechselt bei geöffnetem Reiter die Sprache und behält den gewählten Modus', () => {
      show(withNotice(), 'de', true)
      click(radio(TOM_APPLY_MODE_LABELS.tabulaRasa))
      expect(radio(TOM_APPLY_MODE_LABELS.tabulaRasa).checked).toBe(true)
      expect(keepLeadersBox().disabled).toBe(false)

      click(button(locale.toUpperCase()))

      expect(strings(container)).toContain(concrete.header[1])
      expect(radio(MESSAGES[locale].tomText.modes.tabulaRasa).checked).toBe(true)
      expect(keepLeadersBox().disabled).toBe(false)
      // Die Meldung und der Hinweis zu Betriebsänderung und Sozialplan kommen aus der Anwendung; hier gilt, was sie übergibt.
      expect(region(MESSAGES[locale].tom.balance.region)).not.toBeNull()
      expectNoGerman(container, locale)
    })
  })

  describe.each(LOCALES)('%s: Verhalten ist in jeder Sprache gleich', (locale) => {
    const { tom: texts, tomText } = MESSAGES[locale]
    const checkNoGerman = (ignore: readonly string[] = []) => {
      if (locale !== 'de') expectNoGerman(container, locale, ignore)
    }

    it('meldet eine geänderte Menge und markiert eine ungültige Eingabe, ohne sie weiterzugeben', () => {
      const { onChange } = show(propsFor(locale), locale)
      const keep = field<HTMLInputElement>(card(texts.soll.label('Block A')), texts.soll.amounts.keep)
      expect(keep.value).toBe('2')

      enter(keep, '2.5')
      expect(onChange).toHaveBeenLastCalledWith('CAP01', { sollKeepFte: 2.5 }, 'sollKeepFte')
      expect(keep.value).toBe('2.5')
      expect(keep.getAttribute('aria-invalid')).toBe('false')

      enter(keep, '-1')
      expect(keep.getAttribute('aria-invalid')).toBe('true')
      expect(onChange).toHaveBeenCalledTimes(1)

      leave(keep)
      expect(keep.value).toBe('2')
      expect(keep.getAttribute('aria-invalid')).toBe('false')

      for (const [label, id, key] of [
        [texts.soll.amounts.transfer, 'CAP01', 'sollTransferFte'],
        [texts.soll.amounts.cut, 'CAP01', 'sollCutFte'],
        [texts.soll.amounts.build, 'CAP01', 'sollNewFte'],
      ] as const) {
        enter(field<HTMLInputElement>(card(texts.soll.label('Block A')), label), '3')
        expect(onChange).toHaveBeenLastCalledWith(id, { [key]: 3 }, key)
      }
      checkNoGerman()
    })

    it('nimmt eine Menge mit Dezimalkomma wie mit Dezimalpunkt an, in jeder Sprache', () => {
      const { onChange } = show(propsFor(locale), locale)
      const cut = field<HTMLInputElement>(card(texts.soll.label('Block A')), texts.soll.amounts.cut)
      // jsdom verwirft „2,5“ in einem Zahlenfeld; Browser mit Dezimalkomma können den Text so melden. Darum als Textfeld prüfen
      // (React setzt den Typ bei jedem Rendern zurück).
      const type = (text: string) => {
        cut.type = 'text'
        enter(cut, text)
      }

      for (const [typed, amount] of [['2,5', 2.5], ['1.25', 1.25], ['0,75', 0.75], ['7', 7]] as const) {
        type(typed)
        expect(onChange).toHaveBeenLastCalledWith('CAP01', { sollCutFte: amount }, 'sollCutFte')
        expect(cut.getAttribute('aria-invalid')).toBe('false')
      }
      vi.mocked(onChange).mockClear()
      for (const invalid of ['2,', '1,2,3', 'abc', '1e3', '-1']) {
        type(invalid)
        expect(cut.getAttribute('aria-invalid'), invalid).toBe('true')
      }
      expect(onChange).not.toHaveBeenCalled()
    })

    it('ändert Name, Abteilung, Standort (in Großbuchstaben), Grade und Begründung', () => {
      const { onChange } = show(propsFor(locale), locale)
      const target = card(texts.soll.label('Block A'))

      enter(container.querySelector<HTMLInputElement>(`[aria-label="${texts.soll.nameAria('CAP01')}"]`)!, 'Block X')
      expect(onChange).toHaveBeenLastCalledWith('CAP01', { name: 'Block X' }, 'name')
      enter(field<HTMLInputElement>(target, texts.soll.department), 'Unit X')
      expect(onChange).toHaveBeenLastCalledWith('CAP01', { department: 'Unit X' }, 'department')
      enter(field<HTMLInputElement>(target, texts.soll.location), 'dus')
      expect(onChange).toHaveBeenLastCalledWith('CAP01', { location: 'DUS' }, 'location')
      enter(field<HTMLTextAreaElement>(target, texts.soll.rationale.label), 'Reason X')
      expect(onChange).toHaveBeenLastCalledWith('CAP01', { rationale: 'Reason X' }, 'rationale')

      const grade = field<HTMLSelectElement>(target, texts.soll.grade.label)
      expect([...grade.options].map((option) => option.textContent)).toEqual([texts.soll.grade.none, '8', '9', '10'])
      enter(grade, '10')
      expect(onChange).toHaveBeenLastCalledWith('CAP01', { targetGrade: 10 }, 'targetGrade')
      enter(grade, '')
      expect(onChange).toHaveBeenLastCalledWith('CAP01', { targetGrade: null }, 'targetGrade')
      // Ein Grade außerhalb der Auswahl bleibt wählbar.
      expect([...field<HTMLSelectElement>(card(texts.soll.label('Block C')), texts.soll.grade.label).options].map((option) => option.textContent)).toContain('12')
      checkNoGerman()
    })

    it('fügt einen Funktionsblock hinzu (das Namensfeld bekommt den Fokus) und entfernt ihn wieder', () => {
      act(() =>
        root.render(
          <I18nProvider locale={locale} storage={null}>
            <Host locale={locale} />
          </I18nProvider>,
        ),
      )
      expect(container.querySelectorAll('article')).toHaveLength(2)

      click(button(texts.actions.add.label))

      expect(container.querySelectorAll('article')).toHaveLength(4)
      const added = container.querySelector<HTMLInputElement>(`[aria-label="${texts.soll.nameAria('CAP02')}"]`)!
      expect(added.value).toBe('Block N')
      expect(document.activeElement).toBe(added)
      expect(card(texts.soll.label('Block N'))).toBeDefined()

      click(button(texts.soll.removeAria('Block N')))
      expect(container.querySelectorAll('article')).toHaveLength(2)
      click(button(texts.soll.removeAria('Block A')))
      expect(container.querySelectorAll('article')).toHaveLength(0)
      expect(container.textContent).toContain(texts.empty)
      checkNoGerman(['Block N'])
    })

    it('meldet Ableiten, Hinzufügen und Entfernen und sperrt Rückgängig und Wiederholen, solange es nichts gibt', () => {
      const props = show(propsFor(locale, { canUndo: false, canRedo: true }), locale)
      const { common } = MESSAGES[locale]

      expect(button(common.undo).disabled).toBe(true)
      click(button(common.undo))
      expect(props.onUndo).not.toHaveBeenCalled()
      click(button(common.redo))
      expect(props.onRedo).toHaveBeenCalledTimes(1)
      click(button(texts.actions.derive.label))
      expect(props.onDerive).toHaveBeenCalledTimes(1)
      click(button(texts.actions.add.label))
      expect(props.onAdd).toHaveBeenCalledTimes(1)
      click(button(texts.soll.removeAria('Block A')))
      expect(props.onRemove).toHaveBeenCalledWith('CAP01')
      // Ein Funktionsblock ohne Namen heißt in der Beschriftung nach seiner Kennung.
      click(button(texts.soll.removeAria('CAP02')))
      expect(props.onRemove).toHaveBeenLastCalledWith('CAP02')

      show({ ...props, canUndo: true, canRedo: false }, locale)
      click(button(common.undo))
      expect(props.onUndo).toHaveBeenCalledTimes(1)
      expect(button(common.redo).disabled).toBe(true)
      checkNoGerman()
    })

    it('leitet das SOLL mit dem gewählten Modus ab: Standard, „Bestand vorläufig fortschreiben“ und Tabula Rasa mit und ohne Führungsstellen', () => {
      const { onApply } = show(propsFor(locale), locale)
      const apply = () => click(button(texts.apply.button.label))
      expect(radio(tomText.modes.affectedToPool).checked).toBe(true)
      expect(keepLeadersBox().checked).toBe(true)
      expect(keepLeadersBox().disabled).toBe(true)
      // Der Warnhinweis steht dauerhaft unter „Bestand vorläufig fortschreiben“, nicht erst nach der Wahl.
      expect(radio(tomText.modes.preserve).closest('label')?.textContent).toContain(tomText.preserveWarning)

      apply()
      expect(onApply).toHaveBeenLastCalledWith('affectedToPool', true)

      click(radio(tomText.modes.preserve))
      expect(radio(tomText.modes.preserve).checked).toBe(true)
      expect(keepLeadersBox().disabled).toBe(true)
      apply()
      expect(onApply).toHaveBeenLastCalledWith('preserve', true)

      click(radio(tomText.modes.tabulaRasa))
      expect(keepLeadersBox().disabled).toBe(false)
      click(keepLeadersBox())
      apply()
      expect(onApply).toHaveBeenLastCalledWith('tabulaRasa', false)
      expect(onApply).toHaveBeenCalledTimes(3)
      checkNoGerman()
    })

    it('zeigt die Meldung nach der Überführung, schließt sie und wechselt zum Organigramm', () => {
      const applied = noticeFor('affectedToPool', locale)
      const props = show(propsFor(locale, { applied }), locale)
      const notice = region(texts.notice.region)!

      expect(notice.textContent).toContain(texts.notice.assignment)
      expect([...notice.querySelectorAll('li')].map((item) => item.textContent)).toEqual(applied.notes)
      click(button(texts.notice.showOrg))
      expect(props.onShowOrg).toHaveBeenCalledTimes(1)
      click(button(texts.notice.dismiss))
      expect(props.onDismissApplied).toHaveBeenCalledTimes(1)

      show({ ...props, applied: null }, locale)
      expect(region(texts.notice.region)).toBeNull()
      checkNoGerman()
    })

    it('benennt unstimmige und veraltete Funktionsblöcke und zeigt den Hinweis zu Betriebsänderung und Sozialplan nur mit Anlass', () => {
      show(propsFor(locale), locale)
      expect(container.textContent).toContain(texts.balance.unbalanced.text(1))
      expect(container.textContent).toContain(texts.balance.stale(1))
      expect(container.querySelector('li[title$="Block C"]')).not.toBeNull()
      expect(container.querySelectorAll('p strong')).toHaveLength(1)
      expect(container.querySelector('p strong')?.textContent).toBe(texts.balance.alertTitle(tomAlert(SUMMARY, locale)!.title))

      show(
        propsFor(locale, {
          tom: [BLOCK_B],
          summary: summarizeTom([BLOCK_B]),
          heads: new Map(),
          alert: tomAlert(summarizeTom([BLOCK_B]), locale),
          unbalancedNames: [],
          staleIds: new Set(),
        }),
        locale,
      )
      expect(container.querySelector('p strong')).toBeNull()
      expect(container.textContent).not.toContain(texts.balance.unbalanced.text(1))
      // Ohne Anlass bleibt nur die FTE-Bilanz: Der letzte Chip nennt den Aufbau in der Schreibweise der Sprache.
      expect(region(texts.balance.region)?.querySelector('li:last-child')?.textContent).toBe(
        texts.balance.chip(texts.balance.chips.build.label, ZERO_FTE[locale]),
      )
      checkNoGerman()
    })
  })

  // -------------------------------------------------------------------------------------------------------------------
  // TSA, Mindestbedarf und Szenario-Leiste (Cockpit 2.0): Alle neuen Angaben sind optional. Ohne sie bleibt die Darstellung
  // so, wie die Tests oben sie prüfen.

  describe('TSA, Mindestbedarf und Szenario-Leiste', () => {
    /** TSA 1,5 FTE über 24 Monate; der Bedarf von 5,0 FTE ist am Day 1 gedeckt, nach dem TSA-Ende fehlen 1,5 FTE */
    const BLOCK_D: TomCapability = {
      id: 'CAP04',
      name: 'Block D',
      department: 'Unit D',
      location: 'FRA',
      targetGrade: 9,
      istFte: 5,
      sollKeepFte: 2,
      sollTransferFte: 1,
      sollCutFte: 0.5,
      sollNewFte: 0.5,
      tsaFte: 1.5,
      tsaDurationMonths: 24,
      operationalDemandFte: 5,
      sourceNodeIds: ['D1', 'D2'],
      rationale: '',
    }
    /** Der Bedarf von 3,5 FTE liegt über der Besetzung von 2,0 FTE: Schon am Day 1 fehlen 1,5 FTE */
    const BLOCK_E: TomCapability = {
      id: 'CAP05',
      name: 'Block E',
      department: 'Unit E',
      location: 'DUS',
      targetGrade: null,
      istFte: 2,
      sollKeepFte: 2,
      sollTransferFte: 0,
      sollCutFte: 0,
      sollNewFte: 0,
      operationalDemandFte: 3.5,
      sourceNodeIds: ['E1'],
      rationale: '',
    }
    /** Der Bedarf von 1,0 FTE ist gedeckt */
    const BLOCK_F: TomCapability = { ...BLOCK_E, id: 'CAP06', name: 'Block F', department: 'Unit F', istFte: 3, sollKeepFte: 3, operationalDemandFte: 1, sourceNodeIds: ['F1'] }
    const TSA_TOM = [BLOCK_D, BLOCK_E, BLOCK_F]

    /** Wie die Anwendung: Bilanz, TSA-Lebenszyklus und Funktionsbilanz aus dem TOM des aktiven Szenarios (36 Monate Standard) */
    const tsaProps = (locale: Locale, patch: Partial<Props> = {}): Props => {
      const tom = patch.tom ?? TSA_TOM
      const summary = summarizeTom(tom)
      return propsFor(locale, {
        tom,
        summary,
        heads: new Map(),
        alert: tomAlert(summary, locale),
        unbalancedNames: [],
        staleIds: new Set(),
        defaultTsaMonths: 36,
        tsaOverview: computeTsaOverview(tom, { defaultMonths: 36 }),
        functionBalance: calculateFunctionBalance(tom, locale),
        ...patch,
      })
    }
    const groups = () => [...container.querySelectorAll('[role="group"]')]

    it('zeigt die Zeile „TSA und Mindestbedarf“ nur mit Standard-Laufzeit oder bei Blöcken, die schon Werte tragen', () => {
      show(propsFor('de'))
      expect(groups()).toHaveLength(0)
      expect(container.querySelector('li[title^="Kapazität in der Bank SE"]')).toBeNull()

      show(propsFor('de', { defaultTsaMonths: 36 }))
      expect(groups()).toHaveLength(TOM.length)

      show(propsFor('de', { tom: [BLOCK_A, BLOCK_D], summary: summarizeTom([BLOCK_A, BLOCK_D]), heads: new Map() }))
      expect(groups().map((group) => group.closest('article')?.getAttribute('aria-label'))).toEqual(['SOLL: Block D'])
    })

    it('stellt die Szenario-Leiste über die Überschrift des Reiters', () => {
      show(propsFor('de', { scenarioBar: <aside aria-label="Leiste" /> }))

      const root = container.firstElementChild!
      expect(root.children[0].getAttribute('aria-label')).toBe('Leiste')
      expect(root.children[1].getAttribute('aria-label')).toBe('TOM-Designer')
    })

    it('nennt auf Deutsch Eingaben, Chips, Tooltips und die vorgegebene Warnung der Funktionsbilanz im Wortlaut', () => {
      show(tsaProps('de', { unbalancedNames: ['Block X'] }))
      const items = [...region('FTE-Bilanz')!.querySelectorAll('li')]

      expect(items.map((item) => item.textContent)).toEqual([
        'IST-FTE: 10,0',
        'Verbleib Bank SE (FTE): 7,0',
        'TSA-Kapazität (FTE): 1,5',
        'Übergang § 613a (FTE): 1,0',
        'Netto-Abbau (FTE): 0,5',
        'Aufbau (FTE): 0,5',
        '⚡ Unstimmige Summe: 1 Funktionsblock',
        '⚠ Mindestbedarf unterschritten: 1 Funktion',
        '⚠ Nach TSA-Ende unter Mindestbedarf: 1 Funktion',
      ])
      expect(items[2].title).toBe(
        'Kapazität in der Bank SE, die befristet für das TSA (Übergangsdienstleistungsvertrag) zugunsten der Käufer-Niederlassung gebunden ist: Sie zählt am Day 1 zum Verbleib und entfällt mit dem Ende der Laufzeit (Stranded Capacity). Längste Laufzeit: 24 Monate · TSA-Umfang: 36,0 FTE-Monate (Kostenindikator)',
      )
      // Mit TSA nennt der Tooltip die Identität einschließlich TSA, ohne TSA bleibt er wie bisher (siehe oben).
      expect(items[6].title).toBe('Verbleib, TSA, Übergang und Abbau entsprechen nicht dem IST-FTE: Block X')
      expect(items[7].title).toBe(
        '⚠ Prozessrisiko / Überlastungsgefahr (§ 87 Abs. 1 Nr. 7 BetrVG): In Funktion Block E fehlen 1,5 FTE zur operativen Mindestabdeckung.',
      )
      expect(items[8].title).toBe(
        '⚠ Prozessrisiko nach TSA-Ende (§ 87 Abs. 1 Nr. 7 BetrVG): In Funktion Block D fehlen nach Ablauf des TSA 1,5 FTE zur operativen Mindestabdeckung.',
      )

      const blockD = card('SOLL: Block D')
      expect([...blockD.querySelectorAll('[role="group"] label')].map((label) => label.textContent)).toEqual([
        'TSA-Kapazität (FTE)',
        'TSA-Laufzeit (Monate)',
        'Mindestbedarf (FTE)',
      ])
      const [demandNote, balance] = blockD.querySelectorAll<HTMLElement>('[role="status"]')
      expect(demandNote.textContent).toBe('⚠ Nach TSA-Ende fehlen 1,5 FTE zum Mindestbedarf')
      expect(demandNote.title).toBe(
        'Mindestbedarf 5,0 FTE · besetzt am Day 1: 5,0 FTE (Verbleib + TSA + Übergang + Aufbau) · nach TSA-Ende: 3,5 FTE (Verbleib + Übergang + Aufbau)',
      )
      expect(balance.textContent).toBe('⚠ −0,5 FTE Abbau · TSA 1,5 FTE · +0,5 FTE Aufbau')
      expect(balance.title).toBe('IST 5,0 FTE = Verbleib 2,0 + TSA 1,5 + Übergang 1,0 + Abbau 0,5')
    })

    describe.each(LOCALES)('%s: TSA, Mindestbedarf und Lücken', (locale) => {
      const { tom: texts, balanceText } = MESSAGES[locale]
      const tsa = texts.soll.tsaDemand
      const fte = (value: number) => formatFteFor(value, locale)
      const checkNoGerman = () => {
        if (locale !== 'de') expectNoGerman(container, locale)
      }
      const input = (name: string, label: string) => field<HTMLInputElement>(card(texts.soll.label(name)), label)
      /** Hinweis zum Mindestbedarf und Stand der Planung am Ende der SOLL-Karte */
      const notes = (name: string) => [...card(texts.soll.label(name)).querySelectorAll<HTMLElement>('[role="status"]')]

      it('meldet TSA-Kapazität, Laufzeit und Mindestbedarf mit den Feldern des TOM; ein leeres Feld entfernt die Angabe', () => {
        const { onChange } = show(tsaProps(locale), locale)
        const [capacity, months, demand] = [tsa.fte.label, tsa.months.label, tsa.demand.label].map((label) => input('Block D', label))
        expect([capacity.value, months.value, demand.value]).toEqual(['1.5', '24', '5'])
        expect(months.getAttribute('max')).toBe('120')

        enter(capacity, '2')
        expect(onChange).toHaveBeenLastCalledWith('CAP04', { tsaFte: 2 }, 'tsaFte')
        enter(months, '12')
        expect(onChange).toHaveBeenLastCalledWith('CAP04', { tsaDurationMonths: 12 }, 'tsaDurationMonths')
        // 0 ist ein erfasster Mindestbedarf, nicht „nicht erfasst“.
        enter(demand, '0')
        expect(onChange).toHaveBeenLastCalledWith('CAP04', { operationalDemandFte: 0 }, 'operationalDemandFte')

        // Leer heißt „Angabe entfällt“: Der Schlüssel steht mit `undefined` im Änderungswunsch, sonst bliebe der Wert im TOM.
        for (const [name, edited] of [['tsaDurationMonths', months], ['operationalDemandFte', demand]] as const) {
          enter(edited, '')
          const [id, edit, key] = vi.mocked(onChange).mock.lastCall!
          expect([id, key, Object.keys(edit), edit[name]]).toEqual(['CAP04', name, [name], undefined])
        }
        checkNoGerman()
      })

      it('zeigt den Standard des Szenarios als Platzhalter der Laufzeit und „nicht erfasst“ beim Mindestbedarf', () => {
        show(propsFor(locale, { defaultTsaMonths: 24 }), locale)

        const [capacity, months, demand] = [tsa.fte.label, tsa.months.label, tsa.demand.label].map((label) => input('Block A', label))
        expect([capacity.value, months.value, months.placeholder, demand.value, demand.placeholder]).toEqual(['0', '', '24', '', tsa.demand.placeholder])
        expect(months.title).toBe(tsa.months.title(24, 120))
        checkNoGerman()
      })

      it('markiert ungültige Laufzeiten und Mengen, ohne sie weiterzugeben, und zeigt beim Verlassen den gespeicherten Wert', () => {
        const { onChange } = show(tsaProps(locale), locale)
        const months = input('Block D', tsa.months.label)
        const demand = input('Block D', tsa.demand.label)

        // Nur ganze Monate von 1 bis 120
        for (const invalid of ['0', '121', '2.5', '-3', '1e2']) {
          enter(months, invalid)
          expect(months.getAttribute('aria-invalid'), invalid).toBe('true')
        }
        for (const invalid of ['-1', '1e3']) {
          enter(demand, invalid)
          expect(demand.getAttribute('aria-invalid'), invalid).toBe('true')
        }
        expect(onChange).not.toHaveBeenCalled()

        for (const valid of ['1', '120']) {
          enter(months, valid)
          expect(months.getAttribute('aria-invalid'), valid).toBe('false')
        }
        expect(onChange).toHaveBeenLastCalledWith('CAP04', { tsaDurationMonths: 120 }, 'tsaDurationMonths')

        enter(months, '2.5')
        leave(months)
        expect([months.value, months.getAttribute('aria-invalid')]).toEqual(['24', 'false'])
        checkNoGerman()
      })

      it('nennt TSA-Kapazität und Lücken gegenüber dem Mindestbedarf in der FTE-Bilanz, in den Tooltips und an den Karten', () => {
        show(tsaProps(locale, { unbalancedNames: ['Block X'] }), locale)
        const { chips } = texts.balance
        const items = [...region(texts.balance.region)!.querySelectorAll('li')]

        expect(items.map((item) => item.textContent)).toEqual([
          texts.balance.chip(chips.ist.label, fte(10)),
          texts.balance.chip(chips.keep.label, fte(7)),
          texts.balance.chip(chips.tsa.label, fte(1.5)),
          texts.balance.chip(chips.transfer.label, fte(1)),
          texts.balance.chip(chips.cut.label, fte(0.5)),
          texts.balance.chip(chips.build.label, fte(0.5)),
          texts.balance.unbalanced.text(1),
          texts.balance.gaps.day1(1),
          texts.balance.gaps.afterTsa(1),
        ])
        // Der Tooltip nennt die Laufzeit, die Identität mit TSA und die Funktionen im Wortlaut der Funktionsbilanz.
        expect(items[2].title).toBe(`${chips.tsa.title}. ${texts.balance.tsaTerm(24, fte(36))}`)
        expect(items[6].title).toBe(texts.balance.unbalanced.titleTsa('Block X'))
        expect(items[7].title).toBe(balanceText.functions.gap('Block E', fte(1.5)))
        expect(items[8].title).toBe(balanceText.functions.gapAfterTsa('Block D', fte(1.5)))

        const [noteD] = notes('Block D')
        expect([noteD.textContent, noteD.title]).toEqual([tsa.status.gapAfterTsa(fte(1.5)), tsa.status.title(fte(5), fte(5), fte(3.5))])
        expect(notes('Block E')[0].textContent).toBe(tsa.status.gap(fte(1.5)))
        expect(notes('Block F')[0].textContent).toBe(tsa.status.covered)
        // Die Identität steht im Tooltip der Karte, mit TSA nur bei Blöcken, die TSA-Kapazität haben.
        expect(notes('Block D').at(-1)?.title).toBe(texts.soll.balanceTitleTsa(fte(5), fte(2), fte(1.5), fte(1), fte(0.5)))
        expect(notes('Block D').at(-1)?.textContent).toBe(capabilityBalance(BLOCK_D, locale).label)
        expect(notes('Block E').at(-1)?.title).toBe(texts.soll.balanceTitle(fte(2), fte(2), fte(0), fte(0)))
        checkNoGerman()
      })

      it('zeigt ohne Funktionsbilanz keine Lücken und mit lauter gedeckten Funktionen den Chip „gedeckt“', () => {
        show(tsaProps(locale, { functionBalance: undefined }), locale)
        expect(notes('Block D')).toHaveLength(1)
        expect(region(texts.balance.region)!.textContent).not.toContain(texts.balance.gaps.day1(1))

        show(tsaProps(locale, { tom: [BLOCK_F] }), locale)
        const items = [...region(texts.balance.region)!.querySelectorAll('li')]
        expect(items.at(-1)?.textContent).toBe(texts.balance.gaps.covered(1))
        expect(items.at(-1)?.title).toBe(texts.balance.gaps.coveredTitle)
        // Ohne TSA-Kapazität im TOM gibt es keinen Chip dafür.
        expect(items.map((item) => item.textContent)).not.toContain(texts.balance.chip(texts.balance.chips.tsa.label, fte(0)))
        checkNoGerman()
      })
    })
  })
})
