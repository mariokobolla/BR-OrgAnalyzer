// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import type { Locale } from '../i18n/locale.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { cockpitFixture } from './cockpitFixtures.ts'
import { button, click, enter, field, openSections, setSection, setupDom, textOf } from './cockpitTestKit.tsx'
import { RestructuringCockpit, type CockpitSectionId, type RestructuringCockpitProps } from './RestructuringCockpit.tsx'

/** Restrukturierungs-Cockpit: Zusammenspiel von Kopfzeile, Bilanzen und Abschnitten in Deutsch, Englisch und Französisch. */

function propsFor(
  locale: Locale,
  patch: Partial<RestructuringCockpitProps> = {},
  options?: Parameters<typeof cockpitFixture>[1],
): RestructuringCockpitProps {
  const { reconciliation, meta, mandate, buyer, departures } = cockpitFixture(locale, options)
  return {
    reconciliation,
    meta,
    mandate,
    buyer,
    departures,
    scenarioName: 'Plan A',
    explorer: <p>Slot A</p>,
    scenarioCompare: <p>Slot B</p>,
    onMetaChange: vi.fn(),
    onCreateBuyer: vi.fn(),
    onExportBuyer: vi.fn(),
    onLoadBuyer: vi.fn(),
    onShowPostingLetter: vi.fn(),
    onOpenDocument: vi.fn(),
    onShowBuyerDecisions: vi.fn(),
    onAddDeparture: vi.fn(),
    onUpdateDeparture: vi.fn(),
    onRemoveDeparture: vi.fn(),
    onShowTom: vi.fn(),
    ...patch,
  }
}

const SECTIONS: readonly CockpitSectionId[] = ['tsa', 'explorer', 'scenarios', 'matrix', 'departures', 'mandate', 'buyer']

describe('RestructuringCockpit', () => {
  const dom = setupDom()
  const details = () => [...dom.container.querySelectorAll('details')]
  const sectionOf = (id: CockpitSectionId) => details().find((element) => element.id.endsWith(`-${id}`))!
  const summaryOf = (id: CockpitSectionId) => sectionOf(id).querySelector('summary')!
  const chipsOf = (scope: Element) => [...scope.querySelectorAll('span.rounded-full')].map((chip) => textOf(chip))

  describe('Deutsch (ohne Provider)', () => {
    it('zeigt die Kopfzeile mit Szenario, Stand beider Gesellschaften, Stichtag, Fristenwächter und Bilanzstand', () => {
      const props = propsFor('de')
      dom.show(<RestructuringCockpit {...props} />)
      const header = dom.container.querySelector('header')!

      expect(textOf(header.querySelector('h2'))).toBe('Restrukturierungs-Cockpit')
      expect(textOf(header.querySelector('h2 + p'))).toBe('Aktives Szenario: Plan A')
      expect([...header.querySelectorAll('ul li')].map((item) => textOf(item))).toEqual([
        'Bank SE: 13 Köpfe · 12,0 FTE im IST',
        'Käufer-Niederlassung: 6 Stellen · 6,0 FTE im SOLL',
        'Stichtag (Day 1): 01.01.2027',
        '§ 21a BetrVG: noch 142 Tage (Ampel grün)',
        `${props.reconciliation.warnings.length} Hinweise in den Bilanzen`,
      ])
      expect(header.querySelector('ul li:nth-child(4) span')!.getAttribute('title')).toBe('Übergangsmandat: noch 142 Tage (bis 01.07.2027)')
      expect(countGermanFragments(dom.container)).toBeGreaterThan(0)
    })

    it('zeigt die Bilanzkarten und danach die Abschnitte in der vorgesehenen Reihenfolge; TSA, Explorer, Mandat und Käufer sind anfangs offen', () => {
      dom.show(<RestructuringCockpit {...propsFor('de')} />)

      expect(dom.container.querySelectorAll('[role="group"] > section')).toHaveLength(3)
      expect(details().map((element) => [textOf(element.querySelector('h3')), element.open])).toEqual([
        ['TSA-Lebenszyklus (Übergangsdienstleistungsvertrag)', true],
        ['Organisationsexplorer: Perimeter-Triage und Reifegrad', true],
        ['Szenario-Vergleich: Management-Plan und BR-Gegenentwurf', false],
        ['Zuordnungsmatrix (Bank SE ↔ Käufer-Niederlassung)', false],
        ['Reales Ausscheiden (Rente, Altersteilzeit, Aufhebungsvertrag)', false],
        ['Übergangsmandat (§ 21a BetrVG)', true],
        ['Käufer-Niederlassung: Aufbau, § 93 BetrVG und Besitzstand', true],
      ])
    })

    it('nennt in der Titelzeile jedes Abschnitts die Kennzahl, auch wenn er zugeklappt ist', () => {
      dom.show(<RestructuringCockpit {...propsFor('de')} />)

      expect(chipsOf(summaryOf('tsa'))).toEqual(['3,5 FTE gebunden'])
      expect(chipsOf(summaryOf('matrix'))).toEqual(['13 Köpfe', '2 zu klären'])
      expect(chipsOf(summaryOf('departures'))).toEqual(['1 erfasst'])
      expect(chipsOf(summaryOf('mandate'))).toEqual(['§ 21a BetrVG: noch 142 Tage'])
      expect(chipsOf(summaryOf('buyer'))).toEqual(['2 Pflichtfälle (§ 93 BetrVG)', '1 Besitzstandswarnung'])
      expect(chipsOf(summaryOf('explorer'))).toEqual([])
    })

    it('zeichnet die Inhalte zugeklappter Abschnitte erst beim ersten Aufklappen', () => {
      dom.show(<RestructuringCockpit {...propsFor('de')} />)

      expect(dom.container.textContent).toContain('Slot A')
      expect(dom.container.textContent).not.toContain('Slot B')
      expect(dom.container.querySelector('input[type="search"]')).toBeNull()

      openSections(dom.container, ['scenarios', 'matrix', 'departures'])
      expect(textOf(sectionOf('scenarios').querySelector('p'))).toBe('Slot B')
      expect(sectionOf('matrix').querySelectorAll('tbody tr')).toHaveLength(13)
      expect(sectionOf('departures').querySelector('table')).not.toBeNull()
    })

    it('behält Eingaben eines Abschnitts, wenn man ihn zu- und wieder aufklappt', () => {
      dom.show(<RestructuringCockpit {...propsFor('de')} />)
      openSections(dom.container, ['matrix'])
      enter(sectionOf('matrix').querySelector<HTMLInputElement>('input[type="search"]')!, 'person c')
      expect(sectionOf('matrix').querySelectorAll('tbody tr')).toHaveLength(1)

      const matrix = sectionOf('matrix')
      setSection(matrix, false)
      setSection(matrix, true)

      expect(sectionOf('matrix').querySelector<HTMLInputElement>('input[type="search"]')!.value).toBe('person c')
      expect(sectionOf('matrix').querySelectorAll('tbody tr')).toHaveLength(1)
    })

    it('lässt Explorer und Szenario-Vergleich weg, wenn die Anwendung keine Inhalte übergibt', () => {
      dom.show(<RestructuringCockpit {...propsFor('de', { explorer: undefined, scenarioCompare: undefined })} />)

      expect(details().map((element) => element.id.split('-').pop())).toEqual(['tsa', 'matrix', 'departures', 'mandate', 'buyer'])
    })

    it('springt von den Köpfen ohne Zuordnung in die Zuordnungsmatrix, filtert auf den Zustand und setzt den Fokus', () => {
      dom.show(<RestructuringCockpit {...propsFor('de')} />)
      expect(sectionOf('matrix').open).toBe(false)

      click(button(dom.container, 'Nicht zugeordnete Köpfe in der Zuordnungsmatrix anzeigen'))

      expect(sectionOf('matrix').open).toBe(true)
      expect(button(sectionOf('matrix'), 'Verloren (1)').getAttribute('aria-pressed')).toBe('true')
      expect([...sectionOf('matrix').querySelectorAll('tbody tr')].map((row) => textOf(row.firstElementChild))).toEqual(['Person Ka011'])
      expect(document.activeElement).toBe(summaryOf('matrix'))

      click(button(dom.container, 'Doppelt zugeordnete Köpfe in der Zuordnungsmatrix anzeigen'))
      expect(button(sectionOf('matrix'), 'Doppelt (1)').getAttribute('aria-pressed')).toBe('true')
      expect([...sectionOf('matrix').querySelectorAll('tbody tr')].map((row) => textOf(row.firstElementChild))).toEqual(['Person Ja010'])
    })

    it('führt ohne Stichtag mit „Festlegen“ zum Datumsfeld, auch wenn der Abschnitt zugeklappt war', () => {
      const props = propsFor('de', {}, { meta: {} })
      dom.show(<RestructuringCockpit {...props} />)
      const header = dom.container.querySelector('header')!
      expect([...header.querySelectorAll('ul li')].map((item) => textOf(item)).slice(2, 3)).toEqual(['Stichtag (Day 1): nicht gesetztFestlegen'])
      expect(props.mandate).toBeNull()

      setSection(sectionOf('mandate'), false)
      expect(sectionOf('mandate').open).toBe(false)

      click(button(header, 'Festlegen'))

      expect(sectionOf('mandate').open).toBe(true)
      expect(document.activeElement).toBe(field(sectionOf('mandate'), 'Stichtag (Day 1)'))
    })

    it('hält die geöffneten Abschnitte auf Wunsch der Anwendung und meldet jede Änderung', () => {
      const onOpenSectionsChange = vi.fn()
      dom.show(<RestructuringCockpit {...propsFor('de', { openSections: ['matrix'], onOpenSectionsChange })} />)

      expect(details().filter((element) => element.open).map((element) => element.id.split('-').pop())).toEqual(['matrix'])
      const tsa = sectionOf('tsa')
      setSection(tsa, true)
      expect(onOpenSectionsChange).toHaveBeenLastCalledWith(['matrix', 'tsa'])

      click(button(dom.container, 'Nicht zugeordnete Köpfe in der Zuordnungsmatrix anzeigen'))
      // Die Matrix ist schon offen: Es gibt nichts zu melden, nur den Fokus zu setzen.
      expect(onOpenSectionsChange).toHaveBeenCalledTimes(1)
      expect(document.activeElement).toBe(summaryOf('matrix'))
    })

    it('verdrahtet die Aktionen: TSA, Übergangsmandat und Käufer-Niederlassung melden an die Anwendung', () => {
      const props = propsFor('de')
      dom.show(<RestructuringCockpit {...props} />)

      click(button(sectionOf('tsa'), 'Im TOM-Designer bearbeiten'))
      expect(props.onShowTom).toHaveBeenCalledOnce()
      enter(field<HTMLInputElement>(sectionOf('mandate'), 'Stichtag (Day 1)'), '2027-03-01')
      expect(props.onMetaChange).toHaveBeenLastCalledWith({ transferDate: '2027-03-01' })
      click(field(sectionOf('mandate'), 'Wahlvorstand bestellt'))
      expect(props.onMetaChange).toHaveBeenLastCalledWith({ electionCommitteeAppointed: true })

      const buyer = sectionOf('buyer')
      click(button(buyer, 'Aus dem Plan der Bank SE neu ableiten …'))
      click(button(buyer, 'Käufer-XML exportieren'))
      click(button(buyer, 'Käufer-XML laden …'))
      click(button(buyer, 'Aufforderungsschreiben anzeigen'))
      click(button(buyer, 'Beschlussvorlage 2 ansehen (Käufer-Niederlassung)'))
      click(button(buyer, 'Zu den Beschlüssen der Käufer-Niederlassung'))
      expect([props.onCreateBuyer, props.onExportBuyer, props.onLoadBuyer, props.onShowPostingLetter].map((spy) => vi.mocked(spy).mock.calls.length)).toEqual([1, 1, 1, 1])
      expect(props.onOpenDocument).toHaveBeenCalledExactlyOnceWith('buyer')
      expect(props.onShowBuyerDecisions).toHaveBeenCalledOnce()
    })

    it('zeigt den Knopf „Zu den Beschlüssen der Käufer-Niederlassung“ nur, wenn die Anwendung ihn anbietet', () => {
      dom.show(<RestructuringCockpit {...propsFor('de', { onShowBuyerDecisions: undefined })} />)

      expect(textOf(sectionOf('buyer'))).toContain('Ersteingruppierung und Einstellung bei der Käufer-Niederlassung')
      expect([...sectionOf('buyer').querySelectorAll('button')].some((element) => textOf(element) === 'Zu den Beschlüssen der Käufer-Niederlassung')).toBe(false)
    })

    it('verdrahtet das Ausscheiden: erfassen, Grund ändern und entfernen', () => {
      const props = propsFor('de')
      dom.show(<RestructuringCockpit {...props} />)
      openSections(dom.container, ['departures'])
      const section = sectionOf('departures')

      click(button(section, 'Person K als ausgeschieden erfassen'))
      expect(props.onAddDeparture).toHaveBeenCalledExactlyOnceWith({ oldNodeId: 'P011', name: 'Person K', personnelNumber: 'a011', fte: 1, reason: 'other' })
      enter(section.querySelector('table select')!, 'resignation')
      expect(props.onUpdateDeparture).toHaveBeenCalledExactlyOnceWith(0, { reason: 'resignation' })
      click(button(section, 'Ausscheiden von Person I entfernen'))
      expect(props.onRemoveDeparture).toHaveBeenCalledExactlyOnceWith(0)
    })

    it('zeigt ohne Käufer-Niederlassung den Stand „nicht angelegt“ und kein Szenario ohne Namen', () => {
      dom.show(<RestructuringCockpit {...propsFor('de', { buyer: null, scenarioName: undefined }, { withBuyer: false })} />)
      const header = dom.container.querySelector('header')!

      expect(textOf(header.querySelectorAll('ul li')[1])).toBe('Käufer-Niederlassung: noch nicht angelegt')
      expect(chipsOf(summaryOf('buyer'))).toEqual(['nicht angelegt'])
      expect(header.querySelector('h2 + p')).toBeNull()
      expect(dom.container.textContent).toContain('Die Käufer-Niederlassung ist noch nicht angelegt.')
    })
  })

  describe.each([
    {
      locale: 'en' as const,
      title: 'Restructuring cockpit',
      chips: ['Bank SE: 13 heads · 12.0 FTE in the current state', 'Buyer branch: 6 positions · 6.0 FTE in the target state', 'Transfer date (Day 1): 01/01/2027'],
      sections: ['TSA lifecycle (transitional service agreement)', 'Assignment matrix (Bank SE ↔ buyer branch)', 'Transitional mandate (§ 21a BetrVG)'],
    },
    {
      locale: 'fr' as const,
      title: 'Cockpit de restructuration',
      chips: [
        'Bank SE\u00A0: 13 têtes · 12,0 ETP dans la situation actuelle',
        'Succursale de l’acquéreur\u00A0: 6 postes · 6,0 ETP dans la situation cible',
        'Date du transfert (Jour 1)\u00A0: 01/01/2027',
      ],
      sections: ['Cycle de vie du TSA (contrat de services transitoires)', 'Matrice d’affectation (Bank SE ↔ succursale de l’acquéreur)', 'Mandat transitoire (§ 21a BetrVG)'],
    },
  ])('in $locale', ({ locale, title, chips, sections }) => {
    it('übersetzt Kopfzeile, Bilanzen und alle aufgeklappten Abschnitte ohne deutschen Text', () => {
      dom.show(<RestructuringCockpit {...propsFor(locale)} />, locale)
      openSections(dom.container)

      expect(details().every((element) => element.open)).toBe(true)
      expect(textOf(dom.container.querySelector('h2'))).toBe(title)
      expect([...dom.container.querySelectorAll('header ul li')].slice(0, 3).map((item) => textOf(item))).toEqual(chips)
      const titles = details().map((element) => textOf(element.querySelector('h3')))
      for (const expected of sections) expect(titles).toContain(expected)
      expectNoGerman(dom.container, locale)
    })

    it('übersetzt den Stand ohne Stichtag und ohne Käufer-Niederlassung', () => {
      dom.show(<RestructuringCockpit {...propsFor(locale, { buyer: null }, { meta: {}, withBuyer: false })} />, locale)
      openSections(dom.container)

      expect(SECTIONS.every((id) => sectionOf(id).open)).toBe(true)
      expectNoGerman(dom.container, locale)
    })
  })
})
