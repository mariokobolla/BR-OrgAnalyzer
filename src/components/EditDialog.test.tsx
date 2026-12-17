// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useI18n } from '../i18n/context.ts'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { LOCALES, type Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { STRUCTURE_ROLES, STRUCTURE_ROLE_HINTS, STRUCTURE_ROLE_LABELS } from '../utils/structureRole.ts'
import type { NodeAttributes } from '../utils/treeEdit.ts'
import { EditDialog, type ManagerOption } from './EditDialog.tsx'
import { LanguageSwitch } from './LanguageSwitch.tsx'

/** Neutrale Daten: Namen und Bezeichnungen bleiben in jeder Sprache stehen und stören die Prüfung auf deutschen Text nicht. */
const POSITION: NodeAttributes = {
  name: 'Alpha',
  personnelNumber: undefined,
  title: 'Role A',
  structureRole: undefined,
  fte: undefined,
  positionCapacity: undefined,
  occupants: undefined,
  suggestedOccupants: undefined,
  grade: 9,
  location: 'FRA',
  department: 'Unit A',
  isInternal: true,
}

const MANAGERS: readonly ManagerOption[] = [
  { id: 'P1', label: 'P1 Role B', department: 'Unit B' },
  { id: 'P2', label: 'P2 Role C', department: '' },
]

/** Zwei Personen mit zusammen 110 % der Kapazität (Überbelegung) und ein Besetzungsvorschlag. */
const OVERBOOKED: Partial<NodeAttributes> = {
  name: 'Alpha / Beta',
  occupants: [
    { name: 'Alpha', personnelNumber: 'a1', fte: 0.6, isInternal: true },
    { name: 'Beta', fte: 0.5, isInternal: false },
  ],
  suggestedOccupants: [{ name: 'Gamma', fte: 0.5, isInternal: false }],
}

/** Eine 60-%-Kraft auf einer Stelle mit der Kapazität 1,0 (Teilvakanz von 40 %). */
const PART_VACANT: Partial<NodeAttributes> = { name: 'Alpha', fte: 0.6, positionCapacity: 1 }

// ---------------------------------------------------------------------------------------------------------------------
// Deutsch: Alle Texte und Beschriftungen des Dialogs in Dokumentreihenfolge, wie sie vor der Übersetzung im Quelltext standen.
// ---------------------------------------------------------------------------------------------------------------------

const DE_HEADING = 'Stelle P003 bearbeiten · IST'

const DE_ROLE_OPTIONS = [
  'Automatisch aus Titel ableiten',
  'Vorstand',
  'Bereichsleitung (Ebene 1)',
  'Abteilungsleitung (Ebene 2)',
  'Gruppenleitung (Ebene 3)',
  'Team-/Sachgebietsleitung',
  'Fachstruktur',
]

const DE_ROLE_NOT_DETECTED = 'Im Titel nicht erkannt: Die Prüfung schätzt die Rolle aus Unterstellten und Grade.'

/** Kennzeichnung als Stelle leitender Angestellter: Beschriftung und Hinweis */
const DE_EXECUTIVE = [
  'Stelle für leitende Angestellte (§ 5 Abs. 3 BetrVG)',
  'Maßnahmen sind dem Betriebsrat mitzuteilen (§ 105 BetrVG) statt zustimmungspflichtig nach § 99 BetrVG; keine ' +
    'Ausschreibung nach § 93 BetrVG, keine Verbleibsanfrage. Nur ankreuzen, wenn der Status nach Arbeitsvertrag und ' +
    'tatsächlicher Stellung vorliegt – die Bezeichnung allein genügt nicht.',
]

/** Von „Titel / Funktion“ bis „Grade“: in der Einzelansicht und bei mehreren Personen gleich */
const DE_COMMON_FIELDS = [
  'Titel / Funktion',
  'Führungskraft',
  '– keine (oberste Ebene) –',
  'P1 Role B',
  'P2 Role C',
  'Abteilung / Einheit',
  'placeholder: geerbt: Unit B',
  'Leer lassen, um die Abteilung der Führungskraft zu übernehmen.',
  'Standort',
  'BR-Zuständigkeit: FRA, DUS, HAM, ESS, HAN, MUE, BRE, ROT',
  'Grade',
  '– ohne –',
  '7',
  '8',
  '9',
  '10',
]

const DE_SINGLE = [
  DE_HEADING,
  'Name',
  'placeholder: leer, „vakant“ oder „N.N.“ = vakante Stelle',
  'Personalnummer',
  'placeholder: optional, z. B. b10003',
  'Ordnet die Person im Vergleich eindeutig zu, auch bei einem Stellenwechsel. Name und Personalnummer leer = vakant.',
  ...DE_COMMON_FIELDS,
  'Beschäftigung',
  'intern',
  'extern',
  'OHB-Strukturrolle',
  ...DE_ROLE_OPTIONS,
  DE_ROLE_NOT_DETECTED,
  ...DE_EXECUTIVE,
  'FTE / Stellenanteil',
  'Kapazität der Stelle: 1,0 = Vollzeit, höchstens 1,0 (z. B. 0,5 = halbe Stelle).',
  'title: Mehrere Personen mit Teilzeit teilen sich eine Planstelle (Job-Sharing, Kapazität höchstens 1,0 FTE)',
  'Mehrere Personen / Teilzeit (Job-Sharing) erfassen',
  'Abbrechen',
  'Übernehmen',
]

const deRow = (position: number) => [
  `aria-label: Name der Besetzung ${position}`,
  'placeholder: Name',
  `aria-label: Personalnummer der Besetzung ${position}`,
  'placeholder: Personalnummer',
  `aria-label: Arbeitszeitanteil der Besetzung ${position} in Prozent`,
  `aria-label: Beschäftigung der Besetzung ${position}`,
  'intern',
  'extern',
  `aria-label: Besetzung ${position} entfernen`,
  'title: Besetzung entfernen',
]

const DE_SHARED = [
  DE_HEADING,
  'Besetzung der Planstelle (n:1, Teilzeit / Job-Sharing)',
  'Die Kapazität einer Stelle beträgt höchstens 1,0 FTE (100 %); mehrere Personen teilen sie sich mit ihrem Arbeitszeitanteil. Eine Überbelegung wird als Governance-Warnung gemeldet, sperrt aber nichts.',
  'Stellenkapazität (%)',
  'Einheit der Eingabe',
  'Eingabe in:',
  'Prozent (10–100 %)',
  'FTE (0,1–1,0)',
  'Name',
  'Personalnummer',
  'Anteil (%)',
  'Beschäftigung',
  ...deRow(1),
  ...deRow(2),
  'Weitere Person / Teilzeitkraft',
  '2 Personen · belegt 110 % (1,1 FTE) von 100 % Kapazität – Überbelegung (Ziff. 6 Kompetenzordnung), wird als Warnung gemeldet.',
  ...DE_COMMON_FIELDS,
  'OHB-Strukturrolle',
  ...DE_ROLE_OPTIONS,
  DE_ROLE_NOT_DETECTED,
  ...DE_EXECUTIVE,
  'Besetzungsvorschläge (§ 613a-Zuordnung, optional)',
  'Vorgeschlagene Personen für diese Stelle, z. B. beim Übergang zu einem neuen Arbeitgeber. Die Stelle bleibt formal vakant (Ausschreibung § 93 BetrVG), bis ein Vorschlag mit „Vorschlag übernehmen“ besetzt wird.',
  'aria-label: Name des Besetzungsvorschlags 1',
  'placeholder: Name',
  'aria-label: Personalnummer des Besetzungsvorschlags 1',
  'placeholder: Personalnummer',
  'aria-label: Arbeitszeitanteil des Besetzungsvorschlags 1 in Prozent',
  'aria-label: Beschäftigung des Besetzungsvorschlags 1',
  'intern',
  'extern',
  'aria-label: Besetzungsvorschlag 1 entfernen',
  'title: Besetzungsvorschlag entfernen',
  'Besetzungsvorschlag hinzufügen (Anteil in %)',
  'Abbrechen',
  'Übernehmen',
]

// ---------------------------------------------------------------------------------------------------------------------
// Feste Erwartungen je Sprache; sie stehen hier ausgeschrieben, damit ein versehentlich geänderter Text auffällt.
// ---------------------------------------------------------------------------------------------------------------------

const ERRORS: Readonly<
  Record<Locale, { taken: string; fte: string; capacity: string; share: string; shareFte: string; duplicate: string }>
> = {
  de: {
    taken:
      'Diese Personalnummer ist bereits an Stelle P7 vergeben. Hat die Person beide Stellen inne (Personalunion), hier nur ' +
      'den Namen eintragen.',
    fte: 'Der Stellenanteil muss zwischen 0,1 und 1,0 liegen.',
    capacity: 'Die Stellenkapazität muss in Prozent (10 bis 100 %) angegeben werden.',
    share: 'Der Anteil muss in Prozent (10 bis 100 %) angegeben werden.',
    shareFte: 'Der Anteil muss in FTE (0,1 bis 1,0) angegeben werden.',
    duplicate: 'Diese Personalnummer steht in einer anderen Zeile derselben Stelle.',
  },
  en: {
    taken:
      'This personnel number is already assigned to position P7. If the person holds both positions (personal union), enter ' +
      'only the name here.',
    fte: 'The position share must be between 0.1 and 1.0.',
    capacity: 'The position capacity must be entered in percent (10 to 100%).',
    share: 'The share must be entered in percent (10 to 100%).',
    shareFte: 'The share must be entered in FTE (0.1 to 1.0).',
    duplicate: 'This personnel number appears in another row of the same position.',
  },
  fr: {
    taken:
      'Ce matricule est déjà attribué au poste P7. Si la personne occupe les deux postes (union personnelle), n’indiquer ' +
      'ici que le nom.',
    fte: 'La quote-part du poste doit être comprise entre 0,1 et 1,0.',
    capacity: 'La capacité du poste doit être indiquée en pourcentage (10 à 100\u00A0%).',
    share: 'La quote-part doit être indiquée en pourcentage (10 à 100\u00A0%).',
    shareFte: 'La quote-part doit être indiquée en ETP (0,1 à 1,0).',
    duplicate: 'Ce matricule figure sur une autre ligne du même poste.',
  },
}

/** Zeile unter der Liste der Personen: Anzahl, Belegung (Prozent und FTE nach der Schreibweise der Sprache) und Zusatz */
const STATUS: Readonly<Record<Locale, { zero: string; one: string; full: string; part: string; over: string }>> = {
  de: {
    zero: '0 Personen · belegt 0 % (0,0 FTE) von 100 % Kapazität',
    one: '1 Person · belegt 100 % (1,0 FTE) von 100 % Kapazität',
    full: '2 Personen · belegt 100 % (1,0 FTE) von 100 % Kapazität',
    part: '1 Person · belegt 60 % (0,6 FTE) von 100 % Kapazität – Teilvakanz: 40 % frei (Ausschreibung § 93 BetrVG / Aufstockung § 9 TzBfG prüfen).',
    over: '2 Personen · belegt 110 % (1,1 FTE) von 100 % Kapazität – Überbelegung (Ziff. 6 Kompetenzordnung), wird als Warnung gemeldet.',
  },
  en: {
    zero: '0 persons · occupied 0% (0.0 FTE) of 100% capacity',
    one: '1 person · occupied 100% (1.0 FTE) of 100% capacity',
    full: '2 persons · occupied 100% (1.0 FTE) of 100% capacity',
    part: '1 person · occupied 60% (0.6 FTE) of 100% capacity – part-vacancy: 40% free (check internal posting § 93 BetrVG / increase in working hours § 9 TzBfG).',
    over: '2 persons · occupied 110% (1.1 FTE) of 100% capacity – over-occupancy (no. 6 of the Competence Regulations, Kompetenzordnung), reported as a warning.',
  },
  fr: {
    zero: '0 personne · occupation\u00A0: 0\u00A0% (0,0 ETP) sur 100\u00A0% de capacité',
    one: '1 personne · occupation\u00A0: 100\u00A0% (1,0 ETP) sur 100\u00A0% de capacité',
    full: '2 personnes · occupation\u00A0: 100\u00A0% (1,0 ETP) sur 100\u00A0% de capacité',
    part: '1 personne · occupation\u00A0: 60\u00A0% (0,6 ETP) sur 100\u00A0% de capacité – vacance partielle\u00A0: 40\u00A0% libre (vérifier la publication interne § 93 BetrVG / l’augmentation du temps de travail § 9 TzBfG).',
    over: '2 personnes · occupation\u00A0: 110\u00A0% (1,1 ETP) sur 100\u00A0% de capacité – sur-occupation (point 6 du règlement des compétences, Kompetenzordnung), signalée comme avertissement.',
  },
}

const CONCRETE = {
  en: {
    labels: [
      'Name',
      'Personnel number',
      'Title / function',
      'Manager',
      'Department / unit',
      'Location',
      'Grade',
      'Employment',
      'OHB structure role',
      'Position for executive employees (§ 5 para. 3 BetrVG)' +
        'Measures must be notified to the works council (§ 105 BetrVG) instead of requiring consent under § 99 BetrVG; no ' +
        'internal posting under § 93 BetrVG, no retention enquiry. Only tick if the status applies under the employment ' +
        'contract and the actual position – the job title alone is not enough.',
      'FTE / position share',
    ],
    roleOptions: [
      'Derive automatically from title',
      'Management Board',
      'Division Head (level 1)',
      'Department Head (level 2)',
      'Group Head (level 3)',
      'Team / Section Lead',
      'Specialist track',
    ],
    buttons: ['Enter several persons / part-time (job sharing)', 'Cancel', 'Apply'],
    namePlaceholder: 'empty, “vacant” or “N.N.” = vacant position',
    startTitle: 'Several part-time persons share one position (job sharing, capacity at most 1.0 FTE)',
    fteHint: 'Capacity of the position: 1.0 = full-time, at most 1.0 (e.g. 0.5 = half a position).',
    locationHint: 'Works council (BR) jurisdiction: FRA, DUS, HAM, ESS, HAN, MUE, BRE, ROT',
    notDetected: 'Not recognised from the title: the check estimates the role from direct reports and grade.',
    groupLeadHint: '3rd disciplinary management level below the Management Board.',
    detected: 'Recognised from the title: Group Head. 3rd disciplinary management level below the Management Board.',
  },
  fr: {
    labels: [
      'Nom',
      'Matricule',
      'Intitulé / fonction',
      'Supérieur hiérarchique',
      'Département / unité',
      'Site',
      'Grade',
      'Statut',
      'Rôle structurel OHB',
      'Poste de cadre dirigeant (§ 5 al. 3 BetrVG)' +
        'Les mesures doivent être communiquées au comité d’entreprise (§ 105 BetrVG) au lieu d’être soumises à accord selon ' +
        'le § 99 BetrVG\u00A0; pas de publication interne selon le § 93 BetrVG, pas de demande de maintien. Ne cocher que si ' +
        'le statut résulte du contrat de travail et de la position effective – l’intitulé seul ne suffit pas.',
      'ETP / quote-part du poste',
    ],
    roleOptions: [
      'Déduire automatiquement de l’intitulé',
      'Directoire',
      'Direction de division (niveau 1)',
      'Direction de département (niveau 2)',
      'Direction de groupe (niveau 3)',
      'Responsable d’équipe / de domaine',
      'Filière d’expertise',
    ],
    buttons: ['Saisir plusieurs personnes / temps partiel (partage de poste)', 'Annuler', 'Appliquer'],
    namePlaceholder: 'vide, «\u00A0vacant\u00A0» ou «\u00A0N.N.\u00A0» = poste vacant',
    startTitle: 'Plusieurs personnes à temps partiel se partagent un poste (partage de poste, capacité de 1,0 ETP au maximum)',
    fteHint: 'Capacité du poste\u00A0: 1,0 = temps plein, 1,0 au maximum (p. ex. 0,5 = un demi-poste).',
    locationHint: 'Compétence du comité d’entreprise (BR)\u00A0: FRA, DUS, HAM, ESS, HAN, MUE, BRE, ROT',
    notDetected:
      'Non reconnu à partir de l’intitulé\u00A0: le contrôle estime le rôle d’après les subordonnés directs et le grade.',
    groupLeadHint: '3e niveau de direction hiérarchique sous le directoire.',
    detected:
      'Reconnu à partir de l’intitulé\u00A0: Direction de groupe. 3e niveau de direction hiérarchique sous le directoire.',
  },
} as const

/** Alle Texte und Beschriftungen (aria-label, title, placeholder) in Dokumentreihenfolge; je Element die eigenen Textknoten. */
function strings(root: Element): string[] {
  const found: string[] = []
  for (const element of [root, ...root.querySelectorAll('*')]) {
    for (const name of ['aria-label', 'title', 'placeholder']) {
      const value = element.getAttribute(name)
      if (value) found.push(`${name}: ${value}`)
    }
    const own = [...element.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent)
      .join('')
    if (own.trim() !== '') found.push(own)
  }
  return found
}

/** Gibt einen Wert so ein wie ein Mensch: React liest ihn über das native Setzen und das Ereignis (`input` bzw. `change`). */
function enter(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const isSelect = element instanceof HTMLSelectElement
  const prototype = isSelect ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  act(() => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(new Event(isSelect ? 'change' : 'input', { bubbles: true }))
  })
}

const click = (element: HTMLElement) => act(() => element.click())

/** Wie die Anwendung: Die Überschrift entsteht bei jedem Rendern in der aktuellen Sprache. */
function Host(props: Omit<ComponentProps<typeof EditDialog>, 'heading'>) {
  const { t } = useI18n()
  return <EditDialog heading={t.edit.heading.edit('P003', t.edit.heading.side.ist)} {...props} />
}

interface ShowOptions {
  /** Ohne Angabe wie ohne Provider (Deutsch) */
  locale?: Locale
  initial?: Partial<NodeAttributes>
  allowSuggestions?: boolean
  /** Zusätzlich der Sprachumschalter, um die Sprache bei geöffnetem Dialog zu wechseln */
  withSwitch?: boolean
}

describe('EditDialog', () => {
  let container: HTMLDivElement
  let root: Root
  const onSave = vi.fn<(attributes: NodeAttributes, managerId: string | null) => void>()
  const onClose = vi.fn<() => void>()
  /** Jeder Aufruf von `show` öffnet einen frischen Dialog (wie die Anwendung mit `key` je Stelle), statt den alten zu aktualisieren. */
  let opened = 0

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
    onSave.mockClear()
    onClose.mockClear()
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    document.documentElement.lang = ''
  })

  const show = (options: ShowOptions = {}) => {
    const dialog = (
      <Host
        key={opened++}
        initial={{ ...POSITION, ...options.initial }}
        initialManagerId="P1"
        managerOptions={MANAGERS}
        gradeOptions={[7, 8, 9, 10]}
        locationOptions={['FRA', 'DUS']}
        findPersonnelNumberOwner={(number) => (number.toLowerCase() === 'b2' ? 'P7' : null)}
        allowSuggestions={options.allowSuggestions}
        onSave={onSave}
        onClose={onClose}
      />
    )
    act(() =>
      root.render(
        options.locale === undefined ? (
          dialog
        ) : (
          <I18nProvider locale={options.locale} storage={null}>
            {options.withSwitch && <LanguageSwitch />}
            {dialog}
          </I18nProvider>
        ),
      ),
    )
  }

  const dialogElement = () => container.querySelector('dialog')!
  const find = <T extends Element>(selector: string, text: string): T | undefined =>
    [...container.querySelectorAll<T>(selector)].find((element) => element.textContent === text)
  const button = (text: string) => {
    const found = find<HTMLButtonElement>('button', text)
    if (!found) throw new Error(`Keine Schaltfläche „${text}“`)
    return found
  }
  const control = <T extends HTMLElement>(labelText: string) => {
    const label = find<HTMLLabelElement>('label', labelText)
    if (!label) throw new Error(`Kein Feld „${labelText}“`)
    return document.getElementById(label.htmlFor) as T
  }
  const byAria = <T extends HTMLElement>(name: string) => {
    const found = container.querySelector<T>(`[aria-label="${name}"]`)
    if (!found) throw new Error(`Kein Element mit der Beschriftung „${name}“`)
    return found
  }
  const alerts = () => [...container.querySelectorAll('[role="alert"]')].map((element) => element.textContent)
  const status = () => container.querySelector('[role="status"]')?.textContent
  const roleHint = () => container.querySelector('[id$="-role-hint"]')?.textContent

  describe('Deutsch: Texte wie vor der Übersetzung', () => {
    it('zeigt die Einzelansicht mit allen bisherigen Texten, Platzhaltern und Tooltips (ohne Provider und mit Deutsch gleich)', () => {
      show()

      expect(dialogElement().hasAttribute('open')).toBe(true)
      expect(strings(dialogElement())).toEqual(DE_SINGLE)
      // Der Prüfer ist nicht blind: Im deutschen Dialog findet er deutsche Textbausteine.
      expect(countGermanFragments(container)).toBeGreaterThan(0)

      show({ locale: 'de' })
      expect(strings(dialogElement())).toEqual(DE_SINGLE)
    })

    it('zeigt bei mehreren Personen und mit Besetzungsvorschlägen alle bisherigen Texte', () => {
      show({ initial: OVERBOOKED, allowSuggestions: true })

      expect(strings(dialogElement())).toEqual(DE_SHARED)
    })

    it('setzt die Überschrift wie die Anwendung bisher zusammen und erläutert die Rollen wie STRUCTURE_ROLE_HINTS', () => {
      const { edit } = MESSAGES.de
      expect(edit.heading.edit('P003', edit.heading.side.ist)).toBe('Stelle P003 bearbeiten · IST')
      expect(edit.heading.create('P004', edit.heading.side.soll)).toBe('Neue Stelle P004 · SOLL')
      expect(edit.fields.structureRole.hints).toEqual(STRUCTURE_ROLE_HINTS)
      expect(MESSAGES.de.structureRoles).toEqual(STRUCTURE_ROLE_LABELS)
    })

    it('nennt zur gewählten Rolle den bisherigen Hinweis und zur erkannten Rolle ihren Namen davor', () => {
      show()
      expect(roleHint()).toBe(DE_ROLE_NOT_DETECTED)

      for (const role of STRUCTURE_ROLES) {
        enter(control('OHB-Strukturrolle'), role)
        expect(roleHint()).toBe(STRUCTURE_ROLE_HINTS[role])
      }

      enter(control('OHB-Strukturrolle'), '')
      enter(control('Titel / Funktion'), 'Abteilungsleiter Alpha')
      expect(roleHint()).toBe(`Aus dem Titel erkannt: Abteilungsleitung. ${STRUCTURE_ROLE_HINTS.abteilungsleitung}`)
    })
  })

  describe('Wörterbuch des Dialogs in allen Sprachen', () => {
    it('beugt die Anzahl der Personen: Deutsch und Englisch im Singular nur bei 1, Französisch bei 0 und 1', () => {
      const count = (locale: Locale) => [0, 1, 2].map((n) => MESSAGES[locale].edit.shared.status.persons(n))
      expect(count('de')).toEqual(['0 Personen', '1 Person', '2 Personen'])
      expect(count('en')).toEqual(['0 persons', '1 person', '2 persons'])
      expect(count('fr')).toEqual(['0 personne', '1 personne', '2 personnes'])
    })

    it('setzt die Überschrift aus Kennung und Seite zusammen, die die Anwendung dem Dialog übergibt', () => {
      const heading = (locale: Locale) => MESSAGES[locale].edit.heading
      expect(heading('en').edit('P003', heading('en').side.soll)).toBe('Edit position P003 · target')
      expect(heading('en').create('P004', heading('en').side.ist)).toBe('New position P004 · current')
      expect(heading('fr').edit('P003', heading('fr').side.soll)).toBe('Modifier le poste P003 · cible')
      expect(heading('fr').create('P004', heading('fr').side.ist)).toBe('Nouveau poste P004 · actuel')
    })
  })

  describe.each(['en', 'fr'] as const)('%s: übersetzt, ohne deutschen Text', (locale) => {
    const concrete = CONCRETE[locale]

    it('zeigt die Einzelansicht mit übersetzten Feldern, Rollen, Tooltips und Schaltflächen', () => {
      show({ locale })

      expect([...container.querySelectorAll('label')].map((label) => label.textContent)).toEqual(concrete.labels)
      expect([...control<HTMLSelectElement>(concrete.labels[8]).options].map((option) => option.textContent)).toEqual(
        concrete.roleOptions,
      )
      expect([...container.querySelectorAll('button')].map((element) => element.textContent)).toEqual(concrete.buttons)
      expect(button(concrete.buttons[0]).title).toBe(concrete.startTitle)
      expect(control(concrete.labels[0]).getAttribute('placeholder')).toBe(concrete.namePlaceholder)
      expect(container.textContent).toContain(concrete.fteHint)
      expect(container.textContent).toContain(concrete.locationHint)
      expect(roleHint()).toBe(concrete.notDetected)
      expectNoGerman(container, locale)
    })

    it('zeigt bei mehreren Personen und mit Besetzungsvorschlägen Zeilen, Einheiten und die Belegung in der Schreibweise der Sprache', () => {
      show({ locale, initial: OVERBOOKED, allowSuggestions: true })

      expect(status()).toBe(STATUS[locale].over)
      expectNoGerman(container, locale)
      // Eine Stelle mit freier Teilkapazität nennt die Teilvakanz; Prozentangaben stehen im Französischen mit festem Leerzeichen.
      show({ locale, initial: PART_VACANT })
      expect(status()).toBe(STATUS[locale].part)
      expectNoGerman(container, locale)
    })

    it('nennt zur gewählten oder aus dem Titel erkannten Rolle den übersetzten Hinweis', () => {
      show({ locale })
      expect(roleHint()).toBe(concrete.notDetected)

      enter(control(concrete.labels[8]), 'gruppenleitung')
      expect(roleHint()).toBe(concrete.groupLeadHint)

      enter(control(concrete.labels[8]), '')
      enter(control(concrete.labels[2]), 'Gruppenleitung Alpha')
      expect(roleHint()).toBe(concrete.detected)
      expectNoGerman(container, locale)
    })

    it('wechselt bei geöffnetem Dialog die Sprache und behält die Eingaben', () => {
      show({ locale: 'de', withSwitch: true })
      enter(control('Name'), 'Gamma')
      enter(control('Grade'), '10')

      click(button(locale.toUpperCase()))

      expect(control<HTMLInputElement>(concrete.labels[0]).value).toBe('Gamma')
      expect(control<HTMLSelectElement>(concrete.labels[6]).value).toBe('10')
      expect(button(concrete.buttons[2])).toBeDefined()
      expectNoGerman(dialogElement(), locale)
    })
  })

  describe.each(LOCALES)('%s: Verhalten ist in jeder Sprache gleich', (locale) => {
    const { edit, common } = MESSAGES[locale]
    const apply = () => button(common.apply)
    const startSharing = () => click(button(edit.shared.start.label))
    const checkNoGerman = () => {
      if (locale !== 'de') expectNoGerman(container, locale)
    }

    it('übernimmt Name, Grade, Standort und Führungskraft', () => {
      show({ locale })

      enter(control(edit.fields.name.label), 'Gamma')
      enter(control(edit.fields.grade.label), '10')
      enter(control(edit.fields.location.label), 'dus')
      enter(control(edit.fields.manager.label), 'P2')
      click(apply())

      expect(onSave).toHaveBeenCalledExactlyOnceWith({ ...POSITION, name: 'Gamma', grade: 10, location: 'DUS' }, 'P2')
    })

    it('lässt „ohne Grade“ und die Führungsebene „keine“ wählen und nennt die Standorte nur mit ihren Kürzeln', () => {
      show({ locale })

      enter(control(edit.fields.grade.label), '')
      enter(control(edit.fields.manager.label), '')
      click(apply())

      expect(onSave).toHaveBeenCalledExactlyOnceWith({ ...POSITION, grade: null }, null)
      expect([...container.querySelectorAll('datalist option')].map((option) => option.getAttribute('value'))).toEqual(['FRA', 'DUS'])
    })

    it('kennzeichnet die Stelle als Stelle leitender Angestellter und nimmt die Kennzeichnung wieder zurück', () => {
      const executiveBox = () =>
        find<HTMLLabelElement>('label', edit.fields.executive.label + edit.fields.executive.hint)!.querySelector('input')!

      show({ locale })
      expect(executiveBox().checked).toBe(false)
      click(executiveBox())
      click(apply())
      expect(onSave).toHaveBeenLastCalledWith({ ...POSITION, isExecutive: true }, 'P1')

      show({ locale, initial: { isExecutive: true } })
      expect(executiveBox().checked).toBe(true)
      click(executiveBox())
      click(apply())
      expect(onSave).toHaveBeenLastCalledWith({ ...POSITION, isExecutive: undefined }, 'P1')
      checkNoGerman()
    })

    it('meldet eine vergebene Personalnummer und einen ungültigen Stellenanteil und sperrt „Übernehmen“', () => {
      show({ locale })

      enter(control(edit.fields.personnelNumber.label), 'B2')
      expect(alerts()).toEqual([ERRORS[locale].taken])
      expect(apply().disabled).toBe(true)

      enter(control(edit.fields.personnelNumber.label), '')
      enter(control(edit.fields.fte.label), '2')
      expect(alerts()).toEqual([ERRORS[locale].fte])
      expect(apply().disabled).toBe(true)
      click(apply())
      expect(onSave).not.toHaveBeenCalled()
      checkNoGerman()

      enter(control(edit.fields.fte.label), '0.5')
      expect(alerts()).toEqual([])
      click(apply())
      expect(onSave).toHaveBeenCalledExactlyOnceWith({ ...POSITION, fte: 0.5 }, 'P1')
    })

    it('wechselt zu mehreren Personen, rechnet die Einheit um und übernimmt die Besetzungen', () => {
      show({ locale })
      startSharing()

      // Die bisherige Person ist die erste Zeile mit 100 %; das Zurückwechseln ist möglich, solange sie allein die Stelle füllt.
      expect(byAria<HTMLInputElement>(edit.shared.row.name(1)).value).toBe('Alpha')
      expect(byAria<HTMLInputElement>(edit.shared.row.share(1, edit.shared.unit.name.percent)).value).toBe('100')
      expect(status()).toBe(STATUS[locale].one)
      expect(button(edit.shared.back.label).disabled).toBe(false)
      expect(button(edit.shared.back.label).title).toBe(edit.shared.back.title)
      checkNoGerman()

      // Die Einheit wechselt; die Eingabewerte bleiben maschinenlesbar mit Punkt, unabhängig von der Sprache.
      click(find<HTMLLabelElement>('label', edit.shared.unit.option.fte)!.querySelector('input')!)
      expect(control<HTMLInputElement>(edit.shared.capacity(edit.shared.unit.short.fte)).value).toBe('1')
      const fteShare = (position: number) => byAria<HTMLInputElement>(edit.shared.row.share(position, edit.shared.unit.name.fte))
      expect(fteShare(1).value).toBe('1')

      enter(fteShare(1), '0.6')
      expect(status()).toBe(STATUS[locale].part)
      expect(button(edit.shared.back.label).disabled).toBe(true)
      expect(button(edit.shared.back.label).title).toBe(edit.shared.back.blocked)

      enter(byAria(edit.shared.row.name(2)), 'Beta')
      enter(fteShare(2), '0.4')
      expect(status()).toBe(STATUS[locale].full)
      expect(find('button', edit.shared.back.label)).toBeUndefined()
      checkNoGerman()

      click(apply())
      expect(onSave).toHaveBeenCalledExactlyOnceWith(
        {
          ...POSITION,
          name: '',
          personnelNumber: undefined,
          fte: undefined,
          isInternal: true,
          positionCapacity: 1,
          occupants: [
            { name: 'Alpha', fte: 0.6, isInternal: true },
            { name: 'Beta', fte: 0.4, isInternal: true },
          ],
        },
        'P1',
      )
    })

    it('kehrt von mehreren Personen zur Einzelansicht zurück, wenn eine Person die ganze Stelle füllt', () => {
      show({ locale })
      startSharing()

      click(button(edit.shared.back.label))

      expect(control<HTMLInputElement>(edit.fields.name.label).value).toBe('Alpha')
      expect(container.querySelector('fieldset')).toBeNull()
      expect(find('button', edit.shared.start.label)).toBeDefined()
    })

    it('beginnt bei einer Vakanz mit einer leeren Zeile und zählt null Personen in der Mehrzahlform der Sprache', () => {
      show({ locale, initial: { name: '' } })
      startSharing()

      expect(byAria<HTMLInputElement>(edit.shared.row.name(1)).value).toBe('')
      expect(status()).toBe(STATUS[locale].zero)
      expect(button(edit.shared.back.label).disabled).toBe(false)
      checkNoGerman()
    })

    it('meldet ungültige Anteile, doppelte und vergebene Personalnummern sowie eine ungültige Kapazität je Zeile', () => {
      show({ locale, initial: OVERBOOKED })
      const { row } = edit.shared
      expect(status()).toBe(STATUS[locale].over)

      enter(byAria(row.personnelNumber(2)), 'A1')
      expect(alerts()).toEqual([ERRORS[locale].duplicate, ERRORS[locale].duplicate])

      enter(byAria(row.share(2, edit.shared.unit.name.percent)), '5')
      expect(alerts()).toEqual([ERRORS[locale].duplicate, ERRORS[locale].share])

      enter(byAria(row.personnelNumber(1)), 'b2')
      expect(alerts()).toEqual([ERRORS[locale].taken, ERRORS[locale].share])

      enter(control(edit.shared.capacity(edit.shared.unit.short.percent)), '5')
      expect(alerts()).toEqual([ERRORS[locale].capacity, ERRORS[locale].taken, ERRORS[locale].share])
      expect(apply().disabled).toBe(true)
      checkNoGerman()

      click(find<HTMLLabelElement>('label', edit.shared.unit.option.fte)!.querySelector('input')!)
      enter(byAria(row.share(2, edit.shared.unit.name.fte)), '5')
      expect(alerts()).toContain(ERRORS[locale].shareFte)
      checkNoGerman()
    })

    it('erfasst Besetzungsvorschläge nur im SOLL, meldet einen ungültigen Anteil und übernimmt sie', () => {
      show({ locale })
      expect(container.textContent).not.toContain(edit.suggestions.legend)

      show({ locale, allowSuggestions: true })
      expect(container.textContent).toContain(edit.suggestions.legend)
      click(button(edit.suggestions.add))
      click(button(edit.suggestions.add))
      enter(byAria(edit.suggestions.name(1)), 'Gamma')
      enter(byAria(edit.suggestions.share(1)), '5')
      expect(alerts()).toEqual([ERRORS[locale].share])
      expect(apply().disabled).toBe(true)
      checkNoGerman()

      enter(byAria(edit.suggestions.share(1)), '50')
      enter(byAria(edit.suggestions.employment(1)), 'EXT')
      click(byAria(edit.suggestions.remove(2)))
      expect(container.querySelector(`[aria-label="${edit.suggestions.name(2)}"]`)).toBeNull()
      click(apply())

      expect(onSave).toHaveBeenCalledExactlyOnceWith(
        { ...POSITION, suggestedOccupants: [{ name: 'Gamma', fte: 0.5, isInternal: false }] },
        'P1',
      )
    })

    it('schließt mit der Schaltfläche zum Abbrechen, ohne zu speichern', () => {
      show({ locale })

      click(button(common.cancel))

      expect(onClose).toHaveBeenCalledOnce()
      expect(onSave).not.toHaveBeenCalled()
    })
  })
})
