// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { OrgTree, TomCapability, TomSummary } from '../types.ts'
import { TEXTS } from '../i18n/areas/tomText.ts'
import { formatFteFor } from '../i18n/format.ts'
import { LOCALES, type Locale } from '../i18n/locale.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { calculateCapacityBalance, calculateFunctionBalance } from './reconciliation.ts'
import {
  TOM_ALERT_TITLE,
  TOM_APPLY_MODE_LABELS,
  TOM_PRESERVE_WARNING,
  applyTomToSoll,
  capabilityBalance,
  capabilityHeads,
  functionCore,
  newCapability,
  reverseEngineerTom,
  summarizeTom,
  tomAlert,
  tomAlertText,
  tomApplyModeLabel,
  tomPreserveWarning,
  type TomApplyMode,
} from './tom.ts'
import { addNode, setNodeOccupants, type NodeAttributes } from './treeEdit.ts'
import { computeTsaOverview, tsaWarning } from './tsa.ts'

/**
 * Texte des TOM in Englisch und Französisch: Hinweis zu Betriebsänderung und Sozialplan, Modi der Überführung, Stand der
 * Funktionsblöcke und die Hinweise nach „In SOLL überführen“. Die Daten sind neutral (Personen „Person 1“, Funktionsblöcke
 * „Alpha“ und „Beta“), damit in den Texten nur das Wörterbuch spricht. Die in den Daten gespeicherten Hinweise der Personen
 * im Pool bleiben in jeder Sprache deutsch.
 */

// ---------------------------------------------------------------------------------------------------------------------
// Neutrale Organisation: Gruppenleitung L1 mit vier Stellen „Alpha“ und zwei Stellen „Beta“

const attributes = (name: string, title: string, patch: Partial<NodeAttributes> = {}): NodeAttributes => ({
  name,
  title,
  grade: 9,
  location: 'FRA',
  department: '',
  isInternal: true,
  ...patch,
})

function organisation(shared: boolean): OrgTree {
  let org = addNode([], null, 'L1', attributes('Person 0', 'Role L', { structureRole: 'gruppenleitung', department: 'Credit', grade: 12 }))
  const staff: [string, string, string][] = [
    ['A1', 'Person 1', 'Clerk Alpha'],
    ['A2', 'Person 2', 'Clerk Alpha'],
    ['A3', 'Person 3', 'Clerk Alpha'],
    ['A4', 'Person 4', 'Clerk Alpha'],
    ['B1', 'Person 5', 'Clerk Beta'],
    ['B2', 'Person 6', 'Clerk Beta'],
  ]
  for (const [id, name, title] of staff) org = addNode(org, 'L1', id, attributes(name, title))
  if (!shared) return org
  // Job-Sharing auf zwei Stellen von „Alpha“: 60 % + 40 % und 80 % + 20 %
  org = setNodeOccupants(org, 'A3', [
    { name: 'Person 3a', personnelNumber: 'n31', fte: 0.6, isInternal: true },
    { name: 'Person 3b', personnelNumber: 'n32', fte: 0.4, isInternal: true },
  ])
  return setNodeOccupants(org, 'A4', [
    { name: 'Person 4a', personnelNumber: 'n41', fte: 0.8, isInternal: true },
    { name: 'Person 4b', personnelNumber: 'n42', fte: 0.2, isInternal: true },
  ])
}

const ORG = organisation(false)
const ORG_SHARED = organisation(true)

function blocks(org: OrgTree) {
  const [lead, alpha, beta] = reverseEngineerTom(org)
  return {
    lead,
    alpha,
    beta,
    plan: (change: Partial<TomCapability>, betaChange: Partial<TomCapability> = {}): TomCapability[] => [
      lead,
      { ...alpha, ...change },
      { ...beta, ...betaChange },
    ],
  }
}

const PLAN = blocks(ORG)
const PLAN_SHARED = blocks(ORG_SHARED)

describe('neutrale Organisation der Tests', () => {
  it('ergibt die Funktionsblöcke „Alpha“ (4,0 FTE) und „Beta“ (2,0 FTE) neben der Führung', () => {
    for (const { lead, alpha, beta } of [PLAN, PLAN_SHARED]) {
      expect([alpha.name, alpha.istFte, beta.name, beta.istFte, lead.istFte]).toEqual(['Alpha', 4, 'Beta', 2, 1])
    }
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// Hinweis zu Betriebsänderung und Sozialplan

const SUMMARY: TomSummary = {
  istFte: 10,
  keepFte: 6,
  transferFte: 2,
  cutFte: 2,
  newFte: 0,
  sollFte: 6,
  differenceFte: 0,
  unbalancedIds: [],
  socialPlanAlert: true,
}

const TITLE = {
  de: 'Betriebsänderung / Sozialplan prüfen (§§ 111, 112 BetrVG, § 95 Auswahlrichtlinien)',
  en: 'Operational change (Betriebsänderung) / social plan to be reviewed (§§ 111, 112 BetrVG, § 95 selection guidelines)',
  fr: 'Vérifier la modification d’exploitation (Betriebsänderung) / le plan social (§§ 111, 112 BetrVG, § 95 critères de sélection)',
} as const

const BASE_DETAIL = {
  de:
    'Den 10,0 IST-FTE stehen nur 6,0 Verbleib-FTE in Bank SE gegenüber (2,0 Abbau, 2,0 Übergang § 613a). ' +
    'Ein erzwungenes Bewerbungsverfahren ersetzt keine Sozialauswahl (§ 1 Abs. 3 KSchG).',
  en:
    'The 10.0 current FTE are matched by only 6.0 remaining FTE at Bank SE (2.0 reduction, 2.0 transfer § 613a). ' +
    'A forced application procedure does not replace social selection (§ 1 para. 3 KSchG).',
  fr:
    'Aux 10,0 ETP actuels ne correspondent que 6,0 ETP maintenus chez Bank SE (2,0 réduction, 2,0 transfert § 613a). ' +
    'Une procédure de candidature imposée ne remplace pas la sélection sociale (§ 1 al. 3 KSchG).',
} as const

const HEADS_SENTENCE = {
  de: (parts: string) => `Wegen Teilzeit sind mehr Köpfe als FTE betroffen: ${parts}. Das Arbeitsrecht zählt Köpfe, nicht FTE (§ 111 BetrVG, § 17 KSchG).`,
  en: (parts: string) => `Because of part-time work, more heads than FTE are affected: ${parts}. Labour law counts heads, not FTE (§ 111 BetrVG, § 17 KSchG).`,
  fr: (parts: string) =>
    `En raison du temps partiel, davantage de personnes que d’ETP sont concernées\u00A0: ${parts}. Le droit du travail compte les têtes, pas les ETP (§ 111 BetrVG, § 17 KSchG).`,
} as const

interface AlertCase {
  name: string
  summary: TomSummary
  /** Erwartete Aussage hinter der Überschrift */
  detail: Record<'de' | 'en' | 'fr', string>
}

const ALERT_CASES: AlertCase[] = [
  { name: 'Abbau und Übergang', summary: SUMMARY, detail: BASE_DETAIL },
  {
    name: 'noch keinem Ziel zugeordnet',
    summary: { ...SUMMARY, differenceFte: 1.5 },
    detail: {
      de: `${BASE_DETAIL.de} Noch keinem Ziel zugeordnet: 1,5 FTE.`,
      en: `${BASE_DETAIL.en} Not yet assigned to a target: 1.5 FTE.`,
      fr: `${BASE_DETAIL.fr} Non encore affectés à une cible\u00A0: 1,5 ETP.`,
    },
  },
  {
    name: 'mehr zugeordnet als vorhanden',
    summary: { ...SUMMARY, differenceFte: -0.5 },
    detail: {
      de: `${BASE_DETAIL.de} Mehr zugeordnet als im IST vorhanden: 0,5 FTE.`,
      en: `${BASE_DETAIL.en} More assigned than available in the current state: 0.5 FTE.`,
      fr: `${BASE_DETAIL.fr} Plus d’ETP affectés qu’il n’en existe dans la situation actuelle\u00A0: 0,5 ETP.`,
    },
  },
  {
    name: 'Köpfe im Abbau (Mehrzahl)',
    summary: { ...SUMMARY, istHeads: 12, cutHeads: 3, transferHeads: 0, headsExceedFte: true },
    detail: {
      de: `${BASE_DETAIL.de} ${HEADS_SENTENCE.de('3 Personen im Abbau (2,0 FTE)')}`,
      en: `${BASE_DETAIL.en} ${HEADS_SENTENCE.en('3 persons in reduction (2.0 FTE)')}`,
      fr: `${BASE_DETAIL.fr} ${HEADS_SENTENCE.fr('3 personnes en réduction (2,0 ETP)')}`,
    },
  },
  {
    name: 'Köpfe im Übergang (Einzahl)',
    summary: { ...SUMMARY, istHeads: 12, cutHeads: 0, transferHeads: 1, headsExceedFte: true },
    detail: {
      de: `${BASE_DETAIL.de} ${HEADS_SENTENCE.de('1 Person im Übergang (2,0 FTE)')}`,
      en: `${BASE_DETAIL.en} ${HEADS_SENTENCE.en('1 person in transfer (2.0 FTE)')}`,
      fr: `${BASE_DETAIL.fr} ${HEADS_SENTENCE.fr('1 personne en transfert (2,0 ETP)')}`,
    },
  },
  {
    name: 'Köpfe im Abbau und im Übergang, dazu eine offene Zuordnung',
    summary: { ...SUMMARY, differenceFte: 1, istHeads: 12, cutHeads: 1, transferHeads: 4, headsExceedFte: true },
    detail: {
      de: `${BASE_DETAIL.de} Noch keinem Ziel zugeordnet: 1,0 FTE. ${HEADS_SENTENCE.de('1 Person im Abbau (2,0 FTE) und 4 Personen im Übergang (2,0 FTE)')}`,
      en: `${BASE_DETAIL.en} Not yet assigned to a target: 1.0 FTE. ${HEADS_SENTENCE.en('1 person in reduction (2.0 FTE) and 4 persons in transfer (2.0 FTE)')}`,
      fr: `${BASE_DETAIL.fr} Non encore affectés à une cible\u00A0: 1,0 ETP. ${HEADS_SENTENCE.fr('1 personne en réduction (2,0 ETP) et 4 personnes en transfert (2,0 ETP)')}`,
    },
  },
  {
    name: 'Köpfe, aber nicht mehr als FTE: kein Hinweis zur Teilzeit',
    summary: { ...SUMMARY, istHeads: 10, cutHeads: 2, transferHeads: 2, headsExceedFte: false },
    detail: BASE_DETAIL,
  },
]

describe('tomAlert: Hinweis zu Betriebsänderung und Sozialplan in Englisch und Französisch', () => {
  describe.each(ALERT_CASES)('$name', ({ summary, detail }) => {
    it.each(LOCALES)('nennt Überschrift, Aussage und beides zusammen (%s)', (locale) => {
      const separator = locale === 'fr' ? '\u00A0: ' : ': '
      expect(tomAlert(summary, locale)).toEqual({
        title: TITLE[locale],
        detail: detail[locale],
        text: `${TITLE[locale]}${separator}${detail[locale]}`,
      })
      expect(tomAlertText(summary, locale)).toBe(`${TITLE[locale]}${separator}${detail[locale]}`)
    })

    it('liefert ohne Sprache unverändert die deutsche Fassung der Beschlussvorlage', () => {
      expect(tomAlert(summary)).toEqual(tomAlert(summary, 'de'))
      expect(tomAlert(summary)?.title).toBe(TOM_ALERT_TITLE)
    })
  })

  it('meldet ohne Anlass nichts, in jeder Sprache', () => {
    for (const locale of LOCALES) {
      expect(tomAlert({ ...SUMMARY, socialPlanAlert: false }, locale)).toBeNull()
      expect(tomAlertText({ ...SUMMARY, socialPlanAlert: false }, locale)).toBeNull()
    }
  })

  it('rechnet die Köpfe aus dem IST-Organigramm in die Sprache um (Teilzeit, Job-Sharing)', () => {
    const plan = PLAN_SHARED.plan({ sollKeepFte: 2, sollCutFte: 2 })
    const summary = summarizeTom(plan, capabilityHeads(ORG_SHARED, plan))
    expect(summary).toMatchObject({ cutFte: 2, cutHeads: 4, headsExceedFte: true })
    expect(tomAlertText(summary, 'en')).toContain('more heads than FTE are affected: 4 persons in reduction (2.0 FTE).')
    expect(tomAlertText(summary, 'fr')).toContain('davantage de personnes que d’ETP sont concernées\u00A0: 4 personnes en réduction (2,0 ETP).')
    expect(tomAlertText(summary)).toContain('Wegen Teilzeit sind mehr Köpfe als FTE betroffen: 4 Personen im Abbau (2,0 FTE).')
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// Modi, Warnhinweis und Stand der Funktionsblöcke

describe('Modi der Überführung ins SOLL', () => {
  const MODE_LABELS: Record<Locale, Record<TomApplyMode, string>> = {
    de: {
      affectedToPool: 'Betroffene Blöcke neutral in den Pool (Empfohlen)',
      preserve: 'Bestand vorläufig fortschreiben (Listenreihenfolge)',
      tabulaRasa: 'Komplett Tabula Rasa (alle Nicht-Führungskräfte in Pool)',
    },
    en: {
      affectedToPool: 'Place affected blocks neutrally in the pool (Recommended)',
      preserve: 'Carry the existing staff forward provisionally (list order)',
      tabulaRasa: 'Apply a complete tabula rasa (all non-managers into the pool)',
    },
    fr: {
      affectedToPool: 'Placer les blocs concernés de façon neutre dans le pool (Recommandé)',
      preserve: 'Reconduire provisoirement l’effectif existant (ordre de la liste)',
      tabulaRasa: 'Appliquer une tabula rasa complète (tout le personnel hors encadrement dans le pool)',
    },
  }
  const WARNING: Record<Locale, string> = {
    de: 'Technischer Vorschlag nach Listenreihenfolge – ersetzt keine Sozialauswahl / § 613a-Zuordnung!',
    en: 'Technical proposal based on list order – does not replace social selection / § 613a assignment!',
    fr: 'Proposition technique selon l’ordre de la liste – ne remplace ni la sélection sociale ni l’affectation au titre du § 613a\u00A0!',
  }

  it.each(LOCALES)('bezeichnet die drei Modi und den Warnhinweis (%s)', (locale) => {
    for (const mode of Object.keys(TOM_APPLY_MODE_LABELS) as TomApplyMode[]) {
      expect(tomApplyModeLabel(mode, locale)).toBe(MODE_LABELS[locale][mode])
    }
    expect(tomPreserveWarning(locale)).toBe(WARNING[locale])
  })

  it('liefert ohne Sprache die unveränderten deutschen Konstanten, in der Reihenfolge der Auswahl', () => {
    expect(Object.keys(TOM_APPLY_MODE_LABELS)).toEqual(['affectedToPool', 'preserve', 'tabulaRasa'])
    expect(Object.keys(TEXTS.en.modes)).toEqual(Object.keys(TOM_APPLY_MODE_LABELS))
    for (const mode of Object.keys(TOM_APPLY_MODE_LABELS) as TomApplyMode[]) {
      expect(tomApplyModeLabel(mode)).toBe(TOM_APPLY_MODE_LABELS[mode])
      expect(TOM_APPLY_MODE_LABELS[mode]).toBe(MODE_LABELS.de[mode])
    }
    expect(tomPreserveWarning()).toBe(TOM_PRESERVE_WARNING)
    expect(TOM_PRESERVE_WARNING).toBe(WARNING.de)
  })
})

describe('capabilityBalance: Stand eines Funktionsblocks in Englisch und Französisch', () => {
  const CAPABILITY: TomCapability = {
    id: 'CAP01',
    name: 'Alpha',
    department: '',
    location: 'FRA',
    targetGrade: null,
    istFte: 4,
    sollKeepFte: 4,
    sollTransferFte: 0,
    sollCutFte: 0,
    sollNewFte: 0,
    sourceNodeIds: [],
    rationale: '',
  }

  const CASES: { name: string; change: Partial<TomCapability>; status: string; de: string; en: string; fr: string }[] = [
    { name: 'ausgeglichen', change: {}, status: 'balanced', de: '✓ Ausgeglichen', en: '✓ Balanced', fr: '✓ Équilibré' },
    {
      name: 'ausgeglichen mit Aufbau',
      change: { sollNewFte: 0.5 },
      status: 'balanced',
      de: '✓ Ausgeglichen · +0,5 FTE Aufbau',
      en: '✓ Balanced · +0.5 FTE build-up',
      fr: '✓ Équilibré · +0,5 ETP de création',
    },
    {
      name: 'Abbau',
      change: { sollKeepFte: 3, sollCutFte: 1 },
      status: 'cut',
      de: '⚠ −1,0 FTE Abbau',
      en: '⚠ −1.0 FTE reduction',
      fr: '⚠ −1,0 ETP de réduction',
    },
    {
      name: 'Übergang',
      change: { sollKeepFte: 2, sollTransferFte: 2 },
      status: 'transfer',
      de: '⇄ 2,0 FTE Übergang § 613a',
      en: '⇄ 2.0 FTE transfer § 613a',
      fr: '⇄ 2,0 ETP en transfert § 613a',
    },
    {
      name: 'Summe offen',
      change: { sollKeepFte: 3 },
      status: 'mismatch',
      de: '⚡ Unstimmige Summe (1,0 FTE offen)',
      en: '⚡ Sum mismatch (1.0 FTE open)',
      fr: '⚡ Somme incohérente (1,0 ETP non affectés)',
    },
    {
      name: 'Summe zu hoch, mit Aufbau',
      change: { sollKeepFte: 4, sollCutFte: 1.5, sollNewFte: 2 },
      status: 'mismatch',
      de: '⚡ Unstimmige Summe (1,5 FTE zu viel) · +2,0 FTE Aufbau',
      en: '⚡ Sum mismatch (1.5 FTE too much) · +2.0 FTE build-up',
      fr: '⚡ Somme incohérente (1,5 ETP en trop) · +2,0 ETP de création',
    },
  ]

  it.each(CASES)('beschreibt $name', ({ change, status, de, en, fr }) => {
    const capability = { ...CAPABILITY, ...change }
    expect(capabilityBalance(capability)).toEqual({ status, label: de })
    expect(capabilityBalance(capability, 'de')).toEqual({ status, label: de })
    expect(capabilityBalance(capability, 'en')).toEqual({ status, label: en })
    expect(capabilityBalance(capability, 'fr')).toEqual({ status, label: fr })
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// Hinweise nach „In SOLL überführen“

interface NoteCase {
  name: string
  mode: TomApplyMode
  org: OrgTree
  capabilities: TomCapability[]
  de: string[]
  en: string[]
  fr: string[]
}

const BLOCK = { de: 'Funktionsblock', en: 'Functional block', fr: 'Bloc fonctionnel' }
const AFFECTED = {
  de: (names: string) =>
    `Betroffene Funktionsblöcke (alle Personen neutral im Pool, keine Vorauswahl): ${names}. ` +
    'Die Vakanzen liegen auf Stellen dieser Blöcke in der Reihenfolge des Organigramms; wer sie besetzt, steht noch aus. ' +
    'In den übrigen Funktionsblöcken bleiben alle Personen auf ihren Stellen.',
  en: (names: string) =>
    `Affected functional blocks (all people placed neutrally in the pool, no pre-selection): ${names}. ` +
    'The vacancies are on positions of these blocks in org chart order; who fills them is still open. ' +
    'In the remaining functional blocks, everyone stays in their current positions.',
  fr: (names: string) =>
    `Blocs fonctionnels concernés (toutes les personnes placées de façon neutre dans le pool, sans présélection)\u00A0: ${names}. ` +
    'Les postes vacants se trouvent parmi les postes de ces blocs, selon l’ordre de l’organigramme\u00A0; qui les occupera reste à décider. ' +
    'Dans les autres blocs fonctionnels, toutes les personnes restent sur leurs postes.',
}
const STALE = {
  de: `${BLOCK.de} „Alpha“: Stellen des IST fehlen oder sind schon zugeordnet. Das TOM ggf. neu ableiten.`,
  en: `${BLOCK.en} “Alpha”: positions of the current state are missing or have already been assigned. Derive the TOM again if necessary.`,
  fr: `${BLOCK.fr} «\u00A0Alpha\u00A0»\u00A0: des postes de la situation actuelle sont manquants ou déjà affectés. Dérivez à nouveau le TOM si nécessaire.`,
}

const STALE_PLAN: TomCapability[] = [
  { ...PLAN.alpha, sourceNodeIds: ['A1', 'GONE'], istFte: 2, sollKeepFte: 2 },
  { ...PLAN.alpha, id: 'CAP09', sourceNodeIds: ['A1', 'A2'], istFte: 2, sollKeepFte: 0, sollCutFte: 2 },
]

const NOTE_CASES: NoteCase[] = [
  {
    name: 'zwei betroffene Funktionsblöcke (affectedToPool)',
    mode: 'affectedToPool',
    org: ORG,
    capabilities: PLAN.plan({ sollKeepFte: 3, sollCutFte: 1 }, { sollKeepFte: 1, sollTransferFte: 1 }),
    de: [AFFECTED.de('„Alpha“, „Beta“')],
    en: [AFFECTED.en('“Alpha”, “Beta”')],
    fr: [AFFECTED.fr('«\u00A0Alpha\u00A0», «\u00A0Beta\u00A0»')],
  },
  {
    name: 'kein Funktionsblock verändert (affectedToPool)',
    mode: 'affectedToPool',
    org: ORG,
    capabilities: reverseEngineerTom(ORG),
    de: ['Kein Funktionsblock mit Personen wird verkleinert, geteilt oder übergeben: Alle Personen bleiben auf ihren Stellen.'],
    en: ['No functional block with people is reduced, split or transferred: everyone stays in their current positions.'],
    fr: ['Aucun bloc fonctionnel comportant des personnes n’est réduit, scindé ou transféré\u00A0: toutes les personnes restent sur leurs postes.'],
  },
  {
    name: 'nicht zugeordnetes Volumen (preserve)',
    mode: 'preserve',
    org: ORG,
    capabilities: PLAN.plan({ sollKeepFte: 2 }),
    de: [`${BLOCK.de} „Alpha“: 2,0 FTE sind keinem Ziel zugeordnet und gelten als Abbau.`],
    en: [`${BLOCK.en} “Alpha”: 2.0 FTE are not assigned to any target and count as reduction.`],
    fr: [`${BLOCK.fr} «\u00A0Alpha\u00A0»\u00A0: 2,0 ETP ne sont affectés à aucune cible et comptent comme réduction.`],
  },
  {
    name: 'mehr zugeordnet als vorhanden (preserve)',
    mode: 'preserve',
    org: ORG,
    capabilities: PLAN.plan({ sollKeepFte: 5 }),
    de: [`${BLOCK.de} „Alpha“: 1,0 FTE mehr zugeordnet als im IST vorhanden.`],
    en: [`${BLOCK.en} “Alpha”: 1.0 FTE more assigned than available in the current state.`],
    fr: [`${BLOCK.fr} «\u00A0Alpha\u00A0»\u00A0: 1,0 ETP de plus sont affectés qu’il n’en existe dans la situation actuelle.`],
  },
  {
    name: 'auf ganze Stellen gerundet (preserve)',
    mode: 'preserve',
    org: ORG,
    capabilities: PLAN.plan({ sollKeepFte: 3.5, sollCutFte: 0.5 }),
    de: [`${BLOCK.de} „Alpha“: Auf ganze Stellen gerundet – 4,0 statt 3,5 FTE Verbleib.`],
    en: [`${BLOCK.en} “Alpha”: rounded to whole positions – 4.0 instead of 3.5 FTE remaining.`],
    fr: [`${BLOCK.fr} «\u00A0Alpha\u00A0»\u00A0: arrondi à des postes entiers – 4,0 au lieu de 3,5 ETP maintenus.`],
  },
  {
    name: 'veraltete Verweise und doppelt zugeordnete Stellen (preserve)',
    mode: 'preserve',
    org: ORG,
    capabilities: STALE_PLAN,
    de: [STALE.de, STALE.de],
    en: [STALE.en, STALE.en],
    fr: [STALE.fr, STALE.fr],
  },
  {
    name: 'Teilzeit: mehr Köpfe als FTE im Pool (preserve)',
    mode: 'preserve',
    org: ORG_SHARED,
    capabilities: PLAN_SHARED.plan({ sollKeepFte: 2, sollCutFte: 2 }),
    de: [`${BLOCK.de} „Alpha“: Wegen Teilzeit sind mehr Köpfe als FTE betroffen – 4 Personen (2,0 FTE) kommen in den Pool.`],
    en: [`${BLOCK.en} “Alpha”: because of part-time work, more heads than FTE are affected – 4 persons (2.0 FTE) go into the pool.`],
    fr: [
      `${BLOCK.fr} «\u00A0Alpha\u00A0»\u00A0: en raison du temps partiel, davantage de têtes que d’ETP sont concernées – 4 personnes (2,0 ETP) passent dans le pool.`,
    ],
  },
  {
    name: 'Tabula Rasa mit Teilzeit',
    mode: 'tabulaRasa',
    org: ORG_SHARED,
    capabilities: PLAN_SHARED.plan({}),
    de: [`${BLOCK.de} „Alpha“: Wegen Teilzeit sind mehr Köpfe als FTE betroffen – 6 Personen (4,0 FTE) kommen in den Pool.`],
    en: [`${BLOCK.en} “Alpha”: because of part-time work, more heads than FTE are affected – 6 persons (4.0 FTE) go into the pool.`],
    fr: [
      `${BLOCK.fr} «\u00A0Alpha\u00A0»\u00A0: en raison du temps partiel, davantage de têtes que d’ETP sont concernées – 6 personnes (4,0 ETP) passent dans le pool.`,
    ],
  },
  {
    name: 'betroffener Block zuerst, danach die Hinweise der Blöcke (affectedToPool)',
    mode: 'affectedToPool',
    org: ORG,
    capabilities: PLAN.plan({ sollKeepFte: 2 }),
    de: [AFFECTED.de('„Alpha“'), `${BLOCK.de} „Alpha“: 2,0 FTE sind keinem Ziel zugeordnet und gelten als Abbau.`],
    en: [AFFECTED.en('“Alpha”'), `${BLOCK.en} “Alpha”: 2.0 FTE are not assigned to any target and count as reduction.`],
    fr: [
      AFFECTED.fr('«\u00A0Alpha\u00A0»'),
      `${BLOCK.fr} «\u00A0Alpha\u00A0»\u00A0: 2,0 ETP ne sont affectés à aucune cible et comptent comme réduction.`,
    ],
  },
]

describe('applyTomToSoll: Hinweise (notes) in der Sprache der Oberfläche', () => {
  describe.each(NOTE_CASES)('$name', ({ mode, org, capabilities, de, en, fr }) => {
    it.each([
      ['de', de],
      ['en', en],
      ['fr', fr],
    ] as const)('nennt die Hinweise (%s)', (locale, expected) => {
      expect(applyTomToSoll(org, capabilities, { mode, locale }).notes).toEqual(expected)
    })

    it('liefert ohne Sprache unverändert die deutschen Hinweise', () => {
      expect(applyTomToSoll(org, capabilities, { mode }).notes).toEqual(de)
    })

    it('ändert nur die Hinweise, nicht das SOLL, den Pool oder die Vakanzen', () => {
      const german = applyTomToSoll(org, capabilities, { mode, locale: 'de' })
      for (const locale of ['en', 'fr'] as const) {
        const result = applyTomToSoll(org, capabilities, { mode, locale })
        expect({ ...result, notes: [] }).toEqual({ ...german, notes: [] })
      }
    })
  })

  it('bildet die Mehrzahl von „Person“ je Sprache: Französisch Null und Eins im Singular, ab Zwei im Plural', () => {
    expect([1, 2, 3].map((amount) => TEXTS.en.persons(amount))).toEqual(['1 person', '2 persons', '3 persons'])
    expect([0, 1, 2].map((amount) => TEXTS.fr.persons(amount))).toEqual(['0 personne', '1 personne', '2 personnes'])
    expect([1, 2].map((amount) => TEXTS.de.persons(amount))).toEqual(['1 Person', '2 Personen'])
  })
})

describe('applyTomToSoll: in den Daten gespeicherte Hinweise der Personen bleiben deutsch', () => {
  const NOTES = {
    neutral:
      'Funktionsblock „Alpha“ laut SOLL-TOM verändert (Verbleib 2,0 von 4,0 FTE, Übergang § 613a 1,0 FTE, Abbau 1,0 FTE): ' +
      'neutral im Pool, keine Vorauswahl – die Zuordnung steht aus (§ 95 BetrVG, § 1 Abs. 3 KSchG).',
    transfer: 'Übergang an die Käufer-Gesellschaft laut SOLL-TOM (§ 613a BGB), Funktionsblock „Alpha“.',
    cut: 'Netto-Abbau laut SOLL-TOM, Funktionsblock „Alpha“: keine Planstelle mehr im SOLL.',
    vacant: 'Neubewerbung simuliert (Tabula Rasa), Funktionsblock „Alpha“: Die Stelle wird neu ausgeschrieben (§ 93 BetrVG).',
    dissolved: 'Neubewerbung simuliert (Tabula Rasa), Funktionsblock „Alpha“: Die Stelle entfällt laut SOLL-TOM (Übergang bzw. Abbau).',
  }
  const plan = PLAN.plan({ sollKeepFte: 2, sollTransferFte: 1, sollCutFte: 1 })
  const alphaPool = (mode: TomApplyMode, locale: Locale) =>
    applyTomToSoll(ORG, plan, { mode, locale }).sollPool.filter((person) => person.oldNodeId.startsWith('A'))

  it.each(LOCALES)('legt die Hinweise im Modus „Betroffene Blöcke neutral“ deutsch ab (%s)', (locale) => {
    const pool = alphaPool('affectedToPool', locale)
    expect(pool.map((person) => person.oldNodeId)).toEqual(['A1', 'A2', 'A3', 'A4'])
    expect(pool.every((person) => person.note === NOTES.neutral)).toBe(true)
  })

  it.each(LOCALES)('legt die Hinweise bei „Bestand vorläufig fortschreiben“ deutsch ab (%s)', (locale) => {
    expect(alphaPool('preserve', locale).map((person) => [person.oldNodeId, person.transfer === true, person.note])).toEqual([
      ['A3', true, NOTES.transfer],
      ['A4', false, NOTES.cut],
    ])
  })

  it.each(LOCALES)('legt die Hinweise bei Tabula Rasa deutsch ab (%s)', (locale) => {
    expect(alphaPool('tabulaRasa', locale).map((person) => [person.oldNodeId, person.note])).toEqual([
      ['A1', NOTES.vacant],
      ['A2', NOTES.vacant],
      ['A3', NOTES.dissolved],
      ['A4', NOTES.dissolved],
    ])
  })

  it('gibt in allen Sprachen denselben Pool aus, Zeichen für Zeichen', () => {
    for (const mode of ['affectedToPool', 'preserve', 'tabulaRasa'] as const) {
      const german = applyTomToSoll(ORG, plan, { mode }).sollPool
      for (const locale of ['en', 'fr'] as const) {
        expect(applyTomToSoll(ORG, plan, { mode, locale }).sollPool).toEqual(german)
      }
    }
  })

  it('nennt in den gespeicherten Hinweisen den Namen eines Blocks, wie er in den Daten steht, auch wenn er englisch abgeleitet wurde', () => {
    const capabilities = reverseEngineerTom(ORG, 'en').map((capability) =>
      capability.sourceNodeIds.includes('L1') ? { ...capability, sollKeepFte: 0, sollCutFte: 1 } : capability,
    )
    for (const locale of LOCALES) {
      const { sollPool } = applyTomToSoll(ORG, capabilities, { mode: 'preserve', locale })
      expect(sollPool.map((person) => person.note)).toEqual([
        'Netto-Abbau laut SOLL-TOM, Funktionsblock „Steering & leadership Credit“: keine Planstelle mehr im SOLL.',
      ])
    }
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// Vorgeschlagene Bezeichnungen: Sie folgen der Sprache beim Anlegen, die Gruppierung der Blöcke nicht

/** Führungsstellen mit und ohne Abteilung, Stellen mit Bezeichnung und Stellen ohne verwertbare Bezeichnung (auch vakant). */
function namingOrganisation(): OrgTree {
  let org = addNode([], null, 'L1', attributes('Person 0', 'Role L', { structureRole: 'gruppenleitung', department: 'Credit' }))
  const staff: [string, string, string][] = [
    ['A1', 'Person 1', 'Clerk Alpha'],
    ['A2', 'Person 2', 'Clerk Alpha'],
    ['U1', 'Person 3', ''],
    ['U2', 'Person 4', '(m/f/d)'],
    ['U3', '', ''],
  ]
  for (const [id, name, title] of staff) org = addNode(org, 'L1', id, attributes(name, title))
  org = addNode(org, null, 'L2', attributes('Person 5', 'Role M', { structureRole: 'abteilungsleitung' }))
  return addNode(org, 'L2', 'B1', attributes('Person 6', 'Clerk Beta'))
}

const NAMING = namingOrganisation()

const DEFAULT_NAMES: Record<Locale, { newBlock: string; lead: string; untitled: string }> = {
  de: { newBlock: 'Neuer Funktionsblock', lead: 'Steuerung & Führung', untitled: 'Ohne Bezeichnung' },
  en: { newBlock: 'New functional block', lead: 'Steering & leadership', untitled: 'Untitled' },
  fr: { newBlock: 'Nouveau bloc fonctionnel', lead: 'Pilotage et direction', untitled: 'Sans intitulé' },
}

const withoutNames = (capabilities: readonly TomCapability[]) => capabilities.map((capability) => ({ ...capability, name: '' }))

describe('Bezeichnungen neuer und abgeleiteter Funktionsblöcke folgen der Sprache beim Anlegen', () => {
  it.each(LOCALES)('schlägt für einen neuen Funktionsblock den Namen der Sprache vor (%s)', (locale) => {
    const existing = PLAN.plan({})
    const created = newCapability(existing, locale)
    expect(created.name).toBe(DEFAULT_NAMES[locale].newBlock)
    // Kennung, Abteilung, Standort und Zahlen hängen nicht von der Sprache ab.
    expect(created).toMatchObject({ id: 'CAP04', department: 'Credit', location: 'FRA', istFte: 0, sourceNodeIds: [] })
    expect({ ...created, name: '' }).toEqual({ ...newCapability(existing), name: '' })
    expect(newCapability([], locale)).toMatchObject({ id: 'CAP01', department: '', location: 'FRA' })
  })

  it('schlägt ohne Sprache den deutschen Namen vor', () => {
    expect(newCapability([]).name).toBe('Neuer Funktionsblock')
    expect(newCapability([], 'de')).toEqual(newCapability([]))
  })

  it.each(LOCALES)('nennt Stellen ohne Bezeichnung in der Sprache, der Schlüssel der Gruppierung bleibt gleich (%s)', (locale) => {
    for (const title of ['', '   ', '(m/f/d)']) {
      expect(functionCore(title, locale), title).toEqual({ key: 'ohne bezeichnung', name: DEFAULT_NAMES[locale].untitled })
    }
    // Titel mit Inhalt bleiben, wie sie in den Daten stehen.
    expect(functionCore('Clerk Alpha', locale)).toEqual({ key: 'alpha', name: 'Alpha' })
    expect(functionCore('Sachbearbeiterin', locale)).toEqual({ key: 'sachbearbeiter', name: 'Sachbearbeiter' })
  })

  it.each(LOCALES)('leitet die Blöcke in jeder Sprache gleich ab, nur die vorgeschlagenen Namen unterscheiden sich (%s)', (locale) => {
    const german = reverseEngineerTom(NAMING, 'de')
    const derived = reverseEngineerTom(NAMING, locale)
    expect(withoutNames(derived)).toEqual(withoutNames(german))
    // Die drei Stellen ohne Bezeichnung (eine davon vakant) bilden in jeder Sprache einen gemeinsamen Block.
    expect(derived.map((capability) => [capability.id, capability.sourceNodeIds, capability.istFte])).toEqual([
      ['CAP01', ['L1'], 1],
      ['CAP02', ['A1', 'A2'], 2],
      ['CAP03', ['U1', 'U2', 'U3'], 3],
      ['CAP04', ['L2'], 1],
      ['CAP05', ['B1'], 1],
    ])
    const names = DEFAULT_NAMES[locale]
    expect(derived.map((capability) => capability.name)).toEqual([`${names.lead} Credit`, 'Alpha', names.untitled, names.lead, 'Beta'])
  })

  it('leitet ohne Sprache die deutschen Namen ab, nach denen die Beispiele ihre Planung ordnen', () => {
    expect(reverseEngineerTom(NAMING).map((capability) => capability.name)).toEqual([
      'Steuerung & Führung Credit',
      'Alpha',
      'Ohne Bezeichnung',
      'Steuerung & Führung',
      'Beta',
    ])
    expect(reverseEngineerTom(NAMING, 'de')).toEqual(reverseEngineerTom(NAMING))
  })

  it('lässt sich ein in einer anderen Sprache abgeleitetes TOM wie das deutsche planen und überführen', () => {
    const cutAlpha = (capabilities: TomCapability[]) =>
      capabilities.map((capability) => (capability.name === 'Alpha' ? { ...capability, sollKeepFte: 3, sollCutFte: 1 } : capability))
    const german = applyTomToSoll(ORG, cutAlpha(reverseEngineerTom(ORG)), { mode: 'preserve' })
    expect(german.sollPool.map((person) => person.oldNodeId)).toEqual(['A4'])
    for (const locale of ['en', 'fr'] as const) {
      expect(applyTomToSoll(ORG, cutAlpha(reverseEngineerTom(ORG, locale)), { mode: 'preserve' })).toEqual(german)
    }
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// Keine deutschen Textbausteine in Englisch und Französisch

describe('TOM-Texte: Englisch und Französisch ohne deutsche Textbausteine', () => {
  const uiTexts = (locale: Locale): string[] => [
    ...ALERT_CASES.map(({ summary }) => tomAlertText(summary, locale) ?? ''),
    ...(Object.keys(TOM_APPLY_MODE_LABELS) as TomApplyMode[]).map((mode) => tomApplyModeLabel(mode, locale)),
    tomPreserveWarning(locale),
    newCapability([], locale).name,
    ...reverseEngineerTom(NAMING, locale).map((capability) => capability.name),
    ...[
      {},
      { sollNewFte: 0.5 },
      { sollKeepFte: 3, sollCutFte: 1 },
      { sollKeepFte: 2, sollTransferFte: 2 },
      { sollKeepFte: 3 },
      { sollKeepFte: 5, sollCutFte: 1 },
    ].map((change) => capabilityBalance({ ...PLAN.alpha, ...change }, locale).label),
    ...NOTE_CASES.flatMap(({ mode, org, capabilities }) => applyTomToSoll(org, capabilities, { mode, locale }).notes),
  ]

  it.each(['en', 'fr'] as const)('hat in %s nur Nutzerdaten und Fachbegriffe in Klammern', (locale) => {
    const container = document.createElement('div')
    container.textContent = uiTexts(locale).join('\n')
    expect(container.textContent.length).toBeGreaterThan(2000)
    expectNoGerman(container, locale)
  })

  it('beweist mit dem deutschen Gegenstück, dass die Prüfung auf deutsche Textbausteine nicht blind ist', () => {
    const container = document.createElement('div')
    container.textContent = uiTexts('de').join('\n')
    expect(countGermanFragments(container)).toBeGreaterThan(5)
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// TSA: Stand eines Funktionsblocks, Sozialplan-Hinweis und Hinweise der Überführung; Auslaufwarnung und Bilanzen

describe('TSA im TOM: Texte in Englisch und Französisch', () => {
  const RATIO = { sollKeepFte: 1, tsaFte: 1.5, sollTransferFte: 1.5 }

  it.each([
    ['de', '✓ Ausgeglichen · TSA 2,0 FTE · +0,5 FTE Aufbau'],
    ['en', '✓ Balanced · TSA 2.0 FTE · +0.5 FTE build-up'],
    ['fr', '✓ Équilibré · TSA 2,0 ETP · +0,5 ETP de création'],
  ] as const)('hängt die TSA-Kapazität an den Stand des Funktionsblocks (%s)', (locale, label) => {
    expect(capabilityBalance({ ...PLAN.alpha, sollKeepFte: 2, tsaFte: 2, sollNewFte: 0.5 }, locale)).toEqual({ status: 'balanced', label })
  })

  const ALERT = {
    de:
      `${TITLE.de}: Den 7,0 IST-FTE stehen nur 5,5 Verbleib-FTE in Bank SE gegenüber (0,0 Abbau, 1,5 Übergang § 613a). ` +
      'Ein erzwungenes Bewerbungsverfahren ersetzt keine Sozialauswahl (§ 1 Abs. 3 KSchG). ' +
      'Von den Verbleib-FTE sind 1,5 FTE nur befristet für das TSA gebunden; danach entfällt der Bedarf (Stranded Capacity).',
    en:
      `${TITLE.en}: The 7.0 current FTE are matched by only 5.5 remaining FTE at Bank SE (0.0 reduction, 1.5 transfer § 613a). ` +
      'A forced application procedure does not replace social selection (§ 1 para. 3 KSchG). ' +
      'Of the remaining FTE, 1.5 FTE are tied up only temporarily for the TSA; once it has ended, the demand ceases (stranded capacity).',
    fr:
      `${TITLE.fr}\u00A0: Aux 7,0 ETP actuels ne correspondent que 5,5 ETP maintenus chez Bank SE (0,0 réduction, 1,5 transfert § 613a). ` +
      'Une procédure de candidature imposée ne remplace pas la sélection sociale (§ 1 al. 3 KSchG). ' +
      'Sur les ETP maintenus, 1,5 ETP ne sont mobilisés que temporairement pour le TSA\u00A0; à son terme, le besoin disparaît ' +
      '(capacité résiduelle, «\u00A0stranded capacity\u00A0»).',
  }

  it.each(LOCALES)('rechnet im Sozialplan-Hinweis die TSA-Kapazität zum Verbleib und nennt ihren befristeten Anteil (%s)', (locale) => {
    expect(tomAlertText(summarizeTom(PLAN.plan(RATIO)), locale)).toBe(ALERT[locale])
  })

  const TSA_NOTE = {
    de: (fte: string, months: string) =>
      `${BLOCK.de} „Alpha“: ${fte} FTE sind nur für die Dauer des TSA gebunden (bis Monat ${months}); ` +
      'danach droht ungenutzte Kapazität (Stranded Capacity).',
    en: (fte: string, months: string) =>
      `${BLOCK.en} “Alpha”: ${fte} FTE are tied up for the duration of the TSA only (until month ${months}); ` +
      'afterwards there is a risk of unused capacity (stranded capacity).',
    fr: (fte: string, months: string) =>
      `${BLOCK.fr} «\u00A0Alpha\u00A0»\u00A0: ${fte} ETP ne sont mobilisés que pour la durée du TSA (jusqu’au mois ${months})\u00A0; ` +
      'ensuite, il existe un risque de capacité inutilisée (capacité résiduelle, «\u00A0stranded capacity\u00A0»).',
  }
  const ROUNDED_TSA = {
    de: `${BLOCK.de} „Alpha“: Auf ganze Stellen gerundet – 3,0 statt 2,5 FTE Verbleib einschließlich TSA.`,
    en: `${BLOCK.en} “Alpha”: rounded to whole positions – 3.0 instead of 2.5 FTE remaining, including TSA.`,
    fr: `${BLOCK.fr} «\u00A0Alpha\u00A0»\u00A0: arrondi à des postes entiers – 3,0 au lieu de 2,5 ETP maintenus, TSA inclus.`,
  }

  it.each(LOCALES)('nennt in den Hinweisen der Überführung das befristete TSA und die Standard-Laufzeit des Szenarios (%s)', (locale) => {
    const options = { mode: 'preserve', locale, tsaMonths: 24 } as const
    const two = formatFteFor(2, locale)
    expect(applyTomToSoll(ORG, PLAN.plan({ sollKeepFte: 2, tsaFte: 2 }), options).notes).toEqual([TSA_NOTE[locale](two, '24')])
    // Die eigene Laufzeit des Blocks geht vor.
    expect(applyTomToSoll(ORG, PLAN.plan({ sollKeepFte: 2, tsaFte: 2, tsaDurationMonths: 12 }), options).notes).toEqual([
      TSA_NOTE[locale](two, '12'),
    ])
  })

  it.each(LOCALES)('nennt beim Runden auf ganze Stellen den Verbleib einschließlich TSA (%s)', (locale) => {
    expect(applyTomToSoll(ORG, PLAN.plan(RATIO), { mode: 'preserve', locale }).notes).toEqual([
      ROUNDED_TSA[locale],
      TSA_NOTE[locale](formatFteFor(1.5, locale), '36'),
    ])
  })

  it('ändert in anderer Sprache nur die Hinweise, nicht das SOLL, den Pool oder die Vakanzen', () => {
    const plan = PLAN.plan({ ...RATIO, sollNewFte: 1 })
    for (const mode of ['affectedToPool', 'preserve', 'tabulaRasa'] as const) {
      const german = applyTomToSoll(ORG, plan, { mode })
      for (const locale of ['en', 'fr'] as const) {
        const result = applyTomToSoll(ORG, plan, { mode, locale })
        expect({ ...result, notes: [] }).toEqual({ ...german, notes: [] })
        expect(result.notes).toHaveLength(german.notes.length)
      }
    }
  })
})

describe('TSA-Auslaufwarnung und Bilanzen: Englisch und Französisch ohne deutsche Textbausteine', () => {
  const BLOCKS: TomCapability[] = [
    {
      ...PLAN.alpha,
      department: 'Credit',
      sollKeepFte: 1,
      tsaFte: 2,
      tsaDurationMonths: 12,
      sollTransferFte: 1,
      operationalDemandFte: 5,
    },
    { ...PLAN.beta, department: 'Credit', sollKeepFte: 0, tsaFte: 1, sollTransferFte: 1, operationalDemandFte: 2 },
    { ...PLAN.lead, sollKeepFte: 1, operationalDemandFte: 1 },
  ]
  const BUYER: TomCapability[] = [{ ...PLAN.beta, istFte: 0, sollKeepFte: 0, sollNewFte: 5 }]
  const texts = (locale: Locale): string[] => {
    const overview = computeTsaOverview(BLOCKS)
    const functions = calculateFunctionBalance(BLOCKS, locale)
    // Aufbau, Fehlbetrag und kein TOM bei der Käufer-Niederlassung; in der Bank SE ist ein Block überzuordnet.
    const bank = [BLOCKS[0], { ...BLOCKS[1], sollTransferFte: 2 }, BLOCKS[2]]
    return [
      tsaWarning(overview, locale) ?? '',
      ...[BUYER, [{ ...BUYER[0], sollNewFte: 1 }], undefined].flatMap((buyer) => calculateCapacityBalance({ bank, buyer }, locale).warnings),
      ...functions.gaps.map((gap) => gap.text),
      ...functions.gapsAfterTsa.map((gap) => gap.text),
    ]
  }

  it('zeigt mit den Beispieldaten alle Arten von Meldungen', () => {
    const german = texts('de')
    const count = (prefix: string) => german.filter((text) => text.startsWith(prefix)).length
    expect(german).toHaveLength(14)
    expect(count('TSA-Auslaufwarnung:')).toBe(1)
    expect(count('Stranded Capacity:')).toBe(6)
    expect(count('Käufer-Niederlassung:')).toBe(2)
    expect(count('⚠ Prozessrisiko / Überlastungsgefahr')).toBe(1)
    expect(count('⚠ Prozessrisiko nach TSA-Ende')).toBe(1)
    expect(german.filter((text) => text.includes('mehr zugeordnet'))).toHaveLength(3)
  })

  it.each(['en', 'fr'] as const)('hat in %s nur Nutzerdaten und Fachbegriffe in Klammern', (locale) => {
    const container = document.createElement('div')
    container.textContent = texts(locale).join('\n')
    expect(container.textContent.length).toBeGreaterThan(1500)
    expectNoGerman(container, locale)
  })

  it('beweist mit dem deutschen Gegenstück, dass die Prüfung auf deutsche Textbausteine nicht blind ist', () => {
    const container = document.createElement('div')
    container.textContent = texts('de').join('\n')
    expect(countGermanFragments(container)).toBeGreaterThan(5)
  })
})
