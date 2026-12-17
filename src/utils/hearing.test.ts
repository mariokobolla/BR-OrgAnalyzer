import { describe, expect, it } from 'vitest'
import {
  HEARING_DEADLINE_NOTE,
  SECTION_99_REASONS,
  calculateHearingDeadline,
  calculateObjectionDeadline,
  formatDateWithWeekday,
  hearingCountdown,
  hearingDeadlineNote,
  isValidIsoDate,
} from './betrvg.ts'
import { HEARING_LABEL, hearingHeaderLines, hearingStatus } from './hearing.ts'

describe('calculateObjectionDeadline (Widerspruchsfrist nach § 613a Abs. 6 BGB)', () => {
  it('endet einen Monat nach Zugang der Unterrichtung am Tag gleicher Zahl (§ 188 Abs. 2 BGB)', () => {
    expect(calculateObjectionDeadline('2026-11-10')).toEqual({ noticeDate: '2026-11-10', deadline: '2026-12-10' })
  })

  it('verschiebt ein Fristende am Samstag oder Sonntag auf den Montag (§ 193 BGB)', () => {
    // 17.01.2027 ist ein Sonntag, 16.01.2027 ein Samstag.
    expect(calculateObjectionDeadline('2026-12-17')).toEqual({ noticeDate: '2026-12-17', deadline: '2027-01-18', shifted: true })
    expect(calculateObjectionDeadline('2026-12-16')).toMatchObject({ deadline: '2027-01-18', shifted: true })
  })

  it('nimmt den letzten Tag des Monats, wenn es den Tag gleicher Zahl nicht gibt (§ 188 Abs. 3 BGB)', () => {
    // 28.02.2027 ist ein Sonntag; im Schaltjahr 2028 endet die Frist am Dienstag, 29.02.
    expect(calculateObjectionDeadline('2027-01-31')).toMatchObject({ deadline: '2027-03-01', shifted: true })
    expect(calculateObjectionDeadline('2028-01-31')).toEqual({ noticeDate: '2028-01-31', deadline: '2028-02-29' })
  })

  it.each([undefined, '', '17.12.2026', '2026-02-30'])('liefert ohne gültiges Datum (%j) keine Frist', (value) => {
    expect(calculateObjectionDeadline(value)).toBeNull()
  })
})

describe('calculateHearingDeadline (Frist nach § 99 Abs. 3 BetrVG)', () => {
  it('rechnet eine Woche ab dem Eingang: Montag bis Montag', () => {
    expect(calculateHearingDeadline('2026-12-07')).toEqual({
      status: 'running',
      receivedDate: '2026-12-07',
      deadline: '2026-12-14',
    })
  })

  it('lässt einen Werktag als Fristende unverändert (Freitag bis Freitag)', () => {
    expect(calculateHearingDeadline('2026-12-04')).toEqual({
      status: 'running',
      receivedDate: '2026-12-04',
      deadline: '2026-12-11',
    })
  })

  it('verschiebt ein Fristende am Samstag auf den Montag (§ 193 BGB)', () => {
    expect(calculateHearingDeadline('2026-12-05')).toEqual({
      status: 'running',
      receivedDate: '2026-12-05',
      deadline: '2026-12-14',
      shifted: true,
    })
  })

  it('verschiebt ein Fristende am Sonntag auf den Montag (§ 193 BGB)', () => {
    expect(calculateHearingDeadline('2026-12-06')).toMatchObject({ deadline: '2026-12-14', shifted: true })
  })

  it('rechnet über Monats- und Jahresgrenzen sowie den Schalttag', () => {
    expect(calculateHearingDeadline('2026-12-28')).toMatchObject({ deadline: '2027-01-04' })
    expect(calculateHearingDeadline('2028-02-25')).toMatchObject({ deadline: '2028-03-03' })
    expect(calculateHearingDeadline('2027-02-25')).toMatchObject({ deadline: '2027-03-04' })
  })

  it('hält die Frist an, solange die Unterrichtung unvollständig ist', () => {
    expect(calculateHearingDeadline('2026-12-07', false)).toEqual({ status: 'suspended', receivedDate: '2026-12-07' })
  })

  it.each([undefined, '', '07.12.2026', '2026-12-7', '2026-02-30', '2026-13-01'])(
    'liefert ohne gültiges Datum (%j) keine Frist',
    (value) => {
      expect(calculateHearingDeadline(value)).toBeNull()
      expect(isValidIsoDate(value ?? '')).toBe(false)
    },
  )
})

describe('hearingCountdown', () => {
  it('zählt die Tage bis zum Fristende und stuft die Dringlichkeit ein', () => {
    expect(hearingCountdown('2026-12-14', '2026-12-07')).toEqual({ daysLeft: 7, urgency: 'ok' })
    expect(hearingCountdown('2026-12-14', '2026-12-11')).toEqual({ daysLeft: 3, urgency: 'ok' })
    expect(hearingCountdown('2026-12-14', '2026-12-12')).toEqual({ daysLeft: 2, urgency: 'soon' })
    expect(hearingCountdown('2026-12-14', '2026-12-13')).toEqual({ daysLeft: 1, urgency: 'soon' })
  })

  it('lässt am Fristtag selbst noch Zeit und meldet erst danach den Ablauf', () => {
    expect(hearingCountdown('2026-12-14', '2026-12-14')).toEqual({ daysLeft: 0, urgency: 'today' })
    expect(hearingCountdown('2026-12-14', '2026-12-15')).toEqual({ daysLeft: -1, urgency: 'overdue' })
  })

  it('liefert bei ungültigem Datum nichts', () => {
    expect(hearingCountdown('2026-12-14', 'heute')).toBeNull()
    expect(hearingCountdown('', '2026-12-07')).toBeNull()
  })
})

describe('formatDateWithWeekday', () => {
  it('nennt den Wochentag in fester deutscher Schreibweise', () => {
    expect(formatDateWithWeekday('2026-12-14')).toBe('Mo., 14.12.2026')
    expect(formatDateWithWeekday('2026-12-12')).toBe('Sa., 12.12.2026')
    expect(formatDateWithWeekday('2026-12-13')).toBe('So., 13.12.2026')
    expect(formatDateWithWeekday('2026-12-09', 'de')).toBe('Mi., 09.12.2026')
  })

  it('lässt ungültige Angaben unverändert', () => {
    expect(formatDateWithWeekday('morgen')).toBe('morgen')
    expect(formatDateWithWeekday('2026-02-30', 'en')).toBe('2026-02-30')
    expect(formatDateWithWeekday('', 'fr')).toBe('')
  })

  it('schreibt Wochentag und Datum englisch und französisch nach dem Brauch der Sprache (Tag vor Monat)', () => {
    // Die Zeichen zwischen Wochentag und Datum (Komma oder nicht) hängen von der Version der Sprachdaten ab.
    expect(formatDateWithWeekday('2026-12-14', 'en')).toMatch(/^Mon,? 14\/12\/2026$/)
    expect(formatDateWithWeekday('2026-12-09', 'en')).toMatch(/^Wed,? 09\/12\/2026$/)
    expect(formatDateWithWeekday('2026-12-13', 'en')).toMatch(/^Sun,? 13\/12\/2026$/)
    expect(formatDateWithWeekday('2026-12-14', 'fr')).toMatch(/^lun\.?,? 14\/12\/2026$/)
    expect(formatDateWithWeekday('2026-12-09', 'fr')).toMatch(/^mer\.?,? 09\/12\/2026$/)
    expect(formatDateWithWeekday('2026-12-13', 'fr')).toMatch(/^dim\.?,? 13\/12\/2026$/)
  })

  it('rechnet das Datum in jeder Sprache gleich, auch über Monats- und Jahresgrenzen und am Schalttag', () => {
    for (const locale of ['en', 'fr'] as const) {
      expect(formatDateWithWeekday('2027-01-04', locale)).toContain('04/01/2027')
      expect(formatDateWithWeekday('2028-02-29', locale)).toContain('29/02/2028')
    }
    expect(formatDateWithWeekday('2028-02-29', 'de')).toBe('Di., 29.02.2028')
  })
})

describe('hearingDeadlineNote', () => {
  it('gibt ohne Sprache den deutschen Hinweis der Konstante und sonst den der Sprache', () => {
    expect(hearingDeadlineNote()).toBe(HEARING_DEADLINE_NOTE)
    expect(HEARING_DEADLINE_NOTE).toContain('(§ 193 BGB)')
    expect(hearingDeadlineNote('en')).toContain('(§ 193 BGB)')
    expect(hearingDeadlineNote('en')).toContain('next Monday')
    expect(hearingDeadlineNote('fr')).toContain('(§ 193 BGB)')
    expect(hearingDeadlineNote('fr')).toContain('lundi suivant')
  })
})

describe('SECTION_99_REASONS', () => {
  it('enthält die sechs Verweigerungsgründe des § 99 Abs. 2 BetrVG in der Reihenfolge der Nummern', () => {
    expect(SECTION_99_REASONS.map((reason) => reason.no)).toEqual([1, 2, 3, 4, 5, 6])
    expect(SECTION_99_REASONS.every((reason) => reason.text.length > 20)).toBe(true)
  })
})

describe('hearingStatus', () => {
  const received = { hearingReceivedDate: '2026-12-07' }

  it('zeigt ohne Eingang keine Frist', () => {
    expect(hearingStatus({}, '2026-12-07')).toBeNull()
    expect(hearingStatus({ hearingReceivedDate: 'kaputt' }, '2026-12-07')).toBeNull()
  })

  it('nennt Fristende und verbleibende Tage', () => {
    expect(hearingStatus(received, '2026-12-07')).toMatchObject({
      tone: 'ok',
      headline: 'Fristablauf § 99 Abs. 3: Mo., 14.12.2026 · noch 7 Tage',
    })
  })

  it('warnt ab zwei Tagen vor dem Ende (gelb) und spricht einen Tag in der Einzahl', () => {
    expect(hearingStatus(received, '2026-12-12')).toMatchObject({ tone: 'soon', headline: expect.stringContaining('noch 2 Tage') })
    expect(hearingStatus(received, '2026-12-13')).toMatchObject({ tone: 'soon', headline: expect.stringContaining('noch 1 Tag') })
  })

  it('meldet den letzten Tag und den Ablauf (rot) samt Folge der Fristversäumnis', () => {
    expect(hearingStatus(received, '2026-12-14')).toMatchObject({ tone: 'today', headline: expect.stringContaining('heute letzter Tag') })
    const overdue = hearingStatus(received, '2026-12-16')
    expect(overdue).toMatchObject({ tone: 'overdue', headline: expect.stringContaining('abgelaufen vor 2 Tagen') })
    expect(overdue?.detail).toContain('gilt die Zustimmung als erteilt')
    expect(hearingStatus(received, '2026-12-15')?.headline).toMatch(/abgelaufen vor 1 Tag$/)
  })

  it('weist auf die Verschiebung über ein Wochenende und auf nicht berücksichtigte Feiertage hin', () => {
    const status = hearingStatus({ hearingReceivedDate: '2026-12-05' }, '2026-12-05')
    expect(status?.headline).toContain('Mo., 14.12.2026')
    expect(status?.detail).toContain('Wochenende')
    expect(status?.detail).toContain('Feiertage')
  })

  it('zeigt bei unvollständiger Unterrichtung blau „Frist angehalten“ samt vorsorglichem Fristende', () => {
    const status = hearingStatus({ ...received, hearingComplete: false }, '2026-12-20')
    expect(status).toMatchObject({ tone: 'suspended', headline: 'Frist angehalten: Unterrichtung unvollständig' })
    expect(status?.detail).toContain('nachfordern')
    expect(status?.detail).toContain('Mo., 14.12.2026')
  })
})

describe('hearingStatus: Sprache der Oberfläche', () => {
  const received = { hearingReceivedDate: '2026-12-07' } // Fristende Mo., 14.12.2026
  const monday = (locale: 'de' | 'en' | 'fr') => formatDateWithWeekday('2026-12-14', locale)

  it('bleibt ohne Angabe deutsch, die Konstante der Bezeichnung auch', () => {
    expect(HEARING_LABEL).toBe('Fristablauf § 99 Abs. 3')
    expect(hearingStatus(received, '2026-12-07', 'de')).toEqual(hearingStatus(received, '2026-12-07'))
  })

  it('nennt Fristende und verbleibende Tage auf Englisch', () => {
    expect(hearingStatus(received, '2026-12-07', 'en')).toEqual({
      tone: 'ok',
      headline: `Deadline expiry § 99 para. 3: ${monday('en')} · 7 days left`,
      detail: hearingDeadlineNote('en'),
    })
    expect(hearingStatus(received, '2026-12-13', 'en')?.headline).toMatch(/ · 1 day left$/)
    expect(hearingStatus(received, '2026-12-12', 'en')).toMatchObject({ tone: 'soon', headline: expect.stringMatching(/ · 2 days left$/) })
  })

  it('nennt Fristende und verbleibende Tage auf Französisch (Null und Eins im Singular)', () => {
    expect(hearingStatus(received, '2026-12-07', 'fr')).toEqual({
      tone: 'ok',
      headline: `Expiration du délai § 99 al. 3\u00A0: ${monday('fr')} · encore 7 jours`,
      detail: hearingDeadlineNote('fr'),
    })
    expect(hearingStatus(received, '2026-12-13', 'fr')?.headline).toMatch(/ · encore 1 jour$/)
  })

  it('meldet den letzten Tag und den Ablauf samt Folge der Fristversäumnis in jeder Sprache', () => {
    expect(hearingStatus(received, '2026-12-14', 'en')).toMatchObject({ tone: 'today', headline: expect.stringMatching(/ · last day today$/) })
    expect(hearingStatus(received, '2026-12-14', 'fr')).toMatchObject({ tone: 'today', headline: expect.stringMatching(/ · dernier jour aujourd’hui$/) })

    const overdue = hearingStatus(received, '2026-12-16', 'en')
    expect(overdue).toMatchObject({ tone: 'overdue', headline: expect.stringMatching(/ · expired 2 days ago$/) })
    expect(overdue?.detail).toBe(
      `Without a timely written refusal, consent is deemed to have been given (§ 99 para. 3 BetrVG). ${hearingDeadlineNote('en')}`,
    )
    expect(hearingStatus(received, '2026-12-15', 'en')?.headline).toMatch(/ · expired 1 day ago$/)

    const retard = hearingStatus(received, '2026-12-16', 'fr')
    expect(retard?.headline).toMatch(/ · expiré il y a 2 jours$/)
    expect(retard?.detail).toBe(`Sans refus écrit dans le délai, l’accord est réputé donné (§ 99 al. 3 BetrVG). ${hearingDeadlineNote('fr')}`)
    expect(hearingStatus(received, '2026-12-15', 'fr')?.headline).toMatch(/ · expiré il y a 1 jour$/)
  })

  it('weist auf die Verschiebung über ein Wochenende und auf nicht berücksichtigte Feiertage hin', () => {
    const weekend = { hearingReceivedDate: '2026-12-05' }
    const en = hearingStatus(weekend, '2026-12-05', 'en')
    expect(en?.headline).toContain(monday('en'))
    expect(en?.detail).toBe(`The receipt date plus seven days fell on a weekend and was moved to Monday. ${hearingDeadlineNote('en')}`)
    expect(en?.detail).toContain('public holidays')
    const fr = hearingStatus(weekend, '2026-12-05', 'fr')
    expect(fr?.detail).toBe(`La date de réception plus sept jours est tombée un week-end et a été reportée au lundi. ${hearingDeadlineNote('fr')}`)
    expect(fr?.detail).toContain('jours fériés')
  })

  it('zeigt bei unvollständiger Unterrichtung „Frist angehalten“ samt vorsorglichem Fristende', () => {
    const incomplete = { ...received, hearingComplete: false }
    expect(hearingStatus(incomplete, '2026-12-20', 'en')).toEqual({
      tone: 'suspended',
      headline: 'Period suspended: information incomplete',
      detail:
        'The one-week period only begins once the information is complete. Request missing details and documents in writing.' +
        ` As a precaution: counted from receipt, the period would end on ${monday('en')}.`,
    })
    expect(hearingStatus(incomplete, '2026-12-20', 'fr')).toEqual({
      tone: 'suspended',
      headline: 'Délai suspendu\u00A0: information incomplète',
      detail:
        'Le délai d’une semaine ne commence à courir qu’avec l’information complète. Réclamez par écrit les informations et documents manquants.' +
        ` Par précaution\u00A0: calculé à partir de la réception, le délai prendrait fin le ${monday('fr')}.`,
    })
  })

  it('zeigt ohne gültigen Eingang in keiner Sprache eine Frist', () => {
    for (const locale of ['de', 'en', 'fr'] as const) {
      expect(hearingStatus({}, '2026-12-07', locale)).toBeNull()
      expect(hearingStatus({ hearingReceivedDate: 'kaputt' }, '2026-12-07', locale)).toBeNull()
    }
  })

  it('lässt die Kopfzeile der Beschlussvorlage deutsch: Sie hängt nicht an der Sprache der Oberfläche', () => {
    const [line] = hearingHeaderLines(received)
    expect(line.label).toBe('Unterrichtung / Frist (§ 99 Abs. 3 BetrVG)')
    expect(line.value).toBe('Unterrichtung eingegangen Mo., 07.12.2026 · Frist bis Mo., 14.12.2026 (Feiertage nicht berücksichtigt)')
  })
})

describe('hearingHeaderLines', () => {
  it('ergänzt ohne Eingang nichts, damit ältere Vorlagen unverändert bleiben', () => {
    expect(hearingHeaderLines({})).toEqual([])
  })

  it('nennt Eingang und Fristende', () => {
    const [line] = hearingHeaderLines({ hearingReceivedDate: '2026-12-07' })
    expect(line.label).toContain('§ 99 Abs. 3')
    expect(line.value).toContain('eingegangen Mo., 07.12.2026')
    expect(line.value).toContain('Frist bis Mo., 14.12.2026')
  })

  it('nennt bei unvollständiger Unterrichtung kein Fristende', () => {
    const [line] = hearingHeaderLines({ hearingReceivedDate: '2026-12-07', hearingComplete: false })
    expect(line.value).toContain('unvollständig')
    expect(line.value).not.toContain('Frist bis')
  })
})
