import { strFromU8, unzipSync } from 'fflate'
import { beforeAll, describe, expect, it } from 'vitest'
import type { EntityData, MeetingMeta, OrgTree, PoolPerson, TomCapability } from '../types.ts'
import { SAMPLE_HYBRID_BANK } from '../sampleData.ts'
import { analyzeDiff } from './betrvg.ts'
import { assembleCockpitData, type CockpitDocumentData } from './cockpitDocument.ts'
import { bankEntity, cockpitInput, plainInput } from './cockpitTestData.ts'
import type { DecisionMap } from './decisions.ts'
import {
  CASE_FIELDS,
  DOCUMENT_TEXT,
  SECTION_TITLES,
  TOM_SECTION_TITLE,
  listConsentCases,
  sectionTitles,
} from './meetingDocument.ts'
import { objectToTransfer, releasePerson, type PlanState } from './pool.ts'
import { parseQuickInput } from './quickInput.ts'
import { IST, META, buildSoll } from './testScenario.ts'
import { applyTomToSoll, reverseEngineerTom } from './tom.ts'
import { addNode, removeNode, updateNode } from './treeEdit.ts'
import { createWordBlob } from './wordExport.ts'

/** Packt die Word-Datei aus; `text` liefert den sichtbaren Text eines Dokumentteils, ein Absatz je Zeile. */
async function readWord(
  soll: OrgTree,
  pool: readonly PoolPerson[] = [],
  tom?: readonly TomCapability[],
  ist: OrgTree = IST,
  meta: MeetingMeta = META,
  decisions?: DecisionMap,
  cockpit?: CockpitDocumentData,
) {
  const blob = await createWordBlob(ist, soll, analyzeDiff(ist, soll, pool), meta, '2026-12-05', tom, decisions, cockpit)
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
  let pooled: Awaited<ReturnType<typeof readWord>>
  let twoPools: Awaited<ReturnType<typeof readWord>>

  // Das erste Laden der Word-Bibliothek kann auf langsamen Rechnern mehrere Sekunden dauern.
  beforeAll(async () => {
    reorg = await readWord(buildSoll())
    unchanged = await readWord(IST)
    removal = await readWord(removeNode(IST, 'P003'))
    // Carla verlässt ihre Stelle P003 (bleibt vakant) und liegt im Pool; Hugo in Paris liegt außerhalb der BR-Zuständigkeit.
    const state = releasePerson(
      releasePerson({ soll: IST, sollPool: [] }, 'P003', 'VACATE', IST),
      'P006',
      'DISSOLVE',
      IST,
    )
    pooled = await readWord(state.soll, state.sollPool)
    // Zwei Pools: Carla geht in Pool 2 (Übergang § 613a BGB), David hat widersprochen und liegt in Pool 1.
    let plan: PlanState = { soll: IST, sollPool: [] }
    plan = releasePerson(plan, 'P003', 'VACATE', IST, undefined, true)
    plan = releasePerson(plan, 'P004', 'DISSOLVE', IST, undefined, true)
    plan = objectToTransfer(plan, plan.sollPool.findIndex((person) => person.name === 'David'))
    twoPools = await readWord(plan.soll, plan.sollPool, undefined, IST, { ...META, transitionMandate: true })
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
    // Ohne Beschlüsse ist keines angekreuzt.
    expect(reorg.xml('document')).not.toContain('<w14:checked w14:val="1"/>')
  })

  it('kreuzt gefasste Beschlüsse an und füllt die Einzelfälle vor; offene Fälle bleiben leer', async () => {
    const soll = buildSoll()
    const [carla, david] = listConsentCases(IST, soll, analyzeDiff(IST, soll)).map((item) => item.key)
    const word = await readWord(soll, [], undefined, IST, META, {
      [carla]: { status: 'approved', note: 'Unterlagen geprüft' },
      [david]: { status: 'rejected', reasonNos: [5, 3], note: 'Keine interne Ausschreibung' },
    })

    const xml = word.xml('document')
    // Die Anzahl der Kontrollkästchen bleibt, angekreuzt sind genau die beiden Beschlüsse.
    expect(xml.match(/<w14:checkbox>/g)).toHaveLength(9)
    expect(xml.match(/<w14:checked w14:val="1"\/>/g)).toHaveLength(2)

    const body = word.text('document')
    expect(body).toContain(`${CASE_FIELDS.outcome}\nZustimmung erteilt – Unterlagen geprüft`)
    expect(body).toContain(`${CASE_FIELDS.outcome}\nZustimmung verweigert`)
    expect(body).toContain('Verweigerungsgrund (§ 99 Abs. 2 Nr. 3 und 5 BetrVG)')
    expect(body).toContain('Nr. 3: Besorgnis, dass andere Beschäftigte')
    expect(body).toContain('Nr. 5: Unterbliebene, nach § 93 BetrVG erforderliche interne Stellenausschreibung – Begründung: Keine interne Ausschreibung')
    // Das Feld des unentschiedenen Falls bleibt zum Ausfüllen.
    expect(body).toContain(CASE_FIELDS.refusal)
  })

  it('trägt bei Vertagung das Fristdatum ein und kreuzt „Vertagt“ an', async () => {
    const soll = buildSoll()
    const [carla] = listConsentCases(IST, soll, analyzeDiff(IST, soll)).map((item) => item.key)
    const word = await readWord(soll, [], undefined, IST, META, {
      [carla]: { status: 'postponed', extensionUntil: '2026-12-18' },
    })

    expect(word.xml('document').match(/<w14:checked w14:val="1"\/>/g)).toHaveLength(1)
    expect(word.text('document')).toContain(`${CASE_FIELDS.deadline}\n18.12.2026`)
  })

  it('nennt Eingang und Fristende der Unterrichtung (§ 99 Abs. 3 BetrVG) im Kopf – nur, wenn sie gesetzt sind', async () => {
    const received = await readWord(buildSoll(), [], undefined, IST, { ...META, hearingReceivedDate: '2026-12-07' })
    expect(received.text('document')).toContain('Unterrichtung / Frist (§ 99 Abs. 3 BetrVG)')
    expect(received.text('document')).toContain('Unterrichtung eingegangen Mo., 07.12.2026 · Frist bis Mo., 14.12.2026')

    expect(reorg.text('document')).not.toContain('Unterrichtung / Frist')
  })

  it('führt Maßnahmen für leitende Angestellte in Abschnitt 5 als Mitteilung nach § 105, ohne Einzelfall und Kontrollkästchen', async () => {
    const ist = updateNode(IST, 'P004', { isExecutive: true })
    const word = await readWord(updateNode(buildSoll(), 'P004', { isExecutive: true }), [], undefined, ist)
    const body = word.text('document')

    const hints = body.indexOf(SECTION_TITLES.hints)
    const heading = body.indexOf(DOCUMENT_TEXT.executiveTitle, hints)
    expect(heading).toBeGreaterThan(hints)
    expect(heading).toBeLessThan(body.indexOf(SECTION_TITLES.governance))
    expect(body).toContain(DOCUMENT_TEXT.executiveIntro)
    expect(body).toContain('P004 David (Referent) – Versetzung (leitende Angestellte, § 105 BetrVG) (Führungskraft: P001 Anna')
    expect(body).toContain('Fall 1: P003 Carla (Sachbearbeiterin)')
    expect(body).not.toContain('Fall 2: P004 David (Referent)')
    // Kästchen nur noch für Carlas Höhergruppierung und die neue vakante Stelle P007
    expect(word.xml('document').match(/<w14:checkbox>/g)).toHaveLength(6)
    expect(reorg.text('document')).not.toContain(DOCUMENT_TEXT.executiveTitle)
  })

  it('bietet je Verbleibsanfrage ein Kontrollkästchen', () => {
    // Carlas Stelle entfällt: eine Verbleibsanfrage, sonst keine Entscheidungsfälle
    expect(removal.xml('document').match(/<w14:checkbox>/g)).toHaveLength(1)

    const body = removal.text('document')
    expect(body).toContain(DOCUMENT_TEXT.inquiryCheck)
    expect(body).toContain('Verbleibsanfrage: ')
    expect(body).toContain('Personalabbau: Verbleibsanfragen (Orientierungswert § 111 BetrVG)')
  })

  it('führt den Mitarbeiter-Pool in Abschnitt 5 mit gelbem Hinweis zur Weiterbeschäftigung und einem Kästchen je Verbleibsanfrage', () => {
    const body = pooled.text('document')

    // Die Überschrift steht auch in der Management Summary; maßgeblich ist die in Abschnitt 5.
    const hints = body.indexOf(SECTION_TITLES.hints)
    const heading = body.indexOf(DOCUMENT_TEXT.poolTitle, hints)
    expect(heading).toBeGreaterThan(hints)
    expect(heading).toBeLessThan(body.indexOf(SECTION_TITLES.governance))
    expect(body).toContain(DOCUMENT_TEXT.poolIntro)
    expect(body).toContain(
      'Weiterbeschäftigung prüfen (§ 102 Abs. 3 Nr. 3 BetrVG / § 1 KSchG): ' +
        '1 Mitarbeitende ohne Planstelle im Pool gegenüber 1 unbesetzten Vakanz im SOLL.',
    )
    expect(body).toContain(
      'Carla – Mitarbeiter-Pool (bisher P003 Sachbearbeiterin, Grade 9, FRA → ohne Planstelle, Verbleib ungeklärt). ',
    )
    // Die Person in Paris steht nur zur Information unter den Änderungen außerhalb der BR-Zuständigkeit.
    expect(body).toContain('Hugo, PAR – Mitarbeiter-Pool (bisher P006 Analyst, Grade 8, PAR → ohne Planstelle, Verbleib ungeklärt)')
    expect(body).toContain(
      'Mitarbeiter-Pool (ohne Stelle / Verbleib ungeklärt): 1 Person ohne Planstelle, Verbleib ungeklärt – ' +
        'siehe Abschnitt 5; Weiterbeschäftigung prüfen: 1 unbesetzte Vakanz im SOLL',
    )
    // Die vakante Stelle P003 hat drei Kästchen, Carlas Verbleibsanfrage eines; Hugo (Paris) keines.
    expect(pooled.xml('document').match(/<w14:checkbox>/g)).toHaveLength(4)
    expect(pooled.xml('document')).toContain('w:fill="FFFBEB"')
    expect(pooled.xml('document')).not.toContain('w:fill="FEF2F2"')
    for (const document of [reorg, unchanged, removal]) {
      expect(document.text('document')).not.toContain(DOCUMENT_TEXT.poolTitle)
      expect(document.xml('document')).not.toContain('w:fill="FFFBEB"')
    }
  })

  it('trennt den Pool in Abschnitt 5 in Pool 1 (offene Verbleibsanfragen, Widerspruch) und Pool 2 (Übergang § 613a) und nennt das Übergangsmandat', () => {
    const body = twoPools.text('document')

    const hints = body.indexOf(SECTION_TITLES.hints)
    const pool1 = body.indexOf(DOCUMENT_TEXT.poolTitle, hints)
    const pool2 = body.indexOf(DOCUMENT_TEXT.transferPoolTitle, hints)
    const governance = body.indexOf(SECTION_TITLES.governance)
    expect(pool1).toBeGreaterThan(hints)
    expect(pool2).toBeGreaterThan(pool1)
    expect(pool2).toBeLessThan(governance)

    const pool1Text = body.slice(pool1, pool2)
    const pool2Text = body.slice(pool2, governance)
    expect(pool1Text).toContain(DOCUMENT_TEXT.poolObjectionNote)
    expect(pool1Text).toContain('David – Mitarbeiter-Pool (bisher P004 Referent')
    expect(pool1Text).toContain('Widerspruch § 613a Abs. 6 BGB')
    expect(pool1Text).toContain(DOCUMENT_TEXT.inquiryCheck)
    expect(pool1Text).not.toContain('Carla')
    expect(pool2Text).toContain(DOCUMENT_TEXT.transferPoolIntro)
    expect(pool2Text).toContain('Carla – Mitarbeiter-Pool (bisher P003 Sachbearbeiterin')
    expect(pool2Text).not.toContain(DOCUMENT_TEXT.inquiryCheck)
    expect(pool2Text).not.toContain('David')

    expect(body).toContain(
      'Mitarbeiter-Pool (ohne Stelle / Verbleib ungeklärt): 2 Personen ohne Planstelle, Verbleib ungeklärt ' +
        '(davon 1 Person mit vorgesehenem Übergang nach § 613a BGB, 1 Person mit Widerspruch nach § 613a Abs. 6 BGB) – siehe Abschnitt 5',
    )
    // Die Kopfzeile nennt das Übergangsmandat nur, wenn es gesetzt ist.
    expect(body).toContain('Übergangsmandat (§ 21a BetrVG, bis 6 Monate)')
    for (const document of [reorg, unchanged, removal, pooled]) {
      expect(document.text('document')).not.toContain('Übergangsmandat')
      expect(document.text('document')).not.toContain(DOCUMENT_TEXT.transferPoolTitle)
    }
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

  it('führt mit TOM den Abschnitt 7 mit Tabelle, Summenzeile und gelbem Hinweis, ohne TOM keinen Abschnitt', async () => {
    const { ist, tom } = SAMPLE_HYBRID_BANK
    const { soll, sollPool } = applyTomToSoll(ist, tom, { mode: 'preserve' })
    const word = await readWord(soll, sollPool, tom, ist)
    const body = word.text('document')

    expect(body).toContain(TOM_SECTION_TITLE)
    expect(body).toContain('8. Organisationsstruktur (SOLL-Zustand)')
    expect(body).toContain('9. Notizen aus der BR-Sitzung')
    expect(body).not.toContain('7. Organisationsstruktur')
    const positions = [TOM_SECTION_TITLE, '8. Organisationsstruktur', '9. Notizen'].map((title) => body.indexOf(title))
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    expect(body.indexOf(SECTION_TITLES.governance)).toBeLessThan(body.indexOf(TOM_SECTION_TITLE))

    expect(body).toContain(DOCUMENT_TEXT.tomIntro)
    for (const label of ['Funktionsblock', 'IST-FTE', 'Verbleib Bank SE', 'Übergang § 613a', 'Netto-Abbau', 'Aufbau', 'Begründung']) {
      expect(body).toContain(label)
    }
    expect(body).toContain('Steuerung & Führung Zahlungsverkehr (Zahlungsverkehr, FRA)')
    expect(body).toContain('Kredit- & Darlehensabwicklung ZV (Zahlungsverkehr, FRA)')
    expect(body).toContain('Summe')
    expect(body).toContain(
      'Betriebsänderung / Sozialplan prüfen (§§ 111, 112 BetrVG, § 95 Auswahlrichtlinien): Den 10,0 IST-FTE stehen nur ' +
        '6,0 Verbleib-FTE in Bank SE gegenüber (2,0 Abbau, 2,0 Übergang § 613a). Ein erzwungenes Bewerbungsverfahren ' +
        'ersetzt keine Sozialauswahl (§ 1 Abs. 3 KSchG).',
    )
    expect(body).toContain(DOCUMENT_TEXT.tomNote)
    expect(body).toContain('TOM- und FTE-Bilanz (Makro-Übersicht): IST 10,0 FTE → Verbleib Bank SE 6,0, Übergang § 613a 2,0, Abbau 2,0 – siehe Abschnitt 7')
    expect(body).toContain('(davon 2 Personen mit vorgesehenem Übergang nach § 613a BGB)')
    // Gelber Hinweiskasten wie in der Vorschau.
    expect(word.xml('document')).toContain('w:fill="FFFBEB"')
    // Nur die beiden Personen im Abbau erhalten das Kästchen „Verbleibsanfrage gestellt“.
    expect(word.xml('document').match(/<w14:checkbox>/g)).toHaveLength(2)

    for (const document of [reorg, unchanged, removal]) {
      expect(document.text('document')).not.toContain(TOM_SECTION_TITLE)
      expect(document.text('document')).toContain(SECTION_TITLES.tree)
    }
  })

  it('weist Funktionsblöcke mit unstimmiger Summe aus und lässt den Sozialplan-Hinweis ohne Anlass weg', async () => {
    const { ist, tom } = SAMPLE_HYBRID_BANK
    const open = tom.map((capability) => (capability.id === 'CAP02' ? { ...capability, sollCutFte: 0 } : capability))
    const body = (await readWord(ist, [], open, ist)).text('document')
    expect(body).toContain(`${DOCUMENT_TEXT.tomUnbalanced}: Inlands- & SEPA-Zahlungsverkehr`)
    expect(body).toContain('Noch keinem Ziel zugeordnet: 1,0 FTE.')

    const keep = tom.map((capability) => ({ ...capability, sollKeepFte: capability.istFte, sollTransferFte: 0, sollCutFte: 0 }))
    const calm = await readWord(ist, [], keep, ist)
    expect(calm.text('document')).not.toContain('Betriebsänderung / Sozialplan prüfen')
    expect(calm.text('document')).not.toContain(DOCUMENT_TEXT.tomUnbalanced)
    expect(calm.xml('document')).not.toContain('w:fill="FFFBEB"')
  })

  it('weist bei Teilzeit die Köpfe neben den FTE aus: IST-Spalte, Hinweis und Organigramm', async () => {
    const ist = parseQuickInput(
      [
        'ID;Name;Titel;Standort;Grade;Abteilung;Manager-ID;Personalnummer;FTE',
        'L1;Lena;Gruppenleitung;FRA;12;Kredit;;p1;',
        'A1;Anton;Sachbearbeiter Zinsen;FRA;9;;L1;p2;',
        'A2;Laura Hoffmann;Sachbearbeiter Zinsen;FRA;9;;L1;p4;60%',
        'A2;Jonas Richter;Sachbearbeiter Zinsen;FRA;9;;L1;p5;40%',
      ].join('\n'),
    ).tree
    const tom = reverseEngineerTom(ist).map((capability) =>
      capability.name === 'Zinsen' ? { ...capability, sollKeepFte: 1, sollCutFte: 1 } : capability,
    )
    const { soll, sollPool } = applyTomToSoll(ist, tom, { mode: 'preserve' })
    const body = (await readWord(soll, sollPool, tom, ist)).text('document')

    expect(body).toContain('2,0 (3 Köpfe)')
    expect(body).toContain('3,0 (4 Köpfe)')
    expect(body).toContain('Wegen Teilzeit sind mehr Köpfe als FTE betroffen: 2 Personen im Abbau (1,0 FTE).')
  })
})

describe('Cockpit-Abschnitt und TSA im Word-Dokument', () => {
  const bank = bankEntity()
  const plain = plainInput('bank')
  const buyerInput = cockpitInput('buyer')
  const buyer = buyerInput.buyer!
  let withCockpit: Awaited<ReturnType<typeof readWord>>
  let withoutCockpit: Awaited<ReturnType<typeof readWord>>
  let plainWithCockpit: Awaited<ReturnType<typeof readWord>>
  let plainWithout: Awaited<ReturnType<typeof readWord>>
  let buyerWord: Awaited<ReturnType<typeof readWord>>
  let open: Awaited<ReturnType<typeof readWord>>

  beforeAll(async () => {
    const word = (entity: EntityData, cockpit?: CockpitDocumentData, tom: readonly TomCapability[] = entity.tom) =>
      readWord(entity.soll, entity.sollPool, tom, entity.ist, META, undefined, cockpit)
    withCockpit = await word(bank, assembleCockpitData(cockpitInput('bank')))
    withoutCockpit = await word(bank)
    plainWithCockpit = await word(plain.bank, assembleCockpitData(plainInput('bank')))
    plainWithout = await word(plain.bank)
    buyerWord = await word(buyer, assembleCockpitData(buyerInput))
    open = await word(bank, undefined, bank.tom.map((capability) => (capability.id === 'CAP01' ? { ...capability, sollCutFte: 0 } : capability)))
  }, 120_000)

  it('führt den Abschnitt hinter dem TOM-Abschnitt; Organigramm und Notizen rücken auf 9 und 10', () => {
    const body = withCockpit.text('document')
    const titles = [
      sectionTitles(true, true).governance,
      TOM_SECTION_TITLE,
      '8. Bilanzen & TSA-Restrukturierung (§ 613a BGB, § 21a BetrVG, 36M-TSA)',
      '9. Organisationsstruktur (SOLL-Zustand)',
      '10. Notizen aus der BR-Sitzung',
    ]
    const positions = titles.map((title) => body.indexOf(title))
    expect(positions.every((position) => position >= 0)).toBe(true)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    expect(body).not.toContain('8. Organisationsstruktur')
    expect(body).toContain('Restrukturierungs-Cockpit (Bilanzen, TSA, Übergangsmandat): Personenbilanz mit Abweichung (1 verlorener Kopf)')
    expect(body).toContain('– siehe Abschnitt 8')
  })

  it('stellt Tabellen, Kennzahlen und die vorgeschriebenen Wortlaute dar, Warnungen im gelben Kasten', () => {
    const body = withCockpit.text('document')

    for (const part of [
      'Personenbilanz (Köpfe, Erhaltungssatz)',
      'Kapazitätsbilanz (FTE, Day 1 und nach TSA-Ende)',
      'Funktionsbilanz (operativer Mindestbedarf, FTE)',
      'TSA-Lebenszyklus (Übergangsdienstleistungsvertrag)',
      'Szenario-Vergleich (Differenz = B − A)',
      'Perimeter-Triage und Reifegrad',
      'Übergangsmandat (§ 21a BetrVG)',
    ]) {
      expect(body, part).toContain(part)
    }
    expect(body).toContain('Stellenvolumen Bank SE')
    expect(body).toContain('Käufer § 613a (Carve-Out)')
    expect(body).toContain('Stichtag (Day 1): 01.01.2027')
    expect(body).toContain(
      '⚠ Prozessrisiko / Überlastungsgefahr (§ 87 Abs. 1 Nr. 7 BetrVG): In Funktion Kreditabwicklung fehlen 2,0 FTE zur operativen Mindestabdeckung.',
    )
    expect(body).toContain('TSA-Auslaufwarnung: Nach 24 Monaten entfällt der TSA-Bedarf von 2,0 FTE in IT/Infrastruktur; nach 36 Monaten')
    expect(withCockpit.xml('document')).toContain('w:fill="FFFBEB"')
    // Alle Tabellen füllen die Seitenbreite (Summe der Spaltenbreiten = Breite des Inhalts)
    for (const grid of withCockpit.xml('document').matchAll(/<w:tblGrid>(.*?)<\/w:tblGrid>/g)) {
      const widths = [...grid[1].matchAll(/w:w="(\d+)"/g)].map((match) => Number(match[1]))
      expect(widths.reduce((sum, width) => sum + width, 0)).toBe(9638)
    }
  })

  it('bietet die Voraussetzungen des Übergangsmandats zum Ankreuzen', () => {
    const boxes = (word: typeof withCockpit) => word.xml('document').match(/<w14:checkbox>/g)?.length ?? 0

    expect(boxes(withCockpit) - boxes(withoutCockpit)).toBe(2)
    expect(withCockpit.text('document')).toContain('Voraussetzungen des Übergangsmandats (bitte bestätigen; die Fristberechnung prüft sie nicht):')
  })

  it('bleibt ohne Cockpit oder ohne Anlass unverändert', () => {
    expect(plainWithCockpit.xml('document')).toBe(plainWithout.xml('document'))
    expect(plainWithout.text('document')).not.toContain('Bilanzen & TSA-Restrukturierung')
    expect(withoutCockpit.text('document')).not.toContain('Bilanzen & TSA-Restrukturierung')
    expect(withoutCockpit.text('document')).toContain('8. Organisationsstruktur (SOLL-Zustand)')
  })

  it('bildet für die Käufer-Niederlassung deren Abschnitt: Aufbau, Ausschreibung nach § 93 BetrVG und Besitzstand', () => {
    const body = buyerWord.text('document')

    expect(body).toContain('8. Übergangsmandat und Aufbau der Käufer-Niederlassung (§ 21a BetrVG, § 93 BetrVG, § 613a BGB)')
    expect(body).toContain(
      'Aufforderung zur internen Stellenausschreibung gem. § 93 BetrVG für 1 neu geschaffene Planstelle bei der Käufer-Niederlassung vor externer Besetzung.',
    )
    expect(body).toContain(
      '⚠ Besitzstandsverletzung gem. § 613a Abs. 1 BGB: Die vorgesehene Eingruppierung bei der Käufer-Niederlassung unterschreitet die bisherigen Arbeitsvertragsbedingungen.',
    )
    expect(body).toContain('Olaf Muster [b012]')
    expect(body).toContain('Day 100')
  })

  it('führt mit TSA-Kapazität im TOM die Spalte „TSA-FTE“ und nennt das TSA bei nicht zugeordneten Funktionsblöcken', () => {
    const body = withoutCockpit.text('document')

    expect(body).toContain(DOCUMENT_TEXT.tomIntroTsa)
    const header = ['Verbleib Bank SE', 'TSA-FTE', 'Übergang § 613a', 'Netto-Abbau'].map((label) => body.indexOf(label, body.indexOf(TOM_SECTION_TITLE)))
    expect(header.every((position) => position > 0)).toBe(true)
    expect(header).toEqual([...header].sort((a, b) => a - b))
    // Acht Spalten: Namen, vier Zahlenspalten dazwischen und der Hinweis wie bisher mit Breite des Rests
    expect(withoutCockpit.xml('document')).toContain('<w:gridCol w:w="2150"/>')
    expect(body).toContain(
      'TOM- und FTE-Bilanz (Makro-Übersicht): IST 11,0 FTE → Verbleib Bank SE 3,0, TSA-FTE 3,0, Übergang § 613a 3,0, Abbau 2,0 – siehe Abschnitt 7',
    )
    expect(body).toContain('Von den Verbleib-FTE sind 3,0 FTE nur befristet für das TSA gebunden; danach entfällt der Bedarf (Stranded Capacity).')
    expect(open.text('document')).toContain(
      'Nicht vollständig zugeordnet (Verbleib, TSA-FTE, Übergang und Abbau entsprechen nicht dem IST-FTE): IT-Betrieb',
    )
    // Ohne TSA bleibt die Tabelle mit sieben Spalten
    expect(plainWithout.text('document')).not.toContain('TSA-FTE')
    expect(plainWithout.xml('document')).toContain('<w:gridCol w:w="2700"/>')
  })
})

describe('Hinweis zur Käufer-Niederlassung in Abschnitt 6 des Word-Dokuments', () => {
  const NOTE =
    'Hinweis zur Käufer-Niederlassung: Die Prüfung beruht auf der bankinternen Kompetenzordnung der Bank SE und dient hier nur ' +
    'zur Orientierung; für die Käufer-Niederlassung gilt sie nur, soweit der Erwerber dieselben Regeln anwendet.'
  let buyer: Awaited<ReturnType<typeof readWord>>
  let bankRole: Awaited<ReturnType<typeof readWord>>
  let without: Awaited<ReturnType<typeof readWord>>
  let buyerUnchanged: Awaited<ReturnType<typeof readWord>>

  beforeAll(async () => {
    const soll = buildSoll()
    const word = (tree: OrgTree, cockpit?: CockpitDocumentData) => readWord(tree, [], undefined, IST, META, undefined, cockpit)
    buyer = await word(soll, assembleCockpitData(cockpitInput('buyer')))
    bankRole = await word(soll, assembleCockpitData(cockpitInput('bank')))
    without = await word(soll)
    buyerUnchanged = await word(IST, assembleCockpitData(cockpitInput('buyer')))
  }, 120_000)

  it('hängt den Hinweis im selben kursiven Absatz hinter die Einleitung, genau einmal', () => {
    const body = buyer.text('document')

    expect(body).toContain(`${DOCUMENT_TEXT.governanceIntro} ${NOTE}\n`)
    expect(body.split(NOTE)).toHaveLength(2)
    // Ein Textlauf: Einleitung und Hinweis teilen die kursive, gedämpfte Gestaltung.
    const run = /<w:r>(?:(?!<\/w:r>)[\s\S])*Hinweis zur Käufer-Niederlassung(?:(?!<\/w:r>)[\s\S])*<\/w:r>/.exec(buyer.xml('document'))?.[0]
    expect(run).toContain('Vorprüfung für den Betriebsrat')
    expect(run).toContain('<w:i/>')
  })

  it('lässt Abschnitt 6 für die Bank SE und ohne Cockpit-Daten unverändert und hat ohne Befunde keine Einleitung', () => {
    for (const word of [bankRole, without]) {
      expect(word.text('document')).toContain(`${DOCUMENT_TEXT.governanceIntro}\n`)
      expect(word.xml('document')).not.toContain('Hinweis zur Käufer-Niederlassung')
    }
    // Ohne Befunde im SOLL steht nur die Leermeldung, auch in der Vorlage der Käufer-Niederlassung.
    expect(buyerUnchanged.text('document')).toContain(DOCUMENT_TEXT.governanceEmpty)
    expect(buyerUnchanged.text('document')).not.toContain('Hinweis zur Käufer-Niederlassung')
  })
})
