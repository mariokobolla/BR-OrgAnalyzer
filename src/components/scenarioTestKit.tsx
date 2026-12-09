import { act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach } from 'vitest'
import { I18nProvider } from '../i18n/I18nProvider.tsx'
import type { Locale } from '../i18n/locale.ts'
import type { OrgTree, RestructuringScenario, TomCapability } from '../types.ts'
import { compareScenarios, scenarioInputs, type ScenarioComparison } from '../utils/scenarios.ts'
import { addNode, type NodeAttributes } from '../utils/treeEdit.ts'

/**
 * Hilfen der Komponententests der Szenario-Leiste und des Szenario-Vergleichs (kein Teil der Anwendung): Einhängen in jsdom mit
 * und ohne Sprachwahl, Eingaben wie ein Mensch und neutrale Beispieldaten („Plan A“, „Block A“, „Unit A“), damit in der
 * Darstellung nur das Wörterbuch spricht.
 */

/** Richtet je Test einen Container ein (im `describe` aufrufen) und liefert `show` sowie den Container. */
export function setupDom() {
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

  return {
    get container() {
      return container
    },
    /** Zeigt die Oberfläche; mit `locale` in einem `I18nProvider`, ohne Angabe wie ohne Provider (Deutsch) */
    show(ui: ReactElement, locale?: Locale) {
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
    },
  }
}

export const click = (element: Element | null | undefined) => {
  if (!element) throw new Error('Kein Element zum Klicken')
  act(() => (element as HTMLElement).click())
}

/** Gibt einen Wert so ein wie ein Mensch: React liest ihn über das native Setzen und das Ereignis (`input` bzw. `change`). */
export function enter(element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) {
  const prototype =
    element instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : element instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype
  act(() => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  })
}

/** Verlässt ein Feld (React meldet „onBlur“ über `focusout`). */
export const leave = (element: Element) => act(() => void element.dispatchEvent(new FocusEvent('focusout', { bubbles: true })))

/** Sichtbarer Text eines Elements in einer Zeile (Leerraum zusammengefasst, geschützte Leerzeichen bleiben erhalten). */
export const textOf = (element: Element | null | undefined) => (element?.textContent ?? '').replace(/[ \t\n\r\f]+/g, ' ').trim()

/** Schaltfläche nach sichtbarem Text oder `aria-label`. */
export function button(container: ParentNode, label: string): HTMLButtonElement {
  const found = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (element) => textOf(element) === label || element.getAttribute('aria-label') === label,
  )
  if (!found) throw new Error(`Keine Schaltfläche „${label}“`)
  return found
}

/** Eingabefeld zu einer Beschriftung (`<label for>`). */
export function field<T extends HTMLElement>(container: ParentNode, label: string): T {
  const found = [...container.querySelectorAll<HTMLLabelElement>('label')].find((element) => textOf(element) === label)
  const target = found && (document.getElementById(found.htmlFor) as T | null)
  if (!target) throw new Error(`Kein Feld „${label}“`)
  return target
}

// ---------------------------------------------------------------------------------------------------------------------
// Beispieldaten: zwei Szenarien („Plan A“ und „Plan B“) mit unterschiedlichem TOM

function block(
  id: string,
  name: string,
  department: string,
  istFte: number,
  sources: string[],
  patch: Partial<TomCapability>,
): TomCapability {
  return {
    id,
    name,
    department,
    location: 'FRA',
    targetGrade: 9,
    istFte,
    sollKeepFte: 0,
    sollTransferFte: 0,
    sollCutFte: 0,
    sollNewFte: 0,
    sourceNodeIds: sources,
    rationale: '',
    ...patch,
  }
}

/** Plan A: Block A bleibt zu 2,0 (1,0 Übergang, 1,0 Abbau), Block C geht ganz über; Block D gibt es nicht */
export const TOM_A: TomCapability[] = [
  block('CAP01', 'Block A', 'Unit A', 4, ['A1', 'A2', 'A3', 'A4'], { sollKeepFte: 2, sollTransferFte: 1, sollCutFte: 1, sollNewFte: 0.5 }),
  block('CAP02', 'Block B', 'Unit B', 3, ['B1', 'B2', 'B3'], { sollKeepFte: 3 }),
  block('CAP03', 'Block C', 'Unit A', 2, ['C1', 'C2'], { sollTransferFte: 2 }),
]

/** Plan B: Block A bleibt zu 3,0 plus 1,0 TSA (24 Monate, Mindestbedarf 4,0), Block C entfällt, Block D ist neu */
export const TOM_B: TomCapability[] = [
  block('CAP01', 'Block A', 'Unit A', 4, ['A1', 'A2', 'A3', 'A4'], {
    sollKeepFte: 3,
    sollNewFte: 0.5,
    tsaFte: 1,
    tsaDurationMonths: 24,
    operationalDemandFte: 4,
  }),
  block('CAP02', 'Block B', 'Unit B', 3, ['B1', 'B2', 'B3'], { sollKeepFte: 3 }),
  block('CAP04', 'Block D', 'Unit D', 0, [], { sollNewFte: 1 }),
]

export const PLAN_A: RestructuringScenario = {
  id: 'mgmt_proposal',
  name: 'Plan A',
  description: '',
  author: 'management',
  tom: TOM_A,
  parameters: { tsaMonths: 36, targetTransferRatio: 0.35 },
  createdAt: '2026-12-01',
}

export const PLAN_B: RestructuringScenario = {
  id: 'br_alternative',
  name: 'Plan B',
  description: 'Note B',
  author: 'works_council',
  tom: TOM_B,
  parameters: { tsaMonths: 24, targetTransferRatio: 0.2 },
  createdAt: '2026-12-02',
}

const attributes = (name: string, title: string, patch: Partial<NodeAttributes> = {}): NodeAttributes => ({
  name,
  title,
  grade: 9,
  location: 'FRA',
  department: 'Unit A',
  isInternal: true,
  ...patch,
})

/** Das IST zu den Quellstellen der Funktionsblöcke: je Stelle eine Person mit 1,0 FTE (neun Köpfe) unter einer Leitung */
export function istTree(): OrgTree {
  let org = addNode([], null, 'L1', attributes('Person 0', 'Role L', { structureRole: 'gruppenleitung', grade: 12 }))
  for (const id of ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'C1', 'C2']) {
    org = addNode(org, 'L1', id, attributes(`Person ${id}`, 'Clerk Alpha'))
  }
  return org
}

/** Wie die Anwendung: `compareScenarios` über die Szenarien, mit dem IST (Köpfe) und der Sprache der Oberfläche */
export function comparerFor(
  scenarios: readonly RestructuringScenario[],
  activeScenarioId: string,
  locale: Locale,
  withIst = true,
): (aId: string, bId: string) => ScenarioComparison | null {
  const active = scenarios.find((scenario) => scenario.id === activeScenarioId)!
  const inputs = scenarioInputs({ tom: active.tom, scenarios, activeScenarioId })
  const ist = istTree()
  return (aId, bId) => {
    const a = inputs.find((input) => input.id === aId)
    const b = inputs.find((input) => input.id === bId)
    return a && b ? compareScenarios(a, b, withIst ? { ist } : {}, locale) : null
  }
}
