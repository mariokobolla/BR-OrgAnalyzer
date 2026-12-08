// @vitest-environment jsdom
import { Suspense, act, use, useState, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { LOCALES, type Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { NO_TREE_FILTER, TREE_FILTER_MODES, type TreeFilterState } from '../utils/treeFilter.ts'
import { TREE_SEARCH_ID, TreeToolbar, type FilterCount, type FocusCrumb } from './TreeToolbar.tsx'

const COUNTS = { ist: { shown: 3, total: 12 }, soll: { shown: 5, total: 20 } }

const FOCUS_PATH: readonly FocusCrumb[] = [
  { id: 'P001', label: 'Unit X', title: 'P001 Role A' },
  { id: 'P005', label: 'Unit Y', title: 'P005 Role B' },
  { id: 'P009', label: 'Unit Z', title: 'P009 Role C' },
]

/** Die Texte der Leiste je Sprache; Deutsch Zeichen für Zeichen wie vor der Übersetzung. */
interface Expected {
  region: string
  placeholder: string
  searchLabel: string
  searchTitle: string
  modeGroup: string
  modes: readonly (readonly [label: string, hint: string])[]
  expandAll: readonly [label: string, title: string]
  collapseAll: readonly [label: string, title: string]
  expandChanges: readonly [label: string, title: string, titleWithoutChanges: string]
  whileFiltering: string
  applying: string
  counts: string
  reset: readonly [label: string, title: string]
  focusRegion: string
  focusLabel: string
  focusRoot: readonly [label: string, title: string]
  focusClear: string
}

const EXPECTED: Readonly<Record<Locale, Expected>> = {
  de: {
    region: 'Suche, Filter und Navigation',
    placeholder: 'Suchen: Name, Personalnummer, Stellen-ID, Jobtitel oder Abteilung',
    searchLabel: 'Stellen suchen',
    searchTitle: 'Mehrere Wörter müssen alle vorkommen; Groß-/Kleinschreibung und Umlaute spielen keine Rolle. Tastenkürzel: Strg+F',
    modeGroup: 'Filtermodus',
    modes: [
      ['Alle', 'Alle Stellen; nur die Suche schränkt ein'],
      [
        'Nur Änderungen (§ 99 / § 93 / Wegfall / Zugang)',
        'Stellen mit einem Prüfpunkt an der Kachel, z. B. Versetzung, neue Stelle, Wegfall oder Zugang',
      ],
      ['Nur BR-Zuständig', 'Stellen an Standorten in der Zuständigkeit des Betriebsrats'],
      ['Nur Governance-/OBS-Konflikte', 'Stellen mit Befund zur Kompetenzordnung (Buch-Symbol) oder zur Regelungsabrede (OBS)'],
    ],
    expandAll: ['Alles aufklappen', 'Alle Äste in IST und SOLL aufklappen'],
    collapseAll: ['Alles zuklappen', 'Alle Äste in IST und SOLL zuklappen'],
    expandChanges: [
      'Nur geänderte Äste aufklappen',
      'Klappt nur die Äste auf, unter denen etwas geändert ist (§ 99, § 93, Wegfall, Zugang …); alles andere wird zugeklappt',
      'Es gibt noch keine geplanten Änderungen',
    ],
    whileFiltering: 'Beim Filtern stehen alle Treffer aufgeklappt.',
    applying: 'Filter wird angewandt …',
    counts: 'Treffer: IST 3 von 12 · SOLL 5 von 20 Stellen · Führungskräfte über Treffern bleiben gedimmt sichtbar',
    reset: ['Filter zurücksetzen', 'Suche und Filter zurücksetzen'],
    focusRegion: 'Fokus-Pfad',
    focusLabel: 'Fokus:',
    focusRoot: ['Gesamtbank', 'Fokus aufheben: gesamte Organisation'],
    focusClear: 'Fokus aufheben',
  },
  en: {
    region: 'Search, filter and navigation',
    placeholder: 'Search: name, personnel number, position ID, job title or department',
    searchLabel: 'Search positions',
    searchTitle: 'All words must appear; case, umlauts and accents do not matter. Keyboard shortcut: Ctrl+F',
    modeGroup: 'Filter mode',
    modes: [
      ['All', 'All positions; only the search narrows them down'],
      [
        'Changes only (§ 99 / § 93 / removal / new hire)',
        'Positions with a review item on the tile, e.g. transfer, new position, removal or new hire',
      ],
      ['Works council jurisdiction only', 'Positions at locations within the works council’s jurisdiction'],
      [
        'Governance / OBS conflicts only',
        'Positions with a finding on the Competence Regulations (Kompetenzordnung, book icon) or on the group agreement (Regelungsabrede, OBS)',
      ],
    ],
    expandAll: ['Expand all', 'Expand all branches in the current and target state'],
    collapseAll: ['Collapse all', 'Collapse all branches in the current and target state'],
    expandChanges: [
      'Expand changed branches only',
      'Expands only the branches with a change below them (§ 99, § 93, removal, new hire …); everything else is collapsed',
      'There are no planned changes yet',
    ],
    whileFiltering: 'While filtering, all matches are expanded.',
    applying: 'Applying filter …',
    counts: 'Matches: current 3 of 12 · target 5 of 20 positions · Managers above matches stay visible, dimmed',
    reset: ['Reset filter', 'Reset search and filter'],
    focusRegion: 'Focus path',
    focusLabel: 'Focus:',
    focusRoot: ['Entire organisation', 'Clear focus: entire organisation'],
    focusClear: 'Clear focus',
  },
  fr: {
    region: 'Recherche, filtre et navigation',
    placeholder: 'Rechercher\u00A0: nom, matricule, ID du poste, intitulé de poste ou département',
    searchLabel: 'Rechercher des postes',
    searchTitle:
      'Tous les mots doivent apparaître\u00A0; la casse, les trémas et les accents sont sans importance. Raccourci clavier\u00A0: Ctrl+F',
    modeGroup: 'Mode de filtrage',
    modes: [
      ['Tous', 'Tous les postes\u00A0; seule la recherche restreint l’affichage'],
      [
        'Modifications uniquement (§ 99 / § 93 / suppression / embauche)',
        'Postes avec un point de contrôle sur la tuile, p. ex. mutation, nouveau poste, suppression ou embauche',
      ],
      ['Compétence du BR uniquement', 'Postes situés sur des sites relevant de la compétence du comité d’entreprise'],
      [
        'Conflits de gouvernance / OBS uniquement',
        'Postes avec un constat sur le règlement des compétences (Kompetenzordnung, icône de livre) ou sur l’accord de groupe (Regelungsabrede, OBS)',
      ],
    ],
    expandAll: ['Tout déplier', 'Déplier toutes les branches de la situation actuelle et de la situation cible'],
    collapseAll: ['Tout replier', 'Replier toutes les branches de la situation actuelle et de la situation cible'],
    expandChanges: [
      'Déplier uniquement les branches modifiées',
      'Ne déplie que les branches sous lesquelles quelque chose a changé (§ 99, § 93, suppression, embauche …)\u00A0; tout le reste est replié',
      'Aucune modification planifiée pour l’instant',
    ],
    whileFiltering: 'Pendant le filtrage, tous les résultats sont dépliés.',
    applying: 'Application du filtre …',
    counts: 'Résultats\u00A0: actuel 3 sur 12 · cible 5 sur 20 postes · Les supérieurs hiérarchiques des résultats restent visibles, estompés',
    reset: ['Réinitialiser le filtre', 'Réinitialiser la recherche et le filtre'],
    focusRegion: 'Chemin du ciblage',
    focusLabel: 'Ciblage\u00A0:',
    focusRoot: ['Ensemble de l’organisation', 'Annuler le ciblage\u00A0: toute l’organisation'],
    focusClear: 'Annuler le ciblage',
  },
}

const noop = () => {}
const NEVER = new Promise<never>(() => {})

/** Hält einen Übergang an, solange der Suchtext „hang“ lautet: Die Leiste zeigt dann „Filter wird angewandt …“. */
function Gate({ filter }: { filter: TreeFilterState }) {
  if (filter.query === 'hang') use(NEVER)
  return null
}

function Host() {
  const [filter, setFilter] = useState(NO_TREE_FILTER)
  return (
    <>
      <TreeToolbar
        filter={filter}
        onFilterChange={setFilter}
        counts={null}
        onExpandAll={noop}
        onCollapseAll={noop}
        onExpandChanges={noop}
        hasChanges
        focusPath={[]}
        onFocusCrumb={noop}
      />
      <Suspense fallback={null}>
        <Gate filter={filter} />
      </Suspense>
    </>
  )
}

describe('TreeToolbar: Suche, Filter und Fokus-Pfad', () => {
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

  const callbacks = {
    onFilterChange: vi.fn(),
    onExpandAll: vi.fn(),
    onCollapseAll: vi.fn(),
    onExpandChanges: vi.fn(),
    onFocusCrumb: vi.fn(),
  }

  beforeEach(() => {
    for (const callback of Object.values(callbacks)) callback.mockReset()
  })

  interface Overrides {
    filter?: TreeFilterState
    counts?: { ist: FilterCount; soll: FilterCount } | null
    hasChanges?: boolean
    focusPath?: readonly FocusCrumb[]
  }

  const toolbar = (overrides: Overrides = {}): ReactElement => (
    <TreeToolbar
      filter={overrides.filter ?? NO_TREE_FILTER}
      counts={overrides.counts ?? null}
      hasChanges={overrides.hasChanges ?? true}
      focusPath={overrides.focusPath ?? []}
      {...callbacks}
    />
  )

  /** Deutsch ohne Sprachwahl (wie bisher), Englisch und Französisch mit `I18nProvider`; `key`: Der Provider übernimmt die Sprache nur beim Start. */
  const show = (overrides: Overrides = {}, locale: Locale = 'de') =>
    act(() =>
      root.render(
        locale === 'de' ? (
          toolbar(overrides)
        ) : (
          <I18nProvider key={locale} locale={locale} storage={null}>
            {toolbar(overrides)}
          </I18nProvider>
        ),
      ),
    )

  const searchInput = () => container.querySelector<HTMLInputElement>(`#${TREE_SEARCH_ID}`)!
  const modeButtons = () => [...container.querySelectorAll<HTMLButtonElement>('[role="group"] button')]
  const button = (label: string) => [...container.querySelectorAll<HTMLButtonElement>('button')].find((candidate) => candidate.textContent === label)!
  const status = () => container.querySelector('[role="status"]')

  const type = (input: HTMLInputElement, value: string) => {
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    act(() => {
      setValue.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  /** Keine Sprache hat deutsche Reste; im Deutschen findet der Prüfer dagegen deutsche Textbausteine (er ist nicht blind). */
  const expectLanguage = (locale: Locale) => {
    if (locale === 'de') expect(countGermanFragments(container)).toBeGreaterThan(0)
    else expectNoGerman(container, locale)
  }

  describe.each(LOCALES)('in der Sprache %s', (locale) => {
    const x = EXPECTED[locale]

    it('beschriftet Suchfeld, Filtermodi und Schaltflächen', () => {
      show({}, locale)

      expect(container.querySelector('section')?.getAttribute('aria-label')).toBe(x.region)
      expect(searchInput().placeholder).toBe(x.placeholder)
      expect(searchInput().getAttribute('aria-label')).toBe(x.searchLabel)
      expect(searchInput().title).toBe(x.searchTitle)
      expect(container.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe(x.modeGroup)
      expect(modeButtons().map((mode) => [mode.textContent, mode.title])).toEqual(x.modes)
      expect(modeButtons().map((mode) => mode.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false', 'false'])
      for (const [label, title] of [x.expandAll, x.collapseAll]) {
        expect(button(label).title).toBe(title)
        expect(button(label).disabled).toBe(false)
      }
      expect(button(x.expandChanges[0]).title).toBe(x.expandChanges[1])
      expect(status()).toBeNull()
      expect(container.textContent).not.toContain(x.reset[0])
      expectLanguage(locale)
    })

    it('liest die Beschriftung der Filtermodi aus dem Wörterbuch, nicht aus TREE_FILTER_MODES', () => {
      const modes = MESSAGES[locale].tree.toolbar.modes
      show({}, locale)

      expect(modeButtons()).toHaveLength(TREE_FILTER_MODES.length)
      TREE_FILTER_MODES.forEach((mode, index) => {
        expect(modeButtons()[index].textContent).toBe(modes[mode.id].label)
        expect(modeButtons()[index].title).toBe(modes[mode.id].hint)
      })
    })

    it('nennt bei aktiver Suche die Treffer je Baum und sperrt das Auf- und Zuklappen', () => {
      show({ filter: { query: 'abc', mode: 'all' }, counts: COUNTS }, locale)

      expect(status()?.textContent).toBe(x.counts)
      expect(status()?.querySelector('strong')?.textContent).toBe(x.counts.split(' ')[0])
      for (const [label] of [x.expandAll, x.collapseAll, x.expandChanges]) {
        expect(button(label).disabled).toBe(true)
        expect(button(label).title).toBe(x.whileFiltering)
      }
      expect(button(x.reset[0]).title).toBe(x.reset[1])
      expectLanguage(locale)
    })

    it('erklärt, dass es noch keine geplanten Änderungen gibt', () => {
      show({ hasChanges: false }, locale)

      expect(button(x.expandChanges[0]).disabled).toBe(true)
      expect(button(x.expandChanges[0]).title).toBe(x.expandChanges[2])
      expectLanguage(locale)
    })

    it('zeigt den Pfad bis zur fokussierten Stelle und springt zurück', () => {
      show({ focusPath: FOCUS_PATH }, locale)

      const nav = container.querySelector('nav')!
      expect(nav.getAttribute('aria-label')).toBe(x.focusRegion)
      expect(nav.querySelector('span.font-semibold')?.textContent).toBe(x.focusLabel)
      expect(button(x.focusRoot[0]).title).toBe(x.focusRoot[1])
      expect([...nav.querySelectorAll('li')].map((item) => item.textContent)).toEqual([x.focusRoot[0], 'Unit X', 'Unit Y', 'Unit Z'])
      // Die letzte Stelle ist der Fokus selbst: kein Knopf, sondern die aktuelle Position
      expect(nav.querySelector('[aria-current="location"]')?.textContent).toBe('Unit Z')
      expect(button('Unit Z')).toBeUndefined()
      expectLanguage(locale)

      act(() => button(x.focusRoot[0]).click())
      expect(callbacks.onFocusCrumb).toHaveBeenLastCalledWith(null)
      act(() => button('Unit Y').click())
      expect(callbacks.onFocusCrumb).toHaveBeenLastCalledWith('P005')
      act(() => button(x.focusClear).click())
      expect(callbacks.onFocusCrumb).toHaveBeenLastCalledWith(null)
      expect(callbacks.onFocusCrumb).toHaveBeenCalledTimes(3)
    })

    it('meldet Suchtext und Filtermodus; „zurücksetzen“ leert beides', () => {
      show({}, locale)

      type(searchInput(), 'abc')
      expect(callbacks.onFilterChange).toHaveBeenLastCalledWith({ query: 'abc', mode: 'all' })

      // Der getippte Text bleibt beim Wechsel des Modus erhalten.
      act(() => modeButtons()[1].click())
      expect(callbacks.onFilterChange).toHaveBeenLastCalledWith({ query: 'abc', mode: 'changes' })
      act(() => modeButtons()[3].click())
      expect(callbacks.onFilterChange).toHaveBeenLastCalledWith({ query: 'abc', mode: 'conflicts' })

      // Der Filter gehört der App: erst mit ihrem neuen Filter erscheinen „Treffer“ und die Schaltfläche zum Zurücksetzen.
      show({ filter: { query: 'abc', mode: 'conflicts' }, counts: COUNTS }, locale)
      expect(modeButtons().map((mode) => mode.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false', 'true'])
      act(() => button(x.reset[0]).click())
      expect(callbacks.onFilterChange).toHaveBeenLastCalledWith(NO_TREE_FILTER)
      expect(searchInput().value).toBe('')
    })

    it('ruft Alles aufklappen, Alles zuklappen und „Nur geänderte Äste“ auf', () => {
      show({}, locale)

      act(() => button(x.expandAll[0]).click())
      act(() => button(x.collapseAll[0]).click())
      act(() => button(x.expandChanges[0]).click())

      expect(callbacks.onExpandAll).toHaveBeenCalledOnce()
      expect(callbacks.onCollapseAll).toHaveBeenCalledOnce()
      expect(callbacks.onExpandChanges).toHaveBeenCalledOnce()
    })

    it('zeigt „Filter wird angewandt …“, solange der Filter im Hintergrund berechnet wird', () => {
      act(() =>
        root.render(
          locale === 'de' ? (
            <Host />
          ) : (
            <I18nProvider locale={locale} storage={null}>
              <Host />
            </I18nProvider>
          ),
        ),
      )

      type(searchInput(), 'hang')

      expect(status()?.textContent).toBe(x.applying)
      expectLanguage(locale)
    })
  })

  describe('Zahlen und Mehrzahl der Trefferzeile', () => {
    const counts = (sollTotal: number, sollShown = sollTotal) => ({ ist: { shown: 3, total: 12 }, soll: { shown: sollShown, total: sollTotal } })
    const active: TreeFilterState = { query: 'abc', mode: 'all' }

    it('bleibt im Deutschen unverändert: „Stellen“ auch bei einer einzigen', () => {
      show({ filter: active, counts: counts(1) }, 'de')

      expect(status()?.textContent).toContain('SOLL 1 von 1 Stellen')
    })

    it('beugt „position“ im Englischen nach der Zahl der Stellen im SOLL', () => {
      show({ filter: active, counts: counts(1) }, 'en')
      expect(status()?.textContent).toContain('target 1 of 1 position ·')
      show({ filter: active, counts: counts(2, 1) }, 'en')
      expect(status()?.textContent).toContain('target 1 of 2 positions ·')
    })

    it('beugt „poste“ im Französischen: Null und Eins im Singular, ab Zwei im Plural', () => {
      for (const [total, word] of [
        [0, 'poste'],
        [1, 'poste'],
        [2, 'postes'],
      ] as const) {
        show({ filter: active, counts: counts(total, 0) }, 'fr')
        expect(status()?.textContent).toContain(`cible 0 sur ${total} ${word} ·`)
      }
    })

    it('trennt Tausender in der Schreibweise der Sprache', () => {
      const big = { ist: { shown: 1234, total: 12345 }, soll: { shown: 2, total: 1500 } }

      show({ filter: active, counts: big }, 'de')
      expect(status()?.textContent).toContain('IST 1.234 von 12.345 · SOLL 2 von 1.500 Stellen')
      show({ filter: active, counts: big }, 'en')
      expect(status()?.textContent).toContain('current 1,234 of 12,345 · target 2 of 1,500 positions')
      show({ filter: active, counts: big }, 'fr')
      expect(status()?.textContent).toMatch(/actuel 1[\u00A0\u202F]234 sur 12[\u00A0\u202F]345 · cible 2 sur 1[\u00A0\u202F]500 postes/)
    })
  })

  it('hält die deutschen Beschriftungen des Wörterbuchs und die Konstante TREE_FILTER_MODES gleich', () => {
    for (const mode of TREE_FILTER_MODES) expect(MESSAGES.de.tree.toolbar.modes[mode.id]).toEqual({ label: mode.label, hint: mode.hint })
    expect(Object.keys(MESSAGES.de.tree.toolbar.modes).sort()).toEqual(TREE_FILTER_MODES.map((mode) => mode.id).sort())
  })

  it('zeigt auf Deutsch mit ausdrücklicher Sprachwahl dasselbe wie ohne', () => {
    const withoutProvider = () => {
      show({ filter: { query: 'abc', mode: 'brOnly' }, counts: COUNTS, focusPath: FOCUS_PATH })
      return container.innerHTML
    }
    const german = withoutProvider()
    act(() =>
      root.render(
        <I18nProvider locale="de" storage={null}>
          {toolbar({ filter: { query: 'abc', mode: 'brOnly' }, counts: COUNTS, focusPath: FOCUS_PATH })}
        </I18nProvider>,
      ),
    )

    expect(container.innerHTML).toBe(german)
  })
})
