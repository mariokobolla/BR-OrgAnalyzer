import { describe, expect, it } from 'vitest'
import { TEXTS } from '../i18n/areas/quickInput.ts'
import type { Locale } from '../i18n/locale.ts'
import { SAMPLE_CHOICES } from '../sampleData.ts'
import { QUICK_INPUT_FORMAT, parseQuickInput, parseSollReturnInput, summarizeWarnings } from './quickInput.ts'
import { structureRoleOf } from './structureRole.ts'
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

  it('liest die Begriffe zum Stand des Übergangs: „Verzicht“ und „noch möglich“ sind kein Widerspruch', () => {
    const status = (text: string) =>
      parseSollReturnInput(
        csv(
          row({ state: 'SOLL', id: 'P001', name: 'Anna', title: 'Bereichsleitung', grade: '14' }),
          row({ state: 'Pool 2 (Übergang § 613a)', id: 'P012', pn: 'b12', name: 'Hanna', status: text }),
          row({ state: 'Pool 1 (Verbleib)', id: 'P013', pn: 'b13', name: 'Ida', status: text }),
        ),
      ).pool!
    const [inPool2, inPool1] = status('Offen – Widerspruch noch möglich')
    expect(inPool2).not.toHaveProperty('transferConsent')
    expect(inPool1).not.toHaveProperty('objected613a')
    expect(status('Kein Widerspruch (Frist abgelaufen)')[0]).toMatchObject({ transferConsent: 'no_objection' })
    expect(status('Verzicht auf Widerspruch erklärt')[0]).toMatchObject({ transferConsent: 'consented' })
    expect(status('Verzicht auf den Widerspruch')[1]).not.toHaveProperty('objected613a')
    expect(status('Widerspruch eingelegt')[1]).toMatchObject({ objected613a: true })
  })

  it('behält den Zugang der Unterrichtung (§ 613a Abs. 5 BGB) aus dem bisherigen Pool, solange die Person in Pool 2 bleibt', () => {
    const informed = {
      oldNodeId: 'P012', name: 'Hanna', personnelNumber: 'b12', oldTitle: 'x', oldGrade: 9, oldLocation: 'FRA', oldDepartment: '',
      isInternal: true, transfer: true, transferNoticeDate: '2026-12-17',
    }
    const returned = (state: string) =>
      parseSollReturnInput(
        csv(
          row({ state: 'SOLL', id: 'P001', name: 'Anna', title: 'Bereichsleitung', grade: '14' }),
          row({ state, id: 'P012', pn: 'b12', name: 'Hanna' }),
        ),
        { existingPool: [informed] },
      ).pool![0]

    expect(returned('Pool 2 (Übergang § 613a)')).toMatchObject({ transfer: true, transferNoticeDate: '2026-12-17' })
    expect(returned('Pool 1 (Verbleib)')).not.toHaveProperty('transferNoticeDate')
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

describe('parseQuickInput: englische und französische Spaltenüberschriften', () => {
  /** Eine Zeile unter den Spalten ID, Name und Standort sowie einer weiteren Spalte mit der Überschrift `header`. */
  const first = (header: string, cell: string) => {
    const { tree, issues, warnings } = parseQuickInput([`ID;Name;Standort;${header}`, `P001;Anna;FRA;${cell}`].join('\n'))
    expect(issues, header).toEqual([])
    expect(warnings, header).toEqual([])
    return tree[0]
  }

  it.each([
    'Employee ID',
    'EmployeeID',
    'employee-id',
    'Personnel Number',
    'Personnel No.',
    'Staff Number',
    'Staff ID',
    'Matricule',
    'MATRICULE',
    'Numéro de personnel',
    'Numero de personnel',
    'N° de personnel',
    'Matricule collaborateur',
  ])('ordnet „%s“ der Personalnummer zu', (header) => {
    expect(first(header, 'b10003')).toMatchObject({ id: 'P001', name: 'Anna', personnelNumber: 'b10003' })
  })

  it.each(['Job Title', 'Position Title', 'Designation', 'Poste', 'Intitulé du poste', 'Intitulé de poste', 'Titre', 'Fonction'])(
    'ordnet „%s“ dem Titel zu',
    (header) => {
      expect(first(header, 'Role A').title).toBe('Role A')
    },
  )

  it.each(['Department', 'Département', 'Departement', 'Service', 'Division', 'Dept', 'Business Unit', 'Unité organisationnelle', 'Direction'])(
    'ordnet „%s“ der Abteilung zu',
    (header) => {
      expect(first(header, 'PWM').department).toBe('PWM')
    },
  )

  it.each(['Location', 'Site', 'Lieu', 'Lieu de travail', 'Localisation', 'Office', 'City', 'Ville'])(
    'ordnet „%s“ dem Standort zu und löst Klarnamen auf',
    (header) => {
      const { tree, issues } = parseQuickInput([`ID;Name;${header}`, 'P001;Anna;Francfort'].join('\n'))
      expect(issues, header).toEqual([])
      expect(tree[0]).toMatchObject({ location: 'FRA', isBrRelevant: true })
    },
  )

  it.each([
    'Manager',
    'Responsable',
    'Supervisor',
    'Reports To',
    'Reporting To',
    'Direct Manager',
    'N+1',
    'Responsable N+1',
    'Supérieur hiérarchique',
    'Responsable hiérarchique',
    'Manager ID',
    'ID du responsable',
    'Rattaché à',
  ])('ordnet „%s“ der Führungskraft zu', (header) => {
    const { tree, issues } = parseQuickInput([`ID;Name;Standort;${header}`, 'P001;Anna;FRA;', 'P002;Bernd;FRA;P001'].join('\n'))
    expect(issues, header).toEqual([])
    expect(tree[0].children.map((child) => child.id), header).toEqual(['P002'])
  })

  it('verwechselt „N-1“ (Unterstellte) nicht mit „N+1“ (Führungskraft)', () => {
    const { tree, issues } = parseQuickInput(['ID;Name;Standort;N-1', 'P001;Anna;FRA;', 'P002;Bernd;FRA;P001'].join('\n'))
    expect(issues).toEqual([])
    expect(tree.map((node) => node.id)).toEqual(['P001', 'P002'])
  })

  it('lässt die bisherigen Überschriften vorgehen: Weitere Spalten wie „Division“, „Level“ oder „City“ nehmen ihnen die Spalte nicht weg', () => {
    const { tree, issues, warnings } = parseQuickInput(
      ['ID;Name;Division;Abteilung;Level;Grade;City;Standort', 'P001;Anna;Retail;PWM;Senior;14;Berlin;FRA'].join('\n'),
    )
    expect(issues).toEqual([])
    expect(warnings).toEqual([])
    expect(tree[0]).toMatchObject({ department: 'PWM', grade: 14, location: 'FRA' })
  })

  it('nimmt bei zwei weiteren Namen derselben Spalte die erste, wie bei den bisherigen', () => {
    const { tree, issues } = parseQuickInput(['ID;Name;Site;City', 'P001;Anna;Frankfurt;Berlin'].join('\n'))
    expect(issues).toEqual([])
    expect(tree[0].location).toBe('FRA')
  })

  it.each([
    'Part-time',
    'Part time',
    'Capacity',
    'Working Time',
    'Workload',
    'Percentage',
    'Temps partiel',
    'Capacité',
    'Quotité',
    'Taux d’activité',
    "Taux d'activité",
    'ETP',
    'Pourcentage',
  ])('ordnet „%s“ dem Arbeitszeitanteil zu', (header) => {
    expect(first(header, '60 %').fte).toBe(0.6)
  })

  it.each(['60%', '60 %', '60\u00A0%', '60\u202F%', '60,0 %', '0,6', '0.6', ' 0,60 '])(
    'liest den Arbeitszeitanteil „%s“ in allen Schreibweisen (Punkt oder Komma, Prozent mit oder ohne geschütztes Leerzeichen)',
    (cell) => {
      expect(first('ETP', cell).fte).toBe(0.6)
      expect(first('Part-time', cell).fte).toBe(0.6)
    },
  )

  it.each(['Grade', 'Level', 'Job Level', 'Echelon', 'Échelon', 'Niveau', 'Job Grade', 'Band'])(
    'ordnet „%s“ dem Grade zu',
    (header) => {
      expect(first(header, '12').grade).toBe(12)
    },
  )

  it.each(['12', 'G12', 'EG 12', 'Level 12', 'level12', 'LVL 12', 'Niveau 12', 'Échelon 12', 'Echelon 12'])(
    'liest den Grade „%s“',
    (cell) => {
      expect(first('Grade', cell).grade).toBe(12)
    },
  )

  it.each(['', 'AT', 'ohne', '-', 'none', 'N/A', 'sans', 'aucun', 'Aucune'])('liest „%s“ als Grade ohne Angabe', (cell) => {
    expect(first('Grade', cell).grade).toBeNull()
  })

  it.each(['Name', 'Employee Name', 'Full Name', 'Employee', 'Incumbent', 'Nom', 'Nom complet', 'Collaborateur', 'Titulaire'])(
    'ordnet „%s“ dem Namen zu',
    (header) => {
      const { tree, issues } = parseQuickInput([`ID;Standort;${header}`, 'P001;FRA;Anna Beispiel'].join('\n'))
      expect(issues, header).toEqual([])
      expect(tree[0].name, header).toBe('Anna Beispiel')
    },
  )

  it.each(['ID', 'Position ID', 'Position Number', 'Identifiant', 'ID du poste', 'Numéro de poste'])(
    'ordnet „%s“ der Stellen-ID zu',
    (header) => {
      const { tree, issues } = parseQuickInput([`${header};Name;Standort`, 'X77;Anna;FRA'].join('\n'))
      expect(issues, header).toEqual([])
      expect(tree[0].id, header).toBe('X77')
    },
  )

  it.each(['Structure Role', 'Structural Role', 'Rôle structurel', 'Role structurel', 'Rôle de structure'])(
    'ordnet „%s“ der Strukturrolle zu, auch mit englischem oder französischem Rollennamen',
    (header) => {
      const { tree, issues, warnings } = parseQuickInput(
        [
          `ID;Name;Titel;Standort;${header}`,
          'P001;Anna;Referent;FRA;Department Head',
          'P002;Bernd;Referent;FRA;Chef de département',
          'P003;Carla;Referent;FRA;Direction de groupe',
          'P004;David;Referent;FRA;Responsable d’équipe',
          'P005;Emil;Referent;FRA;Specialist track',
          'P006;Fiona;Referent;FRA;Management Board',
        ].join('\n'),
      )
      expect(issues, header).toEqual([])
      expect(warnings, header).toEqual([])
      expect(flattenTree(tree).map((entry) => entry.structureRole), header).toEqual([
        'abteilungsleitung',
        'abteilungsleitung',
        'gruppenleitung',
        'teamleitung',
        'fachstruktur',
        'vorstand',
      ])
    },
  )

  it.each(['Position Capacity', 'Position FTE', 'Capacité du poste', 'Capacité de poste'])(
    'ordnet „%s“ der Kapazität der Planstelle zu',
    (header) => {
      const { tree, issues } = parseQuickInput(
        [`ID;Name;Standort;Part-time;${header}`, 'P001;Anna;FRA;60%;1,0'].join('\n'),
      )
      expect(issues, header).toEqual([])
      expect(tree[0], header).toMatchObject({ fte: 0.6, positionCapacity: 1 })
    },
  )

  it('vergleicht Überschriften ohne Akzente, Leerzeichen und Groß-/Kleinschreibung', () => {
    const read = (header: string) => parseQuickInput([`ID;Name;Standort;${header}`, 'P001;Anna;FRA;PWM'].join('\n'))
    for (const header of ['Département', 'Departement', 'DÉPARTEMENT', 'De\u0301partement', ' Département ', 'département']) {
      expect(read(header), header).toEqual(read('Department'))
    }
    const grade = (header: string) => parseQuickInput([`ID;Name;Standort;${header}`, 'P001;Anna;FRA;12'].join('\n'))
    expect(grade('Échelon')).toEqual(grade('Echelon'))
    expect(grade('Échelon').tree[0].grade).toBe(12)
  })

  it('liest die deutschen Überschriften wie bisher, auch mit Umlauten und in anderer Schreibweise', () => {
    for (const header of ['Kapazität', 'Kapazitaet', 'KAPAZITÄT', 'Beschäftigungsgrad', 'Beschaeftigungsgrad']) {
      expect(first(header, '50 %').fte, header).toBe(0.5)
    }
    for (const header of ['Führungskraft', 'Fuehrungskraft', 'Disziplinarische Führungskraft', 'Vorgesetzter', 'Manager-ID']) {
      const { tree, issues } = parseQuickInput([`ID;Name;Standort;${header}`, 'P001;Anna;FRA;', 'P002;Bernd;FRA;P001'].join('\n'))
      expect(issues, header).toEqual([])
      expect(tree[0].children, header).toHaveLength(1)
    }
  })

  describe('Kopfzeile ganz auf Englisch oder Französisch', () => {
    const GERMAN = 'ID;Name;Titel;Standort;Grade;Abteilung;INT/EXT;Manager-ID;Personalnummer;Strukturrolle;FTE'
    const ENGLISH = 'ID;Name;Job Title;Location;Grade;Department;INT/EXT;Manager ID;Personnel Number;Structure Role;FTE'
    const FRENCH = 'ID;Nom;Poste;Site;Niveau;Service;Interne/Externe;Responsable;Matricule;Rôle structurel;ETP'
    const ROWS = [
      'P001;Anna Beispiel;Bereichsleitung;FRA;14;PWM;INT;;b1;Bereichsleitung;',
      'P002;Bernd Muster;Teamleitung;Frankfurt;12;;EXT;P001;b2;;60 %',
      'P003;;Sachbearbeiter;DUS;9;;;P002;;;0,5',
    ]
    const german = parseQuickInput([GERMAN, ...ROWS].join('\n'))

    it('lädt die deutsche Vorlage vollständig', () => {
      expect(german.issues).toEqual([])
      expect(german.warnings).toEqual([])
      expect(flattenTree(german.tree).map((entry) => [entry.id, entry.managerId, entry.grade, entry.isInternal, entry.fte, entry.personnelNumber])).toEqual([
        ['P001', null, 14, true, undefined, 'b1'],
        ['P002', 'P001', 12, false, 0.6, 'b2'],
        ['P003', 'P002', 9, true, 0.5, undefined],
      ])
      expect(german.tree[0]).toMatchObject({ department: 'PWM', structureRole: 'bereichsleitung' })
    })

    it('ergibt mit den englischen Überschriften denselben Baum wie mit den deutschen', () => {
      expect(parseQuickInput([ENGLISH, ...ROWS].join('\n'))).toEqual(german)
    })

    it('ergibt mit den französischen Überschriften denselben Baum wie mit den deutschen', () => {
      expect(parseQuickInput([FRENCH, ...ROWS].join('\n'))).toEqual(german)
    })

    it('erkennt die Kopfzeile auch ohne ID-Spalte an Name und weiteren bekannten Spalten', () => {
      for (const header of ['Name;Job Title;Location', 'Nom;Poste;Site', 'Employee Name;Title;Site']) {
        const { tree, issues } = parseQuickInput([header, 'Anna Beispiel;Role A;FRA'].join('\n'))
        expect(issues, header).toEqual([])
        expect(tree[0], header).toMatchObject({ id: 'P001', name: 'Anna Beispiel', title: 'Role A', location: 'FRA' })
      }
    })

    it('liest eine Excel-Kopie mit Tabulatoren und französischer Kopfzeile', () => {
      const { tree, issues } = parseQuickInput(
        ['Matricule\tNom\tPoste\tSite\tTemps partiel\tN+1', 'b1\tAnna\tRole A\tFrancfort\t\t', 'b2\tBernd\tRole B\tHambourg\t60\u00A0%\tb1'].join('\n'),
      )
      expect(issues).toEqual([])
      expect(flattenTree(tree).map((entry) => [entry.id, entry.personnelNumber, entry.location, entry.fte, entry.managerId])).toEqual([
        ['P001', 'b1', 'FRA', undefined, null],
        ['P002', 'b2', 'HAM', 0.6, 'P001'],
      ])
    })

    it.each(['en', 'fr'] as const)('liest die Kopfzeile aus dem Format, das die Oberfläche in %s nennt', (locale) => {
      const { tree, issues, warnings } = parseQuickInput([TEXTS[locale].format, ...ROWS].join('\n'))
      expect(issues).toEqual([])
      expect(warnings).toEqual([])
      expect(tree).toEqual(german.tree)
    })

    it('hält eine erste Datenzeile mit Wörtern, die Überschriften sein können, weiter für Daten', () => {
      const { tree, issues } = parseQuickInput('P001; Anna; Chef; FRA; 14; Service\n  P002; Bernd; Referent; FRA')
      expect(issues).toEqual([])
      expect(flattenTree(tree).map((entry) => [entry.id, entry.title, entry.department])).toEqual([
        ['P001', 'Chef', 'Service'],
        ['P002', 'Referent', ''],
      ])
    })

    it('lässt die deutsche Spaltenfolge ohne Kopfzeile unverändert', () => {
      expect(QUICK_INPUT_FORMAT).toBe(GERMAN.replaceAll(';', '; '))
      expect(TEXTS.de.format).toBe(QUICK_INPUT_FORMAT)
    })
  })
})

describe('parseQuickInput: englische und französische Werte', () => {
  it.each([
    ['INT', true],
    ['intern', true],
    ['Internal', true],
    ['interne', true],
    ['Interne', true],
    ['oui', true],
    ['Yes', true],
    ['EXT', false],
    ['extern', false],
    ['External', false],
    ['externe', false],
    ['EXTERNE', false],
    ['non', false],
    ['No', false],
    ['', true],
  ])('liest „%s“ in der Spalte INT/EXT (intern: %s)', (cell, internal) => {
    const { tree, issues } = parseQuickInput(['ID;Name;Standort;Interne/Externe', `P001;Anna;FRA;${cell}`].join('\n'))
    expect(issues).toEqual([])
    expect(tree[0].isInternal).toBe(internal)
  })

  it('meldet eine andere Angabe weiter als Fehler', () => {
    const { tree, issues } = parseQuickInput(['ID;Name;Standort;Internal/External', 'P001;Anna;FRA;Freelancer'].join('\n'))
    expect(tree).toEqual([])
    expect(issues).toEqual([{ line: 2, message: '„Freelancer“ ist weder INT noch EXT.' }])
  })

  it('erkennt englische und französische Vakanz-Kennzeichnungen im Namen: Die Stelle bleibt unbesetzt', () => {
    const names = ['open', 'Open', 'TBD', 'to be hired', 'poste vacant', 'Non pourvu', 'à pourvoir', 'unfilled', 'vacance']
    const { tree, issues } = parseQuickInput(
      ['ID;Name;Personalnummer;Standort', ...names.map((name, index) => `P${index + 1};${name};b${index + 1};FRA`)].join('\n'),
    )
    expect(issues).toEqual([])
    expect(flattenTree(tree).map((entry) => entry.name)).toEqual(names.map(() => ''))
    expect(flattenTree(tree).some((entry) => 'personnelNumber' in entry)).toBe(false)
  })

  it('behandelt Personen, deren Name nur ähnlich klingt, als Personen', () => {
    const { tree, issues } = parseQuickInput(
      ['ID;Name;Standort', 'P001;Anna;FRA', 'P002;Open Source Team;FRA', 'P003;Vacancy Manager;FRA'].join('\n'),
    )
    expect(issues).toEqual([])
    expect(flattenTree(tree).map((entry) => entry.name)).toEqual(['Anna', 'Open Source Team', 'Vacancy Manager'])
  })

  it('löst englische, französische und weitere Schreibweisen der Standorte auf', () => {
    const places = ['Francfort', 'Hambourg', 'Hanovre', 'Hanover', 'Brême', 'Sarrebruck', 'Tunisie', 'External', 'Externe']
    const { tree, issues, warnings } = parseQuickInput(
      ['ID;Name;Standort', ...places.map((place, index) => `P${index + 1};X${index};${place}`)].join('\n'),
    )
    expect(issues).toEqual([])
    expect(warnings).toEqual([])
    expect(flattenTree(tree).map((entry) => entry.location)).toEqual(['FRA', 'HAM', 'HAN', 'HAN', 'BRE', 'SBR', 'TUN', 'EXT', 'EXT'])
  })

  it('erkennt Rollen aus englischen und französischen Titeln, wenn die Spalte Strukturrolle fehlt', () => {
    const titles = ['Division Head', 'Chef de département', 'Group Head', 'Team Leader', 'Analyst', 'Spécialiste', 'Directoire']
    const { tree } = parseQuickInput(['ID;Name;Titel;Standort', ...titles.map((title, index) => `P${index + 1};X;${title};FRA`)].join('\n'))
    // Die Rolle wird nicht gespeichert, sondern beim Prüfen aus dem Titel abgeleitet.
    expect(flattenTree(tree).some((entry) => 'structureRole' in entry)).toBe(false)
    expect(flattenTree(tree).map((entry) => structureRoleOf(entry))).toEqual([
      'bereichsleitung',
      'abteilungsleitung',
      'gruppenleitung',
      'teamleitung',
      'fachstruktur',
      'fachstruktur',
      'vorstand',
    ])
  })
})

describe('Meldungen der Schnelleingabe in der gewählten Sprache', () => {
  const messages = (input: string, locale: Locale, kind: 'issues' | 'warnings' = 'issues') =>
    parseQuickInput(input, locale)[kind].map(({ line, message }) => `${line}: ${message}`)
  const NBSP = '\u00A0'

  it('bleibt ohne Angabe der Sprache deutsch', () => {
    const input = 'P001; Anna; Leitung; ; elf; PWM; vielleicht'
    expect(parseQuickInput(input, 'de')).toEqual(parseQuickInput(input))
    expect(messages(input, 'de')).toEqual(['1: Standort fehlt.', '1: Grade „elf“ ist keine Zahl.', '1: „vielleicht“ ist weder INT noch EXT.'])
  })

  it('meldet Fehler in einer Zelle mit Zeilennummer', () => {
    const input = 'P001; Anna; Leitung; ; elf; PWM; vielleicht'
    expect(messages(input, 'en')).toEqual(['1: Location missing.', '1: Grade “elf” is not a number.', '1: “vielleicht” is neither INT nor EXT.'])
    expect(messages(input, 'fr')).toEqual([
      '1: Site manquant.',
      `1: Le grade «${NBSP}elf${NBSP}» n’est pas un nombre.`,
      `1: «${NBSP}vielleicht${NBSP}» n’est ni INT ni EXT.`,
    ])
  })

  it('meldet fehlende Daten und eine Eingabe nur aus Kopfzeile', () => {
    expect(messages('', 'en')).toEqual(['0: No data entered.'])
    expect(messages('', 'fr')).toEqual(['0: Aucune donnée saisie.'])
    expect(messages('ID;Name;Titel;Standort', 'en')).toEqual(['0: The input contains only a header row.'])
    expect(messages('ID;Name;Titel;Standort', 'fr')).toEqual([`0: La saisie ne contient qu’une ligne d’en-tête.`])
  })

  it('weist die Datei „Alle Daten für HR“ mit Hinweis auf den HR-Rücklauf ab', () => {
    const input = ['Zustand;ID;Name;Titel;Standort', 'IST;P001;Anna;Leitung;FRA'].join('\n')
    const [english] = messages(input, 'en')
    expect(english).toContain('“Zustand” (state) column')
    expect(english).toContain('“Load as new target state (HR return)”')
    const [french] = messages(input, 'fr')
    expect(french).toContain(`«${NBSP}Zustand${NBSP}» (état)`)
    expect(french).toContain(`«${NBSP}Charger comme nouvelle situation cible (retour RH)${NBSP}»`)
  })

  it('meldet unbekannte Standorte einmal je Standort mit den Zeilen (höchstens fünf)', () => {
    const lines = ['P001; Anna; Leitung; FRA', ...[2, 3, 4, 5, 6, 7].map((n) => `P00${n}; X${n}; Leitung; Berlin`), 'P008; Y; Leitung; Leipzig']
    const input = lines.join('\n')
    expect(messages(input, 'en', 'warnings')).toEqual([
      '2: Location “Berlin” in lines 2, 3, 4, 5, 6 etc. is unknown and does not establish works council (BR) jurisdiction.',
      '8: Location “Leipzig” in line 8 is unknown and does not establish works council (BR) jurisdiction.',
    ])
    expect(messages(input, 'fr', 'warnings')).toEqual([
      `2: Le site «${NBSP}Berlin${NBSP}» aux lignes 2, 3, 4, 5, 6 etc. est inconnu et ne relève pas de la compétence du comité d’entreprise (BR).`,
      `8: Le site «${NBSP}Leipzig${NBSP}» à la ligne 8 est inconnu et ne relève pas de la compétence du comité d’entreprise (BR).`,
    ])
    expect(messages(input, 'de', 'warnings')[0]).toBe(
      '2: Standort „Berlin“ in den Zeilen 2, 3, 4, 5, 6 u. a. ist unbekannt und begründet keine BR-Zuständigkeit.',
    )
  })

  it('meldet eine unbekannte Strukturrolle', () => {
    const input = ['ID;Name;Titel;Standort;Strukturrolle', 'P001;Anna;Leitung;FRA;Chef', 'P002;Bernd;Referent;FRA;Chef'].join('\n')
    expect(messages(input, 'en', 'warnings')).toEqual([
      '2: Structure role “Chef” in lines 2, 3 is unknown and is derived from the position title.',
    ])
    expect(messages(input, 'fr', 'warnings')).toEqual([
      `2: Le rôle structurel «${NBSP}Chef${NBSP}» aux lignes 2, 3 est inconnu et est déduit de l’intitulé du poste.`,
    ])
  })

  it('meldet ungültige FTE und Stellenkapazität mit den Grenzen in der Schreibweise der Sprache', () => {
    const fte = ['ID;Name;Titel;Standort;FTE', 'P001;Anna;Leitung;FRA;1,5'].join('\n')
    expect(messages(fte, 'en', 'warnings')).toEqual([
      '2: FTE “1,5” in line 2 is invalid (permitted: 0.1 to 1.0, e.g. “0.5” or “50%”) and is counted as 1.0.',
    ])
    expect(messages(fte, 'fr', 'warnings')).toEqual([
      `2: La valeur ETP «${NBSP}1,5${NBSP}» à la ligne 2 n’est pas valide (valeurs admises${NBSP}: 0,1 à 1,0, p. ex. «${NBSP}0,5${NBSP}» ou «${NBSP}50${NBSP}%${NBSP}») et est comptée comme 1,0.`,
    ])
    const capacity = ['ID;Name;Titel;Standort;Stellenkapazität', 'P001;Anna;Leitung;FRA;2'].join('\n')
    expect(messages(capacity, 'en', 'warnings')).toEqual(['2: Position capacity “2” in line 2 is invalid (permitted: 0.1 to 1.0) and is ignored.'])
    expect(messages(capacity, 'fr', 'warnings')).toEqual([
      `2: La capacité du poste «${NBSP}2${NBSP}» à la ligne 2 n’est pas valide (valeurs admises${NBSP}: 0,1 à 1,0) et est ignorée.`,
    ])
  })

  it('meldet zusammengeführte Stellen (n:1) und die Überbelegung', () => {
    const input = ['ID;Name;Titel;Standort', 'P003;Laura;Sachbearbeitung;FRA', 'P003;Jonas;Sachbearbeitung;FRA'].join('\n')
    expect(messages(input, 'en', 'warnings')).toEqual([
      '2: Lines with the same position ID and identical position details but different persons were merged into one position with several occupants (n:1): P003 (lines 2, 3).',
      '2: Position “P003” (lines 2, 3): the occupants add up to 2.0 FTE and exceed the capacity of 1.0 FTE. Please check the FTE column or the working-time share.',
    ])
    expect(messages(input, 'fr', 'warnings')).toEqual([
      `2: Les lignes ayant le même ID de poste et les mêmes caractéristiques de poste, mais des personnes différentes, ont été regroupées en un seul poste à plusieurs occupants (n:1)${NBSP}: P003 (lignes 2, 3).`,
      `2: Poste «${NBSP}P003${NBSP}» (lignes 2, 3)${NBSP}: les occupants totalisent 2,0 ETP et dépassent la capacité de 1,0 ETP. Veuillez vérifier la colonne ETP ou la quotité de travail.`,
    ])
  })

  it('kürzt die Liste zusammengeführter Stellen nach fünf Stellen mit „u. a.“ bzw. „etc.“', () => {
    const rows = [1, 2, 3, 4, 5, 6].flatMap((n) => [`S${n};Alice${n};Sach;FRA;60%`, `S${n};Bob${n};Sach;FRA;40%`])
    const input = ['ID;Name;Titel;Standort;FTE', ...rows].join('\n')
    const list = 'S1 (lines 2, 3), S2 (lines 4, 5), S3 (lines 6, 7), S4 (lines 8, 9), S5 (lines 10, 11)'
    expect(messages(input, 'en', 'warnings')).toEqual([
      `2: Lines with the same position ID and identical position details but different persons were merged into one position with several occupants (n:1): ${list} etc.`,
    ])
    expect(messages(input, 'fr', 'warnings')[0]).toMatch(/\(n:1\)\u00A0: S1 \(lignes 2, 3\), S2 \(lignes 4, 5\), .*, S5 \(lignes 10, 11\) etc\.$/)
    expect(messages(input, 'de', 'warnings')[0]).toMatch(/\(n:1\) zusammengefasst: S1 \(Zeilen 2, 3\), .*, S5 \(Zeilen 10, 11\) u\. a\.\.$/)
  })

  it('meldet eine nicht eindeutige Führungskraft', () => {
    const input = ['ID;Name;Standort;Manager', 'P001;Anna Beispiel;FRA;', 'P002;Anna Beispiel;FRA;', 'P003;Bernd;FRA;Beispiel, Anna'].join('\n')
    expect(messages(input, 'en')).toEqual([
      '4: Manager “Beispiel, Anna” is ambiguous (P001, P002). Please enter the position ID or personnel number.',
    ])
    expect(messages(input, 'fr')).toEqual([
      `4: Le supérieur hiérarchique «${NBSP}Beispiel, Anna${NBSP}» n’est pas univoque (P001, P002). Veuillez indiquer l’ID du poste ou le matricule.`,
    ])
  })

  it('übersetzt auch die Fehler beim Aufbau des Baums: doppelte Angaben, fehlende Führungskraft, Zirkel', () => {
    const duplicateId = ['ID;Name;Titel;Standort', 'P001;Anna;Leitung;FRA', 'P001;Bernd;Referent;FRA'].join('\n')
    expect(messages(duplicateId, 'en')).toEqual(['3: ID “P001” is used more than once.'])
    expect(messages(duplicateId, 'fr')).toEqual([`3: L’ID «${NBSP}P001${NBSP}» est attribué plusieurs fois.`])

    const duplicateNumber = ['ID;Name;Personalnummer;Standort', 'P001;Anna;b1;FRA', 'P002;Bernd; B1 ;FRA'].join('\n')
    expect(messages(duplicateNumber, 'en')).toEqual(['3: Personnel number “B1” is used more than once (also on “P001”).'])
    expect(messages(duplicateNumber, 'fr')).toEqual([`3: Le matricule «${NBSP}B1${NBSP}» est attribué plusieurs fois (aussi pour «${NBSP}P001${NBSP}»).`])

    const missing = ['ID;Name;Standort;Manager', 'P001;Anna;FRA;P999'].join('\n')
    expect(messages(missing, 'en')).toEqual(['2: Manager “P999” does not exist.'])
    expect(messages(missing, 'fr')).toEqual([`2: Le supérieur hiérarchique «${NBSP}P999${NBSP}» n’existe pas.`])

    const own = ['ID;Name;Standort;Manager', 'P001;Anna;FRA;P001'].join('\n')
    expect(messages(own, 'en')).toEqual(['2: “P001” cannot be its own manager.'])
    expect(messages(own, 'fr')).toEqual([`2: «${NBSP}P001${NBSP}» ne peut pas être son propre supérieur hiérarchique.`])

    const circle = ['ID;Name;Standort;Manager', 'P1;Anna;FRA;P3', 'P2;Bernd;FRA;P1', 'P3;Carla;FRA;P2'].join('\n')
    expect(messages(circle, 'en')).toEqual(['2: Circular reporting line: P1 → P3 → P2 → P1.'])
    expect(messages(circle, 'fr')).toEqual([`2: Rattachement hiérarchique circulaire${NBSP}: P1 → P3 → P2 → P1.`])
  })

  it('führt die deutschen Fehlertexte des Baumaufbaus Zeichen für Zeichen wie treeEdit.ts', () => {
    const build = TEXTS.de.messages.build
    const issue = (input: string) => parseQuickInput(input).issues.map(({ message }) => message)
    expect(issue(['ID;Name;Titel;Standort', 'P001;Anna;Leitung;FRA', 'P001;Bernd;Referent;FRA'].join('\n'))).toEqual([build.duplicateId('P001')])
    expect(issue(['ID;Name;Personalnummer;Standort', 'P001;Anna;b1;FRA', 'P002;Bernd;B1;FRA'].join('\n'))).toEqual([
      build.personnelNumberDuplicate('B1', 'P001'),
    ])
    expect(issue(['ID;Name;Standort;Manager', 'P001;Anna;FRA;P999'].join('\n'))).toEqual([build.managerMissing('P999')])
    expect(issue(['ID;Name;Standort;Manager', 'P001;Anna;FRA;P001'].join('\n'))).toEqual([build.ownManager('P001')])
    expect(issue(['ID;Name;Standort;Manager', 'P1;A;FRA;P3', 'P2;B;FRA;P1', 'P3;C;FRA;P2'].join('\n'))).toEqual([build.circular('P1 → P3 → P2 → P1')])
  })

  it('lässt in Englisch und Französisch keine deutschen Meldungen übrig', () => {
    const inputs = [
      'P001; Anna; Leitung; ; elf; PWM; vielleicht',
      ['ID;Name;Titel;Standort;Strukturrolle;FTE', 'P001;Anna;Leitung;Berlin;Chef;1,5', 'P002;Bernd;Leitung;Berlin;Chef;1,5'].join('\n'),
      ['ID;Name;Titel;Standort', 'P003;Laura;Sach;FRA', 'P003;Jonas;Sach;FRA'].join('\n'),
      ['ID;Name;Standort;Manager', 'P001;Anna;FRA;P001', 'P002;Bernd;FRA;P999'].join('\n'),
    ]
    const german = /Zeile|Standort|ungültig|Führungskraft|Stelle|doppelt|vergeben|unbekannt|Personalnummer|Strukturrolle|nicht vorhanden|Kapazität/
    for (const locale of ['en', 'fr'] as const) {
      for (const input of inputs) {
        const result = parseQuickInput(input, locale)
        for (const { message } of [...result.issues, ...result.warnings]) expect(message, `${locale}: ${message}`).not.toMatch(german)
      }
    }
  })

  it('fasst Warnungen zusammen: die ersten drei im Wortlaut, der Rest als Anzahl in der Sprache', () => {
    const warning = (line: number) => ({ line, message: `Note ${line}.` })
    const five = [2, 4, 6, 8, 10].map(warning)
    expect(summarizeWarnings(five)).toBe('Note 2. Note 4. Note 6. … und 2 weitere Hinweise.')
    expect(summarizeWarnings(five, 'de')).toBe(summarizeWarnings(five))
    expect(summarizeWarnings(five, 'en')).toBe('Note 2. Note 4. Note 6. … and 2 more notes.')
    expect(summarizeWarnings(five, 'fr')).toBe('Note 2. Note 4. Note 6. … et 2 autres remarques.')
    const four = [2, 4, 6, 8].map(warning)
    expect(summarizeWarnings(four, 'en')).toBe('Note 2. Note 4. Note 6. … and 1 more note.')
    expect(summarizeWarnings(four, 'fr')).toBe('Note 2. Note 4. Note 6. … et 1 autre remarque.')
    expect(summarizeWarnings([warning(2)], 'en')).toBe('Note 2.')
    expect(summarizeWarnings([], 'fr')).toBe('')
  })

  it('führt die deutschen Bezeichnungen der Beispiele wörtlich wie SAMPLE_CHOICES', () => {
    for (const choice of SAMPLE_CHOICES) {
      expect(TEXTS.de.samples[choice.id], choice.id).toEqual({ label: choice.label, description: choice.description })
    }
  })
})

describe('parseSollReturnInput: englische und französische Spalten, Werte und Meldungen', () => {
  const node = (tree: ReturnType<typeof parseQuickInput>['tree'], id: string) => flattenTree(tree).find((entry) => entry.id === id)!
  const NBSP = '\u00A0'

  it.each([
    ['State;ID;Employee ID;Name;Job Title;Location;Level', ['IST', 'SOLL', 'Entfallen']],
    ['État;ID;Matricule;Nom;Poste;Site;Niveau', ['IST', 'SOLL', 'Entfallen']],
    ['State;ID;Employee ID;Name;Job Title;Location;Level', ['Current', 'Target', 'Removed']],
    ['Situation;ID;Matricule;Nom;Poste;Site;Niveau', ['Actuel', 'Cible', 'Supprimé']],
  ])('liest den Rücklauf mit der Kopfzeile „%s“ und den Zuständen %j', (header, [ist, soll, removed]) => {
    const result = parseSollReturnInput(
      [
        header,
        `${ist};P001;b1;Anna;Role A;FRA;14`,
        `${soll};P001;b1;Anna;Role A;FRA;14`,
        `${soll};P002;b2;Bernd;Role B;Frankfurt;10`,
        `${removed};P003;b3;Carla;Role C;FRA;9`,
        `Pool 1;P004;b4;David;Role D;FRA;9`,
      ].join('\r\n'),
    )
    expect(result.issues).toEqual([])
    expect(result.counts).toEqual({ soll: 2, pool1: 1, pool2: 0, ist: 1, removed: 1 })
    expect(flattenTree(result.soll).map((entry) => [entry.id, entry.personnelNumber, entry.grade, entry.location])).toEqual([
      ['P001', 'b1', 14, 'FRA'],
      ['P002', 'b2', 10, 'FRA'],
    ])
    expect(result.pool?.map((person) => person.name)).toEqual(['David'])
  })

  it('erkennt „Teilvakanz“ auch als „Part-vacancy“ und „Vacance partielle“ und liest englische Vakanz-Kennzeichnungen', () => {
    const result = parseSollReturnInput(
      [
        'State;ID;Name;Job Title;Location;Proposed Staffing (§ 613a)',
        'SOLL;P001;Anna;Role A;FRA;',
        'SOLL;P002;open;Role B;FRA;Max Neu [b9] · 60 %',
        'SOLL;P003;Carla;Role C;FRA;',
        'SOLL;P003;Part-vacancy;Role C;FRA;Dora Neu · 40 %',
        'SOLL;P004;Eva;Role D;FRA;',
        'SOLL;P004;Vacance partielle;Role D;FRA;Gil Neu · 50 %',
      ].join('\n'),
    )
    expect(result.issues).toEqual([])
    expect(node(result.soll, 'P002')).toMatchObject({ name: '' })
    expect(node(result.soll, 'P002').suggestedOccupants).toEqual([{ name: 'Max Neu', personnelNumber: 'b9', fte: 0.6, isInternal: true }])
    expect(node(result.soll, 'P003').suggestedOccupants).toEqual([{ name: 'Dora Neu', fte: 0.4, isInternal: true }])
    expect(node(result.soll, 'P004').suggestedOccupants).toEqual([{ name: 'Gil Neu', fte: 0.5, isInternal: true }])
    expect(flattenTree(result.soll).map((entry) => entry.id)).toEqual(['P001', 'P002', 'P003', 'P004'])
  })

  it('meldet Fehler und Hinweise des Rücklaufs in der Sprache der Meldungen', () => {
    const csv = [
      'Zustand;ID;Personalnummer;Name;Titel;Standort;Vorgeschlagene Besetzung',
      'SOLL;P001;;Anna;Role A;FRA;',
      'SOLL;P002;;vakant;Role B;FRA;Max Neu · 150 %',
      ';P003;;Bernd;Role C;FRA;',
      'Geplant;P004;;Carla;Role D;FRA;',
      'Pool 1;P010;b10;Gerd;Role E;FRA;',
      'Pool 2;P010;b10;Gerd;Role E;FRA;',
      'Pool 1;P011;;;Role F;FRA;',
    ].join('\n')
    const text = (locale: Locale) => {
      const { issues, warnings } = parseSollReturnInput(csv, { locale })
      return [...issues, ...warnings].map(({ line, message }) => `${line}: ${message}`)
    }
    expect(text('en')).toEqual([
      '5: State “Geplant” in line 5 is unknown (permitted: IST/current, SOLL/target, Entfallen/removed, Pool 1 or Pool 2).',
      '8: Person in the pool: name or personnel number missing.',
      '3: Staffing proposal “Max Neu · 150 %” is not readable and is ignored (format: name [personnel number] · 60%).',
      '4: The state is missing in line 4; the lines are treated as target (SOLL).',
      '7: Gerd appears more than once in the pool; the first line applies.',
    ])
    expect(text('fr')).toEqual([
      `5: L’état «${NBSP}Geplant${NBSP}» à la ligne 5 est inconnu (valeurs admises${NBSP}: IST/actuel, SOLL/cible, Entfallen/supprimé, Pool 1 ou Pool 2).`,
      `8: Personne dans le pool${NBSP}: nom ou matricule manquant.`,
      `3: La proposition d’affectation «${NBSP}Max Neu · 150 %${NBSP}» est illisible et est ignorée (format${NBSP}: nom [matricule] · 60${NBSP}%).`,
      `4: L’état manque à la ligne 4${NBSP}; les lignes sont traitées comme cible (SOLL).`,
      `7: Gerd figure plusieurs fois dans le pool${NBSP}; la première ligne prévaut.`,
    ])
    expect(text('de')[0]).toBe('5: Zustand „Geplant“ in Zeile 5 ist unbekannt (erlaubt: IST, SOLL, Entfallen, Pool 1 oder Pool 2).')
    expect(parseSollReturnInput(csv, { locale: 'de' })).toEqual(parseSollReturnInput(csv))
  })

  it('lehnt eine Datei ohne Zeile „SOLL“ in der Sprache der Meldungen ab', () => {
    const csv = ['Zustand;ID;Name;Titel;Standort', 'IST;P001;Anna;Leitung;FRA'].join('\n')
    expect(parseSollReturnInput(csv, { locale: 'en' }).issues).toEqual([
      { line: 0, message: 'The input contains no line with the state “SOLL” (target): there is no new target state to load.' },
    ])
    expect(parseSollReturnInput(csv, { locale: 'fr' }).issues).toEqual([
      {
        line: 0,
        message: `La saisie ne contient aucune ligne à l’état «${NBSP}SOLL${NBSP}» (cible)${NBSP}: il n’y a pas de nouvelle situation cible à charger.`,
      },
    ])
    expect(parseSollReturnInput('', { locale: 'en' }).issues).toEqual([{ line: 0, message: 'No data entered.' }])
  })

  it('liest ohne Spalte „Zustand“ die Eingabe wie die Schnelleingabe, auch mit der Sprache der Meldungen', () => {
    const result = parseSollReturnInput('ID;Name;Job Title;Location\nP001;Anna;Role A;', { locale: 'en' })
    expect(result.soll).toEqual([])
    expect(result.issues).toEqual([{ line: 2, message: 'Location missing.' }])
  })
})
