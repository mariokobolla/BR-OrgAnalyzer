import { describe, expect, it } from 'vitest'
import { parseQuickInput } from './quickInput.ts'
import { canMoveNode, moveNode, nextNodeId, removeNode } from './treeEdit.ts'

const TREE = parseQuickInput(`
P001; Anna; Bereichsleitung; FRA
  P002; Bernd; Teamleitung; FRA
    P003; Carla; Sachbearbeiterin; FRA
    P004; David; Sachbearbeiter; FRA
  P005; Emil; Referent; FRA
`).tree

describe('moveNode', () => {
  it('hängt eine Stelle nicht unter sich selbst oder eine ihr unterstellte Stelle', () => {
    expect(canMoveNode(TREE, 'P001', 'P003')).toBe(false)
    expect(canMoveNode(TREE, 'P002', 'P002')).toBe(false)
    expect(moveNode(TREE, 'P001', 'P003')).toBe(TREE)
  })

  it('verschiebt eine Stelle samt Unterbau und lässt den Ausgangsbaum unverändert', () => {
    const moved = moveNode(TREE, 'P002', 'P005')
    expect(moved[0].children.map((node) => node.id)).toEqual(['P005'])
    expect(moved[0].children[0].children[0]).toMatchObject({ id: 'P002', managerId: 'P005' })
    expect(moved[0].children[0].children[0].children.map((node) => node.id)).toEqual(['P003', 'P004'])
    expect(TREE[0].children.map((node) => node.id)).toEqual(['P002', 'P005'])
  })
})

describe('removeNode', () => {
  it('lässt unterstellte Stellen an die Position der entfernten Stelle aufrücken', () => {
    const [root] = removeNode(TREE, 'P002')
    expect(root.children.map((node) => [node.id, node.managerId])).toEqual([
      ['P003', 'P001'],
      ['P004', 'P001'],
      ['P005', 'P001'],
    ])
  })
})

describe('nextNodeId', () => {
  it('vergibt keine ID erneut, die nur noch im IST vorkommt', () => {
    const soll = removeNode(TREE, 'P005')
    expect(nextNodeId(TREE, soll)).toBe('P006')
  })
})
