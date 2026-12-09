import { describe, expect, it } from 'vitest'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'

const texts = (locale: Locale) => MESSAGES[locale].cockpit

describe('Wörterbuch des Cockpits: Mehrzahl je Sprache', () => {
  it('beugt Köpfe: Französisch Null und Eins im Singular, ab Zwei im Plural', () => {
    const heads = (locale: Locale) => [0, 1, 2].map((n) => texts(locale).summary.matrixHeads(n))
    expect(heads('de')).toEqual(['0 Köpfe', '1 Kopf', '2 Köpfe'])
    expect(heads('en')).toEqual(['0 heads', '1 head', '2 heads'])
    expect(heads('fr')).toEqual(['0 tête', '1 tête', '2 têtes'])
  })

  it('beugt die Resttage des Übergangsmandats', () => {
    const days = (locale: Locale) => [0, 1, 2].map((n) => texts(locale).mandate.compact.running(n))
    expect(days('de')).toEqual(['noch 0 Tage', 'noch 1 Tag', 'noch 2 Tage'])
    expect(days('en')).toEqual(['0 days left', '1 day left', '2 days left'])
    expect(days('fr')).toEqual(['encore 0 jour', 'encore 1 jour', 'encore 2 jours'])
  })

  it('beugt Stellen und Pflichtfälle samt Einheit; Französisch mit geschütztem Leerzeichen vor dem Doppelpunkt', () => {
    const positions = (locale: Locale) => [1, 2].map((n) => texts(locale).header.status.buyer(n, '1,0'))
    expect(positions('de')).toEqual([
      'Käufer-Niederlassung: 1 Stelle · 1,0 FTE im SOLL',
      'Käufer-Niederlassung: 2 Stellen · 1,0 FTE im SOLL',
    ])
    expect(positions('en')).toEqual([
      'Buyer branch: 1 position · 1,0 FTE in the target state',
      'Buyer branch: 2 positions · 1,0 FTE in the target state',
    ])
    expect(positions('fr')).toEqual([
      'Succursale de l’acquéreur\u00A0: 1 poste · 1,0 ETP dans la situation cible',
      'Succursale de l’acquéreur\u00A0: 2 postes · 1,0 ETP dans la situation cible',
    ])

    const mandatory = (locale: Locale) => [1, 2].map((n) => texts(locale).buyer.posting.mandatory(n, '1,0'))
    expect(mandatory('de')).toEqual([
      '1 Pflichtfall mit 1,0 FTE zu besetzender Kapazität',
      '2 Pflichtfälle mit 1,0 FTE zu besetzender Kapazität',
    ])
    expect(mandatory('en')).toEqual([
      '1 mandatory case with 1,0 FTE of capacity to fill',
      '2 mandatory cases with 1,0 FTE of capacity to fill',
    ])
    expect(mandatory('fr')).toEqual([
      '1 cas obligatoire avec 1,0 ETP de capacité à pourvoir',
      '2 cas obligatoires avec 1,0 ETP de capacité à pourvoir',
    ])
  })

  it('beugt die Deckung der Funktionen und den Aufbau am Day 1', () => {
    const covered = (locale: Locale) => [1, 2].map((n) => texts(locale).balances.functions.ok(n))
    expect(covered('de')).toEqual(['Die erfasste Funktion ist gedeckt', 'Alle 2 erfassten Funktionen sind gedeckt'])
    expect(covered('en')).toEqual(['The recorded function is covered', 'All 2 recorded functions are covered'])
    expect(covered('fr')).toEqual(['La fonction saisie est couverte', 'Les 2 fonctions saisies sont couvertes'])

    const day1 = (locale: Locale, n: number) => texts(locale).buyer.buildUp.day1.detail(n, '1,0', n, n)
    expect(day1('de', 1)).toBe('1 Stelle (1,0 FTE) besetzt oder durch Besetzungsvorschlag gedeckt: 1 Kopf, 1 Vorschlag')
    expect(day1('de', 2)).toBe('2 Stellen (1,0 FTE) besetzt oder durch Besetzungsvorschlag gedeckt: 2 Köpfe, 2 Vorschläge')
    expect(day1('en', 2)).toBe('2 positions (1,0 FTE) staffed or covered by a staffing proposal: 2 heads, 2 proposals')
    expect(day1('fr', 0)).toBe(
      '0 poste (1,0 ETP) pourvu ou couvert par une proposition d’affectation\u00A0: 0 tête, 0 proposition',
    )
    expect(day1('fr', 2)).toBe(
      '2 postes (1,0 ETP) pourvus ou couverts par une proposition d’affectation\u00A0: 2 têtes, 2 propositions',
    )
  })
})
