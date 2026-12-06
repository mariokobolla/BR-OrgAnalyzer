import { describe, expect, it } from 'vitest'
import type { MeetingMeta, OrgTree, PoolPerson } from '../types.ts'
import { analyzeDiff } from './betrvg.ts'
import { exportToMeetingMarkdown, importFromMeetingMarkdown } from './markdownExport.ts'
import { meetingFileName } from './meetingDocument.ts'
import { releasePerson } from './pool.ts'
import { parseQuickInput } from './quickInput.ts'
import { IST, META, buildSoll } from './testScenario.ts'
import { flattenTree } from './tree.ts'
import { addNode, removeNode, updateNode } from './treeEdit.ts'

function exportMarkdown(ist: OrgTree, soll: OrgTree, meta: MeetingMeta = META): string {
  return exportToMeetingMarkdown(ist, soll, analyzeDiff(ist, soll), { meta, createdAt: '2026-12-05' })
}

function exportWithPool(soll: OrgTree, pool: readonly PoolPerson[]): string {
  return exportToMeetingMarkdown(IST, soll, analyzeDiff(IST, soll, pool), { meta: META, createdAt: '2026-12-05' })
}

describe('exportToMeetingMarkdown', () => {
  it('stellt IST, SOLL und Sitzungsdaten aus dem Frontmatter 1:1 wieder her', () => {
    const soll = buildSoll()
    const imported = importFromMeetingMarkdown(exportMarkdown(IST, soll))

    expect(imported.ist).toEqual(IST)
    expect(imported.soll).toEqual(soll)
    expect(imported.meta).toEqual(META)
  })

  it('übernimmt Personalnummern ins Frontmatter, auch mit führenden Nullen, und schreibt sonst kein Feld', () => {
    let ist = updateNode(IST, 'P001', { personnelNumber: 'b10003' })
    ist = updateNode(ist, 'P002', { personnelNumber: '0001234' })
    ist = updateNode(ist, 'P003', { personnelNumber: 'p0001234' })
    const soll = updateNode(ist, 'P003', { grade: 10 })

    const markdown = exportMarkdown(ist, soll)
    expect(markdown).toContain('personalnummer: b10003')
    const imported = importFromMeetingMarkdown(markdown)
    expect(imported.ist).toEqual(ist)
    expect(imported.soll).toEqual(soll)
    expect(flattenTree(imported.ist).map((node) => node.personnelNumber)).toEqual([
      'b10003',
      '0001234',
      'p0001234',
      undefined,
      undefined,
      undefined,
    ])

    expect(exportMarkdown(IST, buildSoll())).not.toContain('personalnummer')
  })

  it('übernimmt die Strukturrolle ins Frontmatter und schreibt sonst kein Feld', () => {
    let ist = updateNode(IST, 'P001', { structureRole: 'bereichsleitung' })
    ist = updateNode(ist, 'P003', { structureRole: 'fachstruktur' })
    const soll = updateNode(ist, 'P003', { structureRole: 'teamleitung', grade: 10 })

    const markdown = exportMarkdown(ist, soll)
    expect(markdown).toContain('strukturrolle: bereichsleitung')
    expect(markdown).toContain('strukturrolle: fachstruktur')
    expect(markdown).toContain('strukturrolle: teamleitung')
    const imported = importFromMeetingMarkdown(markdown)
    expect(imported.ist).toEqual(ist)
    expect(imported.soll).toEqual(soll)
    expect(flattenTree(imported.soll).find((node) => node.id === 'P003')?.structureRole).toBe('teamleitung')

    // Ohne gesetzte Rolle bleibt das Frontmatter unverändert, ältere Dateien bleiben lesbar.
    expect(exportMarkdown(IST, buildSoll())).not.toContain('strukturrolle')
  })

  it('stellt eine leere Organisation wieder her', () => {
    const imported = importFromMeetingMarkdown(exportMarkdown([], []))
    expect(imported.ist).toEqual([])
    expect(imported.soll).toEqual([])
  })

  it('übersteht Sonderzeichen in YAML und maskiert sie in der Tabelle', () => {
    const name = 'O\'Neil | "Dr." #1: *Lead*'
    const ist = updateNode(IST, 'P003', { name, title: 'Sachbearbeiter*in' })
    const soll = updateNode(ist, 'P003', { grade: 10 })
    const markdown = exportMarkdown(ist, soll, { ...META, agendaItem: 'null', title: 'Reorg: Phase #2' })

    const imported = importFromMeetingMarkdown(markdown)
    expect(imported.soll).toEqual(soll)
    expect(imported.meta).toMatchObject({ agendaItem: 'null', title: 'Reorg: Phase #2' })
    expect(markdown).toContain('| 1 | **P003** O\'Neil \\| "Dr." #1: \\*Lead\\*, Sachbearbeiter\\*in | FRA | Höhergruppierung |')
  })

  it('führt zustimmungspflichtige Maßnahmen mit Checkboxen und nur für die BR-Zuständigkeit auf', () => {
    const markdown = exportMarkdown(IST, buildSoll())

    expect(markdown).toContain(
      '- **Zustimmungspflichtige Maßnahmen (§ 99 BetrVG):** 2 Fälle (1 Versetzung, 1 Höhergruppierung)',
    )
    expect(markdown).toContain(
      '| 1 | **P003** Carla, Sachbearbeiterin | FRA | Höhergruppierung | Grade 9 | Grade 10 | [ ] | [ ] | [ ] |',
    )
    expect(markdown).toContain(
      '| 2 | **P004** David, Referent | FRA | Versetzung | Führungskraft: P001 Anna (Bereichsleitung); Abteilung: PWM | ' +
        'Führungskraft: P002 Bernd (Head of Ordering); Abteilung: Ordering | [ ] | [ ] | [ ] |',
    )
    expect(markdown).not.toContain('**P006** Hugo, Analyst | PAR | Versetzung')
    expect(markdown).toContain('- P006 Hugo (Analyst), PAR – Versetzung (')
  })

  it('weist neue vakante Stellen für die Ausschreibung nach § 93 aus', () => {
    expect(exportMarkdown(IST, buildSoll())).toContain(
      '| 1 | **P007** Sachbearbeiter/in Reporting (vakant) | FRA | Ordering | P002 Bernd (Head of Ordering) | 9 | ' +
        'Neu geschaffene Stelle ohne Besetzung | [ ] ja  [ ] nein | [ ] |',
    )
  })

  it('weist einen Stellenwechsel als Versetzung mit Höhergruppierung und die frei gewordene Stelle nach § 93 aus', () => {
    const ist = addNode(IST, 'P002', 'P012', {
      name: '',
      title: 'Senior Analyst',
      grade: 11,
      location: 'FRA',
      department: '',
      isInternal: true,
    })
    const soll = updateNode(updateNode(ist, 'P004', { name: '' }), 'P012', { name: 'David' })
    const markdown = exportMarkdown(ist, soll)

    expect(markdown).toContain(
      '| 1 | **P012** David, Senior Analyst | FRA | Versetzung | ' +
        'Stelle: P004 David (Referent); Führungskraft: P001 Anna (Bereichsleitung); Abteilung: PWM | ' +
        'Stelle: P012 David (Senior Analyst); Führungskraft: P002 Bernd (Head of Ordering); Abteilung: Ordering | ' +
        '[ ] | [ ] | [ ] |',
    )
    expect(markdown).toContain('| 2 | **P012** David, Senior Analyst | FRA | Höhergruppierung | Grade 10 | Grade 11 |')
    expect(markdown).toContain('Bisherige Besetzung (David) wechselt auf P012')
    expect(markdown).toContain('P012 [FRA][INT][G11] Senior Analyst – David (STELLENWECHSEL VON P004')
    expect(markdown).not.toContain('Einstellung')
  })

  it('zeichnet den SOLL-Baum mit Markierungen für neue und geänderte Stellen', () => {
    expect(exportMarkdown(IST, buildSoll())).toContain(
      [
        '```text',
        'P001 [FRA][INT][G14] Bereichsleitung – Anna',
        '├─ P002 [FRA][INT][G12] Head of Ordering – Bernd',
        '│  ├─ [~] P003 [FRA][INT][G10] Sachbearbeiterin – Carla (HÖHERGRUPPIERUNG G9→G10)',
        '│  ├─ [~] P004 [FRA][INT][G10] Referent – David (NEUE FÜHRUNGSKRAFT, NEUE ABTEILUNG)',
        '│  └─ [+] P007 [FRA][INT][G9] Sachbearbeiter/in Reporting – VAKANT (AUSSCHREIBUNG § 93 PRÜFEN)',
        '├─ P005 [PAR][INT][G12] Head of Client Services – Greta',
        '└─ [~] P006 [PAR][INT][G8] Analyst – Hugo (NEUE FÜHRUNGSKRAFT, NEUE ABTEILUNG)',
        '```',
      ].join('\n'),
    )
  })

  it('bietet je Verbleibsanfrage ein Ankreuzfeld und weist Fremdpersonal in den Prüfhinweisen aus', () => {
    // Carlas Stelle entfällt (Eigenpersonal), Karl Extern kommt auf einer neuen Stelle hinzu.
    let soll = removeNode(IST, 'P003')
    soll = addNode(soll, 'P002', 'P012', {
      name: 'Karl Extern',
      title: 'Berater',
      grade: null,
      location: 'FRA',
      department: '',
      isInternal: false,
    })
    const markdown = exportMarkdown(IST, soll)

    expect(markdown).toContain(
      '- **Personalabbau: Verbleibsanfragen (Orientierungswert § 111 BetrVG):** 1 Verbleibsanfrage von 30 – Orientierungswert nicht erreicht',
    )
    expect(markdown).toContain('- **Weitere Prüfhinweise (Wegfall, geänderte Stellen, Fremdpersonal):** 2')
    expect(markdown).toMatch(/- \*\*P003 Carla \(Sachbearbeiterin\)\*\* – Stelle entfällt \([^\n]*\)\. Verbleibsanfrage: [^\n]*\n {2}- \[ \] Verbleibsanfrage gestellt\n/)
    expect(markdown).toContain('- **P012 Karl Extern (Berater)** – Fremdpersonal (nicht vorhanden → extern besetzt mit Karl Extern). ')
    expect(markdown.match(/Verbleibsanfrage gestellt/g)).toHaveLength(1)
    expect(markdown).toContain('P012 [FRA][EXT] Berater – Karl Extern (ZUGANG § 99, FREMDPERSONAL § 92)')
  })

  it('meldet, wenn die Verbleibsanfragen den Orientierungswert für Personalabbau erreichen', () => {
    const staff = (count: number) =>
      parseQuickInput(
        [
          'P001; Anna; Bereichsleitung; FRA; 14; PWM',
          ...Array.from({ length: count }, (_, index) => `  S${index}; Person ${index}; Sachbearbeiter; FRA; 9`),
        ].join('\n'),
      ).tree
    const reduced = (count: number) => exportMarkdown(staff(30), staff(30 - count))

    expect(reduced(29)).toContain('29 Verbleibsanfragen von 30 – Orientierungswert nicht erreicht')
    expect(reduced(30)).toContain('30 Verbleibsanfragen von 30 – Orientierungswert erreicht: Betriebsänderung prüfen (§§ 111 ff. BetrVG)')
  })

  it('führt die Bank-Governance mit Fundstelle als Abschnitt 6, ohne Befunde mit Leermeldung', () => {
    const markdown = exportMarkdown(IST, buildSoll())
    expect(markdown).toContain(
      '- **Prüfung interne Bank-Governance (Kompetenzordnung, nicht blockierend):** 3 Hinweise – siehe Abschnitt 6',
    )
    expect(markdown).toContain('## 6. Prüfung interne Bank-Governance (bankinterne Kompetenzordnung)')
    expect(markdown).toContain(
      '- **Hinweis:** Planstellenmehrung (+1 Stelle): Erfordert zwingend Genehmigung von Personalvorstand und Fachvorstand ' +
        '\\[Ziff. 5.1 Abs. 3 Kompetenzordnung\\].',
    )
    expect(markdown).toContain(
      '- **Hinweis:** Grading-Committee erforderlich: Bei Änderung/Neuschaffung der AT-Stelle P003 Carla (Sachbearbeiterin) ' +
        'ist zwingend das Grading-Committee einzubinden \\[Ziff. 5.1 Abs. 10 Kompetenzordnung & BV Grading\\].',
    )
    // Der Abschnitt steht zwischen den weiteren Prüfhinweisen und dem SOLL-Baum.
    const section = markdown.indexOf('## 6. Prüfung interne Bank-Governance')
    expect(section).toBeGreaterThan(markdown.indexOf('## 5. Weitere Prüfhinweise'))
    expect(section).toBeLessThan(markdown.indexOf('## 7. Organisationsstruktur (SOLL-Zustand)'))
    // Befunde sind keine Entscheidungsfälle: Sie bringen keine zusätzlichen Ankreuzfelder mit.
    expect(markdown.match(/\[ \]/g)).toHaveLength(9)

    const unchanged = exportMarkdown(IST, IST)
    expect(unchanged).toContain('- **Prüfung interne Bank-Governance (Kompetenzordnung, nicht blockierend):** keine')
    expect(unchanged).toContain(
      '## 6. Prüfung interne Bank-Governance (bankinterne Kompetenzordnung)\n\n' +
        'Im Zuständigkeitsbereich des Betriebsrats wurden keine Auffälligkeiten gegenüber der bankinternen Kompetenzordnung erkannt.',
    )
  })

  it('kennzeichnet Warnungen und Hinweise und nennt die Warnungen in der Zusammenfassung', () => {
    let soll = IST
    for (let index = 0; index < 16; index++) {
      soll = addNode(soll, 'P002', `S${index}`, {
        name: `Person ${index}`,
        title: 'Sachbearbeiter',
        grade: 8,
        location: 'FRA',
        department: '',
        isInternal: true,
      })
    }
    const markdown = exportMarkdown(IST, soll)

    expect(markdown).toContain('3 Hinweise (davon 1 Warnung) – siehe Abschnitt 6')
    expect(markdown).toContain(
      '- **Warnung:** Kritische Leitungsspanne: P002 Bernd (Head of Ordering) führt 17 Mitarbeiter ' +
        '(Zulässige Höchstspanne für ausführende Einheiten beträgt max. 15) \\[Ziff. 5.2.3 Kompetenzordnung\\].',
    )
    expect(markdown).toContain('- **Hinweis:** MaRisk AT 8.2 Prüfpflicht: Wesentliche Reorganisation erfordert Analyse')
  })

  it('führt eine unpassende Hierarchiestufe als Warnung mit Fundstelle in Abschnitt 6 auf', () => {
    // P004 ist dem Bereichsleiter unmittelbar unterstellt und wird zur Teamleitung: Die Rolle passt nicht zur Ebene.
    const markdown = exportMarkdown(IST, updateNode(IST, 'P004', { title: 'Teamleiter Ordering' }))

    const line =
      '- **Warnung:** Unpassende Hierarchiestufe: P004 David (Rolle: Teamleitung) kann nicht direkt unter einer ' +
      'Bereichsleitung geführt werden (erwartete Ebene: Abteilungsleitung) \\[Ziff. 5.2.1 Kompetenzordnung\\].'
    expect(markdown).toContain(line)
    expect(markdown.indexOf(line)).toBeGreaterThan(markdown.indexOf('## 6. Prüfung interne Bank-Governance'))
    expect(markdown.indexOf(line)).toBeLessThan(markdown.indexOf('## 7. Organisationsstruktur (SOLL-Zustand)'))
  })

  it('setzt bei Konflikten mit der Konzern-Regelungsabrede einen Warnkasten unter die Management Summary', () => {
    const soll = addNode(IST, 'P002', 'P007', {
      name: 'Gregor Exempel',
      title: 'Referent Regulatorik',
      grade: 10,
      location: 'SBR',
      department: '',
      isInternal: true,
    })
    const markdown = exportMarkdown(IST, soll)

    expect(markdown).toContain('- **Regelungsabrede-Konflikt (OBS Saarbrücken):** 2 – siehe Sonderprüfhinweis')
    expect(markdown).toContain(
      '> **Rechtlicher Sonderprüfhinweis:** Konflikt mit der Konzern-Regelungsabrede (Matrix- und Weisungsverbot) ' +
        'zwischen Bank SE und Service-Gesellschaft (OBS, Saarbrücken). Das Gremium muss die Trennung der Gesellschaften ' +
        'und das Matrixverbot gem. Ziff. 1 der Vereinbarung einfordern.',
    )
    expect(markdown).toContain(
      '> 🚨 Unzulässige gesellschaftsübergreifende Eingliederung: Stelle P007 Gregor Exempel aus Saarbrücken (OBS) ' +
        'darf nicht im Organigramm der Bank SE abgebildet werden ' +
        '\\[Ziff. 1 b) Konzern-Regelungsabrede (Matrix- und Weisungsverbot)\\].',
    )
    expect(markdown).toContain(
      '> 🚨 Verstoß gegen Weisungsverbot / Matrixverbot: Berichtslinie zwischen P002 (FRA) und P007 (SBR) unzulässig. ' +
        'Es existiert keine Matrixorganisation; fachliche und disziplinarische Weisungen sind gesellschaftsfremd ' +
        'unzulässig \\[Ziff. 1 a) Konzern-Regelungsabrede (Matrix- und Weisungsverbot)\\].',
    )
    // Der Kasten gehört zu Abschnitt 1 und steht vor Abschnitt 2.
    const box = markdown.indexOf('> **Rechtlicher Sonderprüfhinweis:**')
    expect(box).toBeGreaterThan(markdown.indexOf('## 1. Management Summary'))
    expect(box).toBeLessThan(markdown.indexOf('## 2. '))
  })

  it('weist ohne Konflikt mit der Konzern-Regelungsabrede keinen Warnkasten aus', () => {
    const markdown = exportMarkdown(IST, buildSoll())
    expect(markdown).toContain('- **Regelungsabrede-Konflikt (OBS Saarbrücken):** keine')
    expect(markdown).not.toContain('Rechtlicher Sonderprüfhinweis')
    expect(markdown).not.toContain('🚨')
  })
})

describe('Mitarbeiter-Pool in Datei und Beschlussvorlage', () => {
  /** SOLL mit zusätzlicher Vakanz P007; Carla (P003, Frankfurt) und Hugo (P006, Paris) liegen im Pool. */
  function pooled() {
    const soll = addNode(IST, 'P002', 'P007', {
      name: '',
      title: 'Sachbearbeiter/in Reporting',
      grade: 9,
      location: 'FRA',
      department: '',
      isInternal: true,
    })
    return releasePerson(releasePerson({ soll, sollPool: [] }, 'P003', 'VACATE', IST), 'P006', 'DISSOLVE', IST)
  }

  const KARL: PoolPerson = {
    oldNodeId: 'P020',
    name: 'Karl Extern',
    oldTitle: 'Berater',
    oldGrade: null,
    oldLocation: 'FRA',
    oldDepartment: '',
    isInternal: false,
  }

  it('speichert den Pool als soll_pool im Frontmatter und stellt ihn beim Öffnen wieder her', () => {
    const state = pooled()
    const markdown = exportWithPool(state.soll, state.sollPool)

    expect(markdown).toContain(
      'soll_pool:\n  - { stelle: P003, name: Carla, titel: Sachbearbeiterin, grade: 9, standort: FRA, abteilung: Ordering, intern: true }\n',
    )
    const imported = importFromMeetingMarkdown(markdown)
    expect(imported.sollPool).toEqual(state.sollPool)
    expect(imported.soll).toEqual(state.soll)
    expect(imported.ist).toEqual(IST)
  })

  it('übernimmt Personalnummer, Status extern und fehlende Angaben, auch mit führenden Nullen', () => {
    const people: PoolPerson[] = [{ ...KARL, personnelNumber: '0001234' }, { ...KARL, name: '', personnelNumber: 'x123456' }]
    const markdown = exportWithPool(IST, people)

    expect(markdown).toContain('personalnummer: "0001234"')
    expect(importFromMeetingMarkdown(markdown).sollPool).toEqual(people)
  })

  it('schreibt ohne Pool kein soll_pool; ältere Dateien öffnen unverändert mit leerem Pool', () => {
    const markdown = exportMarkdown(IST, buildSoll())

    expect(markdown).not.toContain('soll_pool')
    expect(markdown).not.toContain('Mitarbeiter-Pool')
    expect(importFromMeetingMarkdown(markdown).sollPool).toEqual([])
    expect(importFromMeetingMarkdown('---\nist: []\nsoll: []\nsoll_pool:\n---\n').sollPool).toEqual([])
  })

  it('liest einen Pool-Eintrag nachsichtig und weist fehlerhafte mit Eintrag ab', () => {
    const file = (pool: string) => `---\nist: []\nsoll: []\nsoll_pool:${pool}\n---\n`

    expect(importFromMeetingMarkdown(file('\n  - { name: Anna, standort: Frankfurt }')).sollPool).toEqual([
      {
        oldNodeId: '',
        name: 'Anna',
        oldTitle: '',
        oldGrade: null,
        oldLocation: 'FRA',
        oldDepartment: '',
        isInternal: true,
      },
    ])
    expect(() => importFromMeetingMarkdown(file(' 5'))).toThrow('„soll_pool“ keine Liste')
    expect(() => importFromMeetingMarkdown(file('\n  - Anna'))).toThrow('Abschnitt „soll_pool“, Eintrag 1: kein gültiger Datensatz.')
    expect(() => importFromMeetingMarkdown(file('\n  - { name: Anna }\n  - { stelle: P001 }'))).toThrow(
      'Abschnitt „soll_pool“, Eintrag 2: Name oder Personalnummer fehlt.',
    )
    expect(() => importFromMeetingMarkdown(file('\n  - { name: Anna }\n  - { name: Bernd, grade: hoch }'))).toThrow(
      'Abschnitt „soll_pool“, Eintrag 2: „grade“ muss eine Zahl oder leer sein.',
    )
    expect(() => importFromMeetingMarkdown(file('\n  - { name: vakant }'))).toThrow('Eintrag 1: Name oder Personalnummer fehlt.')
  })

  it('listet den Pool in Abschnitt 5 mit Verbleibsanfrage und weist auf die Weiterbeschäftigung hin', () => {
    const state = pooled()
    const markdown = exportWithPool(state.soll, state.sollPool)

    const heading = markdown.indexOf('### Mitarbeiter-Pool (ohne Stelle / Verbleib ungeklärt)')
    expect(heading).toBeGreaterThan(markdown.indexOf('## 5. Weitere Prüfhinweise'))
    expect(heading).toBeLessThan(markdown.indexOf('## 6. Prüfung interne Bank-Governance'))
    // Prominenter Prüfhinweis als Zitatblock: Frankfurt hat Carla im Pool, im SOLL sind P003 und P007 unbesetzt.
    expect(markdown).toContain(
      '> **Weiterbeschäftigung prüfen (§ 102 Abs. 3 Nr. 3 BetrVG / § 1 KSchG):** ' +
        '1 Mitarbeitende ohne Planstelle im Pool gegenüber 2 unbesetzten Vakanzen im SOLL.',
    )
    expect(markdown).toMatch(
      /- \*\*Carla\*\* – Mitarbeiter-Pool \(bisher P003 Sachbearbeiterin, Grade 9, FRA → ohne Planstelle, Verbleib ungeklärt\)\. Person ohne Planstelle[^\n]*\n {2}- \[ \] Verbleibsanfrage gestellt\n/,
    )
    // Die Person in Paris steht nur zur Information, ohne Ankreuzfeld.
    expect(markdown).toContain('- Hugo, PAR – Mitarbeiter-Pool (bisher P006 Analyst, Grade 8, PAR → ohne Planstelle, Verbleib ungeklärt)')
    expect(markdown.match(/Verbleibsanfrage gestellt/g)).toHaveLength(1)
  })

  it('weist den Pool in der Management Summary aus und zählt ihn beim Personalabbau nur einmal', () => {
    const state = pooled()
    const markdown = exportWithPool(state.soll, state.sollPool)

    expect(markdown).toContain(
      '- **Mitarbeiter-Pool (ohne Stelle / Verbleib ungeklärt):** 1 Person ohne Planstelle, Verbleib ungeklärt – ' +
        'siehe Abschnitt 5; Weiterbeschäftigung prüfen: 2 unbesetzte Vakanzen im SOLL',
    )
    expect(markdown).toContain(
      '- **Personalabbau: Verbleibsanfragen (Orientierungswert § 111 BetrVG):** 1 Verbleibsanfrage von 30 – Orientierungswert nicht erreicht',
    )
    // Die gelöste Besetzung steht weiter in Abschnitt 5, nennt aber den Pool statt einer zweiten Verbleibsanfrage.
    expect(markdown).toContain('- **P003 Sachbearbeiterin (vakant)** – Besetzung entfällt (besetzt mit Carla → nicht mehr auf dieser Stelle). Die bisherige Besetzung ist ohne Planstelle im Mitarbeiter-Pool geführt.')
  })

  it('führt Externe im Pool ohne Verbleibsanfrage und ohne Hinweis zur Weiterbeschäftigung', () => {
    const vacancy = addNode(IST, 'P002', 'P007', {
      name: '',
      title: 'Sachbearbeiter/in',
      grade: 9,
      location: 'FRA',
      department: '',
      isInternal: true,
    })
    const markdown = exportWithPool(vacancy, [KARL])

    expect(markdown).toContain('- **Karl Extern** – Mitarbeiter-Pool (bisher P020 Berater, ohne Eingruppierung, FRA → ohne Planstelle, Verbleib ungeklärt). Externe Person ohne Planstelle')
    expect(markdown).not.toContain('Verbleibsanfrage gestellt')
    expect(markdown).not.toContain('Weiterbeschäftigung prüfen')
    expect(markdown).toContain('- **Personalabbau: Verbleibsanfragen (Orientierungswert § 111 BetrVG):** keine')
  })

  it('lässt Abschnitt 5 ohne Personen im Zuständigkeitsbereich unverändert, speichert den Pool aber in der Datei', () => {
    const paris: PoolPerson = { ...KARL, isInternal: true, oldLocation: 'PAR' }
    const markdown = exportWithPool(IST, [paris])

    expect(markdown).not.toContain('### Mitarbeiter-Pool')
    expect(markdown).not.toContain('- **Mitarbeiter-Pool (ohne Stelle / Verbleib ungeklärt):**')
    expect(markdown).toContain('Keine weiteren Prüfhinweise im Zuständigkeitsbereich des Betriebsrats.')
    expect(markdown).toContain('### Änderungen außerhalb der BR-Zuständigkeit (nur zur Information)')
    expect(importFromMeetingMarkdown(markdown).sollPool).toEqual([paris])
  })
})

describe('importFromMeetingMarkdown', () => {
  it('lehnt Dateien ohne Frontmatter oder mit widersprüchlichen Daten ab', () => {
    expect(() => importFromMeetingMarkdown('# Nur Text')).toThrow('kein YAML-Frontmatter')
    expect(() => importFromMeetingMarkdown('---\nist:\n  - { id: A, standort: FRA, manager: B }\nsoll: []\n---\n')).toThrow(
      'Führungskraft „B“ ist nicht vorhanden',
    )
  })

  it('liest die Strukturrolle nachsichtig als Kennung oder Klartext und weist unbekannte Werte mit Eintrag ab', () => {
    const file = (role: string) => `---\nist:\n  - { id: A, standort: FRA, titel: Leitung, strukturrolle: ${role} }\nsoll: []\n---\n`
    expect(importFromMeetingMarkdown(file('gruppenleitung')).ist[0].structureRole).toBe('gruppenleitung')
    expect(importFromMeetingMarkdown(file('Teamleiter')).ist[0].structureRole).toBe('teamleitung')
    expect(importFromMeetingMarkdown(file('automatisch')).ist[0]).not.toHaveProperty('structureRole')
    expect(() => importFromMeetingMarkdown(file('Chef'))).toThrow(
      'Abschnitt „ist“, Eintrag 1: „strukturrolle“ muss leer oder eine der Rollen',
    )
  })
})

describe('meetingFileName', () => {
  it('bildet einen dateisystemtauglichen Namen aus Titel und Sitzungsdatum', () => {
    const meta = { ...META, title: 'Reorg Geschäftsfeld Süd/West' }
    expect(meetingFileName(meta, '2026-12-05')).toBe('BR-Vorlage_Reorg-Geschaeftsfeld-Sued-West_2026-12-09.md')
    expect(meetingFileName(meta, '2026-12-05', 'docx')).toBe('BR-Vorlage_Reorg-Geschaeftsfeld-Sued-West_2026-12-09.docx')
  })
})
