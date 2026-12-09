// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Locale } from '../i18n/locale.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { computeTsaOverview, tsaWarning, type TsaOverview } from '../utils/tsa.ts'
import { bilateralInput, block, cockpitFixture } from './cockpitFixtures.ts'
import { button, click, setupDom, textOf } from './cockpitTestKit.tsx'
import { TsaPanel } from './TsaPanel.tsx'

/** TSA-Lebenszyklus in Deutsch, Englisch und Französisch. */

const overviewFor = (locale: Locale, today?: string, meta?: { transferDate?: string }) =>
  cockpitFixture(locale, { today, meta }).reconciliation.tsa

const rowsOf = (scope: Element) => [...scope.querySelectorAll('tbody tr')].map((row) => [...row.children].map((cell) => textOf(cell)))

const tilesOf = (scope: Element) =>
  [...scope.querySelectorAll('dt')].map((term) => {
    const parts = [textOf(term)]
    for (let next = term.nextElementSibling; next?.tagName === 'DD'; next = next.nextElementSibling) parts.push(textOf(next))
    return parts.join(' | ')
  })

describe('TsaPanel', () => {
  const dom = setupDom()
  const statusChip = () => textOf(dom.container.querySelector('span.rounded-full'))
  const phases = () => [...dom.container.querySelectorAll('ol > li')]
  const warningBox = () => dom.container.querySelector<HTMLElement>('.border-amber-400')!

  describe('Deutsch (ohne Provider)', () => {
    it('zeigt das laufende TSA: Stand, Kennzahlen, Phasen mit Marke „heute“, Verlauf und Funktionsblöcke', () => {
      dom.show(<TsaPanel tsa={overviewFor('de')} onShowTom={vi.fn()} />)

      expect(statusChip()).toBe('Läuft: Monat 2 von 36')
      expect(tilesOf(dom.container)).toEqual([
        'Heute gebunden | 3,5 von 3,5 FTE',
        'Längste Laufzeit | 36 Monate',
        'FTE-Monate | 90,0 | Summe aus FTE × Monaten: Kostenindikator des TSA',
        'Stranded Capacity | 3,5 FTE | Kapazität ohne Folgegeschäft, sobald das TSA ausgelaufen ist',
      ])
      const bar = dom.container.querySelector('[role="progressbar"]')!
      expect(bar.getAttribute('aria-valuenow')).toBe('2')
      expect(bar.getAttribute('aria-valuemax')).toBe('36')
      expect(bar.getAttribute('aria-valuetext')).toBe('Monat 2 von 36')
      expect((bar.lastElementChild as HTMLElement).style.left).toBe('4.17%')

      expect(phases().map((item) => item.getAttribute('aria-current'))).toEqual(['step', null])
      expect(phases().map((item) => textOf(item.querySelector('p:last-child')))).toEqual([
        'Day 1 bis Monat 36: 3,5 FTE sind in der Bank SE gebunden',
        'Ab Monat 37: 3,5 FTE ohne Folgegeschäft (Stranded Capacity)',
      ])
      expect(textOf(phases()[0].querySelector('p'))).toBe('Phase 1: TSA läuftaktuelle Phase')

      const [timeline, rows] = [...dom.container.querySelectorAll('table')]
      expect(rowsOf(timeline)).toEqual([
        ['1', '3,5', '0,0'],
        ['13', '2,0', '1,5'],
        ['37', '0,0', '3,5'],
      ])
      expect([...timeline.querySelectorAll('tbody tr')].map((row) => row.getAttribute('aria-current'))).toEqual(['true', null, null])
      expect(rowsOf(rows)).toEqual([
        ['Block 1Unit A', '1,5', '12', '18,0', '13'],
        ['Block 2Unit A', '2,0', '36', '72,0', '37'],
      ])
      expect(countGermanFragments(dom.container)).toBeGreaterThan(0)
    })

    it('zeigt die Auslaufwarnung der Utils im vorgeschriebenen Wortlaut', () => {
      const tsa = overviewFor('de')
      dom.show(<TsaPanel tsa={tsa} />)

      expect(textOf(warningBox().querySelector('p'))).toBe(tsaWarning(tsa))
      expect(textOf(warningBox().querySelector('p'))).toMatch(
        /^TSA-Auslaufwarnung: Nach 12 Monaten entfällt der TSA-Bedarf von 1,5 FTE in Unit A; nach 36 Monaten entfällt der TSA-Bedarf von 2,0 FTE in Unit A\. Frühzeitige Qualifizierungs- und Re-Allokationsvereinbarung im Sozialplan \(§ 112 BetrVG\) verhandeln!$/,
      )
    })

    it('zeigt nach dem Ende des TSA Phase 2 als aktuelle Phase und keine gebundene Kapazität mehr', () => {
      dom.show(<TsaPanel tsa={overviewFor('de', '2030-03-01')} />)

      expect(statusChip()).toBe('Beendet')
      expect(phases().map((item) => item.getAttribute('aria-current'))).toEqual([null, 'step'])
      expect(tilesOf(dom.container)[0]).toBe('Heute gebunden | 0,0 von 3,5 FTE')
      expect((dom.container.querySelector('[role="progressbar"]')!.lastElementChild as HTMLElement).style.left).toBe('87.5%')
    })

    it('kennt ohne Stichtag keinen Monatszähler: kein Fortschrittsbalken, aber ein Hinweis', () => {
      dom.show(<TsaPanel tsa={overviewFor('de', undefined, {})} />)

      expect(statusChip()).toBe('Nicht terminiert')
      expect(dom.container.querySelector('[role="progressbar"]')).toBeNull()
      expect(dom.container.textContent).toContain('Ohne Stichtag gibt es keinen Monatszähler')
      expect(phases().map((item) => item.getAttribute('aria-current'))).toEqual(['step', null])
    })

    it('nennt vor dem Stichtag den Stand „Geplant“ ohne laufenden Monat', () => {
      dom.show(<TsaPanel tsa={overviewFor('de', '2026-12-01')} />)

      expect(statusChip()).toBe('Geplant')
      expect(dom.container.querySelector('[role="progressbar"]')).toBeNull()
    })

    it('verweist ohne TSA auf den TOM-Designer und zeigt keine Kennzahlen', () => {
      const onShowTom = vi.fn()
      dom.show(<TsaPanel tsa={computeTsaOverview([])} onShowTom={onShowTom} />)

      expect(dom.container.querySelectorAll('dt')).toHaveLength(0)
      expect(dom.container.textContent).toContain('Kein TSA erfasst.')
      click(button(dom.container, 'Im TOM-Designer bearbeiten'))
      expect(onShowTom).toHaveBeenCalledOnce()
    })

    it('begrenzt die Tabelle der Funktionsblöcke auf 25 Zeilen', () => {
      const tom = Array.from({ length: 30 }, (_, index) => block(`CAP${String(index + 1).padStart(2, '0')}`, { tsaFte: 1 }))
      const tsa: TsaOverview = computeTsaOverview(tom, { transferDate: '2027-01-01', today: '2027-02-09' })
      dom.show(<TsaPanel tsa={tsa} />)

      expect(rowsOf(dom.container.querySelectorAll('table')[1])).toHaveLength(25)
      click(button(dom.container, 'Alle 30 anzeigen'))
      expect(rowsOf(dom.container.querySelectorAll('table')[1])).toHaveLength(30)
    })
  })

  describe('Kopieren der Auslaufwarnung', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    })
    afterEach(() => {
      vi.useRealTimers()
      Reflect.deleteProperty(navigator, 'clipboard')
      Reflect.deleteProperty(document, 'execCommand')
    })
    const copyStatus = () => textOf(warningBox().querySelector('[role="status"]'))

    it('kopiert den Wortlaut in die Zwischenablage, meldet „Kopiert“ und blendet die Meldung nach 2,5 s wieder aus', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined)
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
      const tsa = overviewFor('de')
      dom.show(<TsaPanel tsa={tsa} />)

      expect(copyStatus()).toBe('')
      await act(async () => {
        button(warningBox(), 'Warnung kopieren').click()
      })
      expect(writeText).toHaveBeenCalledExactlyOnceWith(tsaWarning(tsa))
      expect(copyStatus()).toBe('Kopiert')

      act(() => void vi.advanceTimersByTime(2500))
      expect(copyStatus()).toBe('')
    })

    it('meldet, wenn weder die Zwischenablage noch der Rückfall kopieren kann', async () => {
      document.execCommand = vi.fn(() => false)
      dom.show(<TsaPanel tsa={overviewFor('de')} />)

      await act(async () => {
        button(warningBox(), 'Warnung kopieren').click()
      })
      expect(copyStatus()).toBe('Kopieren nicht möglich')
    })
  })

  describe.each([
    {
      locale: 'en' as const,
      status: 'Running: month 2 of 36',
      tiles: ['Tied up today | 3.5 of 3.5 FTE', 'Longest term | 36 months'],
      phase: 'Day 1 to month 36: 3.5 FTE are tied up at Bank SE',
      copy: 'Copy warning',
    },
    {
      locale: 'fr' as const,
      status: 'En cours\u00A0: mois 2 sur 36',
      tiles: ['Mobilisés aujourd’hui | 3,5 sur 3,5 ETP', 'Durée la plus longue | 36 mois'],
      phase: 'Jour 1 jusqu’au mois 36\u00A0: 3,5 ETP sont mobilisés chez Bank SE',
      copy: 'Copier l’avertissement',
    },
  ])('in $locale', ({ locale, status, tiles, phase, copy }) => {
    it('übersetzt Stand, Kennzahlen, Phasen, Tabellen und Warnung ohne deutschen Text', () => {
      dom.show(<TsaPanel tsa={overviewFor(locale)} onShowTom={vi.fn()} />, locale)

      expect(statusChip()).toBe(status)
      expect(tilesOf(dom.container).slice(0, 2)).toEqual(tiles)
      expect(textOf(phases()[0].querySelector('p:last-child'))).toBe(phase)
      expect(button(warningBox(), copy)).toBeDefined()
      expectNoGerman(dom.container, locale)
    })

    it('übersetzt auch die Stände ohne Stichtag und ohne TSA', () => {
      dom.show(<TsaPanel tsa={overviewFor(locale, undefined, {})} />, locale)
      expectNoGerman(dom.container, locale)

      dom.show(<TsaPanel tsa={computeTsaOverview(bilateralInput().bank.tom.slice(2))} onShowTom={vi.fn()} />, locale)
      expectNoGerman(dom.container, locale)
    })
  })
})
