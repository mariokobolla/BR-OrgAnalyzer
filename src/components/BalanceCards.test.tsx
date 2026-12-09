// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import type { Locale } from '../i18n/locale.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import type { Departure } from '../types.ts'
import { BalanceCards, type BalanceCardsProps } from './BalanceCards.tsx'
import { block, bilateralInput, cockpitFixture } from './cockpitFixtures.ts'
import { button, click, setupDom, textOf } from './cockpitTestKit.tsx'

/** Die drei Bilanzkarten (Personen, Kapazität, Funktionen) in Deutsch, Englisch und Französisch. */

function propsFor(locale: Locale, input = bilateralInput(), patch: Partial<BalanceCardsProps> = {}): BalanceCardsProps {
  const { reconciliation } = cockpitFixture(locale, { input })
  return {
    persons: reconciliation.persons,
    capacity: reconciliation.capacity,
    functions: reconciliation.functions,
    onShowPersons: vi.fn(),
    onShowTom: vi.fn(),
    ...patch,
  }
}

/** Alle Bilanzen ohne Auffälligkeit: der verlorene Kopf scheidet aus, die Doppelzuordnung entfällt, der Mindestbedarf ist gedeckt. */
function cleanInput() {
  const input = bilateralInput()
  const departures: Departure[] = [...(input.departures ?? []), { oldNodeId: 'P011', name: 'Person K', personnelNumber: 'a011', reason: 'other' }]
  return {
    ...input,
    departures,
    buyer: { ...input.buyer!, soll: input.buyer!.soll.filter((node) => node.id !== 'B010') },
    bank: { ...input.bank, tom: input.bank.tom.map((capability) => (capability.id === 'CAP02' ? { ...capability, operationalDemandFte: 2 } : capability)) },
  }
}

const rowsOf = (scope: Element) => [...scope.querySelectorAll('tbody tr')].map((row) => [...row.children].map((cell) => textOf(cell)))

/** Kennzahl-Kacheln einer Karte: Bezeichnung, Wert und Erläuterung durch „ | “ getrennt. */
const tilesOf = (scope: Element) =>
  [...scope.querySelectorAll('dt')].map((term) => {
    const parts = [textOf(term)]
    for (let next = term.nextElementSibling; next?.tagName === 'DD'; next = next.nextElementSibling) parts.push(textOf(next))
    return parts.join(' | ')
  })

describe('BalanceCards', () => {
  const dom = setupDom()
  const card = (title: string) => {
    const heading = [...dom.container.querySelectorAll('h3')].find((element) => textOf(element) === title)
    if (!heading) throw new Error(`Keine Karte „${title}“`)
    return heading.closest('section')!
  }
  const chipOf = (scope: Element) => textOf(scope.querySelector('header [role="status"]'))
  const warningsOf = (scope: Element) => [...scope.querySelectorAll('ul.space-y-1\\.5 > li')].map((item) => textOf(item))

  describe('Deutsch (ohne Provider)', () => {
    it('zeigt die Personenbilanz: Erhaltungssatz verletzt, Köpfe und FTE je Zustand, Widersprüche und die Hinweise der Utils', () => {
      const props = propsFor('de')
      dom.show(<BalanceCards {...props} />)
      const person = card('Personenbilanz (Köpfe)')

      expect(chipOf(person)).toBe('Erhaltungssatz verletzt: 1 verloren · 1 doppelt zugeordnet')
      expect(textOf(person.querySelector('p.font-semibold'))).toBe('IST-Köpfe: 13 (12,0 FTE)')
      const rows = rowsOf(person)
      expect(rows.map(([label, heads, fte]) => [label.split('davon')[0], heads, fte])).toEqual([
        ['Verbleib Bank SE', '3', '2,6'],
        ['Übergang Käufer-Niederlassung', '3', '2,4'],
        ['Pool 1 (Bank SE): Verbleib ungeklärt', '2', '2,0'],
        ['Pool 2: Übergang ohne Day-1-Stelle', '2', '2,0'],
        ['Reales Ausscheiden', '1', '1,0'],
        ['Doppelt zugeordnet', '1', '1,0'],
        ['Nicht zugeordnet (verloren)', '1', '1,0'],
      ])
      expect(rows[2][0]).toContain('davon 1 mit Widerspruch (§ 613a Abs. 6 BGB)')
      expect(warningsOf(person)).toEqual(props.persons.warnings)
      expect(props.persons.warnings).toHaveLength(3)
      expect(countGermanFragments(dom.container)).toBeGreaterThan(0)
    })

    it('listet die Köpfe, die zu klären sind, und führt von dort in die Zuordnungsmatrix', () => {
      const props = propsFor('de')
      dom.show(<BalanceCards {...props} />)
      const person = card('Personenbilanz (Köpfe)')

      const lost = [...person.querySelectorAll('h4')].find((heading) => textOf(heading) === 'Nicht zugeordnete Köpfe (1)')!.parentElement!
      expect(textOf(lost.querySelector('li'))).toBe('Person K P011 Role A · 1,0 FTE')
      click(button(lost, 'Nicht zugeordnete Köpfe in der Zuordnungsmatrix anzeigen'))
      expect(props.onShowPersons).toHaveBeenLastCalledWith('lost')

      const conflict = [...person.querySelectorAll('h4')].find((heading) => textOf(heading) === 'Doppelt zugeordnete Köpfe (1)')!.parentElement!
      expect(textOf(conflict.querySelector('li'))).toBe('Person J P010 Role A · 1,0 FTE')
      click(button(conflict, 'Doppelt zugeordnete Köpfe in der Zuordnungsmatrix anzeigen'))
      expect(props.onShowPersons).toHaveBeenLastCalledWith('conflict')
    })

    it('begrenzt die Liste auf sechs Köpfe und nennt die übrigen', () => {
      // Zehn weitere Köpfe im IST, keiner im SOLL oder Pool: mit Person K sind elf verloren
      const input = bilateralInput()
      const extra = Array.from({ length: 10 }, (_, index) => ({ ...input.bank.ist[0].children[0], id: `X${index}`, name: `Person X${index}`, personnelNumber: `x${index}`, children: [] }))
      const props = propsFor('de', { ...input, bank: { ...input.bank, ist: [{ ...input.bank.ist[0], children: [...input.bank.ist[0].children, ...extra] }] } })
      dom.show(<BalanceCards {...props} />)

      const lost = [...dom.container.querySelectorAll('h4')].find((heading) => textOf(heading).startsWith('Nicht zugeordnete Köpfe'))!.parentElement!
      expect(textOf(lost.querySelector('h4'))).toBe('Nicht zugeordnete Köpfe (11)')
      const items = [...lost.querySelectorAll('li')].map((item) => textOf(item))
      expect(items.map((item) => item.split(' ').slice(0, 2).join(' '))).toEqual([
        'Person K',
        'Person X0',
        'Person X1',
        'Person X2',
        'Person X3',
        'Person X4',
        '… und',
      ])
      expect(items.at(-1)).toBe('… und 5 weitere')
    })

    it('zeigt die Kapazitätsbilanz: IST = Verbleib + TSA + Übergang + Abbau, Day 1, nach TSA-Ende, Stranded Capacity und Käufer-Niederlassung', () => {
      const props = propsFor('de')
      dom.show(<BalanceCards {...props} />)
      const capacity = card('Kapazitätsbilanz (FTE)')

      expect(chipOf(capacity)).toBe('Bilanz ausgeglichen')
      expect(rowsOf(capacity)).toEqual([
        ['IST Bank SE', '12,0 FTE'],
        ['Verbleib Bank SE', '5,0 FTE'],
        ['TSA (befristet gebunden)', '3,5 FTE'],
        ['Übergang § 613a', '3,0 FTE'],
        ['Netto-Abbau', '0,5 FTE'],
        ['Aufbau in der Bank SE (neu)', '1,0 FTE'],
      ])
      expect(tilesOf(capacity)).toEqual([
        'Bank SE am Day 1 | 9,5 FTE | Verbleib + TSA + Aufbau',
        'Bank SE nach TSA-Ende | 6,0 FTE | Verbleib + Aufbau',
        'Stranded Capacity | 3,5 FTE | TSA-Kapazität ohne Folgegeschäft nach dem Ende des TSA | nach Monat 12: 1,5 FTEnach Monat 36: 2,0 FTE',
        'Übergang aus der Bank SE | 3,0 FTE',
        'Zielvolumen laut TOM | 5,0 FTE',
        'Aufbau über den Übergang hinaus | 2,0 FTE',
      ])
      expect([...capacity.querySelectorAll('ul.list-disc li')].map((item) => textOf(item))).toEqual(['nach Monat 12: 1,5 FTE', 'nach Monat 36: 2,0 FTE'])
      expect(warningsOf(capacity)).toEqual(props.capacity.warnings)
    })

    it('zeigt die Funktionsbilanz mit der vorgeschriebenen Warnung bei Unterdeckung des Mindestbedarfs', () => {
      const props = propsFor('de')
      dom.show(<BalanceCards {...props} />)
      const functions = card('Funktionsbilanz (operativer Mindestbedarf)')

      expect(chipOf(functions)).toBe('1 Funktion unter dem Mindestbedarf (1,0 FTE Lücke am Day 1)')
      expect(rowsOf(functions)).toEqual([
        ['Block 1Unit A', '5,0', '6,5', '–', '5,0', '–'],
        ['Block 2Unit A', '5,0', '4,0', '1,0', '2,0', '3,0'],
        ['Block 3Unit A', '2,0', '2,0', '–', '2,0', '–'],
      ])
      expect(warningsOf(functions)).toEqual([
        '⚠ Prozessrisiko / Überlastungsgefahr (§ 87 Abs. 1 Nr. 7 BetrVG): In Funktion Block 2 fehlen 1,0 FTE zur operativen Mindestabdeckung.',
      ])
    })

    it('zeigt bei einer Lücke erst nach dem TSA-Ende die Warnung als Hinweis ohne Alarm am Day 1', () => {
      const input = bilateralInput()
      const props = propsFor('de', { ...input, bank: { ...input.bank, tom: input.bank.tom.map((capability) => (capability.id === 'CAP02' ? { ...capability, operationalDemandFte: 4 } : capability)) } })
      dom.show(<BalanceCards {...props} />)
      const functions = card('Funktionsbilanz (operativer Mindestbedarf)')

      expect(chipOf(functions)).toBe('1 weitere Funktion fällt nach dem TSA-Ende darunter')
      expect(warningsOf(functions)).toEqual([expect.stringContaining('Prozessrisiko nach TSA-Ende')])
    })

    it('zeigt ohne Auffälligkeit in allen drei Karten den grünen Stand und keine Listen der Köpfe', () => {
      dom.show(<BalanceCards {...propsFor('de', cleanInput())} />)

      expect(chipOf(card('Personenbilanz (Köpfe)'))).toBe('Erhaltungssatz erfüllt')
      expect(chipOf(card('Kapazitätsbilanz (FTE)'))).toBe('Bilanz ausgeglichen')
      expect(chipOf(card('Funktionsbilanz (operativer Mindestbedarf)'))).toBe('Alle 3 erfassten Funktionen sind gedeckt')
      expect(dom.container.querySelectorAll('h4.text-red-900')).toHaveLength(0)
      expect(rowsOf(card('Personenbilanz (Köpfe)')).map((row) => row[1])).toEqual(['4', '3', '2', '2', '2', '0', '0'])
    })

    it('hilft bei leeren Daten: kein IST, kein TOM, kein Mindestbedarf; die Hinweise führen zum TOM-Designer', () => {
      const props = propsFor('de', { bank: { ist: [], soll: [], sollPool: [], tom: [] } })
      dom.show(<BalanceCards {...props} />)

      expect(textOf(card('Personenbilanz (Köpfe)').querySelector('p.rounded-lg'))).toBe('Im IST der Bank SE gibt es keine internen Köpfe.')
      const capacity = card('Kapazitätsbilanz (FTE)')
      expect(textOf(capacity.querySelector('p.flex-1'))).toBe('Noch kein TOM geplant. Im TOM-Designer lassen sich die Funktionsblöcke aus dem IST ableiten.')
      expect(capacity.querySelector('header [role="status"]')).toBeNull()
      click(button(capacity, 'Zum TOM-Designer'))
      expect(props.onShowTom).toHaveBeenCalledOnce()
      expect(textOf(card('Funktionsbilanz (operativer Mindestbedarf)').querySelector('p.flex-1'))).toContain('Noch kein Mindestbedarf erfasst.')
    })

    it('begrenzt die Funktionsbilanz auf 25 Zeilen und zeigt auf Wunsch weitere', () => {
      const input = bilateralInput()
      const tom = Array.from({ length: 30 }, (_, index) => block(`CAP${String(index + 1).padStart(2, '0')}`, { operationalDemandFte: 1 }))
      dom.show(<BalanceCards {...propsFor('de', { ...input, bank: { ...input.bank, tom } })} />)
      const functions = card('Funktionsbilanz (operativer Mindestbedarf)')

      expect(rowsOf(functions)).toHaveLength(25)
      expect(textOf(functions.querySelector('p[role="status"]'))).toBe('25 von 30 angezeigt')
      click(button(functions, '5 weitere anzeigen'))
      expect(rowsOf(functions)).toHaveLength(30)
      expect([...functions.querySelectorAll('button')].some((element) => textOf(element).includes('weitere anzeigen'))).toBe(false)
    })
  })

  describe.each([
    {
      locale: 'en' as const,
      person: 'Headcount balance (heads)',
      chip: 'Conservation rule violated: 1 lost · 1 double assignment',
      total: 'Current heads: 13 (12.0 FTE)',
      capacity: 'Capacity balance (FTE)',
      capacityRow: ['TSA (tied up temporarily)', '3.5 FTE'],
      functions: 'Function balance (operational minimum demand)',
      functionsChip: '1 function below the minimum demand (1.0 FTE gap on Day 1)',
      lost: 'Unassigned heads (1)',
    },
    {
      locale: 'fr' as const,
      person: 'Bilan des effectifs (têtes)',
      chip: 'Règle de conservation violée\u00A0: 1 perdue · 1 en double affectation',
      total: 'Têtes actuelles\u00A0: 13 (12,0 ETP)',
      capacity: 'Bilan des capacités (ETP)',
      capacityRow: ['TSA (mobilisés temporairement)', '3,5 ETP'],
      functions: 'Bilan des fonctions (besoin minimal opérationnel)',
      functionsChip: '1 fonction sous le besoin minimal (1,0 ETP manquants au Jour 1)',
      lost: 'Têtes non affectées (1)',
    },
  ])('in $locale', ({ locale, person, chip, total, capacity, capacityRow, functions, functionsChip, lost }) => {
    it('übersetzt Titel, Zustände, Hinweise und Einheiten ohne deutschen Text', () => {
      dom.show(<BalanceCards {...propsFor(locale)} />, locale)

      const personCard = card(person)
      expect(chipOf(personCard)).toBe(chip)
      expect(textOf(personCard.querySelector('p.font-semibold'))).toBe(total)
      expect([...personCard.querySelectorAll('h4')].map((heading) => textOf(heading))).toContain(lost)
      expect(rowsOf(card(capacity))).toContainEqual(capacityRow)
      expect(chipOf(card(functions))).toBe(functionsChip)
      expectNoGerman(dom.container, locale)
    })

    it('übersetzt auch die Zustände ohne Auffälligkeit und die Hinweise bei leeren Daten', () => {
      dom.show(<BalanceCards {...propsFor(locale, cleanInput())} />, locale)
      expectNoGerman(dom.container, locale)

      dom.show(<BalanceCards {...propsFor(locale, { bank: { ist: [], soll: [], sollPool: [], tom: [] } })} />, locale)
      expectNoGerman(dom.container, locale)
    })
  })
})
