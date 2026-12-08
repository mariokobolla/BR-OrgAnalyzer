// @vitest-environment jsdom
import { act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { formatDateWithWeekday } from '../utils/betrvg.ts'
import { hearingStatus, type HearingMeta } from '../utils/hearing.ts'
import { HearingDeadlineFields } from './HearingDeadlineFields.tsx'

describe('HearingDeadlineFields: Frist nach § 99 Abs. 3 BetrVG in den Sitzungsdaten', () => {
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
  })

  const onReceivedChange = vi.fn()
  const onCompleteChange = vi.fn()

  beforeEach(() => {
    onReceivedChange.mockReset()
    onCompleteChange.mockReset()
  })

  const show = (meta: HearingMeta, today: string, locale?: Locale) => {
    const fields: ReactElement = (
      <HearingDeadlineFields meta={meta} onReceivedChange={onReceivedChange} onCompleteChange={onCompleteChange} today={today} />
    )
    act(() =>
      root.render(
        locale === undefined ? (
          fields
        ) : (
          <I18nProvider locale={locale} storage={null}>
            {fields}
          </I18nProvider>
        ),
      ),
    )
  }

  const status = () => container.querySelector('[role="status"]')
  const dateInput = () => container.querySelector<HTMLInputElement>('input[type="date"]')!
  const checkbox = () => container.querySelector<HTMLInputElement>('input[type="checkbox"]')!
  const labels = () => [...container.querySelectorAll('label')].map((label) => label.textContent)

  // Eingang Mo., 07.12.2026: Fristende Mo., 14.12.2026
  const RECEIVED: HearingMeta = { hearingReceivedDate: '2026-12-07' }

  describe('auf Deutsch (ohne Sprachwahl)', () => {
    it('zeigt Felder, Hinweise und die Ampel wie bisher', () => {
      show(RECEIVED, '2026-12-07')

      expect(labels()).toEqual([
        'Unterrichtung eingegangen am',
        'Unterrichtung vollständigAlle erforderlichen Angaben und Unterlagen liegen vor. Ohne Haken läuft die Frist noch nicht.',
      ])
      expect(dateInput().title).toBe(
        'Tag, an dem der Arbeitgeber den Betriebsrat unterrichtet hat: Es beginnt die Wochenfrist für die Zustimmungsverweigerung (§ 99 Abs. 3 BetrVG).',
      )
      expect(status()?.querySelector('p.font-semibold')?.textContent).toBe('Fristablauf § 99 Abs. 3: Mo., 14.12.2026 · noch 7 Tage')
      expect(status()?.className).toContain('emerald')
      expect(countGermanFragments(container)).toBeGreaterThan(0)
    })

    it.each([
      ['2026-12-12', 'amber', 'noch 2 Tage'],
      ['2026-12-14', 'red', 'heute letzter Tag'],
      ['2026-12-16', 'red', 'abgelaufen vor 2 Tagen'],
    ])('färbt die Ampel am %s %s und nennt „%s“', (today, color, text) => {
      show(RECEIVED, today)

      expect(status()?.className).toContain(color)
      expect(status()?.textContent).toContain(text)
    })

    it('zeigt bei unvollständiger Unterrichtung „Frist angehalten“ in Blau', () => {
      show({ ...RECEIVED, hearingComplete: false }, '2026-12-20')

      expect(status()?.className).toContain('blue')
      expect(status()?.textContent).toContain('Frist angehalten: Unterrichtung unvollständig')
      expect(checkbox().checked).toBe(false)
    })

    it('zeigt ohne Eingang der Unterrichtung keine Ampel', () => {
      show({}, '2026-12-07')

      expect(status()).toBeNull()
      expect(checkbox().checked).toBe(true)
    })
  })

  describe.each(['en', 'fr'] as const)('bei Oberfläche in %s', (locale) => {
    const text = MESSAGES[locale].hearing
    const monday = formatDateWithWeekday('2026-12-14', locale)

    it('hat keinen deutschen Text mehr, in keinem Zustand der Frist', () => {
      const states: [HearingMeta, string][] = [
        [RECEIVED, '2026-12-07'],
        [RECEIVED, '2026-12-13'],
        [RECEIVED, '2026-12-14'],
        [RECEIVED, '2026-12-16'],
        [{ hearingReceivedDate: '2026-12-05' }, '2026-12-05'],
        [{ ...RECEIVED, hearingComplete: false }, '2026-12-20'],
        [{}, '2026-12-07'],
      ]
      for (const [meta, today] of states) {
        show(meta, today, locale)
        expectNoGerman(container, locale)
      }
    })

    it('beschriftet die Felder und erklärt den Tooltip in der Sprache', () => {
      show(RECEIVED, '2026-12-07', locale)

      expect(labels()).toEqual([text.fields.received, `${text.fields.complete}${text.fields.completeHint}`])
      expect(dateInput().title).toBe(text.fields.receivedTitle)
      expect(text.fields.receivedTitle).toContain('§ 99')
      expect(text.fields.receivedTitle).toContain('BetrVG')
    })

    it('zeigt die Ampel mit Fristende, verbleibenden Tagen und Hinweis in der Sprache', () => {
      show(RECEIVED, '2026-12-07', locale)

      const expected = hearingStatus(RECEIVED, '2026-12-07', locale)!
      expect(expected.headline).toContain(monday)
      expect(status()?.querySelector('p.font-semibold')?.textContent).toBe(expected.headline)
      expect(status()?.querySelector('p.text-xs')?.textContent).toBe(expected.detail)
      expect(status()?.className).toContain('emerald')
      expect(expected.headline).toContain(locale === 'en' ? 'Deadline expiry § 99 para. 3' : 'Expiration du délai § 99 al. 3')
      expect(expected.headline).toMatch(locale === 'en' ? /7 days left$/ : /encore 7 jours$/)
    })

    it('färbt die Ampel wie auf Deutsch: gelb, rot, blau', () => {
      show(RECEIVED, '2026-12-12', locale)
      expect(status()?.className).toContain('amber')
      show(RECEIVED, '2026-12-16', locale)
      expect(status()?.className).toContain('red')
      expect(status()?.textContent).toContain(locale === 'en' ? 'expired 2 days ago' : 'expiré il y a 2 jours')
      expect(status()?.textContent).toContain(locale === 'en' ? 'consent is deemed to have been given' : 'l’accord est réputé donné')
      show({ ...RECEIVED, hearingComplete: false }, '2026-12-20', locale)
      expect(status()?.className).toContain('blue')
      expect(status()?.textContent).toContain(text.status.suspendedHeadline)
    })

    it('bleibt bedienbar: Datum ändern und „vollständig“ umschalten melden den Wechsel', () => {
      show(RECEIVED, '2026-12-07', locale)

      // Das Feld ist gesteuert: Nach dem Ereignis zeigt es wieder den Wert der Sitzungsdaten, deshalb wird der neue Wert gleich gelesen.
      const entered: string[] = []
      onReceivedChange.mockImplementation((event: { target: { value: string } }) => entered.push(event.target.value))
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      act(() => {
        setValue.call(dateInput(), '2026-12-08')
        dateInput().dispatchEvent(new Event('input', { bubbles: true }))
      })
      expect(onReceivedChange).toHaveBeenCalledOnce()
      expect(entered).toEqual(['2026-12-08'])

      expect(checkbox().checked).toBe(true)
      act(() => checkbox().click())
      expect(onCompleteChange).toHaveBeenCalledOnce()
    })

    it('zeigt ohne Eingang der Unterrichtung keine Ampel', () => {
      show({}, '2026-12-07', locale)

      expect(status()).toBeNull()
      expect(labels()).toHaveLength(2)
    })
  })
})
