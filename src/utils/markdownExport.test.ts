import { describe, expect, it } from 'vitest'
import type { MeetingMeta, OrgTree, PoolPerson, TomCapability } from '../types.ts'
import { SAMPLE_HYBRID_BANK } from '../sampleData.ts'
import { analyzeDiff } from './betrvg.ts'
import { assembleCockpitData, type CockpitDocumentData } from './cockpitDocument.ts'
import { bankEntity, cockpitInput, plainInput, scenarioList } from './cockpitTestData.ts'
import type { DecisionMap } from './decisions.ts'
import { exportToMeetingMarkdown, importFromMeetingMarkdown } from './markdownExport.ts'
import { CASE_FIELDS, DOCUMENT_TEXT, SECTION_TITLES, listConsentCases, meetingFileName, sectionTitles } from './meetingDocument.ts'
import {
  releasePerson,
  objectToTransfer,
  setSuggestedTarget,
  setTransferConsent,
  setTransferNoticeDate,
  type PlanState,
} from './pool.ts'
import { parseQuickInput } from './quickInput.ts'
import { IST, META, buildSoll } from './testScenario.ts'
import { applyTomToSoll, reverseEngineerTom } from './tom.ts'
import { flattenTree } from './tree.ts'
import { addNode, buildTree, moveNode, removeNode, updateNode } from './treeEdit.ts'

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

  it('übernimmt den Stellenanteil ins Frontmatter, aber nur bei Teilzeit', () => {
    let ist = updateNode(IST, 'P003', { fte: 0.5 })
    ist = updateNode(ist, 'P004', { fte: 0.75 })
    const soll = updateNode(updateNode(ist, 'P003', { fte: 1 }), 'P004', { fte: 0.6 })

    const markdown = exportMarkdown(ist, soll)
    expect(markdown).toContain('fte: 0.5')
    expect(markdown).toContain('fte: 0.75')
    expect(markdown).toContain('fte: 0.6')
    const imported = importFromMeetingMarkdown(markdown)
    expect(imported.ist).toEqual(ist)
    expect(imported.soll).toEqual(soll)
    expect(flattenTree(imported.soll).find((node) => node.id === 'P003')).not.toHaveProperty('fte')

    // Ohne Teilzeit bleibt das Frontmatter unverändert, ältere Dateien bleiben lesbar.
    expect(exportMarkdown(IST, buildSoll())).not.toContain('fte')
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

  it('führt Maßnahmen für leitende Angestellte als Mitteilung nach § 105 in Abschnitt 5 statt als Fall nach § 99', () => {
    // David (P004) ist leitender Angestellter und wechselt wie im Beispiel die Führungskraft.
    const ist = updateNode(IST, 'P004', { isExecutive: true })
    const soll = updateNode(buildSoll(), 'P004', { isExecutive: true })
    const markdown = exportMarkdown(ist, soll)

    expect(markdown).toContain('- **Zustimmungspflichtige Maßnahmen (§ 99 BetrVG):** 1 Fall (1 Höhergruppierung)')
    expect(markdown).toContain('- **Leitende Angestellte – Mitteilung nach § 105 BetrVG:** 1 Maßnahme – siehe Abschnitt 5')
    expect(markdown).not.toContain('**P004** David, Referent')
    expect(markdown).toContain(
      `### ${DOCUMENT_TEXT.executiveTitle}\n\n${DOCUMENT_TEXT.executiveIntro}\n\n` +
        '- **P004 David (Referent)** – Versetzung (leitende Angestellte, § 105 BetrVG) (Führungskraft: P001 Anna',
    )
    expect(markdown).toContain(
      '│  ├─ [~] P004 [FRA][INT][LA][G10] Referent – David (MITTEILUNG § 105, NEUE FÜHRUNGSKRAFT, NEUE ABTEILUNG)',
    )

    // Die Kennzeichnung steht im Frontmatter und übersteht das erneute Öffnen.
    expect(markdown.match(/leitend: true/g)).toHaveLength(2)
    const imported = importFromMeetingMarkdown(markdown)
    expect(imported.ist).toEqual(ist)
    expect(imported.soll).toEqual(soll)
    expect(exportMarkdown(IST, buildSoll())).not.toContain('leitend: true')
    expect(exportMarkdown(IST, buildSoll())).not.toContain(DOCUMENT_TEXT.executiveTitle)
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

  it('übernimmt Stellenanteil, Hinweis und Übergang (§ 613a BGB) nur, wenn sie gesetzt sind', () => {
    const people: PoolPerson[] = [
      { ...KARL, isInternal: true, fte: 0.5, note: 'Abbau lt. SOLL-TOM: „Inland, SEPA“', transfer: true },
      { ...KARL, name: 'Lena', isInternal: true },
    ]
    const markdown = exportWithPool(IST, people)

    expect(markdown).toContain('fte: 0.5, notiz: "Abbau lt. SOLL-TOM: „Inland, SEPA“", uebergang: true }')
    expect(markdown.match(/uebergang/g)).toHaveLength(1)
    expect(importFromMeetingMarkdown(markdown).sollPool).toEqual(people)
    expect(exportWithPool(IST, [KARL])).not.toMatch(/fte|notiz|uebergang/)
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

describe('Zwei Pools, Besetzungsvorschläge und Übergangsmandat in Datei und Beschlussvorlage', () => {
  const VACANCY = { name: '', title: 'Sachbearbeiter/in Reporting', grade: 9, location: 'FRA', department: '', isInternal: true } as const
  const SUGGESTION = { name: 'Fiona Neu', personnelNumber: 'b30001', fte: 0.6, isInternal: true }

  /**
   * SOLL mit Vakanz P007: Carla (P003) liegt in Pool 2 (Übergang, Zustimmung „kein Widerspruch“, Zielstelle P007), David (P004)
   * hat widersprochen und liegt in Pool 1, Hugo (P006, Paris) liegt in Pool 2 außerhalb der BR-Zuständigkeit.
   */
  function twoPools(): PlanState {
    let plan: PlanState = { soll: addNode(IST, 'P002', 'P007', VACANCY), sollPool: [] }
    plan = releasePerson(plan, 'P003', 'VACATE', IST, undefined, true)
    plan = releasePerson(plan, 'P004', 'DISSOLVE', IST, undefined, true)
    plan = objectToTransfer(plan, plan.sollPool.findIndex((person) => person.name === 'David'))
    plan = releasePerson(plan, 'P006', 'DISSOLVE', IST, undefined, true)
    const carla = plan.sollPool.findIndex((person) => person.name === 'Carla')
    return setSuggestedTarget(setTransferConsent(plan, carla, 'no_objection'), carla, 'P007')
  }

  const render = (plan: PlanState, meta: MeetingMeta = META) =>
    exportToMeetingMarkdown(IST, plan.soll, analyzeDiff(IST, plan.soll, plan.sollPool), { meta, createdAt: '2026-12-05' })

  it('speichert Stand der Unterrichtung, Zielstelle und Widerspruch im soll_pool und stellt sie unverändert wieder her', () => {
    const plan = twoPools()
    const markdown = render(plan)

    expect(markdown).toContain('uebergang: true, uebergang_status: kein_widerspruch, zielstelle: P007 }')
    expect(markdown).toContain('widerspruch_613a: true }')
    expect(markdown.match(/widerspruch_613a/g)).toHaveLength(1)
    expect(markdown.match(/uebergang_status/g)).toHaveLength(1)
    expect(importFromMeetingMarkdown(markdown).sollPool).toEqual(plan.sollPool)
  })

  it('schreibt „offen“ als Standard nicht und lässt Pools ohne die neuen Angaben unverändert', () => {
    const base: PoolPerson = { oldNodeId: 'P003', name: 'Carla', oldTitle: 'Sachbearbeiterin', oldGrade: 9, oldLocation: 'FRA', oldDepartment: 'Ordering', isInternal: true }
    const open: PoolPerson = { ...base, transfer: true, transferConsent: 'pending' }
    expect(exportWithPool(IST, [open])).not.toMatch(/uebergang_status|widerspruch_613a|zielstelle/)
    expect(exportWithPool(IST, [open])).toContain('uebergang: true')
    expect(importFromMeetingMarkdown(exportWithPool(IST, [open])).sollPool).toEqual([{ ...base, transfer: true }])
    const old = pooledWithoutNewFields()
    expect(exportWithPool(old.soll, old.sollPool)).not.toMatch(/uebergang_status|widerspruch_613a|zielstelle/)
  })

  it('liest die neuen Angaben nachsichtig und weist einen ungültigen Stand der Unterrichtung mit Eintrag ab', () => {
    const file = (entry: string) => `---\nist: []\nsoll: []\nsoll_pool:\n  - { name: Anna, ${entry} }\n---\n`
    const person = (entry: string) => importFromMeetingMarkdown(file(entry)).sollPool[0]

    expect(person('uebergang: true, uebergang_status: zugestimmt')).toMatchObject({ transfer: true, transferConsent: 'consented' })
    expect(person('uebergang: true, uebergang_status: offen')).not.toHaveProperty('transferConsent')
    // Zustimmung und Zielstelle gehören zu Pool 2, ein Widerspruch zu Pool 1.
    expect(person('uebergang_status: zugestimmt, zielstelle: P1')).not.toHaveProperty('transferConsent')
    expect(person('uebergang_status: zugestimmt, zielstelle: P1')).not.toHaveProperty('suggestedTargetId')
    expect(person('widerspruch_613a: true')).toMatchObject({ objected613a: true })
    expect(person('uebergang: true, widerspruch_613a: true')).not.toHaveProperty('objected613a')
    expect(() => person('uebergang: true, uebergang_status: vielleicht')).toThrow(
      'Abschnitt „soll_pool“, Eintrag 1: „uebergang_status“ muss offen, kein_widerspruch, zugestimmt oder leer sein.',
    )
  })

  it('speichert den Zugang der Unterrichtung als unterrichtet_am und nennt in Pool 2 der Vorlage das Ende der Widerspruchsfrist', () => {
    const plan = twoPools()
    const carla = plan.sollPool.findIndex((person) => person.name === 'Carla')
    const informed = setTransferNoticeDate(plan, carla, '2026-12-17')
    const markdown = render(informed)

    expect(markdown).toContain('uebergang_status: kein_widerspruch, unterrichtet_am: 2026-12-17, zielstelle: P007 }')
    expect(importFromMeetingMarkdown(markdown).sollPool).toEqual(informed.sollPool)
    // 17.01.2027 ist ein Sonntag: Die Frist endet am Montag (§ 193 BGB).
    expect(markdown).toContain('(Kein Widerspruch (Frist abgelaufen), unterrichtet am 17.12.2026, Widerspruchsfrist bis 18.01.2027, Zielstelle P007)')

    const file = (entry: string) => `---\nist: []\nsoll: []\nsoll_pool:\n  - { name: Anna, ${entry} }\n---\n`
    const person = (entry: string) => importFromMeetingMarkdown(file(entry)).sollPool[0]
    expect(person('uebergang: true, unterrichtet_am: 2026-02-30')).not.toHaveProperty('transferNoticeDate')
    expect(person('unterrichtet_am: 2026-12-17')).not.toHaveProperty('transferNoticeDate')
  })

  it('trennt Abschnitt 5 in Pool 1 (offene Verbleibsanfragen, auch mit Widerspruch) und Pool 2 (vorgesehene Übergänge)', () => {
    const markdown = render(twoPools())

    const pool1 = markdown.indexOf('### Mitarbeiter-Pool (ohne Stelle / Verbleib ungeklärt) – Pool 1: offene Verbleibsanfragen (Alt-AG)')
    const pool2 = markdown.indexOf('### Pool 2: Vorgesehene Übergänge nach § 613a BGB (neuer Arbeitgeber)')
    const governance = markdown.indexOf('## 6. Prüfung interne Bank-Governance')
    expect(markdown.indexOf('## 5. Weitere Prüfhinweise')).toBeLessThan(pool1)
    expect(pool1).toBeLessThan(pool2)
    expect(pool2).toBeLessThan(governance)

    const pool1Text = markdown.slice(pool1, pool2)
    const pool2Text = markdown.slice(pool2, governance)
    // Pool 1: David mit Widerspruch und Verbleibsanfrage; der Hinweis zum Widerspruch steht davor.
    expect(pool1Text).toContain('Personen mit Widerspruch nach § 613a Abs. 6 BGB bleiben beim bisherigen Arbeitgeber.')
    expect(pool1Text).toMatch(
      /- \*\*David\*\* – Mitarbeiter-Pool \(bisher P004 Referent[^\n]*Verbleib ungeklärt \(Widerspruch § 613a Abs. 6 BGB\)\)\. Die Person hat dem Übergang ihres Arbeitsverhältnisses widersprochen[^\n]*\n {2}- \[ \] Verbleibsanfrage gestellt\n/,
    )
    expect(pool1Text).not.toContain('Carla')
    expect(pool1Text.match(/Verbleibsanfrage gestellt/g)).toHaveLength(1)
    // Pool 2: Carla zur Dokumentation für den Interessenausgleich, ohne Kontrollkästchen.
    expect(pool2Text).toContain('zur Dokumentation für den Interessenausgleich (§ 112 BetrVG)')
    expect(pool2Text).toContain('(§ 613a Abs. 6 BGB)')
    expect(pool2Text).toMatch(/- \*\*Carla\*\* – Mitarbeiter-Pool \(bisher P003 Sachbearbeiterin[^\n]*Übergang vorgesehen/)
    expect(pool2Text).toContain('Kein Widerspruch')
    expect(pool2Text).toContain('Zielstelle P007')
    expect(pool2Text).not.toContain('Verbleibsanfrage gestellt')
    expect(pool2Text).not.toContain('David')
  })

  it('weist Pool 1 und Pool 2 in der Management Summary aus: Übergang und Widerspruch, ein Übergang ist kein Personalabbau', () => {
    const markdown = render(twoPools())

    expect(markdown).toContain(
      '- **Mitarbeiter-Pool (ohne Stelle / Verbleib ungeklärt):** 2 Personen ohne Planstelle, Verbleib ungeklärt ' +
        '(davon 1 Person mit vorgesehenem Übergang nach § 613a BGB, 1 Person mit Widerspruch nach § 613a Abs. 6 BGB) – siehe Abschnitt 5',
    )
    // Nur David (Widerspruch) zählt bei den Verbleibsanfragen, Carla (Übergang) nicht.
    expect(markdown).toContain(
      '- **Personalabbau: Verbleibsanfragen (Orientierungswert § 111 BetrVG):** 1 Verbleibsanfrage von 30 – Orientierungswert nicht erreicht',
    )
    // Hugo (Paris) steht nur zur Information, nicht in den Pools von Abschnitt 5.
    expect(markdown).toContain('- Hugo, PAR – Mitarbeiter-Pool')
  })

  it('lässt Abschnitt 5 mit Personen nur in Pool 2 ohne Pool-1-Überschrift und ohne Hinweis zum Widerspruch', () => {
    const plan = releasePerson({ soll: IST, sollPool: [] }, 'P003', 'VACATE', IST, undefined, true)
    const markdown = render(plan)

    expect(markdown).toContain('### Pool 2: Vorgesehene Übergänge nach § 613a BGB (neuer Arbeitgeber)')
    expect(markdown).not.toContain('Pool 1: offene Verbleibsanfragen')
    expect(markdown).not.toContain('Personen mit Widerspruch nach § 613a Abs. 6 BGB bleiben')
    expect(markdown).not.toContain('Keine weiteren Prüfhinweise im Zuständigkeitsbereich des Betriebsrats.')
    expect(markdown).not.toContain('Verbleibsanfrage gestellt')
    expect(markdown).toContain('(davon 1 Person mit vorgesehenem Übergang nach § 613a BGB) – siehe Abschnitt 5')
  })

  it('speichert Besetzungsvorschläge als vorschlag an der Stelle und stellt sie unverändert wieder her', () => {
    const soll = updateNode(addNode(IST, 'P002', 'P007', VACANCY), 'P007', { suggestedOccupants: [SUGGESTION] })
    const markdown = exportMarkdown(IST, soll)

    expect(markdown).toContain('vorschlag: [ { name: Fiona Neu, personalnummer: b30001, fte: 0.6, intern: true } ] }')
    expect(markdown.match(/vorschlag:/g)).toHaveLength(1)
    const imported = importFromMeetingMarkdown(markdown)
    expect(imported.soll).toEqual(soll)
    expect(flattenTree(imported.soll).find((node) => node.id === 'P007')?.suggestedOccupants).toEqual([SUGGESTION])
    expect(exportMarkdown(IST, buildSoll())).not.toContain('vorschlag')
  })

  it('weist fehlerhafte Besetzungsvorschläge mit Abschnitt und Eintrag ab', () => {
    const file = (entry: string) => `---\nist: []\nsoll:\n  - { id: A, name: "", titel: T, standort: FRA, ${entry} }\n---\n`

    expect(importFromMeetingMarkdown(file('vorschlag: [{ name: Anna }]')).soll[0].suggestedOccupants).toEqual([
      { name: 'Anna', fte: 1, isInternal: true },
    ])
    expect(() => importFromMeetingMarkdown(file('vorschlag: 5'))).toThrow('Abschnitt „soll“, Eintrag 1: „vorschlag“ muss eine Liste sein.')
    expect(() => importFromMeetingMarkdown(file('vorschlag: [{ fte: 0.5 }]'))).toThrow(
      'Abschnitt „soll“, Eintrag 1, Besetzungsvorschlag 1: Name oder Personalnummer fehlt.',
    )
  })

  it('vermerkt das Übergangsmandat (§ 21a BetrVG) im Frontmatter und in der Kopfzeile der Vorlage – nur, wenn es gesetzt ist', () => {
    const mandate: MeetingMeta = { ...META, transitionMandate: true }
    const markdown = exportMarkdown(IST, IST, mandate)

    expect(markdown).toContain('uebergangsmandat: true\n')
    expect(markdown).toContain('- **Übergangsmandat (§ 21a BetrVG, bis 6 Monate):** Ja')
    expect(markdown.indexOf('- **TOP:**')).toBeLessThan(markdown.indexOf('- **Übergangsmandat'))
    expect(markdown.indexOf('- **Übergangsmandat')).toBeLessThan(markdown.indexOf('- **Verfahren:**'))
    expect(importFromMeetingMarkdown(markdown).meta).toEqual(mandate)

    const plain = exportMarkdown(IST, IST)
    expect(plain).not.toMatch(/uebergangsmandat|Übergangsmandat/)
    expect(importFromMeetingMarkdown(plain).meta).not.toHaveProperty('transitionMandate')
  })

  it('führt den Eingang der Unterrichtung (§ 99 Abs. 3 BetrVG) im Frontmatter und im Kopf der Vorlage – nur, wenn er gesetzt ist', () => {
    const received: MeetingMeta = { ...META, hearingReceivedDate: '2026-12-07' }
    const markdown = exportMarkdown(IST, IST, received)

    expect(markdown).toContain('unterrichtung_am: 2026-12-07\n')
    expect(markdown).not.toContain('unterrichtung_vollstaendig')
    expect(markdown).toContain(
      '- **Unterrichtung / Frist (§ 99 Abs. 3 BetrVG):** Unterrichtung eingegangen Mo., 07.12.2026 · Frist bis Mo., 14.12.2026',
    )
    expect(markdown.indexOf('- **TOP:**')).toBeLessThan(markdown.indexOf('- **Unterrichtung / Frist'))
    expect(markdown.indexOf('- **Unterrichtung / Frist')).toBeLessThan(markdown.indexOf('- **Verfahren:**'))
    expect(importFromMeetingMarkdown(markdown).meta).toEqual(received)

    const incomplete: MeetingMeta = { ...received, hearingComplete: false }
    const open = exportMarkdown(IST, IST, incomplete)
    expect(open).toContain('unterrichtung_vollstaendig: false\n')
    expect(open).toContain('unvollständig – die Wochenfrist läuft noch nicht')
    expect(open).not.toContain('Frist bis')
    expect(importFromMeetingMarkdown(open).meta).toEqual(incomplete)

    // Ohne Eingang bleiben Frontmatter und Kopf wie bisher; ein ungültiges Datum in einer Datei wird überlesen.
    const plain = exportMarkdown(IST, IST)
    expect(plain).not.toMatch(/unterrichtung|Unterrichtung \/ Frist/)
    expect(importFromMeetingMarkdown(plain).meta).toEqual(META)
    const broken = plain.replace('---\n', '---\nunterrichtung_am: 2026-02-30\n')
    expect(importFromMeetingMarkdown(broken).meta).not.toHaveProperty('hearingReceivedDate')
  })

  it('öffnet eine Vorlage für den neuen Arbeitgeber mit leerem IST und vakanten Stellen samt Vorschlag', () => {
    const soll = updateNode(buildTree([{ id: 'N1', name: '', title: 'Sachbearbeiter/in', grade: 9, location: 'FRA', department: 'Reporting', isInternal: true, managerId: null }]).tree, 'N1', { suggestedOccupants: [SUGGESTION] })
    const markdown = exportToMeetingMarkdown([], soll, analyzeDiff([], soll), { meta: { ...META, transitionMandate: true }, createdAt: '2026-12-05' })

    const imported = importFromMeetingMarkdown(markdown)
    expect(imported.ist).toEqual([])
    expect(imported.soll).toEqual(soll)
    expect(markdown).toContain('- **Neue oder geänderte Vakanzen (Ausschreibung § 93 BetrVG prüfen):** 1')
    expect(markdown).toContain('ist: []')
  })
})

/** Pool ohne die neuen Angaben, wie ihn ältere Dateien kennen. */
function pooledWithoutNewFields(): PlanState {
  return releasePerson({ soll: IST, sollPool: [] }, 'P003', 'VACATE', IST)
}

describe('Beschlüsse des Betriebsrats zu den § 99-Maßnahmen in Datei und Beschlussvorlage', () => {
  const soll = buildSoll()
  const [carla, david] = listConsentCases(IST, soll, analyzeDiff(IST, soll)).map((item) => item.key)
  const exportWith = (decisions: DecisionMap, meta: MeetingMeta = META, tree: OrgTree = soll): string =>
    exportToMeetingMarkdown(IST, tree, analyzeDiff(IST, tree), { meta, createdAt: '2026-12-05', decisions })

  it('lässt ohne Beschlüsse Tabelle, Einzelfälle und Frontmatter unverändert', () => {
    const plain = exportMarkdown(IST, soll)

    expect(exportWith({})).toBe(plain)
    expect(plain).not.toContain('beschluesse')
    expect(plain).not.toContain(CASE_FIELDS.outcome)
    expect(plain).toContain('- **Verweigerungsgrund (§ 99 Abs. 2 Nr. ___ BetrVG):**\n')
    expect(plain).toContain('- **Fristverlängerung / nachgeforderte Unterlagen – Frist bis:** __________\n')
    expect(importFromMeetingMarkdown(plain)).not.toHaveProperty('decisions')
  })

  it('kreuzt Zustimmung an und nennt sie im Einzelfall; der andere Fall bleibt offen', () => {
    const markdown = exportWith({ [carla]: { status: 'approved', note: 'nach Prüfung der Unterlagen' } })

    expect(markdown).toContain(
      '| 1 | **P003** Carla, Sachbearbeiterin | FRA | Höhergruppierung | Grade 9 | Grade 10 | [x] | [ ] | [ ] |',
    )
    expect(markdown).toContain('| 2 | **P004** David, Referent | FRA | Versetzung |')
    expect(markdown).toMatch(/\| Führungskraft: P002 Bernd \(Head of Ordering\); Abteilung: Ordering \| \[ \] \| \[ \] \| \[ \] \|/)
    expect(markdown).toContain('- **Beschluss des Betriebsrats:** Zustimmung erteilt – nach Prüfung der Unterlagen\n')
    // Nur der entschiedene Fall bekommt die Beschlusszeile.
    expect(markdown.match(/\*\*Beschluss des Betriebsrats:\*\*/g)).toHaveLength(1)
  })

  it('trägt bei Verweigerung die Gründe mit Nummer, Wortlaut und Begründung in den Einzelfall ein', () => {
    const markdown = exportWith({
      [david]: { status: 'rejected', reasonNos: [5, 3], note: 'Stelle wurde nicht intern ausgeschrieben' },
    })

    expect(markdown).toContain('| [ ] | [x] | [ ] |')
    expect(markdown).toContain('- **Beschluss des Betriebsrats:** Zustimmung verweigert\n')
    expect(markdown).toContain('- **Verweigerungsgrund (§ 99 Abs. 2 Nr. 3 und 5 BetrVG):** Nr. 3: Besorgnis, dass andere Beschäftigte')
    expect(markdown).toContain('Nr. 5: Unterbliebene, nach § 93 BetrVG erforderliche interne Stellenausschreibung')
    expect(markdown).toContain(' – Begründung: Stelle wurde nicht intern ausgeschrieben\n')
    // Die Gründe stehen aufsteigend, auch wenn sie anders gewählt wurden.
    expect(markdown.indexOf('Nr. 3: Besorgnis')).toBeLessThan(markdown.indexOf('Nr. 5: Unterbliebene'))
  })

  it('trägt bei Vertagung das Fristdatum ein', () => {
    const markdown = exportWith({ [carla]: { status: 'postponed', extensionUntil: '2026-12-18', note: 'Grading-Votum fehlt' } })

    expect(markdown).toContain('Grade 10 | [ ] | [ ] | [x] |')
    expect(markdown).toContain('- **Beschluss des Betriebsrats:** Vertagt (Fristverlängerung bzw. Unterlagen nachgefordert) – Grading-Votum fehlt\n')
    expect(markdown).toContain('- **Fristverlängerung / nachgeforderte Unterlagen – Frist bis:** 18.12.2026\n')
  })

  it('maskiert Sonderzeichen der Anmerkung in der Beschlussvorlage und stellt sie im Frontmatter unverändert her', () => {
    const decisions: DecisionMap = { [carla]: { status: 'approved', note: 'ok | *wichtig* <b>' } }
    const markdown = exportWith(decisions)

    expect(markdown).toContain('Zustimmung erteilt – ok \\| \\*wichtig\\* \\<b\\>')
    expect(importFromMeetingMarkdown(markdown).decisions).toEqual(decisions)
  })

  it('kürzt Leerzeichen am Rand der Anmerkung in Vorlage und Datei', () => {
    const markdown = exportWith({ [carla]: { status: 'approved', note: '  ok  ' } })

    expect(markdown).toContain('- **Beschluss des Betriebsrats:** Zustimmung erteilt – ok\n')
    expect(importFromMeetingMarkdown(markdown).decisions).toEqual({ [carla]: { status: 'approved', note: 'ok' } })
  })

  it('speichert die Beschlüsse im Frontmatter (beschluesse) und stellt sie vollständig wieder her', () => {
    const decisions: DecisionMap = {
      [carla]: { status: 'approved' },
      [david]: { status: 'rejected', reasonNos: [3, 5], note: 'zu Unrecht' },
      'ZUGANG_99|P099|ohne fall': { status: 'postponed', extensionUntil: '2026-12-18' },
    }
    const markdown = exportWith(decisions)

    expect(markdown).toContain('beschluesse:\n')
    expect(markdown).toContain(`schluessel: ${david}`)
    expect(markdown).toContain('status: verweigert')
    expect(markdown).toContain('gruende: [ 3, 5 ]')
    expect(markdown).toContain('frist: 2026-12-18')
    const imported = importFromMeetingMarkdown(markdown)
    expect(imported.decisions).toEqual(decisions)
    expect(imported.soll).toEqual(soll)

    // Beschlüsse zu Fällen, die der Stand nicht kennt, ändern die Tabelle nicht.
    const orphanOnly = exportWith({ 'ZUGANG_99|P099|ohne fall': { status: 'approved' } })
    expect(orphanOnly).not.toContain(CASE_FIELDS.outcome)
    expect(orphanOnly).toContain('Grade 10 | [ ] | [ ] | [ ] |')
  })

  it('schreibt „offen“ nicht in die Datei', () => {
    const markdown = exportWith({ [carla]: { status: 'open' } })
    expect(markdown).not.toContain('beschluesse')
    expect(markdown).not.toContain(CASE_FIELDS.outcome)
  })

  it('weist fehlerhafte Beschlüsse im Frontmatter mit Abschnitt und Eintrag ab', () => {
    const file = (entry: string) => `---\nist: []\nsoll: []\nbeschluesse:\n  - ${entry}\n---\n`

    expect(importFromMeetingMarkdown(file('{ schluessel: K1, status: zugestimmt }')).decisions).toEqual({
      K1: { status: 'approved' },
    })
    expect(() => importFromMeetingMarkdown(file('{ status: zugestimmt }'))).toThrow(
      'Abschnitt „beschluesse“, Eintrag 1: „schluessel“ fehlt.',
    )
    expect(() => importFromMeetingMarkdown(file('{ schluessel: K1, status: offen }'))).toThrow(
      'Eintrag 1: „status“ muss zugestimmt, verweigert oder vertagt sein.',
    )
    expect(() => importFromMeetingMarkdown(file('{ schluessel: K1, status: verweigert, gruende: [7] }'))).toThrow(
      'Verweigerungsgründe müssen Nummern von 1 bis 6 sein.',
    )
    expect(() => importFromMeetingMarkdown(file('{ schluessel: K1, status: vertagt, frist: morgen }'))).toThrow('„frist“ muss ein Datum')
    expect(() => importFromMeetingMarkdown('---\nist: []\nsoll: []\nbeschluesse: 5\n---\n')).toThrow(
      'Im Frontmatter ist „beschluesse“ keine Liste.',
    )
    expect(() =>
      importFromMeetingMarkdown(
        '---\nist: []\nsoll: []\nbeschluesse:\n  - { schluessel: K1, status: zugestimmt }\n  - { schluessel: K1, status: vertagt }\n---\n',
      ),
    ).toThrow('Schlüssel „K1“ ist doppelt vergeben.')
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

  it('liest den Stellenanteil als Zahl und weist ungültige Werte mit Eintrag ab', () => {
    const file = (fte: string, section = 'ist') =>
      `---\n${section}:\n  - { id: A, standort: FRA, titel: Leitung, fte: ${fte} }\n${section === 'ist' ? 'soll: []' : 'ist: []'}\n---\n`
    expect(importFromMeetingMarkdown(file('0.5')).ist[0].fte).toBe(0.5)
    expect(importFromMeetingMarkdown(file('1')).ist[0]).not.toHaveProperty('fte')
    expect(importFromMeetingMarkdown(file('')).ist[0]).not.toHaveProperty('fte')
    for (const invalid of ['0', '1.5', '"0,5"', 'halb']) {
      expect(() => importFromMeetingMarkdown(file(invalid)), invalid).toThrow(
        'Abschnitt „ist“, Eintrag 1: „fte“ muss eine Zahl von 0,1 bis 1,0 sein.',
      )
    }
    expect(() => importFromMeetingMarkdown(file('2', 'soll'))).toThrow('Abschnitt „soll“, Eintrag 1: „fte“ muss')
    expect(() =>
      importFromMeetingMarkdown('---\nist: []\nsoll: []\nsoll_pool:\n  - { name: Anna, fte: 3 }\n---\n'),
    ).toThrow('Abschnitt „soll_pool“, Eintrag 1: „fte“ muss eine Zahl von 0,1 bis 1,0 sein.')
  })

  it('liest das TOM nachsichtig und weist fehlerhafte Einträge mit Nummer ab', () => {
    const file = (tom: string) => `---\nist: []\nsoll: []\ntom:${tom}\n---\n`

    expect(importFromMeetingMarkdown(file('\n  - { id: C1, name: Block, standort: Frankfurt, verbleib_fte: 2.456, stellen: [A, 7, ""] }')).tom).toEqual([
      {
        id: 'C1',
        name: 'Block',
        department: '',
        location: 'FRA',
        targetGrade: null,
        istFte: 0,
        sollKeepFte: 2.46,
        sollTransferFte: 0,
        sollCutFte: 0,
        sollNewFte: 0,
        sourceNodeIds: ['A', '7'],
        rationale: '',
      },
    ])
    expect(importFromMeetingMarkdown('---\nist: []\nsoll: []\ntom:\n---\n').tom).toEqual([])
    expect(() => importFromMeetingMarkdown(file(' 5'))).toThrow('„tom“ keine Liste')
    expect(() => importFromMeetingMarkdown(file('\n  - Block'))).toThrow('Abschnitt „tom“, Eintrag 1: kein gültiger Datensatz.')
    expect(() => importFromMeetingMarkdown(file('\n  - { name: x }'))).toThrow('Abschnitt „tom“, Eintrag 1: „id“ fehlt.')
    expect(() => importFromMeetingMarkdown(file('\n  - { id: A }\n  - { id: A }'))).toThrow('Eintrag 2: Kennung „A“ ist doppelt vergeben.')
    expect(() => importFromMeetingMarkdown(file('\n  - { id: A, abbau_fte: -1 }'))).toThrow('„abbau_fte“ muss eine Zahl von 0 bis 1000000 sein.')
    expect(() => importFromMeetingMarkdown(file('\n  - { id: A, ist_fte: viel }'))).toThrow('„ist_fte“ muss eine Zahl')
    expect(() => importFromMeetingMarkdown(file('\n  - { id: A, grade: hoch }'))).toThrow('„grade“ muss eine Zahl oder leer sein.')
    expect(() => importFromMeetingMarkdown(file('\n  - { id: A, stellen: X }'))).toThrow('„stellen“ muss eine Liste sein.')
  })
})

describe('TOM- und FTE-Bilanz in Datei und Beschlussvorlage', () => {
  const { ist, tom } = SAMPLE_HYBRID_BANK
  const preserved = applyTomToSoll(ist, tom, { mode: 'preserve' })
  const render = (soll: OrgTree, pool: readonly PoolPerson[], capabilities: readonly TomCapability[] = tom) =>
    exportToMeetingMarkdown(ist, soll, analyzeDiff(ist, soll, pool), { meta: META, createdAt: '2026-12-05', tom: capabilities })

  it('speichert das TOM als tom im Frontmatter und stellt es beim Öffnen wieder her', () => {
    const markdown = render(preserved.soll, preserved.sollPool)

    expect(markdown).toContain('tom:\n  - { id: CAP01, name: Steuerung & Führung Zahlungsverkehr, abteilung: Zahlungsverkehr, standort: FRA, grade: 12, ist_fte: 1,')
    const imported = importFromMeetingMarkdown(markdown)
    expect(imported.tom).toEqual(tom)
    expect(imported.soll).toEqual(preserved.soll)
    expect(imported.sollPool).toEqual(preserved.sollPool)
    expect(imported.ist).toEqual(ist)
  })

  it('schreibt ohne TOM weder tom noch Abschnitt, die Nummerierung bleibt wie bisher', () => {
    const markdown = render(ist, [], [])

    expect(markdown).not.toContain('tom:')
    expect(markdown).not.toContain('TOM')
    expect(markdown).toContain('## 7. Organisationsstruktur (SOLL-Zustand)')
    expect(markdown).toContain('## 8. Notizen aus der BR-Sitzung')
    expect(importFromMeetingMarkdown(markdown).tom).toEqual([])
    // Ohne die Option sieht die Vorlage ebenso aus.
    expect(exportToMeetingMarkdown(ist, ist, analyzeDiff(ist, ist), { meta: META, createdAt: '2026-12-05' })).toBe(markdown)
  })

  it('führt den Abschnitt 7 mit Tabelle, Summenzeile und Hinweis zu Sozialplan und Auswahlrichtlinien', () => {
    const markdown = render(preserved.soll, preserved.sollPool)

    expect(markdown).toContain('## 7. TOM- und FTE-Bilanz (Makro-Übersicht §§ 111, 112 BetrVG / § 613a BGB)')
    expect(markdown).toContain(
      '| Funktionsblock | IST-FTE | Verbleib Bank SE | Übergang § 613a | Netto-Abbau | Aufbau | Begründung |\n' +
        '| --- | ---: | ---: | ---: | ---: | ---: | --- |\n' +
        '| Steuerung & Führung Zahlungsverkehr (Zahlungsverkehr, FRA) | 1,0 | 1,0 | 0,0 | 0,0 | 0,0 | Die Gruppenleitung bleibt bestehen. |\n' +
        '| Inlands- & SEPA-Zahlungsverkehr (Zahlungsverkehr, FRA) | 4,0 | 3,0 | 0,0 | 1,0 | 0,0 | Geringeres Transaktionsvolumen nach dem Verkauf des Kreditgeschäfts. |\n' +
        '| Kredit- & Darlehensabwicklung ZV (Zahlungsverkehr, FRA) | 3,0 | 0,0 | 2,0 | 1,0 | 0,0 | 2,0 FTE gehen im Betriebsübergang (§ 613a BGB) an die Käufer-Gesellschaft (NewCo) über; 1,0 FTE Synergieeffekt. |\n' +
        '| Auslands-ZV & SWIFT (Zahlungsverkehr, FRA) | 2,0 | 2,0 | 0,0 | 0,0 | 0,0 | Kernfunktion der verbleibenden Bank. |\n' +
        '| **Summe** | **10,0** | **6,0** | **2,0** | **2,0** | **0,0** |  |',
    )
    expect(markdown).toContain(
      '> **Betriebsänderung / Sozialplan prüfen (§§ 111, 112 BetrVG, § 95 Auswahlrichtlinien):** Den 10,0 IST-FTE stehen ' +
        'nur 6,0 Verbleib-FTE in Bank SE gegenüber (2,0 Abbau, 2,0 Übergang § 613a). Ein erzwungenes Bewerbungsverfahren ' +
        'ersetzt keine Sozialauswahl (§ 1 Abs. 3 KSchG).',
    )
    expect(markdown).toContain('Auswahlrichtlinien (§ 95 BetrVG) und bei Kündigungen die Sozialauswahl (§ 1 Abs. 3 KSchG)')
    // Der Abschnitt folgt auf die Bank-Governance; Organigramm und Notizen rücken auf 8 und 9.
    const positions = [
      '## 6. Prüfung interne Bank-Governance',
      '## 7. TOM- und FTE-Bilanz',
      '## 8. Organisationsstruktur (SOLL-Zustand)',
      '## 9. Notizen aus der BR-Sitzung',
    ].map((title) => markdown.indexOf(title))
    expect(positions.every((position) => position > 0)).toBe(true)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    expect(markdown).not.toContain('## 7. Organisationsstruktur')
  })

  it('nennt die Bilanz in der Management Summary und lässt den Hinweis ohne Anlass weg', () => {
    expect(render(preserved.soll, preserved.sollPool)).toContain(
      '- **TOM- und FTE-Bilanz (Makro-Übersicht):** IST 10,0 FTE → Verbleib Bank SE 6,0, Übergang § 613a 2,0, Abbau 2,0 – siehe Abschnitt 7',
    )

    // Alles bleibt, dazu ein Aufbau: kein Sozialplan-Anlass, aber der Aufbau steht in der Summary.
    const growth = tom.map((capability) => ({ ...capability, sollKeepFte: capability.istFte, sollTransferFte: 0, sollCutFte: 0 }))
    const markdown = render(ist, [], [{ ...growth[0], sollNewFte: 1.5 }, ...growth.slice(1)])
    expect(markdown).toContain('IST 10,0 FTE → Verbleib Bank SE 10,0, Übergang § 613a 0,0, Abbau 0,0, Aufbau 1,5 – siehe Abschnitt 7')
    expect(markdown).not.toContain('Betriebsänderung / Sozialplan prüfen')
    expect(markdown).not.toContain('Nicht vollständig zugeordnet')
  })

  it('weist Funktionsblöcke mit unstimmiger Summe aus', () => {
    const open = tom.map((capability) => (capability.id === 'CAP02' ? { ...capability, sollCutFte: 0 } : capability))
    const markdown = render(ist, [], open)
    expect(markdown).toContain(
      '**Nicht vollständig zugeordnet (Verbleib, Übergang und Abbau entsprechen nicht dem IST-FTE):** Inlands- & SEPA-Zahlungsverkehr\n',
    )
    expect(markdown).toContain('Noch keinem Ziel zugeordnet: 1,0 FTE.')
  })

  it('maskiert Sonderzeichen in Funktionsblöcken und Begründung und übersteht sie im Frontmatter', () => {
    const tricky: TomCapability = {
      ...tom[1],
      name: 'Zahlungen | *SEPA* [alt] <b>',
      rationale: 'Zeile 1\nZeile 2: "Zitat" & Co.',
    }
    const markdown = render(ist, [], [tricky])
    expect(markdown).toContain('| Zahlungen \\| \\*SEPA\\* \\[alt\\] \\<b\\> (Zahlungsverkehr, FRA) | 4,0 |')
    expect(markdown).toContain('Zeile 1 Zeile 2: "Zitat" & Co. |')
    expect(importFromMeetingMarkdown(markdown).tom).toEqual([tricky])
  })

  it('zählt Personen mit vorgesehenem Übergang im Pool, aber nicht als Verbleibsanfrage', () => {
    const markdown = render(preserved.soll, preserved.sollPool)

    expect(markdown).toContain(
      '- **Mitarbeiter-Pool (ohne Stelle / Verbleib ungeklärt):** 4 Personen ohne Planstelle, Verbleib ungeklärt ' +
        '(davon 2 Personen mit vorgesehenem Übergang nach § 613a BGB) – siehe Abschnitt 5',
    )
    expect(markdown).toContain(
      '- **Personalabbau: Verbleibsanfragen (Orientierungswert § 111 BetrVG):** 2 Verbleibsanfragen von 30 – Orientierungswert nicht erreicht',
    )
    // Alle vier stehen im Pool, aber nur Jan und Nina erhalten das Ankreuzfeld „Verbleibsanfrage gestellt“.
    expect(markdown.match(/ – Mitarbeiter-Pool \(bisher /g)).toHaveLength(4)
    expect(markdown).toContain('- **Jan Klein \\[b20005\\]** – Mitarbeiter-Pool (bisher ZV05 ')
    expect(markdown.match(/\[ \] Verbleibsanfrage gestellt/g)).toHaveLength(2)
    expect(markdown).toContain('Übergang an die Käufer-Gesellschaft laut SOLL-TOM (§ 613a BGB), Funktionsblock „Kredit- & Darlehensabwicklung ZV“.')
    expect(markdown).toContain('Ein Übergang ist kein Personalabbau')
    expect(markdown).toContain('Netto-Abbau laut SOLL-TOM, Funktionsblock „Inlands- & SEPA-Zahlungsverkehr“')
  })
})

describe('Mehrere Besetzungen je Stelle (n:1) in Datei und Beschlussvorlage', () => {
  const HEADER = 'ID;Name;Personalnummer;Titel;Standort;Grade;Teilzeitquote;Manager-ID'
  const parse = (lines: string[]): OrgTree => {
    const result = parseQuickInput([HEADER, ...lines].join('\n'))
    expect(result.issues).toEqual([])
    return result.tree
  }
  const SHARED = parse([
    'P001;Anna;b1;Bereichsleitung;FRA;14;100%;',
    'P003;Laura Hoffmann;b20004;Sachbearbeitung;FRA;9;60%;P001',
    'P003;Jonas Richter;b20011;Sachbearbeitung;FRA;9;40%;P001',
    'P004;Carla;b4;Sachbearbeitung;FRA;9;100%;P001',
  ])
  const node = (tree: OrgTree, id: string) => flattenTree(tree).find((candidate) => candidate.id === id)!

  it('speichert mehrere Besetzungen unter besetzungen und stellt sie 1:1 wieder her', () => {
    const soll = updateNode(SHARED, 'P004', { grade: 10 })
    const markdown = exportMarkdown(SHARED, soll)

    expect(markdown).toContain('besetzungen:')
    expect(markdown).toContain('personalnummer: b20011')
    const imported = importFromMeetingMarkdown(markdown)
    expect(imported.ist).toEqual(SHARED)
    expect(imported.soll).toEqual(soll)
    expect(node(imported.soll, 'P003').occupants).toEqual([
      { name: 'Laura Hoffmann', personnelNumber: 'b20004', fte: 0.6, isInternal: true },
      { name: 'Jonas Richter', personnelNumber: 'b20011', fte: 0.4, isInternal: true },
    ])
  })

  it('behält bei einer Person das kompakte Format; die Kapazität steht nur, wenn sie vom Anteil abweicht', () => {
    // 60 % auf einer 1,0-Stelle: Kapazität 1,0 wird gespeichert; Vollzeit und alte Teilzeitstellen schreiben nichts Neues.
    const partial = updateNode(SHARED, 'P004', { fte: 0.6, positionCapacity: 1 })
    const markdown = exportMarkdown(partial, partial)
    expect(markdown).toContain('kapazitaet: 1')
    expect(importFromMeetingMarkdown(markdown).soll).toEqual(partial)

    const halfTime = updateNode(SHARED, 'P004', { fte: 0.5 })
    expect(exportMarkdown(halfTime, halfTime)).not.toContain('kapazitaet')
    const single = updateNode(SHARED, 'P003', { occupants: [{ name: 'Jonas Richter', personnelNumber: 'b20011', fte: 1, isInternal: true }] })
    expect(exportMarkdown(single, single)).not.toContain('besetzungen')
    // Ältere Dateien ohne diese Felder bleiben unverändert.
    expect(exportMarkdown(IST, buildSoll())).not.toMatch(/besetzungen|kapazitaet/)
  })

  it('liest Besetzungen und Kapazität nachsichtig und weist fehlerhafte mit Eintrag ab', () => {
    const file = (extra: string) => `---\nist: []\nsoll:\n  - { id: A, standort: FRA, titel: Leitung, ${extra} }\n---\n`
    const read = (extra: string) => importFromMeetingMarkdown(file(extra)).soll[0]

    expect(read('besetzungen: [{ name: Anna, fte: 0.6 }, { name: Berta, personalnummer: " b2 ", fte: 0.4, intern: false }]').occupants).toEqual([
      { name: 'Anna', fte: 0.6, isInternal: true },
      { name: 'Berta', personnelNumber: 'b2', fte: 0.4, isInternal: false },
    ])
    // Ohne Anteil gilt 1,0; genau eine Besetzung steht danach wieder kompakt am Knoten.
    expect(read('besetzungen: [{ name: Anna }]')).toMatchObject({ name: 'Anna' })
    expect(read('besetzungen: [{ name: Anna }]')).not.toHaveProperty('occupants')
    expect(read('fte: 0.6, kapazitaet: 1, name: Anna')).toMatchObject({ fte: 0.6, positionCapacity: 1 })

    expect(() => read('besetzungen: x')).toThrow('Abschnitt „soll“, Eintrag 1: „besetzungen“ muss eine Liste sein.')
    expect(() => read('besetzungen: [x]')).toThrow('Abschnitt „soll“, Eintrag 1, Besetzung 1: kein gültiger Datensatz.')
    expect(() => read('besetzungen: [{ fte: 0.5 }]')).toThrow('Besetzung 1: Name oder Personalnummer fehlt.')
    expect(() => read('besetzungen: [{ name: Anna }, { name: vakant }]')).toThrow('Besetzung 2: Name oder Personalnummer fehlt.')
    expect(() => read('besetzungen: [{ name: Anna, fte: 1.4 }]')).toThrow('Besetzung 1: „fte“ muss eine Zahl von 0,1 bis 1,0 sein.')
    expect(() => read('kapazitaet: 2')).toThrow('Abschnitt „soll“, Eintrag 1: „kapazitaet“ muss eine Zahl von 0,1 bis 1,0 sein.')
    expect(() => read('besetzungen: [{ name: Anna, personalnummer: b1 }, { name: Berta, personalnummer: B1 }]')).toThrow(
      'steht mehrfach auf derselben Stelle',
    )
  })

  it('unterscheidet bei einer geteilten Stelle (n:1) die Beschlüsse je Person', () => {
    const shared = updateNode(SHARED, 'P003', { grade: 10 })
    const cases = listConsentCases(SHARED, shared, analyzeDiff(SHARED, shared))
    expect(cases.map((item) => item.key)).toEqual([
      'HOEHERGRUPPIERUNG|P003|laura hoffmann',
      'HOEHERGRUPPIERUNG|P003|jonas richter',
    ])

    const markdown = exportToMeetingMarkdown(SHARED, shared, analyzeDiff(SHARED, shared), {
      meta: META,
      createdAt: '2026-12-05',
      decisions: { [cases[1].key]: { status: 'approved' } },
    })
    expect(markdown).toMatch(/\| 1 \| .*Laura Hoffmann.* \| \[ \] \| \[ \] \| \[ \] \|/)
    expect(markdown).toMatch(/\| 2 \| .*Jonas Richter.* \| \[x\] \| \[ \] \| \[ \] \|/)
  })

  it('zeigt im Organigramm der Vorlage die Anteile und die Teilvakanz', () => {
    const soll = updateNode(SHARED, 'P004', { fte: 0.6, positionCapacity: 1 })
    const markdown = exportMarkdown(SHARED, soll)

    expect(markdown).toContain('P003 [FRA][INT][G9] Sachbearbeitung – Laura Hoffmann 60 % / Jonas Richter 40 %')
    expect(markdown).toContain('P004 [FRA][INT][G9] Sachbearbeitung – Carla 60 % · TEILVAKANZ 40 %')
    // Eine Person in Vollzeit bleibt wie bisher nur der Name.
    expect(markdown).toContain('P001 [FRA][INT][G14] Bereichsleitung – Anna')
  })

  it('weist eine Teilvakanz in Abschnitt 3 aus', () => {
    const soll = updateNode(SHARED, 'P003', { occupants: [{ name: 'Jonas Richter', personnelNumber: 'b20011', fte: 0.4, isInternal: true }] })
    const markdown = exportMarkdown(SHARED, soll)

    expect(markdown).toContain(
      'Freier Stellenanteil von 60 % (0,6 FTE) auf der weiterhin besetzten Stelle (frei geworden durch den Weggang von Laura Hoffmann)',
    )
    expect(markdown).toContain('Jonas Richter 40 % · TEILVAKANZ 60 %')
  })

  it('führt eine Maßnahme an einer geteilten Stelle je Person auf', () => {
    const markdown = exportMarkdown(SHARED, moveNode(SHARED, 'P003', 'P004'))

    expect(markdown).toContain('| 1 | **P003** Laura Hoffmann, Sachbearbeitung | FRA | Versetzung |')
    expect(markdown).toContain('| 2 | **P003** Jonas Richter, Sachbearbeitung | FRA | Versetzung |')
    expect(markdown).toContain('### Fall 2: P003 Jonas Richter (Sachbearbeitung)')
    // Im Organigramm steht der gemeinsame Hinweis nur einmal.
    expect(markdown).toContain('Laura Hoffmann 60 % / Jonas Richter 40 % (NEUE FÜHRUNGSKRAFT)')
  })

  describe('TOM mit Köpfen', () => {
    const ORG = parseQuickInput(
      [
        'ID;Name;Titel;Standort;Grade;Abteilung;Manager-ID;Personalnummer;FTE',
        'L1;Lena;Gruppenleitung;FRA;12;Kredit;;p1;',
        'A1;Anton;Sachbearbeiter Zinsen;FRA;9;;L1;p2;',
        'A2;Laura Hoffmann;Sachbearbeiter Zinsen;FRA;9;;L1;p4;60%',
        'A2;Jonas Richter;Sachbearbeiter Zinsen;FRA;9;;L1;p5;40%',
      ].join('\n'),
    ).tree
    const capabilities = reverseEngineerTom(ORG).map((capability) =>
      capability.name === 'Zinsen' ? { ...capability, sollKeepFte: 1, sollCutFte: 1 } : capability,
    )
    const applied = applyTomToSoll(ORG, capabilities, { mode: 'preserve' })
    const render = () =>
      exportToMeetingMarkdown(ORG, applied.soll, analyzeDiff(ORG, applied.soll, applied.sollPool), {
        meta: META,
        createdAt: '2026-12-05',
        tom: capabilities,
      })

    it('nennt in der IST-Spalte die Köpfe neben den FTE, wenn sie abweichen', () => {
      const markdown = render()
      expect(markdown).toContain('| Zinsen (Kredit, FRA) | 2,0 (3 Köpfe) | 1,0 | 0,0 | 1,0 | 0,0 |')
      // Die Führungsstelle mit einer Person bleibt ohne Zusatz; die Summe weist alle Köpfe aus.
      expect(markdown).toContain('| Steuerung & Führung Kredit (Kredit, FRA) | 1,0 | 1,0 |')
      expect(markdown).toContain('| **Summe** | **3,0 (4 Köpfe)** |')
      expect(markdown).toContain('IST 3,0 FTE (4 Köpfe) → Verbleib Bank SE 2,0, Übergang § 613a 0,0, Abbau 1,0')
    })

    it('weist im Sozialplan-Hinweis die betroffenen Köpfe aus', () => {
      expect(render()).toContain(
        'Wegen Teilzeit sind mehr Köpfe als FTE betroffen: 2 Personen im Abbau (1,0 FTE). ' +
          'Das Arbeitsrecht zählt Köpfe, nicht FTE (§ 111 BetrVG, § 17 KSchG).',
      )
    })

    it('stellt das TOM und die geteilte Stelle beim Öffnen unverändert wieder her', () => {
      const imported = importFromMeetingMarkdown(render())
      expect(imported.ist).toEqual(ORG)
      expect(imported.tom).toEqual(capabilities)
      expect(imported.sollPool).toEqual(applied.sollPool)
    })
  })
})

describe('TSA, Mindestbedarf, Stichtag und Vermerke zum Übergangsmandat im Frontmatter', () => {
  const BLOCK: TomCapability = {
    id: 'CAP01',
    name: 'IT-Betrieb',
    department: 'IT/Infrastruktur',
    location: 'FRA',
    targetGrade: 10,
    istFte: 4,
    sollKeepFte: 1,
    sollTransferFte: 1,
    sollCutFte: 0,
    sollNewFte: 0,
    tsaFte: 2,
    tsaDurationMonths: 24,
    operationalDemandFte: 3,
    sourceNodeIds: ['P003'],
    rationale: 'Betrieb für die Käufer-Niederlassung bis zur Migration',
  }
  const { tsaFte: _tsa, tsaDurationMonths: _months, operationalDemandFte: _demand, ...WITHOUT_TSA } = BLOCK
  const PLAIN: TomCapability = { ...WITHOUT_TSA, id: 'CAP02', name: 'Reporting', sourceNodeIds: ['P004'] }
  const render = (capabilities: readonly TomCapability[], meta: MeetingMeta = META) =>
    exportToMeetingMarkdown(IST, IST, analyzeDiff(IST, IST), { meta, createdAt: '2026-12-05', tom: capabilities })

  it('schreibt TSA, Laufzeit und Mindestbedarf als tsa_fte, tsa_laufzeit_monate und mindestbedarf_fte und stellt sie wieder her', () => {
    const demandZero: TomCapability = { ...PLAIN, id: 'CAP03', name: 'Recht', operationalDemandFte: 0 }
    const capabilities = [BLOCK, PLAIN, demandZero]
    const markdown = render(capabilities)

    expect(markdown).toContain(
      'verbleib_fte: 1, tsa_fte: 2, tsa_laufzeit_monate: 24, uebergang_fte: 1, abbau_fte: 0, aufbau_fte: 0, mindestbedarf_fte: 3,',
    )
    // Ein erfasster Mindestbedarf von 0 bleibt erhalten, ein Block ohne die Angaben bekommt keinen der Schlüssel.
    const lines = markdown.split('\n')
    expect(lines.find((line) => line.includes('id: CAP02'))).not.toMatch(/tsa_|mindestbedarf/)
    expect(lines.find((line) => line.includes('id: CAP03'))).toContain('aufbau_fte: 0, mindestbedarf_fte: 0,')
    const imported = importFromMeetingMarkdown(markdown).tom
    expect(imported).toEqual(capabilities)
    expect(imported[1]).not.toHaveProperty('operationalDemandFte')
  })

  it('lässt das Frontmatter ohne diese Angaben unverändert', () => {
    const markdown = render([PLAIN])

    expect(markdown).not.toMatch(/tsa_|mindestbedarf|stichtag|wahlvorstand_bestellt|mandat_verlaengert/)
    expect(markdown).toContain('format_version: 1\n')
    expect(Object.keys(importFromMeetingMarkdown(markdown).tom[0]).filter((key) => /tsa|operational/i.test(key))).toEqual([])
    expect(importFromMeetingMarkdown(markdown).meta).toEqual(META)
  })

  it('schreibt Stichtag, Wahlvorstand bestellt und Übergangsmandat verlängert nur, wenn sie gesetzt sind, und liest sie zurück', () => {
    const meta: MeetingMeta = { ...META, transferDate: '2027-01-01', electionCommitteeAppointed: true, mandateExtended: true }
    const markdown = render([PLAIN], meta)

    expect(markdown).toContain('stichtag: 2027-01-01\nwahlvorstand_bestellt: true\nmandat_verlaengert: true\ndatum: 2026-12-05\nformat_version: 1\n')
    expect(importFromMeetingMarkdown(markdown).meta).toEqual(meta)

    const onlyDate = render([PLAIN], { ...META, transferDate: '2027-01-31', electionCommitteeAppointed: false })
    expect(onlyDate).toContain('stichtag: 2027-01-31\n')
    expect(onlyDate).not.toMatch(/wahlvorstand_bestellt|mandat_verlaengert/)
    expect(importFromMeetingMarkdown(onlyDate).meta).toEqual({ ...META, transferDate: '2027-01-31' })

    // Ein ungültiges Datum und Angaben, die kein true sind, werden überlesen.
    const broken = render([PLAIN]).replace('---\n', '---\nstichtag: 2026-02-30\nwahlvorstand_bestellt: ja\nmandat_verlaengert: false\n')
    expect(importFromMeetingMarkdown(broken).meta).toEqual(META)
    expect(render([PLAIN], { ...META, transferDate: 'bald' })).not.toContain('stichtag')
  })

  it('liest die neuen Schlüssel nachsichtig und weist ungültige Werte mit Abschnitt und Eintrag ab', () => {
    const block = (fields: string) =>
      importFromMeetingMarkdown(`---\nist: []\nsoll: []\ntom:\n  - { id: C1, ${fields} }\n---\n`).tom[0]

    expect(block('tsa_fte: 2.456, tsa_laufzeit_monate: 12, mindestbedarf_fte: 0')).toMatchObject({
      tsaFte: 2.46,
      tsaDurationMonths: 12,
      operationalDemandFte: 0,
    })
    expect(block('tsa_fte: 0')).not.toHaveProperty('tsaFte')
    expect(block('name: x')).not.toHaveProperty('operationalDemandFte')
    expect(() => block('tsa_fte: viel')).toThrow('Abschnitt „tom“, Eintrag 1: „tsa_fte“ muss eine Zahl von 0 bis 1000000 sein.')
    expect(() => block('mindestbedarf_fte: -1')).toThrow('„mindestbedarf_fte“ muss eine Zahl von 0 bis 1000000 sein.')
    for (const months of ['0', '2.5', 'abc', '1201', '"12"']) {
      expect(() => block(`tsa_laufzeit_monate: ${months}`), months).toThrow(
        'Eintrag 1: „tsa_laufzeit_monate“ muss eine ganze Zahl von 1 bis 1200 sein (Monate).',
      )
    }
  })
})

describe('Restrukturierungs-Cockpit und TSA in der Beschlussvorlage', () => {
  const bank = bankEntity()
  const diff = analyzeDiff(bank.ist, bank.soll, bank.sollPool)
  const cockpit = assembleCockpitData(cockpitInput('bank'))
  /** Zusatz zur Einleitung des Abschnitts 6, nur in der Vorlage der Käufer-Niederlassung */
  const GOVERNANCE_NOTE =
    'Hinweis zur Käufer-Niederlassung: Die Prüfung beruht auf der bankinternen Kompetenzordnung der Bank SE und dient hier nur ' +
    'zur Orientierung; für die Käufer-Niederlassung gilt sie nur, soweit der Erwerber dieselben Regeln anwendet.'
  const render = (options: { cockpit?: CockpitDocumentData; tom?: readonly TomCapability[] } = {}) =>
    exportToMeetingMarkdown(bank.ist, bank.soll, diff, { meta: META, createdAt: '2027-02-09', tom: bank.tom, ...options })
  const headings = (markdown: string) => [...markdown.matchAll(/^## (.+)$/gm)].map((match) => match[1])
  const frontmatter = (markdown: string) => markdown.slice(0, markdown.indexOf('\n---\n', 4))

  it('lässt die Vorlage ohne Cockpit, ohne Anlass und bei Daten ohne die neuen Angaben Zeichen für Zeichen unverändert', () => {
    const plain = plainInput('bank')
    const options = { meta: META, createdAt: '2027-02-09', tom: plain.bank.tom }
    const plainDiff = analyzeDiff(plain.bank.ist, plain.bank.soll, plain.bank.sollPool)
    const without = exportToMeetingMarkdown(plain.bank.ist, plain.bank.soll, plainDiff, options)

    const bankData = assembleCockpitData(plainInput('bank'))
    expect(exportToMeetingMarkdown(plain.bank.ist, plain.bank.soll, plainDiff, { ...options, cockpit: bankData })).toBe(without)
    // Für die Käufer-Niederlassung ändern sich ohne Anlass nur der Hinweis in Abschnitt 6 (siehe unten) und Überschrift und
    // Einleitung des Pools im Übergang („Übergang ohne Stelle“ statt „Pool 2“), nicht der Rest.
    const buyerData = assembleCockpitData(plainInput('buyer'))
    const buyerMarkdown = exportToMeetingMarkdown(plain.bank.ist, plain.bank.soll, plainDiff, { ...options, cockpit: buyerData })
    expect(buyerMarkdown).toContain(`### ${DOCUMENT_TEXT.acquirerPoolTitle}\n\n${DOCUMENT_TEXT.acquirerPoolIntro}\n`)
    expect(
      buyerMarkdown
        .replace(` ${GOVERNANCE_NOTE}`, '')
        .replace(DOCUMENT_TEXT.acquirerPoolTitle, DOCUMENT_TEXT.transferPoolTitle)
        .replace(DOCUMENT_TEXT.acquirerPoolIntro, DOCUMENT_TEXT.transferPoolIntro),
    ).toBe(without)
    expect(without).not.toContain('Bilanzen & TSA-Restrukturierung')
    expect(without).not.toContain('TSA')
    expect(headings(without).slice(-3)).toEqual([
      '7. TOM- und FTE-Bilanz (Makro-Übersicht §§ 111, 112 BetrVG / § 613a BGB)',
      '8. Organisationsstruktur (SOLL-Zustand)',
      '9. Notizen aus der BR-Sitzung',
    ])
  })

  it('führt den Abschnitt hinter dem TOM-Abschnitt; Organigramm und Notizen rücken auf 9 und 10', () => {
    const titles = sectionTitles(true, true)

    expect(headings(render({ cockpit }))).toEqual([
      SECTION_TITLES.summary,
      SECTION_TITLES.consent,
      SECTION_TITLES.vacancies,
      SECTION_TITLES.spans,
      SECTION_TITLES.hints,
      SECTION_TITLES.governance,
      titles.tom,
      '8. Bilanzen & TSA-Restrukturierung (§ 613a BGB, § 21a BetrVG, 36M-TSA)',
      '9. Organisationsstruktur (SOLL-Zustand)',
      '10. Notizen aus der BR-Sitzung',
    ])
    // Ohne TOM folgt er auf Abschnitt 6.
    expect(headings(render({ cockpit, tom: [] })).slice(-3)).toEqual([
      '7. Bilanzen & TSA-Restrukturierung (§ 613a BGB, § 21a BetrVG, 36M-TSA)',
      '8. Organisationsstruktur (SOLL-Zustand)',
      '9. Notizen aus der BR-Sitzung',
    ])
  })

  it('schreibt die vorgeschriebenen Wortlaute unverändert in Warnkästen und Tabellen, die Voraussetzungen zum Ankreuzen', () => {
    const markdown = render({ cockpit })

    expect(markdown).toContain(
      '> ⚠ Prozessrisiko / Überlastungsgefahr (§ 87 Abs. 1 Nr. 7 BetrVG): In Funktion Kreditabwicklung fehlen 2,0 FTE zur operativen Mindestabdeckung.',
    )
    expect(markdown).toContain(
      '> TSA-Auslaufwarnung: Nach 24 Monaten entfällt der TSA-Bedarf von 2,0 FTE in IT/Infrastruktur; nach 36 Monaten entfällt ' +
        'der TSA-Bedarf von 1,0 FTE in Kreditgeschäft. Frühzeitige Qualifizierungs- und Re-Allokationsvereinbarung im Sozialplan (§ 112 BetrVG) verhandeln!',
    )
    expect(markdown).toContain(
      '| Zustand | Köpfe | FTE |\n| --- | ---: | ---: |\n| Verbleib Bank SE | 4 | 4,0 |\n',
    )
    expect(markdown).toContain('| **IST-Köpfe Bank SE** | **11** | **11,0** |')
    expect(markdown).toContain('- **Stichtag (Day 1):** 01.01.2027\n')
    expect(markdown).toContain('\n- [ ] Der abgespaltene Betriebsteil erfüllt § 1 Abs. 1 Satz 1 BetrVG')
    // Mehrere Aussagen eines Warnkastens stehen in einem Zitatblock
    expect(markdown).toContain('operativen Mindestabdeckung.\n>\n> ⚠ Prozessrisiko nach TSA-Ende (§ 87 Abs. 1 Nr. 7 BetrVG)')
    expect(markdown).toContain(
      '- **Restrukturierungs-Cockpit (Bilanzen, TSA, Übergangsmandat):** Personenbilanz mit Abweichung (1 verlorener Kopf); ' +
        'TSA 3,0 FTE bis Monat 36; 1 Funktion unter dem Mindestbedarf; Szenarien weichen in 2 von 2 Funktionsblöcken ab; ' +
        'Perimeter-Triage: 2 Einheiten triagiert; Übergangsmandat: noch 142 Tage (bis 01.07.2027) – siehe Abschnitt 8',
    )
  })

  it('verändert weder Frontmatter noch Wiederherstellung: Der Abschnitt steht nur in der Vorlage', () => {
    const withCockpit = render({ cockpit })
    const without = render()

    expect(frontmatter(withCockpit)).toBe(frontmatter(without))
    const imported = importFromMeetingMarkdown(withCockpit)
    expect(imported.ist).toEqual(bank.ist)
    expect(imported.soll).toEqual(bank.soll)
    expect(imported.tom).toEqual(bank.tom)
    expect(imported.meta).toEqual(META)
    expect(withCockpit).not.toBe(without)
  })

  it('maskiert Sonderzeichen in Namen von Szenarien und Funktionsblöcken, sodass die Tabellen heil bleiben', () => {
    const [management, council] = scenarioList()
    const tricky = bank.tom.map((capability, index) => (index === 0 ? { ...capability, name: 'Zahlungen | *SEPA* [alt]' } : capability))
    const markdown = render({
      tom: tricky,
      cockpit: assembleCockpitData(
        cockpitInput('bank', {
          bank: bankEntity(tricky),
          scenarios: [{ ...management, tom: tricky }, { ...council, name: 'Plan | B *neu*', tom: tricky }],
        }),
      ),
    })

    expect(markdown).toContain('| Kennzahl | A: Management-Plan | B: Plan \\| B \\*neu\\* | Differenz B − A |')
    expect(markdown).toContain('| Zahlungen \\| \\*SEPA\\* \\[alt\\] (IT/Infrastruktur) | 5,0 |')
    expect(markdown).not.toContain('| B *neu*')
  })

  it('bildet für die Käufer-Niederlassung deren Abschnitt: Aufbau, Ausschreibung nach § 93 BetrVG und Besitzstand', () => {
    const { buyer } = cockpitInput('buyer')
    const markdown = exportToMeetingMarkdown(buyer!.ist, buyer!.soll, analyzeDiff(buyer!.ist, buyer!.soll), {
      meta: META,
      createdAt: '2027-02-09',
      tom: buyer!.tom,
      cockpit: assembleCockpitData(cockpitInput('buyer')),
    })

    expect(headings(markdown)).toContain(
      '8. Übergangsmandat und Aufbau der Käufer-Niederlassung (§ 21a BetrVG, § 93 BetrVG, § 613a BGB)',
    )
    expect(markdown).toContain('| Day 1 | 4 | 4,0 | 3 Köpfe auf Stellen, 1 Besetzungsvorschlag |')
    expect(markdown).toContain(
      '> Aufforderung zur internen Stellenausschreibung gem. § 93 BetrVG für 1 neu geschaffene Planstelle bei der Käufer-Niederlassung vor externer Besetzung.',
    )
    expect(markdown).toContain(
      '> ⚠ Besitzstandsverletzung gem. § 613a Abs. 1 BGB: Die vorgesehene Eingruppierung bei der Käufer-Niederlassung unterschreitet die bisherigen Arbeitsvertragsbedingungen.',
    )
    expect(markdown).toContain('| Olaf Muster \\[b012\\] | K03 | B03 | Eingruppierung G9 → G8 | Warnung |')
  })

  it('führt mit TSA-Kapazität im TOM die Spalte „TSA-FTE“, die TSA-Aussagen im Hinweis und die ergänzte Einleitung', () => {
    const markdown = render()

    expect(markdown).toContain(
      '| Funktionsblock | IST-FTE | Verbleib Bank SE | TSA-FTE | Übergang § 613a | Netto-Abbau | Aufbau | Begründung |\n' +
        '| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |\n' +
        '| IT-Betrieb (IT/Infrastruktur, FRA) | 6,0 | 2,0 | 2,0 | 1,0 | 1,0 | 0,0 |  |\n' +
        '| Kreditabwicklung (Kreditgeschäft, FRA) | 5,0 | 1,0 | 1,0 | 2,0 | 1,0 | 0,0 |  |\n' +
        '| **Summe** | **11,0** | **3,0** | **3,0** | **3,0** | **2,0** | **0,0** |  |',
    )
    expect(markdown).toContain(
      '- **TOM- und FTE-Bilanz (Makro-Übersicht):** IST 11,0 FTE → Verbleib Bank SE 3,0, TSA-FTE 3,0, Übergang § 613a 3,0, Abbau 2,0 – siehe Abschnitt 7',
    )
    expect(markdown).toContain(
      'Von den Verbleib-FTE sind 3,0 FTE nur befristet für das TSA gebunden; danach entfällt der Bedarf (Stranded Capacity).',
    )
    expect(markdown).toContain('für das TSA (Übergangsdienstleistungsvertrag) befristet gebunden, im Betriebsübergang')

    const open = bank.tom.map((capability) => (capability.id === 'CAP01' ? { ...capability, sollCutFte: 0 } : capability))
    expect(render({ tom: open })).toContain(
      '**Nicht vollständig zugeordnet (Verbleib, TSA-FTE, Übergang und Abbau entsprechen nicht dem IST-FTE):** IT-Betrieb\n',
    )
  })

  describe('Hinweis zur Käufer-Niederlassung in Abschnitt 6', () => {
    const soll = buildSoll()
    const renderIst = (data?: CockpitDocumentData, tree: OrgTree = soll) =>
      exportToMeetingMarkdown(IST, tree, analyzeDiff(IST, tree), { meta: META, createdAt: '2026-12-05', cockpit: data })
    /** Abschnitt 6 von seiner Überschrift bis zur nächsten */
    const governance = (markdown: string) => {
      const start = markdown.indexOf('## 6. Prüfung interne Bank-Governance')
      return markdown.slice(start, markdown.indexOf('\n## ', start)).trimEnd()
    }

    it('hängt den Hinweis im selben kursiven Absatz hinter die Einleitung, genau einmal und nur in der Vorlage der Käufer-Niederlassung', () => {
      const markdown = renderIst(assembleCockpitData(cockpitInput('buyer')))

      expect(governance(markdown)).toContain(`*${DOCUMENT_TEXT.governanceIntro} ${GOVERNANCE_NOTE}*\n\n- **Hinweis:** `)
      expect(markdown.split(GOVERNANCE_NOTE)).toHaveLength(2)
    })

    it('lässt Abschnitt 6 für die Bank SE und ohne Cockpit-Daten unverändert', () => {
      const without = renderIst()
      const bankRole = renderIst(assembleCockpitData(cockpitInput('bank')))

      expect(governance(without)).toContain(`*${DOCUMENT_TEXT.governanceIntro}*\n\n- **Hinweis:** `)
      expect(governance(bankRole)).toBe(governance(without))
      for (const markdown of [without, bankRole]) expect(markdown).not.toContain('Hinweis zur Käufer-Niederlassung')
    })

    it('richtet sich nach der Rolle der Cockpit-Daten, nicht nach dem Inhalt des Abschnitts; ohne Befunde gibt es keine Einleitung und keinen Hinweis', () => {
      // Käufer-Niederlassung ohne Anlass für den Cockpit-Abschnitt: kein Abschnitt, aber der Hinweis; sonst ändert sich nichts.
      const noSection = renderIst(assembleCockpitData(plainInput('buyer')))
      expect(noSection).not.toContain('Übergangsmandat und Aufbau der Käufer-Niederlassung')
      expect(governance(noSection)).toContain(GOVERNANCE_NOTE)
      expect(noSection.replace(` ${GOVERNANCE_NOTE}`, '')).toBe(renderIst())

      // Ohne Befunde nennt der Abschnitt nur die Leermeldung.
      const unchanged = renderIst(assembleCockpitData(cockpitInput('buyer')), IST)
      expect(governance(unchanged)).toBe(
        `## 6. Prüfung interne Bank-Governance (bankinterne Kompetenzordnung)\n\n${DOCUMENT_TEXT.governanceEmpty}`,
      )
      expect(unchanged).not.toContain(GOVERNANCE_NOTE)
    })
  })
})

describe('meetingFileName', () => {
  it('bildet einen dateisystemtauglichen Namen aus Titel und Sitzungsdatum', () => {
    const meta = { ...META, title: 'Reorg Geschäftsfeld Süd/West' }
    expect(meetingFileName(meta, '2026-12-05')).toBe('BR-Vorlage_Reorg-Geschaeftsfeld-Sued-West_2026-12-09.md')
    expect(meetingFileName(meta, '2026-12-05', 'docx')).toBe('BR-Vorlage_Reorg-Geschaeftsfeld-Sued-West_2026-12-09.docx')
  })
})
