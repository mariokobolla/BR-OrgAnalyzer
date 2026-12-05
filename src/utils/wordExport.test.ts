import { strFromU8, unzipSync } from 'fflate'
import { beforeAll, describe, expect, it } from 'vitest'
import type { OrgTree } from '../types.ts'
import { analyzeDiff } from './betrvg.ts'
import { DOCUMENT_TEXT, SECTION_TITLES } from './meetingDocument.ts'
import { IST, META, buildSoll } from './testScenario.ts'
import { addNode, removeNode } from './treeEdit.ts'
import { createWordBlob } from './wordExport.ts'

/** Packt die Word-Datei aus; `text` liefert den sichtbaren Text eines Dokumentteils, ein Absatz je Zeile. */
async function readWord(soll: OrgTree) {
  const blob = await createWordBlob(IST, soll, analyzeDiff(IST, soll), META, '2026-12-05')
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()))
  const xml = (part: string) => strFromU8(files[`word/${part}.xml`])
  const text = (part: string) =>
    xml(part)
      .replace(/<\/w:p>/g, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
  return { xml, text }
}

describe('createWordBlob', () => {
  let reorg: Awaited<ReturnType<typeof readWord>>
  let unchanged: Awaited<ReturnType<typeof readWord>>
  let removal: Awaited<ReturnType<typeof readWord>>
  let obsConflict: Awaited<ReturnType<typeof readWord>>

  // Das erste Laden der Word-Bibliothek kann auf langsamen Rechnern mehrere Sekunden dauern.
  beforeAll(async () => {
    reorg = await readWord(buildSoll())
    unchanged = await readWord(IST)
    removal = await readWord(removeNode(IST, 'P003'))
    obsConflict = await readWord(
      addNode(IST, 'P002', 'P007', {
        name: 'Gregor Exempel',
        title: 'Referent Regulatorik',
        grade: 10,
        location: 'SBR',
        department: '',
        isInternal: true,
      }),
    )
  }, 60_000)

  it('enthält alle Abschnitte der Beschlussvorlage in fester Reihenfolge', () => {
    const body = reorg.text('document')

    const positions = Object.values(SECTION_TITLES).map((title) => body.indexOf(title))
    expect(positions.every((position) => position >= 0)).toBe(true)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))

    expect(body).toContain('Reorganisation PWM')
    expect(body).toContain('Fall 1: P003 Carla (Sachbearbeiterin)')
    expect(body).toContain('Fall 2: P004 David (Referent)')
    expect(body).toContain('Führungskraft: P002 Bernd (Head of Ordering); Abteilung: Ordering')
    expect(body).toContain('Sachbearbeiter/in Reporting (vakant)')
    expect(body).toContain('P006 Hugo (Analyst), PAR – Versetzung')
    expect(body).toContain('│  └─ [+] P007 [FRA][INT][G9] Sachbearbeiter/in Reporting – VAKANT (AUSSCHREIBUNG § 93 PRÜFEN)')
  })

  it('bietet je Maßnahme und je vakanter Stelle drei anklickbare Kontrollkästchen', () => {
    expect(reorg.xml('document').match(/<w14:checkbox>/g)).toHaveLength(9)
  })

  it('bietet je Verbleibsanfrage ein Kontrollkästchen', () => {
    // Carlas Stelle entfällt: eine Verbleibsanfrage, sonst keine Entscheidungsfälle
    expect(removal.xml('document').match(/<w14:checkbox>/g)).toHaveLength(1)

    const body = removal.text('document')
    expect(body).toContain(DOCUMENT_TEXT.inquiryCheck)
    expect(body).toContain('Verbleibsanfrage: ')
    expect(body).toContain('Personalabbau: Verbleibsanfragen (Orientierungswert § 111 BetrVG)')
  })

  it('führt die Bank-Governance als Abschnitt 6 mit Gewicht und Fundstelle, ohne Kontrollkästchen', () => {
    const body = reorg.text('document')
    expect(body).toContain(DOCUMENT_TEXT.governanceIntro)
    expect(body).toContain(
      'Hinweis: Planstellenmehrung (+1 Stelle): Erfordert zwingend Genehmigung von Personalvorstand und Fachvorstand ' +
        '[Ziff. 5.1 Abs. 3 Kompetenzordnung].',
    )
    expect(body).toContain(
      'Hinweis: Grading-Committee erforderlich: Bei Änderung/Neuschaffung der AT-Stelle P003 Carla (Sachbearbeiterin) ' +
        'ist zwingend das Grading-Committee einzubinden [Ziff. 5.1 Abs. 10 Kompetenzordnung & BV Grading].',
    )
    expect(body).toContain('Prüfung interne Bank-Governance (Kompetenzordnung, nicht blockierend): 3 Hinweise – siehe Abschnitt 6')

    // Der Abschnitt steht zwischen den weiteren Prüfhinweisen und dem SOLL-Baum, ohne eigene Kästchen.
    const section = body.indexOf(SECTION_TITLES.governance)
    expect(section).toBeGreaterThan(body.indexOf(SECTION_TITLES.hints))
    expect(section).toBeLessThan(body.indexOf(SECTION_TITLES.tree))
    expect(reorg.xml('document').match(/<w14:checkbox>/g)).toHaveLength(9)
  })

  it('setzt bei Konflikten mit der Konzern-Regelungsabrede einen roten Warnkasten in die Management Summary', () => {
    const body = obsConflict.text('document')
    expect(body).toContain(`${DOCUMENT_TEXT.obsNoticeTitle}: ${DOCUMENT_TEXT.obsNotice}`)
    expect(body).toContain(
      '🚨 Unzulässige gesellschaftsübergreifende Eingliederung: Stelle P007 Gregor Exempel aus Saarbrücken (OBS) ' +
        'darf nicht im Organigramm der Bank SE abgebildet werden ' +
        '[Ziff. 1 b) Konzern-Regelungsabrede (Matrix- und Weisungsverbot)].',
    )
    expect(body).toContain('🚨 Verstoß gegen Weisungsverbot / Matrixverbot: Berichtslinie zwischen P002 (FRA) und P007 (SBR) unzulässig.')
    expect(body).toContain('Regelungsabrede-Konflikt (OBS Saarbrücken): 2 – siehe Sonderprüfhinweis')

    // Der Kasten gehört zu Abschnitt 1 und steht vor Abschnitt 2; Rand und Hintergrund sind rot.
    const box = body.indexOf(DOCUMENT_TEXT.obsNoticeTitle)
    expect(box).toBeGreaterThan(body.indexOf(SECTION_TITLES.summary))
    expect(box).toBeLessThan(body.indexOf(SECTION_TITLES.consent))
    expect(obsConflict.xml('document')).toContain('w:fill="FEF2F2"')
    expect(obsConflict.xml('document')).toContain('w:color="B91C1C"')

    for (const document of [reorg, unchanged, removal]) {
      expect(document.text('document')).not.toContain(DOCUMENT_TEXT.obsNoticeTitle)
      expect(document.text('document')).toContain('Regelungsabrede-Konflikt (OBS Saarbrücken): keine')
      expect(document.xml('document')).not.toContain('w:fill="FEF2F2"')
    }
  })

  it('führt Titel, Sitzungsdatum und „Seite X von Y“ in der Kopfzeile', () => {
    expect(reorg.text('header1')).toContain('BR-Beschlussvorlage: Reorganisation PWM · TOP 4.1')
    expect(reorg.text('header1')).toMatch(/Sitzung 09\.12\.2026 · Seite\s+PAGE\s+von\s+NUMPAGES/)
    expect(reorg.xml('header1')).toMatch(/<w:instrText[^>]*>PAGE<\/w:instrText>/)
    expect(reorg.xml('header1')).toMatch(/<w:instrText[^>]*>NUMPAGES<\/w:instrText>/)
    expect(reorg.xml('document')).toContain('<w:headerReference')
  })

  it('weist ohne Änderungen leere Abschnitte aus statt leerer Tabellen', () => {
    const body = unchanged.text('document')

    expect(body).toContain(DOCUMENT_TEXT.consentEmpty)
    expect(body).toContain(DOCUMENT_TEXT.vacanciesEmpty)
    expect(body).toContain(DOCUMENT_TEXT.spansEmpty)
    expect(unchanged.xml('document')).not.toContain('<w14:checkbox>')
    expect(body).toContain(DOCUMENT_TEXT.governanceEmpty)
    expect(body).not.toContain(DOCUMENT_TEXT.governanceIntro)
  })
})
