import { describe, expect, it } from 'vitest'
import {
  SECTION_99_REASONS,
  calculateHearingDeadline,
  formatDateWithWeekday,
  hearingCountdown,
  isValidIsoDate,
} from './betrvg.ts'
import { hearingHeaderLines, hearingStatus } from './hearing.ts'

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
  })

  it('lässt ungültige Angaben unverändert', () => {
    expect(formatDateWithWeekday('morgen')).toBe('morgen')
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
