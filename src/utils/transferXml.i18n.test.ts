// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { MeetingMeta, OrgTree } from '../types.ts'
import { SAMPLE_HYBRID_BANK } from '../sampleData.ts'
import { DEFAULT_CARVE_OUT_OPTIONS, extractCarveOutXml } from './carveOut.ts'
import { moveToTransferPool, type PlanState } from './pool.ts'
import { parseQuickInput } from './quickInput.ts'
import { applyTomToSoll, newCapability, reverseEngineerTom } from './tom.ts'
import { removeNode } from './treeEdit.ts'
import { extractPartialXml, extractPartialXmls } from './xmlMerge.ts'
import type { XmlBoardState } from './xmlSerialization.ts'

/**
 * Die Sprache der Hinweise gilt auch für die Funktionen, die zugleich die XML-Datei erzeugen (sie braucht einen DOM, deshalb
 * läuft dieser Test in jsdom): Datei und Dateiname sind in jeder Sprache dieselben und immer deutsch.
 */

const CREATED = '2026-12-06'
const META: MeetingMeta = { title: 'Reorganisation Operations', division: 'Operations', meetingDate: '', agendaItem: '' }

const ORG: OrgTree = parseQuickInput(`ID;Name;Personalnummer;Titel;Standort;Grade;Abteilung;Manager-ID
P001;Olga Operations;b1;Bereichsleitung Operations;FRA;14;Operations;
P002;Zoe Zahlung;b2;Abteilungsleitung Zahlungsverkehr;FRA;12;Zahlungsverkehr;P001
P003;Sven Sachbearbeiter;b3;Sachbearbeiter Inlandszahlungen;FRA;9;;P002
P005;Karl Kredit;b5;Abteilungsleitung Kredit;FRA;12;Kredit;P001
P006;Uwe Unterlagen;b6;Sachbearbeiter Kreditabwicklung;FRA;9;;P005
`).tree

/** Ein Funktionsblock reicht über Zahlungsverkehr hinaus; Kredit gibt es im SOLL nicht mehr (nur im IST) */
function board(): XmlBoardState {
  const spanning = { ...newCapability([]), id: 'CAP90', name: 'Übergreifend', department: 'Zahlungsverkehr', sourceNodeIds: ['P003', 'P006'] }
  return {
    meta: META,
    ist: ORG,
    soll: removeNode(removeNode(ORG, 'P006'), 'P005'),
    sollPool: [],
    tom: [...reverseEngineerTom(ORG), spanning],
  }
}

function transfer(): XmlBoardState {
  const { ist, tom, meta } = SAMPLE_HYBRID_BANK
  const applied = applyTomToSoll(ist, tom, { mode: 'affectedToPool' })
  let plan: PlanState = { soll: applied.soll, sollPool: applied.sollPool }
  for (const name of ['Petra Richter', 'Lukas Wolf']) {
    plan = moveToTransferPool(plan, plan.sollPool.findIndex((person) => person.name === name))
  }
  return { meta, ist, soll: plan.soll, sollPool: plan.sollPool, tom }
}

describe('Übergangs-Export als XML: Sprache der Hinweise', () => {
  const options = { ...DEFAULT_CARVE_OUT_OPTIONS, occupancyMode: 'vacantClean' as const }

  it('übergibt die Sprache und ändert Datei und Dateinamen nicht', () => {
    const german = extractCarveOutXml(transfer(), options, { createdAt: CREATED })
    const french = extractCarveOutXml(transfer(), options, { createdAt: CREATED, locale: 'fr' })

    expect(german.notes).toEqual(['Ohne Namen exportiert: 2 Personen aus der Alt-Organisation bleiben unberücksichtigt.'])
    expect(french.notes).toEqual(['Exporté sans noms\u00A0: 2 personnes de l’ancienne organisation ne sont pas prises en compte.'])
    expect(french.xml).toBe(german.xml)
    expect(french.fileName).toBe(german.fileName)
    expect(french.fileName).toMatch(/^BR-OrgBoard_Uebergang_Musterfall-.*_\d{4}-\d{2}-\d{2}\.xml$/)
    // Ohne Angabe bleibt es deutsch.
    expect(extractCarveOutXml(transfer(), options, { createdAt: CREATED, locale: undefined }).notes).toEqual(german.notes)
  })
})

describe('Teil-XML: Sprache der Hinweise', () => {
  it('übergibt die Sprache bei einer Wurzel und ändert Datei und Dateinamen nicht', () => {
    const german = extractPartialXml(board(), 'P005', { createdAt: CREATED })
    const english = extractPartialXml(board(), 'P005', { createdAt: CREATED, locale: 'en' })

    expect(german.notes).toEqual([
      'Die Stelle „P005“ gibt es im SOLL nicht (nur im IST): Der SOLL-Teil des Teilstands ist leer.',
      'Der Funktionsblock „Übergreifend“ (CAP90) reicht über den Ausschnitt hinaus und bleibt im Gesamtstand.',
    ])
    expect(english.notes).toEqual([
      'Position “P005” does not exist in the target state (only in the current state): the target part of the partial state is empty.',
      'The functional block “Übergreifend” (CAP90) extends beyond the excerpt and stays in the complete state.',
    ])
    expect(english.xml).toBe(german.xml)
    expect(english.fileName).toBe('BR-OrgBoard_Teil_Kredit_2026-12-06.xml')
  })

  it('übergibt die Sprache bei mehreren Wurzeln (wie nach „Nach Bereichen zerlegen“)', () => {
    const german = extractPartialXmls(board(), ['P002', 'P005'], { createdAt: CREATED })
    const french = extractPartialXmls(board(), ['P002', 'P005'], { createdAt: CREATED, locale: 'fr' })

    expect(german.map((file) => file.notes)).toEqual([
      ['Der Funktionsblock „Übergreifend“ (CAP90) reicht über den Ausschnitt hinaus und bleibt im Gesamtstand.'],
      [
        'Die Stelle „P005“ gibt es im SOLL nicht (nur im IST): Der SOLL-Teil des Teilstands ist leer.',
        'Der Funktionsblock „Übergreifend“ (CAP90) reicht über den Ausschnitt hinaus und bleibt im Gesamtstand.',
      ],
    ])
    expect(french.map((file) => file.notes)).toEqual([
      ['Le bloc fonctionnel «\u00A0Übergreifend\u00A0» (CAP90) dépasse l’extrait et reste dans l’état complet.'],
      [
        'Le poste «\u00A0P005\u00A0» n’existe pas dans la situation cible (uniquement dans la situation actuelle)\u00A0: la partie cible de l’état partiel est vide.',
        'Le bloc fonctionnel «\u00A0Übergreifend\u00A0» (CAP90) dépasse l’extrait et reste dans l’état complet.',
      ],
    ])
    expect(french.map((file) => [file.fileName, file.xml])).toEqual(german.map((file) => [file.fileName, file.xml]))
  })
})
