// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OrgTree } from '../types.ts'
import { parseQuickInput } from '../utils/quickInput.ts'
import { effectiveDepartments } from '../utils/tree.ts'
import { OrgTreeView, type TreeEditing } from './OrgTreeView.tsx'

const noop = () => {}

/** P002 teilen sich Bernd (60 %) und Carla (40 %); P003 ist vakant. */
const SHARED: OrgTree = parseQuickInput(
  [
    'ID; Name; Titel; Standort; Grade; Abteilung; Manager-ID; FTE',
    'P001; Anna Leitung; Bereichsleitung; FRA; 14; PWM; ;',
    'P002; Bernd Teil; Sachbearbeiter; FRA; 9; PWM; P001; 60 %',
    'P002; Carla Teil; Sachbearbeiter; FRA; 9; PWM; P001; 40 %',
    'P003; ; Referent; FRA; 10; PWM; P001;',
  ].join('\n'),
).tree

/** Dieselbe Organisation, nachdem Bernd die geteilte Stelle verlassen hat: P002 ist nur noch mit Carla besetzt. */
const AFTER_RELEASE: OrgTree = parseQuickInput(
  [
    'ID; Name; Titel; Standort; Grade; Abteilung; Manager-ID; FTE',
    'P001; Anna Leitung; Bereichsleitung; FRA; 14; PWM; ;',
    'P002; Carla Teil; Sachbearbeiter; FRA; 9; PWM; P001; 40 %',
    'P003; ; Referent; FRA; 10; PWM; P001;',
  ].join('\n'),
).tree

/** Browser-Ereignis des Ziehens; jsdom kennt DragEvent nicht, React liest nur `dataTransfer`. */
function dragEvent(type: string): Event {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'dataTransfer', {
    value: { setData: vi.fn(), effectAllowed: 'none', dropEffect: 'none' },
  })
  return event
}

describe('OrgTreeView: Ablagezustand beim Ziehen einer Person einer geteilten Stelle', () => {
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

  const view = (tree: OrgTree, onDragNode: (nodeId: string | null, occupantIndex?: number) => void) => {
    const editing: TreeEditing = {
      gradeOptions: [9, 10, 14],
      canMove: () => true,
      onMove: noop,
      onGradeChange: noop,
      onEdit: noop,
      onAdd: noop,
      onRemove: noop,
      fill: { canFill: () => true, onDropOnVacancy: noop, onFill: noop },
      pool: { draggedPerson: null, canAssign: () => false, onDropPerson: noop, onDragNode, onReleaseOccupant: noop },
    }
    return (
      <OrgTreeView
        tree={tree}
        departments={effectiveDepartments(tree)}
        findingsByNode={new Map()}
        describe={() => {
          throw new Error('Es sind keine Befunde zu beschreiben.')
        }}
        editing={editing}
        hint="Kacheln per Drag & Drop umhängen."
        collapsed={new Set()}
        onCollapsedChange={noop}
      />
    )
  }

  /** Zeile über dem Baum: der Hinweis, solange nichts gezogen wird, sonst die Ablage „oberste Ebene“ */
  const hint = () => container.querySelector('div.h-8')?.textContent ?? ''
  const occupantRow = () => container.querySelector('ul[aria-label="Besetzung von P002"] li[draggable="true"]')!

  it('räumt auf, wenn die gezogene Person beim Ablegen im Pool aus dem Baum verschwindet (dragend erreicht React nicht)', () => {
    const onDragNode = vi.fn()
    act(() => root.render(view(SHARED, onDragNode)))
    expect(hint()).toBe('Kacheln per Drag & Drop umhängen.')

    const row = occupantRow()
    act(() => {
      row.dispatchEvent(dragEvent('dragstart'))
    })
    expect(onDragNode).toHaveBeenLastCalledWith('P002', 0)
    expect(hint()).toContain('Hier ablegen')

    // Der Pool nimmt die Person auf: P002 hat nur noch eine Besetzung, die Zeile der Person entfällt.
    act(() => root.render(view(AFTER_RELEASE, onDragNode)))
    expect(container.contains(row)).toBe(false)
    // Am ausgehängten Knoten endet sein dragend, ohne den Baum zu erreichen: Der Zustand bleibt stehen …
    act(() => {
      row.dispatchEvent(dragEvent('dragend'))
    })
    expect(hint()).toContain('Hier ablegen')

    // … bis das drop am Ablageziel (hier stellvertretend am Dokument) bis zum Fenster aufsteigt.
    act(() => {
      document.body.dispatchEvent(dragEvent('drop'))
    })
    expect(hint()).toBe('Kacheln per Drag & Drop umhängen.')
    expect(onDragNode).toHaveBeenLastCalledWith(null)
  })

  it('räumt auch bei einem Abbruch auf, der nur das Fenster erreicht (dragend)', () => {
    const onDragNode = vi.fn()
    act(() => root.render(view(SHARED, onDragNode)))
    act(() => {
      occupantRow().dispatchEvent(dragEvent('dragstart'))
    })
    expect(hint()).toContain('Hier ablegen')

    act(() => {
      document.body.dispatchEvent(dragEvent('dragend'))
    })
    expect(hint()).toBe('Kacheln per Drag & Drop umhängen.')
    expect(onDragNode).toHaveBeenLastCalledWith(null)
  })

  it('hört nach dem Aufräumen nicht mehr auf das Fenster', () => {
    const onDragNode = vi.fn()
    act(() => root.render(view(SHARED, onDragNode)))
    act(() => {
      occupantRow().dispatchEvent(dragEvent('dragstart'))
    })
    act(() => {
      document.body.dispatchEvent(dragEvent('drop'))
    })
    const calls = onDragNode.mock.calls.length

    act(() => {
      document.body.dispatchEvent(dragEvent('drop'))
      document.body.dispatchEvent(dragEvent('dragend'))
    })
    expect(onDragNode).toHaveBeenCalledTimes(calls)
  })
})
