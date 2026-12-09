import { describe, expect, it } from 'vitest'
import type { EmployeeNode, MeetingMeta, OrgTree, PositionOccupant } from '../types.ts'
import type { Locale } from '../i18n/locale.ts'
import {
  MANDATE_PRECONDITION_KEYS,
  buildPostingLetter,
  buildPostingMonitor,
  buildUpOverview,
  calculateMandateTracker,
  checkEntitlements,
  entitlementAlarm,
  mandatePreconditions,
  mandatePreconditionsIntro,
  mandateRuleText,
  mandateUrgency,
  postingRequestText,
} from './mandate.ts'

function node(id: string, fields: Partial<EmployeeNode> = {}, children: EmployeeNode[] = []): EmployeeNode {
  return {
    id,
    name: '',
    title: 'Sachbearbeiter/in',
    grade: 9,
    location: 'FRA',
    department: '',
    isInternal: true,
    isBrRelevant: true,
    managerId: null,
    children,
    ...fields,
  }
}

/** Stelle mit einer Person (Form der Einzelbesetzung: Name, Personalnummer, Arbeitszeitanteil am Knoten). */
function seat(
  id: string,
  name: string,
  personnelNumber: string | undefined,
  fields: Partial<EmployeeNode> = {},
  children: EmployeeNode[] = [],
): EmployeeNode {
  return node(id, { name, ...(personnelNumber ? { personnelNumber } : {}), ...fields }, children)
}

function person(name: string, personnelNumber: string | undefined, fte = 1, isInternal = true): PositionOccupant {
  return { name, ...(personnelNumber ? { personnelNumber } : {}), fte, isInternal }
}

type TrackerMeta = Pick<MeetingMeta, 'transferDate' | 'electionCommitteeAppointed' | 'mandateExtended'>

function track(meta: TrackerMeta, today: string, locale?: Locale) {
  const tracker = calculateMandateTracker(meta, today, locale)
  expect(tracker).not.toBeNull()
  return tracker!
}

describe('Fristenwächter des Übergangsmandats (§ 21a Abs. 1 BetrVG)', () => {
  const META = { transferDate: '2027-01-01' }

  it('liefert null ohne gültigen Stichtag und bei ungültigem Datum von heute', () => {
    expect(calculateMandateTracker({}, '2027-02-09')).toBeNull()
    expect(calculateMandateTracker({ transferDate: '2027-02-30' }, '2027-02-09')).toBeNull()
    expect(calculateMandateTracker({ transferDate: '01.01.2027' }, '2027-02-09')).toBeNull()
    expect(calculateMandateTracker(META, 'heute')).toBeNull()
  })

  it('rechnet das Fristende als Stichtag plus sechs Monate (zwölf bei Verlängerung) und zählt die Tage', () => {
    const tracker = track(META, '2027-02-09')
    expect(tracker).toMatchObject({
      transferDate: '2027-01-01',
      baseEndDate: '2027-07-01',
      extendedEndDate: '2028-01-01',
      endDate: '2027-07-01',
      extended: false,
      electionCommitteeAppointed: false,
      daysLeft: 142,
      daysElapsed: 39,
      totalDays: 181,
      notStarted: false,
      urgency: 'green',
      hint: null,
    })
    expect(tracker.daysElapsed + tracker.daysLeft).toBe(tracker.totalDays)
    expect(tracker.progress).toBeCloseTo(39 / 181)
    expect(tracker.text).toBe('Übergangsmandat: noch 142 Tage (bis 01.07.2027)')

    const extended = track({ ...META, mandateExtended: true }, '2027-02-09')
    expect(extended).toMatchObject({ extended: true, endDate: '2028-01-01', daysLeft: 326, totalDays: 365 })
    expect(extended.text).toBe('Übergangsmandat: noch 326 Tage (bis 01.01.2028) · verlängert um sechs Monate')
  })

  it('klemmt das Fristende auf den letzten Tag eines kürzeren Monats (31.08. → 28.02., im Schaltjahr 29.02.)', () => {
    expect(track({ transferDate: '2026-08-31' }, '2026-09-01')).toMatchObject({ baseEndDate: '2027-02-28', extendedEndDate: '2027-08-31' })
    expect(track({ transferDate: '2027-08-31' }, '2027-09-01')).toMatchObject({ baseEndDate: '2028-02-29', extendedEndDate: '2028-08-31' })
    expect(track({ transferDate: '2026-12-31' }, '2027-01-01')).toMatchObject({ baseEndDate: '2027-06-30', extendedEndDate: '2027-12-31' })
    expect(track({ transferDate: '2028-02-29' }, '2028-03-01')).toMatchObject({ baseEndDate: '2028-08-29', extendedEndDate: '2029-02-28' })
  })

  it.each([
    ['2027-04-01', 91, 'green'],
    ['2027-04-02', 90, 'yellow'],
    ['2027-05-01', 61, 'yellow'],
    ['2027-05-02', 60, 'red'],
    ['2027-07-01', 0, 'red'],
    ['2027-07-02', -1, 'expired'],
  ] as const)('zeigt am %s (%i Tage übrig) die Ampel „%s“', (today, daysLeft, urgency) => {
    expect(track(META, today)).toMatchObject({ daysLeft, urgency })
    expect(mandateUrgency(daysLeft)).toBe(urgency)
  })

  it('formuliert Statuszeile und Hinweis je Ampelfarbe', () => {
    expect(track(META, '2027-04-01').hint).toBeNull()

    const yellow = track(META, '2027-04-02')
    expect(yellow.hint).toBe(
      'Dringend: Wahlvorstand bestellen. Der Betriebsrat muss unverzüglich Wahlvorstände bestellen (§ 21a Abs. 1 BetrVG); ' +
        'das Übergangsmandat endet spätestens am 01.07.2027.',
    )

    const red = track(META, '2027-05-02')
    expect(red.hint).toContain('Gefahr eines betriebsratslosen Zustands')
    expect(red.hint).toContain('Verlängerung um bis zu sechs weitere Monate')

    // Ist das Mandat schon verlängert, gibt es keine weitere Verlängerung.
    const extendedRed = track({ ...META, mandateExtended: true }, '2027-11-10')
    expect(extendedRed).toMatchObject({ urgency: 'red', daysLeft: 52 })
    expect(extendedRed.hint).toContain('Gefahr eines betriebsratslosen Zustands')
    expect(extendedRed.hint).not.toContain('Verlängerung')

    expect(track(META, '2027-06-30').text).toBe('Übergangsmandat: noch 1 Tag (bis 01.07.2027)')
    expect(track(META, '2027-07-01').text).toBe('Übergangsmandat: endet heute (01.07.2027)')
    const expired = track(META, '2027-07-12')
    expect(expired.text).toBe('Übergangsmandat: abgelaufen (Fristende 01.07.2027, vor 11 Tagen)')
    expect(expired.hint).toContain('endete mit Ablauf des 01.07.2027')
    // Der Fortschrittsbalken bleibt bei 100 %, auch wenn die Frist längst abgelaufen ist.
    expect(expired).toMatchObject({ progress: 1, daysElapsed: 192, totalDays: 181 })
  })

  it('erkennt einen Stichtag in der Zukunft: Die Frist läuft noch nicht', () => {
    const tracker = track(META, '2026-12-12')
    expect(tracker).toMatchObject({ notStarted: true, daysElapsed: 0, progress: 0, urgency: 'green', hint: null, daysLeft: 201 })
    expect(tracker.text).toBe('Übergangsmandat: Stichtag 01.01.2027 in 20 Tagen (Frist bis 01.07.2027)')

    // Am Stichtag selbst beginnt die Frist.
    expect(track(META, '2027-01-01')).toMatchObject({ notStarted: false, daysElapsed: 0, daysLeft: 181 })
    expect(track(META, '2026-12-31').text).toBe('Übergangsmandat: Stichtag 01.01.2027 in 1 Tag (Frist bis 01.07.2027)')
  })

  it('ersetzt bei bestelltem Wahlvorstand den Hinweis durch den neutralen Status, die Farbe bleibt', () => {
    const appointed = { ...META, electionCommitteeAppointed: true }
    const red = track(appointed, '2027-05-02')
    expect(red).toMatchObject({ urgency: 'red', electionCommitteeAppointed: true, hint: null })
    expect(red.text).toBe('Übergangsmandat: noch 60 Tage (bis 01.07.2027) · Wahlvorstand bestellt')
    expect(track(appointed, '2027-04-02')).toMatchObject({ urgency: 'yellow', hint: null })
    expect(track({ ...appointed, mandateExtended: true }, '2027-05-02').text).toBe(
      'Übergangsmandat: noch 244 Tage (bis 01.01.2028) · verlängert um sechs Monate · Wahlvorstand bestellt',
    )
  })

  it('schreibt Datum und Texte in der Sprache der Oberfläche', () => {
    expect(track(META, '2027-02-09', 'en').text).toBe('Transitional mandate: 142 days left (until 01/07/2027)')
    expect(track(META, '2027-02-09', 'fr').text).toBe('Mandat transitoire\u00A0: encore 142 jours (jusqu’au 01/07/2027)')
    expect(track(META, '2027-06-30', 'fr').text).toBe('Mandat transitoire\u00A0: encore 1 jour (jusqu’au 01/07/2027)')
    expect(track(META, '2027-05-02', 'en').hint).toContain('Risk of having no works council')
    expect(track(META, '2027-05-02', 'fr').hint).toContain('Risque d’absence de comité d’entreprise')
    expect(track({ ...META, electionCommitteeAppointed: true, mandateExtended: true }, '2027-02-09', 'en').text).toBe(
      'Transitional mandate: 326 days left (until 01/01/2028) · extended by six months · election committee appointed',
    )
    for (const locale of ['en', 'fr'] as const) {
      const expired = track(META, '2027-07-12', locale)
      expect(`${expired.text} ${expired.hint}`).not.toMatch(/Übergangsmandat|Betriebsrat|Wahlvorstand|Tagen/)
    }
  })
})

describe('Voraussetzungen und Regel des Übergangsmandats', () => {
  it('nennt die Voraussetzungen zum Bestätigen und die Regel „spätestens sechs Monate, verlängerbar“', () => {
    const preconditions = mandatePreconditions()
    expect(preconditions).toHaveLength(MANDATE_PRECONDITION_KEYS.length)
    expect(preconditions[0]).toContain('§ 1 Abs. 1 Satz 1 BetrVG')
    expect(preconditions[0]).toContain('mindestens fünf ständige wahlberechtigte Arbeitnehmer, von denen drei wählbar sind')
    expect(preconditions[1]).toContain('nicht in einen Betrieb eingegliedert')
    expect(mandatePreconditionsIntro()).toContain('bitte bestätigen')

    const rule = mandateRuleText()
    expect(rule).toContain('spätestens sechs Monate nach Wirksamwerden der Spaltung')
    expect(rule).toContain('um weitere sechs Monate verlängern')
    expect(rule).toContain('unverzüglich Wahlvorstände')
    expect(rule).not.toMatch(/mindestens (sechs|6) Monate/)
  })

  it('liefert die Texte auch englisch und französisch', () => {
    expect(mandatePreconditions('en')).toHaveLength(2)
    expect(mandatePreconditions('fr')[0]).toContain('§ 1 al. 1 phrase 1 BetrVG')
    expect(mandateRuleText('en')).toContain('at the latest six months')
    expect(mandateRuleText('fr')).toContain('au plus tard six mois')
  })
})

describe('Besitzstands-Radar (§ 613a Abs. 1 BGB)', () => {
  const ALARM =
    '⚠ Besitzstandsverletzung gem. § 613a Abs. 1 BGB: Die vorgesehene Eingruppierung bei der Käufer-Niederlassung unterschreitet die bisherigen Arbeitsvertragsbedingungen.'
  const BASE: Partial<EmployeeNode> = { title: 'Referent Zahlungsverkehr', grade: 10, location: 'FRA' }
  const IST: OrgTree = [seat('P001', 'Anna Muster', 'a1', BASE)]
  const check = (buyer: Partial<EmployeeNode>, ist: OrgTree = IST) =>
    checkEntitlements(ist, [seat('P001', 'Anna Muster', 'a1', { ...BASE, ...buyer })])

  it('ist ohne Unterschreitung still: gleicher oder höherer Grade, gleicher oder höherer Arbeitszeitanteil', () => {
    expect(check({})).toEqual([])
    expect(check({ grade: 11 })).toEqual([])
    expect(check({}, [seat('P001', 'Anna Muster', 'a1', { ...BASE, fte: 0.6 })])).toEqual([])
    // Schreibweisen desselben Standorts und derselben Bezeichnung sind keine Abweichung
    expect(check({ location: 'Frankfurt', title: '  referent  zahlungsverkehr ' })).toEqual([])
  })

  it('warnt mit dem vorgeschriebenen Alarm, wenn der Grade niedriger ist', () => {
    expect(check({ grade: 9 })).toEqual([
      {
        person: 'Anna Muster',
        personnelNumber: 'a1',
        istNodeId: 'P001',
        buyerNodeId: 'P001',
        viaProposal: false,
        oldGrade: 10,
        newGrade: 9,
        oldFte: 1,
        newFte: 1,
        kinds: ['grade_lower'],
        severity: 'warning',
        text: ALARM,
        detail: 'Eingruppierung G10 → G9',
      },
    ])
    expect(entitlementAlarm()).toBe(ALARM)
  })

  it('meldet bei unbekanntem Grade (null, z. B. AT) keine Unterschreitung', () => {
    expect(check({ grade: null })).toEqual([])
    expect(check({ grade: 9 }, [seat('P001', 'Anna Muster', 'a1', { ...BASE, grade: null })])).toEqual([])
    expect(check({ grade: null }, [seat('P001', 'Anna Muster', 'a1', { ...BASE, grade: null })])).toEqual([])
  })

  it('warnt auch bei niedrigerem Arbeitszeitanteil, nicht bei Rundungsrauschen', () => {
    const [finding] = check({ fte: 0.6 })
    expect(finding).toMatchObject({ kinds: ['fte_lower'], severity: 'warning', text: ALARM, oldFte: 1, newFte: 0.6, detail: 'Arbeitszeitanteil 1,0 → 0,6 FTE' })
    expect(check({ fte: 0.1 + 0.2 }, [seat('P001', 'Anna Muster', 'a1', { ...BASE, fte: 0.3 })])).toEqual([])
  })

  it('weist abweichende Bezeichnung und abweichenden Standort nur als Hinweis aus', () => {
    const [title] = check({ title: 'Sachbearbeiter/in' })
    expect(title).toMatchObject({ kinds: ['title_changed'], severity: 'info', detail: 'Stellenbezeichnung „Referent Zahlungsverkehr“ → „Sachbearbeiter/in“' })
    expect(title.text).toMatch(/^Hinweis zum Besitzstand \(§ 613a Abs\. 1 BGB\): Die Stellenbezeichnung/)
    expect(title.text).not.toContain('Besitzstandsverletzung')

    const [location] = check({ location: 'Hamburg' })
    expect(location).toMatchObject({ kinds: ['location_changed'], severity: 'info', detail: 'Standort FRA → HAM' })
    expect(location.text).toContain('Der Standort bei der Käufer-Niederlassung weicht vom bisherigen ab')

    const [both] = check({ title: 'Sachbearbeiter/in', location: 'HAM' })
    expect(both).toMatchObject({ kinds: ['title_changed', 'location_changed'], severity: 'info' })
    expect(both.text).toContain('Stellenbezeichnung und Standort')
  })

  it('führt bei Unterschreitung auch die übrigen Abweichungen auf; der Alarm bleibt der vorgeschriebene', () => {
    const [finding] = check({ grade: 8, fte: 0.8, title: 'Sachbearbeiter/in', location: 'DUS' })
    expect(finding.kinds).toEqual(['grade_lower', 'fte_lower', 'title_changed', 'location_changed'])
    expect(finding.severity).toBe('warning')
    expect(finding.text).toBe(ALARM)
    expect(finding.detail).toBe(
      'Eingruppierung G10 → G8 · Arbeitszeitanteil 1,0 → 0,8 FTE · ' +
        'Stellenbezeichnung „Referent Zahlungsverkehr“ → „Sachbearbeiter/in“ · Standort FRA → DUS',
    )
  })

  it('prüft auch Besetzungsvorschläge (viaProposal), nicht nur Stelleninhaber', () => {
    const buyer: OrgTree = [
      node('P001', { ...BASE, grade: 8, suggestedOccupants: [person('Anna Muster', 'a1')] }),
    ]
    expect(checkEntitlements(IST, buyer)).toEqual([
      expect.objectContaining({ person: 'Anna Muster', viaProposal: true, kinds: ['grade_lower'], oldGrade: 10, newGrade: 8 }),
    ])
  })

  it('ordnet über Personalnummer, sonst über den Namen zu; zwei verschiedene Personalnummern sind nie dieselbe Person', () => {
    const buyerWith = (name: string, personnelNumber: string | undefined) => [seat('P900', name, personnelNumber, { ...BASE, grade: 8 })]
    expect(checkEntitlements(IST, buyerWith('Anna Muster', 'a1'))).toHaveLength(1)
    // Personalnummer entscheidet, auch bei anderer Schreibweise des Namens und der Nummer
    expect(checkEntitlements(IST, buyerWith('A. Muster', ' A1 '))).toHaveLength(1)
    // Eine Seite ohne Personalnummer: der normalisierte Name entscheidet
    expect(checkEntitlements(IST, buyerWith('  anna   MUSTER', undefined))).toHaveLength(1)
    expect(checkEntitlements([seat('P001', 'Anna Muster', undefined, BASE)], buyerWith('Anna Muster', 'a1'))).toHaveLength(1)
    // Gleicher Name, aber verschiedene Personalnummern: andere Person
    expect(checkEntitlements(IST, buyerWith('Anna Muster', 'z9'))).toEqual([])
    // Niemand zuzuordnen
    expect(checkEntitlements(IST, buyerWith('Carla Neu', 'c3'))).toEqual([])
  })

  it('übergeht Externe auf beiden Seiten und Vakanzen', () => {
    const external = [seat('P001', 'Anna Muster', 'a1', { ...BASE, isInternal: false })]
    expect(checkEntitlements(external, [seat('P001', 'Anna Muster', 'a1', { ...BASE, grade: 8 })])).toEqual([])
    expect(checkEntitlements(IST, [seat('P001', 'Anna Muster', 'a1', { ...BASE, grade: 8, isInternal: false })])).toEqual([])
    expect(checkEntitlements(IST, [node('P001', { ...BASE, grade: 8 })])).toEqual([])
  })

  it('löst gleichnamige Personen ohne Personalnummer über die Stelle mit derselben ID auf, sonst keine Zuordnung', () => {
    const ist: OrgTree = [
      seat('P001', 'Max Gleich', undefined, { grade: 10 }),
      seat('P002', 'Max Gleich', undefined, { grade: 12 }),
    ]
    expect(checkEntitlements(ist, [seat('P002', 'Max Gleich', undefined, { grade: 11 })])).toEqual([
      expect.objectContaining({ istNodeId: 'P002', oldGrade: 12, newGrade: 11, kinds: ['grade_lower'] }),
    ])
    expect(checkEntitlements(ist, [seat('P003', 'Max Gleich', undefined, { grade: 5 })])).toEqual([])
  })

  it('vergleicht bei geteilten Stellen (n:1) jede Person mit ihrem eigenen Arbeitszeitanteil', () => {
    const shared = (jonas: number): OrgTree => [
      node('P010', { name: 'Laura Teil / Jonas Teil', occupants: [person('Laura Teil', 'l1', 0.6), person('Jonas Teil', 'j1', jonas)] }),
    ]
    expect(checkEntitlements(shared(0.4), shared(0.4))).toEqual([])
    expect(checkEntitlements(shared(0.4), shared(0.3))).toEqual([
      expect.objectContaining({ person: 'Jonas Teil', personnelNumber: 'j1', kinds: ['fte_lower'], oldFte: 0.4, newFte: 0.3 }),
    ])
  })

  it('nennt die Befunde in der Reihenfolge der Käufer-Stellen, Stelleninhaber vor Vorschlägen', () => {
    const ist: OrgTree = [
      seat('P001', 'Anna Muster', 'a1', { grade: 10 }, [seat('P002', 'Bernd Beispiel', 'b2', { grade: 10 }), seat('P003', 'Carla Probe', 'c3', { grade: 10 })]),
    ]
    const buyer: OrgTree = [
      node('P001', { grade: 10, suggestedOccupants: [person('Carla Probe', 'c3')] }, [
        seat('P002', 'Bernd Beispiel', 'b2', { grade: 9 }),
        node('P003', { grade: 8, suggestedOccupants: [person('Carla Probe', 'c3')] }),
      ]),
    ]
    expect(checkEntitlements(ist, buyer).map((finding) => [finding.buyerNodeId, finding.person, finding.viaProposal])).toEqual([
      ['P002', 'Bernd Beispiel', false],
      ['P003', 'Carla Probe', true],
    ])
  })

  it('schreibt Alarm, Hinweise und Einzelheiten in der Sprache der Oberfläche', () => {
    const [english] = checkEntitlements(
      IST,
      [seat('P001', 'Anna Muster', 'a1', { ...BASE, grade: 9, fte: 0.5, title: 'Clerk' })],
      'en',
    )
    expect(english.text).toBe(
      '⚠ Violation of acquired rights pursuant to § 613a para. 1 BGB: The envisaged grading at the buyer branch falls below the previous terms of the employment contract.',
    )
    expect(english.detail).toBe('Grading G10 → G9 · Working-time share 1.0 → 0.5 FTE · Job title “Referent Zahlungsverkehr” → “Clerk”')

    const [french] = checkEntitlements(IST, [seat('P001', 'Anna Muster', 'a1', { ...BASE, location: 'HAM' })], 'fr')
    expect(french.severity).toBe('info')
    expect(french.text).toContain('Remarque sur les droits acquis (§ 613a al. 1 BGB)\u00A0:')
    expect(french.detail).toBe('Site FRA → HAM')
    expect(entitlementAlarm('fr')).toContain('droits acquis')
  })

  it('arbeitet mit 2.000 Stellen schnell und genau', () => {
    const count = 2000
    const ist: OrgTree = Array.from({ length: count }, (_, index) => seat(`P${index}`, `Person ${index}`, `n${index}`, { grade: 10 }))
    // Jede zehnte Stelle wird bei der Käufer-Niederlassung niedriger eingruppiert, die Stellen stehen in anderer Reihenfolge.
    const buyer: OrgTree = ist
      .map((entry, index) => seat(`B${index}`, entry.name, entry.personnelNumber, { grade: index % 10 === 0 ? 9 : 10 }))
      .reverse()
    const started = performance.now()
    const findings = checkEntitlements(ist, buyer)
    expect(findings).toHaveLength(count / 10)
    expect(findings.every((finding) => finding.kinds.length === 1 && finding.kinds[0] === 'grade_lower')).toBe(true)
    expect(performance.now() - started).toBeLessThan(3000)
  })
})

/** SOLL der Käufer-Niederlassung mit Vakanzen, Vorschlägen, Teilvakanz und teilweise gedeckter Stelle. */
function buyerSoll(): OrgTree {
  return [
    seat('P100', 'Lara Leitung', 'l1', { title: 'Leitung Betrieb', grade: 13, department: 'IT/Infrastruktur' }, [
      node('P101', { title: 'Sachbearbeiter/in Betrieb', grade: 9 }),
      node('P102', { title: 'Referent/in Netzbetrieb', grade: 11, location: 'Hamburg', suggestedOccupants: [person('Anna Muster', 'a1')] }),
      seat('P103', 'Paula Teil', 'p1', { title: 'Analyst/in', grade: null, fte: 0.6, positionCapacity: 1 }),
      node('P104', { title: 'Spezialist/in', grade: 10, suggestedOccupants: [person('Bernd Beispiel', 'b2', 0.6)] }),
      seat('P105', 'Rolf Voll', 'r1'),
      node('P106', { title: 'Assistenz', fte: 0.1 }),
      node('P107', { title: 'Assistenz', fte: 0.2 }),
    ]),
  ]
}

describe('Ausschreibungs-Monitor (§ 93 BetrVG)', () => {
  it('trennt Pflichtfälle von durch Besetzungsvorschläge gedeckten Stellen und nennt die freie Kapazität', () => {
    const monitor = buildPostingMonitor(buyerSoll())
    expect(monitor.cases.map((entry) => entry.nodeId)).toEqual(['P101', 'P102', 'P103', 'P104', 'P106', 'P107'])
    expect(monitor.mandatory.map((entry) => entry.nodeId)).toEqual(['P101', 'P103', 'P104', 'P106', 'P107'])
    expect(monitor.covered.map((entry) => entry.nodeId)).toEqual(['P102'])
    expect(monitor.mandatoryPositions).toBe(5)
    // 1,0 + 0,4 + 0,4 + 0,1 + 0,2, ohne Gleitkomma-Artefakte
    expect(monitor.mandatoryFte).toBe(2.1)

    const byId = new Map(monitor.cases.map((entry) => [entry.nodeId, entry]))
    expect(byId.get('P101')).toEqual({
      nodeId: 'P101',
      title: 'Sachbearbeiter/in Betrieb',
      department: 'IT/Infrastruktur',
      grade: 9,
      location: 'FRA',
      remainingFte: 1,
      covered: false,
      proposals: [],
      uncoveredFte: 1,
      partVacant: false,
    })
    expect(byId.get('P102')).toMatchObject({ covered: true, proposals: ['Anna Muster'], location: 'HAM', uncoveredFte: 0, remainingFte: 1 })
    // Teilvakanz: besetzt mit 60 % einer vollen Stelle
    expect(byId.get('P103')).toMatchObject({ covered: false, partVacant: true, remainingFte: 0.4, uncoveredFte: 0.4, grade: null })
    // Der Vorschlag über 60 % deckt nur einen Teil: Für den Rest bleibt es ein Pflichtfall
    expect(byId.get('P104')).toMatchObject({ covered: false, proposals: ['Bernd Beispiel'], remainingFte: 1, uncoveredFte: 0.4, partVacant: false })
  })

  it('ist leer ohne freie Stellen und arbeitet mit 2.000 Stellen schnell', () => {
    expect(buildPostingMonitor([])).toEqual({ cases: [], mandatory: [], covered: [], mandatoryFte: 0, mandatoryPositions: 0 })
    expect(buildPostingMonitor([seat('P001', 'Anna Muster', 'a1')]).cases).toEqual([])

    const large: OrgTree = [
      node(
        'ROOT',
        { name: 'Leitung', department: 'Betrieb' },
        Array.from({ length: 2000 }, (_, index) => (index % 4 === 0 ? node(`V${index}`) : seat(`S${index}`, `Person ${index}`, `n${index}`))),
      ),
    ]
    const started = performance.now()
    const monitor = buildPostingMonitor(large)
    expect(monitor.mandatoryPositions).toBe(500)
    expect(monitor.mandatoryFte).toBe(500)
    expect(performance.now() - started).toBeLessThan(3000)
  })
})

describe('Schreiben zur Ausschreibung (§ 93 BetrVG)', () => {
  const REQUEST_ONE = 'Aufforderung zur internen Stellenausschreibung gem. § 93 BetrVG für 1 neu geschaffene Planstelle bei der Käufer-Niederlassung vor externer Besetzung.'
  const REQUEST_FIVE = 'Aufforderung zur internen Stellenausschreibung gem. § 93 BetrVG für 5 neu geschaffene Planstellen bei der Käufer-Niederlassung vor externer Besetzung.'

  it('liefert null ohne Pflichtfälle', () => {
    expect(buildPostingLetter(buildPostingMonitor([]))).toBeNull()
    const onlyCovered: OrgTree = [node('P001', { suggestedOccupants: [person('Anna Muster', 'a1')] })]
    expect(buildPostingLetter(buildPostingMonitor(onlyCovered))).toBeNull()
  })

  it('nennt die vorgeschriebene Aufforderung als Betreff, Einzahl bei einer Planstelle', () => {
    expect(postingRequestText(1)).toBe(REQUEST_ONE)
    expect(postingRequestText(5)).toBe(REQUEST_FIVE)
    const one = buildPostingLetter(buildPostingMonitor([node('P001', { title: 'Referent/in' })]))!
    expect(one.subject).toBe(REQUEST_ONE)
    expect(one.lines[0]).toBe(`Betreff: ${REQUEST_ONE}`)
    const five = buildPostingLetter(buildPostingMonitor(buyerSoll()))!
    expect(five.subject).toBe(REQUEST_FIVE)
    expect(five.markdown.startsWith(`**Betreff:** ${REQUEST_FIVE}`)).toBe(true)
  })

  it('enthält Rechtsgrundlage, Tabelle der Planstellen in deutscher Schreibweise und den Hinweis auf gedeckte Stellen', () => {
    const letter = buildPostingLetter(buildPostingMonitor(buyerSoll()), {
      title: 'Teilbetriebsübergang & 36M-TSA',
      division: 'IT',
      transitionMandate: true,
    })!
    expect(letter.lines).toContain('Sehr geehrte Damen und Herren,')
    expect(letter.lines).toContain('Bezug: Teilbetriebsübergang & 36M-TSA (IT)')
    expect(letter.lines.join('\n')).toContain('Unterbleibt eine nach § 93 BetrVG erforderliche Ausschreibung')
    expect(letter.lines.join('\n')).toContain('(§ 99 Abs. 2 Nr. 5 BetrVG)')
    expect(letter.lines).toContain('Betroffene Planstellen – insgesamt 2,1 FTE offene Kapazität:')
    expect(letter.lines).toContain('P101 · Sachbearbeiter/in Betrieb · IT/Infrastruktur · G9 · FRA · 1,0 FTE')
    expect(letter.lines).toContain('P103 · Analyst/in · IT/Infrastruktur · ohne · FRA · 0,4 FTE (Teilvakanz)')
    expect(letter.lines).toContain('P104 · Spezialist/in · IT/Infrastruktur · G10 · FRA · 0,4 FTE (Rest nach Besetzungsvorschlag)')
    expect(letter.lines).toContain('Für 1 weitere Planstelle liegen Besetzungsvorschläge aus dem Betriebsübergang (§ 613a BGB) vor; sie ist nicht Gegenstand dieser Aufforderung.')
    expect(letter.lines.at(-1)).toBe('Der Betriebsrat (Übergangsmandat gem. § 21a BetrVG)')

    const table = letter.markdown.split('\n').filter((line) => line.startsWith('|'))
    expect(table[0]).toBe('| Stelle | Bezeichnung | Abteilung | Grade | Standort | Offene Kapazität (FTE) |')
    expect(table[1]).toBe('| --- | --- | --- | --- | --- | --- |')
    expect(table[2]).toBe('| P101 | Sachbearbeiter/in Betrieb | IT/Infrastruktur | G9 | FRA | 1,0 |')
    expect(table[3]).toBe('| P103 | Analyst/in | IT/Infrastruktur | ohne | FRA | 0,4 (Teilvakanz) |')
    expect(table).toHaveLength(2 + 5)
    expect(letter.markdown).toContain('**Betroffene Planstellen – insgesamt 2,1 FTE offene Kapazität:**')
    expect(letter.markdown).toContain('**Bezug:** Teilbetriebsübergang & 36M-TSA (IT)')
  })

  it('lässt Bezug, Hinweis auf gedeckte Stellen und Übergangsmandat ohne Angaben weg und maskiert senkrechte Striche', () => {
    const monitor = buildPostingMonitor([node('P001', { title: 'Referent | Leitung\nBetrieb', department: 'A|B' })])
    const letter = buildPostingLetter(monitor)!
    expect(letter.lines.some((line) => line.startsWith('Bezug'))).toBe(false)
    expect(letter.lines.join('\n')).not.toContain('Besetzungsvorschläge aus dem Betriebsübergang')
    expect(letter.lines.at(-1)).toBe('Der Betriebsrat')
    expect(letter.markdown).toContain('| P001 | Referent \\| Leitung Betrieb | A\\|B | G9 | FRA | 1,0 |')
    expect(buildPostingLetter(monitor, { division: 'Zahlungsverkehr' })!.lines).toContain('Bezug: Zahlungsverkehr')
    expect(buildPostingLetter(monitor, { title: ' Musterfall ' })!.lines).toContain('Bezug: Musterfall')
  })

  it('formuliert die Aufforderung auch englisch und französisch (Oberfläche); das Schreiben bleibt deutsch', () => {
    expect(postingRequestText(1, 'en')).toBe('Request for internal job posting pursuant to § 93 BetrVG for 1 newly created position at the buyer branch before external recruitment.')
    expect(postingRequestText(5, 'en')).toContain('for 5 newly created positions')
    expect(postingRequestText(1, 'fr')).toBe('Demande de publication interne de postes conformément au § 93 BetrVG pour 1 poste nouvellement créé auprès de la succursale de l’acquéreur avant tout recrutement externe.')
    expect(postingRequestText(5, 'fr')).toContain('pour 5 postes nouvellement créés')
  })
})

describe('Aufbau am Day 1 und Day 100', () => {
  it('ordnet Stellen mit Stelleninhabern oder Vorschlägen dem Day 1 zu, die verbleibenden Vakanzen dem Day 100', () => {
    const overview = buildUpOverview(buyerSoll())
    expect(overview).toEqual({
      // P100, P102 (Vorschlag), P103, P104 (Vorschlag), P105; 1,0 + 1,0 + 0,6 + 0,6 + 1,0 FTE
      day1: { positions: 5, fte: 4.2, heads: 3, proposals: 2 },
      // P101, P103 (freier Teil), P104 (Rest), P106, P107
      day100: { positions: 5, fte: 2.1 },
      totalPositions: 8,
      totalFte: 6.3,
    })
    expect(overview.day1.fte + overview.day100.fte).toBeCloseTo(overview.totalFte, 10)
    // Der Monitor und der Day 100 beschreiben dieselben Pflichtfälle.
    const monitor = buildPostingMonitor(buyerSoll())
    expect(overview.day100).toEqual({ positions: monitor.mandatoryPositions, fte: monitor.mandatoryFte })
  })

  it('zählt nur interne Köpfe, begrenzt Überbelegung auf die Kapazität und ist ohne Stellen leer', () => {
    expect(buildUpOverview([])).toEqual({
      day1: { positions: 0, fte: 0, heads: 0, proposals: 0 },
      day100: { positions: 0, fte: 0 },
      totalPositions: 0,
      totalFte: 0,
    })
    const tree: OrgTree = [
      seat('P001', 'Externe Kraft', 'x1', { isInternal: false }),
      node('P002', { name: 'Anna Muster / Bernd Beispiel', occupants: [person('Anna Muster', 'a1', 0.8), person('Bernd Beispiel', 'b2', 0.7)] }),
    ]
    expect(buildUpOverview(tree)).toEqual({
      day1: { positions: 2, fte: 2, heads: 2, proposals: 0 },
      day100: { positions: 0, fte: 0 },
      totalPositions: 2,
      totalFte: 2,
    })
  })
})
