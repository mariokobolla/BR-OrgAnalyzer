import type { BilateralInput, Departure, EmployeeNode, EntityData, MeetingMeta, OrgTree, PoolPerson, TomCapability } from '../types.ts'
import type { Locale } from '../i18n/locale.ts'
import {
  buildPostingMonitor,
  buildUpOverview,
  calculateMandateTracker,
  checkEntitlements,
} from '../utils/mandate.ts'
import { calculateBilateralReconciliation } from '../utils/reconciliation.ts'
import { buyerConsentOf } from '../utils/projectState.ts'
import type { BuyerCockpitData } from './BuyerPanel.tsx'
import type { MandateMeta } from './cockpitView.ts'

/**
 * Erfundene Beispieldaten für die Tests der Cockpit-Komponenten (kein Teil der Anwendung): Musterfall „Teilbetriebsübergang & 36M-TSA“
 * mit neutralen Namen („Person A“, „Block A“, „Unit A“), damit die Darstellung in Englisch und Französisch nur Wörterbuchtext zeigt.
 * Die Auswertungen laufen durch die echten Funktionen aus utils/ (in der Sprache der Darstellung), so prüfen die Tests zugleich,
 * dass Komponenten und Auswertungen zusammenpassen.
 */

export const TRANSFER_DATE = '2027-01-01'
/** Tag 39 nach dem Stichtag: Monat 2 des TSA, noch 142 Tage Übergangsmandat (grün) */
export const TODAY = '2027-02-09'

function seat(id: string, name: string, personnelNumber: string | undefined, patch: Partial<EmployeeNode> = {}): EmployeeNode {
  return {
    id,
    name,
    ...(personnelNumber === undefined ? {} : { personnelNumber }),
    title: 'Role A',
    grade: 9,
    location: 'FRA',
    department: '',
    isInternal: true,
    isBrRelevant: true,
    managerId: null,
    children: [],
    ...patch,
  }
}

function poolEntry(name: string, personnelNumber: string, oldNodeId: string, patch: Partial<PoolPerson> = {}): PoolPerson {
  return { oldNodeId, name, personnelNumber, oldTitle: 'Role A', oldGrade: 9, oldLocation: 'FRA', oldDepartment: '', isInternal: true, ...patch }
}

export function block(id: string, patch: Partial<TomCapability> = {}): TomCapability {
  return {
    id,
    name: `Block ${id.slice(-1)}`,
    department: 'Unit A',
    location: 'FRA',
    targetGrade: null,
    istFte: 4,
    sollKeepFte: 4,
    sollTransferFte: 0,
    sollCutFte: 0,
    sollNewFte: 0,
    sourceNodeIds: [],
    rationale: '',
    ...patch,
  }
}

/** Bank SE: 13 Köpfe, von jedem Zustand des Erhaltungssatzes einer; ein Funktionsblock mit Lücke beim Mindestbedarf. */
export function bilateralInput(): BilateralInput {
  const ist: OrgTree = [
    seat('P001', 'Person A', 'a001', {
      title: 'Role L',
      grade: 14,
      department: 'Unit A',
      children: [
        seat('P002', 'Person B', 'a002', { managerId: 'P001' }),
        seat('P003', 'Person C', 'a003', { managerId: 'P001', grade: 9 }),
        seat('P004', 'Person D', 'a004', { managerId: 'P001', title: 'Role D' }),
        seat('P005', 'Person E', 'a005', { managerId: 'P001' }),
        seat('P006', 'Person F', 'a006', { managerId: 'P001' }),
        seat('P007', 'Person G', 'a007', { managerId: 'P001' }),
        seat('P008', 'Person H', 'a008', { managerId: 'P001' }),
        seat('P009', 'Person I', 'a009', { managerId: 'P001' }),
        seat('P010', 'Person J', 'a010', { managerId: 'P001' }),
        seat('P011', 'Person K', 'a011', { managerId: 'P001' }),
        seat('P012', 'Person L / Person M', undefined, {
          managerId: 'P001',
          occupants: [
            { name: 'Person L', personnelNumber: 'a012', fte: 0.6, isInternal: true },
            { name: 'Person M', personnelNumber: 'a013', fte: 0.4, isInternal: true },
          ],
        }),
      ],
    }),
  ]
  const bankSoll: OrgTree = [
    seat('P001', 'Person A', 'a001', {
      title: 'Role L',
      grade: 14,
      department: 'Unit A',
      children: [
        seat('P002', 'Person B', 'a002', { managerId: 'P001' }),
        seat('P010', 'Person J', 'a010', { managerId: 'P001' }),
        seat('P012', 'Person L', 'a012', { managerId: 'P001', fte: 0.6, positionCapacity: 1 }),
      ],
    }),
  ]
  const buyerSoll: OrgTree = [
    seat('B003', 'Person C', 'a003', { grade: 8 }),
    seat('B004', 'Person D', 'a004', { title: 'Role E' }),
    seat('B010', 'Person J', 'a010'),
    seat('B011', 'Person M', 'a013', { fte: 0.4, positionCapacity: 1 }),
    seat('B020', '', undefined, { title: 'Role N' }),
    seat('B030', '', undefined, {
      title: 'Role P',
      suggestedOccupants: [{ name: 'Person G', personnelNumber: 'a007', fte: 1, isInternal: true }],
    }),
  ]
  const bankTom: TomCapability[] = [
    block('CAP01', { istFte: 6, sollKeepFte: 2, tsaFte: 1.5, tsaDurationMonths: 12, sollTransferFte: 2, sollCutFte: 0.5, sollNewFte: 1, operationalDemandFte: 5 }),
    block('CAP02', { istFte: 4, sollKeepFte: 1, tsaFte: 2, sollTransferFte: 1, operationalDemandFte: 5 }),
    block('CAP03', { istFte: 2, sollKeepFte: 2, operationalDemandFte: 2 }),
  ]
  const buyerTom: TomCapability[] = [block('CAP01', { istFte: 0, sollKeepFte: 0, sollNewFte: 5 })]
  const bank: EntityData = {
    ist,
    soll: bankSoll,
    sollPool: [
      poolEntry('Person E', 'a005', 'P005'),
      poolEntry('Person F', 'a006', 'P006', { objected613a: true }),
      poolEntry('Person G', 'a007', 'P007', { transfer: true }),
      poolEntry('Person H', 'a008', 'P008', { transfer: true, transferConsent: 'consented' }),
    ],
    tom: bankTom,
  }
  const buyer: EntityData = { ist: [], soll: buyerSoll, sollPool: [], tom: buyerTom }
  const departures: Departure[] = [{ oldNodeId: 'P009', name: 'Person I', personnelNumber: 'a009', fte: 1, reason: 'retirement', note: 'Note A' }]
  return { bank, buyer, departures }
}

/** Alle Auswertungen, wie die Anwendung sie dem Cockpit gibt, in der Sprache `locale`. */
export function cockpitFixture(
  locale: Locale = 'de',
  options: { today?: string; meta?: MandateMeta; withBuyer?: boolean; input?: BilateralInput } = {},
) {
  const input = options.input ?? bilateralInput()
  const meta: MandateMeta = options.meta ?? { transferDate: TRANSFER_DATE }
  const today = options.today ?? TODAY
  const reconciliation = calculateBilateralReconciliation(input, { transferDate: meta.transferDate, today }, locale)
  const mandate = calculateMandateTracker(meta as Pick<MeetingMeta, 'transferDate' | 'electionCommitteeAppointed' | 'mandateExtended'>, today, locale)
  const buyerSoll = input.buyer?.soll ?? []
  const buyer: BuyerCockpitData | null =
    options.withBuyer === false || !input.buyer
      ? null
      : {
          buildUp: buildUpOverview(buyerSoll),
          posting: buildPostingMonitor(buyerSoll),
          entitlements: checkEntitlements(input.bank.ist, buyerSoll, locale),
          consent: buyerConsentOf(input.buyer),
        }
  return { input, meta, mandate, reconciliation, buyer, departures: input.departures ?? [] }
}

/** Eine Bank SE mit `heads` internen Köpfen und ohne jede Zuordnung: Jeder Kopf ist „verloren“ (Last- und Filtertests). */
export function largeBilateralInput(heads: number): BilateralInput {
  const children: EmployeeNode[] = Array.from({ length: heads }, (_, index) => {
    const number = String(index + 1).padStart(5, '0')
    return seat(`P${number}`, `Person ${number}`, `n${number}`, { managerId: 'P00000', department: index % 2 === 0 ? 'Unit A' : 'Unit B' })
  })
  const ist: OrgTree = [seat('P00000', 'Person Root', 'n00000', { children })]
  return { bank: { ist, soll: [], sollPool: [], tom: [] }, buyer: null, departures: [] }
}
