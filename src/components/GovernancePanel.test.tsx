// @vitest-environment jsdom
import { act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import type { GovernanceFinding, OrgTree } from '../types.ts'
import { analyzeObsConflicts, type ObsConflict } from '../utils/governance.ts'
import { checkGovernance, severityPrefix } from '../utils/governanceCheck.ts'
import { addNode, type NodeAttributes } from '../utils/treeEdit.ts'
import { GovernancePanel } from './GovernancePanel.tsx'

/**
 * Bank-Governance und Alarm zur Regelungsabrede in drei Sprachen. Die Daten sind neutral („Alpha“, „Role A“), die Befund- und
 * Alarmtexte entstehen wie in der Anwendung mit der Sprache der Oberfläche.
 */

const BASE: NodeAttributes = { name: 'Alpha', title: 'Role A', grade: 9, location: 'FRA', department: 'Dept X', isInternal: true }
const person = (name: string, patch: Partial<NodeAttributes> = {}): NodeAttributes => ({ ...BASE, name, ...patch })

/** Führungskraft Alpha mit `amount` unterstellten Stellen */
function withReports(amount: number, extra: Partial<NodeAttributes> = {}): OrgTree {
  let tree = addNode([], null, 'P001', person('Alpha', { grade: 14, structureRole: 'bereichsleitung' }))
  for (let index = 0; index < amount; index++) tree = addNode(tree, 'P001', `S${index}`, person('Beta', { title: 'Role B', ...extra }))
  return tree
}

const IST = withReports(10)
/** 16 unterstellte Stellen: Die Leitungsspanne über 15 ist eine Warnung, die sechs neuen Stellen lösen Hinweise aus. */
const SOLL = withReports(16)
/** Eine Stelle in Saarbrücken im Organigramm der Bank SE: Eingliederung und Berichtslinie sind zwei Konflikte */
const WITH_OBS = addNode(withReports(1), 'P001', 'O01', person('Omega', { title: 'Role O', location: 'SBR' }))

const findingsFor = (locale: Locale) => checkGovernance(IST, SOLL, locale).filter((finding) => finding.brRelevant)
const conflictsFor = (locale: Locale) => analyzeObsConflicts(WITH_OBS, locale)

describe('GovernancePanel', () => {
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

  const show = (findings: readonly GovernanceFinding[], conflicts: readonly ObsConflict[], locale?: Locale) => {
    const panel: ReactElement = <GovernancePanel findings={findings} conflicts={conflicts} />
    act(() =>
      root.render(
        locale === undefined ? (
          panel
        ) : (
          <I18nProvider locale={locale} storage={null}>
            {panel}
          </I18nProvider>
        ),
      ),
    )
  }

  const summary = () => container.querySelector('summary')
  const items = () => [...container.querySelectorAll('details li')].map((item) => item.textContent)
  const alert = () => container.querySelector('[role="alert"]')

  it('bleibt leer, wenn es weder Befunde noch Konflikte gibt', () => {
    show([], [])
    expect(container.innerHTML).toBe('')
  })

  it('zeigt auf Deutsch das ausklappbare Feld und den roten Alarm wie bisher', () => {
    const findings = findingsFor('de')
    const conflicts = conflictsFor('de')
    expect(findings.filter((finding) => finding.severity === 'warning')).toHaveLength(1)
    show(findings, conflicts)

    expect(summary()?.textContent).toBe(`Bank-Governance: ${findings.length} Hinweise1 Warnungnicht blockierend`)
    expect(items()).toEqual(findings.map((finding) => `${finding.severity === 'warning' ? 'Warnung' : 'Hinweis'}: ${finding.text}`))
    expect(container.querySelector('details')?.open).toBe(false)

    expect(alert()?.querySelector('h2')?.textContent).toBe('Regelungsabrede-Konflikt (OBS Saarbrücken)2')
    expect(alert()?.querySelector('p')?.textContent).toBe(
      'Rechtlicher Sonderprüfhinweis: Konflikt mit der Konzern-Regelungsabrede (Matrix- und Weisungsverbot) zwischen Bank SE und Service-Gesellschaft (OBS, Saarbrücken). ' +
        'Das Gremium muss die Trennung der Gesellschaften und das Matrixverbot gem. Ziff. 1 der Vereinbarung einfordern.',
    )
    expect(alert()?.querySelector('ul')?.getAttribute('aria-label')).toBe('Konflikte mit der Regelungsabrede')
    expect([...alert()!.querySelectorAll('li')].map((item) => item.textContent)).toEqual(conflicts.map((conflict) => conflict.text))
    expect(countGermanFragments(container)).toBeGreaterThan(0)
  })

  it('zeigt den Alarm ohne Befunde und die Befunde ohne Alarm', () => {
    show([], conflictsFor('de'))
    expect(alert()).not.toBeNull()
    expect(container.querySelector('details')).toBeNull()

    show(findingsFor('de'), [])
    expect(alert()).toBeNull()
    expect(container.querySelector('details')).not.toBeNull()
  })

  describe.each([
    {
      locale: 'en' as const,
      heading: (count: number) => `Bank governance: ${count} notes`,
      warnings: '1 warning',
      nonBlocking: 'non-blocking',
      prefixes: ['Warning:', 'Note:'],
      alertHeading: 'Group agreement conflict (Regelungsabrede, OBS Saarbrücken)2',
      noticeLabel: 'Special legal review notice:',
      listLabel: 'Conflicts with the group agreement (Regelungsabrede)',
    },
    {
      locale: 'fr' as const,
      heading: (count: number) => `Gouvernance bancaire\u00A0: ${count} remarques`,
      warnings: '1 avertissement',
      nonBlocking: 'non bloquant',
      prefixes: ['Avertissement\u00A0:', 'Remarque\u00A0:'],
      alertHeading: 'Conflit avec l’accord de groupe (Regelungsabrede, OBS Sarrebruck)2',
      noticeLabel: 'Point d’attention juridique particulier\u00A0:',
      listLabel: 'Conflits avec l’accord de groupe (Regelungsabrede)',
    },
  ])('bei Oberfläche in $locale', ({ locale, heading, warnings, nonBlocking, prefixes, alertHeading, noticeLabel, listLabel }) => {
    it('schreibt Überschrift, Warnungszähler, Gewichte und Befunde in der Sprache', () => {
      const findings = findingsFor(locale)
      show(findings, [], locale)

      expect(summary()?.textContent).toBe(`${heading(findings.length)}${warnings}${nonBlocking}`)
      const [warning, note] = prefixes
      expect(items()).toEqual(findings.map((finding) => `${finding.severity === 'warning' ? warning : note} ${finding.text}`))
      expect(items()[0]?.startsWith(severityPrefix('warning', locale))).toBe(true)
      expect(findings.some((finding) => finding.severity === 'info')).toBe(true)
      expectNoGerman(container, locale)
    })

    it('schreibt den roten Alarm in der Sprache: Überschrift, Titel des Hinweises, Liste und Konflikte', () => {
      const conflicts = conflictsFor(locale)
      show([], conflicts, locale)

      expect(alert()?.querySelector('h2')?.textContent).toBe(alertHeading)
      expect(alert()?.querySelector('strong')?.textContent).toBe(noticeLabel)
      expect(alert()?.querySelector('p')?.textContent).toBe(`${noticeLabel} ${MESSAGES[locale].governance.obs.noticeText}`)
      expect(alert()?.querySelector('ul')?.getAttribute('aria-label')).toBe(listLabel)
      expect([...alert()!.querySelectorAll('li')].map((item) => item.textContent)).toEqual(conflicts.map((conflict) => conflict.text))
      expectNoGerman(container, locale)
    })

    it('zeigt beides gemeinsam ohne deutschen Text', () => {
      show(findingsFor(locale), conflictsFor(locale), locale)

      expect(alert()).not.toBeNull()
      expect(container.querySelector('details')).not.toBeNull()
      expectNoGerman(container, locale)
    })
  })
})
