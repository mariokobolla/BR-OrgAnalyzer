// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import type { Locale } from '../i18n/locale.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { calculateMandateTracker, mandatePreconditions, mandatePreconditionsIntro, mandateRuleText } from '../utils/mandate.ts'
import { TODAY, TRANSFER_DATE } from './cockpitFixtures.ts'
import { click, enter, field, setupDom, textOf } from './cockpitTestKit.tsx'
import type { MandateMeta } from './cockpitView.ts'
import { MandatePanel, type MandatePanelProps } from './MandatePanel.tsx'

/** Übergangsmandat (§ 21a Abs. 1 BetrVG): Eingaben und Fristenwächter in Deutsch, Englisch und Französisch. */

function propsFor(locale: Locale, today = TODAY, meta: MandateMeta = { transferDate: TRANSFER_DATE }, patch: Partial<MandatePanelProps> = {}): MandatePanelProps {
  return { meta, tracker: calculateMandateTracker(meta, today, locale), onMetaChange: vi.fn(), ...patch }
}

const tilesOf = (scope: Element) =>
  [...scope.querySelectorAll('dt')].map((term) => {
    const parts = [textOf(term)]
    for (let next = term.nextElementSibling; next?.tagName === 'DD'; next = next.nextElementSibling) parts.push(textOf(next))
    return parts.join(' | ')
  })

describe('MandatePanel', () => {
  const dom = setupDom()
  const chip = () => textOf(dom.container.querySelector('section span.rounded-full'))
  const hint = () => textOf(dom.container.querySelector('section div[role="status"]'))
  const bar = () => dom.container.querySelector('[role="progressbar"]') as HTMLElement | null

  describe('Deutsch (ohne Provider)', () => {
    it('zeigt Stichtag, Wahlvorstand und Verlängerung als Eingaben und den Fristenwächter mit Fristen und Fortschritt', () => {
      dom.show(<MandatePanel {...propsFor('de')} />)

      expect(field<HTMLInputElement>(dom.container, 'Stichtag (Day 1)').value).toBe('2027-01-01')
      expect(field<HTMLInputElement>(dom.container, 'Wahlvorstand bestellt').checked).toBe(false)
      expect(field<HTMLInputElement>(dom.container, 'Übergangsmandat um sechs Monate verlängert').checked).toBe(false)
      expect(chip()).toBe('Übergangsmandat: noch 142 Tage (bis 01.07.2027) (Ampel grün)')
      expect(tilesOf(dom.container)).toEqual([
        'Stichtag | 01.01.2027',
        'Spätestes Ende nach sechs Monaten | 01.07.2027',
        'Spätestes Ende bei Verlängerung (zwölf Monate) | 01.01.2028',
        'Spätestes Ende (geltende Frist) | 01.07.2027',
        'Verbleibende Tage | 142',
      ])
      expect(bar()!.getAttribute('aria-valuenow')).toBe('39')
      expect(bar()!.getAttribute('aria-valuemax')).toBe('181')
      expect(bar()!.getAttribute('aria-valuetext')).toBe('39 von 181 Tagen der Frist sind verstrichen')
      expect(hint()).toBe('')
      expect(countGermanFragments(dom.container)).toBeGreaterThan(0)
    })

    it('zeigt Regel und Voraussetzungen im Wortlaut der Utils als Hinweise, nicht als Rechenergebnis', () => {
      dom.show(<MandatePanel {...propsFor('de')} />)
      const text = dom.container.textContent!

      expect(text).toContain(mandateRuleText('de'))
      expect(text).toContain(mandatePreconditionsIntro('de'))
      expect([...dom.container.querySelectorAll('ul.list-disc li')].map((item) => textOf(item))).toEqual(mandatePreconditions('de'))
      // § 21a Abs. 1 BetrVG: spätestens sechs Monate, nicht „mindestens“
      expect(text).toContain('spätestens sechs Monate nach Wirksamwerden der Spaltung')
      expect(text).not.toContain('mindestens sechs Monate')
    })

    it.each([
      ['2027-05-01', 'noch 61 Tage', '(Ampel gelb)', 'Dringend: Wahlvorstand bestellen.'],
      ['2027-05-10', 'noch 52 Tage', '(Ampel rot)', 'Gefahr eines betriebsratslosen Zustands'],
      ['2027-07-02', 'abgelaufen', '(Frist abgelaufen)', 'Das Übergangsmandat endete mit Ablauf des 01.07.2027'],
    ])('weist am %s auf die Dringlichkeit hin (%s)', (today, status, urgency, expectedHint) => {
      dom.show(<MandatePanel {...propsFor('de', today)} />)

      expect(chip()).toContain(status)
      expect(chip().endsWith(urgency)).toBe(true)
      expect(hint()).toContain(expectedHint)
      expect(hint()).toBe(calculateMandateTracker({ transferDate: TRANSFER_DATE }, today)!.hint)
    })

    it('lässt den Dringlichkeitshinweis bei bestelltem Wahlvorstand entfallen; die Ampel und der Vermerk bleiben', () => {
      dom.show(<MandatePanel {...propsFor('de', '2027-05-10', { transferDate: TRANSFER_DATE, electionCommitteeAppointed: true })} />)

      expect(hint()).toBe('')
      expect(chip()).toContain('· Wahlvorstand bestellt')
      expect(chip().endsWith('(Ampel rot)')).toBe(true)
      expect(field<HTMLInputElement>(dom.container, 'Wahlvorstand bestellt').checked).toBe(true)
    })

    it('rechnet bei verlängertem Mandat mit zwölf Monaten', () => {
      dom.show(<MandatePanel {...propsFor('de', '2027-07-02', { transferDate: TRANSFER_DATE, mandateExtended: true })} />)

      expect(chip()).toContain('noch 183 Tage (bis 01.01.2028)')
      expect(chip()).toContain('verlängert um sechs Monate')
      expect(tilesOf(dom.container)[3]).toBe('Spätestes Ende (geltende Frist) | 01.01.2028')
    })

    it('meldet jede Änderung der Angaben: Stichtag setzen und löschen, Wahlvorstand, Verlängerung', () => {
      const props = propsFor('de')
      dom.show(<MandatePanel {...props} />)

      enter(field<HTMLInputElement>(dom.container, 'Stichtag (Day 1)'), '2027-03-15')
      expect(props.onMetaChange).toHaveBeenLastCalledWith({ transferDate: '2027-03-15' })
      enter(field<HTMLInputElement>(dom.container, 'Stichtag (Day 1)'), '')
      expect(props.onMetaChange).toHaveBeenLastCalledWith({ transferDate: undefined })
      click(field(dom.container, 'Wahlvorstand bestellt'))
      expect(props.onMetaChange).toHaveBeenLastCalledWith({ electionCommitteeAppointed: true })
      click(field(dom.container, 'Übergangsmandat um sechs Monate verlängert'))
      expect(props.onMetaChange).toHaveBeenLastCalledWith({ mandateExtended: true })
      expect(props.onMetaChange).toHaveBeenCalledTimes(4)
    })

    it('hakt eine gesetzte Angabe ab und meldet beim Abwählen false', () => {
      const props = propsFor('de', TODAY, { transferDate: TRANSFER_DATE, electionCommitteeAppointed: true })
      dom.show(<MandatePanel {...props} />)

      click(field(dom.container, 'Wahlvorstand bestellt'))
      expect(props.onMetaChange).toHaveBeenCalledExactlyOnceWith({ electionCommitteeAppointed: false })
    })

    it('verlangt ohne gültigen Stichtag den Stichtag und zeigt keinen Fortschritt', () => {
      dom.show(<MandatePanel {...propsFor('de', TODAY, {})} />)

      expect(dom.container.querySelector('section')!.textContent).toBe('Ohne gültigen Stichtag gibt es keinen Fristenzähler. Bitte den Stichtag eintragen.')
      expect(bar()).toBeNull()
      expect(field<HTMLInputElement>(dom.container, 'Stichtag (Day 1)').value).toBe('')
    })

    it('setzt die Kennung des Stichtag-Felds, damit das Cockpit dorthin springen kann', () => {
      dom.show(<MandatePanel {...propsFor('de', TODAY, { transferDate: TRANSFER_DATE }, { dateInputId: 'sprungziel' })} />)

      expect(document.getElementById('sprungziel')).toBe(field(dom.container, 'Stichtag (Day 1)'))
    })
  })

  describe.each([
    {
      locale: 'en' as const,
      chip: 'Transitional mandate: 142 days left (until 01/07/2027) (Traffic light green)',
      tiles: ['Transfer date | 01/01/2027', 'Latest end after six months | 01/07/2027'],
      label: 'Election committee appointed',
      none: 'Without a valid transfer date there is no deadline counter. Please enter the transfer date.',
    },
    {
      locale: 'fr' as const,
      chip: 'Mandat transitoire\u00A0: encore 142 jours (jusqu’au 01/07/2027) (Feu vert)',
      tiles: ['Date du transfert | 01/01/2027', 'Fin au plus tard après six mois | 01/07/2027'],
      label: 'Commission électorale désignée',
      none: 'Sans date du transfert valide, il n’y a pas de compteur de délai. Veuillez saisir la date du transfert.',
    },
  ])('in $locale', ({ locale, chip: expectedChip, tiles, label, none }) => {
    it('übersetzt Eingaben, Fristen, Ampel, Regel und Voraussetzungen ohne deutschen Text', () => {
      dom.show(<MandatePanel {...propsFor(locale)} />, locale)

      expect(chip()).toBe(expectedChip)
      expect(tilesOf(dom.container).slice(0, 2)).toEqual(tiles)
      expect(field(dom.container, label)).toBeDefined()
      expectNoGerman(dom.container, locale)
    })

    it('übersetzt Hinweise der roten und abgelaufenen Ampel und den Stand ohne Stichtag', () => {
      for (const today of ['2027-05-01', '2027-05-10', '2027-07-02']) {
        dom.show(<MandatePanel {...propsFor(locale, today)} />, locale)
        expect(hint()).not.toBe('')
        expectNoGerman(dom.container, locale)
      }
      dom.show(<MandatePanel {...propsFor(locale, TODAY, {})} />, locale)
      expect(dom.container.querySelector('section')!.textContent).toBe(none)
      expectNoGerman(dom.container, locale)
    })
  })
})
