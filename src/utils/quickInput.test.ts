import { describe, expect, it } from 'vitest'
import { parseQuickInput } from './quickInput.ts'
import { flattenTree } from './tree.ts'

describe('parseQuickInput', () => {
  it('leitet die Hierarchie aus der Einrückung und die BR-Zuständigkeit aus dem Standort ab', () => {
    const { tree, issues } = parseQuickInput(
      [
        'P001; Anna Beispiel; Bereichsleitung; fra; 14; PWM',
        '  P002; Bernd Muster; Teamleitung; DUS; G12',
        '    P003; vakant; Sachbearbeiter/in; SBR; AT',
        '  P004; Karl Extern; Berater; EXT',
        '# Kommentar',
        'P005; Greta Exempel; Leitung Paris; PAR',
      ].join('\n'),
    )

    expect(issues).toEqual([])
    expect(flattenTree(tree).map((node) => [node.id, node.managerId, node.location, node.isBrRelevant])).toEqual([
      ['P001', null, 'FRA', true],
      ['P002', 'P001', 'DUS', true],
      ['P003', 'P002', 'SBR', true],
      ['P004', 'P001', 'EXT', false],
      ['P005', null, 'PAR', false],
    ])
    expect(flattenTree(tree).map((node) => [node.name, node.grade, node.isInternal])).toEqual([
      ['Anna Beispiel', 14, true],
      ['Bernd Muster', 12, true],
      ['', null, true],
      ['Karl Extern', null, false],
      ['Greta Exempel', null, true],
    ])
  })

  it('liest CSV mit Kopfzeile in freier Spaltenreihenfolge und Manager-ID', () => {
    const { tree, issues } = parseQuickInput(
      [
        'Name,Manager-ID,ID,Standort,Abteilung,INT/EXT,Titel',
        '"Muster, Bernd",P001,P002,FRA,PWM,EXT,Teamleitung',
        '"Beispiel, Anna",,P001,FRA,PWM,INT,Bereichsleitung',
      ].join('\r\n'),
    )

    expect(issues).toEqual([])
    expect(tree).toHaveLength(1)
    expect(tree[0]).toMatchObject({ id: 'P001', name: 'Beispiel, Anna', department: 'PWM' })
    // Die Abteilung der Führungskraft wird geerbt und deshalb nicht eigens gespeichert.
    expect(tree[0].children[0]).toMatchObject({
      id: 'P002',
      name: 'Muster, Bernd',
      managerId: 'P001',
      department: '',
      isInternal: false,
    })
  })

  it('meldet Zell- und Strukturfehler gemeinsam mit Zeilennummer und lädt dann nichts', () => {
    const { tree, issues } = parseQuickInput(
      [
        'P001; Anna; Leitung; ; elf',
        '; Bernd; Teamleitung; FRA',
        'P001; Carla; Referentin; FRA',
        'P004; David; Referent; FRA; ; ; ; P999',
      ].join('\n'),
    )
    expect(tree).toEqual([])
    expect(issues).toEqual([
      { line: 1, message: 'Standort fehlt.' },
      { line: 1, message: 'Grade „elf“ ist keine Zahl.' },
      { line: 2, message: 'ID fehlt.' },
      { line: 3, message: 'ID „P001“ ist doppelt vergeben.' },
      { line: 4, message: 'Führungskraft „P999“ ist nicht vorhanden.' },
    ])

    expect(parseQuickInput('P004; David; Referent; FRA; ; ; ; P005\nP005; Emil; Referent; FRA; ; ; ; P004').issues).toEqual([
      { line: 1, message: 'Zirkuläre Unterstellung: P004 → P005 → P004.' },
    ])
  })
})
