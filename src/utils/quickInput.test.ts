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

  it('liest die Personalnummer als neunte Spalte und behandelt Vakanz-Kennzeichnungen als leer', () => {
    const { tree, issues } = parseQuickInput(
      [
        'P001; Anna; Leitung; FRA; 14; PWM; INT; ; b10003',
        '  P002; N.N.; Sachbearbeiter/in; FRA; 9; ; ; ; b99999',
        '  P003; Karl; Berater; FRA; ; ; ; ; -',
      ].join('\n'),
    )
    expect(issues).toEqual([])
    const [anna] = tree
    expect(anna).toMatchObject({ id: 'P001', personnelNumber: 'b10003', managerId: null })
    // Die Kennzeichnung „N.N.“ verwirft die Personalnummer, der Platzhalter „-“ ist keine Angabe.
    expect(anna.children[0]).toMatchObject({ id: 'P002', name: '' })
    expect(anna.children[0]).not.toHaveProperty('personnelNumber')
    expect(anna.children[1]).toMatchObject({ id: 'P003', name: 'Karl' })
    expect(anna.children[1]).not.toHaveProperty('personnelNumber')
  })

  it('ordnet Spalten wie Personalnummer, PersNr, EmployeeID und User der Personalnummer zu', () => {
    for (const header of ['Personalnummer', 'PersNr', 'Pers.-Nr.', 'EmployeeID', 'Employee ID', 'User']) {
      const { tree, issues } = parseQuickInput([`ID;Name;${header};Standort`, 'P001;Anna;b10003;FRA'].join('\n'))
      expect(issues, header).toEqual([])
      expect(tree[0], header).toMatchObject({ id: 'P001', name: 'Anna', personnelNumber: 'b10003' })
    }
  })

  it('vergibt Stellen-IDs selbst, wenn die Kopfzeile nur eine Personalnummer enthält, und löst die Führungskraft darüber auf', () => {
    const { tree, issues } = parseQuickInput(
      [
        'Personalnummer\tName\tStellenbezeichnung\tStandort\tVorgesetzter',
        'b10001\tAnna Beispiel\tBereichsleitung\tFRA\t',
        'x123456\tBernd Muster\tTeamleitung\tFRA\tb10001',
        'p0001234\t\tReferentin\tFRA\tX123456',
      ].join('\n'),
    )
    expect(issues).toEqual([])
    expect(flattenTree(tree).map((node) => [node.id, node.personnelNumber, node.managerId])).toEqual([
      ['P001', 'b10001', null],
      ['P002', 'x123456', 'P001'],
      ['P003', 'p0001234', 'P002'],
    ])
    // Eine Personalnummer ohne Namen belegt die Stelle.
    expect(flattenTree(tree)[2].name).toBe('')
  })

  it('wertet die Spalte Manager-ID zuerst als Stellen-ID und meldet doppelte Personalnummern mit Zeile', () => {
    const own = parseQuickInput(
      ['ID;Name;Personalnummer;Standort;Manager', 'P001;Anna;P002;FRA;', 'P002;Bernd;b2;FRA;P002'].join('\n'),
    )
    // „P002“ ist Stellen-ID von Bernd und zugleich Personalnummer von Anna: Die Stellen-ID gewinnt.
    expect(own.tree).toEqual([])
    expect(own.issues).toEqual([{ line: 3, message: '„P002“ kann nicht die eigene Führungskraft sein.' }])

    const duplicates = parseQuickInput(['ID;Name;Personalnummer;Standort', 'P001;Anna;b1;FRA', 'P002;Bernd; B1 ;FRA'].join('\n'))
    expect(duplicates.tree).toEqual([])
    expect(duplicates.issues).toEqual([
      { line: 3, message: 'Personalnummer „B1“ ist doppelt vergeben (auch bei „P001“).' },
    ])
  })
})
