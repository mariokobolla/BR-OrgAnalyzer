import { describe, expect, it } from 'vitest'
import { parseQuickInput, summarizeWarnings } from './quickInput.ts'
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
    // Saarbrücken (SBR, OBS) gehört nicht zur Zuständigkeit des Betriebsrats Frankfurt.
    expect(flattenTree(tree).map((node) => [node.id, node.managerId, node.location, node.isBrRelevant])).toEqual([
      ['P001', null, 'FRA', true],
      ['P002', 'P001', 'DUS', true],
      ['P003', 'P002', 'SBR', false],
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
    // Zeile 2 hat keine ID und erhält selbst eine (P002); nur die doppelte ID und die Struktur werden beanstandet.
    expect(issues).toEqual([
      { line: 1, message: 'Standort fehlt.' },
      { line: 1, message: 'Grade „elf“ ist keine Zahl.' },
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

describe('parseQuickInput: Excel- und HR-Exporte', () => {
  it('erkennt HR-Bezeichnungen für Grade und Führungskraft', () => {
    for (const header of ['Entgeltgruppe', 'Tarifgruppe', 'EG']) {
      const { tree, issues } = parseQuickInput([`ID;Name;Standort;${header}`, 'P001;Anna;FRA;EG 9'].join('\n'))
      expect(issues, header).toEqual([])
      expect(tree[0].grade, header).toBe(9)
    }
    for (const header of ['Disziplinarischer Vorgesetzter', 'Vorgesetzten-ID', 'Reports To']) {
      const { tree, issues } = parseQuickInput(
        [`ID;Name;Standort;${header}`, 'P001;Anna;FRA;', 'P002;Bernd;FRA;P001'].join('\n'),
      )
      expect(issues, header).toEqual([])
      expect(tree[0].children.map((child) => child.id), header).toEqual(['P002'])
    }
  })

  it('erkennt eine Kopfzeile ohne ID-Spalte an Name und weiteren bekannten Spalten', () => {
    const { tree, issues } = parseQuickInput(['Name;Titel;Standort', 'Anna Beispiel;Bereichsleitung;FRA'].join('\n'))
    expect(issues).toEqual([])
    expect(tree).toHaveLength(1)
    expect(tree[0]).toMatchObject({ id: 'P001', name: 'Anna Beispiel', title: 'Bereichsleitung' })
  })

  it('vergibt fortlaufende IDs für Zeilen ohne ID und lässt vorhandene IDs aus', () => {
    const { tree, issues } = parseQuickInput(
      [
        'P001; Anna Beispiel; Bereichsleitung; FRA',
        '  ; Bernd Muster; Teamleitung; FRA',
        '    P002; Carla Exempel; Referentin; FRA',
        '    ; Dirk Probe; Referent; FRA',
      ].join('\n'),
    )
    expect(issues).toEqual([])
    expect(flattenTree(tree).map((node) => [node.id, node.name, node.managerId])).toEqual([
      ['P001', 'Anna Beispiel', null],
      ['P003', 'Bernd Muster', 'P001'],
      ['P002', 'Carla Exempel', 'P003'],
      ['P004', 'Dirk Probe', 'P003'],
    ])
  })

  it('löst die Führungskraft über den Namen auf – „Nachname, Vorname“ wie „Vorname Nachname“, mit Titel und Umlauten', () => {
    const { tree, issues } = parseQuickInput(
      [
        'Name\tStellenbezeichnung\tStandort\tDisziplinarischer Vorgesetzter',
        'Beispiel, Anna\tBereichsleitung\tFRA\t',
        'Dr. Bernd Müller\tAbteilungsleitung\tFRA\tAnna Beispiel',
        'Carla Exempel\tTeamleitung\tFRA\t"Müller, Bernd"',
        'Dirk Probe\tReferent\tFRA\tProf. Mueller Bernd',
      ].join('\n'),
    )
    expect(issues).toEqual([])
    expect(flattenTree(tree).map((node) => [node.id, node.managerId])).toEqual([
      ['P001', null],
      ['P002', 'P001'],
      ['P003', 'P002'],
      ['P004', 'P002'],
    ])
  })

  it('meldet eine nicht eindeutige oder unbekannte Führungskraft mit Zeile und lädt dann nichts', () => {
    const { tree, issues } = parseQuickInput(
      [
        'ID;Name;Standort;Führungskraft',
        'P001;Anna Beispiel;FRA;',
        'P002;Anna Beispiel;FRA;',
        'P003;Bernd Muster;FRA;Beispiel, Anna',
        'P004;Carla Exempel;FRA;Niemand Bekannter',
      ].join('\n'),
    )
    expect(tree).toEqual([])
    expect(issues).toEqual([
      {
        line: 4,
        message: 'Führungskraft „Beispiel, Anna“ ist nicht eindeutig (P001, P002). Bitte Stellen-ID oder Personalnummer angeben.',
      },
      { line: 5, message: 'Führungskraft „Niemand Bekannter“ ist nicht vorhanden.' },
    ])
  })

  it('zieht bei der Führungskraft die Stellen-ID der Personalnummer und diese dem Namen vor', () => {
    const { tree, issues } = parseQuickInput(
      [
        'ID;Name;Personalnummer;Standort;Führungskraft',
        'P001;Anna Beispiel;b10001;FRA;',
        'P002;Bernd Muster;b10002;FRA;B10001',
        'P003;Carla Exempel;b10003;FRA;Bernd Muster',
      ].join('\n'),
    )
    expect(issues).toEqual([])
    expect(flattenTree(tree).map((node) => [node.id, node.managerId])).toEqual([
      ['P001', null],
      ['P002', 'P001'],
      ['P003', 'P002'],
    ])
  })

  it('erkennt Tabulatoren aus Excel-Kopien vor Semikolon und Komma', () => {
    const { tree, issues } = parseQuickInput(
      [
        'ID\tName\tTitel\tStandort\tGrade',
        'P001\tBeispiel, Anna\tLeitung; Strategie\tFRA\t14',
        'P002\tMuster, Bernd\tTeamleitung, Vertrieb\tDUS\tEG 9',
      ].join('\n'),
    )
    expect(issues).toEqual([])
    expect(flattenTree(tree).map((node) => [node.name, node.title, node.location, node.grade])).toEqual([
      ['Beispiel, Anna', 'Leitung; Strategie', 'FRA', 14],
      ['Muster, Bernd', 'Teamleitung, Vertrieb', 'DUS', 9],
    ])
  })

  it('behält bei Tabulator-Trennung eine leere erste Spalte der Kopfzeile bei', () => {
    const { tree, issues } = parseQuickInput(['\tName\tStandort', '1\tAnna Beispiel\tFRA', '2\tBernd Muster\tDUS'].join('\n'))
    expect(issues).toEqual([])
    expect(flattenTree(tree).map((node) => [node.id, node.name, node.location])).toEqual([
      ['P001', 'Anna Beispiel', 'FRA'],
      ['P002', 'Bernd Muster', 'DUS'],
    ])
  })

  it('ordnet Klarnamen aller Standorte den Kürzeln zu und warnt je unbekanntem Standort einmal', () => {
    const { tree, issues, warnings } = parseQuickInput(
      [
        'P001; Anna; Leitung; Frankfurt',
        '  P002; Bernd; Teamleitung; Düsseldorf',
        '  P003; Carla; Referentin; saarbrücken',
        '  P004; David; Referent; Duesseldorf',
        '  P005; Emil; Referent; Berlin',
        '  P006; Greta; Referentin; PAR',
        '  P007; Ida; Referentin; BERLIN',
        '  P008; Jan; Referent; Leipzig',
        '  P009; Kai; Referent; Hamburg',
        '  P010; Lea; Referentin; Münster',
        '  P011; Max; Referent; Essen',
        '  P012; Nina; Referentin; Hannover',
        '  P013; Olga; Referentin; Bremen',
        '  P014; Paul; Referent; Rottweil',
      ].join('\n'),
    )
    expect(issues).toEqual([])
    expect(flattenTree(tree).map((node) => [node.location, node.isBrRelevant])).toEqual([
      ['FRA', true],
      ['DUS', true],
      ['SBR', false],
      ['DUS', true],
      ['BERLIN', false],
      ['PAR', false],
      ['BERLIN', false],
      ['LEIPZIG', false],
      ['HAM', true],
      ['MUE', true],
      ['ESS', true],
      ['HAN', true],
      ['BRE', true],
      ['ROT', true],
    ])
    // Die Standorte des Betriebsrats sind bekannt; Saarbrücken und Paris sind bekannt, aber nicht zuständig.
    expect(warnings).toEqual([
      { line: 5, message: 'Standort „Berlin“ in den Zeilen 5, 7 ist unbekannt und begründet keine BR-Zuständigkeit.' },
      { line: 8, message: 'Standort „Leipzig“ in Zeile 8 ist unbekannt und begründet keine BR-Zuständigkeit.' },
    ])
  })

  it('lädt auch mit Warnungen, liefert sonst keine und fasst viele Warnungen für die Meldung zusammen', () => {
    expect(parseQuickInput('P001; Anna; Leitung; FRA').warnings).toEqual([])
    expect(parseQuickInput('P001; Anna; Leitung; Rottweil').warnings).toEqual([])
    const unknown = parseQuickInput('P001; Anna; Leitung; Berlin')
    expect(unknown.issues).toEqual([])
    expect(unknown.tree).toHaveLength(1)
    expect(unknown.warnings).toHaveLength(1)

    const warning = (line: number) => ({ line, message: `Hinweis ${line}.` })
    expect(summarizeWarnings([warning(2)])).toBe('Hinweis 2.')
    expect(summarizeWarnings([2, 4, 6, 8, 10].map(warning))).toBe('Hinweis 2. Hinweis 4. Hinweis 6. … und 2 weitere Hinweise.')
  })
})

describe('parseQuickInput: Strukturrolle', () => {
  it('liest die optionale Spalte Strukturrolle aus der Kopfzeile, auch als Klartext, und lässt das Feld sonst weg', () => {
    for (const header of ['Strukturrolle', 'OHB-Strukturrolle', 'Strukturebene']) {
      const { tree, issues, warnings } = parseQuickInput(
        [
          `ID;Name;Titel;Standort;${header}`,
          'P001;Anna;Leitung;FRA;Abteilungsleitung',
          'P002;Bernd;Referent;FRA;Team-/Sachgebietsleitung',
          'P003;Carla;Expertin;FRA;fachstruktur',
          'P004;David;Referent;FRA;automatisch',
          'P005;Emil;Referent;FRA;',
        ].join('\n'),
      )
      expect(issues, header).toEqual([])
      expect(warnings, header).toEqual([])
      expect(flattenTree(tree).map((node) => node.structureRole), header).toEqual([
        'abteilungsleitung',
        'teamleitung',
        'fachstruktur',
        undefined,
        undefined,
      ])
      expect(tree[3], header).not.toHaveProperty('structureRole')
    }

    // Ohne die Spalte bleibt das Format unverändert: kein Feld, keine Warnung.
    const without = parseQuickInput('P001; Anna; Abteilungsleitung; FRA')
    expect(without.warnings).toEqual([])
    expect(without.tree[0]).not.toHaveProperty('structureRole')
  })

  it('liest die Strukturrolle ohne Kopfzeile als zehnte Spalte', () => {
    const { tree, issues } = parseQuickInput(
      [
        'P001; Anna; Leitung; FRA; 14; PWM; INT; ; b10003; Bereichsleitung',
        '  P002; Bernd; Referent; FRA; 10; ; ; ; ; gruppenleitung',
      ].join('\n'),
    )
    expect(issues).toEqual([])
    expect(tree[0]).toMatchObject({ id: 'P001', personnelNumber: 'b10003', structureRole: 'bereichsleitung' })
    expect(tree[0].children[0]).toMatchObject({ id: 'P002', structureRole: 'gruppenleitung' })
  })

  it('warnt vor einer unbekannten Strukturrolle je Angabe, lädt aber und leitet sie aus der Bezeichnung ab', () => {
    const { tree, issues, warnings } = parseQuickInput(
      [
        'ID;Name;Titel;Standort;Strukturrolle',
        'P001;Anna;Bereichsleitung;FRA;Chef',
        'P002;Bernd;Referent;FRA;chef',
        'P003;Carla;Referentin;FRA;Gruppenleitung',
      ].join('\n'),
    )
    expect(issues).toEqual([])
    expect(warnings).toEqual([
      {
        line: 2,
        message: 'Strukturrolle „Chef“ in den Zeilen 2, 3 ist unbekannt und wird aus der Stellenbezeichnung abgeleitet.',
      },
    ])
    expect(flattenTree(tree).map((node) => node.structureRole)).toEqual([undefined, undefined, 'gruppenleitung'])
  })
})

describe('parseQuickInput: FTE', () => {
  const ROWS = ['P001;Anna;Leitung;FRA', 'P002;Bernd;Referent;FRA', 'P003;Carla;Referentin;FRA', 'P004;David;Analyst;FRA']

  it('liest die optionale Spalte FTE aus der Kopfzeile in allen Schreibweisen und lässt Vollzeit weg', () => {
    for (const header of ['FTE', 'Kapazität', 'Stellenanteil', 'Capacity', 'Beschäftigungsgrad']) {
      const { tree, issues, warnings } = parseQuickInput(
        [`ID;Name;Titel;Standort;${header}`, ...ROWS.map((row, index) => `${row};${['', '0,5', '50 %', '1'][index]}`)].join('\n'),
      )
      expect(issues, header).toEqual([])
      expect(warnings, header).toEqual([])
      expect(flattenTree(tree).map((node) => node.fte), header).toEqual([undefined, 0.5, 0.5, undefined])
      // Vollzeit gilt als Standard und steht nicht im Datensatz.
      expect(tree[0], header).not.toHaveProperty('fte')
    }

    // Ohne die Spalte bleibt das Format unverändert: kein Feld, keine Warnung.
    const without = parseQuickInput(ROWS.join('\n'))
    expect(without.warnings).toEqual([])
    expect(flattenTree(without.tree).some((node) => 'fte' in node)).toBe(false)
  })

  it('liest FTE ohne Kopfzeile als elfte Spalte', () => {
    const { tree, issues } = parseQuickInput(
      [
        'P001; Anna; Leitung; FRA; 14; PWM; INT; ; b10003; Bereichsleitung; 0,8',
        '  P002; Bernd; Referent; FRA; 10; ; ; ; ; ; 0.6',
      ].join('\n'),
    )
    expect(issues).toEqual([])
    expect(tree[0]).toMatchObject({ id: 'P001', structureRole: 'bereichsleitung', fte: 0.8 })
    expect(tree[0].children[0]).toMatchObject({ id: 'P002', fte: 0.6 })
  })

  it('warnt vor ungültigen Werten je Angabe, lädt aber und wertet sie als 1,0', () => {
    const { tree, issues, warnings } = parseQuickInput(
      [
        'ID;Name;Titel;Standort;FTE',
        'P001;Anna;Leitung;FRA;1,5',
        'P002;Bernd;Referent;FRA;0,05',
        'P003;Carla;Referentin;FRA;1,5',
        'P004;David;Analyst;FRA;halbtags',
        'P005;Emil;Analyst;FRA;0,1',
      ].join('\n'),
    )
    expect(issues).toEqual([])
    expect(warnings.map(({ line, message }) => [line, message])).toEqual([
      [
        2,
        'FTE „1,5“ in den Zeilen 2, 4 ist ungültig (zulässig: 0,1 bis 1,0, z. B. „0,5“ oder „50 %“) und wird als 1,0 gewertet.',
      ],
      [3, 'FTE „0,05“ in Zeile 3 ist ungültig (zulässig: 0,1 bis 1,0, z. B. „0,5“ oder „50 %“) und wird als 1,0 gewertet.'],
      [5, 'FTE „halbtags“ in Zeile 5 ist ungültig (zulässig: 0,1 bis 1,0, z. B. „0,5“ oder „50 %“) und wird als 1,0 gewertet.'],
    ])
    expect(flattenTree(tree).map((node) => node.fte)).toEqual([undefined, undefined, undefined, undefined, 0.1])
  })
})
