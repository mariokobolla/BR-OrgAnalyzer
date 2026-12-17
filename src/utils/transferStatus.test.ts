import { describe, expect, it } from 'vitest'
import type { PoolPerson } from '../types.ts'
import { calculateObjectionDeadline } from './betrvg.ts'
import {
  describeObjectionDeadline,
  describeProvisional,
  describeTransferStatus,
  transferStatusIn,
  type TransferStatus,
} from './transferStatus.ts'

/** Neutrale Beispieldaten: erfundene Namen. */
const person = (overrides: Partial<PoolPerson> = {}): PoolPerson => ({
  oldNodeId: 'A1',
  name: 'Alpha',
  personnelNumber: 'a1',
  oldTitle: 'Role A',
  oldGrade: 9,
  oldLocation: 'FRA',
  oldDepartment: '',
  isInternal: true,
  ...overrides,
})

/** Zugang der Unterrichtung am 17.12.2026: Die Frist endet am Montag, 18.01.2027 (17.01. ist ein Sonntag). */
const OPEN: Extract<TransferStatus, { kind: 'transfer' }> = {
  kind: 'transfer',
  consent: 'pending',
  deadline: calculateObjectionDeadline('2026-12-17'),
}

describe('transferStatusIn: Stand des Übergangs nach dem Pool der Bank SE', () => {
  it('unterscheidet Pool 2 mit Frist, Widerspruch, Pool 1 und eine Person, die die Bank SE nicht im Pool führt', () => {
    const pool = [
      person({ transfer: true, transferNoticeDate: '2026-12-17' }),
      person({ name: 'Beta', personnelNumber: 'b2', objected613a: true }),
      person({ name: 'Gamma', personnelNumber: 'g3' }),
    ]

    expect(transferStatusIn(pool, { name: 'A. Alpha', personnelNumber: 'a1' })).toEqual(OPEN)
    // Ohne Personalnummer gilt der Name.
    expect(transferStatusIn(pool, { name: ' beta ' })).toEqual({ kind: 'objected' })
    expect(transferStatusIn(pool, { name: 'Gamma', personnelNumber: 'g3' })).toEqual({ kind: 'retention' })
    expect(transferStatusIn(pool, { name: 'Delta' })).toEqual({ kind: 'unknown' })
  })
})

describe('describeTransferStatus: Anzeige bei der Käufer-Niederlassung', () => {
  it('zählt bei offenem Stand die Tage bis zum Fristende und meldet den letzten Tag und den Ablauf als Warnung', () => {
    expect(describeTransferStatus(OPEN, '2027-01-06')).toMatchObject({
      text: 'Bank SE: Offen – Widerspruch noch möglich · Widerspruchsfrist bis Mo., 18.01.2027 (noch 12 Tage)',
      tone: 'info',
      blocked: false,
    })
    expect(describeTransferStatus(OPEN, '2027-01-18')).toMatchObject({
      text: 'Bank SE: Offen – Widerspruch noch möglich · Widerspruchsfrist endet heute (Mo., 18.01.2027)',
      tone: 'warning',
    })
    expect(describeTransferStatus(OPEN, '2027-01-19')).toMatchObject({
      text: 'Bank SE: Offen – Widerspruch noch möglich · Widerspruchsfrist abgelaufen am Mo., 18.01.2027 – Stand prüfen',
      tone: 'warning',
    })
    expect(describeTransferStatus({ ...OPEN, deadline: null }, '2027-01-06')?.text).toBe(
      'Bank SE: Offen – Widerspruch noch möglich · Unterrichtung nicht erfasst – Frist läuft noch nicht',
    )
  })

  it('sperrt eine Person mit Widerspruch, warnt bei Pool 1 der Bank SE und zeigt einen geklärten Stand ohne Frist', () => {
    expect(describeTransferStatus({ kind: 'objected' }, '2027-01-06')).toMatchObject({
      text: 'Bank SE: Widerspruch § 613a Abs. 6 – bleibt bei der Bank SE',
      tone: 'blocked',
      blocked: true,
    })
    expect(describeTransferStatus({ kind: 'retention' }, '2027-01-06')).toMatchObject({ tone: 'warning', blocked: false })
    expect(describeTransferStatus({ ...OPEN, consent: 'consented' }, '2027-01-06')).toMatchObject({
      text: 'Bank SE: Verzicht auf Widerspruch erklärt',
      tone: 'ok',
    })
  })

  it('kennt eine Person nicht, die die Bank SE nicht führt; einen nur hier erfassten Widerspruch sperrt sie', () => {
    expect(describeTransferStatus({ kind: 'unknown' }, '2027-01-06')).toBeNull()
    expect(describeTransferStatus({ kind: 'unknown' }, '2027-01-06', 'de', person({ transfer: true }))).toBeNull()
    expect(describeTransferStatus({ kind: 'unknown' }, '2027-01-06', 'de', person({ objected613a: true }))).toMatchObject({
      text: 'Widerspruch nur hier erfasst – bei der Bank SE erfassen',
      blocked: true,
    })
  })

  it('formuliert in der Sprache der Oberfläche', () => {
    const en = describeTransferStatus(OPEN, '2027-01-06', 'en')!.text
    expect(en).toMatch(/^Bank SE status: Open – objection still possible · Objection period until .+ \(12 days left\)$/)
    expect(describeTransferStatus({ kind: 'objected' }, '2027-01-06', 'fr')!.text).toBe(
      'Statut Bank SE\u00A0: opposition § 613a al. 6 – reste chez Bank SE',
    )
  })
})

describe('describeObjectionDeadline und describeProvisional', () => {
  it('nennt bei geklärtem Stand nur das Fristende, ohne Zugang der Unterrichtung nichts', () => {
    expect(describeObjectionDeadline(OPEN.deadline, 'no_objection', '2027-02-01')).toEqual({
      text: 'Widerspruchsfrist bis Mo., 18.01.2027',
      tone: 'ok',
    })
    expect(describeObjectionDeadline(null, 'consented', '2027-02-01')).toBeNull()
  })

  it('ergänzt eine Zuordnung bei offenem Stand als vorläufig und weist auf Pool 1 der Bank SE hin', () => {
    expect(describeProvisional('Alpha', OPEN, '2027-01-06')).toBe(
      'Vorläufige Zuordnung von Alpha, solange ein Widerspruch möglich ist (§ 613a Abs. 6 BGB). Stand bei der Bank SE: ' +
        'Widerspruchsfrist bis Mo., 18.01.2027 (noch 12 Tage).',
    )
    expect(describeProvisional('Alpha', { kind: 'retention' }, '2027-01-06')).toBe(
      'Hinweis: Bei der Bank SE liegt Alpha in Pool 1 (Verbleib ungeklärt); der Übergang ist dort noch nicht vorgesehen.',
    )
    const settled: TransferStatus[] = [{ ...OPEN, consent: 'no_objection' }, { kind: 'objected' }, { kind: 'unknown' }]
    for (const status of settled) expect(describeProvisional('Alpha', status, '2027-01-06')).toBe('')
  })
})
