import { describe, expect, it } from 'vitest'
import type { MeetingMeta, OrgTree } from '../types.ts'
import { analyzeDiff } from './betrvg.ts'
import { exportToMeetingMarkdown, importFromMeetingMarkdown, meetingFileName } from './markdownExport.ts'
import { parseQuickInput } from './quickInput.ts'
import { addNode, moveNode, updateNode } from './treeEdit.ts'

const IST = parseQuickInput(`
P001; Anna; Bereichsleitung; FRA; 14; PWM
  P002; Bernd; Head of Ordering; FRA; 12; Ordering
    P003; Carla; Sachbearbeiterin; FRA; 9
  P004; David; Referent; FRA; 10
  P005; Greta; Head of Client Services; PAR; 12; Client Services
    P006; Hugo; Analyst; PAR; 8
`).tree

const META: MeetingMeta = {
  title: 'Reorganisation PWM',
  division: 'COO Private Wealth Management',
  meetingDate: '2026-12-09',
  agendaItem: '4.1',
}

function buildSoll(): OrgTree {
  let soll = moveNode(IST, 'P004', 'P002')
  soll = updateNode(soll, 'P003', { grade: 10 })
  soll = addNode(soll, 'P002', 'P007', {
    name: '',
    title: 'Sachbearbeiter/in Reporting',
    grade: 9,
    location: 'FRA',
    department: '',
    isInternal: true,
  })
  return moveNode(soll, 'P006', 'P001')
}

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
})

describe('importFromMeetingMarkdown', () => {
  it('lehnt Dateien ohne Frontmatter oder mit widersprüchlichen Daten ab', () => {
    expect(() => importFromMeetingMarkdown('# Nur Text')).toThrow('kein YAML-Frontmatter')
    expect(() => importFromMeetingMarkdown('---\nist:\n  - { id: A, standort: FRA, manager: B }\nsoll: []\n---\n')).toThrow(
      'Führungskraft „B“ ist nicht vorhanden',
    )
  })
})

describe('meetingFileName', () => {
  it('bildet einen dateisystemtauglichen Namen aus Titel und Sitzungsdatum', () => {
    expect(meetingFileName({ ...META, title: 'Reorg Geschäftsfeld Süd/West' }, '2026-12-05')).toBe(
      'BR-Vorlage_Reorg-Geschaeftsfeld-Sued-West_2026-12-09.md',
    )
  })
})
