// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import type { EmployeeNode } from '../types.ts'
import { buildPostingMonitor, buildUpOverview, entitlementAlarm, postingRequestText } from '../utils/mandate.ts'
import { buyerConsentOf, type BuyerConsent } from '../utils/projectState.ts'
import { BuyerPanel, type BuyerCockpitData, type BuyerPanelProps } from './BuyerPanel.tsx'
import { cockpitFixture } from './cockpitFixtures.ts'
import { button, click, setupDom, textOf } from './cockpitTestKit.tsx'

/** Käufer-Niederlassung im Cockpit: Datenstand, Aufbau, Ausschreibungs-Monitor, Besitzstands-Radar und Beschlussvorlagen. */

function propsFor(locale: Locale, patch: Partial<BuyerPanelProps> = {}): BuyerPanelProps {
  return {
    buyer: cockpitFixture(locale).buyer,
    onCreate: vi.fn(),
    onExport: vi.fn(),
    onLoad: vi.fn(),
    onShowPostingLetter: vi.fn(),
    onOpenDocument: vi.fn(),
    ...patch,
  }
}

const vacancy = (id: string): EmployeeNode => ({
  id,
  name: '',
  title: 'Role A',
  grade: 9,
  location: 'FRA',
  department: '',
  isInternal: true,
  isBrRelevant: true,
  managerId: null,
  children: [],
})

const dataFor = (soll: EmployeeNode[]): BuyerCockpitData => ({
  buildUp: buildUpOverview(soll),
  posting: buildPostingMonitor(soll),
  entitlements: [],
  consent: buyerConsentOf({ ist: [], soll, sollPool: [] }),
})

const tilesOf = (scope: Element) =>
  [...scope.querySelectorAll('dt')].map((term) => {
    const parts = [textOf(term)]
    for (let next = term.nextElementSibling; next?.tagName === 'DD'; next = next.nextElementSibling) parts.push(textOf(next))
    return parts.join(' | ')
  })

/** Die Käufer-Niederlassung der Fixture mit anderen Zahlen der § 99-Fälle; `proposals` gilt für die Hinweiszeile. */
const withConsent = (locale: Locale, consent: Partial<BuyerConsent>): BuyerCockpitData => {
  const { buyer } = cockpitFixture(locale)
  return { ...buyer!, consent: { ...buyer!.consent, ...consent } }
}
const CONSENT_TITLE = '§ 99 BetrVG: Ersteingruppierung und Einstellung bei der Käufer-Niederlassung'

describe('BuyerPanel', () => {
  const dom = setupDom()
  const sectionOf = (title: string) => [...dom.container.querySelectorAll('h4')].find((heading) => textOf(heading) === title)!.closest('section')!
  const caseRows = () => [...dom.container.querySelectorAll('tbody tr')].map((row) => [...row.children].map((cell) => textOf(cell)))
  const consentChips = (scope: Element) => [...scope.querySelectorAll('div[role="group"] > span')].map((chip) => textOf(chip))

  describe('Deutsch (ohne Provider)', () => {
    it('bietet ohne Käufer-Niederlassung an, sie aus dem Plan anzulegen oder zu laden; der Export ist gesperrt', () => {
      const props = propsFor('de', { buyer: null })
      dom.show(<BuyerPanel {...props} />)

      expect(dom.container.textContent).toContain('Die Käufer-Niederlassung ist noch nicht angelegt.')
      click(button(dom.container, 'Aus dem Plan der Bank SE anlegen …'))
      expect(props.onCreate).toHaveBeenCalledOnce()
      expect(button(dom.container, 'Käufer-XML exportieren').disabled).toBe(true)
      click(button(dom.container, 'Käufer-XML laden …'))
      expect(props.onLoad).toHaveBeenCalledOnce()
      expect(dom.container.querySelector('table')).toBeNull()
      expect(countGermanFragments(dom.container)).toBeGreaterThan(0)
    })

    it('leitet mit Käufer-Niederlassung neu ab (der Eintrag heißt dann anders) und exportiert', () => {
      const props = propsFor('de')
      dom.show(<BuyerPanel {...props} />)

      click(button(dom.container, 'Aus dem Plan der Bank SE neu ableiten …'))
      expect(props.onCreate).toHaveBeenCalledOnce()
      click(button(dom.container, 'Käufer-XML exportieren'))
      expect(props.onExport).toHaveBeenCalledOnce()
      expect(dom.container.textContent).not.toContain('Die Käufer-Niederlassung ist noch nicht angelegt.')
    })

    it('zeigt den Aufbau am Day 1 und Day 100 mit Stellen, FTE, Köpfen und Vorschlägen', () => {
      dom.show(<BuyerPanel {...propsFor('de')} />)
      const buildUp = sectionOf('Aufbau am Day 1 und Day 100')

      expect(tilesOf(buildUp)).toEqual([
        'Day 1 | 4,4 FTE | 5 Stellen (4,4 FTE) besetzt oder durch Besetzungsvorschlag gedeckt: 4 Köpfe, 1 Vorschlag',
        'Day 100 | 1,6 FTE | 2 Stellen (1,6 FTE) offen: über die interne Ausschreibung zu besetzen',
      ])
      expect(textOf(buildUp.querySelector('p'))).toBe('Gesamt: 6 Stellen mit 6,0 FTE im SOLL der Käufer-Niederlassung')
    })

    it('zählt im Ausschreibungs-Monitor die Pflichtfälle mit dem vorgeschriebenen Satz und listet sie vor den gedeckten Stellen', () => {
      dom.show(<BuyerPanel {...propsFor('de')} />)
      const posting = sectionOf('Ausschreibungs-Monitor (§ 93 BetrVG)')

      expect([...posting.querySelectorAll('div.flex-wrap > span.rounded-full')].map((chip) => textOf(chip))).toEqual([
        '2 Pflichtfälle mit 1,6 FTE zu besetzender Kapazität',
        '1 Stelle durch Besetzungsvorschläge aus dem Betriebsübergang gedeckt',
      ])
      expect(textOf(posting.querySelector('p.bg-slate-50'))).toBe(postingRequestText(2))
      expect(textOf(posting.querySelector('p.bg-slate-50'))).toBe(
        'Aufforderung zur internen Stellenausschreibung gem. § 93 BetrVG für 2 neu geschaffene Planstellen bei der Käufer-Niederlassung vor externer Besetzung.',
      )
      expect(caseRows()).toEqual([
        ['B011', 'Role A', '–', 'G9', 'FRA', '0,6', '0,6', 'PflichtfallTeilvakanz'],
        ['B020', 'Role N', '–', 'G9', 'FRA', '1,0', '1,0', 'Pflichtfall'],
        ['B030', 'Role P', '–', 'G9', 'FRA', '1,0', '0,0', 'Durch Vorschlag gedecktVorschlag: Person G'],
      ])
    })

    it('zeigt das Aufforderungsschreiben nur bei Pflichtfällen an; der Tooltip weist auf die deutsche Fassung hin', () => {
      const props = propsFor('de')
      dom.show(<BuyerPanel {...props} />)
      const letter = button(dom.container, 'Aufforderungsschreiben anzeigen')

      expect(letter.disabled).toBe(false)
      expect(letter.title).toBe(
        'Zeigt das Schreiben des Betriebsrats an den Arbeitgeber mit der Aufforderung zur internen Ausschreibung. Wird immer auf Deutsch erzeugt.',
      )
      click(letter)
      expect(props.onShowPostingLetter).toHaveBeenCalledOnce()

      // Nur eine gedeckte Stelle: kein Pflichtfall
      const covered = cockpitFixture('de').input.buyer!.soll.filter((node) => node.id === 'B030')
      dom.show(<BuyerPanel {...propsFor('de', { buyer: dataFor(covered) })} />)
      expect(button(dom.container, 'Aufforderungsschreiben anzeigen').disabled).toBe(true)
      expect(button(dom.container, 'Aufforderungsschreiben anzeigen').title).toBe('Ohne Pflichtfälle gibt es kein Schreiben.')
      expect(dom.container.querySelector('p.bg-slate-50')).toBeNull()
    })

    it('meldet ohne Stellen mit freier Kapazität, dass es keinen Pflichtfall gibt', () => {
      dom.show(<BuyerPanel {...propsFor('de', { buyer: dataFor([]) })} />)

      expect(textOf(sectionOf('Ausschreibungs-Monitor (§ 93 BetrVG)').querySelector('span.rounded-full'))).toBe('Keine Stelle mit freier Kapazität: kein Pflichtfall.')
      expect(dom.container.querySelector('table')).toBeNull()
    })

    it('begrenzt die Liste der Stellen auf 20 Zeilen', () => {
      const soll = Array.from({ length: 30 }, (_, index) => vacancy(`B${String(index + 1).padStart(3, '0')}`))
      dom.show(<BuyerPanel {...propsFor('de', { buyer: dataFor(soll) })} />)

      expect(caseRows()).toHaveLength(20)
      click(button(dom.container, 'Alle 30 anzeigen'))
      expect(caseRows()).toHaveLength(30)
    })

    it('zeigt das Besitzstands-Radar mit dem vorgeschriebenen Alarm einmal und den Befunden je Person', () => {
      const { buyer } = cockpitFixture('de')
      dom.show(<BuyerPanel {...propsFor('de')} />)
      const radar = sectionOf('Besitzstands-Radar (§ 613a Abs. 1 BGB)')

      expect(textOf(radar.querySelector('span.rounded-full'))).toBe('1 Warnung, 2 Hinweise')
      expect(textOf(radar.querySelector('p.bg-red-50'))).toBe(entitlementAlarm())
      expect(textOf(radar.querySelector('p.bg-red-50'))).toBe(
        '⚠ Besitzstandsverletzung gem. § 613a Abs. 1 BGB: Die vorgesehene Eingruppierung bei der Käufer-Niederlassung unterschreitet die bisherigen Arbeitsvertragsbedingungen.',
      )
      const items = [...radar.querySelectorAll('li')].map((item) => textOf(item))
      expect(items).toHaveLength(3)
      expect(items[0]).toBe('Warnung: Person C [a003] P003 → B003Eingruppierung G9 → G8')
      expect(items[1]).toBe(`Hinweis: Person D [a004] P004 → B004${buyer!.entitlements[1].detail}${buyer!.entitlements[1].text}`)
      expect(items[2]).toContain('Person G [a007] P007 → B030 (als Besetzungsvorschlag)')
    })

    it('meldet ohne Abweichung, dass kein Befund vorliegt, und zeigt dann keinen Alarm', () => {
      dom.show(<BuyerPanel {...propsFor('de', { buyer: dataFor([vacancy('B001')]) })} />)
      const radar = sectionOf('Besitzstands-Radar (§ 613a Abs. 1 BGB)')

      expect(textOf(radar.querySelector('span.rounded-full'))).toBe('Keine Abweichung gegenüber den bisherigen Arbeitsvertragsbedingungen gefunden.')
      expect(radar.querySelector('p.bg-red-50')).toBeNull()
    })

    it('zeigt den Stand der Beschlüsse zu § 99 BetrVG: Hinweis zur Ersteingruppierung, Fälle, offene Fälle und noch nicht übernommene Vorschläge', () => {
      dom.show(<BuyerPanel {...propsFor('de')} />)
      const consent = sectionOf(CONSENT_TITLE)

      expect(textOf(consent.querySelector('p'))).toBe(
        'Jede Person, die bei der Käufer-Niederlassung eine Stelle besetzt, braucht einen Beschluss des Betriebsrats (§ 99 BetrVG): ' +
          'Ersteingruppierung und Einstellung unter Wahrung des Besitzstands (§ 613a Abs. 1 BGB).',
      )
      // Die Käufer-Niederlassung der Fixture hat vier besetzte Stellen und einen Vorschlag an einer vakanten Stelle.
      expect(consentChips(consent)).toEqual(['4 Fälle', '4 offen'])
      expect(textOf(consent.querySelector('p.text-slate-800'))).toBe(
        'Noch nicht übernommen: 1 Besetzungsvorschlag; nach „Vorschlag übernehmen“ beginnt das § 99-Verfahren.',
      )
      expect(consent.querySelector('button')).toBeNull()
      // Der Hinweis nennt „Vorschlag übernehmen“ so, wie die Schaltfläche an der SOLL-Kachel heißt.
      expect(MESSAGES.de.cockpit.buyer.consent.proposals(2)).toContain(MESSAGES.de.tree.suggestions.accept.label)
    })

    it('nennt die gefassten Beschlüsse nach Stand und beugt Einzahl und Mehrzahl; ohne offene Fälle ist das Kennzeichen grün', () => {
      dom.show(<BuyerPanel {...propsFor('de', { buyer: withConsent('de', { cases: 5, open: 2, approved: 2, rejected: 1, postponed: 0, proposals: 0 }) })} />)
      let consent = sectionOf(CONSENT_TITLE)

      expect(consentChips(consent)).toEqual(['5 Fälle', '2 offen', '3 Beschlüsse gefasst: 2 zugestimmt, 1 verweigert, 0 vertagt'])
      expect(textOf(consent.querySelector('p.text-slate-800'))).toBe('Keine Besetzungsvorschläge offen.')
      expect(consent.querySelectorAll('div[role="group"] > span')[1].className).toContain('bg-amber-100')

      dom.show(<BuyerPanel {...propsFor('de', { buyer: withConsent('de', { cases: 1, open: 0, approved: 1, rejected: 0, postponed: 0, proposals: 3 }) })} />)
      consent = sectionOf(CONSENT_TITLE)

      expect(consentChips(consent)).toEqual(['1 Fall', '0 offen', '1 Beschluss gefasst: 1 zugestimmt, 0 verweigert, 0 vertagt'])
      expect(textOf(consent.querySelector('p.text-slate-800'))).toBe(
        'Noch nicht übernommen: 3 Besetzungsvorschläge; nach „Vorschlag übernehmen“ beginnt das § 99-Verfahren.',
      )
      expect(consent.querySelectorAll('div[role="group"] > span')[1].className).toContain('bg-emerald-50')
    })

    it('meldet ohne § 99-Fall nur „noch kein Fall“ und weist auf die Vorschläge hin, aus denen Fälle werden', () => {
      dom.show(<BuyerPanel {...propsFor('de', { buyer: withConsent('de', { cases: 0, open: 0, proposals: 2 }) })} />)
      const consent = sectionOf(CONSENT_TITLE)

      expect(consentChips(consent)).toEqual(['Noch kein § 99-Fall'])
      expect(textOf(consent.querySelector('p.text-slate-800'))).toBe(
        'Noch nicht übernommen: 2 Besetzungsvorschläge; nach „Vorschlag übernehmen“ beginnt das § 99-Verfahren.',
      )
    })

    it('führt zu den Beschlüssen der Käufer-Niederlassung, solange die Anwendung den Knopf anbietet', () => {
      const onShowDecisions = vi.fn()
      dom.show(<BuyerPanel {...propsFor('de', { onShowDecisions })} />)
      const consent = sectionOf(CONSENT_TITLE)
      const show = button(consent, 'Zu den Beschlüssen der Käufer-Niederlassung')

      expect(show.title).toBe('Wechselt zur Käufer-Niederlassung und öffnet das Organigramm mit der Beschlussfassung zu den § 99-Maßnahmen')
      click(show)
      expect(onShowDecisions).toHaveBeenCalledOnce()

      // Ohne Käufer-Niederlassung gibt es weder den Block noch den Knopf.
      dom.show(<BuyerPanel {...propsFor('de', { buyer: null, onShowDecisions })} />)
      expect(dom.container.textContent).not.toContain('Ersteingruppierung')
      expect([...dom.container.querySelectorAll('button')].some((element) => textOf(element) === 'Zu den Beschlüssen der Käufer-Niederlassung')).toBe(false)
    })

    it('führt zu den Beschlussvorlagen beider Gesellschaften; die der Käufer-Niederlassung gibt es erst mit ihr', () => {
      const props = propsFor('de')
      dom.show(<BuyerPanel {...props} />)

      click(button(dom.container, 'Beschlussvorlage 1 ansehen (Bank SE)'))
      expect(props.onOpenDocument).toHaveBeenLastCalledWith('bank')
      click(button(dom.container, 'Beschlussvorlage 2 ansehen (Käufer-Niederlassung)'))
      expect(props.onOpenDocument).toHaveBeenLastCalledWith('buyer')

      dom.show(<BuyerPanel {...propsFor('de', { buyer: null })} />)
      expect(button(dom.container, 'Beschlussvorlage 2 ansehen (Käufer-Niederlassung)').disabled).toBe(true)
      expect(button(dom.container, 'Beschlussvorlage 1 ansehen (Bank SE)').disabled).toBe(false)

      dom.show(<BuyerPanel {...propsFor('de', { onOpenDocument: undefined })} />)
      expect([...dom.container.querySelectorAll('button')].some((element) => textOf(element).startsWith('Beschlussvorlage'))).toBe(false)
    })
  })

  describe.each([
    {
      locale: 'en' as const,
      create: 'Create from the plan of Bank SE …',
      refresh: 'Derive again from the plan of Bank SE …',
      day1: 'Day 1 | 4.4 FTE | 5 positions (4.4 FTE) staffed or covered by a staffing proposal: 4 heads, 1 proposal',
      posting: ['Job posting monitor (§ 93 BetrVG)', '2 mandatory cases with 1.6 FTE of capacity to fill'],
      letter: 'Show request letter',
      alarm: 'Violation of acquired rights pursuant to § 613a para. 1 BGB',
      consent: {
        title: '§ 99 BetrVG: initial grading and hiring at the buyer branch',
        chips: ['4 cases', '4 open'],
        proposals: 'Not yet accepted: 1 staffing proposal; the § 99 procedure starts with “Accept proposal”.',
        decided: ['5 cases', '2 open', '3 decisions taken: 2 consented, 1 refused, 0 deferred'],
        none: 'No § 99 case yet',
        singular: ['1 case', '0 open', '1 decision taken: 1 consented, 0 refused, 0 deferred'],
        noProposals: 'No staffing proposals outstanding.',
        plural: 'Not yet accepted: 3 staffing proposals; the § 99 procedure starts with “Accept proposal”.',
        show: 'Go to the decisions of the buyer branch',
      },
    },
    {
      locale: 'fr' as const,
      create: 'Créer à partir du plan de Bank SE …',
      refresh: 'Dériver à nouveau du plan de Bank SE …',
      day1: 'Jour 1 | 4,4 ETP | 5 postes (4,4 ETP) pourvus ou couverts par une proposition d’affectation\u00A0: 4 têtes, 1 proposition',
      posting: ['Suivi des publications (§ 93 BetrVG)', '2 cas obligatoires avec 1,6 ETP de capacité à pourvoir'],
      letter: 'Afficher le courrier de demande',
      alarm: 'Atteinte aux droits acquis conformément au § 613a al. 1 BGB',
      consent: {
        title: '§ 99 BetrVG\u00A0: classement initial et embauche à la succursale de l’acquéreur',
        chips: ['4 cas', '4 ouverts'],
        proposals: 'Pas encore acceptée\u00A0: 1 proposition d’affectation\u00A0; la procédure du § 99 commence avec «\u00A0Accepter la proposition\u00A0».',
        decided: ['5 cas', '2 ouverts', '3 décisions prises\u00A0: 2 accords, 1 refus, 0 report'],
        none: 'Aucun cas § 99 pour l’instant',
        singular: ['1 cas', '0 ouvert', '1 décision prise\u00A0: 1 accord, 0 refus, 0 report'],
        noProposals: 'Aucune proposition d’affectation en attente.',
        plural: 'Pas encore acceptées\u00A0: 3 propositions d’affectation\u00A0; la procédure du § 99 commence avec «\u00A0Accepter la proposition\u00A0».',
        show: 'Aller aux décisions de la succursale de l’acquéreur',
      },
    },
  ])('in $locale', ({ locale, create, refresh, day1, posting, letter, alarm, consent }) => {
    it('übersetzt Datenstand, Aufbau, Monitor, Radar und Beschlussvorlagen ohne deutschen Text', () => {
      dom.show(<BuyerPanel {...propsFor(locale)} />, locale)

      expect(button(dom.container, refresh)).toBeDefined()
      expect(tilesOf(dom.container)[0]).toBe(day1)
      expect(textOf(sectionOf(posting[0]).querySelector('div.flex-wrap > span.rounded-full'))).toBe(posting[1])
      expect(button(dom.container, letter)).toBeDefined()
      expect(textOf(dom.container.querySelector('p.bg-red-50'))).toContain(alarm)
      expectNoGerman(dom.container, locale)
    })

    it('übersetzt den Stand der § 99-Beschlüsse mit Einzahl und Mehrzahl, ohne Fälle und mit Beschlüssen, ohne deutschen Text', () => {
      const messages = MESSAGES[locale]
      dom.show(<BuyerPanel {...propsFor(locale, { onShowDecisions: vi.fn() })} />, locale)
      let block = sectionOf(consent.title)

      expect(consentChips(block)).toEqual(consent.chips)
      expect(textOf(block.querySelector('p.text-slate-800'))).toBe(consent.proposals)
      expect(button(block, consent.show)).toBeDefined()
      expectNoGerman(dom.container, locale)

      dom.show(<BuyerPanel {...propsFor(locale, { buyer: withConsent(locale, { cases: 5, open: 2, approved: 2, rejected: 1, postponed: 0, proposals: 0 }) })} />, locale)
      block = sectionOf(consent.title)
      expect(consentChips(block)).toEqual(consent.decided)
      expect(textOf(block.querySelector('p.text-slate-800'))).toBe(consent.noProposals)
      expectNoGerman(dom.container, locale)

      dom.show(<BuyerPanel {...propsFor(locale, { buyer: withConsent(locale, { cases: 1, open: 0, approved: 1, rejected: 0, postponed: 0, proposals: 3 }) })} />, locale)
      block = sectionOf(consent.title)
      expect(consentChips(block)).toEqual(consent.singular)
      expect(textOf(block.querySelector('p.text-slate-800'))).toBe(consent.plural)
      expectNoGerman(dom.container, locale)

      dom.show(<BuyerPanel {...propsFor(locale, { buyer: withConsent(locale, { cases: 0, open: 0, proposals: 1 }) })} />, locale)
      expect(consentChips(sectionOf(consent.title))).toEqual([consent.none])
      expectNoGerman(dom.container, locale)

      // Der Hinweis nennt „Vorschlag übernehmen“ so, wie die Schaltfläche an der SOLL-Kachel heißt.
      expect(messages.cockpit.buyer.consent.proposals(2)).toContain(messages.tree.suggestions.accept.label)
    })

    it('übersetzt den Stand ohne Käufer-Niederlassung, ohne Pflichtfälle und ohne Befunde', () => {
      dom.show(<BuyerPanel {...propsFor(locale, { buyer: null })} />, locale)
      expect(button(dom.container, create)).toBeDefined()
      expectNoGerman(dom.container, locale)

      dom.show(<BuyerPanel {...propsFor(locale, { buyer: dataFor([]) })} />, locale)
      expectNoGerman(dom.container, locale)
      dom.show(<BuyerPanel {...propsFor(locale, { buyer: dataFor([vacancy('B001')]) })} />, locale)
      expectNoGerman(dom.container, locale)
    })
  })
})
