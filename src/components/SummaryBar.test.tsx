// @vitest-environment jsdom
import { act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import type { DiffResult, GovernanceFinding, OrgTree, PoolPerson } from '../types.ts'
import { analyzeDiff, checkContinuedEmployment, type ContinuedEmployment } from '../utils/betrvg.ts'
import { severityLabel } from '../utils/governanceCheck.ts'
import { addNode, moveNode, updateNode, type NodeAttributes } from '../utils/treeEdit.ts'
import { SummaryBar } from './SummaryBar.tsx'

/**
 * Live-Erkennung in drei Sprachen. Die Daten sind neutral („Alpha“, „Role A“): Die Leiste zeigt nur Zähler, die Wörter kommen
 * ausschließlich aus dem Wörterbuch.
 */

const BASE: NodeAttributes = { name: 'Alpha', title: 'Role A', grade: 9, location: 'FRA', department: 'Dept X', isInternal: true }
const person = (name: string, patch: Partial<NodeAttributes> = {}): NodeAttributes => ({ ...BASE, name, ...patch })

let ist: OrgTree = addNode([], null, 'P001', person('Alpha', { grade: 14 }))
ist = addNode(ist, 'P001', 'P002', person('Beta', { title: 'Role B' }))
ist = addNode(ist, 'P001', 'P003', person('Gamma', { title: 'Role B' }))
ist = addNode(ist, 'P001', 'P004', person('Delta', { title: 'Role C', grade: 10 }))
ist = addNode(ist, 'P001', 'P005', person('Epsilon', { title: 'Role D', grade: 8, location: 'PAR' }))
const IST: OrgTree = ist

/** Höhergruppierung (P003), Versetzung (P004), neue vakante Stelle (P006) und eine Versetzung in Paris, außerhalb der BR-Zuständigkeit (P005). */
let soll = updateNode(IST, 'P003', { grade: 10 })
soll = moveNode(soll, 'P004', 'P002')
soll = addNode(soll, 'P002', 'P006', person('', { title: 'Role E' }))
soll = moveNode(soll, 'P005', 'P002')
const SOLL: OrgTree = soll

/** Eine Person ohne Stelle (Pool 1) bei einer unbesetzten Stelle im SOLL: Anlass für den Hinweis zur Weiterbeschäftigung */
const POOL: PoolPerson[] = [
  { oldNodeId: 'P009', name: 'Zeta', oldTitle: 'Role F', oldGrade: 9, oldLocation: 'FRA', oldDepartment: 'Dept X', isInternal: true },
]

const DIFF = analyzeDiff(IST, SOLL)
const DIFF_WITH_POOL = analyzeDiff(IST, SOLL, POOL)

const governanceFinding = (severity: 'warning' | 'info', index: number): GovernanceFinding => ({
  rule: 'LEITUNGSSPANNE_KRITISCH',
  severity,
  nodeIds: [`P00${index}`],
  brRelevant: true,
  text: `Finding ${index}`,
  source: 'Source',
})
const GOVERNANCE = [governanceFinding('warning', 1), governanceFinding('warning', 2), governanceFinding('info', 3)]

/** Reihenfolge der Zähler, wenn alle zu sehen sind (`showAll`) */
const AT = { obs: 0, transfers: 1, higher: 2, vacancies: 3, spans: 4, pool1: 5, continued: 6, staff: 7, governance: 8 } as const

describe('SummaryBar', () => {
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

  interface Props {
    diff?: DiffResult
    staffReduction?: number
    continuedEmployment?: ContinuedEmployment | null
    obsConflicts?: number
    governance?: readonly GovernanceFinding[]
    acquirer?: boolean
  }

  const show = (props: Props = {}, locale?: Locale) => {
    const bar: ReactElement = (
      <SummaryBar
        diff={props.diff ?? DIFF}
        staffReduction={props.staffReduction ?? 0}
        continuedEmployment={props.continuedEmployment ?? null}
        obsConflicts={props.obsConflicts ?? 0}
        governance={props.governance ?? []}
        acquirer={props.acquirer}
      />
    )
    act(() =>
      root.render(
        locale === undefined ? (
          bar
        ) : (
          <I18nProvider locale={locale} storage={null}>
            {bar}
          </I18nProvider>
        ),
      ),
    )
  }

  const chipAt = (index: number) => container.querySelectorAll('li')[index]
  const chips = () => [...container.querySelectorAll('li')].map((chip) => chip.textContent)
  const headline = () => container.querySelector('p')?.textContent
  /** Der Hinweis kommt wie in der Anwendung bereits in der Sprache der Oberfläche aus `checkContinuedEmployment`. */
  const continuedFor = (locale: Locale) => checkContinuedEmployment(DIFF_WITH_POOL.findings, SOLL, locale)!

  /** Alle Zähler auf einmal: Regelungsabrede, Pool 1, Weiterbeschäftigung, Personalabbau am Schwellenwert, Governance. */
  const showAll = (locale: Locale = 'de') =>
    show(
      {
        diff: DIFF_WITH_POOL,
        staffReduction: 30,
        continuedEmployment: continuedFor(locale),
        obsConflicts: 2,
        governance: GOVERNANCE,
      },
      locale === 'de' ? undefined : locale,
    )

  describe('auf Deutsch (ohne Sprachwahl)', () => {
    it('nennt Pool 2 bei der Käufer-Niederlassung im Aufbau „Übergang ohne Stelle“', () => {
      const transfer = analyzeDiff(IST, SOLL, [{ ...POOL[0], transfer: true }])
      show({ diff: transfer })
      expect(chips()).toContain('Pool 2 (Übergang § 613a): 1')

      show({ diff: transfer, acquirer: true })
      expect(chips()).toContain('Übergang ohne Stelle (§ 613a): 1')
      expect(chips().some((chip) => chip?.startsWith('Pool 2'))).toBe(false)
    })

    it('zeigt Überschrift, Kennzahlen und die Zähler mit Treffern sowie die immer sichtbaren', () => {
      show()

      expect(container.querySelector('section')?.getAttribute('aria-label')).toBe('Live-Erkennung')
      expect(headline()).toBe('Live-Erkennung · 6 Stellen im SOLL (IST: 5), davon 5 in BR-Zuständigkeit')
      expect(chips()).toEqual([
        '§ 99 Versetzungen: 1',
        'Höhergruppierungen: 1',
        'Neue oder geänderte Vakanzen (§ 93): 1',
        'Führungsspannen über 8: 0',
        'Bank-Governance: 0 Hinweise',
      ])
      expect(container.querySelector('p.text-xs')?.textContent).toBe(
        'zzgl. 1 außerhalb der BR-Zuständigkeit (grau gestrichelt, nur zur Information)',
      )
      expect(countGermanFragments(container)).toBeGreaterThan(0)
    })

    it('nennt alle Zähler mit ihren Erläuterungen', () => {
      showAll()

      expect(chips()).toEqual([
        'Regelungsabrede-Konflikt (OBS Saarbrücken): 2',
        '§ 99 Versetzungen: 1',
        'Höhergruppierungen: 1',
        'Neue oder geänderte Vakanzen (§ 93): 1',
        'Führungsspannen über 8: 0',
        'Pool 1 (Verbleib ungeklärt): 1',
        'Weiterbeschäftigung prüfen: 1 in Pool 1 · 1 Vakanz',
        'Personalabbau (§ 111): 30 von 30 – Betriebsänderung prüfen',
        'Bank-Governance: 3 Hinweise',
      ])
      expect(chipAt(AT.obs).title).toBe(
        'Stellen aus Saarbrücken (OBS) im Organigramm der Bank SE oder Berichtslinien zwischen OBS und Bank: Details im roten Feld unter dieser Zeile.',
      )
      expect(chipAt(AT.continued).title).toBe(`${continuedFor('de').text} Details in Pool 1 unter dem SOLL-Baum.`)
      expect(chipAt(AT.staff).title).toBe(
        'Verbleibsanfragen: Eigenpersonal, dessen Stelle oder Besetzung entfällt, ohne anderweitig weitergeführt zu werden, ' +
          'und Personen in Pool 1 (ohne Planstelle, auch nach Widerspruch gegen den Übergang, § 613a Abs. 6 BGB). ' +
          'Pool 2 (Übergang zum neuen Arbeitgeber, § 613a BGB) zählt nicht. ' +
          'Orientierungswert für Personalabbau als Betriebsänderung (§ 111 BetrVG): 30.',
      )
      expect(chipAt(AT.governance).title).toBe(
        'Abgleich des SOLL-Zustands mit der bankinternen Kompetenzordnung (nicht blockierend): 2 Warnungen, 1 Hinweis. ' +
          'Details im ausklappbaren Feld unter dieser Zeile.',
      )
    })

    it('beugt die Einzahl: „1 Hinweis“, „1 Vakanz“, „1 Teilvakanz“', () => {
      show({ continuedEmployment: { ...continuedFor('de'), partialVacancies: 1 }, governance: [governanceFinding('info', 1)] })

      expect(chips().slice(-2)).toEqual(['Weiterbeschäftigung prüfen: 1 in Pool 1 · 1 Vakanz · 1 Teilvakanz', 'Bank-Governance: 1 Hinweis'])
      expect(chipAt(4).title).toBe(`${continuedFor('de').text} Details in Pool 1 unter dem SOLL-Baum.`)
      expect(chipAt(5).title).toContain('0 Warnungen, 1 Hinweis.')
    })

    it('zählt Maßnahmen für leitende Angestellte als Mitteilung nach § 105 und nicht bei den Zählern nach § 99', () => {
      // Delta (P004) ist leitende Angestellte und wechselt die Führungskraft.
      const executive = (tree: OrgTree) => updateNode(tree, 'P004', { isExecutive: true })
      show({ diff: analyzeDiff(executive(IST), executive(SOLL)) })

      expect(chips()).toEqual([
        '§ 99 Versetzungen: 0',
        'Höhergruppierungen: 1',
        'Neue oder geänderte Vakanzen (§ 93): 1',
        'Führungsspannen über 8: 0',
        '§ 105 Mitteilungen (leitende Angestellte): 1',
        'Bank-Governance: 0 Hinweise',
      ])
    })
  })

  describe.each([
    {
      locale: 'en' as const,
      title: 'Live detection',
      headline: 'Live detection · 6 positions in the target state (current: 5), of which 5 within works council jurisdiction',
      chips: [
        'Group agreement conflict (Regelungsabrede, OBS Saarbrücken): 2',
        '§ 99 transfers: 1',
        'Higher gradings: 1',
        'New or changed vacancies (§ 93): 1',
        'Spans of control over 8: 0',
        'Pool 1 (retention unresolved): 1',
        'Check continued employment: 1 in Pool 1 · 1 vacancy',
        'Staff reduction (§ 111): 30 of 30 – check operational change (Betriebsänderung)',
        'Bank governance: 3 notes',
      ],
      outside: 'plus 1 review item outside works council jurisdiction (grey, dashed, for information only)',
      titles: {
        obs: 'Positions from Saarbrücken (OBS) in the Bank SE org chart or reporting lines between OBS and the bank: details in the red panel below this line.',
        continuedEnd: ' Details in Pool 1 below the target tree.',
        staffEnd: 'Guideline value for staff reduction constituting an operational change (Betriebsänderung, § 111 BetrVG): 30.',
        governance:
          'Comparison of the target state with the bank’s internal Competence Regulations (Kompetenzordnung), non-blocking: 2 warnings, 1 note. ' +
          'Details in the collapsible panel below this line.',
      },
      singular: ['Check continued employment: 1 in Pool 1 · 1 vacancy · 1 part-vacancy', 'Bank governance: 1 note'],
    },
    {
      locale: 'fr' as const,
      title: 'Détection en direct',
      headline: 'Détection en direct · 6 postes dans la situation cible (actuelle\u00A0: 5), dont 5 relevant de la compétence du BR',
      chips: [
        'Conflit avec l’accord de groupe (Regelungsabrede, OBS Sarrebruck)\u00A0: 2',
        'Mutations § 99\u00A0: 1',
        'Reclassements à la hausse\u00A0: 1',
        'Vacances nouvelles ou modifiées (§ 93)\u00A0: 1',
        'Périmètres d’encadrement de plus de 8\u00A0: 0',
        'Pool 1 (maintien non résolu)\u00A0: 1',
        'Vérifier le maintien dans l’emploi\u00A0: 1 dans le Pool 1 · 1 vacance',
        'Réduction d’effectifs (§ 111)\u00A0: 30 sur 30 – vérifier la modification d’exploitation (Betriebsänderung)',
        'Gouvernance bancaire\u00A0: 3 remarques',
      ],
      outside: 's’y ajoutent 1 point de contrôle hors compétence du BR (gris, en pointillés, à titre d’information uniquement)',
      titles: {
        obs: 'Postes de Sarrebruck (OBS) dans l’organigramme de Bank SE ou lignes hiérarchiques entre OBS et la banque\u00A0: détails dans l’encadré rouge sous cette ligne.',
        continuedEnd: ' Détails dans le Pool 1 sous l’arbre cible.',
        staffEnd:
          'Valeur indicative pour une réduction d’effectifs constituant une modification d’exploitation (Betriebsänderung, § 111 BetrVG)\u00A0: 30.',
        governance:
          'Comparaison de la situation cible avec le règlement des compétences (Kompetenzordnung) interne de la banque (non bloquante)\u00A0: 2 avertissements, 1 remarque. ' +
          'Détails dans l’encadré dépliable sous cette ligne.',
      },
      singular: ['Vérifier le maintien dans l’emploi\u00A0: 1 dans le Pool 1 · 1 vacance · 1 vacance partielle', 'Gouvernance bancaire\u00A0: 1 remarque'],
    },
  ])('bei Oberfläche in $locale', ({ locale, title, headline: expectedHeadline, chips: expectedChips, outside, titles, singular }) => {
    it('schreibt Überschrift, Kennzahlen und Zähler in der Sprache, ohne deutschen Text', () => {
      show({}, locale)
      expect(container.querySelector('section')?.getAttribute('aria-label')).toBe(title)
      expect(headline()).toBe(expectedHeadline)
      expectNoGerman(container, locale)

      showAll(locale)
      expect(chips()).toEqual(expectedChips)
      expect(container.querySelector('p.text-xs')?.textContent).toBe(outside)
      expectNoGerman(container, locale)
    })

    it('erläutert die Zähler in der Sprache (Tooltips)', () => {
      showAll(locale)

      expect(chipAt(AT.obs).title).toBe(titles.obs)
      expect(chipAt(AT.continued).title).toBe(`${continuedFor(locale).text}${titles.continuedEnd}`)
      expect(chipAt(AT.staff).title.endsWith(titles.staffEnd)).toBe(true)
      expect(chipAt(AT.governance).title).toBe(titles.governance)
    })

    it('beugt die Einzahl und hängt die Teilvakanz an', () => {
      show({ continuedEmployment: { ...continuedFor(locale), partialVacancies: 1 }, governance: [governanceFinding('info', 1)] }, locale)

      expect(chips().slice(-2)).toEqual(singular)
      expectNoGerman(container, locale)
    })
  })

  describe.each(['de', 'en', 'fr'] as const)('Schwellenwert und Ruhezustand in %s', (locale) => {
    const staff = MESSAGES[locale].summary.bar.staffReduction
    const inLocale = locale === 'de' ? undefined : locale

    it('färbt den Zähler erst am Orientierungswert rot und mahnt dann die Prüfung an', () => {
      show({ staffReduction: 29 }, inLocale)
      expect(chipAt(4).textContent).toBe(staff.chip(29, 30))
      expect(chipAt(4).className).toContain('bg-red-100')
      expect(chipAt(4).className).not.toContain('bg-red-600')

      show({ staffReduction: 30 }, inLocale)
      expect(chipAt(4).textContent).toBe(`${staff.chip(30, 30)}${staff.reached}`)
      expect(chipAt(4).className).toContain('bg-red-600')
    })

    it('zeigt ohne Anlass weder Regelungsabrede noch Weiterbeschäftigung noch Personalabbau noch die Zeile außerhalb', () => {
      show({ diff: analyzeDiff(IST, IST) }, inLocale)

      expect(container.querySelector('p.text-xs')).toBeNull()
      expect(chips()).toHaveLength(5)
      expect(chips().join('|')).not.toContain(MESSAGES[locale].governance.obs.conflictLabel)
    })

    it('nennt Warnungen und Hinweise wie die Befundtexte der Prüfung (Gewicht „Warnung“ und „Hinweis“)', () => {
      const word = (severity: 'warning' | 'info') =>
        locale === 'de' ? severityLabel(severity, locale) : severityLabel(severity, locale).toLowerCase()

      expect(MESSAGES[locale].summary.bar.governanceTitle(1, 1)).toContain(`1 ${word('warning')}, 1 ${word('info')}.`)
      expect(MESSAGES[locale].summary.governance.warnings(1)).toBe(`1 ${word('warning')}`)
      expect(MESSAGES[locale].summary.governance.heading(1)).toContain(`1 ${word('info')}`)
    })
  })
})
