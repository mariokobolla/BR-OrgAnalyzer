import { describe, expect, it } from 'vitest'
import type { MeetingMeta, OrgTree } from '../types.ts'
import { analyzeDiff } from './betrvg.ts'
import { exportToMeetingMarkdown, importFromMeetingMarkdown } from './markdownExport.ts'
import { meetingFileName } from './meetingDocument.ts'
import { parseQuickInput } from './quickInput.ts'
import { IST, META, buildSoll } from './testScenario.ts'
import { flattenTree } from './tree.ts'
import { addNode, removeNode, updateNode } from './treeEdit.ts'

function exportMarkdown(ist: OrgTree, soll: OrgTree, meta: MeetingMeta = META): string {
  return exportToMeetingMarkdown(ist, soll, analyzeDiff(ist, soll), { meta, createdAt: '2026-12-05' })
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
