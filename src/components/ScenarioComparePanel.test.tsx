// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { PLAN_A, PLAN_B, button, click, comparerFor, enter, field, setupDom, textOf } from './scenarioTestKit.tsx'
import { ScenarioComparePanel, type ScenarioComparePanelProps } from './ScenarioComparePanel.tsx'

/**
 * Szenario-Vergleich in Deutsch, Englisch und Französisch. Die Daten sind neutral („Plan A“, „Block A“, „Unit A“); der
 * Vergleich entsteht wie in der Anwendung mit `compareScenarios` (IST für die Köpfe, Sprache der Oberfläche für die Sätze).
 */

const SCENARIOS = [PLAN_A, PLAN_B]

function propsFor(locale: Locale, patch: Partial<ScenarioComparePanelProps> = {}): ScenarioComparePanelProps {
  return {
    scenarios: SCENARIOS,
    activeScenarioId: PLAN_A.id,
    compare: comparerFor(SCENARIOS, PLAN_A.id, locale),
    ...patch,
  }
}

describe('ScenarioComparePanel', () => {
  const dom = setupDom()
  const select = (label: string) => field<HTMLSelectElement>(dom.container, label)
  const table = (caption: string) => {
    const found = [...dom.container.querySelectorAll('table')].find((element) => textOf(element.querySelector('caption')) === caption)
    if (!found) throw new Error(`Keine Tabelle „${caption}“`)
    return found
  }
  /** Zeilen einer Tabelle als Texte ihrer Zellen */
  const rows = (caption: string) => [...table(caption).querySelectorAll('tbody tr')].map((row) => [...row.children].map((cell) => textOf(cell)))
  const rowOf = (caption: string, label: string) => rows(caption).find((row) => row[0].startsWith(label))
  const list = (title: string) => {
    const heading = [...dom.container.querySelectorAll('h4')].find((element) => textOf(element) === title)
    return heading?.closest<HTMLElement>('.space-y-1\\.5')
  }
  const paragraphs = (element: Element | null | undefined) => [...(element?.children ?? [])].filter((child) => child.tagName === 'P')

  describe('Deutsch (ohne Provider)', () => {
    const text = MESSAGES.de.scenarioUi.compare

    it('wählt A und B vor (A = aktives Szenario) und stellt die Zusammenfassung des Vergleichs voran', () => {
      const props = propsFor('de')
      dom.show(<ScenarioComparePanel {...props} />)

      expect(select(text.scenarioA).value).toBe(PLAN_A.id)
      expect(select(text.scenarioB).value).toBe(PLAN_B.id)
      expect([...select(text.scenarioA).options].map((option) => option.textContent)).toEqual(['Plan A (Management)', 'Plan B (Betriebsrat)'])
      const summary = [...list(text.summary.title)!.querySelectorAll('li')].map((item) => item.textContent)
      expect(summary).toEqual(props.compare(PLAN_A.id, PLAN_B.id)!.summary)
      expect(summary[0]).toBe('„Plan B“ weicht von „Plan A“ in 3 von 4 Funktionsblöcken ab.')
      expect(countGermanFragments(dom.container)).toBeGreaterThan(0)
    })

    it('zeigt die Kennzahlen mit A, B und der Differenz B − A in der Einheit der Kennzahl', () => {
      dom.show(<ScenarioComparePanel {...propsFor('de')} />)
      const kpi = (label: string) => rowOf(text.kpis.caption, label)

      expect([...table(text.kpis.caption).querySelectorAll('thead th')].map((cell) => textOf(cell))).toEqual([
        'Kennzahl',
        'Szenario A Plan A',
        'Szenario B Plan B',
        'Differenz (B − A)',
      ])
      expect(kpi('IST-Volumen')).toEqual(['IST-Volumen', '9,0', '7,0', '−2,0'])
      expect(kpi('Verbleib Bank SE')).toEqual(['Verbleib Bank SE', '5,0', '6,0', '+1,0'])
      expect(kpi('TSA-Kapazität')).toEqual(['TSA-Kapazität', '0,0', '1,0', '+1,0'])
      expect(kpi('Übergang § 613a BGB')).toEqual(['Übergang § 613a BGB', '3,0', '0,0', '−3,0'])
      expect(kpi('Stellenvolumen Bank SE am Tag 1')).toEqual(['Stellenvolumen Bank SE am Tag 1', '5,5', '8,5', '+3,0'])
      expect(kpi('TSA-Umfang')).toEqual(['TSA-Umfang (FTE-Monate, Kostenindikator)', '0,0', '24,0', '+24,0'])
      // Die Standard-Laufzeit ist ein Parameter und steht als Anzahl neben dem TSA-Umfang.
      expect(kpi('Standard-Laufzeit')).toEqual(['Standard-Laufzeit des TSA (Monate)', '36', '24', '−12'])
      expect(kpi('Funktionen unter dem Mindestbedarf')).toEqual(['Funktionen unter dem Mindestbedarf', '0', '0', '0'])
      // Quoten stehen als Prozent, ihre Differenz in Prozentpunkten der angezeigten Werte.
      expect(kpi('Übergangsquote')).toEqual(['Übergangsquote', '33 %', '0 %', '−33 Prozentpunkte'])
      expect(kpi('Ziel-Übergangsquote')).toEqual(['Ziel-Übergangsquote', '35 %', '20 %', '−15 Prozentpunkte'])
      expect(kpi('Abweichung')).toEqual(['Abweichung von der Ziel-Übergangsquote', '−2 %', '−20 %', '−18 Prozentpunkte'])

      // Unveränderte Kennzahlen sind nicht hervorgehoben, geänderte schon.
      const changed = [...table(text.kpis.caption).querySelectorAll('tbody tr')].map((row) => [textOf(row.firstElementChild), row.getAttribute('data-changed')])
      expect(changed).toContainEqual(['IST-Volumen', 'true'])
      expect(changed).toContainEqual(['Funktionen unter dem Mindestbedarf', 'false'])
    })

    it('zeigt die Köpfe als Anhaltswerte, nur wenn der Vergleich mit dem IST gerechnet wurde', () => {
      dom.show(<ScenarioComparePanel {...propsFor('de')} />)

      expect(rows(text.heads.caption)).toEqual([
        ['Köpfe im IST', '9', '7', '−2'],
        ['Köpfe im Abbau (Schätzung)', '1', '0', '−1'],
        ['Köpfe im Übergang (Schätzung)', '3', '0', '−3'],
      ])
      expect(textOf(list(text.heads.title)!.querySelector('p'))).toBe(text.heads.note)

      dom.show(<ScenarioComparePanel {...propsFor('de', { compare: comparerFor(SCENARIOS, PLAN_A.id, 'de', false) })} />)
      expect(list(text.heads.title)).toBeUndefined()
    })

    it('zeigt die Funktionsblöcke Zelle für Zelle: Unterschiede als A → B mit Differenz, Blöcke nur in A oder B markiert', () => {
      dom.show(<ScenarioComparePanel {...propsFor('de')} />)
      const body = () => [...table(text.cells.caption).querySelectorAll('tbody tr')]
      const cells = (row: Element) => [...row.children].slice(1).map((cell) => textOf(cell))

      // Standard: nur die Blöcke mit Unterschied (Block B ist in beiden gleich)
      expect(body().map((row) => [row.getAttribute('data-presence'), row.getAttribute('data-changed')])).toEqual([
        ['both', 'true'],
        ['onlyA', 'true'],
        ['onlyB', 'true'],
      ])
      expect(textOf(dom.container.querySelector('[role="status"]'))).toBe('3 von 4 Funktionsblöcken')
      expect([...table(text.cells.caption).querySelectorAll('thead th')].map((cell) => textOf(cell))).toEqual([
        'Funktionsblock',
        'Verbleib',
        'TSA',
        'Übergang',
        'Abbau',
        'Aufbau',
        'Mindestbedarf',
        'TSA-Laufzeit',
      ])

      const [both, onlyA, onlyB] = body()
      expect(textOf(both.querySelector('th span'))).toBe('Block A')
      // Geändert: A → B (Differenz); unverändert: der Wert; fehlt eine Angabe in A oder B: „–“ ohne Differenz
      expect(cells(both)).toEqual(['2,0 → 3,0 (+1,0)', '0,0 → 1,0 (+1,0)', '1,0 → 0,0 (−1,0)', '1,0 → 0,0 (−1,0)', '0,5', '– → 4,0', '– → 24'])
      expect(textOf(onlyA.querySelector('th'))).toContain('Nur in „Plan A“')
      expect(cells(onlyA)).toEqual(['0,0', '0,0', '2,0', '0,0', '0,0', '–', '–'])
      expect(textOf(onlyB.querySelector('th'))).toContain('Nur in „Plan B“')
      expect(cells(onlyB)).toEqual(['0,0', '0,0', '0,0', '0,0', '1,0', '–', '–'])

      // „Nur Unterschiede zeigen“ ab: auch der unveränderte Block B steht da
      click(field(dom.container, text.cells.onlyChanges))
      expect(body().map((row) => [textOf(row.querySelector('th span')), row.getAttribute('data-changed')])).toEqual([
        ['Block A', 'true'],
        ['Block B', 'false'],
        ['Block C', 'true'],
        ['Block D', 'true'],
      ])
      expect(textOf(dom.container.querySelector('[role="status"]'))).toBe('4 von 4 Funktionsblöcken')
    })

    it('nennt die betroffenen Abteilungen mit ihren Differenzen, ohne Abteilungen ohne Unterschied', () => {
      dom.show(<ScenarioComparePanel {...propsFor('de')} />)

      const items = [...list(text.departments.title)!.querySelectorAll('li')].map((item) => [...item.querySelectorAll('span')].map((span) => textOf(span)))
      expect(items).toEqual([
        ['Unit A', '2 Funktionsblöcke', 'Verbleib +1,0', 'TSA +1,0', 'Übergang −3,0', 'Abbau −1,0'],
        ['Unit D', '1 Funktionsblock', 'Aufbau +1,0'],
      ])
    })

    it('meldet gleiche Szenarien in einem Satz und sagt, dass es keine Unterschiede gibt', () => {
      dom.show(<ScenarioComparePanel {...propsFor('de', { activeScenarioId: PLAN_A.id })} />)
      enter(select(text.scenarioB), PLAN_A.id)

      expect([...list(text.summary.title)!.querySelectorAll('li')].map((item) => item.textContent)).toEqual([
        'Die Szenarien „Plan A“ und „Plan A“ stimmen überein: Funktionsblöcke, Planungsparameter und Kennzahlen sind gleich.',
      ])
      expect(paragraphs(list(text.cells.title)).map((paragraph) => textOf(paragraph))).toEqual([text.cells.note, text.cells.none])
      expect(textOf(paragraphs(list(text.departments.title))[0])).toBe(text.departments.none)
    })

    it('rechnet beim Wechseln von A und B neu und tauscht A und B', () => {
      const props = propsFor('de')
      const compare = vi.fn(props.compare)
      dom.show(<ScenarioComparePanel {...props} compare={compare} />)
      expect(compare).toHaveBeenCalledExactlyOnceWith(PLAN_A.id, PLAN_B.id)

      // Dieselben Daten: kein neues Rechnen
      dom.show(<ScenarioComparePanel {...props} compare={compare} />)
      expect(compare).toHaveBeenCalledTimes(1)

      click(button(dom.container, text.swap.label))
      expect([select(text.scenarioA).value, select(text.scenarioB).value]).toEqual([PLAN_B.id, PLAN_A.id])
      expect(compare).toHaveBeenLastCalledWith(PLAN_B.id, PLAN_A.id)

      enter(select(text.scenarioA), PLAN_A.id)
      expect(compare).toHaveBeenLastCalledWith(PLAN_A.id, PLAN_A.id)
    })

    it('beginnt mit dem aktiven Szenario als A, sonst mit dem ersten, und mit einem anderen Szenario als B', () => {
      const pair = () => [select(text.scenarioA).value, select(text.scenarioB).value]

      dom.show(<ScenarioComparePanel {...propsFor('de', { activeScenarioId: PLAN_B.id })} />)
      expect(pair()).toEqual([PLAN_B.id, PLAN_A.id])
      // Folgt dem aktiven Szenario, solange A nicht ausdrücklich gewählt ist
      dom.show(<ScenarioComparePanel {...propsFor('de', { activeScenarioId: PLAN_A.id })} />)
      expect(pair()).toEqual([PLAN_A.id, PLAN_B.id])
      dom.show(<ScenarioComparePanel {...propsFor('de', { activeScenarioId: 'unbekannt' })} />)
      expect(pair()).toEqual([PLAN_A.id, PLAN_B.id])
      dom.show(<ScenarioComparePanel {...propsFor('de', { scenarios: [PLAN_B, PLAN_A], activeScenarioId: undefined })} />)
      expect(pair()).toEqual([PLAN_B.id, PLAN_A.id])

      // Eine ausdrückliche Wahl bleibt, auch wenn ein anderes Szenario aktiv wird
      enter(select(text.scenarioA), PLAN_A.id)
      dom.show(<ScenarioComparePanel {...propsFor('de', { scenarios: [PLAN_A, PLAN_B], activeScenarioId: PLAN_B.id })} />)
      expect(pair()).toEqual([PLAN_A.id, PLAN_B.id])
    })

    it('braucht zwei Szenarien, zeigt ohne Ergebnis keine Tabellen und schließt auf Wunsch', () => {
      const compare = vi.fn(propsFor('de').compare)
      dom.show(<ScenarioComparePanel {...propsFor('de', { scenarios: [PLAN_A], compare })} />)
      expect(textOf(dom.container.querySelector('section > p'))).toBe(text.needTwo)
      expect(dom.container.querySelectorAll('select, table')).toHaveLength(0)
      expect(compare).not.toHaveBeenCalled()
      expect(dom.container.querySelector('button')).toBeNull()

      const onClose = vi.fn()
      dom.show(<ScenarioComparePanel {...propsFor('de', { compare: () => null, onClose })} />)
      expect(dom.container.querySelectorAll('select')).toHaveLength(2)
      expect(dom.container.querySelectorAll('table')).toHaveLength(0)
      click(button(dom.container, 'Schließen'))
      expect(onClose).toHaveBeenCalledOnce()
    })

    it('zeigt sich eingebettet ohne Karte, Überschrift und „Schließen“, aber mit Erläuterung, Auswahl und Vergleich', () => {
      dom.show(<ScenarioComparePanel {...propsFor('de', { embedded: true, onClose: vi.fn() })} />)

      const panel = dom.container.querySelector('section')!
      expect(panel.getAttribute('aria-label')).toBe(text.region)
      expect(panel.className).not.toContain('rounded-xl')
      expect(panel.querySelector('h3')).toBeNull()
      expect(textOf(panel.querySelector('p'))).toBe(text.intro)
      expect(dom.container.querySelector('button[aria-label="Schließen"]')).toBeNull()
      expect(select(text.scenarioA).value).toBe(PLAN_A.id)
      expect(rowOf(text.kpis.caption, 'IST-Volumen')).toEqual(['IST-Volumen', '9,0', '7,0', '−2,0'])
    })
  })

  describe.each([
    {
      locale: 'en' as const,
      region: 'Scenario comparison',
      options: ['Plan A (Management)', 'Plan B (Works council)'],
      labels: ['Scenario A', 'Scenario B'],
      kpis: [
        ['Current volume', '9.0', '7.0', '−2.0'],
        ['Transfer ratio', '33%', '0%', '−33 percentage points'],
        ['Default TSA term (months)', '36', '24', '−12'],
      ],
      changed: '2.0 → 3.0 (+1.0)',
      onlyIn: 'Only in “Plan A”',
      count: '3 of 4 functional blocks',
      department: ['Unit A', '2 functional blocks', 'Remaining +1.0', 'TSA +1.0', 'Transfer −3.0', 'Reduction −1.0'],
      heads: ['Heads in the current state', '9', '7', '−2'],
    },
    {
      locale: 'fr' as const,
      region: 'Comparaison de scénarios',
      options: ['Plan A (Direction)', 'Plan B (Comité d’entreprise)'],
      labels: ['Scénario A', 'Scénario B'],
      kpis: [
        ['Volume actuel', '9,0', '7,0', '−2,0'],
        ['Taux de transfert', '33\u00A0%', '0\u00A0%', '−33 points de pourcentage'],
        ['Durée standard du TSA (mois)', '36', '24', '−12'],
      ],
      changed: '2,0 → 3,0 (+1,0)',
      onlyIn: 'Uniquement dans «\u00A0Plan A\u00A0»',
      count: '3 sur 4 blocs fonctionnels',
      department: ['Unit A', '2 blocs fonctionnels', 'Maintien +1,0', 'TSA +1,0', 'Transfert −3,0', 'Réduction −1,0'],
      heads: ['Têtes dans la situation actuelle', '9', '7', '−2'],
    },
  ])('$locale: übersetzt, ohne deutschen Text', ({ locale, region, options, labels, kpis, changed, onlyIn, count, department, heads }) => {
    const text = MESSAGES[locale].scenarioUi.compare

    it('zeigt Auswahl, Kennzahlen, Köpfe, Funktionsblöcke und Abteilungen in Wortlaut und Schreibweise der Sprache', () => {
      dom.show(<ScenarioComparePanel {...propsFor(locale)} />, locale)

      expect(dom.container.querySelector('section')?.getAttribute('aria-label')).toBe(region)
      expect([...select(labels[0]).options].map((option) => option.textContent)).toEqual(options)
      expect(select(labels[1]).value).toBe(PLAN_B.id)
      for (const expected of kpis) expect(rowOf(text.kpis.caption, expected[0])).toEqual(expected)
      expect(rows(text.heads.caption)[0]).toEqual(heads)
      const [both, onlyA] = [...table(text.cells.caption).querySelectorAll('tbody tr')]
      expect(textOf(both.children[1])).toBe(changed)
      expect(textOf(onlyA.querySelector('th'))).toContain(onlyIn)
      expect(textOf(dom.container.querySelector('[role="status"]'))).toBe(count)
      const items = [...list(text.departments.title)!.querySelectorAll('li')].map((item) => [...item.querySelectorAll('span')].map((span) => textOf(span)))
      expect(items[0]).toEqual(department)
      expectNoGerman(dom.container, locale)
    })

    it('übersetzt auch den Hinweis auf fehlende Szenarien und die gleichen Szenarien', () => {
      dom.show(<ScenarioComparePanel {...propsFor(locale, { scenarios: [PLAN_A] })} />, locale)
      expect(textOf(dom.container.querySelector('section > p'))).toBe(text.needTwo)
      expectNoGerman(dom.container, locale)

      dom.show(<ScenarioComparePanel {...propsFor(locale)} />, locale)
      enter(select(labels[1]), PLAN_A.id)
      expect(textOf(list(text.summary.title)!.querySelector('li'))).toBe(comparerFor(SCENARIOS, PLAN_A.id, locale)(PLAN_A.id, PLAN_A.id)!.summary[0])
      expectNoGerman(dom.container, locale)
    })
  })
})
