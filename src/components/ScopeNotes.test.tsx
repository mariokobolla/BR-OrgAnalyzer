// @vitest-environment jsdom
import { act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import type { XmlScope } from '../utils/xmlSerialization.ts'
import { FocusNote, PartialNote, type ExportScope } from './ScopeNotes.tsx'

/** Hinweise zu Fokus und Teilstand in drei Sprachen; die Wurzel des Fokus („Role B“) und die Abteilung sind Eingaben und neutral. */

describe('ScopeNotes', () => {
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

  const render = (ui: ReactElement, locale?: Locale) =>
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

  describe('FocusNote', () => {
    const onExportScopeChange = vi.fn()
    const onClear = vi.fn()

    beforeEach(() => {
      onExportScopeChange.mockReset()
      onClear.mockReset()
    })

    const show = (subject: 'org' | 'tom', exportScope: ExportScope, locale?: Locale) =>
      render(
        <FocusNote
          label="P002 Role B"
          subject={subject}
          exportScope={exportScope}
          onExportScopeChange={onExportScopeChange}
          onClear={onClear}
        />,
        locale,
      )

    const labels = () => [...container.querySelectorAll('label')].map((label) => label.textContent)
    const radio = (index: number) => container.querySelectorAll<HTMLInputElement>('input[type="radio"]')[index]
    const note = () => container.querySelector('p.basis-full')

    it('schreibt auf Deutsch Hinweis, Umfang der Exporte und Knöpfe wie bisher', () => {
      show('org', 'full')

      expect(container.querySelector('section')?.getAttribute('aria-label')).toBe('Fokus aktiv')
      expect(container.querySelector('p')?.textContent).toBe(
        'Fokus auf „P002 Role B“. Die Bäume zeigen nur diesen Teilbaum. Live-Erkennung, Prüfpunkte und der Schwellenwert (§ 111 BetrVG) beziehen sich weiterhin auf die gesamte Organisation.',
      )
      expect(container.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe('Umfang der Exporte')
      expect(container.querySelector('[role="radiogroup"] span')?.textContent).toBe('Exporte enthalten:')
      expect(labels()).toEqual(['Gesamtstand', 'Fokus-Ausschnitt'])
      expect(container.querySelector('button')?.textContent).toBe('Fokus aufheben')
      expect(note()).toBeNull()
      expect(countGermanFragments(container)).toBeGreaterThan(0)

      show('tom', 'focus')
      expect(container.querySelector('p')?.textContent).toBe(
        'Fokus auf „P002 Role B“. Das TOM und die FTE-Bilanz gelten weiterhin für die gesamte Organisation, nicht nur für den Teilbaum.',
      )
      expect(note()?.textContent).toBe(
        'Im Ausschnitt gelten Prüfpunkte und Schwellenwerte nur für den Teilbaum; Titel und Dateiname tragen den Zusatz „Ausschnitt“. ' +
          'Als XML entsteht ein Teilstand, den „Teil-XML zusammenführen“ wieder in den Gesamtstand führt. ' +
          'Das Speichern eines Ausschnitts gilt nicht als Sicherung des Gesamtstands.',
      )
    })

    describe.each([
      {
        locale: 'en' as const,
        region: 'Focus active',
        org: 'Focus on “P002 Role B”. The trees show only this sub-tree. Live detection, review items and the threshold (§ 111 BetrVG) still refer to the entire organisation.',
        tom: 'Focus on “P002 Role B”. The TOM and the FTE balance still apply to the entire organisation, not just the sub-tree.',
        scopeLabel: 'Scope of the exports',
        contain: 'Exports contain:',
        options: ['Complete state', 'Focus excerpt'],
        clear: 'Clear focus',
        note:
          'In the excerpt, review items and thresholds apply only to the sub-tree; the title and file name carry the suffix “Ausschnitt” (excerpt). ' +
          'As XML, this creates a partial state that “Merge partial XML” returns to the complete state. ' +
          'Saving an excerpt does not count as a backup of the complete state.',
      },
      {
        locale: 'fr' as const,
        region: 'Ciblage actif',
        org: 'Ciblage sur «\u00A0P002 Role B\u00A0». Les arbres n’affichent que ce sous-arbre. La détection en direct, les points de contrôle et le seuil (§ 111 BetrVG) continuent de porter sur l’ensemble de l’organisation.',
        tom: 'Ciblage sur «\u00A0P002 Role B\u00A0». Le TOM et le bilan en ETP continuent de s’appliquer à l’ensemble de l’organisation, et pas seulement au sous-arbre.',
        scopeLabel: 'Périmètre des exports',
        contain: 'Les exports contiennent\u00A0:',
        options: ['État complet', 'Extrait ciblé'],
        clear: 'Annuler le ciblage',
        note:
          'Dans l’extrait, les points de contrôle et les seuils ne valent que pour le sous-arbre\u00A0; le titre et le nom du fichier portent le suffixe «\u00A0Ausschnitt\u00A0» (extrait). ' +
          'Au format XML, il en résulte un état partiel que «\u00A0Fusionner des XML partiels\u00A0» ramène à l’état complet. ' +
          'L’enregistrement d’un extrait ne vaut pas sauvegarde de l’état complet.',
      },
    ])('bei Oberfläche in $locale', ({ locale, region, org, tom, scopeLabel, contain, options, clear, note: excerptNote }) => {
      it('schreibt Hinweis, Umfang der Exporte, Auswahl und Knopf in der Sprache, ohne deutschen Text', () => {
        show('org', 'full', locale)
        expect(container.querySelector('section')?.getAttribute('aria-label')).toBe(region)
        expect(container.querySelector('p')?.textContent).toBe(org)
        expect(container.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe(scopeLabel)
        expect(container.querySelector('[role="radiogroup"] span')?.textContent).toBe(contain)
        expect(labels()).toEqual(options)
        expect(container.querySelector('button')?.textContent).toBe(clear)
        expect(note()).toBeNull()
        expectNoGerman(container, locale)

        show('tom', 'focus', locale)
        expect(container.querySelector('p')?.textContent).toBe(tom)
        expect(note()?.textContent).toBe(excerptNote)
        expectNoGerman(container, locale)
      })

      it('bleibt bedienbar: Auswahl des Umfangs und Aufheben des Fokus', () => {
        show('org', 'full', locale)
        expect(radio(0).checked).toBe(true)
        expect(radio(1).checked).toBe(false)

        act(() => radio(1).click())
        expect(onExportScopeChange).toHaveBeenCalledExactlyOnceWith('focus')

        act(() => container.querySelector('button')!.click())
        expect(onClear).toHaveBeenCalledOnce()
      })
    })

    it('meldet auf Deutsch dieselben Wechsel', () => {
      show('org', 'focus')
      expect(radio(1).checked).toBe(true)

      act(() => radio(0).click())
      expect(onExportScopeChange).toHaveBeenCalledExactlyOnceWith('full')
    })
  })

  describe('PartialNote', () => {
    const show = (scope: XmlScope, locale?: Locale) => render(<PartialNote scope={scope} />, locale)
    const heading = () => container.querySelector('strong')?.textContent

    it('nennt auf Deutsch Wurzel und Abteilung des Teilstands', () => {
      show({ type: 'partial', rootId: 'P002', department: 'Dept X' })

      expect(container.querySelector('section')?.getAttribute('aria-label')).toBe('Teilstand geöffnet')
      expect(heading()).toBe('Teilstand geöffnet (Wurzel P002, Dept X).')
      expect(container.querySelector('p')?.textContent).toBe(
        'Teilstand geöffnet (Wurzel P002, Dept X). Der Datenstand enthält nur diesen Teilbaum: Prüfpunkte und Schwellenwerte (§ 111 BetrVG) gelten nur für den Ausschnitt, ' +
          'nicht für die gesamte Organisation. „XML speichern“ behält den Umfang; in den Gesamtstand führt ihn „Teil-XML zusammenführen“ zurück.',
      )
      expect(countGermanFragments(container)).toBeGreaterThan(0)

      show({ type: 'partial', rootId: 'P002' })
      expect(heading()).toBe('Teilstand geöffnet (Wurzel P002).')
      show({ type: 'partial', department: 'Dept X' })
      expect(heading()).toBe('Teilstand geöffnet (Dept X).')
      show({ type: 'partial' })
      expect(heading()).toBe('Teilstand geöffnet.')
    })

    describe.each([
      {
        locale: 'en' as const,
        region: 'Partial state open',
        headings: ['Partial state open (root P002, Dept X).', 'Partial state open (root P002).', 'Partial state open (Dept X).', 'Partial state open.'],
        text: 'The data set contains only this sub-tree: review items and thresholds (§ 111 BetrVG) apply only to the excerpt, not to the entire organisation. “Save XML” keeps the scope; “Merge partial XML” returns it to the complete state.',
      },
      {
        locale: 'fr' as const,
        region: 'État partiel ouvert',
        headings: ['État partiel ouvert (racine P002, Dept X).', 'État partiel ouvert (racine P002).', 'État partiel ouvert (Dept X).', 'État partiel ouvert.'],
        text: 'Le jeu de données ne contient que ce sous-arbre\u00A0: les points de contrôle et les seuils (§ 111 BetrVG) ne valent que pour l’extrait, et non pour l’ensemble de l’organisation. «\u00A0Enregistrer en XML\u00A0» conserve le périmètre\u00A0; «\u00A0Fusionner des XML partiels\u00A0» le ramène à l’état complet.',
      },
    ])('bei Oberfläche in $locale', ({ locale, region, headings, text }) => {
      it('schreibt den Hinweis in der Sprache, ohne deutschen Text', () => {
        const scopes: XmlScope[] = [
          { type: 'partial', rootId: 'P002', department: 'Dept X' },
          { type: 'partial', rootId: 'P002' },
          { type: 'partial', department: 'Dept X' },
          { type: 'partial' },
        ]
        scopes.forEach((scope, index) => {
          show(scope, locale)
          expect(container.querySelector('section')?.getAttribute('aria-label')).toBe(region)
          expect(heading()).toBe(headings[index])
          expect(container.querySelector('p')?.textContent).toBe(`${headings[index]} ${text}`)
          expectNoGerman(container, locale)
        })
      })
    })
  })
})
