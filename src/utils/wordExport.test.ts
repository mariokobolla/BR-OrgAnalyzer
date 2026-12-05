import { strFromU8, unzipSync } from 'fflate'
import { beforeAll, describe, expect, it } from 'vitest'
import type { OrgTree } from '../types.ts'
import { analyzeDiff } from './betrvg.ts'
import { DOCUMENT_TEXT, SECTION_TITLES } from './meetingDocument.ts'
import { IST, META, buildSoll } from './testScenario.ts'
import { removeNode } from './treeEdit.ts'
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

  // Das erste Laden der Word-Bibliothek kann auf langsamen Rechnern mehrere Sekunden dauern.
  beforeAll(async () => {
    reorg = await readWord(buildSoll())
    unchanged = await readWord(IST)
    removal = await readWord(removeNode(IST, 'P003'))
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

  it('bietet je Verbleibsanfrage ein Kontrollkästchen und führt die Governance-Hinweise ohne Kästchen auf', () => {
    // Carlas Stelle entfällt: eine Verbleibsanfrage, sonst keine Entscheidungsfälle
    expect(removal.xml('document').match(/<w14:checkbox>/g)).toHaveLength(1)

    const body = removal.text('document')
    expect(body).toContain(DOCUMENT_TEXT.inquiryCheck)
    expect(body).toContain('Verbleibsanfrage: ')
    expect(body).toContain(DOCUMENT_TEXT.governanceIntro)
    expect(body).toContain('MaRisk AT 8.2: Auswirkungen auf Kontrollverfahren prüfen')
    expect(body).toContain('Fundstelle: Bankinterne Kompetenzordnung, Ziff. 5.1')
    expect(body).toContain('Personalabbau: Verbleibsanfragen (Orientierungswert § 111 BetrVG)')
    // Der Unterabschnitt gehört zu Abschnitt 5 (die Überschrift steht außerdem als Zeile der Zusammenfassung)
    expect(body.indexOf(DOCUMENT_TEXT.governanceIntro)).toBeGreaterThan(body.indexOf(SECTION_TITLES.hints))
    expect(body.indexOf(DOCUMENT_TEXT.governanceIntro)).toBeLessThan(body.indexOf(SECTION_TITLES.tree))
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
    expect(body).not.toContain(DOCUMENT_TEXT.governanceIntro)
  })
})
