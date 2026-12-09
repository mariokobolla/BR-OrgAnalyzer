import { describe, expect, it } from 'vitest'
import { SAMPLE_HYBRID_BANK } from '../sampleData.ts'
import { analyzeDiff } from './betrvg.ts'
import { assembleCockpitData } from './cockpitDocument.ts'
import { bankEntity, cockpitInput } from './cockpitTestData.ts'
import { exportToMeetingMarkdown } from './markdownExport.ts'
import { buildEmailHtml, renderMarkdownHtml, stripFrontmatter } from './markdownHtml.ts'
import { DOCUMENT_TEXT } from './meetingDocument.ts'
import { releasePerson } from './pool.ts'
import { IST, META, buildSoll } from './testScenario.ts'
import { applyTomToSoll } from './tom.ts'
import { addNode } from './treeEdit.ts'

function exportMarkdown(): string {
  const soll = buildSoll()
  return exportToMeetingMarkdown(IST, soll, analyzeDiff(IST, soll), { meta: META, createdAt: '2026-12-05' })
}

function count(text: string, part: string): number {
  return text.split(part).length - 1
}

describe('stripFrontmatter', () => {
  it('entfernt nur den Datenblock am Dateianfang', () => {
    expect(stripFrontmatter('---\ntitel: "A --- B"\nist: []\n---\n\n# Vorlage\n\n---\n\nText\n')).toBe(
      '# Vorlage\n\n---\n\nText\n',
    )
    expect(stripFrontmatter('---\r\ntitel: A\r\n---\r\n# Vorlage\r\n')).toBe('# Vorlage\r\n')
    expect(stripFrontmatter('# Vorlage\n\n---\n\nText\n\n---\n')).toBe('# Vorlage\n\n---\n\nText\n\n---\n')
  })
})

describe('renderMarkdownHtml', () => {
  it('setzt die Beschlussvorlage für Vorschau und Druck mit Badges, Ankreuzfeldern und Notizlinien', () => {
    const html = renderMarkdownHtml(exportMarkdown(), 'document')

    expect(html).not.toContain('anzahl_gesamt')
    expect(html).toContain('<h1>BR-Beschlussvorlage: Reorganisation PWM</h1>')
    expect(html).toContain('<td><span class="badge badge-upgrade">Höhergruppierung</span></td>')
    expect(html).toContain('<td><span class="badge badge-transfer">Versetzung</span></td>')
    // Der Maßnahmenname wird nur als eigener Zelleninhalt zum Badge, nicht im Fließtext.
    expect(html).toContain('<li><strong>Maßnahme:</strong> Versetzung (§ 99 BetrVG)</li>')
    // Zwei Fälle mit je drei Feldern, dazu drei Felder der vakanten Stelle
    expect(count(html, '<span class="box">&#9744;</span>')).toBe(9)
    expect(html).not.toContain('[ ]')
    expect(count(html, '<div class="note-line"></div>')).toBe(8)
    expect(html).not.toContain('<li></li>')
  })

  it('beginnt die Abschnitte 2 und 7 im Druck auf einer neuen Seite', () => {
    const html = renderMarkdownHtml(exportMarkdown(), 'document')

    expect(html.match(/<h2 class="page-break">[^<]+/g)).toEqual([
      '<h2 class="page-break">2. Zustimmungspflichtige Einzelmaßnahmen (§ 99 BetrVG)',
      '<h2 class="page-break">7. Organisationsstruktur (SOLL-Zustand)',
    ])
  })

  it('setzt ein Organigramm mit überlangen Zeilen im Druck kleiner', () => {
    const tree = (line: string) => renderMarkdownHtml(`\`\`\`text\nP001 Leitung\n${line}\n\`\`\`\n`, 'document')

    // „<“ steht im HTML als &lt; und zählt trotzdem als ein Zeichen.
    expect(tree(`${'x'.repeat(109)}<`)).toContain('<pre><code')
    expect(tree(`${'x'.repeat(110)}<`)).toContain('<pre class="long-lines"><code')
  })

  it('formatiert die E-Mail-Fassung ausschließlich mit Inline-Styles', () => {
    const html = renderMarkdownHtml(exportMarkdown(), 'email')

    expect(html).not.toContain('class=')
    expect(html).not.toMatch(/<(?:h1|h2|h3|p|ul|li|table|th|td|pre)>/)
    expect(html).toMatch(/<table style="[^"]*border-collapse:collapse;border:1px solid #ccc;[^"]*">/)
    expect(html).toMatch(/<td style="[^"]*border:1px solid #ccc;[^"]*text-align:center;">/)
    expect(html).toMatch(/<td style="[^"]*"><span style="[^"]*background-color:#fef9c3;[^"]*">Versetzung<\/span><\/td>/)
    expect(html).toMatch(/<h1 style="[^"]*font-family:Aptos,Calibri,[^"]*">BR-Beschlussvorlage: Reorganisation PWM<\/h1>/)
    expect(count(html, '&#9744;')).toBe(9)
  })

  it('stellt Aufgabenlisten wie die Ankreuzfelder der Tabellen dar', () => {
    const markdown = '- Punkt\n  - [ ] Verbleibsanfrage gestellt\n  - [x] erledigt'

    const document = renderMarkdownHtml(markdown, 'document')
    expect(document).toContain('<span class="box">&#9744;</span> Verbleibsanfrage gestellt')
    expect(document).toContain('<span class="box">&#9746;</span> erledigt')
    expect(document).not.toContain('<input')

    const email = renderMarkdownHtml(markdown, 'email')
    expect(email).toMatch(/<span style="[^"]*">&#9744;<\/span> Verbleibsanfrage gestellt/)
    expect(email).not.toContain('<input')
  })

  it('setzt den Warnkasten zur Konzern-Regelungsabrede in Vorschau und E-Mail rot ab', () => {
    const soll = addNode(IST, 'P002', 'P007', {
      name: 'Gregor Exempel',
      title: 'Referent Regulatorik',
      grade: 10,
      location: 'SBR',
      department: '',
      isInternal: true,
    })
    const markdown = exportToMeetingMarkdown(IST, soll, analyzeDiff(IST, soll), { meta: META, createdAt: '2026-12-05' })

    const document = renderMarkdownHtml(markdown, 'document')
    expect(document).toMatch(
      /<blockquote>\s*<p><strong>Rechtlicher Sonderprüfhinweis:<\/strong> Konflikt mit der Konzern-Regelungsabrede \(Matrix- und Weisungsverbot\) zwischen Bank SE und Service-Gesellschaft \(OBS, Saarbrücken\)\./,
    )
    expect(document).toContain('🚨 Unzulässige gesellschaftsübergreifende Eingliederung')
    expect(document).toContain('[Ziff. 1 b) Konzern-Regelungsabrede (Matrix- und Weisungsverbot)]')

    // Outlook stellt Rand und Hintergrund in einer Tabellenzelle zuverlässiger dar als an einem Zitatblock.
    const email = renderMarkdownHtml(markdown, 'email')
    expect(email).not.toContain('<blockquote')
    expect(email).toMatch(
      /<table style="[^"]*"><tr><td style="[^"]*border-left:4px solid #b91c1c;[^"]*background-color:#fef2f2;[^"]*">\s*<p style="[^"]*"><strong>Rechtlicher Sonderprüfhinweis:/,
    )
    expect(email).toContain('🚨 Verstoß gegen Weisungsverbot / Matrixverbot')

    expect(renderMarkdownHtml(exportMarkdown(), 'document')).not.toContain('<blockquote>')
  })

  it('setzt den Prüfhinweis zur Weiterbeschäftigung gelb ab, den Warnkasten zur Regelungsabrede weiter rot', () => {
    const pooled = releasePerson({ soll: IST, sollPool: [] }, 'P003', 'VACATE', IST)
    const conflict = addNode(pooled.soll, 'P002', 'P009', {
      name: 'Gregor Exempel',
      title: 'Referent Regulatorik',
      grade: 10,
      location: 'SBR',
      department: '',
      isInternal: true,
    })
    const markdown = exportToMeetingMarkdown(IST, conflict, analyzeDiff(IST, conflict, pooled.sollPool), {
      meta: META,
      createdAt: '2026-12-05',
    })

    const document = renderMarkdownHtml(markdown, 'document')
    expect(document).toMatch(
      /<blockquote class="notice-amber">\s*<p><strong>Weiterbeschäftigung prüfen \(§ 102 Abs\. 3 Nr\. 3 BetrVG \/ § 1 KSchG\):<\/strong> 1 Mitarbeitende ohne Planstelle im Pool gegenüber 1 unbesetzten Vakanz im SOLL\./,
    )
    // Der Warnkasten zur Regelungsabrede bleibt ein gewöhnlicher, roter Zitatblock.
    expect(document).toMatch(/<blockquote>\s*<p><strong>Rechtlicher Sonderprüfhinweis:/)
    expect(count(document, '<blockquote')).toBe(2)

    const email = renderMarkdownHtml(markdown, 'email')
    expect(email).not.toContain('<blockquote')
    expect(email).toMatch(
      /<td style="[^"]*border-left:4px solid #b45309;[^"]*background-color:#fffbeb;[^"]*">\s*<p style="[^"]*"><strong>Weiterbeschäftigung prüfen/,
    )
    expect(email).toMatch(/<td style="[^"]*background-color:#fef2f2;[^"]*">\s*<p style="[^"]*"><strong>Rechtlicher Sonderprüfhinweis:/)
  })

  it('setzt den Abschnitt TOM- und FTE-Bilanz mit gelbem Sozialplan-Hinweis und Zahlenspalten, das Organigramm beginnt als Abschnitt 8 auf neuer Seite', () => {
    const { ist, tom } = SAMPLE_HYBRID_BANK
    const { soll, sollPool } = applyTomToSoll(ist, tom, { mode: 'preserve' })
    const markdown = exportToMeetingMarkdown(ist, soll, analyzeDiff(ist, soll, sollPool), {
      meta: META,
      createdAt: '2026-12-05',
      tom,
    })

    const document = renderMarkdownHtml(markdown, 'document')
    expect(document).toContain('<h2>7. TOM- und FTE-Bilanz (Makro-Übersicht §§ 111, 112 BetrVG / § 613a BGB)</h2>')
    expect(document).toMatch(
      /<blockquote class="notice-amber">\s*<p><strong>Betriebsänderung \/ Sozialplan prüfen \(§§ 111, 112 BetrVG, § 95 Auswahlrichtlinien\):<\/strong> Den 10,0 IST-FTE stehen nur 6,0 Verbleib-FTE in Bank SE gegenüber/,
    )
    // Zahlen stehen rechtsbündig in der Tabelle, die Summenzeile ist fett.
    expect(document).toContain('<th align="right">IST-FTE</th>')
    expect(document).toContain('<td align="right"><strong>10,0</strong></td>')
    expect(document.match(/<h2 class="page-break">[^<]+/g)).toEqual([
      '<h2 class="page-break">2. Zustimmungspflichtige Einzelmaßnahmen (§ 99 BetrVG)',
      '<h2 class="page-break">8. Organisationsstruktur (SOLL-Zustand)',
    ])

    const email = renderMarkdownHtml(markdown, 'email')
    expect(email).not.toContain('<blockquote')
    expect(email).toMatch(/<td style="[^"]*background-color:#fffbeb;[^"]*">\s*<p style="[^"]*"><strong>Betriebsänderung/)
  })

  it('setzt die Warnkästen des Cockpit-Abschnitts gelb ab; Abschnitt und Organigramm folgen der Nummerierung', () => {
    const bank = bankEntity()
    const markdown = exportToMeetingMarkdown(bank.ist, bank.soll, analyzeDiff(bank.ist, bank.soll, bank.sollPool), {
      meta: META,
      createdAt: '2027-02-09',
      tom: bank.tom,
      cockpit: assembleCockpitData(cockpitInput('bank')),
    })

    const document = renderMarkdownHtml(markdown, 'document')
    expect(document).toContain('<h2>8. Bilanzen &amp; TSA-Restrukturierung (§ 613a BGB, § 21a BetrVG, 36M-TSA)</h2>')
    // Mit TOM- und Cockpit-Abschnitt trägt das Organigramm die Nummer 9; der Cockpit-Abschnitt beginnt nicht auf neuer Seite.
    expect(document.match(/<h2 class="page-break">[^<]+/g)).toEqual([
      '<h2 class="page-break">2. Zustimmungspflichtige Einzelmaßnahmen (§ 99 BetrVG)',
      '<h2 class="page-break">9. Organisationsstruktur (SOLL-Zustand)',
    ])
    const segment = document.slice(document.indexOf('<h2>8. Bilanzen'), document.indexOf('<h2 class="page-break">9.'))
    expect(count(segment, '<blockquote class="notice-amber">')).toBe(4)
    expect(count(segment, '<blockquote>')).toBe(0)
    expect(segment).toContain(
      '<p>⚠ Prozessrisiko / Überlastungsgefahr (§ 87 Abs. 1 Nr. 7 BetrVG): In Funktion Kreditabwicklung fehlen 2,0 FTE zur operativen Mindestabdeckung.</p>',
    )
    // Mehrere Aussagen eines Kastens stehen in einem Zitatblock.
    expect(segment).toMatch(/<blockquote class="notice-amber">\s*<p>⚠ Prozessrisiko \/ Überlastungsgefahr[^<]*<\/p>\s*<p>⚠ Prozessrisiko nach TSA-Ende/)
    expect(segment).toContain('<th align="right">Köpfe</th>')
    expect(segment).toContain('<td align="right"><strong>11</strong></td>')
    // Die Voraussetzungen des Übergangsmandats erscheinen wie die übrigen Ankreuzfelder.
    expect(count(segment, '<span class="box">&#9744;</span> ')).toBe(2)

    const email = renderMarkdownHtml(markdown, 'email')
    expect(email).not.toContain('<blockquote')
    expect(email).not.toContain('class=')
    expect(count(email, 'border-left:4px solid #b45309;')).toBe(5)
  })

  it('beginnt das Organigramm ohne TOM-Abschnitt, aber mit Cockpit-Abschnitt als Abschnitt 8 auf neuer Seite; rot bleibt dem Warnkasten zur Regelungsabrede', () => {
    const soll = addNode(IST, 'P002', 'P007', {
      name: 'Gregor Exempel',
      title: 'Referent Regulatorik',
      grade: 10,
      location: 'SBR',
      department: '',
      isInternal: true,
    })
    const markdown = exportToMeetingMarkdown(IST, soll, analyzeDiff(IST, soll), {
      meta: META,
      createdAt: '2027-02-09',
      cockpit: assembleCockpitData(cockpitInput('buyer')),
    })

    const document = renderMarkdownHtml(markdown, 'document')
    expect(document).toContain('<h2>7. Übergangsmandat und Aufbau der Käufer-Niederlassung (§ 21a BetrVG, § 93 BetrVG, § 613a BGB)</h2>')
    expect(document.match(/<h2 class="page-break">[^<]+/g)?.at(-1)).toBe('<h2 class="page-break">8. Organisationsstruktur (SOLL-Zustand)')
    // Genau ein roter Zitatblock: der Sonderprüfhinweis in der Management Summary
    expect(count(document, '<blockquote>')).toBe(1)
    expect(document).toMatch(/<blockquote>\s*<p><strong>Rechtlicher Sonderprüfhinweis:/)
    expect(count(document, '<blockquote class="notice-amber">')).toBe(2)
  })

  it('führt den Hinweis zur Käufer-Niederlassung in Abschnitt 6 von Vorschau und E-Mail im kursiven Absatz der Einleitung, nur für die Käufer-Niederlassung', () => {
    const soll = buildSoll()
    const markdown = (role?: 'bank' | 'buyer') =>
      exportToMeetingMarkdown(IST, soll, analyzeDiff(IST, soll), {
        meta: META,
        createdAt: '2027-02-09',
        cockpit: role === undefined ? undefined : assembleCockpitData(cockpitInput(role)),
      })

    for (const mode of ['document', 'email'] as const) {
      expect(renderMarkdownHtml(markdown('buyer'), mode)).toContain(
        `<em>${DOCUMENT_TEXT.governanceIntro} ${DOCUMENT_TEXT.governanceBuyerNote}</em></p>`,
      )
      for (const role of [undefined, 'bank'] as const) {
        const html = renderMarkdownHtml(markdown(role), mode)
        expect(html).toContain(`<em>${DOCUMENT_TEXT.governanceIntro}</em></p>`)
        expect(html).not.toContain('Hinweis zur Käufer-Niederlassung')
      }
    }
  })

  it('übernimmt HTML, Links und Bilder aus dem Markdown nur als Text', () => {
    const markdown = [
      '# Titel <script>alert(1)</script>',
      '',
      '<img src="x" onerror="alert(1)">',
      '',
      '[Klick](javascript:alert(1)) und ![Bild](https://example.org/x.png)',
      '',
      '| Stelle |',
      '| --- |',
      '| <b onclick="alert(1)">P001</b> |',
    ].join('\n')

    for (const mode of ['document', 'email'] as const) {
      const html = renderMarkdownHtml(markdown, mode)
      expect(html).not.toMatch(/<(?:script|img|a|b)\b/i)
      expect(html).not.toMatch(/<[a-z][^>]*\s(?:href|src|on\w+)=/i)
      expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
      expect(html).toContain('&lt;b onclick=&quot;alert(1)&quot;&gt;P001&lt;/b&gt;')
      expect(html).toContain('Klick und Bild')
    }
  })
})

describe('buildEmailHtml', () => {
  it('liefert ein vollständiges HTML-Dokument mit Zeichensatz und maskiertem Titel', () => {
    const html = buildEmailHtml('# Vorlage\n', 'Reorg <A> & "B"')

    expect(html).toMatch(/^<!DOCTYPE html>\n<html lang="de">\n<head>\n<meta charset="utf-8">\n/)
    expect(html).toContain('<title>Reorg &lt;A&gt; &amp; &quot;B&quot;</title>')
    expect(html).toMatch(/<body style="font-family:Aptos,Calibri,[^"]*">\n<h1 style="[^"]*">Vorlage<\/h1>\n<\/body>\n<\/html>\n$/)
  })
})
