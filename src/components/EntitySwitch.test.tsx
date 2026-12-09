// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import type { Locale } from '../i18n/locale.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { calculateMandateTracker } from '../utils/mandate.ts'
import { TODAY, TRANSFER_DATE } from './cockpitFixtures.ts'
import { button, click, setupDom, textOf } from './cockpitTestKit.tsx'
import { EntitySwitch, type EntitySwitchProps } from './EntitySwitch.tsx'

/** Umschalter „Bank SE“ | „Käufer-Niederlassung“ mit Fristen-Chip, in Deutsch, Englisch und Französisch. */

const tracker = (locale: Locale, today = TODAY) => calculateMandateTracker({ transferDate: TRANSFER_DATE }, today, locale)

function propsFor(locale: Locale, patch: Partial<EntitySwitchProps> = {}): EntitySwitchProps {
  return { entity: 'bank', hasBuyer: true, mandate: tracker(locale), onChange: vi.fn(), onOpenCockpit: vi.fn(), ...patch }
}

describe('EntitySwitch', () => {
  const dom = setupDom()
  const radios = () => [...dom.container.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
  const chip = () => dom.container.querySelector<HTMLButtonElement>('button.ml-auto')

  it('zeigt auf Deutsch (ohne Provider) die beiden Gesellschaften als Optionsgruppe und den Fristen-Chip mit Ampel in Worten', () => {
    dom.show(<EntitySwitch {...propsFor('de')} />)

    const group = dom.container.querySelector('[role="radiogroup"]')!
    expect(textOf(document.getElementById(group.getAttribute('aria-labelledby')!))).toBe('Gesellschaft')
    expect(radios().map((radio) => [radio.value, radio.checked, radio.disabled])).toEqual([
      ['bank', true, false],
      ['buyer', false, false],
    ])
    expect([...group.querySelectorAll('label')].map((label) => textOf(label))).toEqual(['Bank SE', 'Käufer-Niederlassung'])
    expect(textOf(chip())).toBe('§ 21a BetrVG: noch 142 Tage (Ampel grün)')
    expect(chip()!.title).toBe('Übergangsmandat: noch 142 Tage (bis 01.07.2027). Öffnet das Restrukturierungs-Cockpit.')
    expect(countGermanFragments(dom.container)).toBeGreaterThan(0)
  })

  it('meldet die gewählte Gesellschaft; die Option der aktiven Gesellschaft ist angehakt', () => {
    const props = propsFor('de', { entity: 'buyer' })
    dom.show(<EntitySwitch {...props} />)
    expect(radios().map((radio) => radio.checked)).toEqual([false, true])

    click(radios()[0])
    expect(props.onChange).toHaveBeenCalledExactlyOnceWith('bank')
  })

  it('sperrt die Option der Käufer-Niederlassung, solange es sie nicht gibt, erklärt das und führt zum Cockpit', () => {
    const props = propsFor('de', { hasBuyer: false })
    dom.show(<EntitySwitch {...props} />)

    expect(radios().map((radio) => radio.disabled)).toEqual([false, true])
    const hint = document.getElementById(radios()[1].getAttribute('aria-describedby')!)!
    expect(textOf(hint)).toBe('Noch keine Käufer-Niederlassung angelegt. Im Cockpit anlegen')
    click(button(hint, 'Im Cockpit anlegen'))
    expect(props.onOpenCockpit).toHaveBeenCalledOnce()
    expect(props.onChange).not.toHaveBeenCalled()
  })

  it('öffnet das Cockpit mit dem Fristen-Chip; ohne Stichtag gibt es den Chip nicht', () => {
    const props = propsFor('de')
    dom.show(<EntitySwitch {...props} />)
    click(chip())
    expect(props.onOpenCockpit).toHaveBeenCalledOnce()

    dom.show(<EntitySwitch {...propsFor('de', { mandate: null })} />)
    expect(dom.container.querySelectorAll('button')).toHaveLength(0)
  })

  it.each([
    ['2027-05-01', '§ 21a BetrVG: noch 61 Tage (Ampel gelb)'],
    ['2027-05-10', '§ 21a BetrVG: noch 52 Tage (Ampel rot)'],
    ['2027-07-01', '§ 21a BetrVG: endet heute (Ampel rot)'],
    ['2027-07-02', '§ 21a BetrVG: abgelaufen (Frist abgelaufen)'],
    ['2026-12-25', '§ 21a BetrVG: Stichtag in 7 Tagen (Ampel grün)'],
  ])('nennt die Lage der Frist am %s: „%s“', (today, expected) => {
    dom.show(<EntitySwitch {...propsFor('de', { mandate: tracker('de', today) })} />)
    expect(textOf(chip())).toBe(expected)
  })

  describe.each([
    {
      locale: 'en' as const,
      legend: 'Company',
      options: ['Bank SE', 'Buyer branch'],
      hint: 'No buyer branch has been created yet. Create in the cockpit',
      chip: '§ 21a BetrVG: 142 days left (Traffic light green)',
    },
    {
      locale: 'fr' as const,
      legend: 'Société',
      options: ['Bank SE', 'Succursale de l’acquéreur'],
      hint: 'Aucune succursale de l’acquéreur n’a encore été créée. Créer dans le cockpit',
      chip: '§ 21a BetrVG\u00A0: encore 142 jours (Feu vert)',
    },
  ])('in $locale', ({ locale, legend, options, hint, chip: chipText }) => {
    it('übersetzt Beschriftungen, Hinweis und Chip ohne deutschen Text', () => {
      dom.show(<EntitySwitch {...propsFor(locale, { hasBuyer: false })} />, locale)

      expect([...dom.container.querySelectorAll('[role="radiogroup"] label')].map((label) => textOf(label))).toEqual(options)
      expect(textOf(document.getElementById(radios()[1].getAttribute('aria-describedby')!))).toBe(hint)
      expect(textOf(dom.container.querySelector('span.text-xs.font-semibold'))).toBe(legend)
      expect(textOf(chip())).toBe(chipText)
      expectNoGerman(dom.container, locale)
    })
  })
})
