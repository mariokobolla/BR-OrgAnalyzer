import { describe, expect, it } from 'vitest'
import { LOCALES, type Locale } from '../i18n/locale.ts'
import { SAMPLE_PART_TIME_BANK } from '../sampleData.ts'
import type { DiffFinding, EmployeeNode, OrgTree, PoolFinding } from '../types.ts'
import { analyzeDiff, groupFindingsByNode } from './betrvg.ts'
import { analyzeObsConflicts } from './governance.ts'
import { TILE_HEIGHT } from './orgLayout.ts'
import { OBJECTION_LABEL, TRANSFER_CONSENT_LABELS } from './pool.ts'
import { DEFAULT_STYLE, derivePalette, type PptxStyle } from './pptxStyle.ts'
import {
  LINE_FACTOR,
  TILE_MARGIN,
  buildPoolTile,
  buildTile,
  legendEntries,
  type Tile,
  type TileInput,
} from './pptxTiles.ts'
import { IST, buildSoll } from './testScenario.ts'
import { textWidth } from './textMetrics.ts'
import { addNode, moveNode, setNodeOccupants, updateNode } from './treeEdit.ts'
import { effectiveDepartments, flattenTree, indexTree } from './tree.ts'

const BANK = SAMPLE_PART_TIME_BANK.ist

/** SOLL des Testszenarios mit einer Stelle der Service-Gesellschaft (OBS) unter P002: ein Konflikt mit der Regelungsabrede. */
function sollWithObs(): OrgTree {
  return addNode(buildSoll(), 'P002', 'P008', {
    name: 'Gregor Exempel',
    title: 'Referent Regulatorik',
    grade: 10,
    location: 'SBR',
    department: '',
    isInternal: true,
  })
}

/** Kachel einer Stelle des SOLL mit ihren Prüfpunkten und Konflikten, wie der Export sie baut. */
function sollTile(soll: OrgTree, id: string, overrides: Partial<TileInput> = {}, ist: OrgTree = IST): Tile {
  const diff = analyzeDiff(ist, soll, [])
  const obs = new Set(analyzeObsConflicts(soll).flatMap((conflict) => conflict.nodeIds))
  const node = indexTree(soll).get(id) as EmployeeNode
  return buildTile({
    node,
    mode: 'soll',
    findings: groupFindingsByNode(diff.findings).get(id),
    obsConflict: obs.has(id),
    width: 1.85,
    ...overrides,
  })
}

const istTile = (tree: OrgTree, id: string, overrides: Partial<TileInput> = {}): Tile =>
  buildTile({ node: indexTree(tree).get(id) as EmployeeNode, mode: 'ist', width: 1.85, ...overrides })

const texts = (tile: Tile) => tile.lines.map((line) => line.text)

describe('buildTile: Besetzung', () => {
  it('zeigt ID und Person fett, darunter die Bezeichnung und die Merkmale', () => {
    const tile = istTile(BANK, 'ZV02')
    expect(tile.lines[0]).toMatchObject({ text: 'ZV02 · Sabine Schulz', bold: true })
    expect(texts(tile).join(' ')).toContain('Sachbearbeiterin Inlands- & SEPA-Zahlungsverkehr')
    expect(texts(tile)).toContain('[FRA] [INT] [G9]')
    expect(tile.kind).toBe('plainIst')
  })

  it('kennzeichnet eine vakante Stelle: „Vakant“ kursiv, Rahmen gestrichelt', () => {
    const vacant = updateNode(BANK, 'ZV05', { name: '', personnelNumber: '' })
    const tile = istTile(vacant, 'ZV05')
    expect(tile.lines[0]).toMatchObject({ text: 'ZV05 · Vakant', italic: true })
    expect(tile.kind).toBe('vacant')
    expect(tile.style.dashed).toBe(true)
  })

  it('zeigt bei geteilter Stelle (n:1) „Geteilte Stelle“ und die Anteile der Personen', () => {
    const tile = istTile(BANK, 'ZV04')
    expect(tile.lines[0].text).toBe('ZV04 · Geteilte Stelle')
    const body = texts(tile).join(' ')
    expect(body).toContain('Laura Hoffmann (60\u00A0%)')
    expect(body).toContain('Jonas Richter (40\u00A0%)')
  })

  it('zeigt bei freiem Stellenanteil den besetzten und den freien Anteil', () => {
    const part = setNodeOccupants(BANK, 'ZV04', [{ name: 'Laura Hoffmann', personnelNumber: 'b20004', fte: 0.6, isInternal: true }])
    const body = texts(istTile(part, 'ZV04')).join(' ')
    expect(body).toContain('60\u00A0% besetzt · 40\u00A0% frei')
    expect(body).toContain('[0,6 FTE]')
  })

  it('nennt die Abteilung nur, wenn die Kachel sie zeigen soll, und nicht doppelt zur Bezeichnung', () => {
    const departments = effectiveDepartments(BANK)
    const department = departments.get('ZV02') ?? ''
    expect(department).toBe('Zahlungsverkehr')
    expect(texts(istTile(BANK, 'ZV02', { department })).join(' ')).toContain('Zahlungsverkehr')
    expect(texts(istTile(BANK, 'ZV02', { department: '' })).join(' ')).not.toContain('· Zahlungsverkehr')
    // „Gruppenleitung Zahlungsverkehr“ nennt die Abteilung schon.
    expect(texts(istTile(BANK, 'ZV01', { department })).join(' ')).not.toContain('Zahlungsverkehr · Zahlungsverkehr')
  })

  it('bricht eine lange Bezeichnung auf zwei Zeilen um, wenn Platz ist', () => {
    const lines = texts(istTile(BANK, 'ZV02')).filter((text) => /Inlands|SEPA/.test(text))
    expect(lines.length).toBe(2)
    expect(lines.some((text) => text.endsWith('…'))).toBe(false)
  })

  it('verweist an einer Stelle mit Unterstellten auf der Detail-Folie auf diese Folie', () => {
    const tile = istTile(BANK, 'ZV01', { detailSlide: 7 })
    expect(tile.lines[tile.lines.length - 1]).toMatchObject({ text: '→ Detail: Folie 7', link: 7 })
  })
})

describe('buildTile: Prüfpunkte im SOLL', () => {
  const soll = sollWithObs()

  it('färbt eine Höhergruppierung und nennt die Grades im Badge', () => {
    const tile = sollTile(soll, 'P003')
    expect(tile.kind).toBe('HOEHERGRUPPIERUNG')
    expect(tile.lines[0].text).toBe('Höhergruppierung G9→G10')
  })

  it('färbt eine Versetzung gelb und eine neue vakante Stelle grün gestrichelt', () => {
    const transfer = sollTile(soll, 'P004')
    expect(transfer.kind).toBe('VERSETZUNG_99')
    expect(transfer.lines[0].text).toBe('Versetzung § 99')
    const vacancy = sollTile(soll, 'P007')
    expect(vacancy.kind).toBe('NEUE_STELLE_93')
    expect(vacancy.style.dashed).toBe(true)
    expect(texts(vacancy)).toContain('P007 · Vakant')
    expect(vacancy.lines[0].text).toBe('Neue Stelle § 93')
  })

  it('zeigt Änderungen außerhalb der BR-Zuständigkeit grau gestrichelt', () => {
    const tile = sollTile(soll, 'P006')
    expect(tile.kind).toBe('outside')
    expect(tile.style.dashed).toBe(true)
    expect(tile.lines[0].text).toContain('außerhalb BR')
  })

  it('hebt einen Konflikt mit der Regelungsabrede (OBS) rot und dick hervor, auch an der Führungskraft', () => {
    for (const id of ['P008', 'P002']) {
      const tile = sollTile(soll, id)
      expect(tile.kind).toBe('obs')
      expect(tile.lines[0].text).toMatch(/^OBS-Konflikt/)
      expect(tile.style.borderWidth).toBeGreaterThanOrEqual(3)
    }
  })

  it('lässt bei mehreren Prüfpunkten den ranghöchsten die Farbe bestimmen und nennt alle im Badge', () => {
    const both = moveNode(updateNode(IST, 'P003', { grade: 10 }), 'P003', 'P001')
    const tile = sollTile(both, 'P003', { width: 3 })
    expect(tile.kind).toBe('VERSETZUNG_99')
    expect(tile.lines[0].text).toBe('Versetzung § 99 · Höhergruppierung G9→G10')
    // Auf einer schmalen Kachel wird das Badge gekürzt.
    expect(sollTile(both, 'P003', { width: 1.5 }).lines[0].text.endsWith('…')).toBe(true)
  })

  it('nennt bei leitenden Angestellten die Mitteilung nach § 105 statt § 99 und kennzeichnet die Stelle', () => {
    const executive = (tree: OrgTree) => updateNode(tree, 'P003', { isExecutive: true })
    const both = moveNode(updateNode(executive(IST), 'P003', { grade: 10 }), 'P003', 'P001')
    const tile = sollTile(both, 'P003', { width: 3 }, executive(IST))
    expect(tile.lines[0].text).toBe('Mitteilung § 105')
    expect(texts(tile)).toContain('[FRA] [INT] [LA] [G10]')
    expect(texts(sollTile(both, 'P003', { width: 3, locale: 'en' }, executive(IST)))).toContain('[FRA] [INT] [EXEC] [G10]')
  })

  it('bleibt ohne Prüfpunkt weiß; außerhalb der BR-Zuständigkeit hellgrau', () => {
    expect(sollTile(soll, 'P001').kind).toBe('plain')
    const unchanged = buildTile({ node: indexTree(IST).get('P006') as EmployeeNode, mode: 'soll', findings: [], width: 1.85 })
    expect(unchanged.kind).toBe('notBr')
  })

  it('färbt das IST nie nach Prüfpunkten', () => {
    expect(istTile(soll, 'P003').kind).toBe('plainIst')
    expect(istTile(soll, 'P007').kind).toBe('vacant')
  })
})

describe('buildTile: der Text passt immer in die Kachel', () => {
  const soll = sollWithObs()
  const shared = setNodeOccupants(BANK, 'ZV08', [
    { name: 'Nina Neumann-Langenscheidt', personnelNumber: 'b1', fte: 0.5, isInternal: true },
    { name: 'Mia Weber-Hohenzollern', personnelNumber: 'b2', fte: 0.3, isInternal: true },
  ])
  const cases: { tree: OrgTree; mode: 'ist' | 'soll'; findings?: Map<string, DiffFinding[]> }[] = [
    { tree: BANK, mode: 'ist' },
    { tree: shared, mode: 'ist' },
    { tree: soll, mode: 'soll', findings: groupFindingsByNode(analyzeDiff(IST, soll, []).findings) },
    {
      tree: shared,
      mode: 'soll',
      findings: groupFindingsByNode(analyzeDiff(BANK, shared, []).findings),
    },
  ]

  it.each([1.5, 1.65, 1.85, 2.05])('bei Kachelbreite %s Zoll: jede Zeile passt in die Breite, alle Zeilen in die Höhe (in allen Sprachen)', (width) => {
    const inner = width - (2 * TILE_MARGIN.x) / 72
    const available = TILE_HEIGHT * 72 - 2 * TILE_MARGIN.y
    let checked = 0
    for (const locale of LOCALES) {
      for (const { tree, mode, findings } of cases) {
        for (const node of flattenTree(tree)) {
          const tile = buildTile({ node, mode, findings: findings?.get(node.id), width, detailSlide: 12, department: 'Abteilung mit langem Namen', locale })
          for (const line of tile.lines) expect(textWidth(line.text, line.size, line.bold)).toBeLessThanOrEqual(inner)
          expect(tile.lines.reduce((sum, line) => sum + line.size * LINE_FACTOR, 0)).toBeLessThanOrEqual(available)
          expect(tile.lines.every((line) => line.size >= 7.5)).toBe(true)
          expect(tile.lines[tile.lines.length - 1].link).toBe(12)
          checked++
        }
      }
    }
    expect(checked).toBeGreaterThan(90)
  })
})

describe('buildTile: Sprachen', () => {
  const soll = sollWithObs()
  const deck = (locale: Locale, id: string, overrides: Partial<TileInput> = {}) => sollTile(soll, id, { locale, ...overrides })

  it('lässt Deutsch ohne Angabe und mit „de“ gleich', () => {
    for (const id of ['P001', 'P003', 'P004', 'P006', 'P007', 'P008']) expect(deck('de', id)).toEqual(sollTile(soll, id))
    expect(istTile(BANK, 'ZV04', { locale: 'de' })).toEqual(istTile(BANK, 'ZV04'))
  })

  it.each([
    ['en', 'Higher grading G9→G10', 'Transfer § 99', 'New position § 93', /^OBS conflict/, 'outside BR', 'P007 · Vacant'],
    ['fr', 'Reclass. à la hausse G9→G10', 'Mutation § 99', 'Nouveau poste § 93', /^Conflit OBS/, 'hors BR', 'P007 · Vacant'],
  ] as const)('beschriftet die Prüfpunkte im SOLL (%s)', (locale, higher, transfer, vacancy, obs, outside, vacant) => {
    expect(deck(locale, 'P003').lines[0].text).toBe(higher)
    expect(deck(locale, 'P004').lines[0].text).toBe(transfer)
    expect(deck(locale, 'P007').lines[0].text).toBe(vacancy)
    expect(texts(deck(locale, 'P007'))).toContain(vacant)
    expect(deck(locale, 'P008').lines[0].text).toMatch(obs)
    expect(deck(locale, 'P006').lines[0].text).toContain(outside)
    // Die Art der Kachel und damit ihre Farbe hängt nicht von der Sprache ab.
    for (const id of ['P003', 'P004', 'P006', 'P007', 'P008']) expect(deck(locale, id).kind).toBe(deck('de', id).kind)
  })

  it('nennt mehrere Prüfpunkte in der Sprache und kürzt auf einer schmalen Kachel mit „…“', () => {
    const both = moveNode(updateNode(IST, 'P003', { grade: 10 }), 'P003', 'P001')
    expect(sollTile(both, 'P003', { width: 3, locale: 'en' }).lines[0].text).toBe('Transfer § 99 · Higher grading G9→G10')
    expect(sollTile(both, 'P003', { width: 3, locale: 'fr' }).lines[0].text).toBe('Mutation § 99 · Reclass. à la hausse G9→G10')
    expect(sollTile(both, 'P003', { width: 1.5, locale: 'fr' }).lines[0].text.endsWith('…')).toBe(true)
  })

  it.each([
    ['en', 'ZV04 · Shared position', ['Laura Hoffmann (60%)', 'Jonas Richter (40%)'], '60% filled · 40% free', '[0.6 FTE]', '→ Detail: slide 7'],
    [
      'fr',
      'ZV04 · Poste partagé',
      ['Laura Hoffmann (60\u00A0%)', 'Jonas Richter (40\u00A0%)'],
      '60\u00A0% occupé · 40\u00A0% libre',
      '[0,6 ETP]',
      '→ Détail\u00A0: diapositive 7',
    ],
  ] as const)('beschriftet die Besetzung in der Sprache (%s): Anteile, freie Anteile, Einheit und Verweis', (locale, shared, shares, free, unit, link) => {
    const sharedTile = istTile(BANK, 'ZV04', { locale })
    expect(sharedTile.lines[0].text).toBe(shared)
    for (const share of shares) expect(texts(sharedTile).join(' ')).toContain(share)

    const part = setNodeOccupants(BANK, 'ZV04', [{ name: 'Laura Hoffmann', personnelNumber: 'b20004', fte: 0.6, isInternal: true }])
    const body = texts(istTile(part, 'ZV04', { locale })).join(' ')
    expect(body).toContain(free)
    expect(body).toContain(unit)

    const tile = istTile(BANK, 'ZV01', { detailSlide: 7, locale })
    expect(tile.lines[tile.lines.length - 1]).toMatchObject({ text: link, link: 7 })
    // Name, Bezeichnung und Merkmale sind Eingaben und bleiben unverändert.
    expect(texts(istTile(BANK, 'ZV02', { locale })).join(' ')).toContain('Sachbearbeiterin Inlands- & SEPA-Zahlungsverkehr')
    expect(texts(istTile(BANK, 'ZV02', { locale }))).toContain('[FRA] [INT] [G9]')
  })
})

describe('legendEntries', () => {
  it('führt nur vorkommende Arten auf, Alarme zuerst und dann nach Rang', () => {
    const entries = legendEntries(['vacant', 'HOEHERGRUPPIERUNG', 'plain', 'VERSETZUNG_99', 'obs', 'plainIst'])
    expect(entries.map((entry) => entry.kind)).toEqual(['obs', 'VERSETZUNG_99', 'HOEHERGRUPPIERUNG', 'vacant'])
    expect(entries[0].label).toContain('OBS')
    expect(entries[3].style.dashed).toBe(true)
  })

  it('ist ohne besondere Kacheln leer', () => {
    expect(legendEntries(['plain', 'plainIst'])).toEqual([])
  })

  it('nennt die Arten in der Sprache, in derselben Reihenfolge und mit denselben Farben', () => {
    const kinds = ['vacant', 'HOEHERGRUPPIERUNG', 'VERSETZUNG_99', 'obs'] as const
    const german = legendEntries(kinds)
    const english = legendEntries(kinds, undefined, 'en')
    const french = legendEntries(kinds, undefined, 'fr')
    expect(english.map((entry) => entry.label)).toEqual(['OBS conflict (Regelungsabrede)', 'Transfer (§ 99 BetrVG)', 'Higher grading (§ 99 BetrVG)', 'Vacant position'])
    expect(french.map((entry) => entry.label)).toEqual(['Conflit OBS (Regelungsabrede)', 'Mutation (§ 99 BetrVG)', 'Reclassement à la hausse (§ 99 BetrVG)', 'Poste vacant'])
    for (const entries of [english, french]) {
      expect(entries.map(({ kind, style }) => [kind, style])).toEqual(german.map(({ kind, style }) => [kind, style]))
    }
  })
})

describe('buildPoolTile', () => {
  const base: PoolFinding = {
    kind: 'VERBLEIB_POOL',
    nodeId: 'ZV05',
    brRelevant: true,
    poolIndex: 0,
    personName: 'Jan Klein',
    personnelNumber: 'b20005',
    oldTitle: 'Sachbearbeiter Inlands- & SEPA-Zahlungsverkehr',
    oldGrade: 8,
    oldLocation: 'FRA',
    oldDepartment: 'Zahlungsverkehr',
    isInternal: true,
  }
  const build = (finding: PoolFinding, fte?: number) => buildPoolTile({ finding, fte, width: 3, height: 0.84 })

  it('zeigt Pool 1 bernsteinfarben mit „Verbleib ungeklärt“ und der bisherigen Stelle', () => {
    const tile = build(base, 0.6)
    expect(tile.kind).toBe('pool1')
    expect(tile.lines[0]).toMatchObject({ text: 'Jan Klein', bold: true })
    expect(texts(tile).join(' ')).toContain('bisher ZV05 Sachbearbeiter')
    expect(texts(tile)).toContain('[FRA] [INT] [G8] [0,6 FTE]')
    expect(texts(tile)).toContain('Verbleib ungeklärt')
  })

  it('kennzeichnet den Widerspruch nach § 613a Abs. 6 BGB in Pool 1', () => {
    const tile = build({ ...base, objected613a: true })
    expect(tile.kind).toBe('pool1Objection')
    expect(texts(tile)).toContain(OBJECTION_LABEL)
  })

  it('zeigt Pool 2 mit Stand der Zustimmung und Zielstelle', () => {
    const open = build({ ...base, transfer: true })
    expect(open.kind).toBe('pool2')
    expect(texts(open)).toContain(TRANSFER_CONSENT_LABELS.pending)
    const planned = build({ ...base, transfer: true, transferConsent: 'consented', suggestedTargetId: 'N010' })
    expect(texts(planned)).toContain(`${TRANSFER_CONSENT_LABELS.consented} · Zielstelle N010`)
  })

  it('stellt Personen außerhalb der BR-Zuständigkeit grau gestrichelt dar und kürzt Hinweise zuerst', () => {
    expect(build({ ...base, brRelevant: false }).kind).toBe('outside')
    const noted = build({ ...base, note: 'Netto-Abbau laut SOLL-TOM, Funktionsblock „Inlands- & SEPA-Zahlungsverkehr“' })
    expect(noted.lines[noted.lines.length - 1].italic).toBe(true)
    expect(noted.lines.reduce((sum, line) => sum + line.size * LINE_FACTOR, 0)).toBeLessThanOrEqual(0.84 * 72 - 2 * TILE_MARGIN.y)
    // Auf einer niedrigeren Kachel fällt zuerst der Hinweis weg.
    const low = buildPoolTile({ finding: { ...base, note: 'Hinweis' }, width: 3, height: 0.6 })
    expect(texts(low)).not.toContain('Hinweis')
    expect(texts(low)).toContain('Verbleib ungeklärt')
  })

  it.each([
    [
      'en',
      'Retention unresolved',
      'formerly ZV05 Sachbearbeiter',
      '[FRA] [INT] [G8] [0.6 FTE]',
      'Objection § 613a para. 6',
      'Open – objection still possible',
      'Waiver of objection declared · Target position N010',
      'Objection possible until 18/01/2027',
    ],
    [
      'fr',
      'Maintien non résolu',
      'précédemment ZV05 Sachbearbeiter',
      '[FRA] [INT] [G8] [0,6 ETP]',
      'Opposition § 613a al. 6',
      'Ouvert – opposition encore possible',
      'Renonciation à l’opposition déclarée · Poste cible N010',
      'Opposition possible jusqu’au 18/01/2027',
    ],
  ] as const)('beschriftet die Pool-Kacheln in der Sprache (%s)', (locale, open, former, features, objection, pending, planned, deadline) => {
    const tileOf = (finding: PoolFinding, fte?: number) => buildPoolTile({ finding, fte, width: 3, height: 0.84, locale })
    const pool1 = tileOf(base, 0.6)
    expect(pool1.kind).toBe('pool1')
    expect(texts(pool1)).toContain(open)
    expect(texts(pool1).join(' ')).toContain(former)
    expect(texts(pool1)).toContain(features)
    expect(texts(tileOf({ ...base, objected613a: true }))).toContain(objection)
    expect(texts(tileOf({ ...base, transfer: true }))).toContain(pending)
    expect(texts(tileOf({ ...base, transfer: true, transferConsent: 'consented', suggestedTargetId: 'N010' })).join(' ')).toContain(planned)
    // Offener Stand mit Zugang der Unterrichtung: Fristende (ein Monat, 17.01.2027 ist ein Sonntag, also Montag)
    expect(texts(tileOf({ ...base, transfer: true, transferNoticeDate: '2026-12-17' })).join(' ')).toContain(deadline)
    // Der Name ist eine Eingabe und bleibt.
    expect(pool1.lines[0]).toMatchObject({ text: 'Jan Klein', bold: true })
  })
})

describe('Kacheln mit dem Stil eines Design-Profils', () => {
  const palette = derivePalette({
    dk1: '000000', lt1: 'FFFFFF', dk2: '1A2B3C', lt2: 'F0F0E8', accent1: '7FB3D5', accent2: '2F6F9F', accent3: 'D9822B',
    accent4: '6B8E23', accent5: '8E44AD', accent6: 'C0392B', hlink: '0563C1', folHlink: '954F72',
  })
  const wide: PptxStyle = { ...DEFAULT_STYLE, font: 'Lato', widthFactor: 1.1, palette }

  it('färbt die neutralen Arten mit den abgeleiteten Farben der Vorlage, die Signalarten nicht', () => {
    const neutral = istTile(BANK, 'ZV02', { style: wide })
    expect(neutral.kind).toBe('plainIst')
    expect(neutral.style.fill).toBe(palette.kinds.plainIst.fill)
    expect(neutral.style.border).toBe(palette.kinds.plainIst.border)
    expect(neutral.style.fill).not.toBe(istTile(BANK, 'ZV02').style.fill)
    expect(neutral.lines.some((line) => line.color === palette.tile.dark)).toBe(true)

    const soll = sollWithObs()
    const neutralKinds = ['plain', 'plainIst', 'notBr', 'vacant', 'outside']
    const signalKinds = new Set<string>()
    let neutralChecked = 0
    for (const { id } of flattenTree(soll)) {
      const standard = sollTile(soll, id)
      const designed = sollTile(soll, id, { style: wide })
      expect(designed.kind).toBe(standard.kind)
      if (neutralKinds.includes(designed.kind)) {
        expect(designed.style.fill, `${id} (${designed.kind})`).toBe(palette.kinds[designed.kind as keyof typeof palette.kinds].fill)
        neutralChecked++
      } else {
        // Die Farben der Prüfpunkte (Versetzung, Vakanz, OBS …) gelten in jedem Design.
        expect(designed.style, `${id} (${designed.kind})`).toEqual(standard.style)
        signalKinds.add(designed.kind)
      }
    }
    expect(neutralChecked).toBeGreaterThan(0)
    expect(signalKinds).toContain('obs')
    expect(signalKinds.size).toBeGreaterThanOrEqual(2)
  })

  it('lässt die Farben der Pools und der Pool-Hinweise unverändert', () => {
    const finding: PoolFinding = {
      kind: 'VERBLEIB_POOL', nodeId: 'ZV05', brRelevant: true, poolIndex: 0, personName: 'Jan Klein', personnelNumber: '', oldTitle: 'Sachbearbeiter',
      oldGrade: 8, oldLocation: 'FRA', oldDepartment: 'Zahlungsverkehr', isInternal: true,
    }
    const standard = buildPoolTile({ finding, width: 3, height: 0.84 })
    const designed = buildPoolTile({ finding, width: 3, height: 0.84, style: wide })
    expect(designed.style).toEqual(standard.style)
    expect(buildPoolTile({ finding: { ...finding, transfer: true }, width: 3, height: 0.84, style: wide }).style.border).toBe('4F46E5')
  })

  it('färbt die Legende der neutralen Arten mit dem Stil, die der Signalarten nicht', () => {
    const entries = legendEntries(['vacant', 'VERSETZUNG_99', 'notBr'], palette)
    const standard = legendEntries(['vacant', 'VERSETZUNG_99', 'notBr'])
    expect(entries.map((entry) => entry.label)).toEqual(standard.map((entry) => entry.label))
    expect(entries.find((entry) => entry.kind === 'VERSETZUNG_99')?.style).toEqual(standard.find((entry) => entry.kind === 'VERSETZUNG_99')?.style)
    expect(entries.find((entry) => entry.kind === 'vacant')?.style.border).toBe(palette.kinds.vacant.border)
    expect(entries.find((entry) => entry.kind === 'vacant')?.style.dashed).toBe(true)
  })

  it('kürzt Text mit dem Breitenfaktor der Schrift: Jede Zeile passt auch in der breiteren Schrift in die Kachel', () => {
    const soll = sollWithObs()
    let checked = 0
    for (const { id } of flattenTree(soll)) {
      for (const width of [1.5, 1.85, 2.05]) {
        const tile = sollTile(soll, id, { width, style: wide, department: 'Abteilung mit langem Namen' })
        for (const line of tile.lines) {
          expect(textWidth(line.text, line.size, line.bold, 1.1), `${id} ${width}: ${line.text}`).toBeLessThanOrEqual(width - (2 * TILE_MARGIN.x) / 72)
          checked++
        }
      }
    }
    expect(checked).toBeGreaterThan(30)
  })

  it('kürzt mit dem Breitenfaktor früher als ohne', () => {
    const node = { ...(indexTree(BANK).get('ZV02') as EmployeeNode), title: 'Sachbearbeiterin Inlands- und SEPA-Zahlungsverkehr der Zentrale Süd' }
    const standard = buildTile({ node, mode: 'ist', width: 1.5 })
    const designed = buildTile({ node, mode: 'ist', width: 1.5, style: wide })
    const characters = (tile: Tile) => tile.lines.reduce((sum, line) => sum + line.text.length, 0)
    expect(characters(designed)).toBeLessThanOrEqual(characters(standard))
    expect(designed.lines.some((line) => line.text.endsWith('…')) || characters(designed) < characters(standard)).toBe(true)
  })
})
