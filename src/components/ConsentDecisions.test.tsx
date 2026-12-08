// @vitest-environment jsdom
import { act, useState, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import type { BrDecision } from '../types.ts'
import { SECTION_99_REASONS } from '../utils/betrvg.ts'
import { DECISION_STATUS_LABELS, withDecision, type DecisionMap } from '../utils/decisions.ts'
import type { ConsentCase } from '../utils/meetingDocument.ts'
import { ConsentDecisions, type DecideHandler } from './ConsentDecisions.tsx'

/**
 * Beschlussfassung zu den § 99-Maßnahmen in drei Sprachen. Die Fälle sind neutral; ihre Texte (Maßnahme, Zustand davor und danach)
 * kommen aus der Beschlussvorlage und werden unverändert angezeigt.
 */

const caseOf = (number: number, label: string, measure: string, before: string, after: string): ConsentCase => ({
  number,
  key: `KEY${number}`,
  position: { id: `P00${number}`, description: label },
  label,
  location: 'FRA',
  jurisdiction: 'FRA',
  measure,
  before,
  after,
  reason: '',
  assessment: '',
})

const CASES = [
  caseOf(1, 'P003 Gamma (Role B)', 'Measure A', 'State A', 'State B'),
  caseOf(2, 'P004 Delta (Role C)', 'Measure B', 'State C', 'State D'),
]

describe('ConsentDecisions', () => {
  let container: HTMLDivElement
  let root: Root
  const onDecide = vi.fn<DecideHandler>()

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    onDecide.mockReset()
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  /** Hält die Beschlüsse wie die Anwendung: Jede Meldung ändert den Stand, den die Karte danach zeigt. */
  function Host({ initial = {} }: { initial?: DecisionMap }) {
    const [decisions, setDecisions] = useState<DecisionMap>(initial)
    const decide: DecideHandler = (key, decision, coalesceKey) => {
      onDecide(key, decision, coalesceKey)
      setDecisions((current) => withDecision(current, key, decision))
    }
    return <ConsentDecisions cases={CASES} decisions={decisions} onDecide={decide} />
  }

  const show = (initial?: DecisionMap, locale?: Locale) => {
    const ui: ReactElement = <Host initial={initial} />
    act(() =>
      root.render(
        locale === undefined ? (
          ui
        ) : (
          <I18nProvider locale={locale} storage={null}>
            {ui}
          </I18nProvider>
        ),
      ),
    )
  }

  const open = () => {
    act(() => {
      const details = container.querySelector('details')!
      details.open = true
      details.dispatchEvent(new Event('toggle'))
    })
  }
  const summary = () => container.querySelector('summary')?.textContent
  const selects = () => [...container.querySelectorAll('select')]
  const optionsOf = (select: HTMLSelectElement) => [...select.options].map((option) => option.textContent)
  const choose = (select: HTMLSelectElement, value: BrDecision['status']) => {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(select, value)
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }
  const type = (input: HTMLInputElement, value: string) => {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const reasonLabels = () => [...container.querySelectorAll('fieldset label')].map((label) => label.textContent)
  const reasonBoxes = () => [...container.querySelectorAll<HTMLInputElement>('fieldset input[type="checkbox"]')]
  const fieldLabels = () => [...container.querySelectorAll('label > span')].map((span) => span.textContent)

  it('bleibt ohne § 99-Maßnahmen unsichtbar', () => {
    act(() => root.render(<ConsentDecisions cases={[]} decisions={{}} onDecide={onDecide} />))
    expect(container.innerHTML).toBe('')
  })

  it('hält die deutschen Texte gleich denen der Beschlussvorlage (Gründe nach § 99 Abs. 2, Stände des Beschlusses)', () => {
    const { reasons, status } = MESSAGES.de.summary.consent
    expect(Object.fromEntries(SECTION_99_REASONS.map((reason) => [reason.no, reason.text]))).toEqual(reasons)
    expect(status).toEqual(DECISION_STATUS_LABELS)
    for (const locale of ['en', 'fr'] as const) {
      expect(Object.keys(MESSAGES[locale].summary.consent.reasons)).toEqual(SECTION_99_REASONS.map((reason) => String(reason.no)))
    }
  })

  describe('auf Deutsch (ohne Sprachwahl)', () => {
    it('zeigt die Karte zugeklappt mit Zähler und klappt Hinweis und Fälle erst beim Öffnen auf', () => {
      show()

      expect(summary()).toBe('Beschlussfassung (§ 99 BetrVG): 2 Maßnahmenalle offen')
      expect(container.querySelector('ul')).toBeNull()

      open()
      expect(container.querySelector('p.mb-2')?.textContent).toBe(
        'Festgehaltene Beschlüsse füllen die Beschlussvorlage (Word, Markdown, Outlook) vor. Ein Beschluss gilt für die Maßnahme und die betroffene Person; er ersetzt nicht die Beschlussfassung im Gremium.',
      )
      expect([...container.querySelectorAll('li > div p:first-child')].map((line) => line.textContent)).toEqual([
        'Fall 1 P003 Gamma (Role B)',
        'Fall 2 P004 Delta (Role C)',
      ])
      expect(container.textContent).toContain('Measure A: State A → State B')
      expect(selects().map((select) => select.getAttribute('aria-label'))).toEqual([
        'Beschluss zu Fall 1: P003 Gamma (Role B)',
        'Beschluss zu Fall 2: P004 Delta (Role C)',
      ])
      expect(optionsOf(selects()[0])).toEqual(['Offen', 'Zugestimmt', 'Verweigert', 'Vertagt / Fristverlängerung'])
      expect(countGermanFragments(container)).toBeGreaterThan(0)
    })

    it('erfasst Verweigerung mit Gründen, Vertagung mit Frist und Zustimmung mit Anmerkung', () => {
      show()
      open()

      choose(selects()[0], 'rejected')
      expect(onDecide).toHaveBeenLastCalledWith('KEY1', { status: 'rejected' }, undefined)
      expect(container.querySelector('legend')?.textContent).toBe('Verweigerungsgründe (§ 99 Abs. 2 BetrVG)')
      expect(reasonLabels()).toEqual(SECTION_99_REASONS.map((reason) => `Nr. ${reason.no}: ${reason.text}`))
      expect(fieldLabels()).toContain('Begründung (optional)')

      act(() => reasonBoxes()[4].click())
      expect(onDecide).toHaveBeenLastCalledWith('KEY1', { status: 'rejected', reasonNos: [5] }, 'KEY1:reasons')
      expect(reasonBoxes().map((box) => box.checked)).toEqual([false, false, false, false, true, false])

      choose(selects()[1], 'postponed')
      expect(fieldLabels()).toContain('Frist bis (Fristverlängerung / nachgeforderte Unterlagen)')
      expect(fieldLabels()).toContain('Anmerkung (optional)')
      type(container.querySelector<HTMLInputElement>('input[type="date"]')!, '2026-12-20')
      expect(onDecide).toHaveBeenLastCalledWith('KEY2', { status: 'postponed', extensionUntil: '2026-12-20' }, 'KEY2:until')

      expect(summary()).toBe('Beschlussfassung (§ 99 BetrVG): 2 Maßnahmen2 von 2 entschieden1 verweigert1 vertagt')

      choose(selects()[0], 'approved')
      expect(summary()).toContain('1 zugestimmt')
      expect(container.querySelector('fieldset')).toBeNull()
    })
  })

  describe.each([
    {
      locale: 'en' as const,
      summary: 'Decisions (§ 99 BetrVG): 2 measuresall open',
      intro:
        'Recorded decisions pre-fill the resolution template (Word, Markdown, Outlook). A decision applies to the measure and the person concerned; it does not replace the resolution of the works council as a body.',
      caseLines: ['Case 1 P003 Gamma (Role B)', 'Case 2 P004 Delta (Role C)'],
      aria: 'Decision on case 1: P003 Gamma (Role B)',
      options: ['Open', 'Consent given', 'Consent refused', 'Deferred / deadline extension'],
      legend: 'Reasons for refusal (§ 99 para. 2 BetrVG)',
      firstReason: 'No. 1: Breach of a statute, ordinance, accident prevention regulation, collective agreement, works agreement (Betriebsvereinbarung), court decision or official order',
      lastReason: 'No. 6: Concern that the peace in the establishment (Betriebsfrieden) will be disturbed by unlawful conduct or a gross breach of the principles of § 75 para. 1 BetrVG',
      fields: ['Justification (optional)', 'Deadline until (extension of deadline / documents requested)', 'Comment (optional)'],
      decided: 'Decisions (§ 99 BetrVG): 2 measures2 of 2 decided1 refused1 deferred',
      approved: '1 consented',
    },
    {
      locale: 'fr' as const,
      summary: 'Décisions (§ 99 BetrVG)\u00A0: 2 mesurestoutes ouvertes',
      intro:
        'Les décisions enregistrées préremplissent le modèle de décision (Word, Markdown, Outlook). Une décision vaut pour la mesure et la personne concernée\u00A0; elle ne remplace pas la délibération de l’instance elle-même.',
      caseLines: ['Cas 1 P003 Gamma (Role B)', 'Cas 2 P004 Delta (Role C)'],
      aria: 'Décision sur le cas 1\u00A0: P003 Gamma (Role B)',
      options: ['Ouvert', 'Accord donné', 'Accord refusé', 'Reporté / prolongation du délai'],
      legend: 'Motifs de refus (§ 99 al. 2 BetrVG)',
      firstReason: 'N°\u00A01\u00A0: Violation d’une loi, d’un règlement, d’une prescription de prévention des accidents, d’une convention collective, d’un accord d’entreprise (Betriebsvereinbarung), d’une décision de justice ou d’une injonction administrative',
      lastReason: 'N°\u00A06\u00A0: Crainte d’un trouble à la paix sociale au sein de l’établissement (Betriebsfrieden) par un comportement contraire à la loi ou une violation grave des principes du § 75 al. 1 BetrVG',
      fields: ['Justification (facultatif)', 'Délai jusqu’au (prolongation du délai / documents demandés)', 'Commentaire (facultatif)'],
      decided: 'Décisions (§ 99 BetrVG)\u00A0: 2 mesures2 sur 2 décidées1 refus1 report',
      approved: '1 accord',
    },
  ])('bei Oberfläche in $locale', (expected) => {
    const { locale } = expected

    it('schreibt Kopfzeile, Hinweis, Fälle und Auswahl in der Sprache, ohne deutschen Text', () => {
      show(undefined, locale)
      expect(summary()).toBe(expected.summary)
      expectNoGerman(container, locale)

      open()
      expect(container.querySelector('p.mb-2')?.textContent).toBe(expected.intro)
      expect([...container.querySelectorAll('li > div p:first-child')].map((line) => line.textContent)).toEqual(expected.caseLines)
      expect(selects()[0].getAttribute('aria-label')).toBe(expected.aria)
      expect(optionsOf(selects()[0])).toEqual(expected.options)
      expectNoGerman(container, locale)
    })

    it('nennt die sechs Gründe nach § 99 Abs. 2 mit ihrer Nummer in der Sprache', () => {
      show({ KEY1: { status: 'rejected', reasonNos: [2] } }, locale)
      open()

      expect(container.querySelector('legend')?.textContent).toBe(expected.legend)
      const labels = reasonLabels()
      expect(labels).toHaveLength(6)
      expect(labels[0]).toBe(expected.firstReason)
      expect(labels[5]).toBe(expected.lastReason)
      expect(labels[1]).toContain('§ 95 BetrVG')
      expect(labels[4]).toContain('§ 93 BetrVG')
      expect(reasonBoxes().map((box) => box.checked)).toEqual([false, true, false, false, false, false])
      expect(fieldLabels()).toContain(expected.fields[0])
      expectNoGerman(container, locale)
    })

    it('bleibt bedienbar: Beschluss wählen, Gründe abhaken, Frist und Anmerkung erfassen', () => {
      show(undefined, locale)
      open()

      choose(selects()[0], 'rejected')
      act(() => reasonBoxes()[4].click())
      expect(onDecide).toHaveBeenLastCalledWith('KEY1', { status: 'rejected', reasonNos: [5] }, 'KEY1:reasons')

      choose(selects()[1], 'postponed')
      expect(fieldLabels()).toContain(expected.fields[1])
      expect(fieldLabels()).toContain(expected.fields[2])
      type(container.querySelector<HTMLInputElement>('input[type="date"]')!, '2026-12-20')
      expect(onDecide).toHaveBeenLastCalledWith('KEY2', { status: 'postponed', extensionUntil: '2026-12-20' }, 'KEY2:until')

      expect(summary()).toBe(expected.decided)
      expectNoGerman(container, locale)

      choose(selects()[0], 'approved')
      expect(summary()).toContain(expected.approved)
      expectNoGerman(container, locale)
    })
  })
})
