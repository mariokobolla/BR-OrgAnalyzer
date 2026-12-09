// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { HelpDialog } from './HelpDialog.tsx'

/**
 * Kurzanleitung, Farblegende und Tastenkürzel in drei Sprachen. Die Versionsangabe im Fuß stammt aus `src/version.ts`; ihr Tooltip
 * nennt die dortige Anmerkung der Fassung unverändert (Entwicklerhinweis, keine Oberflächentexte).
 */

const README = 'https://github.com/mariokobolla/BR-OrgAnalyzer#readme'

describe('HelpDialog', () => {
  let container: HTMLDivElement
  let root: Root
  const onClose = vi.fn()

  beforeAll(() => {
    // jsdom kennt `<dialog>`, aber weder `showModal()` noch `close()`.
    const dialog = HTMLDialogElement.prototype
    dialog.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '')
    }
    dialog.close = function close(this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    }
  })

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    onClose.mockClear()
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  const show = (locale?: Locale) =>
    act(() =>
      root.render(
        locale === undefined ? (
          <HelpDialog onClose={onClose} />
        ) : (
          <I18nProvider locale={locale} storage={null}>
            <HelpDialog onClose={onClose} />
          </I18nProvider>
        ),
      ),
    )

  const texts = (selector: string) => [...container.querySelectorAll(selector)].map((element) => element.textContent)
  const dialog = () => container.querySelector('dialog')!
  /** Namen der Farben: die ersten fünf stehen offen, die weiteren hinter „Weitere Kennzeichnungen anzeigen“ */
  const colorNames = () => texts('section[aria-labelledby$="-colors"] li > span:first-child')
  const closeButton = () => container.querySelector<HTMLButtonElement>('div.border-t > button')!

  it('öffnet als modaler Dialog und schließt mit dem Knopf unten', () => {
    show()

    expect(dialog().hasAttribute('open')).toBe(true)
    expect(dialog().getAttribute('aria-labelledby')).toBe(container.querySelector('h2')?.id)

    act(() => closeButton().click())
    expect(dialog().hasAttribute('open')).toBe(false)
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('zeigt auf Deutsch Kurzanleitung, Farblegende, Tastenkürzel und PowerPoint-Hinweise wie bisher', () => {
    show()

    expect(container.querySelector('h2')?.textContent).toBe('Kurzanleitung & Farblegende')
    expect(texts('h3')).toEqual([
      'In drei Schritten zur Beschlussvorlage',
      'Farben im Organigramm',
      'Tastenkürzel',
      'Restrukturierungs-Cockpit & TSA',
      'PowerPoint im Firmendesign',
    ])
    expect(texts('ol strong')).toEqual(['IST erfassen:', 'SOLL planen:', 'Prüfen, beschließen und weitergeben:'])
    expect(container.querySelector('ol li:first-child span:last-child')?.textContent).toBe(
      'IST erfassen: Stellen per Schnelleingabe, CSV oder aus Excel einfügen – oder eine leere Organisation beginnen und im IST-Baum Kacheln anlegen. ' +
        'Personalnummern ordnen Personen eindeutig zu; mehrere Personen auf einer Stelle (Teilzeit, Job-Sharing) erfasst „Stelle bearbeiten“.',
    )
    expect(colorNames()).toEqual(['Gelb', 'Grün', 'Lila', 'Rot', 'Blau', 'Orange', 'Petrol', 'Himmelblau', 'Bernstein', 'Indigo', 'Grau'])
    expect(container.textContent).toContain('Versetzung (§ 99 BetrVG): Wechsel von Stelle, Führungskraft, Abteilung oder Standort.')
    expect(container.textContent).toContain('Führungsspanne über 8 direkte Mitarbeitende.')
    expect(container.querySelector('details summary')?.textContent).toBe('Weitere Kennzeichnungen anzeigen')
    expect(texts('dt kbd')).toEqual(['Strg + Z', 'Strg + Y oder Strg + Umschalt + Z', 'Strg + F', 'Esc'])
    expect(texts('dd')).toEqual([
      'Letzte Änderung rückgängig machen',
      'Rückgängig gemachte Änderung wiederholen',
      'Suche über den Bäumen (im Reiter „Organigramm“)',
      'Menü oder Dialog schließen',
    ])
    expect(texts('section[aria-labelledby$="-pptx"] strong')).toEqual(['Design laden:', 'Logo und Master der Vorlage:'])
    expect(container.textContent).toContain('Start → Neue Folie → „Folien wiederverwenden …“')
    expect(container.querySelector('p.ring-1')?.textContent).toBe(
      'Alle Daten bleiben im Browser auf diesem Rechner; es werden keine Daten an einen Server übertragen. Die ausführliche Dokumentation steht in der README des Projekts.',
    )
    expect(container.querySelector('a')?.getAttribute('href')).toBe(README)
    expect(container.querySelector('div.border-t > div')?.textContent).toMatch(/^Version/)
    expect(closeButton().textContent).toBe('Schließen')
    expect(countGermanFragments(dialog())).toBeGreaterThan(0)
  })

  it('beschreibt auf Deutsch das Restrukturierungs-Cockpit: Gesellschaften, Bilanzen, TSA, Explorer mit Tasten, Frist des Übergangsmandats', () => {
    show()

    const section = container.querySelector('section[aria-labelledby$="-cockpit"]')!

    expect(texts('section[aria-labelledby$="-cockpit"] strong')).toEqual([
      'Bank SE und Käufer-Niederlassung:',
      'Drei Bilanzen:',
      'TSA und Mindestbedarf:',
      'Szenarien:',
      'Organisationsexplorer:',
      'Übergangsmandat:',
      'Ausschreibung (§ 93 BetrVG):',
      'Beschlussvorlage 1 und 2:',
    ])
    // Rechtshinweis: höchstens sechs Monate, durch Vereinbarung um bis zu sechs weitere verlängerbar
    expect(section.textContent).toContain(
      'Das Mandat endet spätestens sechs Monate nach dem Stichtag; durch Betriebsvereinbarung oder Tarifvertrag lässt es sich um bis zu sechs weitere Monate verlängern',
    )
    // Die Tasten des Explorers stehen wie in seinem eigenen Hinweis, damit beide nicht auseinanderlaufen.
    expect(section.textContent).toContain(MESSAGES.de.explorer.grid.keysEdit)
    expect(section.textContent).toContain('Beschlussvorlage 1 gehört zur Bank SE, Beschlussvorlage 2 zur Käufer-Niederlassung')
    expect(section.textContent).toContain('IST = Verbleib + TSA + Übergang + Abbau')
    // Die Kurzliste der Kürzel bleibt unberührt: Der Abschnitt nutzt weder Definitionsliste noch Tastensymbole.
    expect(section.querySelector('dt, dd, kbd')).toBeNull()
  })

  describe.each([
    {
      locale: 'en' as const,
      title: 'Quick guide & colour legend',
      headings: [
        'Three steps to the resolution template',
        'Colours in the org chart',
        'Keyboard shortcuts',
        'Restructuring cockpit & TSA',
        'PowerPoint in the corporate design',
      ],
      steps: ['Record the current state:', 'Plan the target state:', 'Review, decide and share:'],
      firstStep:
        'Record the current state: Paste positions via quick input, CSV or from Excel – or start with an empty organisation and create tiles in the current tree. ' +
        'Personnel numbers match persons unambiguously; several persons on one position (part-time, job sharing) are recorded with “Edit position”.',
      colors: ['Yellow', 'Green', 'Purple', 'Red', 'Blue', 'Orange', 'Teal', 'Sky blue', 'Amber', 'Indigo', 'Grey'],
      samples: [
        'Transfer (§ 99 BetrVG): change of position, manager, department or location.',
        'Span of control over 8 direct reports.',
        'Higher grading (§ 99 BetrVG). Violet stands for other gradings and regradings, rose for a lower grading.',
      ],
      toggle: 'Show further colour codes',
      keys: ['Ctrl + Z', 'Ctrl + Y or Ctrl + Shift + Z', 'Ctrl + F', 'Esc'],
      actions: [
        'Undo the last change',
        'Redo the undone change',
        'Search above the trees (in the “Org chart” tab)',
        'Close menu or dialog',
      ],
      powerpoint: ['Load design:', 'Template logo and master:'],
      cockpit: [
        'Bank SE and buyer branch:',
        'Three balances:',
        'TSA and minimum demand:',
        'Scenarios:',
        'Organisation explorer:',
        'Transitional mandate:',
        'Job posting (§ 93 BetrVG):',
        'Resolution templates 1 and 2:',
      ],
      mandateNote:
        'The mandate ends at the latest six months after the transfer date; a works agreement or collective agreement can extend it by up to six further months, i.e. to twelve at most.',
      reuse: 'Home → New Slide → “Reuse Slides …”, choose the exported file and leave “Keep source formatting” switched off.',
      menu: '“Export / Share” → “Load PowerPoint design from template …”',
      privacy:
        'All data stays in the browser on this computer; no data is transmitted to a server. The detailed documentation is in the project README.',
      close: 'Close',
      tooltip: /^v\S+ from \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}\n/,
      copy: 'Copy version details',
    },
    {
      locale: 'fr' as const,
      title: 'Guide rapide & légende des couleurs',
      headings: [
        'En trois étapes vers le modèle de décision',
        'Couleurs dans l’organigramme',
        'Raccourcis clavier',
        'Cockpit de restructuration & TSA',
        'PowerPoint dans le design de l’entreprise',
      ],
      steps: ['Saisir la situation actuelle\u00A0:', 'Planifier la situation cible\u00A0:', 'Vérifier, décider et partager\u00A0:'],
      firstStep:
        'Saisir la situation actuelle\u00A0: Coller les postes par saisie rapide, CSV ou depuis Excel – ou démarrer avec une organisation vide et créer des tuiles dans l’arbre actuel. ' +
        'Les matricules associent les personnes sans ambiguïté\u00A0; plusieurs personnes sur un même poste (temps partiel, partage de poste) se saisissent avec «\u00A0Modifier le poste\u00A0».',
      colors: ['Jaune', 'Vert', 'Mauve', 'Rouge', 'Bleu', 'Orange', 'Bleu pétrole', 'Bleu ciel', 'Ambre', 'Indigo', 'Gris'],
      samples: [
        'Mutation (§ 99 BetrVG)\u00A0: changement de poste, de supérieur hiérarchique, de département ou de site.',
        'Périmètre d’encadrement de plus de 8 subordonnés directs.',
        'Reclassement à la hausse (§ 99 BetrVG). Le violet désigne les autres classements et reclassements, le rose un reclassement à la baisse.',
      ],
      toggle: 'Afficher d’autres codes couleur',
      keys: ['Ctrl + Z', 'Ctrl + Y ou Ctrl + Maj + Z', 'Ctrl + F', 'Échap'],
      actions: [
        'Défaire la dernière modification',
        'Rétablir la modification défaite',
        'Recherche au-dessus des arbres (dans l’onglet «\u00A0Organigramme\u00A0»)',
        'Fermer le menu ou la boîte de dialogue',
      ],
      powerpoint: ['Charger le design\u00A0:', 'Logo et masque du modèle\u00A0:'],
      cockpit: [
        'Bank SE et succursale de l’acquéreur\u00A0:',
        'Trois bilans\u00A0:',
        'TSA et besoin minimal\u00A0:',
        'Scénarios\u00A0:',
        'Explorateur de l’organisation\u00A0:',
        'Mandat transitoire\u00A0:',
        'Publications de postes (§ 93 BetrVG)\u00A0:',
        'Modèles de décision 1 et 2\u00A0:',
      ],
      mandateNote:
        'Le mandat prend fin au plus tard six mois après la date du transfert\u00A0; un accord d’entreprise ou une convention collective peut le prolonger de six mois supplémentaires au plus, soit douze mois au maximum.',
      reuse:
        'Accueil → Nouvelle diapositive → «\u00A0Réutiliser les diapositives …\u00A0», choisir le fichier exporté et laisser «\u00A0Conserver la mise en forme source\u00A0» désactivé.',
      menu: '«\u00A0Export / Partage\u00A0» → «\u00A0Charger le design PowerPoint depuis un modèle …\u00A0»',
      privacy:
        'Toutes les données restent dans le navigateur sur cet ordinateur\u00A0; aucune donnée n’est transmise à un serveur. La documentation détaillée se trouve dans le README du projet.',
      close: 'Fermer',
      tooltip: /^v\S+ du \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}\n/,
      copy: 'Copier les informations de version',
    },
  ])('bei Oberfläche in $locale', (expected) => {
    const { locale } = expected

    it('schreibt Überschriften, Schritte, Farben und Tastenkürzel in der Sprache, ohne deutschen Text', () => {
      show(locale)

      expect(container.querySelector('h2')?.textContent).toBe(expected.title)
      expect(texts('h3')).toEqual(expected.headings)
      expect(texts('ol strong')).toEqual(expected.steps)
      expect(container.querySelector('ol li:first-child span:last-child')?.textContent).toBe(expected.firstStep)
      expect(colorNames()).toEqual(expected.colors)
      for (const sample of expected.samples) expect(container.textContent).toContain(sample)
      expect(container.querySelector('details summary')?.textContent).toBe(expected.toggle)
      expect(texts('dt kbd')).toEqual(expected.keys)
      expect(texts('dd')).toEqual(expected.actions)
      expectNoGerman(dialog(), locale)
    })

    it('beschreibt den PowerPoint-Weg mit den Bezeichnungen der Oberfläche und der Programmoberfläche', () => {
      show(locale)

      expect(texts('section[aria-labelledby$="-pptx"] strong')).toEqual(expected.powerpoint)
      expect(container.textContent).toContain(expected.reuse)
      expect(container.textContent).toContain(expected.menu)
      expectNoGerman(dialog(), locale)
    })

    it('beschreibt das Restrukturierungs-Cockpit in der Sprache: Punkte, Frist des Übergangsmandats und die Tasten des Explorers', () => {
      show(locale)

      const section = container.querySelector('section[aria-labelledby$="-cockpit"]')!
      expect(texts('section[aria-labelledby$="-cockpit"] strong')).toEqual(expected.cockpit)
      expect(section.textContent).toContain(expected.mandateNote)
      expect(section.textContent).toContain(MESSAGES[locale].explorer.grid.keysEdit)
      expect(section.querySelector('dt, dd, kbd')).toBeNull()
      expectNoGerman(dialog(), locale)
    })

    it('nennt Datenschutz, Dokumentation und Version in der Sprache und schließt mit dem Knopf', () => {
      show(locale)

      expect(container.querySelector('p.ring-1')?.textContent).toBe(expected.privacy)
      expect(container.querySelector('a')?.getAttribute('href')).toBe(README)
      expect(container.querySelector('div.border-t > div')?.textContent).toMatch(/^Version/)
      expect(closeButton().textContent).toBe(expected.close)

      act(() => closeButton().click())
      expect(onClose).toHaveBeenCalledOnce()
    })

    it('bringt die Versionsangabe mit Tooltip und Kopierknopf in der Sprache', () => {
      show(locale)

      const badge = container.querySelector('div.border-t span.font-mono')!
      expect(badge.getAttribute('title')).toMatch(expected.tooltip)
      expect(badge.querySelector('button')?.getAttribute('aria-label')).toBe(expected.copy)
    })
  })
})
