// @vitest-environment jsdom
import { useEffect, useMemo, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Locale } from '../i18n/locale.ts'
import { MESSAGES } from '../i18n/messages.ts'
import { countGermanFragments, expectNoGerman } from '../i18n/testDom.ts'
import { addScenario, createBoard, removeScenario, switchScenario, updateScenario, type Board } from '../utils/board.ts'
import { PLAN_A, PLAN_B, TOM_A, button, click, comparerFor, enter, field, istTree, leave, setupDom, textOf } from './scenarioTestKit.tsx'
import { ScenarioBar, type ScenarioBarProps } from './ScenarioBar.tsx'

/**
 * Szenario-Leiste in Deutsch, Englisch und Französisch. Die Daten sind neutral („Plan A“, „Plan B“); Verhalten und Rückgängig-
 * Schritte prüft ein Host mit den echten Aktionen des Boards.
 */

const TODAY = '2026-12-09'
const SCENARIOS = [PLAN_A, PLAN_B]

function spies() {
  return {
    onSwitch: vi.fn<ScenarioBarProps['onSwitch']>(),
    onCreate: vi.fn<ScenarioBarProps['onCreate']>(),
    onUpdate: vi.fn<ScenarioBarProps['onUpdate']>(),
    onRemove: vi.fn<ScenarioBarProps['onRemove']>(),
  }
}

function propsFor(patch: Partial<ScenarioBarProps> = {}): ScenarioBarProps {
  return { scenarios: SCENARIOS, activeScenarioId: PLAN_B.id, ...spies(), ...patch }
}

/** Das Board wie die Anwendung: Jede Aktion der Leiste ruft die Aktion des Boards auf; `onBoard` meldet den jeweils letzten Stand. */
function Host({ onBoard, locale = 'de' }: { onBoard: (board: Board) => void; locale?: Locale }) {
  const [board, setBoard] = useState<Board>(() => createBoard(istTree(), istTree(), [], TOM_A))
  useEffect(() => onBoard(board), [onBoard, board])
  const { scenarios, activeScenarioId } = board
  const compare = useMemo(
    () => (scenarios && activeScenarioId ? comparerFor(scenarios, activeScenarioId, locale) : undefined),
    [scenarios, activeScenarioId, locale],
  )
  return (
    <ScenarioBar
      scenarios={scenarios ?? []}
      activeScenarioId={activeScenarioId}
      compare={compare}
      onSwitch={(id) => setBoard((current) => switchScenario(current, id))}
      onCreate={(init) => setBoard((current) => addScenario(current, init, TODAY, locale))}
      onUpdate={(id, patch, key) => setBoard((current) => updateScenario(current, id, patch, key))}
      onRemove={(id) => setBoard((current) => removeScenario(current, id))}
    />
  )
}

describe('ScenarioBar', () => {
  const dom = setupDom()
  const radios = () => [...dom.container.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
  const chip = (radio: HTMLInputElement) => textOf(radio.closest('label'))
  const form = (legend: string) => dom.container.querySelector<HTMLFormElement>(`form[aria-label="${legend}"]`)
  const group = (legend: string) => dom.container.querySelector<HTMLElement>(`[role="group"][aria-label="${legend}"]`)
  const region = () => dom.container.querySelector('section')!
  const text = MESSAGES.de.scenarioUi.bar

  describe('Deutsch (ohne Provider)', () => {
    it('zeigt ohne Szenario den impliziten Management-Plan und bietet nur das Anlegen an', () => {
      dom.show(<ScenarioBar {...propsFor({ scenarios: [], activeScenarioId: undefined })} />)

      expect(region().getAttribute('aria-label')).toBe('Szenarien')
      expect(textOf(region().querySelector('p'))).toBe(text.intro('In SOLL-Organisation & Pool überführen'))
      expect(radios()).toHaveLength(0)
      expect(textOf(region().querySelector('span.rounded-full'))).toBe('Management-Plan · nicht angelegt')
      expect(dom.container.textContent).toContain(text.implicit.hint('Management-Plan'))
      expect([...dom.container.querySelectorAll('button')].map((element) => textOf(element))).toEqual(['Szenario anlegen'])
      expect(countGermanFragments(dom.container)).toBeGreaterThan(0)
    })

    it('legt ein Szenario nur nach Eingabe von Urheber und Name an: leer lässt den Namen dem Board, Abbrechen ändert nichts', () => {
      const props = propsFor({ scenarios: [], activeScenarioId: undefined })
      dom.show(<ScenarioBar {...props} />)

      click(button(dom.container, 'Szenario anlegen'))
      const create = form('Neues Szenario')!
      expect(create.textContent).toContain('Das heutige TOM bleibt als „Management-Plan“ erhalten; das neue Szenario ist eine Kopie davon und wird aktiv.')
      expect(document.activeElement).toBe(field(create, 'Name'))
      // Der Vorschlag folgt dem Urheber, der zunächst der Betriebsrat ist.
      expect(field<HTMLInputElement>(create, 'Name').placeholder).toBe('BR-Gegenentwurf')
      expect(field<HTMLSelectElement>(create, 'Urheber').value).toBe('works_council')
      expect([...field<HTMLSelectElement>(create, 'Urheber').options].map((option) => option.textContent)).toEqual(['Management', 'Betriebsrat'])

      click(button(create, 'Abbrechen'))
      expect(form('Neues Szenario')).toBeNull()
      expect(props.onCreate).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(button(dom.container, 'Szenario anlegen'))

      click(button(dom.container, 'Szenario anlegen'))
      click(button(form('Neues Szenario')!, 'Szenario anlegen'))
      expect(props.onCreate).toHaveBeenLastCalledWith({ author: 'works_council' })
      expect(form('Neues Szenario')).toBeNull()

      click(button(dom.container, 'Szenario anlegen'))
      enter(field(form('Neues Szenario')!, 'Urheber'), 'management')
      expect(field<HTMLInputElement>(form('Neues Szenario')!, 'Name').placeholder).toBe('Management-Plan')
      enter(field(form('Neues Szenario')!, 'Name'), '  Plan C  ')
      click(button(form('Neues Szenario')!, 'Szenario anlegen'))
      expect(props.onCreate).toHaveBeenLastCalledWith({ name: 'Plan C', author: 'management' })
      expect(props.onCreate).toHaveBeenCalledTimes(2)
    })

    it('zeigt die Szenarien als Auswahl mit Urheber, Parametern und Beschreibung des aktiven und wechselt per Klick', () => {
      const props = propsFor()
      dom.show(<ScenarioBar {...props} />)

      expect(dom.container.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe('Szenario wählen')
      expect(radios().map((radio) => [chip(radio), radio.checked])).toEqual([
        ['Plan A · Management', false],
        ['Plan B · Betriebsrat', true],
      ])
      expect(dom.container.textContent).toContain('TSA-Laufzeit: 24 Monate · Ziel-Übergangsquote: 20 % · angelegt am 02.12.2026')
      expect(dom.container.textContent).toContain('Note B')

      click(radios()[0])
      expect(props.onSwitch).toHaveBeenCalledExactlyOnceWith(PLAN_A.id)
      // Das aktive Szenario kommt von der Anwendung: ohne gültige Angabe gilt das erste
      dom.show(<ScenarioBar {...props} activeScenarioId="unbekannt" />)
      expect(radios().map((radio) => radio.checked)).toEqual([true, false])
    })

    it('ohne Zielquote steht „keine Ziel-Übergangsquote“, ohne Datum entfällt die Angabe', () => {
      const plain = { ...PLAN_A, createdAt: '', parameters: { tsaMonths: 1, targetTransferRatio: 0 } }
      dom.show(<ScenarioBar {...propsFor({ scenarios: [plain, PLAN_B], activeScenarioId: plain.id })} />)

      expect(dom.container.textContent).toContain('TSA-Laufzeit: 1 Monat · keine Ziel-Übergangsquote')
      expect(dom.container.textContent).not.toContain('angelegt am')
    })

    it('ändert Name, Beschreibung, Urheber und Parameter des aktiven Szenarios; jede Eingabe trägt einen Schlüssel je Feld', () => {
      const props = propsFor()
      dom.show(<ScenarioBar {...props} />)
      click(button(dom.container, 'Bearbeiten'))
      const edit = group('Szenario bearbeiten')!
      expect(field<HTMLInputElement>(edit, 'Name').value).toBe('Plan B')
      expect(field<HTMLTextAreaElement>(edit, 'Beschreibung').value).toBe('Note B')
      expect(field<HTMLSelectElement>(edit, 'Urheber').value).toBe('works_council')
      const months = field<HTMLInputElement>(edit, 'Standard-Laufzeit TSA (Monate)')
      const ratio = field<HTMLInputElement>(edit, 'Ziel-Übergangsquote (%)')
      expect([months.value, ratio.value, months.getAttribute('max'), ratio.getAttribute('max')]).toEqual(['24', '20', '120', '100'])

      enter(field(edit, 'Name'), 'Plan B2')
      expect(props.onUpdate).toHaveBeenLastCalledWith(PLAN_B.id, { name: 'Plan B2' }, 'br_alternative:name')
      enter(field(edit, 'Beschreibung'), 'Note B2')
      expect(props.onUpdate).toHaveBeenLastCalledWith(PLAN_B.id, { description: 'Note B2' }, 'br_alternative:description')
      enter(field(edit, 'Urheber'), 'management')
      expect(props.onUpdate).toHaveBeenLastCalledWith(PLAN_B.id, { author: 'management' }, 'br_alternative:author')
      enter(months, '12')
      expect(props.onUpdate).toHaveBeenLastCalledWith(PLAN_B.id, { parameters: { tsaMonths: 12 } }, 'br_alternative:tsaMonths')
      // Prozent als Anteil: „33.5“ sind 0,335
      enter(ratio, '33.5')
      expect(props.onUpdate).toHaveBeenLastCalledWith(PLAN_B.id, { parameters: { targetTransferRatio: 0.335 } }, 'br_alternative:targetTransferRatio')
      enter(ratio, '0')
      expect(props.onUpdate).toHaveBeenLastCalledWith(PLAN_B.id, { parameters: { targetTransferRatio: 0 } }, 'br_alternative:targetTransferRatio')
      expect(props.onUpdate).toHaveBeenCalledTimes(6)

      click(button(dom.container, 'Bearbeiten'))
      expect(group('Szenario bearbeiten')).toBeNull()
    })

    it('markiert ungültige Parameter, ohne sie weiterzugeben, und zeigt beim Verlassen den gespeicherten Wert', () => {
      const props = propsFor()
      dom.show(<ScenarioBar {...props} />)
      click(button(dom.container, 'Bearbeiten'))
      const edit = group('Szenario bearbeiten')!
      const months = field<HTMLInputElement>(edit, 'Standard-Laufzeit TSA (Monate)')
      const ratio = field<HTMLInputElement>(edit, 'Ziel-Übergangsquote (%)')

      // Laufzeit: ganze Monate von 1 bis 120; Zielquote: 0 bis 100 Prozent mit höchstens zwei Nachkommastellen
      for (const invalid of ['0', '121', '2.5', '-3', '1e2']) {
        enter(months, invalid)
        expect(months.getAttribute('aria-invalid'), invalid).toBe('true')
      }
      for (const invalid of ['101', '-1', '12.345', '1e1']) {
        enter(ratio, invalid)
        expect(ratio.getAttribute('aria-invalid'), invalid).toBe('true')
      }
      expect(props.onUpdate).not.toHaveBeenCalled()

      enter(months, '120')
      enter(ratio, '100')
      expect([months.getAttribute('aria-invalid'), ratio.getAttribute('aria-invalid')]).toEqual(['false', 'false'])
      expect(props.onUpdate).toHaveBeenCalledTimes(2)

      enter(months, '0')
      leave(months)
      expect([months.value, months.getAttribute('aria-invalid')]).toEqual(['24', 'false'])
    })

    it('löscht das aktive Szenario erst nach Rückfrage und nie das letzte', () => {
      const props = propsFor()
      dom.show(<ScenarioBar {...props} />)

      click(button(dom.container, 'Löschen'))
      const question = dom.container.querySelector('[role="alert"]')!
      expect(textOf(question.querySelector('p'))).toBe('Szenario „Plan B“ mit seinem TOM löschen? Mit „Rückgängig“ lässt es sich zurückholen.')
      click(button(question, 'Abbrechen'))
      expect(dom.container.querySelector('[role="alert"]')).toBeNull()
      expect(props.onRemove).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(button(dom.container, 'Löschen'))

      click(button(dom.container, 'Löschen'))
      click(button(dom.container, 'Szenario löschen'))
      expect(props.onRemove).toHaveBeenCalledExactlyOnceWith(PLAN_B.id)
      expect(dom.container.querySelector('[role="alert"]')).toBeNull()

      dom.show(<ScenarioBar {...props} scenarios={[PLAN_A]} activeScenarioId={PLAN_A.id} />)
      expect(button(dom.container, 'Löschen').disabled).toBe(true)
      expect(button(dom.container, 'Löschen').title).toBe('Das letzte Szenario lässt sich nicht löschen')
    })

    it('öffnet mit „Vergleichen“ die Ansicht unter der Leiste (A = aktives Szenario) und schließt sie wieder', () => {
      const compare = vi.fn(comparerFor(SCENARIOS, PLAN_B.id, 'de'))
      dom.show(<ScenarioBar {...propsFor({ compare })} />)
      const toggle = button(dom.container, 'Vergleichen')
      expect(toggle.getAttribute('aria-expanded')).toBe('false')
      expect(compare).not.toHaveBeenCalled()

      click(toggle)
      expect(toggle.getAttribute('aria-expanded')).toBe('true')
      expect(document.getElementById(toggle.getAttribute('aria-controls')!)?.querySelector('section')?.getAttribute('aria-label')).toBe('Szenario-Vergleich')
      expect(compare).toHaveBeenCalledExactlyOnceWith(PLAN_B.id, PLAN_A.id)

      click(button(dom.container, 'Schließen'))
      expect(dom.container.querySelectorAll('section')).toHaveLength(1)
      expect(toggle.getAttribute('aria-expanded')).toBe('false')
    })

    it('bietet „Vergleichen“ nur mit Vergleich an und sperrt es bei weniger als zwei Szenarien', () => {
      dom.show(<ScenarioBar {...propsFor()} />)
      expect([...dom.container.querySelectorAll('button')].map((element) => textOf(element))).not.toContain('Vergleichen')

      const compare = vi.fn(comparerFor(SCENARIOS, PLAN_B.id, 'de'))
      dom.show(<ScenarioBar {...propsFor({ compare, scenarios: [PLAN_A], activeScenarioId: PLAN_A.id })} />)
      expect(button(dom.container, 'Vergleichen').disabled).toBe(true)
      expect(button(dom.container, 'Vergleichen').title).toBe('Zum Vergleichen sind mindestens zwei Szenarien nötig')
      click(button(dom.container, 'Vergleichen'))
      expect(dom.container.querySelectorAll('section')).toHaveLength(1)
    })
  })

  describe('mit den Aktionen des Boards', () => {
    /** Zeigt den Host und liefert den jeweils letzten Stand des Boards */
    const mountHost = () => {
      const probe = { board: undefined as unknown as Board }
      dom.show(
        <Host
          onBoard={(board) => {
            probe.board = board
          }}
        />,
      )
      return probe
    }

    it('legt erst auf ausdrücklichen Wunsch Szenarien an: Management-Plan und Kopie in einem Schritt, das neue Szenario ist aktiv', () => {
      const probe = mountHost()
      // Beim bloßen Anzeigen entsteht kein Szenario.
      expect(probe.board.scenarios).toBeUndefined()
      expect(probe.board.activeScenarioId).toBeUndefined()

      click(button(dom.container, 'Szenario anlegen'))
      enter(field(form('Neues Szenario')!, 'Name'), 'Plan X')
      click(button(form('Neues Szenario')!, 'Szenario anlegen'))

      const { board } = probe
      expect(board.scenarios!.map((scenario) => [scenario.id, scenario.name, scenario.author])).toEqual([
        ['mgmt_proposal', 'Management-Plan', 'management'],
        ['br_alternative', 'Plan X', 'works_council'],
      ])
      expect(board.activeScenarioId).toBe('br_alternative')
      // Tiefe Kopie: gleich, aber unabhängig vom ersten Szenario
      expect(board.scenarios![1].tom).toEqual(TOM_A)
      expect(board.scenarios![1].tom).not.toBe(board.scenarios![0].tom)
      expect(board.past).toHaveLength(1)
      expect(radios().map((radio) => [chip(radio), radio.checked])).toEqual([
        ['Management-Plan · Management', false],
        ['Plan X · Betriebsrat', true],
      ])
    })

    it('fasst das Tippen in einem Feld zu einem Schritt für „Rückgängig“ zusammen, ein anderes Feld beginnt einen neuen', () => {
      const probe = mountHost()
      click(button(dom.container, 'Szenario anlegen'))
      click(button(form('Neues Szenario')!, 'Szenario anlegen'))
      click(button(dom.container, 'Bearbeiten'))
      const edit = group('Szenario bearbeiten')!
      const steps = () => probe.board.past.length
      const start = steps()

      for (const name of ['P', 'Pl', 'Pla', 'Plan']) enter(field(edit, 'Name'), name)
      expect(probe.board.scenarios![1].name).toBe('Plan')
      expect(steps()).toBe(start + 1)

      for (const note of ['N', 'No', 'Not']) enter(field(edit, 'Beschreibung'), note)
      expect(steps()).toBe(start + 2)
      enter(field(edit, 'Name'), 'Plan Z')
      expect(steps()).toBe(start + 3)

      enter(field(edit, 'Urheber'), 'management')
      enter(field(edit, 'Standard-Laufzeit TSA (Monate)'), '12')
      enter(field(edit, 'Ziel-Übergangsquote (%)'), '40')
      expect(probe.board.scenarios![1]).toMatchObject({ name: 'Plan Z', description: 'Not', author: 'management', parameters: { tsaMonths: 12, targetTransferRatio: 0.4 } })
      expect(steps()).toBe(start + 6)
      // Das TOM bleibt von den Eingaben unberührt.
      expect(probe.board.tom).toEqual(TOM_A)
    })

    it('wechselt das aktive Szenario (dessen TOM ist das TOM des Boards), vergleicht und löscht', () => {
      const probe = mountHost()
      click(button(dom.container, 'Szenario anlegen'))
      click(button(form('Neues Szenario')!, 'Szenario anlegen'))
      const [first, second] = probe.board.scenarios!

      click(radios()[0])
      expect(probe.board.activeScenarioId).toBe(first.id)
      expect(probe.board.tom).toBe(first.tom)
      click(radios()[1])
      expect(probe.board.tom).toBe(probe.board.scenarios![1].tom)

      click(button(dom.container, 'Vergleichen'))
      expect(dom.container.querySelector('section section')?.getAttribute('aria-label')).toBe('Szenario-Vergleich')
      // Beide Szenarien haben dasselbe TOM: Der Vergleich meldet das in einem Satz.
      expect(dom.container.textContent).toContain('stimmen überein')

      click(button(dom.container, 'Löschen'))
      click(button(dom.container, 'Szenario löschen'))
      expect(probe.board.scenarios!.map((scenario) => scenario.id)).toEqual([first.id])
      expect(probe.board.activeScenarioId).toBe(first.id)
      expect(second.id).toBe('br_alternative')
      expect(button(dom.container, 'Löschen').disabled).toBe(true)
      // Mit nur einem Szenario schließt sich die Vergleichsansicht von selbst.
      expect(dom.container.querySelector('section section')).toBeNull()
    })
  })

  describe.each([
    {
      locale: 'en' as const,
      intro: 'Variants of the TOM planning side by side',
      implicit: 'Management plan · not created',
      chips: ['Plan A · Management', 'Plan B · Works council'],
      details: 'TSA term: 24 months · Target transfer ratio: 20% · created on 02/12/2026',
      buttons: ['Create scenario'],
      withScenarios: ['New scenario', 'Edit', 'Delete', 'Compare'],
      confirm: 'Delete scenario “Plan B” with its TOM? “Undo” brings it back.',
      placeholder: 'Works council counter-proposal',
      fields: ['Name', 'Description', 'Author', 'Default TSA term (months)', 'Target transfer ratio (%)'],
    },
    {
      locale: 'fr' as const,
      intro: 'Variantes de la planification TOM côte à côte',
      implicit: 'Plan de la direction · non créé',
      chips: ['Plan A · Direction', 'Plan B · Comité d’entreprise'],
      details: 'Durée du TSA\u00A0: 24 mois · Taux de transfert cible\u00A0: 20\u00A0% · créé le 02/12/2026',
      buttons: ['Créer un scénario'],
      withScenarios: ['Nouveau scénario', 'Modifier', 'Supprimer', 'Comparer'],
      confirm: 'Supprimer le scénario «\u00A0Plan B\u00A0» avec son TOM\u00A0? «\u00A0Défaire\u00A0» permet de le récupérer.',
      placeholder: 'Contre-proposition du comité d’entreprise',
      fields: ['Nom', 'Description', 'Auteur', 'Durée standard du TSA (mois)', 'Taux de transfert cible (%)'],
    },
  ])('$locale: übersetzt, ohne deutschen Text', ({ locale, intro, implicit, chips, details, buttons, withScenarios, confirm, placeholder, fields }) => {
    const texts = MESSAGES[locale].scenarioUi.bar

    it('übersetzt die Leiste ohne Szenario und das Formular „Neues Szenario“', () => {
      dom.show(<ScenarioBar {...propsFor({ scenarios: [], activeScenarioId: undefined })} />, locale)

      expect(textOf(region().querySelector('p'))).toBe(texts.intro(MESSAGES[locale].tom.apply.button.label))
      expect(textOf(region().querySelector('p'))).toContain(intro)
      expect(textOf(region().querySelector('span.rounded-full'))).toBe(implicit)
      expect([...dom.container.querySelectorAll('button')].map((element) => textOf(element))).toEqual(buttons)
      expectNoGerman(dom.container, locale)

      click(dom.container.querySelector('button'))
      const create = form(texts.create.legend)!
      expect(field<HTMLInputElement>(create, texts.create.name).placeholder).toBe(placeholder)
      expect(create.textContent).toContain(texts.create.noteFirst(implicit.split(' · ')[0]))
      expectNoGerman(dom.container, locale)
    })

    it('übersetzt Auswahl, Angaben, Aktionen, Bearbeiten, Rückfrage und Vergleich', () => {
      const props = propsFor({ compare: comparerFor(SCENARIOS, PLAN_B.id, locale) })
      dom.show(<ScenarioBar {...props} />, locale)

      expect(radios().map((radio) => chip(radio))).toEqual(chips)
      expect(dom.container.textContent).toContain(details)
      expect([...dom.container.querySelectorAll('button')].map((element) => textOf(element))).toEqual(withScenarios)
      expectNoGerman(dom.container, locale)

      click(button(dom.container, withScenarios[1]))
      const edit = group(texts.edit.legend)!
      for (const label of fields) expect(field(edit, label), label).toBeDefined()
      expect([...field<HTMLSelectElement>(edit, fields[2]).options].map((option) => option.textContent)).toEqual(
        locale === 'en' ? ['Management', 'Works council'] : ['Direction', 'Comité d’entreprise'],
      )
      expectNoGerman(dom.container, locale)

      click(button(dom.container, withScenarios[2]))
      expect(textOf(dom.container.querySelector('[role="alert"] p'))).toBe(confirm)
      expectNoGerman(dom.container, locale)

      click(button(dom.container, withScenarios[3]))
      expect(dom.container.querySelector('section section')?.getAttribute('aria-label')).toBe(MESSAGES[locale].scenarioUi.compare.region)
      expectNoGerman(dom.container, locale)
    })
  })
})
