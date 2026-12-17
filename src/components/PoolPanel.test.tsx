// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import { useI18n } from '../i18n/index.ts'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import type { PoolPerson, TransferConsent } from '../types.ts'
import { ACQUIRER_POOL_TITLE, OBJECTION_LABEL, POOL1_TITLE, POOL2_TITLE, TRANSFER_CONSENT_LABELS } from '../utils/pool.ts'
import type { StatusView } from '../utils/transferStatus.ts'
import { PoolPanel } from './PoolPanel.tsx'

type Props = ComponentProps<typeof PoolPanel>

/** Neutrale Beispieldaten: erfundene Namen und Bezeichnungen, die nur in den Daten stehen, nicht in den Texten des Bereichs. */
const person = (overrides: Partial<PoolPerson> = {}): PoolPerson => ({
  oldNodeId: 'A1',
  name: 'Alpha',
  personnelNumber: 'a1',
  oldTitle: 'Role A',
  oldGrade: 9,
  oldLocation: 'FRA',
  oldDepartment: 'Dept A',
  isInternal: true,
  ...overrides,
})

/**
 * Pool 1: Alpha (Standard), Beta (extern, Teilzeit, außerhalb der BR-Zuständigkeit, mit Notiz) und Delta (Widerspruch);
 * Pool 2: Gamma mit einer Zielstelle, die nicht zur Auswahl steht.
 */
const POOL: readonly PoolPerson[] = [
  person(),
  person({
    oldNodeId: 'A2',
    name: 'Beta',
    personnelNumber: 'a2',
    oldTitle: 'Role B',
    oldGrade: null,
    oldLocation: 'PAR',
    isInternal: false,
    fte: 0.6,
    note: 'Note B',
  }),
  person({ oldNodeId: 'A3', name: 'Gamma', personnelNumber: 'a3', oldTitle: 'Role C', oldDepartment: '', transfer: true, suggestedTargetId: 'N9' }),
  person({ oldNodeId: 'A4', name: 'Delta', personnelNumber: 'a4', oldTitle: 'Role D', objected613a: true }),
]
const ALPHA = 0
const GAMMA = 2

const TARGETS = [
  { id: 'N1', label: 'N1 Role X (vacant)' },
  { id: 'N2', label: 'N2 Role Y (vacant)' },
]

const props = (overrides: Partial<Props> = {}): Props => ({
  pool: POOL,
  vacancies: 2,
  continuedEmployment: null,
  releasableNodeId: null,
  releasableOccupant: null,
  draggedPerson: null,
  targets: TARGETS,
  today: '2027-01-04',
  onDragPerson: vi.fn(),
  onDropNode: vi.fn(),
  onMove: vi.fn(),
  onObject: vi.fn(),
  onConsent: vi.fn(),
  onNoticeDate: vi.fn(),
  onTarget: vi.fn(),
  onAssign: vi.fn(),
  onDismiss: vi.fn(),
  ...overrides,
})

/** Browser-Ereignis des Ziehens; jsdom kennt DragEvent nicht, React liest nur `dataTransfer`. */
function dragEvent(type: string): Event {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'dataTransfer', { value: { setData: vi.fn(), effectAllowed: 'none', dropEffect: 'none' } })
  return event
}

/** Gibt einen Wert so ein wie ein Mensch: React liest ihn über das native Setzen und das Ereignis `change`. */
function choose(select: HTMLSelectElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(select, value)
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

describe('PoolPanel: Mitarbeiter-Pools unter dem SOLL-Baum', () => {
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

  /** Ohne Sprache wie ohne Provider: Deutsch. */
  const show = (properties: Props, locale?: Locale) =>
    act(() =>
      root.render(
        locale === undefined ? (
          <PoolPanel {...properties} />
        ) : (
          <I18nProvider locale={locale} storage={null}>
            <PoolPanel {...properties} />
          </I18nProvider>
        ),
      ),
    )

  const sections = () => [...container.querySelectorAll('section')]
  const tileOf = (name: string) =>
    [...container.querySelectorAll('li')].find((item) => item.querySelector('span')?.textContent === name)!
  const buttonsOf = (item: Element) =>
    [...item.querySelectorAll('button')].map((button) => ({
      text: button.textContent,
      title: button.getAttribute('title'),
      aria: button.getAttribute('aria-label'),
    }))
  const button = (item: Element, text: string) => [...item.querySelectorAll('button')].find((candidate) => candidate.textContent === text)!
  const spansOf = (item: Element) => [...item.querySelectorAll('span[title]')].map((span) => [span.textContent, span.getAttribute('title')])
  const selects = (item: Element) => [...item.querySelectorAll('select')]
  const optionsOf = (select: HTMLSelectElement) => [...select.options].map((option) => option.textContent)
  const hints = () => [...container.querySelectorAll('p.text-slate-800')].map((paragraph) => paragraph.textContent)
  const paragraphs = (section: Element) => [...section.querySelectorAll(':scope > p')].map((paragraph) => paragraph.textContent)

  describe('Deutsch (unverändert)', () => {
    it('zeigt beide Pools mit Titeln, Zählern, Erläuterungen und Fußzeile wie bisher', () => {
      show(props())

      expect(sections().map((section) => section.getAttribute('aria-label'))).toEqual([POOL1_TITLE, POOL2_TITLE])
      expect(POOL1_TITLE).toBe('Pool 1: Ohne Stelle / Verbleib ungeklärt (Alt-AG)')
      expect(POOL2_TITLE).toBe('Pool 2: Übergang zum neuen Arbeitgeber (§ 613a BGB)')
      expect([...container.querySelectorAll('h3')].map((heading) => heading.textContent)).toEqual([`${POOL1_TITLE}3`, `${POOL2_TITLE}1`])
      expect([...container.querySelectorAll('h3 > span')].map((badge) => badge.getAttribute('aria-label'))).toEqual(['3 Personen', '1 Person'])
      expect(paragraphs(sections()[0])).toEqual([
        'Zählt voll bei den Verbleibsanfragen (Orientierungswert § 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG).',
      ])
      expect(paragraphs(sections()[1])).toEqual([
        'Kein Personalabbau bei der Alt-Bank, sondern Übergang nach § 613a BGB (Dokumentation für den Interessenausgleich). Ein Widerspruch (§ 613a Abs. 6 BGB) führt die Person nach Pool 1.',
      ])
      expect(container.lastElementChild?.lastElementChild?.textContent).toBe(
        'Person auf eine vakante SOLL-Stelle oder eine Stelle mit freiem Anteil (Teilvakanz) ziehen oder „Stelle zuweisen“ wählen. Wer als ausgeschieden entfernt wird, gilt im Vergleich als gewöhnlicher Wegfall.',
      )
    })

    it('beschriftet eine Person in Pool 1 mit Angaben, Hinweisen und Aktionen wie bisher', () => {
      show(props())
      const alpha = tileOf('Alpha')

      expect(spansOf(alpha)).toEqual([
        ['[a1]', 'Personalnummer a1'],
        ['FRA', 'Frankfurt am Main – BR-Zuständigkeit gegeben'],
        ['INT', 'Intern'],
      ])
      expect(alpha.querySelector('p')?.textContent).toBe('bisher A1 Role A, Grade 9, FRA · Dept A')
      expect(selects(alpha)).toEqual([])
      expect(buttonsOf(alpha)).toEqual([
        {
          text: 'In Übergangs-Pool (§ 613a) verschieben',
          title: 'Übergang zum neuen Arbeitgeber (§ 613a BGB) vorsehen: kein Personalabbau, keine Verbleibsanfrage',
          aria: 'Alpha in den Übergangs-Pool (§ 613a BGB) verschieben',
        },
        {
          text: 'Stelle zuweisen',
          title: 'Einer vakanten Stelle oder Teilvakanz zuweisen',
          aria: 'Alpha einer vakanten Stelle zuweisen',
        },
        {
          text: 'Als ausgeschieden entfernen',
          title: 'Ohne Stelle aus dem Pool nehmen: gewöhnlicher Wegfall',
          aria: 'Alpha als ausgeschieden aus dem Pool entfernen',
        },
      ])
    })

    it('zeigt Teilzeit, externe Personen und Standorte außerhalb der BR-Zuständigkeit mit ihren Tooltips', () => {
      show(props())
      const beta = tileOf('Beta')

      expect(spansOf(beta)).toEqual([
        ['[a2]', 'Personalnummer a2'],
        ['[60 % · 0,6 FTE]', 'Arbeitszeitanteil in FTE (1,0 = Vollzeit)'],
        ['PAR', 'Paris – außerhalb der BR-Zuständigkeit'],
        ['EXT', 'Extern: zählt nicht bei Verbleibsanfragen'],
      ])
      expect([...beta.querySelectorAll('p')].map((paragraph) => paragraph.textContent)).toEqual([
        'bisher A2 Role B, ohne Eingruppierung, PAR · Dept A',
        'Note B',
      ])
    })

    it('zeigt unbekannte Standortkürzel unverändert und fehlende Standorte als „ohne Standort“', () => {
      show(props({ pool: [person({ name: 'Zeta', oldLocation: 'XYZ' }), person({ name: 'Eta', oldNodeId: 'A8', oldLocation: '' })] }))

      expect(spansOf(tileOf('Zeta'))[1]).toEqual(['XYZ', 'XYZ – außerhalb der BR-Zuständigkeit'])
      expect(spansOf(tileOf('Eta'))[1]).toEqual(['', ' – außerhalb der BR-Zuständigkeit'])
      expect(tileOf('Eta').querySelector('p')?.textContent).toBe('bisher A8 Role A, Grade 9, ohne Standort · Dept A')
    })

    it('kennzeichnet den Widerspruch in Pool 1 mit der Konstanten aus pool.ts', () => {
      show(props())

      expect(OBJECTION_LABEL).toBe('Widerspruch § 613a Abs. 6')
      expect(spansOf(tileOf('Delta')).at(-1)).toEqual([
        OBJECTION_LABEL,
        'Die Person hat dem Übergang widersprochen (§ 613a Abs. 6 BGB) und bleibt beim Alt-Arbeitgeber: Sie zählt bei den Verbleibsanfragen (§ 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG)',
      ])
    })

    it('beschriftet eine Person in Pool 2 mit Stand, Zielstelle und Aktionen wie bisher', () => {
      show(props())
      const gamma = tileOf('Gamma')

      expect(spansOf(gamma)).toContainEqual([
        'Übergang § 613a',
        'Übergang im Betriebsübergang (§ 613a BGB) vorgesehen: kein Personalabbau, zählt nicht als Verbleibsanfrage',
      ])
      expect([...gamma.querySelectorAll('label > span')].map((label) => label.textContent)).toEqual([
        'Status:',
        'Unterrichtet am:',
        'Zielstelle (neuer AG):',
      ])
      const [consent, target] = selects(gamma)
      expect(consent.getAttribute('aria-label')).toBe('Stand des Übergangs von Gamma (§ 613a BGB)')
      expect(optionsOf(consent)).toEqual([
        'Offen – Widerspruch noch möglich',
        'Kein Widerspruch (Frist abgelaufen)',
        'Verzicht auf Widerspruch erklärt',
      ])
      expect(optionsOf(consent)).toEqual(['pending', 'no_objection', 'consented'].map((value) => TRANSFER_CONSENT_LABELS[value as TransferConsent]))
      expect(target.getAttribute('aria-label')).toBe('Geplante Zielstelle von Gamma beim neuen Arbeitgeber')
      expect(optionsOf(target)).toEqual(['automatisch (bisherige Stelle)', 'N9', 'N1 Role X (vacant)', 'N2 Role Y (vacant)'])
      expect(target.value).toBe('N9')
      expect(buttonsOf(gamma)).toEqual([
        {
          text: 'Widerspruch eingelegt (§ 613a Abs. 6)',
          title:
            'Die Person widerspricht dem Übergang (§ 613a Abs. 6 BGB): Sie wechselt nach Pool 1 und zählt dort bei den Verbleibsanfragen (§ 111 BetrVG) und der Weiterbeschäftigung (§ 102 BetrVG)',
          aria: 'Widerspruch von Gamma gegen den Übergang eingelegt (§ 613a Abs. 6 BGB)',
        },
        {
          text: 'Stelle zuweisen',
          title: 'Einer vakanten Stelle oder Teilvakanz zuweisen',
          aria: 'Gamma einer vakanten Stelle zuweisen',
        },
        {
          text: 'Zurück in Pool 1',
          title: 'Übergang nicht mehr vorsehen: Die Person liegt wieder in Pool 1 (Verbleib ungeklärt), ohne Widerspruch',
          aria: 'Gamma zurück in Pool 1 verschieben',
        },
        {
          text: 'Entfernen',
          title: 'Ohne Stelle aus dem Pool nehmen: gewöhnlicher Wegfall',
          aria: 'Gamma aus Pool 2 entfernen',
        },
      ])
    })

    it('nennt leere Pools und sperrt „Stelle zuweisen“, wenn im SOLL keine Stelle frei ist', () => {
      show(props({ pool: [POOL[ALPHA]], vacancies: 0 }))

      expect(paragraphs(sections()[1])[1]).toBe(
        'Noch niemand in Pool 2. Personen hierher ziehen oder in Pool 1 „In Übergangs-Pool (§ 613a) verschieben“ wählen.',
      )
      const assign = button(tileOf('Alpha'), 'Stelle zuweisen')
      expect(assign.disabled).toBe(true)
      expect(assign.title).toBe('Im SOLL gibt es keine Stelle mit freier Kapazität.')

      show(props({ pool: [POOL[GAMMA]] }))
      expect(paragraphs(sections()[0])).toEqual([
        'Zählt voll bei den Verbleibsanfragen (Orientierungswert § 111 BetrVG) und für die Weiterbeschäftigung (§ 102 Abs. 3 Nr. 3 BetrVG).',
        'Noch niemand in Pool 1.',
      ])
      expect(button(tileOf('Gamma'), 'Stelle zuweisen').disabled).toBe(false)
    })

    it('erscheint ohne Personen nur, solange eine besetzte Kachel gezogen wird', () => {
      show(props({ pool: [] }))
      expect(container.querySelector('section')).toBeNull()

      show(props({ pool: [], releasableNodeId: 'P1' }))
      expect(sections()).toHaveLength(2)
      // Ohne Personen gibt es keine Fußzeile.
      expect(container.querySelector('.px-1')).toBeNull()
    })

    it('zeigt beim Ziehen einer Kachel, was beim Ablegen geschieht (Loslassen über dem Pool)', () => {
      show(props({ pool: [], releasableNodeId: 'P1' }))
      expect(hints()).toEqual([
        'Hier ablegen: Person von Stelle P1 lösen – die Stelle wird vakant, die Person kommt in Pool 1 (Verbleib ungeklärt).',
        'Hier ablegen: Person von Stelle P1 lösen – die Stelle wird vakant, die Person kommt in Pool 2 (Übergang § 613a BGB).',
      ])

      show(props({ pool: [], releasableNodeId: 'P1', releasableOccupant: { index: 1, name: 'Beta' } }))
      act(() => sections()[0].dispatchEvent(dragEvent('dragover')))
      expect(hints()).toEqual([
        'Loslassen: Beta von Stelle P1 lösen – die andere Besetzung bleibt, der Stellenanteil wird Teilvakanz, die Person kommt in Pool 1 (Verbleib ungeklärt).',
        'Hier ablegen: Beta von Stelle P1 lösen – die andere Besetzung bleibt, der Stellenanteil wird Teilvakanz, die Person kommt in Pool 2 (Übergang § 613a BGB).',
      ])
    })

    it('zeigt beim Ziehen einer Person nur den anderen Pool als Ablageziel', () => {
      show(props({ draggedPerson: ALPHA }))
      expect(hints()).toEqual(['Hier ablegen: Alpha nach Pool 2 verschieben.'])

      show(props({ pool: [person({ name: '', personnelNumber: undefined })], draggedPerson: 0 }))
      expect(hints()).toEqual(['Hier ablegen: Person nach Pool 2 verschieben.'])
    })

    it('enthält deutsche Textbausteine (Gegenprobe zur Prüfung der Übersetzungen)', () => {
      show(props())
      expect(countGermanFragments(container)).toBeGreaterThan(5)
    })
  })

  describe.each([
    ['en', 'Pool 1: No position / retention unresolved (former employer)', 'Pool 2: Transfer to the new employer (§ 613a BGB)'],
    ['fr', 'Pool 1\u00A0: Sans poste / maintien non résolu (ancien employeur)', 'Pool 2\u00A0: Transfert au nouvel employeur (§ 613a BGB)'],
  ] as const)('%s', (locale, title1, title2) => {
    const t = MESSAGES[locale].pool

    it('schreibt beide Pools in der Sprache der Oberfläche (Titel, Zähler, Erläuterungen, Fußzeile, Tooltips)', () => {
      show(props(), locale)

      expectNoGerman(container, locale)
      expect(sections().map((section) => section.getAttribute('aria-label'))).toEqual([title1, title2])
      expect(t.names.pool1).toBe(title1)
      expect([...container.querySelectorAll('h3 > span')].map((badge) => badge.getAttribute('aria-label'))).toEqual(
        locale === 'en' ? ['3 persons', '1 person'] : ['3 personnes', '1 personne'],
      )
      expect(paragraphs(sections()[0])).toEqual([t.panel.description1])
      expect(paragraphs(sections()[1])).toEqual([t.panel.description2])
      expect(container.lastElementChild?.lastElementChild?.textContent).toBe(t.panel.footer)
      // Die deutschen Konstanten aus pool.ts erscheinen nirgends.
      for (const german of [POOL1_TITLE, POOL2_TITLE, OBJECTION_LABEL, ...Object.values(TRANSFER_CONSENT_LABELS)]) {
        expect(container.textContent).not.toContain(german)
      }
    })

    it('nennt Zahlen in der Schreibweise der Sprache und die bisherige Stelle mit Grade, Standort und Abteilung', () => {
      show(props(), locale)
      const beta = tileOf('Beta')
      const [number, share, location, employment] = spansOf(beta)

      expect(number).toEqual(['[a2]', locale === 'en' ? 'Personnel number a2' : 'Matricule a2'])
      expect(share).toEqual(
        locale === 'en'
          ? ['[60% · 0.6 FTE]', 'Working-time share in FTE (1.0 = full-time)']
          : ['[60\u00A0% · 0,6 ETP]', 'Quotité de travail en ETP (1,0 = temps plein)'],
      )
      expect(location).toEqual(
        locale === 'en'
          ? ['PAR', 'Paris – outside works council (BR) jurisdiction']
          : ['PAR', 'Paris – hors compétence du comité d’entreprise (BR)'],
      )
      expect(employment).toEqual([
        'EXT',
        locale === 'en' ? 'External: does not count towards retention enquiries' : 'Externe\u00A0: ne compte pas dans les demandes de maintien',
      ])
      expect(beta.querySelector('p')?.textContent).toBe(
        locale === 'en' ? 'formerly A2 Role B, no grading, PAR · Dept A' : 'précédemment A2 Role B, sans classement, PAR · Dept A',
      )
      expect(spansOf(tileOf('Alpha'))[1]).toEqual([
        'FRA',
        locale === 'en'
          ? 'Frankfurt am Main – within works council (BR) jurisdiction'
          : 'Francfort-sur-le-Main – relève de la compétence du comité d’entreprise (BR)',
      ])
    })

    it('beschriftet die Aktionen einer Person in Pool 1', () => {
      show(props(), locale)

      expect(buttonsOf(tileOf('Alpha'))).toEqual(
        locale === 'en'
          ? [
              {
                text: 'Move to transfer pool (§ 613a)',
                title: 'Plan the transfer to the new employer (§ 613a BGB): no staff reduction, no retention enquiry',
                aria: 'Move Alpha to the transfer pool (§ 613a BGB)',
              },
              {
                text: 'Assign position',
                title: 'Assign to a vacant position or part-vacancy',
                aria: 'Assign Alpha to a vacant position',
              },
              {
                text: 'Remove as having left',
                title: 'Take the person out of the pool without a position: ordinary removal',
                aria: 'Remove Alpha from the pool as having left',
              },
            ]
          : [
              {
                text: 'Déplacer vers le pool de transfert (§ 613a)',
                title:
                  'Prévoir le transfert au nouvel employeur (§ 613a BGB)\u00A0: pas de réduction d’effectifs, pas de demande de maintien',
                aria: 'Déplacer Alpha vers le pool de transfert (§ 613a BGB)',
              },
              {
                text: 'Affecter un poste',
                title: 'Affecter à un poste vacant ou à une vacance partielle',
                aria: 'Affecter Alpha à un poste vacant',
              },
              {
                text: 'Retirer (a quitté l’entreprise)',
                title: 'Retirer la personne du pool sans poste\u00A0: suppression ordinaire',
                aria: 'Retirer Alpha du pool (a quitté l’entreprise)',
              },
            ],
      )
    })

    it('zeigt unbekannte Standortkürzel unverändert und fehlende Standorte als „kein Standort“ in der Sprache', () => {
      show(props({ pool: [person({ name: 'Zeta', oldLocation: 'XYZ' }), person({ name: 'Eta', oldNodeId: 'A8', oldLocation: '' })] }), locale)

      expect(spansOf(tileOf('Zeta'))[1]).toEqual([
        'XYZ',
        locale === 'en' ? 'XYZ – outside works council (BR) jurisdiction' : 'XYZ – hors compétence du comité d’entreprise (BR)',
      ])
      expect(tileOf('Eta').querySelector('p')?.textContent).toBe(
        locale === 'en' ? 'formerly A8 Role A, Grade 9, no location · Dept A' : 'précédemment A8 Role A, Grade 9, sans site · Dept A',
      )
      expectNoGerman(container, locale)
    })

    it('beschriftet Stand, Zielstelle und Aktionen einer Person in Pool 2 (Stände nach Kennung)', () => {
      show(props(), locale)
      const gamma = tileOf('Gamma')
      const [consent, target] = selects(gamma)

      expectNoGerman(gamma, locale)
      expect(optionsOf(consent)).toEqual(
        locale === 'en'
          ? ['Open – objection still possible', 'No objection (period expired)', 'Waiver of objection declared']
          : ['Ouvert – opposition encore possible', 'Pas d’opposition (délai expiré)', 'Renonciation à l’opposition déclarée'],
      )
      expect(consent.getAttribute('aria-label')).toBe(
        locale === 'en' ? 'Transfer status of Gamma (§ 613a BGB)' : 'Statut du transfert de Gamma (§ 613a BGB)',
      )
      expect([...gamma.querySelectorAll('label > span')].map((label) => label.textContent)).toEqual(
        locale === 'en'
          ? ['Status:', 'Informed on:', 'Target position (new employer):']
          : ['Statut\u00A0:', 'Informé le\u00A0:', 'Poste cible (nouvel employeur)\u00A0:'],
      )
      expect(optionsOf(target)).toEqual([
        locale === 'en' ? 'automatic (previous position)' : 'automatique (poste précédent)',
        'N9',
        'N1 Role X (vacant)',
        'N2 Role Y (vacant)',
      ])
      expect(buttonsOf(gamma).map((entry) => entry.text)).toEqual(
        locale === 'en'
          ? ['Objection lodged (§ 613a para. 6)', 'Assign position', 'Back to Pool 1', 'Remove']
          : ['Opposition formée (§ 613a al. 6)', 'Affecter un poste', 'Retour au Pool 1', 'Retirer'],
      )
      expect(buttonsOf(gamma).at(-1)?.aria).toBe(locale === 'en' ? 'Remove Gamma from Pool 2' : 'Retirer Gamma du Pool 2')
      expect(spansOf(gamma)).toContainEqual([
        locale === 'en' ? 'Transfer § 613a' : 'Transfert § 613a',
        locale === 'en'
          ? 'Transfer planned as part of the transfer of undertaking (§ 613a BGB): no staff reduction, does not count as a retention enquiry'
          : 'Transfert prévu dans le cadre du transfert d’entreprise (§ 613a BGB)\u00A0: pas de réduction d’effectifs, ne compte pas comme demande de maintien',
      ])
    })

    it('kennzeichnet den Widerspruch in Pool 1 in der Sprache', () => {
      show(props(), locale)

      expect(spansOf(tileOf('Delta')).at(-1)?.[0]).toBe(locale === 'en' ? 'Objection § 613a para. 6' : 'Opposition § 613a al. 6')
      expect(spansOf(tileOf('Delta')).at(-1)?.[0]).toBe(t.names.objection)
    })

    it('übersetzt leere Pools und den gesperrten Knopf „Stelle zuweisen“', () => {
      show(props({ pool: [POOL[ALPHA]], vacancies: 0 }), locale)

      expect(paragraphs(sections()[1])[1]).toBe(t.panel.empty2)
      expect(button(tileOf('Alpha'), t.tile.assign.label).title).toBe(t.shared.noCapacity)
      expect(t.shared.noCapacity).toBe(
        locale === 'en'
          ? 'There is no position with free capacity in the target state.'
          : 'Il n’y a aucun poste avec capacité libre dans la situation cible.',
      )
      show(props({ pool: [POOL[GAMMA]] }), locale)
      expect(paragraphs(sections()[0])[1]).toBe(t.panel.empty1)
      expectNoGerman(container, locale)
    })

    it('nennt in den Erläuterungen die Namen der Schaltflächen so, wie die Schaltflächen heißen', () => {
      // Der Text zu Pool 2 verweist auf die Schaltfläche in Pool 1, die Fußzeile auf „Stelle zuweisen“.
      expect(t.panel.empty2).toContain(t.tile.moveToTransfer.label)
      expect(t.panel.footer).toContain(t.tile.assign.label)
    })

    it('zeigt beim Ziehen einer Kachel, was beim Ablegen geschieht, in der Sprache', () => {
      show(props({ pool: [], releasableNodeId: 'P1' }), locale)
      expect(hints()).toEqual(
        locale === 'en'
          ? [
              'Drop here: release the person from position P1 – the position becomes vacant, the person goes to Pool 1 (retention unresolved).',
              'Drop here: release the person from position P1 – the position becomes vacant, the person goes to Pool 2 (transfer § 613a BGB).',
            ]
          : [
              'Déposer ici\u00A0: détacher la personne du poste P1 – le poste devient vacant, la personne est placée dans le Pool 1 (maintien non résolu).',
              'Déposer ici\u00A0: détacher la personne du poste P1 – le poste devient vacant, la personne est placée dans le Pool 2 (transfert § 613a BGB).',
            ],
      )
      expectNoGerman(container, locale)
    })

    it('zeigt über dem Pool „Loslassen“ und nennt bei einer geteilten Stelle die einzelne Person', () => {
      show(props({ pool: [], releasableNodeId: 'P1', releasableOccupant: { index: 1, name: 'Beta' } }), locale)
      act(() => sections()[1].dispatchEvent(dragEvent('dragover')))

      expect(hints()[0]).toBe(
        locale === 'en'
          ? 'Drop here: release Beta from position P1 – the other occupant stays, the position’s share becomes a part-vacancy, the person goes to Pool 1 (retention unresolved).'
          : 'Déposer ici\u00A0: détacher Beta du poste P1 – l’autre occupant reste, la quote-part du poste devient une vacance partielle, la personne est placée dans le Pool 1 (maintien non résolu).',
      )
      expect(hints()[1]).toBe(
        locale === 'en'
          ? 'Drop: release Beta from position P1 – the other occupant stays, the position’s share becomes a part-vacancy, the person goes to Pool 2 (transfer § 613a BGB).'
          : 'Relâcher\u00A0: détacher Beta du poste P1 – l’autre occupant reste, la quote-part du poste devient une vacance partielle, la personne est placée dans le Pool 2 (transfert § 613a BGB).',
      )
      expectNoGerman(container, locale, ['Beta'])
    })

    it('zeigt beim Ziehen einer Person, wohin sie sich verschieben lässt, auch ohne Namen', () => {
      show(props({ draggedPerson: ALPHA }), locale)
      expect(hints()).toEqual([locale === 'en' ? 'Drop here: move Alpha to Pool 2.' : 'Déposer ici\u00A0: déplacer Alpha vers le Pool 2.'])

      show(props({ pool: [person({ name: '', personnelNumber: undefined })], draggedPerson: 0 }), locale)
      expect(hints()).toEqual([
        locale === 'en' ? 'Drop here: move the person to Pool 2.' : 'Déposer ici\u00A0: déplacer la personne vers le Pool 2.',
      ])
      expectNoGerman(container, locale)
    })

    it('lässt Nutzerdaten unübersetzt: Namen, Bezeichnungen, Abteilungen und Notizen bleiben deutsch', () => {
      const german = person({
        oldNodeId: 'P005',
        name: 'Emil Probe',
        personnelNumber: 'b10003',
        oldTitle: 'Sachbearbeiter Zahlungsverkehr',
        oldDepartment: 'Abteilung Zahlungsverkehr',
        note: 'Abbau laut Planung',
      })
      show(props({ pool: [german], continuedEmployment: { poolPersons: 1, vacancies: 1, title: 'Notice', detail: 'Detail', text: 'Notice: Detail' } }), locale)

      const text = container.textContent ?? ''
      for (const data of ['Emil Probe', 'b10003', 'Sachbearbeiter Zahlungsverkehr', 'Abteilung Zahlungsverkehr', 'Abbau laut Planung']) {
        expect(text).toContain(data)
      }
      // Der Prüfhinweis zur Weiterbeschäftigung kommt fertig übersetzt von außen und wird unverändert angezeigt.
      expect(container.querySelector('[role="status"]')?.textContent).toBe('Notice: Detail')
      expectNoGerman(container, locale, ['Emil Probe', 'Sachbearbeiter Zahlungsverkehr', 'Abteilung Zahlungsverkehr', 'Abbau laut Planung'])
    })

    it('meldet die Aktionen einer Person in Pool 1', () => {
      const properties = props()
      show(properties, locale)
      const alpha = tileOf('Alpha')

      act(() => button(alpha, t.tile.moveToTransfer.label).click())
      expect(properties.onMove).toHaveBeenLastCalledWith(ALPHA, true)
      act(() => button(alpha, t.tile.assign.label).click())
      expect(properties.onAssign).toHaveBeenLastCalledWith(ALPHA)
      act(() => button(alpha, t.tile.dismiss.label).click())
      expect(properties.onDismiss).toHaveBeenLastCalledWith(ALPHA)
    })

    it('meldet Widerspruch, Rückkehr nach Pool 1, Entfernen, Stand und Zielstelle einer Person in Pool 2', () => {
      const properties = props()
      show(properties, locale)
      const gamma = tileOf('Gamma')
      const [consent, target] = selects(gamma)

      act(() => button(gamma, t.tile.object.label).click())
      expect(properties.onObject).toHaveBeenLastCalledWith(GAMMA)
      act(() => button(gamma, t.tile.back.label).click())
      expect(properties.onMove).toHaveBeenLastCalledWith(GAMMA, false)
      act(() => button(gamma, MESSAGES[locale].common.remove).click())
      expect(properties.onDismiss).toHaveBeenLastCalledWith(GAMMA)

      choose(consent, 'consented')
      expect(properties.onConsent).toHaveBeenLastCalledWith(GAMMA, 'consented')
      choose(target, 'N1')
      expect(properties.onTarget).toHaveBeenLastCalledWith(GAMMA, 'N1')
      choose(target, '')
      expect(properties.onTarget).toHaveBeenLastCalledWith(GAMMA, undefined)
    })

    it('legt beim Ziehen einer Person oder Kachel auf einen Pool ab', () => {
      const moved = props({ draggedPerson: ALPHA })
      show(moved, locale)
      act(() => sections()[1].dispatchEvent(dragEvent('drop')))
      expect(moved.onMove).toHaveBeenCalledExactlyOnceWith(ALPHA, true)

      const released = props({ pool: [], releasableNodeId: 'P1', releasableOccupant: { index: 1, name: 'Beta' } })
      show(released, locale)
      act(() => sections()[0].dispatchEvent(dragEvent('drop')))
      expect(released.onDropNode).toHaveBeenCalledExactlyOnceWith('P1', 1, false)
    })
  })

  it('beschriftet die Oberfläche bei einem Sprachwechsel neu (Pools, Stände und Hinweise)', () => {
    /** Wie die Anwendung: Der Sprachumschalter ruft `setLocale` auf, die Pools bleiben dieselben Elemente. */
    function Host() {
      const { setLocale } = useI18n()
      return (
        <>
          <button type="button" onClick={() => setLocale('fr')}>
            switch
          </button>
          <PoolPanel {...props({ draggedPerson: ALPHA })} />
        </>
      )
    }
    act(() =>
      root.render(
        <I18nProvider locale="en" storage={null}>
          <Host />
        </I18nProvider>,
      ),
    )
    expect(container.querySelector('h3')?.textContent).toBe('Pool 1: No position / retention unresolved (former employer)3')
    expect(hints()).toEqual(['Drop here: move Alpha to Pool 2.'])
    expect(tileOf('Gamma').querySelectorAll('select')[0].selectedOptions[0].textContent).toBe('Open – objection still possible')

    act(() => container.querySelector('button')!.click())
    expect(container.querySelector('h3')?.textContent).toBe('Pool 1\u00A0: Sans poste / maintien non résolu (ancien employeur)3')
    expect(hints()).toEqual(['Déposer ici\u00A0: déplacer Alpha vers le Pool 2.'])
    expect(tileOf('Gamma').querySelectorAll('select')[0].selectedOptions[0].textContent).toBe('Ouvert – opposition encore possible')
    expectNoGerman(container, 'fr')
  })

  describe('Zugang der Unterrichtung und Widerspruchsfrist in Pool 2 (Bank SE)', () => {
    /** Gibt ein Datum ein wie ein Mensch: React liest es über das native Setzen und das Ereignis `input`. */
    const enter = (input: HTMLInputElement, value: string) =>
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })

    it('erfasst den Zugang der Unterrichtung und zeigt das Ende der Widerspruchsfrist mit den verbleibenden Tagen', () => {
      const informed = POOL.map((entry, index) => (index === GAMMA ? { ...entry, transferNoticeDate: '2026-12-17' } : entry))
      const properties = props({ pool: informed })
      show(properties)
      const date = tileOf('Gamma').querySelector<HTMLInputElement>('input[type="date"]')!

      expect(date.value).toBe('2026-12-17')
      expect(date.getAttribute('aria-label')).toBe('Zugang der Unterrichtung von Gamma (§ 613a Abs. 5 BGB)')
      // Heute ist der 04.01.2027; 17.01.2027 ist ein Sonntag, die Frist endet am Montag.
      expect(tileOf('Gamma').textContent).toContain('Widerspruchsfrist bis Mo., 18.01.2027 (noch 14 Tage)')

      enter(date, '2026-12-20')
      expect(properties.onNoticeDate).toHaveBeenLastCalledWith(GAMMA, '2026-12-20')
      enter(date, '')
      expect(properties.onNoticeDate).toHaveBeenLastCalledWith(GAMMA, undefined)
    })

    it('nennt ohne Zugang, dass die Frist noch nicht läuft, und bei geklärtem Stand nur das Fristende', () => {
      show(props())
      expect(tileOf('Gamma').textContent).toContain('Unterrichtung nicht erfasst – Frist läuft noch nicht')

      const settled = POOL.map((entry, index) =>
        index === GAMMA ? { ...entry, transferConsent: 'no_objection' as const, transferNoticeDate: '2026-12-17' } : entry,
      )
      show(props({ pool: settled, today: '2027-02-01' }))
      expect(tileOf('Gamma').textContent).toContain('Widerspruchsfrist bis Mo., 18.01.2027')
      expect(tileOf('Gamma').textContent).not.toContain('abgelaufen am')
    })
  })

  describe('Käufer-Niederlassung im Aufbau: ein Pool „Übergang ohne Stelle“', () => {
    /** Alpha offen, Beta mit Widerspruch bei der Bank SE, Gamma mit einem nur hier erfassten Widerspruch, Delta extern */
    const ACQUIRER_POOL: readonly PoolPerson[] = [
      person({ transfer: true }),
      person({ oldNodeId: 'A2', name: 'Beta', personnelNumber: 'a2', transfer: true }),
      person({ oldNodeId: 'A3', name: 'Gamma', personnelNumber: 'a3', objected613a: true }),
      person({ oldNodeId: 'A4', name: 'Delta', personnelNumber: 'a4', transfer: true, isInternal: false }),
    ]
    const statusOf = (entry: PoolPerson): StatusView | null =>
      entry.name === 'Alpha'
        ? { text: 'Bank SE: Offen – Widerspruch noch möglich', title: 'Frist', tone: 'info', blocked: false }
        : entry.name === 'Beta'
          ? { text: 'Bank SE: Widerspruch § 613a Abs. 6 – bleibt bei der Bank SE', title: 'Sperre', tone: 'blocked', blocked: true }
          : entry.name === 'Gamma'
            ? { text: 'Widerspruch nur hier erfasst – bei der Bank SE erfassen', title: 'Sperre', tone: 'blocked', blocked: true }
            : null
    const acquirerProps = (overrides: Partial<Props> = {}) => props({ pool: ACQUIRER_POOL, acquirer: { statusOf }, ...overrides })

    it('zeigt nur den Pool „Übergang ohne Stelle“: ohne Pool 1, ohne Stand zur Auswahl, ohne Zielstelle', () => {
      show(acquirerProps())

      expect(sections().map((section) => section.getAttribute('aria-label'))).toEqual([ACQUIRER_POOL_TITLE])
      expect(container.querySelector('h3')?.textContent).toBe(`${ACQUIRER_POOL_TITLE}4`)
      expect(container.querySelectorAll('select, input')).toHaveLength(0)
      expect(tileOf('Alpha').textContent).toContain('Bank SE: Offen – Widerspruch noch möglich')
      expect(buttonsOf(tileOf('Alpha')).map((entry) => entry.text)).toEqual(['Widerspruch erfassen', 'Stelle zuweisen', 'Entfernen'])
      expect(buttonsOf(tileOf('Alpha'))[2].aria).toBe('Alpha aus dem Pool der Käufer-Niederlassung entfernen')
      // Fremdpersonal geht nicht über und widerspricht nicht.
      expect(buttonsOf(tileOf('Delta')).map((entry) => entry.text)).toEqual(['Stelle zuweisen', 'Entfernen'])
    })

    it('sperrt Personen mit Widerspruch und lässt einen nur hier erfassten Widerspruch bei der Bank SE erfassen', () => {
      const properties = acquirerProps()
      show(properties)
      const beta = tileOf('Beta')

      expect(beta.getAttribute('draggable')).toBe('false')
      expect(tileOf('Alpha').getAttribute('draggable')).toBe('true')
      const assign = button(beta, 'Stelle zuweisen')
      expect(assign.disabled).toBe(true)
      expect(assign.title).toBe('Widerspruch erfasst: Die Person bleibt bei der Bank SE und kann hier keine Stelle besetzen.')

      act(() => button(tileOf('Gamma'), 'Bei der Bank SE erfassen').click())
      expect(properties.onObject).toHaveBeenLastCalledWith(2)
      act(() => button(tileOf('Alpha'), 'Widerspruch erfassen').click())
      expect(properties.onObject).toHaveBeenLastCalledWith(0)
      act(() => button(tileOf('Alpha'), 'Entfernen').click())
      expect(properties.onDismiss).toHaveBeenCalledExactlyOnceWith(0)
    })

    it('legt eine abgelegte Kachel immer in den Pool „Übergang ohne Stelle“ und schiebt keine Personen zwischen Pools', () => {
      const released = acquirerProps({ pool: [], releasableNodeId: 'P1' })
      show(released)
      expect(hints()).toEqual([
        'Hier ablegen: Person von Stelle P1 lösen – die Stelle wird vakant, die Person kommt in den Pool „Übergang ohne Stelle“.',
      ])
      act(() => sections()[0].dispatchEvent(dragEvent('drop')))
      expect(released.onDropNode).toHaveBeenCalledExactlyOnceWith('P1', undefined, true)

      // Eine gezogene Person des Pools hat kein Ablageziel im Pool selbst.
      show(acquirerProps({ draggedPerson: 0 }))
      expect(hints()).toEqual([])
    })

    it('übersetzt den Pool der Käufer-Niederlassung', () => {
      show(acquirerProps({ acquirer: { statusOf: () => null } }), 'en')
      expect(container.querySelector('h3')?.textContent).toBe('Transfer without position (§ 613a BGB) – assignment open4')
      expect(buttonsOf(tileOf('Gamma')).map((entry) => entry.text)).toEqual(['Record at Bank SE', 'Assign position', 'Remove'])
      expectNoGerman(container, 'en')
    })
  })
})
