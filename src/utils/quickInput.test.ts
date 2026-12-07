import { describe, expect, it } from 'vitest'
import { parseQuickInput, parseSollReturnInput, summarizeWarnings } from './quickInput.ts'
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

  it('kennt die Teilzeit-Spalten aus HR-Exporten und liest Prozentangaben in allen Schreibweisen', () => {
    for (const header of ['Teilzeit', 'Teilzeitquote', 'Beschäftigungsgrad', 'Arbeitszeitanteil', 'Prozent']) {
      const { tree, issues, warnings } = parseQuickInput(
        [
          `ID;Name;Titel;Standort;${header}`,
          'P001;Anna;Leitung;FRA;100%',
          'P002;Bernd;Referent;FRA;20%',
          'P003;Carla;Referentin;FRA;40 %',
          'P004;David;Analyst;FRA;60,0 %',
          'P005;Emil;Analyst;FRA;0,8',
        ].join('\n'),
      )
      expect(issues, header).toEqual([])
      expect(warnings, header).toEqual([])
      expect(flattenTree(tree).map((node) => node.fte), header).toEqual([undefined, 0.2, 0.4, 0.6, 0.8])
    }
  })
})

describe('parseQuickInput: mehrere Besetzungen je Stelle (n:1)', () => {
  const HEADER = 'ID;Name;Personalnummer;Titel;Standort;Grade;Teilzeitquote;Manager'
  const node = (tree: ReturnType<typeof parseQuickInput>['tree'], id: string) => flattenTree(tree).find((entry) => entry.id === id)!

  it('fasst Zeilen mit derselben Stellen-ID und verschiedenen Personen zu einer Stelle mit mehreren Besetzungen zusammen', () => {
    const { tree, issues, warnings } = parseQuickInput(
      [
        HEADER,
        'P001;Anna Beispiel;b1;Bereichsleitung;FRA;14;100%;',
        'P003;Laura Hoffmann;b20004;Sachbearbeitung;FRA;9;60%;P001',
        'P003;Jonas Richter;b20011;Sachbearbeitung;FRA;9;40 %;P001',
        'P004;Carla Test;b3;Sachbearbeitung;FRA;9;80,0 %;P001',
      ].join('\n'),
    )
    expect(issues).toEqual([])
    const shared = node(tree, 'P003')
    expect(shared.occupants).toEqual([
      { name: 'Laura Hoffmann', personnelNumber: 'b20004', fte: 0.6, isInternal: true },
      { name: 'Jonas Richter', personnelNumber: 'b20011', fte: 0.4, isInternal: true },
    ])
    expect(shared.name).toBe('Laura Hoffmann / Jonas Richter')
    expect(shared).not.toHaveProperty('fte')
    expect(flattenTree(tree).map((entry) => entry.id)).toEqual(['P001', 'P003', 'P004'])
    expect(node(tree, 'P004')).toMatchObject({ name: 'Carla Test', fte: 0.8 })
    // Die Zusammenführung wird gemeldet, damit sie nicht unbemerkt bleibt.
    expect(warnings).toEqual([
      {
        line: 3,
        message:
          'Zeilen mit derselben Stellen-ID und gleichen Stellenangaben, aber verschiedenen Personen wurden zu einer Stelle ' +
          'mit mehreren Besetzungen (n:1) zusammengefasst: P003 (Zeilen 3, 4).',
      },
    ])
  })

  it('fasst auch drei Personen und eingerückte Zeilen zusammen; Unterstellte hängen an der Stelle', () => {
    const { tree, issues } = parseQuickInput(
      [
        'P001; Anna; Bereichsleitung; FRA; 14',
        '  P003; Laura Hoffmann; Gruppenleitung; FRA; 12; ; ; ; b20004; ; 50%',
        '  P003; Jonas Richter; Gruppenleitung; FRA; 12; ; ; ; b20011; ; 30%',
        '  P003; Mia Weber; Gruppenleitung; FRA; 12; ; ; ; b20012; ; 20%',
        '    P005; Eva; Praktikantin; FRA; 5',
      ].join('\n'),
    )
    expect(issues).toEqual([])
    expect(node(tree, 'P003').occupants?.map((person) => [person.name, person.fte])).toEqual([
      ['Laura Hoffmann', 0.5],
      ['Jonas Richter', 0.3],
      ['Mia Weber', 0.2],
    ])
    expect(node(tree, 'P003').managerId).toBe('P001')
    expect(node(tree, 'P005').managerId).toBe('P003')
  })

  it('weist doppelte Personalnummern und dieselbe Person weiterhin ab', () => {
    const samePersonnelNumber = parseQuickInput(
      ['ID;Name;Personalnummer;Titel;Standort', 'P003;Laura;b1;Sachbearbeitung;FRA', 'P003;Jonas;B1;Sachbearbeitung;FRA'].join('\n'),
    )
    expect(samePersonnelNumber.tree).toEqual([])
    expect(samePersonnelNumber.issues).toEqual([
      { line: 3, message: 'ID „P003“ ist doppelt vergeben.' },
      { line: 3, message: 'Personalnummer „B1“ ist doppelt vergeben (auch bei „P003“).' },
    ])

    const samePerson = parseQuickInput(
      ['ID;Name;Titel;Standort', 'P003;Laura Hoffmann;Sachbearbeitung;FRA', 'P003; laura  hoffmann ;Sachbearbeitung;FRA'].join('\n'),
    )
    expect(samePerson.issues).toEqual([{ line: 3, message: 'ID „P003“ ist doppelt vergeben.' }])
  })

  it('bleibt bei der Fehlermeldung, wenn die Stellenangaben abweichen oder eine Zeile eine Vakanz ist', () => {
    const different = parseQuickInput(
      ['ID;Name;Titel;Standort;Grade', 'P003;Laura;Sachbearbeitung;FRA;9', 'P003;Jonas;Referent;FRA;9'].join('\n'),
    )
    expect(different.issues).toEqual([{ line: 3, message: 'ID „P003“ ist doppelt vergeben.' }])
    for (const second of ['P003;Jonas;Sachbearbeitung;FRA;10', 'P003;Jonas;Sachbearbeitung;DUS;9']) {
      const grade = parseQuickInput(['ID;Name;Titel;Standort;Grade', 'P003;Laura;Sachbearbeitung;FRA;9', second].join('\n'))
      expect(grade.issues, second).toEqual([{ line: 3, message: 'ID „P003“ ist doppelt vergeben.' }])
    }

    const vacancy = parseQuickInput(
      ['ID;Name;Titel;Standort', 'P003;Laura;Sachbearbeitung;FRA', 'P003;vakant;Sachbearbeitung;FRA'].join('\n'),
    )
    expect(vacancy.issues).toEqual([{ line: 3, message: 'ID „P003“ ist doppelt vergeben.' }])
    const vacancyFirst = parseQuickInput(
      ['ID;Name;Titel;Standort', 'P003;;Sachbearbeitung;FRA', 'P003;Jonas;Sachbearbeitung;FRA'].join('\n'),
    )
    expect(vacancyFirst.issues).toEqual([{ line: 3, message: 'ID „P003“ ist doppelt vergeben.' }])
  })

  it('warnt, wenn die Besetzungen zusammen mehr als die Kapazität der Stelle ergeben (z. B. fehlt die Spalte FTE)', () => {
    const { tree, issues, warnings } = parseQuickInput(
      ['ID;Name;Titel;Standort', 'P003;Laura;Sachbearbeitung;FRA', 'P003;Jonas;Sachbearbeitung;FRA'].join('\n'),
    )
    expect(issues).toEqual([])
    expect(node(tree, 'P003').occupants).toHaveLength(2)
    expect(warnings.map(({ message }) => message)).toEqual([
      expect.stringContaining('P003 (Zeilen 2, 3)'),
      'Stelle „P003“ (Zeilen 2, 3): Die Besetzungen ergeben zusammen 2,0 FTE und überschreiten die Kapazität von 1,0 FTE. ' +
        'Bitte die Spalte FTE bzw. den Arbeitszeitanteil prüfen.',
    ])
  })

  it('löst eine Führungskraft auch über die Personalnummer der zweiten Person einer Stelle auf', () => {
    const { tree, issues } = parseQuickInput(
      [
        'ID;Name;Personalnummer;Titel;Standort;Manager',
        'P003;Laura;b20004;Gruppenleitung;FRA;',
        'P003;Jonas;b20011;Gruppenleitung;FRA;',
        'P004;Eva;b5;Sachbearbeitung;FRA;b20011',
        'P005;Gert;b6;Sachbearbeitung;FRA;Jonas',
      ].join('\n'),
    )
    expect(issues).toEqual([])
    expect(node(tree, 'P004').managerId).toBe('P003')
    expect(node(tree, 'P005').managerId).toBe('P003')
  })

  it('liest die Kapazität der Stelle aus der Spalte Stellenkapazität: eine 60-%-Kraft auf einer 1,0-Stelle', () => {
    const { tree, issues, warnings } = parseQuickInput(
      ['ID;Name;Titel;Standort;Teilzeit;Stellenkapazität', 'P003;Laura;Sachbearbeitung;FRA;60%;1,0', 'P004;Jonas;Sachbearbeitung;FRA;50%;0,5'].join('\n'),
    )
    expect(issues).toEqual([])
    expect(warnings).toEqual([])
    expect(node(tree, 'P003')).toMatchObject({ fte: 0.6, positionCapacity: 1 })
    // Entspricht die Kapazität dem Arbeitszeitanteil, bleibt es bei der bisherigen Form.
    expect(node(tree, 'P004')).toMatchObject({ fte: 0.5 })
    expect(node(tree, 'P004')).not.toHaveProperty('positionCapacity')

    const invalid = parseQuickInput(['ID;Name;Titel;Standort;Stellenkapazität', 'P003;Laura;Sachbearbeitung;FRA;2'].join('\n'))
    expect(invalid.issues).toEqual([])
    expect(invalid.warnings.map(({ message }) => message)).toEqual([
      'Stellenkapazität „2“ in Zeile 2 ist ungültig (zulässig: 0,1 bis 1,0) und wird ignoriert.',
    ])
  })
})

describe('parseQuickInput: CSV „Alle Daten für HR“ mit Spalte Zustand', () => {
  const HEADER = 'Zustand;Stellen-ID;Personalnummer;Name;Stellenbezeichnung;Grade;Standort'

  it('meldet statt einer Fehlerflut einen Hinweis: Jede fortgeführte Stelle steht als IST und als SOLL darin', () => {
    const { tree, issues } = parseQuickInput(
      [HEADER, 'IST;P001;b1;Anna;Bereichsleitung;14;FRA', 'SOLL;P001;b1;Anna;Bereichsleitung;14;FRA'].join('\n'),
    )
    expect(tree).toEqual([])
    expect(issues).toHaveLength(1)
    expect(issues[0].message).toContain('Spalte „Zustand“')
    expect(issues[0].message).toContain('HR-Rücklauf')
  })

  it('hält eine Spalte „Stand“ oder „Status“ ohne Zustände für etwas anderes: Datum bzw. Intern/Extern', () => {
    const stand = parseQuickInput(['ID;Name;Titel;Standort;Stand', 'P001;Anna;Bereichsleitung;FRA;01.12.2026'].join('\n'))
    expect(stand.issues).toEqual([])
    const status = parseQuickInput(['ID;Name;Titel;Standort;Status', 'P001;Anna;Bereichsleitung;FRA;Extern'].join('\n'))
    expect(status.issues).toEqual([])
    expect(flattenTree(status.tree)[0].isInternal).toBe(false)
  })
})

describe('parseSollReturnInput: Rücklauf von Human Resources', () => {
  const HEADER =
    'Zustand;Stellen-ID;Personalnummer;Name;Stellenbezeichnung;OHB-Strukturrolle;Grade;Standort;Abteilung;Intern/Extern;' +
    'Stellenkapazität (FTE);Personen-Anteil (FTE);Anteil (%);Führungskraft-ID;Führungskraft-Name;Vorgeschlagene Besetzung (§ 613a);' +
    'Status § 613a / Widerspruch;BR-Zuständig;BetrVG-Befunde;Governance-Hinweise'
  /** Zeile des Exports: nur die Spalten, auf die es ankommt; alle übrigen bleiben leer. */
  const row = (cells: {
    state: string
    id: string
    pn?: string
    name?: string
    title?: string
    grade?: string
    location?: string
    capacity?: string
    share?: string
    manager?: string
    proposal?: string
    status?: string
    findings?: string
  }) =>
    [
      cells.state,
      cells.id,
      cells.pn ?? '',
      cells.name ?? '',
      cells.title ?? 'Sachbearbeitung',
      '',
      cells.grade ?? '9',
      cells.location ?? 'FRA',
      '',
      'Intern',
      cells.capacity ?? '1,0',
      cells.share ?? '1,0',
      '',
      cells.manager ?? '',
      '',
      cells.proposal ?? '',
      cells.status ?? '',
      'Ja',
      cells.findings ?? '',
      '',
    ].join(';')
  const csv = (...rows: string[]) => [HEADER, ...rows].join('\r\n')
  const node = (tree: ReturnType<typeof parseQuickInput>['tree'], id: string) => flattenTree(tree).find((entry) => entry.id === id)!

  it('überspringt die Zeilen IST und Entfallen und baut aus den Zeilen SOLL den neuen SOLL-Stand', () => {
    const result = parseSollReturnInput(
      csv(
        row({ state: 'IST', id: 'P001', name: 'Anna', title: 'Bereichsleitung', grade: '14' }),
        row({ state: 'IST', id: 'P002', name: 'Bernd', manager: 'P001' }),
        row({ state: 'SOLL', id: 'P001', name: 'Anna', title: 'Bereichsleitung', grade: '14' }),
        row({ state: 'SOLL', id: 'P002', name: 'Bernd', manager: 'P001', grade: '10' }),
        row({ state: 'Entfallen', id: 'P003', name: 'Carla', manager: 'P001' }),
      ),
    )

    expect(result.issues).toEqual([])
    expect(result.counts).toEqual({ soll: 2, pool1: 0, pool2: 0, ist: 2, removed: 1 })
    expect(flattenTree(result.soll).map((entry) => [entry.id, entry.name, entry.grade, entry.managerId])).toEqual([
      ['P001', 'Anna', 14, null],
      ['P002', 'Bernd', 10, 'P001'],
    ])
    expect(result.pool).toEqual([])
  })

  it('erkennt die Spalte „Zustand“ auch unter „Stand“ und „Status“, wenn die Zellen Zustände nennen', () => {
    const lines = (header: string) => [
      header,
      'IST;P001;Anna;Bereichsleitung;FRA',
      'SOLL;P001;Anna;Bereichsleitung;FRA',
    ]
    for (const name of ['Zustand', 'Stand', 'Status']) {
      const result = parseSollReturnInput(lines(`${name};ID;Name;Titel;Standort`).join('\n'))
      expect(result.issues).toEqual([])
      expect(result.counts?.soll).toBe(1)
      expect(flattenTree(result.soll)).toHaveLength(1)
    }
  })

  it('liest ohne Spalte „Zustand“ die gesamte Eingabe als neuen SOLL-Stand; der Pool bleibt (keine Angabe)', () => {
    const result = parseSollReturnInput('ID;Name;Titel;Standort\nP001;Anna;Bereichsleitung;FRA\nP002;Bernd;Teamleitung;FRA')
    expect(result.issues).toEqual([])
    expect(flattenTree(result.soll).map((entry) => entry.id)).toEqual(['P001', 'P002'])
    expect(result.pool).toBeUndefined()
    expect(result.counts).toBeUndefined()
  })

  it('fasst mehrere SOLL-Zeilen einer Stelle zu Besetzungen (n:1) zusammen und überspringt die Zeile „Teilvakanz“', () => {
    const result = parseSollReturnInput(
      csv(
        row({ state: 'SOLL', id: 'P001', name: 'Anna', title: 'Bereichsleitung', grade: '14' }),
        row({ state: 'SOLL', id: 'P003', pn: 'b1', name: 'Laura Hoffmann', manager: 'P001', share: '0,6' }),
        row({ state: 'SOLL', id: 'P003', pn: 'b2', name: 'Jonas Richter', manager: 'P001', share: '0,4' }),
        row({ state: 'SOLL', id: 'P004', pn: 'b3', name: 'Carla', manager: 'P001', share: '0,6' }),
        row({ state: 'SOLL', id: 'P004', name: 'Teilvakanz', manager: 'P001', share: '0,4', proposal: 'Dora Neu · 40 %' }),
      ),
    )

    expect(result.issues).toEqual([])
    expect(result.counts?.soll).toBe(4)
    expect(node(result.soll, 'P003').occupants?.map((person) => [person.name, person.fte])).toEqual([
      ['Laura Hoffmann', 0.6],
      ['Jonas Richter', 0.4],
    ])
    // Carla hat 60 % auf einer Stelle mit Kapazität 1,0: Der Rest ist Teilvakanz, nicht eine Person namens „Teilvakanz“.
    expect(node(result.soll, 'P004')).toMatchObject({ name: 'Carla', fte: 0.6, positionCapacity: 1 })
    expect(node(result.soll, 'P004').suggestedOccupants).toEqual([{ name: 'Dora Neu', fte: 0.4, isInternal: true }])
  })

  it('übernimmt Besetzungsvorschläge (§ 613a) von vakanten Stellen mit Personalnummer und Anteil', () => {
    const result = parseSollReturnInput(
      csv(
        row({ state: 'SOLL', id: 'P001', name: 'Anna', title: 'Bereichsleitung', grade: '14' }),
        row({
          state: 'SOLL',
          id: 'P002',
          name: 'vakant',
          manager: 'P001',
          capacity: '1,0',
          share: '1,0',
          proposal: 'Anna Beispiel [b20001] · 60 % / Berta Muster · 40 %',
        }),
      ),
    )

    expect(result.issues).toEqual([])
    expect(node(result.soll, 'P002').name).toBe('')
    expect(node(result.soll, 'P002').suggestedOccupants).toEqual([
      { name: 'Anna Beispiel', personnelNumber: 'b20001', fte: 0.6, isInternal: true },
      { name: 'Berta Muster', fte: 0.4, isInternal: true },
    ])
  })

  it('weist einen nicht lesbaren Besetzungsvorschlag mit Zeile als Hinweis ab, ohne die Datei abzulehnen', () => {
    const result = parseSollReturnInput(
      csv(
        row({ state: 'SOLL', id: 'P001', name: 'Anna', title: 'Bereichsleitung', grade: '14' }),
        row({ state: 'SOLL', id: 'P002', name: 'vakant', manager: 'P001', proposal: 'Max Neu · 150 %' }),
      ),
    )
    expect(result.issues).toEqual([])
    expect(node(result.soll, 'P002')).not.toHaveProperty('suggestedOccupants')
    expect(result.warnings).toEqual([
      { line: 3, message: 'Besetzungsvorschlag „Max Neu · 150 %“ ist nicht lesbar und wird ignoriert (Form: Name [Personalnummer] · 60 %).' },
    ])
  })

  it('baut den Pool wieder auf: Pool 1 mit Widerspruch, Pool 2 mit Stand der Unterrichtung und Zielstelle', () => {
    const result = parseSollReturnInput(
      csv(
        row({ state: 'SOLL', id: 'P001', name: 'Anna', title: 'Bereichsleitung', grade: '14' }),
        row({ state: 'Pool 1 (Verbleib)', id: 'P010', pn: 'b10', name: 'Gerd', status: 'Widerspruch § 613a Abs. 6' }),
        row({ state: 'Pool 1 (Verbleib)', id: 'P011', pn: 'b11', name: 'b11', share: '0,5', status: 'Verbleib ungeklärt' }),
        row({
          state: 'Pool 2 (Übergang § 613a)',
          id: 'P012',
          pn: 'b12',
          name: 'Hanna',
          status: 'Kein Widerspruch',
          proposal: 'Zielstelle ZV05 / Vorschlag für Stelle ZV07',
        }),
        row({ state: 'Pool 2 (Übergang § 613a)', id: 'P013', pn: 'b13', name: 'Ida', status: 'Unterrichtung / Zustimmung offen' }),
        row({ state: 'Pool 2 (Übergang § 613a)', id: 'P014', pn: 'b14', name: 'Jan', status: 'Zustimmung erteilt' }),
      ),
    )

    expect(result.issues).toEqual([])
    expect(result.counts).toMatchObject({ pool1: 2, pool2: 3 })
    const [gerd, noName, hanna, ida, jan] = result.pool!
    expect(gerd).toMatchObject({ name: 'Gerd', personnelNumber: 'b10', oldNodeId: 'P010', objected613a: true })
    expect(gerd).not.toHaveProperty('transfer')
    // Ohne Namen nennt der Export die Personalnummer im Namensfeld: Sie ist die Kennung, nicht der Name.
    expect(noName).toMatchObject({ name: '', personnelNumber: 'b11', fte: 0.5 })
    expect(noName).not.toHaveProperty('objected613a')
    expect(hanna).toMatchObject({ name: 'Hanna', transfer: true, transferConsent: 'no_objection', suggestedTargetId: 'ZV05' })
    expect(ida).toMatchObject({ transfer: true })
    expect(ida).not.toHaveProperty('transferConsent')
    expect(jan).toMatchObject({ transfer: true, transferConsent: 'consented' })
  })

  it('übernimmt Hinweise zu Personen aus dem bisherigen Pool und meldet mehrfach genannte Personen', () => {
    const existing = [
      {
        oldNodeId: 'P010', name: 'Gerd', personnelNumber: 'b10', oldTitle: 'x', oldGrade: 9, oldLocation: 'FRA', oldDepartment: '',
        isInternal: true, note: 'Abbau laut TOM',
      },
    ]
    const result = parseSollReturnInput(
      csv(
        row({ state: 'SOLL', id: 'P001', name: 'Anna', title: 'Bereichsleitung', grade: '14' }),
        row({ state: 'Pool 1', id: 'P010', pn: 'b10', name: 'Gerd' }),
        row({ state: 'Pool 2', id: 'P010', pn: 'b10', name: 'Gerd' }),
      ),
      { existingPool: existing },
    )

    expect(result.issues).toEqual([])
    expect(result.pool).toHaveLength(1)
    expect(result.pool?.[0]).toMatchObject({ name: 'Gerd', note: 'Abbau laut TOM' })
    expect(result.pool?.[0]).not.toHaveProperty('transfer')
    expect(result.warnings.map((warning) => warning.message)).toEqual(['Gerd steht mehrfach im Pool; die erste Zeile gilt.'])
  })

  it('wertet Zeilen ohne Zustand als SOLL (mit Hinweis) und meldet unbekannte Zustände mit Zeile als Fehler', () => {
    const blank = parseSollReturnInput(
      csv(row({ state: 'SOLL', id: 'P001', name: 'Anna', title: 'Bereichsleitung', grade: '14' }), row({ state: '', id: 'P002', name: 'Bernd', manager: 'P001' })),
    )
    expect(blank.issues).toEqual([])
    expect(flattenTree(blank.soll).map((entry) => entry.id)).toEqual(['P001', 'P002'])
    expect(blank.warnings).toEqual([{ line: 3, message: 'Der Zustand fehlt in Zeile 3; die Zeilen gelten als SOLL.' }])

    const unknown = parseSollReturnInput(
      csv(row({ state: 'SOLL', id: 'P001', name: 'Anna' }), row({ state: 'Geplant', id: 'P002', name: 'Bernd' })),
    )
    expect(unknown.soll).toEqual([])
    expect(unknown.issues).toEqual([
      { line: 3, message: 'Zustand „Geplant“ in Zeile 3 ist unbekannt (erlaubt: IST, SOLL, Entfallen, Pool 1 oder Pool 2).' },
    ])
  })

  it('lehnt eine Datei ohne Zeile „SOLL“ ab', () => {
    const result = parseSollReturnInput(csv(row({ state: 'IST', id: 'P001', name: 'Anna' }), row({ state: 'Pool 1', id: 'P002', pn: 'b2', name: 'Bernd' })))
    expect(result.soll).toEqual([])
    expect(result.issues).toEqual([
      { line: 0, message: 'Die Eingabe enthält keine Zeile mit dem Zustand „SOLL“: Es gibt keinen neuen SOLL-Stand zu laden.' },
    ])
  })

  it('meldet Fehler im SOLL mit der Zeilennummer der Datei, auch wenn leere Zeilen und IST-Zeilen davor stehen', () => {
    const result = parseSollReturnInput(
      [
        HEADER,
        row({ state: 'IST', id: 'P001', name: 'Anna', title: 'Bereichsleitung', grade: '14' }),
        ';;;;;;;;;;;;;;;;;;;',
        row({ state: 'SOLL', id: 'P001', name: 'Anna', title: 'Bereichsleitung', grade: 'viel' }),
      ].join('\r\n'),
    )
    expect(result.soll).toEqual([])
    expect(result.issues).toEqual([{ line: 4, message: 'Grade „viel“ ist keine Zahl.' }])
  })

  it('ignoriert Zeilen aus lauter Semikolons am Ende (Excel) und nimmt das Hochkomma des Formelschutzes zurück', () => {
    const result = parseSollReturnInput(
      csv(
        row({ state: 'SOLL', id: 'P001', name: 'Anna', title: 'Bereichsleitung', grade: '14' }),
        row({ state: 'SOLL', id: 'P002', name: "'-Fall", title: "'=Sonderfall", manager: 'P001' }),
        ';;;;;;;;;;;;;;;;;;;',
        ';;;;;;;;;;;;;;;;;;;',
      ),
    )
    expect(result.issues).toEqual([])
    expect(node(result.soll, 'P002')).toMatchObject({ name: '-Fall', title: '=Sonderfall' })
  })

  it('ignoriert die Spalten mit Befunden und Hinweisen', () => {
    const result = parseSollReturnInput(
      csv(
        row({ state: 'SOLL', id: 'P001', name: 'Anna', title: 'Bereichsleitung', grade: '14', findings: 'Höhergruppierung: Grade 9 → Grade 10 | ...' }),
      ),
    )
    expect(result.issues).toEqual([])
    expect(result.warnings).toEqual([])
    expect(node(result.soll, 'P001')).toMatchObject({ title: 'Bereichsleitung', grade: 14 })
  })
})
