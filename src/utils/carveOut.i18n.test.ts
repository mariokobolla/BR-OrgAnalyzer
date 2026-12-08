import { describe, expect, it } from 'vitest'
import type { MeetingMeta, PoolPerson } from '../types.ts'
import { SAMPLE_HYBRID_BANK } from '../sampleData.ts'
import { TEXTS } from '../i18n/areas/transfer.ts'
import type { Locale } from '../i18n/locale.ts'
import {
  CARVE_OUT_OCCUPANCY_MODES,
  CARVE_OUT_POOL_SCOPES,
  DEFAULT_CARVE_OUT_OPTIONS,
  extractCarveOutState,
  type CarveOutOptions,
} from './carveOut.ts'
import { TRANSITION_MANDATE_LABEL } from './meetingDocument.ts'
import { moveToTransferPool, objectToTransfer, type PlanState } from './pool.ts'
import { parseQuickInput } from './quickInput.ts'
import { applyTomToSoll } from './tom.ts'
import { buildTree, toRecords } from './treeEdit.ts'
import type { XmlBoardState } from './xmlSerialization.ts'

/**
 * Die Hinweise des Übergangs-Exports in drei Sprachen. Deutsch ist der Standard und bleibt Zeichen für Zeichen, wie er war;
 * die Fassungen stehen im Wörterbuch `transfer` (src/i18n/areas/transfer.ts). Was im Datenstand gespeichert wird, bleibt deutsch.
 */

const options = (patch: Partial<CarveOutOptions> = {}): CarveOutOptions => ({ ...DEFAULT_CARVE_OUT_OPTIONS, ...patch })

/** Alt-Bank wie in carveOut.test.ts: Nach „betroffene Blöcke neutral in den Pool“ gehen Petra und Lukas (Pool 2) über. */
function altBank(transferred: readonly string[] = ['Petra Richter', 'Lukas Wolf']): XmlBoardState {
  const { ist, tom, meta } = SAMPLE_HYBRID_BANK
  const applied = applyTomToSoll(ist, tom, { mode: 'affectedToPool' })
  let plan: PlanState = { soll: applied.soll, sollPool: applied.sollPool }
  for (const name of transferred) {
    plan = moveToTransferPool(plan, plan.sollPool.findIndex((person) => person.name === name))
  }
  return { meta, ist, soll: plan.soll, sollPool: plan.sollPool, tom }
}

function withObjection(state: XmlBoardState, ...names: string[]): XmlBoardState {
  let plan: PlanState = { soll: state.soll, sollPool: state.sollPool }
  for (const name of names) plan = objectToTransfer(plan, plan.sollPool.findIndex((person) => person.name === name))
  return { ...state, soll: plan.soll, sollPool: plan.sollPool }
}

const META: MeetingMeta = { title: 'Kredit / Übergang', division: '', meetingDate: '', agendaItem: '' }

/** Eine halbe Stelle (B2) und eine Person mit vollem Anteil, die für sie vorgesehen ist */
function cappedShare(): XmlBoardState {
  const half = parseQuickInput(`ID;Name;Personalnummer;Titel;Standort;Grade;Manager-ID;Teilzeitquote
B1;Bea Boss;b1;Abteilungsleitung;FRA;12;;
B2;Paul Part;b2;Sachbearbeiter;FRA;9;B1;50%
`).tree
  const person: PoolPerson = {
    oldNodeId: 'B2',
    name: 'Vera Voll',
    oldTitle: 'Sachbearbeiter',
    oldGrade: 9,
    oldLocation: 'FRA',
    oldDepartment: '',
    isInternal: true,
    transfer: true,
  }
  return { meta: META, ist: half, soll: buildTree(toRecords(half).filter((record) => record.id !== 'B2')).tree, sollPool: [person], tom: [] }
}

/** Eine Person in Pool 2 mit gewählter Zielstelle, die es beim neuen Arbeitgeber nicht gibt (ZV99) */
function lostTarget(): XmlBoardState {
  const alt = altBank(['Petra Richter'])
  const hanna: PoolPerson = {
    oldNodeId: 'X99',
    name: 'Hanna Neu',
    oldTitle: 'Sachbearbeiterin',
    oldGrade: 9,
    oldLocation: 'FRA',
    oldDepartment: 'Marketing',
    isInternal: true,
    transfer: true,
    suggestedTargetId: 'ZV99',
  }
  return { ...alt, sollPool: [...alt.sollPool, hanna] }
}

/** Sabine ist für ZV07 vorgesehen – dort sitzt sonst Lukas, der ohne Platz im Pool 2 des neuen Arbeitgebers bleibt */
function displacedPerson(): XmlBoardState {
  const alt = altBank()
  const moved = moveToTransferPool({ soll: alt.soll, sollPool: alt.sollPool }, alt.sollPool.findIndex((person) => person.name === 'Sabine Schulz'))
  return {
    ...alt,
    soll: moved.soll,
    sollPool: moved.sollPool.map((person) => (person.name === 'Sabine Schulz' ? { ...person, suggestedTargetId: 'ZV07' } : person)),
  }
}

const unchanged = (): XmlBoardState => ({
  meta: SAMPLE_HYBRID_BANK.meta,
  ist: SAMPLE_HYBRID_BANK.ist,
  soll: SAMPLE_HYBRID_BANK.ist,
  sollPool: [],
  tom: SAMPLE_HYBRID_BANK.tom,
})

interface Case {
  name: string
  state: () => XmlBoardState
  options?: Partial<CarveOutOptions>
  de: string[]
  en: string[]
  fr: string[]
}

// In den französischen Texten steht vor „:“ und „;“ ein geschütztes Leerzeichen (\u00A0).
const CASES: Case[] = [
  {
    name: 'im SOLL entfällt keine Stelle',
    state: unchanged,
    de: [
      'Im SOLL ist keine Stelle des IST entfallen: Es gibt nichts zu übertragen. Im TOM-Designer „In SOLL-Organisation & Pool überführen“ ausführen oder Stellen im SOLL streichen.',
    ],
    en: [
      'No position of the current state has been removed in the target state: there is nothing to transfer. Run “Transfer to target organisation & pool” in the TOM designer or remove positions in the target state.',
    ],
    fr: [
      'Aucun poste de la situation actuelle n’a été supprimé dans la situation cible\u00A0: il n’y a rien à transférer. Exécutez «\u00A0Transférer vers l’organisation cible et le pool\u00A0» dans le concepteur TOM ou supprimez des postes dans la situation cible.',
    ],
  },
  {
    name: 'keine entfallene Stelle ist dem Übergang zugeordnet, kein Ziel-TOM',
    state: () => ({ ...altBank([]), tom: [] }),
    de: [
      'Keine der 4 Stellen, die im SOLL entfallen, ist dem Übergang zugeordnet (Person in Pool 2, Zielstelle oder Übergangsvolumen im TOM). Personen in Pool 2 verschieben oder „Auch gestrichene Stellen übernehmen“ wählen.',
      'Es ist kein Ziel-TOM entstanden: Weder Übergangsvolumen im TOM noch übertragene Stellen.',
    ],
    en: [
      'None of the 4 positions removed in the target state is assigned to the transfer (person in Pool 2, target position or transfer volume in the TOM). Move persons to Pool 2 or choose “Also take over removed positions”.',
      'No target TOM was created: neither transfer volume in the TOM nor transferred positions.',
    ],
    fr: [
      'Aucun des 4 postes supprimés dans la situation cible n’est affecté au transfert (personne dans le Pool 2, poste cible ou volume de transfert dans le TOM). Déplacez des personnes dans le Pool 2 ou choisissez «\u00A0Reprendre aussi les postes supprimés\u00A0».',
      'Aucun TOM cible n’a été créé\u00A0: ni volume de transfert dans le TOM, ni postes transférés.',
    ],
  },
  {
    name: 'eine Person mit Widerspruch',
    state: () => withObjection(altBank(), 'Lukas Wolf'),
    de: ['1 Person mit Widerspruch (§ 613a Abs. 6 BGB) wird nicht übernommen: Die Person bleibt beim Alt-Arbeitgeber (Pool 1).'],
    en: ['1 person with an objection (§ 613a para. 6 BGB) is not taken over: the person stays with the former employer (Pool 1).'],
    fr: ['1 personne ayant fait opposition (§ 613a al. 6 BGB) n’est pas reprise\u00A0: elle reste chez l’ancien employeur (Pool 1).'],
  },
  {
    name: 'zwei Personen mit Widerspruch',
    state: () => withObjection(altBank(), 'Lukas Wolf', 'Petra Richter'),
    de: ['2 Personen mit Widerspruch (§ 613a Abs. 6 BGB) werden nicht übernommen: Sie bleiben beim Alt-Arbeitgeber (Pool 1).'],
    en: ['2 persons with an objection (§ 613a para. 6 BGB) are not taken over: they stay with the former employer (Pool 1).'],
    fr: ['2 personnes ayant fait opposition (§ 613a al. 6 BGB) ne sont pas reprises\u00A0: elles restent chez l’ancien employeur (Pool 1).'],
  },
  {
    name: 'ohne Namen: zwei Personen',
    state: () => altBank(),
    options: { occupancyMode: 'vacantClean' },
    de: ['Ohne Namen exportiert: 2 Personen aus der Alt-Organisation bleiben unberücksichtigt.'],
    en: ['Exported without names: 2 persons from the former organisation are not taken into account.'],
    fr: ['Exporté sans noms\u00A0: 2 personnes de l’ancienne organisation ne sont pas prises en compte.'],
  },
  {
    name: 'ohne Namen: eine Person (das Deutsche kennt keine Einzahl)',
    state: () => altBank(['Petra Richter']),
    options: { occupancyMode: 'vacantClean' },
    de: ['Ohne Namen exportiert: 1 Person aus der Alt-Organisation bleiben unberücksichtigt.'],
    en: ['Exported without names: 1 person from the former organisation is not taken into account.'],
    fr: ['Exporté sans noms\u00A0: 1 personne de l’ancienne organisation n’est pas prise en compte.'],
  },
  {
    name: 'Anteil auf die Kapazität der Stelle begrenzt',
    state: cappedShare,
    options: { occupancyMode: 'assigned' },
    de: ['Der Anteil von Vera Voll ist auf die Kapazität der Stelle begrenzt.'],
    en: ['The share of Vera Voll is limited to the capacity of the position.'],
    fr: ['La quote-part de Vera Voll est limitée à la capacité du poste.'],
  },
  {
    name: 'Zielstelle ist keine übertragene Stelle',
    state: lostTarget,
    de: [
      'Die Zielstelle von 1 Person in Pool 2 ist keine übertragene Stelle (sie besteht im SOLL fort oder wurde nicht übernommen): Die Zuordnung steht aus.',
      '1 Person konnte keiner Stelle eindeutig zugeordnet werden und liegt im Pool 2 des neuen Arbeitgebers; die Zuordnung steht aus.',
    ],
    en: [
      'The target position of 1 person in Pool 2 is not a transferred position (it continues to exist in the target state or was not taken over): the assignment is still pending.',
      '1 person could not be assigned unambiguously to a position and is in Pool 2 of the new employer; the assignment is still pending.',
    ],
    fr: [
      'Le poste cible de 1 personne du Pool 2 n’est pas un poste transféré (il subsiste dans la situation cible ou n’a pas été repris)\u00A0: l’affectation reste à faire.',
      '1 personne n’a pas pu être affectée de façon univoque à un poste et se trouve dans le Pool 2 du nouvel employeur\u00A0; l’affectation reste à faire.',
    ],
  },
  {
    name: 'eine Person ohne eindeutige Stelle',
    state: displacedPerson,
    options: { occupancyMode: 'assigned' },
    de: ['1 Person konnte keiner Stelle eindeutig zugeordnet werden und liegt im Pool 2 des neuen Arbeitgebers; die Zuordnung steht aus.'],
    en: ['1 person could not be assigned unambiguously to a position and is in Pool 2 of the new employer; the assignment is still pending.'],
    fr: ['1 personne n’a pas pu être affectée de façon univoque à un poste et se trouve dans le Pool 2 du nouvel employeur\u00A0; l’affectation reste à faire.'],
  },
  {
    name: 'mehrere Personen ohne eindeutige Stelle (das Deutsche bleibt in der Einzahl: „liegt“)',
    state: () => altBank(),
    options: { includeCutPositions: true, poolScope: 'allPools' },
    de: ['3 Personen konnten keiner Stelle eindeutig zugeordnet werden und liegt im Pool 2 des neuen Arbeitgebers; die Zuordnung steht aus.'],
    en: ['3 persons could not be assigned unambiguously to a position and are in Pool 2 of the new employer; the assignment is still pending.'],
    fr: ['3 personnes n’ont pas pu être affectées de façon univoque à un poste et se trouvent dans le Pool 2 du nouvel employeur\u00A0; l’affectation reste à faire.'],
  },
  {
    name: 'Übergangsvolumen im TOM weicht von den übertragenen Stellen ab',
    state: () => {
      const alt = altBank()
      return { ...alt, tom: alt.tom.map((capability) => ({ ...capability, sollTransferFte: capability.sollTransferFte + 1 })) }
    },
    de: ['Das Übergangsvolumen im TOM (6,0 FTE) weicht vom Volumen der übertragenen Stellen (4,0 FTE) ab: Das TOM und die Stellen bitte abgleichen.'],
    en: ['The transfer volume in the TOM (6.0 FTE) differs from the volume of the transferred positions (4.0 FTE): please reconcile the TOM and the positions.'],
    fr: ['Le volume de transfert dans le TOM (6,0 ETP) diffère du volume des postes transférés (4,0 ETP)\u00A0: veuillez rapprocher le TOM et les postes.'],
  },
  {
    name: 'ohne Hinweise, wenn alles zugeordnet ist',
    state: () => altBank(),
    de: [],
    en: [],
    fr: [],
  },
]

describe('Übergangs-Export: Hinweise in der Sprache der Oberfläche', () => {
  describe.each(CASES)('$name', (scenario) => {
    const notesIn = (locale?: Locale) => extractCarveOutState(scenario.state(), options(scenario.options), locale).notes

    it('Deutsch ist der Standard und lautet Zeichen für Zeichen wie bisher', () => {
      expect(notesIn()).toEqual(scenario.de)
      expect(notesIn('de')).toEqual(scenario.de)
    })

    it('Englisch und Französisch sagen dasselbe in der Sprache der Oberfläche', () => {
      expect(notesIn('en')).toEqual(scenario.en)
      expect(notesIn('fr')).toEqual(scenario.fr)
    })

    it('ändert nichts am Datenstand und an den Kennzahlen', () => {
      const german = extractCarveOutState(scenario.state(), options(scenario.options))
      for (const locale of ['en', 'fr'] as const) {
        const other = extractCarveOutState(scenario.state(), options(scenario.options), locale)
        expect(other.state).toEqual(german.state)
        expect(other.summary).toEqual(german.summary)
      }
    })
  })

  it('speichert die Begründung des Ziel-TOM immer deutsch, auch bei englischer Oberfläche (sie steht im Datenstand)', () => {
    const { state } = extractCarveOutState(altBank(), options(), 'en')
    expect(state.tom[0].rationale).toContain('2,0 FTE Übergang (§ 613a BGB)')
  })
})

describe('Übergangs-Export: Wortlaute für die Oberfläche', () => {
  it('Das deutsche Wörterbuch hat dieselben Bezeichnungen und Erläuterungen wie die Konstanten', () => {
    for (const mode of CARVE_OUT_OCCUPANCY_MODES) {
      expect(TEXTS.de.carveOut.occupancy[mode.value]).toEqual({ label: mode.label, hint: mode.hint })
    }
    for (const scope of CARVE_OUT_POOL_SCOPES) {
      expect(TEXTS.de.carveOut.scope[scope.value]).toEqual({ label: scope.label, hint: scope.hint })
    }
    expect(Object.keys(TEXTS.de.carveOut.occupancy).sort()).toEqual(CARVE_OUT_OCCUPANCY_MODES.map((mode) => mode.value).sort())
    expect(Object.keys(TEXTS.de.carveOut.scope).sort()).toEqual(CARVE_OUT_POOL_SCOPES.map((scope) => scope.value).sort())
  })

  it('Der Vermerk des Übergangsmandats nennt die Bezeichnung der Beschlussvorlage', () => {
    expect(TEXTS.de.carveOut.transitionMandate.label).toBe(`${TRANSITION_MANDATE_LABEL} vermerken`)
  })

  it('Jede Auswahl hat in jeder Sprache einen eigenen Text', () => {
    for (const locale of ['en', 'fr'] as const) {
      for (const mode of CARVE_OUT_OCCUPANCY_MODES) {
        expect(TEXTS[locale].carveOut.occupancy[mode.value].label).not.toBe(mode.label)
        expect(TEXTS[locale].carveOut.occupancy[mode.value].hint).not.toBe(mode.hint)
      }
      for (const scope of CARVE_OUT_POOL_SCOPES) {
        expect(TEXTS[locale].carveOut.scope[scope.value].label).not.toBe(scope.label)
      }
    }
  })
})
